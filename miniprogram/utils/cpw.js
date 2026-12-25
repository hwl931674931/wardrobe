// Pure Cost-Per-Wear (CPW) & wardrobe diagnostics utility (zero wx dependency).
"use strict";

const IDLE_THRESHOLD_DAYS = 90;

function toPositiveNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function toWearCount(item) {
  const n = Math.floor(Number((item && item.wearCount) || 0));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function calculateCpw(price, wearCount) {
  const p = toPositiveNumber(price);
  const w = Math.floor(Number(wearCount) || 0);
  if (p <= 0) return null;
  if (w <= 0) return Number(p.toFixed(1));
  return Number((p / w).toFixed(1));
}

function classifyGarmentValue(item) {
  const cpw = calculateCpw(item && item.price, toWearCount(item));
  const wears = toWearCount(item);
  if (wears >= 10 && (cpw === null || cpw <= 30)) return "signature";
  if (wears >= 5 && (cpw === null || cpw <= 60)) return "high-value";
  if (wears === 0) return "unworn";
  return "regular";
}

function isIdleGarment(item, nowMs, idleDays) {
  const threshold = Number.isFinite(Number(idleDays)) ? Number(idleDays) : IDLE_THRESHOLD_DAYS;
  const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const status = String((item && item.status) || "").trim();
  if (status === "sold" || status === "archived") return false;

  const refTime = Number((item && (item.lastWornAt || item.createdAt)) || 0);
  if (!refTime) return toWearCount(item) === 0;
  const diffDays = (now - refTime) / (24 * 60 * 60 * 1000);
  return diffDays >= threshold;
}

function rankBestValueItems(items, limit) {
  const max = Math.max(1, Number(limit) || 5);
  return (Array.isArray(items) ? items : [])
    .filter((item) => item && toWearCount(item) > 0 && toPositiveNumber(item.price) > 0)
    .map((item) => ({
      id: item.id || item._id || "",
      name: item.name || item.title || "未命名单品",
      wearCount: toWearCount(item),
      price: toPositiveNumber(item.price),
      cpw: calculateCpw(item.price, toWearCount(item))
    }))
    .sort((a, b) => a.cpw - b.cpw || b.wearCount - a.wearCount)
    .slice(0, max);
}

function diagnoseWardrobe(items, options) {
  const opts = options || {};
  const nowMs = opts.nowMs || Date.now();
  const idleDays = opts.idleDays || IDLE_THRESHOLD_DAYS;
  const active = (Array.isArray(items) ? items : []).filter(
    (item) => item && item.status !== "sold" && item.status !== "archived"
  );

  const categoryCounts = {};
  let totalValue = 0;
  let totalWears = 0;
  let unwornCount = 0;
  let idleCount = 0;

  active.forEach((item) => {
    const cat = String(item.category || "other").trim().toLowerCase() || "other";
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    totalValue += toPositiveNumber(item.price);
    const wears = toWearCount(item);
    totalWears += wears;
    if (wears === 0) unwornCount += 1;
    if (isIdleGarment(item, nowMs, idleDays)) idleCount += 1;
  });

  const totalCount = active.length;
  const idleRatio = totalCount > 0 ? Number((idleCount / totalCount).toFixed(3)) : 0;
  const avgCpw = totalWears > 0 && totalValue > 0 ? Number((totalValue / totalWears).toFixed(1)) : null;

  return {
    totalCount,
    totalValue: Number(totalValue.toFixed(2)),
    totalWears,
    unwornCount,
    idleCount,
    idleRatio,
    avgCpw,
    categoryCounts,
    bestValue: rankBestValueItems(active, 3)
  };
}

module.exports = {
  IDLE_THRESHOLD_DAYS,
  calculateCpw,
  classifyGarmentValue,
  isIdleGarment,
  rankBestValueItems,
  diagnoseWardrobe
};
