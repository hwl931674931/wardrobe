"use strict";

const { URL } = require("url");

const TASK_ID_PATTERN = /^[A-Za-z0-9._-]{8,128}$/;

function isValidAliyunTaskId(taskId) {
  return TASK_ID_PATTERN.test(String(taskId || "").trim());
}

function buildDashScopeSubmitBody(config, imageUrl) {
  const url = String(imageUrl || "").trim();
  if (!/^https:\/\//i.test(url)) {
    throw new Error("AI_GATEWAY_ALIYUN_INVALID_IMAGE_INPUT");
  }
  return {
    model: config.model,
    input: {
      function: "stylization_all",
      prompt: config.prompt,
      base_image_url: url
    },
    parameters: {
      n: 1,
      size: config.size
    }
  };
}

function parseSubmitResponse(payload) {
  const output = payload && payload.output;
  const taskId = String((output && output.task_id) || (payload && payload.task_id) || "").trim();
  if (!isValidAliyunTaskId(taskId)) {
    throw new Error("AI_GATEWAY_ALIYUN_INVALID_TASK");
  }
  const rawStatus = String((output && output.task_status) || "PENDING").trim().toUpperCase();
  return {
    taskKey: taskId,
    status: normalizeTaskStatus(rawStatus),
    rawStatus
  };
}

function normalizeTaskStatus(rawStatus) {
  const upper = String(rawStatus || "").trim().toUpperCase();
  if (upper === "PENDING" || upper === "QUEUED") return "queued";
  if (upper === "RUNNING" || upper === "PROCESSING") return "processing";
  if (upper === "SUCCEEDED" || upper === "SUCCESS") return "succeeded";
  if (upper === "FAILED" || upper === "CANCELED" || upper === "CANCELLED" || upper === "UNKNOWN") {
    return "failed";
  }
  return "processing";
}

function extractResultImageUrl(payload) {
  const output = payload && payload.output;
  const candidates = [];
  if (output && Array.isArray(output.results)) {
    output.results.forEach((item) => {
      if (item && typeof item.url === "string") candidates.push(item.url);
    });
  }
  if (output && typeof output.image_url === "string") {
    candidates.push(output.image_url);
  }
  if (output && typeof output.output_image_url === "string") {
    candidates.push(output.output_image_url);
  }
  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = String(candidates[i] || "").trim();
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "https:" && parsed.hostname) {
        return parsed.toString();
      }
    } catch (_) {
      // Ignore malformed candidate
    }
  }
  return "";
}

function parsePollResponse(payload) {
  const output = payload && payload.output;
  if (!output || typeof output !== "object") {
    throw new Error("AI_GATEWAY_ALIYUN_INVALID_TASK");
  }
  const rawStatus = String(output.task_status || "").trim().toUpperCase();
  const status = normalizeTaskStatus(rawStatus);
  if (status === "failed") {
    const code = String(output.code || payload.code || "FAILED")
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, "_")
      .slice(0, 40);
    return {
      status: "failed",
      rawStatus,
      errorCode: `AI_GATEWAY_ALIYUN_${code || "FAILED"}`,
      message: String(output.message || payload.message || "").slice(0, 120)
    };
  }
  if (status === "succeeded") {
    const imageUrl = extractResultImageUrl(payload);
    if (!imageUrl) {
      throw new Error("AI_GATEWAY_ALIYUN_EMPTY_OUTPUT");
    }
    return {
      status: "succeeded",
      rawStatus,
      imageUrl
    };
  }
  return {
    status,
    rawStatus
  };
}

module.exports = {
  TASK_ID_PATTERN,
  isValidAliyunTaskId,
  buildDashScopeSubmitBody,
  parseSubmitResponse,
  normalizeTaskStatus,
  extractResultImageUrl,
  parsePollResponse
};
