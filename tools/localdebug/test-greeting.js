"use strict";

const assert = require("node:assert/strict");
const { getGreetingMeta } = require("../../miniprogram/utils/greeting");

const samples = [
  [2, "夜深了，", "☾"],
  [7, "早安，", "☀"],
  [10, "上午好，", "☀"],
  [12, "午安，", "✦"],
  [15, "下午好，", "✦"],
  [18, "傍晚好，", "☀"],
  [21, "晚上好，", "☾"],
  [23, "晚安，", "☾"]
];

samples.forEach(([hour, expectedLabel, expectedIcon]) => {
  const meta = getGreetingMeta(hour);
  assert.equal(meta.greetingLabel, expectedLabel, `hour=${hour}`);
  assert.equal(meta.greetingIcon, expectedIcon, `hour=${hour}`);
  assert.ok(meta.greetingMoment.length > 0);
  assert.ok(meta.greetingHint.length > 0);
});

const live = getGreetingMeta();
assert.ok(typeof live.greetingLabel === "string" && live.greetingLabel.length > 0);

console.log("test-greeting passed");
