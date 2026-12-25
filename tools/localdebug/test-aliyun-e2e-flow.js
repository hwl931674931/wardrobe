"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { createRequire } = require("node:module");
const test = require("node:test");
const { createAliyunDashScopeAdapter } = require("../../cloudfunctions/aiGateway/providers/aliyun-dashscope");

const gatewayRequire = createRequire(path.resolve(__dirname, "../../cloudfunctions/aiGateway/index.js"));
const { PNG } = gatewayRequire("pngjs");

function makeStudioPng() {
  const width = 24;
  const height = 24;
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const cloth = x >= 6 && x < 18 && y >= 6 && y < 18;
      data[idx] = cloth ? 65 : 254;
      data[idx + 1] = cloth ? 95 : 254;
      data[idx + 2] = cloth ? 78 : 254;
      data[idx + 3] = 255;
    }
  }
  return PNG.sync.write({ width, height, data });
}

test("full 3-tick Aliyun DashScope serverless flow stays strictly under 60s per step", async () => {
  const env = {
    ALIYUN_IMAGE_BASE_URL: "https://api.example.com/v1/services/aigc/image2image/image-synthesis",
    ALIYUN_TASK_BASE_URL: "https://api.example.com/v1/tasks",
    ALIYUN_API_KEY: "stub-aliyun-key",
    ALIYUN_IMAGE_MODEL: "wanx-v1",
    ALIYUN_ALPHA_MODE: "auto-key"
  };

  const queue = [
    { output: { task_id: "aliyun-e2e-task-001", task_status: "PENDING" } },
    { output: { task_status: "RUNNING" } },
    { output: { task_status: "SUCCEEDED", results: [{ url: "https://cdn.example.com/studio.png" }] } },
    makeStudioPng()
  ];
  const stepTimeouts = [];

  const adapter = createAliyunDashScopeAdapter({
    async requestHttps(_h, _p, _m, _hdr, _b, timeoutMs) {
      stepTimeouts.push(timeoutMs);
      return queue.shift();
    },
    validateTransparentImage(buf) {
      const decoded = PNG.sync.read(buf);
      assert.equal(decoded.data[3], 0);
      assert.equal(decoded.data[(12 * decoded.width + 12) * 4 + 3], 255);
      return { buffer: buf, ext: "png" };
    },
    async uploadTransparentImage(owner, outputId, _buf, ext) {
      return `cloud://stub-env/wardrobe-transparent/${owner}/${outputId}.${ext}`;
    },
    remainingBudgetMs(d) {
      return d.deadlineAt - Date.now();
    },
    resolveRequestTimeout(_ev, def) {
      return def;
    },
    pngModule: PNG
  });

  const baseEvent = {
    image_url: "https://storage.invalid/raw.jpg",
    owner: "user_e2e",
    outputId: "d".repeat(32),
    itemId: "item_e2e"
  };

  // Tick 1: submit
  const tick1 = await adapter.execute(baseEvent, { deadlineAt: Date.now() + 55000 }, env);
  assert.equal(tick1.pending, true);
  assert.equal(tick1.taskKey, "aliyun-e2e-task-001");

  // Tick 2: poll RUNNING
  const tick2 = await adapter.execute({ ...baseEvent, taskKey: tick1.taskKey }, { deadlineAt: Date.now() + 55000 }, env);
  assert.equal(tick2.pending, true);
  assert.equal(tick2.status, "processing");

  // Tick 3: poll SUCCEEDED -> download -> auto-key -> upload
  const tick3 = await adapter.execute({ ...baseEvent, taskKey: tick1.taskKey }, { deadlineAt: Date.now() + 55000 }, env);
  assert.equal(tick3.fileID, `cloud://stub-env/wardrobe-transparent/user_e2e/${"d".repeat(32)}.png`);
  assert.equal(tick3.describe, null);

  // Every single HTTP call timeout is capped well below 60,000ms
  assert.equal(stepTimeouts.length, 4);
  stepTimeouts.forEach((ms) => assert.ok(ms <= 20000, `step timeout ${ms}ms must be <= 20s`));
});
