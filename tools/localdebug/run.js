"use strict";

// 云函数本地调试 CLI。
//
// 用法：
//   node tools/localdebug/run.js <functionName> '<event-json>'     # 单调任意云函数
//   node tools/localdebug/run.js --scenario provider-check         # 上游服务连通性检查
//   node tools/localdebug/run.js --list                            # 列出可调函数
//
// 环境变量：
//   MOCK_AI=1    用离线替身跑 aiGateway（不调真实 LLM/生图），默认 1
//   LDEBUG_ENV   额外 env 文件路径（KEY=VALUE 每行），注入到 process.env 供 fail-fast 读取

const fs = require("fs");
const path = require("path");
const { installWxServerSdkMock } = require("./hook");

const repoRoot = path.resolve(__dirname, "..", "..");
const cloudfunctionsRoot = path.join(repoRoot, "cloudfunctions");
const dataDir = path.join(repoRoot, ".workbuddy", "localdebug");

function loadEnvFile(filePath, into) {
  if (!filePath || !fs.existsSync(filePath)) {
    return;
  }
  fs.readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed[0] === "#") return;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) return;
      const key = trimmed.slice(0, eq).trim().replace(/^export\s+/, "");
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return;
      let val = trimmed.slice(eq + 1).trim();
      if ((val[0] === '"' && val[val.length - 1] === '"') || (val[0] === "'" && val[val.length - 1] === "'")) {
        val = val.slice(1, -1);
      } else {
        val = val.replace(/\s+#.*$/, "").trim();
      }
      Object.defineProperty(into, key, { value: val, writable: true, enumerable: true, configurable: true });
    });
}

function loadEnvironment(env = process.env) {
  // 优先级：进程环境 > LDEBUG_ENV > ai.env.local > scripts/.env > env.defaults。
  const scratch = {};
  loadEnvFile(path.join(__dirname, "env.defaults"), scratch);
  loadEnvFile(path.join(repoRoot, "scripts", ".env"), scratch);
  loadEnvFile(path.join(repoRoot, "config", "ai.env.local"), scratch);
  loadEnvFile(env.LDEBUG_ENV, scratch);
  return Object.assign(scratch, env);
}

function normalizeBaseUrl(host) {
  const url = new URL(String(host).trim());
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new Error("服务地址必须为不含凭据、查询参数或片段的 HTTPS base URL");
  }
  url.pathname = url.pathname.replace(/\/+$/, "").replace(/(?:\/v1)+$/, "") + "/v1";
  return url.toString().replace(/\/$/, "");
}

function bootstrap() {
  const scratch = loadEnvironment();
  Object.keys(scratch).forEach((k) => {
    if (process.env[k] === undefined) {
      process.env[k] = scratch[k];
    }
  });

  const mock = installWxServerSdkMock({
    cloudfunctionsRoot,
    storageDir: path.join(dataDir, "storage"),
    dbPath: path.join(dataDir, "db.json"),
    mockAi: process.env.MOCK_AI !== "0",
    wxContext: {}
  });

  return mock;
}

function listFunctions() {
  return fs
    .readdirSync(cloudfunctionsRoot, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(cloudfunctionsRoot, e.name, "index.js")))
    .map((e) => e.name);
}

async function runOne(mock, name, event) {
  if (listFunctions().indexOf(name) < 0) {
    throw new Error(`未找到云函数：${name}`);
  }
  const started = Date.now();
  const res = await mock.invokeFunction(name, event);
  const ms = Date.now() - started;
  console.log(`\n=== ${name}  (${ms}ms) ===`);
  console.log(JSON.stringify(res.result, null, 2));
  return res.result;
}

async function main() {
  const argv = process.argv.slice(2);
  const mock = bootstrap();

  try {
    if (!argv.length || argv[0] === "--help" || argv[0] === "-h") {
      console.log("用法：");
      console.log("  node tools/localdebug/run.js <functionName> '<event-json>'");
      console.log("  node tools/localdebug/run.js --scenario provider-check");
      console.log("  node tools/localdebug/run.js --list");
      console.log("环境变量：MOCK_AI=0 走真实 aiGateway；LDEBUG_ENV=<file> 注入 env");
      return;
    }

    if (argv[0] === "--list") {
      console.log("可本地调用的云函数：");
      listFunctions().forEach((n) => console.log("  -", n));
      return;
    }

    if (argv[0] === "--scenario") {
      const name = argv[1] || "provider-check";
      const scenario = require(path.join(__dirname, "scenarios", `${name}.js`));
      await scenario.run(mock, runOne);
      return;
    }

    const fnName = argv[0];
    const event = argv[1] ? JSON.parse(argv[1]) : {};
    await runOne(mock, fnName, event);
  } finally {
    await mock.close();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error("\n[localdebug] 失败：", e && e.stack ? e.stack : e);
    process.exit(1);
  });
}

module.exports = { bootstrap, runOne, listFunctions, repoRoot, loadEnvironment, normalizeBaseUrl };
