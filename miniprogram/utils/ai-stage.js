// AI 处理阶段「翻译官」：把云侧 wardrobeMatting_Worker 写入的机器字段
// （mattingStage / aiFailedStage / aiRecognitionStatus / aiTransparentVerified）
// 翻译成衣橱上传阶段与失败原因。只服务 arcai-transparent-v1 三阶段链路：
// ①预检 → ②透明图生成（旧 ②④ 合一）→ ③属性识别。
//
// 设计约束：
//  1. 零依赖、纯函数 —— 不 require wx / app / cloud，可在 Node 里直接跑离线测试
//     （tools/localdebug/test-ai-stage-report.js），也是唯一能被单测覆盖的一段前端逻辑。
//  2. ES2017 语法 —— 小程序「增强编译」对可选链、?? 的支持不可控，一律手写兼容写法。
//  3. 只读不改 —— 本模块绝不修改传入的 item。
//
// ⚠️ 旧版白底链路（①预检 → ②白底图 → ③属性识别 → ④透明抠图）已下线；
//    无 aiPipeline 的历史条目不再还原四步状态，统一给出「请重新上传」的降级结论。

const STEP_PRECHECK = "①预检";
const STEP_GENERATE = "②透明图生成";
const STEP_RECOGNIZE = "③属性识别";

// 单步状态枚举
const STATE_WAITING = "等待";
const STATE_RUNNING = "进行中";
const STATE_DONE = "完成";
const STATE_FAILED = "失败";
const STATE_SKIPPED = "跳过";
const STATE_DISABLED = "未启用";

