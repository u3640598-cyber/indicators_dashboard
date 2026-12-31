"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildInstrumentAlerts,
  INSTRUMENT_PRODUCT_TAGS,
  postProductTags,
  type AlertInstrumentId,
  type InstrumentAlert,
} from "./alert-matching";
import type { SocialAccount, SocialPost } from "../social/social-types";
import { scopedStorageKey } from "../auth-store";
import { persistScopedPreference } from "../cloud-prefs";

const READ_STORAGE_KEY = "panel.alert-read.v1";

function readReadIds(instrumentId: AlertInstrumentId): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(scopedStorageKey(READ_STORAGE_KEY));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const ids = parsed[instrumentId];
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

function writeReadIds(instrumentId: AlertInstrumentId, ids: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    const key = scopedStorageKey(READ_STORAGE_KEY);
    const raw = window.localStorage.getItem(key);
    const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    map[instrumentId] = Array.from(ids);
    persistScopedPreference(READ_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Storage may be unavailable; the cleared state still applies for this page session.
  }
}

function formatWidgetTime(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "";
  const formatted = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Hong_Kong",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(time));
  return formatted.replaceAll("/", ".");
}

export function socialPostHref(postId: string): string {
  return `#perspectives/social?post=${encodeURIComponent(postId)}`;
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 1 0-14 0v5l-2 2v1h18v-1l-2-2Z" fill="currentColor" />
    </svg>
  );
}

