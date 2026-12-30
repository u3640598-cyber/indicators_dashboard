import {
  SOCIAL_ACCOUNT_HANDLES,
  type ProviderFetchResponse,
  type ProviderResult,
  type SocialSettings,
} from "./social-types.ts";

const PER_ACCOUNT_LIMIT = 20;

export type LiveFetchOptions = {
  perAccount?: number;
  includeProfiles?: boolean;
  sinceIds?: Record<string, string>;
  userIds?: Record<string, string>;
};

function trimBase(base: string) {
  return base.trim().replace(/\/+$/, "");
}

function clampLimit(value: number | undefined): number {
  return Math.min(Math.max(Math.round(value ?? PER_ACCOUNT_LIMIT), 5), 100);
}

function mapLookup(map: Record<string, string> | undefined, handle: string): string | undefined {
  if (!map) return undefined;
  if (map[handle]) return map[handle];
  const lower = handle.toLowerCase();
  const key = Object.keys(map).find((candidate) => candidate.toLowerCase() === lower);
  return key ? map[key] : undefined;
}

async function readError(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const detail = parsed.detail ?? parsed.message ?? parsed.error ?? parsed.title;
    if (typeof detail === "string" && detail) return `HTTP ${response.status}: ${detail}`;
    const errors = parsed.errors;
    if (Array.isArray(errors) && errors.length > 0) {
      const first = errors[0] as Record<string, unknown>;
      if (typeof first.message === "string") return `HTTP ${response.status}: ${first.message}`;
    }
  } catch {
    // Plain-text error bodies are fine too.
  }
  return `HTTP ${response.status}${text ? `: ${text.slice(0, 180)}` : ""}`;
}

