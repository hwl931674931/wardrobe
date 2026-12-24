"use strict";

// wx-server-sdk 本地 mock —— 云函数本地调试的核心。
//
// 让真实云函数的 index.js 在本机 Node 里原样运行：
//   - cloud.database()  → 文件型 DB（见 ./db.js），精确复刻 _.or/_.in/_.exists/_.lte 等查询语义
//   - cloud.callFunction → 本地路由到目标云函数的 exports.main()（支持 worker→aiGateway→… 嵌套调用）
//   - cloud.uploadFile / getTempFileURL / downloadFile → 本地存储目录 + 本地 HTTP 服务
//   - cloud.getWXContext → 返回可配置的 mock 上下文
//
// MOCK_AI=1 时：路由到 aiGateway 的调用返回「离线替身响应」，让整条上传链路
// （预检 → 透明图生成 → 识别）不依赖真实 LLM/生图 Key 即可完整跑通；
// 但业务函数（wardrobeMatting_Worker / aiClothParse）的真实逻辑全程真实执行。

const fs = require("fs");
const path = require("path");
const http = require("http");
const { Database } = require("./db");

const LOCAL_FILES_ROUTE = "/__localdebug__/files/";
const MOCK_IMAGE_ROUTE = "/__localdebug__/mock.png";

// 1x1 红色 PNG（用于 MOCK_AI 生图替身，走真实下载/上传路径）
const MOCK_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

