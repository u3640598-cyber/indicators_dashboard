const MAX_FILE_BYTES = 30 * 1024 * 1024;
const MAX_PDF_PAGES = 120;
const MAX_TEXT_CHARS = 500_000;

export type ParsedReportFile = {
  text: string;
  pages: number | null;
  format: "pdf" | "text" | "html" | "json";
};

async function extractPdfText(file: File): Promise<{ text: string; pages: number }> {
  const pdfjs = await import("pdfjs-dist");
  // The worker is a static file copied into public/ so it works in the static export.
  pdfjs.GlobalWorkerOptions.workerSrc = "/indicators_dashboard/pdf.worker.min.mjs";
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data, useSystemFonts: true });
  const document = await loadingTask.promise;
  const pageCount = document.numPages;
  const pageTexts: string[] = [];
  const pageLimit = Math.min(pageCount, MAX_PDF_PAGES);
  let totalChars = 0;
  for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    let text = "";
    for (const item of content.items) {
      if (!item || typeof item !== "object" || !("str" in item) || typeof item.str !== "string") continue;
      text += item.str;
      text += "hasEOL" in item && item.hasEOL ? "\n" : " ";
    }
    const cleaned = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    pageTexts.push(cleaned);
    totalChars += cleaned.length;
    if (totalChars >= MAX_TEXT_CHARS) break;
  }
  await loadingTask.destroy();
  return { text: pageTexts.filter(Boolean).join("\n\n"), pages: pageCount };
}

export async function parseReportFile(file: File): Promise<ParsedReportFile> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`文件过大（${(file.size / 1024 / 1024).toFixed(1)} MB），当前 Demo 限制 30 MB。`);
  }
  if (file.size === 0) throw new Error("文件为空。");
  const lowerName = file.name.toLowerCase();
  const isPdf = file.type === "application/pdf" || lowerName.endsWith(".pdf");
  if (isPdf) {
    const result = await extractPdfText(file);
    if (result.text.replace(/\s/g, "").length < 40) {
      throw new Error("未能从该 PDF 提取可用文本（可能是扫描版/图片型 PDF，当前 Demo 不做 OCR）。");
    }
    return { ...result, pages: result.pages, format: "pdf" };
  }
  if (lowerName.endsWith(".html") || lowerName.endsWith(".htm") || file.type === "text/html") {
    const html = await file.text();
    const parsed = new DOMParser().parseFromString(html, "text/html");
    parsed.querySelectorAll("script,style,noscript").forEach((node) => node.remove());
    const text = (parsed.body?.textContent ?? "").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
    return { text: text.slice(0, MAX_TEXT_CHARS), pages: null, format: "html" };
  }
  if (lowerName.endsWith(".json") || file.type === "application/json") {
    const raw = await file.text();
    let text = raw;
    try {
      text = JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      // Keep raw text when it is not valid JSON.
    }
    return { text: text.slice(0, MAX_TEXT_CHARS), pages: null, format: "json" };
  }
  const isText = ["text/plain", "text/markdown", "text/x-markdown", "application/octet-stream", ""].includes(file.type) ||
    /\.(txt|md|markdown|csv)$/i.test(lowerName);
  if (isText) {
    const text = await file.text();
    return { text: text.slice(0, MAX_TEXT_CHARS), pages: null, format: "text" };
  }
  throw new Error(`暂不支持的文件类型：${file.name}。当前 Demo 支持 PDF、TXT、Markdown、HTML、JSON。`);
}
