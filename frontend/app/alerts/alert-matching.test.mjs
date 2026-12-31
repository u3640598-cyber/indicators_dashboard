import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ALERT_RULES, INSTRUMENT_PRODUCT_TAGS, buildInstrumentAlerts, matchInstrumentPost, postProductTags } from "./alert-matching.ts";

const snapshot = JSON.parse(readFileSync(new URL("../../../data/social_demo.json", import.meta.url), "utf8"));

test("all three indicator views have relevant demo alerts from the bundled social posts", () => {
  for (const id of ["hsi", "spx", "ticker-0700hk"]) {
    const alerts = buildInstrumentAlerts(snapshot.posts, snapshot.accounts, id);
    assert.ok(alerts.length > 0, `${id} should have alerts`);
    assert.ok(alerts.every((alert) => alert.matched.length > 0 && alert.post.text.length > 0));
    const times = alerts.map((alert) => Date.parse(alert.post.createdAt));
    assert.deepEqual(times, [...times].sort((a, b) => b - a));
  }
  const spx = buildInstrumentAlerts(snapshot.posts, snapshot.accounts, "spx");
  assert.ok(spx.some((alert) => /S&P 500|美股|美股指数|美国宏观|SPX/.test(alert.matched.join(" "))));
  assert.ok(spx.some((alert) => alert.account?.handle === "BillAckman"));
  const hsi = buildInstrumentAlerts(snapshot.posts, snapshot.accounts, "hsi");
  assert.ok(hsi.some((alert) => alert.account?.handle === "HAOHONG_CFA"));
  const ticker = buildInstrumentAlerts(snapshot.posts, snapshot.accounts, "ticker-0700hk");
  assert.ok(ticker.some((alert) => alert.matched.some((label) => /中国科技|腾讯|0700/.test(label))));
});

test("matching is case-insensitive, multi-label and rule-driven", () => {
  assert.deepEqual(matchInstrumentPost({ text: "Watch the S&P 500 and Nasdaq into the Fed meeting" }, "spx").sort(), ["S&P 500", "美国股市 / 经济", "美国宏观"].sort());
  assert.deepEqual(matchInstrumentPost({ text: "Tencent (0700.HK) and WeChat ecosystem" }, "ticker-0700hk").sort(), ["0700.HK", "微信 / WeChat", "腾讯"].sort());
  assert.deepEqual(matchInstrumentPost({ text: "恒生指数今天反弹，港股科技走强" }, "hsi"), ["恒指", "中国 / 港股"]);
  assert.deepEqual(matchInstrumentPost({ text: "A quiet weekend baking sourdough bread." }, "spx"), []);
  for (const id of Object.keys(ALERT_RULES)) {
    assert.ok(ALERT_RULES[id].length >= 4);
  }
});

test("alert product tags use the same taxonomy as Social post tags and can scope by current page product", () => {
  assert.deepEqual(INSTRUMENT_PRODUCT_TAGS.hsi, ["恒生指数 / 港股"]);
  assert.deepEqual(INSTRUMENT_PRODUCT_TAGS.spx, ["S&P 500"]);
  const hkPost = snapshot.posts.find((post) => post.accountId === "honghao" && post.text.includes("Monthly Market Call")) ?? snapshot.posts.find((post) => post.accountId === "honghao");
  const products = postProductTags(hkPost);
  assert.ok(products.includes("恒生指数 / 港股"), `expected HK product tag, got ${products.join(", ")}`);
  const hsiScoped = buildInstrumentAlerts(snapshot.posts, snapshot.accounts, "hsi").filter((alert) => postProductTags(alert.post).some((product) => INSTRUMENT_PRODUCT_TAGS.hsi.includes(product)));
  const spxScoped = buildInstrumentAlerts(snapshot.posts, snapshot.accounts, "spx").filter((alert) => postProductTags(alert.post).some((product) => INSTRUMENT_PRODUCT_TAGS.spx.includes(product)));
  assert.ok(hsiScoped.length > 0);
  assert.ok(spxScoped.length > 0);
  assert.ok(spxScoped.length < buildInstrumentAlerts(snapshot.posts, snapshot.accounts, "spx").length);
});
