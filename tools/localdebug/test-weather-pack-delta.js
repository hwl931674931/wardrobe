"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { analyzeTripWeatherDelta } = require("../../miniprogram/utils/weather-pack-delta");

test("analyzeTripWeatherDelta detects sharp temperature drop, rain, and cold night layer", () => {
  const days = [
    { label: "Day 1", highTemp: 22, lowTemp: 14, weatherText: "晴" },
    { label: "Day 2", highTemp: 14, lowTemp: 6, weatherText: "小雨" },
    { label: "Day 3", highTemp: 12, lowTemp: 5, weatherText: "阴转阵雨" }
  ];
  const res = analyzeTripWeatherDelta(days);
  assert.equal(res.minTemp, 5);
  assert.equal(res.maxTemp, 22);
  assert.equal(res.spanC, 17);
  assert.equal(res.rainyDays, 2);
  assert.equal(res.hasSharpDrop, true);
  assert.match(res.summaryText, /洋葱打包/);
  assert.match(res.summaryText, /2 天降水/);
  assert.match(res.summaryText, /8℃ 以下/);
});

test("analyzeTripWeatherDelta parses string weather ranges and handles empty trips", () => {
  const parsed = analyzeTripWeatherDelta([
    { weatherText: "多云 18~23℃" },
    { weatherText: "晴 19~24℃" }
  ]);
  assert.equal(parsed.minTemp, 18);
  assert.equal(parsed.maxTemp, 24);
  assert.equal(parsed.hasSharpDrop, false);

  const empty = analyzeTripWeatherDelta([]);
  assert.equal(empty.dayCount, 0);
  assert.equal(empty.summaryText, "");
});
