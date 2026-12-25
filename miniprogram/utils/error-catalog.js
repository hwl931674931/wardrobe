// Unified structured error-code catalog for CloudBase deployment troubleshooting.
"use strict";

const ERROR_CATALOG = {
  AI_GATEWAY_MISSING_ENV_WARDROBE_TRANSPARENT_BASE_URL: {
    group: "gateway-fastapi",
    retryable: false,
    userMessage: "网关缺少透明图服务地址配置",
    fixHint: "在云函数 aiGateway 环境变量中设置 WARDROBE_TRANSPARENT_BASE_URL（HTTPS 根地址，不含路径）"
  },
  AI_GATEWAY_MISSING_ENV_RELAY_SIGNING_SECRET: {
    group: "gateway-fastapi",
    retryable: false,
    userMessage: "网关缺少签名密钥配置",
    fixHint: "在 aiGateway 与 wardrobe-api 两端配置相同的 RELAY_SIGNING_SECRET"
  },
  AI_GATEWAY_MISSING_ENV_ARCAI_HOST: {
    group: "gateway-vision",
    retryable: false,
    userMessage: "网关缺少视觉推理接口地址",
    fixHint: "在 aiGateway 环境变量中配置 ARCAI_HOST（HTTPS OpenAI 兼容根地址）"
  },
  AI_GATEWAY_MISSING_ENV_ALIYUN_IMAGE_BASE_URL: {
    group: "gateway-aliyun",
    retryable: false,
    userMessage: "网关缺少阿里云图生图接口地址",
    fixHint: "在 aiGateway 配置 ALIYUN_IMAGE_BASE_URL 与 ALIYUN_TASK_BASE_URL"
  },
  AI_GATEWAY_MISSING_ENV_ALIYUN_API_KEY: {
    group: "gateway-aliyun",
    retryable: false,
    userMessage: "网关缺少阿里云 API Key",
    fixHint: "在 aiGateway 环境变量中设置 ALIYUN_API_KEY 与 ALIYUN_IMAGE_MODEL"
  },
  AI_GATEWAY_NO_TIME_BUDGET: {
    group: "runtime",
    retryable: true,
    userMessage: "云函数剩余执行时间不足，请稍后重试",
    fixHint: "在微信云开发控制台将 aiGateway 与 wardrobeMatting_Worker 超时时间调至 60 秒，并设 AI_GATEWAY_FUNCTION_TIMEOUT_MS=60000"
  },
  WEATHER_API_URL_MISSING: {
    group: "weather",
    retryable: false,
    userMessage: "天气服务接口未配置",
    fixHint: "在 weatherNow 配置 WEATHER_API_URL + API_KEY，或设 WEATHER_PROVIDER=open-meteo + OPEN_METEO_BASE_URL"
  },
  REVERSE_GEOCODE_API_URL_MISSING: {
    group: "weather",
    retryable: false,
    userMessage: "逆地理编码接口未配置",
    fixHint: "在 reverseGeocode 环境变量中配置 GEOCODE_API_URL 与 API_KEY"
  }
};

function lookupErrorCode(code) {
  const key = String(code || "").trim().toUpperCase();
  return ERROR_CATALOG[key] || null;
}

function listErrorGroups() {
  const groups = new Set();
  Object.keys(ERROR_CATALOG).forEach((code) => groups.add(ERROR_CATALOG[code].group));
  return Array.from(groups);
}

function formatUserMessage(code, fallback) {
  const entry = lookupErrorCode(code);
  if (entry) return entry.userMessage;
  return String(fallback || code || "操作失败，请稍后重试").trim();
}

module.exports = {
  ERROR_CATALOG,
  lookupErrorCode,
  listErrorGroups,
  formatUserMessage
};
