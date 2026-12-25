"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { EventEmitter } = require("node:events");
const { URL } = require("node:url");
const { createRequire } = require("node:module");

// 直接执行磁盘上的业务入口，不改写源码、不调用其内部函数。
const gatewayPath = path.resolve(__dirname, "../../cloudfunctions/aiGateway/index.js");
const gatewaySource = fs.readFileSync(gatewayPath, "utf8");
const env = {
  WARDROBE_TRANSPARENT_BASE_URL: "https://api.invalid",
  RELAY_SIGNING_SECRET: "stub-relay-signing-secret",
  ARCAI_HOST: "https://api.example.com/v1",
  ARCAI_VISION_API_KEY: "stub-arcai-vision-key",
  ARCAI_VISION_MODEL: "stub-arcai-vision-model"
};
const taskKey = "b".repeat(64);
const imageInput = {
  image_url: "https://source.invalid/input.png"
};
const resultUrl = "https://result.invalid/output.png";
const { PNG } = createRequire(gatewayPath)("pngjs");
const createInput = {
  action: "wardrobeTransparent",
  purpose: "wardrobe-transparent",
  ...imageInput,
  owner: "stub-user",
  itemId: "item-1",
  outputId: "a".repeat(32)
};
const pollInput = {
  ...createInput,
  image_url: "",
  taskKey
};
const visionInput = {
  action: "chat",
  purpose: "wardrobe-vision",
  model: "ignored",
  messages: [{
    role: "user",
    content: [{ type: "image_url", image_url: { url: resultUrl } }]
  }]
};
const expectedFileID = `cloud://stub-env/wardrobe-transparent/${createInput.owner}/${createInput.outputId}.png`;
const webpSamples = {
  VP8X: "UklGRoIAAABXRUJQVlA4WAoAAAAQAAAADwAADwAAQUxQSBgAAAABDzD/ERGCINtmBvO3vMRyhYj+TwA5HxJWUDggRAAAADACAJ0BKhAAEAACADQloAJ0Pf/0AD4IAy7AAP7xTa51QIDcevHpqaqx36dUX3i60M7hV3NWWXn5WSMeXeqOK6saEAAA",
  VP8L: "UklGRiwAAABXRUJQVlA4TCAAAAAvD8ADEA8wKKM1yPMf8CDItpnB/C0vsVwhov8TQM6HBA=="
};
function pngSample(mode = "transparent") {
  const data = Buffer.alloc(16 * 16 * 4, 255);
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const center = x >= 4 && x < 12 && y >= 4 && y < 12;
      data[(y * 16 + x) * 4 + 3] = mode === "opaque" ||
        (mode !== "empty" && (center || (mode === "bad-corner" && x === 0 && y === 0))) ? 255 : 0;
    }
  }
  return PNG.sync.write({ width: 16, height: 16, data });
}