export default function AlertWidget({
  instrumentId,
  instrumentName,
  posts,
  accounts,
  focusPostId = "",
  alwaysShowFloating = false,
  hideInline = false,
}: {
  instrumentId: AlertInstrumentId;
  instrumentName: string;
  posts: SocialPost[];
  accounts: SocialAccount[];
  focusPostId?: string;
  alwaysShowFloating?: boolean;
  hideInline?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showFloating, setShowFloating] = useState(false);
  const [floatingOpen, setFloatingOpen] = useState(false);
  const [productScope, setProductScope] = useState<"current" | "all">("current");
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const allAlerts = useMemo(
    () => buildInstrumentAlerts(posts, accounts, instrumentId).map((alert) => ({ ...alert, products: postProductTags(alert.post) })),
    [posts, accounts, instrumentId],
  );
  const scopedAlerts = useMemo(
    () => productScope === "all"
      ? allAlerts
      : allAlerts.filter((alert) => alert.products.some((product) => INSTRUMENT_PRODUCT_TAGS[instrumentId].includes(product))),
    [allAlerts, productScope, instrumentId],
  );
  const focusedAlert = focusPostId ? allAlerts.find((alert) => alert.post.id === focusPostId) : undefined;
  const alerts = useMemo(
    () => focusedAlert && !scopedAlerts.some((alert) => alert.post.id === focusedAlert.post.id) ? [focusedAlert, ...scopedAlerts] : scopedAlerts,
    [focusedAlert, scopedAlerts],
  );
  const unreadCount = useMemo(() => alerts.filter((alert) => !readIds.has(alert.post.id)).length, [alerts, readIds]);
  const pinned = focusPostId ? alerts.find((alert) => alert.post.id === focusPostId) : undefined;
  const base = expanded ? alerts : alerts.slice(0, 2);
  const visible = pinned && !base.some((alert) => alert.post.id === pinned.post.id)
    ? [pinned, ...base].slice(0, expanded ? alerts.length : 2)
    : base;
  const badgeText = unreadCount > 10 ? "10+" : String(unreadCount);

  useEffect(() => {
    setReadIds(readReadIds(instrumentId));
  }, [instrumentId]);

  function updateReadIds(mutator: (next: Set<string>) => void) {
    setReadIds((current) => {
      const next = new Set(current);
      mutator(next);
      writeReadIds(instrumentId, next);
      return next;
    });
  }

  function clearAllAlerts() {
    updateReadIds((next) => {
      for (const alert of alerts) next.add(alert.post.id);
    });
  }

  useEffect(() => {
    const onScroll = () => {
      const shouldShow = window.scrollY > 240;
      setShowFloating(shouldShow);
      if (!shouldShow && !alwaysShowFloating) setFloatingOpen(false);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [alwaysShowFloating]);

  useEffect(() => {
    if (alwaysShowFloating && focusPostId) setFloatingOpen(true);
  }, [alwaysShowFloating, focusPostId]);

  useEffect(() => {
    if (!floatingOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFloatingOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [floatingOpen]);

  useEffect(() => {
    if (!pinned) return;
    const timer = setTimeout(() => {
      const target = document.getElementById(`alert-widget-item-${instrumentId}-${pinned.post.id}`)
        ?? document.getElementById(`alert-bell-item-${instrumentId}-${pinned.post.id}`);
      target?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 250);
    return () => clearTimeout(timer);
  }, [instrumentId, pinned, floatingOpen]);

  function renderAlertItem({ post, account, products }: InstrumentAlert & { products: string[] }, prefix: string) {
    const isRead = readIds.has(post.id);
    return (
      <li
        key={`${prefix}-${post.id}`}
        id={`${prefix}-${instrumentId}-${post.id}`}
        className={`alert-widget-item${focusPostId === post.id ? " focused" : ""}${isRead ? " cleared" : ""}`}
      >
        <a href={socialPostHref(post.id)} className="alert-widget-link" title="跳转到 Perspectives · Social Media 中的这条帖子">
          <span className="alert-widget-meta">
            <span className="alert-widget-author">
              <i style={{ backgroundColor: account?.color ?? "#31566a" }} aria-hidden="true">{account?.initials ?? post.handle.slice(0, 2).toUpperCase()}</i>
              {post.authorName}
            </span>
            <time dateTime={post.createdAt}>{formatWidgetTime(post.createdAt)} HKT</time>
          </span>
          <span className="alert-widget-text">{post.text}</span>
          <span className="alert-widget-tags">
            {products.map((product) => <span key={product} className="alert-product-tag" title="该帖 Tag 中涉及的产品">{product}</span>)}
            <em>↗ 到 Perspectives 查看原帖</em>
          </span>
        </a>
        {isRead ? (
          <span className="alert-item-cleared-mark">已清除</span>
        ) : (
          <button
            type="button"
            className="alert-item-clear-button"
            title="清除这一条提醒（消息保留，只去掉未读红点）"
            onClick={() => updateReadIds((next) => next.add(post.id))}
          >
            清除
          </button>
        )}
      </li>
    );
  }

  function renderScopeSwitch() {
    const currentProducts = INSTRUMENT_PRODUCT_TAGS[instrumentId].join(" / ");
    return (
      <div className="alert-scope-row" role="group" aria-label="Alert 产品筛选">
        <span className="alert-scope-label">产品范围</span>
        <div className="alert-scope-tabs">
          <button
            type="button"
            className={`alert-scope-tab${productScope === "current" ? " active" : ""}`}
            aria-pressed={productScope === "current"}
            onClick={() => setProductScope("current")}
            title={`只显示 Tag 含「${currentProducts}」的帖子`}
          >
            当前页产品
          </button>
          <button
            type="button"
            className={`alert-scope-tab${productScope === "all" ? " active" : ""}`}
            aria-pressed={productScope === "all"}
            onClick={() => setProductScope("all")}
            title="显示 Alert 规则匹配到的全部产品 / 宏观帖子"
          >
            全部产品
          </button>
        </div>
        <span className="alert-scope-current" title={`当前页面产品：${currentProducts}`}>{currentProducts}</span>
      </div>
    );
  }

  return (
    <>
      {!hideInline && <aside className="alert-widget" aria-label={`${instrumentName} 相关提醒`}>
        <div className="alert-widget-top">
          <div className="alert-widget-heading">
            <span className="alert-widget-dot" aria-hidden="true" />
            <strong>Alert</strong>
            <span className="alert-widget-instrument">{instrumentName}</span>
            <span className="alert-widget-count" title={`${unreadCount} 条未读，共 ${alerts.length} 条`}>{unreadCount}/{alerts.length}</span>
          </div>
          <div className="alert-widget-actions">
            {unreadCount > 0 && (
              <button type="button" className="alert-clear-button" onClick={clearAllAlerts} title="全部标为已清除（消息仍保留，只移除未读红点）">全部清除</button>
            )}
            <a className="alert-widget-all" href="#perspectives/social">Perspectives →</a>
          </div>
        </div>
        {renderScopeSwitch()}
        {alerts.length === 0 ? (
          <p className="alert-widget-empty">
            {allAlerts.length > 0 && productScope === "current"
              ? `当前页产品（${INSTRUMENT_PRODUCT_TAGS[instrumentId].join(" / ")}）暂无相关提醒，可切换到「全部产品」查看跨市场 / 宏观提醒`
              : `暂无与 ${instrumentName} 相关的帖子`}
          </p>
        ) : (
          <ul className="alert-widget-list">
            {visible.map((alert) => renderAlertItem(alert, "alert-widget-item"))}
          </ul>
        )}
        {alerts.length > 2 && (
          <button type="button" className="alert-widget-toggle" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
            {expanded ? "收起提醒" : `全部 ${alerts.length} 条提醒`}
          </button>
        )}
      </aside>}

      {(showFloating || alwaysShowFloating) && (
        <div className="alert-floating">
          <button
            type="button"
            className="alert-bell-button"
            aria-label={`Alert 提醒：${instrumentName} 共 ${alerts.length} 条，${unreadCount} 条未读`}
            aria-expanded={floatingOpen}
            title={`Alert · ${instrumentName}（${unreadCount} 条未读 / 共 ${alerts.length} 条）`}
            onClick={() => setFloatingOpen((value) => !value)}
          >
            <BellIcon />
            {unreadCount > 0 && <span className="alert-bell-badge" aria-hidden="true">{badgeText}</span>}
          </button>
          {floatingOpen && (
            <div className="alert-popover" role="dialog" aria-label={`${instrumentName} Alert 提醒`}>
              <div className="alert-popover-head">
                <div className="alert-widget-heading">
                  <span className="alert-widget-dot" aria-hidden="true" />
                  <strong>Alert</strong>
                  <span className="alert-widget-instrument">{instrumentName}</span>
                  <span className="alert-widget-count" title={`${unreadCount} 条未读，共 ${alerts.length} 条`}>{unreadCount}/{alerts.length}</span>
                </div>
                <div className="alert-popover-actions">
                  {unreadCount > 0 && (
                    <button type="button" className="alert-clear-button" onClick={clearAllAlerts} title="全部标为已清除（消息仍保留，只移除未读红点）">全部清除</button>
                  )}
                  <a className="alert-widget-all" href="#perspectives/social">Perspectives →</a>
                  <button type="button" className="icon-button alert-popover-close" aria-label="关闭 Alert 弹窗" onClick={() => setFloatingOpen(false)}>×</button>
                </div>
              </div>
              {renderScopeSwitch()}
              {alerts.length === 0 ? (
                <p className="alert-widget-empty">
                  {allAlerts.length > 0 && productScope === "current"
                    ? `当前页产品（${INSTRUMENT_PRODUCT_TAGS[instrumentId].join(" / ")}）暂无相关提醒，可切换到「全部产品」查看跨市场 / 宏观提醒。`
                    : `暂无与 ${instrumentName} 相关的帖子。新帖到达后这里会自动更新。`}
                </p>
              ) : (
                <ul className="alert-widget-list alert-popover-list">
                  {alerts.map((alert) => renderAlertItem(alert, "alert-bell-item"))}
                </ul>
              )}
              <div className="alert-popover-foot">点击提醒跳转到对应帖子 · 红点只统计未清除的提醒；清除后消息仍保留</div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
