// Pure privacy-safe upload log formatter (FNV-1a item ID hashing, no raw paths/secrets).
"use strict";

function hashUploadItemId(itemId) {
  let hash = 2166136261;
  const text = String(itemId || "pending");
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619) >>> 0;
  }
  return `u-${hash.toString(16).padStart(8, "0")}`;
}

function buildUploadLogEntry(stage, status, itemId, startedAt, nowMs) {
  const start = Number.isFinite(Number(startedAt)) ? Number(startedAt) : Date.now();
  const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  return {
    stage: String(stage || "unknown"),
    status: String(status || "unknown"),
    item: hashUploadItemId(itemId),
    elapsedMs: Math.max(0, now - start)
  };
}

module.exports = {
  hashUploadItemId,
  buildUploadLogEntry
};
