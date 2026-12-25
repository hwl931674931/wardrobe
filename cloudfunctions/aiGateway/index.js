const crypto = require("crypto");
const https = require("https");
const cloud = require("wx-server-sdk");
const { URL } = require("url");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

// 统一模型调用网关。
// 衣橱透明图不再直连 ArcAI：由环境变量 WARDROBE_TRANSPARENT_BASE_URL 指向的配套服务
// 创建任务后立即返回，生图和描述在配套服务后台一起完成。本函数只负责签发短时凭证、
// 创建/查询任务、校验已完成的透明图并转存云存储。衣橱识图仍走 ArcAI chat。
// 供 wardrobeMatting_Worker / aiClothParse 通过 cloud.callFunction 调用。
//
// ⚠️ 超时预算：本函数被 worker 同步嵌套调用，最外层硬上限 60 秒。
// 内层请求必须在平台超时前返回，给校验、上传和回写留余量。
const REQUEST_TIMEOUT_MS = Math.max(
  15000,
  parseInt(process.env.AI_GATEWAY_TIMEOUT_MS, 10) || 30000
);
// 构建标识：用于确认「云端跑的到底是哪一版代码」。
// 每次改动云函数后请递增此值，云端测试返回 { action:"ping" } 时即可据此判断部署是否生效。
const AI_GATEWAY_BUILD = "2026-12-25.1";
const ALLOWED_TEXT_CHAT_PURPOSES = new Set([
  "outfit-match",
  "travel-packing",
  "weather-check"
]);
// 配套服务地址必须由环境变量提供，不在代码里写死：换域名/换环境只需改控制台配置。
// 未配置时 transparent 相关调用直接报错，避免悄悄连到某个遗留的默认地址。
const FASTAPI_BASE_ENV = "WARDROBE_TRANSPARENT_BASE_URL";
const ARCAI_HOST_ENV = "ARCAI_HOST";
const ARCAI_IMAGE_RESPONSE_LIMIT = 16 * 1024 * 1024;
const ARCAI_IMAGE_MAX_PIXELS = 6 * 1024 * 1024;
const ARCAI_IMAGE_RESERVE_MS = 8000;
const PNG_HEADER = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function isServerFunctionCall() {
  if (typeof cloud.getWXContext !== "function") return false;
  const source = String(cloud.getWXContext().SOURCE || "");
  return source.split(",").pop().trim() === "scf";
}

function resolveTransparentProvider() {
  const provider = normalizeText(process.env.WARDROBE_TRANSPARENT_PROVIDER || "fastapi").toLowerCase();
  if (provider === "aliyun" || provider === "dashscope" || provider === "aliyun-dashscope") {
    return "aliyun-dashscope";
  }
  if (provider === "fastapi") {
    return "fastapi";
  }
  return "";
}

function wardrobeTransparentEnabled() {
  return Boolean(resolveTransparentProvider());
}

function isAliyunTransparentProvider() {
  return resolveTransparentProvider() === "aliyun-dashscope";
}

// 旧版小程序的画布只认 PNG；客户端兼容并验证前不得开启 WebP 原样保存。
function preserveTransparentWebp() {
  return normalizeText(process.env.WARDROBE_TRANSPARENT_OUTPUT_FORMAT).toLowerCase() === "webp";
}

function arcAiVisionEnabled() {
  return normalizeText(process.env.WARDROBE_VISION_PROVIDER || "arcai").toLowerCase() === "arcai";
}

function requireServerFunctionCall() {
  if (!isServerFunctionCall()) throw new Error("AI_GATEWAY_ARCAI_INTERNAL_ONLY");
}

// ---- 剩余时间预算 ----
// ⚠️⚠️ 重要：微信云开发云函数的真实超时由「云开发控制台 → 云函数 → 函数配置 → 超时时间」决定，
// 默认仅 3 秒，上限 60 秒。项目里的 config.json 里 "timeout" 经常不随部署生效（多个案例确认），
// 所以每次新建 / 重建云函数后，必须手动到控制台把超时时间改掉，本项目统一设为 60 秒。
// 本文件中所有以 60000 为基准的预算计算都依赖这个前提：控制台超时实际是多少，
// 就必须把环境变量 AI_GATEWAY_FUNCTION_TIMEOUT_MS 设成多少，否则预算算错 → 仍然会被平台强杀
// （表现：慢接口返回 ret=-3 / system error，拿不到任何业务错误码）。
// 平台层超时（ret=-3 / system error）不会走 catch，进程被直接杀掉，日志断在半路、调用方拿不到任何 JSON。
// 为了避免这种「查不到原因」的失败，这里记录进程起点并估算剩余预算：
// 每次网络请求前把超时压到 min(期望超时, 剩余时间 - 安全边距)，确保永远在平台杀之前自己返回可读错误。
// 若函数已被外层嵌套调用消耗了过多时间，则直接抛 AI_GATEWAY_NO_TIME_BUDGET，由调用方按需重试。
const FUNCTION_TIMEOUT_MS = Math.max(
  5000,
  parseInt(process.env.AI_GATEWAY_FUNCTION_TIMEOUT_MS, 10) || 60000
);
// 安全边距：留出 「返回 + 序列化 + 上层收尾」 的时间。
const SAFETY_MARGIN_MS = 4000;

