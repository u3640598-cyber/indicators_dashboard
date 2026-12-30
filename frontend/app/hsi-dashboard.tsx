"use client";

import PriceChart from "./price-chart";
import BreadthChart from "./breadth-chart";
import HsahpChart from "./hsahp-chart";
import VolatilityChart from "./volatility-chart";
import type { BreadthRecord } from "./breadth-data";
import KpiTiles, { Sparkline } from "./kpi-tiles";
import { seriesColors } from "./series-colors";
import { alignHsahpData, type HsahpRecord } from "./hsahp-data";
import type { DailyRecord, IndicatorRecord } from "./price-data";
import { alignVolatilityData, type VolatilityRecord } from "./volatility-data";
import AlertWidget from "./alerts/alert-widget";
import type { SocialAccount, SocialPost } from "./social/social-types";

const numberFormat = new Intl.NumberFormat("zh-CN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const volumeFormat = new Intl.NumberFormat("zh-CN");

function displayDate(date: string) {
  return date.replaceAll("-", ".");
}

function signed(value: number) {
  return `${value > 0 ? "+" : ""}${numberFormat.format(value)}`;
}

export type HsiDashboardProps = {
  records: DailyRecord[];
  indicatorRecords: IndicatorRecord[];
  breadthRecords: BreadthRecord[];
  hsahpRecords: HsahpRecord[];
  volatilityRecords: VolatilityRecord[];
  socialAccounts: SocialAccount[];
  socialPosts: SocialPost[];
  focusAlertId?: string;
};

export default function HsiDashboard({ records, indicatorRecords, breadthRecords, hsahpRecords, volatilityRecords, socialAccounts, socialPosts, focusAlertId = "" }: HsiDashboardProps) {
  const indicatorsByDate = new Map(indicatorRecords.map((record) => [record.date, record]));
  const latestIndicator = indicatorRecords[indicatorRecords.length - 1];
  const latestBreadth = breadthRecords[breadthRecords.length - 1];
  const latestHsahp = hsahpRecords[hsahpRecords.length - 1];
  const latestVolatility = volatilityRecords[volatilityRecords.length - 1];
  const latest = records[records.length - 1];
  const previous = records.at(-2);
  const change = previous ? latest.close - previous.close : null;
  const changePercent = previous && previous.close !== 0 && change !== null ? (change / previous.close) * 100 : null;
  const changeClass = change === null || change === 0 ? "" : change > 0 ? "positive" : "negative";
  const changeDirection = change === null || change === 0 ? "" : change > 0 ? "▲ " : "▼ ";
  const highestClose = records.reduce((highest, record) => record.close > highest.close ? record : highest);
  const lowestClose = records.reduce((lowest, record) => record.close < lowest.close ? record : lowest);
  const recentBreadth = breadthRecords.slice(-60);
  const recentIndicators = indicatorRecords.slice(-60);
  const biasLimit = Math.max(1, ...recentIndicators.map((record) => Math.abs(record.bias120)));
  const kpis = [
    { id: "breadth20", label: "市场宽度 · 20 日 WMA", date: latestBreadth.date, value: latestBreadth.breadth20, history: recentBreadth.map((record) => record.breadth20), color: seriesColors.breadth20, reference: 50, unit: "%", distanceUnit: "百分点", scale: [0, 100] },
    { id: "breadth50", label: "市场宽度 · 50 日 WMA", date: latestBreadth.date, value: latestBreadth.breadth50, history: recentBreadth.map((record) => record.breadth50), color: seriesColors.breadth50, reference: 50, unit: "%", distanceUnit: "百分点", scale: [0, 100] },
    { id: "breadth200", label: "市场宽度 · 200 日 WMA", date: latestBreadth.date, value: latestBreadth.breadth200, history: recentBreadth.map((record) => record.breadth200), color: seriesColors.breadth200, reference: 50, unit: "%", distanceUnit: "百分点", scale: [0, 100] },
    { id: "rsi14", label: "RSI · 14 期", date: latestIndicator.date, value: latestIndicator.rsi14, history: recentIndicators.map((record) => record.rsi14), color: seriesColors.rsi14, reference: 50, unit: "", distanceUnit: "点", scale: [0, 100] },
    { id: "bias120", label: "BIAS · 120 期", date: latestIndicator.date, value: latestIndicator.bias120, history: recentIndicators.map((record) => record.bias120), color: seriesColors.bias120, reference: 0, unit: "%", distanceUnit: "百分点", scale: [-biasLimit, biasLimit] },
  ] satisfies Parameters<typeof KpiTiles>[0]["items"];
  const rangePosition = highestClose.close === lowestClose.close ? 50 : (latest.close - lowestClose.close) / (highestClose.close - lowestClose.close) * 100;

  return (
    <main className="dashboard">
      <div className="page-heading indicator-heading">
        <div>
          <h1>市场总览</h1>
          <div className="data-badge">历史数据 <span>／</span> 非实时行情</div>
        </div>
        <AlertWidget instrumentId="hsi" instrumentName="恒生指数（HSI）" posts={socialPosts} accounts={socialAccounts} focusPostId={focusAlertId} />
      </div>

      <section className="instrument-card" aria-labelledby="instrument-title">
        <div className="instrument-main">
          <div><div className="section-kicker">HANG SENG INDEX <span> / </span> HSI</div><h2 id="instrument-title">恒生指数</h2><p>香港 · 指数 · 日线</p></div>
        </div>
        <div className="latest-price">
          <div><span>日收盘价 <small>点</small></span><strong>{numberFormat.format(latest.close)}</strong><div className="price-sparkline"><Sparkline values={records.slice(-60).map((record) => record.close)} color={seriesColors.price} /><small>最近 60 个交易日</small></div></div>
          <div className="latest-change"><span>较前收盘</span><strong className={changeClass}>{change === null ? "—" : `${changeDirection}${signed(change)} 点`}</strong><small className={changeClass}>{changePercent === null ? "暂无可比较数据" : `${signed(changePercent)}%`}</small></div>
          <p>数据日期 <strong>{displayDate(latest.date)}</strong></p>
        </div>
        <div className="instrument-stats">
          <div><span>开盘</span><strong>{numberFormat.format(latest.open)}</strong></div>
          <div><span>当日最高</span><strong>{numberFormat.format(latest.high)}</strong></div>
          <div><span>当日最低</span><strong>{numberFormat.format(latest.low)}</strong></div>
          {latest.volume !== 0 && <div><span>成交量 <small>（原始数值）</small></span><strong>{volumeFormat.format(latest.volume)}</strong></div>}
        </div>
      </section>

      <KpiTiles items={kpis} />
      <p className="kpi-note">迷你走势：最近 60 条数据；刻度线为参考水平，并非买卖信号。BIAS 刻度根据近期绝对值自动调整。</p>

      <section className="panel breadth-panel" aria-labelledby="breadth-title">
        <div className="breadth-heading">
          <div>
            <h2 id="breadth-title">恒指市场宽度</h2>
            <p>成份股收盘价高于指定加权移动平均线（WMA）的比例</p>
          </div>
          <div className="breadth-meta">
            <span className="breadth-date">宽度数据截至 {displayDate(latestBreadth.date)}{latestBreadth.date < latest.date ? "（早于价格数据）" : latestBreadth.date > latest.date ? "（价格数据较早）" : ""}</span>
          </div>
        </div>
        <BreadthChart data={breadthRecords.map((record) => [
          Date.parse(`${record.date}T00:00:00Z`), record.breadth20, record.breadth50, record.breadth200,
        ])} />
        <p className="chart-note">背景色带：0–20% 红色、20–30% 浅红色、70–80% 浅绿色、80–100% 绿色。数据区间：{displayDate(breadthRecords[0].date)} — {displayDate(latestBreadth.date)}。来源：<a href="https://f10.org/index/hsi/" target="_blank" rel="noreferrer">F10 市场宽度指数</a>；与下方价格及技术指标数据相互独立，并非实时行情或买卖信号。</p>
      </section>

      <section className="panel chart-panel" aria-labelledby="trend-title">
        <div className="panel-heading">
          <div><h2 id="trend-title">日收盘价与技术指标走势</h2><p>恒生指数 <span className="separator">/</span> 收盘价、RSI（Wilder）及 BIAS；RSI 与 BIAS 数值截至 {displayDate(latestIndicator.date)}</p></div>
        </div>
        <PriceChart
          data={records.map((record) => [Date.parse(`${record.date}T00:00:00Z`), record.close])}
          indicatorStart={Date.parse(`${indicatorRecords[0].date}T00:00:00Z`)}
          latest={latestIndicator}
          indicatorData={records.map((record) => {
            const indicator = indicatorsByDate.get(record.date);
            return [Date.parse(`${record.date}T00:00:00Z`), indicator?.rsi7 ?? null, indicator?.rsi14 ?? null, indicator?.rsi30 ?? null, indicator?.bias60 ?? null, indicator?.bias120 ?? null];
          })}
        />
        <div className="chart-footer"><span>价格数据共 {volumeFormat.format(records.length)} 条</span></div>
        <p className="chart-note">指标数据：{displayDate(indicatorRecords[0].date)} — {displayDate(latestIndicator.date)}。RSI 的 20、30、70 和 80 为红绿阈值，50 及 BIAS 的 0% 为参考水平，并非买卖信号；缺少指标数据的日期不显示数值。</p>
      </section>

      <section className="panel chart-panel" aria-labelledby="volatility-title">
        <div className="panel-heading">
          <div><h2 id="volatility-title">恒指波幅指数</h2><p>恒生指数与恒指波幅指数（VHSI / ^HSIL）日线对比</p></div>
          <div className="hsahp-latest"><span>波幅数据截至 {displayDate(latestVolatility.date)}</span><strong>{numberFormat.format(latestVolatility.close)} 点</strong></div>
        </div>
        <VolatilityChart data={alignVolatilityData(records, volatilityRecords)} />
        <p className="chart-note">恒指波幅指数反映市场对未来约 30 日恒生指数波动率的预期。背景色带：18 点及以下为红色，25 点及以上为绿色；这些是参考水平，并非买卖信号。上、下图共用日期轴；缺失数据不作填补。波幅数据区间：{displayDate(volatilityRecords[0].date)} — {displayDate(latestVolatility.date)}；恒指数据区间：{displayDate(records[0].date)} — {displayDate(latest.date)}。波幅数据来源：<a href="https://finance.yahoo.com/quote/%5EHSIL/" target="_blank" rel="noreferrer">Yahoo Finance</a>；<a href="https://www.hsi.com.hk/eng/indexes/all-indexes/volatilityindex" target="_blank" rel="noreferrer">指数说明</a>。历史数据可能延迟，最新日值可能尚未收盘。</p>
      </section>

      <section className="panel chart-panel" aria-labelledby="hsahp-title">
        <div className="panel-heading">
          <div><h2 id="hsahp-title">AH 股溢价指数</h2><p>恒生沪深港通中国 AH 股溢价指数（HSAHP）</p></div>
          <div className="hsahp-latest"><span>最新数据 · {displayDate(latestHsahp.date)}</span><strong>{numberFormat.format(latestHsahp.hsahp)} 点</strong></div>
        </div>
        <HsahpChart data={alignHsahpData(hsahpRecords, records.map((record) => record.date))} />
        <p className="chart-note">背景色带：低于 100 点红色、100–120 点浅红色、150–160 点浅绿色、160 点以上绿色；120–150 点为无色参考区间。100 点代表平价，高于／低于 100 分别代表 A 股相对 H 股溢价／折价。区间仅供观察，非官方交易门槛或买卖信号。数据区间：{displayDate(hsahpRecords[0].date)} — {displayDate(latestHsahp.date)}。数据来源：<a href="https://www.hsi.com.hk/en-hk/indexes/all-indexes/" target="_blank" rel="noreferrer">恒生指数有限公司</a>；<a href="https://sc.macromicro.me/charts/28212/hk-cahpi" target="_blank" rel="noreferrer">MacroMicro 参考图表</a>。历史数据，非实时行情。</p>
      </section>

      <section className="data-summary" aria-label="市场数据摘要">
        <div className="summary-group range-group">
          <h2>全部数据区间的收盘价范围 <span>{displayDate(records[0].date)} — {displayDate(latest.date)}</span></h2>
          <div className="range-stats"><span>最低 {numberFormat.format(lowestClose.close)}（{displayDate(lowestClose.date)}）</span><strong>最新 {numberFormat.format(latest.close)} 点</strong><span>最高 {numberFormat.format(highestClose.close)}（{displayDate(highestClose.date)}）</span></div>
          <div className="range-bar" aria-hidden="true"><i style={{ left: `${rangePosition}%` }} /></div>
        </div>
      </section>
      <footer><span>数据来源：本地 data/hsi_20y_daily.json · data/hsi_indicators.json · data/hsi_breadth.json · data/hsi_volatility.json · data/hsahp.json</span><span>仅供市场分析参考，非实时行情或投资建议。</span></footer>
    </main>
  );
}
