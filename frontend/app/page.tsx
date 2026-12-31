import { readFile } from "node:fs/promises";
import path from "node:path";
import { Suspense } from "react";
import PanelShell from "./panel-shell";
import type { AssetProfile } from "./asset-dashboard";
import { parseAssetDaily, parseAssetIndicators, parseFredSpreadData, parseSpxBreadthData, validateAssetIndicatorPrices } from "./asset-data";
import { parseBreadthData } from "./breadth-data";
import { parseHsahpData } from "./hsahp-data";
import { parseDailyData, parseIndicatorData, validateIndicatorPrices } from "./price-data";
import { parseVolatilityData } from "./volatility-data";
import type { SocialSnapshot } from "./social/social-types";
import type { DemoReportBundle } from "./reports/reports-types";
import type { DataReachBundle } from "./data-reach-types";
import type { VersionBundle } from "./version-types";

async function loadJson(filename: string): Promise<unknown> {
  return JSON.parse(await readFile(path.join(process.cwd(), "..", "data", filename), "utf8"));
}

type InstrumentProfile = AssetProfile & {
  metaSymbol?: string;
  dailyFile?: string;
  indicatorFile?: string;
};

type InstrumentsFile = {
  indices: InstrumentProfile[];
  tickers: InstrumentProfile[];
};

function assertSocialSnapshot(json: unknown): SocialSnapshot {
  if (!json || typeof json !== "object" || !("accounts" in json) || !Array.isArray(json.accounts) ||
      !("posts" in json) || !Array.isArray(json.posts) || !("meta" in json) || !json.meta ||
      typeof json.meta !== "object") {
    throw new Error("Invalid social demo snapshot JSON");
  }
  return json as SocialSnapshot;
}

function assertReportBundle(json: unknown): DemoReportBundle {
  if (!json || typeof json !== "object" || !("reports" in json) || !Array.isArray(json.reports) ||
      !("meta" in json) || !json.meta || typeof json.meta !== "object") {
    throw new Error("Invalid reports demo JSON");
  }
  return json as DemoReportBundle;
}

function assertDataReachBundle(json: unknown): DataReachBundle {
  if (!json || typeof json !== "object" || !("reports" in json) || !Array.isArray(json.reports) ||
      !("meta" in json) || !json.meta || typeof json.meta !== "object") {
    throw new Error("Invalid Data Reach JSON");
  }
  return json as DataReachBundle;
}

function assertVersionBundle(json: unknown): VersionBundle {
  if (!json || typeof json !== "object" || !("current" in json) || !("versions" in json) || !Array.isArray(json.versions)) {
    throw new Error("Invalid versions JSON");
  }
  return json as VersionBundle;
}

export default function Home() {
  return (
    <Suspense fallback={<main className="dashboard">正在加载市场数据…</main>}>
      <PanelServer />
    </Suspense>
  );
}

async function PanelServer() {
  const [
    priceJson,
    indicatorJson,
    breadthJson,
    hsahpJson,
    volatilityJson,
    instrumentsJson,
    spxDailyJson,
    spxIndicatorsJson,
    tickerDailyJson,
    tickerIndicatorsJson,
    spxBreadthJson,
    fredSpreadJson,
    socialJson,
    reportsJson,
    dataReachJson,
    versionsJson,
  ] = await Promise.all([
    loadJson("hsi_20y_daily.json"),
    loadJson("hsi_indicators.json"),
    loadJson("hsi_breadth.json"),
    loadJson("hsahp.json"),
    loadJson("hsi_volatility.json"),
    loadJson("panel_instruments.json"),
    loadJson("spx_daily.json"),
    loadJson("spx_indicators.json"),
    loadJson("ticker_0700hk_daily.json"),
    loadJson("ticker_0700hk_indicators.json"),
    loadJson("spx_breadth.json"),
    loadJson("fred_t10y2y.json"),
    loadJson("social_demo.json"),
    loadJson("reports_demo.json"),
    loadJson("data_reach_spx.json"),
    loadJson("versions.json"),
  ]);

  // Keep the original upstream HSI contract and validation untouched.
  const records = parseDailyData(priceJson);
  const indicatorRecords = parseIndicatorData(indicatorJson);
  validateIndicatorPrices(records, indicatorRecords);
  const breadthRecords = parseBreadthData(breadthJson);
  const hsahpRecords = parseHsahpData(hsahpJson);
  const volatilityRecords = parseVolatilityData(volatilityJson);

  const instruments = instrumentsJson as InstrumentsFile;
  const spxProfile = instruments.indices.find((profile) => profile.id === "spx");
  const tickerProfile = instruments.tickers.find((profile) => profile.id === "0700hk");
  if (!spxProfile || !tickerProfile || !spxProfile.metaSymbol || !tickerProfile.metaSymbol) {
    throw new Error("panel_instruments.json is missing the spx or 0700hk profile");
  }
  const spxRecords = parseAssetDaily(spxDailyJson, "S&P 500 (SPX)");
  const spxIndicators = parseAssetIndicators(spxIndicatorsJson, spxProfile.metaSymbol, "S&P 500 (SPX)");
  validateAssetIndicatorPrices(spxRecords, spxIndicators, "S&P 500 (SPX)");
  const tickerRecords = parseAssetDaily(tickerDailyJson, "0700.HK");
  const tickerIndicators = parseAssetIndicators(tickerIndicatorsJson, tickerProfile.metaSymbol, "0700.HK");
  validateAssetIndicatorPrices(tickerRecords, tickerIndicators, "0700.HK");
  const spxBreadth = parseSpxBreadthData(spxBreadthJson);
  const fredSpread = parseFredSpreadData(fredSpreadJson);

  return (
    <PanelShell
      hsi={{ records, indicatorRecords, breadthRecords, hsahpRecords, volatilityRecords }}
      spx={{ profile: spxProfile, records: spxRecords, indicators: spxIndicators, breadth: spxBreadth, fredSpread }}
      ticker={{ profile: tickerProfile, records: tickerRecords, indicators: tickerIndicators }}
      social={assertSocialSnapshot(socialJson)}
      reports={assertReportBundle(reportsJson)}
      dataReach={assertDataReachBundle(dataReachJson)}
      versions={assertVersionBundle(versionsJson)}
    />
  );
}
