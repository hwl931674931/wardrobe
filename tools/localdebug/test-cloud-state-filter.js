"use strict";

const assert = require("node:assert/strict");
const {
  INVALID_USER_STATE_KEYS,
  stripInvalidUserStateKeys
} = require("../../miniprogram/utils/cloud-state-filter");

assert.ok(INVALID_USER_STATE_KEYS.includes("weatherCache"));
assert.ok(INVALID_USER_STATE_KEYS.includes("homeManualOutfitSelection"));

const cleaned = stripInvalidUserStateKeys({
  userProfile: { nickname: "Alice" },
  favorites: ["a"],
  weatherCache: { city: "上海" },
  travelPlansCache: [1, 2],
  homeManualOutfitSelection: { topId: "x" }
});

assert.deepEqual(cleaned, { userProfile: { nickname: "Alice" }, favorites: ["a"] });
assert.deepEqual(stripInvalidUserStateKeys(null), {});
assert.deepEqual(stripInvalidUserStateKeys([]), {});

console.log("test-cloud-state-filter passed");