function buildCloudMock(config) {
  const storageDir = config.storageDir;
  const db = new Database(config.dbPath);
  fs.mkdirSync(storageDir, { recursive: true });

  let server = null;
  let serverPort = config.port || 0;

  function ensureServer() {
    if (server) {
      return Promise.resolve(serverPort);
    }
    return new Promise((resolve, reject) => {
      server = http.createServer((req, res) => {
        try {
          const url = decodeURIComponent(req.url || "");
          if (url === MOCK_IMAGE_ROUTE) {
            res.writeHead(200, { "Content-Type": "image/png" });
            res.end(MOCK_PNG);
            return;
          }
          if (url.indexOf(LOCAL_FILES_ROUTE) === 0) {
            const rel = url.slice(LOCAL_FILES_ROUTE.length).replace(/\.\./g, "");
            const abs = path.join(storageDir, rel);
            if (fs.existsSync(abs)) {
              const ext = path.extname(abs).toLowerCase();
              const type = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
              res.writeHead(200, { "Content-Type": type });
              res.end(fs.readFileSync(abs));
              return;
            }
          }
          res.writeHead(404);
          res.end("not found");
        } catch (e) {
          res.writeHead(500);
          res.end(String(e && e.message));
        }
      });
      server.on("error", reject);
      server.listen(config.port || 0, "127.0.0.1", () => {
        serverPort = server.address().port;
        resolve(serverPort);
      });
    });
  }

  function cloudPathToStorage(cloudPath) {
    return path.join(storageDir, String(cloudPath).replace(/\.\./g, ""));
  }

  // 微信云 SDK 的 API 同时支持「Promise 风格」与「回调风格」(success/fail/complete)。
  // 云函数里两种都有使用，mock 必须兼容，否则回调风格会永远 pending 挂死。
  function withCallback(promise, options = {}) {
    const { success, fail, complete } = options;
    if (typeof success === "function" || typeof fail === "function" || typeof complete === "function") {
      promise.then(
        (res) => {
          if (typeof success === "function") success(res);
          if (typeof complete === "function") complete(res);
        },
        (err) => {
          if (typeof fail === "function") fail(err);
          if (typeof complete === "function") complete(err);
        }
      );
    }
    return promise;
  }

  const cloud = {
    DYNAMIC_CURRENT_ENV: Symbol.for("DYNAMIC_CURRENT_ENV"),

    init() {
      /* no-op */
    },

    getWXContext() {
      return Object.assign(
        {
          OPENID: "mock-openid-local-debug",
          APPID: "wx0000000000000000",
          UNIONID: "",
          ENV: "local-debug"
        },
        config.wxContext || {}
      );
    },

    database() {
      return db;
    },

    async getTempFileURL(options = {}) {
      const { fileList } = options;
      await ensureServer();
      const result = (fileList || []).map((fileID) => {
        const rel = String(fileID).replace(/^cloud:\/\/[^/]+\//, "");
        return {
          fileID,
          tempFileURL: `http://127.0.0.1:${serverPort}${LOCAL_FILES_ROUTE}${encodeURIComponent(rel)}`,
          status: 0,
          errMsg: "ok"
        };
      });
      return withCallback(Promise.resolve({ fileList: result }), options);
    },

    async uploadFile(options = {}) {
      const { cloudPath, fileContent } = options;
      await ensureServer();
      const abs = cloudPathToStorage(cloudPath);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, Buffer.isBuffer(fileContent) ? fileContent : Buffer.from(fileContent));
      return withCallback(
        Promise.resolve({ fileID: `cloud://local-mock/${cloudPath}`, statusCode: 200 }),
        options
      );
    },

    async downloadFile(options = {}) {
      const { fileID } = options;
      const rel = String(fileID).replace(/^cloud:\/\/[^/]+\//, "");
      const abs = cloudPathToStorage(rel);
      const fileContent = fs.readFileSync(abs);
      return withCallback(
        Promise.resolve({ fileContent, tempFilePath: abs, statusCode: 200 }),
        options
      );
    },

    openapi: {
      security: {
        async msgSecCheck() {
          return { result: { suggest: "pass", label: 0 }, errCode: 0 };
        },
        async imgSecCheck() {
          return { result: { suggest: "pass", label: 0 }, errCode: 0 };
        }
      },
      async subscribeMessageSend() {
        return { errCode: 0, errMsg: "ok" };
      }
    },

    // 本地路由：把 cloud.callFunction 转到目标云函数的 exports.main()
    async callFunction(options = {}) {
      const { name, data } = options;
      return withCallback(invokeFunction(name, data || {}), options);
    }
  };

  // 目标云函数 main 的加载缓存（每个函数只 require 一次，模拟云端容器复用）
  const fnCache = new Map();

  function loadFunction(name) {
    if (fnCache.has(name)) {
      return fnCache.get(name);
    }
    const entry = path.join(config.cloudfunctionsRoot, name, "index.js");
    if (!fs.existsSync(entry)) {
      throw new Error(`LOCAL_DEBUG_FUNCTION_NOT_FOUND:${name}`);
    }
    // 清掉可能的旧缓存，保证拿到的是磁盘最新代码
    delete require.cache[require.resolve(entry)];
    const mod = require(entry);
    const main = mod && (mod.main || (mod.default && mod.default.main));
    if (typeof main !== "function") {
      throw new Error(`LOCAL_DEBUG_NO_MAIN:${name}`);
    }
    fnCache.set(name, main);
    return main;
  }

  // —— MOCK_AI 离线替身：拦截到 aiGateway 的调用 ——
  function mockAiGateway(data) {
    const action = String(data.action || "chat");
    if (action === "image") {
      return {
        imageUrl: `http://127.0.0.1:${serverPort}${MOCK_IMAGE_ROUTE}`,
        raw: { mocked: true }
      };
    }
    // chat：区分「图片预检」与「衣物识别」
    const text = extractChatText(data);
    if (/cloth_subject|品类|预检/i.test(text)) {
      // 预检：判定通过、给一个衣物品类
      return {
        content: JSON.stringify({
          allow: true,
          use_original: false,
          reason: "",
          issues: [],
          safety_check: { allow: true, has_face: false, has_adult_content: false, reason: "" },
          cloth_subject: {
            品类: "上衣",
            细分款式: "圆领卫衣",
            主色: "白色",
            辅色: "",
            版型: "宽松",
            关键特征: "纯棉、套头"
          }
        }),
        raw: { mocked: true }
      };
    }
    // 识别（aiClothParse 英文 prompt）
    return {
      content: JSON.stringify({
        safety_check: { allow: true, reason: "", issues: [] },
        cloth: {
          category: "上衣",
          sub_category: "圆领卫衣",
          view_angle: "front",
          color: ["白色"],
          season: ["春", "秋"],
          temperature: ["10~20℃"],
          style: ["休闲", "简约"],
          material: "纯棉",
          thickness: "中等",
          version: "宽松",
          description: "这是一件白色圆领卫衣，纯棉面料，厚度中等，版型宽松，适合春秋10到20度穿着，休闲简约风格。"
        }
      }),
      raw: { mocked: true }
    };
  }

  function extractChatText(data) {
    const msgs = data.messages || [];
    let out = "";
    msgs.forEach((m) => {
      const c = m && m.content;
      if (typeof c === "string") {
        out += c;
      } else if (Array.isArray(c)) {
        c.forEach((p) => {
          if (p && typeof p.text === "string") out += p.text;
        });
      }
    });
    return out;
  }

  async function invokeFunction(name, data) {
    if (config.mockAi && name === "aiGateway") {
      await ensureServer();
      return { result: mockAiGateway(data), statusCode: 200 };
    }
    const main = loadFunction(name);
    const result = await main(data);
    return { result, statusCode: 200 };
  }

  return {
    cloud,
    db,
    invokeFunction,
    ensureServer,
    async close() {
      if (server) {
        server.close();
        server = null;
      }
    }
  };
}

module.exports = { buildCloudMock };
