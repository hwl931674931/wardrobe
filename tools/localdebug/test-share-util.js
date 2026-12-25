"use strict";

const assert = require("node:assert/strict");

let calledMenuArgs = null;
global.wx = {
  showShareMenu(args) {
    calledMenuArgs = args;
  }
};

const share = require("../../miniprogram/utils/share");

share.showNativeShareMenu();
assert.ok(calledMenuArgs && calledMenuArgs.withShareTicket === true);
assert.deepEqual(calledMenuArgs.menus, ["shareAppMessage", "shareTimeline"]);

const homeMsg = share.getShareAppMessage("home");
assert.equal(homeMsg.path, "/pages/home/index");
assert.ok(homeMsg.title.includes("今日穿搭"));

const fallbackMsg = share.getShareAppMessage("non-existent-page");
assert.equal(fallbackMsg.path, "/pages/home/index");

const travelTimeline = share.getShareTimeline("travel");
assert.ok(travelTimeline.title.includes("旅行计划"));
assert.equal(travelTimeline.query, "");

console.log("test-share-util passed");
