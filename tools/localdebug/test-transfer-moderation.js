"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { createTransferHarness } = require("./transfer-harness");

test("toggleTransferFavorite increments and decrements likeCount idempotently", async () => {
  const h = createTransferHarness({ openId: "fan-1" });
  h.seedDoc("transfer_posts", "post-1", {
    ownerOpenId: "author-1",
    title: "复古格纹外套",
    category: "outers",
    status: "published",
    favoriteCount: 1
  });

  const liked = await h.main({ action: "toggleTransferFavorite", postId: "post-1" });
  assert.equal(liked.liked, true);
  assert.equal(liked.likeCount, 2);

  const unliked = await h.main({ action: "toggleTransferFavorite", postId: "post-1" });
  assert.equal(unliked.liked, false);
  assert.equal(unliked.likeCount, 1);
});

test("deleteTransferPost enforces owner-only permission and hides soft-deleted post", async () => {
  const h = createTransferHarness({ openId: "owner-1" });
  h.seedDoc("transfer_posts", "post-del-1", {
    ownerOpenId: "owner-1",
    title: "测试帖子",
    status: "published"
  });

  h.setOpenId("stranger-2");
  await assert.rejects(
    () => h.main({ action: "deleteTransferPost", postId: "post-del-1" }),
    /TRANSFER_POST_FORBIDDEN/
  );

  h.setOpenId("owner-1");
  const res = await h.main({ action: "deleteTransferPost", postId: "post-del-1" });
  assert.equal(res.deleted, true);

  await assert.rejects(
    () => h.main({ action: "fetchTransferPostDetail", postId: "post-del-1" }),
    /TRANSFER_POST_NOT_FOUND/
  );
});

test("reportTransferPost records moderation report and followOutfitToWardrobe is idempotent", async () => {
  const h = createTransferHarness({ openId: "viewer-9" });
  h.seedDoc("transfer_posts", "post-follow-1", {
    ownerOpenId: "author-3",
    ownerNickname: "Luna",
    title: "法式针织套装",
    category: "tops",
    status: "published",
    syncCount: 0,
    outfitItemIds: ["a", "b"]
  });

  const report = await h.main({
    action: "reportTransferPost",
    postId: "post-follow-1",
    reason: "广告信息"
  });
  assert.equal(report.reported, true);

  const firstFollow = await h.main({ action: "followOutfitToWardrobe", postId: "post-follow-1" });
  assert.equal(firstFollow.alreadyFollowed, false);
  assert.equal(firstFollow.followedOutfit.postId, "post-follow-1");

  const secondFollow = await h.main({ action: "followOutfitToWardrobe", postId: "post-follow-1" });
  assert.equal(secondFollow.alreadyFollowed, true);

  const list = await h.main({ action: "fetchFollowedOutfits" });
  assert.equal(list.outfits.length, 1);
  assert.equal(list.outfits[0].title, "法式针织套装");
});

test("unknown action rejects with TRANSFER_UNKNOWN_ACTION", async () => {
  const h = createTransferHarness({ openId: "viewer-9" });
  await assert.rejects(() => h.main({ action: "unknownOp" }), /TRANSFER_UNKNOWN_ACTION/);
});
