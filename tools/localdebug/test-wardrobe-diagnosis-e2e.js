"use strict";

const assert = require("node:assert/strict");
const { diagnoseWardrobe } = require("../../miniprogram/utils/cpw");
const { buildDistribution, detectWardrobeGaps } = require("../../miniprogram/utils/wardrobe-stats");
const { exportWardrobeJson, exportWardrobeCsv, parseWardrobeJsonBackup } = require("../../miniprogram/utils/wardrobe-export");

const items = [
  { id: "1", title: "白色衬衫", category: "tops", price: 299, wearCount: 12, colors: ["白色"], brand: "COS" },
  { id: "2", title: "藏青西装裤", category: "bottoms", price: 399, wearCount: 8, colors: ["藏青"], brand: "COS" },
  { id: "3", title: "米色风衣", category: "outers", price: 899, wearCount: 0, colors: ["米色"], brand: "Uniqlo" }
];

const diag = diagnoseWardrobe(items);
assert.equal(diag.totalCount, 3);
assert.equal(diag.unwornCount, 1);
assert.ok(diag.bestValue.length >= 1);

const dist = buildDistribution(items, (item) => item.category);
assert.ok(Array.isArray(dist) && dist.length === 3);

const gapReport = detectWardrobeGaps(items);
assert.ok(gapReport && Array.isArray(gapReport.gaps));

const jsonStr = exportWardrobeJson(items);
const restored = parseWardrobeJsonBackup(jsonStr);
assert.equal(restored.items.length, 3);

const csv = exportWardrobeCsv(items);
assert.ok(csv.includes("白色衬衫"));
assert.ok(csv.includes("藏青西装裤"));

console.log("test-wardrobe-diagnosis-e2e passed");
