import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAssetDaily, parseAssetIndicators, parseFredSpreadData, parseSpxBreadthData, summarizeAsset, validateAssetIndicatorPrices } from "./asset-data.ts";

const load = (name) => JSON.parse(readFileSync(new URL(`../../data/${name}`, import.meta.url), "utf8"));

test("SPX and 0700.HK panel datasets follow the same contract as HSI", () => {
  const instruments = load("panel_instruments.json");
  const spx = instruments.indices.find((item) => item.id === "spx");
  const ticker = instruments.tickers.find((item) => item.id === "0700hk");
  assert.ok(spx && ticker);

  const spxDaily = parseAssetDaily(load("spx_daily.json"), "SPX");
  const spxIndicators = parseAssetIndicators(load("spx_indicators.json"), spx.metaSymbol, "SPX");
  validateAssetIndicatorPrices(spxDaily, spxIndicators, "SPX");
  assert.equal(spxDaily.at(-1).date, spxIndicators.at(-1).date);
  assert.equal(spxDaily.at(-1).close.toFixed(2), spxIndicators.at(-1).close.toFixed(2));
  assert.ok(spxDaily.at(-1).date >= "2026-12-29");
  assert.ok(spxIndicators.length > 4000);

  const tickerDaily = parseAssetDaily(load("ticker_0700hk_daily.json"), "0700.HK");
  const tickerIndicators = parseAssetIndicators(load("ticker_0700hk_indicators.json"), ticker.metaSymbol, "0700.HK");
  validateAssetIndicatorPrices(tickerDaily, tickerIndicators, "0700.HK");
  assert.equal(tickerDaily.at(-1).date, tickerIndicators.at(-1).date);
  assert.equal(tickerDaily.at(-1).close.toFixed(2), "348.20");
  assert.equal(tickerIndicators.at(-1).close.toFixed(2), tickerDaily.at(-1).close.toFixed(2));
  assert.ok(tickerIndicators.at(-1).rsi14 > 0 && tickerIndicators.at(-1).rsi14 < 100);
});

test("new asset parsers reject malformed and mismatched data", () => {
  const daily = { Date: "2026-12-29", Open: 100, High: 105, Low: 95, Close: 102, Volume: 0 };
  const indicator = { Date: daily.Date, Close: 102, RSI7: 60, RSI14: 55, RSI30: 50, BIAS60: 1.2, BIAS120: -0.5 };
  const indicators = {
    meta: {
      symbol: "TEST", count: 1, date_range: [daily.Date, daily.Date],
      indicators: { RSI: [7, 14, 30], BIAS: [60, 120] },
      methods: { RSI: "Wilder", BIAS: "(Close - MA) / MA * 100" },
    },
    data: [indicator],
  };
  assert.equal(parseAssetDaily([daily]).length, 1);
  assert.equal(parseAssetIndicators(indicators, "TEST").length, 1);
  assert.throws(() => parseAssetDaily([], "TEST"));
  assert.throws(() => parseAssetDaily([daily, daily], "TEST"));
  assert.throws(() => parseAssetDaily([{ ...daily, Low: -1 }], "TEST"));
  assert.throws(() => parseAssetIndicators({ ...indicators, meta: { ...indicators.meta, symbol: "OTHER" } }, "TEST"));
  assert.throws(() => parseAssetIndicators({ ...indicators, data: [{ ...indicator, RSI7: 101 }] }, "TEST"));
  assert.throws(() => validateAssetIndicatorPrices(parseAssetDaily([{ ...daily, Close: 103 }]), parseAssetIndicators(indicators, "TEST")));
});

