"use client";

import { useEffect, useState } from "react";
import HsiDashboard from "./hsi-dashboard";
import AssetDashboard, { type AssetProfile } from "./asset-dashboard";
import type { AssetDailyRecord, AssetIndicatorRecord, FredSpreadRecord, SpxBreadthRecord } from "./asset-data";
import type { BreadthRecord } from "./breadth-data";
import type { HsahpRecord } from "./hsahp-data";
import type { DailyRecord, IndicatorRecord } from "./price-data";
import type { VolatilityRecord } from "./volatility-data";
import SocialView, { type SocialDataState } from "./social/social-view";
import type { SocialSnapshot } from "./social/social-types";
import ReportsView from "./reports/reports-view";
import type { DemoReportBundle } from "./reports/reports-types";
import LiveDashboardView from "./live-dashboard-view";

type TopSection = "indicators" | "perspectives";
type IndicatorsTab = "indices" | "ticker";
type IndexId = "hsi" | "spx";
type PerspectivesTab = "social" | "reports" | "live";

type PanelRoute = {
  top: TopSection;
  indicatorsTab: IndicatorsTab;
  indexId: IndexId;
  perspectivesTab: PerspectivesTab;
  focusPostId: string;
  focusAlertId: string;
};

const DEFAULT_ROUTE: PanelRoute = {
  top: "indicators",
  indicatorsTab: "indices",
  indexId: "hsi",
  perspectivesTab: "social",
  focusPostId: "",
  focusAlertId: "",
};

