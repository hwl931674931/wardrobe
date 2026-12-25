"use strict";

const assert = require("node:assert/strict");
const {
  padNumber,
  formatDate,
  getTodayString,
  toDate,
  addDays
} = require("../../miniprogram/utils/date-helper");

assert.equal(padNumber(3), "03");
assert.equal(padNumber(12), "12");
assert.equal(formatDate(new Date(2026, 4, 7)), "2026-05-07");
assert.equal(getTodayString(new Date(2026, 11, 25)), "2026-12-25");
assert.equal(addDays("2026-05-30", 3), "2026-06-02");
assert.equal(addDays("2026-03-01", -1), "2026-02-28");
assert.equal(toDate("2026-01-01").getFullYear(), 2026);

console.log("test-date-helper passed");
