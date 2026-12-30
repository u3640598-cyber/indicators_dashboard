/**
 * Small zero-dependency API proxy for the Market Panel.
 *
 * GitHub Pages is static, so this handler is meant to be run locally by the
 * analyst (proxy/server.mjs) or deployed as a personal Cloudflare Worker
 * (proxy/worker.mjs). It holds no credentials: the browser sends the user's
 * key in the request over a trusted connection and the proxy forwards it to
 * the chosen provider.
 */

const MAX_BODY_BYTES = 128 * 1024;
const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
const DEFAULT_XQUIK_BASE = "https://xquik.com/api/v1";
const DEFAULT_XDEV_BASE = "https://api.x.com/2";
const ALLOWED_FORWARD_HEADERS = new Set(["accept", "authorization", "x-api-key", "x-quik-api-key", "api-key"]);

function json(status, payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...extraHeaders },
  });
}

function cors(origin = "*") {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Access-Control-Allow-Private-Network": "true",
    "Access-Control-Max-Age": "86400",
  };
}

function checkUrl(value, fallback) {
  let url;
  try {
    url = new URL(value || fallback);
  } catch {
    throw new Error("Invalid base URL");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only http(s) URLs are supported");
  return url.toString().replace(/\/+$/, "");
}

async function readError(response) {
  const text = await response.text();
  try {
    const parsed = JSON.parse(text);
    const detail = parsed.detail || parsed.message || parsed.error || parsed.title;
    if (typeof detail === "string" && detail) return `HTTP ${response.status}: ${detail}`;
  } catch {
    // keep plain text
  }
  return `HTTP ${response.status}${text ? `: ${text.slice(0, 200)}` : ""}`;
}

async function getJson(url, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    if (!response.ok) throw new Error(await readError(response));
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function lookupHandleMap(map, handle) {
  if (!map || typeof map !== "object") return "";
  if (typeof map[handle] === "string") return map[handle];
  const lower = handle.toLowerCase();
  const key = Object.keys(map).find((candidate) => candidate.toLowerCase() === lower);
  return key && typeof map[key] === "string" ? map[key] : "";
}

async function fetchXquik(body) {
  const base = checkUrl(body.baseUrl, DEFAULT_XQUIK_BASE);
  const apiKey = String(body.apiKey || "").trim();
  if (!apiKey) throw new Error("Missing Xquik API key");
  const accounts = Array.isArray(body.accounts) ? body.accounts.map(String) : [];
  if (accounts.length === 0) throw new Error("No accounts requested");
  const perAccount = Math.min(Math.max(Number(body.perAccount) || 20, 5), 100);
  const includeProfiles = body.includeProfiles !== false;
  const headers = { "x-api-key": apiKey, Accept: "application/json" };
  const results = [];
  for (const handle of accounts) {
    try {
      const profile = includeProfiles ? await getJson(`${base}/x/users/${encodeURIComponent(handle)}`, headers) : null;
      const tweetsResponse = await getJson(
        `${base}/x/users/${encodeURIComponent(handle)}/tweets?pageSize=${perAccount}&replies=exclude&retweets=exclude`,
        headers,
      );
      const tweets = Array.isArray(tweetsResponse.tweets) ? tweetsResponse.tweets : [];
      results.push({ handle, profile, tweets });
    } catch (error) {
      results.push({ handle, profile: null, tweets: [], error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (results.every((result) => result.error)) {
    return json(502, { error: results[0]?.error || "Xquik request failed", provider: "xquik", results });
  }
  return json(200, { provider: "xquik", fetchedAt: new Date().toISOString(), results });
}

async function fetchXdev(body) {
  const base = checkUrl(body.baseUrl, DEFAULT_XDEV_BASE);
  const bearer = String(body.bearerToken || "").trim();
  if (!bearer) throw new Error("Missing X Developer API bearer token");
  const accounts = Array.isArray(body.accounts) ? body.accounts.map(String) : [];
  if (accounts.length === 0) throw new Error("No accounts requested");
  const perAccount = Math.min(Math.max(Number(body.perAccount) || 20, 5), 100);
  const includeProfiles = body.includeProfiles !== false;
  const headers = { Authorization: `Bearer ${bearer}`, Accept: "application/json" };
  const results = [];
  for (const handle of accounts) {
    try {
      let profile = null;
      let userId = lookupHandleMap(body.userIds, handle);
      if (includeProfiles || !userId) {
        const profileResponse = await getJson(
          `${base}/users/by/username/${encodeURIComponent(handle)}?user.fields=description,public_metrics,verified,profile_image_url`,
          headers,
        );
        profile = profileResponse.data || null;
        if (!profile || !profile.id) throw new Error(`Account @${handle} was not found`);
        userId = String(profile.id);
      }
      const sinceId = lookupHandleMap(body.sinceIds, handle);
      let timelineUrl = `${base}/users/${encodeURIComponent(String(userId))}/tweets?max_results=${perAccount}&exclude=retweets,replies&tweet.fields=created_at,public_metrics,lang,author_id,note_tweet,referenced_tweets`;
      if (/^\d+$/.test(sinceId)) timelineUrl += `&since_id=${encodeURIComponent(sinceId)}`;
      const tweetsResponse = await getJson(
        timelineUrl,
        headers,
      );
      results.push({ handle, profile, tweets: Array.isArray(tweetsResponse.data) ? tweetsResponse.data : [] });
    } catch (error) {
      results.push({ handle, profile: null, tweets: [], error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (results.every((result) => result.error)) {
    return json(502, { error: results[0]?.error || "X Developer API request failed", provider: "xdev", results });
  }
  return json(200, { provider: "xdev", fetchedAt: new Date().toISOString(), results });
}

async function fetchReport(body) {
  let url;
  try {
    url = new URL(String(body.url || ""));
  } catch {
    return json(400, { ok: false, error: "Invalid report API URL" });
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return json(400, { ok: false, error: "Only http(s) URLs are supported" });
  }
  const headers = { Accept: "application/json" };
  if (body.headers && typeof body.headers === "object") {
    for (const [key, value] of Object.entries(body.headers)) {
      if (ALLOWED_FORWARD_HEADERS.has(key.toLowerCase()) && typeof value === "string") headers[key] = value;
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(url.toString(), { method: "GET", headers, signal: controller.signal, redirect: "follow" });
    const text = await response.text();
    return json(200, { ok: response.ok, status: response.status, bodyText: text.slice(0, 2_000_000) });
  } catch (error) {
    return json(502, { ok: false, error: `Report API request failed: ${error instanceof Error ? error.message : String(error)}` });
  } finally {
    clearTimeout(timer);
  }
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

async function fetchDocument(body) {
  let url;
  try {
    url = new URL(String(body.url || ""));
  } catch {
    return json(400, { ok: false, error: "Invalid document URL" });
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return json(400, { ok: false, error: "Only http(s) URLs are supported" });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const response = await fetch(url.toString(), {
      method: "GET",
      headers: { Accept: String(body.accept || "application/pdf,application/octet-stream,*/*"), "User-Agent": "Mozilla/5.0 (compatible; MarketPanel/1.0)" },
      signal: controller.signal,
      redirect: "follow",
    });
    const buffer = await response.arrayBuffer();
    if (!response.ok) {
      return json(200, { ok: false, status: response.status, contentType: response.headers.get("content-type") || "", error: `HTTP ${response.status}` });
    }
    if (buffer.byteLength > MAX_DOCUMENT_BYTES) {
      return json(413, { ok: false, error: "Document is larger than the 20 MB proxy limit" });
    }
    const disposition = response.headers.get("content-disposition") || "";
    const nameMatch = /filename\*?=(?:UTF-8'')?["']?([^"';]+)/i.exec(disposition);
    return json(200, {
      ok: true,
      status: response.status,
      contentType: response.headers.get("content-type") || "",
      fileName: nameMatch ? decodeURIComponent(nameMatch[1]) : "",
      size: buffer.byteLength,
      base64: arrayBufferToBase64(buffer),
    });
  } catch (error) {
    return json(502, { ok: false, error: `Document fetch failed: ${error instanceof Error ? error.message : String(error)}` });
  } finally {
    clearTimeout(timer);
  }
}

export async function handleRequest(request, { allowedOrigin = "*" } = {}) {
  const headers = cors(allowedOrigin);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/health") {
    return json(200, { ok: true, service: "market-panel-api-proxy" }, headers);
  }
  if (request.method !== "POST" || !["/fetch/social", "/fetch/report", "/fetch/document"].includes(url.pathname)) {
    return json(404, { error: "Not found. Use POST /fetch/social, POST /fetch/report or POST /fetch/document." }, headers);
  }
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_BODY_BYTES) return json(413, { error: "Request body too large" }, headers);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return json(413, { error: "Request body too large" }, headers);
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: "Invalid JSON body" }, headers);
  }
  try {
    let response;
    if (url.pathname === "/fetch/social") {
      if (body.provider === "xquik") response = await fetchXquik(body);
      else if (body.provider === "xdev") response = await fetchXdev(body);
      else response = json(400, { error: "provider must be xquik or xdev" });
    } else if (url.pathname === "/fetch/report") {
      response = await fetchReport(body);
    } else {
      response = await fetchDocument(body);
    }
    const mergedHeaders = new Headers(response.headers);
    for (const [key, value] of Object.entries(headers)) mergedHeaders.set(key, value);
    return new Response(response.body, { status: response.status, headers: mergedHeaders });
  } catch (error) {
    return json(502, { error: error instanceof Error ? error.message : String(error) }, headers);
  }
}
