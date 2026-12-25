const { DEFAULT_THEME, ALLOW_RUNTIME_THEME_SWITCH } = require("../config/theme");
const { resolveThemeId, getTheme, buildThemeStyle, listThemes } = require("../themes/index");

const STORAGE_KEY = "wardrobe_active_theme_v1";

function safeGetStorage(key) {
  try {
    if (typeof wx !== "undefined" && typeof wx.getStorageSync === "function") {
      return wx.getStorageSync(key);
    }
  } catch (_) {}
  return "";
}

function safeSetStorage(key, value) {
  try {
    if (typeof wx !== "undefined" && typeof wx.setStorageSync === "function") {
      wx.setStorageSync(key, value);
    }
  } catch (_) {}
}

function getActiveThemeId() {
  if (!ALLOW_RUNTIME_THEME_SWITCH) {
    return resolveThemeId(DEFAULT_THEME);
  }
  const saved = safeGetStorage(STORAGE_KEY);
  return resolveThemeId(saved || DEFAULT_THEME);
}

function setActiveThemeId(themeId) {
  const resolved = resolveThemeId(themeId);
  if (ALLOW_RUNTIME_THEME_SWITCH) {
    safeSetStorage(STORAGE_KEY, resolved);
  }
  return getTheme(resolved);
}

function getActiveTheme() {
  return getTheme(getActiveThemeId());
}

function getActiveThemeStyle() {
  return buildThemeStyle(getActiveThemeId());
}

function applyThemeToPage(page) {
  const theme = getActiveTheme();
  const themeStyle = buildThemeStyle(theme.id);

  if (page && typeof page.setData === "function") {
    page.setData({
      themeId: theme.id,
      themeName: theme.name,
      themeStyle,
      isDarkTheme: Boolean(theme.isDark)
    });
  }

  if (page && typeof page.getTabBar === "function") {
    const tabBar = page.getTabBar();
    if (tabBar && typeof tabBar.setData === "function") {
      tabBar.setData({
        themeId: theme.id,
        themeStyle
      });
    }
  }

  try {
    if (typeof wx !== "undefined" && typeof wx.setNavigationBarColor === "function" && theme.navBar) {
      wx.setNavigationBarColor({
        frontColor: theme.navBar.frontColor,
        backgroundColor: theme.navBar.backgroundColor,
        animation: { duration: 150, timingFunc: "easeIn" }
      });
    }
  } catch (_) {}

  return theme;
}

module.exports = {
  STORAGE_KEY,
  ALLOW_RUNTIME_THEME_SWITCH,
  getActiveThemeId,
  setActiveThemeId,
  getActiveTheme,
  getActiveThemeStyle,
  listThemes,
  applyThemeToPage
};