function parseHash(hash: string): PanelRoute {
  const raw = hash.replace(/^#\/?/, "");
  const [pathPart, queryPart = ""] = raw.split("?");
  const params = new URLSearchParams(queryPart);
  const parts = pathPart.split("/").filter(Boolean).map((part) => decodeURIComponent(part).toLowerCase());
  const route: PanelRoute = {
    ...DEFAULT_ROUTE,
    focusPostId: params.get("post") ?? "",
    focusAlertId: params.get("alert") ?? "",
  };
  // Friendly aliases for deep links.
  if (parts[0] === "spx" || parts[0] === "ticker" || parts[0] === "hsi") {
    route.top = "indicators";
    route.indicatorsTab = parts[0] === "ticker" ? "ticker" : "indices";
    if (parts[0] !== "ticker") route.indexId = parts[0] === "spx" ? "spx" : "hsi";
    return route;
  }
  if (parts[0] === "social" || parts[0] === "social-media") {
    return { ...route, top: "perspectives", perspectivesTab: "social" };
  }
  if (parts[0] === "reports" || parts[0] === "report-view" || parts[0] === "report") {
    return { ...route, top: "perspectives", perspectivesTab: "reports" };
  }
  if (parts[0] === "live" || parts[0] === "live-dashboard" || parts[0] === "terrence") {
    return { ...route, top: "perspectives", perspectivesTab: "live" };
  }
  if (parts[0] === "perspectives" || parts[0] === "view") {
    route.top = "perspectives";
    route.perspectivesTab = parts[1] === "reports" || parts[1] === "report-view"
      ? "reports"
      : parts[1] === "live" || parts[1] === "live-dashboard"
        ? "live"
        : "social";
    return route;
  }
  if (parts[0] === "indicators" || parts[0] === "indicator") {
    route.top = "indicators";
    if (parts[1] === "ticker") {
      route.indicatorsTab = "ticker";
    } else if (parts[1] === "indices" || parts[1] === "index") {
      route.indicatorsTab = "indices";
      route.indexId = parts[2] === "spx" ? "spx" : "hsi";
    } else if (parts[1] === "spx") {
      route.indicatorsTab = "indices";
      route.indexId = "spx";
    }
  }
  return route;
}

function routeHash(route: PanelRoute): string {
  if (route.top === "perspectives") {
    const base = `#perspectives/${route.perspectivesTab}`;
    return route.perspectivesTab === "social" && route.focusPostId ? `${base}?post=${encodeURIComponent(route.focusPostId)}` : base;
  }
  const base = route.indicatorsTab === "ticker" ? "#indicators/ticker" : `#indicators/indices/${route.indexId}`;
  return route.focusAlertId ? `${base}?alert=${encodeURIComponent(route.focusAlertId)}` : base;
}

export type PanelShellProps = {
  hsi: { records: DailyRecord[]; indicatorRecords: IndicatorRecord[]; breadthRecords: BreadthRecord[]; hsahpRecords: HsahpRecord[]; volatilityRecords: VolatilityRecord[] };
  spx: { profile: AssetProfile; records: AssetDailyRecord[]; indicators: AssetIndicatorRecord[]; breadth: SpxBreadthRecord[]; fredSpread: FredSpreadRecord[] };
  ticker: { profile: AssetProfile; records: AssetDailyRecord[]; indicators: AssetIndicatorRecord[] };
  social: SocialSnapshot;
  reports: DemoReportBundle;
};

export default function PanelShell({ hsi, spx, ticker, social, reports }: PanelShellProps) {
  const [route, setRoute] = useState<PanelRoute>(DEFAULT_ROUTE);
  const [ready, setReady] = useState(false);
  const [socialData, setSocialData] = useState<SocialDataState>(() => ({
    accounts: social.accounts,
    posts: social.posts,
    dataSource: { provider: "demo", label: "Demo Snapshot", fetchedAt: social.meta.fetchedAt },
  }));

  useEffect(() => {
    setRoute(parseHash(window.location.hash));
    setReady(true);
    function onHashChange() {
      setRoute(parseHash(window.location.hash));
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const nextHash = routeHash(route);
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", nextHash);
    }
  }, [route, ready]);

  function updateRoute(patch: Partial<PanelRoute>) {
    setRoute((current) => ({ ...current, focusPostId: "", focusAlertId: "", ...patch }));
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  return (
    <div className="app-shell panel-app">
      <header className="topbar panel-topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <span>市场观察</span>
          <span className="brand-suffix">Panel</span>
        </div>
        <div className="topbar-context">投研工作台 <span>/</span> 历史日度数据 · 观点与研报</div>
      </header>

      <nav className="primary-nav" aria-label="Panel 主导航">
        <div className="primary-tabs" role="tablist" aria-label="Panel 大板块">
          <button
            type="button"
            role="tab"
            id="tab-indicators"
            aria-selected={route.top === "indicators"}
            aria-controls="panel-content"
            className={`primary-tab${route.top === "indicators" ? " active" : ""}`}
            onClick={() => updateRoute({ top: "indicators" })}
          >
            <span className="primary-tab-index">01</span>
            <span className="primary-tab-copy"><strong>Indicators</strong><small>指标 · 指数与个股</small></span>
          </button>
          <button
            type="button"
            role="tab"
            id="tab-perspectives"
            aria-selected={route.top === "perspectives"}
            aria-controls="panel-content"
            className={`primary-tab${route.top === "perspectives" ? " active" : ""}`}
            onClick={() => updateRoute({ top: "perspectives" })}
          >
            <span className="primary-tab-index">02</span>
            <span className="primary-tab-copy"><strong>Perspectives</strong><small>观点 · 社交媒体与机构研报</small></span>
          </button>
        </div>
        <div className="primary-meta">
          <span>MARKET PANEL</span>
          <span className="primary-meta-dot" aria-hidden="true" />
          <span>历史日度数据 / 非实时行情</span>
        </div>
      </nav>

      <div className="subnav-wrap">
        {route.top === "indicators" ? (
          <div className="subnav-row">
            <div className="subnav-tabs" role="tablist" aria-label="Indicators 子导航">
              <button
                type="button"
                role="tab"
                aria-selected={route.indicatorsTab === "indices"}
                className={`subnav-tab${route.indicatorsTab === "indices" ? " active" : ""}`}
                onClick={() => updateRoute({ indicatorsTab: "indices" })}
              >
                Indices <small>指数指标</small>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={route.indicatorsTab === "ticker"}
                className={`subnav-tab${route.indicatorsTab === "ticker" ? " active" : ""}`}
                onClick={() => updateRoute({ indicatorsTab: "ticker" })}
              >
                Ticker <small>个股观察</small>
              </button>
            </div>
            {route.indicatorsTab === "indices" ? (
              <div className="asset-switch" role="group" aria-label="选择指数">
                <button
                  type="button"
                  aria-pressed={route.indexId === "hsi"}
                  className={`asset-pill${route.indexId === "hsi" ? " active" : ""}`}
                  onClick={() => updateRoute({ indexId: "hsi" })}
                >
                  <span className="asset-pill-code">HSI</span>
                  <span><strong>恒生指数</strong><small>香港 · 现有完整仪表盘</small></span>
                </button>
                <button
                  type="button"
                  aria-pressed={route.indexId === "spx"}
                  className={`asset-pill${route.indexId === "spx" ? " active" : ""}`}
                  onClick={() => updateRoute({ indexId: "spx" })}
                >
                  <span className="asset-pill-code">SPX</span>
                  <span><strong>标普 500</strong><small>美国 · ^GSPC 代理</small></span>
                </button>
              </div>
            ) : (
              <div className="subnav-context"><span className="demo-dot" aria-hidden="true" />Ticker Demo · 0700.HK 腾讯控股 · 后续扩展更多标的</div>
            )}
          </div>
        ) : (
          <div className="subnav-row">
            <div className="subnav-tabs" role="tablist" aria-label="Perspectives 子导航">
              <button
                type="button"
                role="tab"
                aria-selected={route.perspectivesTab === "social"}
                className={`subnav-tab${route.perspectivesTab === "social" ? " active" : ""}`}
                onClick={() => updateRoute({ perspectivesTab: "social" })}
              >
                Social Media <small>社交媒体</small>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={route.perspectivesTab === "reports"}
                className={`subnav-tab${route.perspectivesTab === "reports" ? " active" : ""}`}
                onClick={() => updateRoute({ perspectivesTab: "reports" })}
              >
                Report View <small>机构研报</small>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={route.perspectivesTab === "live"}
                className={`subnav-tab${route.perspectivesTab === "live" ? " active" : ""}`}
                onClick={() => updateRoute({ perspectivesTab: "live" })}
              >
                Live Dashboard <small>Terrence · 实时外部仪表盘</small>
              </button>
            </div>
            <div className="subnav-context">
              {route.perspectivesTab === "social"
                ? "X 公开观点流 · 5 个跟踪账号 · Tag / 账号 Filter"
                : route.perspectivesTab === "reports"
                  ? "机构研报库 · API / 智能体来源 · 机构识别小智能体"
                  : "Terrence 的 Indicators Dashboard · iframe 实时嵌入 · 独立部署自动同步"}
            </div>
          </div>
        )}
      </div>

      <div id="panel-content" role="tabpanel" aria-labelledby={route.top === "indicators" ? "tab-indicators" : "tab-perspectives"}>
        {route.top === "indicators" && route.indicatorsTab === "indices" && (
          route.indexId === "hsi"
            ? <HsiDashboard {...hsi} socialAccounts={socialData.accounts} socialPosts={socialData.posts} focusAlertId={route.focusAlertId} />
            : <AssetDashboard profile={spx.profile} records={spx.records} indicators={spx.indicators} spxBreadth={spx.breadth} fredSpread={spx.fredSpread} socialAccounts={socialData.accounts} socialPosts={socialData.posts} focusAlertId={route.focusAlertId} />
        )}
        {route.top === "indicators" && route.indicatorsTab === "ticker" && (
          <AssetDashboard profile={ticker.profile} records={ticker.records} indicators={ticker.indicators} socialAccounts={socialData.accounts} socialPosts={socialData.posts} focusAlertId={route.focusAlertId} />
        )}
        {route.top === "perspectives" && route.perspectivesTab === "social" && <SocialView snapshot={social} data={socialData} onDataChange={setSocialData} focusPostId={route.focusPostId} />}
        {route.top === "perspectives" && route.perspectivesTab === "reports" && <ReportsView bundle={reports} />}
        {route.top === "perspectives" && route.perspectivesTab === "live" && <LiveDashboardView />}
      </div>
    </div>
  );
}
