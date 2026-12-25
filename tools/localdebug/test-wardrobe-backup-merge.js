"use strict";

const assert = require("node:assert/strict");
const { exportWardrobeJson } = require("../../miniprogram/utils/wardrobe-export");
const { mergeImportedWardrobeBackup } = require("../../miniprogram/utils/wardrobe-backup-merge");

const existing = [
  { id: "item-1", title: "白色衬衫", category: "tops", purchasePrice: 299, wearCount: 5 }
];

const exported = exportWardrobeJson([
  { id: "item-1", title: "白色衬衫", category: "tops", price: 299, wearCount: 5 },
  { id: "item-2", title: "藏青西装裤", category: "bottoms", price: 399, wearCount: 3, colors: ["藏青"], seasons: ["春", "秋"] },
  { id: "item-dup", title: " 白色衬衫 ", category: "tops", price: 199, wearCount: 1 }
]);

const res = mergeImportedWardrobeBackup(existing, exported, { nowIso: "2026-12-26T00:00:00Z", idPrefix: "test-r" });
assert.equal(res.ok, true);
assert.equal(res.addedCount, 1);
assert.equal(res.skippedCount, 2);
assert.equal(res.mergedItems.length, 2);
assert.equal(res.mergedItems[1].title, "藏青西装裤");
assert.equal(res.mergedItems[1].restoredFromBackup, true);

const bad = mergeImportedWardrobeBackup(existing, "{not valid json");
assert.equal(bad.ok, false);
assert.equal(bad.mergedItems.length, 1);

console.log("test-wardrobe-backup-merge passed");
