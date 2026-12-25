"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  THEME_LIST,
  REQUIRED_TOKENS,
  resolveThemeId,
  getTheme,
  buildThemeStyle,
  listThemes
} = require("../../miniprogram/themes/index");
const themeUtil = require("../../miniprogram/utils/theme");

test("all 10 skins exist with complete CSS custom property tokens", () => {
  const ids = THEME_LIST.map((t) => t.id);
  assert.deepEqual(ids, ["cream", "sage", "obsidian", "sakura", "denim", "lavender", "caramel", "mono", "slate", "matcha"]);

  THEME_LIST.forEach((theme) => {
    assert.ok(theme.name && theme.englishName, `${theme.id} must have bilingual names`);
    assert.equal(theme.swatch.length, 3, `${theme.id} must provide 3 preview swatches`);
    assert.ok(theme.navBar && /^#(000000|ffffff)$/i.test(theme.navBar.frontColor), `${theme.id} navBar.frontColor must be #000000 or #ffffff`);
    REQUIRED_TOKENS.forEach((token) => {
      assert.ok(theme.tokens[token], `${theme.id} is missing required token ${token}`);
    });
  });
});

test("resolveThemeId falls back safely on unknown or empty ids", () => {
  assert.equal(resolveThemeId("sage"), "sage");
  assert.equal(resolveThemeId("OBSIDIAN"), "obsidian");
  assert.equal(resolveThemeId("nonexistent"), "cream");
  assert.equal(resolveThemeId(""), "cream");
});

test("buildThemeStyle produces valid inline CSS variable declarations", () => {
  const css = buildThemeStyle("obsidian");
  assert.match(css, /--bg-page:#141518/);
  assert.match(css, /--accent:#d7b98e/);
  assert.equal(css.split(";").length, REQUIRED_TOKENS.length);
  assert.equal(getTheme("obsidian").isDark, true);
  assert.equal(listThemes().length, 10);
});

test("runtime theme manager persists selection and updates page + tabBar", () => {
  const store = {};
  const navCalls = [];
  global.wx = {
    getStorageSync(k) { return store[k] || ""; },
    setStorageSync(k, v) { store[k] = v; },
    setNavigationBarColor(opts) { navCalls.push(opts); }
  };

  try {
    assert.equal(themeUtil.getActiveThemeId(), "cream");
    themeUtil.setActiveThemeId("sakura");
    assert.equal(themeUtil.getActiveThemeId(), "sakura");

    let pageData = null;
    let tabData = null;
    const mockPage = {
      setData(d) { pageData = d; },
      getTabBar() { return { setData(d) { tabData = d; } }; }
    };

    const applied = themeUtil.applyThemeToPage(mockPage);
    assert.equal(applied.id, "sakura");
    assert.equal(pageData.themeId, "sakura");
    assert.match(pageData.themeStyle, /--bg-page:#fbf3f5/);
    assert.equal(tabData.themeId, "sakura");
    assert.equal(navCalls.length, 1);
    assert.equal(navCalls[0].backgroundColor, "#fbf3f5");
  } finally {
    delete global.wx;
  }
});
