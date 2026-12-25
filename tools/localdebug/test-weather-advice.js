"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  parseTempNumber,
  resolveEffectiveTemp,
  classifyTempBand,
  buildLayerAdvice,
  scoreItemForWeather
} = require("../../miniprogram/utils/weather-advice");

test("resolveEffectiveTemp applies thermal sensitivity offsets", () => {
  assert.equal(parseTempNumber("18℃"), 18);
  assert.equal(parseTempNumber("-4°C"), -4);
  assert.equal(resolveEffectiveTemp({ lowest: "12℃", highest: "20℃" }, "正常"), 16);
  assert.equal(resolveEffectiveTemp({ real: "20℃" }, "偏怕冷"), 17);
  assert.equal(resolveEffectiveTemp({ real: "20℃" }, "偏怕热"), 23);
});

test("buildLayerAdvice classifies bands and adds rain/wind tips", () => {
  assert.equal(classifyTempBand(4), "freezing");
  assert.equal(classifyTempBand(12), "chilly");
  assert.equal(classifyTempBand(19), "mild");
  assert.equal(classifyTempBand(25), "warm");
  assert.equal(classifyTempBand(32), "hot");

  const rainy = buildLayerAdvice({ real: "14℃", weather: "小雨转大风" }, "正常");
  assert.equal(rainy.band, "chilly");
  assert.equal(rainy.isRainy, true);
  assert.equal(rainy.isWindy, true);
  assert.match(rainy.summary, /雨具/);
  assert.match(rainy.summary, /防风/);
});

test("scoreItemForWeather rewards in-range garments and penalizes out-of-range", () => {
  const jacket = { tempMin: 10, tempMax: 18 };
  assert.ok(scoreItemForWeather(jacket, 14) >= 95);
  assert.ok(scoreItemForWeather(jacket, 30) <= 10);
  assert.equal(scoreItemForWeather({}, 20), 50);
});
