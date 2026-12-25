"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  EXPORT_SCHEMA_VERSION,
  sanitizeGarmentForExport,
  exportWardrobeJson,
  exportWardrobeCsv,
  parseWardrobeJsonBackup
} = require("../../miniprogram/utils/wardrobe-export");

test("exportWardrobeJson strips internal private fields and round-trips cleanly", () => {
  const raw = [
    {
      id: "g1",
      name: "薄荷系西装",
      category: "outer",
      colors: ["薄荷绿"],
      seasons: ["春", "秋"],
      price: 500,
      wearCount: 5,
      _openid: "secret-openid-must-not-export",
      aiTaskClaim: "internal-lock"
    }
  ];
  const json = exportWardrobeJson(raw, { exportedAt: "2026-12-25T00:00:00Z" });
  assert.doesNotMatch(json, /secret-openid/);
  assert.doesNotMatch(json, /internal-lock/);

  const parsed = parseWardrobeJsonBackup(json);
  assert.equal(parsed.schemaVersion, EXPORT_SCHEMA_VERSION);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].cpw, 100);
  assert.equal(sanitizeGarmentForExport(null), null);
});

test("exportWardrobeCsv emits UTF-8 BOM and RFC-4180 escaped cells", () => {
  const csv = exportWardrobeCsv([
    { id: "g2", name: '法式, "温柔" 衬衫', category: "top", price: 199, wearCount: 2 }
  ]);
  assert.ok(csv.startsWith("\uFEFFid,name,category"));
  assert.match(csv, /"法式, ""温柔"" 衬衫"/);
  assert.throws(() => parseWardrobeJsonBackup("not-json"), /WARDROBE_BACKUP_INVALID_JSON/);
  assert.throws(() => parseWardrobeJsonBackup("{}"), /WARDROBE_BACKUP_INVALID_SCHEMA/);
});
