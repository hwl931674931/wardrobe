"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { EventEmitter } = require("node:events");
const { URL } = require("node:url");
const { createRequire } = require("node:module");

const rootDir = path.resolve(__dirname, "../..");

function loadVmModule(relPath, { env = {}, mocks = {} } = {}) {
  const fullPath = path.join(rootDir, relPath);
  const source = fs.readFileSync(fullPath, "utf8");
  const mod = { exports: {} };
  const localRequire = createRequire(fullPath);
  const sandbox = {
    exports: mod.exports,
    module: mod,
    process: { env: { ...env }, version: process.version },
    Buffer,
    console: { log() {}, warn() {}, error() {} },
    setTimeout,
    clearTimeout,
    require(name) {
      if (Object.prototype.hasOwnProperty.call(mocks, name)) {
        return mocks[name];
      }
      if (name === "crypto") return crypto;
      if (name === "url") return { URL };
      return localRequire(name);
    }
  };
  vm.runInNewContext(source, sandbox, { filename: fullPath, timeout: 2000 });
  return mod.exports;
}

function createHttpsStub(handler) {
  const calls = [];
  return {
    calls,
    request(reqOptions, callback) {
      const req = new EventEmitter();
      const call = { ...reqOptions, body: "" };
      calls.push(call);
      req.write = (chunk) => { call.body += chunk.toString(); };
      req.setTimeout = () => req;
      req.destroy = (err) => req.emit("error", err);
      req.end = () => {
        queueMicrotask(() => {
          const planned = handler(call);
          const res = new EventEmitter();
          res.statusCode = planned.status || 200;
          res.headers = {};
          callback(res);
          res.emit("data", Buffer.from(JSON.stringify(planned.body || planned)));
          res.emit("end");
        });
      };
      return req;
    }
  };
}

function createMockDb(seed = {}) {
  const store = {};
  Object.keys(seed).forEach((col) => {
    store[col] = Object.assign({}, seed[col]);
  });
  const ensureCol = (col) => {
    if (!store[col]) store[col] = {};
    return store[col];
  };
  const command = {
    inc: (n) => ({ __inc: n }),
    in: (arr) => ({ __in: arr })
  };
  const applyUpdate = (target, data) => {
    Object.entries(data || {}).forEach(([k, v]) => {
      if (v && typeof v === "object" && typeof v.__inc === "number") {
        target[k] = (Number(target[k]) || 0) + v.__inc;
      } else {
        target[k] = v;
      }
    });
  };
  return {
    store,
    database() {
      return {
        command,
        collection(colName) {
          const col = ensureCol(colName);
          return {
            doc(id) {
              return {
                async get() {
                  if (!Object.prototype.hasOwnProperty.call(col, id)) {
                    throw new Error("DOCUMENT NOT FOUND");
                  }
                  return { data: Object.assign({ _id: id }, col[id]) };
                },
                async set({ data }) {
                  col[id] = Object.assign({}, data);
                  return { stats: { updated: 1 } };
                },
                async update({ data }) {
                  if (!col[id]) throw new Error("DOCUMENT NOT FOUND");
                  applyUpdate(col[id], data);
                  return { stats: { updated: 1 } };
                },
                async remove() {
                  delete col[id];
                  return { stats: { removed: 1 } };
                }
              };
            },
            where(cond = {}) {
              let limitN = 100;
              const api = {
                orderBy() { return api; },
                limit(n) { limitN = n; return api; },
                async get() {
                  const rows = Object.entries(col)
                    .map(([id, doc]) => Object.assign({ _id: id }, doc))
                    .filter((doc) => Object.entries(cond).every(([k, v]) => {
                      if (v && typeof v === "object" && Array.isArray(v.__in)) {
                        return v.__in.includes(doc[k]);
                      }
                      return doc[k] === v;
                    }))
                    .slice(0, limitN);
                  return { data: rows };
                }
              };
              return api;
            }
          };
        }
      };
    }
  };
}

