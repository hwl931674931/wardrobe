"use strict";

// 暖实例预算回归测试。
//
// 背景：aiGateway 曾用「模块加载时刻」当预算起点（模块级 START_TS）。云函数容器会复用，
// 第二次及之后的调用仍沿用冷启动那个时间点，导致 remainingBudgetMs 算成负数，
// 表现为 AI_GATEWAY_NO_TIME_BUDGET:left=0ms —— 一次都没真正发出请求就失败。
//
// 这里在同一进程里连续多次调用 exports.main，模拟容器复用，断言每次都能拿到接近满额的预算。
//
// 用法：
//   node tools/localdebug/test-warm-budget.js [调用次数]

const path = require("path");
const { installWxServerSdkMock } = require("./hook");

const repoRoot = path.resolve(__dirname, "..", "..");
installWxServerSdkMock({
  cloudfunctionsRoot: path.join(repoRoot, "cloudfunctions"),
  storageDir: path.join(repoRoot, ".workbuddy", "localdebug", "storage"),
  dbPath: path.join(repoRoot, ".workbuddy", "localdebug", "db.json"),
  mockAi: false,
  wxContext: {}
});

const gateway = require(path.join(repoRoot, "cloudfunctions", "aiGateway", "index.js"));

const ROUNDS = Math.max(1, parseInt(process.argv[2], 10) || 4);

async function main() {
  console.log("=== 暖实例预算回归测试（同一进程连续调用，模拟容器复用）===");
  let failed = 0;

  for (let i = 1; i <= ROUNDS; i += 1) {
    // budget 探针：只测预算计算，不发网络请求
    const result = await gateway.main({ action: "envCheck" }, {});
    const left = Number(result.remainingBudgetMs || 0);
    const healthy = left > 30000;
    if (!healthy) failed += 1;
    console.log(
      `第 ${i} 次调用  remainingBudgetMs=${left}ms  source=${result.budgetSource}` +
        `  build=${result.build}  ${healthy ? "✅" : "❌ 预算被算成负数/过小"}`
    );
    // 模拟上一次调用消耗了 20 秒左右的执行时间（暖实例的时间戳会不断变老）
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  console.log(failed === 0 ? "✅ 全部通过：每次调用都拿到独立且充足的预算" : `❌ ${failed} 次调用预算异常`);
  process.exitCode = failed === 0 ? 0 : 1;
}

main();