// ⚠️ 预算起点必须「按单次调用」算，绝不能用模块加载时刻。
// 云函数容器会被复用（暖实例）：若在模块顶层写死 START_TS，第二次及之后的调用会沿用上一次冷启动的
// 时间点，Date.now() - START_TS 远超实际执行时间，remainingBudgetMs 直接算成负数 →
// 每一次调用都误判成「没预算了」，表现为 AI_GATEWAY_NO_TIME_BUDGET:left=0ms（血泪教训，2026-11-01）。
function getContextRemainingMs(context) {
  if (context && typeof context.getRemainingTimeInMillis === "function") {
    try {
      const value = Number(context.getRemainingTimeInMillis());
      if (Number.isFinite(value) && value > 0) {
        return value;
      }
    } catch (error) {
      // 运行时未提供该能力时静默降级到自算，不影响主流程
    }
  }
  return null;
}

// 每次调用开一个 deadline：优先用平台给的剩余时间，没有就按「本次调用起点 + 函数超时」估算。
function makeDeadline(context) {
  const now = Date.now();
  const contextRemaining = getContextRemainingMs(context);
  return {
    startedAt: now,
    remainingAtStartMs: contextRemaining === null ? FUNCTION_TIMEOUT_MS : contextRemaining,
    source: contextRemaining === null ? "estimated" : "context",
    deadlineAt: now + (contextRemaining === null ? FUNCTION_TIMEOUT_MS : contextRemaining)
  };
}

function remainingBudgetMs(deadline) {
  return (deadline && deadline.deadlineAt ? deadline.deadlineAt : Date.now()) - Date.now();
}

function resolveRequestTimeout(event, defaultMs, deadline) {
  const requested = Math.max(0, parseInt(event && event.timeoutMs, 10) || 0);
  const expected = requested > 0 ? Math.min(defaultMs, requested) : defaultMs;
  const affordable = remainingBudgetMs(deadline) - SAFETY_MARGIN_MS;
  if (affordable < 5000) {
    throw new Error(
      `AI_GATEWAY_NO_TIME_BUDGET:left=${Math.max(0, remainingBudgetMs(deadline))}ms`
    );
  }
  return Math.max(5000, Math.min(expected, affordable));
}

