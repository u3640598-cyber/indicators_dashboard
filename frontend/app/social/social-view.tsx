"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { applyFilterPipeline, createAccountFilter, createTagFilter } from "../../filter/index.mjs";
import { fetchLiveSocial, friendlyFetchError } from "./social-fetcher";
import { matchInstrumentPost } from "../alerts/alert-matching";
import TagRows from "../insights/tag-rows";
import { postSummary, tagFinancialText } from "../insights/tagging";
import { readSocialFilters, saveSocialFilters, scopedStorageKey } from "../auth-store";
import { persistScopedPreference, removeScopedPreference } from "../cloud-prefs";
import {
  DEFAULT_SOCIAL_SETTINGS,
  latestPostIdByHandle,
  mergeSocialPosts,
  normalizeProviderResponse,
  type SocialAccount,
  type SocialPost,
  type SocialProvider,
  type SocialSettings,
  type SocialSnapshot,
} from "./social-types";

const STORAGE_KEY = "panel.social-api-settings.v1";
const PAGE_SIZE = 12;
const AUTO_REFRESH_MS = 15000;
const INDICATOR_LINKS = [
  { id: "hsi" as const, label: "HSI", href: "#indicators/indices/hsi" },
  { id: "spx" as const, label: "SPX", href: "#indicators/indices/spx" },
  { id: "ticker-0700hk" as const, label: "0700.HK", href: "#indicators/ticker" },
];
const STANCE_OPTIONS = ["Strong Bear", "Bear", "Neutral", "Bull", "Strong Bull"] as const;
const HORIZON_OPTIONS = ["Short term", "Mid term", "Long term"] as const;

function readStoredSettings(): SocialSettings {
  if (typeof window === "undefined") return DEFAULT_SOCIAL_SETTINGS;
  try {
    const raw = window.localStorage.getItem(scopedStorageKey(STORAGE_KEY));
    if (!raw) return DEFAULT_SOCIAL_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SocialSettings>;
    const provider: SocialProvider = parsed.provider === "xquik" || parsed.provider === "xdev" ? parsed.provider : "demo";
    return {
      provider,
      xquikKey: typeof parsed.xquikKey === "string" ? parsed.xquikKey : "",
      xquikBase: typeof parsed.xquikBase === "string" && parsed.xquikBase ? parsed.xquikBase : DEFAULT_SOCIAL_SETTINGS.xquikBase,
      xdevToken: typeof parsed.xdevToken === "string" ? parsed.xdevToken : "",
      xdevBase: typeof parsed.xdevBase === "string" && parsed.xdevBase ? parsed.xdevBase : DEFAULT_SOCIAL_SETTINGS.xdevBase,
      proxyUrl: typeof parsed.proxyUrl === "string" ? parsed.proxyUrl : "",
      autoRefresh: parsed.autoRefresh !== false,
    };
  } catch {
    return DEFAULT_SOCIAL_SETTINGS;
  }
}

function providerLabel(provider: SocialProvider) {
  if (provider === "xquik") return "Xquik API";
  if (provider === "xdev") return "X Developer API v2";
  return "Demo 内置快照";
}

function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1)} 亿`;
  if (value >= 10_000) return `${(value / 10_000).toFixed(1)} 万`;
  return new Intl.NumberFormat("zh-CN").format(value);
}

function formatCompactMetric(value: number | null): string {
  if (value === null) return "—";
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1)}亿`;
  if (value >= 10_000) return `${(value / 10_000).toFixed(1)}万`;
  return new Intl.NumberFormat("zh-CN").format(value);
}

function formatSocialTime(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return iso;
  const formatted = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(time));
  return `${formatted.replaceAll("/", ".")} HKT`;
}

type Status = { kind: "idle" | "loading" | "success" | "error"; message: string };

export type SocialDataSource = { provider: SocialProvider; label: string; fetchedAt: string };
export type SocialDataState = { accounts: SocialAccount[]; posts: SocialPost[]; dataSource: SocialDataSource };

