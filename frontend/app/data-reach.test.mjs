import { strict as assert } from "node:assert";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";

const bundle = JSON.parse(readFileSync(new URL("../../data/data_reach_spx.json", import.meta.url), "utf8"));

test("SPX Data Reach contains the five FactSet Earnings Insight reports with tags, metrics and bundled PDFs", () => {
  assert.equal(bundle.meta.provider, "FactSet");
  assert.equal(bundle.meta.index, "SPX");
  assert.equal(bundle.meta.section, "Data Reach");
  assert.equal(bundle.reports.length, 5);
  assert.deepEqual(
    bundle.reports.map((report) => report.publishedDate),
    ["2026-11-06", "2026-11-13", "2026-11-20", "2026-12-04", "2026-12-18"],
  );
  for (const report of bundle.reports) {
    assert.equal(report.provider, "FactSet");
    assert.equal(report.title, "Earnings Insight");
    assert.ok(report.tags.includes("FactSet"));
    assert.ok(report.tags.includes(report.publishedDate === "2026-11-06" || report.publishedDate === "2026-11-13" || report.publishedDate === "2026-11-20" ? "Q3" : "Q4"));
    assert.ok(report.tags.some((tag) => tag.startsWith("EPS+")));
    assert.ok(report.tags.some((tag) => tag.startsWith("P/E")));
    assert.ok(report.summary.coreView.length > 80);
    assert.ok(report.summary.points.length >= 3);
    assert.ok(report.keyMetrics.length >= 4);
    const pdf = new URL(`../public/${report.publicFile}`, import.meta.url);
    assert.ok(statSync(pdf).size > 500_000, report.fileName);
    assert.equal(readFileSync(pdf).subarray(0, 5).toString("ascii"), "%PDF-");
  }
  const latest = bundle.reports.find((report) => report.publishedDate === "2026-12-18");
  assert.ok(latest.tags.includes("EPS+29.1%"));
  assert.ok(latest.tags.includes("CY27 EPS+16.4%"));
  assert.equal(latest.pages, 36);
});
