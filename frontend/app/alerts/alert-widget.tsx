"use client";

import { useEffect, useMemo, useState } from "react";
import { buildInstrumentAlerts, type AlertInstrumentId, type InstrumentAlert } from "./alert-matching";
import type { SocialAccount, SocialPost } from "../social/social-types";

const CLEARED_STORAGE_KEY = "panel.alert-cleared.v1";

function readClearedAt(instrumentId: AlertInstrumentId): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = window.localStorage.getItem(CLEARED_STORAGE_KEY);
    if (!raw) return "";
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return typeof parsed[instrumentId] === "string" ? parsed[instrumentId] : "";
  } catch {
    return "";
  }
}

function filterUnread<T extends { post: { createdAt: string } }>(items: T[], clearedAt: string): T[] {
  if (!clearedAt) return items;
  const clearedTime = Date.parse(clearedAt);
  if (!Number.isFinite(clearedTime)) return items;
  return items.filter((item) => Date.parse(item.post.createdAt) > clearedTime);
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
}: {
  instrumentId: AlertInstrumentId;
  instrumentName: string;
  posts: SocialPost[];
  accounts: SocialAccount[];
  focusPostId?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showFloating, setShowFloating] = useState(false);
  const [floatingOpen, setFloatingOpen] = useState(false);
  const [clearedAt, setClearedAt] = useState("");
  const allAlerts = useMemo(() => buildInstrumentAlerts(posts, accounts, instrumentId), [posts, accounts, instrumentId]);
  const alerts = useMemo(() => filterUnread(allAlerts, clearedAt), [allAlerts, clearedAt]);
  const pinned = focusPostId ? alerts.find((alert) => alert.post.id === focusPostId) : undefined;
  const base = expanded ? alerts : alerts.slice(0, 2);
  const visible = pinned && !base.some((alert) => alert.post.id === pinned.post.id)
    ? [pinned, ...base].slice(0, expanded ? alerts.length : 2)
    : base;
  const badgeText = alerts.length > 10 ? "10+" : String(alerts.length);

  useEffect(() => {
    setClearedAt(readClearedAt(instrumentId));
  }, [instrumentId]);

  function clearAlerts() {
    const now = new Date().toISOString();
    setClearedAt(now);
    setExpanded(false);
    setFloatingOpen(false);
    try {
      const raw = window.localStorage.getItem(CLEARED_STORAGE_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
      map[instrumentId] = now;
      window.localStorage.setItem(CLEARED_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // Storage may be unavailable; clearing still applies for the current page session.
    }
  }

  useEffect(() => {
    const onScroll = () => {
      const shouldShow = window.scrollY > 240;
      setShowFloating(shouldShow);
      if (!shouldShow) setFloatingOpen(false);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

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
      document.getElementById(`alert-widget-item-${instrumentId}-${pinned.post.id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 250);
    return () => clearTimeout(timer);
  }, [instrumentId, pinned]);

  function renderAlertItem({ post, account, matched }: InstrumentAlert, prefix: string) {
    return (
      <li
        key={`${prefix}-${post.id}`}
        id={`${prefix}-${instrumentId}-${post.id}`}
        className={`alert-widget-item${focusPostId === post.id ? " focused" : ""}`}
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
            {matched.slice(0, 3).map((label) => <span key={label}>{label}</span>)}
            <em>↗ 到 Perspectives 查看原帖</em>
          </span>
        </a>
      </li>
    );
  }

  return (
    <>
      <aside className="alert-widget" aria-label={`${instrumentName} 相关提醒`}>
        <div className="alert-widget-top">
          <div className="alert-widget-heading">
            <span className="alert-widget-dot" aria-hidden="true" />
            <strong>Alert</strong>
            <span className="alert-widget-instrument">{instrumentName}</span>
            <span className="alert-widget-count">{alerts.length}</span>
          </div>
          <div className="alert-widget-actions">
            {alerts.length > 0 && (
              <button type="button" className="alert-clear-button" onClick={clearAlerts} title="清除当前通知，之后的新帖会重新显示">清除提醒</button>
            )}
            <a className="alert-widget-all" href="#perspectives/social">Perspectives →</a>
          </div>
        </div>
        {alerts.length === 0 ? (
          <p className="alert-widget-empty">
            {allAlerts.length > 0 && clearedAt ? "提醒已清除 · 新帖到达后会重新显示" : `暂无与 ${instrumentName} 相关的帖子`}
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
      </aside>

      {showFloating && (
        <div className="alert-floating">
          <button
            type="button"
            className="alert-bell-button"
            aria-label={`Alert 提醒：${instrumentName} 共 ${alerts.length} 条`}
            aria-expanded={floatingOpen}
            title={`Alert · ${instrumentName}（${alerts.length} 条）`}
            onClick={() => setFloatingOpen((value) => !value)}
          >
            <BellIcon />
            {alerts.length > 0 && <span className="alert-bell-badge" aria-hidden="true">{badgeText}</span>}
          </button>
          {floatingOpen && (
            <div className="alert-popover" role="dialog" aria-label={`${instrumentName} Alert 提醒`}>
              <div className="alert-popover-head">
                <div className="alert-widget-heading">
                  <span className="alert-widget-dot" aria-hidden="true" />
                  <strong>Alert</strong>
                  <span className="alert-widget-instrument">{instrumentName}</span>
                  <span className="alert-widget-count">{alerts.length}</span>
                </div>
                <div className="alert-popover-actions">
                  {alerts.length > 0 && (
                    <button type="button" className="alert-clear-button" onClick={clearAlerts}>清除提醒</button>
                  )}
                  <a className="alert-widget-all" href="#perspectives/social">Perspectives →</a>
                  <button type="button" className="icon-button alert-popover-close" aria-label="关闭 Alert 弹窗" onClick={() => setFloatingOpen(false)}>×</button>
                </div>
              </div>
              {alerts.length === 0 ? (
                <p className="alert-widget-empty">
                  {allAlerts.length > 0 && clearedAt ? "提醒已清除 · 新帖到达后会重新显示" : `暂无与 ${instrumentName} 相关的帖子。新帖到达后这里会自动更新。`}
                </p>
              ) : (
                <ul className="alert-widget-list alert-popover-list">
                  {alerts.map((alert) => renderAlertItem(alert, "alert-bell-item"))}
                </ul>
              )}
              <div className="alert-popover-foot">点击任意提醒 → 跳转到 Perspectives · Social Media 中对应的帖子</div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
