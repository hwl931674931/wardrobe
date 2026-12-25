"use strict";

const assert = require("node:assert/strict");
const {
  DEFAULT_REGION,
  formatDateLabel,
  isCountyLevelName,
  getDestinationName
} = require("../../miniprogram/utils/region-helper");

assert.deepEqual(DEFAULT_REGION, ["上海市", "上海市", "黄浦区"]);
assert.equal(formatDateLabel("2026-05-09"), "05.09");
assert.equal(formatDateLabel("not-a-date"), "not-a-date");

assert.equal(isCountyLevelName("阳朔县"), true);
assert.equal(isCountyLevelName("昆山市"), true);
assert.equal(isCountyLevelName("神农架林区"), true);
assert.equal(isCountyLevelName("黄浦区"), false);
assert.equal(isCountyLevelName("市辖区"), false);

assert.equal(getDestinationName(["上海市", "上海市", "黄浦区"]), "上海市");
assert.equal(getDestinationName(["江苏省", "苏州市", "昆山市"]), "昆山市");
assert.equal(getDestinationName(["北京市", "市辖区", "朝阳区"]), "北京市");
assert.equal(getDestinationName([]), "上海市");

console.log("test-region-helper passed");
