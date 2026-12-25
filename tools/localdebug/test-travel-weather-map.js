"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { enumerateTripDates, alignForecastToTrip } = require("../../miniprogram/utils/travel-weather-map");

test("enumerateTripDates and alignForecastToTrip align known and estimated days", () => {
  assert.deepEqual(enumerateTripDates("2026-05-01", "2026-05-03"), ["2026-05-01", "2026-05-02", "2026-05-03"]);
  assert.deepEqual(enumerateTripDates("2026-05-05", "2026-05-01"), []);

  const aligned = alignForecastToTrip("2026-05-01", "2026-05-03", [
    { date: "2026-05-01", weather: "晴", lowest: "24℃", highest: "30℃" },
    { date: "2026-05-02", weather: "多云", lowest: "25℃", highest: "31℃" }
  ]);
  assert.equal(aligned.length, 3);
  assert.equal(aligned[0].estimated, false);
  assert.equal(aligned[0].weather, "晴");
  assert.equal(aligned[2].estimated, true);
  assert.equal(aligned[2].weather, "多云");
});
