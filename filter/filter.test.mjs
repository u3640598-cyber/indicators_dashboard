import { strict as assert } from "node:assert";
import { test } from "node:test";
import { applyFilterPipeline, createAccountFilter, createTagFilter, defaultFilters, passThroughFilter } from "./index.mjs";

const sample = [
  { id: "1", accountId: "billackman", text: "hello" },
  { id: "2", accountId: "elonmusk", text: "$TSLA" },
];

test("default pipeline is the pass-through placeholder and preserves every post", () => {
  assert.equal(defaultFilters.length, 1);
  assert.equal(defaultFilters[0].id, "pass-through");
  const frozen = Object.freeze([...sample]);
  const result = applyFilterPipeline(frozen);
  assert.equal(result, frozen);
  assert.deepEqual(result, sample);
});

test("future filters can be composed without changing the UI contract", () => {
  const keepOnlyFirst = { id: "first", run: (posts) => posts.slice(0, 1) };
  const rename = { id: "rename", run: (posts) => posts.map((post) => ({ ...post, seen: true })) };
  const result = applyFilterPipeline(sample, [passThroughFilter, keepOnlyFirst, rename]);
  assert.deepEqual(result, [{ ...sample[0], seen: true }]);
  assert.deepEqual(sample[0], { id: "1", accountId: "billackman", text: "hello" });
});

test("invalid filter modules fail loudly", () => {
  assert.throws(() => applyFilterPipeline(null), TypeError);
  assert.throws(() => applyFilterPipeline(sample, [{ id: "bad" }]), TypeError);
  assert.throws(() => applyFilterPipeline(sample, [{ id: "bad", run: () => null }]), TypeError);
});

test("account filter keeps the selected account and all passes through for all", () => {
  assert.equal(createAccountFilter({ accountId: "all" }).run(sample), sample);
  assert.deepEqual(createAccountFilter({ accountId: "elonmusk" }).run(sample), [sample[1]]);
  assert.deepEqual(createAccountFilter({ accountId: "nobody" }).run(sample), []);
});

test("tag filter matches any tag row across product / stance / horizon dimensions", () => {
  const posts = [
    { id: "a", tags: [{ product: "S&P 500", stance: "Bear", horizon: "Short term" }, { product: "Gold", stance: "Bull", horizon: "Long term" }] },
    { id: "b", tags: [{ product: "S&P 500", stance: "Bull", horizon: "Long term" }] },
    { id: "c", tags: [] },
  ];
  const getTags = (post) => post.tags;
  assert.equal(createTagFilter({ getTags }).run(posts), posts);
  assert.deepEqual(createTagFilter({ product: "S&P 500", getTags }).run(posts).map((p) => p.id), ["a", "b"]);
  assert.deepEqual(createTagFilter({ product: "S&P 500", stance: "Bull", horizon: "Long term", getTags }).run(posts).map((p) => p.id), ["b"]);
  assert.deepEqual(createTagFilter({ stance: "Bear", horizon: "Short term", getTags }).run(posts).map((p) => p.id), ["a"]);
  assert.deepEqual(createTagFilter({ product: "Copper", getTags }).run(posts), []);
  const combined = applyFilterPipeline(posts, [createAccountFilter({ accountId: "all" }), createTagFilter({ stance: "Bull", getTags })]);
  assert.deepEqual(combined.map((p) => p.id), ["a", "b"]);
});
