"use strict";

const assert = require("node:assert/strict");
const { mapWmoCodeToLabel, parseHttpsEndpoint } = require("../../cloudfunctions/weatherNow/providers/open-meteo");

assert.equal(mapWmoCodeToLabel(0), "晴");
assert.equal(mapWmoCodeToLabel(2), "多云");
assert.equal(mapWmoCodeToLabel(3), "阴");
assert.equal(mapWmoCodeToLabel(45), "雾");
assert.equal(mapWmoCodeToLabel(61), "小雨");
assert.equal(mapWmoCodeToLabel(65), "大雨");
assert.equal(mapWmoCodeToLabel(73), "中雪");
assert.equal(mapWmoCodeToLabel(95), "雷阵雨");
assert.equal(typeof mapWmoCodeToLabel(999), "string");

assert.equal(parseHttpsEndpoint("https://api.example.com/v1/forecast/", "OPEN_METEO_BASE_URL"), "https://api.example.com/v1/forecast");
assert.throws(() => parseHttpsEndpoint("http://api.example.com/v1", "OPEN_METEO_BASE_URL"), /WEATHER_INVALID_ENV_OPEN_METEO_BASE_URL/);

console.log("test-open-meteo-edge passed");
