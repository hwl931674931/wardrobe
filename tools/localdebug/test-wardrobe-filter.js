"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  matchesKeyword,
  filterWardrobeItems,
  sortWardrobeItems,
  countByCategory
} = require("../../miniprogram/utils/wardrobe-filter");

const sample = [
  { id: "1", name: "米白针织开衫", category: "top", brand: "COS", colors: ["米白"], seasons: ["春", "秋"], price: 300, wearCount: 10, createdAt: 100 },
  { id: "2", name: "直筒牛仔裤", category: "bottom", brand: "Uniqlo", colors: ["蓝色"], seasons: ["春", "秋", "冬"], price: 200, wearCount: 2, createdAt: 300 },
  { id: "3", name: "丝绒小黑裙", category: "dress", brand: "Zara", colors: ["黑色"], seasons: ["冬"], price: 400, wearCount: 0, createdAt: 200 }
];

test("filterWardrobeItems supports category, season, multi-token search, and status tags", () => {
  assert.equal(matchesKeyword(sample[0], "cos 米白"), true);
  assert.equal(matchesKeyword(sample[0], "cos 黑色"), false);

  assert.equal(filterWardrobeItems(sample, { category: "top" }).length, 1);
  assert.equal(filterWardrobeItems(sample, { season: "冬" }).length, 2);
  assert.equal(filterWardrobeItems(sample, { statusTag: "signature" }).length, 1);
  assert.equal(filterWardrobeItems(sample, { statusTag: "unworn" }).length, 1);
  assert.equal(filterWardrobeItems(sample, { keyword: "牛仔" })[0].id, "2");
});

test("sortWardrobeItems and countByCategory order and aggregate accurately", () => {
  assert.deepEqual(sortWardrobeItems(sample, "recent").map((i) => i.id), ["2", "3", "1"]);
  assert.deepEqual(sortWardrobeItems(sample, "wearCount").map((i) => i.id), ["1", "2", "3"]);
  assert.deepEqual(sortWardrobeItems(sample, "cpw").map((i) => i.id), ["1", "2", "3"]);
  assert.deepEqual(countByCategory(sample), { all: 3, top: 1, bottom: 1, dress: 1 });
});
