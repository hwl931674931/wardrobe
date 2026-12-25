"use strict";

const assert = require("node:assert/strict");
const { buildOutfitScoreBadge } = require("../../miniprogram/utils/outfit-badge");

const empty = buildOutfitScoreBadge([{ id: "1", title: "白衬衫", category: "tops" }]);
assert.equal(empty.visible, false);
assert.equal(empty.text, "");

const badge = buildOutfitScoreBadge(
  [
    { id: "1", title: "白衬衫", category: "tops", colors: ["白色"], styles: ["通勤"], tempMin: 15, tempMax: 25 },
    { id: "2", title: "深灰西裤", category: "bottoms", colors: ["深灰"], styles: ["通勤"], tempMin: 12, tempMax: 24 }
  ],
  { scene: "commute", weather: { lowest: "16℃", highest: "24℃" }, sensitivity: "正常" }
);

assert.equal(badge.visible, true);
assert.ok(badge.score >= 50 && badge.score <= 100);
assert.ok(badge.text.includes(`搭配 ${badge.score} 分`));

console.log("test-outfit-badge passed");
