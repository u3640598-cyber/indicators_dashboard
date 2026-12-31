"use client";

import { useState, type FormEvent } from "react";
import AssetTrendChart from "./asset-trend-chart";
import { summarizeAsset, type AssetDailyRecord, type AssetIndicatorRecord, type FredSpreadRecord, type SpxBreadthRecord } from "./asset-data";
import KpiTiles, { Sparkline } from "./kpi-tiles";
import { seriesColors } from "./series-colors";
import SpxBreadthChart from "./spx-breadth-chart";
import FredSpreadChart from "./fred-spread-chart";
import AlertWidget from "./alerts/alert-widget";
import SpxDataReach from "./data-reach";
import type { DataReachBundle } from "./data-reach-types";
import type { SocialAccount, SocialPost } from "./social/social-types";

export type AssetProfile = {
  id: string;
  shortName?: string;
  symbol?: string;
  name: string;
  englishName: string;
  kicker: string;
  market: string;
  type: string;
  priceUnit: string;
  volumeLabel?: string;
  source: string;
};

const numberFormat = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const volumeFormat = new Intl.NumberFormat("zh-CN");

function displayDate(date: string) {
  return date.replaceAll("-", ".");
}

function signed(value: number) {
  return `${value > 0 ? "+" : ""}${numberFormat.format(value)}`;
}

function toneClass(value: number | null) {
  return value === null || value === 0 ? "" : value > 0 ? "positive" : "negative";
}

