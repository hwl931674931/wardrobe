"use strict";

// 上游生图接口直连探针：绕开云函数与 mock，单独测量网关真实耗时与返回结构。
// 用途：云函数被平台强杀（ret=-3）时，用它判断是「上游慢」还是「函数配置慢」。
//
// 用法：
//   node tools/localdebug/probe-upstream-image.js                         # 用本地 .env 配置，默认 1024x1024
//   node tools/localdebug/probe-upstream-image.js --model gpt-image-2     # 指定模型
//   node tools/localdebug/probe-upstream-image.js --size 512x1024         # 指定尺寸
//   node tools/localdebug/probe-upstream-image.js --path /images/generations  # 指定 endpoint
//   node tools/localdebug/probe-upstream-image.js --timeout 180000        # 上游等待上限（ms）
//
// 注意：这是本地一次性诊断脚本，只发 POST 请求，不读写数据库 / 云存储。

const { loadEnvironment, normalizeBaseUrl } = require("./run");
const https = require("https");
const { URL } = require("url");

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i].startsWith("--")) {
      args[argv[i].slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

function postJson(targetUrl, payload, apiKey, timeoutMs) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const body = JSON.stringify(payload);
    const startedAt = Date.now();
    const request = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: parsed.pathname + parsed.search,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json"
        }
      },
      (response) => {
        const chunks = [];
        let bytes = 0;
        response.on("data", (chunk) => {
          chunks.push(chunk);
          bytes += chunk.length;
        });
        response.on("end", () => {
          resolve({
            statusCode: response.statusCode,
            elapsedMs: Date.now() - startedAt,
            bytes,
            body: Buffer.concat(chunks).toString("utf8")
          });
        });
      }
    );
    request.on("error", (error) => {
      reject(Object.assign(error, { elapsedMs: Date.now() - startedAt }));
    });
    request.setTimeout(timeoutMs, () => {
      request.destroy(new Error(`PROBE_TIMEOUT after ${timeoutMs}ms`));
    });
    request.write(body);
    request.end();
  });
}

async function main() {
  const args = parseArgs(process.argv);
  const scratch = loadEnvironment();

  const host = String(scratch.IMAGE_HOST || "").trim();
  const apiKey = String(scratch.IMAGE_API_KEY || "").trim();
  if (!host || !apiKey) {
    console.error("缺少 IMAGE_HOST / IMAGE_API_KEY，请配置进程环境、LDEBUG_ENV、config/ai.env.local 或 scripts/.env");
    process.exit(1);
  }

  const baseUrl = normalizeBaseUrl(host);
  const endpoint = "/" + String(args.path || "/images/edits").replace(/^\/+/, "").replace(/^v1\//, "");
  const model = args.model || scratch.IMAGE_MODEL || "gpt-image-2";
  const size = args.size || "1024x1024";
  const timeoutMs = Number(args.timeout || 180000);
  const imageUrl = String(args.image || scratch.TEST_IMAGE_URL || "").trim();
  if (!imageUrl) {
    console.error("缺少参考图地址，请通过 --image <https-url> 或环境变量 TEST_IMAGE_URL 提供");
    process.exit(1);
  }
  const prompt = args.prompt || "生成一张主体居中的衣物展示图，正方形构图，边缘干净，高质感。";

  const payload = {
    model,
    prompt,
    size,
    response_format: "url",
    output_format: "png",
    n: 1,
    images: [{ image_url: { url: imageUrl } }]
  };

  const target = `${baseUrl}${endpoint}`;
  console.log("=== 上游生图探针 ===");
  console.log("endpoint :", target);
  console.log("model    :", model);
  console.log("size     :", size);
  console.log("timeout  :", timeoutMs + "ms");

  try {
    const result = await postJson(target, payload, apiKey, timeoutMs);
    console.log("--- 结果 ---");
    console.log("HTTP      :", result.statusCode);
    console.log("耗时      :", result.elapsedMs + "ms");
    console.log("响应字节  :", result.bytes);
    const preview = result.body.length > 600 ? `${result.body.slice(0, 600)}...(已截断)` : result.body;
    console.log("响应体    :", preview);

    try {
      const json = JSON.parse(result.body);
      const first = Array.isArray(json.data) ? json.data[0] : null;
      if (first) {
        console.log("结果键    :", Object.keys(first).join(", "));
        if (first.url) console.log("图片 URL  :", String(first.url).slice(0, 120));
        if (first.b64_json) console.log("b64 长度  :", String(first.b64_json).length);
      }
    } catch (error) {
      console.log("响应非 JSON（或含非 JSON 前缀）");
    }
  } catch (error) {
    console.log("--- 失败 ---");
    console.log("错误      :", error.message);
    console.log("耗时      :", (error.elapsedMs || 0) + "ms");
  }
}

if (require.main === module) {
  main().catch(() => {
    console.error("探针失败，请检查配置和 HTTPS base URL");
    process.exit(1);
  });
}
