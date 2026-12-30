import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildReportFallbackInsights, postSummary, stanceFromScore, tagFinancialText } from "./tagging.ts";

const reports = JSON.parse(readFileSync(new URL("../../../data/reports_demo.json", import.meta.url), "utf8"));
const snapshot = JSON.parse(readFileSync(new URL("../../../data/social_demo.json", import.meta.url), "utf8"));

test("stance maps to five levels from strong bear to strong bull", () => {
  assert.equal(stanceFromScore(-5), "Strong Bear");
  assert.equal(stanceFromScore(-2), "Bear");
  assert.equal(stanceFromScore(0), "Neutral");
  assert.equal(stanceFromScore(2), "Bull");
  assert.equal(stanceFromScore(5), "Strong Bull");
});

test("tagFinancialText returns rows of product / stance / horizon for multiple products and horizons", () => {
  const tagged = tagFinancialText("Short term bearish on S&P 500 but long-term bullish on Gold. Also bullish on Copper for next year.");
  assert.ok(tagged.rows.length >= 3);
  assert.ok(tagged.rows.every((row) => row.product && row.stance && ["Short term", "Mid term", "Long term"].includes(row.horizon)));
  const spx = tagged.rows.filter((row) => row.product === "S&P 500");
  assert.ok(spx.some((row) => row.horizon === "Short term" && row.stance === "Bear"));
  const gold = tagged.rows.filter((row) => row.product === "Gold");
  assert.ok(gold.some((row) => row.horizon === "Long term" && row.stance === "Bull"));
  assert.ok(tagged.rows.some((row) => row.product === "Copper" && row.horizon === "Mid term"));
  const general = tagFinancialText("A quiet weekend baking sourdough bread.");
  assert.deepEqual(general.rows, [{ product: "General / 其他", stance: "Neutral", horizon: "Mid term" }]);
});

test("postSummary is unavailable for short posts and extracts a concise summary for longer posts", () => {
  assert.equal(postSummary("Join us!"), null);
  assert.equal(postSummary("x".repeat(50)), null);
  const short = "Great idea";
  assert.equal(postSummary(short), null);
  const long = "The Federal Reserve should cut rates as inflation cools and the labor market shows signs of weakening. Lower yields would support growth, equities and housing. This is a longer post with more than fifty characters in total.";
  const summary = postSummary(long);
  assert.ok(summary && summary.length >= 60 && summary.length < long.length);
  assert.ok(summary.startsWith("The Federal Reserve"));
  assert.ok(summary.endsWith("…") || summary.includes("."));
});

test("every bundled post receives at least one tag row and long posts get summaries", () => {
  let unavailable = 0;
  for (const post of snapshot.posts) {
    const tagged = tagFinancialText(post.text, 5);
    assert.ok(tagged.rows.length >= 1);
    assert.ok(tagged.rows.every((row) => row.product && row.stance && row.horizon));
    if (postSummary(post.text) === null) {
      unavailable += 1;
      assert.ok(post.text.trim().length <= 50);
    }
  }
  assert.ok(unavailable > 0 && unavailable < snapshot.posts.length);
});

test("the five demo reports include curated tags and structured summaries", () => {
  assert.equal(reports.reports.length, 5);
  for (const report of reports.reports) {
    assert.ok(report.tags && report.tags.length >= 2, report.id);
    assert.ok(report.summary && report.summary.coreView.length > 20);
    assert.ok(report.summary.productViews.length >= 2);
    assert.ok(Array.isArray(report.summary.customIndices));
    for (const row of report.tags) {
      assert.ok(row.product && row.stance && ["Short term", "Mid term", "Long term"].includes(row.horizon));
    }
  }
  const gs = reports.reports.find((report) => report.id === "gs-global-views-slower-growth");
  assert.ok(gs.summary.customIndices.some((item) => item.name.includes("GSFCI")));
  const msCredit = reports.reports.find((report) => report.id === "ms-2027-credit-yearahead");
  assert.ok(msCredit.tags.some((row) => row.product === "US IG Credit" && row.stance === "Bull"));
});

test("fallback insights for uploaded or API reports include summary and tags", () => {
  const fallback = buildReportFallbackInsights("Tencent and China tech look attractive for the long term. Near-term volatility remains a risk for the S&P 500. ".repeat(5));
  assert.equal(fallback.source, "auto");
  assert.ok(fallback.tags.length >= 1);
  assert.ok(fallback.summary.coreView.length > 20);
  assert.ok(fallback.summary.productViews.length >= 1);
});
