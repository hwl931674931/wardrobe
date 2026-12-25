#!/usr/bin/env node
// Public-repository sanitization guard.
// Blocks accidental commits of real AppIDs, CloudBase env IDs, private configs, or API keys.
"use strict";

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const repoRoot = path.resolve(__dirname, "..");
const errors = [];

function fail(msg) {
  errors.push(msg);
}

// 1. project.config.json must keep touristappid
const projectConfigPath = path.join(repoRoot, "project.config.json");
try {
  const cfg = JSON.parse(fs.readFileSync(projectConfigPath, "utf8"));
  if (cfg.appid !== "touristappid") {
    fail(`project.config.json: expected appid="touristappid", got ${JSON.stringify(cfg.appid)}`);
  }
} catch (err) {
  fail(`project.config.json: failed to parse (${err.message})`);
}

// 2. miniprogram/envList.js must keep envList empty
try {
  const envListMod = require(path.join(repoRoot, "miniprogram", "envList.js"));
  if (!Array.isArray(envListMod.envList) || envListMod.envList.length > 0) {
    fail(`miniprogram/envList.js: envList must be empty in public repo, got ${JSON.stringify(envListMod.envList)}`);
  }
} catch (err) {
  fail(`miniprogram/envList.js: failed to load (${err.message})`);
}

// 3. miniprogram/utils/data.js must not hardcode a real cloud:// bucket
const dataJs = fs.readFileSync(path.join(repoRoot, "miniprogram", "utils", "data.js"), "utf8");
for (const match of dataJs.matchAll(/cloud:\/\/[^\s'"`]+/g)) {
  if (!match[0].includes("YOUR_ENV_ID")) {
    fail(`miniprogram/utils/data.js: unexpected real cloud:// URI (${match[0]})`);
  }
}

// 4. Scan tracked files for forbidden private files and leaked secrets/IDs
const trackedFiles = execFileSync("git", ["ls-files", "-z"], { cwd: repoRoot, encoding: "utf8" })
  .split("\0")
  .filter(Boolean);

const forbiddenFiles = [
  /^\.env(\..+)?$/,
  /^config\/ai\.env\.local$/,
  /^scripts\/\.env$/,
  /^project\.private\.config\.json$/
];
const allowedEnvExamples = /\.example$/;

const scanExtensions = new Set([".js", ".json", ".md", ".ps1", ".sh", ".yml", ".yaml", ".wxml", ".wxss", ".defaults", ".example"]);
const secretRules = [
  { name: "real CloudBase envId", regex: /\bcloud1-[a-z0-9]{6,}\b/g, allow: /^cloud1-(?:xxxx|example|demo|placeholder)/i },
  { name: "real WeChat AppID", regex: /\bwx[0-9a-f]{16}\b/g, allow: /^wx0{16}$/ },
  { name: "sk- API key", regex: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { name: "Tencent Cloud AKID", regex: /\bAKID[A-Za-z0-9]{16,}\b/g },
  { name: "hardcoded upstream API host", regex: /\b(?:arcaiapi\.com|apis\.tianapi\.com|dashscope\.aliyuncs\.com)\b/gi }
];

for (const rel of trackedFiles) {
  if (forbiddenFiles.some((re) => re.test(rel)) && !allowedEnvExamples.test(rel)) {
    fail(`${rel}: private config file must not be tracked in public repo`);
    continue;
  }
  if (rel === "tools/check-public-sanitization.js" || rel.endsWith("package-lock.json")) {
    continue;
  }
  const ext = path.extname(rel).toLowerCase();
  if (!scanExtensions.has(ext)) continue;

  const fullPath = path.join(repoRoot, rel);
  if (!fs.existsSync(fullPath)) continue;
  const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);

  lines.forEach((line, idx) => {
    for (const rule of secretRules) {
      for (const m of line.matchAll(rule.regex)) {
        if (rule.allow && rule.allow.test(m[0])) continue;
        fail(`${rel}:${idx + 1}: possible ${rule.name} detected (${m[0].slice(0, 12)}...)`);
      }
    }
  });
}

if (errors.length > 0) {
  console.error("Public sanitization check FAILED:");
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(`Public sanitization check passed (${trackedFiles.length} tracked files checked).`);
