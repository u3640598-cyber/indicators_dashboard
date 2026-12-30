"use client";

import { useEffect, useMemo, useState } from "react";
import { buildInstrumentAlerts, type AlertInstrumentId } from "./alert-matching";
import type { SocialAccount, SocialPost } from "../social/social-types";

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
  const alerts = useMemo(() => buildInstrumentAlerts(posts, accounts, instrumentId), [posts, accounts, instrumentId]);
  const pinned = focusPostId ? alerts.find((alert) => alert.post.id === focusPostId) : undefined;
  const base = expanded ? alerts : alerts.slice(0, 2);
  const visible = pinned && !base.some((alert) => alert.post.id === pinned.post.id)
    ? [pinned, ...base].slice(0, expanded ? alerts.length : 2)
    : base;

  useEffect(() => {
    if (!pinned) return;
    const timer = setTimeout(() => {
      document.getElementById(`alert-widget-item-${instrumentId}-${pinned.post.id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 250);
    return () => clearTimeout(timer);
  }, [instrumentId, pinned]);

  return (
    <aside className="alert-widget" aria-label={`${instrumentName} 相关提醒`}>
      <div className="alert-widget-top">
        <div className="alert-widget-heading">
          <span className="alert-widget-dot" aria-hidden="true" />
          <strong>Alert</strong>
          <span className="alert-widget-instrument">{instrumentName}</span>
          <span className="alert-widget-count">{alerts.length}</span>
        </div>
        <a className="alert-widget-all" href="#perspectives/social">Perspectives →</a>
      </div>
      {alerts.length === 0 ? (
        <p className="alert-widget-empty">暂无与 {instrumentName} 相关的帖子</p>
      ) : (
        <ul className="alert-widget-list">
          {visible.map(({ post, account, matched }) => (
            <li
              key={post.id}
              id={`alert-widget-item-${instrumentId}-${post.id}`}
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
          ))}
        </ul>
      )}
      {alerts.length > 2 && (
        <button type="button" className="alert-widget-toggle" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
          {expanded ? "收起提醒" : `全部 ${alerts.length} 条提醒`}
        </button>
      )}
    </aside>
  );
}
