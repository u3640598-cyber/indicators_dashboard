/**
 * Placeholder Social Media filter.
 *
 * The panel expects every filter module to be a pure function:
 *   (posts, context?) => posts
 * It must not mutate the input array. Future filters can live next to this
 * file and be registered in `defaultFilters` in `filter/index.mjs`.
 */
export function passThrough(posts) {
  return posts;
}

export const passThroughFilter = {
  id: "pass-through",
  label: "直接通过（占位）",
  description: "当前不筛选任何帖子；后续在这里接入关键词、情绪、语言、账号等过滤器。",
  run: passThrough,
};
