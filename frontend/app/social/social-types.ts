export type SocialProvider = "demo" | "xquik" | "xdev";

export type SocialAccount = {
  id: string;
  handle: string;
  name: string;
  role: string;
  focus: string;
  color: string;
  initials: string;
  followers: number | null;
  following: number | null;
  description: string;
  verified: boolean;
  xUserId?: string;
  xName?: string;
};

export type SocialPost = {
  id: string;
  accountId: string;
  handle: string;
  authorName: string;
  text: string;
  createdAt: string;
  url: string;
  lang: string;
  likeCount: number | null;
  replyCount: number | null;
  repostCount: number | null;
  viewCount: number | null;
  isReply: boolean;
  isRetweet: boolean;
  mediaUrls: string[];
  source: string;
};

export type SocialSnapshot = {
  meta: {
    provider: string;
    snapshotOf?: string;
    fetchedAt: string;
    perAccountLimit: number;
    accountCount: number;
    postCount: number;
    note: string;
  };
  accounts: SocialAccount[];
  posts: SocialPost[];
};

export type ProviderProfilePayload = Record<string, unknown>;
export type ProviderTweetPayload = Record<string, unknown>;

export type ProviderResult = {
  handle: string;
  profile: ProviderProfilePayload | null;
  tweets: ProviderTweetPayload[];
  error?: string;
};

export type ProviderFetchResponse = {
  provider: "xquik" | "xdev";
  fetchedAt: string;
  results: ProviderResult[];
};

export type SocialSettings = {
  provider: SocialProvider;
  xquikKey: string;
  xquikBase: string;
  xdevToken: string;
  xdevBase: string;
  proxyUrl: string;
  autoRefresh: boolean;
};

export const DEFAULT_SOCIAL_SETTINGS: SocialSettings = {
  provider: "demo",
  xquikKey: "",
  xquikBase: "https://xquik.com/api/v1",
  xdevToken: "",
  xdevBase: "https://api.x.com/2",
  proxyUrl: "",
  autoRefresh: true,
};

export const SOCIAL_ACCOUNT_HANDLES = ["BillAckman", "HAOHONG_CFA", "realDonaldTrump", "elonmusk"] as const;

function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function textOrEmpty(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#0?39;|&apos;/g, "'");
}

function toIsoDate(raw: unknown): string {
  const value = textOrEmpty(raw);
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : value;
}

function mapAuthorName(author: unknown): string {
  if (!author || typeof author !== "object") return "";
  return textOrEmpty((author as Record<string, unknown>).name);
}

export function normalizeXquikTweet(tweet: ProviderTweetPayload, account: SocialAccount): SocialPost {
  const id = textOrEmpty(tweet.id);
  const handle = account.handle;
  const media = Array.isArray(tweet.media) ? tweet.media : [];
  const mediaUrls = media.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const url = (item as Record<string, unknown>).mediaUrl;
    return typeof url === "string" && url ? [url] : [];
  });
  return {
    id,
    accountId: account.id,
    handle,
    authorName: mapAuthorName(tweet.author) || account.name,
    text: decodeHtmlEntities(textOrEmpty(tweet.text)),
    createdAt: toIsoDate(tweet.createdAt),
    url: textOrEmpty(tweet.url) || `https://x.com/${handle}/status/${id}`,
    lang: textOrEmpty(tweet.lang),
    likeCount: numOrNull(tweet.likeCount),
    replyCount: numOrNull(tweet.replyCount),
    repostCount: numOrNull(tweet.retweetCount),
    viewCount: numOrNull(tweet.viewCount),
    isReply: Boolean(tweet.isReply),
    isRetweet: Boolean(tweet.isRetweet),
    mediaUrls,
    source: "xquik",
  };
}