export default function AssetDashboard({ profile, records, indicators, spxBreadth, fredSpread, dataReach, socialAccounts, socialPosts, focusAlertId = "" }: {
  profile: AssetProfile;
  records: AssetDailyRecord[];
  indicators: AssetIndicatorRecord[];
  spxBreadth?: SpxBreadthRecord[];
  fredSpread?: FredSpreadRecord[];
  dataReach?: DataReachBundle;
  socialAccounts: SocialAccount[];
  socialPosts: SocialPost[];
  focusAlertId?: string;
}) {
  const [symbolInput, setSymbolInput] = useState(profile.symbol ?? profile.shortName ?? "");
  const [tickerMessage, setTickerMessage] = useState("");
  const alertInstrumentId = profile.id === "spx" ? "spx" as const : "ticker-0700hk" as const;
  const alertInstrumentName = profile.id === "spx" ? "标普500指数（SPX）" : "腾讯控股（0700.HK）";
  const latest = records[records.length - 1];
  const previous = records.at(-2);
  const change = previous ? latest.close - previous.close : null;
  const changePercent = previous && previous.close !== 0 && change !== null ? (change / previous.close) * 100 : null;
  const changeClass = toneClass(change);
  const changeDirection = change === null || change === 0 ? "" : change > 0 ? "▲ " : "▼ ";
  const latestIndicator = indicators[indicators.length - 1];
  const latestSpxBreadth = profile.id === "spx" && spxBreadth && spxBreadth.length > 0 ? spxBreadth[spxBreadth.length - 1] : null;
  const latestFred = profile.id === "spx" && fredSpread && fredSpread.length > 0 ? fredSpread[fredSpread.length - 1] : null;
  const previousFred = profile.id === "spx" && fredSpread && fredSpread.length > 1 ? fredSpread[fredSpread.length - 2] : null;
  const fredChange = latestFred && previousFred ? latestFred.spread - previousFred.spread : null;
  const indicatorsByDate = new Map(indicators.map((record) => [record.date, record]));
  const recentIndicators = indicators.slice(-60);
  const metricDefs = [
    { key: "rsi7", label: "RSI · 7 期", reference: 50, unit: "", distanceUnit: "点", color: seriesColors.rsi7 },
    { key: "rsi14", label: "RSI · 14 期", reference: 50, unit: "", distanceUnit: "点", color: seriesColors.rsi14 },
    { key: "rsi30", label: "RSI · 30 期", reference: 50, unit: "", distanceUnit: "点", color: seriesColors.rsi30 },
    { key: "bias60", label: "BIAS · 60 期", reference: 0, unit: "%", distanceUnit: "百分点", color: seriesColors.bias60 },
    { key: "bias120", label: "BIAS · 120 期", reference: 0, unit: "%", distanceUnit: "百分点", color: seriesColors.bias120 },
  ] as const;
  const kpis = metricDefs.map((metric) => {
    const history = recentIndicators.map((record) => record[metric.key]);
    const limit = metric.key.startsWith("bias")
      ? Math.max(1, ...history.map((value) => Math.abs(value)))
      : 100;
    return {
      id: metric.key,
      label: metric.label,
      date: latestIndicator.date,
      value: latestIndicator[metric.key],
      history,
      color: metric.color,
      reference: metric.reference,
      unit: metric.unit,
      distanceUnit: metric.distanceUnit,
      scale: metric.key.startsWith("bias") ? [-limit, limit] as [number, number] : [0, 100] as [number, number],
    };
  });
  const performance = summarizeAsset(records);
  const allTimeRange = performance.allTimeHigh.close - performance.allTimeLow.close;
  const rangePosition = allTimeRange === 0 ? 50 : (latest.close - performance.allTimeLow.close) / allTimeRange * 100;

  function submitTicker(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = symbolInput.trim().toUpperCase();
    const demoAliases = ["0700.HK", "0700", "700.HK", "00700.HK", "00700"];
    if (demoAliases.includes(normalized)) {
      setSymbolInput("0700.HK");
      setTickerMessage("当前 Demo 已载入 0700.HK（腾讯控股），数据截至 " + displayDate(latest.date) + "。");
    } else {
      setTickerMessage(`当前 Demo 仅内置 0700.HK（腾讯控股）；“${symbolInput.trim() || "空"}”将在后续接入多标的行情后支持。`);
    }
  }

  return (
    <main className="dashboard">
      <div className="page-heading indicator-heading">
        <div>
          {profile.type === "个股" ? <div className="section-kicker">TICKER LOOKUP <span> / </span> DEMO</div> : null}
          <h1>{profile.type === "个股" ? "个股观察" : "指数指标"}</h1>
          <div className="data-badge">{profile.type === "个股" ? "Demo · 历史日度数据" : "历史日度数据"} <span>／</span> 非实时行情</div>
        </div>
        <AlertWidget instrumentId={alertInstrumentId} instrumentName={alertInstrumentName} posts={socialPosts} accounts={socialAccounts} focusPostId={focusAlertId} />
      </div>

      {profile.type === "个股" && (
        <section className="ticker-bar compact" aria-label="Ticker 选择">
          <form className="ticker-form" onSubmit={submitTicker}>
            <label htmlFor="ticker-symbol">Ticker</label>
            <input
              id="ticker-symbol"
              value={symbolInput}
              onChange={(event) => setSymbolInput(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              inputMode="text"
              placeholder="例如 0700.HK"
            />
            <button type="submit">查看</button>
            <span className="ticker-hint">Demo 内置：0700.HK</span>
          </form>
          {tickerMessage && <p className="ticker-message" role="status">{tickerMessage}</p>}
        </section>
      )}

      <section className="instrument-card" aria-labelledby={`instrument-title-${profile.id}`}>
        <div className="instrument-main">
          <div>
            <div className="section-kicker">{profile.kicker.includes(" / ") ? profile.kicker.split(" / ")[0] : profile.kicker} <span> / </span> {profile.shortName ?? profile.symbol}</div>
            <h2 id={`instrument-title-${profile.id}`}>{profile.name}</h2>
            <p>{profile.market} · {profile.type} · 日线 · {profile.source.split(" · ")[0]}</p>
          </div>
        </div>
        <div className="latest-price">
          <div>
            <span>日收盘价 <small>{profile.priceUnit}</small></span>
            <strong>{numberFormat.format(latest.close)}</strong>
            <div className="price-sparkline">
              <Sparkline values={records.slice(-60).map((record) => record.close)} color={seriesColors.price} />
              <small>最近 60 个交易日</small>
            </div>
          </div>
          <div className="latest-change">
            <span>较前收盘</span>
            <strong className={changeClass}>{change === null ? "—" : `${changeDirection}${signed(change)} ${profile.priceUnit}`}</strong>
            <small className={changeClass}>{changePercent === null ? "暂无可比较数据" : `${signed(changePercent)}%`}</small>
          </div>
          <p>数据日期 <strong>{displayDate(latest.date)}</strong></p>
        </div>
        <div className="instrument-stats">
          <div><span>开盘</span><strong>{numberFormat.format(latest.open)}</strong></div>
          <div><span>当日最高</span><strong>{numberFormat.format(latest.high)}</strong></div>
          <div><span>当日最低</span><strong>{numberFormat.format(latest.low)}</strong></div>
          {latest.volume !== 0 && <div><span>{profile.volumeLabel ?? "成交量"} <small>（原始数值）</small></span><strong>{volumeFormat.format(latest.volume)}</strong></div>}
        </div>
      </section>

      <KpiTiles items={kpis} />
      <p className="kpi-note">迷你走势：最近 60 条指标数据；刻度线为参考水平，并非买卖信号。BIAS 刻度根据近期绝对值自动调整。</p>

      {profile.id === "spx" && spxBreadth && spxBreadth.length > 0 && latestSpxBreadth && (
        <section className="panel breadth-panel spx-breadth-panel" aria-labelledby="spx-breadth-title">
          <div className="breadth-heading">
            <div>
              <h2 id="spx-breadth-title">S&amp;P 500 市场宽度</h2>
              <p>S&amp;P 500 成份股收盘价高于 50 日 / 200 日移动平均线的比例（Market Breadth）</p>
            </div>
            <div className="breadth-meta">
              <span className="breadth-date">宽度数据截至 {displayDate(latestSpxBreadth.date)}</span>
              <div className="spx-breadth-latest">
                <span><i aria-hidden="true" style={{ backgroundColor: seriesColors.breadth20 }} />50 日均线 <strong>{latestSpxBreadth.breadth50 === null ? "—" : `${numberFormat.format(latestSpxBreadth.breadth50)}%`}</strong></span>
                <span><i aria-hidden="true" style={{ backgroundColor: seriesColors.breadth200 }} />200 日均线 <strong>{latestSpxBreadth.breadth200 === null ? "—" : `${numberFormat.format(latestSpxBreadth.breadth200)}%`}</strong></span>
              </div>
            </div>
          </div>
          <SpxBreadthChart data={spxBreadth.map((record) => [Date.parse(`${record.date}T00:00:00Z`), record.breadth50, record.breadth200])} />
          <p className="chart-note">
            口径：S&amp;P 500 成份股中收盘价高于 50 日 / 200 日移动平均线的百分比。数据区间：{displayDate(spxBreadth[0].date)} — {displayDate(latestSpxBreadth.date)}。
            参考来源：<a href="https://www.macromicro.me/charts/84638/S-P-500-shi-chang-kuan-du-Market-Breadth" target="_blank" rel="noreferrer">MacroMicro · S&amp;P 500 市场宽度（图表 84638）</a>。
            历史序列截至 2026.12.08 采用 MacroMicro 公开镜像（图表 81081，above_50d / above_200d），2026.12.09 — 2026.12.29 由本地 S&amp;P 500 成份股收盘价按同一口径延伸计算并锚定接续；图表 84638 当前页面受 Cloudflare 人机验证保护，未能直接抓取其最新序列。
            背景色带与 HSI 市场宽度保持一致：0–20% 红色、20–30% 浅红色、70–80% 浅绿色、80–100% 绿色；参考线与色带仅供观察，并非实时行情或买卖信号。
          </p>
        </section>
      )}

      {profile.id === "spx" && fredSpread && fredSpread.length > 0 && latestFred && (
        <section className="panel chart-panel fred-panel" aria-labelledby="fred-t10y2y-title">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">FRED <span> / </span> T10Y2Y</div>
              <h2 id="fred-t10y2y-title">10Y–2Y 美债利差</h2>
              <p>10 年期美国国债收益率减 2 年期美国国债收益率（FRED T10Y2Y 同口径）· 日度</p>
            </div>
            <div className="hsahp-latest">
              <span>最新数据 · {displayDate(latestFred.date)}</span>
              <strong className={latestFred.spread < 0 ? "negative" : ""}>{numberFormat.format(latestFred.spread)} 个百分点</strong>
            </div>
          </div>
          <div className="fred-meta-row">
            <span className={`fred-regime ${latestFred.spread < 0 ? "inverted" : "normal"}`}>
              {latestFred.spread < 0 ? "收益率曲线倒挂（10Y < 2Y）" : "正利差（10Y > 2Y）"}
            </span>
            {fredChange !== null && (
              <span className="fred-change">较前一交易日 <strong>{fredChange > 0 ? "+" : ""}{numberFormat.format(fredChange)} 个百分点</strong></span>
            )}
            <span className="fred-meta-note">红色背景带：利差为负（倒挂）区间</span>
          </div>
          <FredSpreadChart data={fredSpread.map((record) => [Date.parse(`${record.date}T00:00:00Z`), record.spread])} />
          <p className="chart-note">
            定义：10 年期减 2 年期美国国债收益率（百分点）；负值代表收益率曲线倒挂。数据区间：{displayDate(fredSpread[0].date)} — {displayDate(latestFred.date)}。
            数据参考 FRED 系列 <a href="https://fred.stlouisfed.org/series/T10Y2Y" target="_blank" rel="noreferrer">T10Y2Y</a>；当前数值由美国财政部官方 <a href="https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve" target="_blank" rel="noreferrer">Daily Treasury Par Yield Curve Rates</a> 的 10 Yr 减 2 Yr 按同一口径计算（FRED Graph CSV 在构建环境连接超时）。
            该数据随站点定时任务每天香港时间 17:30 抓取一次（与 HSI / SPX 日度数据同一批 GitHub Actions），属于历史日度数据，非实时行情，也不应单独作为买卖信号。
          </p>
        </section>
      )}

      {profile.id === "spx" && dataReach && <SpxDataReach bundle={dataReach} />}

      <section className="asset-metrics" aria-label="关键区间表现">
        <div className="asset-metric">
          <span>年初至今</span>
          <strong className={toneClass(performance.ytd)}>{performance.ytd === null ? "—" : `${signed(performance.ytd)}%`}</strong>
          <small>以最新收盘价对比上一年最后一条记录</small>
        </div>
        <div className="asset-metric">
          <span>近一年</span>
          <strong className={toneClass(performance.oneYear)}>{performance.oneYear === null ? "—" : `${signed(performance.oneYear)}%`}</strong>
          <small>最新收盘价对比一年前最近交易日</small>
        </div>
        <div className="asset-metric">
          <span>52 周最高（收盘）</span>
          <strong>{performance.high52 === null ? "—" : numberFormat.format(performance.high52)}</strong>
          <small>{performance.high52Date ? displayDate(performance.high52Date) : "—"}</small>
        </div>
        <div className="asset-metric">
          <span>52 周最低（收盘）</span>
          <strong>{performance.low52 === null ? "—" : numberFormat.format(performance.low52)}</strong>
          <small>{performance.low52Date ? displayDate(performance.low52Date) : "—"}</small>
        </div>
      </section>

      <section className="panel chart-panel" aria-labelledby={`asset-trend-title-${profile.id}`}>
        <div className="panel-heading">
          <div>
            <h2 id={`asset-trend-title-${profile.id}`}>日收盘价与技术指标走势</h2>
            <p>{profile.name} <span className="separator">/</span> 收盘价、RSI（Wilder）及 BIAS；RSI 与 BIAS 数值截至 {displayDate(latestIndicator.date)}</p>
          </div>
        </div>
        <AssetTrendChart
          name={profile.name}
          shortName={profile.shortName ?? profile.symbol ?? profile.name}
          unitLabel={profile.priceUnit === "点" ? " 点" : ` ${profile.priceUnit}`}
          data={records.map((record) => [Date.parse(`${record.date}T00:00:00Z`), record.close])}
          indicatorStart={Date.parse(`${indicators[0].date}T00:00:00Z`)}
          latest={latestIndicator}
          indicatorData={records.map((record) => {
            const indicator = indicatorsByDate.get(record.date);
            return [Date.parse(`${record.date}T00:00:00Z`), indicator?.rsi7 ?? null, indicator?.rsi14 ?? null, indicator?.rsi30 ?? null, indicator?.bias60 ?? null, indicator?.bias120 ?? null];
          })}
        />
        <p className="chart-note">指标数据：{displayDate(indicators[0].date)} — {displayDate(latestIndicator.date)}；价格数据：{displayDate(records[0].date)} — {displayDate(latest.date)}。RSI 的 20、30、70 和 80 为红绿阈值，50 及 BIAS 的 0% 为参考水平，并非买卖信号；缺少指标数据的日期不显示数值。指标按与 HSI 相同的 Wilder RSI 和 BIAS 公式计算。</p>
      </section>

      <section className="data-summary" aria-label="全部数据区间摘要">
        <div className="summary-group range-group">
          <h2>全部数据区间的收盘价范围 <span>{displayDate(records[0].date)} — {displayDate(latest.date)}</span></h2>
          <div className="range-stats">
            <span>最低 {numberFormat.format(performance.allTimeLow.close)}（{displayDate(performance.allTimeLow.date)}）</span>
            <strong>最新 {numberFormat.format(latest.close)} {profile.priceUnit}</strong>
            <span>最高 {numberFormat.format(performance.allTimeHigh.close)}（{displayDate(performance.allTimeHigh.date)}）</span>
          </div>
          <div className="range-bar" aria-hidden="true"><i style={{ left: `${rangePosition}%`, background: "var(--brand)" }} /></div>
        </div>
      </section>
      <footer>
        <span>数据来源：{profile.source} · 原始价格与指标数据保存在本地 data/ 目录</span>
        <span>仅供市场分析参考，非实时行情或投资建议。</span>
      </footer>
    </main>
  );
}
