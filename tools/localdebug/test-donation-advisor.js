"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { classifyDeclutterItem, buildDeclutterPlan } = require("../../miniprogram/utils/donation-advisor");

test("classifyDeclutterItem triages expensive unworn to resale, neutral to restyle, and warm basics to donate", () => {
  const resale = classifyDeclutterItem({ title: "羊绒大衣", price: 1200, wearCount: 0 });
  assert.equal(resale.action, "resale");
  assert.ok(resale.estimatedRecoveryYuan >= 600);

  const restyle = classifyDeclutterItem({ title: "米白基础衬衫", color: "米白", price: 150, wearCount: 0 });
  assert.equal(restyle.action, "restyle");

  const donate = classifyDeclutterItem({ title: "亮橙色保暖羽绒马甲", color: "橙色", price: 180, wearCount: 1 });
  assert.equal(donate.action, "donate");
});

test("buildDeclutterPlan summarizes counts, estimated recovery, and ignores favorites/sold", () => {
  const plan = buildDeclutterPlan([
    { id: "1", title: "设计师风衣", brand: "COS", price: 900, wearCount: 0 },
    { id: "2", title: "荧光绿卫衣", color: "绿", price: 120, wearCount: 1 },
    { id: "3", title: "黑色百搭T恤", color: "黑", price: 89, wearCount: 0 },
    { id: "4", title: "最爱白衬衫", price: 500, wearCount: 0, favorite: true },
    { id: "5", title: "已售旧包", price: 800, wearCount: 0, sold: true }
  ]);
  assert.equal(plan.candidateCount, 3);
  assert.equal(plan.resaleCount, 1);
  assert.equal(plan.donateCount, 1);
  assert.equal(plan.restyleCount, 1);
  assert.ok(plan.estimatedRecoveryYuan > 400);
  assert.match(plan.summaryText, /二手回血 1 件/);
});