function b64url(value) {
  return Buffer.from(value)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function signRelayToken(userHash, itemId) {
  const payload = {
    user_hash: userHash,
    item_id: itemId,
    exp: Math.floor(Date.now() / 1000) + 300,
    nonce: crypto.randomBytes(16).toString("hex")
  };
  const payloadB64 = b64url(JSON.stringify(payload));
  const signature = crypto
    .createHmac("sha256", getRequiredEnv("RELAY_SIGNING_SECRET"))
    .update(payloadB64)
    .digest("hex");
  return `${payloadB64}.${signature}`;
}

function buildMultipartBody(fields) {
  const boundary = `----WardrobeGateway${crypto.randomBytes(12).toString("hex")}`;
  const parts = [];
  Object.entries(fields || {}).forEach(([key, value]) => {
    const safeName = String(key).replace(/["\r\n]/g, "");
    const text = String(value === undefined || value === null ? "" : value);
    parts.push(
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="${safeName}"\r\n\r\n` +
      `${text}\r\n`
    );
  });
  parts.push(`--${boundary}--\r\n`);
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.from(parts.join(""), "utf8")
  };
}

function getRequiredEnv(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) {
    throw new Error(`AI_GATEWAY_MISSING_ENV_${name}`);
  }
  return value;
}

// envCheck 用：只回显能用的地址，缺配置或格式不对时返回空串而不抛错，
// 否则「体检接口自己先炸了」就失去意义。
function peekFastApiBase() {
  try {
    return resolveFastApiBase();
  } catch (error) {
    return "";
  }
}

// 读取配套服务地址：必须是 https 绝对地址，且不含路径（路径在代码里拼）。
function resolveFastApiBase() {
  const raw = getRequiredEnv(FASTAPI_BASE_ENV);
  let url;
  try {
    url = new URL(raw);
  } catch (error) {
    throw new Error(`AI_GATEWAY_INVALID_ENV_${FASTAPI_BASE_ENV}`);
  }
  if (url.protocol !== "https:" || !url.hostname || (url.pathname && url.pathname !== "/")) {
    throw new Error(`AI_GATEWAY_INVALID_ENV_${FASTAPI_BASE_ENV}`);
  }
  return url.origin;
}

function serializeError(error) {
  if (!error) {
    return {
      message: "",
      errMsg: "",
      errCode: "",
      stack: ""
    };
  }
  return {
    message: error.message || "",
    errMsg: error.errMsg || "",
    errCode: error.errCode || error.code || "",
    stack: error.stack || ""
  };
}

// 环节耗时日志：真实 HTTP 调用是耗时大头，打点便于在云函数日志里定位慢在哪。
function logStep(step, t0, extra) {
  const ms = t0 ? Date.now() - t0 : 0;
  console.log(`[aiGateway] ${step}  +${ms}ms`, extra === undefined ? "" : extra);
}

function requestHttps(hostname, path, method, headers, body, timeoutMs, maxBytes, errorPrefix, parseJson, port) {
  return new Promise((resolve, reject) => {
    const reqOptions = { hostname, path, method, headers };
    if (port) reqOptions.port = port;
    const request = https.request(reqOptions, (response) => {
      const status = Number(response.statusCode || 0);
      if (status < 200 || status >= 300) {
        const chunks = [];
        let bytes = 0;
        response.on("data", (chunk) => {
          bytes += chunk.length;
          if (bytes <= 1024) chunks.push(chunk);
        });
        response.on("end", () => {
          const detail = Buffer.concat(chunks).toString("utf8").replace(/\s+/g, " ").trim().slice(0, 240);
          console.error(`[aiGateway] ${errorPrefix} upstream error`, { path, status, detail });
          // 保留上游业务码（如 NEED_GENERATE / GENERATE_NOT_READY），否则调用方只能看到
          // 一个笼统的 HTTP_409，无法区分「还在补跑」和「必须重新创建」。
          let upstreamCode = "";
          try {
            const parsed = JSON.parse(detail);
            upstreamCode = String(parsed && parsed.detail && parsed.detail.code || "").replace(/[^A-Z0-9_]/g, "").slice(0, 40);
          } catch (error) {
            upstreamCode = "";
          }
          const error = new Error(`${errorPrefix}_HTTP_${status}`);
          if (upstreamCode) error.upstreamCode = upstreamCode;
          finish(error);
        });
        return;
      }
      const chunks = [];
      let bytes = 0;
      response.on("data", (chunk) => {
        bytes += chunk.length;
        if (bytes > maxBytes) {
          finish(new Error(`${errorPrefix}_RESPONSE_TOO_LARGE`));
          request.destroy();
        } else {
          chunks.push(chunk);
        }
      });
      response.on("error", () => finish(new Error(`${errorPrefix}_NETWORK_ERROR`)));
      response.on("aborted", () => finish(new Error(`${errorPrefix}_NETWORK_ERROR`)));
      response.on("end", () => {
        const buffer = Buffer.concat(chunks);
        if (!parseJson) {
          finish(null, buffer);
          return;
        }
        try {
          finish(null, JSON.parse(buffer.toString("utf8")));
        } catch (error) {
          finish(new Error(`${errorPrefix}_INVALID_JSON`));
        }
      });
    });
    const timer = setTimeout(() => {
      finish(new Error(`${errorPrefix}_TIMEOUT`));
      request.destroy();
    }, timeoutMs);
    function finish(error, result) {
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(result);
    }
    request.on("error", () => finish(new Error(`${errorPrefix}_NETWORK_ERROR`)));
    if (body) request.write(body);
    request.end();
  });
}

// 读取视觉/默认推理通道根地址：必须由环境变量 ARCAI_HOST 提供 HTTPS OpenAI 兼容端点，不在代码里写死。
function resolveArcAiHost() {
  const raw = normalizeText(process.env[ARCAI_HOST_ENV]);
  if (!raw) {
    throw new Error(`AI_GATEWAY_MISSING_ENV_${ARCAI_HOST_ENV}`);
  }
  let url;
  try {
    url = new URL(raw);
  } catch (error) {
    throw new Error(`AI_GATEWAY_INVALID_ENV_${ARCAI_HOST_ENV}`);
  }
  if (url.protocol !== "https:" || !url.hostname) {
    throw new Error(`AI_GATEWAY_INVALID_ENV_${ARCAI_HOST_ENV}`);
  }
  return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
}

function peekArcAiHost() {
  try {
    return resolveArcAiHost();
  } catch (error) {
    return "";
  }
}

// ArcAI / OpenAI 兼容视觉通道：强制 HTTPS、限制响应大小，并且不跟随重定向。
function requestArcAi(path, method, key, body, contentType, timeoutMs, maxBytes = 1024 * 1024) {
  const { hostname, basePath } = parseBaseUrl(resolveArcAiHost());
  const headers = { Authorization: `Bearer ${key}`, Accept: "application/json" };
  if (body) {
    headers["Content-Type"] = contentType;
    headers["Content-Length"] = Buffer.byteLength(body);
  }
  return requestHttps(hostname, basePath + path, method, headers, body, timeoutMs, maxBytes, "AI_GATEWAY_ARCAI", true);
}

function requestOpenAiCompatibleChat(baseUrl, key, body, timeoutMs, maxBytes = 1024 * 1024) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch (error) {
    throw new Error("AI_GATEWAY_INVALID_ENV_LLM_HOST");
  }
  if (url.protocol !== "https:" || !url.hostname) {
    throw new Error("AI_GATEWAY_INVALID_ENV_LLM_HOST");
  }
  const basePath = url.pathname.replace(/\/$/, "");
  const headers = {
    Authorization: `Bearer ${key}`,
    Accept: "application/json",
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body)
  };
  return requestHttps(
    url.hostname,
    `${basePath}/chat/completions`,
    "POST",
    headers,
    body,
    timeoutMs,
    maxBytes,
    "AI_GATEWAY_LLM",
    true,
    url.port || undefined
  );
}

function requestFastApi(path, method, token, userHash, fields, timeoutMs, binary = false) {
  const base = new URL(resolveFastApiBase());
  const headers = {
    Authorization: `Bearer ${token}`,
    "user_hash": userHash,
    Accept: binary ? "image/webp,image/png" : "application/json"
  };
  const multipart = fields ? buildMultipartBody(fields) : null;
  if (multipart) {
    headers["Content-Type"] = multipart.contentType;
    headers["Content-Length"] = multipart.body.length;
  }
  return requestHttps(
    base.hostname,
    path,
    method,
    headers,
    multipart && multipart.body,
    timeoutMs,
    binary ? ARCAI_IMAGE_RESPONSE_LIMIT : 2 * 1024 * 1024,
    "AI_GATEWAY_FASTAPI",
    !binary,
    base.port || undefined
  );
}

function readWebpSize(buffer) {
  if (buffer.length < 30 || buffer.toString("ascii", 0, 4) !== "RIFF" ||
      buffer.toString("ascii", 8, 12) !== "WEBP") return null;
  const chunk = buffer.toString("ascii", 12, 16);
  if (chunk === "VP8X" && buffer.readUInt32LE(16) === 10 && !(buffer[20] & 2)) {
    return [1 + buffer.readUIntLE(24, 3), 1 + buffer.readUIntLE(27, 3)];
  }
  if (chunk === "VP8L" && buffer[20] === 0x2f) {
    const size = buffer.readUInt32LE(21);
    return [1 + (size & 0x3fff), 1 + ((size >>> 14) & 0x3fff)];
  }
  return null;
}

function validateTransparentImage(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error("AI_GATEWAY_ARCAI_NO_IMAGE");
  const isPng = buffer.length >= 33 && buffer.subarray(0, 8).equals(PNG_HEADER) &&
    buffer.readUInt32BE(8) === 13 && buffer.toString("ascii", 12, 16) === "IHDR";
  const size = isPng ? [buffer.readUInt32BE(16), buffer.readUInt32BE(20)] : readWebpSize(buffer);
  if (!size) throw new Error("AI_GATEWAY_ARCAI_IMAGE_FORMAT");
  const [width, height] = size;
  if (!width || !height || width > 4096 || height > 4096 || width * height > ARCAI_IMAGE_MAX_PIXELS) {
    throw new Error("AI_GATEWAY_ARCAI_IMAGE_DIMENSIONS");
  }

  const { PNG } = require("pngjs");
  let image;
  try {
    image = isPng ? PNG.sync.read(buffer) : require("@cwasm/webp").decode(buffer);
  } catch (error) {
    throw new Error("AI_GATEWAY_ARCAI_IMAGE_INVALID");
  }
  if (image.width !== width || image.height !== height || image.data.length !== width * height * 4) {
    throw new Error("AI_GATEWAY_ARCAI_IMAGE_INVALID");
  }
  let transparent = 0;
  let visible = 0;
  for (let index = 3; index < image.data.length; index += 4) {
    const alpha = image.data[index];
    if (alpha <= 8) transparent += 1;
    if (alpha >= 224) visible += 1;
  }
  const pixels = width * height;
  // 四角须有透明背景，挡住仅有少量透明边缘或局部透明的白底成图。
  const cornerWidth = Math.max(1, Math.floor(width * 0.08));
  const cornerHeight = Math.max(1, Math.floor(height * 0.08));
  const clearCorners = [0, height - cornerHeight].every((top) =>
    [0, width - cornerWidth].every((left) => {
      let clear = 0;
      for (let y = top; y < top + cornerHeight; y += 1) {
        for (let x = left; x < left + cornerWidth; x += 1) {
          if (image.data[(y * width + x) * 4 + 3] <= 8) clear += 1;
        }
      }
      return clear >= cornerWidth * cornerHeight * 0.5;
    })
  );
  if (transparent < pixels * 0.02 || visible < pixels * 0.03 || !clearCorners) {
    throw new Error("AI_GATEWAY_ARCAI_ALPHA_INVALID");
  }
  if (isPng) return { buffer, ext: "png" };
  if (preserveTransparentWebp()) return { buffer, ext: "webp" };
  return { buffer: PNG.sync.write({ width, height, data: Buffer.from(image.data) }), ext: "png" };
}

async function uploadTransparentImage(owner, outputId, fileContent, ext, deadline) {
  const uploadMs = Math.floor(remainingBudgetMs(deadline) - SAFETY_MARGIN_MS);
  if (uploadMs <= 0) throw new Error("AI_GATEWAY_NO_TIME_BUDGET");
  const normalizedExt = ext === "webp" ? "webp" : "png";
  let timer;
  try {
    const uploaded = await Promise.race([
      cloud.uploadFile({ cloudPath: `wardrobe-transparent/${owner}/${outputId}.${normalizedExt}`, fileContent }),
      new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error("AI_GATEWAY_FASTAPI_UPLOAD_TIMEOUT")), uploadMs);
      })
    ]);
    const fileID = uploaded && uploaded.fileID;
    if (typeof fileID !== "string" || !fileID.startsWith("cloud://")) {
      throw new Error("AI_GATEWAY_FASTAPI_UPLOAD_FAILED");
    }
    return fileID;
  } catch (error) {
    if (error.message === "AI_GATEWAY_FASTAPI_UPLOAD_TIMEOUT") throw error;
    throw new Error("AI_GATEWAY_FASTAPI_UPLOAD_FAILED");
  } finally {
    clearTimeout(timer);
  }
}

async function generateTransparentImage(event, deadline) {
  requireServerFunctionCall();
  const provider = resolveTransparentProvider();
  if (!provider) throw new Error("AI_GATEWAY_FASTAPI_IMAGE_DISABLED");
  if (provider === "aliyun-dashscope") {
    const { createAliyunDashScopeAdapter } = require("./providers/aliyun-dashscope");
    const adapter = createAliyunDashScopeAdapter({
      requestHttps,
      validateTransparentImage,
      uploadTransparentImage,
      remainingBudgetMs,
      resolveRequestTimeout,
      reserveMs: ARCAI_IMAGE_RESERVE_MS,
      logStep
    });
    return adapter.execute(event, deadline, process.env);
  }
  const imageUrl = String(event.image_url || "");
  const outputId = String(event.outputId || "");
  const owner = String(event.owner || "");
  const itemId = String(event.itemId || "");
  const taskKey = String(event.taskKey || "");
  const mode = String(event.mode || "");
  const attemptId = String(event.attemptId || "");
  if (((!taskKey || mode === "recreate") && !/^https:\/\//i.test(imageUrl)) || !/^[a-z0-9_-]{1,128}$/i.test(owner) ||
      !/^[a-f0-9]{32}$/.test(outputId) || !/^[A-Za-z0-9_.:-]{1,128}$/.test(itemId)) {
    throw new Error("AI_GATEWAY_FASTAPI_INVALID_IMAGE_INPUT");
  }
  if ((taskKey && !/^[a-f0-9]{64}$/.test(taskKey)) ||
      !["", "resume", "recreate"].includes(mode) ||
      (mode && !taskKey) || (mode === "recreate" && !/^[a-f0-9]{32}$/.test(attemptId))) {
    throw new Error("AI_GATEWAY_FASTAPI_INVALID_TASK");
  }
  const userHash = crypto.createHash("sha256").update(owner).digest("hex");
  function request(path, method, fields, binary = false) {
    const allowedMs = remainingBudgetMs(deadline) - ARCAI_IMAGE_RESERVE_MS;
    if (allowedMs < 5000) throw new Error("AI_GATEWAY_NO_TIME_BUDGET");
    const timeoutMs = Math.min(allowedMs, resolveRequestTimeout(event, 20000, deadline));
    return requestFastApi(path, method, signRelayToken(userHash, itemId), userHash, fields, timeoutMs, binary);
  }
  function pending(key, status = "processing") {
    return { pending: true, taskKey: key, status, suggestPollAfter: 15 };
  }
  function taskError(code) {
    return new Error(`AI_GATEWAY_FASTAPI_${String(code || "FAILED").replace(/[^A-Z0-9_]/g, "").slice(0, 40) || "FAILED"}`);
  }

  if (!taskKey || mode === "recreate") {
    const fields = { item_id: itemId, image_url: imageUrl };
    if (mode === "recreate") Object.assign(fields, { recreate_task_key: taskKey, attempt_id: attemptId });
    try {
      const created = await request(`/v1/wardrobe/transparent-tasks${mode === "recreate" ? "/recreate" : ""}`, "POST", fields);
      const key = created && created.taskKey;
      if (!/^[a-f0-9]{64}$/.test(key || "") || (taskKey && key !== taskKey)) {
        throw taskError("INVALID_TASK");
      }
      return pending(key, created.status);
    } catch (error) {
      if (error.upstreamCode) throw taskError(error.upstreamCode);
      throw error;
    }
  }

  const path = `/v1/wardrobe/transparent-tasks/${taskKey}`;
  if (mode === "resume") {
    try {
      const resumed = await request(`/v1/wardrobe/items/${encodeURIComponent(itemId)}/resume`, "POST", { task_key: taskKey });
      if (!resumed || resumed.taskKey !== taskKey || resumed.stage !== "done") throw taskError("INVALID_TASK");
    } catch (error) {
      if (error.upstreamCode === "GENERATE_NOT_READY") return pending(taskKey);
      if (error.upstreamCode) throw taskError(error.upstreamCode);
      throw error;
    }
  }
  let queried;
  try {
    queried = await request(path, "GET", null);
  } catch (error) {
    if (error.message === "AI_GATEWAY_FASTAPI_HTTP_404") throw taskError("TASK_NOT_FOUND");
    throw error;
  }
  const status = queried && queried.status;
  if (status === "queued" || status === "processing") return pending(taskKey, status);
  if (status === "failed") {
    const code = queried.errorCode;
    logStep("透明图任务失败", Date.now(), code || "FAILED");
    if (["GENERATION_UNCERTAIN", "SAFETY_REJECTED", "DAILY_QUOTA"].includes(code)) throw taskError(code);
    throw taskError(queried.canResume ? "RESUME_AVAILABLE" : "NEED_GENERATE");
  }
  if (status !== "succeeded" || queried.taskKey !== taskKey) throw taskError("INVALID_TASK");
  if (queried.canDownload === false) throw taskError("NEED_GENERATE");
  let imageBytes;
  try {
    imageBytes = await request(`${path}/download`, "GET", null, true);
  } catch (error) {
    // 任务存在且已鉴权，但透明图可能在状态查询与下载之间过期。
    if (error.message === "AI_GATEWAY_FASTAPI_HTTP_404") throw taskError("NEED_GENERATE");
    throw error;
  }
  const t0 = Date.now();
  const validated = validateTransparentImage(imageBytes);
  logStep("透明图 Alpha 校验", t0, `${validated.ext} ${validated.buffer.length} bytes`);
  const fileID = await uploadTransparentImage(owner, outputId, validated.buffer, validated.ext, deadline);
  return { fileID, describe: queried.describe || null };
}

function extractMessageContent(payload) {
  const choice = payload && payload.choices && payload.choices[0];
  const message = choice && choice.message;
  const content = message && message.content;

  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (!item) {
          return "";
        }
        if (typeof item === "string") {
          return item;
        }
        if (item.type === "text") {
          return item.text || "";
        }
        return item.text || "";
      })
      .join("\n");
  }

  return "";
}

function normalizeMessages(messages) {
  return (Array.isArray(messages) ? messages : []).map((message) => {
    const role = String((message && message.role) || "user").trim();
    const content = message && message.content;
    return { role, content };
  });
}

/**
 * 统一 chat 调用。
 * @param {object} event
 *   - model: 模型名（必填）
 *   - messages: [{ role, content }]（content 支持 string 或 OpenAI 多模态数组）
 *   - temperature, max_tokens, response_format: 可选
 * @returns {object} { content, raw }
 */
async function chat(event = {}, deadline = null) {
  requireServerFunctionCall();
  const purpose = normalizeText(event.purpose);
  const isVisionPurpose = purpose === "wardrobe-vision";
  const isTextPurpose = ALLOWED_TEXT_CHAT_PURPOSES.has(purpose);
  if (!isVisionPurpose && !isTextPurpose) {
    throw new Error("AI_GATEWAY_ARCAI_VISION_PURPOSE_REQUIRED");
  }

  const messages = normalizeMessages(event.messages);
  if (!messages.length) {
    throw new Error("AI_GATEWAY_MESSAGES_REQUIRED");
  }

  if (isVisionPurpose) {
    if (!arcAiVisionEnabled()) throw new Error("AI_GATEWAY_ARCAI_VISION_DISABLED");
    const llmApiKey = getRequiredEnv("ARCAI_VISION_API_KEY");
    const model = getRequiredEnv("ARCAI_VISION_MODEL");

    const payload = {
      model,
      messages
    };

    if (typeof event.temperature === "number") {
      payload.temperature = event.temperature;
    }
    if (typeof event.max_tokens === "number" && event.max_tokens > 0) {
      payload.max_tokens = event.max_tokens;
    }
    const t0 = Date.now();
    const response = await requestArcAi(
      "/chat/completions", "POST", llmApiKey, JSON.stringify(payload), "application/json",
      resolveRequestTimeout(event, REQUEST_TIMEOUT_MS, deadline)
    );
    const content = extractMessageContent(response);
    if (!content) throw new Error("AI_GATEWAY_EMPTY_RESPONSE");
    logStep(`vision HTTP(arcai ${model})`, t0);
    return { content, elapsedMs: Date.now() - t0 };
  }

  // 通用文本推荐/规划路由：优先走独立 LLM_HOST + LLM_API_KEY，未配置时回落 ArcAI 通道
  const customHost = normalizeText(process.env.LLM_HOST);
  const customApiKey = normalizeText(process.env.LLM_API_KEY);
  const useCustomLlm = Boolean(customHost && customApiKey);
  const requestedModel = normalizeText(event.model);
  const model = useCustomLlm
    ? requestedModel || normalizeText(process.env.LLM_MODEL) || getRequiredEnv("LLM_MODEL")
    : normalizeText(process.env.ARCAI_TEXT_MODEL) || requestedModel || getRequiredEnv("ARCAI_VISION_MODEL");
  const apiKey = useCustomLlm
    ? customApiKey
    : normalizeText(process.env.ARCAI_TEXT_API_KEY) || getRequiredEnv("ARCAI_VISION_API_KEY");

  const payload = {
    model,
    messages
  };
  if (typeof event.temperature === "number") {
    payload.temperature = event.temperature;
  }
  if (typeof event.max_tokens === "number" && event.max_tokens > 0) {
    payload.max_tokens = event.max_tokens;
  }
  if (
    event.response_format &&
    typeof event.response_format === "object" &&
    normalizeText(process.env.LLM_DISABLE_JSON_MODE) !== "1"
  ) {
    payload.response_format = event.response_format;
  }

  const t0 = Date.now();
  const timeoutMs = resolveRequestTimeout(event, REQUEST_TIMEOUT_MS, deadline);
  const response = useCustomLlm
    ? await requestOpenAiCompatibleChat(customHost, apiKey, JSON.stringify(payload), timeoutMs)
    : await requestArcAi("/chat/completions", "POST", apiKey, JSON.stringify(payload), "application/json", timeoutMs);
  const content = extractMessageContent(response);
  if (!content) throw new Error("AI_GATEWAY_EMPTY_RESPONSE");
  logStep(`text HTTP(${purpose} ${useCustomLlm ? "custom-llm" : "arcai"} ${model})`, t0);
  return { content, model, elapsedMs: Date.now() - t0 };
}

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function parseBaseUrl(baseUrl) {
  const url = new URL(baseUrl);
  return {
    hostname: url.hostname,
    basePath: url.pathname.replace(/\/$/, "")
  };
}

// 环境自检：云函数的环境变量按函数隔离，只能各自自查，无法从外部统一读取。
// 因此提供 envCheck 分支，返回本函数可见变量的指纹，便于核对控制台配置是否生效。
// 安全约定：密钥类（*_KEY / *_SECRET / *_TOKEN / *_PASSWORD / *_ID）只回
// 「是否已配置 + 长度」，绝不回明文，避免密钥落进日志或被前端拿到。
function maskEnv(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) {
    return { set: false, len: 0 };
  }
  const sensitive = /(_KEY|_SECRET|_TOKEN|_PASSWORD|_ID)$/.test(name);
  return sensitive
    ? { set: true, len: value.length, masked: true }
    : { set: true, len: value.length, value };
}

/**
 * 环境变量体检。
 *
 * ⚠️ 设计要点：必须区分三种「没配 / 不用配」的状态，否则会误导运维。
 * 曾经踩过：明明有代码内置默认值的变量，envCheck 仍把它列进 missing，
 * 导致以为漏配而重复补环境变量。所以这里显式区分：
 *
 *   source = "env"          —— 控制台配了，正在生效
 *   source = "default"      —— 代码内置默认值兜住了，可以不配（回显实际生效值便于核对）
 *   source = "not-required" —— 当前能力未启用，配不配都不影响
 *   source = "missing"      —— 真的缺了，进 missing 数组
 *
 * @param {Array<{name:string, required:boolean, defaultValue?:string, note?:string}>} specs
 */
function buildEnvReport(specs) {
  const env = {};
  const missing = [];
  specs.forEach((spec) => {
    const { name } = spec;
    const names = [name].concat(spec.fallbackNames || []);
    let hitName = "";
    for (let i = 0; i < names.length; i += 1) {
      if (String(process.env[names[i]] || "").trim()) {
        hitName = names[i];
        break;
      }
    }
    // 命中值可能需要加工（如 host 要补 https://），有提供 resolve 就以它为生效值；
    // 没有 resolve 时直接用命中的原始值。
    // 早期实现把没有 resolve 的变量一律报成 missing，因此这里必须保留原始值。
    const rawValue = String(process.env[hitName || name] || "").trim();
    const effective = typeof spec.resolve === "function" ? spec.resolve() : rawValue;
    const sensitive = /(_KEY|_SECRET|_TOKEN|_PASSWORD)$/.test(name);
    const info = { set: Boolean(effective), len: String(effective || "").length };
    if (effective) {
      info[sensitive ? "masked" : "value"] = sensitive ? true : effective;
    }

    if (effective) {
      info.source = !hitName ? "default" : hitName === name ? "env" : `fallback:${hitName}`;
    } else if (!spec.required) {
      info.source = "not-required";
    } else if (spec.defaultValue) {
      info.source = "default";
      info.set = true;
      info.len = spec.defaultValue.length;
      if (!sensitive) {
        info.value = spec.defaultValue;
      }
    } else {
      info.source = "missing";
      missing.push(name);
    }
    if (spec.note) {
      info.note = spec.note;
    }
    if (spec.fallbackNames && spec.fallbackNames.length && info.source.startsWith("fallback:")) {
      info.fallbackFrom = hitName;
    }
    env[name] = info;
  });
  return { ok: missing.length === 0, missing, env };
}


exports.main = async (event = {}, context = {}) => {
  const action = String(event.action || "").trim();
  // 按「本次调用」开预算：必须在 main 入口处新建，不能用模块级时间戳（容器复用会算成负数）。
  const deadline = makeDeadline(context);
  logStep("main:enter", deadline.startedAt, `action=${action} budget=${deadline.remainingAtStartMs}ms source=${deadline.source}`);
  try {
    // 云端测试调用：{ "action": "ping" } —— 零消耗连通性探针。
    // 不读环境变量、不发起任何网络请求，只回一行常量。
    // 用途：区分「函数进程根本起不来」与「函数能起、但某一步超时/卡住」。
    if (action === "ping") {
      return {
        ok: true,
        pong: true,
        build: AI_GATEWAY_BUILD,
        node: process.version,
        ts: Date.now()
      };
    }

    // 云端测试调用：{ "action": "envCheck" }
    if (action === "envCheck") {
      const provider = resolveTransparentProvider();
      const transparentEnabled = Boolean(provider);
      const isFastApi = provider === "fastapi";
      const isAliyun = provider === "aliyun-dashscope";
      const report = buildEnvReport([
        { name: "RELAY_SIGNING_SECRET", required: isFastApi },
        {
          name: FASTAPI_BASE_ENV,
          required: isFastApi,
          note: "配套服务根地址，形如 https://example.com，不要带路径"
        },
        {
          name: "ALIYUN_IMAGE_BASE_URL",
          required: isAliyun,
          note: "免 wardrobe-api 模式下阿里云异步图生图 HTTPS 接口地址"
        },
        {
          name: "ALIYUN_TASK_BASE_URL",
          required: isAliyun,
          note: "免 wardrobe-api 模式下阿里云异步任务查询 HTTPS 根地址"
        },
        { name: "ALIYUN_API_KEY", required: isAliyun },
        { name: "ALIYUN_IMAGE_MODEL", required: isAliyun },
        { name: "ARCAI_HOST", required: arcAiVisionEnabled() },
        { name: "ARCAI_VISION_API_KEY", required: arcAiVisionEnabled() },
        { name: "ARCAI_VISION_MODEL", required: arcAiVisionEnabled() }
      ]);
      report.build = AI_GATEWAY_BUILD;
      const aliyunPeek = isAliyun ? require("./providers/aliyun-config").peekAliyunConfig(process.env) : null;
      report.wardrobeTransparentRoute = isAliyun
        ? {
            enabled: true,
            provider: "aliyun-dashscope",
            host: aliyunPeek && aliyunPeek.ok ? aliyunPeek.imageEndpoint : "",
            taskBaseUrl: aliyunPeek && aliyunPeek.ok ? aliyunPeek.taskBaseUrl : "",
            alphaMode: aliyunPeek && aliyunPeek.ok ? aliyunPeek.alphaMode : "auto-key"
          }
        : {
            enabled: transparentEnabled,
            provider: provider || "disabled",
            host: isFastApi ? peekFastApiBase() : "",
            outputMode: preserveTransparentWebp() ? "preserve-webp" : "png-only",
            createPath: "/v1/wardrobe/transparent-tasks",
            queryPath: "/v1/wardrobe/transparent-tasks/{taskKey}"
          };
      const arcAiHost = peekArcAiHost();
      report.wardrobeVisionRoute = { enabled: arcAiVisionEnabled(), host: arcAiHost, path: "/v1/chat/completions" };
      const hasCustomTextLlm = Boolean(normalizeText(process.env.LLM_HOST) && normalizeText(process.env.LLM_API_KEY));
      report.textChatRoute = {
        purposes: Array.from(ALLOWED_TEXT_CHAT_PURPOSES),
        provider: hasCustomTextLlm ? "custom-llm" : "arcai-fallback",
        host: hasCustomTextLlm ? normalizeText(process.env.LLM_HOST) : arcAiHost
      };
      report.configuredFunctionTimeoutMs = FUNCTION_TIMEOUT_MS;
      report.budgetSource = deadline.source;
      report.remainingBudgetMs = Math.max(0, remainingBudgetMs(deadline));
      return report;
    }

    // 云端测试调用：{ "action": "sleep", "ms": 20000 }
    // 超时体检探针：把「云服务器的实际超时时间」测出来，而不是靠猜 config.json 有没有生效。
    // 做法：从大到小试 ms（如 55000 → 45000 → 35000 → 25000 → 15000 → 8000）。
    //  - 正常返回 {"ok":true,"sleptMs":...}  → 服务器超时 > 该值
    //  - 返回 ret=-3 / system error         → 被强杀，说明服务器超时 < 该值
    // 二分几次即可锁定真实上限。sleep 会被自动压到「剩余预算 - 安全边距」以内，不会白白自杀。
    if (action === "sleep") {
      const requested = Math.max(0, parseInt(event.ms, 10) || 0);
      const affordable = remainingBudgetMs(deadline) - SAFETY_MARGIN_MS;
      const planned = Math.max(0, Math.min(requested, affordable));
      const t0 = Date.now();
      await new Promise((resolve) => setTimeout(resolve, planned));
      return {
        ok: true,
        build: AI_GATEWAY_BUILD,
        requestedMs: requested,
        sleptMs: Date.now() - t0,
        affordableMs: Math.max(0, affordable),
        remainingBudgetMs: Math.max(0, remainingBudgetMs(deadline)),
        budgetSource: deadline.source,
        configuredFunctionTimeoutMs: FUNCTION_TIMEOUT_MS
      };
    }

    if (action === "chat") {
      return await chat(event, deadline);
    }
    if (action === "wardrobeTransparent") {
      if (event.purpose !== "wardrobe-transparent") throw new Error("AI_GATEWAY_ARCAI_IMAGE_PURPOSE_REQUIRED");
      return await generateTransparentImage(event, deadline);
    }
    throw new Error(`AI_GATEWAY_UNKNOWN_ACTION:${action}`);
  } catch (error) {
    if (action === "wardrobeTransparent" || action === "chat") {
      const match = String(error && error.message || "").match(/^AI_GATEWAY_[A-Z0-9_]+/);
      const code = match ? match[0] : "AI_GATEWAY_ARCAI_FAILED";
      console.error("[aiGateway] ArcAI stage failed", { action, code });
      return { error: code };
    }
    console.error("[aiGateway] failed", serializeError(error), {
      action
    });
    return {
      error: error.message || "AI_GATEWAY_FAILED",
      errorMessage: error.message || "",
      details: serializeError(error)
    };
  }
};
