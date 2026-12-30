import { strict as assert } from "node:assert";
import { test } from "node:test";
import { applyFilterPipeline, defaultFilters, passThroughFilter } from "./index.mjs";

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
