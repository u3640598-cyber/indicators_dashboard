export type InstitutionMarker = { pattern: string; weight: number };

export type InstitutionProfile = {
  id: string;
  name: string;
  shortName: string;
  category: string;
  color: string;
  markers: InstitutionMarker[];
};

export type InstitutionCandidate = {
  institutionId: string;
  name: string;
  shortName: string;
  category: string;
  color: string;
  confidence: number;
  score: number;
  evidence: string[];
};

export type InstitutionIdentification = {
  institutionId: string | null;
  name: string;
  shortName: string;
  category: string;
  color: string;
  confidence: number;
  score: number;
  evidence: string[];
  alternatives: InstitutionCandidate[];
};

/**
 * Rule-based "institution agent" registry.
 * The classifier is deterministic and runs locally, so uploaded files never
 * leave the browser. Add institutions / markers here as the report library grows.
 */
export const INSTITUTIONS: InstitutionProfile[] = [
  {
    id: "goldman-sachs", name: "GS", shortName: "GS", category: "Sellside · Research", color: "#31566a",
    markers: [
      { pattern: "goldman sachs", weight: 12 }, { pattern: "goldman sachs & co. llc", weight: 8 },
      { pattern: "goldman sachs global investment research", weight: 8 }, { pattern: "gs.com", weight: 8 },
      { pattern: "高盛", weight: 10 },
    ],
  },
  {
    id: "bofa", name: "BofA", shortName: "BofA", category: "Sellside · Research", color: "#0a479f",
    markers: [
      { pattern: "bofa securities", weight: 12 }, { pattern: "bofa global research", weight: 9 },
      { pattern: "bank of america", weight: 7 }, { pattern: "bofa us economics", weight: 6 },
      { pattern: "bofa", weight: 3 }, { pattern: "merrill", weight: 2 },
      { pattern: "美银证券", weight: 11 }, { pattern: "美国银行", weight: 8 },
    ],
  },
  {
    id: "brookfield", name: "Brookfield", shortName: "Brookfield", category: "Buyside · Alternative Asset Manager", color: "#006b73",
    markers: [
      { pattern: "brookfield", weight: 12 }, { pattern: "brookfield asset management", weight: 10 },
      { pattern: "brookfield corporation", weight: 8 }, { pattern: "brookfield.com", weight: 8 },
      { pattern: "布鲁克菲尔德", weight: 10 },
    ],
  },
  {
    id: "blackrock", name: "BlackRock", shortName: "BlackRock", category: "Buyside · Asset Manager", color: "#164f78",
    markers: [
      { pattern: "blackrock", weight: 12 }, { pattern: "blackrock investment institute", weight: 10 },
      { pattern: "blackrock weekly", weight: 6 }, { pattern: "贝莱德", weight: 10 },
    ],
  },
  {
    id: "apollo", name: "Apollo", shortName: "Apollo", category: "Buyside · Alternative Asset Manager", color: "#704610",
    markers: [
      { pattern: "apollo global management", weight: 12 }, { pattern: "apollo academy", weight: 8 },
      { pattern: "apollo chief economist", weight: 10 }, { pattern: "the daily spark", weight: 8 },
      { pattern: "torsten slok", weight: 6 }, { pattern: "apollo", weight: 2 },
      { pattern: "阿波罗", weight: 8 },
    ],
  },
  {
    id: "ramp", name: "Ramp Economics Lab", shortName: "Ramp", category: "Alternative Data · Fintech Research", color: "#6333a0",
    markers: [
      { pattern: "ramp economics lab", weight: 14 }, { pattern: "ramp ai index", weight: 12 },
      { pattern: "ramp economics", weight: 8 },
    ],
  },
  {
    id: "morgan-stanley", name: "MS", shortName: "MS", category: "Sellside · Research", color: "#0a479f",
    markers: [
      { pattern: "morgan stanley", weight: 12 }, { pattern: "morganstanley.com", weight: 8 },
      { pattern: "morgan stanley research", weight: 8 }, { pattern: "摩根士丹利", weight: 10 }, { pattern: "摩根史丹利", weight: 10 },
    ],
  },
  {
    id: "jpmorgan", name: "J.P. Morgan", shortName: "JPM", category: "Investment Bank · Research", color: "#0a479f",
    markers: [
      { pattern: "j.p. morgan", weight: 12 }, { pattern: "jpmorgan", weight: 12 },
      { pattern: "jp morgan", weight: 10 }, { pattern: "jpmorgan chase", weight: 8 },
      { pattern: "j.p. morgan research", weight: 8 }, { pattern: "摩根大通", weight: 10 },
    ],
  },
  {
    id: "citi", name: "Citi Research", shortName: "Citi", category: "Investment Bank · Research", color: "#0a479f",
    markers: [
      { pattern: "citi research", weight: 12 }, { pattern: "citigroup", weight: 10 },
      { pattern: "citibank", weight: 8 }, { pattern: "citi", weight: 3 }, { pattern: "花旗", weight: 8 },
    ],
  },
  {
    id: "ubs", name: "UBS", shortName: "UBS", category: "Investment Bank · Research", color: "#31566a",
    markers: [
      { pattern: "ubs global research", weight: 12 }, { pattern: "ubs", weight: 7 },
      { pattern: "ubs.com", weight: 8 }, { pattern: "瑞银", weight: 10 },
    ],
  },
  {
    id: "hsbc", name: "HSBC Global Research", shortName: "HSBC", category: "Investment Bank · Research", color: "#0a479f",
    markers: [
      { pattern: "hsbc global research", weight: 12 }, { pattern: "hsbc", weight: 8 },
      { pattern: "汇丰", weight: 8 },
    ],
  },
  {
    id: "cicc", name: "中金公司 CICC", shortName: "CICC", category: "投资银行 · 研究", color: "#0a479f",
    markers: [
      { pattern: "中金公司", weight: 12 }, { pattern: "中金研究", weight: 10 },
      { pattern: "cicc", weight: 10 }, { pattern: "china international capital corporation", weight: 10 },
    ],
  },
  {
    id: "citic-securities", name: "中信证券 CITIC Securities", shortName: "中信证券", category: "投资银行 · 研究", color: "#006b73",
    markers: [
      { pattern: "中信证券", weight: 12 }, { pattern: "citic securities", weight: 12 },
      { pattern: "中信证券研究", weight: 8 },
    ],
  },
  {
    id: "htsc", name: "华泰证券 HTSC", shortName: "华泰证券", category: "投资银行 · 研究", color: "#31566a",
    markers: [
      { pattern: "华泰证券", weight: 12 }, { pattern: "htsc", weight: 10 }, { pattern: "huatai securities", weight: 10 },
    ],
  },
  {
    id: "gf-securities", name: "广发证券 GF Securities", shortName: "广发证券", category: "投资银行 · 研究", color: "#006b73",
    markers: [
      { pattern: "广发证券", weight: 12 }, { pattern: "gf securities", weight: 10 },
    ],
  },
  {
    id: "cms-china", name: "招商证券 China Merchants Securities", shortName: "招商证券", category: "投资银行 · 研究", color: "#31566a",
    markers: [
      { pattern: "招商证券", weight: 12 }, { pattern: "china merchants securities", weight: 10 },
    ],
  },
  {
    id: "industrial-securities", name: "兴业证券 Industrial Securities", shortName: "兴业证券", category: "投资银行 · 研究", color: "#0a479f",
    markers: [
      { pattern: "兴业证券", weight: 12 }, { pattern: "industrial securities", weight: 10 },
    ],
  },
  {
    id: "guotai-junan", name: "国泰君安 Guotai Junan", shortName: "国泰君安", category: "投资银行 · 研究", color: "#0a479f",
    markers: [
      { pattern: "国泰君安", weight: 12 }, { pattern: "guotai junan", weight: 10 }, { pattern: "国泰海通", weight: 10 },
    ],
  },
  {
    id: "blackstone", name: "Blackstone", shortName: "Blackstone", category: "Alternative Asset Manager", color: "#31566a",
    markers: [
      { pattern: "blackstone", weight: 12 }, { pattern: "黑石", weight: 8 },
    ],
  },
  {
    id: "kkr", name: "KKR", shortName: "KKR", category: "Alternative Asset Manager", color: "#31566a",
    markers: [
      { pattern: "kkr", weight: 8 }, { pattern: "kohlberg kravis", weight: 10 },
    ],
  },
  {
    id: "oaktree", name: "Oaktree", shortName: "Oaktree", category: "Buyside · Alternative Asset Manager", color: "#704610",
    markers: [
      { pattern: "oaktree capital management", weight: 12 }, { pattern: "oaktree", weight: 10 },
      { pattern: "oaktreecapital.com", weight: 8 }, { pattern: "howard marks", weight: 6 },
      { pattern: "霍华德·马克斯", weight: 8 },
    ],
  },
  {
    id: "morningstar", name: "Morningstar", shortName: "Morningstar", category: "Investment Research", color: "#704610",
    markers: [
      { pattern: "morningstar", weight: 12 }, { pattern: "晨星", weight: 10 },
    ],
  },
  {
    id: "imf", name: "International Monetary Fund", shortName: "IMF", category: "International Financial Institution", color: "#0a479f",
    markers: [
      { pattern: "international monetary fund", weight: 12 }, { pattern: "imf", weight: 3 }, { pattern: "国际货币基金组织", weight: 10 },
    ],
  },
  {
    id: "world-bank", name: "World Bank", shortName: "World Bank", category: "International Financial Institution", color: "#0a479f",
    markers: [
      { pattern: "world bank", weight: 10 }, { pattern: "worldbank.org", weight: 8 }, { pattern: "世界银行", weight: 10 },
    ],
  },
];

