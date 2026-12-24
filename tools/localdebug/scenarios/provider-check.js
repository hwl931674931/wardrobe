"use strict";

// 第三方模型提供商「可用性探针」—— 本地直连真实提供商，不 mock。
//
// 目的：在部署到云端之前，本地验证第三方模型提供商（TenRouter 等）到底能不能用，
//       并把失败精确分层到「网络可达 / 鉴权 / 模型名 / 请求体」哪一环。
//
// 分两层探测：
//   第 1 层（裸 HTTP）：直接 POST 提供商接口，看 HTTP 状态码与延迟。
//       401/403=鉴权问题、404=host 路径错（多半缺 /v1）、200=可达、超时/DNS=网络问题。
//   第 2 层（真实 aiGateway）：用云端同款 aiGateway 的 chat / image action 打一遍，
//       验证「生产代码路径」端到端能否出结果。
//
// 用法：
//   node tools/localdebug/run.js --scenario provider-check
//   MOCK_AI=0 node tools/localdebug/run.js --scenario provider-check   # 显式真实（本探针本身就强制真实）
//
// 环境变量（写入 scripts/.env 或 LDEBUG_ENV 指向的文件）：
//   LLM_HOST / LLM_API_KEY        chat 用（缺则跳过 chat 探测）
//   IMAGE_HOST / IMAGE_API_KEY / IMAGE_MODEL   image 用（缺则跳过 image 探测）
//   TEST_IMAGE_URL                多模态/生图的参考图公网 URL
//   PROBE_CHAT_MODEL              chat 模型名（默认取 WARDROBE_MODEL 或 qwen3.7-plus）

const https = require("https");
const { URL } = require("url");

const DEFAULT_CHAT_MODEL = process.env.WARDROBE_MODEL || "qwen3.7-plus";

// 提供商要求 host 带 /v1 前缀（gateway 的 parseBaseUrl 会在此基础上拼 /chat/completions、/images/edits）。
// 若配置漏了 /v1，这里自动补上并告警——这正是线上最容易踩的配置坑。
function normalizeHost(raw, label, warnings) {
  const host = String(raw || "").trim().replace(/\/+$/, "");
  if (!host) return "";
  if (!/^https?:\/\//.test(host)) {
    warnings.push(`${label} 缺协议前缀（应带 https://）：${host}`);
  }
  const url = new URL(host.indexOf("http") === 0 ? host : `https://${host}`);
  if (!/\/v1$/i.test(url.pathname.replace(/\/+$/, ""))) {
    warnings.push(`${label} 未带 /v1 前缀，已临时补全；云端配置请填 ${url.origin}/v1`);
    return `${url.origin}/v1`;
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

function rawPost(endpoint, { authKey, body, timeoutMs = 30000 }) {
  return new Promise((resolve) => {
    const started = Date.now();
    const url = new URL(endpoint);
    const payload = body ? JSON.stringify(body) : "";
    const req = https.request(
      {
        hostname: url.hostname,
        path: url.pathname + url.search,
        method: "POST",
        headers: Object.assign(
          {
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          authKey ? { Authorization: `Bearer ${authKey}` } : {}
        )
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          resolve({ status: res.statusCode, ms: Date.now() - started, text });
        });
      }
    );
    req.on("error", (e) => {
      resolve({ status: 0, ms: Date.now() - started, error: e.message || String(e) });
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error("TIMEOUT"));
    });
    if (payload) req.write(payload);
    req.end();
  });
}

function classifyStatus(status) {
  if (status === 0) return "✖ 网络不可达 / 超时 / DNS 失败";
  if (status === 401 || status === 403) return "✖ 鉴权失败（Key 无效或无权限）";
  if (status === 404) return "✖ 路径错误（多半 host 缺 /v1 前缀）";
  if (status === 400 || status === 422) return "⚠ 请求体/模型名问题（服务可达、鉴权通过）";
  if (status === 429) return "⚠ 触发限流（服务可用，稍后重试）";
  if (status >= 200 && status < 300) return "✔ 可用";
  return `⚠ HTTP ${status}`;
}

function trunc(text, n = 160) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

