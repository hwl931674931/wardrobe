"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

function loadAuthLogin(wxContext) {
  const filename = path.resolve(__dirname, "../../cloudfunctions/authLogin/index.js");
  const exportsObj = {};
  const moduleObj = { exports: exportsObj };
  const cloud = {
    DYNAMIC_CURRENT_ENV: "stub-env",
    init() {},
    getWXContext: () => wxContext
  };
  vm.runInNewContext(
    fs.readFileSync(filename, "utf8"),
    {
      exports: exportsObj,
      module: moduleObj,
      require(name) {
        if (name === "wx-server-sdk") return cloud;
        return require(name);
      }
    },
    { filename }
  );
  return moduleObj.exports;
}

test("authLogin returns openId, unionId, and appId from WXContext", async () => {
  const mod = loadAuthLogin({ OPENID: "openid-test-1", UNIONID: "union-1", APPID: "wx0000000000000000" });
  const res = await mod.main();
  assert.equal(res.openId, "openid-test-1");
  assert.equal(res.unionId, "union-1");
  assert.equal(res.appId, "wx0000000000000000");
});

test("authLogin throws AUTH_LOGIN_NO_OPENID when OPENID is absent", async () => {
  const mod = loadAuthLogin({});
  await assert.rejects(() => mod.main(), /AUTH_LOGIN_NO_OPENID/);
});