// 错误码 → 中文解释。云侧抛出的 code 都在这里有对应的人话，
// 让 Console 里能直接看出「卡在哪」，而不是只有一串大写字母。
// ⚠️ 新增错误码必须先加到这里，否则 Console 只显示大写字母。
const ERROR_CODE_LABELS = {
  WORKER_DB_TIMEOUT: "云端认领条目超时（云数据库慢）",
  WORKER_TEMP_URL_TIMEOUT: "取云文件临时链接超时（wx-server-sdk 调用挂起）",
  WORKER_NO_TEMP_URL: "云文件未返回临时链接",
  WORKER_PRECHECK_EMPTY_RESPONSE: "预检模型未返回内容",
  WORKER_PRECHECK_INVALID_JSON: "预检返回的不是合法 JSON",
  PRECHECK_REJECTED: "图片未通过预检（非衣物或不符合要求）",
  AI_GATEWAY_PRECHECK_TIMEOUT: "预检调用 aiGateway 超时",
  AI_GATEWAY_IMAGE_TIMEOUT: "生图调用 aiGateway 超时",
  AI_CLOTH_PARSE_FAILED: "衣物属性识别失败",
  AI_GATEWAY_TIMEOUT: "识别网关等待上游响应超时，可重试识别",
  AI_GATEWAY_ARCAI_TIMEOUT: "ArcAI 请求超时，可重试当前步骤",
  AI_GATEWAY_FASTAPI_TIMEOUT: "配套服务请求超时，可重试当前步骤",
  AI_GATEWAY_FASTAPI_NETWORK_ERROR: "配套服务网络失败，可重试当前步骤",
  AI_GATEWAY_FASTAPI_INVALID_TASK: "配套服务未返回有效任务",
  AI_GATEWAY_FASTAPI_SAFETY_REJECTED: "图片未通过配套服务安全检查，请换图",
  AI_GATEWAY_FASTAPI_NEED_GENERATE: "没有可复用的透明图，确认后可用原图重新生成",
  AI_GATEWAY_FASTAPI_RESUME_AVAILABLE: "透明图已保留，重试可继续处理，不占用生图额度",
  AI_GATEWAY_FASTAPI_GENERATION_UNCERTAIN: "上游是否接单尚未确认，请勿重复生成",
  AI_GATEWAY_FASTAPI_TASK_NOT_FOUND: "原任务已无法确认，请先核对服务端记录",
  AI_GATEWAY_FASTAPI_DAILY_QUOTA: "今日生图额度已用完，请改天再试",
  AI_GATEWAY_FASTAPI_RATE_LIMITED: "请求过于频繁，请稍后重试",
  AI_GATEWAY_FASTAPI_TASK_CONFLICT: "任务状态冲突，请刷新后重试",
  AI_GATEWAY_FASTAPI_UPLOAD_FAILED: "透明图转存云存储失败，可重试当前步骤",
  AI_GATEWAY_FASTAPI_UPLOAD_TIMEOUT: "透明图转存云存储超时，可重试当前步骤",
  AI_GATEWAY_FASTAPI_IMAGE_DISABLED: "透明图生成能力未启用",
  AI_GATEWAY_FASTAPI_HTTP_401: "配套服务鉴权失败，请检查签名密钥配置",
  AI_GATEWAY_FASTAPI_HTTP_429: "配套服务限流中，请稍后重试",
  AI_GATEWAY_FASTAPI_HTTP_502: "配套服务暂时不可用，请稍后重试",
  AI_GATEWAY_FASTAPI_HTTP_504: "配套服务上游超时，请稍后重试",
  AI_GATEWAY_NO_TIME_BUDGET: "云函数剩余时间不足，请稍后重试",
  AI_GATEWAY_MISSING_ENV_WARDROBE_TRANSPARENT_BASE_URL: "网关缺少透明图服务地址配置",
  AI_GATEWAY_MISSING_ENV_RELAY_SIGNING_SECRET: "网关缺少签名密钥配置",
  AI_GATEWAY_MISSING_ENV_ALIYUN_IMAGE_BASE_URL: "网关缺少阿里云图生图接口地址配置",
  AI_GATEWAY_MISSING_ENV_ALIYUN_TASK_BASE_URL: "网关缺少阿里云任务查询地址配置",
  AI_GATEWAY_MISSING_ENV_ALIYUN_API_KEY: "网关缺少阿里云 API Key 配置",
  AI_GATEWAY_MISSING_ENV_ALIYUN_IMAGE_MODEL: "网关缺少阿里云图生图模型配置",
  AI_GATEWAY_ALIYUN_TIMEOUT: "阿里云图生图请求超时，可重试当前步骤",
  AI_GATEWAY_ALIYUN_NETWORK_ERROR: "阿里云图生图网络异常，可重试当前步骤",
  AI_GATEWAY_ALIYUN_INVALID_TASK: "阿里云图生图未返回有效任务 ID",
  AI_GATEWAY_ALIYUN_EMPTY_OUTPUT: "阿里云图生图未返回有效结果图，请重试",
  AI_GATEWAY_ALIYUN_HTTP_401: "阿里云凭据认证失败，请检查 ALIYUN_API_KEY",
  AI_GATEWAY_ALIYUN_HTTP_429: "阿里云图生图限流中，请稍后重试",
  AI_GATEWAY_ARCAI_ALPHA_INVALID: "生成图未通过透明度校验",
  AI_GATEWAY_ARCAI_IMAGE_FORMAT: "ArcAI 返回了无法使用的图片格式",
  AI_GATEWAY_ARCAI_IMAGE_INVALID: "ArcAI 图片解码失败",
  AI_GATEWAY_ARCAI_IMAGE_DIMENSIONS: "ArcAI 返回的图片尺寸超限",
  AI_GATEWAY_ARCAI_RESPONSE_TOO_LARGE: "ArcAI 响应体超限",
  AI_GATEWAY_ARCAI_UPLOAD_FAILED: "透明图转存失败",
  AI_GATEWAY_ARCAI_UPLOAD_TIMEOUT: "透明图转存超时",
  AI_GATEWAY_ARCAI_HTTP_401: "ArcAI 凭据认证失败",
  AI_GATEWAY_ARCAI_HTTP_403: "ArcAI 凭据无权调用当前模型",
  AI_GATEWAY_ARCAI_HTTP_429: "ArcAI 请求过多，请稍后重试",
  AI_CLOTH_PARSE_SAFETY_REJECTED: "透明图未通过内容检查，请换图",
  AI_CLOTH_PARSE_INVALID_RESULT: "识别结果格式异常，可重试识别",
  WORKER_SOURCE_NOT_OWNED: "原图无法读取，请换图",
  WORKER_STAGE_INTERRUPTED: "处理已中断，可重试当前步骤",
  WORKER_STAGE_TIME_BUDGET: "本轮剩余时间不足，请稍后重试",
  WORKER_TRANSPARENT_GENERATE_FAILED: "透明图生成失败，可重试",
  WORKER_TRANSPARENT_SUBJECT_MISMATCH: "透明图与原图衣物品类不符，可重新生成",
  WORKER_INVALID_TRANSPARENT_OUTPUT: "生成的透明图未通过校验，可重新生成",
  WORKER_UNSUPPORTED_PIPELINE: "旧版白底链路已下线，请重新上传"
};

function text(value) {
  return String(value === undefined || value === null ? "" : value).trim();
}

function hasText(value) {
  return text(value).length > 0;
}

// 把「错误码 + 错误文案」合成一句人话，长度受控，避免污染日志。
function describeFailureReason(code, fallbackText) {
  const normalizedCode = text(code).toUpperCase();
  if (normalizedCode && ERROR_CODE_LABELS[normalizedCode]) {
    return ERROR_CODE_LABELS[normalizedCode];
  }
  const normalizedText = text(fallbackText).slice(0, 60);
  if (normalizedText) {
    return normalizedText;
  }
  return normalizedCode || "未知原因";
}

