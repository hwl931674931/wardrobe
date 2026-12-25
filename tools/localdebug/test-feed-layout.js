"use strict";

const assert = require("node:assert/strict");
const {
  buildFavoriteMap,
  mergeFavoriteIds,
  normalizeTransferPost,
  buildFeedColumns
} = require("../../miniprogram/utils/feed-layout");

assert.deepEqual(buildFavoriteMap(["a", "b"]), { a: true, b: true });
assert.deepEqual(mergeFavoriteIds(["a", "b", ""], ["b", "c", " a "]), ["a", "b", "c"]);

const normalized = normalizeTransferPost(
  {
    _id: "post-1",
    title: "春季通勤",
    ownerNickname: "Mia",
    favoriteCount: 7,
    syncCount: 3,
    transferNote: "米白针织搭牛仔裤",
    isOwner: 1
  },
  "/assets/fallback.png"
);
assert.equal(normalized.id, "post-1");
assert.equal(normalized.image, "/assets/fallback.png");
assert.equal(normalized.author, "Mia");
assert.equal(normalized.likeCount, 7);
assert.equal(normalized.followCount, 3);
assert.equal(normalized.caption, "米白针织搭牛仔裤");
assert.equal(normalized.isOwner, true);

const cols = buildFeedColumns(["c0", "c1", "c2", "c3", "c4"]);
assert.deepEqual(cols.leftColumn, ["c0", "c2", "c4"]);
assert.deepEqual(cols.rightColumn, ["c1", "c3"]);

console.log("test-feed-layout passed");
