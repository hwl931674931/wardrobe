"use strict";

const assert = require("node:assert/strict");
const { buildMonthCalendar, calculateWearStreak, summarizeMonthlyOutfits } = require("../../miniprogram/utils/outfit-calendar");
const { calculateBmi, classifySilhouetteHint, calculateCapacityGauge } = require("../../miniprogram/utils/profile-metrics");

const records = [
  { date: "2026-05-01", sceneId: "commute" },
  { date: "2026-05-02", sceneId: "commute" },
  { date: "2026-05-03", sceneId: "date" }
];

const cal = buildMonthCalendar(2026, 5, records);
assert.equal(cal.daysInMonth, 31);
assert.equal(cal.days.length, 31);

const streak = calculateWearStreak(records, "2026-05-03");
assert.equal(streak, 3);

const monthly = summarizeMonthlyOutfits(2026, 5, records);
assert.equal(monthly.totalOutfits, 3);
assert.equal(monthly.loggedDays, 3);

const bmi = calculateBmi(168, 56);
assert.ok(bmi > 19 && bmi < 21);
assert.ok(typeof classifySilhouetteHint(bmi) === "string");

const gauge = calculateCapacityGauge(45, 100);
assert.equal(gauge.percent, 45);

console.log("test-profile-analytics-e2e passed");
