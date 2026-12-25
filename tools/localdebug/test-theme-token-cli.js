"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const repoRoot = path.resolve(__dirname, "../..");
const res = spawnSync(process.execPath, [path.join(repoRoot, "tools/check-theme-tokens.js")], {
  cwd: repoRoot,
  encoding: "utf8"
});

assert.equal(res.status, 0, res.stderr || res.stdout);
assert.ok(res.stdout.includes("Theme token check passed:"));
assert.ok(res.stdout.includes("WCAG AA verified"));

console.log("test-theme-token-cli passed");
