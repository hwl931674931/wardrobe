"use strict";

const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

function loadReverseGeocode(envOverrides, responseBody) {
  const filename = path.resolve(__dirname, "../../cloudfunctions/reverseGeocode/index.js");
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
  const cloud = {
    DYNAMIC_CURRENT_ENV: "stub-env",
    init() {}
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
        return require(name);
      }
    },
    { filename }
  );
  return { mod: moduleObj.exports, calls };
}

test("reverseGeocode rejects missing API_KEY, missing GEOCODE_API_URL, and bad coordinates", async () => {
  const noKey = loadReverseGeocode({});
  const r1 = await noKey.mod.main({ latitude: 31.23, longitude: 121.47 });
  assert.match(r1.error || "", /REVERSE_GEOCODE_API_KEY_MISSING/);

  const noUrl = loadReverseGeocode({ API_KEY: "stub-key" });
  const r2 = await noUrl.mod.main({ latitude: 31.23, longitude: 121.47 });
  assert.match(r2.error || "", /REVERSE_GEOCODE_API_URL_MISSING/);

  const badCoord = loadReverseGeocode({ API_KEY: "stub-key", GEOCODE_API_URL: "https://api.example.com/geo" });
  const r3 = await badCoord.mod.main({ latitude: "bad", longitude: 121.47 });
  assert.match(r3.error || "", /REVERSE_GEOCODE_INVALID_COORDINATES/);
});

test("reverseGeocode normalizes direct-controlled municipalities cleanly", async () => {
  const { mod, calls } = loadReverseGeocode(
    { API_KEY: "stub-key", GEOCODE_API_URL: "https://api.example.com/geo" },
    { code: 200, result: { province: "上海市", city: "上海市", district: "静安区" } }
  );
  const res = await mod.main({ latitude: 31.23, longitude: 121.47 });
  assert.equal(res.error, undefined);
  assert.equal(res.city, "上海市");
  assert.equal(res.weatherCity, "上海");
  assert.equal(calls.length, 1);
  assert.match(calls[0], /^https:\/\/api\.example\.com\/geo\?/);
});
