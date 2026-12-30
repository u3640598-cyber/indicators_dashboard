"use client";

import { useMemo, useState } from "react";
import { buildInstrumentAlerts, type AlertInstrumentId } from "./alert-matching";
import type { SocialAccount, SocialPost } from "../social/social-types";

function formatAlertTime(iso: string): string {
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

export default function AlertPanel({
  instrumentId,
  instrumentName,
  posts,
  accounts,
}: {
  instrumentId: AlertInstrumentId;
  instrumentName: string;
  posts: SocialPost[];
  accounts: SocialAccount[];
}) {
  const [expanded, setExpanded] = useState(false);
  const alerts = useMemo(() => buildInstrumentAlerts(posts, accounts, instrumentId), [posts, accounts, instrumentId]);
  const visible = expanded ? alerts : alerts.slice(0, 3);
  const panelId = `alert-title-${instrumentId}`;

  return (
    <section className="panel alert-panel" aria-labelledby={panelId}>
      <div className="alert-head">
        <div>
          <div className="section-kicker">ALERT FEED <span>/</span> PERSPECTIVES → {instrumentId.toUpperCase()}</div>
          <h2 id={panelId}>
            Alert · 观点提醒
            <span className="alert-count" aria-label={`${alerts.length} 条相关提醒`}>{alerts.length}</span>
          </h2>
          <p>来自 Perspectives · Social Media 的帖子中，与 <strong>{instrumentName}</strong> 相关的观点会自动出现在这里。</p>
        </div>
        <div className="alert-head-right">
          <span className="alert-live-dot" aria-hidden="true" />跟随当前已载入的帖子 · 按发布时间倒序
          <a href="#perspectives/social" className="alert-open-social">打开 Social Media →</a>
        </div>
      </div>

      {alerts.length === 0 ? (
        <div className="alert-empty">
          当前载入的 {posts.length} 条帖子中暂无与 {instrumentName} 相关的内容。
          在 Perspectives → Social Media 刷新帖子后，新的相关帖子会自动出现在这里。
        </div>
      ) : (
        <div className="alert-list">
          {visible.map(({ post, account, matched }) => (
            <article className="alert-item" key={post.id}>
              <span className="account-avatar" style={{ backgroundColor: account?.color ?? "#31566a" }} aria-hidden="true">
                {account?.initials ?? post.handle.slice(0, 2).toUpperCase()}
              </span>
              <div className="alert-body">
                <div className="alert-meta">
                  <strong>{post.authorName}</strong>
                  <span>@{post.handle}</span>
                  {account && <span>{account.role}</span>}
                  <time dateTime={post.createdAt} title={post.createdAt}>{formatAlertTime(post.createdAt)}</time>
                </div>
                <p className="alert-text">{post.text}</p>
                <div className="alert-tags">
                  {matched.map((label) => <span className="alert-tag" key={label}>{label}</span>)}
                  <span className="alert-origin">来源：Perspectives · Social Media</span>
                </div>
              </div>
              <a className="alert-link" href={post.url} target="_blank" rel="noreferrer">查看原帖 ↗</a>
            </article>
          ))}
        </div>
      )}
      {alerts.length > 3 && (
        <div className="alert-footer">
          <button type="button" className="btn btn-secondary btn-small" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
            {expanded ? "收起提醒" : `展开全部 ${alerts.length} 条提醒`}
          </button>
          <span>匹配规则会同时识别指数名称、ETF 代码、中文关键词与相关宏观主题。</span>
        </div>
      )}
    </section>
  );
}