function loadGateway(overrides = {}, plannedResponses = [], options = {}) {
  const calls = [];
  const uploads = [];
  const timers = new Set();
  const fireTimeout = () => {
    const next = [...timers].sort((a, b) => a.ms - b.ms)[0];
    assert.ok(next, "必须先设置超时");
    next.callback();
  };
  const unexpected = [];
  const logs = [];
  let initCount = 0;
  const exports = {};
  const httpsStub = {
    request(reqOptions, callback) {
      const request = new EventEmitter();
      const call = { ...reqOptions, body: "", timeoutMs: 0 };
      const callIndex = calls.push(call) - 1;
      request.write = (chunk) => { call.body += chunk.toString(); };
      request.setTimeout = (ms) => { call.timeoutMs = ms; return request; };
      request.destroy = (error) => { request.emit("error", error); };
      request.end = () => {
        const planned = plannedResponses[callIndex];
        queueMicrotask(() => {
          if (!planned) {
            const error = new Error("测试禁止未规划的 HTTPS 请求");
            unexpected.push(error);
            request.emit("error", error);
            return;
          }
          if (planned.timeout) {
            fireTimeout();
            return;
          }
          const response = new EventEmitter();
          response.statusCode = planned.status || 200;
          response.headers = {};
          callback(response);
          response.emit("data", planned.raw || Buffer.from(JSON.stringify(planned)));
          response.emit("end");
        });
      };
      return request;
    }
  };
  const sandbox = {
    exports,
    process: { env: { ...env, ...overrides }, version: process.version },
    Buffer,
    console: {
      log: (...args) => logs.push(args),
      error: (...args) => logs.push(args)
    },
    setTimeout(callback, ms) {
      const timer = { callback, ms };
      timers.add(timer);
      if (calls.length) calls[calls.length - 1].timeoutMs ||= ms;
      return timer;
    },
    clearTimeout(timer) { timers.delete(timer); },
    require(name) {
      if (name === "crypto") return crypto;
      if (name === "https") return httpsStub;
      if (name === "url") return { URL };
      if (["pngjs", "@cwasm/webp"].includes(name)) return createRequire(gatewayPath)(name);
      if (name === "wx-server-sdk") {
        return {
          DYNAMIC_CURRENT_ENV: "stub-current-env",
          getWXContext: () => ({ SOURCE: options.source || "wx_trigger,scf" }),
          async uploadFile(args) {
            uploads.push(args);
            if (options.uploadError) throw new Error(options.uploadError);
            if (options.uploadTimeout) {
              queueMicrotask(fireTimeout);
              return new Promise(() => {});
            }
            return { fileID: `cloud://stub-env/${args.cloudPath}` };
          },
          init(initOptions) {
            assert.equal(initOptions.env, "stub-current-env");
            initCount += 1;
          }
        };
      }
      if (name === "./providers/aliyun-dashscope" || name === "./providers/aliyun-config") {
        return createRequire(gatewayPath)(name);
      }
      throw new Error(`测试禁止加载未授权模块：${name}`);
    }
  };
  vm.runInNewContext(gatewaySource, sandbox, { filename: gatewayPath, timeout: 1000 });
  assert.equal(initCount, 1);
  assert.equal(typeof exports.main, "function");
  return {
    calls,
    uploads,
    async invoke(event) {
      const result = await exports.main(event, { getRemainingTimeInMillis: () => options.remainingMs || 60000 });
      assert.equal(timers.size, 0, "结束时应清理定时器");
      assert.equal(unexpected.length, 0, "不得发生未规划请求");
      assert.equal(calls.length, plannedResponses.length, "请求数必须与桩响应数量一致");
      for (const call of calls) {
        assert.ok(call.timeoutMs >= 5000 && call.timeoutMs <= 56000);
        if (call.body) {
          assert.equal(call.headers["Content-Length"], Buffer.byteLength(call.body));
        }
      }
      return result;
    }
  };
}

const succeededQuery = {
  taskKey,
  status: "succeeded",
  canDownload: true,
  describe: { safety_check: { allow: true }, cloth: { category: "上衣", sub_category: "衬衫" } }
};

