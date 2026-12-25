// Pure meteorological season resolver and cross-season garment compatibility helper.
"use strict";

function resolveSeasonFromMonth(month, hemisphere) {
  const m = Number(month);
  if (!Number.isInteger(m) || m < 1 || m > 12) return "春";
  const isSouth = String(hemisphere || "north").trim().toLowerCase() === "south";
  const shifted = isSouth ? ((m + 5) % 12) + 1 : m;
  if (shifted >= 3 && shifted <= 5) return "春";
  if (shifted >= 6 && shifted <= 8) return "夏";
  if (shifted >= 9 && shifted <= 11) return "秋";
  return "冬";
}

const ADJACENT_SEASONS = {
  春: ["秋"],
  夏: ["春"],
  秋: ["春"],
  冬: ["秋"]
};

function isItemSuitableForSeason(item, targetSeason, allowAdjacent) {
  const target = String(targetSeason || "").trim();
  const seasons = Array.isArray(item && item.seasons)
    ? item.seasons.map((s) => String(s || "").trim()).filter(Boolean)
    : [];
  if (!seasons.length) return true;
  if (seasons.includes(target) || seasons.includes("四季")) return true;
  if (allowAdjacent) {
    const neighbors = ADJACENT_SEASONS[target] || [];
    return seasons.some((s) => neighbors.includes(s));
  }
  return false;
}

module.exports = {
  ADJACENT_SEASONS,
  resolveSeasonFromMonth,
  isItemSuitableForSeason
};
