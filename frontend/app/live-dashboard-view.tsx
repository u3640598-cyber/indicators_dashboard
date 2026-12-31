"use client";

import { useEffect, useRef, useState } from "react";
import AlertWidget from "./alerts/alert-widget";
import type { SocialAccount, SocialPost } from "./social/social-types";

export const LIVE_DASHBOARD_URL = "https://leung-yat-hei.github.io/indicators_dashboard/";
export const LIVE_DASHBOARD_ORIGIN = "https://leung-yat-hei.github.io";

/**
 * Terrence's Indicators Dashboard stays an independent GitHub Pages project.
 * The portal embeds it inside Indicators → Indices → HSI with an iframe so
 * every redeploy on his side is shown here in real time without merging the
 * two repositories.
 */
export default function HsiLiveDashboard({
  socialAccounts,
  socialPosts,
  focusAlertId = "",
}: {
  socialAccounts: SocialAccount[];
  socialPosts: SocialPost[];
  focusAlertId?: string;
}) {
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
    <main className="dashboard view-dashboard live-dashboard-view hsi-live-view">
      <div className="live-dashboard-strip">
        <div className="live-dashboard-strip-label">
          <span className="section-kicker">INDICATORS <span>/</span> INDICES <span>/</span> HSI</span>
          <span>实时嵌入 · <strong>Terrence 的 Indicators Dashboard</strong>（GitHub Pages 独立部署，更新后自动同步）</span>
        </div>
        <div className="live-dashboard-actions">
          <button type="button" className="btn btn-secondary btn-small" onClick={() => setReloadKey((value) => value + 1)}>刷新嵌入页面</button>
          <a className="btn btn-secondary btn-small" href={LIVE_DASHBOARD_URL} target="_blank" rel="noreferrer">新标签打开 ↗</a>
        </div>
      </div>
      <div className="live-dashboard-frame-wrap hsi-live-frame">
        <iframe
          key={reloadKey}
          ref={iframeRef}
          src={LIVE_DASHBOARD_URL}
          title="HSI — Terrence 的 Indicators Dashboard"
          allow="fullscreen"
          loading="eager"
          style={{ width: "100%", height: iframeHeight ? `${iframeHeight}px` : "100vh", border: "none", display: "block" }}
        />
      </div>
      <AlertWidget
        instrumentId="hsi"
        instrumentName="恒生指数（HSI）"
        posts={socialPosts}
        accounts={socialAccounts}
        focusPostId={focusAlertId}
        alwaysShowFloating
        hideInline
      />
    </main>
  );
}
