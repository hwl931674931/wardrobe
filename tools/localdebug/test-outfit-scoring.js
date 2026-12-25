"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { scoreCandidateItem, evaluateOutfitBundle } = require("../../miniprogram/utils/outfit-scoring");

test("scoreCandidateItem blends weather, scene, and season fit", () => {
  const shirt = {
    name: "米白通勤衬衫",
    tempMin: 15,
    tempMax: 24,
    styles: ["通勤"],
    seasons: ["春", "秋"],
    colors: ["米白"]
  };
  const good = scoreCandidateItem(shirt, { weather: { real: "19℃" }, scene: "通勤", season: "春" });
  const poor = scoreCandidateItem(shirt, { weather: { real: "2℃" }, scene: "运动", season: "冬" });
  assert.ok(good > 80);
  assert.ok(poor < 45);
});

test("evaluateOutfitBundle scores a cohesive multi-item outfit", () => {
  const bundle = [
    { name: "米白针织衫", tempMin: 14, tempMax: 22, styles: ["通勤"], colors: ["米白"] },
    { name: "直筒牛仔裤", tempMin: 10, tempMax: 24, styles: ["通勤"], colors: ["蓝色"] }
  ];
  const res = evaluateOutfitBundle(bundle, { weather: { real: "18℃" }, scene: "通勤" });
  assert.ok(res.totalScore >= 80);
  assert.equal(res.scene, "commute");
  assert.equal(evaluateOutfitBundle([]).totalScore, 0);
});
