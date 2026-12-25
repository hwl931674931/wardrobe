// Pure WeChat share card metadata builder for outfits and community posts.
"use strict";

function buildOutfitShareCard(outfit) {
  const o = outfit || {};
  const scene = String(o.sceneName || o.scene || "今日穿搭").trim();
  const title = String(o.title || `我的${scene}搭配灵感`).trim().slice(0, 32);
  const query = [];
  if (o.sceneId) query.push(`scene=${encodeURIComponent(String(o.sceneId))}`);
  if (o.recordId) query.push(`recordId=${encodeURIComponent(String(o.recordId))}`);
  return {
    title,
    path: `/pages/home/index${query.length ? `?${query.join("&")}` : ""}`,
    imageUrl: String(o.coverUrl || "").trim()
  };
}

function buildCommunityPostShareCard(post) {
  const p = post || {};
  const postId = String(p.id || p._id || "").trim();
  const title = String(p.title || "来看看这套穿搭分享").trim().slice(0, 32);
  return {
    title,
    path: postId ? `/pages/inspiration/index?postId=${encodeURIComponent(postId)}` : "/pages/inspiration/index",
    imageUrl: String(p.coverImage || p.imageUrl || "").trim()
  };
}

module.exports = {
  buildOutfitShareCard,
  buildCommunityPostShareCard
};
