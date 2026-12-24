"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const { mergeWardrobeAiResult } = require("../../miniprogram/utils/cloud");

const owner = "stub-user";
const env = "stub-env";
const sourceFile = (name) => `cloud://${env}/wardrobe-items/${owner}/${name}.jpg`;
const transparentFile = (id) => `cloud://${env}/wardrobe-transparent/${owner}/${id}.png`;
const subject = { 品类: "下装", 细分款式: "半身裙" };
const approved = { safety_check: { allow: true }, cloth: { category: "下装", sub_category: "半身裙", color: ["棕色"] } };
const urlFor = (fileID) => `https://storage.invalid/${fileID.split("/").pop()}`;
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};

function makeItem(id, fields = {}) {
  return {
    _id: id, _openid: owner, aiPipeline: "arcai-transparent-v1", aiTaskVersion: `${id}-v1`,
    sourceImage: sourceFile(id), mattingStage: "precheck", mattingStatus: "processing",
    mattingRequestedAt: "2026-01-01T00:00:00.000Z", aiTaskClaim: "", mattingLockedAt: "",
    image: "", processedImage: "", cutoutImage: "", ...fields
  };
}

function matches(record, condition) {
  if (condition.or) return condition.or.some((expr) => matches(record, expr));
  if (condition.and) return condition.and.every((expr) => matches(record, expr));
  return Object.entries(condition).every(([key, condition]) => {
    const value = record[key];
    if (condition === null || typeof condition !== "object") return value === condition;
    switch (condition.op) {
      case "eq": return value instanceof Date && condition.value instanceof Date
        ? value.getTime() === condition.value.getTime()
        : value === condition.value;
      case "neq": return value !== undefined && value !== condition.value;
      case "exists": return Object.hasOwn(record, key) === condition.value;
      case "in": return condition.value.includes(value);
      case "lte": return value !== undefined && value <= condition.value;
      case "gte": return value !== undefined && value >= condition.value;
      default: throw new Error(`Unexpected query operator ${condition.op}`);
    }
  });
}

function loadFunction(name, cloud) {
  const filename = path.resolve(__dirname, `../../cloudfunctions/${name}/index.js`);
  const exports = {};
  const rejectNetwork = () => { throw new Error("Unexpected outgoing network request"); };
  vm.runInNewContext(fs.readFileSync(filename, "utf8"), {
    exports, process: { env: {} }, Buffer, setTimeout, clearTimeout,
    console: { log() {}, warn() {}, error() {} },
    require(id) {
      if (id === "wx-server-sdk") return cloud;
      if (id === "url" || id === "crypto") return require(id);
      if (id === "http" || id === "https") return { request: rejectNetwork, get: rejectNetwork };
      throw new Error(`Unexpected module ${id}`);
    }
  }, { filename });
  return exports.main;
}

