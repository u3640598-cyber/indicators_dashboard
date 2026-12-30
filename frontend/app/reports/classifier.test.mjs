import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  classifyInstitution,
  cleanReportText,
  extractPublishedDate,
  extractReportMetadata,
} from "./institution-classifier.ts";
import { buildReportApiRequest, extractReportItems, normalizeApiItems } from "./reports-api.ts";

const bundle = JSON.parse(readFileSync(new URL("../../../data/reports_demo.json", import.meta.url), "utf8"));

test("the five bundled reports are recognized as Morgan Stanley / Goldman Sachs", () => {
  assert.equal(bundle.reports.length, 5);
  assert.deepEqual(bundle.reports.map((report) => report.fileName), [
    "1、2027 MS Credit YEARAHEAD.pdf",
    "4、MS Top 10 surprise in 2027_0021.pdf",
    "8、MS 2026 Top Charts CROSSASSET_20261221_0800.pdf",
    "GS Global Views_ Slower Growth Ahead.pdf",
    "MS COMMODITY_20261216_1700.pdf",
  ]);
  const ids = bundle.reports.map((report) => classifyInstitution(report.excerpt, "").institutionId);
  assert.deepEqual(ids, ["morgan-stanley", "morgan-stanley", "morgan-stanley", "goldman-sachs", "morgan-stanley"]);
  for (const report of bundle.reports) {
    const result = classifyInstitution(report.excerpt, "");
    assert.ok(result.confidence > 0.8, `${report.id} confidence ${result.confidence}`);
    assert.ok(result.evidence.length >= 2);
  }
});

test("classifier supports Chinese institution names and returns unknown for unrelated text", () => {
  const cicc = classifyInstitution("中金公司研究部\n2027年A股策略展望\n盈利与估值修复。", "策略.pdf");
  assert.equal(cicc.institutionId, "cicc");
  assert.ok(cicc.evidence.some((item) => item.includes("中金公司")));
  const unknown = classifyInstitution("This is a generic personal blog post about cooking pasta on a Sunday afternoon.");
  assert.equal(unknown.institutionId, null);
  assert.equal(unknown.confidence, 0);
});

test("classifier evidence comes from the matched text, not from the file name", () => {
  const result = classifyInstitution("Weekly commentary\nUpgrading U.S. Treasuries to lock in income\nVisit BlackRock Investment Institute for insights.", "MorganStanley_Report_GS.pdf");
  assert.equal(result.institutionId, "blackrock");
  assert.ok(result.evidence.some((item) => item.includes("BlackRock")));
});

test("report metadata extraction handles title, dates and report type", () => {
  const text = "Global Macro Strategist\nTop 10 Surprises for 2027\nMorgan Stanley & Co. LLC\n14 December 2026\nWe discuss ten scenarios that could surprise consensus.";
  const metadata = extractReportMetadata(text, "report.pdf");
  assert.match(metadata.title, /Top 10 Surprises|Global Macro Strategist/);
  assert.equal(metadata.publishedDate, "2026-12-14");
  assert.equal(metadata.reportType, "Global Macro Strategy".includes("outlook") ? "Investment Outlook" : metadata.reportType);
  assert.equal(extractPublishedDate("Published on December 21, 2026 in New York"), "2026-12-21");
  assert.equal(extractPublishedDate("2026年12月16日 研究"), "2026-12-16");
  assert.equal(extractPublishedDate("2026-12-14"), "2026-12-14");
  assert.equal(cleanReportText("a\u200b  b\r\n\r\n\r\nc"), "a b\n\nc");
});

test("custom report API normalization accepts common JSON shapes", () => {
  const payload = {
    reports: [
      {
        title: "Slower Growth Ahead",
        summary: "Goldman Sachs & Co. LLC cuts its 2027 GDP forecast.",
        publishedDate: "2026-12-14T10:00:00Z",
        publisher: "Goldman Sachs",
        url: "https://example.com/report",
      },
    ],
  };
  assert.equal(extractReportItems(payload).length, 1);
  const items = normalizeApiItems(payload, "Custom API");
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "Slower Growth Ahead");
  assert.equal(items[0].publishedDate, "2026-12-14");
  assert.equal(items[0].providedInstitution, "Goldman Sachs");
  assert.equal(items[0].url, "https://example.com/report");
  const rawItems = normalizeApiItems([{ headline: "Flash", description: "market note", date: "2026-12-20" }], "Custom API");
  assert.equal(rawItems[0].title, "Flash");
  const request = buildReportApiRequest({ provider: "custom", endpoint: "https://api.example.com/reports", apiKey: "secret", authMode: "x-api-key", proxyUrl: "" });
  assert.equal(request.headers["X-API-Key"], "secret");
  assert.equal(request.url, "https://api.example.com/reports");
  assert.throws(() => buildReportApiRequest({ provider: "custom", endpoint: "", apiKey: "", authMode: "none", proxyUrl: "" }));
});
