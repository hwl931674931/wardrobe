"use strict";

const assert = require("node:assert/strict");
const {
  sanitizePostDraft,
  validateReportPayload
} = require("../../miniprogram/utils/community-sanitizer");

const draft = sanitizePostDraft({
  title: "<script>春季通勤</script>\u0000",
  caption: "  温柔   法式  ",
  tags: ["#通勤", "通勤", "春", "夏", "秋", "冬", "多余标签"],
  itemIds: ["a", "a", "b", ""]
});

assert.equal(draft.valid, true);
assert.equal(draft.title.includes("<"), false);
assert.equal(draft.tags.length, 5);
assert.deepEqual(draft.itemIds, ["a", "b"]);

assert.equal(validateReportPayload({ postId: "", reason: "spam" }).ok, false);
assert.equal(validateReportPayload({ postId: "p1", reason: "invalid" }).ok, false);
assert.equal(validateReportPayload({ postId: "p1", reason: "spam", detail: "广告" }).ok, true);

console.log("test-community-sanitizer-edge passed");
