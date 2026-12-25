"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

function loadClothParse(envOverrides, gatewayReply) {
  const filename = path.resolve(__dirname, "../../cloudfunctions/aiClothParse/index.js");
  const exportsObj = {};
  const moduleObj = { exports: exportsObj };
  const calls = [];
  const cloud = {
    DYNAMIC_CURRENT_ENV: "stub-env",
    init() {},
    getWXContext: () => ({ SOURCE: envOverrides.__source || "scf" }),
    async getTempFileURL({ fileList }) {
      return {
        fileList: (fileList || []).map((id) => ({
          fileID: id,
          tempFileURL: "https://storage.invalid/cutout.png"
        }))
      };
    },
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
      Buffer,
      URL,
      setTimeout,
      clearTimeout,
      process: { env: Object.assign({}, envOverrides) },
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

test("aiClothParse envCheck reports missing and present WARDROBE_MODEL cleanly", async () => {
  const missing = loadClothParse({});
  const r1 = await missing.mod.main({ action: "envCheck" });
  assert.equal(r1.ok, false);
  assert.ok(r1.missing.includes("WARDROBE_MODEL"));

  const ready = loadClothParse({ WARDROBE_MODEL: "stub-vision-model" });
  const r2 = await ready.mod.main({ action: "envCheck" });
  assert.equal(r2.ok, true);
});

test("aiClothParse parses structured garment JSON via aiGateway wardrobe-vision", async () => {
  const { mod, calls } = loadClothParse(
    { WARDROBE_MODEL: "stub-vision-model" },
    {
      content: JSON.stringify({
        safety_check: { allow: true, reason: "", issues: [] },
        cloth: {
          title: "米白针织开衫",
          category: "上衣",
          sub_category: "针织开衫",
          colors: ["米白"],
          season: ["春", "秋"],
          temperature: ["15℃~22℃"],
          styles: ["通勤", "简约"],
          thickness: "中等",
          version: "合身",
          material: "羊毛混纺",
          description: "米白色V领针织开衫"
        }
      })
    }
  );
  const res = await mod.main({
    purpose: "wardrobe-vision",
    fileID: `cloud://stub-env/wardrobe-transparent/u1/${"a".repeat(32)}.png`
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].data.purpose, "wardrobe-vision");
  assert.equal(res.safety_check.allow, true);
  assert.equal(res.cloth.category, "上衣");
  assert.equal(res.cloth.sub_category, "针织开衫");

  const blocked = loadClothParse({ WARDROBE_MODEL: "stub-vision-model", __source: "wx_client" }, {});
  const rBlocked = await blocked.mod.main({
    purpose: "wardrobe-vision",
    fileID: `cloud://stub-env/wardrobe-transparent/u1/${"a".repeat(32)}.png`
  });
  assert.match(rBlocked.error || "", /AI_CLOTH_PARSE_ARCAI_INTERNAL_ONLY/);
});