function fixture(initialItems, options = {}) {
  const records = new Map(initialItems.map((item) => [item._id, structuredClone(item)]));
  const calls = [];
  const context = { OPENID: owner, ENV: env, SOURCE: "wx_client" };
  const command = Object.fromEntries(["eq", "neq", "exists", "in", "lte", "gte", "set"].map((op) => [op, (value) => ({ op, value })]));
  command.or = (or) => ({ or });
  command.and = (and) => ({ and });
  const collection = {
    doc(id) { return { get: async () => ({ data: structuredClone(records.get(id)) }) }; },
    where(condition) {
      const selected = () => [...records.values()].filter((record) => matches(record, condition));
      return {
        orderBy(key) {
          return { limit: (limit) => ({ get: async () => ({ data: structuredClone(selected()
            .sort((a, b) => String(a[key]).localeCompare(String(b[key]))).slice(0, limit)) }) }) };
        },
        async update({ data }) {
          const matching = selected();
          const fields = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, value?.op === "set" ? value.value : value]));
          for (const record of matching) Object.assign(record, structuredClone(fields));
          return { stats: { updated: matching.length } };
        }
      };
    }
  };
  const sharedCloud = {
    init() {},
    async getTempFileURL({ fileList }) {
      return { fileList: fileList.map((fileID) => ({ fileID, tempFileURL: urlFor(fileID) })) };
    },
    async downloadFile({ fileID }) {
      return { fileContent: Buffer.from(`fixture-image:${fileID}`), contentType: "image/png" };
    }
  };
  const callGateway = async (call, precheck) => {
    calls.push(call);
    if (call.data.action === "wardrobeTransparent") {
      await options.beforeGenerate?.(call);
      if (options.generate) return { result: options.generate(call) };
      if (!call.data.taskKey) {
        return { result: { pending: true, taskKey: "a".repeat(64), status: "queued" } };
      }
      return { result: { fileID: transparentFile(call.data.outputId), describe: approved } };
    }
    assert.equal(call.data.action, "chat");
    assert.equal(call.data.purpose, "wardrobe-vision");
    const output = precheck ? (options.precheck?.(call) || { allow: true, cloth_subject: subject }) :
      (options.vision?.(call) || approved);
    return { result: output.error ? output : { content: JSON.stringify(output) } };
  };
  const parse = loadFunction("aiClothParse", {
    ...sharedCloud, getWXContext: () => ({ ...context, SOURCE: "wx_client,scf" }),
    callFunction: (call) => callGateway(call, false)
  });
  const main = loadFunction("wardrobeMatting_Worker", {
    ...sharedCloud, getWXContext: () => context, database: () => ({ command, collection: () => collection }),
    async callFunction(call) {
      if (call.name === "aiGateway") return callGateway(call, true);
      assert.equal(call.name, "aiClothParse");
      assert.equal(call.data.purpose, "wardrobe-vision");
      calls.push(call);
      return { result: await parse(call.data) };
    }
  });
  const advanceEvent = (id) => ({ itemId: id, version: records.get(id).aiTaskVersion, stage: records.get(id).mattingStage });
  return {
    main, calls, context, records, advanceEvent,
    step: async (id) => (await main(advanceEvent(id))).results?.[0],
    retry: async (id, version, override = {}) => {
      const { sourceImage, updatedAt } = records.get(id);
      const snapshotTime = updatedAt instanceof Date ? updatedAt.toISOString() : String(updatedAt || "");
      return (await main({ itemId: id, action: "retry", version, sourceImage, updatedAt: snapshotTime, ...override })).results?.[0];
    },
    scan: async () => {
      Object.assign(context, { SOURCE: "wx_trigger", OPENID: "" });
      return main();
    }
  };
}

function readyToRecognize(id, fields = {}) {
  const image = transparentFile("a".repeat(32));
  return makeItem(id, {
    mattingStage: "recognize", mattingStatus: "done", precheckClothSubject: subject,
    aiTransparentVerified: true, aiRecognitionStatus: "processing", cutoutStatus: "done",
    image, processedImage: image, cutoutImage: image, ...fields
  });
}

test("Worker checks ownership and gets both the transparent PNG and attributes from FastAPI", async () => {
  const fx = fixture([makeItem("skirt")]);
  assert.equal((await fx.step("skirt")).advanced, "generate");
  assert.equal(fx.calls.length, 0);
  assert.equal((await fx.step("skirt")).advanced, "generate");
  assert.equal(fx.records.get("skirt").mattingJobId, "a".repeat(64));
  assert.equal((await fx.step("skirt")).advanced, "done");
  assert.equal(fx.calls.length, 2);
  assert.equal(fx.calls[0].data.image_url, urlFor(sourceFile("skirt")));
  assert.equal(fx.calls[0].data.taskKey, "");
  assert.equal(fx.calls[1].data.taskKey, "a".repeat(64));
  assert.equal(fx.calls[1].data.image_url, "");
  const item = fx.records.get("skirt");
  assert.equal(item.cutoutImage, item.processedImage);
  assert.equal(item.category, "bottoms");
  assert.equal(item.aiRecognitionStatus, "done");
});

