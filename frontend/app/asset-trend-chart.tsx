"use client";

import { Highcharts, StockChart } from "@highcharts/react/Stock";
import { LineSeries } from "@highcharts/react/series/Line";
import { Accessibility } from "@highcharts/react/modules/Accessibility";
import type { ChartOptions } from "@highcharts/react/Stock";
import type { Chart, SVGElement } from "highcharts";
import { useMemo, useState } from "react";
import { seriesColors, thresholdBandColors, thresholdColors } from "./series-colors";
import VisibleRange from "./visible-range";
import { lineWidthForRange } from "./chart-range";

type AssetTrendChartProps = {
  name: string;
  shortName: string;
  unitLabel: string;
  data: [number, number][];
  indicatorData: [number, number | null, number | null, number | null, number | null, number | null][];
  indicatorStart: number;
  latest: Record<"rsi7" | "rsi14" | "rsi30" | "bias60" | "bias120", number>;
};

Highcharts.setOptions({
  lang: { rangeSelectorZoom: "时间范围" },
});

const indicatorPanes = [{ top: 52, height: 22 }, { top: 78, height: 22 }] as const;
const missingBands = new WeakMap<Chart, { rect: SVGElement; label: SVGElement }[]>();

function updateIndicatorCoverage(chart: Chart, indicatorStart: number) {
  let bands = missingBands.get(chart);
  if (!bands) {
    const group = chart.renderer.g("missing-indicators").attr({ zIndex: 2, "aria-hidden": "true" }).css({ pointerEvents: "none" }).add();
    bands = [1, 2].map(() => ({
      rect: chart.renderer.rect().attr({ fill: "#f1f2f5" }).add(group),
      label: chart.renderer.text("指标数据未覆盖", 0, 0).css({ color: "#000000", fontSize: "11px" }).add(group),
    }));
    missingBands.set(chart, bands);
  }
  const left = chart.plotLeft;
  const right = left + chart.plotWidth;
  const end = Math.max(left, Math.min(right, chart.xAxis[0].toPixels(indicatorStart)));
  bands.forEach((band, index) => {
    const width = end - left;
    const pane = indicatorPanes[index];
    const top = chart.plotTop + chart.plotHeight * pane.top / 100;
    const height = chart.plotHeight * pane.height / 100;
    band.rect.attr({ x: left, y: top, width, height, visibility: width > 0 ? "visible" : "hidden" });
    band.label.attr({ x: left + 6, y: top + 16, visibility: width >= 100 ? "visible" : "hidden" });
  });
}

function updateLineWidths(chart: Chart, min: number, max: number) {
  const years = (max - min) / (365.25 * 24 * 60 * 60 * 1000);
  const widths = years <= 2 ? [2, 1.5, 1.75, 2] : years <= 10 ? [1.5, 1.25, 1.5, 1.75] : [1, 0.75, 1, 1.25];
  let changed = false;
  for (const series of chart.series) {
    const id = series.options.id;
    const width = id === "price" || id === "bias60" || id === "bias120"
      ? lineWidthForRange(min, max)
      : id === "rsi7"
        ? widths[1]
        : id === "rsi14"
          ? widths[2]
          : id === "rsi30"
            ? widths[3]
            : undefined;
    if (width !== undefined && series.options.type === "line" && series.options.lineWidth !== width) {
      series.update({ type: "line", lineWidth: width }, false);
      changed = true;
    }
  }
  if (changed) chart.redraw(false);
}

const seriesStyles = [
  { id: "price", suffix: "" },
  { id: "rsi7", suffix: "" },
  { id: "rsi14", suffix: "" },
  { id: "rsi30", suffix: "" },
  { id: "bias60", suffix: "%" },
  { id: "bias120", suffix: "%" },
] as const;

const indicatorGroups = [
  { name: "RSI", items: [{ id: "rsi7", period: 7 }, { id: "rsi14", period: 14 }, { id: "rsi30", period: 30 }] },
  { name: "BIAS", items: [{ id: "bias60", period: 60 }, { id: "bias120", period: 120 }] },
] as const;

