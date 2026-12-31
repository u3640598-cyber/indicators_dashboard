import type { SocialAccount, SocialPost } from "../social/social-types.ts";
import { tagFinancialText } from "../insights/tagging.ts";

export type AlertInstrumentId = "hsi" | "spx" | "ticker-0700hk";

/** The same product tags used on Perspectives post cards, keyed by Indicator page. */
export const INSTRUMENT_PRODUCT_TAGS: Record<AlertInstrumentId, string[]> = {
  hsi: ["恒生指数 / 港股"],
  spx: ["S&P 500"],
  "ticker-0700hk": ["腾讯 (0700.HK)"],
};

export function postProductTags(post: Pick<SocialPost, "text">): string[] {
  return Array.from(new Set(tagFinancialText(post.text, 5).rows.map((row) => row.product)));
}

type AlertRule = { pattern: RegExp; label: string };

/**
 * Local, deterministic relevance agent that links Perspectives posts to
 * Indicator instruments. Add keywords here as the watchlist grows.
 */
export const ALERT_RULES: Record<AlertInstrumentId, AlertRule[]> = {
  hsi: [
    { pattern: /\bHSI\b/i, label: "HSI" },
    { pattern: /\bHang Seng(?:\s+(?:Index|China))?\b/i, label: "恒生指数" },
    { pattern: /恒生指数|恒指/, label: "恒指" },
    { pattern: /\b(?:HK|Hong Kong)\s+(?:stocks?|equities|market)\b/i, label: "港股" },
    {
      pattern: /港股|香港股市|A[- ]?shares?|A股|Chinese stocks?|Chinese (?:markets?|indices|equities)|China(?:'s)? (?:stocks?|markets?|equities|indices)|中概|中国股市|中国市场/i,
      label: "中国 / 港股",
    },
    { pattern: /\b(?:EWH|FXI|KWEB|MCHI|ASHR|2800\.HK)\b/i, label: "港股相关 ETF" },
  ],
  spx: [
    { pattern: /\bS&P\s*500\b|\bS&P500\b|\bS&P\b/i, label: "S&P 500" },
    { pattern: /\b(?:SPX|SPY|QQQ|DIA|VOO|IVV)\b/i, label: "SPX / 美股 ETF" },
    { pattern: /标普\s*500|标普500|标普|纳斯达克|纳指/i, label: "美股指数" },
    {
      pattern: /\b(?:Nasdaq|Wall Street|US stocks?|U\.S\. stocks?|US equities|U\.S\. equities|US market|U\.S\. market|US economy|U\.S\. economy)\b/i,
      label: "美国股市 / 经济",
    },
    { pattern: /美股|美国股市|美国经济/, label: "美股" },
    { pattern: /\b(?:Federal Reserve|Fed|inflation|tariffs?|treasur(?:y|ies))\b|美联储|通胀|关税|美债/i, label: "美国宏观" },
  ],
  "ticker-0700hk": [
    { pattern: /0700\.HK|00700|\b0700\b|\bTCEHY\b|\bNNND\.DE\b/i, label: "0700.HK" },
    { pattern: /\bTencent\b|腾讯/i, label: "腾讯" },
    { pattern: /\bWeChat\b|微信/i, label: "微信 / WeChat" },
    {
      pattern: /China(?:'s)? (?:tech|internet)|Chinese (?:tech|internet)|Hong Kong internet|HK internet|中国科技|中国互联网|恒生科技|\bHSTECH\b/i,
      label: "中国科技 / 互联网",
    },
  ],
};

export type InstrumentAlert = {
  post: SocialPost;
  account: SocialAccount | undefined;
  matched: string[];
};

export function matchInstrumentPost(post: Pick<SocialPost, "text">, instrumentId: AlertInstrumentId): string[] {
  const matched: string[] = [];
  for (const rule of ALERT_RULES[instrumentId]) {
    const flags = rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`;
    const regex = new RegExp(rule.pattern.source, flags);
    if (regex.test(post.text) && !matched.includes(rule.label)) matched.push(rule.label);
  }
  return matched;
}

export function buildInstrumentAlerts(posts: SocialPost[], accounts: SocialAccount[], instrumentId: AlertInstrumentId): InstrumentAlert[] {
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  return posts
    .flatMap((post) => {
      const matched = matchInstrumentPost(post, instrumentId);
      if (matched.length === 0) return [];
      return [{ post, account: accountById.get(post.accountId), matched }];
    })
    .sort((a, b) => Date.parse(b.post.createdAt) - Date.parse(a.post.createdAt));
}
