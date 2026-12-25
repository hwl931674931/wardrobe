"use strict";

const assert = require("node:assert/strict");
const { getTheme } = require("../../miniprogram/themes/index");
const { buildProfileDiagnostics, formatBytesKb } = require("../../miniprogram/utils/profile-diagnostics");

assert.equal(formatBytesKb(512), "512 B");
assert.equal(formatBytesKb(2048), "2.0 KB");

const report = buildProfileDiagnostics({
  cloudReady: true,
  isLoggedIn: true,
  theme: getTheme("obsidian"),
  storageUsage: { totalBytes: 12288, limitBytes: 8 * 1024 * 1024, ratio: 0.0015 },
  wardrobeItems: [
    { id: "1", category: "tops", wearCount: 6, price: 200 },
    { id: "2", category: "bottoms", wearCount: 0, price: 300 }
  ],
  outfitRecords: [{ id: "r1" }, { id: "r2" }]
});

assert.equal(report.summaryBadge, "运行正常");
assert.equal(report.rows.length, 6);
assert.ok(report.rows.every((r) => r.ok === true));
assert.ok(report.rows[2].value.includes("极简暗夜"));
assert.ok(report.rows[3].value.includes("12.0 KB"));

console.log("test-profile-diagnostics passed");
