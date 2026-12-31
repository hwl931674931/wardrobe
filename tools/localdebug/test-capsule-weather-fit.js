"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { auditSeasonalReadiness } = require("../../miniprogram/utils/capsule-weather-fit");

test("auditSeasonalReadiness flags missing cold-weather layers in winter", () => {
  const summerOnly = [
    { id: "1", title: "白色短袖T恤", season: "夏" },
    { id: "2", title: "浅蓝短裤", season: "夏" },
    { id: "3", title: "亚麻吊带", season: "夏" }
  ];
  const res = auditSeasonalReadiness(summerOnly, 12);
  assert.equal(res.targetZone, "cold");
  assert.ok(res.readinessScore < 50);
  assert.ok(res.gaps.some((g) => g.includes("寒冷")));
});

test("auditSeasonalReadiness scores balanced 4-zone wardrobe highly", () => {
  const balanced = [
    { id: "1", title: "纯棉短袖T恤", season: "夏" },
    { id: "2", title: "亚麻短裤", season: "夏" },
    { id: "3", title: "白色衬衫", season: "春" },
    { id: "4", title: "牛仔裤", season: "秋" },
    { id: "5", title: "卡其风衣", season: "秋" },
    { id: "6", title: "针织开衫", season: "春" },
    { id: "7", title: "长款羽绒服", season: "冬" },
    { id: "8", title: "羊绒大衣", season: "冬" },
    { id: "9", title: "加绒卫衣", season: "冬" },
    { id: "10", title: "毛呢外套", season: "冬" }
  ];
  const res = auditSeasonalReadiness(balanced, 12);
  assert.equal(res.readinessScore, 100);
  assert.equal(res.gaps.length, 0);
  assert.match(res.summaryText, /均衡完备/);
});
