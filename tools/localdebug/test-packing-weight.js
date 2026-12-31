"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { estimateItemGrams, estimateLuggageWeight } = require("../../miniprogram/utils/packing-weight");

test("estimateItemGrams estimates realistic weights across garment categories", () => {
  assert.ok(estimateItemGrams({ title: "长款毛呢大衣" }) >= 1000);
  assert.ok(estimateItemGrams({ title: "纯棉白T恤" }) <= 250);
  assert.equal(estimateItemGrams({ title: "自定义", weightGrams: 430 }), 430);
});

test("estimateLuggageWeight detects carry-on overweight and ranks heaviest items", () => {
  const heavyItems = [
    { id: "1", title: "长款毛呢大衣" },
    { id: "2", title: "黑色马丁短靴" },
    { id: "3", title: "加厚羽绒服" },
    { id: "4", title: "深蓝牛仔裤" },
    { id: "5", title: "灰色牛仔裤" },
    { id: "6", title: "白色运动鞋" }
  ];
  const res = estimateLuggageWeight(heavyItems, { bagTareKg: 2.8, limitKg: 7 });
  assert.equal(res.overweight, true);
  assert.ok(res.totalKg > 7);
  assert.equal(res.heaviestItems[0].id, "1");
  assert.match(res.summaryText, /超出 7kg 登机限额/);
});

test("estimateLuggageWeight computes remaining allowance cleanly when under limit", () => {
  const light = [
    { id: "1", title: "白色纯棉T恤" },
    { id: "2", title: "浅蓝衬衫" },
    { id: "3", title: "卡其直筒裤" }
  ];
  const res = estimateLuggageWeight(light, { bagTareKg: 2.5, limitKg: 10 });
  assert.equal(res.overweight, false);
  assert.ok(res.remainingKg > 6);
  assert.match(res.summaryText, /还余/);
});
