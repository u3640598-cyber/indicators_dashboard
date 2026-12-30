/**
 * Social Media filter pipeline.
 *
 * The website imports this module and runs every fetched/bundled post through
 * `applyFilterPipeline` before rendering. Right now the only registered filter
 * is the pass-through placeholder; add new filters here later without
 * changing the Social Media view or the data format.
 */
import { passThroughFilter } from "./pass-through.mjs";

export { passThrough, passThroughFilter } from "./pass-through.mjs";
export { createAccountFilter } from "./account-filter.mjs";
export { createTagFilter } from "./tag-filter.mjs";

/** Registered filters, applied in order. */
export const defaultFilters = [passThroughFilter];

/**
 * Apply filters to a list of posts.
 * @template T
 * @param {T[]} posts
 * @param {{ id?: string, label?: string, run: (posts: T[]) => T[] }[]} filters
 * @returns {T[]}
 */
export function applyFilterPipeline(posts, filters = defaultFilters) {
  if (!Array.isArray(posts)) {
    throw new TypeError("applyFilterPipeline expects an array of posts");
  }
  return filters.reduce((items, filter) => {
    if (!filter || typeof filter.run !== "function") {
      throw new TypeError("Every filter must provide a run(posts) function");
    }
    const next = filter.run(items);
    if (!Array.isArray(next)) {
      throw new TypeError(`Filter ${filter.id ?? "(unnamed)"} must return an array`);
    }
    return next;
  }, posts);
}
