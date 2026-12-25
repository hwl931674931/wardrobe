// Pure wardrobe search, filter, sort, and category counter helpers (zero wx dependency).
"use strict";

const { calculateCpw, isIdleGarment } = require("./cpw");

function normalizeSearchToken(value) {
  return String(value || "").trim().toLowerCase();
}

function matchesKeyword(item, keyword) {
  const kw = normalizeSearchToken(keyword);
  if (!kw) return true;
  const fields = [
    item.name,
    item.title,
    item.brand,
    item.category,
    item.subCategory,
    item.material,
    Array.isArray(item.colors) ? item.colors.join(" ") : item.color,
    Array.isArray(item.seasons) ? item.seasons.join(" ") : item.season
  ];
  const haystack = fields.filter(Boolean).join(" ").toLowerCase();
  return kw.split(/\s+/).every((part) => haystack.includes(part));
}

function filterWardrobeItems(items, filters) {
  const f = filters || {};
  const list = Array.isArray(items) ? items : [];
  const category = normalizeSearchToken(f.category);
  const season = normalizeSearchToken(f.season);
  const statusTag = normalizeSearchToken(f.statusTag);
  const nowMs = f.nowMs || Date.now();

  return list.filter((item) => {
    if (!item) return false;
    if (category && category !== "all" && category !== "全部") {
      if (normalizeSearchToken(item.category) !== category) return false;
    }
    if (season && season !== "all") {
      const seasons = Array.isArray(item.seasons) ? item.seasons.map(normalizeSearchToken) : [];
      if (!seasons.includes(season)) return false;
    }
    if (statusTag === "signature" && Number(item.wearCount || 0) < 5) return false;
    if (statusTag === "unworn" && Number(item.wearCount || 0) > 0) return false;
    if (statusTag === "idle" && !isIdleGarment(item, nowMs)) return false;
    if (!matchesKeyword(item, f.keyword)) return false;
    return true;
  });
}

function sortWardrobeItems(items, sortBy) {
  const mode = String(sortBy || "recent").trim();
  const copy = (Array.isArray(items) ? items : []).slice();
  if (mode === "wearCount") {
    return copy.sort((a, b) => Number(b.wearCount || 0) - Number(a.wearCount || 0));
  }
  if (mode === "cpw") {
    return copy.sort((a, b) => {
      const ca = calculateCpw(a.price, a.wearCount);
      const cb = calculateCpw(b.price, b.wearCount);
      const va = ca === null ? Number.MAX_SAFE_INTEGER : ca;
      const vb = cb === null ? Number.MAX_SAFE_INTEGER : cb;
      return va - vb;
    });
  }
  if (mode === "idle") {
    return copy.sort((a, b) => Number(a.lastWornAt || a.createdAt || 0) - Number(b.lastWornAt || b.createdAt || 0));
  }
  return copy.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
}

function countByCategory(items) {
  const counts = { all: 0 };
  (Array.isArray(items) ? items : []).forEach((item) => {
    if (!item) return;
    counts.all += 1;
    const cat = normalizeSearchToken(item.category) || "other";
    counts[cat] = (counts[cat] || 0) + 1;
  });
  return counts;
}

module.exports = {
  matchesKeyword,
  filterWardrobeItems,
  sortWardrobeItems,
  countByCategory
};
