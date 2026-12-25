#!/usr/bin/env node
// Local deployment & engineering self-diagnostic tool (`npm run doctor`).
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { THEME_MAP } = require("../miniprogram/themes/index");
const { DEFAULT_THEME } = require("../miniprogram/config/theme");

const repoRoot = path.resolve(__dirname, "..");

function runDoctor(rootDir = repoRoot) {
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

  // 1. Node version >= 18
  const major = Number(process.versions.node.split(".")[0]);
  add("node-version", major >= 18, `Node.js v${process.versions.node}`);

  // 2. Cloud functions have index.js + package.json
  const cfRoot = path.join(rootDir, "cloudfunctions");
  const cfDirs = fs.existsSync(cfRoot)
    ? fs.readdirSync(cfRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
    : [];
  const brokenCf = cfDirs.filter(
    (name) =>
      !fs.existsSync(path.join(cfRoot, name, "index.js")) ||
      !fs.existsSync(path.join(cfRoot, name, "package.json"))
  );
  add("cloudfunctions-structure", brokenCf.length === 0 && cfDirs.length >= 10, `${cfDirs.length} functions checked`);

  // 3. Theme config validity
  add("default-theme-valid", Boolean(THEME_MAP[DEFAULT_THEME]), `DEFAULT_THEME="${DEFAULT_THEME}"`);

  // 4. Required public governance files
  const requiredDocs = ["LICENSE", "COMMERCIAL-LICENSE.md", "README.md", "CONTRIBUTING.md", "SECURITY.md", "CHANGELOG.md"];
  const missingDocs = requiredDocs.filter((f) => !fs.existsSync(path.join(rootDir, f)));
  add("governance-files", missingDocs.length === 0, missingDocs.length ? `missing: ${missingDocs.join(",")}` : "all present");

  // 5. Deployment templates present
  const templates = ["config/ai.env.example", "cloudbaserc.json.example"];
  const missingTemplates = templates.filter((f) => !fs.existsSync(path.join(rootDir, f)));
  add("deploy-templates", missingTemplates.length === 0, missingTemplates.length ? `missing: ${missingTemplates.join(",")}` : "all present");

  const ok = checks.every((c) => c.ok);
  return { ok, checks };
}

if (require.main === module) {
  const result = runDoctor(repoRoot);
  result.checks.forEach((c) => {
    console.log(`${c.ok ? "PASS" : "FAIL"} [${c.name}] ${c.detail}`);
  });
  process.exit(result.ok ? 0 : 1);
}

module.exports = { runDoctor };
