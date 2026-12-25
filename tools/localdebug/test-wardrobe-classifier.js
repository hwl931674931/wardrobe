"use strict";

const assert = require("node:assert/strict");
const {
  CATEGORY_KIND_MAP,
  AI_CATEGORY_MAP,
  classifyGarmentCategory
} = require("../../miniprogram/utils/wardrobe-classifier");

assert.equal(CATEGORY_KIND_MAP.tops, "Top");
assert.equal(AI_CATEGORY_MAP["百褶裙"], "bottoms");
assert.equal(AI_CATEGORY_MAP["托特包"], "shoes");

assert.equal(classifyGarmentCategory("连衣裙", "法式茶歇裙"), "dresses");
assert.equal(classifyGarmentCategory("裙子", "百褶半身裙"), "bottoms");
assert.equal(classifyGarmentCategory("上衣", "通勤托特包"), "shoes");
assert.equal(classifyGarmentCategory("外套", "羊毛大衣"), "outers");
assert.equal(classifyGarmentCategory("bottoms", ""), "bottoms");
assert.equal(classifyGarmentCategory("unknown-label", "white tee"), "tops");

console.log("test-wardrobe-classifier passed");
