"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { renderThemeConfig, applyThemeSelection } = require("../../tools/select-theme");

test("applyThemeSelection writes valid theme config and supports --lock", () => {
  const tmpFile = path.join(os.tmpdir(), `wardrobe-theme-test-${Date.now()}.js`);
  try {
    const res = applyThemeSelection(tmpFile, "lavender", { lock: true });
    assert.equal(res.themeId, "lavender");
    assert.equal(res.allowRuntimeSwitch, false);

    const loaded = require(tmpFile);
    assert.equal(loaded.DEFAULT_THEME, "lavender");
    assert.equal(loaded.ALLOW_RUNTIME_THEME_SWITCH, false);
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});

test("applyThemeSelection rejects unknown theme ids", () => {
  assert.throws(() => applyThemeSelection("unused.js", "neon-rainbow"), /UNKNOWN_THEME/);
  assert.match(renderThemeConfig("mono", true), /DEFAULT_THEME = "mono"/);
});