test("two invocations claim a generation only once and cannot overwrite a replaced image", async () => {
  const entered = deferred();
  const finish = deferred();
  const fx = fixture([makeItem("skirt", { mattingStage: "generate" })], {
    beforeGenerate: () => { entered.resolve(); return finish.promise; }
  });
  const event = fx.advanceEvent("skirt");
  const first = fx.main(event);
  await entered.promise;
  assert.equal((await fx.main(event)).results[0].error, "WORKER_STALE_TASK");
  const replacement = makeItem("skirt", { sourceImage: sourceFile("replacement"), aiTaskVersion: "replacement" });
  fx.records.set("skirt", replacement);
  finish.resolve();
  const response = await first;
  assert.equal(response.processed, 0);
  assert.equal(response.error || response.results?.[0]?.error, "WORKER_STALE_TASK");
  assert.deepEqual(fx.records.get("skirt"), replacement);
  assert.equal(fx.calls.length, 1);
});

test("recognition timeout retries the same file without repeating paid generation", async () => {
  let attempts = 0;
  const item = readyToRecognize("skirt", { updatedAt: "2026-01-01T00:00:00.000Z" });
  const fx = fixture([item], { vision: () => ++attempts === 1 ? { error: "AI_GATEWAY_ARCAI_TIMEOUT" } : approved });
  assert.equal((await fx.step("skirt")).error, "AI_GATEWAY_ARCAI_TIMEOUT");
  assert.equal(fx.records.get("skirt").aiFailedStage, "recognize");
  assert.equal((await fx.retry("skirt", "old-version")).error, "WORKER_STALE_TASK");
  const failedVersion = fx.records.get("skirt").aiTaskVersion;
  assert.equal((await fx.retry("skirt", failedVersion, { sourceImage: sourceFile("replacement") })).error, "WORKER_STALE_TASK");
  assert.equal((await fx.retry("skirt", failedVersion, { updatedAt: "stale" })).error, "WORKER_STALE_TASK");
  const retry = await fx.retry("skirt", failedVersion);
  assert.equal(retry.step, "recognize");
  assert.notEqual(retry.version, failedVersion);
  assert.equal((await fx.retry("skirt", failedVersion)).error, "WORKER_STALE_TASK");
  assert.equal((await fx.step("skirt")).advanced, "done");
  const recognitions = fx.calls.filter((call) => call.name === "aiClothParse");
  assert.equal(recognitions.length, 2);
  assert.ok(recognitions.every((call) => call.data.fileID === item.cutoutImage));
  assert.equal(fx.calls.some((call) => call.data.action === "wardrobeTransparent"), false);
});

test("skirt turning into top clears the bad asset and retries generation", async () => {
  const item = readyToRecognize("skirt");
  const fx = fixture([item], { vision: () => ({ ...approved, cloth: { category: "上衣", sub_category: "长袖上衣" } }) });
  assert.equal((await fx.step("skirt")).error, "WORKER_TRANSPARENT_SUBJECT_MISMATCH");
  assert.equal(fx.records.get("skirt").cutoutImage, "");
  assert.equal(fx.records.get("skirt").aiTransparentVerified, false);
  assert.equal((await fx.retry("skirt", item.aiTaskVersion)).step, "generate");
  assert.equal((await fx.step("skirt")).advanced, "generate");
  assert.equal((await fx.step("skirt")).advanced, "done");
  assert.notEqual(fx.records.get("skirt").cutoutImage, item.cutoutImage);
});

