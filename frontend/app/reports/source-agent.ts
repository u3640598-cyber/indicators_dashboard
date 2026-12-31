import { scopedStorageKey } from "../auth-store.ts";
import { persistScopedPreference } from "../cloud-prefs.ts";

export type AgentSourceMethod = "blackrock-weekly" | "news-search";

export type AgentReportSource = {
  id: string;
  name: string;
  institution: string;
  fileType: string;
  domain: string;
  method: AgentSourceMethod;
  landingUrl: string;
  feedUrl: string;
  enabled: boolean;
  createdAt: string;
  lastCheckedAt?: string | null;
  lastStatus?: string | null;
  lastCount?: number | null;
  note?: string;
};

export type InstitutionProfile = {
  canonical: string;
  aliases: string[];
  domain: string;
  landingUrl: string;
  kind?: "blackrock" | "ms" | "jpm" | "point72" | "other";
};

export type BlackRockWeeklyDocument = {
  title: string;
  url: string;
  fileName: string;
  publishedDate: string | null;
  description: string;
};

export type NewsSearchItem = {
  title: string;
  description: string;
  url: string;
  publishedDate: string | null;
  source: string;
};

export const AGENT_SOURCES_STORAGE_KEY = "panel.report-agent-sources.v1";

export const FILE_TYPE_SUGGESTIONS = [
  "Weekly Commentary",
  "Investment Outlook",
  "Macro Research",
  "Daily Commentary",
  "Market Recap",
];

const INSTITUTION_PROFILES: InstitutionProfile[] = [
  {
    canonical: "BlackRock",
    aliases: ["blackrock", "black rock", "blk", "贝莱德"],
    domain: "blackrock.com",
    landingUrl: "https://www.blackrock.com/corporate/insights/blackrock-investment-institute/global-weekly-commentary",
    kind: "blackrock",
  },
  {
    canonical: "MS",
    aliases: ["ms", "morgan stanley", "morganstanley", "摩根士丹利", "摩根斯坦利"],
    domain: "morganstanley.com",
    landingUrl: "https://www.morganstanley.com/insights",
    kind: "ms",
  },
  {
    canonical: "JPM",
    aliases: ["jpm", "jpmorgan", "j.p. morgan", "j.p.morgan", "jp morgan", "jpmorgan asset management", "摩根大通", "小摩"],
    domain: "jpmorgan.com",
    landingUrl: "https://am.jpmorgan.com/wr/en/asset-management/institutional/insights/market-insights/market-updates/the-weekly-brief/",
    kind: "jpm",
  },
  {
    canonical: "Point72",
    aliases: ["point72", "point 72", "point72 asset management", "point72 market intelligence"],
    domain: "point72.com",
    landingUrl: "https://point72.com/",
    kind: "point72",
  },
];

export function normalizeInstitution(input: string): InstitutionProfile {
  const raw = input.trim().replace(/\s+/g, " ");
  const lower = raw.toLowerCase().replace(/[.]/g, "").replace(/\s+/g, " ");
  const matched = INSTITUTION_PROFILES.find((profile) =>
    profile.aliases.some((alias) => {
      const normalizedAlias = alias.toLowerCase().replace(/[.]/g, "").replace(/\s+/g, " ");
      return lower === normalizedAlias || lower.includes(normalizedAlias) || normalizedAlias.includes(lower);
    }),
  );
  if (matched) return matched;
  const canonical = raw || "Research";
  return {
    canonical,
    aliases: [canonical.toLowerCase()],
    domain: "",
    landingUrl: `https://www.google.com/search?q=${encodeURIComponent(canonical)}`,
    kind: "other",
  };
}

export function normalizeFileType(input: string): string {
  const lower = input.trim().replace(/\s+/g, " ").toLowerCase();
  const known: Record<string, string> = {
    "weekly": "Weekly Commentary",
    "weekly commentary": "Weekly Commentary",
    "weekly commentary pdf": "Weekly Commentary",
    "weekly brief": "Weekly Brief",
    "outlook": "Investment Outlook",
    "investment outlook": "Investment Outlook",
    "macro": "Macro Research",
    "macro research": "Macro Research",
    "daily": "Daily Commentary",
    "daily spark": "Daily Commentary",
    "daily commentary": "Daily Commentary",
    "market recap": "Market Recap",
    "weekly market recap": "Market Recap",
  };
  if (known[lower]) return known[lower];
  return input.trim().replace(/\s+/g, " ").split(" ").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ") || "Weekly Commentary";
}

export function uniqueSourceName(baseName: string, existingNames: string[]): string {
  const taken = new Set(existingNames.map((name) => name.trim().toLowerCase()));
  if (!taken.has(baseName.toLowerCase())) return baseName;
  let counter = 1;
  while (taken.has(`${baseName}（${counter}）`.toLowerCase())) counter += 1;
  return `${baseName}（${counter}）`;
}

