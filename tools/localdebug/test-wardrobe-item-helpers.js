"use strict";

const assert = require("node:assert/strict");
const {
  isSoldItem,
  isFavoriteItem,
  matchSearchKeyword,
  matchStatusTag
} = require("../../miniprogram/utils/wardrobe-item-helpers");

assert.equal(isSoldItem({ status: "sold" }), true);
assert.equal(isSoldItem({ status: "active" }), false);
assert.equal(isFavoriteItem("id-1", { "id-1": true }), true);
assert.equal(isFavoriteItem("id-2", { "id-1": true }), false);

const item = {
  id: "id-1",
  title: "米白针织开衫",
  brand: "COS",
  material: "羊毛",
  colors: ["米白"],
  styles: ["通勤"],
  season: ["春", "秋"],
  wearCount: 5,
  isIdle: false
};

assert.equal(matchSearchKeyword(item, "羊毛"), true);
assert.equal(matchSearchKeyword(item, "cos"), true);
assert.equal(matchSearchKeyword(item, "羽绒服"), false);
assert.equal(matchSearchKeyword(item, ""), true);

assert.equal(matchStatusTag(item, "favorite", { "id-1": true }), true);
assert.equal(matchStatusTag(item, "frequent", {}), true);
assert.equal(matchStatusTag(item, "unworn", {}), false);
assert.equal(matchStatusTag({ wearCount: 0, isIdle: true }, "idle", {}), true);

console.log("test-wardrobe-item-helpers passed");