test("generate failure retry keeps the same upstream task id", async () => {
  const jobId = "b".repeat(64);
  const item = makeItem("skirt", {
    mattingStage: "failed", aiFailedStage: "generate", mattingStatus: "failed",
    mattingJobId: jobId, mattingJobSubmittedAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  });
  const fx = fixture([item]);
  assert.equal((await fx.retry("skirt", item.aiTaskVersion)).step, "generate");
  // 重试不得清空任务号，否则上游会当成另一张图重新建任务并重复计费。
  assert.equal(fx.records.get("skirt").mattingJobId, jobId);
  assert.equal((await fx.step("skirt")).advanced, "done");
  const generateCalls = fx.calls.filter((call) => call.data.action === "wardrobeTransparent");
  assert.equal(generateCalls.length, 1);
  assert.equal(generateCalls[0].data.taskKey, jobId);
});

test("recreate requires confirmation and reuses the same attempt after a lost reply", async () => {
  const key = "d".repeat(64);
  const item = makeItem("retry", {
    mattingStage: "failed", aiFailedStage: "generate", mattingJobId: key, mattingErrorCode: "AI_GATEWAY_FASTAPI_NEED_GENERATE"
  });
  let calls = 0;
  const fx = fixture([item], { generate: () => ++calls === 1 ? { error: "AI_GATEWAY_FASTAPI_TIMEOUT" } : { pending: true, taskKey: key } });
  assert.equal((await fx.retry("retry", item.aiTaskVersion)).error, "WORKER_RECREATE_CONFIRMATION_REQUIRED");
  assert.equal(fx.calls.length, 0);
  const retry = await fx.retry("retry", item.aiTaskVersion, { confirmRecreate: true });
  assert.equal((await fx.step("retry")).error, "AI_GATEWAY_FASTAPI_TIMEOUT");
  assert.equal((await fx.retry("retry", retry.version)).ok, true);
  assert.equal((await fx.step("retry")).advanced, "generate");
  assert.ok(fx.calls.every(({ data }) => data.mode === "recreate" && data.attemptId === retry.version &&
    data.taskKey === key && data.image_url === urlFor(item.sourceImage)));
  assert.equal(fx.records.get("retry").aiGenerateMode, "");
});

test("replacement image starts a distinct upstream task without changing wardrobe item id", async () => {
  const revision = "edit-1796993112359-abc123";
  const fx = fixture([makeItem("skirt", { sourceImage: sourceFile(revision), aiSourceRevision: revision })]);
  await fx.step("skirt");
  await fx.step("skirt");
  assert.equal(fx.calls[0].data.itemId, `skirt:${revision}`);
  assert.equal(fx.records.get("skirt")._id, "skirt");
});

test("expired generation lock fails without automatic paid replay", async () => {
  const item = makeItem("skirt", { mattingStage: "generating", mattingLockedAt: "2026-01-01T00:00:00.000Z" });
  const fx = fixture([item]);
  assert.equal((await fx.step("skirt")).error, "WORKER_STAGE_INTERRUPTED");
  assert.equal(fx.records.get("skirt").aiFailedStage, "generate");
  assert.equal(fx.calls.length, 0);
  assert.equal((await fx.retry("skirt", item.aiTaskVersion)).step, "generate");
  assert.equal((await fx.step("skirt")).advanced, "generate");
  assert.equal((await fx.step("skirt")).advanced, "done");
});

