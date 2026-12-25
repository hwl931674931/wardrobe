"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { estimateUtf8Bytes, planLruEvictions } = require("../../miniprogram/utils/storage-quota");

test("planLruEvictions evicts oldest unpinned keys until under quota", () => {
  assert.ok(estimateUtf8Bytes("衣橱") === 6);
  const plan = planLruEvictions(
    [
      { key: "auth", bytes: 400, lastAccessAt: 1, pinned: true },
      { key: "old_cache", bytes: 500, lastAccessAt: 10 },
      { key: "mid_cache", bytes: 400, lastAccessAt: 20 },
      { key: "new_cache", bytes: 300, lastAccessAt: 30 }
    ],
    1024
  );
  assert.deepEqual(plan.evictedKeys, ["old_cache", "mid_cache"]);
  assert.ok(plan.remainingBytes <= 1024);
  assert.ok(!plan.evictedKeys.includes("auth"));
});
