"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { buildOutfitShareCard, buildCommunityPostShareCard } = require("../../miniprogram/utils/share-card");

test("share card builders produce clean WeChat paths and titles", () => {
  const outfit = buildOutfitShareCard({ sceneName: "通勤", sceneId: "commute", recordId: "r1", coverUrl: "cloud://demo/a.png" });
  assert.equal(outfit.title, "我的通勤搭配灵感");
  assert.equal(outfit.path, "/pages/home/index?scene=commute&recordId=r1");
  assert.equal(outfit.imageUrl, "cloud://demo/a.png");

  const post = buildCommunityPostShareCard({ id: "post_99", title: "法式温柔通勤搭配" });
  assert.equal(post.path, "/pages/inspiration/index?postId=post_99");
  assert.equal(buildCommunityPostShareCard({}).path, "/pages/inspiration/index");
});
