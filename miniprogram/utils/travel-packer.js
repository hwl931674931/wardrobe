// Pure travel duration, garment quota, and packing checklist helpers (zero wx dependency).
"use strict";

function parseIsoDate(dateStr) {
  const m = String(dateStr || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(utc) ? utc : null;
}

function computeTripDays(startDate, endDate) {
  const s = parseIsoDate(startDate);
  const e = parseIsoDate(endDate);
  if (s === null || e === null || e < s) return 1;
  return Math.floor((e - s) / (24 * 60 * 60 * 1000)) + 1;
}

function estimateGarmentQuota(days, options) {
  const d = Math.max(1, Math.min(30, Math.floor(Number(days) || 1)));
  const opts = options || {};
  const hasLaundry = Boolean(opts.hasLaundry);
  const effectiveDays = hasLaundry && d > 5 ? Math.ceil(d * 0.6) : d;
  const isCold = Number.isFinite(Number(opts.avgTempC)) && Number(opts.avgTempC) < 15;
  const isRainy = Boolean(opts.isRainy);

  return {
    days: d,
    tops: Math.min(effectiveDays, Math.max(2, Math.ceil(effectiveDays * 0.9))),
    bottoms: Math.max(1, Math.ceil(effectiveDays / 2.5)),
    outerwear: isCold ? Math.max(1, Math.min(2, Math.ceil(d / 4))) : 1,
    shoes: d >= 4 ? 2 : 1,
    underwearAndSocks: effectiveDays + 1,
    rainGear: isRainy ? 1 : 0
  };
}

function normalizeChecklistLabel(text) {
  return String(text || "").replace(/\s+/g, " ").trim().toLowerCase();
}

function mergePackingItems(existingList, incomingList) {
  const seen = new Set();
  const merged = [];

  function pushItem(raw) {
    const label = String((raw && (raw.name || raw.label || raw)) || "").trim();
    if (!label) return;
    const key = normalizeChecklistLabel(label);
    if (seen.has(key)) return;
    seen.add(key);
    merged.push({
      name: label,
      packed: Boolean(raw && typeof raw === "object" && raw.packed),
      category: String((raw && typeof raw === "object" && raw.category) || "general")
    });
  }

  (Array.isArray(existingList) ? existingList : []).forEach(pushItem);
  (Array.isArray(incomingList) ? incomingList : []).forEach(pushItem);
  return merged;
}

function calculatePackingProgress(items) {
  const list = Array.isArray(items) ? items : [];
  const total = list.length;
  const packed = list.filter((it) => it && it.packed).length;
  const percent = total > 0 ? Math.round((packed / total) * 100) : 0;
  return { packed, total, percent };
}

module.exports = {
  computeTripDays,
  estimateGarmentQuota,
  mergePackingItems,
  calculatePackingProgress
};
