"use strict";

const assert = require("node:assert/strict");
const { resolveSeasonFromMonth, isItemSuitableForSeason } = require("../../miniprogram/utils/season-router");
const { scoreOutfitColorHarmony } = require("../../miniprogram/utils/color-harmony");
const { composeFallbackOutfit } = require("../../miniprogram/utils/scene-matcher");
const { evaluateOutfitBundle } = require("../../miniprogram/utils/outfit-scoring");

const season = resolveSeasonFromMonth(4);
assert.equal(season, "春");

const wardrobe = [
  { id: "t1", title: "白衬衫", category: "tops", colors: ["白色"], seasons: ["春", "秋"], styles: ["通勤"], tempMin: 15, tempMax: 25, wearCount: 3 },
  { id: "b1", title: "深灰西裤", category: "bottoms", colors: ["深灰"], seasons: ["春", "秋"], styles: ["通勤"], tempMin: 12, tempMax: 24, wearCount: 4 },
  { id: "s1", title: "黑色乐福鞋", category: "shoes", colors: ["黑色"], seasons: ["春", "秋"], styles: ["通勤"], tempMin: 10, tempMax: 28, wearCount: 6 }
];

assert.equal(isItemSuitableForSeason(wardrobe[0], season), true);

const fallback = composeFallbackOutfit(wardrobe, "commute");
assert.ok(fallback && (Array.isArray(fallback) ? fallback.length >= 2 : Object.keys(fallback).length >= 1));

const harmony = scoreOutfitColorHarmony(wardrobe);
assert.ok(harmony && typeof harmony.score === "number" && harmony.score >= 50);

const evalRes = evaluateOutfitBundle(wardrobe, { effectiveTemp: 20, scene: "commute" });
assert.ok(evalRes && typeof evalRes.totalScore === "number" && evalRes.totalScore > 0);

console.log("test-outfit-pipeline-e2e passed");