async function probeChatRaw(env) {
  const warnings = [];
  const host = normalizeHost(env.LLM_HOST, "LLM_HOST", warnings);
  if (!host || !env.LLM_API_KEY) {
    return { skipped: true, reason: "未配 LLM_HOST / LLM_API_KEY", warnings };
  }
  const model = env.PROBE_CHAT_MODEL || env.WARDROBE_MODEL || DEFAULT_CHAT_MODEL;
  const res = await rawPost(`${host}/chat/completions`, {
    authKey: env.LLM_API_KEY,
    body: {
      model,
      messages: [{ role: "user", content: "只回复两个字：可用" }],
      max_tokens: 16
    }
  });
  return {
    label: `chat 文本（模型 ${model}）`,
    endpoint: `${host}/chat/completions`,
    status: res.status,
    ms: res.ms,
    verdict: classifyStatus(res.status),
    body: res.error || trunc(res.text),
    warnings
  };
}

async function probeChatVisionRaw(env) {
  const warnings = [];
  const host = normalizeHost(env.LLM_HOST, "LLM_HOST", warnings);
  const img = String(env.TEST_IMAGE_URL || "").trim();
  if (!host || !env.LLM_API_KEY) {
    return { skipped: true, reason: "未配 LLM_HOST / LLM_API_KEY", warnings };
  }
  if (!img) {
    return { skipped: true, reason: "未配 TEST_IMAGE_URL（多模态需参考图）", warnings };
  }
  const model = env.PROBE_CHAT_MODEL || env.WARDROBE_MODEL || DEFAULT_CHAT_MODEL;
  const res = await rawPost(`${host}/chat/completions`, {
    authKey: env.LLM_API_KEY,
    timeoutMs: 60000, // 视觉模型较慢，对齐线上 aiClothParse 的 60s 超时，避免误判为不可用
    body: {
      model,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "用一个中文词描述图中衣物品类。" },
            { type: "image_url", image_url: { url: img } }
          ]
        }
      ],
      max_tokens: 16
    }
  });
  return {
    label: `chat 多模态（识别用，模型 ${model}）`,
    endpoint: `${host}/chat/completions`,
    status: res.status,
    ms: res.ms,
    verdict: classifyStatus(res.status),
    body: res.error || trunc(res.text),
    warnings
  };
}

async function probeImageRaw(env) {
  const warnings = [];
  const host = normalizeHost(env.IMAGE_HOST, "IMAGE_HOST", warnings);
  const img = String(env.TEST_IMAGE_URL || "").trim();
  if (!host || !env.IMAGE_API_KEY || !env.IMAGE_MODEL) {
    return { skipped: true, reason: "未配 IMAGE_HOST / IMAGE_API_KEY / IMAGE_MODEL", warnings };
  }
  if (!img) {
    return { skipped: true, reason: "未配 TEST_IMAGE_URL（生图需参考图）", warnings };
  }
  const res = await rawPost(`${host}/images/edits`, {
    authKey: env.IMAGE_API_KEY,
    timeoutMs: 120000,
    body: {
      model: env.IMAGE_MODEL,
      prompt: "生成一张衣物展示图，保留衣物原貌。",
      size: "2048x2048",
      response_format: "url",
      output_format: "png",
      n: 1,
      images: [{ image_url: { url: img } }]
    }
  });
  return {
    label: `image 通用生图（模型 ${env.IMAGE_MODEL}）`,
    endpoint: `${host}/images/edits`,
    status: res.status,
    ms: res.ms,
    verdict: classifyStatus(res.status),
    body: res.error || trunc(res.text),
    warnings
  };
}

// 第 2 层：走真实 aiGateway（云端同款代码路径），验证端到端出结果。
async function probeViaGateway(mock, action, data, label) {
  const started = Date.now();
  try {
    const res = await mock.invokeFunction("aiGateway", Object.assign({ action }, data));
    const payload = res.result || {};
    const ms = Date.now() - started;
    if (payload.error) {
      return { label, ms, ok: false, verdict: "✖ 网关报错", detail: trunc(payload.errorMessage || payload.error) };
    }
    const ok = action === "image" ? !!payload.imageUrl : !!payload.content;
    return {
      label,
      ms,
      ok,
      verdict: ok ? "✔ 端到端可用" : "✖ 无结果",
      detail: trunc(action === "image" ? payload.imageUrl : payload.content, 120)
    };
  } catch (e) {
    return { label, ms: Date.now() - started, ok: false, verdict: "✖ 调用异常", detail: trunc(e.message) };
  }
}

