"use client";

import { useEffect, useRef, useState } from "react";

type PdfDocumentLike = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<{ getViewport: (params: { scale: number }) => { width: number; height: number }; render: (params: Record<string, unknown>) => { promise: Promise<void> } }>;
};

export default function PdfCanvasViewer({ url, title }: { url: string; title: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const documentRef = useRef<PdfDocumentLike | null>(null);
  const loadingTaskRef = useRef<{ destroy?: () => Promise<void> } | null>(null);
  const renderTaskRef = useRef<{ cancel?: () => void; promise?: Promise<void> } | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setError("");
    setPageCount(0);
    setPageNumber(1);
    setZoom(1);
    documentRef.current = null;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/indicators_dashboard/pdf.worker.min.mjs";
        const response = await fetch(url);
        if (!response.ok) throw new Error(`无法读取 PDF 文件（HTTP ${response.status}）`);
        const data = new Uint8Array(await response.arrayBuffer());
        const loadingTask = pdfjs.getDocument({ data, useSystemFonts: true });
        loadingTaskRef.current = loadingTask as unknown as { destroy?: () => Promise<void> };
        const document = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        documentRef.current = document as unknown as PdfDocumentLike;
        setPageCount(document.numPages);
        setPageNumber(1);
        setStatus("ready");
      } catch (caught) {
        if (!cancelled) {
          setStatus("error");
          setError(caught instanceof Error ? caught.message : String(caught));
        }
      }
    })();
    return () => {
      cancelled = true;
      try {
        loadingTaskRef.current?.destroy?.();
      } catch {
        // Ignore teardown errors while switching reports.
      }
      loadingTaskRef.current = null;
      documentRef.current = null;
    };
  }, [url]);

  useEffect(() => {
    if (status !== "ready" || !documentRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const previousTask = renderTaskRef.current;
        if (previousTask) {
          try { previousTask.cancel?.(); } catch { /* already finished */ }
          try { await previousTask.promise; } catch { /* rendering cancelled */ }
        }
        if (cancelled) return;
        const document = documentRef.current;
        if (!document) return;
        const page = await document.getPage(pageNumber);
        if (cancelled) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const availableWidth = Math.max(320, (scrollRef.current?.clientWidth ?? 760) - 18);
        const scale = Math.min(3.2, Math.max(0.45, (availableWidth / baseViewport.width) * zoom));
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("浏览器不支持 Canvas 2D");
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, viewport.width, viewport.height);
        const task = page.render({ canvas, canvasContext: context, viewport });
        renderTaskRef.current = task as unknown as { cancel?: () => void; promise?: Promise<void> };
        try {
          await task.promise;
        } catch (caught) {
          const name = caught && typeof caught === "object" && "name" in caught ? String((caught as { name?: string }).name) : "";
          if (cancelled || name === "RenderingCancelledException") return;
          throw caught;
        }
        if (!cancelled) scrollRef.current?.scrollTo({ top: 0 });
      } catch (caught) {
        if (!cancelled) {
          setStatus("error");
          setError(caught instanceof Error ? caught.message : String(caught));
        }
      }
    })();
    return () => {
      cancelled = true;
      try { renderTaskRef.current?.cancel?.(); } catch { /* ignore */ }
    };
  }, [pageNumber, zoom, status]);

  return (
    <div className="pdf-viewer">
      <div className="pdf-toolbar">
        <div className="pdf-page-controls">
          <button type="button" className="btn btn-secondary btn-small" disabled={status !== "ready" || pageNumber <= 1} onClick={() => setPageNumber((value) => Math.max(1, value - 1))}>← 上一页</button>
          <span className="pdf-page-indicator">
            {status === "ready" ? (
              <>第 <input type="number" min={1} max={pageCount} value={pageNumber} aria-label="PDF 页码" onChange={(event) => { const next = Number(event.target.value); if (Number.isFinite(next)) setPageNumber(Math.min(Math.max(1, Math.round(next)), pageCount)); }} /> / {pageCount} 页</>
            ) : "加载中…"}
          </span>
          <button type="button" className="btn btn-secondary btn-small" disabled={status !== "ready" || pageNumber >= pageCount} onClick={() => setPageNumber((value) => Math.min(pageCount, value + 1))}>下一页 →</button>
        </div>
        <div className="pdf-zoom-controls">
          <button type="button" className="btn btn-ghost btn-small" disabled={zoom <= 0.75} onClick={() => setZoom((value) => Math.max(0.75, Math.round((value - 0.25) * 100) / 100))}>− 缩小</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" className="btn btn-ghost btn-small" disabled={zoom >= 2} onClick={() => setZoom((value) => Math.min(2, Math.round((value + 0.25) * 100) / 100))}>＋ 放大</button>
        </div>
      </div>
      <div className="pdf-canvas-scroll" ref={scrollRef}>
        {status === "loading" && <div className="pdf-message">正在加载 PDF 页面…</div>}
        {status === "error" && <div className="pdf-message error">PDF 预览加载失败：{error}。请使用上方「新标签打开 PDF」或「下载 PDF」。</div>}
        <canvas ref={canvasRef} className={`pdf-canvas${status === "ready" ? "" : " hidden"}`} aria-label={`${title} PDF 第 ${pageNumber} 页`} />
      </div>
    </div>
  );
}
