// Pure non-secret self-diagnostic report builder for Profile diagnostics sheet.
"use strict";

const { contrastRatio } = require("./theme-contrast");
const { diagnoseWardrobe } = require("./cpw");

function formatBytesKb(bytes) {
  const num = Math.max(0, Number(bytes) || 0);
  if (num < 1024) return `${num} B`;
  return `${(num / 1024).toFixed(1)} KB`;
}

function buildProfileDiagnostics(input) {
  const ctx = input || {};
  const cloudReady = Boolean(ctx.cloudReady);
  const isLoggedIn = Boolean(ctx.isLoggedIn);
  const theme = ctx.theme || { id: "cream", name: "法式奶油", tokens: {} };
  const tokens = theme.tokens || {};
  const textContrast = contrastRatio(tokens["--text-primary"], tokens["--bg-page"]);
  const storage = ctx.storageUsage || { totalBytes: 0, limitBytes: 8 * 1024 * 1024, ratio: 0 };
  const diagnosis = diagnoseWardrobe(ctx.wardrobeItems || []);
  const outfitCount = Array.isArray(ctx.outfitRecords) ? ctx.outfitRecords.length : 0;
  const usagePct = Math.min(100, Math.round(Number(storage.ratio || 0) * 100));

  return {
    summaryBadge: cloudReady ? "运行正常" : "离线本地模式",
    rows: [
      {
        label: "云开发连接",
        value: cloudReady ? "已连接 CloudBase" : "离线 / 演示模式",
        ok: cloudReady
      },
      {
        label: "登录状态",
        value: isLoggedIn ? "已登录（云同步开启）" : "访客预览态",
        ok: isLoggedIn
      },
      {
        label: "当前皮肤与对比度",
        value: `${theme.name || theme.id} · ${textContrast ? `${textContrast}:1 (AA)` : "已加载"}`,
        ok: !textContrast || textContrast >= 4.5
      },
      {
        label: "本地分片缓存占用",
        value: `${formatBytesKb(storage.totalBytes)} / ${formatBytesKb(storage.limitBytes)} (${usagePct}%)`,
        ok: usagePct < 85
      },
      {
        label: "衣橱单品健康度",
        value: `共 ${diagnosis.totalCount} 件 · 闲置 ${diagnosis.idleCount} 件 · 未穿 ${diagnosis.unwornCount} 件`,
        ok: true
      },
      {
        label: "穿搭打卡记录",
        value: `${outfitCount} 条历史搭配`,
        ok: true
      }
    ]
  };
}

module.exports = {
  formatBytesKb,
  buildProfileDiagnostics
};
