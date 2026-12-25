"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

function loadWeatherCheck(gatewayResponder) {
  const filename = path.resolve(__dirname, "../../cloudfunctions/aiWeatherRecommendationCheck/index.js");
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

test("aiWeatherRecommendationCheck short-circuits without calling gateway when wardrobe is empty or incomplete", async () => {
  const { mod, calls } = loadWeatherCheck(async () => {
    throw new Error("should not call gateway");
  });
  const empty = await mod.main({ clothes: [] });
  assert.equal(empty.hasRecommendation, false);
  assert.equal(calls.length, 0);

  const topOnly = await mod.main({ clothes: [{ id: "1", name: "白衬衫", category: "上衣" }] });
  assert.equal(topOnly.hasRecommendation, false);
  assert.equal(calls.length, 0);
});

test("aiWeatherRecommendationCheck calls aiGateway weather-check when base outfit exists", async () => {
  const { mod, calls } = loadWeatherCheck(async () => ({
    content: JSON.stringify({
      hasRecommendation: true,
      reason: "衣橱内有适合今日气温的上衣与下装",
      matchedItems: ["1", "2"],
      suggestion: "可直接搭配通勤造型"
    }),
    model: "stub-text-model"
  }));
  const res = await mod.main({
    weatherInfo: { city: "上海", weather: "多云", temperature: "18℃" },
    clothes: [
      { id: "1", title: "针织开衫", category: "上衣" },
      { id: "2", title: "直筒牛仔裤", category: "下装" }
    ]
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].data.purpose, "weather-check");
  assert.equal(res.hasRecommendation, true);
});
