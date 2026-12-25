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
  "tools/localdebug/test-cpw.js",
  "tools/localdebug/test-weather-advice.js",
  "tools/localdebug/test-travel-packer.js",
  "tools/localdebug/test-wardrobe-filter.js",
  "tools/localdebug/test-wardrobe-export.js",
  "tools/localdebug/test-outfit-calendar.js",
  "tools/localdebug/test-error-catalog.js",
  "tools/localdebug/test-auth-login.js",
  "tools/localdebug/test-reverse-geocode.js",
  "tools/localdebug/test-weather-now.js",
  "tools/localdebug/test-ai-travel-packing.js",
  "tools/localdebug/test-ai-weather-check.js",
  "tools/localdebug/test-canvas-layout.js",
  "tools/localdebug/test-scene-matcher.js",
  "tools/localdebug/test-community-sanitizer.js",
  "tools/localdebug/test-profile-metrics.js",
  "tools/localdebug/test-season-router.js",
  "tools/localdebug/test-color-harmony.js",
  "tools/localdebug/test-doctor.js",
  "tools/localdebug/test-outfit-scoring.js",
  "tools/localdebug/test-wardrobe-stats.js",
  "tools/localdebug/test-image-guard.js",
  "tools/localdebug/test-travel-weather-map.js",
  "tools/localdebug/test-share-card.js",
  "tools/localdebug/test-storage-quota.js",
  "tools/localdebug/test-ai-cloth-parse.js",
  "tools/localdebug/test-ai-match-outfit.js",
  "tools/localdebug/test-aliyun-e2e-flow.js",
  "tools/localdebug/test-transfer-publish.js",
  "tools/localdebug/test-transfer-feed.js",
  "tools/localdebug/test-transfer-moderation.js",
  "tools/localdebug/test-wardrobe-classifier.js",
  "tools/localdebug/test-greeting.js",
  "tools/localdebug/test-date-helper.js",
  "tools/localdebug/test-weather-icons.js",
  "tools/localdebug/test-hero-style.js",
  "tools/localdebug/test-cloud-state-filter.js",
  "tools/localdebug/test-cloud-record-limiter.js",
  "tools/localdebug/test-cloud-log.js",
  "tools/localdebug/test-theme-persistence.js",
  "tools/localdebug/test-auth-util.js",
  "tools/localdebug/test-data-seed.js",
  "tools/localdebug/test-recommendation-helpers.js",
  "tools/localdebug/test-wardrobe-diagnosis-e2e.js",
  "tools/localdebug/test-travel-e2e.js",
  "tools/localdebug/test-outfit-pipeline-e2e.js",
  "tools/localdebug/test-profile-analytics-e2e.js",
  "tools/localdebug/test-aliyun-retry-edge.js",
  "tools/localdebug/test-wardrobe-item-helpers.js",
  "tools/localdebug/test-open-meteo-edge.js",
  "tools/localdebug/test-ai-stage-edge.js",
  "tools/localdebug/test-image-guard-edge.js",
  "tools/localdebug/test-storage-quota-edge.js",
  "tools/localdebug/test-error-catalog-edge.js",
  "tools/localdebug/test-community-sanitizer-edge.js",
  "tools/localdebug/test-outfit-badge.js",
  "tools/localdebug/test-wardrobe-backup-merge.js",
  "tools/localdebug/test-profile-diagnostics.js",
  "tools/localdebug/test-region-helper.js",
  "tools/localdebug/test-feed-layout.js",
  "tools/localdebug/test-store-sharding.js",
  "tools/localdebug/test-onboarding.js",
  "tools/localdebug/test-share-util.js",
  "tools/localdebug/test-cloud-error-format.js",
  "tools/localdebug/test-smoke-check.js",
  "tools/localdebug/test-theme-token-cli.js",
  "tools/localdebug/test-check-public.js",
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