test("summarizeAsset computes range, 52 week range and returns", () => {
  const records = [
    { date: "2024-12-31", open: 98, high: 99, low: 97, close: 100, volume: 1 },
    { date: "2025-06-30", open: 120, high: 121, low: 119, close: 120, volume: 1 },
    { date: "2025-12-29", open: 130, high: 131, low: 129, close: 130, volume: 1 },
    { date: "2026-12-29", open: 137, high: 140, low: 136, close: 138.6, volume: 1 },
  ];
  const summary = summarizeAsset(records);
  assert.ok(Math.abs(summary.ytd - 6.6153846) < 0.001);
  assert.ok(Math.abs(summary.oneYear - 6.6153846) < 0.001);
  assert.equal(summary.high52, 138.6);
  assert.equal(summary.low52, 130);
  assert.equal(summary.allTimeHigh.date, "2026-12-29");
  assert.equal(summary.allTimeLow.close, 100);
});

test("S&P 500 breadth dataset parses and ends with the latest SPX date", () => {
  const spx = parseAssetDaily(load("spx_daily.json"), "SPX");
  const breadth = parseSpxBreadthData(load("spx_breadth.json"));
  assert.equal(breadth.length, 5280);
  assert.equal(breadth[0].date, "2006-01-03");
  // Constituent breadth is updated from a separate public source and may trail SPX by a trading day.
  assert.ok(breadth.at(-1).date <= spx.at(-1).date);
  assert.ok(Date.parse(spx.at(-1).date) - Date.parse(breadth.at(-1).date) <= 5 * 86400000);
  assert.equal(breadth.find((record) => record.date === "2026-12-08").breadth50, 58.48);
  assert.equal(breadth.at(-1).breadth50, 50.01);
  assert.equal(breadth.at(-1).breadth200, 55.48);
  assert.ok(breadth.every((record) =>
    (record.breadth50 === null || (record.breadth50 >= 0 && record.breadth50 <= 100)) &&
    (record.breadth200 === null || (record.breadth200 >= 0 && record.breadth200 <= 100))));
});

test("S&P 500 breadth parser rejects bad values and mismatched metadata", () => {
  const raw = load("spx_breadth.json");
  const row = raw.data[0];
  assert.throws(() => parseSpxBreadthData({ ...raw, data: [{ ...row, Breadth50: 101 }] }));
  assert.throws(() => parseSpxBreadthData({ ...raw, data: [{ ...row, Date: "2026-02-30" }] }));
  assert.throws(() => parseSpxBreadthData({ ...raw, data: [row, row] }));
  assert.throws(() => parseSpxBreadthData({ ...raw, meta: { ...raw.meta, data_as_of: "2026-12-28" } }));
  assert.throws(() => parseSpxBreadthData({ ...raw, meta: { ...raw.meta, source_url: "https://example.com" } }));
});

test("FRED T10Y2Y-equivalent spread dataset parses and has latest 10Y-2Y value", () => {
  const raw = load("fred_t10y2y.json");
  const spread = parseFredSpreadData(raw);
  assert.ok(spread.length >= 6750);
  assert.equal(spread[0].date, "2000-01-03");
  assert.equal(spread.at(-1).date, raw.data.at(-1).Date);
  assert.equal(spread.at(-1).spread, raw.data.at(-1).Spread);
  assert.ok(spread.at(-1).date >= "2026-12-29");
  assert.equal(raw.meta.series_id, "T10Y2Y");
  assert.ok(spread.some((record) => record.spread < 0), "history includes inverted yield-curve days");
  assert.ok(spread.every((record) => record.spread >= -20 && record.spread <= 20));
});

test("FRED spread parser rejects bad values and mismatched metadata", () => {
  const raw = load("fred_t10y2y.json");
  const row = raw.data[0];
  assert.throws(() => parseFredSpreadData({ ...raw, data: [{ ...row, Spread: null }] }));
  assert.throws(() => parseFredSpreadData({ ...raw, data: [{ ...row, Date: "2026-02-30" }] }));
  assert.throws(() => parseFredSpreadData({ ...raw, data: [row, row] }));
  assert.throws(() => parseFredSpreadData({ ...raw, meta: { ...raw.meta, series_id: "DGS10" } }));
  assert.throws(() => parseFredSpreadData({ ...raw, meta: { ...raw.meta, data_as_of: "2026-12-28" } }));
});