function printReport(r) {
  if (r.skipped) {
    console.log(`  ○ ${r.label || "探针"}：跳过（${r.reason}）`);
    return;
  }
  console.log(`  ${r.verdict}  ${r.label}`);
  console.log(`     端点：${r.endpoint || "-"}   延迟：${r.ms}ms   HTTP ${r.status === undefined ? "-" : r.status}`);
  if (r.body) console.log(`     响应：${r.body}`);
  (r.warnings || []).forEach((w) => console.log(`     ⚠ ${w}`));
}

function collectEnv() {
  const env = {};
  [
    "LLM_HOST", "LLM_API_KEY", "IMAGE_HOST", "IMAGE_API_KEY", "IMAGE_MODEL",
    "TEST_IMAGE_URL", "WARDROBE_MODEL", "PROBE_CHAT_MODEL"
  ].forEach((k) => {
    if (process.env[k]) env[k] = process.env[k];
  });
  return env;
}

function mask(v) {
  const s = String(v || "");
  return s ? `${s.slice(0, 6)}…${s.slice(-4)}` : "（未配）";
}

async function run(mock) {
  // 本探针强制真实调用，不允许 MOCK_AI 替身。
  if (mock && mock.forceReal !== true) {
    console.log("（提示：provider-check 恒走真实第三方，忽略 MOCK_AI 设置）\n");
  }

  const env = collectEnv();
  console.log("═══ 第三方模型提供商 可用性探针（本地 · 真实调用）═══\n");

  console.log("【配置盘点】");
  console.log(`  LLM_HOST     = ${env.LLM_HOST || "（未配）"}`);
  console.log(`  LLM_API_KEY  = ${mask(env.LLM_API_KEY)}`);
  console.log(`  IMAGE_HOST   = ${env.IMAGE_HOST || "（未配）"}`);
  console.log(`  IMAGE_API_KEY= ${mask(env.IMAGE_API_KEY)}`);
  console.log(`  IMAGE_MODEL  = ${env.IMAGE_MODEL || "（未配）"}`);
  console.log(`  TEST_IMAGE   = ${env.TEST_IMAGE_URL ? "已配" : "（未配）"}\n`);

  console.log("【第 1 层 · 裸 HTTP 直连】");
  const rawResults = [];
  for (const probe of [probeChatRaw, probeChatVisionRaw, probeImageRaw]) {
    const r = await probe(env);
    rawResults.push(r);
    printReport(r);
    if (r.skipped && r.warnings) r.warnings.forEach((w) => console.log(`     ⚠ ${w}`));
  }

  console.log("\n【第 2 层 · 真实 aiGateway 端到端（云端同款代码）】");
  const gwChatModel = env.PROBE_CHAT_MODEL || env.WARDROBE_MODEL || DEFAULT_CHAT_MODEL;
  const gwResults = [];
  gwResults.push(
    await probeViaGateway(
      mock,
      "chat",
      { model: gwChatModel, messages: [{ role: "user", content: "只回复两个字：可用" }], max_tokens: 16 },
      `gateway chat（${gwChatModel}）`
    )
  );
  if (env.TEST_IMAGE_URL) {
    gwResults.push(
      await probeViaGateway(
        mock,
        "image",
        { image_url: env.TEST_IMAGE_URL, prompt: "生成纯白底电商主图，保留衣物原貌。" },
        `gateway image（${env.IMAGE_MODEL || "默认"}）`
      )
    );
  }
  gwResults.forEach((r) => {
    console.log(`  ${r.verdict}  ${r.label}   延迟：${r.ms}ms`);
    if (r.detail) console.log(`     ${r.detail}`);
  });

  // 汇总
  const rawOk = rawResults.filter((r) => !r.skipped && r.status >= 200 && r.status < 300).length;
  const rawTotal = rawResults.filter((r) => !r.skipped).length;
  const gwOk = gwResults.filter((r) => r.ok).length;
  console.log("\n═══ 结论 ═══");
  console.log(`  裸 HTTP：${rawOk}/${rawTotal} 可用    网关端到端：${gwOk}/${gwResults.length} 可用`);
  const hasWarn = rawResults.some((r) => (r.warnings || []).length);
  if (hasWarn) console.log("  ⚠ 存在配置告警（多为 host 缺 /v1），请按上方提示修正云端环境变量。");
  return { rawResults, gwResults };
}

module.exports = { run };
