const cream = require("./cream");
const sage = require("./sage");
const obsidian = require("./obsidian");
const sakura = require("./sakura");
const denim = require("./denim");
const lavender = require("./lavender");
const caramel = require("./caramel");
const mono = require("./mono");
const slate = require("./slate");
const matcha = require("./matcha");
const { DEFAULT_THEME } = require("../config/theme");

const THEME_LIST = [cream, sage, obsidian, sakura, denim, lavender, caramel, mono, slate, matcha];

const THEME_MAP = THEME_LIST.reduce((acc, item) => {
  acc[item.id] = item;
  return acc;
}, {});

const REQUIRED_TOKENS = [
  "--bg-page",
  "--bg-topbar",
  "--bg-card",
  "--bg-card-soft",
  "--bg-pill",
  "--bg-pill-active",
  "--text-primary",
  "--text-secondary",
  "--text-muted",
  "--accent",
  "--accent-soft",
  "--accent-text",
  "--border-color",
  "--shadow-card",
  "--tab-shell-bg",
  "--tab-panel-bg",
  "--tab-border",
  "--tab-text",
  "--tab-active-bg",
  "--tab-active-text"
];

function resolveThemeId(themeId) {
  const key = String(themeId || "").trim().toLowerCase();
  if (key && THEME_MAP[key]) {
    return key;
  }
  const fallback = String(DEFAULT_THEME || "cream").trim().toLowerCase();
  return THEME_MAP[fallback] ? fallback : "cream";
}

function getTheme(themeId) {
  return THEME_MAP[resolveThemeId(themeId)];
}

function buildThemeStyle(themeId) {
  const theme = getTheme(themeId);
  const tokens = theme.tokens || {};
  return Object.keys(tokens)
    .map((key) => `${key}:${tokens[key]}`)
    .join(";");
}

function listThemes() {
  return THEME_LIST.map((item) => ({
    id: item.id,
    name: item.name,
    englishName: item.englishName,
    description: item.description,
    isDark: Boolean(item.isDark),
    swatch: item.swatch.slice()
  }));
}

module.exports = {
  THEME_LIST,
  THEME_MAP,
  REQUIRED_TOKENS,
  resolveThemeId,
  getTheme,
  buildThemeStyle,
  listThemes
};
