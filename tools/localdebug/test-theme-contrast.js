"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { THEME_LIST } = require("../../miniprogram/themes/index");
const { contrastRatio } = require("../../miniprogram/utils/theme-contrast");

test("every built-in skin meets WCAG AA (>= 4.5:1) for primary text on page and card", () => {
  THEME_LIST.forEach((theme) => {
    const pageRatio = contrastRatio(theme.tokens["--text-primary"], theme.tokens["--bg-page"]);
    const cardRatio = contrastRatio(theme.tokens["--text-primary"], theme.tokens["--bg-card"]);
    const pillRatio = contrastRatio(theme.tokens["--text-primary"], theme.tokens["--bg-pill-active"]);
    assert.ok(pageRatio >= 4.5, `${theme.id} text-primary on bg-page contrast ${pageRatio} < 4.5`);
    assert.ok(cardRatio >= 4.5, `${theme.id} text-primary on bg-card contrast ${cardRatio} < 4.5`);
    assert.ok(pillRatio >= 4.5, `${theme.id} text-primary on bg-pill-active contrast ${pillRatio} < 4.5`);
  });
});

test("every built-in skin meets readable contrast (>= 3.0:1) for secondary text and accent text", () => {
  THEME_LIST.forEach((theme) => {
    const secondaryRatio = contrastRatio(theme.tokens["--text-secondary"], theme.tokens["--bg-card"]);
    const accentRatio = contrastRatio(theme.tokens["--accent-text"], theme.tokens["--accent"]);
    assert.ok(secondaryRatio >= 3.0, `${theme.id} text-secondary on bg-card contrast ${secondaryRatio} < 3.0`);
    assert.ok(accentRatio >= 3.5, `${theme.id} accent-text on accent contrast ${accentRatio} < 3.5`);
  });
});
