// Pure client-side image upload pre-validation and safe cloud storage path builder.
"use strict";

const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MIN_DIMENSION = 120;
const MAX_DIMENSION = 6000;

function extractExtension(filePath) {
  const match = String(filePath || "").trim().toLowerCase().match(/\.([a-z0-9]{2,5})(?:\?.*)?$/);
  return match ? match[1] : "";
}

function validateUploadImageMeta(meta) {
  const m = meta || {};
  const ext = extractExtension(m.path || m.tempFilePath || m.ext ? `.${m.ext}` : "");
  const effectiveExt = m.ext ? String(m.ext).trim().toLowerCase().replace(/^\./, "") : extractExtension(m.path || m.tempFilePath);
  if (!ALLOWED_EXTENSIONS.has(effectiveExt)) {
    return { ok: false, code: "UPLOAD_UNSUPPORTED_FORMAT", message: "仅支持 JPG / PNG / WebP 图片" };
  }
  const size = Number(m.size || 0);
  if (size > MAX_UPLOAD_BYTES) {
    return { ok: false, code: "UPLOAD_FILE_TOO_LARGE", message: "图片大小不能超过 10MB" };
  }
  const w = Number(m.width || 0);
  const h = Number(m.height || 0);
  if (w > 0 && h > 0) {
    if (w < MIN_DIMENSION || h < MIN_DIMENSION) {
      return { ok: false, code: "UPLOAD_IMAGE_TOO_SMALL", message: "图片分辨率过低，请上传清晰照片" };
    }
    if (w > MAX_DIMENSION || h > MAX_DIMENSION) {
      return { ok: false, code: "UPLOAD_IMAGE_TOO_LARGE_DIM", message: "图片尺寸过大" };
    }
    const aspect = Math.max(w / h, h / w);
    if (aspect > 4) {
      return { ok: false, code: "UPLOAD_EXTREME_ASPECT", message: "图片长宽比异常，请裁剪后再上传" };
    }
  }
  return { ok: true, ext: effectiveExt === "jpeg" ? "jpg" : effectiveExt };
}

function buildSafeUploadCloudPath(owner, timestamp, ext) {
  const safeOwner = String(owner || "user").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48) || "user";
  const ts = Math.max(1, Math.floor(Number(timestamp) || Date.now()));
  const safeExt = ALLOWED_EXTENSIONS.has(String(ext || "").toLowerCase()) ? String(ext).toLowerCase() : "jpg";
  return `wardrobe-uploads/${safeOwner}/${ts}.${safeExt}`;
}

module.exports = {
  ALLOWED_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  extractExtension,
  validateUploadImageMeta,
  buildSafeUploadCloudPath
};
