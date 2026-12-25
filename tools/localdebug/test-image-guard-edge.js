"use strict";

const assert = require("node:assert/strict");
const {
  validateUploadImageMeta,
  buildSafeUploadCloudPath
} = require("../../miniprogram/utils/image-guard");

assert.equal(validateUploadImageMeta({ path: "a.gif" }).ok, false);
assert.equal(validateUploadImageMeta({ path: "a.png", size: 11 * 1024 * 1024 }).ok, false);
assert.equal(validateUploadImageMeta({ path: "a.jpg", width: 80, height: 80 }).ok, false);
assert.equal(validateUploadImageMeta({ path: "a.jpg", width: 4000, height: 500 }).ok, false);
assert.equal(validateUploadImageMeta({ path: "a.webp", size: 500000, width: 1000, height: 1200 }).ok, true);

const cloudPath = buildSafeUploadCloudPath("../bad owner!@#", 1700000000, "png");
assert.equal(cloudPath.includes(".."), false);
assert.match(cloudPath, /^wardrobe-uploads\/[a-zA-Z0-9_-]+\/1700000000\.png$/);

console.log("test-image-guard-edge passed");
