"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  mapWmoCodeToLabel,
  parseHttpsEndpoint,
  normalizeOpenMeteoCurrent,
  normalizeOpenMeteoForecast,
  buildOpenMeteoForecastUrl
} = require("../../cloudfunctions/weatherNow/providers/open-meteo");

test("mapWmoCodeToLabel maps standard WMO codes to Chinese labels", () => {
  assert.equal(mapWmoCodeToLabel(0), "晴");
  assert.equal(mapWmoCodeToLabel(61), "小雨");
  assert.equal(mapWmoCodeToLabel(95), "雷阵雨");
  assert.equal(mapWmoCodeToLabel(999), "多云");
});

test("buildOpenMeteoForecastUrl enforces HTTPS base URL and valid coordinates", () => {
  const url = buildOpenMeteoForecastUrl("https://api.example.com/v1/forecast/", 31.23, 121.47, 7);
  assert.match(url, /^https:\/\/api\.example\.com\/v1\/forecast\?/);
  assert.match(url, /latitude=31\.23/);
  assert.match(url, /longitude=121\.47/);
  assert.match(url, /forecast_days=7/);

  assert.throws(() => parseHttpsEndpoint("http://api.example.com/v1/forecast", "OPEN_METEO_BASE_URL"), /WEATHER_INVALID_ENV_OPEN_METEO_BASE_URL/);
  assert.throws(() => buildOpenMeteoForecastUrl("https://api.example.com/v1/forecast", NaN, 121), /WEATHER_INVALID_COORDINATES/);
});

test("normalizeOpenMeteoCurrent and Forecast normalize payload cleanly", () => {
  const sample = {
    current: {
      temperature_2m: 22.6,
      relative_humidity_2m: 64.2,
      weather_code: 2,
      wind_speed_10m: 11.4
    },
    daily: {
      time: ["2026-12-25", "2026-12-26"],
      temperature_2m_min: [16.1, 14.8],
      temperature_2m_max: [24.4, 21.2],
      weather_code: [2, 61]
    }
  };
  const current = normalizeOpenMeteoCurrent(sample, "上海");
  assert.equal(current.city, "上海");
  assert.equal(current.weather, "多云");
  assert.equal(current.real, "23℃");
  assert.equal(current.lowest, "16℃");
  assert.equal(current.highest, "24℃");
  assert.equal(current.humidity, "64%");
  assert.equal(current.provider, "open-meteo");

  const forecast = normalizeOpenMeteoForecast(sample, "上海");
  assert.equal(forecast.list.length, 2);
  assert.equal(forecast.list[1].weather, "小雨");
  assert.equal(forecast.list[1].lowest, "15℃");
  assert.equal(forecast.list[1].highest, "21℃");
});
