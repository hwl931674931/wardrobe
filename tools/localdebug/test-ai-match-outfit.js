"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

function loadMatchOutfit(gatewayReply) {
  const filename = path.resolve(__dirname, "../../cloudfunctions/aiMatchOutfit/index.js");
  const exportsObj = {};
  const moduleObj = { exports: exportsObj };
  const calls = [];
  const cloud = {
    DYNAMIC_CURRENT_ENV: "stub-env",
    init() {},
    async callFunction(args) {
      calls.push(args);
      return { result: typeof gatewayReply === "function" ? await gatewayReply(args) : gatewayReply };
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

test("aiMatchOutfit returns structured error when clothes or body profile are missing", async () => {
  const { mod, calls } = loadMatchOutfit({});
  const r1 = await mod.main({ clothes: [], higher: 165, weight: 52 });
  assert.match(r1.error || "", /AI_MATCH_OUTFIT_NO_CLOTHES/);
  const r2 = await mod.main({
    clothes: [{ id: "top_1", title: "白衬衫", description: "基础白衬衫", category: "上衣" }]
  });
  assert.match(r2.error || "", /AI_MATCH_OUTFIT_INVALID_BODY_PROFILE/);
  assert.equal(calls.length, 0);
});

test("aiMatchOutfit routes outfit-match prompt through aiGateway and parses recommendations", async () => {
  const { mod, calls } = loadMatchOutfit({
    content: JSON.stringify({
      recommendations: [
        {
          title: "温柔通勤针织搭",
          items: ["米白针织开衫", "深灰直筒西装裤"],
          reason: "米白开衫搭配深灰直筒裤，适合 18℃ 多云通勤。"
        }
      ]
    }),
    model: "stub-text-model"
  });
  const res = await mod.main({
    scene: "通勤",
    higher: 165,
    weight: 52,
    temp: 18,
    weather: "多云",
    gender: "female",
    clothes: [
      { id: "top_1", title: "米白针织开衫", description: "米白色柔软羊毛针织开衫", category: "上衣", season: ["春", "秋"] },
      { id: "bot_1", title: "深灰直筒西装裤", description: "深灰色高腰垂感西装裤", category: "下装", season: ["春", "秋"] }
    ]
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].data.purpose, "outfit-match");
  assert.ok(!res.error, `unexpected error: ${res.error}`);
});
