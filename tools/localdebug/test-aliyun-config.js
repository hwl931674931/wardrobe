"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  DEFAULT_PROMPT,
  parseHttpsUrl,
  resolveAlphaMode,
  resolveAlphaTolerance,
  resolveAliyunConfig,
  peekAliyunConfig
} = require("../../cloudfunctions/aiGateway/providers/aliyun-config");

const validEnv = {
  ALIYUN_IMAGE_BASE_URL: "https://api.example.com/v1/services/aigc/image2image/image-synthesis",
  ALIYUN_TASK_BASE_URL: "https://api.example.com/v1/tasks/",
  ALIYUN_API_KEY: "stub-aliyun-key",
  ALIYUN_IMAGE_MODEL: "wanx-v1"
};

test("resolveAliyunConfig validates required fields and strips trailing slashes", () => {
  const cfg = resolveAliyunConfig(validEnv);
  assert.equal(cfg.imageEndpoint, "https://api.example.com/v1/services/aigc/image2image/image-synthesis");
  assert.equal(cfg.taskBaseUrl, "https://api.example.com/v1/tasks");
  assert.equal(cfg.apiKey, "stub-aliyun-key");
  assert.equal(cfg.model, "wanx-v1");
  assert.equal(cfg.prompt, DEFAULT_PROMPT);
  assert.equal(cfg.size, "1024*1024");
  assert.equal(cfg.alphaMode, "auto-key");
  assert.equal(cfg.alphaTolerance, 28);
});

test("resolveAliyunConfig rejects missing env vars with explicit codes", () => {
  assert.throws(() => resolveAliyunConfig({ ...validEnv, ALIYUN_IMAGE_BASE_URL: "" }), /AI_GATEWAY_MISSING_ENV_ALIYUN_IMAGE_BASE_URL/);
  assert.throws(() => resolveAliyunConfig({ ...validEnv, ALIYUN_TASK_BASE_URL: "" }), /AI_GATEWAY_MISSING_ENV_ALIYUN_TASK_BASE_URL/);
  assert.throws(() => resolveAliyunConfig({ ...validEnv, ALIYUN_API_KEY: "" }), /AI_GATEWAY_MISSING_ENV_ALIYUN_API_KEY/);
  assert.throws(() => resolveAliyunConfig({ ...validEnv, ALIYUN_IMAGE_MODEL: "" }), /AI_GATEWAY_MISSING_ENV_ALIYUN_IMAGE_MODEL/);
});

test("parseHttpsUrl blocks non-HTTPS or malformed URLs", () => {
  assert.throws(() => parseHttpsUrl("http://api.example.com/v1", "ALIYUN_IMAGE_BASE_URL"), /AI_GATEWAY_INVALID_ENV_ALIYUN_IMAGE_BASE_URL/);
  assert.throws(() => parseHttpsUrl("not-a-url", "ALIYUN_TASK_BASE_URL"), /AI_GATEWAY_INVALID_ENV_ALIYUN_TASK_BASE_URL/);
});

test("resolveAlphaMode and resolveAlphaTolerance clamp invalid values safely", () => {
  assert.equal(resolveAlphaMode({ ALIYUN_ALPHA_MODE: "strict" }), "strict");
  assert.equal(resolveAlphaMode({ ALIYUN_ALPHA_MODE: "skip" }), "skip");
  assert.equal(resolveAlphaMode({ ALIYUN_ALPHA_MODE: "unknown" }), "auto-key");
  assert.equal(resolveAlphaTolerance({ ALIYUN_ALPHA_TOLERANCE: "2" }), 8);
  assert.equal(resolveAlphaTolerance({ ALIYUN_ALPHA_TOLERANCE: "200" }), 80);
  assert.equal(resolveAlphaTolerance({ ALIYUN_ALPHA_TOLERANCE: "42" }), 42);
});

test("peekAliyunConfig never throws on incomplete env", () => {
  const bad = peekAliyunConfig({});
  assert.equal(bad.ok, false);
  assert.match(bad.error, /AI_GATEWAY_MISSING_ENV_/);
  const ok = peekAliyunConfig(validEnv);
  assert.equal(ok.ok, true);
  assert.equal(ok.model, "wanx-v1");
});
