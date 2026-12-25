"use strict";

const assert = require("node:assert/strict");
const {
  describeAiStage,
  formatAiStageSummary,
  formatAiFailureLine
} = require("../../miniprogram/utils/ai-stage");

const pendingStage = describeAiStage({ aiStatus: "processing", aiStage: "pending" });
assert.ok(pendingStage && typeof pendingStage === "object");

const doneStage = describeAiStage({ aiStatus: "done", aiStage: "completed", transparentVerified: true });
assert.ok(doneStage && typeof doneStage === "object");

assert.equal(typeof formatAiStageSummary({ aiStatus: "processing", aiStage: "polling" }), "string");
assert.equal(typeof formatAiFailureLine({ aiStatus: "failed", aiErrorMessage: "超时重试" }), "string");
assert.equal(formatAiFailureLine(null), "");

console.log("test-ai-stage-edge passed");
