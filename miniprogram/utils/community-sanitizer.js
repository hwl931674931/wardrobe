// Pure community post sanitization, tag normalization, and report validation helpers.
"use strict";

const MAX_TITLE_LEN = 36;
const MAX_CAPTION_LEN = 240;
const MAX_TAGS = 5;
const VALID_REPORT_REASONS = ["spam", "inappropriate", "copyright", "harassment", "other"];

function stripControlChars(value) {
  return String(value === undefined || value === null ? "" : value)
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizePostDraft(draft) {
  const d = draft || {};
  const title = stripControlChars(d.title).slice(0, MAX_TITLE_LEN);
  const caption = stripControlChars(d.caption || d.description).slice(0, MAX_CAPTION_LEN);
  const rawTags = Array.isArray(d.tags) ? d.tags : [];
  const seen = new Set();
  const tags = [];
  rawTags.forEach((raw) => {
    const clean = stripControlChars(raw).replace(/^#+/, "").slice(0, 14);
    if (!clean || seen.has(clean.toLowerCase()) || tags.length >= MAX_TAGS) return;
    seen.add(clean.toLowerCase());
    tags.push(clean);
  });

  const itemIds = Array.isArray(d.itemIds)
    ? Array.from(new Set(d.itemIds.map((id) => String(id || "").trim()).filter(Boolean))).slice(0, 8)
    : [];

  return {
    title,
    caption,
    tags,
    itemIds,
    valid: Boolean(title && itemIds.length > 0)
  };
}

function validateReportPayload(payload) {
  const p = payload || {};
  const postId = String(p.postId || "").trim();
  const reason = String(p.reason || "").trim().toLowerCase();
  const detail = stripControlChars(p.detail).slice(0, 160);
  if (!postId) return { ok: false, error: "REPORT_POST_ID_REQUIRED" };
  if (!VALID_REPORT_REASONS.includes(reason)) return { ok: false, error: "REPORT_REASON_INVALID" };
  return { ok: true, postId, reason, detail };
}

module.exports = {
  MAX_TITLE_LEN,
  MAX_CAPTION_LEN,
  MAX_TAGS,
  VALID_REPORT_REASONS,
  stripControlChars,
  sanitizePostDraft,
  validateReportPayload
};
