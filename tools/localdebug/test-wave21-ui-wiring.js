"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "../..");

test("Wardrobe and Travel pages wire laundry-planner and packing-weight UI", () => {
  const wJs = fs.readFileSync(path.join(root, "miniprogram/pages/wardrobe/index.js"), "utf8");
  const wWxml = fs.readFileSync(path.join(root, "miniprogram/pages/wardrobe/index.wxml"), "utf8");
  assert.match(wJs, /buildLaundryPlan/);
  assert.match(wJs, /laundryPlan/);
  assert.match(wWxml, /laundry-plan-card/);

  const tJs = fs.readFileSync(path.join(root, "miniprogram/pages/travel/index.js"), "utf8");
  const tWxml = fs.readFileSync(path.join(root, "miniprogram/pages/travel/index.wxml"), "utf8");
  const tWxss = fs.readFileSync(path.join(root, "miniprogram/pages/travel/index.wxss"), "utf8");
  assert.match(tJs, /estimateLuggageWeight/);
  assert.match(tJs, /luggageWeight/);
  assert.match(tWxml, /luggage-weight-strip/);
  assert.match(tWxss, /\.luggage-weight-strip/);
});
