"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  buildDistribution,
  detectWardrobeGaps,
  summarizeTopColorsAndBrands
} = require("../../miniprogram/utils/wardrobe-stats");

test("detectWardrobeGaps identifies missing categories and seasons", () => {
  const items = [
    { category: "top", seasons: ["春", "夏"], colors: ["白"], brand: "COS" },
    { category: "top", seasons: ["夏"], colors: ["米白"], brand: "COS" },
    { category: "outer", seasons: ["冬"], status: "sold", colors: ["黑"], brand: "Zara" }
  ];
  const report = detectWardrobeGaps(items);
  assert.equal(report.totalActive, 2);
  assert.equal(report.seasonCounts["冬"], 0);
  assert.ok(report.gaps.some((g) => g.includes("下装")));
  assert.ok(report.gaps.some((g) => g.includes("外套")));
  assert.ok(report.gaps.some((g) => g.includes("冬季")));

  const dist = buildDistribution(items, (it) => it.brand);
  assert.equal(dist[0].key, "COS");
  assert.equal(dist[0].count, 2);

  const top = summarizeTopColorsAndBrands(items, 3);
  assert.equal(top.topBrands[0].key, "COS");
  assert.equal(top.topColors.length, 2);
});
