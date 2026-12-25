"use strict";

const { URL } = require("url");

const DEFAULT_PROMPT =
  "将图片中的主体衣物提取为平铺电商展示图：居中完整呈现衣物轮廓与细节，去除人物、衣架与杂乱背景，使用纯白干净背景，保持原衣物颜色、版型与材质不变。";

const VALID_ALPHA_MODES = new Set(["auto-key", "strict", "skip"]);

function normalizeText(value) {
  return String(value === undefined || value === null ? "" : value).trim();
}

function parseHttpsUrl(raw, envName, allowPath = true) {
  const value = normalizeText(raw);
  if (!value) {
    throw new Error(`AI_GATEWAY_MISSING_ENV_${envName}`);
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch (_) {
    throw new Error(`AI_GATEWAY_INVALID_ENV_${envName}`);
  }
  if (parsed.protocol !== "https:" || !parsed.hostname) {
    throw new Error(`AI_GATEWAY_INVALID_ENV_${envName}`);
  }
  if (!allowPath && parsed.pathname && parsed.pathname !== "/") {
    throw new Error(`AI_GATEWAY_INVALID_ENV_${envName}`);
  }
  return `${parsed.origin}${parsed.pathname.replace(/\/$/, "")}`;
}

function resolveAlphaMode(env = process.env) {
  const mode = normalizeText(env.ALIYUN_ALPHA_MODE || "auto-key").toLowerCase();
  return VALID_ALPHA_MODES.has(mode) ? mode : "auto-key";
}

function resolveAlphaTolerance(env = process.env) {
  const parsed = Number(env.ALIYUN_ALPHA_TOLERANCE);
  if (!Number.isFinite(parsed)) return 28;
  return Math.max(8, Math.min(80, Math.round(parsed)));
}

function resolveAliyunConfig(env = process.env) {
  const imageEndpoint = parseHttpsUrl(env.ALIYUN_IMAGE_BASE_URL, "ALIYUN_IMAGE_BASE_URL", true);
  const taskBaseUrl = parseHttpsUrl(env.ALIYUN_TASK_BASE_URL, "ALIYUN_TASK_BASE_URL", true);
  const apiKey = normalizeText(env.ALIYUN_API_KEY);
  if (!apiKey) {
    throw new Error("AI_GATEWAY_MISSING_ENV_ALIYUN_API_KEY");
  }
  const model = normalizeText(env.ALIYUN_IMAGE_MODEL);
  if (!model) {
    throw new Error("AI_GATEWAY_MISSING_ENV_ALIYUN_IMAGE_MODEL");
  }
  const prompt = normalizeText(env.ALIYUN_IMAGE_PROMPT) || DEFAULT_PROMPT;
  const size = normalizeText(env.ALIYUN_IMAGE_SIZE) || "1024*1024";
  const alphaMode = resolveAlphaMode(env);
  const alphaTolerance = resolveAlphaTolerance(env);
  return {
    imageEndpoint,
    taskBaseUrl,
    apiKey,
    model,
    prompt,
    size,
    alphaMode,
    alphaTolerance
  };
}

function peekAliyunConfig(env = process.env) {
  try {
    const cfg = resolveAliyunConfig(env);
    return {
      ok: true,
      imageEndpoint: cfg.imageEndpoint,
      taskBaseUrl: cfg.taskBaseUrl,
      model: cfg.model,
      alphaMode: cfg.alphaMode
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message
    };
  }
}

module.exports = {
  DEFAULT_PROMPT,
  VALID_ALPHA_MODES,
  parseHttpsUrl,
  resolveAlphaMode,
  resolveAlphaTolerance,
  resolveAliyunConfig,
  peekAliyunConfig
};
