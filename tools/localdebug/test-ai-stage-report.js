// 离线回归：校验「云端机器字段 → 人看得懂的阶段结论」翻译是否正确。
// 纯内存、无网络，直接 require 前端 utils 的纯函数模块。
// 只覆盖现行 arcai-transparent-v1 三阶段链路（①预检 → ②透明图生成 → ③属性识别）；
// 旧白底四阶段链路已下线，仅验证历史条目会被明确降级。
const path = require("path");
const {
  describeAiStage,
  formatAiStageSummary,
  formatAiFailureLine
} = require(path.resolve(__dirname, "../../miniprogram/utils/ai-stage.js"));

const results = [];

function check(name, condition, detail) {
  results.push({ name, ok: !!condition, detail: detail || "" });
  console.log((condition ? "PASS " : "FAIL ") + name + (condition ? "" : " -> " + (detail || "")));
}

function baseItem(overrides) {
  return Object.assign(
    {
      id: "wardrobe-test-0",
      aiPipeline: "arcai-transparent-v1",
      mattingStatus: "processing",
      mattingStage: "precheck",
      mattingError: "",
      mattingErrorCode: "",
      aiFailedStage: "",
      aiTransparentVerified: false,
      aiRecognitionStatus: "idle",
      aiRecognitionError: "",
      aiRecognitionErrorCode: ""
    },
    overrides
  );
}

const describe = (fields) => describeAiStage(baseItem(fields));

// 1. 预检进行中：只有三阶段，且识别阶段不能谎报执行中
{
  const waiting = describe({ mattingStage: "prechecking" });
  check(
    "三阶段：无独立白底图 / 透明抠图阶段",
    waiting.steps.map((step) => step.key).join(",") === "precheck,generate,recognize",
    formatAiStageSummary(waiting)
  );
  check(
    "预检进行中：headline 落在 ①预检",
    waiting.headline.indexOf("①预检") >= 0 && waiting.headline.indexOf("进行中") >= 0,
    waiting.headline
  );
}

// 2. 取到透明图前，识别阶段只能显示等待
{
  const waiting = describe({ mattingStage: "generate" });
  check(
    "生成中：③属性识别显示等待，不显示执行中",
    waiting.stageKey === "pending:generate" && waiting.steps[2].state === "等待",
    formatAiStageSummary(waiting)
  );
}

// 3. 识别进行中：前两阶段已完成
{
  const running = describe({ mattingStage: "recognizing", aiTransparentVerified: true });
  check(
    "识别中：①②已完成，headline 落在 ③属性识别",
    running.stageKey === "running:recognize" && running.steps.slice(0, 2).every((step) => step.state === "完成"),
    formatAiStageSummary(running)
  );
}

// 4. 识别失败：准确归到 ③，错误码可回显
{
  const failure = describe({
    mattingStage: "failed", aiFailedStage: "recognize",
    aiRecognitionErrorCode: "AI_GATEWAY_ARCAI_TIMEOUT"
  });
  check(
    "识别超时：准确归到 ③ 且保留错误码",
    failure.stageKey === "failed:recognize" && failure.failure.code === "AI_GATEWAY_ARCAI_TIMEOUT",
    formatAiFailureLine(failure)
  );
  check(
    "识别超时：原因翻译为人话",
    failure.failure.reason.indexOf("超时") >= 0,
    failure.failure.reason
  );
}

// 5. 错误码只写在 Error 文案里（ErrorCode 为空）也要能命中中文标签
{
  const loose = describe({
    mattingStage: "failed", aiFailedStage: "recognize",
    aiRecognitionErrorCode: "", aiRecognitionError: "AI_GATEWAY_TIMEOUT"
  });
  check(
    "错误码落在 Error 文案里也能命中中文标签",
    loose.failure.code === "AI_GATEWAY_TIMEOUT" && loose.failure.reason.indexOf("超时") >= 0,
    formatAiFailureLine(loose)
  );
}

// 6. 生成阶段失败：品类冲突，后续识别应跳过
{
  const mismatch = describe({
    mattingStage: "failed", aiFailedStage: "generate",
    mattingErrorCode: "WORKER_TRANSPARENT_SUBJECT_MISMATCH"
  });
  check(
    "品类冲突：失败归到 ②，③跳过",
    mismatch.stageKey === "failed:generate" && mismatch.steps[2].state === "跳过",
    formatAiFailureLine(mismatch)
  );
}

// 7. 完成判定必须同时满足透明校验 + 识别完成
{
  check("缺透明校验标志不能显示完成", !describe({ mattingStage: "done", aiRecognitionStatus: "done" }).done);
  check(
    "透明校验 + 识别完成才显示完成",
    describe({ mattingStage: "done", aiTransparentVerified: true, aiRecognitionStatus: "done" }).done === true
  );
}

// 8. 旧白底链路条目：明确降级，不伪装成仍在跑
{
  const legacy = describeAiStage({
    mattingStatus: "done", mattingStage: "done", cutoutStatus: "done",
    aiRecognitionStatus: "failed", aiRecognitionError: "AI_GATEWAY_TIMEOUT"
  });
  check(
    "旧链路条目：明确提示已下线并要求重新上传",
    legacy.stageKey === "legacy:unsupported" && legacy.done === false &&
      legacy.failure.code === "WORKER_UNSUPPORTED_PIPELINE" &&
      legacy.failure.reason.indexOf("重新上传") >= 0,
    formatAiFailureLine(legacy)
  );
}

// 9. 健壮性：空对象不崩溃
{
  let crashed = false;
  let described = null;
  try {
    described = describeAiStage({});
  } catch (error) {
    crashed = true;
  }
  check("空条目不应抛错", !crashed && !!described, crashed ? "抛错" : formatAiStageSummary(described));
}

const failed = results.filter((item) => !item.ok);
console.log(
  "结果：" + (results.length - failed.length) + "/" + results.length + " 通过，" +
    failed.length + " 失败；纯函数，无网络请求。"
);
process.exit(failed.length ? 1 : 0);
