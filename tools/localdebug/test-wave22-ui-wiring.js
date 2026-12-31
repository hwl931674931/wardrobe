"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "../..");

test("Wardrobe and Profile wire donation-advisor and style-dna UI cleanly", () => {
  const wJs = fs.readFileSync(path.join(root, "miniprogram/pages/wardrobe/index.js"), "utf8");
  const wWxml = fs.readFileSync(path.join(root, "miniprogram/pages/wardrobe/index.wxml"), "utf8");
  assert.match(wJs, /buildDeclutterPlan/);
  assert.match(wJs, /declutterPlan/);
  assert.match(wWxml, /declutter-plan-card/);

  const pJs = fs.readFileSync(path.join(root, "miniprogram/pages/profile/index.js"), "utf8");
  const pWxml = fs.readFileSync(path.join(root, "miniprogram/pages/profile/index.wxml"), "utf8");
  assert.match(pJs, /analyzeStyleDna/);
  assert.match(pJs, /styleDna/);
  assert.match(pWxml, /profile-dna-box/);
});
