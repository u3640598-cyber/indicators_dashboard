export type Stance = "Strong Bear" | "Bear" | "Neutral" | "Bull" | "Strong Bull";
export type Horizon = "Short term" | "Mid term" | "Long term";

export type TagRow = {
  product: string;
  stance: Stance;
  horizon: Horizon;
};

export type ReportInsights = {
  summary: {
    coreView: string;
    productViews: string[];
    customIndices: { name: string; value: string }[];
  };
  tags: TagRow[];
  source: "curated" | "auto";
};

const PRODUCT_RULES: { label: string; pattern: RegExp }[] = [
  { label: "S&P 500", pattern: /\bS&P\s*500\b|\bS&P500\b|\bS&P\b|\bSPX\b|\bSPY\b|\bVOO\b|\bIVV\b|标普\s*500|标普500|标普|美股(?:指数)?|US stocks?|U\.S\. stocks?|US equities|U\.S\. equities|Wall Street|美国股市|美国股票/gi },
  { label: "Nasdaq 100", pattern: /Nasdaq|纳指|纳斯达克|\bQQQ\b/gi },
  { label: "恒生指数 / 港股", pattern: /\bHSI\b|Hang Seng|恒生指数|恒指|港股|香港股市|\bHK stocks?\b|Hong Kong stocks?|\bChinese stocks?\b|China(?:'s)? (?:stocks?|markets?|equities|indices)|\bChinese markets?\b|中国股市|中国市场|\bA[- ]?shares?\b|A股|\bEWH\b|\bFXI\b|\bKWEB\b|\bMCHI\b|\bASHR\b|\b2800\.HK\b/gi },
  { label: "腾讯 (0700.HK)", pattern: /0700\.HK|00700|\b0700\b|\bTencent\b|腾讯|\bTCEHY\b/gi },
  { label: "China Tech / 中国科技", pattern: /China(?:'s)? (?:tech|internet)|Chinese (?:tech|internet)|中国科技|中国互联网|香港互联网|恒生科技|\bHSTECH\b/gi },
  { label: "AI / 半导体", pattern: /\bAI\b|artificial intelligence|人工智能|大模型|semiconductors?|半导体|\bNVDA\b|\bSOXL\b|\bSMH\b/gi },
  { label: "Nvidia (NVDA)", pattern: /Nvidia|\bNVDA\b|英伟达/gi },
  { label: "Tesla (TSLA)", pattern: /Tesla|\bTSLA\b|特斯拉/gi },
  { label: "Fannie / Freddie", pattern: /Fannie|Freddie|\bF2\b|房利美|房地美/gi },
  { label: "US Treasuries / Rates", pattern: /Treasur(?:y|ies)|美债|美国国债|10[- ]?year|\b10Y\b|\b2Y\b|yields?|收益率|降息|加息|rate (?:cut|hike|hikes)|interest rates?|Fed\b|Federal Reserve|美联储|\bFOMC\b/gi },
  { label: "US Dollar", pattern: /\bUSD\b|\bdollar\b|美元/gi },
  { label: "Gold", pattern: /\bgold\b|黄金|\bXAU\b|\bGLD\b/gi },
  { label: "Silver", pattern: /\bsilver\b|白银|\bXAG\b/gi },
  { label: "Copper", pattern: /\bcopper\b|铜/gi },
  { label: "Aluminium", pattern: /aluminium|aluminum|铝/gi },
  { label: "Oil", pattern: /\boil\b|crude|原油|油价/gi },
  { label: "Bitcoin / Crypto", pattern: /bitcoin|crypto(?:currency)?|以太坊|ethereum|\bBTC\b|加密货币/gi },
  { label: "China Macro", pattern: /China(?:'s)? (?:economy|economic|GDP|growth)|Chinese economy|中国经济|中国GDP|内需|人民币|\bYuan\b|\bCNY\b|\bRMB\b/gi },
  { label: "US Macro / Policy", pattern: /US economy|U\.S\. economy|GDP|inflation|通胀|关税|tariffs?|US policy|Trump administration|白宫|美国总统|jobs report|nonfarm|payrolls|非农|就业/gi },
];

const STRONG_BULL = /\b(?:extremely bullish|very bullish|strongly bullish|strong buy|to the moon|massive upside|huge upside|greatest opportunity|record high|all-time high|historic high|superb|strongest|boom(?:ing)?)\b|极度看多|强烈看多|非常看好|大牛市|暴涨|历史新高|史上新高|重大机会/gi;
const BULL = /\b(?:bullish|buy(?:ing)?|go long|long position|rally|rallies|rallied|upside|outperform|overweight|attractive|positive|opportunity|recovery|rebound|rebounds|rebounded|strong|soaring|surge|surges|surged|boom|tailwind|constructive|favou?r(?:s|ed|able)?|prefer(?:s|red)?|supportive|upturn|breakout|new high|growth|expansion|resilien(?:t|ce)|optimis(?:m|tic)|improv(?:e|ed|ing|ement))\b|看多|看涨|反弹|回升|利好|乐观|买入|增持|走高|突破|新高|强势|复苏|上行|机会|吸引|偏好|支撑|改善/gi;
const STRONG_BEAR = /\b(?:extremely bearish|very bearish|strongly bearish|strong sell|meltdown|collapse|catastroph(?:e|ic)|panic|severe|devastating|crash(?:ed|ing)?)\b|极度看空|强烈看空|极度悲观|崩盘|危机|硬着陆|大暴跌/gi;
const BEAR = /\b(?:bearish|sell(?:ing)?|short(?:ing)?|plunge|plunges|plunged|slump(?:ed|s)?|decline|declines|downside|underperform|underweight|weak|weaken(?:ing|s|ed)?|recession|downgrade(?:d)?|headwind|warning|bubble|slowdown|contraction|pressure|falling|falls|fall|drop|drops|dropped|tumble|tumbles|tumbled|crash|correction|drag|negative|uncertainty|risk(?:s|y)?|concern(?:s)?|crisis|default|inverted|inversion|tariff(?:s)?|hike(?:s)?|tighten(?:ing|s|ed)?|plunge(?:d|s)?|lack of conviction|low conviction|volatile|volatility)\b|看空|看跌|利空|下跌|暴跌|下滑|疲弱|放缓|衰退|风险|警告|泡沫|承压|回落|卖出|减持|低迷|悲观|担忧|加息|收紧|关税|倒挂|波动/gi;

const SHORT_TERM = /\b(?:short[- ]term|short[- ]run|near[- ]term|tactical|today|this week|this morning|pre-?market|tomorrow|next week|intraday|this month|this quarter)\b|短期|短线|本周|今日|近期|盘中|短期来看/gi;
const MID_TERM = /\b(?:mid[- ]?term|medium[- ]?term|next year|outlook|over the next|coming (?:months|year)|quarters?|in 202[5-9]|202[5-9] (?:outlook|year)|year[- ]ahead)\b|中期|未来一年|明年|季度|年度|前景|展望|202[5-9]年/gi;
const LONG_TERM = /\b(?:long[- ]term|long[- ]run|secular|structural|multi[- ]year|decades?|over the years|years ahead)\b|长期|长远|结构性|十年|未来几年|长期持有/gi;

export type TaggedText = {
  rows: TagRow[];
  overallStance: Stance;
  horizons: Horizon[];
};

function countMatches(text: string, pattern: RegExp): number {
  const regex = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
  return Array.from(text.matchAll(regex)).length;
}

function stanceScore(text: string): number {
  return 3 * countMatches(text, STRONG_BULL) + countMatches(text, BULL) - 3 * countMatches(text, STRONG_BEAR) - countMatches(text, BEAR);
}

export function stanceFromScore(score: number): Stance {
  if (score >= 3) return "Strong Bull";
  if (score >= 1) return "Bull";
  if (score <= -3) return "Strong Bear";
  if (score <= -1) return "Bear";
  return "Neutral";
}

function detectProducts(text: string): string[] {
  const hits: { label: string; index: number }[] = [];
  for (const rule of PRODUCT_RULES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`);
    const match = regex.exec(text);
    if (match) hits.push({ label: rule.label, index: match.index });
  }
  return hits.sort((a, b) => a.index - b.index).map((hit) => hit.label);
}

function detectHorizons(text: string): Horizon[] {
  const horizons: Horizon[] = [];
  if (countMatches(text, SHORT_TERM) > 0) horizons.push("Short term");
  if (countMatches(text, MID_TERM) > 0) horizons.push("Mid term");
  if (countMatches(text, LONG_TERM) > 0) horizons.push("Long term");
  return horizons;
}

function splitSentences(text: string): string[] {
  const cleaned = text
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
    .replace(/\r/g, "\n");
  return cleaned
    .split(/(?<=[.!?。！？])\s+|\n+/)
    .flatMap((sentence) => sentence.split(/\s+(?=(?:but|while|whereas|however)\b)/i))
    .flatMap((sentence) => sentence.split(/(?<=[，,；;])\s*(?=(?:但|但是|然而|不过))/u))
    .map((sentence) => sentence.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function sortedScore(map: Map<Horizon, number>): Stance {
  let total = 0;
  for (const value of map.values()) total += value;
  return stanceFromScore(total);
}

export function tagFinancialText(text: string, maxRows = 5): TaggedText {
  const sentences = splitSentences(text);
  const allScore = sentences.reduce((sum, sentence) => sum + stanceScore(sentence), 0);
  const overallStance = stanceFromScore(allScore);
  const globalHorizons = Array.from(new Set(sentences.flatMap((sentence) => detectHorizons(sentence))));

  type Accumulator = {
    order: number;
    allScore: number;
    sentenceCount: number;
    byHorizon: Map<Horizon, number>;
    explicitHorizons: Set<Horizon>;
  };
  const products = new Map<string, Accumulator>();
  let order = 0;
  for (const sentence of sentences) {
    const sentenceProducts = detectProducts(sentence);
    if (sentenceProducts.length === 0) continue;
    const score = stanceScore(sentence);
    const horizons = detectHorizons(sentence);
    for (const product of sentenceProducts) {
      let accumulator = products.get(product);
      if (!accumulator) {
        accumulator = { order: order++, allScore: 0, sentenceCount: 0, byHorizon: new Map(), explicitHorizons: new Set() };
        products.set(product, accumulator);
      }
      accumulator.allScore += score;
      accumulator.sentenceCount += 1;
      if (horizons.length > 0) {
        for (const horizon of horizons) {
          accumulator.explicitHorizons.add(horizon);
          accumulator.byHorizon.set(horizon, (accumulator.byHorizon.get(horizon) ?? 0) + score);
        }
      }
    }
  }

  const rows: TagRow[] = [];
  if (products.size === 0) {
    const horizons = globalHorizons.length > 0 ? globalHorizons : ["Mid term" as Horizon];
    for (const horizon of horizons) rows.push({ product: "General / 其他", stance: overallStance, horizon });
  } else {
    const sortedProducts = Array.from(products.entries()).sort((a, b) => a[1].order - b[1].order);
    for (const [product, accumulator] of sortedProducts) {
      if (accumulator.explicitHorizons.size > 0) {
        const horizonOrder: Horizon[] = ["Short term", "Mid term", "Long term"];
        for (const horizon of horizonOrder) {
          if (!accumulator.explicitHorizons.has(horizon)) continue;
          rows.push({ product, stance: stanceFromScore(accumulator.byHorizon.get(horizon) ?? accumulator.allScore), horizon });
        }
      } else {
        const horizons = globalHorizons.length > 0 ? globalHorizons : ["Mid term" as Horizon];
        const stance = stanceFromScore(accumulator.allScore / Math.max(1, accumulator.sentenceCount) + (accumulator.sentenceCount > 0 ? 0 : allScore));
        for (const horizon of horizons) rows.push({ product, stance, horizon });
      }
    }
  }
  if (rows.length === 0) {
    rows.push({ product: "General / 其他", stance: overallStance, horizon: globalHorizons[0] ?? "Mid term" });
  }
  // Keep at most maxRows, preferring rows with non-neutral stance and explicit product order.
  const trimmed = rows.length > maxRows ? rows.slice(0, maxRows) : rows;
  const horizons = Array.from(new Set(rows.map((row) => row.horizon)));
  return { rows: trimmed, overallStance, horizons };
}

export function postSummary(text: string): string | null {
  const raw = text.trim();
  if (raw.length <= 50) return null;
  const cleaned = raw
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  const sentences = cleaned.split(/(?<=[.!?。！？])\s+/).map((sentence) => sentence.trim()).filter(Boolean);
  let summary = "";
  for (const sentence of sentences) {
    if (!summary) {
      summary = sentence.length > 180 ? `${sentence.slice(0, 180).trimEnd()}…` : sentence;
    } else if (summary.length + sentence.length + 1 <= 230) {
      summary = `${summary} ${sentence}`;
    } else {
      break;
    }
    if (summary.length >= 100) break;
  }
  return summary || `${cleaned.slice(0, 180).trimEnd()}…`;
}

export function buildReportFallbackInsights(text: string): ReportInsights {
  let flat = text.replace(/\s+/g, " ").trim();
  const commentaryHeadline = flat.toLowerCase().indexOf("weekly commentary");
  if (commentaryHeadline > 0 && commentaryHeadline < 1000) flat = flat.slice(commentaryHeadline);
  const tagged = tagFinancialText(flat, 4);
  const summary = flat.length > 300 ? `${flat.slice(0, 300).trimEnd()}…` : flat;
  return {
    summary: {
      coreView: summary,
      productViews: tagged.rows.map((row) => `${row.product}：${row.stance}（${row.horizon}）`),
      customIndices: [],
    },
    tags: tagged.rows,
    source: "auto",
  };
}

export type ReportSide = "Buyside" | "Sellside";

export type ReportSideInfo = {
  side: ReportSide;
  department: string;
  source: "curated" | "auto";
};

const SELLSIDE_RULES: { pattern: RegExp; weight: number }[] = [
  { pattern: /global investment research|investment research division|equity research|fixed income research|portfolio strategy research|global research|research division/gi, weight: 5 },
  { pattern: /global macro strategist|cross-asset strategy|cross-asset dispatches|commodities (?:strategy|strategist)|global foundation|portfolio strategy/gi, weight: 4 },
  { pattern: /sell[- ]?side|investment bank|brokerage|securities research|分析师评级|目标价|券商研报|卖方研究/gi, weight: 3 },
  { pattern: /morgan stanley research|goldman sachs & co\. llc|bofa securities|j\.p\. morgan research|citi research|ubs global research|hsbc global research/gi, weight: 2 },
];

const BUYSIDE_RULES: { pattern: RegExp; weight: number }[] = [
  { pattern: /blackrock investment institute|bii global weekly commentary|investment institute/gi, weight: 6 },
  { pattern: /asset management|investment management|alternative asset manager|private markets|private credit|private equity/gi, weight: 4 },
  { pattern: /chief economist|the daily spark|investment outlook|weekly commentary|portfolio manager|wealth management/gi, weight: 4 },
  { pattern: /oaktree|brookfield asset management|apollo global management|黑石|贝莱德|布鲁克菲尔德|橡树资本/gi, weight: 3 },
];

const BUYSIDE_INSTITUTIONS = new Set(["blackrock", "apollo", "brookfield", "oaktree", "ramp", "blackstone", "kkr"]);
const SELLSIDE_INSTITUTIONS = new Set([
  "goldman-sachs", "morgan-stanley", "bofa", "jpmorgan", "citi", "ubs", "hsbc", "cicc",
  "citic-securities", "htsc", "gf-securities", "cms-china", "industrial-securities", "guotai-junan",
]);

const DESK_RULES: { pattern: RegExp; side: ReportSide; department: string }[] = [
  { pattern: /cross-asset flows and allocations|global fixed income supply outlook|fixed income supply outlook/gi, side: "Sellside", department: "Research · Cross-Asset Flows & Fixed Income Strategy" },
  { pattern: /global macro strategist|top 10 surprises/gi, side: "Sellside", department: "Research · Global Macro Strategy" },
  { pattern: /cross-asset dispatches|year-end wrap-up: top of the charts/gi, side: "Sellside", department: "Research · Cross-Asset Strategy" },
  { pattern: /commodity matters|commodities strategist/gi, side: "Sellside", department: "Research · Commodities Strategy" },
  { pattern: /global views[:\s]|economics research|global investment research/gi, side: "Sellside", department: "Global Investment Research · Economics Research" },
  { pattern: /blackrock investment institute|bii global weekly commentary/gi, side: "Buyside", department: "BlackRock Investment Institute · Weekly Commentary" },
  { pattern: /the daily spark|apollo chief economist/gi, side: "Buyside", department: "Apollo Global Management · Chief Economist / The Daily Spark" },
  { pattern: /oaktree|howard marks/gi, side: "Buyside", department: "Oaktree Capital Management · Co-Chairman Howard Marks" },
  { pattern: /brookfield.*(?:investment outlook|outlook)|2027 investment outlook/gi, side: "Buyside", department: "Brookfield Asset Management · Investment Strategy" },
];

function scoreRules(text: string, rules: { pattern: RegExp; weight: number }[]): number {
  let score = 0;
  for (const rule of rules) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`);
    const count = Array.from(text.matchAll(regex)).length;
    if (count > 0) score += rule.weight * (1 + 0.35 * Math.log2(count));
  }
  return score;
}

/**
 * Decide Buyside / Sellside from the report's department / desk imprint
 * (e.g. Global Investment Research → Sellside; BlackRock Investment Institute
 * or Apollo Chief Economist → Buyside), not just the brand name.
 */
export function classifyReportSide(
  text: string,
  fileName = "",
  institutionId = "",
  reportType = "",
): ReportSideInfo {
  const sample = `${text}\n${fileName}`;
  const departmentMatch = DESK_RULES.find((rule) => {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`);
    return regex.test(sample);
  });
  let sellScore = scoreRules(sample, SELLSIDE_RULES);
  let buyScore = scoreRules(sample, BUYSIDE_RULES);
  if (SELLSIDE_INSTITUTIONS.has(institutionId)) sellScore += 1;
  if (BUYSIDE_INSTITUTIONS.has(institutionId)) buyScore += 1;
  const side: ReportSide = buyScore > sellScore
    ? "Buyside"
    : sellScore > buyScore
      ? "Sellside"
      : departmentMatch?.side ?? "Sellside";
  const fallbackDepartment = reportType ? `${reportType} · 未注明部门` : "未注明部门";
  return {
    side,
    department: departmentMatch?.department ?? fallbackDepartment,
    source: "auto",
  };
}
