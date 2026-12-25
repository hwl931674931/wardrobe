"use strict";

const assert = require("node:assert/strict");

// Minimal wx storage mock before loading store.js
const storage = new Map();
global.wx = {
  getStorageSync(key) {
    return storage.has(key) ? JSON.parse(JSON.stringify(storage.get(key))) : "";
  },
  setStorageSync(key, value) {
    storage.set(key, JSON.parse(JSON.stringify(value)));
  },
  setStorage({ key, data, success }) {
    storage.set(key, JSON.parse(JSON.stringify(data)));
    if (typeof success === "function") success();
  }
};

const store = require("../../miniprogram/utils/store");

const initial = store.loadState();
assert.ok(Array.isArray(initial.wardrobeItems));

const updated = store.mergeState(initial, {
  wardrobeItems: [
    { id: "item-1", title: "白衬衫", category: "tops", image: "/assets/a.png" }
  ],
  outfitRecords: [{ id: "rec-1", date: "2026-05-01" }],
  homeManualOutfitSelection: { topId: "volatile-only" },
  userProfile: { nickname: "测试用户" }
});

store.saveState(updated, { immediate: true });
assert.equal(storage.get(store.STORAGE_KEY).__sharded, true);
assert.equal(storage.get(store.STORAGE_KEY).wardrobeItems, undefined);
assert.ok(Array.isArray(storage.get("closet_codex_shard_wardrobeItems_v1")));

const reloaded = store.loadState();
assert.equal(reloaded.wardrobeItems.length, 1);
assert.equal(reloaded.wardrobeItems[0].title, "白衬衫");
assert.equal(reloaded.outfitRecords.length, 1);
assert.equal(reloaded.userProfile.nickname, "测试用户");
// Volatile key must be reset to default
assert.notEqual(reloaded.homeManualOutfitSelection.topId, "volatile-only");

const usage = store.inspectLocalStorageUsage();
assert.ok(usage.totalBytes > 0);
assert.ok(usage.limitBytes > usage.totalBytes);
assert.ok(usage.shards[store.STORAGE_KEY] > 0);

console.log("test-store-sharding passed");
