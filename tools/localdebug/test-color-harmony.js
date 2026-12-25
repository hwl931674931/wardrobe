"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  classifyColorFamily,
  scoreOutfitColorHarmony
} = require("../../miniprogram/utils/color-harmony");

test("classifyColorFamily maps Chinese garment colors accurately", () => {
  assert.equal(classifyColorFamily("米白色"), "neutral");
  assert.equal(classifyColorFamily("燕麦棕"), "neutral");
  assert.equal(classifyColorFamily("焦糖红"), "warm");
  assert.equal(classifyColorFamily("薄荷绿"), "cool");
});

test("scoreOutfitColorHarmony rewards cohesive palettes and warns on color clutter", () => {
  const neutral = scoreOutfitColorHarmony(["米白", "燕麦棕", "黑色"]);
  assert.ok(neutral.score >= 90);

  const singleAccent = scoreOutfitColorHarmony(["米白", "薄荷绿", "黑色"]);
  assert.ok(singleAccent.score >= 88);

  const cluttered = scoreOutfitColorHarmony(["红", "黄", "蓝", "绿", "紫"]);
  assert.ok(cluttered.score < 70);
});
