import {
  DEFAULT_REPORT_ENDPOINTS,
  DEFAULT_REPORT_API_SETTINGS,
  type RawReportInput,
  type ReportApiSettings,
} from "./reports-types.ts";
import { scopedStorageKey } from "../auth-store.ts";
import { persistScopedPreference } from "../cloud-prefs.ts";

const STORAGE_KEY = "panel.report-api-settings.v1";

export function readStoredReportSettings(): ReportApiSettings {
  if (typeof window === "undefined") return DEFAULT_REPORT_API_SETTINGS;
  try {
    const raw = window.localStorage.getItem(scopedStorageKey(STORAGE_KEY));
    if (!raw) return DEFAULT_REPORT_API_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ReportApiSettings>;
    const provider = parsed.provider === "custom" || parsed.provider === "fmp" || parsed.provider === "alphavantage" ? parsed.provider : "demo";
    const defaultName = provider === "fmp" ? "FMP 新闻 API" : provider === "alphavantage" ? "Alpha Vantage 新闻 API" : "本网站";
    return {
      provider,
      apiName: typeof parsed.apiName === "string" && parsed.apiName.trim() ? parsed.apiName : defaultName,
      endpoint: typeof parsed.endpoint === "string" ? parsed.endpoint : "",
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      authMode: parsed.authMode === "x-api-key" || parsed.authMode === "query-apikey" || parsed.authMode === "none" ? parsed.authMode : "bearer",
      proxyUrl: typeof parsed.proxyUrl === "string" ? parsed.proxyUrl : "",
    };
  } catch {
    return DEFAULT_REPORT_API_SETTINGS;
  }
}

