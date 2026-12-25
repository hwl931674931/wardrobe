"use strict";

const assert = require("node:assert/strict");
const cloud = require("../../miniprogram/utils/cloud");

assert.equal(
  cloud.formatCloudError({ code: "AI_GATEWAY_NO_TIME_BUDGET" }),
  "云函数剩余执行时间不足，请稍后重试"
);
assert.equal(
  cloud.formatCloudError("WEATHER_API_URL_MISSING"),
  "天气服务接口未配置"
);
assert.equal(
  cloud.formatCloudError(new Error("CUSTOM_UNMAPPED"), "自定义兜底提示"),
  "自定义兜底提示"
);

console.log("test-cloud-error-format passed");
