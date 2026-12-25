"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  isValidAliyunTaskId,
  buildDashScopeSubmitBody,
  parseSubmitResponse,
  normalizeTaskStatus,
  extractResultImageUrl,
  parsePollResponse
} = require("../../cloudfunctions/aiGateway/providers/aliyun-payload");

test("isValidAliyunTaskId accepts UUID/alphanumeric ids and rejects unsafe input", () => {
  assert.equal(isValidAliyunTaskId("e3f4a5b6-1234-5678-90ab-cdef12345678"), true);
  assert.equal(isValidAliyunTaskId("task_20261225_001"), true);
  assert.equal(isValidAliyunTaskId("../etc/passwd"), false);
  assert.equal(isValidAliyunTaskId("short"), false);
});

test("buildDashScopeSubmitBody constructs async i2i payload and enforces HTTPS image URL", () => {
  const body = buildDashScopeSubmitBody(
    { model: "wanx-v1", prompt: "clean garment", size: "1024*1024" },
    "https://storage.invalid/photo.jpg"
  );
  assert.equal(body.model, "wanx-v1");
  assert.equal(body.input.base_image_url, "https://storage.invalid/photo.jpg");
  assert.equal(body.parameters.n, 1);
  assert.throws(
    () => buildDashScopeSubmitBody({ model: "wanx-v1", prompt: "x", size: "1024*1024" }, "http://insecure.invalid/a.jpg"),
    /AI_GATEWAY_ALIYUN_INVALID_IMAGE_INPUT/
  );
});

test("parseSubmitResponse extracts task id and normalized status", () => {
  const parsed = parseSubmitResponse({
    output: { task_id: "task-12345678-abcd", task_status: "PENDING" }
  });
  assert.equal(parsed.taskKey, "task-12345678-abcd");
  assert.equal(parsed.status, "queued");
  assert.throws(() => parseSubmitResponse({ output: {} }), /AI_GATEWAY_ALIYUN_INVALID_TASK/);
});

test("normalizeTaskStatus maps DashScope statuses to worker states", () => {
  assert.equal(normalizeTaskStatus("PENDING"), "queued");
  assert.equal(normalizeTaskStatus("RUNNING"), "processing");
  assert.equal(normalizeTaskStatus("SUCCEEDED"), "succeeded");
  assert.equal(normalizeTaskStatus("FAILED"), "failed");
  assert.equal(normalizeTaskStatus("CANCELED"), "failed");
});

test("parsePollResponse handles running, succeeded, failed, and empty outputs", () => {
  const running = parsePollResponse({ output: { task_status: "RUNNING" } });
  assert.equal(running.status, "processing");

  const ok = parsePollResponse({
    output: {
      task_status: "SUCCEEDED",
      results: [{ url: "https://cdn.example.com/result.png" }]
    }
  });
  assert.equal(ok.status, "succeeded");
  assert.equal(ok.imageUrl, "https://cdn.example.com/result.png");

  const failed = parsePollResponse({
    output: { task_status: "FAILED", code: "InvalidImage", message: "bad input" }
  });
  assert.equal(failed.status, "failed");
  assert.equal(failed.errorCode, "AI_GATEWAY_ALIYUN_INVALIDIMAGE");

  assert.throws(
    () => parsePollResponse({ output: { task_status: "SUCCEEDED", results: [{ url: "http://not-https.invalid/a.png" }] } }),
    /AI_GATEWAY_ALIYUN_EMPTY_OUTPUT/
  );
  assert.equal(extractResultImageUrl({ output: { image_url: "https://cdn.example.com/alt.png" } }), "https://cdn.example.com/alt.png");
});