export default function SocialView({ snapshot, data, onDataChange, focusPostId = "" }: {
  snapshot: SocialSnapshot;
  data: SocialDataState;
  onDataChange: (next: SocialDataState) => void;
  focusPostId?: string;
}) {
  const { accounts, posts, dataSource } = data;
  const [settings, setSettings] = useState<SocialSettings>(DEFAULT_SOCIAL_SETTINGS);
  const [form, setForm] = useState<SocialSettings>(DEFAULT_SOCIAL_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<string>("all");
  const [productFilter, setProductFilter] = useState<string>("all");
  const [stanceFilter, setStanceFilter] = useState<string>("all");
  const [horizonFilter, setHorizonFilter] = useState<string>("all");
  const [filtersHydrated, setFiltersHydrated] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [status, setStatus] = useState<Status>({
    kind: "idle",
    message: `当前展示 ${snapshot.meta.provider} 快照：${snapshot.meta.postCount} 条近期原创帖子，抓取于 ${formatSocialTime(snapshot.meta.fetchedAt)}。`,
  });
  const [hydrated, setHydrated] = useState(false);
  const [autoInfo, setAutoInfo] = useState<{ lastChecked: string; newCount: number } | null>(null);
  const [highlightPostId, setHighlightPostId] = useState<string | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const fetchingRef = useRef(false);
  const settingsRef = useRef(settings);
  const accountsRef = useRef(accounts);
  const postsRef = useRef(posts);
  const onDataChangeRef = useRef(onDataChange);
  const snapshotRef = useRef(snapshot);
  settingsRef.current = settings;
  accountsRef.current = accounts;
  postsRef.current = posts;
  onDataChangeRef.current = onDataChange;
  snapshotRef.current = snapshot;

  useEffect(() => {
    const stored = readStoredSettings();
    setSettings(stored);
    setForm(stored);
    setHydrated(true);
  }, []);

  useEffect(() => {
    const saved = readSocialFilters();
    setSelectedAccount(saved?.account ?? "all");
    setProductFilter(saved?.product ?? "all");
    setStanceFilter(saved?.stance ?? "all");
    setHorizonFilter(saved?.horizon ?? "all");
    setFiltersHydrated(true);
  }, []);

  useEffect(() => {
    if (!filtersHydrated) return;
    saveSocialFilters({
      account: selectedAccount,
      product: productFilter,
      stance: stanceFilter,
      horizon: horizonFilter,
    });
  }, [filtersHydrated, selectedAccount, productFilter, stanceFilter, horizonFilter]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSettingsOpen(false);
        setSelectedPostId(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const pipelinePosts = useMemo(() => applyFilterPipeline(posts), [posts]);
  const insightsByPost = useMemo(
    () => new Map(posts.map((post) => [post.id, { tags: tagFinancialText(post.text, 5).rows, summary: postSummary(post.text) }])),
    [posts],
  );
  const productOptions = useMemo(
    () => Array.from(new Set(Array.from(insightsByPost.values()).flatMap((insight) => insight.tags.map((tag) => tag.product)))).sort((a, b) => a.localeCompare(b, "zh-CN")),
    [insightsByPost],
  );
  const filteredPosts = useMemo(() => applyFilterPipeline(pipelinePosts, [
    createAccountFilter({ accountId: selectedAccount, getAccountId: (post: SocialPost) => post.accountId }),
    createTagFilter({
      product: productFilter,
      stance: stanceFilter,
      horizon: horizonFilter,
      getTags: (post: SocialPost) => insightsByPost.get(post.id)?.tags ?? [],
    }),
  ]), [pipelinePosts, selectedAccount, productFilter, stanceFilter, horizonFilter, insightsByPost]);
  const visiblePosts = filteredPosts.slice(0, visibleCount);
  const selectedPost = selectedPostId ? posts.find((post) => post.id === selectedPostId) ?? null : null;
  const hasActiveFilters = selectedAccount !== "all" || productFilter !== "all" || stanceFilter !== "all" || horizonFilter !== "all";

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedAccount, productFilter, stanceFilter, horizonFilter, posts]);

  useEffect(() => {
    if (!focusPostId) return;
    setSelectedAccount("all");
    setProductFilter("all");
    setStanceFilter("all");
    setHorizonFilter("all");
    setHighlightPostId(focusPostId);
    const index = pipelinePosts.findIndex((post) => post.id === focusPostId);
    if (index >= 0) setVisibleCount((count) => Math.max(count, index + 1));
    const scrollTimer = setTimeout(() => {
      document.getElementById(`social-post-${focusPostId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 260);
    const clearTimer = setTimeout(() => setHighlightPostId(null), 6500);
    return () => {
      clearTimeout(scrollTimer);
      clearTimer && clearTimeout(clearTimer);
    };
  }, [focusPostId, pipelinePosts]);

  function accountById(id: string): SocialAccount | undefined {
    return accounts.find((account) => account.id === id);
  }

  function openSettings() {
    setForm(settings);
    setSettingsOpen(true);
  }

  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: SocialSettings = {
      ...form,
      xquikKey: form.xquikKey.trim(),
      xquikBase: form.xquikBase.trim() || DEFAULT_SOCIAL_SETTINGS.xquikBase,
      xdevToken: form.xdevToken.trim(),
      xdevBase: form.xdevBase.trim() || DEFAULT_SOCIAL_SETTINGS.xdevBase,
      proxyUrl: form.proxyUrl.trim().replace(/\/+$/, ""),
      autoRefresh: form.autoRefresh !== false,
    };
    try {
      persistScopedPreference(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Private mode or a full quota should not block applying settings in memory.
    }
    setSettings(next);
    setForm(next);
    setSettingsOpen(false);
    if (next.provider === "demo") {
      setStatus({ kind: "success", message: "已选择 Demo 内置快照。点击「刷新帖子」可重新载入内置数据。" });
      setAutoInfo(null);
    } else {
      setStatus({
        kind: "idle",
        message: `已保存 ${providerLabel(next.provider)} 设置${next.proxyUrl ? "，将通过代理请求" : "（未填代理则尝试浏览器直连）"}。${next.autoRefresh ? "自动刷新已开启，正在载入最新帖子…" : "自动刷新已关闭，可点击「刷新帖子」手动获取。"}`,
      });
    }
  }

  function resetSettings() {
    setForm(DEFAULT_SOCIAL_SETTINGS);
    try {
      removeScopedPreference(STORAGE_KEY);
    } catch {
      // Ignore unavailable storage.
    }
  }

  async function refresh() {
    if (settings.provider === "demo") {
      onDataChange({
        accounts: snapshot.accounts,
        posts: snapshot.posts,
        dataSource: { provider: "demo", label: "Demo Snapshot", fetchedAt: snapshot.meta.fetchedAt },
      });
      setSelectedAccount("all");
      setAutoInfo(null);
      setStatus({ kind: "success", message: `已载入内置 Demo 快照：${snapshot.meta.postCount} 条帖子，抓取于 ${formatSocialTime(snapshot.meta.fetchedAt)}。` });
      return;
    }
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    setStatus({ kind: "loading", message: `正在通过 ${providerLabel(settings.provider)}${settings.proxyUrl ? "（代理）" : ""} 刷新四个账号的近期原创帖子…` });
    try {
      const { payload, viaProxy } = await fetchLiveSocial(settings, fetch, { perAccount: 20, includeProfiles: true });
      const normalized = normalizeProviderResponse(payload, accountsRef.current);
      if (normalized.posts.length === 0) throw new Error("API 返回成功，但没有可显示的帖子。");
      const failures = payload.results.filter((result) => result.error);
      onDataChange({
        accounts: normalized.accounts,
        posts: normalized.posts,
        dataSource: { provider: settings.provider, label: providerLabel(settings.provider), fetchedAt: payload.fetchedAt },
      });
      setSelectedAccount("all");
      setAutoInfo({ lastChecked: payload.fetchedAt, newCount: normalized.posts.length });
      setStatus({
        kind: failures.length > 0 ? "error" : "success",
        message: `已通过 ${providerLabel(settings.provider)}${viaProxy ? " 代理" : ""} 更新：${normalized.posts.length} 条帖子，${normalized.accounts.length} 个账号，抓取于 ${formatSocialTime(payload.fetchedAt)}。${failures.length > 0 ? ` 部分账号失败：${failures.map((item) => `@${item.handle}（${item.error}）`).join("；")}` : ""}`,
      });
    } catch (error) {
      setStatus({ kind: "error", message: friendlyFetchError(error) });
    } finally {
      fetchingRef.current = false;
    }
  }

  useEffect(() => {
    if (!hydrated || settings.provider === "demo" || !settings.autoRefresh) return;
    const hasCredential = settings.provider === "xquik" ? Boolean(settings.xquikKey.trim()) : Boolean(settings.xdevToken.trim());
    if (!hasCredential) return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    async function poll(initial: boolean) {
      if (cancelled || fetchingRef.current) return;
      if (!initial && typeof document !== "undefined" && document.visibilityState === "hidden") return;
      fetchingRef.current = true;
      try {
        const currentAccounts = accountsRef.current;
        const currentPosts = postsRef.current;
        const userIds = Object.fromEntries(
          currentAccounts
            .filter((account) => Boolean(account.xUserId))
            .map((account) => [account.handle, account.xUserId as string]),
        ) as Record<string, string>;
        const options = initial
          ? { perAccount: 20, includeProfiles: true }
          : {
              perAccount: settings.provider === "xdev" ? 5 : 8,
              includeProfiles: false,
              sinceIds: latestPostIdByHandle(currentPosts),
              userIds,
            };
        const { payload } = await fetchLiveSocial(settings, fetch, options);
        if (cancelled) return;
        const normalized = normalizeProviderResponse(payload, currentAccounts);
        const failures = payload.results.filter((result) => result.error);
        const existingIds = new Set(currentPosts.map((post) => post.id));
        const fresh = normalized.posts.filter((post) => !existingIds.has(post.id));
        if (initial) {
          if (normalized.posts.length === 0) throw new Error(failures[0]?.error ?? "API 返回成功，但没有可显示的帖子。");
          onDataChangeRef.current({
            accounts: normalized.accounts,
            posts: normalized.posts,
            dataSource: { provider: settings.provider, label: providerLabel(settings.provider), fetchedAt: payload.fetchedAt },
          });
          setAutoInfo({ lastChecked: payload.fetchedAt, newCount: normalized.posts.length });
          setStatus({
            kind: failures.length > 0 ? "error" : "success",
            message: `已通过 ${providerLabel(settings.provider)} 自动载入最新帖子：${normalized.posts.length} 条，抓取于 ${formatSocialTime(payload.fetchedAt)}。${failures.length > 0 ? ` 部分账号失败：${failures.map((item) => `@${item.handle}（${item.error}）`).join("；")}` : ""}`,
          });
        } else {
          setAutoInfo({ lastChecked: payload.fetchedAt, newCount: fresh.length });
          if (fresh.length > 0) {
            const merged = mergeSocialPosts(normalized.posts, currentPosts);
            onDataChangeRef.current({
              accounts: normalized.accounts,
              posts: merged,
              dataSource: { provider: settings.provider, label: providerLabel(settings.provider), fetchedAt: payload.fetchedAt },
            });
            setStatus({
              kind: "success",
              message: `自动收到 ${fresh.length} 条新帖（${formatSocialTime(payload.fetchedAt)}），已同步更新 Social Media 与 Indicators → Alert。`,
            });
          }
          if (failures.length > 0) {
            setStatus({
              kind: "error",
              message: `自动检查部分失败：${failures.map((item) => `@${item.handle}（${item.error}）`).join("；")}`,
            });
          }
        }
      } catch (error) {
        if (!cancelled && initial) {
          setStatus({ kind: "error", message: friendlyFetchError(error) });
        }
      } finally {
        fetchingRef.current = false;
      }
    }

    void poll(true);
    timer = setInterval(() => { void poll(false); }, AUTO_REFRESH_MS);
    const onVisibility = () => { if (document.visibilityState === "visible") void poll(false); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hydrated, settings]);

  const loading = status.kind === "loading";
  const usingDemoVisual = dataSource.provider === "demo";

  return (
    <main className="dashboard view-dashboard social-view">
      <div className="view-head">
        <div>
          <div className="section-kicker">PERSPECTIVES <span> / </span> SOCIAL MEDIA</div>
          <h1>Social Media</h1>
          <p className="view-subtitle">关注账号的 X 公开帖子流 · 用于观察政策、宏观与科技观点的变化，不代表本网站立场。</p>
        </div>
        <div className="view-actions">
          <span className={`source-badge source-${dataSource.provider}`} title={`抓取时间：${formatSocialTime(dataSource.fetchedAt)}`}>
            <i aria-hidden="true" />{dataSource.label}
          </span>
          <span className={`auto-refresh-badge${hydrated && settings.provider !== "demo" && settings.autoRefresh ? " on" : ""}`} title="页面在前台时自动轮询新帖；Xquik 轮询会消耗 API credits，可在 API 设置中关闭">
            <i aria-hidden="true" />{hydrated && settings.provider !== "demo" && settings.autoRefresh ? "自动更新 · 每 15 秒" : "手动刷新"}
          </span>
          <button type="button" className="btn btn-secondary" onClick={openSettings}>API 设置</button>
          <button type="button" className="btn btn-primary" onClick={refresh} disabled={loading}>{loading ? "刷新中…" : "刷新帖子"}</button>
        </div>
      </div>

      <div className={`status-banner status-${status.kind}`} role={status.kind === "error" ? "alert" : "status"}>
        <span>{status.message}</span>
        {hydrated && settings.provider !== dataSource.provider && (
          <span className="status-extra">已保存设置：{providerLabel(settings.provider)}</span>
        )}
        {autoInfo && (
          <span className="status-extra">
            自动检查 {formatSocialTime(autoInfo.lastChecked)}{autoInfo.newCount > 0 ? ` · 新增 ${autoInfo.newCount} 条` : " · 暂无新帖"}
          </span>
        )}
      </div>

      <section className="account-strip" aria-label="跟踪的账号">
        <button
          type="button"
          className={`account-card account-all${selectedAccount === "all" ? " active" : ""}`}
          aria-pressed={selectedAccount === "all"}
          onClick={() => setSelectedAccount("all")}
        >
          <span className="account-avatar avatar-all" aria-hidden="true">ALL</span>
          <span className="account-copy">
            <strong>全部账号</strong>
            <small>{pipelinePosts.length} 条帖子 · {accounts.length} 个账号</small>
          </span>
        </button>
        {accounts.map((account) => {
          const count = pipelinePosts.filter((post) => post.accountId === account.id).length;
          return (
            <button
              type="button"
              key={account.id}
              className={`account-card${selectedAccount === account.id ? " active" : ""}`}
              aria-pressed={selectedAccount === account.id}
              onClick={() => setSelectedAccount(account.id)}
            >
              <span className="account-avatar" style={{ backgroundColor: account.color }} aria-hidden="true">{account.initials}</span>
              <span className="account-copy">
                <strong>{account.name}{account.verified && <span className="verified-mark" title="X verified"> ✓</span>}</strong>
                <small>@{account.handle} · {account.role}</small>
                <small>{formatCount(account.followers)} 关注者 · {count} 条帖子</small>
              </span>
            </button>
          );
        })}
      </section>

      <div className="social-filter-bar" role="group" aria-label="按标签与账号筛选帖子">
        <div className="social-filter-heading">
          <span className="filter-chip-label">Filter</span>
          <span className="social-filter-hint">按 Tag 与账号筛选每个 Post</span>
        </div>
        <label className="social-filter-field">
          <span>产品 / 指数</span>
          <select aria-label="按产品 / 指数筛选" value={productFilter} onChange={(event) => setProductFilter(event.target.value)}>
            <option value="all">全部产品 / 指数</option>
            {productOptions.map((product) => <option key={product} value={product}>{product}</option>)}
          </select>
        </label>
        <label className="social-filter-field">
          <span>立场</span>
          <select aria-label="按立场筛选" value={stanceFilter} onChange={(event) => setStanceFilter(event.target.value)}>
            <option value="all">全部立场</option>
            {STANCE_OPTIONS.map((stance) => <option key={stance} value={stance}>{stance}</option>)}
          </select>
        </label>
        <label className="social-filter-field">
          <span>期限</span>
          <select aria-label="按期限筛选" value={horizonFilter} onChange={(event) => setHorizonFilter(event.target.value)}>
            <option value="all">全部期限</option>
            {HORIZON_OPTIONS.map((horizon) => <option key={horizon} value={horizon}>{horizon}</option>)}
          </select>
        </label>
        <label className="social-filter-field">
          <span>账号</span>
          <select aria-label="按账号筛选" value={selectedAccount} onChange={(event) => setSelectedAccount(event.target.value)}>
            <option value="all">全部账号</option>
            {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} (@{account.handle})</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-ghost btn-small social-filter-clear" disabled={!hasActiveFilters} onClick={() => { setSelectedAccount("all"); setProductFilter("all"); setStanceFilter("all"); setHorizonFilter("all"); }}>
          清除 Filter
        </button>
        <span className="feed-count">显示 <strong>{visiblePosts.length}</strong> / {filteredPosts.length} 条（共 {pipelinePosts.length} 条）{selectedAccount !== "all" ? ` · ${accountById(selectedAccount)?.name ?? ""}` : ""}</span>
      </div>

      {visiblePosts.length === 0 ? (
        <div className="empty-state">没有可显示的帖子。请更换账号或刷新数据。</div>
      ) : (
        <section className="social-grid compact-grid" aria-label="帖子列表">
          {visiblePosts.map((post) => {
            const account = accountById(post.accountId);
            const linkedIndicators = INDICATOR_LINKS.filter((target) => matchInstrumentPost(post, target.id).length > 0);
            const insights = insightsByPost.get(post.id);
            return (
              <article
                id={`social-post-${post.id}`}
                className={`social-card compact${highlightPostId === post.id ? " highlighted" : ""}`}
                key={post.id}
                onClick={() => setSelectedPostId(post.id)}
              >
                <header className="social-card-head">
                  <span className="account-avatar" style={{ backgroundColor: account?.color ?? "#31566a" }} aria-hidden="true">{account?.initials ?? post.handle.slice(0, 2).toUpperCase()}</span>
                  <div className="social-author">
                    <strong>{post.authorName}{account?.verified && <span className="verified-mark" title="X verified"> ✓</span>}</strong>
                    <small>@{post.handle}{account ? ` · ${account.focus}` : ""}</small>
                  </div>
                  <time dateTime={post.createdAt} title={post.createdAt}>{formatSocialTime(post.createdAt)}</time>
                </header>
                <TagRows rows={insights?.tags ?? []} dense />
                <footer className="social-card-foot compact">
                  <span className="social-card-hint">点击卡片查看 Summary / 原文 →</span>
                  <div className="social-card-links">
                    {linkedIndicators.map((target) => (
                      <a
                        key={target.id}
                        className="indicator-jump"
                        href={`${target.href}?alert=${encodeURIComponent(post.id)}`}
                        title={`在 ${target.label} Indicator 的 Alert 中查看这条帖子`}
                        onClick={(event) => event.stopPropagation()}
                      >
                        ← {target.label} Indicator
                      </a>
                    ))}
                  </div>
                </footer>
              </article>
            );
          })}
        </section>
      )}

      {visibleCount < filteredPosts.length && (
        <div className="load-more-row">
          <button type="button" className="btn btn-secondary" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
            加载更多帖子（剩余 {filteredPosts.length - visibleCount} 条）
          </button>
        </div>
      )}

      <footer className="view-footer">
        <span>
          {usingDemoVisual
            ? `Demo 快照来源：${snapshot.meta.provider} · 抓取于 ${formatSocialTime(snapshot.meta.fetchedAt)} · 仅展示公开原帖文本与基础互动计数`
            : `实时数据来源：${dataSource.label} · 抓取于 ${formatSocialTime(dataSource.fetchedAt)} · 仅展示公开原帖文本与基础互动计数`}
        </span>
        <span>Filter 支持按产品 / 立场 / 期限 Tag 与账号筛选；API 密钥只保存在本机浏览器。内容仅供研究参考。</span>
      </footer>

      {settingsOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}>
          <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="social-settings-title">
            <div className="modal-head">
              <div>
                <div className="section-kicker">DATA SOURCE</div>
                <h2 id="social-settings-title">Social API 设置</h2>
              </div>
              <button type="button" className="icon-button" aria-label="关闭设置" onClick={() => setSettingsOpen(false)}>×</button>
            </div>
            <form className="settings-form" onSubmit={saveSettings}>
              <fieldset className="provider-options">
                <legend>数据源 / API 提供商</legend>
                {([
                  ["demo", "Demo 内置快照", "无需 API Key，使用打包的近期帖子快照"],
                  ["xquik", "Xquik API", "使用 Xquik /api/v1/x/users/{handle}/tweets"],
                  ["xdev", "X Developer API v2", "使用官方 App-only Bearer Token 读取 user timeline"],
                ] as const).map(([value, label, hint]) => (
                  <label key={value} className={`provider-option${form.provider === value ? " active" : ""}`}>
                    <input
                      type="radio"
                      name="social-provider"
                      value={value}
                      checked={form.provider === value}
                      onChange={() => setForm((current) => ({ ...current, provider: value }))}
                    />
                    <span><strong>{label}</strong><small>{hint}</small></span>
                  </label>
                ))}
              </fieldset>

              {form.provider === "xquik" && (
                <div className="form-grid">
                  <label className="form-field">
                    <span>Xquik API Key</span>
                    <input
                      type="password"
                      value={form.xquikKey}
                      onChange={(event) => setForm((current) => ({ ...current, xquikKey: event.target.value }))}
                      placeholder="输入 Xquik API Key（请求头 x-api-key）"
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </label>
                  <label className="form-field">
                    <span>Xquik Base URL</span>
                    <input
                      type="url"
                      value={form.xquikBase}
                      onChange={(event) => setForm((current) => ({ ...current, xquikBase: event.target.value }))}
                      placeholder="https://xquik.com/api/v1"
                      spellCheck={false}
                    />
                  </label>
                </div>
              )}

              {form.provider === "xdev" && (
                <div className="form-grid">
                  <label className="form-field">
                    <span>X Developer API Bearer Token</span>
                    <input
                      type="password"
                      value={form.xdevToken}
                      onChange={(event) => setForm((current) => ({ ...current, xdevToken: event.target.value }))}
                      placeholder="输入 App-only Bearer Token"
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </label>
                  <label className="form-field">
                    <span>X Developer API Base URL</span>
                    <input
                      type="url"
                      value={form.xdevBase}
                      onChange={(event) => setForm((current) => ({ ...current, xdevBase: event.target.value }))}
                      placeholder="https://api.x.com/2"
                      spellCheck={false}
                    />
                  </label>
                </div>
              )}

              {form.provider !== "demo" && (
                <>
                  <label className="form-field">
                    <span>API 代理地址（可选）</span>
                    <input
                      type="url"
                      value={form.proxyUrl}
                      onChange={(event) => setForm((current) => ({ ...current, proxyUrl: event.target.value }))}
                      placeholder="例如 http://127.0.0.1:8787 或已部署的 HTTPS Worker 地址"
                      spellCheck={false}
                    />
                  </label>
                  <label className="checkbox-field">
                    <input
                      type="checkbox"
                      checked={form.autoRefresh !== false}
                      onChange={(event) => setForm((current) => ({ ...current, autoRefresh: event.target.checked }))}
                    />
                    <span>
                      <strong>自动刷新 · 每 15 秒检查新帖</strong>
                      <small>保存后立即自动获取一次，之后页面在前台时每 15 秒检查；新帖会直接合并到 Social Media，并同步出现在 Indicators 的 Alert 面板。Xquik 轮询会消耗 API credits，可按需关闭。</small>
                    </span>
                  </label>
                  <p className="form-hint">
                    GitHub Pages 是纯静态站点，Xquik 与 X 的接口没有返回浏览器 CORS 允许头，网页直接请求会被拦截。
                    仓库里的 <code>proxy/server.mjs</code> 可在本机运行，或把 <code>proxy/</code> 部署到支持 HTTPS 的代理后把地址填在这里；留空时会尝试浏览器直连。
                  </p>
                  <div className="security-note">
                    <strong>密钥安全</strong>：Key 只写入当前浏览器的 localStorage，不会提交到 GitHub，也不会发送到本网站以外的地方（除非填入的代理地址由你指定）。公共电脑请勿保存；如果代理是公开部署的，请自行加访问控制。
                  </div>
                </>
              )}

              {form.provider === "demo" && (
                <p className="form-hint">Demo 快照由 Xquik API 的四个跟踪账号近期原创帖子生成，随网站构建打包，不需要任何密钥。</p>
              )}

              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={resetSettings}>恢复默认</button>
                <div className="modal-actions-right">
                  <button type="button" className="btn btn-secondary" onClick={() => setSettingsOpen(false)}>取消</button>
                  <button type="submit" className="btn btn-primary">保存设置</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedPost && (() => {
        const account = accountById(selectedPost.accountId);
        const insights = insightsByPost.get(selectedPost.id);
        const linkedIndicators = INDICATOR_LINKS.filter((target) => matchInstrumentPost(selectedPost, target.id).length > 0);
        return (
          <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedPostId(null); }}>
            <div className="modal-card post-detail-card" role="dialog" aria-modal="true" aria-labelledby="post-detail-title">
              <div className="modal-head">
                <div className="post-detail-author">
                  <span className="account-avatar" style={{ backgroundColor: account?.color ?? "#31566a" }} aria-hidden="true">{account?.initials ?? selectedPost.handle.slice(0, 2).toUpperCase()}</span>
                  <div>
                    <div className="section-kicker">PERSPECTIVES <span>/</span> SOCIAL MEDIA POST</div>
                    <h2 id="post-detail-title">{selectedPost.authorName}{account?.verified && <span className="verified-mark" title="X verified"> ✓</span>}</h2>
                    <p className="post-detail-sub">@{selectedPost.handle}{account ? ` · ${account.role}` : ""} · {formatSocialTime(selectedPost.createdAt)}</p>
                  </div>
                </div>
                <button type="button" className="icon-button" aria-label="关闭帖子详情" onClick={() => setSelectedPostId(null)}>×</button>
              </div>

              <TagRows rows={insights?.tags ?? []} />

              <section className="post-detail-section">
                <h3>Summary</h3>
                {insights?.summary ? (
                  <p>{insights.summary}</p>
                ) : (
                  <p className="post-summary-unavailable">Unavailable <small>（原文不超过 50 字，不生成 Summary）</small></p>
                )}
              </section>

              <section className="post-detail-section">
                <h3>原文</h3>
                <p className="post-original-text">{selectedPost.text}</p>
                {selectedPost.mediaUrls.length > 0 && <div className="social-media-note">含 {selectedPost.mediaUrls.length} 个媒体附件</div>}
              </section>

              <div className="post-detail-meta">
                <span>♥ 点赞 {formatCompactMetric(selectedPost.likeCount)}</span>
                <span>↩ 回复 {formatCompactMetric(selectedPost.replyCount)}</span>
                <span>⇄ 转发 {formatCompactMetric(selectedPost.repostCount)}</span>
                <span>◉ 浏览 {formatCompactMetric(selectedPost.viewCount)}</span>
                {selectedPost.lang && <span>语言 {selectedPost.lang}</span>}
              </div>

              <div className="post-detail-footer">
                <a className="btn btn-secondary btn-small" href={selectedPost.url} target="_blank" rel="noreferrer">进入原帖 ↗</a>
                <div className="post-detail-footer-right">
                  {linkedIndicators.map((target) => (
                    <a
                      key={target.id}
                      className="indicator-jump"
                      href={`${target.href}?alert=${encodeURIComponent(selectedPost.id)}`}
                      onClick={() => setSelectedPostId(null)}
                    >
                      ← {target.label} Indicator
                    </a>
                  ))}
                  <button type="button" className="btn btn-primary btn-small" onClick={() => setSelectedPostId(null)}>关闭</button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </main>
  );
}
