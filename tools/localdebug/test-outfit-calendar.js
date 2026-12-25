"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  buildMonthCalendar,
  calculateWearStreak,
  summarizeMonthlyOutfits
} = require("../../miniprogram/utils/outfit-calendar");

test("buildMonthCalendar builds full month grid with outfit counts", () => {
  const records = [
    { date: "2026-12-01" },
    { date: "2026-12-01" },
    { date: "2026-12-25" }
  ];
  const cal = buildMonthCalendar(2026, 12, records);
  assert.equal(cal.daysInMonth, 31);
  assert.equal(cal.days[0].count, 2);
  assert.equal(cal.days[0].hasOutfit, true);
  assert.equal(cal.days[1].count, 0);
  assert.equal(cal.days[24].count, 1);
  assert.throws(() => buildMonthCalendar(2026, 13, []), /INVALID_CALENDAR_MONTH/);
});

test("calculateWearStreak and summarizeMonthlyOutfits compute streak and coverage", () => {
  const records = [
    { date: "2026-12-22" },
    { date: "2026-12-23" },
    { date: "2026-12-24" },
    { date: "2026-12-25" },
    { date: "2026-12-25" }
  ];
  assert.equal(calculateWearStreak(records, "2026-12-25"), 4);
  assert.equal(calculateWearStreak(records, "2026-12-26"), 0);

  const summary = summarizeMonthlyOutfits(2026, 12, records);
  assert.equal(summary.loggedDays, 4);
  assert.equal(summary.totalOutfits, 5);
  assert.equal(summary.coverageRate, Number((4 / 31).toFixed(3)));
});
