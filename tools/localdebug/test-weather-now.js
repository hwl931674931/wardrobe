"use strict";

const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const vm = require("node:vm");
const test = require("node:test");

function loadWeatherNow(envOverrides, responseBody) {
  const filename = path.resolve(__dirname, "../../cloudfunctions/weatherNow/index.js");
  const localRequire = createRequire(filename);
  const exportsObj = {};
  const moduleObj = { exports: exportsObj };
  const calls = [];
  const httpsStub = {
    get(url, cb) {
      calls.push(url);
      const req = new EventEmitter();
      req.setTimeout = () => {};
      req.destroy = () => {};
      queueMicrotask(() => {
        const res = new EventEmitter();
        res.setEncoding = () => {};
        cb(res);
        res.emit("data", JSON.stringify(responseBody || {}));
        res.emit("end");
      });
      return req;
    }
  };
  const dbStub = {
    serverDate: () => new Date(),
    createCollection: async () => {},
    collection() {
      return {
        doc() {
          return {
            get: async () => { throw new Error("document does not exist"); },
            set: async () => ({ stats: { updated: 1 } })
          };
        }
      };
    }
  };
  const cloud = {
    DYNAMIC_CURRENT_ENV: "stub-env",
    init() {},
    database: () => dbStub,
    getWXContext: () => ({ OPENID: "u1", CLIENTIP: "127.0.0.1" })
  };
  vm.runInNewContext(
    fs.readFileSync(filename, "utf8"),
    {
      exports: exportsObj,
      module: moduleObj,
      URLSearchParams,
      process: { env: Object.assign({}, envOverrides) },
      console: { log() {}, warn() {}, error() {} },
      require(name) {
        if (name === "https") return httpsStub;
        if (name === "wx-server-sdk") return cloud;
        return localRequire(name);
      }
    },
    { filename }
  );
  return { mod: moduleObj.exports, calls };
}

test("weatherNow rejects missing API_KEY and WEATHER_API_URL in default provider mode", async () => {
  const noKey = loadWeatherNow({});
  await assert.rejects(() => noKey.mod.main({ city: "上海" }), /WEATHER_API_KEY_MISSING/);

  const noUrl = loadWeatherNow({ API_KEY: "stub-key" });
  await assert.rejects(() => noUrl.mod.main({ city: "上海" }), /WEATHER_API_URL_MISSING/);
});

test("weatherNow serves keyless Open-Meteo current weather without API_KEY", async () => {
  const { mod, calls } = loadWeatherNow(
    {
      WEATHER_PROVIDER: "open-meteo",
      OPEN_METEO_BASE_URL: "https://api.example.com/v1/forecast"
    },
    {
      current: { temperature_2m: 20.4, relative_humidity_2m: 58, weather_code: 0, wind_speed_10m: 9 },
      daily: { time: ["2026-12-25"], temperature_2m_min: [15], temperature_2m_max: [23], weather_code: [0] }
    }
  );
  const res = await mod.main({ city: "上海", latitude: 31.23, longitude: 121.47 });
  assert.equal(res.city, "上海");
  assert.equal(res.weather, "晴");
  assert.equal(res.real, "20℃");
  assert.equal(res.provider, "open-meteo");
  assert.equal(calls.length, 1);
});
