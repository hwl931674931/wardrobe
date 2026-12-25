"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  ERROR_CATALOG,
  lookupErrorCode,
  listErrorGroups,
  formatUserMessage
} = require("../../miniprogram/utils/error-catalog");

test("error catalog resolves known codes and falls back safely", () => {
  const entry = lookupErrorCode("AI_GATEWAY_NO_TIME_BUDGET");
  assert.ok(entry);
  assert.equal(entry.retryable, true);
  assert.match(entry.fixHint, /60 秒/);

  assert.equal(formatUserMessage("WEATHER_API_URL_MISSING"), ERROR_CATALOG.WEATHER_API_URL_MISSING.userMessage);
  assert.equal(formatUserMessage("UNKNOWN_CODE", "自定义降级文案"), "自定义降级文案");
  assert.ok(listErrorGroups().includes("gateway-aliyun"));
  assert.ok(listErrorGroups().includes("weather"));
});
