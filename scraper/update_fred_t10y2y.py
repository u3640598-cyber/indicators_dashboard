"""Update the FRED T10Y2Y-equivalent 10Y-2Y Treasury spread dataset.

FRED series T10Y2Y is the 10-Year minus 2-Year Treasury constant maturity
spread.  In this environment FRED's fredgraph CSV endpoint timed out, so this
script downloads the same underlying official U.S. Treasury daily par yield
curve and computes:

    Spread = "10 Yr" - "2 Yr"  (percentage points, 2 decimals)

The scheduled GitHub Actions workflow runs this together with the HSI / SPX
updates every day at 09:30 UTC (17:30 Hong Kong time).

Output: data/fred_t10y2y.json
    {"meta": {...}, "data": [{"Date": "YYYY-MM-DD", "Spread": 0.22}, ...]}
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import os
import tempfile
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo


ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "data" / "fred_t10y2y.json"
CSV_TEMPLATE = (
    "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/"
    "daily-treasury-rates.csv/{year}/all?type=daily_treasury_yield_curve"
    "&field_tdr_date_value={year}&page&_format=csv"
)
HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; market-panel/1.0)",
    "Accept": "text/csv,text/plain,*/*",
}


def fetch_year(year: int) -> dict[str, float]:
    url = CSV_TEMPLATE.format(year=year)
    request = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(request, timeout=45) as response:
        text = response.read().decode("utf-8", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    rows: dict[str, float] = {}
    for row in reader:
        date_text = (row.get("Date") or "").strip()
        ten = (row.get("10 Yr") or "").strip()
        two = (row.get("2 Yr") or "").strip()
        if not date_text or not ten or not two:
            continue
        try:
            date = datetime.strptime(date_text, "%m/%d/%Y").strftime("%Y-%m-%d")
            spread = round(float(ten) - float(two), 2)
        except (TypeError, ValueError):
            continue
        rows[date] = spread
    if not rows:
        raise RuntimeError(f"Treasury yield-curve CSV for {year} returned no usable rows")
    return rows


def atomic_write(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as handle:
            temp_path = Path(handle.name)
            json.dump(payload, handle, ensure_ascii=False, allow_nan=False, indent=1)
            handle.write("\n")
        os.replace(temp_path, path)
    finally:
        if temp_path is not None:
            temp_path.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--full", action="store_true", help="Refetch 2000 through the current year instead of only the latest two years")
    args = parser.parse_args()

    existing = {"meta": {}, "data": []}
    if args.out.exists():
        try:
            existing = json.loads(args.out.read_text(encoding="utf-8"))
        except ValueError:
            existing = {"meta": {}, "data": []}
    existing_rows = {
        row["Date"]: float(row["Spread"])
        for row in existing.get("data", [])
        if isinstance(row, dict) and isinstance(row.get("Date"), str) and isinstance(row.get("Spread"), (int, float))
    }
    current_year = datetime.now(ZoneInfo("Asia/Hong_Kong")).year
    if args.full or not existing_rows:
        years = list(range(2000, current_year + 1))
    else:
        years = [current_year - 1, current_year]

    all_rows = dict(existing_rows)
    for year in years:
        fetched = fetch_year(year)
        all_rows.update(fetched)
        print(f"Fetched {len(fetched)} daily spreads for {year}")

    dates = sorted(all_rows)
    data = [{"Date": day, "Spread": round(all_rows[day], 2)} for day in dates]
    meta = {
        "series_id": "T10Y2Y",
        "title": "10-Year Treasury Constant Maturity Minus 2-Year Treasury Constant Maturity",
        "source": "U.S. Department of the Treasury — Daily Treasury Par Yield Curve Rates (FRED T10Y2Y equivalent)",
        "fred_url": "https://fred.stlouisfed.org/series/T10Y2Y",
        "source_url": "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve",
        "definition": "10-Year minus 2-Year Treasury constant maturity par yield, in percentage points; negative values indicate an inverted yield curve",
        "units": "percentage points",
        "frequency": "Daily (U.S. business days)",
        "updated_at": datetime.now(ZoneInfo("Asia/Hong_Kong")).isoformat(timespec="seconds"),
        "data_as_of": dates[-1],
        "count": len(data),
        "date_range": [dates[0], dates[-1]],
        "note": "Computed from official U.S. Treasury Daily Treasury Par Yield Curve Rates because FRED Graph CSV timed out from the build environment; FRED T10Y2Y is based on the same Treasury constant-maturity yields.",
    }
    atomic_write(args.out, {"meta": meta, "data": data})
    print(f"Wrote {args.out} ({len(data)} rows, {dates[0]} to {dates[-1]}; latest spread {data[-1]['Spread']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
