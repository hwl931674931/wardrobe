// Pure AI recommendation & outfit record batch limiter extracted from utils/cloud.
"use strict";

const AI_RECOMMENDATION_RECORD_BATCH_LIMIT = 15;
const AI_RECOMMENDATION_SCENE_RECORD_LIMIT = 4;
const AI_RECOMMENDATION_RECORD_LIMIT =
  AI_RECOMMENDATION_RECORD_BATCH_LIMIT * AI_RECOMMENDATION_SCENE_RECORD_LIMIT;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function getRecordTimestamp(value) {
  if (!value) return 0;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeAiRecommendationRecords(records) {
  return (Array.isArray(records) ? records : [])
    .filter((record) => record && typeof record === "object")
    .map((record) => clone(record))
    .sort(
      (left, right) =>
        getRecordTimestamp((right && right.generatedAt) || "") -
        getRecordTimestamp((left && left.generatedAt) || "")
    );
}

function getAiRecommendationRecordBatchKey(record, index) {
  return (
    String((record && record.recommendationKey) || "").trim() ||
    String((record && record.date) || "").trim() ||
    String((record && record.generatedAt) || "").trim() ||
    `record-${index}`
  );
}

function getAiRecommendationRecordTimestamp(record) {
  return (
    getRecordTimestamp(record && record.generatedAt) ||
    getRecordTimestamp(record && record.date) ||
    0
  );
}

function limitAiRecommendationRecords(records) {
  const normalizedRecords = normalizeAiRecommendationRecords(records);
  const batchMap = {};
  const batches = [];

  normalizedRecords.forEach((record, index) => {
    const key = getAiRecommendationRecordBatchKey(record, index);
    let batch = batchMap[key];
    if (!batch) {
      batch = {
        key,
        firstIndex: index,
        timestamp: getAiRecommendationRecordTimestamp(record),
        sceneMap: {},
        records: []
      };
      batchMap[key] = batch;
      batches.push(batch);
    }

    batch.timestamp = Math.max(batch.timestamp, getAiRecommendationRecordTimestamp(record));

    const sceneId = String((record && record.sceneId) || "").trim();
    if (sceneId && batch.sceneMap[sceneId]) {
      return;
    }
    if (batch.records.length >= AI_RECOMMENDATION_SCENE_RECORD_LIMIT) {
      return;
    }

    if (sceneId) {
      batch.sceneMap[sceneId] = true;
    }
    batch.records.push(record);
  });

  return batches
    .sort((left, right) => {
      if (right.timestamp !== left.timestamp) {
        return right.timestamp - left.timestamp;
      }
      return left.firstIndex - right.firstIndex;
    })
    .slice(0, AI_RECOMMENDATION_RECORD_BATCH_LIMIT)
    .reduce((result, batch) => result.concat(batch.records), [])
    .slice(0, AI_RECOMMENDATION_RECORD_LIMIT);
}

function sanitizeOutfitRecords(records) {
  return (Array.isArray(records) ? records : [])
    .filter((record) => record && typeof record === "object")
    .map((record) => clone(record))
    .sort(
      (left, right) =>
        getRecordTimestamp((right && right.savedAt) || "") -
        getRecordTimestamp((left && left.savedAt) || "")
    );
}

module.exports = {
  AI_RECOMMENDATION_RECORD_BATCH_LIMIT,
  AI_RECOMMENDATION_SCENE_RECORD_LIMIT,
  AI_RECOMMENDATION_RECORD_LIMIT,
  getRecordTimestamp,
  normalizeAiRecommendationRecords,
  limitAiRecommendationRecords,
  sanitizeOutfitRecords
};
