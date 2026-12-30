"""Update the additional Panel instruments: S&P 500 (^GSPC / SPX) and 0700.HK.

The HSI datasets keep their original scrapers and JSON contract.  This script
only adds two sibling instrument datasets using the same schema:

    data/spx_daily.json                 top-level OHLCV array (^GSPC)
    data/spx_indicators.json            meta + data (RSI 7/14/30, BIAS 60/120)
    data/ticker_0700hk_daily.json       top-level OHLCV array (0700.HK)
    data/ticker_0700hk_indicators.json  meta + data (RSI 7/14/30, BIAS 60/120)

Indicators deliberately use the exact same formulas and rounding as
scraper/hsi_rsi_bias.py so that every asset passes the same data contract.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import tempfile
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
import yfinance as yf


DATA_DIR = Path(__file__).resolve().parent.parent / "data"
RSI_PERIODS = [7, 14, 30]
BIAS_PERIODS = [60, 120]

ASSETS = [
    {
        "id": "spx",
        "symbol": "^GSPC",
        "display": "SPX",
        "period": "20y",
        "daily": "spx_daily.json",
        "indicators": "spx_indicators.json",
    },
    {
        "id": "0700hk",
        "symbol": "0700.HK",
        "display": "0700.HK",
        "period": "10y",
        "daily": "ticker_0700hk_daily.json",
        "indicators": "ticker_0700hk_indicators.json",
    },
]


def wilder_rsi(close: pd.Series, period: int) -> pd.Series:
    """Wilder RSI, identical to scraper/hsi_rsi_bias.py."""
    delta = close.diff()
    gain = delta.clip(lower=0)
    loss = (-delta).clip(lower=0)
    avg_gain = pd.Series(np.nan, index=close.index)
    avg_loss = pd.Series(np.nan, index=close.index)
    avg_gain.iloc[period] = gain.iloc[1 : period + 1].mean()
    avg_loss.iloc[period] = loss.iloc[1 : period + 1].mean()
    for i in range(period + 1, len(close)):
        avg_gain.iloc[i] = (avg_gain.iloc[i - 1] * (period - 1) + gain.iloc[i]) / period
        avg_loss.iloc[i] = (avg_loss.iloc[i - 1] * (period - 1) + loss.iloc[i]) / period
    rs = avg_gain / avg_loss
    rsi = 100 - (100 / (1 + rs))
    return rsi.where(avg_loss != 0, 100)


def bias(close: pd.Series, period: int) -> pd.Series:
    ma = close.rolling(window=period, min_periods=period).mean()
    return (close - ma) / ma * 100


def fetch_daily(symbol: str, period: str, as_of: str | None) -> list[dict]:
    ticker = yf.Ticker(symbol)
    history = ticker.history(period=period, interval="1d", auto_adjust=False)
    if history.empty:
        raise RuntimeError(f"No daily history returned for {symbol}")

    history = history.reset_index()
    date_column = "Date" if "Date" in history.columns else "Datetime"
    history["__date"] = pd.to_datetime(history[date_column]).dt.strftime("%Y-%m-%d")
    if as_of:
        history = history[history["__date"] <= as_of]
    if history.empty:
        raise RuntimeError(f"No rows for {symbol} on or before {as_of}")

    records: list[dict] = []
    columns = ["__date", "Open", "High", "Low", "Close", "Volume"]
    for row in history[columns].to_dict(orient="records"):
        raw = {key: row[key] for key in ("Open", "High", "Low", "Close", "Volume")}
        if any(not math.isfinite(float(v)) for v in raw.values()):
            continue
        if any(raw[k] <= 0 for k in ("Open", "High", "Low", "Close")) or raw["Volume"] < 0:
            continue
        records.append(
            {
                "Date": row["__date"],
                "Open": float(raw["Open"]),
                "High": float(raw["High"]),
                "Low": float(raw["Low"]),
                "Close": float(raw["Close"]),
                "Volume": int(round(float(raw["Volume"]))),
            }
        )

    records.sort(key=lambda item: item["Date"])
    deduped = {record["Date"]: record for record in records}
    records = [deduped[day] for day in sorted(deduped)]
    if len(records) < max(BIAS_PERIODS) + 30:
        raise RuntimeError(f"Not enough rows for {symbol}: {len(records)}")
    for record in records:
        try:
            parsed = date.fromisoformat(record["Date"])
        except ValueError as error:
            raise ValueError(f"{symbol}: invalid date {record['Date']!r}") from error
        if parsed.isoformat() != record["Date"]:
            raise ValueError(f"{symbol}: non-canonical date {record['Date']!r}")
    return records


def calculate_indicators(records: list[dict], symbol: str, display: str) -> dict:
    frame = pd.DataFrame.from_records(records, columns=["Date", "Close"])
    frame["Date"] = pd.to_datetime(frame["Date"])
    frame = frame.sort_values("Date").reset_index(drop=True)
    for period in RSI_PERIODS:
        frame[f"RSI{period}"] = wilder_rsi(frame["Close"], period).round(2)
    for period in BIAS_PERIODS:
        frame[f"BIAS{period}"] = bias(frame["Close"], period).round(2)
    frame["Close"] = frame["Close"].round(2)
    columns = (
        ["Date", "Close"]
        + [f"RSI{period}" for period in RSI_PERIODS]
        + [f"BIAS{period}" for period in BIAS_PERIODS]
    )
    out = frame[columns].dropna(subset=[f"BIAS{max(BIAS_PERIODS)}"]).copy()
    out["Date"] = out["Date"].dt.strftime("%Y-%m-%d")
    rows = json.loads(out.to_json(orient="records"))
    if not rows:
        raise RuntimeError(f"No indicator rows produced for {symbol}")
    payload = {
        "meta": {
            "symbol": symbol,
            "display_symbol": display,
            "indicators": {"RSI": RSI_PERIODS, "BIAS": BIAS_PERIODS},
            "methods": {"RSI": "Wilder", "BIAS": "(Close - MA) / MA * 100"},
            "generated_at": datetime.now(ZoneInfo("Asia/Hong_Kong")).isoformat(timespec="seconds"),
            "count": len(rows),
            "date_range": [rows[0]["Date"], rows[-1]["Date"]],
        },
        "data": rows,
    }
    return payload


def atomic_write_json(path: Path, payload: object, indent: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as handle:
            temp_path = Path(handle.name)
            json.dump(payload, handle, ensure_ascii=False, allow_nan=False, indent=indent)
            handle.write("\n")
        os.replace(temp_path, path)
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--as-of", help="Drop observations after this YYYY-MM-DD date (useful for a reproducible snapshot).")
    parser.add_argument("--outdir", type=Path, default=DATA_DIR, help="Output directory (default: repository data/).")
    args = parser.parse_args()
    if args.as_of:
        try:
            parsed = date.fromisoformat(args.as_of)
        except ValueError:
            parser.error("--as-of must be YYYY-MM-DD")
        if parsed.isoformat() != args.as_of:
            parser.error("--as-of must be canonical YYYY-MM-DD")

    for asset in ASSETS:
        records = fetch_daily(asset["symbol"], asset["period"], args.as_of)
        daily_path = args.outdir / asset["daily"]
        indicator_path = args.outdir / asset["indicators"]
        payload = calculate_indicators(records, asset["symbol"], asset["display"])
        atomic_write_json(daily_path, records, indent=1)
        atomic_write_json(indicator_path, payload, indent=2)
        print(
            f"{asset['display']}: {len(records)} price rows "
            f"({records[0]['Date']} to {records[-1]['Date']}); "
            f"{payload['meta']['count']} indicator rows "
            f"({payload['meta']['date_range'][0]} to {payload['meta']['date_range'][1]})"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
