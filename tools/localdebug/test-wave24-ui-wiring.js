"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "../..");

test("Profile and Wardrobe wire cpw-leaderboard and capsule-weather-fit UI cleanly", () => {
  const pJs = fs.readFileSync(path.join(root, "miniprogram/pages/profile/index.js"), "utf8");
  const pWxml = fs.readFileSync(path.join(root, "miniprogram/pages/profile/index.wxml"), "utf8");
  assert.match(pJs, /buildCpwLeaderboard/);
  assert.match(pJs, /cpwBoard/);
  assert.match(pWxml, /profile-cpw-box/);

  const wJs = fs.readFileSync(path.join(root, "miniprogram/pages/wardrobe/index.js"), "utf8");
  const wWxml = fs.readFileSync(path.join(root, "miniprogram/pages/wardrobe/index.wxml"), "utf8");
  assert.match(wJs, /auditSeasonalReadiness/);
  assert.match(wJs, /seasonalReadiness/);
  assert.match(wWxml, /seasonal-readiness-card/);
});
