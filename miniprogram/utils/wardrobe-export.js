// Privacy-safe wardrobe backup export & restore serializer (JSON + RFC-4180 CSV).
"use strict";

const { calculateCpw } = require("./cpw");

const EXPORT_SCHEMA_VERSION = "1.0";

function sanitizeGarmentForExport(item) {
  if (!item || typeof item !== "object") return null;
  const wearCount = Math.max(0, Math.floor(Number(item.wearCount || 0)));
  const price = Number(item.price || 0) > 0 ? Number(item.price) : 0;
  return {
    id: String(item.id || item._id || "").trim(),
    name: String(item.name || item.title || "").trim(),
    category: String(item.category || "").trim(),
    subCategory: String(item.subCategory || "").trim(),
    brand: String(item.brand || "").trim(),
    colors: Array.isArray(item.colors) ? item.colors.slice() : [],
    seasons: Array.isArray(item.seasons) ? item.seasons.slice() : [],
    material: String(item.material || "").trim(),
    price,
    wearCount,
    cpw: calculateCpw(price, wearCount),
    status: String(item.status || "active").trim(),
    createdAt: Number(item.createdAt || 0) || 0,
    lastWornAt: Number(item.lastWornAt || 0) || 0
  };
}

function exportWardrobeJson(items, options) {
  const opts = options || {};
  const garments = (Array.isArray(items) ? items : [])
    .map(sanitizeGarmentForExport)
    .filter(Boolean);
  return JSON.stringify(
    {
      schemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt: opts.exportedAt || new Date().toISOString(),
      count: garments.length,
      items: garments
    },
    null,
    2
  );
}

function escapeCsvCell(value) {
  const text = String(value === undefined || value === null ? "" : value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function exportWardrobeCsv(items) {
  const headers = ["id", "name", "category", "subCategory", "brand", "colors", "seasons", "material", "price", "wearCount", "cpw", "status"];
  const rows = [headers.join(",")];
  (Array.isArray(items) ? items : [])
    .map(sanitizeGarmentForExport)
    .filter(Boolean)
    .forEach((g) => {
      const cells = [
        g.id,
        g.name,
        g.category,
        g.subCategory,
        g.brand,
        g.colors.join("/"),
        g.seasons.join("/"),
        g.material,
        g.price || "",
        g.wearCount,
        g.cpw === null ? "" : g.cpw,
        g.status
      ];
      rows.push(cells.map(escapeCsvCell).join(","));
    });
  return "\uFEFF" + rows.join("\r\n");
}

function parseWardrobeJsonBackup(rawJson) {
  let parsed;
  try {
    parsed = JSON.parse(String(rawJson || ""));
  } catch (_) {
    throw new Error("WARDROBE_BACKUP_INVALID_JSON");
  }
  if (!parsed || !Array.isArray(parsed.items)) {
    throw new Error("WARDROBE_BACKUP_INVALID_SCHEMA");
  }
  return {
    schemaVersion: String(parsed.schemaVersion || "unknown"),
    items: parsed.items.map(sanitizeGarmentForExport).filter((g) => g && g.name)
  };
}

module.exports = {
  EXPORT_SCHEMA_VERSION,
  sanitizeGarmentForExport,
  exportWardrobeJson,
  exportWardrobeCsv,
  parseWardrobeJsonBackup
};
