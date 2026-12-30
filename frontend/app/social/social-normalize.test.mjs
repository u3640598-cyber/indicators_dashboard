import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  latestPostIdByHandle,
  mergeSocialPosts,
  normalizeProviderResponse,
  normalizeXdevTweet,
  normalizeXquikTweet,
} from "./social-types.ts";

const snapshot = JSON.parse(readFileSync(new URL("../../../data/social_demo.json", import.meta.url), "utf8"));

test("bundled social snapshot covers the five tracked people accounts", () => {
  assert.equal(snapshot.accounts.length, 5);
  assert.deepEqual(snapshot.accounts.map((account) => account.handle), ["BillAckman", "HAOHONG_CFA", "realDonaldTrump", "elonmusk", "hmarksofficial"]);
  assert.equal(snapshot.posts.length, 103);
  for (const account of snapshot.accounts) {
    assert.ok(snapshot.posts.filter((post) => post.accountId === account.id).length >= 16);
    assert.ok(snapshot.posts.filter((post) => post.accountId === account.id).every((post) => post.text.length > 0 && post.url.startsWith("https://x.com/")));
  }
  assert.deepEqual(
    Object.fromEntries(snapshot.accounts.map((account) => [account.id, snapshot.posts.filter((post) => post.accountId === account.id).length])),
    { billackman: 23, honghao: 24, trump: 20, elonmusk: 20, howardmarks: 16 },
  );
  assert.equal(snapshot.posts.filter((post) => post.source === "archive-snapshot").length, 23);
  assert.ok(snapshot.posts.some((post) => post.accountId === "honghao" && /[\u4e00-\u9fff]/.test(post.text)));
});

test("Xquik tweets normalize with dates, metrics and account mapping", () => {
  const account = snapshot.accounts[0];
  const post = normalizeXquikTweet({
    id: "123", text: "Hello &amp; world", createdAt: "Wed Dec 30 04:28:39 +0000 2026",
    url: "https://x.com/BillAckman/status/123", lang: "en",
    likeCount: "4166", replyCount: 12, retweetCount: 9, viewCount: "90000",
    author: { name: "Bill Ackman" }, media: [{ mediaUrl: "https://pbs.twimg.com/a.jpg" }, { mediaUrl: "https://pbs.twimg.com/b.jpg" }],
  }, account);
  assert.equal(post.accountId, "billackman");
  assert.equal(post.createdAt, "2026-12-30T04:28:39.000Z");
  assert.equal(post.likeCount, 4166);
  assert.equal(post.repostCount, 9);
  assert.equal(post.mediaUrls.length, 2);
  assert.equal(post.source, "xquik");
});

test("X Developer API v2 tweets normalize metrics and note_tweet text", () => {
  const account = snapshot.accounts[3];
  const post = normalizeXdevTweet({
    id: "555", text: "short", created_at: "2026-12-30T01:42:31.000Z", lang: "en",
    note_tweet: { text: "long form post" },
    public_metrics: { like_count: 8615, reply_count: 300, retweet_count: 1000, impression_count: 5000000 },
    referenced_tweets: [{ type: "replied_to", id: "1" }],
  }, account);
  assert.equal(post.accountId, "elonmusk");
  assert.equal(post.text, "long form post");
  assert.equal(post.likeCount, 8615);
  assert.equal(post.viewCount, 5000000);
  assert.equal(post.isReply, true);
  assert.equal(post.url, "https://x.com/elonmusk/status/555");
});

test("provider responses merge profiles and deduplicate posts", () => {
  const base = snapshot.accounts.map((account) => ({ ...account, followers: 0 }));
  const payload = {
    provider: "xquik",
    fetchedAt: "2026-12-30T08:00:00.000Z",
    results: [
      { handle: "BillAckman", profile: { id: "1", username: "BillAckman", followers: 123456, verified: true }, tweets: [
        { id: "b", text: "older", createdAt: "Tue Dec 29 10:00:00 +0000 2026", url: "https://x.com/BillAckman/status/b" },
        { id: "a", text: "newer", createdAt: "Wed Dec 30 10:00:00 +0000 2026", url: "https://x.com/BillAckman/status/a" },
      ] },
      { handle: "elonmusk", profile: null, tweets: [], error: "rate limited" },
    ],
  };
  const normalized = normalizeProviderResponse(payload, base);
  assert.equal(normalized.posts.length, 2);
  assert.equal(normalized.posts[0].id, "a");
  assert.equal(normalized.accounts.find((account) => account.id === "billackman").followers, 123456);
  assert.equal(normalized.accounts.find((account) => account.id === "elonmusk").followers, 0);
});

test("auto-refresh merge keeps old posts, adds new posts, sorts newest first and caps length", () => {
  const oldPosts = [
    { id: "100", handle: "BillAckman", accountId: "billackman", createdAt: "2026-12-30T01:00:00.000Z", text: "old" },
    { id: "200", handle: "elonmusk", accountId: "elonmusk", createdAt: "2026-12-30T02:00:00.000Z", text: "old2" },
  ];
  const incoming = [
    { id: "300", handle: "BillAckman", accountId: "billackman", createdAt: "2026-12-30T03:00:00.000Z", text: "new" },
    { id: "100", handle: "BillAckman", accountId: "billackman", createdAt: "2026-12-30T01:00:00.000Z", text: "old updated" },
  ];
  const merged = mergeSocialPosts(incoming, oldPosts);
  assert.deepEqual(merged.map((post) => post.id), ["300", "200", "100"]);
  assert.equal(merged.find((post) => post.id === "100").text, "old updated");
  assert.equal(mergeSocialPosts(incoming, oldPosts, 2).length, 2);
  assert.deepEqual(latestPostIdByHandle(oldPosts), { elonmusk: "200", BillAckman: "100" });
});