function buildOptions({ name, unitLabel, indicatorStart }: Pick<AssetTrendChartProps, "name" | "unitLabel" | "indicatorStart">): ChartOptions {
  return {
    chart: {
      animation: false,
      alignTicks: false,
      backgroundColor: "transparent",
      events: {
        load() {
          const { min, max } = this.xAxis[0];
          if (min !== undefined && max !== undefined) updateLineWidths(this, min, max);
        },
        render() { updateIndicatorCoverage(this, indicatorStart); },
      },
      style: { fontFamily: 'Arial, "PingFang SC", "Microsoft YaHei", sans-serif' },
    },
    title: { text: undefined },
    time: { timezone: "UTC" },
    lang: {
      locale: "zh-CN",
      accessibility: {
        chartContainerLabel: `${name}日收盘价、RSI 与 BIAS 走势`,
        graphicContainerLabel: "交互走势图",
        defaultChartTitle: `${name}日收盘价、RSI 与 BIAS 走势`,
        rangeSelector: { dropdownLabel: "选择时间范围" },
        navigator: { groupLabel: "时间范围导航", handleLabel: "调整时间范围" },
        screenReaderSection: { endOfChartMarker: "交互图表结束。" },
      },
    },
    rangeSelector: {
      selected: 1,
      inputEnabled: false,
      buttons: [
        { type: "month", count: 1, text: "1个月", title: "查看近一个月" },
        { type: "year", count: 1, text: "1年", title: "查看近一年" },
        { type: "year", count: 5, text: "5年", title: "查看近五年" },
        { type: "year", count: 10, text: "10年", title: "查看近十年" },
        { type: "all", text: "全部", title: "查看全部区间" },
      ],
      buttonTheme: {
        fill: "#f1f2f5", stroke: "#d0d5df", "stroke-width": 1, r: 2,
        style: { color: "#000000", fontSize: "12px" },
        states: { select: { fill: "#012551", stroke: "#ffbd1a", "stroke-width": 2, style: { color: "#ffffff", fontWeight: "bold" } } },
      },
      labelStyle: { color: "#000000" },
    },
    xAxis: {
      type: "datetime",
      crosshair: true,
      labels: { style: { color: "#000000" } },
      events: { afterSetExtremes(event) { updateLineWidths(this.chart, event.min, event.max); } },
    },
    yAxis: [
      {
        title: { text: unitLabel.trim() || "价格" },
        labels: { format: "{value:,.0f}", style: { color: "#000000" } },
        gridLineColor: "#e2e4e8",
        opposite: false,
        offset: 0,
        top: "0%",
        height: "48%",
      },
      {
        title: { text: "RSI" },
        labels: { style: { color: "#000000" } },
        gridLineColor: "#e2e4e8",
        opposite: false,
        offset: 0,
        top: `${indicatorPanes[0].top}%`,
        height: `${indicatorPanes[0].height}%`,
        min: 0,
        max: 100,
        tickPositions: [0, 20, 30, 50, 70, 80, 100],
        plotBands: [
          { from: 0, to: 20, color: thresholdBandColors.red },
          { from: 20, to: 30, color: thresholdBandColors.redLight },
          { from: 70, to: 80, color: thresholdBandColors.greenLight },
          { from: 80, to: 100, color: thresholdBandColors.green },
        ],
        plotLines: [
          { value: 20, color: thresholdColors.red, width: 1.5, zIndex: 2 },
          { value: 30, color: thresholdColors.redLight, width: 1.5, dashStyle: "Dash", zIndex: 2 },
          { value: 50, color: "#868686", width: 1, dashStyle: "Dash", zIndex: 2 },
          { value: 70, color: thresholdColors.greenLight, width: 1.5, dashStyle: "Dash", zIndex: 2 },
          { value: 80, color: thresholdColors.green, width: 1.5, zIndex: 2 },
        ],
      },
      {
        title: { text: "BIAS (%)" },
        labels: { format: "{value}%", style: { color: "#000000" } },
        gridLineColor: "#e2e4e8",
        opposite: false,
        offset: 0,
        top: `${indicatorPanes[1].top}%`,
        height: `${indicatorPanes[1].height}%`,
        softMin: 0,
        softMax: 0,
        startOnTick: false,
        endOnTick: false,
        tickPixelInterval: 40,
        plotLines: [{ value: 0, color: "#868686", width: 1, zIndex: 2 }],
      },
    ],
    tooltip: {
      shared: true,
      split: false,
      animation: false,
      formatter() {
        const points = this.points ?? [this];
        const rows = seriesStyles.flatMap(({ id, suffix }) => {
          const point = points.find((item) => item.series.options.id === id);
          if (!point || typeof point.y !== "number") return [];
          const valueSuffix = id === "price" ? unitLabel : suffix;
          return [`<span style="color:${seriesColors[id === "price" ? "price" : id]}">●</span> ${point.series.name}: <b>${Highcharts.numberFormat(point.y, 2)}${valueSuffix}</b>`];
        });
        return `<b>${Highcharts.dateFormat("%Y.%m.%d", this.x)}</b><br/>${rows.join("<br/>")}`;
      },
      positioner(labelWidth, labelHeight) {
        const chart = this.chart;
        const bounds = chart.container.getBoundingClientRect();
        const visibleTop = Math.max(0, 8 - bounds.top);
        const visibleBottom = Math.min(chart.chartHeight, window.innerHeight - bounds.top - 8);
        return {
          x: Math.max(chart.plotLeft, chart.plotLeft + chart.plotWidth - labelWidth - 8),
          y: Math.max(0, Math.min(Math.max(chart.plotTop + 8, visibleTop), visibleBottom - labelHeight)),
        };
      },
    },
    navigator: {
      height: 28,
      series: { color: "#0a479f", lineColor: "#0a479f", dataGrouping: { enabled: false } },
    },
    plotOptions: { series: { animation: false, dataGrouping: { enabled: false } } },
  };
}