test("cloud result merge rejects stale images and only exposes verified transparent images", () => {
  const original = {
    id: "wardrobe-item", sourceImage: sourceFile("new-image"), aiPipeline: "arcai-transparent-v1",
    aiTaskVersion: "new-version", aiTransparentVerified: false, mattingStage: "precheck", _aiCloudUpdatedAt: "2026-01-01T00:00:05.000Z"
  };
  const stale = mergeWardrobeAiResult(original, {
    ...original, sourceImage: sourceFile("old-image"), processedImage: transparentFile("a".repeat(32)),
    cutoutImage: transparentFile("a".repeat(32)), aiTransparentVerified: true, mattingStage: "done",
    _aiCloudUpdatedAt: "2026-01-01T00:00:06.000Z"
  });
  assert.equal(stale, original);
  const nonArc = mergeWardrobeAiResult(original, {
    ...original, aiPipeline: "", _aiCloudUpdatedAt: "2026-01-01T00:00:06.000Z"
  });
  assert.equal(nonArc, original);
  const old = mergeWardrobeAiResult(original, {
    ...original, _aiCloudUpdatedAt: "2026-01-01T00:00:04.000Z", mattingStage: "done"
  });
  assert.equal(old, original);
  const completed = mergeWardrobeAiResult(original, {
    ...original, aiTransparentVerified: true, mattingStage: "done", cutoutStatus: "done",
    aiRecognitionStatus: "done", cutoutImage: transparentFile("b".repeat(32)),
    processedImage: transparentFile("b".repeat(32)), _aiCloudUpdatedAt: "2026-01-01T00:00:06.000Z"
  });
  assert.equal(completed.cutoutImage, completed.processedImage);
  assert.equal(completed.aiTransparentVerified, true);
  assert.equal(completed._aiCloudUpdatedAt, "2026-01-01T00:00:06.000Z");
});

test("retry snapshot accepts Date and ISO timestamps and requires an exact current snapshot", async () => {
  const failed = makeItem("date-retry", {
    updatedAt: new Date("2026-01-01T00:00:00.000Z"), mattingStage: "failed",
    mattingStatus: "failed", aiFailedStage: "precheck", mattingErrorCode: "WORKER_PRECHECK_FAILED"
  });
  const fx = fixture([failed]);
  const version = failed.aiTaskVersion;
  assert.equal((await fx.retry("date-retry", version, { updatedAt: "2026-01-01T00:00:01.000Z" })).error, "WORKER_STALE_TASK");
  assert.equal((await fx.retry("date-retry", version, { sourceImage: sourceFile("replaced") })).error, "WORKER_STALE_TASK");
  assert.equal((await fx.retry("date-retry", version, { updatedAt: "" })).error, "WORKER_STALE_TASK");
  assert.equal((await fx.retry("date-retry", version)).step, "precheck");
});

test("FastAPI and legacy recognition safety rejections require a replacement", async () => {
  const original = makeItem("original", { mattingStage: "generate", mattingJobId: "c".repeat(64) });
  const generated = readyToRecognize("generated");
  const fx = fixture([original, generated], {
    generate: () => ({ error: "AI_GATEWAY_FASTAPI_SAFETY_REJECTED" }), vision: () => ({ safety_check: { allow: false } })
  });
  assert.equal((await fx.step("original")).error, "AI_GATEWAY_FASTAPI_SAFETY_REJECTED");
  assert.equal((await fx.retry("original", original.aiTaskVersion)).error, "WORKER_REPLACE_IMAGE_REQUIRED");
  assert.equal((await fx.step("generated")).error, "AI_CLOTH_PARSE_SAFETY_REJECTED");
  assert.equal((await fx.retry("generated", generated.aiTaskVersion)).error, "WORKER_REPLACE_IMAGE_REQUIRED");
});

test("timer processes three independent images concurrently and leaves further work queued", async () => {
  let inFlight = 0;
  const started = deferred();
  const release = deferred();
  const items = Array.from({ length: 4 }, (_, i) => makeItem(`item-${i}`, { mattingStage: "generate" }));
  const fx = fixture(items, { beforeGenerate: () => { if (++inFlight === 3) started.resolve(); return release.promise; } });
  const tick = fx.scan();
  await started.promise;
  assert.equal(inFlight, 3);
  assert.equal(fx.records.get("item-3").mattingStage, "generate");
  release.resolve();
  assert.equal((await tick).processed, 3);
});

