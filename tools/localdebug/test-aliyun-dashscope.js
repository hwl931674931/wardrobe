"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { createRequire } = require("node:module");
const test = require("node:test");
const { createAliyunDashScopeAdapter } = require("../../cloudfunctions/aiGateway/providers/aliyun-dashscope");

const gatewayRequire = createRequire(path.resolve(__dirname, "../../cloudfunctions/aiGateway/index.js"));
const { PNG } = gatewayRequire("pngjs");

const stubEnv = {
  ALIYUN_IMAGE_BASE_URL: "https://api.example.com/v1/services/aigc/image2image/image-synthesis",
  ALIYUN_TASK_BASE_URL: "https://api.example.com/v1/tasks",
  ALIYUN_API_KEY: "stub-aliyun-api-key",
  ALIYUN_IMAGE_MODEL: "wanx-v1"
};

function makeWhiteBgGarmentPng() {
  const width = 20;
  const height = 20;
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const isCloth = x >= 5 && x < 15 && y >= 5 && y < 15;
      data[idx] = isCloth ? 90 : 255;
      data[idx + 1] = isCloth ? 130 : 255;
      data[idx + 2] = isCloth ? 105 : 255;
      data[idx + 3] = 255;
    }
  }
  return PNG.sync.write({ width, height, data });
}

function makeDeadline(remainingMs = 55000) {
  return { deadlineAt: Date.now() + remainingMs };
}

function createStubAdapter(responses, options = {}) {
  const calls = [];
  const uploads = [];
  const adapter = createAliyunDashScopeAdapter({
    async requestHttps(hostname, reqPath, method, headers, body, timeoutMs) {
      calls.push({ hostname, path: reqPath, method, headers, body, timeoutMs });
      const next = responses.shift();
      if (next instanceof Error) throw next;
      return next;
    },
    validateTransparentImage(buffer) {
      const decoded = PNG.sync.read(buffer);
      assert.equal(decoded.data[3], 0, "corner must be transparent after auto-key");
      assert.equal(decoded.data[(10 * decoded.width + 10) * 4 + 3], 255, "garment center must stay opaque");
      return { buffer, ext: "png" };
    },
    async uploadTransparentImage(owner, outputId, buffer, ext) {
      uploads.push({ owner, outputId, bytes: buffer.length, ext });
      return `cloud://stub-env/wardrobe-transparent/${owner}/${outputId}.${ext}`;
    },
    remainingBudgetMs(deadline) {
      return deadline.deadlineAt - Date.now();
    },
    resolveRequestTimeout(_event, defaultMs) {
      return defaultMs;
    },
    pngModule: PNG,
    ...(options || {})
  });
  return { adapter, calls, uploads };
}

test("Step A submit sends X-DashScope-Async header and returns taskKey immediately", async () => {
  const { adapter, calls } = createStubAdapter([
    { output: { task_id: "dash-task-20261225-001", task_status: "PENDING" } }
  ]);
  const res = await adapter.execute(
    {
      image_url: "https://storage.invalid/raw.jpg",
      owner: "user_01",
      outputId: "a".repeat(32),
      itemId: "item_1"
    },
    makeDeadline(),
    stubEnv
  );
  assert.equal(res.pending, true);
  assert.equal(res.taskKey, "dash-task-20261225-001");
  assert.equal(res.status, "queued");
  assert.equal(calls[0].headers["X-DashScope-Async"], "enable");
  assert.equal(calls[0].headers.Authorization, "Bearer stub-aliyun-api-key");
  assert.ok(calls[0].timeoutMs <= 15000, "submit step timeout must stay well under 60s");
});

test("Step B poll returns pending while DashScope task is RUNNING", async () => {
  const { adapter, calls, uploads } = createStubAdapter([
    { output: { task_status: "RUNNING" } }
  ]);
  const res = await adapter.execute(
    {
      owner: "user_01",
      outputId: "a".repeat(32),
      itemId: "item_1",
      taskKey: "dash-task-20261225-001"
    },
    makeDeadline(),
    stubEnv
  );
  assert.equal(res.pending, true);
  assert.equal(res.status, "processing");
  assert.equal(calls[0].path, "/v1/tasks/dash-task-20261225-001");
  assert.equal(uploads.length, 0);
});

test("Step C poll SUCCEEDED downloads studio PNG, auto-keys white background, and uploads RGBA PNG", async () => {
  const studioPng = makeWhiteBgGarmentPng();
  const { adapter, uploads } = createStubAdapter([
    {
      output: {
        task_status: "SUCCEEDED",
        results: [{ url: "https://cdn.example.com/garment-out.png" }]
      }
    },
    studioPng
  ]);
  const res = await adapter.execute(
    {
      owner: "user_01",
      outputId: "b".repeat(32),
      itemId: "item_2",
      taskKey: "dash-task-20261225-002"
    },
    makeDeadline(),
    stubEnv
  );
  assert.equal(res.fileID, `cloud://stub-env/wardrobe-transparent/user_01/${"b".repeat(32)}.png`);
  assert.equal(res.describe, null);
  assert.equal(uploads.length, 1);
});

test("execute rejects immediately when remaining budget is below safety reserve", async () => {
  const { adapter, calls } = createStubAdapter([]);
  await assert.rejects(
    () =>
      adapter.execute(
        {
          image_url: "https://storage.invalid/raw.jpg",
          owner: "user_01",
          outputId: "c".repeat(32),
          itemId: "item_3"
        },
        makeDeadline(10000),
        stubEnv
      ),
    /AI_GATEWAY_NO_TIME_BUDGET/
  );
  assert.equal(calls.length, 0);
});