export function normalizeXdevTweet(tweet: ProviderTweetPayload, account: SocialAccount): SocialPost {
  const id = textOrEmpty(tweet.id);
  const handle = account.handle;
  const metrics = (tweet.public_metrics && typeof tweet.public_metrics === "object" ? tweet.public_metrics : {}) as Record<string, unknown>;
  const note = (tweet.note_tweet && typeof tweet.note_tweet === "object" ? tweet.note_tweet : {}) as Record<string, unknown>;
  return {
    id,
    accountId: account.id,
    handle,
    authorName: account.name,
    text: textOrEmpty(note.text) || textOrEmpty(tweet.text),
    createdAt: toIsoDate(tweet.created_at),
    url: `https://x.com/${handle}/status/${id}`,
    lang: textOrEmpty(tweet.lang),
    likeCount: numOrNull(metrics.like_count),
    replyCount: numOrNull(metrics.reply_count),
    repostCount: numOrNull(metrics.retweet_count),
    viewCount: numOrNull(metrics.impression_count),
    isReply: Boolean(tweet.referenced_tweets && Array.isArray(tweet.referenced_tweets) && tweet.referenced_tweets.some((ref: unknown) => ref && typeof ref === "object" && (ref as Record<string, unknown>).type === "replied_to")),
    isRetweet: Boolean(tweet.referenced_tweets && Array.isArray(tweet.referenced_tweets) && tweet.referenced_tweets.some((ref: unknown) => ref && typeof ref === "object" && (ref as Record<string, unknown>).type === "retweeted")),
    mediaUrls: [],
    source: "xdev",
  };
}

function applyProfile(account: SocialAccount, profile: ProviderProfilePayload | null, provider: SocialProvider): SocialAccount {
  if (!profile) return account;
  const metrics = (profile.public_metrics && typeof profile.public_metrics === "object" ? profile.public_metrics : {}) as Record<string, unknown>;
  return {
    ...account,
    xUserId: textOrEmpty(profile.id) || account.xUserId,
    xName: textOrEmpty(profile.name) || account.xName,
    followers: numOrNull(profile.followers) ?? numOrNull(metrics.followers_count) ?? account.followers,
    following: numOrNull(profile.following) ?? numOrNull(metrics.following_count) ?? account.following,
    description: textOrEmpty(profile.description) || account.description,
    verified: typeof profile.verified === "boolean" ? profile.verified : account.verified,
    // For Developer API the profile username may differ in case; keep our canonical tracked handle.
    handle: provider === "xquik" ? (textOrEmpty(profile.username) || account.handle) : account.handle,
  };
}

export function normalizeProviderResponse(payload: ProviderFetchResponse, baseAccounts: SocialAccount[]): { accounts: SocialAccount[]; posts: SocialPost[] } {
  const accountsByHandle = new Map(baseAccounts.map((account) => [account.handle.toLowerCase(), account]));
  const nextAccounts = new Map(baseAccounts.map((account) => [account.id, account]));
  const postsById = new Map<string, SocialPost>();
  for (const result of payload.results) {
    const account = accountsByHandle.get(result.handle.toLowerCase());
    if (!account) continue;
    const updated = applyProfile(account, result.profile, payload.provider);
    nextAccounts.set(account.id, updated);
    for (const tweet of result.tweets) {
      const post = payload.provider === "xquik" ? normalizeXquikTweet(tweet, updated) : normalizeXdevTweet(tweet, updated);
      if (post.id) postsById.set(post.id, post);
    }
  }
  const accounts = baseAccounts.map((account) => nextAccounts.get(account.id) ?? account);
  const posts = Array.from(postsById.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { accounts, posts };
}

export function mergeSocialPosts(incoming: SocialPost[], existing: SocialPost[], maxPosts = 160): SocialPost[] {
  const byId = new Map<string, SocialPost>();
  for (const post of existing) byId.set(post.id, post);
  for (const post of incoming) byId.set(post.id, post);
  return Array.from(byId.values())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, maxPosts);
}

export function latestPostIdByHandle(posts: SocialPost[]): Record<string, string> {
  const latest: Record<string, string> = {};
  const sorted = [...posts].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  for (const post of sorted) {
    if (!latest[post.handle] && /^\d+$/.test(post.id)) latest[post.handle] = post.id;
  }
  return latest;
}
