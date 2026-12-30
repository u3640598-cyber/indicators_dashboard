"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  classifyInstitution,
  extractReportMetadata,
  type InstitutionIdentification,
} from "./institution-classifier";
import { parseReportFile } from "./report-file-parser";
import PdfCanvasViewer from "./pdf-canvas-viewer";
import TagRows from "../insights/tag-rows";
import { buildReportFallbackInsights, classifyReportSide, type ReportInsights, type ReportSide } from "../insights/tagging";
import {
  DEFAULT_REPORT_ENDPOINTS,
  DEFAULT_REPORT_API_SETTINGS,
  type DemoReportBundle,
  type LibraryReport,
  type RawReportInput,
  type ReportApiProvider,
  type ReportApiSettings,
  type ReportSourceKind,
} from "./reports-types";
import {
  fetchReportApi,
  friendlyReportApiError,
  providerName,
  readStoredReportSettings,
  resolvedEndpoint,
  saveStoredReportSettings,
} from "./reports-api";

type Status = { kind: "idle" | "loading" | "success" | "error" | "warning"; message: string };

function displayDate(value: string | null | undefined): string {
  if (!value) return "日期未注明";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.replaceAll("-", ".");
  return value;
}

function newId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createLibraryReport(
  raw: RawReportInput,
  sourceKind: ReportSourceKind,
  sourceLabel: string,
  id?: string,
  file?: { url: string | null; kind: "pdf" | "text" | null },
): LibraryReport {
  const metadata = extractReportMetadata(raw.text, raw.fileName ?? "");
  return {
    id: id ?? newId(sourceKind),
    title: raw.title.trim() || metadata.title,
    fileName: raw.fileName ?? null,
    publishedDate: raw.publishedDate ?? metadata.publishedDate,
    pages: raw.pages ?? null,
    reportType: raw.reportType ?? metadata.reportType,
    excerpt: metadata.excerpt,
    text: raw.text,
    fileUrl: file?.url ?? null,
    fileKind: file?.kind ?? null,
    summary: null,
    tags: null,
    side: null,
    department: null,
    sourceKind,
    sourceLabel,
    url: raw.url ?? null,
    providedInstitution: raw.providedInstitution ?? null,
    addedAt: new Date().toISOString(),
  };
}

type EffectiveIdentification = InstitutionIdentification & {
  recognized: boolean;
  fromApiMetadata: boolean;
  displayConfidence: number | null;
};

function effectiveIdentification(report: LibraryReport, classification: InstitutionIdentification): EffectiveIdentification {
  if (classification.institutionId) {
    return { ...classification, recognized: true, fromApiMetadata: false, displayConfidence: classification.confidence };
  }
  if (report.providedInstitution) {
    return {
      ...classification,
      name: report.providedInstitution,
      shortName: report.providedInstitution.slice(0, 18),
      category: "API 返回的 source / publisher",
      confidence: 0,
      evidence: ["识别 Agent 未在内置机构规则中匹配到该来源，暂以 API 返回的 source / publisher 字段作为来源标注。"],
      recognized: false,
      fromApiMetadata: true,
      displayConfidence: null,
    };
  }
  return { ...classification, recognized: false, fromApiMetadata: false, displayConfidence: null };
}

function confidenceText(item: EffectiveIdentification): string {
  if (item.fromApiMetadata) return "API 标注";
  if (!item.recognized) return "未识别";
  return `${Math.round(item.confidence * 100)}%`;
}

function reportStats(reports: LibraryReport[], identifications: Map<string, EffectiveIdentification>) {
  const institutions = new Set<string>();
  let recognized = 0;
  for (const report of reports) {
    const identification = identifications.get(report.id);
    if (!identification) continue;
    if (identification.recognized) recognized += 1;
    if (identification.name && identification.name !== "未识别机构") institutions.add(identification.name);
  }
  return { total: reports.length, institutions: institutions.size, recognized };
}

