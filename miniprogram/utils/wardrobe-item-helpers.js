// Pure wardrobe item status, search, and tag-matching helpers extracted from pages/wardrobe.
"use strict";

function isSoldItem(item) {
  return String((item && item.status) || "").trim() === "sold";
}

function isFavoriteItem(itemId, favoriteMap) {
  return Boolean(itemId && favoriteMap && favoriteMap[itemId]);
}

function matchSearchKeyword(item, keyword) {
  const query = String(keyword || "").trim().toLowerCase();
  if (!query) {
    return true;
  }

  const haystack = [
    item && item.title,
    item && item.brand,
    item && item.subCategory,
    item && item.displaySubCategory,
    item && item.material,
    item && item.description,
    ((item && item.colors) || []).join(" "),
    ((item && item.styles) || []).join(" "),
    ((item && item.season) || []).join(" ")
  ]
    .join(" ")
    .toLowerCase();
  return haystack.indexOf(query) >= 0;
}

function matchStatusTag(item, tagId, favoriteMap) {
  if (!tagId) {
    return true;
  }
  if (tagId === "favorite") {
    return isFavoriteItem(item && item.id, favoriteMap);
  }
  if (tagId === "frequent") {
    return (parseInt(item && item.wearCount, 10) || 0) >= 3;
  }
  if (tagId === "idle") {
    return Boolean(item && item.isIdle);
  }
  if (tagId === "unworn") {
    return (parseInt(item && item.wearCount, 10) || 0) === 0;
  }
  return true;
}

module.exports = {
  isSoldItem,
  isFavoriteItem,
  matchSearchKeyword,
  matchStatusTag
};
