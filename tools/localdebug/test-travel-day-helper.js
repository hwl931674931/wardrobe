"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  buildTripDateRange,
  summarizePackingProgress,
  collectUniqueTripOutfitIds
} = require("../../miniprogram/utils/travel-day-helper");

test("buildTripDateRange generates consecutive UTC dates across month rollovers", () => {
  const range = buildTripDateRange("2026-12-30", 4);
  assert.equal(range.length, 4);
  assert.equal(range[0].date, "2026-12-30");
  assert.equal(range[1].date, "2026-12-31");
  assert.equal(range[2].date, "2027-01-01");
  assert.equal(range[3].shortDate, "01/02");
  assert.deepEqual(buildTripDateRange("invalid", 3), []);
});

test("buildTripDateRange rejects impossible start dates but preserves leap days", () => {
  for (const date of ["2025-02-29", "2026-04-31", "2026-00-01", "2026-13-01", "2026-01-00"]) {
    assert.deepEqual(buildTripDateRange(date, 2), [], date);
  }
  assert.deepEqual(buildTripDateRange("2024-02-29", 2).map((day) => day.date), ["2024-02-29", "2024-03-01"]);
});

test("summarizePackingProgress and collectUniqueTripOutfitIds aggregate packing state", () => {
  const prog = summarizePackingProgress(
    [{ id: "p1", label: "护照" }, { id: "p2", label: "充电宝" }, { id: "p3", label: "折叠伞" }],
    { p1: true, p3: true }
  );
  assert.equal(prog.total, 3);
  assert.equal(prog.done, 2);
  assert.equal(prog.remaining, 1);
  assert.equal(prog.percent, 67);
  assert.deepEqual(prog.remainingLabels, ["充电宝"]);

  const unique = collectUniqueTripOutfitIds([
    { outfitItemIds: ["a", "b"] },
    { outfitItemIds: ["b", "c", ""] }
  ]);
  assert.deepEqual(unique, ["a", "b", "c"]);
});