test("timer leaves recently created legacy tasks untouched", async () => {
  const items = Array.from({ length: 3 }, (_, i) => makeItem(`arc-${i}`, { mattingStage: "generate" }));
  const legacy = { _id: "legacy", _openid: owner, sourceImage: sourceFile("legacy"), processedImage: sourceFile("legacy-white"), mattingStatus: "done", aiRecognitionStatus: "processing", updatedAt: new Date().toISOString() };
  const fx = fixture(items.concat(legacy));
  assert.equal((await fx.scan()).processed, 3);
  assert.equal(fx.calls.filter((call) => call.data.action === "wardrobeTransparent").length, 3);
  assert.deepEqual(fx.records.get("legacy"), legacy);
});

test("timer does not replay long-stalled legacy tasks or reserve a slot for them", async () => {
  const items = Array.from({ length: 3 }, (_, i) => makeItem(`arc-${i}`, { mattingStage: "generate" }));
  const old = [
    { _id: "old-matting", _openid: owner, sourceImage: sourceFile("old-matting"), mattingStatus: "processing", mattingStage: "prechecking", updatedAt: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString() },
    { _id: "old-vision", _openid: owner, processedImage: sourceFile("old-white"), mattingStatus: "done", aiRecognitionStatus: "processing" }
  ];
  const fx = fixture(items.concat(old));
  assert.equal((await fx.scan()).processed, 3);
  assert.equal(fx.calls.length, 3);
  assert.ok(fx.calls.every((call) => call.data.action === "wardrobeTransparent"));
  for (const item of old) assert.deepEqual(fx.records.get(item._id), item);
});

test("legacy items are rejected explicitly (no auto-conversion)", async () => {  const old = {
    _id: "old", _openid: owner, sourceImage: sourceFile("old"), mattingStatus: "processing",
    mattingStage: "precheck", updatedAt: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
  };
  const recent = { ...old, _id: "recent", sourceImage: sourceFile("recent"), updatedAt: new Date().toISOString() };
  const fx = fixture([old, recent]);
  const skipped = await fx.main({ itemId: "old" });
  assert.equal(skipped.error, "WORKER_UNSUPPORTED_PIPELINE");
  assert.equal(skipped.processed, 0);
  const retry = await fx.main({
    itemId: "recent", action: "retry", version: "",
    sourceImage: recent.sourceImage, updatedAt: recent.updatedAt
  });
  assert.equal(retry.error, "WORKER_UNSUPPORTED_PIPELINE");
  assert.deepEqual(fx.records.get("old"), old);
  assert.deepEqual(fx.records.get("recent"), recent);
  assert.equal(fx.calls.length, 0);
});

test("a client cannot run a global scan or process another account's clothing", async () => {
  const fx = fixture([makeItem("private")]);
  assert.equal((await fx.main()).error, "WORKER_TIMER_ONLY");
  fx.context.OPENID = "other-user";
  assert.equal((await fx.main({ itemId: "private" })).error, "WORKER_ITEM_NOT_OWNED");
  assert.equal(fx.calls.length, 0);
});

// ───────────── 单品名称：脏标题必须被识别结果覆盖 ─────────────
// 历史缺陷：Worker 只认「空」或 /^新录入/，而前端建库会把 kind 枚举（Top/Bottom/...）
// 写进 title，脏标题一旦落库就永久固化，AI 识别结果再也覆盖不回来。
// 判据必须与前端 miniprogram/pages/wardrobe/index.js 的 isAutoGeneratedItemTitle 对齐。

test("recognition overwrites a title polluted by the kind enum", async () => {
  const item = readyToRecognize("skirt", { title: "Top", category: "bottoms", kind: "Bottom" });
  const fx = fixture([item]);
  assert.equal((await fx.step("skirt")).advanced, "done");
  const done = fx.records.get("skirt");
  assert.equal(done.category, "bottoms");
  assert.equal(done.subCategory, "半身裙");
  assert.equal(done.title, "棕色半身裙");
});

