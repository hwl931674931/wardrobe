"use strict";

const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const key = "a".repeat(64);
const taskPath = `/v1/wardrobe/transparent-tasks/${key}`;
const resumePath = "/v1/wardrobe/items/item-1/resume";

function fixture(...replies) {
  const filename = path.resolve(__dirname, "../../cloudfunctions/aiGateway/index.js");
  const exports = {};
  const calls = [];
  const cloud = { init() {}, getWXContext: () => ({ SOURCE: "wx_client,scf" }) };
  const https = {
    request(options, handler) {
      const req = new EventEmitter();
      const call = { path: options.path, method: options.method, body: "" };
      calls.push(call);
      req.write = (data) => { call.body += data.toString(); };
      req.destroy = () => {};
      req.end = () => queueMicrotask(() => {
        const [statusCode, body] = replies.shift() || [500, {}];
        const response = Object.assign(new EventEmitter(), { statusCode });
        handler(response);
        response.emit("data", Buffer.from(JSON.stringify(body)));
        response.emit("end");
      });
      return req;
    }
  };
  vm.runInNewContext(fs.readFileSync(filename, "utf8"), {
    exports, Buffer, setTimeout, clearTimeout,
    process: { env: { WARDROBE_TRANSPARENT_BASE_URL: "https://api.invalid", RELAY_SIGNING_SECRET: "test-secret-only" } },
    console: { log() {}, error() {}, warn() {} },
    require(id) { return id === "https" ? https : id === "wx-server-sdk" ? cloud : require(id); }
  }, { filename });
  return { calls, invoke: (overrides) => exports.main({
    action: "wardrobeTransparent", purpose: "wardrobe-transparent", taskKey: key, owner: "test-user", itemId: "item-1", outputId: "b".repeat(32), ...overrides
  }), methods: () => calls.map((call) => `${call.method} ${call.path}`) };
}

for (const [status, expected] of [[{}, "NEED_GENERATE"], [{ canResume: true }, "RESUME_AVAILABLE"],
  [{ errorCode: "GENERATION_UNCERTAIN" }, "GENERATION_UNCERTAIN"],
  [{ errorCode: "SAFETY_REJECTED" }, "SAFETY_REJECTED"]]) {
  test(`poll classifies ${expected} without invoking a write endpoint`, async () => {
    const fx = fixture([200, { status: "failed", ...status }]);
    assert.equal((await fx.invoke()).error, `AI_GATEWAY_FASTAPI_${expected}`);
    assert.deepEqual(fx.methods(), [`GET ${taskPath}`]);
  });
}

test("resume submits only task_key and waits for the original task", async () => {
  const fx = fixture([409, { detail: { code: "GENERATE_NOT_READY" } }]);
  const result = await fx.invoke({ mode: "resume" });
  assert.equal(result.pending, true);
  assert.equal(result.taskKey, key);
  assert.deepEqual(fx.methods(), [`POST ${resumePath}`]);
  assert.match(fx.calls[0].body, new RegExp(`name="task_key"\\r\\n\\r\\n${key}`));
  assert.doesNotMatch(fx.calls[0].body, /image_url/);
});

test("resume preserves NEED_GENERATE and never submits a paid request", async () => {
  const fx = fixture([409, { detail: { code: "NEED_GENERATE" } }]);
  assert.equal((await fx.invoke({ mode: "resume" })).error, "AI_GATEWAY_FASTAPI_NEED_GENERATE");
  assert.deepEqual(fx.methods(), [`POST ${resumePath}`]);
});

test("only recreate mode sends the original key and stable attempt ID", async () => {
  const fx = fixture([200, { status: "queued", taskKey: key }]);
  const attemptId = "c".repeat(32);
  const result = await fx.invoke({ mode: "recreate", attemptId, image_url: "https://storage.invalid/source.png" });
  assert.equal(result.taskKey, key);
  assert.deepEqual(fx.methods(), ["POST /v1/wardrobe/transparent-tasks/recreate"]);
  assert.match(fx.calls[0].body, new RegExp(`name="recreate_task_key"\\r\\n\\r\\n${key}`));
  assert.match(fx.calls[0].body, new RegExp(`name="attempt_id"\\r\\n\\r\\n${attemptId}`));
});

test("expired output stops before download and requires confirmation", async () => {
  const fx = fixture([200, { taskKey: key, status: "succeeded", canDownload: false }]);
  assert.equal((await fx.invoke()).error, "AI_GATEWAY_FASTAPI_NEED_GENERATE");
  assert.deepEqual(fx.methods(), [`GET ${taskPath}`]);
});
