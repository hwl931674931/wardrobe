"use strict";

const assert = require("node:assert/strict");
const { getDestinationName, formatDateLabel } = require("../../miniprogram/utils/region-helper");
const { computeTripDays, estimateGarmentQuota, mergePackingItems, calculatePackingProgress } = require("../../miniprogram/utils/travel-packer");
const { enumerateTripDates, alignForecastToTrip } = require("../../miniprogram/utils/travel-weather-map");

const destination = getDestinationName(["江苏省", "苏州市", "昆山市"]);
assert.equal(destination, "昆山市");
assert.equal(formatDateLabel("2026-05-01"), "05.01");

const days = computeTripDays("2026-05-01", "2026-05-04");
assert.equal(days, 4);

const dates = enumerateTripDates("2026-05-01", "2026-05-04");
assert.deepEqual(dates, ["2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04"]);

const aligned = alignForecastToTrip("2026-05-01", "2026-05-04", [
  { date: "2026-05-01", weather: "晴", lowest: "18℃", highest: "26℃" },
  { date: "2026-05-02", weather: "小雨", lowest: "16℃", highest: "22℃" }
]);
assert.equal(aligned.length, 4);
assert.equal(aligned[1].weather, "小雨");
assert.equal(aligned[2].estimated, true);

const quota = estimateGarmentQuota(days, { avgTempC: 20, isRainy: true });
assert.equal(quota.rainGear, 1);
assert.ok(quota.tops >= 2);

const merged = mergePackingItems([{ name: "防晒霜", packed: true }], [{ name: "防晒霜" }, { name: "折叠伞", packed: false }]);
assert.equal(merged.length, 2);
const progress = calculatePackingProgress(merged);
assert.deepEqual(progress, { packed: 1, total: 2, percent: 50 });

console.log("test-travel-e2e passed");