test("recognition overwrites every kind enum value used as a title", async () => {
  for (const title of ["Top", "Bottom", "Dress", "Outer", "Shoes", "Item"]) {
    const fx = fixture([readyToRecognize(`item-${title}`, { title })]);
    assert.equal((await fx.step(`item-${title}`)).advanced, "done");
    assert.equal(fx.records.get(`item-${title}`).title, "棕色半身裙", `title=${title} 应被覆盖`);
  }
});

test("recognition overwrites empty and 新录入 titles", async () => {
  // id 必须是 ASCII：makeItem 的 sourceImage 路径要过 isOwnedInput 的正则校验。
  const cases = [["empty", ""], ["new-tops", "新录入上装"], ["new-bottoms", "新录入下装"], ["label", "下装"]];
  for (const [id, title] of cases) {
    const fx = fixture([readyToRecognize(id, { title })]);
    assert.equal((await fx.step(id)).advanced, "done");
    assert.equal(fx.records.get(id).title, "棕色半身裙", `title=${JSON.stringify(title)} 应被覆盖`);
  }
});

test("recognition keeps a user supplied title", async () => {
  const fx = fixture([readyToRecognize("skirt", { title: "我的通勤战裙" })]);
  assert.equal((await fx.step("skirt")).advanced, "done");
  const done = fx.records.get("skirt");
  assert.equal(done.subCategory, "半身裙");
  assert.equal(done.title, "我的通勤战裙");
});

test("transient poll errors keep generate stage and complete with webp output", async () => {
  const jobId = "e".repeat(64);
  const webpFile = transparentFile("f".repeat(32)).replace(/\.png$/, ".webp");
  const item = makeItem("poll-retry", {
    mattingStage: "generate",
    mattingJobId: jobId,
    mattingJobSubmittedAt: new Date().toISOString()
  });
  let calls = 0;
  const fx = fixture([item], {
    generate: () => {
      calls += 1;
      if (calls === 1) return { error: "AI_GATEWAY_FASTAPI_HTTP_502" };
      if (calls === 2) return { error: "AI_GATEWAY_FASTAPI_TIMEOUT" };
      return { fileID: webpFile, describe: approved };
    }
  });

  const r1 = await fx.step("poll-retry");
  assert.equal(r1.ok, true);
  assert.equal(r1.advanced, "generate");
  assert.equal(r1.transientError, "AI_GATEWAY_FASTAPI_HTTP_502");
  assert.equal(fx.records.get("poll-retry").mattingStage, "generate");
  assert.equal(fx.records.get("poll-retry").mattingJobId, jobId);
  assert.equal(fx.records.get("poll-retry").mattingLockedAt, "");

  const r2 = await fx.step("poll-retry");
  assert.equal(r2.ok, true);
  assert.equal(r2.advanced, "generate");
  assert.equal(r2.transientError, "AI_GATEWAY_FASTAPI_TIMEOUT");

  const r3 = await fx.step("poll-retry");
  assert.equal(r3.ok, true);
  assert.equal(r3.advanced, "done");
  assert.equal(fx.records.get("poll-retry").cutoutImage, webpFile);
  assert.equal(fx.records.get("poll-retry").mattingStatus, "done");
});

test("transient poll error fails once max poll window expires", async () => {
  const jobId = "1".repeat(64);
  const expiredAt = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const item = makeItem("poll-expired", {
    mattingStage: "generate",
    mattingJobId: jobId,
    mattingJobSubmittedAt: expiredAt
  });
  const fx = fixture([item], { generate: () => ({ error: "AI_GATEWAY_FASTAPI_TIMEOUT" }) });
  const r = await fx.step("poll-expired");
  assert.equal(r.ok, false);
  assert.equal(r.error, "AI_GATEWAY_FASTAPI_TIMEOUT");
  assert.equal(fx.records.get("poll-expired").mattingStage, "failed");
});

