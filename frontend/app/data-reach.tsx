"use client";

import { useEffect, useMemo, useState } from "react";
import PdfCanvasViewer from "./reports/pdf-canvas-viewer";
import type { DataReachBundle, DataReachReport } from "./data-reach-types";

function displayDate(value: string): string {
  return value.replaceAll("-", ".");
}

function reportTitle(report: DataReachReport): string {
  return `${report.title} · ${displayDate(report.publishedDate)}`;
}

export default function SpxDataReach({ bundle }: { bundle: DataReachBundle }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const reports = useMemo(
    () => [...bundle.reports].sort((a, b) => b.publishedDate.localeCompare(a.publishedDate)),
    [bundle.reports],
  );
  const selected = selectedId ? reports.find((report) => report.id === selectedId) ?? null : null;
  const selectedPdfUrl = selected ? `/indicators_dashboard/${selected.publicFile}` : "";

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedId(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <section className="panel data-reach-panel" aria-labelledby="spx-data-reach-title">
        <div className="panel-heading data-reach-heading">
          <div>
            <div className="section-kicker">DATA REACH <span>/</span> FUNDAMENTALS</div>
            <h2 id="spx-data-reach-title">Data Reach <span className="data-reach-title-cn">基本面数据专区</span></h2>
            <p>S&amp;P 500 基本面 · FactSet Earnings Insight 报告档案 · {reports.length} 篇 · 单位：EPS 同比增速 / 估值倍数</p>
          </div>
          <div className="data-reach-meta">
            <span className="data-reach-provider-badge">FactSet</span>
            {reports[0] && <span className="data-reach-latest">最新 · {displayDate(reports[0].publishedDate)}</span>}
          </div>
        </div>

        <div className="data-reach-grid">
          {reports.map((report) => {
            const pdfUrl = `/indicators_dashboard/${report.publicFile}`;
            return (
              <article className="data-reach-card" key={report.id} onClick={() => setSelectedId(report.id)}>
                <div className="data-reach-card-top">
                  <span className="data-reach-provider-badge small">FactSet</span>
                  <span className="data-reach-date">{displayDate(report.publishedDate)}</span>
                </div>
                <h3>{report.title} <span>{report.quarter}</span></h3>
                <div className="data-reach-tags" aria-label="报告标签">
                  {report.tags.map((tag) => <span key={tag}>{tag}</span>)}
                </div>
                <p className="data-reach-card-summary">
                  {report.summary.coreView.length > 160 ? `${report.summary.coreView.slice(0, 160).trimEnd()}…` : report.summary.coreView}
                </p>
                <div className="data-reach-card-foot">
                  <span className="data-reach-pages">{report.pages} 页 · PDF</span>
                  <div className="data-reach-card-actions">
                    <a className="btn btn-primary btn-small" href={pdfUrl} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>打开 PDF ↗</a>
                    <button type="button" className="btn btn-secondary btn-small" onClick={(event) => { event.stopPropagation(); setSelectedId(report.id); }}>查看详情 →</button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        <p className="chart-note">
          来源：FactSet Earnings Insight（John Butters, VP, Senior Earnings Analyst）提供的 5 篇 PDF。每张卡片标签由本页依据报告关键数据整理（如 FactSet / 季度 / EPS 增速 / P/E）；点击卡片查看核心观点、关键数据与页内 PDF 预览。报告版权归 FactSet 所有，仅供内部研究参考。
        </p>
      </section>

      {selected && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}>
          <div className="modal-card modal-viewer data-reach-modal" role="dialog" aria-modal="true" aria-labelledby="data-reach-detail-title">
            <div className="modal-head">
              <div>
                <div className="section-kicker">DATA REACH <span>/</span> FACT SET EARNINGS INSIGHT</div>
                <h2 id="data-reach-detail-title">{reportTitle(selected)}</h2>
              </div>
              <button type="button" className="icon-button" aria-label="关闭报告详情" onClick={() => setSelectedId(null)}>×</button>
            </div>
            <div className="report-detail-layout">
              <section className="document-viewer" aria-label="报告 PDF 预览">
                <div className="document-viewer-bar">
                  <span className="document-viewer-file">{selected.fileName}</span>
                  <div className="document-viewer-actions">
                    <a className="btn btn-secondary btn-small" href={selectedPdfUrl} target="_blank" rel="noreferrer">新标签打开 PDF ↗</a>
                    <a className="btn btn-secondary btn-small" href={selectedPdfUrl} download={selected.fileName}>下载 PDF</a>
                  </div>
                </div>
                <PdfCanvasViewer url={selectedPdfUrl} title={reportTitle(selected)} />
              </section>

              <aside className="report-analysis" aria-label="报告摘要与关键数据">
                <div className="identification-card data-reach-identification">
                  <div className="identification-main">
                    <span className="institution-badge large data-reach-factset-badge">FactSet</span>
                    <div>
                      <small>基本面数据来源</small>
                      <strong>FactSet</strong>
                      <span>Earnings Insight · {selected.quarter} 标普 500 盈利追踪</span>
                    </div>
                  </div>
                  <div className="report-summary-block">
                    <div className="report-summary-heading">
                      <span>REPORT SUMMARY</span>
                      <small>{displayDate(selected.publishedDate)}</small>
                    </div>
                    <p className="report-summary-core"><strong>核心观点</strong>{selected.summary.coreView}</p>
                    <div className="report-summary-products">
                      <strong>关键数据与观点</strong>
                      <ul>
                        {selected.summary.points.map((point, index) => <li key={`${point.slice(0, 20)}-${index}`}>{point}</li>)}
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="data-reach-tags data-reach-modal-tags" aria-label="报告标签">
                  {selected.tags.map((tag) => <span key={tag}>{tag}</span>)}
                </div>

                <dl className="data-reach-key-metrics" aria-label="关键指标">
                  {selected.keyMetrics.map((metric) => (
                    <div key={metric.label}>
                      <dt>{metric.label}</dt>
                      <dd>{metric.value}</dd>
                    </div>
                  ))}
                </dl>

                <dl className="report-facts">
                  <div><dt>来源</dt><dd>FactSet Research Systems</dd></div>
                  <div><dt>发布日期</dt><dd>{displayDate(selected.publishedDate)}</dd></div>
                  <div><dt>报告季度</dt><dd>{selected.quarter}</dd></div>
                  <div><dt>页数</dt><dd>{selected.pages} 页</dd></div>
                  <div><dt>文件名</dt><dd>{selected.fileName}</dd></div>
                </dl>

                <div className="report-analysis-foot">
                  <span>Data Reach · 基本面数据专区 · 仅供内部研究参考</span>
                  <button type="button" className="btn btn-primary" onClick={() => setSelectedId(null)}>关闭</button>
                </div>
              </aside>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
