"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  normalizeScene,
  scoreItemForScene,
  composeFallbackOutfit
} = require("../../miniprogram/utils/scene-matcher");

test("normalizeScene maps Chinese and English labels cleanly", () => {
  assert.equal(normalizeScene("通勤"), "commute");
  assert.equal(normalizeScene("轻松"), "casual");
  assert.equal(normalizeScene("精致"), "refined");
  assert.equal(normalizeScene("运动"), "sport");
  assert.equal(normalizeScene("unknown"), "commute");
});

test("composeFallbackOutfit selects complete outfit matching requested scene", () => {
  const items = [
    { id: "1", name: "法式白衬衫", category: "top", styles: ["通勤"], status: "active" },
    { id: "2", name: "直筒西装裤", category: "bottom", styles: ["通勤"], status: "active" },
    { id: "3", name: "薄荷西装外套", category: "outer", styles: ["通勤"], status: "active" },
    { id: "4", name: "已售毛衣", category: "top", status: "sold" }
  ];
  assert.ok(scoreItemForScene(items[0], "commute") > scoreItemForScene(items[0], "sport"));
  const outfit = composeFallbackOutfit(items, "commute");
  assert.equal(outfit.complete, true);
  assert.equal(outfit.scene, "commute");
  assert.equal(outfit.items.length, 3);
  assert.ok(outfit.items.every((it) => it.status !== "sold"));
});
