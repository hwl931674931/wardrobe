// 部署期默认皮肤配置：修改 DEFAULT_THEME 即可切换整套小程序的默认视觉风格。
// 可通过 `npm run theme:set -- <themeId>` 自动更新此文件。
// 可选值：
//   "cream"    — 法式奶油（默认，温润米白 + 燕麦棕）
//   "sage"     — 森系鼠尾草（清透灰绿 + 苔藓墨绿）
//   "obsidian" — 极简暗夜（深炭黑 + 香槟金）
//   "sakura"   — 柔雾樱花（浅粉白 + 干枯玫瑰）
//   "denim"    — 海盐丹宁（冷调浅蓝灰 + 靛青牛仔）
//   "lavender" — 莫兰迪紫（雾感灰紫 + 奶雾白）
//   "caramel"  — 焦糖拿铁（暖烘焦糖棕 + 奶泡杏）
//   "mono"     — 极简黑白（高对比纯白 + 炭墨黑）
//   "slate"    — 莫兰迪蓝灰（北欧冷调蓝灰 + 石墨深灰）
//   "matcha"   — 抹茶拿铁（日式淡抹茶 + 烘焙焙茶棕）

const DEFAULT_THEME = "cream";
const ALLOW_RUNTIME_THEME_SWITCH = true;

module.exports = {
  DEFAULT_THEME,
  ALLOW_RUNTIME_THEME_SWITCH
};
