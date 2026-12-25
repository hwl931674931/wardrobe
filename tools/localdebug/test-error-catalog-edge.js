"use strict";

const assert = require("node:assert/strict");
const {
  ERROR_CATALOG,
  lookupErrorCode,
  listErrorGroups,
  formatUserMessage
} = require("../../miniprogram/utils/error-catalog");

assert.ok(Object.keys(ERROR_CATALOG).length >= 8);
assert.ok(listErrorGroups().includes("gateway-aliyun"));
assert.equal(lookupErrorCode("ai_gateway_no_time_budget").retryable, true);
assert.equal(lookupErrorCode("UNKNOWN_CODE_XYZ"), null);
assert.equal(formatUserMessage("", "默认错误"), "默认错误");

console.log("test-error-catalog-edge passed");