function IndicatorControls({ chart, latest }: { chart: Chart | null; latest: AssetTrendChartProps["latest"] }) {
  const [visible, setVisible] = useState({ rsi7: true, rsi14: true, rsi30: true, bias60: true, bias120: true });
  return (
    <div className="indicator-controls">
      <span className="legend-heading">图例 / 显示指标</span>
      <span className="price-legend"><i className="price-swatch" aria-hidden="true" />日收盘价</span>
      {indicatorGroups.map((group) => (
        <fieldset key={group.name}>
          <legend>显示 {group.name} 周期</legend>
          {group.items.map(({ id, period }) => (
            <label key={id}>
              <input
                type="checkbox"
                aria-label={`${group.name}（${period}）`}
                checked={visible[id]}
                disabled={!chart}
                onChange={(event) => {
                  const checked = event.target.checked;
                  if (!chart) throw new Error("Chart is not ready");
                  const series = chart.series.find((item) => item.options.id === id);
                  if (!series) throw new Error(`Missing ${group.name} ${period} chart series`);
                  series.setVisible(checked);
                  chart.tooltip.hide(0);
                  setVisible((current) => ({ ...current, [id]: checked }));
                }}
              />
              <i className={`${id}-swatch`} style={{ color: seriesColors[id] }} aria-hidden="true" />
              {group.name}（{period}）
              <strong style={{ color: seriesColors[id] }}>{Highcharts.numberFormat(latest[id], 2)}{group.name === "BIAS" ? "%" : ""}</strong>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  );
}

export default function AssetTrendChart({ name, shortName, unitLabel, data, indicatorData, indicatorStart, latest }: AssetTrendChartProps) {
  const [chart, setChart] = useState<Chart | null>(null);
  const chartOptions = useMemo<ChartOptions>(() => buildOptions({ name, unitLabel, indicatorStart }), [name, unitLabel, indicatorStart]);
  return (
    <>
      <IndicatorControls chart={chart} latest={latest} />
      {chart && <VisibleRange chart={chart} />}
      <div className="chart-shell" aria-busy={!chart}>
        {!chart && <div className="chart-loading-message" role="status">正在加载图表…</div>}
        <StockChart options={chartOptions} callback={setChart} containerProps={{ className: `stock-chart${chart ? "" : " stock-chart-loading"}` }}>
          <Accessibility
            description={`${name}日收盘价、RSI（7、14、30）及 BIAS（60、120）。RSI 图表以红色标示 0–20 和 20–30 区间，以绿色标示 70–80 和 80–100 区间。三个图表共用时间轴，可使用时间范围按钮或导航器查看不同区间。`}
            screenReaderSection={{
              beforeChartFormat: `<p>${name}日收盘价、RSI（7、14、30）及 BIAS（60、120），共用时间轴。RSI 的 20、30、70 和 80 为红绿阈值，50 及 BIAS 的 0% 为参考水平，并非买卖信号。</p>`,
            }}
            point={{ dateFormat: "%Y年%m月%d日", valueDecimals: 2 }}
            series={{ pointDescriptionEnabledThreshold: 500 }}
          />
          <LineSeries name="日收盘价" data={data} color={seriesColors.price} options={{ id: "price", lineWidth: 1, showInNavigator: true, tooltip: { valueSuffix: unitLabel }, accessibility: { point: { valueSuffix: unitLabel } } }} />
          <LineSeries name="RSI（7）" data={indicatorData.map(([date, value]): [number, number | null] => [date, value])} color={seriesColors.rsi7} options={{ id: "rsi7", yAxis: 1, showInNavigator: false, connectNulls: false, lineWidth: 0.75, dashStyle: "ShortDash" }} />
          <LineSeries name="RSI（14）" data={indicatorData.map(([date, , value]): [number, number | null] => [date, value])} color={seriesColors.rsi14} options={{ id: "rsi14", yAxis: 1, showInNavigator: false, connectNulls: false, lineWidth: 1 }} />
          <LineSeries name="RSI（30）" data={indicatorData.map(([date, , , value]): [number, number | null] => [date, value])} color={seriesColors.rsi30} options={{ id: "rsi30", yAxis: 1, showInNavigator: false, connectNulls: false, lineWidth: 1.25, dashStyle: "ShortDot" }} />
          <LineSeries name="BIAS（60）" data={indicatorData.map(([date, , , , value]): [number, number | null] => [date, value])} color={seriesColors.bias60} options={{ id: "bias60", yAxis: 2, showInNavigator: false, connectNulls: false, lineWidth: 1, tooltip: { valueSuffix: "%" }, accessibility: { point: { valueSuffix: "%" } } }} />
          <LineSeries name="BIAS（120）" data={indicatorData.map(([date, , , , , value]): [number, number | null] => [date, value])} color={seriesColors.bias120} options={{ id: "bias120", yAxis: 2, showInNavigator: false, connectNulls: false, lineWidth: 1, dashStyle: "ShortDash", tooltip: { valueSuffix: "%" }, accessibility: { point: { valueSuffix: "%" } } }} />
        </StockChart>
      </div>
      <div className="chart-footer"><span>{shortName} · 价格数据共 {new Intl.NumberFormat("zh-CN").format(data.length)} 条</span></div>
    </>
  );
}
