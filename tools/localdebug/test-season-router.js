"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  resolveSeasonFromMonth,
  isItemSuitableForSeason
} = require("../../miniprogram/utils/season-router");

test("resolveSeasonFromMonth supports northern and southern hemispheres", () => {
  assert.equal(resolveSeasonFromMonth(4, "north"), "春");
  assert.equal(resolveSeasonFromMonth(7, "north"), "夏");
  assert.equal(resolveSeasonFromMonth(10, "north"), "秋");
  assert.equal(resolveSeasonFromMonth(12, "north"), "冬");
  assert.equal(resolveSeasonFromMonth(12, "south"), "夏");
});

test("isItemSuitableForSeason handles exact, all-season, and adjacent fallback", () => {
  const trench = { seasons: ["春"] };
  assert.equal(isItemSuitableForSeason(trench, "春", false), true);
  assert.equal(isItemSuitableForSeason(trench, "秋", false), false);
  assert.equal(isItemSuitableForSeason(trench, "秋", true), true);
  assert.equal(isItemSuitableForSeason({ seasons: ["四季"] }, "冬", false), true);
});
