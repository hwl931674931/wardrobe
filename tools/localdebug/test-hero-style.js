"use strict";

const assert = require("node:assert/strict");
const {
  getHeroSlotZIndex,
  buildHeroSlotStyle,
  buildHeroBadgeStyle
} = require("../../miniprogram/utils/hero-style");

assert.equal(getHeroSlotZIndex(true, false), 6);
assert.equal(getHeroSlotZIndex(false, true), 5);
assert.equal(getHeroSlotZIndex(false, false), 2);

const slotStyle = buildHeroSlotStyle({ x: 12, y: -8 }, true, "left: 10rpx", false, 1.2);
assert.ok(slotStyle.includes("left: 10rpx"));
assert.ok(slotStyle.includes("translate3d(12px, -8px, 0) scale(1.2)"));
assert.ok(slotStyle.includes("z-index: 6"));

const badgeStyle = buildHeroBadgeStyle({ x: 4, y: 6 }, false, "right: 8rpx", true);
assert.ok(badgeStyle.includes("right: 8rpx"));
assert.ok(badgeStyle.includes("translate3d(4px, 6px, 0)"));
assert.ok(badgeStyle.includes("z-index: 6"));

console.log("test-hero-style passed");