export default function ReportsView({ bundle }: { bundle: DemoReportBundle }) {
  const initialReports = useMemo<LibraryReport[]>(() =>
    bundle.reports.map((report) => ({
      id: report.id,
      title: report.title,
      fileName: report.fileName,
      publishedDate: report.publishedDate,
      pages: report.pages,
      reportType: report.reportType,
      excerpt: report.excerpt.length > 460 ? `${report.excerpt.slice(0, 460)}…` : report.excerpt,
      text: report.excerpt,
      fileUrl: report.publicFile ? `/indicators_dashboard/${report.publicFile}` : null,
      fileKind: report.publicFile ? "pdf" : "text",
      summary: report.summary ?? null,
      tags: report.tags ?? null,
      side: report.side ?? null,
      department: report.department ?? null,
      sourceKind: "demo",
      sourceLabel: "Demo 内置 PDF · 可直接预览",
      url: report.url ?? null,
      providedInstitution: null,
      addedAt: bundle.meta.generatedAt,
    })), [bundle]);

  const [reports, setReports] = useState<LibraryReport[]>(initialReports);
  const [query, setQuery] = useState("");
  const [institutionFilter, setInstitutionFilter] = useState("all");
  const [sideFilter, setSideFilter] = useState<"all" | ReportSide>("all");
  const [addMode, setAddMode] = useState<"api" | "upload" | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [apiSettings, setApiSettings] = useState<ReportApiSettings>(DEFAULT_REPORT_API_SETTINGS);
  const [apiForm, setApiForm] = useState<ReportApiSettings>(DEFAULT_REPORT_API_SETTINGS);
  const [apiStatus, setApiStatus] = useState<Status>({ kind: "idle", message: "" });
  const [uploadStatus, setUploadStatus] = useState<Status>({ kind: "idle", message: "" });
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const blobUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const stored = readStoredReportSettings();
    setApiSettings(stored);
    setApiForm(stored);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedId(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => () => {
    for (const url of blobUrlsRef.current) URL.revokeObjectURL(url);
    blobUrlsRef.current = [];
  }, []);

  const classified = useMemo(() =>
    reports.map((report) => {
      const classification = effectiveIdentification(report, classifyInstitution(report.text, report.fileName ?? ""));
      const insights: ReportInsights = report.summary && report.tags
        ? { summary: report.summary, tags: report.tags, source: "curated" }
        : buildReportFallbackInsights(report.text);
      const sideInfo = report.side && report.department
        ? { side: report.side, department: report.department, source: "curated" as const }
        : classifyReportSide(report.text, report.fileName ?? "", classification.institutionId ?? "", report.reportType);
      return { report, classification, insights, sideInfo };
    }), [reports]);

  const identificationById = useMemo(() => new Map(classified.map((item) => [item.report.id, item.classification])), [classified]);
  const stats = useMemo(() => reportStats(reports, identificationById), [reports, identificationById]);
  const institutionOptions = useMemo(() => {
    const names = new Set<string>();
    for (const item of classified) {
      if (item.classification.name && item.classification.name !== "未识别机构") names.add(item.classification.name);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [classified]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return classified.filter(({ report, classification, sideInfo }) => {
      if (institutionFilter !== "all" && classification.name !== institutionFilter) return false;
      if (sideFilter !== "all" && sideInfo.side !== sideFilter) return false;
      if (!q) return true;
      return [report.title, report.fileName ?? "", report.reportType, report.excerpt, classification.name]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [classified, institutionFilter, query, sideFilter]);
  const sideCounts = useMemo(() => ({
    all: classified.length,
    Buyside: classified.filter((item) => item.sideInfo.side === "Buyside").length,
    Sellside: classified.filter((item) => item.sideInfo.side === "Sellside").length,
  }), [classified]);

  const selectedItem = selectedId ? classified.find((item) => item.report.id === selectedId) ?? null : null;

  function chooseProvider(provider: ReportApiProvider) {
    setApiStatus({ kind: "idle", message: "" });
    setApiForm((current) => ({
      ...current,
      provider,
      endpoint: provider === "demo"
        ? ""
        : provider === "custom"
          ? (current.provider === "custom" ? current.endpoint : "")
          : DEFAULT_REPORT_ENDPOINTS[provider],
    }));
  }

  function persistApiForm() {
    const next: ReportApiSettings = {
      ...apiForm,
      endpoint: apiForm.endpoint.trim(),
      apiKey: apiForm.apiKey.trim(),
      proxyUrl: apiForm.proxyUrl.trim().replace(/\/+$/, ""),
    };
    setApiForm(next);
    setApiSettings(next);
    saveStoredReportSettings(next);
    return next;
  }

  async function loadFromApi() {
    if (apiForm.provider === "demo") {
      setReports(initialReports);
      setInstitutionFilter("all");
      setQuery("");
      setApiStatus({ kind: "success", message: `已重新载入 ${initialReports.length} 份内置报告。` });
      return;
    }
    const saved = persistApiForm();
    setApiStatus({ kind: "loading", message: `正在请求 ${providerName(saved.provider)}${saved.proxyUrl ? "（经由代理）" : ""}…` });
    try {
      const rawReports = await fetchReportApi(saved);
      const providerKey = saved.provider;
      const added: LibraryReport[] = [];
      let recognizedCount = 0;
      for (const raw of rawReports) {
        const file = raw.url && /\.pdf(?:\?|$)/i.test(raw.url) ? { url: raw.url, kind: "pdf" as const } : undefined;
        const report = createLibraryReport(raw, "api", `${providerName(saved.provider)}${raw.providedInstitution ? ` · ${raw.providedInstitution}` : ""}`, undefined, file);
        added.push(report);
        if (classifyInstitution(raw.text, raw.fileName ?? "").institutionId) recognizedCount += 1;
      }
      setReports((current) => [...added, ...current]);
      setInstitutionFilter("all");
      setQuery("");
      setApiStatus({
        kind: "success",
        message: `已从 ${providerName(saved.provider)} 获取 ${added.length} 份报告，其中 ${recognizedCount} 份自动识别到机构；已加入顶部报告库（API 来源：${providerKey}）。`,
      });
      setAddMode("api");
    } catch (error) {
      setApiStatus({ kind: "error", message: friendlyReportApiError(error) });
    }
  }

  async function handleFiles(files: File[]) {
    if (files.length === 0) return;
    setUploading(true);
    setUploadStatus({ kind: "loading", message: `正在本地解析 ${files.length} 个文件…` });
    const added: LibraryReport[] = [];
    const notes: string[] = [];
    const errors: string[] = [];
    for (const file of files) {
      try {
        const parsed = await parseReportFile(file);
        const metadata = extractReportMetadata(parsed.text, file.name);
        const classification = classifyInstitution(parsed.text, file.name);
        const raw: RawReportInput = {
          title: metadata.title,
          text: parsed.text,
          fileName: file.name,
          publishedDate: metadata.publishedDate,
          pages: parsed.pages,
          reportType: metadata.reportType,
        };
        let fileUrl: string | null = null;
        let fileKind: "pdf" | "text" | null = null;
        if (parsed.format === "pdf") {
          fileUrl = URL.createObjectURL(file);
          blobUrlsRef.current.push(fileUrl);
          fileKind = "pdf";
        } else {
          fileKind = "text";
        }
        const report = createLibraryReport(raw, "upload", `本地上传 · ${file.name}`, newId("upload"), { url: fileUrl, kind: fileKind });
        added.push(report);
        const institution = classification.institutionId
          ? `${classification.name}（${Math.round(classification.confidence * 100)}%）`
          : "未识别机构";
        notes.push(`${file.name} → ${institution}`);
      } catch (error) {
        errors.push(`${file.name}：${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (added.length > 0) {
      setReports((current) => [...added, ...current]);
      setInstitutionFilter("all");
      setQuery("");
    }
    const kind: Status["kind"] = errors.length > 0 ? (added.length > 0 ? "warning" : "error") : "success";
    const messageParts: string[] = [];
    if (notes.length > 0) messageParts.push(`已解析 ${notes.length} 份：${notes.join("；")}。`);
    if (errors.length > 0) messageParts.push(`失败：${errors.join("；")}`);
    if (notes.length > 0) messageParts.push("上传内容仅保存在当前浏览器会话，刷新页面后清空。");
    setUploadStatus({ kind, message: messageParts.join(" ") });
    setUploading(false);
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragActive(false);
    if (event.dataTransfer.files?.length) void handleFiles(Array.from(event.dataTransfer.files));
  }

  return (
    <main className="dashboard view-dashboard reports-view">
      <div className="view-head">
        <div>
          <div className="section-kicker">PERSPECTIVES <span> / </span> REPORT VIEW</div>
          <h1>Report View</h1>
          <p className="view-subtitle">机构研报库 · 支持从 API 获取或本地上传，并由本地机构识别 Agent 自动判断研报来源机构。</p>
        </div>
        <div className="view-actions">
          <span className="source-badge source-agent"><i aria-hidden="true" />机构识别 Agent · 本地运行</span>
          <button type="button" className={`btn ${addMode === "api" ? "btn-primary" : "btn-secondary"}`} onClick={() => setAddMode(addMode === "api" ? null : "api")}>
            从 API 获取
          </button>
          <button type="button" className={`btn ${addMode === "upload" ? "btn-primary" : "btn-secondary"}`} onClick={() => setAddMode(addMode === "upload" ? null : "upload")}>
            上传报告
          </button>
        </div>
      </div>

      {addMode === "api" && (
        <section className="add-panel" aria-labelledby="report-api-panel-title">
          <div className="add-panel-head">
            <div>
              <div className="section-kicker">REPORT SOURCE · API</div>
              <h2 id="report-api-panel-title">通过 API 获取报告</h2>
              <p>选择内置数据源，或填入任意能返回 JSON 列表的研报/新闻 API。填入的 key 仅保存在当前浏览器 localStorage。</p>
            </div>
            <button type="button" className="icon-button" aria-label="关闭 API 面板" onClick={() => setAddMode(null)}>×</button>
          </div>
          <div className="provider-pills" role="group" aria-label="报告 API 类型">
            {([
              ["demo", "Demo 内置报告"],
              ["custom", "自定义 JSON API"],
              ["fmp", "FMP 新闻 API"],
              ["alphavantage", "Alpha Vantage 新闻 API"],
            ] as const).map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={`provider-pill${apiForm.provider === value ? " active" : ""}`}
                aria-pressed={apiForm.provider === value}
                onClick={() => chooseProvider(value)}
              >
                {label}
              </button>
            ))}
          </div>

          {apiForm.provider === "demo" ? (
            <div className="api-demo-box">
              <p>内置 {bundle.reports.length} 份 Demo 报告（来自你提供的 PDF 首页摘录）。切换其他来源可测试自定义 API；内置报告始终保留在报告库中。</p>
              <button type="button" className="btn btn-secondary" onClick={loadFromApi}>重新载入内置报告</button>
            </div>
          ) : (
            <form className="report-api-form" onSubmit={(event) => { event.preventDefault(); void loadFromApi(); }}>
              <div className="form-grid">
                <label className="form-field form-field-wide">
                  <span>Endpoint URL</span>
                  <input
                    type="url"
                    required
                    value={apiForm.endpoint}
                    onChange={(event) => setApiForm((current) => ({ ...current, endpoint: event.target.value }))}
                    placeholder={apiForm.provider === "custom" ? "https://your-report-api.example/reports" : resolvedEndpoint(apiForm)}
                    spellCheck={false}
                  />
                </label>
                {apiForm.provider === "custom" && (
                  <label className="form-field">
                    <span>认证方式</span>
                    <select
                      value={apiForm.authMode}
                      onChange={(event) => setApiForm((current) => ({ ...current, authMode: event.target.value as ReportApiSettings["authMode"] }))}
                    >
                      <option value="bearer">Authorization: Bearer token</option>
                      <option value="x-api-key">X-API-Key 请求头</option>
                      <option value="query-apikey">Query 参数 apikey</option>
                      <option value="none">无需认证</option>
                    </select>
                  </label>
                )}
                {!(apiForm.provider === "custom" && apiForm.authMode === "none") && (
                  <label className="form-field">
                    <span>{apiForm.provider === "custom" ? "API Key（可选）" : "API Key"}</span>
                    <input
                      type="password"
                      value={apiForm.apiKey}
                      onChange={(event) => setApiForm((current) => ({ ...current, apiKey: event.target.value }))}
                      placeholder={apiForm.provider === "custom" ? "按所选认证方式使用" : "输入你的 API Key"}
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </label>
                )}
                <label className="form-field form-field-wide">
                  <span>报告 API 代理地址（可选）</span>
                  <input
                    type="url"
                    value={apiForm.proxyUrl}
                    onChange={(event) => setApiForm((current) => ({ ...current, proxyUrl: event.target.value }))}
                    placeholder="例如 http://127.0.0.1:8787 或已部署的 HTTPS Worker 地址"
                    spellCheck={false}
                  />
                </label>
              </div>
              <p className="form-hint">
                自定义 API 支持直接返回数组，或 <code>{"{ reports | articles | data | feed | items | results | news: [...] }"}</code>。
                每个对象会读取 <code>title/headline</code>、<code>text/content/summary/description</code>、<code>url/link</code>、<code>publishedDate/date/publishedAt</code>、<code>source/publisher/institution</code> 等常见字段。
                {apiForm.provider === "fmp" && " FMP 走 /stable/news/general-latest，返回的是市场新闻，不是完整机构研报 PDF。"}
                {apiForm.provider === "alphavantage" && " Alpha Vantage 走 NEWS_SENTIMENT，返回新闻摘要与来源。"}
                仓库的 <code>proxy/server.mjs</code> 可同时代理 Social 与报告 API；GitHub Pages 静态站没有后端，跨域接口需要填写代理地址。
              </p>
              <div className="add-panel-actions">
                <span className="form-persistence-note">来源：{providerName(apiForm.provider)} · Key 仅存本机浏览器</span>
                <div>
                  <button type="button" className="btn btn-secondary" onClick={() => setAddMode(null)}>收起</button>
                  <button type="submit" className="btn btn-primary">获取并加入报告库</button>
                </div>
              </div>
            </form>
          )}
          {apiStatus.message && <div className={`status-banner status-${apiStatus.kind}`} role={apiStatus.kind === "error" ? "alert" : "status"}>{apiStatus.message}</div>}
        </section>
      )}

      {addMode === "upload" && (
        <section
          className={`add-panel upload-panel${dragActive ? " drag-active" : ""}`}
          aria-labelledby="report-upload-panel-title"
          onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={onDrop}
        >
          <div className="add-panel-head">
            <div>
              <div className="section-kicker">REPORT SOURCE · UPLOAD</div>
              <h2 id="report-upload-panel-title">上传本地报告</h2>
              <p>上传后立即在浏览器本地读取全文、自动识别来源机构；文件不会上传到任何服务器。</p>
            </div>
            <button type="button" className="icon-button" aria-label="关闭上传面板" onClick={() => setAddMode(null)}>×</button>
          </div>
          <div className="upload-dropzone">
            <input
              ref={fileInputRef}
              className="visually-hidden"
              type="file"
              multiple
              accept=".pdf,.txt,.md,.markdown,.html,.htm,.json,application/pdf,text/plain,text/html,application/json"
              onChange={(event) => {
                const files = event.target.files ? Array.from(event.target.files) : [];
                void handleFiles(files);
                event.target.value = "";
              }}
            />
            <div className="upload-dropzone-icon" aria-hidden="true">⇪</div>
            <div>
              <strong>把 PDF / TXT / MD / HTML / JSON 拖到这里</strong>
              <p>或点击下方按钮选择文件 · 支持扫描版以外的文本型 PDF（不做 OCR） · 单文件 ≤ 30 MB</p>
            </div>
            <button type="button" className="btn btn-primary" disabled={uploading} onClick={() => fileInputRef.current?.click()}>
              {uploading ? "正在解析…" : "选择报告文件"}
            </button>
          </div>
          <p className="form-hint">
            机构识别 Agent 会读取首页与全文中的机构名称、域名、署名等，给出机构名称、置信度与部门；Buy/Sellside 分类根据报告内的 department / desk 判断。
            上传的 PDF 可直接在页面内预览，上传项仅保存在当前会话，刷新页面后清空。
          </p>
          {uploadStatus.message && <div className={`status-banner status-${uploadStatus.kind}`} role={uploadStatus.kind === "error" ? "alert" : "status"}>{uploadStatus.message}</div>}
        </section>
      )}

      <div className="report-side-tabs" role="tablist" aria-label="Report 按机构属性分类">
        {([
          ["all", "全部", sideCounts.all],
          ["Sellside", "Sellside", sideCounts.Sellside],
          ["Buyside", "Buyside", sideCounts.Buyside],
        ] as const).map(([value, label, count]) => (
          <button
            type="button"
            key={value}
            role="tab"
            aria-selected={sideFilter === value}
            className={`report-side-tab side-${value.toLowerCase()}${sideFilter === value ? " active" : ""}`}
            onClick={() => setSideFilter(value)}
          >
            {label} <span>{count}</span>
          </button>
        ))}
        <span className="report-side-note">分类依据：报告内部门 / desk（Sellside = 卖方研究，Buyside = 买方资管 / 投资机构）</span>
      </div>

      <div className="report-toolbar">
        <div className="report-stats">
          <span><strong>{stats.total}</strong> 份报告</span>
          <span><strong>{stats.institutions}</strong> 家机构</span>
          <span><strong>{stats.recognized}</strong> 份自动识别成功</span>
          <span className="report-stats-note">识别方式：规则 + 证据评分（本地确定性 Agent）</span>
        </div>
        <div className="report-filters">
          <label className="search-field">
            <span className="visually-hidden">搜索报告</span>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、机构、关键词…" />
          </label>
          <label className="select-field">
            <span className="visually-hidden">按机构筛选</span>
            <select value={institutionFilter} onChange={(event) => setInstitutionFilter(event.target.value)}>
              <option value="all">全部机构</option>
              {institutionOptions.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="empty-state">没有符合当前筛选条件的报告。请清空搜索/机构筛选，或上传新报告。</div>
      ) : (
        <section className="report-grid" aria-label="报告列表">
          {visible.map(({ report, classification, insights, sideInfo }) => (
            <article className="report-card compact" key={report.id} onClick={() => setSelectedId(report.id)}>
              <div className="report-card-top">
                <span className="institution-badge" style={{ color: classification.color, borderColor: `${classification.color}55`, backgroundColor: `${classification.color}12` }}>
                  {classification.shortName}
                </span>
                <div className="report-card-top-right">
                  <span className={`side-pill side-${sideInfo.side.toLowerCase()}`}>{sideInfo.side}</span>
                  <span className="report-date-mini">{displayDate(report.publishedDate)} · {report.reportType}</span>
                  <span className={`report-source-pill source-${report.sourceKind}`}>
                    {report.sourceKind === "demo" ? "Demo PDF" : report.sourceKind === "upload" ? "本次上传" : "API"}
                  </span>
                </div>
              </div>
              <h3 title={report.title}>{report.title}</h3>
              <div className="report-desk-line" title={sideInfo.department}>{sideInfo.department}</div>
              <TagRows rows={insights.tags} dense />
              <div className="report-card-foot compact">
                <span className="report-pages-mini">{report.pages !== null ? `${report.pages} 页` : "文本报告"}</span>
                <div className="report-card-actions">
                  {report.fileKind === "pdf" && report.fileUrl && (
                    <a className="btn btn-primary btn-small" href={report.fileUrl} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>打开 PDF ↗</a>
                  )}
                  <button type="button" className="btn btn-secondary btn-small" onClick={(event) => { event.stopPropagation(); setSelectedId(report.id); }}>
                    查看详情 →
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      <footer className="view-footer">
        <span>Demo 报告：{bundle.reports.length} 份（Sellside 5 份：MS ×4、GS ×1；Buyside 4 份：BlackRock、Apollo、Oaktree、Brookfield）；PDF 可直接「打开 PDF ↗」或页内 PDF.js 阅读器查看，文本型报告（Apollo / Oaktree）显示原文摘要并提供外部原文链接。上传与 API 文本仅保存在当前浏览器会话。</span>
        <span>机构识别为本地规则 Agent，结果仅供研究参考；研报内容版权归原作者/机构所有。</span>
      </footer>

      {selectedItem && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}>
          <div className="modal-card modal-viewer" role="dialog" aria-modal="true" aria-labelledby="report-detail-title">
            <div className="modal-head">
              <div>
                <div className="section-kicker">REPORT FILE &amp; INSTITUTION AGENT</div>
                <h2 id="report-detail-title">{selectedItem.report.title}</h2>
              </div>
              <button type="button" className="icon-button" aria-label="关闭报告详情" onClick={() => setSelectedId(null)}>×</button>
            </div>
            <div className="report-detail-layout">
              <section className="document-viewer" aria-label="报告文件预览">
                <div className="document-viewer-bar">
                  <span className="document-viewer-file">{selectedItem.report.fileName ?? "报告文本"}</span>
                  <div className="document-viewer-actions">
                    {selectedItem.report.fileUrl && selectedItem.report.fileKind === "pdf" && (
                      <>
                        <a className="btn btn-secondary btn-small" href={selectedItem.report.fileUrl} target="_blank" rel="noreferrer">新标签打开 PDF ↗</a>
                        <a className="btn btn-secondary btn-small" href={selectedItem.report.fileUrl} download={selectedItem.report.fileName ?? "report.pdf"}>下载 PDF</a>
                      </>
                    )}
                    {selectedItem.report.url && selectedItem.report.url !== selectedItem.report.fileUrl && (
                      <a className="btn btn-secondary btn-small" href={selectedItem.report.url} target="_blank" rel="noreferrer">打开原文链接 ↗</a>
                    )}
                  </div>
                </div>
                {selectedItem.report.fileUrl && selectedItem.report.fileKind === "pdf" ? (
                  <PdfCanvasViewer url={selectedItem.report.fileUrl} title={selectedItem.report.title} />
                ) : (
                  <div className="document-text-pane">
                    <div className="document-text-note">
                      {selectedItem.report.sourceKind === "upload" ? "本地上传的文本内容（仅当前浏览器会话）" : "API / 文本内容"}
                    </div>
                    <pre>{selectedItem.report.text.length > 12000 ? `${selectedItem.report.text.slice(0, 12000)}…` : selectedItem.report.text}</pre>
                  </div>
                )}
              </section>

              <aside className="report-analysis" aria-label="机构识别与元数据">
                <div className="identification-card" style={{ borderColor: `${selectedItem.classification.color}55`, backgroundColor: `${selectedItem.classification.color}0d` }}>
                  <div className="identification-main">
                    <span className="institution-badge large" style={{ color: selectedItem.classification.color, borderColor: `${selectedItem.classification.color}55`, backgroundColor: `${selectedItem.classification.color}14` }}>
                      {selectedItem.classification.shortName}
                    </span>
                    <div>
                      <small>{selectedItem.classification.fromApiMetadata ? "API 来源标注" : "自动识别机构"}</small>
                      <strong>{selectedItem.classification.name}</strong>
                      <span>{selectedItem.classification.category}</span>
                    </div>
                    <div className="confidence-block">
                      <small>置信度</small>
                      <strong>{confidenceText(selectedItem.classification)}</strong>
                      {selectedItem.classification.recognized && (
                        <div className="confidence-bar" aria-hidden="true">
                          <i style={{ width: `${Math.round(selectedItem.classification.confidence * 100)}%`, backgroundColor: selectedItem.classification.color }} />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="report-summary-block">
                    <div className="report-summary-heading">
                      <span>REPORT SUMMARY</span>
                      {selectedItem.insights.source === "auto" && <small>自动提取摘要</small>}
                    </div>
                    {selectedItem.insights.summary.coreView && (
                      <p className="report-summary-core"><strong>核心观点</strong>{selectedItem.insights.summary.coreView}</p>
                    )}
                    {selectedItem.insights.summary.productViews.length > 0 && (
                      <div className="report-summary-products">
                        <strong>产品与观点</strong>
                        <ul>
                          {selectedItem.insights.summary.productViews.map((view, index) => <li key={`${view.slice(0, 18)}-${index}`}>{view}</li>)}
                        </ul>
                      </div>
                    )}
                    {selectedItem.insights.summary.customIndices.length > 0 && (
                      <div className="report-custom-indices" aria-label="机构专门指数读数">
                        {selectedItem.insights.summary.customIndices.map((item) => (
                          <div key={item.name}><span>{item.name}：</span><b>{item.value}</b></div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <dl className="report-facts">
                  <div><dt>Buy / Sell side</dt><dd>{selectedItem.sideInfo.side}{selectedItem.sideInfo.source === "auto" ? " · 按部门自动判断" : ""}</dd></div>
                  <div><dt>部门 / 团队</dt><dd>{selectedItem.sideInfo.department}</dd></div>
                  <div><dt>发布日期</dt><dd>{displayDate(selectedItem.report.publishedDate)}</dd></div>
                  <div><dt>报告类型</dt><dd>{selectedItem.report.reportType}</dd></div>
                  <div><dt>页数</dt><dd>{selectedItem.report.pages !== null ? `${selectedItem.report.pages} 页` : "未提供"}</dd></div>
                  <div><dt>来源</dt><dd>{selectedItem.report.sourceLabel}</dd></div>
                  <div><dt>文件名</dt><dd>{selectedItem.report.fileName ?? "—"}</dd></div>
                  <div><dt>字数（估算）</dt><dd>{new Intl.NumberFormat("zh-CN").format(extractReportMetadata(selectedItem.report.text, selectedItem.report.fileName ?? "").wordCount)}</dd></div>
                </dl>
                <details className="report-fulltext">
                  <summary>识别用文本摘录</summary>
                  <p>{selectedItem.report.text.length > 4800 ? `${selectedItem.report.text.slice(0, 4800)}…` : selectedItem.report.text}</p>
                </details>
                <div className="report-analysis-foot">
                  <span>标题、日期、类型为自动提取；摘要为报告内容提炼，仅供研究参考。</span>
                  <button type="button" className="btn btn-primary" onClick={() => setSelectedId(null)}>关闭</button>
                </div>
              </aside>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
