#!/usr/bin/env node
// Validates all registered themes for required CSS tokens, metadata, and WCAG AA contrast.
"use strict";

const { THEME_LIST, REQUIRED_TOKENS } = require("../miniprogram/themes");
const { contrastRatio } = require("../miniprogram/utils/theme-contrast");

const MIN_AA_RATIO = 4.5;
const failures = [];
const seenIds = new Set();

THEME_LIST.forEach((theme) => {
  const id = String((theme && theme.id) || "").trim();
  if (!id) {
    failures.push("Theme missing id");
    return;
  }
  if (seenIds.has(id)) {
    failures.push(`Duplicate theme id: ${id}`);
  }
  seenIds.add(id);

  if (!theme.name || !theme.englishName || !theme.description) {
    failures.push(`Theme ${id} missing name/englishName/description`);
  }
  if (!Array.isArray(theme.swatch) || theme.swatch.length < 3) {
    failures.push(`Theme ${id} swatch must have at least 3 colors`);
  }
  if (!theme.navBar || !theme.navBar.frontColor || !theme.navBar.backgroundColor) {
    failures.push(`Theme ${id} missing navBar colors`);
  }

  const tokens = theme.tokens || {};
  REQUIRED_TOKENS.forEach((token) => {
    if (!tokens[token]) {
      failures.push(`Theme ${id} missing required token: ${token}`);
    }
  });

  const primaryOnPage = contrastRatio(tokens["--text-primary"], tokens["--bg-page"]);
  if (primaryOnPage < MIN_AA_RATIO) {
    failures.push(`Theme ${id} primary text on page background contrast ${primaryOnPage} < ${MIN_AA_RATIO}`);
  }
  const accentTextOnAccent = contrastRatio(tokens["--accent-text"], tokens["--accent"]);
  if (accentTextOnAccent < MIN_AA_RATIO) {
    failures.push(`Theme ${id} accent text on accent background contrast ${accentTextOnAccent} < ${MIN_AA_RATIO}`);
  }
});

if (failures.length) {
  console.error("Theme token validation failed:");
  failures.forEach((msg, idx) => console.error(`  ${idx + 1}. ${msg}`));
  process.exit(1);
}

console.log(
  `Theme token check passed: ${THEME_LIST.length} themes, ${REQUIRED_TOKENS.length} required tokens each, WCAG AA verified.`
);
