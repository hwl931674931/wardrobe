// Pure local wx.storage quota estimator and LRU eviction planner.
"use strict";

const DEFAULT_STORAGE_LIMIT_BYTES = 8 * 1024 * 1024; // Leave 2MB safety buffer under WeChat 10MB cap

function estimateUtf8Bytes(value) {
  const text = typeof value === "string" ? value : JSON.stringify(value === undefined ? "" : value);
  if (typeof Buffer !== "undefined" && typeof Buffer.byteLength === "function") {
    return Buffer.byteLength(text, "utf8");
  }
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

function planLruEvictions(entries, maxBytes) {
  const limit = Math.max(1024, Number(maxBytes) || DEFAULT_STORAGE_LIMIT_BYTES);
  const normalized = (Array.isArray(entries) ? entries : [])
    .filter((e) => e && e.key)
    .map((e) => ({
      key: String(e.key),
      bytes: Number.isFinite(Number(e.bytes)) ? Number(e.bytes) : estimateUtf8Bytes(e.value),
      lastAccessAt: Number(e.lastAccessAt || 0),
      pinned: Boolean(e.pinned)
    }));

  let totalBytes = normalized.reduce((sum, e) => sum + e.bytes, 0);
  if (totalBytes <= limit) {
    return { totalBytes, evictedKeys: [], remainingBytes: totalBytes };
  }

  const evictable = normalized
    .filter((e) => !e.pinned)
    .sort((a, b) => a.lastAccessAt - b.lastAccessAt);

  const evictedKeys = [];
  for (let i = 0; i < evictable.length && totalBytes > limit; i += 1) {
    evictedKeys.push(evictable[i].key);
    totalBytes -= evictable[i].bytes;
  }

  return {
    totalBytes: normalized.reduce((sum, e) => sum + e.bytes, 0),
    evictedKeys,
    remainingBytes: Math.max(0, totalBytes)
  };
}

module.exports = {
  DEFAULT_STORAGE_LIMIT_BYTES,
  estimateUtf8Bytes,
  planLruEvictions
};
