"use strict";

const assert = require("node:assert/strict");
const {
  estimateUtf8Bytes,
  planLruEvictions
} = require("../../miniprogram/utils/storage-quota");

assert.equal(estimateUtf8Bytes("abc"), 3);
assert.equal(estimateUtf8Bytes("衣橱"), 6);

// Exercise pure-JS UTF-8 fallback when Buffer is absent (WeChat Mini Program runtime)
const origBuffer = global.Buffer;
try {
  global.Buffer = undefined;
  assert.equal(estimateUtf8Bytes("abc"), 3);
  assert.equal(estimateUtf8Bytes("衣橱"), 6);
} finally {
  global.Buffer = origBuffer;
}

const plan = planLruEvictions(
  [
    { key: "pinned", bytes: 600, lastAccessAt: 1, pinned: true },
    { key: "oldest", bytes: 400, lastAccessAt: 2, pinned: false },
    { key: "newest", bytes: 400, lastAccessAt: 10, pinned: false }
  ],
  1024
);
assert.deepEqual(plan.evictedKeys, ["oldest"]);
assert.equal(plan.remainingBytes, 1000);

console.log("test-storage-quota-edge passed");
