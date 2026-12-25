#!/usr/bin/env node
// CLI helper to configure the deploy-time default skin in miniprogram/config/theme.js.
// Usage:
//   node tools/select-theme.js --list
//   node tools/select-theme.js sage
//   node tools/select-theme.js obsidian --lock
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { THEME_MAP, listThemes } = require("../miniprogram/themes/index");

const configPath = path.resolve(__dirname, "../miniprogram/config/theme.js");

function renderThemeConfig(themeId, allowRuntimeSwitch) {
  const lines = [
    "// 部署期默认皮肤配置：修改 DEFAULT_THEME 即可切换整套小程序的默认视觉风格。",
    "// 可通过 `npm run theme:set -- <themeId>` 自动更新此文件。",
    "// 可选值："
  ];
  listThemes().forEach((item) => {
    lines.push(`//   "${item.id}" — ${item.name}（${item.englishName}）`);
  });
  lines.push("");
  lines.push(`const DEFAULT_THEME = "${themeId}";`);
  lines.push(`const ALLOW_RUNTIME_THEME_SWITCH = ${allowRuntimeSwitch ? "true" : "false"};`);
  lines.push("");
  lines.push("module.exports = {");
  lines.push("  DEFAULT_THEME,");
  lines.push("  ALLOW_RUNTIME_THEME_SWITCH");
  lines.push("};");
  lines.push("");
  return lines.join("\n");
}

function applyThemeSelection(targetConfigPath, themeId, options = {}) {
  const normalized = String(themeId || "").trim().toLowerCase();
  if (!THEME_MAP[normalized]) {
    throw new Error(`UNKNOWN_THEME:${normalized}`);
  }
  const allowRuntime = options.lock ? false : true;
  const content = renderThemeConfig(normalized, allowRuntime);
  fs.writeFileSync(targetConfigPath, content, "utf8");
  return { themeId: normalized, allowRuntimeSwitch: allowRuntime, theme: THEME_MAP[normalized] };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("--list") || args.includes("-l")) {
    console.log("Available skins:");
    listThemes().forEach((t) => {
      console.log(`  ${t.id.padEnd(10)} ${t.name} (${t.englishName}) - ${t.description}`);
    });
    process.exit(0);
  }
  const lock = args.includes("--lock");
  const targetId = args.find((a) => !a.startsWith("-"));
  try {
    const result = applyThemeSelection(configPath, targetId, { lock });
    console.log(
      `Updated DEFAULT_THEME="${result.themeId}" (${result.theme.name}), ALLOW_RUNTIME_THEME_SWITCH=${result.allowRuntimeSwitch}`
    );
  } catch (err) {
    console.error(`Invalid theme "${targetId}". Run with --list to see valid skin IDs.`);
    process.exit(1);
  }
}

module.exports = {
  renderThemeConfig,
  applyThemeSelection
};