const INSTITUTION_BY_ID = new Map(INSTITUTIONS.map((institution) => [institution.id, institution]));

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function cleanReportText(text: string): string {
  return text
    .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function flattenText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function countOccurrences(text: string, marker: string): number {
  if (!marker) return 0;
  const escaped = escapeRegExp(marker);
  const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, "g");
  let count = 0;
  for (const _match of text.matchAll(regex)) count += 1;
  return count;
}

function firstOccurrenceIndex(text: string, marker: string): number {
  const escaped = escapeRegExp(marker);
  const match = new RegExp(`(?:^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`).exec(text);
  if (!match) return -1;
  // The prefix (if any) is part of the match; move to the marker itself.
  return match.index + (match[0].length - marker.length);
}

function makeEvidenceSnippet(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 42);
  const end = Math.min(text.length, index + length + 52);
  return `${start > 0 ? "…" : ""}${flattenText(text.slice(start, end))}${end < text.length ? "…" : ""}`;
}

function scoreInstitution(text: string, fileName: string, institution: InstitutionProfile) {
  const lowerText = text.toLowerCase();
  const lowerName = fileName.toLowerCase();
  let score = 0;
  const evidence: string[] = [];
  for (const marker of institution.markers) {
    const pattern = marker.pattern.toLowerCase();
    const count = countOccurrences(lowerText, pattern);
    if (count > 0) {
      let gain = marker.weight * (1 + 0.35 * Math.log2(count));
      const index = firstOccurrenceIndex(lowerText, pattern);
      if (index >= 0 && index < 1800) gain *= 1.12;
      score += gain;
      if (evidence.length < 4) {
        const rawIndex = text.toLowerCase().indexOf(pattern);
        if (rawIndex >= 0) {
          const snippet = makeEvidenceSnippet(text, rawIndex, pattern.length);
          if (!evidence.includes(snippet)) evidence.push(snippet);
        }
      }
    }
    if (lowerName.includes(pattern)) {
      score += marker.weight * 0.35;
    }
  }
  return { score, evidence };
}

