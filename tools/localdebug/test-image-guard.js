"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  MAX_UPLOAD_BYTES,
  validateUploadImageMeta,
  buildSafeUploadCloudPath
} = require("../../miniprogram/utils/image-guard");

test("validateUploadImageMeta accepts valid garment photos and rejects invalid ones", () => {
  assert.deepEqual(validateUploadImageMeta({ path: "tmp/a.jpeg", size: 500000, width: 1080, height: 1440 }), {
    ok: true,
    ext: "jpg"
  });
  assert.equal(validateUploadImageMeta({ path: "tmp/a.gif", size: 1000 }).code, "UPLOAD_UNSUPPORTED_FORMAT");
  assert.equal(validateUploadImageMeta({ path: "tmp/a.png", size: MAX_UPLOAD_BYTES + 1 }).code, "UPLOAD_FILE_TOO_LARGE");
  assert.equal(validateUploadImageMeta({ path: "tmp/a.png", size: 1000, width: 64, height: 64 }).code, "UPLOAD_IMAGE_TOO_SMALL");
  assert.equal(validateUploadImageMeta({ path: "tmp/a.png", size: 1000, width: 2000, height: 200 }).code, "UPLOAD_EXTREME_ASPECT");
});

test("buildSafeUploadCloudPath sanitizes owner identifier", () => {
  assert.equal(buildSafeUploadCloudPath("../evil user!", 1700000000, "png"), "wardrobe-uploads/eviluser/1700000000.png");
});