async function fetchJson(url: string, options: RequestInit, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetchImpl(url, { ...options, signal: controller.signal });
    if (!response.ok) throw new Error(await readError(response));
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchXquikDirect(
  settings: SocialSettings,
  options: LiveFetchOptions = {},
  fetchImpl: typeof fetch = fetch,
): Promise<ProviderFetchResponse> {
  const base = trimBase(settings.xquikBase || "https://xquik.com/api/v1");
  const apiKey = settings.xquikKey.trim();
  if (!apiKey) throw new Error("请先在 API 设置中填写 Xquik API Key。");
  const limit = clampLimit(options.perAccount);
  const includeProfiles = options.includeProfiles !== false;
  const results: ProviderResult[] = [];
  for (const handle of SOCIAL_ACCOUNT_HANDLES) {
    try {
      const profile = includeProfiles
        ? (await fetchJson(`${base}/x/users/${encodeURIComponent(handle)}`, {
            headers: { "x-api-key": apiKey, Accept: "application/json" },
          }, fetchImpl)) as Record<string, unknown>
        : null;
      const tweetsResponse = (await fetchJson(
        `${base}/x/users/${encodeURIComponent(handle)}/tweets?pageSize=${limit}&replies=exclude&retweets=exclude`,
        { headers: { "x-api-key": apiKey, Accept: "application/json" } },
        fetchImpl,
      )) as Record<string, unknown>;
      const tweets = Array.isArray(tweetsResponse.tweets) ? tweetsResponse.tweets as Record<string, unknown>[] : [];
      results.push({ handle, profile, tweets });
    } catch (error) {
      results.push({ handle, profile: null, tweets: [], error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (results.every((result) => result.error)) {
    throw new Error(results[0]?.error ?? "Xquik API 请求失败");
  }
  return { provider: "xquik", fetchedAt: new Date().toISOString(), results };
}

export async function fetchXdevDirect(
  settings: SocialSettings,
  options: LiveFetchOptions = {},
  fetchImpl: typeof fetch = fetch,
): Promise<ProviderFetchResponse> {
  const base = trimBase(settings.xdevBase || "https://api.x.com/2");
  const bearer = settings.xdevToken.trim();
  if (!bearer) throw new Error("请先在 API 设置中填写 X Developer API Bearer Token。");
  const headers = { Authorization: `Bearer ${bearer}`, Accept: "application/json" };
  const limit = clampLimit(options.perAccount);
  const includeProfiles = options.includeProfiles !== false;
  const results: ProviderResult[] = [];
  for (const handle of SOCIAL_ACCOUNT_HANDLES) {
    try {
      let profile: Record<string, unknown> | null = null;
      let userId = mapLookup(options.userIds, handle);
      if (includeProfiles || !userId) {
        const profileResponse = (await fetchJson(
          `${base}/users/by/username/${encodeURIComponent(handle)}?user.fields=description,public_metrics,verified,profile_image_url`,
          { headers },
          fetchImpl,
        )) as { data?: Record<string, unknown> };
        profile = profileResponse.data ?? null;
        if (!profile || !profile.id) throw new Error(`找不到账号 @${handle}`);
        userId = String(profile.id);
      }
      const sinceId = mapLookup(options.sinceIds, handle);
      let timelineUrl = `${base}/users/${encodeURIComponent(userId)}/tweets?max_results=${limit}&exclude=retweets,replies&tweet.fields=created_at,public_metrics,lang,author_id,note_tweet,referenced_tweets`;
      if (sinceId && /^\d+$/.test(sinceId)) timelineUrl += `&since_id=${encodeURIComponent(sinceId)}`;
      const tweetsResponse = (await fetchJson(timelineUrl, { headers }, fetchImpl)) as { data?: Record<string, unknown>[] };
      results.push({ handle, profile, tweets: tweetsResponse.data ?? [] });
    } catch (error) {
      results.push({ handle, profile: null, tweets: [], error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (results.every((result) => result.error)) {
    throw new Error(results[0]?.error ?? "X Developer API 请求失败");
  }
  return { provider: "xdev", fetchedAt: new Date().toISOString(), results };
}

export async function fetchViaProxy(
  settings: SocialSettings,
  fetchImpl: typeof fetch = fetch,
  options: LiveFetchOptions = {},
): Promise<ProviderFetchResponse> {
  const proxy = trimBase(settings.proxyUrl);
  if (!proxy) throw new Error("未配置 API 代理地址");
  if (settings.provider === "demo") throw new Error("Demo 模式不能调用代理");
  const body = {
    provider: settings.provider,
    baseUrl: settings.provider === "xquik" ? settings.xquikBase : settings.xdevBase,
    apiKey: settings.provider === "xquik" ? settings.xquikKey.trim() : "",
    bearerToken: settings.provider === "xdev" ? settings.xdevToken.trim() : "",
    accounts: [...SOCIAL_ACCOUNT_HANDLES],
    perAccount: clampLimit(options.perAccount),
    includeProfiles: options.includeProfiles !== false,
    sinceIds: options.sinceIds ?? {},
    userIds: options.userIds ?? {},
  };
  if ((settings.provider === "xquik" && !body.apiKey) || (settings.provider === "xdev" && !body.bearerToken)) {
    throw new Error(settings.provider === "xquik" ? "请先在 API 设置中填写 Xquik API Key。" : "请先在 API 设置中填写 X Developer API Bearer Token。");
  }
  const response = await fetchJson(`${proxy}/fetch/social`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  }, fetchImpl);
  const payload = response as Partial<ProviderFetchResponse>;
  if (!payload || payload.provider !== settings.provider || !Array.isArray(payload.results)) {
    throw new Error("代理返回了无法识别的数据格式");
  }
  return payload as ProviderFetchResponse;
}

export async function fetchLiveSocial(
  settings: SocialSettings,
  fetchImpl: typeof fetch = fetch,
  options: LiveFetchOptions = {},
): Promise<{ payload: ProviderFetchResponse; viaProxy: boolean }> {
  if (settings.provider === "demo") throw new Error("Demo 模式使用内置快照，不需要请求外部 API");
  if (settings.proxyUrl.trim()) {
    return { payload: await fetchViaProxy(settings, fetchImpl, options), viaProxy: true };
  }
  const payload = settings.provider === "xquik"
    ? await fetchXquikDirect(settings, options, fetchImpl)
    : await fetchXdevDirect(settings, options, fetchImpl);
  return { payload, viaProxy: false };
}

export function friendlyFetchError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof TypeError || /Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return "请求未能完成：可能是浏览器 CORS 限制或网络错误。GitHub Pages 是纯静态站点，请填写已部署的 API 代理地址（本地可运行 project 的 proxy/server.mjs）后重试。";
  }
  if (/401|Unauthorized|unauthenticated/i.test(message)) return `${message}（请检查 API Key / Bearer Token 是否正确、已复制完整）`;
  if (/403|Forbidden/i.test(message)) return `${message}（Key 有效但当前套餐无该接口权限或额度不足）`;
  if (/429/i.test(message)) return `${message}（请求过于频繁，请稍后再试）`;
  if (/AbortError/i.test(message)) return "请求超时，请稍后重试。";
  return message;
}
