#!/usr/bin/env node
// Runs every offline regression test under tools/localdebug sequentially.
// No network access or API keys are required. Run `npm run setup` first.
"use strict";

const { spawnSync } = require("node:child_process");
const path = require("node:path");

const repoRoot = path.resolve(__dirname, "..");
const tests = [
  "tools/localdebug/test-gateway-routing.js",
  "tools/localdebug/test-gateway-resume.js",
  "tools/localdebug/test-aliyun-config.js",
  "tools/localdebug/test-aliyun-payload.js",
  "tools/localdebug/test-aliyun-alpha.js",
  "tools/localdebug/test-aliyun-dashscope.js",
  "tools/localdebug/test-open-meteo.js",
  "tools/localdebug/test-init-cloud-db.js",
  "tools/localdebug/test-theme-system.js",
  "tools/localdebug/test-theme-contrast.js",
  "tools/localdebug/test-select-theme.js",
  "tools/localdebug/test-arcai-worker.js",
  "tools/localdebug/test-improvements.js",
  "tools/localdebug/test-ai-stage-report.js",
  "tools/localdebug/test-item-title.js",
  "tools/localdebug/test-display-sub-category.js",
  "tools/localdebug/test-warm-budget.js"
];

const failed = [];
for (const test of tests) {
  process.stdout.write(`\n=== ${test} ===\n`);
  const result = spawnSync(process.execPath, [path.join(repoRoot, test)], {
    cwd: repoRoot,
    stdio: "inherit",
    env: { ...process.env, MOCK_AI: process.env.MOCK_AI || "1" }
  });
  if (result.status !== 0) failed.push(test);
}

console.log(`\n${tests.length - failed.length}/${tests.length} test files passed.`);
if (failed.length) {
  console.error(`Failed:\n  ${failed.join("\n  ")}`);
  console.error("Hint: run `npm run setup` to install cloud-function dependencies.");
  process.exit(1);
}