const tests = [
  ["aiGateway 文本路由支持 outfit-match/travel-packing/weather-check 并可切自定义 LLM_HOST", async () => {
    const httpsStub = createHttpsStub(() => ({ choices: [{ message: { content: "{\"ok\":true}" } }] }));
    const gw = loadVmModule("cloudfunctions/aiGateway/index.js", {
      env: {
        ARCAI_VISION_API_KEY: "arc-key",
        ARCAI_VISION_MODEL: "arc-vision",
        LLM_HOST: "https://llm.example.invalid/v1",
        LLM_API_KEY: "llm-key",
        LLM_MODEL: "qwen-max"
      },
      mocks: {
        https: httpsStub,
        "wx-server-sdk": {
          DYNAMIC_CURRENT_ENV: "env",
          init() {},
          getWXContext: () => ({ SOURCE: "scf" })
        }
      }
    });
    const res = await gw.main({
      action: "chat",
      purpose: "outfit-match",
      messages: [{ role: "user", content: "hi" }],
      response_format: { type: "json_object" }
    });
    assert.equal(res.content, "{\"ok\":true}");
    assert.equal(res.model, "qwen-max");
    assert.equal(httpsStub.calls[0].hostname, "llm.example.invalid");
    assert.equal(httpsStub.calls[0].path, "/v1/chat/completions");
  }],

  ["aiGateway 未配 LLM_HOST 时文本路由自动回落 ArcAI 通道", async () => {
    const httpsStub = createHttpsStub(() => ({ choices: [{ message: { content: "{\"ok\":true}" } }] }));
    const gw = loadVmModule("cloudfunctions/aiGateway/index.js", {
      env: {
        ARCAI_HOST: "https://api.example.com/v1",
        ARCAI_VISION_API_KEY: "arc-key",
        ARCAI_VISION_MODEL: "arc-vision"
      },
      mocks: {
        https: httpsStub,
        "wx-server-sdk": {
          DYNAMIC_CURRENT_ENV: "env",
          init() {},
          getWXContext: () => ({ SOURCE: "scf" })
        }
      }
    });
    const res = await gw.main({
      action: "chat",
      purpose: "travel-packing",
      messages: [{ role: "user", content: "pack" }]
    });
    assert.equal(res.content, "{\"ok\":true}");
    assert.equal(httpsStub.calls[0].hostname, "api.example.com");
  }],

  ["aiMatchOutfit 按性别动态生成 System Prompt 且 30℃ 优先抽夏装并过滤已售/套装", async () => {
    let capturedCall = null;
    const mod = loadVmModule("cloudfunctions/aiMatchOutfit/index.js", {
      env: {},
      mocks: {
        "wx-server-sdk": {
          DYNAMIC_CURRENT_ENV: "env",
          init() {},
          async callFunction(args) {
            capturedCall = args;
            return {
              result: {
                content: JSON.stringify({
                  matches: [
                    { scene: "通勤", title: "夏日通勤", items: ["summer-top-1", "summer-bottom-1"], combination: "上衣+下装", reason: "透气舒适", tip: "注意防晒" }
                  ]
                })
              }
            };
          }
        }
      }
    });
    const clothes = [
      { id: "sold-item", title: "已售外套", category: "外套", isSold: true, season: ["夏"], thickness: "薄", description: "已售" },
      { id: "outfit-fake", title: "社区套装", category: "上衣", kind: "Outfit", season: ["夏"], thickness: "薄", description: "套装" }
    ];
    for (let i = 1; i <= 18; i += 1) {
      clothes.push({ id: `winter-${i}`, title: `加厚羽绒服${i}`, category: "外套", season: ["冬"], temperature: ["-5~5℃"], thickness: "厚", description: "冬季保暖羽绒服" });
    }
    for (let i = 1; i <= 12; i += 1) {
      clothes.push({ id: `summer-top-${i}`, title: `轻薄亚麻衬衫${i}`, category: "上衣", season: ["夏"], temperature: ["25~35℃"], thickness: "薄", description: "透气薄款衬衫" });
      clothes.push({ id: `summer-bottom-${i}`, title: `清爽短裤${i}`, category: "下装", season: ["夏"], temperature: ["25~35℃"], thickness: "薄", description: "夏季轻薄短裤" });
    }

    const res = await mod.main({
      clothes,
      gender: "male",
      higher: 178,
      weight: 70,
      temp: 30,
      weather: "晴",
      scene: "通勤",
      stylePref: "极简"
    });
    assert.ok(Array.isArray(res.matches) && res.matches.length === 4);
    assert.equal(capturedCall.data.purpose, "outfit-match");
    assert.match(capturedCall.data.messages[0].content, /men's outfit stylist/);
    const userPrompt = capturedCall.data.messages[1].content;
    assert.ok(!userPrompt.includes("id=sold-item"), "已售单品不应进入推荐候选");
    assert.ok(!userPrompt.includes("id=outfit-fake"), "Outfit 假单品不应进入推荐候选");
    assert.ok(userPrompt.includes("summer-top-"), "30℃ 应优先抽入夏季上衣");
  }],

  ["transfer 禁止越权篡改他人帖子，且图片违规 87014 拦截、跟着穿不污染 wardrobe_items", async () => {
    const mockDb = createMockDb({
      transfer_posts: {
        "post-owner-a": {
          ownerOpenId: "user-A",
          title: "原帖",
          image: "cloud://env/a.png",
          status: "published",
          syncCount: 0
        }
      },
      wardrobe_items: {}
    });
    let currentOpenId = "user-B";
    let imgCheckErrCode = 0;
    const transfer = loadVmModule("cloudfunctions/transfer/index.js", {
      mocks: {
        "wx-server-sdk": {
          DYNAMIC_CURRENT_ENV: "env",
          init() {},
          database: () => mockDb.database(),
          getWXContext: () => ({ OPENID: currentOpenId }),
          async downloadFile() {
            return { fileContent: Buffer.from("fake-image-bytes") };
          },
          openapi: {
            security: {
              async msgSecCheck(args) {
                assert.equal(args.version, 2);
                assert.equal(args.scene, 2);
                return { result: { suggest: "pass" } };
              },
              async imgSecCheck() {
                if (imgCheckErrCode) return { errCode: imgCheckErrCode };
                return { errCode: 0 };
              }
            }
          }
        }
      }
    });

    // 1. 越权覆盖他人 postId -> 必须拒绝
    await assert.rejects(
      () => transfer.main({
        action: "publishTransferPost",
        postId: "post-owner-a",
        outfitItemIds: ["item-1"],
        title: "篡改",
        caption: "恶意篡改"
      }),
      /TRANSFER_POST_FORBIDDEN/
    );

    // 2. 越权删除他人帖子 -> 必须拒绝
    await assert.rejects(
      () => transfer.main({ action: "deleteTransferPost", postId: "post-owner-a" }),
      /TRANSFER_POST_FORBIDDEN/
    );

    // 3. 举报帖子成功落库
    const reportRes = await transfer.main({ action: "reportTransferPost", postId: "post-owner-a", reason: "广告" });
    assert.equal(reportRes.reported, true);
    assert.equal(Object.keys(mockDb.store.transfer_post_reports).length, 1);

    // 4. 跟着穿不污染 wardrobe_items
    const followRes = await transfer.main({ action: "followOutfitToWardrobe", postId: "post-owner-a" });
    assert.equal(followRes.alreadyFollowed, false);
    assert.equal(followRes.wardrobeItem, null);
    assert.equal(followRes.followedOutfit.postId, "post-owner-a");
    assert.equal(Object.keys(mockDb.store.wardrobe_items).length, 0);

    // 5. 图片违规 87014 拦截
    imgCheckErrCode = 87014;
    await assert.rejects(
      () => transfer.main({
        action: "publishTransferPost",
        outfitItemIds: ["item-2"],
        title: "合规标题",
        caption: "合规文案",
        image: "cloud://env/bad.png"
      }),
      /TRANSFER_IMAGE_ILLEGAL/
    );
    imgCheckErrCode = 0;

    // 6. 原作者本人可以删除自己的帖子
    currentOpenId = "user-A";
    const delRes = await transfer.main({ action: "deleteTransferPost", postId: "post-owner-a" });
    assert.equal(delRes.deleted, true);
    assert.equal(mockDb.store.transfer_posts["post-owner-a"].status, "deleted");
  }],

  ["store.js 支持分 Key 异步持久化并无缝兼容旧单 Key 迁移", async () => {
    const kv = {};
    global.wx = {
      getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(kv, k) ? kv[k] : ""),
      setStorageSync: (k, v) => { kv[k] = v; },
      setStorage: ({ key, data, success }) => {
        kv[key] = data;
        if (success) success();
      }
    };
    try {
      delete require.cache[require.resolve("../../miniprogram/utils/store")];
      const store = require("../../miniprogram/utils/store");
      // 模拟旧版单 Key 数据迁移
      kv[store.STORAGE_KEY] = {
        wardrobeItems: [{ id: "legacy-1", title: "旧数据衬衫" }],
        outfitRecords: [{ id: "rec-1", lookName: "通勤" }]
      };
      const loadedLegacy = store.loadState();
      assert.equal(loadedLegacy.wardrobeItems[0].id, "legacy-1");
      assert.ok(Array.isArray(loadedLegacy.followedOutfits));

      // 新版分 Key 保存
      loadedLegacy.followedOutfits.push({ id: "follow-1", postId: "p1", title: "法式穿搭" });
      store.saveState(loadedLegacy, { immediate: true });
      assert.equal(kv[store.STORAGE_KEY].__sharded, true);
      assert.equal(kv[store.STORAGE_KEY].wardrobeItems, undefined);
      assert.equal(kv["closet_codex_shard_wardrobeItems_v1"][0].id, "legacy-1");
      assert.equal(kv["closet_codex_shard_followedOutfits_v1"][0].postId, "p1");

      // 分 Key 读取还原
      const reloaded = store.loadState();
      assert.equal(reloaded.wardrobeItems[0].id, "legacy-1");
      assert.equal(reloaded.followedOutfits[0].postId, "p1");
    } finally {
      delete global.wx;
    }
  }]
];

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`PASS ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}`);
      console.error(error.stack || error);
    }
  }
  console.log(`结果：${tests.length - failed}/${tests.length} 通过，${failed} 失败`);
  process.exitCode = failed ? 1 : 0;
})();