export function saveStoredReportSettings(settings: ReportApiSettings): void {
  try {
    persistScopedPreference(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // localStorage can be unavailable in private mode; in-memory state still works.
  }
}

export function providerName(provider: ReportApiSettings["provider"]): string {
  if (provider === "custom") return "自定义 JSON API";
  if (provider === "fmp") return "FMP 新闻 API";
  if (provider === "alphavantage") return "Alpha Vantage 新闻 API";
  return "Demo 内置报告";
}

export function reportApiDisplayName(settings: ReportApiSettings): string {
  if (settings.provider === "custom") return settings.apiName.trim() || "本网站";
  return providerName(settings.provider);
}

export function resolvedEndpoint(settings: ReportApiSettings): string {
  if (settings.provider === "custom") return settings.endpoint.trim();
  if (settings.provider === "fmp" || settings.provider === "alphavantage") {
    return settings.endpoint.trim() || DEFAULT_REPORT_ENDPOINTS[settings.provider];
  }
  return "";
}

export function buildReportApiRequest(settings: ReportApiSettings): { url: string; headers: Record<string, string> } {
  const endpoint = resolvedEndpoint(settings);
  if (!endpoint) throw new Error("请填写报告 API 的 Endpoint URL。");
  let url: string;
  try {
    url = new URL(endpoint).toString();
  } catch {
    throw new Error("Endpoint URL 格式不正确，请填写完整的 http(s) 地址。");
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  const key = settings.apiKey.trim();
  if (settings.provider === "fmp" || settings.provider === "alphavantage") {
    if (!key) throw new Error(`请填写 ${providerName(settings.provider)} Key。`);
    const target = new URL(url);
    target.searchParams.set("apikey", key);
    url = target.toString();
  } else if (settings.authMode === "bearer" && key) {
    headers.Authorization = `Bearer ${key}`;
  } else if (settings.authMode === "x-api-key" && key) {
    headers["X-API-Key"] = key;
  } else if (settings.authMode === "query-apikey" && key) {
    const target = new URL(url);
    target.searchParams.set("apikey", key);
    url = target.toString();
  }
  return { url, headers };
}

function firstString(item: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = item[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

function isoDateFromUnknown(value: string | null): string | null {
  if (!value) return null;
  const compact = /^(\d{4})(\d{2})(\d{2})T/.exec(value);
  const raw = compact ? `${compact[1]}-${compact[2]}-${compact[3]}` : value;
  const time = Date.parse(raw);
  if (Number.isFinite(time)) return new Date(time).toISOString().slice(0, 10);
  const simple = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(raw);
  if (simple) return `${simple[1]}-${simple[2].padStart(2, "0")}-${simple[3].padStart(2, "0")}`;
  return null;
}

export function extractReportItems(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object");
  }
  if (!payload || typeof payload !== "object") return [];
  const record = payload as Record<string, unknown>;
  for (const key of ["reports", "articles", "data", "feed", "items", "results", "news"]) {
    const value = record[key];
    if (Array.isArray(value)) {
      return value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object");
    }
  }
  return [];
}

export function normalizeApiItems(payload: unknown, providerLabel: string): RawReportInput[] {
  const items = extractReportItems(payload);
  return items.flatMap((item, index) => {
    const title = firstString(item, ["title", "headline", "name", "subject"]) ?? `API Report ${index + 1}`;
    const summary = firstString(item, ["summary", "description", "snippet", "abstract", "content", "text"]) ?? "";
    const fullText = firstString(item, ["text", "content", "body"]) ?? summary;
    const combinedText = `${title}\n${fullText}`.trim();
    if (!combinedText) return [];
    const url = firstString(item, ["url", "link", "href", "source_url"]);
    const date = isoDateFromUnknown(firstString(item, ["publishedDate", "published_date", "publishedAt", "published_at", "date", "published", "updatedAt", "time_published", "created_at"]));
    const providedInstitution = firstString(item, ["institution", "institutionName", "publisher", "source", "firm", "organization", "site", "author"]);
    return [{
      title,
      text: combinedText,
      fileName: firstString(item, ["fileName", "filename"]) ?? null,
      publishedDate: date,
      pages: null,
      reportType: firstString(item, ["reportType", "type", "category"]) ?? null,
      url,
      providedInstitution,
    } satisfies RawReportInput];
  });
}

async function readJsonThroughProxy(proxyUrl: string, request: { url: string; headers: Record<string, string> }, fetchImpl: typeof fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetchImpl(`${proxyUrl.replace(/\/+$/, "")}/fetch/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ url: request.url, method: "GET", headers: request.headers }),
      signal: controller.signal,
    });
    const body = await response.json() as { ok?: boolean; status?: number; bodyText?: string; error?: string };
    if (!response.ok || body.ok === false) {
      throw new Error(body.error || body.bodyText?.slice(0, 240) || `代理请求失败（HTTP ${body.status ?? response.status}）`);
    }
    try {
      return JSON.parse(body.bodyText ?? "");
    } catch {
      throw new Error("报告 API 返回的不是合法 JSON（代理响应）。");
    }
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchReportApi(settings: ReportApiSettings, fetchImpl: typeof fetch = fetch): Promise<RawReportInput[]> {
  if (settings.provider === "demo") {
    throw new Error("Demo 源使用内置报告，无需请求 API。");
  }
  const request = buildReportApiRequest(settings);
  let payload: unknown;
  if (settings.proxyUrl.trim()) {
    payload = await readJsonThroughProxy(settings.proxyUrl.trim(), request, fetchImpl);
  } else {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetchImpl(request.url, { headers: request.headers, signal: controller.signal });
      const text = await response.text();
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${text.slice(0, 180)}`);
      try {
        payload = JSON.parse(text);
      } catch {
        throw new Error("报告 API 返回的不是合法 JSON。");
      }
    } finally {
      clearTimeout(timer);
    }
  }
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const record = payload as Record<string, unknown>;
    if (typeof record.error === "string" && record.error) throw new Error(`API 返回错误：${record.error}`);
    if (typeof record["Error Message"] === "string" && record["Error Message"]) throw new Error(String(record["Error Message"]));
    if (typeof record.Note === "string" && record.Note && extractReportItems(payload).length === 0) throw new Error(record.Note);
    if (typeof record.Information === "string" && record.Information && extractReportItems(payload).length === 0) throw new Error(record.Information);
  }
  const normalized = normalizeApiItems(payload, providerName(settings.provider));
  if (normalized.length === 0) {
    throw new Error("API 返回成功，但没有找到可识别的报告字段（支持数组或 { reports/articles/data/feed/items/results/news: [] }）。");
  }
  return normalized;
}

export function friendlyReportApiError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof TypeError || /Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return "请求未能完成：可能是浏览器 CORS 限制或网络错误。可填写已部署的报告 API 代理地址（仓库 proxy/server.mjs 同时提供 /fetch/report）后重试。";
  }
  if (/AbortError/i.test(message)) return "报告 API 请求超时，请稍后重试。";
  return message;
}