test("only a confirmed pre-enqueue rate limit retries ordinary creation within the time window", async () => {
  const createdAt = new Date();
  const cases = [
    { id: "known-limit", code: "RATE_LIMITED", retries: true },
    { id: "expired-limit", code: "RATE_LIMITED", at: new Date(Date.now() - 15 * 60 * 1000) },
    { id: "undated-limit", code: "RATE_LIMITED", at: "invalid" },
    { id: "recreate-limit", code: "RATE_LIMITED", mode: "recreate" },
    { id: "raw-429", code: "HTTP_429" },
    { id: "raw-503", code: "HTTP_503" },
    { id: "create-timeout", code: "TIMEOUT" },
    { id: "create-uncertain", code: "GENERATION_UNCERTAIN" }
  ];
  for (const { id, code, mode, at = createdAt, retries = false } of cases) {
    const item = makeItem(id, {
      mattingStage: "generate", mattingRequestedAt: at,
      ...(mode ? { aiGenerateMode: mode, mattingJobId: "e".repeat(64), aiGenerateAttemptId: "f".repeat(32) } : {})
    });
    const error = `AI_GATEWAY_FASTAPI_${code}`;
    const fx = fixture([item], { generate: () => ({ error }) });
    const result = await fx.step(id);
    assert.equal(result.ok, retries, id);
    assert.equal(fx.records.get(id).mattingStage, retries ? "generate" : "failed", id);
    assert.equal(retries ? result.transientError : result.error, error, id);
    assert.equal(fx.calls.length, 1, id);
  }
});

test("legacy recognition reads a verified WebP without submitting a new generation", async () => {
  const webpFile = transparentFile("f".repeat(32)).replace(/\.png$/, ".webp");
  const fx = fixture([readyToRecognize("legacy-webp", {
    image: webpFile, cutoutImage: webpFile, processedImage: webpFile
  })]);
  assert.equal((await fx.step("legacy-webp")).advanced, "done");
  assert.equal(fx.records.get("legacy-webp").cutoutImage, webpFile);
  assert.equal(fx.calls[0].name, "aiClothParse");
  assert.equal(fx.calls[1].data.messages[0].content[1].image_url.url, urlFor(webpFile));
  assert.equal(fx.calls.some((call) => call.data.action === "wardrobeTransparent"), false);
});

test("home canvas and picker accept verified PNG/WebP and reject other or unverified sources", () => {
  const filename = path.resolve(__dirname, "../../miniprogram/pages/home/index.js");
  const requirePageModule = require("node:module").createRequire(filename);
  const home = vm.runInNewContext(fs.readFileSync(filename, "utf8") +
    "\n;({ getWardrobePreviewSource, buildHomeCanvasPickerItems, buildCanvasSelectionPatch });", {
    getApp: () => ({}), Page() {}, require: requirePageModule
  }, { filename });
  const png = transparentFile("a".repeat(32));
  const makeReady = (id, file, fields = {}) => ({
    id, category: "tops", aiPipeline: "arcai-transparent-v1", aiTransparentVerified: true,
    mattingStage: "done", aiRecognitionStatus: "done", cutoutStatus: "done",
    cutoutImage: file, processedImage: file, ...fields
  });
  const items = [
    makeReady("png", png),
    makeReady("webp", png.replace(/\.png$/, ".webp")),
    makeReady("jpg", png.replace(/\.png$/, ".jpg")),
    makeReady("unverified", png, { aiTransparentVerified: false }),
    makeReady("not-done", png, { mattingStage: "generate" }),
    makeReady("mismatched", png, { processedImage: sourceFile("original") })
  ];
  assert.deepEqual(Array.from(home.buildHomeCanvasPickerItems(items, ""), ({ id }) => id), ["png", "webp"]);
  for (const item of items) {
    const expected = ["png", "webp"].includes(item.id);
    assert.equal(home.getWardrobePreviewSource(item), expected ? item.cutoutImage : "", item.id);
    assert.equal(Boolean(home.buildCanvasSelectionPatch(item, {})), expected, item.id);
  }
});
