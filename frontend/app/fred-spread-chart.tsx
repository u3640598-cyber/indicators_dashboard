"use client";

import { Highcharts, StockChart } from "@highcharts/react/Stock";
import type { ChartOptions } from "@highcharts/react/Stock";
import { LineSeries } from "@highcharts/react/series/Line";
import { Accessibility } from "@highcharts/react/modules/Accessibility";
import type { Chart } from "highcharts";
import { useState } from "react";
import { seriesColors, thresholdBandColors, thresholdColors } from "./series-colors";
import VisibleRange from "./visible-range";

const LINE_COLOR = seriesColors.hsahp;

const options: ChartOptions = {
  chart: {
    animation: false,
    backgroundColor: "transparent",
    style: { fontFamily: 'Arial, "PingFang SC", "Microsoft YaHei", sans-serif' },
  },
  title: { text: undefined },
  time: { timezone: "UTC" },
  lang: {
    locale: "zh-CN",
    accessibility: {
      chartContainerLabel: "美国国债 10 年减 2 年利差走势",
      graphicContainerLabel: "10Y-2Y 美债利差交互走势图",
      defaultChartTitle: "美国国债 10Y-2Y 利差走势",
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
  },
  yAxis: {
    title: { text: "利差（百分点）" },
    labels: { format: "{value}%", style: { color: "#000000" } },
    opposite: false,
    gridLineColor: "#e2e4e8",
    softMin: 0,
    softMax: 0,
    plotBands: [
      { from: -10, to: 0, color: thresholdBandColors.red },
    ],
    plotLines: [
      { value: 0, color: thresholdColors.red, width: 1.5, zIndex: 2, label: { text: "0 · 倒挂", align: "right", x: -4, style: { color: "#8f1d18" } } },
    ],
  },
  tooltip: {
    split: false,
    animation: false,
    formatter() {
      if (typeof this.y !== "number") return false;
      return `<b>${Highcharts.dateFormat("%Y.%m.%d", this.x)}</b><br/>10Y–2Y 美债利差: <b>${Highcharts.numberFormat(this.y, 2)} 个百分点</b><br/><span style="color:#6b7280">${this.y < 0 ? "收益率曲线倒挂（10Y &lt; 2Y）" : "正利差（10Y &gt; 2Y）"}</span>`;
    },
  },
  navigator: {
    height: 28,
    series: { color: LINE_COLOR, lineColor: LINE_COLOR, dataGrouping: { enabled: false } },
  },
  plotOptions: { series: { animation: false, dataGrouping: { enabled: false }, connectNulls: false } },
};

export default function FredSpreadChart({ data }: { data: [number, number][] }) {
  const [chart, setChart] = useState<Chart | null>(null);
  return (
    <>
      {chart && <VisibleRange chart={chart} />}
      <div className="chart-shell" aria-busy={!chart}>
        {!chart && <div className="chart-loading-message" role="status">正在加载 10Y–2Y 美债利差图表…</div>}
        <StockChart options={options} callback={setChart} containerProps={{ className: `hsahp-chart fred-chart${chart ? "" : " stock-chart-loading"}` }}>
          <Accessibility
            description="美国国债 10 年期收益率减去 2 年期收益率的日度利差，单位为百分点。低于 0 的区域以红色背景标示为收益率曲线倒挂；负值并不必然预示衰退，仅供观察。"
            point={{ dateFormat: "%Y年%m月%d日", valueDecimals: 2, valueSuffix: " 个百分点" }}
            series={{ pointDescriptionEnabledThreshold: 500 }}
          />
          <LineSeries name="10Y–2Y 美债利差" data={data} color={LINE_COLOR} options={{ id: "fred-t10y2y", lineWidth: 1.5, showInNavigator: true }} />
        </StockChart>
      </div>
    </>
  );
}
