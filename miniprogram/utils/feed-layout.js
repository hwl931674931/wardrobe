// Pure community masonry feed layout and post normalization helpers extracted from pages/inspiration.
"use strict";

function buildFavoriteMap(favorites) {
  const favoriteMap = {};
  (favorites || []).forEach((id) => {
    favoriteMap[id] = true;
  });
  return favoriteMap;
}

function mergeFavoriteIds(left, right) {
  const result = [];
  const seen = {};
  []
    .concat(Array.isArray(left) ? left : [])
    .concat(Array.isArray(right) ? right : [])
    .map((id) => String(id || "").trim())
    .filter(Boolean)
    .forEach((id) => {
      if (!seen[id]) {
        seen[id] = true;
        result.push(id);
      }
    });
  return result;
}

function normalizeTransferPost(post, defaultImage) {
  const source = post && typeof post === "object" ? post : {};
  const id = String(source.id || source._id || "").trim();
  return {
    id,
    title: String(source.title || "穿搭分享").trim(),
    image: String(source.image || defaultImage || "").trim(),
    author: String(source.author || source.ownerNickname || "衣橱用户").trim(),
    ownerAvatar: String(source.ownerAvatar || "").trim(),
    isOwner: !!source.isOwner,
    caption: String(source.caption || source.transferNote || "这套穿搭欢迎「跟着穿」到你的衣橱。").trim(),
    sceneLabel: String(source.sceneLabel || "").trim(),
    outfitItemIds: Array.isArray(source.outfitItemIds) ? source.outfitItemIds : [],
    outfitItems: Array.isArray(source.outfitItems) ? source.outfitItems : [],
    category: String(source.category || "tops").trim(),
    tags: Array.isArray(source.tags) ? source.tags : ["outfit", source.category].filter(Boolean),
    viewCount: Number(source.viewCount || 0),
    likeCount: Number(source.likeCount !== undefined ? source.likeCount : source.favoriteCount || 0),
    followCount: Number(source.followCount !== undefined ? source.followCount : source.syncCount || 0),
    status: String(source.status || "published").trim(),
    accent: source.accent || "outfit",
    createdAt: String(source.createdAt || source.publishedAt || source.updatedAt || "").trim(),
    updatedAt: String(source.updatedAt || "").trim()
  };
}

function buildFeedColumns(cards) {
  const leftColumn = [];
  const rightColumn = [];

  (cards || []).forEach((item, index) => {
    if (index % 2 === 0) {
      leftColumn.push(item);
    } else {
      rightColumn.push(item);
    }
  });

  return {
    leftColumn,
    rightColumn
  };
}

module.exports = {
  buildFavoriteMap,
  mergeFavoriteIds,
  normalizeTransferPost,
  buildFeedColumns
};
