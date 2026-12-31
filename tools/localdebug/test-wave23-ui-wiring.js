"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "../..");

test("Wardrobe and Travel pages wire outfit-remix and weather-pack-delta UI cleanly", () => {
  const wJs = fs.readFileSync(path.join(root, "miniprogram/pages/wardrobe/index.js"), "utf8");
  const wWxml = fs.readFileSync(path.join(root, "miniprogram/pages/wardrobe/index.wxml"), "utf8");
  assert.match(wJs, /buildOnePieceThreeWays/);
  assert.match(wJs, /remixPlan/);
  assert.match(wWxml, /remix-plan-card/);

  const tJs = fs.readFileSync(path.join(root, "miniprogram/pages/travel/index.js"), "utf8");
  const tWxml = fs.readFileSync(path.join(root, "miniprogram/pages/travel/index.wxml"), "utf8");
  const tWxss = fs.readFileSync(path.join(root, "miniprogram/pages/travel/index.wxss"), "utf8");
  assert.match(tJs, /analyzeTripWeatherDelta/);
  assert.match(tJs, /weatherDelta/);
  assert.match(tWxml, /trip-weather-delta-strip/);
  assert.match(tWxss, /\.trip-weather-delta-strip/);
});
