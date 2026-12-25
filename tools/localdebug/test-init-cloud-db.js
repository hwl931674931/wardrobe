"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

function loadInitCloudDb(createCollectionImpl) {
  const filePath = path.resolve(__dirname, "../../cloudfunctions/initCloudDb/index.js");
  const exportsObj = {};
  const moduleObj = { exports: exportsObj };
  const mockCloud = {
    DYNAMIC_CURRENT_ENV: "stub-env",
    init() {},
    database() {
      return { createCollection: createCollectionImpl };
    }
  };
  vm.runInNewContext(
    fs.readFileSync(filePath, "utf8"),
    {
      exports: exportsObj,
      module: moduleObj,
      require(name) {
        if (name === "wx-server-sdk") return mockCloud;
        return require(name);
      }
    },
    { filename: filePath }
  );
  return moduleObj.exports;
}

test("initCloudDb creates all 11 collections idempotently", async () => {
  const seen = new Set(["user_states", "wardrobe_items"]);
  const mod = loadInitCloudDb(async (name) => {
    if (seen.has(name)) {
      throw new Error("Table exist: collection already exists");
    }
    seen.add(name);
  });

  const res = await mod.main();
  assert.equal(res.ok, true);
  assert.equal(res.total, 11);
  assert.deepEqual(Array.from(res.existed), ["user_states", "wardrobe_items"]);
  assert.equal(res.created.length, 9);
  assert.equal(res.failed.length, 0);
  assert.equal(res.permissionReminder.length, 11);
});

test("initCloudDb reports unexpected database errors without aborting remaining collections", async () => {
  const mod = loadInitCloudDb(async (name) => {
    if (name === "weather_cache") {
      throw new Error("PERMISSION_DENIED");
    }
  });

  const res = await mod.main();
  assert.equal(res.ok, false);
  assert.equal(res.created.length, 10);
  assert.equal(res.failed.length, 1);
  assert.equal(res.failed[0].name, "weather_cache");
});