// 错误码可能落在 *ErrorCode，也可能只写在 *Error 文案里（历史数据常见），
// 例如 aiRecognitionError="AI_GATEWAY_TIMEOUT" 而 aiRecognitionErrorCode 为空。
function resolveFailureCode(primary, fallback) {
  const direct = text(primary);
  if (direct) {
    return direct.toUpperCase();
  }
  const match = text(fallback).match(/[A-Z][A-Z0-9_]{3,}/);
  return match ? match[0] : "";
}

function buildStep(key, name, state, note) {
  const step = { key, name, state };
  if (hasText(note)) {
    step.note = text(note);
  }
  return step;
}

const TRANSPARENT_STEPS = [
  ["precheck", STEP_PRECHECK, "prechecking"],
  ["generate", STEP_GENERATE, "generating"],
  ["recognize", STEP_RECOGNIZE, "recognizing"]
];

function describeTransparentStage(item) {
  const stage = text(item.mattingStage);
  const failedIndex = stage === "failed" ? TRANSPARENT_STEPS.findIndex((entry) => entry[0] === item.aiFailedStage) : -1;
  const index = TRANSPARENT_STEPS.findIndex((entry) => entry[0] === stage || entry[2] === stage);
  const done = stage === "done" && item.aiTransparentVerified === true && item.aiRecognitionStatus === "done";
  const failedStep = failedIndex >= 0 ? TRANSPARENT_STEPS[failedIndex] : null;
  const isRecognizeFailure = failedStep && failedStep[0] === "recognize";
  const code = failedStep
    ? resolveFailureCode(
        isRecognizeFailure ? item.aiRecognitionErrorCode : item.mattingErrorCode,
        isRecognizeFailure ? item.aiRecognitionError : item.mattingError
      )
    : "";
  const failure = failedStep ? {
    stepKey: failedStep[0], step: failedStep[1], code,
    reason: describeFailureReason(code, isRecognizeFailure ? item.aiRecognitionError : item.mattingError)
  } : null;
  const running = index >= 0 && stage === TRANSPARENT_STEPS[index][2];
  const steps = TRANSPARENT_STEPS.map(([key, name], stepIndex) => {
    if (done || stepIndex < Math.max(index, failedIndex)) return buildStep(key, name, STATE_DONE);
    if (stepIndex === failedIndex) return buildStep(key, name, STATE_FAILED, failure.reason);
    if (failedIndex >= 0) return buildStep(key, name, STATE_SKIPPED);
    if (stepIndex === index && running) return buildStep(key, name, STATE_RUNNING);
    return buildStep(key, name, STATE_WAITING, key === "recognize" && index < 2 ? "等待透明图" : "");
  });
  if (failure) return { headline: "失败 · " + failure.step, stageKey: "failed:" + failure.stepKey, steps, failure, done };
  if (done) return { headline: "已完成", stageKey: "done", steps, failure, done };
  const next = TRANSPARENT_STEPS[Math.max(0, index)];
  return { headline: (running ? "进行中 · " : "排队中 · 下一步 ") + next[1],
    stageKey: (running ? "running:" : "pending:") + next[0], steps, failure, done };
}

// 主 entry：输入一个已 normalize 的衣橱条目，输出「看得懂」的阶段结论。
// 旧链路条目不再伪装成仍在跑，直接给出可读的降级结论。
function describeAiStage(item) {
  const source = item || {};
  if (source.aiPipeline === "arcai-transparent-v1") return describeTransparentStage(source);
  const reason = "该条目由已下线的旧版白底链路生成，请重新上传";
  const step = buildStep("legacy", "旧版链路已下线", STATE_FAILED, reason);
  return {
    headline: "旧版链路已下线",
    stageKey: "legacy:unsupported",
    steps: [step],
    failure: { stepKey: "legacy", step: "旧版链路已下线", code: "WORKER_UNSUPPORTED_PIPELINE", reason },
    done: false
  };
}

// 一行式摘要：①预检完成 | ②透明图生成进行中 | ③属性识别等待
function formatAiStageSummary(described) {
  const source = described || {};
  return (source.steps || [])
    .map((step) => step.name + step.state + (hasText(step.note) ? "[" + step.note + "]" : ""))
    .join(" | ");
}

// 失败行：失败 · ③属性识别 | 原因：识别网关等待上游响应超时（AI_GATEWAY_TIMEOUT）
function formatAiFailureLine(described) {
  const failure = described && described.failure;
  if (!failure) {
    return "";
  }
  const codePart = hasText(failure.code) ? "（" + failure.code + "）" : "";
  return "失败 · " + failure.step + " | 原因：" + failure.reason + codePart;
}

module.exports = {
  STEP_PRECHECK,
  STEP_GENERATE,
  STEP_RECOGNIZE,
  STATE_WAITING,
  STATE_RUNNING,
  STATE_DONE,
  STATE_FAILED,
  STATE_SKIPPED,
  STATE_DISABLED,
  ERROR_CODE_LABELS,
  describeAiStage,
  describeFailureReason,
  formatAiStageSummary,
  formatAiFailureLine
};