const tests = [
  ["envCheck 报告 FastAPI 透明图路由与 ArcAI 视觉路由", async () => {
    const fixture = loadGateway();
    const result = await fixture.invoke({ action: "envCheck" });
    assert.equal(result.ok, true);
    assert.equal(result.missing.length, 0);
    assert.equal(result.wardrobeTransparentRoute.host, "https://api.invalid");
    assert.equal(result.wardrobeTransparentRoute.createPath, "/v1/wardrobe/transparent-tasks");
    assert.equal(result.wardrobeTransparentRoute.outputMode, "png-only");
    assert.equal(result.wardrobeVisionRoute.path, "/v1/chat/completions");
    const enabled = loadGateway({ WARDROBE_TRANSPARENT_OUTPUT_FORMAT: "webp" });
    assert.equal((await enabled.invoke({ action: "envCheck" })).wardrobeTransparentRoute.outputMode, "preserve-webp");
  }],
  ["envCheck 缺 WARDROBE_TRANSPARENT_BASE_URL 必须报告 missing", async () => {
    const fixture = loadGateway({ WARDROBE_TRANSPARENT_BASE_URL: "" });
    const result = await fixture.invoke({ action: "envCheck" });
    assert.equal(result.ok, false);
    assert.deepEqual(Array.from(result.missing), ["WARDROBE_TRANSPARENT_BASE_URL"]);
    assert.equal(result.env.WARDROBE_TRANSPARENT_BASE_URL.source, "missing");
  }],
  ["通用 chat 和 image 不再可用", async () => {
    const chatFixture = loadGateway();
    const imageFixture = loadGateway();
    const chat = await chatFixture.invoke({ action: "chat", model: "stub", messages: [{ role: "user", content: "测试" }] });
    const image = await imageFixture.invoke({ action: "image", ...imageInput });
    assert.equal(chat.error, "AI_GATEWAY_ARCAI_VISION_PURPOSE_REQUIRED");
    assert.equal(image.error, "AI_GATEWAY_UNKNOWN_ACTION:image");
    assert.equal(chatFixture.calls.length, 0);
    assert.equal(imageFixture.calls.length, 0);
  }],
  ["FastAPI 创建透明图任务返回 pending 与 taskKey", async () => {
    const fixture = loadGateway({}, [{ taskKey, status: "queued" }]);
    const result = await fixture.invoke(createInput);
    assert.equal(result.pending, true);
    assert.equal(result.taskKey, taskKey);
    assert.equal(fixture.calls[0].hostname, "api.invalid");
    assert.equal(fixture.calls[0].path, "/v1/wardrobe/transparent-tasks");
    assert.equal(fixture.calls[0].method, "POST");
    assert.match(fixture.calls[0].body, /name="item_id"\r\n\r\nitem-1/);
    assert.match(fixture.calls[0].body, /name="image_url"\r\n\r\nhttps:\/\/source\.invalid\/input\.png/);
  }],
  ["FastAPI 创建任务时保留入队前 RATE_LIMITED 业务码", async () => {
    const fixture = loadGateway({}, [{ status: 429, detail: { code: "RATE_LIMITED", message: "请求过于频繁，请稍后再试" } }]);
    assert.equal((await fixture.invoke(createInput)).error, "AI_GATEWAY_FASTAPI_RATE_LIMITED");
    assert.equal(fixture.uploads.length, 0);
  }],
  ...[["PNG", pngSample(), "png"], ...Object.entries(webpSamples).map(([format, value]) => [format, Buffer.from(value, "base64"), "webp"])]
    .map(([format, bytes, ext]) => [`开启 WebP 模式后按原格式转存 ${format}`, async () => {
      const fixture = loadGateway({ WARDROBE_TRANSPARENT_OUTPUT_FORMAT: "webp" }, [succeededQuery, { raw: bytes }]);
      const result = await fixture.invoke(pollInput);
      const expectedPath = `wardrobe-transparent/${createInput.owner}/${createInput.outputId}.${ext}`;
      assert.equal(result.fileID, `cloud://stub-env/${expectedPath}`);
      assert.equal(result.describe.cloth.sub_category, "衬衫");
      assert.equal(fixture.calls[0].path, `/v1/wardrobe/transparent-tasks/${taskKey}`);
      assert.equal(fixture.calls[1].path, `/v1/wardrobe/transparent-tasks/${taskKey}/download`);
      assert.equal(fixture.calls[1].headers.Accept, "image/webp,image/png");
      assert.equal(fixture.uploads[0].cloudPath, expectedPath);
      assert.ok(Buffer.compare(fixture.uploads[0].fileContent, bytes) === 0);
      if (ext === "png") {
        const png = PNG.sync.read(fixture.uploads[0].fileContent);
        assert.equal(png.width, 16);
        assert.equal(png.height, 16);
        assert.equal(png.data[3], 0);
        assert.equal(png.data[(8 * png.width + 8) * 4 + 3], 255);
      } else {
        const decoded = createRequire(gatewayPath)("@cwasm/webp").decode(fixture.uploads[0].fileContent);
        assert.equal(decoded.width, 16);
        assert.equal(decoded.height, 16);
        assert.equal(decoded.data[3], 0);
        assert.equal(decoded.data[(8 * decoded.width + 8) * 4 + 3], 255);
      }
    }]),
  ...Object.entries(webpSamples).map(([format, value]) => [`默认模式将 ${format} 转成透明 PNG`, async () => {
    const fixture = loadGateway({}, [succeededQuery, { raw: Buffer.from(value, "base64") }]);
    const result = await fixture.invoke(pollInput);
    assert.equal(result.fileID, expectedFileID);
    const png = PNG.sync.read(fixture.uploads[0].fileContent);
    assert.equal(png.width, 16);
    assert.equal(png.height, 16);
    assert.equal(png.data[3], 0);
    assert.equal(png.data[(8 * png.width + 8) * 4 + 3], 255);
  }]),
  ["ArcAI 识别走独立 Key、配置模型和同一个 API 根地址", async () => {
    const fixture = loadGateway({}, [{ choices: [{ message: { content: "stub-vision" } }] }]);
    const result = await fixture.invoke(visionInput);
    assert.equal(result.content, "stub-vision");
    const call = fixture.calls[0];
    assert.equal(call.hostname, "api.example.com");
    assert.equal(call.path, "/v1/chat/completions");
    assert.equal(call.method, "POST");
    assert.equal(call.headers.Authorization, `Bearer ${env.ARCAI_VISION_API_KEY}`);
    const body = JSON.parse(call.body);
    assert.equal(body.model, env.ARCAI_VISION_MODEL);
    assert.equal(body.messages[0].content[0].image_url.url, resultUrl);
    assert.equal(fixture.uploads.length, 0);
  }],
  ["配置 ARCAI_HOST 时走自定义 HTTPS OpenAI 兼容端点", async () => {
    const fixture = loadGateway(
      { ARCAI_HOST: "https://vision.example.com/openai/v1/" },
      [{ choices: [{ message: { content: "custom-vision" } }] }]
    );
    const result = await fixture.invoke(visionInput);
    assert.equal(result.content, "custom-vision");
    assert.equal(fixture.calls[0].hostname, "vision.example.com");
    assert.equal(fixture.calls[0].path, "/openai/v1/chat/completions");
  }],
  ["未配置 ARCAI_HOST 直接拒绝", async () => {
    const fixture = loadGateway({ ARCAI_HOST: "" }, []);
    const result = await fixture.invoke(visionInput);
    assert.equal(result.error, "AI_GATEWAY_MISSING_ENV_ARCAI_HOST");
    assert.equal(fixture.calls.length, 0);
  }],
  ["免 wardrobe-api 阿里云直连模式 envCheck 与异步 submit 路由正常", async () => {
    const aliyunEnv = {
      WARDROBE_TRANSPARENT_PROVIDER: "aliyun-dashscope",
      WARDROBE_TRANSPARENT_BASE_URL: "",
      RELAY_SIGNING_SECRET: "",
      ALIYUN_IMAGE_BASE_URL: "https://api.example.com/v1/services/aigc/image2image/image-synthesis",
      ALIYUN_TASK_BASE_URL: "https://api.example.com/v1/tasks",
      ALIYUN_API_KEY: "stub-aliyun-key",
      ALIYUN_IMAGE_MODEL: "wanx-v1"
    };
    const checkFixture = loadGateway(aliyunEnv);
    const report = await checkFixture.invoke({ action: "envCheck" });
    assert.equal(report.ok, true);
    assert.equal(report.wardrobeTransparentRoute.provider, "aliyun-dashscope");
    assert.equal(report.wardrobeTransparentRoute.alphaMode, "auto-key");

    const submitFixture = loadGateway(aliyunEnv, [
      { output: { task_id: "dash-task-e2e-001", task_status: "PENDING" } }
    ]);
    const submitted = await submitFixture.invoke(createInput);
    assert.equal(submitted.pending, true);
    assert.equal(submitted.taskKey, "dash-task-e2e-001");
    assert.equal(submitFixture.calls[0].headers["X-DashScope-Async"], "enable");
  }],
  ["非 HTTPS 的 ARCAI_HOST 直接拒绝", async () => {
    const fixture = loadGateway({ ARCAI_HOST: "http://vision.example.com/v1" }, []);
    const result = await fixture.invoke(visionInput);
    assert.equal(result.error, "AI_GATEWAY_INVALID_ENV_ARCAI_HOST");
    assert.equal(fixture.calls.length, 0);
  }],
  ...[createInput, visionInput].map((event) => [`${event.purpose} 拒绝小程序直调`, async () => {
    const fixture = loadGateway({}, [], { source: "wx_client" });
    const result = await fixture.invoke(event);
    assert.equal(result.error, "AI_GATEWAY_ARCAI_INTERNAL_ONLY");
  }]),
  ...[
    ["全不透明", pngSample("opaque"), "AI_GATEWAY_ARCAI_ALPHA_INVALID"],
    ["全透明", pngSample("empty"), "AI_GATEWAY_ARCAI_ALPHA_INVALID"],
    ["背景一角不透明", pngSample("bad-corner"), "AI_GATEWAY_ARCAI_ALPHA_INVALID"],
    ["未知格式", Buffer.from("not an image"), "AI_GATEWAY_ARCAI_IMAGE_FORMAT"],
    ["截断 PNG", pngSample().subarray(0, 35), "AI_GATEWAY_ARCAI_IMAGE_INVALID"]
  ].map(([label, bytes, expectedError]) => [`FastAPI 下载${label}时拒绝且不转存`, async () => {
    const fixture = loadGateway({}, [succeededQuery, { raw: bytes }]);
    const result = await fixture.invoke(pollInput);
    assert.equal(result.error, expectedError);
    assert.equal(fixture.uploads.length, 0);
  }]),
  ...[["失败", { uploadError: "mock storage outage" }, "FAILED"], ["超时", { uploadTimeout: true }, "TIMEOUT"]]
    .map(([label, options, code]) => [`透明图转存${label}返回明确错误`, async () => {
      const fixture = loadGateway({}, [succeededQuery, { raw: pngSample() }], options);
      const result = await fixture.invoke(pollInput);
      assert.equal(result.error, `AI_GATEWAY_FASTAPI_UPLOAD_${code}`);
      assert.equal(fixture.uploads.length, 1);
    }]),
  ["预算不足不发请求", async () => {
    const fixture = loadGateway({}, [], { remainingMs: 12000 });
    const result = await fixture.invoke(createInput);
    assert.equal(result.error, "AI_GATEWAY_NO_TIME_BUDGET");
  }],
  ["ping 返回有效 build，空配置也不发请求", async () => {
    const fixture = loadGateway(Object.fromEntries(Object.keys(env).map((key) => [key, ""])));
    const result = await fixture.invoke({ action: "ping" });
    assert.equal(result.ok, true);
    assert.equal(result.pong, true);
    assert.match(result.build, /^2026-\d{2}-\d{2}\.\d+$/);
    assert.equal(result.node, process.version);
    assert.ok(Number.isFinite(result.ts));
  }]
];

(async () => {
  console.log(`业务入口：${gatewayPath}`);
  console.log(`运行时：${process.execPath} (${process.version})`);
  let failed = 0;
  for (const [name, run] of tests) {
    try {
      await run();
      console.log(`PASS ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}`);
      console.error(error.stack || error);
    }
  }
  console.log(`结果：${tests.length - failed}/${tests.length} 通过，${failed} 失败；HTTPS 全量桩替换，无真实网络请求。`);
  process.exitCode = failed ? 1 : 0;
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
