# Social Media filter

`filter/` is the extension point for post-fetch filtering in the Social Media view.
The frontend imports `applyFilterPipeline` from `filter/index.mjs` and runs every
bundled or freshly fetched post through it before rendering.

Current state: the Social Media view builds active **account** and **tag** filters
with `createAccountFilter` / `createTagFilter` and runs them through
`applyFilterPipeline`. `defaultFilters` still contains the pass-through
placeholder for callers that want no filtering.

- `createAccountFilter({ accountId, getAccountId })` — filter by account id (`all` keeps everything).
- `createTagFilter({ product, stance, horizon, getTags })` — filter by the generated tag rows; a post passes when at least one of its rows matches every selected dimension.
- `passThrough` — original placeholder kept for compatibility / future pipeline defaults.

## Adding a filter

1. Create `filter/my-filter.mjs` exporting an object `{ id, label, description, run }`.
   `run(posts, context?)` must return a new array (or the same array) and must not
   mutate its input.
2. Import it in `filter/index.mjs` and append it to `defaultFilters` in the order it
   should run.
3. Add a test in `filter/filter.test.mjs`.

Each post has at least `{ id, accountId, handle, authorName, text, createdAt, url,
likeCount, replyCount, repostCount, viewCount, lang, source }`. Filters can inspect
any of these fields; keep the shape unchanged so the Social Media view keeps working.

Run tests from the repository root:

```bash
node --test filter/filter.test.mjs
```
