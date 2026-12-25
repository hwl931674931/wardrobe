"use strict";

const assert = require("node:assert/strict");
const { peekAliyunConfig, resolveAliyunConfig, resolveAlphaTolerance } = require("../../cloudfunctions/aiGateway/providers/aliyun-config");
const { buildDashScopeSubmitBody, isValidAliyunTaskId, normalizeTaskStatus } = require("../../cloudfunctions/aiGateway/providers/aliyun-payload");

const bad = peekAliyunConfig({
  ALIYUN_IMAGE_BASE_URL: "http://insecure.example.com/v1",
  ALIYUN_TASK_BASE_URL: "https://api.example.com/v1/tasks",
  ALIYUN_API_KEY: "test-key",
  ALIYUN_IMAGE_MODEL: "wanx-test"
});
assert.equal(bad.ok, false);
assert.match(bad.error, /AI_GATEWAY_INVALID_ENV_ALIYUN_IMAGE_BASE_URL/);

const good = resolveAliyunConfig({
  ALIYUN_IMAGE_BASE_URL: "https://api.example.com/v1/image/",
  ALIYUN_TASK_BASE_URL: "https://api.example.com/v1/tasks/",
  ALIYUN_API_KEY: "test-key",
  ALIYUN_IMAGE_MODEL: "wanx-test",
  ALIYUN_ALPHA_MODE: "auto-key",
  ALIYUN_ALPHA_TOLERANCE: "999"
});
assert.equal(good.imageEndpoint, "https://api.example.com/v1/image");
assert.equal(good.taskBaseUrl, "https://api.example.com/v1/tasks");
assert.equal(resolveAlphaTolerance({ ALIYUN_ALPHA_TOLERANCE: "999" }), 80);

const payload = buildDashScopeSubmitBody(good, "https://api.example.com/v1/src.jpg");
assert.equal(payload.model, "wanx-test");
assert.ok(payload.input && typeof payload.input === "object");

assert.equal(isValidAliyunTaskId("task-abc_123456"), true);
assert.equal(isValidAliyunTaskId("../bad"), false);
assert.equal(normalizeTaskStatus("SUCCEEDED"), "succeeded");

console.log("test-aliyun-retry-edge passed");
