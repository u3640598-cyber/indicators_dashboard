/**
 * Filter Social Media posts by their generated tags (product / stance / horizon).
 * A post passes when at least one of its tag rows matches every active dimension.
 */
export function createTagFilter({
  product = "all",
  stance = "all",
  horizon = "all",
  getTags = () => [],
} = {}) {
  const active = product !== "all" || stance !== "all" || horizon !== "all";
  return {
    id: "tag-filter",
    label: "Tag 筛选",
    description: "按产品/指数、五段立场或期限标签筛选帖子。",
    run(posts) {
      if (!active) return posts;
      return posts.filter((post) => {
        const tags = getTags(post) ?? [];
        return tags.some((tag) =>
          (product === "all" || tag.product === product) &&
          (stance === "all" || tag.stance === stance) &&
          (horizon === "all" || tag.horizon === horizon));
      });
    },
  };
}
