"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { buildCpwLeaderboard } = require("../../miniprogram/utils/cpw-leaderboard");

test("buildCpwLeaderboard ranks value champions and sunk-cost break-even alerts", () => {
  const items = [
    { id: "1", title: "纯棉白T", price: 120, wearCount: 20 },
    { id: "2", title: "黑色西装裤", price: 300, wearCount: 15 },
    { id: "3", title: "羊绒大衣", price: 1500, wearCount: 1 },
    { id: "4", title: "已售旧鞋", price: 600, wearCount: 0, sold: true }
  ];
  const res = buildCpwLeaderboard(items, { targetCpw: 30 });
  assert.equal(res.ready, true);
  assert.equal(res.pricedCount, 3);
  assert.equal(res.champions[0].id, "1");
  assert.equal(res.champions[0].cpw, 6);
  assert.equal(res.alerts[0].id, "3");
  assert.equal(res.alerts[0].wearsToBreakEven, 49);
  assert.match(res.summaryText, /省钱冠军「纯棉白T」/);
  assert.match(res.summaryText, /待激活「羊绒大衣」/);
});

test("buildCpwLeaderboard handles unpriced wardrobe safely", () => {
  const res = buildCpwLeaderboard([{ id: "1", title: "无价衬衫" }]);
  assert.equal(res.ready, false);
  assert.equal(res.pricedCount, 0);
});
