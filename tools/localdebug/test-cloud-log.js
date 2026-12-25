"use strict";

const assert = require("node:assert/strict");
const { hashUploadItemId, buildUploadLogEntry } = require("../../miniprogram/utils/cloud-log");

const h1 = hashUploadItemId("item-abc-123");
const h2 = hashUploadItemId("item-abc-123");
const h3 = hashUploadItemId("item-xyz-999");

assert.match(h1, /^u-[0-9a-f]{8}$/);
assert.equal(h1, h2);
assert.notEqual(h1, h3);

const entry = buildUploadLogEntry("upload", "ok", "item-abc-123", 1000, 1450);
assert.deepEqual(entry, {
  stage: "upload",
  status: "ok",
  item: h1,
  elapsedMs: 450
});
assert.equal(buildUploadLogEntry("upload", "ok", "item-abc-123", 2000, 1000).elapsedMs, 0);

console.log("test-cloud-log passed");
