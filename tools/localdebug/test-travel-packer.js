"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  computeTripDays,
  estimateGarmentQuota,
  mergePackingItems,
  calculatePackingProgress
} = require("../../miniprogram/utils/travel-packer");

test("computeTripDays calculates inclusive multi-day durations", () => {
  assert.equal(computeTripDays("2026-05-01", "2026-05-05"), 5);
  assert.equal(computeTripDays("2026-05-01", "2026-05-01"), 1);
  assert.equal(computeTripDays("2026-05-05", "2026-05-01"), 1);
});

test("estimateGarmentQuota adjusts for cold, rain, and laundry access", () => {
  const coldRainy = estimateGarmentQuota(5, { avgTempC: 10, isRainy: true });
  assert.equal(coldRainy.days, 5);
  assert.equal(coldRainy.outerwear, 2);
  assert.equal(coldRainy.rainGear, 1);
  assert.equal(coldRainy.shoes, 2);

  const longLaundry = estimateGarmentQuota(10, { avgTempC: 24, hasLaundry: true });
  assert.ok(longLaundry.tops < 10);
  assert.equal(longLaundry.rainGear, 0);
});

test("mergePackingItems deduplicates case-insensitively and tracks progress", () => {
  const merged = mergePackingItems(
    [{ name: "护肤品分装瓶", packed: true }, { name: "充电宝", packed: false }],
    ["  护肤品分装瓶 ", "防晒霜", { name: "晴雨伞", packed: true }]
  );
  assert.equal(merged.length, 4);
  const progress = calculatePackingProgress(merged);
  assert.deepEqual(progress, { packed: 2, total: 4, percent: 50 });
});
