// Pure deduplicating JSON backup restore helper for Wardrobe items.
"use strict";

const { parseWardrobeJsonBackup } = require("./wardrobe-export");

function makeDedupKey(item) {
  const title = String((item && (item.title || item.name)) || "").trim().toLowerCase();
  const category = String((item && item.category) || "tops").trim().toLowerCase();
  return `${category}::${title}`;
}

function mergeImportedWardrobeBackup(existingItems, rawJsonText, options) {
  const opts = options || {};
  const nowIso = opts.nowIso || new Date().toISOString();
  const idPrefix = opts.idPrefix || `restored-${Date.now()}`;

  let parsed;
  try {
    parsed = parseWardrobeJsonBackup(rawJsonText);
  } catch (error) {
    return {
      ok: false,
      error: (error && error.message) || "INVALID_BACKUP_JSON",
      mergedItems: Array.isArray(existingItems) ? existingItems.slice() : [],
      addedCount: 0,
      skippedCount: 0
    };
  }

  const base = Array.isArray(existingItems) ? existingItems.slice() : [];
  const seenIds = new Set();
  const seenKeys = new Set();

  base.forEach((item) => {
    if (!item || typeof item !== "object") return;
    if (item.id) seenIds.add(String(item.id).trim());
    seenKeys.add(makeDedupKey(item));
  });

  const incoming = Array.isArray(parsed && parsed.items) ? parsed.items : [];
  let addedCount = 0;
  let skippedCount = 0;

  incoming.forEach((raw, idx) => {
    if (!raw || typeof raw !== "object") {
      skippedCount += 1;
      return;
    }
    const title = String(raw.name || raw.title || "").trim();
    if (!title) {
      skippedCount += 1;
      return;
    }

    const rawId = String(raw.id || "").trim();
    const dedupKey = makeDedupKey(raw);
    if ((rawId && seenIds.has(rawId)) || seenKeys.has(dedupKey)) {
      skippedCount += 1;
      return;
    }

    const nextId = rawId && !seenIds.has(rawId) ? rawId : `${idPrefix}-${idx}`;
    seenIds.add(nextId);
    seenKeys.add(dedupKey);

    base.push({
      id: nextId,
      title,
      name: title,
      category: String(raw.category || "tops").trim().toLowerCase() || "tops",
      subCategory: String(raw.subCategory || "").trim(),
      brand: String(raw.brand || "").trim(),
      colors: Array.isArray(raw.colors) ? raw.colors.slice(0, 5) : [],
      seasons: Array.isArray(raw.seasons) ? raw.seasons.slice(0, 4) : [],
      season: Array.isArray(raw.seasons) ? raw.seasons.slice(0, 4) : [],
      material: String(raw.material || "").trim(),
      purchasePrice: Number(raw.price || 0) > 0 ? Number(raw.price) : 0,
      price: Number(raw.price || 0) > 0 ? Number(raw.price) : 0,
      wearCount: Math.max(0, Math.floor(Number(raw.wearCount || 0))),
      status: String(raw.status || "active").trim() || "active",
      createdAt: nowIso,
      updatedAt: nowIso,
      restoredFromBackup: true
    });
    addedCount += 1;
  });

  return {
    ok: true,
    error: "",
    mergedItems: base,
    addedCount,
    skippedCount
  };
}

module.exports = {
  mergeImportedWardrobeBackup
};