export function buildNewsSearchUrl(profile: InstitutionProfile, fileType: string): string {
  const institutionTerm = profile.kind === "ms" ? "Morgan Stanley" : profile.kind === "jpm" ? "JPMorgan" : profile.canonical;
  const query = [institutionTerm, fileType, profile.domain ? `site:${profile.domain}` : ""].filter(Boolean).join(" ");
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
}

export function createAgentSource(options: {
  institution: string;
  fileType: string;
  existingSources: AgentReportSource[];
  id?: string;
  now?: string;
}): AgentReportSource {
  const profile = normalizeInstitution(options.institution);
  const fileType = normalizeFileType(options.fileType);
  const baseName = `${profile.canonical}-${fileType}`;
  const name = uniqueSourceName(baseName, options.existingSources.map((source) => source.name));
  const isBlackRockWeekly = profile.kind === "blackrock" && /weekly/i.test(fileType);
  const method: AgentSourceMethod = isBlackRockWeekly ? "blackrock-weekly" : "news-search";
  const landingUrl = profile.landingUrl || `https://www.google.com/search?q=${encodeURIComponent(`${profile.canonical} ${fileType}`)}`;
  const feedUrl = isBlackRockWeekly ? landingUrl : buildNewsSearchUrl(profile, fileType);
  return {
    id: options.id ?? `source-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    institution: profile.canonical,
    fileType,
    domain: profile.domain,
    method,
    landingUrl,
    feedUrl,
    enabled: true,
    createdAt: options.now ?? new Date().toISOString(),
    lastCheckedAt: null,
    lastStatus: null,
    lastCount: null,
    note: isBlackRockWeekly
      ? "已匹配 BlackRock Investment Institute 官方 Weekly Commentary 页面；刷新会解析最新 PDF 并下载到报告库。"
      : profile.domain
        ? `已匹配 ${profile.canonical} 官方域名 ${profile.domain}；刷新会搜索并读取最新的“${fileType}”相关公开结果。`
        : `未匹配内置机构目录，已生成“${profile.canonical} ${fileType}”的公开搜索来源。`,
  };
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, "\"")
    .replace(/&#34;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function stripHtml(value: string): string {
  return decodeHtmlEntities(value).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function titleCaseFromSlug(slug: string): string {
  const smallWords = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "nor", "of", "on", "or", "the", "to", "with", "vs"]);
  const specialWords: Record<string, string> = {
    ai: "AI", us: "US", uk: "UK", eu: "EU", etf: "ETF", esg: "ESG", ipo: "IPO", gdp: "GDP",
    fed: "Fed", ceo: "CEO", cfo: "CFO", cpi: "CPI", pce: "PCE", boj: "BoJ", ecb: "ECB",
  };
  const words = slug.split(/\s+/).filter(Boolean);
  return words.map((word, index) => {
    const lower = word.toLowerCase();
    if (specialWords[lower]) return specialWords[lower];
    if (index > 0 && index < words.length - 1 && smallWords.has(lower)) return lower;
    return word.charAt(0).toUpperCase() + word.slice(1);
  }).join(" ");
}

export function parseBlackRockWeeklyPage(html: string, pageUrl: string): BlackRockWeeklyDocument | null {
  const decoded = decodeHtmlEntities(html);
  const linkMatch = /href=["']([^"']*weekly-investment-commentary[^"']*\.pdf[^"']*)["']/i.exec(decoded);
  if (!linkMatch) return null;
  let absoluteUrl: string;
  try {
    const parsedUrl = new URL(linkMatch[1], pageUrl);
    if (parsedUrl.pathname.startsWith("/gls-download/literature/")) {
      // BlackRock's download gateway asks for a terms-and-conditions cookie; the same
      // official PDF is served directly from the /us/individual/literature/ path.
      parsedUrl.pathname = parsedUrl.pathname.replace("/gls-download/literature/", "/us/individual/literature/");
    }
    absoluteUrl = parsedUrl.toString();
  } catch {
    return null;
  }
  const fileName = decodeURIComponent(new URL(absoluteUrl).pathname.split("/").filter(Boolean).pop() ?? "blackrock-weekly-commentary.pdf");
  const filenameMatch = /weekly-investment-commentary-[a-z]{2}-[a-z]{2}-(\d{4})(\d{2})(\d{2})-(.+)\.pdf/i.exec(fileName);
  const publishedDate = filenameMatch ? `${filenameMatch[1]}-${filenameMatch[2]}-${filenameMatch[3]}` : null;
  const slugTitle = filenameMatch?.[4]?.replace(/-/g, " ") ?? "";
  const title = filenameMatch ? titleCaseFromSlug(slugTitle) : "BlackRock Weekly Commentary";
  const metaDescription = /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']+)["']/i.exec(decoded)?.[1]
    ?? /<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["'](?:description|og:description)["']/i.exec(decoded)?.[1]
    ?? "";
  return {
    title: title || "BlackRock Weekly Commentary",
    url: absoluteUrl,
    fileName,
    publishedDate,
    description: decodeHtmlEntities(metaDescription).trim(),
  };
}

function extractXmlTag(block: string, tag: string): string {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i").exec(block);
  return match ? decodeHtmlEntities(match[1]).trim() : "";
}

export function parseGoogleNewsRss(xml: string, limit = 10): NewsSearchItem[] {
  const items: NewsSearchItem[] = [];
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) && items.length < limit) {
    const block = match[1];
    const title = stripHtml(extractXmlTag(block, "title"));
    const url = extractXmlTag(block, "link");
    if (!title || !url) continue;
    const publishedRaw = extractXmlTag(block, "pubDate");
    const time = Date.parse(publishedRaw);
    const publishedDate = Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : null;
    const source = stripHtml(extractXmlTag(block, "source"));
    items.push({
      title,
      description: stripHtml(extractXmlTag(block, "description")),
      url,
      publishedDate,
      source,
    });
  }
  return items;
}

export function filterNewsItems(items: NewsSearchItem[], fileType: string, limit = 3): NewsSearchItem[] {
  const tokens = fileType.toLowerCase().split(/[\s/,&]+/).map((token) => token.trim()).filter((token) => token.length > 2 && !["the", "and", "for", "weekly"].includes(token));
  const flexibleTokens = /weekly|commentary|brief|outlook/i.test(fileType) ? ["weekly", "commentary", "brief", "outlook"] : tokens;
  const matched = items.filter((item) => {
    const haystack = `${item.title} ${item.description}`.toLowerCase();
    return flexibleTokens.some((token) => haystack.includes(token));
  });
  return matched
    .slice()
    .sort((a, b) => (b.publishedDate ?? "").localeCompare(a.publishedDate ?? ""))
    .slice(0, limit);
}

export function readAgentSources(): AgentReportSource[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(scopedStorageKey(AGENT_SOURCES_STORAGE_KEY));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is AgentReportSource =>
      Boolean(item) && typeof item === "object" && typeof (item as AgentReportSource).id === "string" && typeof (item as AgentReportSource).name === "string");
  } catch {
    return [];
  }
}

export function saveAgentSources(sources: AgentReportSource[]): void {
  if (typeof window === "undefined") return;
  try {
    persistScopedPreference(AGENT_SOURCES_STORAGE_KEY, JSON.stringify(sources));
  } catch {
    // Session state still works without localStorage.
  }
}

function networkErrorMessage(error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof TypeError || /Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return new Error("请求未能完成（可能是 CORS 限制或网络错误）。请在「报告 API 代理地址」填写已部署的代理（本地可运行 node proxy/server.mjs，使用 http://127.0.0.1:8787）后重试。");
  }
  return error instanceof Error ? error : new Error(message);
}

export async function fetchExternalText(url: string, proxyUrl = "", accept = "text/html,application/xhtml+xml", fetchImpl: typeof fetch = fetch): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    if (proxyUrl.trim()) {
      const response = await fetchImpl(`${proxyUrl.trim().replace(/\/+$/, "")}/fetch/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ url, method: "GET", headers: { Accept: accept } }),
        signal: controller.signal,
      });
      const body = await response.json() as { ok?: boolean; status?: number; bodyText?: string; error?: string };
      if (!response.ok || body.ok === false) throw new Error(body.error || `HTTP ${body.status ?? response.status}`);
      return body.bodyText ?? "";
    }
    const response = await fetchImpl(url, { headers: { Accept: accept }, signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new Error("来源请求超时，请稍后重试。");
    throw networkErrorMessage(error);
  } finally {
    clearTimeout(timer);
  }
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

export async function fetchExternalDocument(url: string, proxyUrl = "", fetchImpl: typeof fetch = fetch): Promise<{ bytes: ArrayBuffer; contentType: string; fileName: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    if (proxyUrl.trim()) {
      const response = await fetchImpl(`${proxyUrl.trim().replace(/\/+$/, "")}/fetch/document`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ url }),
        signal: controller.signal,
      });
      const body = await response.json() as { ok?: boolean; status?: number; base64?: string; contentType?: string; fileName?: string; error?: string };
      if (!response.ok || body.ok === false || !body.base64) throw new Error(body.error || `HTTP ${body.status ?? response.status}`);
      return { bytes: base64ToArrayBuffer(body.base64), contentType: body.contentType ?? "", fileName: body.fileName ?? "" };
    }
    const response = await fetchImpl(url, { headers: { Accept: "application/pdf,application/octet-stream,*/*" }, signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const disposition = response.headers.get("content-disposition") ?? "";
    const nameMatch = /filename\*?=(?:UTF-8'')?["']?([^"';]+)/i.exec(disposition);
    return {
      bytes: await response.arrayBuffer(),
      contentType: response.headers.get("content-type") ?? "",
      fileName: nameMatch ? decodeURIComponent(nameMatch[1]) : "",
    };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new Error("文件下载超时，请稍后重试。");
    throw networkErrorMessage(error);
  } finally {
    clearTimeout(timer);
  }
}
