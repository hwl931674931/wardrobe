"use strict";

const assert = require("node:assert/strict");
const {
  getWeatherIconType,
  getWeatherIconSvg,
  formatWeatherTemperature
} = require("../../miniprogram/utils/weather-icons");

assert.equal(getWeatherIconType("晴"), "sunny");
assert.equal(getWeatherIconType("多云转阴"), "cloud");
assert.equal(getWeatherIconType("中雨"), "rain");
assert.equal(getWeatherIconType("雷阵雨"), "thunder");
assert.equal(getWeatherIconType("小雪"), "snow");
assert.equal(getWeatherIconType("大风"), "wind");
assert.equal(getWeatherIconType("雾霾"), "fog");
assert.equal(getWeatherIconType("天气加载中"), "loading");
assert.equal(getWeatherIconType(""), "cloud");

assert.ok(getWeatherIconSvg("晴").startsWith("data:image/svg+xml;utf8,"));
assert.equal(formatWeatherTemperature({ lowest: "14℃", highest: "22℃" }), "14℃ ~ 22℃");
assert.equal(formatWeatherTemperature({ lowest: "--", highest: "25℃" }), "25℃");
assert.equal(formatWeatherTemperature({}), "-- ~ --");

console.log("test-weather-icons passed");
