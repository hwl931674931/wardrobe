"use strict";

const assert = require("node:assert/strict");

const storage = new Map();
let navBarCall = null;
global.wx = {
  getStorageSync(key) {
    return storage.has(key) ? storage.get(key) : "";
  },
  setStorageSync(key, value) {
    storage.set(key, value);
  },
  setNavigationBarColor(opts) {
    navBarCall = opts;
  }
};

const theme = require("../../miniprogram/utils/theme");

assert.equal(theme.getActiveThemeId(), "cream");
const switched = theme.setActiveThemeId("obsidian");
assert.equal(switched.id, "obsidian");
assert.equal(theme.getActiveThemeId(), "obsidian");

let pageData = null;
let tabData = null;
const fakePage = {
  setData(d) {
    pageData = d;
  },
  getTabBar() {
    return {
      setData(d) {
        tabData = d;
      }
    };
  }
};

const applied = theme.applyThemeToPage(fakePage);
assert.equal(applied.id, "obsidian");
assert.equal(pageData.themeId, "obsidian");
assert.equal(pageData.isDarkTheme, true);
assert.ok(pageData.themeStyle.includes("--bg-page:"));
assert.equal(tabData.themeId, "obsidian");
assert.equal(navBarCall.frontColor, "#ffffff");

// Invalid theme falls back safely
const fallback = theme.setActiveThemeId("non-existent-skin");
assert.equal(fallback.id, "cream");

console.log("test-theme-persistence passed");
