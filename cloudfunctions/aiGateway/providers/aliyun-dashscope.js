"use strict";

const { URL } = require("url");
const { resolveAliyunConfig } = require("./aliyun-config");
const {
  isValidAliyunTaskId,
  buildDashScopeSubmitBody,
  parseSubmitResponse,
  parsePollResponse
} = require("./aliyun-payload");
const { keyOutBorderBackground } = require("./aliyun-alpha");

const SUBMIT_TIMEOUT_CAP_MS = 15000;
const POLL_TIMEOUT_CAP_MS = 12000;
const DOWNLOAD_TIMEOUT_CAP_MS = 20000;
const IMAGE_RESPONSE_LIMIT = 16 * 1024 * 1024;
const SUGGEST_POLL_AFTER_SEC = 10;

function parseUrlParts(rawUrl) {
  const url = new URL(rawUrl);
  return {
    hostname: url.hostname,
    port: url.port ? Number(url.port) : undefined,
    path: `${url.pathname}${url.search || ""}`
  };
}

/**
 * Creates a stateless Aliyun DashScope async transparent-garment adapter.
 * Every step (submit / poll / download + alpha-key + upload) is strictly bounded
 * to finish well within the 60s WeChat CloudFunction hard limit.
 */
function createAliyunDashScopeAdapter({
  requestHttps,
  validateTransparentImage,
  uploadTransparentImage,
  remainingBudgetMs,
  resolveRequestTimeout,
  reserveMs = 8000,
  pngModule,
  logStep = () => {}
}) {
  function resolveStepTimeout(event, deadline, capMs) {
    const allowedMs = remainingBudgetMs(deadline) - reserveMs;
    if (allowedMs < 5000) {
      throw new Error("AI_GATEWAY_NO_TIME_BUDGET");
    }
    return Math.min(allowedMs, resolveRequestTimeout(event, capMs, deadline));
  }

  async function submitTask(config, imageUrl, event, deadline) {
    const body = JSON.stringify(buildDashScopeSubmitBody(config, imageUrl));
    const { hostname, port, path } = parseUrlParts(config.imageEndpoint);
    const headers = {
      Authorization: `Bearer ${config.apiKey}`,
      Accept: "application/json",
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(body),
      "X-DashScope-Async": "enable"
    };
    const t0 = Date.now();
    const timeoutMs = resolveStepTimeout(event, deadline, SUBMIT_TIMEOUT_CAP_MS);
    const response = await requestHttps(
      hostname,
      path,
      "POST",
      headers,
      body,
      timeoutMs,
      1024 * 1024,
      "AI_GATEWAY_ALIYUN",
      true,
      port
    );
    const submitted = parseSubmitResponse(response);
    logStep("aliyun submit", t0, `task=${submitted.taskKey.slice(0, 12)} status=${submitted.rawStatus}`);
    return {
      pending: true,
      taskKey: submitted.taskKey,
      status: submitted.status,
      suggestPollAfter: SUGGEST_POLL_AFTER_SEC
    };
  }

  async function pollTask(config, taskKey, event, deadline) {
    const taskUrl = `${config.taskBaseUrl}/${encodeURIComponent(taskKey)}`;
    const { hostname, port, path } = parseUrlParts(taskUrl);
    const headers = {
      Authorization: `Bearer ${config.apiKey}`,
      Accept: "application/json"
    };
    const t0 = Date.now();
    const timeoutMs = resolveStepTimeout(event, deadline, POLL_TIMEOUT_CAP_MS);
    const response = await requestHttps(
      hostname,
      path,
      "GET",
      headers,
      null,
      timeoutMs,
      1024 * 1024,
      "AI_GATEWAY_ALIYUN",
      true,
      port
    );
    const polled = parsePollResponse(response);
    logStep("aliyun poll", t0, `task=${taskKey.slice(0, 12)} status=${polled.rawStatus}`);
    return polled;
  }

  async function downloadOutputImage(imageUrl, event, deadline) {
    const { hostname, port, path } = parseUrlParts(imageUrl);
    const headers = { Accept: "image/png,image/webp,image/*;q=0.8" };
    const t0 = Date.now();
    const timeoutMs = resolveStepTimeout(event, deadline, DOWNLOAD_TIMEOUT_CAP_MS);
    const bytes = await requestHttps(
      hostname,
      path,
      "GET",
      headers,
      null,
      timeoutMs,
      IMAGE_RESPONSE_LIMIT,
      "AI_GATEWAY_ALIYUN",
      false,
      port
    );
    logStep("aliyun download", t0, `${bytes.length} bytes`);
    return bytes;
  }

  function processImageBuffer(config, imageBytes) {
    if (config.alphaMode === "skip") {
      return { buffer: imageBytes, ext: "png" };
    }
    if (config.alphaMode === "auto-key") {
      const PNG = pngModule || require("pngjs").PNG;
      const isPng =
        Buffer.isBuffer(imageBytes) &&
        imageBytes.length >= 24 &&
        imageBytes[0] === 137 &&
        imageBytes[1] === 80 &&
        imageBytes[2] === 78 &&
        imageBytes[3] === 71;
      if (isPng) {
        const decoded = PNG.sync.read(imageBytes);
        const keyed = keyOutBorderBackground(decoded.data, decoded.width, decoded.height, config.alphaTolerance);
        if (!keyed.alreadyTransparent && keyed.removedPixels > 0) {
          const reencoded = PNG.sync.write({
            width: decoded.width,
            height: decoded.height,
            data: keyed.data
          });
          return validateTransparentImage(reencoded);
        }
      }
    }
    return validateTransparentImage(imageBytes);
  }

  async function execute(event, deadline, env = process.env) {
    const config = resolveAliyunConfig(env);
    const imageUrl = String(event.image_url || "").trim();
    const outputId = String(event.outputId || "").trim();
    const owner = String(event.owner || "").trim();
    const itemId = String(event.itemId || "").trim();
    const taskKey = String(event.taskKey || "").trim();
    const mode = String(event.mode || "").trim();

    if (
      ((!taskKey || mode === "recreate") && !/^https:\/\//i.test(imageUrl)) ||
      !/^[a-z0-9_-]{1,128}$/i.test(owner) ||
      !/^[a-f0-9]{32}$/.test(outputId) ||
      !/^[A-Za-z0-9_.:-]{1,128}$/.test(itemId)
    ) {
      throw new Error("AI_GATEWAY_ALIYUN_INVALID_IMAGE_INPUT");
    }
    if (taskKey && !isValidAliyunTaskId(taskKey)) {
      throw new Error("AI_GATEWAY_ALIYUN_INVALID_TASK");
    }

    // Step A: Submit async job and return immediately (<15s)
    if (!taskKey || mode === "recreate") {
      return submitTask(config, imageUrl, event, deadline);
    }

    // Step B: Poll task status (<12s)
    const polled = await pollTask(config, taskKey, event, deadline);
    if (polled.status === "queued" || polled.status === "processing") {
      return {
        pending: true,
        taskKey,
        status: polled.status,
        suggestPollAfter: SUGGEST_POLL_AFTER_SEC
      };
    }
    if (polled.status === "failed") {
      throw new Error(polled.errorCode);
    }

    // Step C: Download, matte/validate transparent PNG, upload to CloudBase (<25s)
    const rawBytes = await downloadOutputImage(polled.imageUrl, event, deadline);
    const t0 = Date.now();
    const validated = processImageBuffer(config, rawBytes);
    logStep("aliyun alpha validate", t0, `${validated.ext} ${validated.buffer.length} bytes`);
    const fileID = await uploadTransparentImage(owner, outputId, validated.buffer, validated.ext, deadline);
    // describe=null tells wardrobeMatting_Worker to proceed to Step ③ (aiClothParse)
    return { fileID, describe: null };
  }

  return {
    submitTask,
    pollTask,
    downloadOutputImage,
    processImageBuffer,
    execute
  };
}

module.exports = {
  SUBMIT_TIMEOUT_CAP_MS,
  POLL_TIMEOUT_CAP_MS,
  DOWNLOAD_TIMEOUT_CAP_MS,
  createAliyunDashScopeAdapter
};
