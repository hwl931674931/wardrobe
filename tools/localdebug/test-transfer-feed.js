"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { createTransferHarness } = require("./transfer-harness");

test("fetchTransferPosts supports discover, trending, category filter, and following tabs", async () => {
  const h = createTransferHarness({ openId: "viewer-1" });
  h.seedDoc("transfer_posts", "post-a", {
    ownerOpenId: "author-1",
    ownerNickname: "Alice",
    title: "白衬衫通勤",
    category: "tops",
    status: "published",
    viewCount: 10,
    favoriteCount: 2,
    updatedAt: "2026-05-01T10:00:00.000Z"
  });
  h.seedDoc("transfer_posts", "post-b", {
    ownerOpenId: "author-2",
    ownerNickname: "Bob",
    title: "小黑裙约会",
    category: "dresses",
    status: "published",
    viewCount: 99,
    favoriteCount: 15,
    updatedAt: "2026-05-02T10:00:00.000Z"
  });

  const discover = await h.main({ action: "fetchTransferPosts", tab: "discover" });
  assert.equal(discover.posts.length, 2);
  assert.equal(discover.posts[0].id, "post-b");

  const trending = await h.main({ action: "fetchTransferPosts", tab: "trending" });
  assert.equal(trending.posts[0].id, "post-b");
  assert.equal(trending.posts[0].viewCount, 99);

  const dressesOnly = await h.main({ action: "fetchTransferPosts", tab: "discover", category: "dresses" });
  assert.equal(dressesOnly.posts.length, 1);
  assert.equal(dressesOnly.posts[0].id, "post-b");

  // Favorite post-a and verify following tab returns it
  await h.main({ action: "toggleTransferFavorite", postId: "post-a" });
  const following = await h.main({ action: "fetchTransferPosts", tab: "following" });
  assert.equal(following.posts.length, 1);
  assert.equal(following.posts[0].id, "post-a");
});

test("incrementTransferPostView counts once per user per day and fetchTransferPostDetail reflects like", async () => {
  const h = createTransferHarness({ openId: "viewer-2" });
  h.seedDoc("transfer_posts", "post-view-1", {
    ownerOpenId: "author-1",
    title: "针织开衫",
    category: "tops",
    status: "published",
    viewCount: 5,
    favoriteCount: 0
  });

  const first = await h.main({ action: "incrementTransferPostView", postId: "post-view-1" });
  assert.equal(first.counted, true);
  assert.equal(first.viewCount, 6);

  const second = await h.main({ action: "incrementTransferPostView", postId: "post-view-1" });
  assert.equal(second.counted, false);
  assert.equal(second.viewCount, 6);

  const detailBefore = await h.main({ action: "fetchTransferPostDetail", postId: "post-view-1" });
  assert.equal(detailBefore.liked, false);
  assert.equal(detailBefore.post.viewCount, 6);
});
