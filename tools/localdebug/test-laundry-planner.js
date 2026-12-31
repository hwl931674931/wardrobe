"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { classifyWashGroup, buildLaundryPlan } = require("../../miniprogram/utils/laundry-planner");

test("classifyWashGroup separates dry-clean, delicate, dark, and light items", () => {
  assert.equal(classifyWashGroup({ title: "驼色毛呢大衣", material: "羊毛呢" }).key, "dry_clean");
  assert.equal(classifyWashGroup({ title: "米白真丝衬衫", material: "桑蚕丝" }).key, "delicate_hand");
  assert.equal(classifyWashGroup({ title: "深蓝牛仔裤", color: "深蓝" }).key, "dark_machine");
  assert.equal(classifyWashGroup({ title: "白色纯棉T恤", color: "白色" }).key, "light_machine");
});

test("buildLaundryPlan groups washing items and flags dye/delicate mix risks", () => {
  const plan = buildLaundryPlan([
    { id: "1", title: "白色纯棉T恤", color: "白色", laundryStatus: "washing" },
    { id: "2", title: "黑色牛仔裤", color: "黑色", laundryStatus: "washing" },
    { id: "3", title: "香槟真丝衬衫", material: "真丝", wearsSinceWash: 3 },
    { id: "4", title: "干净白衬衫", color: "白色", wearsSinceWash: 0 }
  ]);
  assert.equal(plan.totalNeedWash, 3);
  assert.equal(plan.batchCount, 3);
  assert.equal(plan.hasDyeRisk, true);
  assert.match(plan.warningText, /串色/);
  assert.match(plan.warningText, /娇贵面料/);
  assert.match(plan.summaryText, /拆为 3 批/);
});

test("buildLaundryPlan handles empty basket cleanly", () => {
  const empty = buildLaundryPlan([{ id: "1", title: "干净卫衣", wearsSinceWash: 0 }]);
  assert.equal(empty.totalNeedWash, 0);
  assert.equal(empty.batchCount, 0);
  assert.equal(empty.warningText, "");
});
