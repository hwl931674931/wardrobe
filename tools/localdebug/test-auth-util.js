"use strict";

const assert = require("node:assert/strict");

const storage = new Map();
global.wx = {
  setStorageSync(key, value) {
    storage.set(key, value);
  },
  removeStorageSync(key) {
    storage.delete(key);
  }
};

const auth = require("../../miniprogram/utils/auth");

auth.saveSession({ openId: "test-open-id", loggedInAt: 1700000000 });
assert.deepEqual(storage.get(auth.SESSION_STORAGE_KEY), {
  openId: "test-open-id",
  loggedInAt: 1700000000
});

auth.clearSession();
assert.equal(storage.has(auth.SESSION_STORAGE_KEY), false);

console.log("test-auth-util passed");
