import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const bundle = JSON.parse(readFileSync(new URL("../../data/versions.json", import.meta.url), "utf8"));

test("version control registry defines a named current version with release metadata", () => {
  assert.equal(bundle.current, "v1.10.0");
  assert.match(bundle.current, /^v\d+\.\d+\.\d+$/);
  assert.ok(bundle.repoUrl.includes("github.com/u3640598-cyber/indicators_dashboard"));
  assert.ok(bundle.releasesUrl.endsWith("/releases"));
  assert.equal(bundle.versions.length, 11);
  const current = bundle.versions.find((entry) => entry.version === bundle.current);
  assert.ok(current);
  assert.equal(current.name, "Cloud Accounts");
  assert.equal(current.releasedAt, "2026-12-31");
  assert.ok(current.summary.length > 20);
  assert.ok(current.highlights.length >= 5);
  assert.ok(current.highlights.some((item) => item.includes("Supabase")));
  assert.ok(current.highlights.some((item) => item.includes("reset password")));
  assert.ok(current.highlights.some((item) => item.includes("v1.0.0")));
  assert.ok(current.highlights.some((item) => item.includes("v1.0.0")));
  const baseline = bundle.versions.find((entry) => entry.version === "v1.0.0");
  assert.ok(baseline);
  assert.equal(baseline.name, "Data Reach Baseline");
  assert.ok(baseline.highlights.some((item) => item.includes("Data Reach")));
});
