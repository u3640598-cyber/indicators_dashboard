"use client";

import { useEffect, useState } from "react";
import type { VersionBundle } from "./version-types";

function displayDate(value: string): string {
  return value.replaceAll("-", ".");
}

export default function VersionControl({ bundle }: { bundle: VersionBundle }) {
  const [open, setOpen] = useState(false);
  const versions = [...bundle.versions].sort((a, b) => b.releasedAt.localeCompare(a.releasedAt));
  const current = versions.find((entry) => entry.version === bundle.current) ?? versions[0];

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!current) return null;

  return (
    <>
      <button
        type="button"
        className="version-chip"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={`Version Control · 当前版本 ${current.version} ${current.name}`}
      >
        <span className="version-chip-dot" aria-hidden="true" />
        <span className="version-chip-code">{current.version}</span>
        <span className="version-chip-name">{current.name}</span>
      </button>

      {open && (
        <div className="modal-backdrop version-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <div className="modal-card version-modal" role="dialog" aria-modal="true" aria-labelledby="version-modal-title">
            <div className="version-modal-head">
              <div>
                <div className="section-kicker">VERSION CONTROL <span>/</span> 版本控制</div>
                <h2 id="version-modal-title">版本历史</h2>
                <p>每个版本对应一个 Git tag 与 GitHub Release；发布版本前会保留当时的完整代码、数据与报告文件。</p>
              </div>
              <button type="button" className="icon-button" aria-label="关闭版本历史" onClick={() => setOpen(false)}>×</button>
            </div>

            <div className="version-current-card">
              <div className="version-current-label">CURRENT · 当前保留版本</div>
              <div className="version-current-title">
                <strong>{current.name}</strong>
                <span className="version-tag-badge">{current.version}</span>
              </div>
              <p>{current.summary}</p>
              <div className="version-current-meta">
                <span>发布日期 · {displayDate(current.releasedAt)}</span>
                <span>标签 · <code>{current.version}</code></span>
                {current.commit && <span>Commit · <code>{current.commit.slice(0, 7)}</code></span>}
              </div>
            </div>

            <ol className="version-timeline" aria-label="版本时间线">
              {versions.map((entry, index) => (
                <li key={entry.version} className={`version-item${entry.version === bundle.current ? " current" : ""}`}>
                  <span className="version-item-dot" aria-hidden="true" />
                  <div className="version-item-body">
                    <div className="version-item-head">
                      <strong>{entry.version}</strong>
                      <span>{entry.name}</span>
                      {index === 0 && <em>最新</em>}
                      {entry.version === bundle.current && <em className="current-badge">当前</em>}
                    </div>
                    <time dateTime={entry.releasedAt}>{displayDate(entry.releasedAt)}</time>
                    <p>{entry.summary}</p>
                    {entry.highlights.length > 0 && (
                      <ul>
                        {entry.highlights.map((highlight, highlightIndex) => <li key={`${entry.version}-${highlightIndex}`}>{highlight}</li>)}
                      </ul>
                    )}
                    <div className="version-item-links">
                      <a href={`${bundle.repoUrl}/releases/tag/${encodeURIComponent(entry.version)}`} target="_blank" rel="noreferrer">GitHub Release / tag ↗</a>
                      <a href={`${bundle.repoUrl}/tree/${encodeURIComponent(entry.version)}`} target="_blank" rel="noreferrer">查看该版本代码 ↗</a>
                    </div>
                  </div>
                </li>
              ))}
            </ol>

            <div className="version-modal-foot">
              <span>当前线上标记：<strong>{current.version} · {current.name}</strong>。回滚 / 发布新版本由管理员用对应 Git tag 重新部署；新增版本会追加到版本时间线。</span>
              <a href={bundle.releasesUrl} target="_blank" rel="noreferrer">打开 GitHub Releases ↗</a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
