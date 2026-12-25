"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

function loadTravelPacking(gatewayResponder) {
  const filename = path.resolve(__dirname, "../../cloudfunctions/aiTravelPackingList/index.js");
  const exportsObj = {};
  const moduleObj = { exports: exportsObj };
  const calls = [];
  const cloud = {
    DYNAMIC_CURRENT_ENV: "stub-env",
    init() {},
    async callFunction(args) {
      calls.push(args);
      return { result: await gatewayResponder(args) };
    }
  };
  vm.runInNewContext(
    fs.readFileSync(filename, "utf8"),
    {
      exports: exportsObj,
      module: moduleObj,
      process: { env: {} },
      console: { log() {}, warn() {}, error() {} },
      require(name) {
        if (name === "wx-server-sdk") return cloud;
        return require(name);
      }
    },
    { filename }
  );
  return { mod: moduleObj.exports, calls };
}

test("aiTravelPackingList parses normalized Chinese packing items from gateway JSON", async () => {
  const { mod, calls } = loadTravelPacking(async () => ({
    content: JSON.stringify({
      packingItems: [
        { label: "折叠晴雨伞", reason: "三亚午后偶有阵雨" },
        { label: "防晒霜", reason: "紫外线较强" }
      ],
      summary: "海岛出行以轻便防晒和雨具为主。"
    }),
    model: "stub-text-model"
  }));
  const res = await mod.main({
    currentCity: "上海",
    destinationCity: "三亚",
    startDate: "2026-05-01",
    endDate: "2026-05-05"
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].data.purpose, "travel-packing");
  assert.equal(res.packingItems.length, 2);
  assert.equal(res.packingItems[0].label, "折叠晴雨伞");
  assert.match(res.summary, /防晒/);
});

test("aiTravelPackingList returns structured error object when gateway fails", async () => {
  const { mod } = loadTravelPacking(async () => ({ error: "AI_GATEWAY_TIMEOUT" }));
  const res = await mod.main({ destinationCity: "三亚" });
  assert.ok(res.error);
  assert.match(res.error, /AI_GATEWAY_TIMEOUT/);
});
