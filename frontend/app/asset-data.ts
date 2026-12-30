import { isValidDate } from "./breadth-data.ts";

export type AssetDailyRecord = {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type AssetIndicatorRecord = {
  date: string;
  close: number;
  rsi7: number;
  rsi14: number;
  rsi30: number;
  bias60: number;
  bias120: number;
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isRsiValue(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0 && value <= 100;
}

function hasPeriods(value: unknown, expected: number[]): boolean {
  return Array.isArray(value) && value.length === expected.length &&
    value.every((period, index) => period === expected[index]);
}

export function parseAssetDaily(json: unknown, label = "asset"): AssetDailyRecord[] {
  if (!Array.isArray(json) || json.length === 0) {
    throw new Error(`Invalid or empty ${label} daily JSON`);
  }
  const dates = new Set<string>();
  return json.map((row: unknown, index: number): AssetDailyRecord => {
    if (!row || typeof row !== "object" || !("Date" in row) || typeof row.Date !== "string" ||
        !isValidDate(row.Date) || dates.has(row.Date) ||
        !("Open" in row) || !isFiniteNumber(row.Open) || row.Open <= 0 ||
        !("High" in row) || !isFiniteNumber(row.High) || row.High <= 0 ||
        !("Low" in row) || !isFiniteNumber(row.Low) || row.Low <= 0 ||
        !("Close" in row) || !isFiniteNumber(row.Close) || row.Close <= 0 ||
        !("Volume" in row) || !isFiniteNumber(row.Volume) || row.Volume < 0) {
      throw new Error(`Invalid ${label} daily JSON row ${index + 1}`);
    }
    dates.add(row.Date);
    return { date: row.Date, open: row.Open, high: row.High, low: row.Low, close: row.Close, volume: row.Volume };
  }).sort((a, b) => a.date.localeCompare(b.date));
}

export function parseAssetIndicators(json: unknown, expectedSymbol: string, label = "asset"): AssetIndicatorRecord[] {
  if (!json || typeof json !== "object" || !("data" in json) || !Array.isArray(json.data) || json.data.length === 0 ||
      !("meta" in json) || !json.meta || typeof json.meta !== "object" ||
      !("symbol" in json.meta) || json.meta.symbol !== expectedSymbol ||
      !("count" in json.meta) || json.meta.count !== json.data.length ||
      !("date_range" in json.meta) || !Array.isArray(json.meta.date_range) || json.meta.date_range.length !== 2 ||
      !("indicators" in json.meta) || !json.meta.indicators || typeof json.meta.indicators !== "object" ||
      !("RSI" in json.meta.indicators) || !hasPeriods(json.meta.indicators.RSI, [7, 14, 30]) ||
      !("BIAS" in json.meta.indicators) || !hasPeriods(json.meta.indicators.BIAS, [60, 120]) ||
      !("methods" in json.meta) || !json.meta.methods || typeof json.meta.methods !== "object" ||
      !("RSI" in json.meta.methods) || json.meta.methods.RSI !== "Wilder" ||
      !("BIAS" in json.meta.methods) || json.meta.methods.BIAS !== "(Close - MA) / MA * 100") {
    throw new Error(`Invalid or empty ${label} indicators JSON`);
  }
  const dates = new Set<string>();
  const records = json.data.map((row: unknown, index: number): AssetIndicatorRecord => {
    if (!row || typeof row !== "object" || !("Date" in row) || typeof row.Date !== "string" ||
        !isValidDate(row.Date) || dates.has(row.Date) ||
        !("Close" in row) || !isFiniteNumber(row.Close) || row.Close <= 0 ||
        !("RSI7" in row) || !isRsiValue(row.RSI7) ||
        !("RSI14" in row) || !isRsiValue(row.RSI14) ||
        !("RSI30" in row) || !isRsiValue(row.RSI30) ||
        !("BIAS60" in row) || !isFiniteNumber(row.BIAS60) ||
        !("BIAS120" in row) || !isFiniteNumber(row.BIAS120)) {
      throw new Error(`Invalid ${label} indicators JSON row ${index + 1}`);
    }
    dates.add(row.Date);
    return { date: row.Date, close: row.Close, rsi7: row.RSI7, rsi14: row.RSI14, rsi30: row.RSI30, bias60: row.BIAS60, bias120: row.BIAS120 };
  }).sort((a, b) => a.date.localeCompare(b.date));
  if (json.meta.date_range[0] !== records[0].date || json.meta.date_range[1] !== records[records.length - 1].date) {
    throw new Error(`${label} indicators date_range does not match records`);
  }
  return records;
}

export function validateAssetIndicatorPrices(prices: AssetDailyRecord[], indicators: AssetIndicatorRecord[], label = "asset"): void {
  const pricesByDate = new Map(prices.map((record) => [record.date, record.close]));
  for (const record of indicators) {
    const price = pricesByDate.get(record.date);
    if (price === undefined || Math.abs(price - record.close) > 0.00501) {
      throw new Error(`${label} indicators do not match daily price for ${record.date}`);
    }
  }
}

export type AssetPerformance = {
  ytd: number | null;
  oneYear: number | null;
  high52: number | null;
  low52: number | null;
  high52Date: string | null;
  low52Date: string | null;
  allTimeHigh: AssetDailyRecord;
  allTimeLow: AssetDailyRecord;
};

function changePercent(current: number, base: number | undefined): number | null {
  if (base === undefined || base === 0) return null;
  return (current / base - 1) * 100;
}

export function summarizeAsset(records: AssetDailyRecord[]): AssetPerformance {
  if (records.length === 0) throw new Error("Cannot summarize an empty asset series");
  const latest = records[records.length - 1];
  const latestTime = Date.parse(`${latest.date}T00:00:00Z`);
  const yearStart = `${latest.date.slice(0, 4)}-01-01`;
  const beforeYear = records.filter((record) => record.date < yearStart);
  const ytdBase = beforeYear.length > 0 ? beforeYear[beforeYear.length - 1] : undefined;

  const [year, month, day] = latest.date.split("-").map(Number);
  const oneYearAgo = new Date(Date.UTC(year - 1, month - 1, day)).toISOString().slice(0, 10);
  const beforeOneYear = records.filter((record) => record.date <= oneYearAgo);
  const oneYearBase = beforeOneYear.length > 0 ? beforeOneYear[beforeOneYear.length - 1] : undefined;

  const windowStart = latestTime - 365 * 24 * 60 * 60 * 1000;
  const last52 = records.filter((record) => Date.parse(`${record.date}T00:00:00Z`) >= windowStart);
  const high52 = last52.reduce((best, record) => record.close > best.close ? record : best);
  const low52 = last52.reduce((worst, record) => record.close < worst.close ? record : worst);
  const allTimeHigh = records.reduce((best, record) => record.close > best.close ? record : best);
  const allTimeLow = records.reduce((worst, record) => record.close < worst.close ? record : worst);

  return {
    ytd: changePercent(latest.close, ytdBase?.close),
    oneYear: changePercent(latest.close, oneYearBase?.close),
    high52: high52.close,
    low52: low52.close,
    high52Date: high52.date,
    low52Date: low52.date,
    allTimeHigh,
    allTimeLow,
  };
}

export type SpxBreadthRecord = {
  date: string;
  breadth50: number | null;
  breadth200: number | null;
};

function isBreadthValue(value: unknown): value is number | null {
  return value === null || (isFiniteNumber(value) && value >= 0 && value <= 100);
}

export function parseSpxBreadthData(json: unknown): SpxBreadthRecord[] {
  if (!json || typeof json !== "object" || !("data" in json) || !Array.isArray(json.data) || json.data.length === 0 ||
      !("meta" in json) || !json.meta || typeof json.meta !== "object" ||
      !("source_url" in json.meta) || json.meta.source_url !== "https://www.macromicro.me/charts/84638/S-P-500-shi-chang-kuan-du-Market-Breadth" ||
      !("definition" in json.meta) || typeof json.meta.definition !== "string" ||
      !("data_as_of" in json.meta) || typeof json.meta.data_as_of !== "string" || !isValidDate(json.meta.data_as_of) ||
      !("count" in json.meta) || json.meta.count !== json.data.length ||
      !("date_range" in json.meta) || !Array.isArray(json.meta.date_range) || json.meta.date_range.length !== 2) {
    throw new Error("Invalid or empty S&P 500 breadth JSON");
  }
  const dates = new Set<string>();
  const records = json.data.map((row: unknown, index: number): SpxBreadthRecord => {
    if (!row || typeof row !== "object" || !("Date" in row) || typeof row.Date !== "string" ||
        !isValidDate(row.Date) || dates.has(row.Date) ||
        !("Breadth50" in row) || !("Breadth200" in row) ||
        !isBreadthValue(row.Breadth50) || !isBreadthValue(row.Breadth200)) {
      throw new Error(`Invalid S&P 500 breadth JSON row ${index + 1}`);
    }
    dates.add(row.Date);
    return { date: row.Date, breadth50: row.Breadth50, breadth200: row.Breadth200 };
  }).sort((a, b) => a.date.localeCompare(b.date));
  if (json.meta.date_range[0] !== records[0].date || json.meta.date_range[1] !== records[records.length - 1].date ||
      json.meta.data_as_of !== records[records.length - 1].date) {
    throw new Error("S&P 500 breadth metadata does not match records");
  }
  return records;
}

export type FredSpreadRecord = {
  date: string;
  spread: number;
};

export function parseFredSpreadData(json: unknown): FredSpreadRecord[] {
  if (!json || typeof json !== "object" || !("data" in json) || !Array.isArray(json.data) || json.data.length === 0 ||
      !("meta" in json) || !json.meta || typeof json.meta !== "object" ||
      !("series_id" in json.meta) || json.meta.series_id !== "T10Y2Y" ||
      !("data_as_of" in json.meta) || typeof json.meta.data_as_of !== "string" || !isValidDate(json.meta.data_as_of) ||
      !("count" in json.meta) || json.meta.count !== json.data.length ||
      !("date_range" in json.meta) || !Array.isArray(json.meta.date_range) || json.meta.date_range.length !== 2) {
    throw new Error("Invalid or empty FRED T10Y2Y spread JSON");
  }
  const dates = new Set<string>();
  const records = json.data.map((row: unknown, index: number): FredSpreadRecord => {
    if (!row || typeof row !== "object" || !("Date" in row) || typeof row.Date !== "string" ||
        !isValidDate(row.Date) || dates.has(row.Date) ||
        !("Spread" in row) || !isFiniteNumber(row.Spread) || row.Spread < -20 || row.Spread > 20) {
      throw new Error(`Invalid FRED T10Y2Y spread JSON row ${index + 1}`);
    }
    dates.add(row.Date);
    return { date: row.Date, spread: row.Spread };
  }).sort((a, b) => a.date.localeCompare(b.date));
  if (json.meta.date_range[0] !== records[0].date || json.meta.date_range[1] !== records[records.length - 1].date ||
      json.meta.data_as_of !== records[records.length - 1].date) {
    throw new Error("FRED T10Y2Y spread metadata does not match records");
  }
  return records;
}
