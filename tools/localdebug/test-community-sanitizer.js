"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  stripControlChars,
  sanitizePostDraft,
  validateReportPayload
} = require("../../miniprogram/utils/community-sanitizer");

test("sanitizePostDraft strips unsafe chars, deduplicates tags, and validates required fields", () => {
  assert.equal(stripControlChars("  <b>法式\x00穿搭</b>  "), "b法式 穿搭/b");
  const clean = sanitizePostDraft({
    title: "  秋季通勤穿搭  ",
    caption: "针织开衫配半裙",
    tags: ["#通勤", "通勤", "法式", "", "极简"],
    itemIds: ["a1", "a1", "b2"]
  });
  assert.equal(clean.valid, true);
  assert.deepEqual(clean.tags, ["通勤", "法式", "极简"]);
  assert.deepEqual(clean.itemIds, ["a1", "b2"]);

  assert.equal(sanitizePostDraft({ title: "", itemIds: ["a1"] }).valid, false);
  assert.equal(sanitizePostDraft({ title: "x", itemIds: [] }).valid, false);
});

test("validateReportPayload enforces allowed reasons and postId", () => {
  assert.equal(validateReportPayload({ postId: "p1", reason: "spam", detail: "广告" }).ok, true);
  assert.equal(validateReportPayload({ postId: "", reason: "spam" }).error, "REPORT_POST_ID_REQUIRED");
  assert.equal(validateReportPayload({ postId: "p1", reason: "made-up" }).error, "REPORT_REASON_INVALID");
});
