// Pure wardrobe distribution, season coverage gap detector, and brand/color frequency analytics.
"use strict";

function buildDistribution(items, extractor) {
  const counts = {};
  let total = 0;
  (Array.isArray(items) ? items : []).forEach((item) => {
    if (!item || item.status === "sold" || item.status === "archived") return;
    const keys = extractor(item);
    const list = Array.isArray(keys) ? keys : [keys];
    list.forEach((raw) => {
      const k = String(raw || "").trim();
      if (!k) return;
      counts[k] = (counts[k] || 0) + 1;
      total += 1;
    });
  });

  return Object.keys(counts)
    .map((key) => ({
      key,
      count: counts[key],
      ratio: total > 0 ? Number((counts[key] / total).toFixed(3)) : 0
    }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

function detectWardrobeGaps(items) {
  const active = (Array.isArray(items) ? items : []).filter(
    (it) => it && it.status !== "sold" && it.status !== "archived"
  );
  const cats = {};
  const seasons = { 春: 0, 夏: 0, 秋: 0, 冬: 0 };

  active.forEach((it) => {
    const cat = String(it.category || "other").trim().toLowerCase();
    cats[cat] = (cats[cat] || 0) + 1;
    const itemSeasons = Array.isArray(it.seasons) ? it.seasons : [];
    itemSeasons.forEach((s) => {
      if (Object.prototype.hasOwnProperty.call(seasons, s)) seasons[s] += 1;
    });
  });

  const gaps = [];
  if (!cats.top && !cats["上衣"]) gaps.push("缺少基础百搭上衣");
  if (!cats.bottom && !cats["下装"] && !cats.dress && !cats["裙装"]) gaps.push("缺少下装或连衣裙单品");
  if (!cats.outer && !cats["外套"]) gaps.push("缺少过渡季或冬季外套");
  Object.keys(seasons).forEach((s) => {
    if (seasons[s] === 0) gaps.push(`${s}季衣物储备不足`);
  });

  return {
    totalActive: active.length,
    seasonCounts: seasons,
    gaps
  };
}

function summarizeTopColorsAndBrands(items, limit) {
  const max = Math.max(1, Number(limit) || 5);
  return {
    topColors: buildDistribution(items, (it) => (Array.isArray(it.colors) ? it.colors : it.color)).slice(0, max),
    topBrands: buildDistribution(items, (it) => it.brand).slice(0, max)
  };
}

module.exports = {
  buildDistribution,
  detectWardrobeGaps,
  summarizeTopColorsAndBrands
};
