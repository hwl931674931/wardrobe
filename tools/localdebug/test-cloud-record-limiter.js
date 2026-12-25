"use strict";

const assert = require("node:assert/strict");
const {
  AI_RECOMMENDATION_RECORD_LIMIT,
  limitAiRecommendationRecords,
  sanitizeOutfitRecords
} = require("../../miniprogram/utils/cloud-record-limiter");

assert.equal(AI_RECOMMENDATION_RECORD_LIMIT, 60);

const records = [
  { recommendationKey: "2026-05-01", sceneId: "commute", generatedAt: "2026-05-01T08:00:00Z" },
  { recommendationKey: "2026-05-01", sceneId: "commute", generatedAt: "2026-05-01T09:00:00Z" },
  { recommendationKey: "2026-05-01", sceneId: "date", generatedAt: "2026-05-01T08:30:00Z" },
  { recommendationKey: "2026-05-02", sceneId: "sport", generatedAt: "2026-05-02T08:00:00Z" }
];

const limited = limitAiRecommendationRecords(records);
// Deduplicates duplicate sceneId within same batch and orders newest batch first
assert.equal(limited.length, 3);
assert.equal(limited[0].recommendationKey, "2026-05-02");
assert.equal(limited[1].generatedAt, "2026-05-01T09:00:00Z");

const outfits = sanitizeOutfitRecords([
  { id: "old", savedAt: "2026-04-01T10:00:00Z" },
  null,
  { id: "new", savedAt: "2026-05-10T10:00:00Z" }
]);
assert.equal(outfits.length, 2);
assert.equal(outfits[0].id, "new");

console.log("test-cloud-record-limiter passed");
