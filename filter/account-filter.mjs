/**
 * Filter Social Media posts by account id.
 * Pass accountId = "all" to keep everything.
 */
export function createAccountFilter({ accountId = "all", getAccountId = (post) => post?.accountId } = {}) {
  return {
    id: "account-filter",
    label: "账号筛选",
    description: "按账号筛选帖子；all 表示全部账号。",
    run(posts) {
      if (!accountId || accountId === "all") return posts;
      return posts.filter((post) => getAccountId(post) === accountId);
    },
  };
}
