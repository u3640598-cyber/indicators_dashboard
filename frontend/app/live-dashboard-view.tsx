"use client";

import { useEffect, useRef, useState } from "react";

export const LIVE_DASHBOARD_URL = "https://leung-yat-hei.github.io/indicators_dashboard/";
export const LIVE_DASHBOARD_ORIGIN = "https://leung-yat-hei.github.io";

/**
 * Terrence's Indicators Dashboard stays an independent GitHub Pages project.
 * The portal embeds it with an iframe so every redeploy on his side is shown
 * here in real time without merging the two repositories.
 */
export default function LiveDashboardView() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [iframeHeight, setIframeHeight] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== LIVE_DASHBOARD_ORIGIN) return;
      const data = event.data as unknown;
      let nextHeight: number | null = null;
      if (typeof data === "number") nextHeight = data;
      if (data && typeof data === "object") {
        const record = data as Record<string, unknown>;
        const candidate = record.height ?? record.iframeHeight ?? record.dashboardHeight;
        if (typeof candidate === "number") nextHeight = candidate;
      }
      if (nextHeight !== null && Number.isFinite(nextHeight) && nextHeight >= 480 && nextHeight <= 20000) {
        setIframeHeight(Math.round(nextHeight));
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <main className="dashboard view-dashboard live-dashboard-view">
      <div className="live-dashboard-head">
        <div>
          <div className="section-kicker">PERSPECTIVES <span>/</span> LIVE DASHBOARD</div>
          <h1>Live Dashboard</h1>
          <p className="view-subtitle">Terrence 的 Indicators Dashboard · 通过 iframe 实时嵌入；两个项目保持独立部署，他在 GitHub Pages 更新后这里会自动展示最新版本。</p>
        </div>
        <div className="live-dashboard-actions">
          <span className="source-badge source-agent"><i aria-hidden="true" />外部实时页面 · iframe</span>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => setReloadKey((value) => value + 1)}>刷新嵌入页面</button>
          <a className="btn btn-secondary btn-small" href={LIVE_DASHBOARD_URL} target="_blank" rel="noreferrer">新标签打开 ↗</a>
        </div>
      </div>
      <div className="live-dashboard-frame-wrap">
        <iframe
          key={reloadKey}
          ref={iframeRef}
          src={LIVE_DASHBOARD_URL}
          title="Indicators Dashboard — Terrence"
          allow="fullscreen"
          loading="eager"
          style={{ width: "100%", height: iframeHeight ? `${iframeHeight}px` : "100vh", border: "none", display: "block" }}
        />
      </div>
      <p className="live-dashboard-note">
        iframe 直接加载 <code>{LIVE_DASHBOARD_URL}</code>，不缓存、不复制 Terrence 的代码。若其页面后续通过 postMessage 上报高度，这里会自动调整 iframe 高度；否则使用 100vh 并在 iframe 内滚动。
      </p>
    </main>
  );
}