export function classifyInstitution(text: string, fileName = ""): InstitutionIdentification {
  const cleaned = cleanReportText(text);
  const base: InstitutionIdentification = {
    institutionId: null,
    name: "未识别机构",
    shortName: "Unknown",
    category: "待确认",
    color: "#6b7280",
    confidence: 0,
    score: 0,
    evidence: [],
    alternatives: [],
  };
  if (!cleaned) return base;
  const scored = INSTITUTIONS.map((institution) => {
    const { score, evidence } = scoreInstitution(cleaned, fileName, institution);
    return { institution, score, evidence };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
  if (scored.length === 0 || scored[0].score < 4) return base;

  const top = scored[0];
  const secondScore = scored[1]?.score ?? 0;
  const confidence = Math.max(0.35, Math.min(0.99, top.score / (top.score + secondScore + 6)));
  return {
    institutionId: top.institution.id,
    name: top.institution.name,
    shortName: top.institution.shortName,
    category: top.institution.category,
    color: top.institution.color,
    confidence,
    score: Math.round(top.score * 10) / 10,
    evidence: top.evidence,
    alternatives: scored.slice(0, 3).map((item) => ({
      institutionId: item.institution.id,
      name: item.institution.name,
      shortName: item.institution.shortName,
      category: item.institution.category,
      color: item.institution.color,
      confidence: Math.max(0.01, Math.min(0.99, item.score / (top.score + 6))),
      score: Math.round(item.score * 10) / 10,
      evidence: item.evidence,
    })),
  };
}

export function institutionById(id: string | null | undefined): InstitutionProfile | null {
  if (!id) return null;
  return INSTITUTION_BY_ID.get(id) ?? null;
}

const MONTHS: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function isoDate(year: number, month: number, day: number): string | null {
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  if (year < 2000 || year > 2035 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function extractPublishedDate(text: string): string | null {
  const cleaned = flattenText(cleanReportText(text));
  const candidates: { index: number; value: string }[] = [];
  const add = (match: RegExpMatchArray, year: number, month: number, day: number) => {
    const value = isoDate(year, month, day);
    if (value) candidates.push({ index: match.index ?? 0, value });
  };
  for (const match of cleaned.matchAll(/(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})/g)) {
    add(match, Number(match[1]), Number(match[2]), Number(match[3]));
  }
  for (const match of cleaned.matchAll(/(20\d{2})年(\d{1,2})月(\d{1,2})日/g)) {
    add(match, Number(match[1]), Number(match[2]), Number(match[3]));
  }
  const monthPattern = "(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)";
  for (const match of cleaned.matchAll(new RegExp(`\\b${monthPattern}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})\\b`, "gi"))) {
    const month = MONTHS[match[1].toLowerCase()];
    add(match, Number(match[3]), month ?? 0, Number(match[2]));
  }
  for (const match of cleaned.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${monthPattern}\\.?,?\\s+(20\\d{2})\\b`, "gi"))) {
    const month = MONTHS[match[2].toLowerCase()];
    add(match, Number(match[3]), month ?? 0, Number(match[1]));
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.index - b.index);
  return candidates[0].value;
}

const TITLE_KEYWORDS = /outlook|strategy|strategist|research|weekly|daily|macro|market|investment|commentary|kickstart|index|report|quarterly|monthly|equity|credit|rates|economic|update|treasur|yield|inflation|surprise|top\s*\d|wrap|year[- ]end|chart|commodit|fixed income|growth|fed/i;
const LEGAL_LINE = /capital at risk|trading ideas|disclosure|disclaimer|for institutional|for public distribution|refer to important|all rights reserved|please reach out|investment decision|not suitable for all investors|is not registered|important disclosures|privacy policy|terms of use/i;

function pickTitle(text: string, fileName: string): string {
  const lines = cleanReportText(text).split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 140);
  let best = "";
  let bestScore = -Infinity;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.length < 8 || line.length > 160) continue;
    if (/^[=\-–—•·*\d\s]+$/.test(line)) continue;
    if (LEGAL_LINE.test(line)) continue;
    if (/^(page\s*\d+|\d+\s*)$/i.test(line)) continue;
    let score = 0;
    if (TITLE_KEYWORDS.test(line)) score += 5;
    if (line.length >= 18 && line.length <= 110) score += 2;
    if (/[A-Za-z]{3,}/.test(line)) score += 1;
    if (/(?:19|20)\d{2}/.test(line)) score += 2.5;
    if (/[.!?]$/.test(line) && line.length > 100) score -= 2;
    const positionPenalty = index * 0.04;
    score -= positionPenalty;
    if (score > bestScore) {
      bestScore = score;
      best = line;
    }
  }
  if (best && bestScore > 0) return best.replace(/^[#>*\s]+/, "").slice(0, 180);
  const stem = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  return stem || "未命名研报";
}

export function inferReportType(text: string): string {
  const sample = text.slice(0, 5000).toLowerCase();
  if (/investment outlook|year ahead|202\d outlook|outlook/.test(sample) && /outlook/.test(sample)) return "Investment Outlook";
  if (/weekly|kickstart/.test(sample)) return "Weekly Commentary";
  if (/daily spark/.test(sample)) return "Macro Commentary";
  if (/asset allocation|strategy|equity strategy|global strategy/.test(sample)) return "Strategy Research";
  if (/macro|gdp|inflation|monetary policy|federal reserve|\bfed\b/.test(sample)) return "Macro Research";
  if (/fixed income|treasur|credit|bond|rates/.test(sample)) return "Fixed Income";
  if (/equity research|target price|rating|analyst/.test(sample)) return "Equity Research";
  return "Research Report";
}

export type ExtractedReportMetadata = {
  title: string;
  publishedDate: string | null;
  reportType: string;
  excerpt: string;
  wordCount: number;
};

export function extractReportMetadata(text: string, fileName = ""): ExtractedReportMetadata {
  const cleaned = cleanReportText(text);
  const flat = flattenText(cleaned);
  const latinWords = flat.match(/[A-Za-z0-9]+/g)?.length ?? 0;
  const cjkChars = flat.match(/[\u3400-\u9fff]/g)?.length ?? 0;
  return {
    title: pickTitle(text, fileName),
    publishedDate: extractPublishedDate(text),
    reportType: inferReportType(text),
    excerpt: flat.length > 460 ? `${flat.slice(0, 460)}…` : flat,
    wordCount: latinWords + cjkChars,
  };
}
