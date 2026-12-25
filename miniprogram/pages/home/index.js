const app = getApp();
const cloud = require("../../utils/cloud");
const { homeScenes, sceneFilterMap } = require("../../utils/data");
const { createHomeRecommendationHelpers } = require("./recommendation-helpers");
const { showNativeShareMenu, getShareAppMessage, getShareTimeline } = require("../../utils/share");
const { shouldShowStep, advanceStep, skipOnboarding, startOnboarding } = require("../../utils/onboarding");
const { resolveDisplaySubCategory } = require("../../utils/item-display");

const DEFAULT_NICKNAME = "\u5fae\u4fe1\u7528\u6237";
const DEFAULT_WEATHER = {
  city: "\u4e0a\u6d77",
  weather: "\u5929\u6c14\u5f85\u66f4\u65b0",
  temperature: "-- ~ --",
  lowest: "--",
  highest: "--",
  tips:
    "\u5929\u6c14\u6570\u636e\u6682\u672a\u66f4\u65b0\uff0c\u5148\u6309\u4eca\u5929\u7684\u573a\u666f\u6311\u4e00\u5957\u5408\u9002\u7684\u642d\u914d\u3002"
};
const HOME_WEATHER_STORAGE_KEY = "home:last-weather";

const HOME_FIXED_SCENE_ID = "commute";
const HOME_SCENE_ORDER_IDS = ["commute", "date", "vacation", "sport"];
const sceneOrder = HOME_SCENE_ORDER_IDS.map((key) => homeScenes[key]).filter(Boolean);
const CATEGORY_LABEL_MAP = {
  tops: "\u4e0a\u8863",
  bottoms: "\u4e0b\u88c5",
  dresses: "\u8fde\u8863\u88d9",
  outers: "\u5916\u5957",
  shoes: "\u978b\u5305"
};
const EXTRA_CATEGORY_IDS = ["outers", "shoes"];
const EXTRA_SLOT_LAYOUTS = [
  { left: 396, top: 70, width: 280, height: 360, radius: 32 },
  { left: 36, top: 380, width: 280, height: 360, radius: 32 },
  { left: 432, top: 368, width: 280, height: 360, radius: 32 }
];
const HERO_TOP_SLOT_LEFT_RPX = 72;
const HERO_TOP_SLOT_TOP_RPX = 56;
const HERO_TOP_SLOT_WIDTH_RPX = 280;
const HERO_BOTTOM_SLOT_RIGHT_RPX = 58;
const HERO_BOTTOM_SLOT_BOTTOM_RPX = 168;
const HERO_BOTTOM_SLOT_WIDTH_RPX = 300;
const HERO_SLOT_ACTION_INSET_RPX = 18;
const HERO_BADGE_SIZE_RPX = 56;
const HERO_DELETE_SIZE_RPX = 40;
const HERO_DELETE_ALIGN_OFFSET_RPX = (HERO_BADGE_SIZE_RPX - HERO_DELETE_SIZE_RPX) / 2;
const HOME_AI_RECORD_BATCH_LIMIT = 15;
const HOME_AI_SCENE_RECORD_LIMIT = 4;
const HOME_AI_RECORD_LIMIT = HOME_AI_RECORD_BATCH_LIMIT * HOME_AI_SCENE_RECORD_LIMIT;
const HOME_OUTFIT_RECORD_LIMIT = 240;
const HOME_RECORD_REFRESH_TTL_MS = 60 * 1000;
const HOME_LOOK_SOURCE_AI = "ai";
const HOME_LOOK_SOURCE_USER = "user";
const HOME_RECOMMENDATION_STATUS_READY = "ready";
const HOME_RECOMMENDATION_STATUS_UNAVAILABLE = "unavailable";
const HOME_NO_RECOMMENDATION_TEXT = "暂无可以推荐的穿搭单品，可手动搭配";
const HERO_TOP_BADGE_BASE_STYLE = `left: ${
  HERO_TOP_SLOT_LEFT_RPX + HERO_TOP_SLOT_WIDTH_RPX - HERO_SLOT_ACTION_INSET_RPX - HERO_BADGE_SIZE_RPX
}rpx; top: ${HERO_TOP_SLOT_TOP_RPX + HERO_SLOT_ACTION_INSET_RPX}rpx; width: ${HERO_BADGE_SIZE_RPX}rpx; height: ${HERO_BADGE_SIZE_RPX}rpx`;
const HERO_BOTTOM_BADGE_BASE_STYLE = `right: ${
  HERO_BOTTOM_SLOT_RIGHT_RPX + HERO_SLOT_ACTION_INSET_RPX
}rpx; bottom: ${HERO_BOTTOM_SLOT_BOTTOM_RPX + HERO_SLOT_ACTION_INSET_RPX}rpx; width: ${HERO_BADGE_SIZE_RPX}rpx; height: ${HERO_BADGE_SIZE_RPX}rpx`;
const HERO_TOP_DELETE_BASE_STYLE = `left: ${
  HERO_TOP_SLOT_LEFT_RPX + HERO_SLOT_ACTION_INSET_RPX
}rpx; top: ${
  HERO_TOP_SLOT_TOP_RPX + HERO_SLOT_ACTION_INSET_RPX + HERO_DELETE_ALIGN_OFFSET_RPX
}rpx; width: ${HERO_DELETE_SIZE_RPX}rpx; height: ${HERO_DELETE_SIZE_RPX}rpx`;
const HERO_BOTTOM_DELETE_BASE_STYLE = `right: ${
  HERO_BOTTOM_SLOT_RIGHT_RPX +
  (HERO_BOTTOM_SLOT_WIDTH_RPX - HERO_SLOT_ACTION_INSET_RPX - HERO_DELETE_SIZE_RPX)
}rpx; bottom: ${
  HERO_BOTTOM_SLOT_BOTTOM_RPX + HERO_SLOT_ACTION_INSET_RPX + HERO_DELETE_ALIGN_OFFSET_RPX
}rpx; width: ${HERO_DELETE_SIZE_RPX}rpx; height: ${HERO_DELETE_SIZE_RPX}rpx`;
const HERO_SLOT_HIDDEN_VALUE = "__hidden__";
const WARDROBE_PICKER_ALL_CATEGORY = "all";
const SCENE_RECOMMENDATION_MAP = {
  commute: {
    label: "\u901a\u52e4",
    preferredCategories: ["tops", "bottoms", "outers", "shoes", "dresses"],
    primaryCategories: ["tops", "outers", "dresses"],
    secondaryCategories: ["bottoms", "shoes", "outers", "dresses"],
    styles: ["\u901a\u52e4", "\u7b80\u7ea6", "\u4f11\u95f2"],
    occasions: ["\u901a\u52e4", "\u65e5\u5e38"]
  },
  date: {
    label: "\u8f7b\u677e",
    preferredCategories: ["dresses", "tops", "bottoms", "shoes", "outers"],
    primaryCategories: ["tops", "dresses"],
    secondaryCategories: ["bottoms", "shoes", "outers"],
    styles: ["\u4f11\u95f2", "\u7b80\u7ea6", "\u6e29\u67d4"],
    occasions: ["\u65e5\u5e38", "\u901a\u52e4", "\u65c5\u884c"]
  },
  sport: {
    label: "\u8fd0\u52a8",
    preferredCategories: ["tops", "bottoms", "shoes", "outers", "dresses"],
    primaryCategories: ["tops", "bottoms"],
    secondaryCategories: ["shoes", "outers", "bottoms"],
    styles: ["\u8fd0\u52a8", "\u4f11\u95f2"],
    occasions: ["\u8fd0\u52a8", "\u65e5\u5e38"]
  },
  vacation: {
    label: "\u7cbe\u81f4",
    preferredCategories: ["dresses", "tops", "bottoms", "shoes", "outers"],
    primaryCategories: ["dresses", "tops"],
    secondaryCategories: ["shoes", "bottoms", "outers"],
    styles: ["\u7b80\u7ea6", "\u590d\u53e4", "\u751c\u7f8e"],
    occasions: ["\u805a\u4f1a", "\u7ea6\u4f1a", "\u65e5\u5e38"]
  }
};
const HOME_RECOMMENDATION_RETRY_COOLDOWN_MS = 60 * 1000;
const HERO_EXTRA_MIN_SCALE = 0.5;
const HERO_EXTRA_MAX_SCALE = 2;
const HOME_NO_RECOMMENDATION_COPY = "\u6682\u65e0\u53ef\u4ee5\u63a8\u8350\u7684\u7a7f\u642d\u5355\u54c1\uff0c\u53ef\u624b\u52a8\u642d\u914d";
const HOME_RECOMMENDATION_CHECKING_TEXT = "\u63a8\u8350\u7a7f\u642d\u6b63\u5728\u751f\u6210...";
const HOME_LOGIN_RECOMMENDATION_TEXT = "\u767b\u5f55\u540e AI \u4f1a\u4e3a\u4f60\u751f\u6210\u4eca\u65e5\u63a8\u8350\u7a7f\u642d";
const HOME_PROFILE_REQUIRED_TEXT = "\u8865\u5145\u8eab\u9ad8\u548c\u4f53\u91cd\u540e\uff0cAI \u624d\u80fd\u751f\u6210\u66f4\u5408\u9002\u7684\u63a8\u8350";
const CANVAS_PICKER_CATEGORY_IDS = ["tops", "bottoms", "dresses", "outers", "shoes"];
const HOME_TRANSFER_INSPIRATION_MIN_COUNT = 3;
const HOME_TRANSFER_INSPIRATION_MAX_COUNT = 5;
const HOME_TRANSFER_INSPIRATION_TTL_MS = 2 * 60 * 1000;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function padNumber(value) {
  return value < 10 ? `0${value}` : `${value}`;
}

function getTodayString() {
  const now = new Date();
  return `${now.getFullYear()}-${padNumber(now.getMonth() + 1)}-${padNumber(now.getDate())}`;
}

function getStatusBarHeight() {
  try {
    if (wx.getWindowInfo) {
      return wx.getWindowInfo().statusBarHeight || 20;
    }
    return wx.getSystemInfoSync().statusBarHeight || 20;
  } catch (error) {
    return 20;
  }
}

let cachedRpxUnit = 0;

function getRpxUnit() {
  if (cachedRpxUnit > 0) {
    return cachedRpxUnit;
  }

  try {
    const windowInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    cachedRpxUnit = (windowInfo.windowWidth || 375) / 750;
  } catch (error) {
    cachedRpxUnit = 0.5;
  }

  return cachedRpxUnit;
}

function getTouchDistance(touches) {
  if (!Array.isArray(touches) || touches.length < 2) {
    return 0;
  }

  const firstTouch = touches[0];
  const secondTouch = touches[1];
  const deltaX = Number(secondTouch.clientX || 0) - Number(firstTouch.clientX || 0);
  const deltaY = Number(secondTouch.clientY || 0) - Number(firstTouch.clientY || 0);
  return Math.sqrt(deltaX * deltaX + deltaY * deltaY);
}

function getGreetingMeta() {
  const hour = new Date().getHours();

  if (hour < 6) {
    return {
      greetingLabel: "\u591c\u6df1\u4e86\uff0c",
      greetingMoment: "\u591c\u8272\u4f4e\u5f92",
      greetingIcon: "\u263e",
      greetingHint:
        "\u82e5\u8fd8\u60f3\u4e3a\u4eca\u591c\u7559\u4e0b\u4e00\u5957\u642d\u914d\uff0c\u4e0d\u5982\u9009\u5f97\u8212\u5c55\u4e9b\uff0c\u4e5f\u4fdd\u7559\u4e00\u70b9\u4ece\u5bb9\u7684\u8d28\u611f\u3002"
    };
  }

  if (hour < 9) {
    return {
      greetingLabel: "\u65e9\u5b89\uff0c",
      greetingMoment: "\u6668\u5149\u6b63\u597d",
      greetingIcon: "\u2600",
      greetingHint:
        "\u5148\u770b\u4e00\u773c\u5929\u6c14\uff0c\u518d\u9009\u4e00\u5957\u7b80\u6d01\u5f97\u4f53\u7684\u642d\u914d\uff0c\u8ba9\u4e00\u5929\u4ece\u5bb9\u5f00\u573a\u3002"
    };
  }

  if (hour < 11) {
    return {
      greetingLabel: "\u4e0a\u5348\u597d\uff0c",
      greetingMoment: "\u5149\u7ebf\u5f88\u67d4",
      greetingIcon: "\u2600",
      greetingHint:
        "\u4eca\u5929\u7684\u884c\u7a0b\uff0c\u53ef\u4ee5\u4ece\u4e00\u5957\u6709\u5206\u5bf8\u611f\u7684\u7a7f\u642d\u5f00\u59cb\uff0c\u4f4e\u8c03\u4f46\u8db3\u591f\u51fa\u4f17\u3002"
    };
  }

  if (hour < 14) {
    return {
      greetingLabel: "\u5348\u5b89\uff0c",
      greetingMoment: "\u65e5\u8272\u660e\u4eae",
      greetingIcon: "\u2726",
      greetingHint:
        "\u5c06\u8282\u594f\u653e\u7a33\uff0c\u9009\u4e00\u5957\u8f7b\u76c8\u5229\u843d\u7684\u642d\u914d\uff0c\u6574\u4e2a\u4e2d\u5348\u90fd\u4f1a\u663e\u5f97\u66f4\u4ece\u5bb9\u3002"
    };
  }

  if (hour < 17) {
    return {
      greetingLabel: "\u4e0b\u5348\u597d\uff0c",
      greetingMoment: "\u5149\u5f71\u6d41\u8f6c",
      greetingIcon: "\u2726",
      greetingHint:
        "\u4e0b\u534a\u5929\u4e5f\u503c\u5f97\u4fdd\u6301\u7cbe\u81f4\uff0c\u4e00\u5957\u6709\u8d28\u611f\u7684\u642d\u914d\uff0c\u4f1a\u8ba9\u4f60\u7684\u6c14\u573a\u66f4\u7a33\u5b9a\u3002"
    };
  }

  if (hour < 19) {
    return {
      greetingLabel: "\u508d\u665a\u597d\uff0c",
      greetingMoment: "\u5915\u8272\u6b63\u6d53",
      greetingIcon: "\u2600",
      greetingHint:
        "\u82e5\u7a0d\u540e\u8fd8\u8981\u51fa\u95e8\uff0c\u4e0d\u5982\u9009\u4e00\u5957\u66f4\u6709\u6c1b\u56f4\u611f\u7684\u642d\u914d\uff0c\u8ba9\u4eca\u5929\u7684\u6536\u5c3e\u4e5f\u8db3\u591f\u7cbe\u81f4\u3002"
    };
  }

  if (hour < 23) {
    return {
      greetingLabel: "\u665a\u4e0a\u597d\uff0c",
      greetingMoment: "\u591c\u8272\u6e10\u6df1",
      greetingIcon: "\u263e",
      greetingHint:
        "\u6536\u8d77\u767d\u5929\u7684\u5fd9\u788c\uff0c\u6362\u4e0a\u4e00\u5957\u677e\u5f1b\u5374\u4e0d\u5931\u8d28\u611f\u7684\u642d\u914d\uff0c\u8ba9\u72b6\u6001\u81ea\u7136\u6162\u4e0b\u6765\u3002"
    };
  }
  return {
    greetingLabel: "\u665a\u5b89\uff0c",
    greetingMoment: "\u591c\u665a\u5b89\u5b81",
    greetingIcon: "\u263e",
    greetingHint:
      "\u4eca\u5929\u8f9b\u82e6\u4e86\uff0c\u4e0d\u5982\u5148\u628a\u660e\u5929\u7684\u7a7f\u642d\u7075\u611f\u7559\u4e0b\uff0c\u660e\u65e9\u4f1a\u66f4\u4ece\u5bb9\uff0c\u4e5f\u66f4\u4f18\u96c5\u4e9b\u3002"
  };
}

function getGreetingViewState() {
  const statusBarHeight = getStatusBarHeight();

  return {
    statusBarHeight,
    greetingPaddingTop: statusBarHeight + 18,
    ...getGreetingMeta()
  };
}

function getDisplayNickname(state) {
  const authState = (state && state.auth) || {};
  const userProfile = (state && state.userProfile) || {};
  const nickname = String(userProfile.nickname || "").trim();

  if (!authState.isLoggedIn || !nickname) {
    return DEFAULT_NICKNAME;
  }

  return nickname;
}

function normalizeTextArray(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean);
  }

  return String(value || "")
    .split(/[\s,，/、]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function getTimestamp(value) {
  const timestamp = new Date(value || "").getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function clampNumber(value, min, max) {
  const numericValue = Number.isFinite(value) ? value : 0;
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return numericValue;
  }
  if (min > max) {
    return clampNumber(numericValue, max, min);
  }
  return Math.min(Math.max(numericValue, min), max);
}

function getHeroSlotZIndex(dragging, active) {
  if (dragging) {
    return 6;
  }
  if (active) {
    return 5;
  }
  return 2;
}

function buildHeroSlotStyle(offset, dragging = false, baseStyle = "", active = false, scale = 1) {
  const currentOffset =
    offset && typeof offset === "object"
      ? {
          x: Number.isFinite(offset.x) ? offset.x : 0,
          y: Number.isFinite(offset.y) ? offset.y : 0
        }
      : { x: 0, y: 0 };

  return []
    .concat(baseStyle ? [baseStyle] : [])
    .concat([
      `transform: translate3d(${currentOffset.x}px, ${currentOffset.y}px, 0) scale(${scale})`,
      "transition: none",
      `z-index: ${getHeroSlotZIndex(dragging, active)}`
    ])
    .join("; ");
}

function buildHeroBadgeStyle(offset, dragging = false, baseStyle = "", active = false) {
  const currentOffset =
    offset && typeof offset === "object"
      ? {
          x: Number.isFinite(offset.x) ? offset.x : 0,
          y: Number.isFinite(offset.y) ? offset.y : 0
        }
      : { x: 0, y: 0 };

  return [
    baseStyle,
    `transform: translate3d(${currentOffset.x}px, ${currentOffset.y}px, 0)`,
    "transition: none",
    `z-index: ${getHeroSlotZIndex(dragging, active) + 1}`
  ].join("; ");
}

function buildHeroSlotMetric(containerRect, slotRect, offset = {}) {
  if (!containerRect || !slotRect) {
    return null;
  }

  const currentOffsetX = Number.isFinite(offset.x) ? offset.x : 0;
  const currentOffsetY = Number.isFinite(offset.y) ? offset.y : 0;
  const baseLeft = slotRect.left - containerRect.left - currentOffsetX;
  const baseTop = slotRect.top - containerRect.top - currentOffsetY;

  return {
    minX: -baseLeft,
    maxX: containerRect.width - baseLeft - slotRect.width,
    minY: -baseTop,
    maxY: containerRect.height - baseTop - slotRect.height
  };
}

function getUserWardrobeItems(state) {
  const authState = (state && state.auth) || {};
  if (!authState.isLoggedIn) {
    // 未登录时展示示例衣橱（默认种子数据），让新用户直接看到产品效果，而非空壳。
    return filterHomeAvailableWardrobeItems(Array.isArray(state && state.wardrobeItems) ? state.wardrobeItems : []);
  }

  return filterHomeAvailableWardrobeItems(state && state.wardrobeItems);
}

function isHomeSoldWardrobeItem(item) {
  return String((item && item.transferStatus) || "").trim() === "sold";
}

function filterHomeAvailableWardrobeItems(items) {
  return (Array.isArray(items) ? items : []).filter((item) => item && !isHomeSoldWardrobeItem(item));
}

function getWardrobePreviewSource(item) {
  if (item && item.aiPipeline === "arcai-transparent-v1") {
    const file = String(item.cutoutImage || "").trim();
    return item.aiTransparentVerified === true && item.mattingStage === "done" &&
      item.aiRecognitionStatus === "done" && item.cutoutStatus === "done" && file === item.processedImage &&
      /^cloud:\/\/[^/]+\/wardrobe-transparent\/[a-z0-9_-]+\/[a-f0-9]{32}\.(?:png|webp)$/i.test(file) ? file : "";
  }
  if (!item) return "";
  const cutout = String(item.cutoutImage || "").trim();
  if (cutout && (!item.cutoutStatus || item.cutoutStatus === "done") &&
      cutout !== item.sourceImage && cutout !== item.processedImage) return cutout;
  return "";
}

function buildFavoriteMap(favorites) {
  return (Array.isArray(favorites) ? favorites : []).reduce((result, itemId) => {
    result[String(itemId || "")] = true;
    return result;
  }, {});
}

function buildCategoryRankMap(categories) {
  return (Array.isArray(categories) ? categories : []).reduce((result, category, index) => {
    result[category] = index;
    return result;
  }, {});
}

function scoreWardrobeItem(item, sceneId, favoriteMap) {
  const preference = SCENE_RECOMMENDATION_MAP[sceneId] || SCENE_RECOMMENDATION_MAP.commute;
  const styles = normalizeTextArray(item && item.styles);
  const occasions = normalizeTextArray(item && item.occasions);
  const season = normalizeTextArray(item && item.season);
  const title = String((item && item.title) || "").trim();
  const category = String((item && item.category) || "").trim();
  const wearCount = Math.max(0, parseInt(item && item.wearCount, 10) || 0);
  const favoriteScore = favoriteMap[String(item && item.id) || ""] ? 4 : 0;
  const styleScore = styles.reduce((result, style) => {
    return result + (preference.styles.indexOf(style) >= 0 ? 3 : 0);
  }, 0);
  const occasionScore = occasions.reduce((result, occasion) => {
    return result + (preference.occasions.indexOf(occasion) >= 0 ? 4 : 0);
  }, 0);
  const categoryRank = preference.preferredCategories.indexOf(category);
  const categoryScore = categoryRank >= 0 ? Math.max(0, 6 - categoryRank) : 0;
  const recentScore = getTimestamp(item && item.updatedAt) / 1000000000000;
  const seasonScore = season.length ? 1 : 0;

  return {
    item,
    title,
    category,
    previewSource: getWardrobePreviewSource(item),
    score: wearCount + favoriteScore + styleScore + occasionScore + categoryScore + seasonScore,
    recentScore
  };
}

function sortWardrobeCandidates(items, sceneId, favoriteMap) {
  return (Array.isArray(items) ? items : [])
    .map((item) => scoreWardrobeItem(item, sceneId, favoriteMap))
    .filter((item) => item.previewSource && item.title)
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      if (right.recentScore !== left.recentScore) {
        return right.recentScore - left.recentScore;
      }

      return String(left.title || "").localeCompare(String(right.title || ""));
    });
}

function pickFirstCandidate(candidates, categories, excludeMap) {
  const categoryRankMap = buildCategoryRankMap(categories);
  const filtered = candidates
    .filter((candidate) => !excludeMap[candidate.item.id])
    .sort((left, right) => {
      const leftRank = Object.prototype.hasOwnProperty.call(categoryRankMap, left.category)
        ? categoryRankMap[left.category]
        : 999;
      const rightRank = Object.prototype.hasOwnProperty.call(categoryRankMap, right.category)
        ? categoryRankMap[right.category]
        : 999;

      if (leftRank !== rightRank) {
        return leftRank - rightRank;
      }

      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return right.recentScore - left.recentScore;
    });

  return filtered[0] || null;
}

function buildWardrobeLookName(heroItems, fallbackName) {
  const titles = (Array.isArray(heroItems) ? heroItems : [])
    .map((item) => String((item && item.title) || "").trim())
    .filter(Boolean)
    .slice(0, 2);

  if (!titles.length) {
    return fallbackName;
  }

  return titles.join(" + ");
}

function buildWardrobeHeroDescription(sceneId, heroItems, fallbackDescription) {
  const preference = SCENE_RECOMMENDATION_MAP[sceneId] || SCENE_RECOMMENDATION_MAP.commute;
  const titles = (Array.isArray(heroItems) ? heroItems : [])
    .map((item) => String((item && item.title) || "").trim())
    .filter(Boolean)
    .slice(0, 2);

  if (!titles.length) {
    return fallbackDescription;
  }

  return `今天推荐从你的衣橱里优先搭配 ${titles.join(" 和 ")}，更贴合${preference.label}场景，也方便直接复用现有单品。`;
}

function normalizeSearchKeyword(value) {
  return String(value || "").replace(/\s+/g, "").trim().toLowerCase();
}

function buildWardrobeMap(items) {
  return (Array.isArray(items) ? items : []).reduce((result, item) => {
    const id = String((item && item.id) || "").trim();
    if (id) {
      result[id] = item;
    }
    return result;
  }, {});
}

function getHomeManualSelectionMap(state) {
  const selectionMap = state && state.homeManualOutfitSelection;
  return selectionMap && typeof selectionMap === "object" && !Array.isArray(selectionMap)
    ? selectionMap
    : {};
}

function normalizeHomeManualSelection(selection) {
  const currentSelection = selection && typeof selection === "object" && !Array.isArray(selection) ? selection : {};
  return {
    topId: String(currentSelection.topId || "").trim(),
    bottomId: String(currentSelection.bottomId || "").trim(),
    extraItemIds: Array.isArray(currentSelection.extraItemIds)
      ? currentSelection.extraItemIds.map((itemId) => String(itemId || "").trim()).filter(Boolean)
      : [],
    date: String(currentSelection.date || "").trim()
  };
}

function sanitizeHomeManualSelectionByWardrobe(selection, wardrobeMap) {
  const nextSelection = normalizeHomeManualSelection(selection);
  const availableMap = wardrobeMap && typeof wardrobeMap === "object" ? wardrobeMap : {};
  const sanitizeItemId = (value) => {
    const itemId = String(value || "").trim();
    if (!itemId || itemId === HERO_SLOT_HIDDEN_VALUE) {
      return itemId;
    }
    return availableMap[itemId] ? itemId : "";
  };

  return {
    topId: sanitizeItemId(nextSelection.topId),
    bottomId: sanitizeItemId(nextSelection.bottomId),
    extraItemIds: nextSelection.extraItemIds.filter((itemId) => availableMap[itemId]),
    date: nextSelection.date
  };
}

function isHomeManualSelectionCurrent(selection, today = getTodayString()) {
  return normalizeHomeManualSelection(selection).date === today;
}

function buildTodayHomeManualSelection(selection) {
  return Object.assign({}, normalizeHomeManualSelection(selection), {
    date: getTodayString()
  });
}

function getHomeManualSelection(state, sceneId, today = getTodayString()) {
  const selection = getHomeManualSelectionMap(state)[sceneId];
  if (!isHomeManualSelectionCurrent(selection, today)) {
    return normalizeHomeManualSelection({});
  }

  return normalizeHomeManualSelection(selection);
}

function getHomeManualSelectionPatch(state, sceneId, today = getTodayString()) {
  const selection = getHomeManualSelectionMap(state)[sceneId];
  return isHomeManualSelectionCurrent(selection, today) ? normalizeHomeManualSelection(selection) : {};
}

function buildHeroCanvasSourceDebugInfo(options = {}) {
  const sourceRecord = options.sourceRecord && typeof options.sourceRecord === "object" ? options.sourceRecord : null;
  const heroExtraSlots = Array.isArray(options.heroExtraSlots) ? options.heroExtraSlots : [];

  return {
    source: options.source || "runtimeState",
    selectedSceneId: String(options.selectedSceneId || "").trim(),
    currentSceneId: String(options.currentSceneId || "").trim(),
    recommendationStatus: String(options.recommendationStatus || "").trim(),
    lookSource: String(options.lookSource || "").trim(),
    recordId: String((sourceRecord && sourceRecord.id) || "").trim(),
    recordSource: String((sourceRecord && sourceRecord.source) || "").trim(),
    recordStatus: String((sourceRecord && sourceRecord.status) || "").trim(),
    recommendationKey: String((sourceRecord && sourceRecord.recommendationKey) || "").trim(),
    generatedAt: String((sourceRecord && sourceRecord.generatedAt) || "").trim(),
    savedAt: String((sourceRecord && sourceRecord.savedAt) || "").trim(),
    topId: String((options.topSlot && options.topSlot.itemId) || "").trim(),
    bottomId: String((options.bottomSlot && options.bottomSlot.itemId) || "").trim(),
    extraItemIds: heroExtraSlots.map((item) => String(item.itemId || "").trim()).filter(Boolean)
  };
}

function logHeroCanvasSourceDebug(page, options = {}) {
  if (!page || page._homeHeroCanvasDebug !== true) {
    return;
  }

  const debugInfo = buildHeroCanvasSourceDebugInfo(options);
  const signature = JSON.stringify(debugInfo);
  if (page._heroCanvasSourceDebugSignature === signature) {
    return;
  }

  page._heroCanvasSourceDebugSignature = signature;

  console.debug("[home] hero canvas source", debugInfo);
}

function mergeHomeManualSelection(baseSelection, selectionPatch) {
  const nextBaseSelection =
    baseSelection && typeof baseSelection === "object" ? baseSelection : {};
  const nextSelectionPatch =
    selectionPatch && typeof selectionPatch === "object" ? selectionPatch : {};

  return {
    topId: Object.prototype.hasOwnProperty.call(nextSelectionPatch, "topId")
      ? String(nextSelectionPatch.topId || "").trim()
      : String(nextBaseSelection.topId || "").trim(),
    bottomId: Object.prototype.hasOwnProperty.call(nextSelectionPatch, "bottomId")
      ? String(nextSelectionPatch.bottomId || "").trim()
      : String(nextBaseSelection.bottomId || "").trim(),
    extraItemIds: Object.prototype.hasOwnProperty.call(nextSelectionPatch, "extraItemIds")
      ? normalizeItemIdList(nextSelectionPatch.extraItemIds)
      : normalizeItemIdList(nextBaseSelection.extraItemIds)
  };
}

function isHeroSlotHidden(value) {
  return String(value || "").trim() === HERO_SLOT_HIDDEN_VALUE;
}

function isDressItem(item) {
  return String((item && item.category) || "").trim() === "dresses";
}

function buildWardrobePickerItemsByCategories(
  items,
  categories,
  selectedId,
  keyword = "",
  activeCategory = WARDROBE_PICKER_ALL_CATEGORY
) {
  const currentSelectedId = String(selectedId || "").trim();
  const searchKeyword = normalizeSearchKeyword(keyword);
  const categoryList = Array.isArray(categories) ? categories : [];
  const currentCategory = String(activeCategory || "").trim() || WARDROBE_PICKER_ALL_CATEGORY;

  return (Array.isArray(items) ? items : [])
    .filter((item) => categoryList.indexOf(String((item && item.category) || "").trim()) >= 0)
    .filter((item) => {
      if (currentCategory === WARDROBE_PICKER_ALL_CATEGORY) {
        return true;
      }

      return String((item && item.category) || "").trim() === currentCategory;
    })
    .map((item) => {
      const id = String((item && item.id) || "").trim();
      const image = getWardrobePreviewSource(item);
      if (!id || !image) {
        return null;
      }

      const category = String((item && item.category) || "").trim();
      return {
        id,
        image,
        title: String((item && item.title) || "").trim() || "\u672a\u547d\u540d\u5355\u54c1",
        // 展示值：category 缺失时不能回落 kind（英文枚举）。走统一判据保证是中文。
        kind: resolveDisplaySubCategory(item) || "\u8863\u6a71\u5355\u54c1",
        checked: id === currentSelectedId
      };
    })
    .filter((item) => {
      if (!item) {
        return false;
      }

      if (!searchKeyword) {
        return true;
      }

      const text = normalizeSearchKeyword(`${item.title} ${item.kind}`);
      return text.indexOf(searchKeyword) >= 0;
    })
    .filter(Boolean);
}

function normalizeHomeTransferPost(post = {}) {
  const id = String(post.id || post._id || "").trim();
  return {
    id,
    title: String(post.title || "").trim(),
    image: String(post.image || "").trim(),
    summary: String(post.summary || post.transferNote || "").trim(),
    priceText: String(post.priceText || post.transferPriceText || "").trim(),
    category: String(post.category || "").trim(),
    styles: normalizeTextArray(post.styles),
    tags: normalizeTextArray(post.tags),
    viewCount: Number(post.viewCount || 0),
    favoriteCount: Number(post.favoriteCount || 0),
    createdAt: String(post.createdAt || post.updatedAt || "").trim()
  };
}

function scoreTransferInspiration(post, stylePref) {
  const style = String(stylePref || "").trim().toLowerCase();
  const haystack = [
    post.title,
    post.summary,
    post.priceText,
    post.category,
    (post.styles || []).join(" "),
    (post.tags || []).join(" ")
  ].join(" ").toLowerCase();
  const styleScore = style && haystack.indexOf(style) >= 0 ? 80 : 0;
  return styleScore + Number(post.favoriteCount || 0) * 2 + Number(post.viewCount || 0);
}

function buildTransferInspirationOptions(posts, state, fallbackOptions) {
  const userProfile = (state && state.userProfile) || {};
  const preferences = (state && state.preferences) || {};
  const stylePref = preferences.style || userProfile.styleTag || "";
  const normalizedPosts = (Array.isArray(posts) ? posts : [])
    .map(normalizeHomeTransferPost)
    .filter((post) => post.id && post.image);

  if (normalizedPosts.length < HOME_TRANSFER_INSPIRATION_MIN_COUNT) {
    return Array.isArray(fallbackOptions) ? fallbackOptions : [];
  }

  return normalizedPosts
    .sort((left, right) => {
      const scoreDiff = scoreTransferInspiration(right, stylePref) - scoreTransferInspiration(left, stylePref);
      if (scoreDiff) {
        return scoreDiff;
      }
      return String(right.createdAt || "").localeCompare(String(left.createdAt || ""));
    })
    .slice(0, HOME_TRANSFER_INSPIRATION_MAX_COUNT)
    .map((post) => ({
      image: post.image,
      title: post.priceText ? `${post.title} · ${post.priceText}` : post.title,
      transferPostId: post.id
    }));
}

function buildPickerCategories(items, categories, activeCategory = WARDROBE_PICKER_ALL_CATEGORY) {
  const categoryList = Array.isArray(categories) ? categories : [];
  const sourceItems = (Array.isArray(items) ? items : []).filter(
    (item) => getWardrobePreviewSource(item) && categoryList.indexOf(String((item && item.category) || "").trim()) >= 0
  );
  const countMap = sourceItems.reduce((result, item) => {
    const category = String((item && item.category) || "").trim();
    if (category) {
      result[category] = (result[category] || 0) + 1;
    }
    return result;
  }, {});

  return [
    {
      id: WARDROBE_PICKER_ALL_CATEGORY,
      label: "\u5168\u90e8",
      count: sourceItems.length,
      active: activeCategory === WARDROBE_PICKER_ALL_CATEGORY
    }
  ].concat(
    categoryList.filter((category) => countMap[category]).map((category) => ({
      id: category,
      label: CATEGORY_LABEL_MAP[category] || category,
      count: countMap[category],
      active: activeCategory === category
    }))
  );
}

function getHeroExtraDragKey(itemId) {
  return `extra-${String(itemId || "").trim()}`;
}

function buildHomeWardrobePickerItemsSafe(items, slot, selectedId, keyword = "") {
  const categories = slot === "top" ? ["tops", "dresses"] : ["bottoms"];
  return buildWardrobePickerItemsByCategories(
    items,
    categories,
    selectedId,
    keyword,
    WARDROBE_PICKER_ALL_CATEGORY
  );
}

function buildHomeExtraPickerItemsSafe(
  items,
  selectedId,
  keyword = "",
  category = WARDROBE_PICKER_ALL_CATEGORY
) {
  return buildWardrobePickerItemsByCategories(items, EXTRA_CATEGORY_IDS, selectedId, keyword, category);
}

function buildHomeExtraPickerCategoriesSafe(items, activeCategory = WARDROBE_PICKER_ALL_CATEGORY) {
  return buildPickerCategories(items, EXTRA_CATEGORY_IDS, activeCategory);
}

function buildHomeCanvasPickerItems(
  items,
  selectedId,
  keyword = "",
  category = WARDROBE_PICKER_ALL_CATEGORY
) {
  return buildWardrobePickerItemsByCategories(
    items,
    CANVAS_PICKER_CATEGORY_IDS,
    selectedId,
    keyword,
    category
  );
}

function buildHomeCanvasPickerCategories(items, activeCategory = WARDROBE_PICKER_ALL_CATEGORY) {
  return buildPickerCategories(items, CANVAS_PICKER_CATEGORY_IDS, activeCategory);
}

function buildCanvasSelectionPatch(item, currentSelection) {
  const selection = currentSelection && typeof currentSelection === "object" ? currentSelection : {};
  const itemId = String((item && item.id) || "").trim();
  const category = String((item && item.category) || "").trim();
  const extraItemIds = normalizeItemIdList(selection.extraItemIds);

  if (!itemId || !category || !getWardrobePreviewSource(item)) {
    return null;
  }

  if (category === "dresses") {
    return {
      topId: itemId,
      bottomId: HERO_SLOT_HIDDEN_VALUE,
      extraItemIds
    };
  }

  if (category === "tops") {
    return {
      topId: itemId,
      bottomId: String(selection.bottomId || "").trim(),
      extraItemIds
    };
  }

  if (category === "bottoms") {
    return {
      topId: String(selection.topId || "").trim(),
      bottomId: itemId,
      extraItemIds
    };
  }

  if (extraItemIds.indexOf(itemId) < 0) {
    extraItemIds.push(itemId);
  }

  return {
    topId: String(selection.topId || "").trim(),
    bottomId: String(selection.bottomId || "").trim(),
    extraItemIds
  };
}

function getHeroExtraLayout(index) {
  const layout = EXTRA_SLOT_LAYOUTS[index % EXTRA_SLOT_LAYOUTS.length];
  const offsetStep = Math.floor(index / EXTRA_SLOT_LAYOUTS.length);
  return {
    left: layout.left + offsetStep * 18,
    top: layout.top + offsetStep * 20,
    width: layout.width,
    height: layout.height,
    radius: layout.radius
  };
}

function buildHeroExtraBaseStyleSafe(layout) {
  return [
    `left: ${layout.left}rpx`,
    `top: ${layout.top}rpx`,
    `width: ${layout.width}rpx`,
    `height: ${layout.height}rpx`,
    `border-radius: ${layout.radius}rpx`
  ].join("; ");
}

function buildHeroExtraBadgeBaseStyleSafe(layout) {
  return [
    `left: ${layout.left + layout.width - HERO_BADGE_SIZE_RPX - HERO_SLOT_ACTION_INSET_RPX}rpx`,
    `top: ${layout.top + HERO_SLOT_ACTION_INSET_RPX}rpx`,
    `width: ${HERO_BADGE_SIZE_RPX}rpx`,
    `height: ${HERO_BADGE_SIZE_RPX}rpx`
  ].join("; ");
}

function buildHeroExtraDeleteBaseStyleSafe(layout) {
  return [
    `left: ${layout.left + HERO_SLOT_ACTION_INSET_RPX}rpx`,
    `top: ${layout.top + HERO_SLOT_ACTION_INSET_RPX + HERO_DELETE_ALIGN_OFFSET_RPX}rpx`,
    `width: ${HERO_DELETE_SIZE_RPX}rpx`,
    `height: ${HERO_DELETE_SIZE_RPX}rpx`
  ].join("; ");
}

function buildHeroExtraBadgeStyle(item, offset, scale, dragging = false, active = false) {
  const rpxUnit = getRpxUnit();
  const scaleOffsetX = ((1 - scale) * item.layout.width * rpxUnit) / 2;
  const scaleOffsetY = ((1 - scale) * item.layout.height * rpxUnit) / 2;
  const currentOffset =
    offset && typeof offset === "object"
      ? {
          x: Number.isFinite(offset.x) ? offset.x : 0,
          y: Number.isFinite(offset.y) ? offset.y : 0
        }
      : { x: 0, y: 0 };

  return [
    item.badgeBaseStyle,
    `transform: translate3d(${currentOffset.x - scaleOffsetX}px, ${currentOffset.y + scaleOffsetY}px, 0)`,
    "transition: none",
    `z-index: ${getHeroSlotZIndex(dragging, active) + 1}`
  ].join("; ");
}

function buildHeroExtraDeleteStyle(item, offset, scale, dragging = false, active = false) {
  const rpxUnit = getRpxUnit();
  const scaleOffsetX = ((1 - scale) * item.layout.width * rpxUnit) / 2;
  const scaleOffsetY = ((1 - scale) * item.layout.height * rpxUnit) / 2;
  const currentOffset =
    offset && typeof offset === "object"
      ? {
          x: Number.isFinite(offset.x) ? offset.x : 0,
          y: Number.isFinite(offset.y) ? offset.y : 0
        }
      : { x: 0, y: 0 };

  return [
    item.deleteBaseStyle,
    `transform: translate3d(${currentOffset.x + scaleOffsetX}px, ${currentOffset.y + scaleOffsetY}px, 0)`,
    "transition: none",
    `z-index: ${getHeroSlotZIndex(dragging, active) + 1}`
  ].join("; ");
}

function buildHeroExtraSlotSafe(item, index) {
  if (!item) {
    return null;
  }

  const itemId = String(item.id || "").trim();
  const image = getWardrobePreviewSource(item);
  if (!itemId || !image) {
    return null;
  }

  const category = String(item.category || "").trim();
  const layout = getHeroExtraLayout(index);

  return {
    dragKey: getHeroExtraDragKey(itemId),
    itemId,
    image,
    title: String(item.title || "").trim() || CATEGORY_LABEL_MAP[category] || "\u5355\u54c1",
    category,
    categoryLabel: CATEGORY_LABEL_MAP[category] || "\u5355\u54c1",
    layout,
    baseStyle: buildHeroExtraBaseStyleSafe(layout),
    badgeBaseStyle: buildHeroExtraBadgeBaseStyleSafe(layout),
    deleteBaseStyle: buildHeroExtraDeleteBaseStyleSafe(layout)
  };
}

function pickHeroSlotItem(items, categories, excludeMap = {}) {
  const sourceItems = Array.isArray(items) ? items : [];
  const preferredCategories = Array.isArray(categories) ? categories : [];

  const preferredItem = sourceItems.find((item) => {
    const id = String((item && item.id) || "").trim();
    const category = String((item && item.category) || "").trim();
    return id && !excludeMap[id] && preferredCategories.indexOf(category) >= 0;
  });

  if (preferredItem) {
    return preferredItem;
  }

  return (
    sourceItems.find((item) => {
      const id = String((item && item.id) || "").trim();
      return id && !excludeMap[id];
    }) || null
  );
}

function buildCurrentSceneView(state, sourceItems, selectedSceneId = HOME_FIXED_SCENE_ID) {
  const sceneId = String(selectedSceneId || HOME_FIXED_SCENE_ID).trim() || HOME_FIXED_SCENE_ID;
  const baseScene = clone(homeScenes[sceneId] || homeScenes.commute);
  const wardrobeItems = Array.isArray(sourceItems) ? sourceItems : getUserWardrobeItems(state);

  if (!wardrobeItems.length) {
    return baseScene;
  }

  const favoriteMap = buildFavoriteMap(state && state.favorites);
  const candidates = sortWardrobeCandidates(wardrobeItems, sceneId, favoriteMap);
  if (!candidates.length) {
    return baseScene;
  }

  const preference = SCENE_RECOMMENDATION_MAP[sceneId] || SCENE_RECOMMENDATION_MAP.commute;
  const selectedMap = {};
  const primaryCandidate =
    pickFirstCandidate(candidates, preference.primaryCategories, selectedMap) || candidates[0] || null;
  if (primaryCandidate) {
    selectedMap[primaryCandidate.item.id] = true;
  }

  const secondaryCandidate =
    pickFirstCandidate(candidates, preference.secondaryCategories, selectedMap) ||
    candidates.find((candidate) => !selectedMap[candidate.item.id]) ||
    primaryCandidate;

  const heroItems = [primaryCandidate && primaryCandidate.item, secondaryCandidate && secondaryCandidate.item]
    .filter(Boolean);
  const heroTopSource = primaryCandidate ? primaryCandidate.previewSource : baseScene.heroTop;
  const heroBottomSource = secondaryCandidate ? secondaryCandidate.previewSource : baseScene.heroBottom;

  return Object.assign({}, baseScene, {
    heroTop: heroTopSource || baseScene.heroTop,
    heroBottom: heroBottomSource || heroTopSource || baseScene.heroBottom,
    heroDescription: buildWardrobeHeroDescription(sceneId, heroItems, baseScene.heroDescription),
    lookName: buildWardrobeLookName(heroItems, baseScene.lookName),
    heroTopItemId: String((primaryCandidate && primaryCandidate.item && primaryCandidate.item.id) || "").trim(),
    heroBottomItemId: String((secondaryCandidate && secondaryCandidate.item && secondaryCandidate.item.id) || "").trim(),
    options: clone(baseScene.options || []),
    useWardrobeData: true
  });
}

function toNumber(value) {
  const matched = String(value || "").match(/-?\d+(\.\d+)?/);
  return matched ? Number(matched[0]) : 0;
}

function extractTemperatureNumbers(value) {
  const matches = String(value || "").match(/-?\d+(\.\d+)?/g);
  return Array.isArray(matches) ? matches.map((item) => Number(item)).filter((item) => Number.isFinite(item)) : [];
}

function isTemperatureRangeEntryCompatible(value, weatherData) {
  const currentTemp = getWeatherReferenceTemp(weatherData);
  if (!currentTemp) {
    return true;
  }

  const numbers = extractTemperatureNumbers(value);
  if (!numbers.length) {
    return true;
  }

  if (numbers.length === 1) {
    return Math.abs(currentTemp - numbers[0]) <= 2;
  }

  const min = Math.min(numbers[0], numbers[1]);
  const max = Math.max(numbers[0], numbers[1]);
  return currentTemp >= min && currentTemp <= max;
}

function isTemperatureRangeCompatible(temperatureRange, weatherData) {
  const ranges = normalizeTextArray(temperatureRange);
  if (!ranges.length) {
    return true;
  }

  return ranges.some((item) => isTemperatureRangeEntryCompatible(item, weatherData));
}

function getWeatherReferenceTemp(weatherData) {
  return (
    toNumber(weatherData && weatherData.temperature) ||
    toNumber(weatherData && weatherData.highest) ||
    toNumber(weatherData && weatherData.lowest) ||
    0
  );
}

function getAllowedSeasonsByWeather(weatherData) {
  const temp = getWeatherReferenceTemp(weatherData);
  if (temp >= 28) {
    return ["夏", "四季"];
  }
  if (temp >= 22) {
    return ["春", "夏", "四季"];
  }
  if (temp >= 15) {
    return ["春", "秋", "四季"];
  }
  if (temp >= 8) {
    return ["秋", "冬", "四季"];
  }
  return ["冬", "四季"];
}

function isThicknessCompatible(thickness, weatherData) {
  const temp = getWeatherReferenceTemp(weatherData);
  const nextThickness = String(thickness || "").trim();

  if (!nextThickness) {
    return true;
  }

  if (temp >= 28) {
    return nextThickness !== "厚";
  }

  if (temp >= 22) {
    return nextThickness !== "厚";
  }

  if (temp <= 8) {
    return nextThickness !== "薄";
  }

  if (temp <= 14) {
    return nextThickness !== "薄";
  }

  return true;
}

function filterWeatherCompatibleWardrobeItems(items, weatherData) {
  const sourceItems = Array.isArray(items) ? items : [];
  if (!weatherData) {
    return sourceItems.slice();
  }

  const allowedSeasons = getAllowedSeasonsByWeather(weatherData);
  return sourceItems.filter((item) => {
    const seasons = normalizeTextArray(item && item.season);
    const hasAllowedSeason = !seasons.length || seasons.some((season) => allowedSeasons.indexOf(season) >= 0);

    if (!hasAllowedSeason) {
      return false;
    }

    if (!isThicknessCompatible(item && item.thickness, weatherData)) {
      return false;
    }

    return isTemperatureRangeCompatible(item && item.temperature, weatherData);
  });
}

function getHomeRecommendationCandidateItems(wardrobeItems, weatherCompatibleItems) {
  const compatibleItems = Array.isArray(weatherCompatibleItems) ? weatherCompatibleItems.filter(Boolean) : [];
  if (compatibleItems.length) {
    return compatibleItems;
  }

  // Let the cloud check decide when the local weather filter is too strict.
  return (Array.isArray(wardrobeItems) ? wardrobeItems : []).filter(Boolean);
}

function normalizeItemIdList(values) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => String(value || "").trim())
        .filter(Boolean)
    )
  );
}

function hasManualSelectionChange(selection) {
  const currentSelection = selection && typeof selection === "object" ? selection : {};
  return (
    !!String(currentSelection.topId || "").trim() ||
    !!String(currentSelection.bottomId || "").trim() ||
    normalizeItemIdList(currentSelection.extraItemIds).length > 0
  );
}

function sortHomeRecordsByTime(records, fieldName) {
  return (Array.isArray(records) ? records : [])
    .slice()
    .sort((left, right) => {
      const leftTime = new Date((left && left[fieldName]) || 0).getTime();
      const rightTime = new Date((right && right[fieldName]) || 0).getTime();
      return rightTime - leftTime;
    });
}

function getHomeRecordTimestamp(record, fieldName) {
  const primaryTime = new Date((record && record[fieldName]) || 0).getTime();
  if (Number.isFinite(primaryTime) && primaryTime > 0) {
    return primaryTime;
  }

  const dateTime = new Date((record && record.date) || 0).getTime();
  return Number.isFinite(dateTime) ? dateTime : 0;
}

function getHomeAiRecordBatchKey(record, index) {
  return (
    String((record && record.recommendationKey) || "").trim() ||
    String((record && record.date) || "").trim() ||
    String((record && record.generatedAt) || "").trim() ||
    `record-${index}`
  );
}

function limitHomeAiRecommendationRecords(records) {
  const sortedRecords = sortHomeRecordsByTime(records, "generatedAt");
  const batchMap = {};
  const batches = [];

  sortedRecords.forEach((record, index) => {
    if (!record) {
      return;
    }

    const key = getHomeAiRecordBatchKey(record, index);
    let batch = batchMap[key];
    if (!batch) {
      batch = {
        key,
        firstIndex: index,
        timestamp: getHomeRecordTimestamp(record, "generatedAt"),
        sceneMap: {},
        records: []
      };
      batchMap[key] = batch;
      batches.push(batch);
    }

    batch.timestamp = Math.max(batch.timestamp, getHomeRecordTimestamp(record, "generatedAt"));

    const sceneId = String((record && record.sceneId) || "").trim();
    if (sceneId && batch.sceneMap[sceneId]) {
      return;
    }
    if (batch.records.length >= HOME_AI_SCENE_RECORD_LIMIT) {
      return;
    }

    if (sceneId) {
      batch.sceneMap[sceneId] = true;
    }
    batch.records.push(record);
  });

  return batches
    .sort((left, right) => {
      if (right.timestamp !== left.timestamp) {
        return right.timestamp - left.timestamp;
      }
      return left.firstIndex - right.firstIndex;
    })
    .slice(0, HOME_AI_RECORD_BATCH_LIMIT)
    .reduce((result, batch) => result.concat(batch.records), [])
    .slice(0, HOME_AI_RECORD_LIMIT);
}

function upsertAiRecommendationRecords(records, nextRecords) {
  const recordMap = {};

  sortHomeRecordsByTime(records, "generatedAt").forEach((record) => {
    const date = String((record && record.date) || "").trim();
    const sceneId = String((record && record.sceneId) || "").trim();
    if (date && sceneId) {
      recordMap[`${date}::${sceneId}`] = record;
    }
  });

  (Array.isArray(nextRecords) ? nextRecords : []).forEach((record) => {
    const date = String((record && record.date) || "").trim();
    const sceneId = String((record && record.sceneId) || "").trim();
    if (date && sceneId) {
      recordMap[`${date}::${sceneId}`] = record;
    }
  });

  return limitHomeAiRecommendationRecords(Object.keys(recordMap).map((key) => recordMap[key]));
}

function appendOutfitRecord(records, nextRecord) {
  if (!nextRecord) {
    return Array.isArray(records) ? records.slice() : [];
  }

  const currentRecords = Array.isArray(records) ? records : [];
  const nextSignature = [
    String((nextRecord && nextRecord.date) || "").trim(),
    String((nextRecord && nextRecord.sceneId) || "").trim(),
    String((nextRecord && nextRecord.source) || "").trim(),
    String((nextRecord && nextRecord.lookName) || "").trim(),
    String((nextRecord && nextRecord.reason) || "").trim(),
    String((nextRecord && nextRecord.tip) || "").trim(),
    String((nextRecord && nextRecord.topId) || "").trim(),
    String((nextRecord && nextRecord.bottomId) || "").trim(),
    normalizeItemIdList(nextRecord && nextRecord.extraItemIds).join(","),
    normalizeItemIdList(nextRecord && nextRecord.itemIds).join(",")
  ].join("::");

  const hasDuplicate = currentRecords.some((record) => {
    const currentSignature = [
      String((record && record.date) || "").trim(),
      String((record && record.sceneId) || "").trim(),
      String((record && record.source) || "").trim(),
      String((record && record.lookName) || "").trim(),
      String((record && record.reason) || "").trim(),
      String((record && record.tip) || "").trim(),
      String((record && record.topId) || "").trim(),
      String((record && record.bottomId) || "").trim(),
      normalizeItemIdList(record && record.extraItemIds).join(","),
      normalizeItemIdList(record && record.itemIds).join(",")
    ].join("::");

    return currentSignature === nextSignature;
  });

  if (hasDuplicate) {
    return currentRecords.slice();
  }

  return [nextRecord].concat(currentRecords).slice(0, HOME_OUTFIT_RECORD_LIMIT);
}

function findLatestSceneRecord(records, today, sceneId, timeField) {
  return sortHomeRecordsByTime(records, timeField).find((record) => {
    return (
      String((record && record.date) || "").trim() === today &&
      String((record && record.sceneId) || "").trim() === sceneId
    );
  }) || null;
}

function isHomeReadyRecordAvailable(record, wardrobeMap) {
  if (!record) {
    return false;
  }

  const availableMap = wardrobeMap && typeof wardrobeMap === "object" ? wardrobeMap : {};
  const itemIds = normalizeItemIdList(
    []
      .concat(record && record.itemIds)
      .concat(record && record.topId)
      .concat(record && record.bottomId)
      .concat(record && record.extraItemIds)
  );
  const availableItemIds = itemIds.filter((itemId) => availableMap[itemId]);
  const topId = String((record && record.topId) || "").trim();
  const bottomId = String((record && record.bottomId) || "").trim();

  if (!availableItemIds.length) {
    return false;
  }

  if (topId || bottomId) {
    return (!topId || !!availableMap[topId]) && (!bottomId || !!availableMap[bottomId]);
  }

  return true;
}

function buildSavedSceneFromRecord(baseScene, record, wardrobeItems) {
  if (!record) {
    return null;
  }

  const wardrobeMap = buildWardrobeMap(wardrobeItems);
  if (!isHomeReadyRecordAvailable(record, wardrobeMap)) {
    return null;
  }
  const topItem = wardrobeMap[String((record && record.topId) || "").trim()] || null;
  const bottomItem = wardrobeMap[String((record && record.bottomId) || "").trim()] || null;

  if (!topItem && !bottomItem) {
    return null;
  }

  const nextScene = buildHeroSlotScene(
    baseScene,
    baseScene.id,
    topItem,
    bottomItem,
    String((record && record.reason) || "").trim() || baseScene.heroDescription
  );

  return Object.assign({}, nextScene, {
    lookName: String((record && record.lookName) || "").trim() || nextScene.lookName
  });
}

function buildOutfitRecord(options = {}) {
  const savedAt = options.savedAt || new Date().toISOString();
  const topId = String(options.topId || "").trim();
  const bottomId = String(options.bottomId || "").trim();
  const extraItemIds = normalizeItemIdList(options.extraItemIds);
  const itemIds = normalizeItemIdList([topId, bottomId].concat(extraItemIds));

  return {
    id: `outfit-${savedAt}-${Math.random().toString(36).slice(2, 8)}`,
    date: String(options.date || "").trim(),
    sceneId: String(options.sceneId || "").trim(),
    source: String(options.source || HOME_LOOK_SOURCE_USER).trim() || HOME_LOOK_SOURCE_USER,
    lookName: String(options.lookName || "").trim(),
    reason: String(options.reason || "").trim(),
    tip: String(options.tip || "").trim(),
    topId,
    bottomId,
    extraItemIds,
    itemIds,
    savedAt
  };
}

function buildAiMatchClothesPayload(items) {
  return (Array.isArray(items) ? items : [])
    .map((item) => {
      const id = String((item && item.id) || "").trim();
      const title = String((item && item.title) || "").trim();
      const category = CATEGORY_LABEL_MAP[String((item && item.category) || "").trim()] || "";
      // ⚠️ 原写法 `item.subCategory || item.kind || item.title` 会把 kind 的英文枚举
      // （Top/Transfer/…）当成 sub_category 发给 AI。改为走展示判据，保证是中文。
      const subCategory =
        resolveDisplaySubCategory(item) || String((item && item.title) || "").trim() || title || category;

      if ((!title && !subCategory) || !id) {
        return null;
      }

      return {
        id,
        title: title || subCategory || "单品",
        category: category || "上衣",
        sub_category: subCategory || title || "单品",
        color: normalizeTextArray(item && item.colors),
        season: normalizeTextArray(item && item.season),
        temperature: normalizeTextArray(item && item.temperature),
        style: normalizeTextArray(item && item.styles),
        material: String((item && item.material) || "").trim(),
        thickness: String((item && item.thickness) || "").trim(),
        version: String((item && item.version) || "").trim(),
        description: String((item && item.description) || "").trim() || title
      };
    })
    .filter(Boolean);
}

function getSceneMatchIndex(sceneId) {
  const matchIndexMap = {
    commute: 0,
    date: 1,
    vacation: 2,
    sport: 3
  };

  return Object.prototype.hasOwnProperty.call(matchIndexMap, sceneId) ? matchIndexMap[sceneId] : 0;
}

function getSceneFallbackLookName(scene) {
  const label = String((scene && scene.label) || "").trim() || "搭配";
  return `${label}推荐`;
}

function buildAiHeroScene(currentScene, match, wardrobeItems) {
  if (!match || !Array.isArray(match.items) || !match.items.length) {
    return currentScene;
  }

  const wardrobeMap = buildWardrobeMap(wardrobeItems);
  const matchedWardrobeItems = normalizeItemIdList(match.items)
    .map((itemId) => wardrobeMap[itemId])
    .filter(Boolean);

  if (!matchedWardrobeItems.length) {
    return currentScene;
  }

  const topItem =
    pickHeroSlotItem(matchedWardrobeItems, ["tops", "dresses", "outers"]) ||
    pickHeroSlotItem(wardrobeItems, ["tops", "dresses", "outers"]);
  const usedMap = topItem ? { [topItem.id]: true } : {};
  const bottomItem = isDressItem(topItem)
    ? null
    : pickHeroSlotItem(matchedWardrobeItems, ["bottoms", "shoes", "outers", "dresses"], usedMap) ||
      pickHeroSlotItem(wardrobeItems, ["bottoms", "shoes", "outers", "dresses"], usedMap);
  const nextScene = buildHeroSlotScene(
    currentScene,
    currentScene.id,
    topItem,
    bottomItem,
    String((match && match.reason) || "").trim() || currentScene.heroDescription
  );

  return Object.assign({}, nextScene, {
    lookName: String((match && match.title) || "").trim() || getSceneFallbackLookName(currentScene)
  });
}

function isTransientRecommendationError(error) {
  const message = String((error && (error.message || error.errMsg)) || "").trim().toUpperCase();
  return (
    message.indexOf("TIMEOUT") >= 0 ||
    message.indexOf("HTTP_429") >= 0 ||
    message.indexOf("HTTP_500") >= 0 ||
    message.indexOf("HTTP_502") >= 0 ||
    message.indexOf("HTTP_503") >= 0 ||
    message.indexOf("HTTP_504") >= 0
  );
}

const {
  shouldShowHeroAiTips,
  buildHeroSlotScene,
  buildHeroSlotViewSafe,
  buildHeroSceneSlotView,
  buildHeroRecommendationViewStateSafe,
  buildHomeHeroDisplayStateSafe,
  buildManualSelectionFromRecord,
  buildLiveUnavailableAiRecordSafe,
  buildAiRecommendationRecordSafe,
  getTodayRecordDisplayStateSafe
} = createHomeRecommendationHelpers({
  homeScenes,
  HOME_LOOK_SOURCE_AI,
  HOME_LOOK_SOURCE_USER,
  HOME_RECOMMENDATION_STATUS_READY,
  HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
  HOME_NO_RECOMMENDATION_COPY,
  HOME_RECOMMENDATION_CHECKING_TEXT,
  buildWardrobeMap,
  hasManualSelectionChange,
  isHeroSlotHidden,
  isDressItem,
  getWardrobePreviewSource,
  buildWardrobeHeroDescription,
  buildWardrobeLookName,
  findLatestSceneRecord,
  buildSavedSceneFromRecord,
  normalizeItemIdList,
  buildAiHeroScene
});

function getWeatherIconText(condition) {
  const weather = String(condition || "").trim();

  if (!weather) {
    return "\u5929\u6c14";
  }

  if (weather === "\u5929\u6c14\u52a0\u8f7d\u4e2d") {
    return "\u52a0\u8f7d\u4e2d";
  }

  return weather;
}

function formatWeatherIconText(condition) {
  const text = getWeatherIconText(condition);
  if (!text || text === "\u5929\u6c14" || text === "\u52a0\u8f7d\u4e2d") {
    return text;
  }

  const segments = text.split("\u8f6c").map((item) => item.trim()).filter(Boolean);
  if (segments.length >= 2) {
    return `${segments[0]}\u8f6c\n${segments.slice(1).join("\u8f6c")}`;
  }

  return text;
}

function toWeatherSvgDataUri(svg) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const WEATHER_ICON_SVGS = {
  sunny: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><g fill="none" stroke="#C77A38" stroke-linecap="round" stroke-width="5"><path d="M48 9v10M48 77v10M9 48h10M77 48h10M20.4 20.4l7.1 7.1M68.5 68.5l7.1 7.1M75.6 20.4l-7.1 7.1M27.5 68.5l-7.1 7.1"/></g><circle cx="48" cy="48" r="22" fill="#F2B35E"/><circle cx="40" cy="40" r="8" fill="#FFD89B" opacity=".8"/></svg>'
  ),
  cloud: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="38" cy="47" r="20" fill="#D8D0C6"/><circle cx="56" cy="41" r="24" fill="#C8BEB4"/><circle cx="69" cy="54" r="17" fill="#D8D0C6"/><rect x="23" y="49" width="52" height="22" rx="11" fill="#D8D0C6"/><path d="M30 67h41" stroke="#FFF8F1" stroke-linecap="round" stroke-width="5" opacity=".72"/></svg>'
  ),
  rain: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="38" cy="37" r="17" fill="#B8C1C7"/><circle cx="56" cy="34" r="21" fill="#AAB4BC"/><circle cx="68" cy="47" r="15" fill="#B8C1C7"/><rect x="24" y="43" width="51" height="20" rx="10" fill="#B8C1C7"/><g fill="none" stroke="#6FA7BF" stroke-linecap="round" stroke-width="5"><path d="M34 70l-5 10M50 70l-5 10M66 70l-5 10"/></g></svg>'
  ),
  thunder: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="38" cy="37" r="17" fill="#9FA8AF"/><circle cx="56" cy="34" r="21" fill="#8F9AA3"/><circle cx="68" cy="47" r="15" fill="#9FA8AF"/><rect x="24" y="43" width="51" height="20" rx="10" fill="#9FA8AF"/><path d="M51 60L41 79h13l-5 13 18-24H54l7-8z" fill="#E0A63D"/></svg>'
  ),
  snow: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="38" cy="37" r="17" fill="#D4DBDF"/><circle cx="56" cy="34" r="21" fill="#C5D0D7"/><circle cx="68" cy="47" r="15" fill="#D4DBDF"/><rect x="24" y="43" width="51" height="20" rx="10" fill="#D4DBDF"/><g fill="#8FB6C9"><circle cx="34" cy="75" r="4"/><circle cx="50" cy="80" r="4"/><circle cx="66" cy="75" r="4"/></g></svg>'
  ),
  wind: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><g fill="none" stroke="#9A8B7F" stroke-linecap="round" stroke-width="6"><path d="M18 37h43c9 0 13-11 6-17-5-4-12-2-15 3"/><path d="M14 52h60"/><path d="M25 67h37c8 0 11 9 5 14-4 4-10 3-13-1"/></g></svg>'
  ),
  fog: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="38" cy="35" r="16" fill="#D8D0C6"/><circle cx="56" cy="33" r="20" fill="#C8BEB4"/><circle cx="68" cy="45" r="14" fill="#D8D0C6"/><rect x="24" y="42" width="51" height="18" rx="9" fill="#D8D0C6"/><g fill="none" stroke="#9F948C" stroke-linecap="round" stroke-width="5"><path d="M21 68h54M27 80h42"/></g></svg>'
  ),
  loading: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="48" cy="48" r="24" fill="none" stroke="#CDBDB2" stroke-width="7" opacity=".45"/><path d="M48 24a24 24 0 0 1 24 24" fill="none" stroke="#8F6F57" stroke-linecap="round" stroke-width="7"/><circle cx="48" cy="48" r="5" fill="#8F6F57"/></svg>'
  )
};

function getWeatherIconType(condition) {
  const weather = String(condition || "").replace(/\s/g, "");

  if (!weather || weather === "\u5929\u6c14") {
    return "cloud";
  }

  if (weather.indexOf("\u52a0\u8f7d") >= 0) {
    return "loading";
  }

  if (/\u96f7|\u7535/.test(weather)) {
    return "thunder";
  }

  if (/\u96ea|\u51b0\u96f9/.test(weather)) {
    return "snow";
  }

  if (/\u96e8|\u9635\u96e8|\u66b4\u96e8/.test(weather)) {
    return "rain";
  }

  if (/\u96fe|\u973e|\u6c99\u5c18/.test(weather)) {
    return "fog";
  }

  if (/\u98ce/.test(weather)) {
    return "wind";
  }

  if (/\u591a\u4e91|\u9634|\u4e91/.test(weather)) {
    return "cloud";
  }

  if (/\u6674/.test(weather)) {
    return "sunny";
  }

  return "cloud";
}

function getWeatherIconSvg(condition) {
  return WEATHER_ICON_SVGS[getWeatherIconType(condition)] || WEATHER_ICON_SVGS.cloud;
}

function formatWeatherTemperature(weatherData = {}) {
  const lowest = String(weatherData.lowest || "").trim();
  const highest = String(weatherData.highest || "").trim();
  const temperature = String(weatherData.temperature || "").trim();

  if (lowest && lowest !== "--" && highest && highest !== "--") {
    return `${lowest} ~ ${highest}`;
  }

  if (highest && highest !== "--") {
    return highest;
  }

  if (lowest && lowest !== "--") {
    return lowest;
  }

  return temperature || DEFAULT_WEATHER.temperature;
}

function pickTodayForecast(forecast) {
  const list = Array.isArray(forecast && forecast.list) ? forecast.list : [];
  if (!list.length) {
    return null;
  }

  const today = getTodayString();
  return list.find((item) => String(item.date || "").trim() === today) || list[0];
}

function normalizeForecastWeather(forecast) {
  const todayForecast = pickTodayForecast(forecast);
  if (!todayForecast) {
    return null;
  }

  return {
    city: todayForecast.city || forecast.city || DEFAULT_WEATHER.city,
    weather: todayForecast.weather || DEFAULT_WEATHER.weather,
    temperature: formatWeatherTemperature(todayForecast),
    lowest: todayForecast.lowest || "--",
    highest: todayForecast.highest || "--",
    tips: todayForecast.tips || forecast.tips || DEFAULT_WEATHER.tips
  };
}

function loadCachedHomeWeather() {
  try {
    const cache = wx.getStorageSync(HOME_WEATHER_STORAGE_KEY);
    const data = cache && cache.data;
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch (error) {
    return null;
  }
}

function saveCachedHomeWeather(weatherData) {
  if (!weatherData || typeof weatherData !== "object") {
    return;
  }

  try {
    wx.setStorageSync(HOME_WEATHER_STORAGE_KEY, {
      fetchedAt: Date.now(),
      data: weatherData
    });
  } catch (error) {}
}

function buildWeatherViewState(currentScene, weatherData, options = {}) {
  const scene = homeScenes.commute;
  const weather = weatherData || DEFAULT_WEATHER;
  const weatherLoading = !!options.weatherLoading;
  const weatherCondition =
    weatherLoading && !weatherData
      ? "\u5929\u6c14\u52a0\u8f7d\u4e2d"
      : weather.weather;
  const weatherTips = String(weather.tips || "").trim();

  return {
    weatherCity: weather.city || DEFAULT_WEATHER.city,
    weatherTemp: weather.temperature || DEFAULT_WEATHER.temperature,
    weatherCondition,
    weatherIcon: formatWeatherIconText(weatherCondition),
    weatherIconSvg: getWeatherIconSvg(weatherCondition),
    weatherTitle: scene.widgetTitle,
    weatherTips: weatherTips ? `${weatherTips} ${scene.widgetCopy}` : scene.widgetCopy,
    weatherLoading,
    weatherBadgeText: "\u4eca\u65e5\u63d0\u793a",
    moreTitleText: "\u5176\u4ed6\u7075\u611f",
    viewAllText: "\u67e5\u770b\u5168\u90e8"
  };
}

Page({
  data: {
    scenes: sceneOrder,
    selectedScene: HOME_FIXED_SCENE_ID,
    currentScene: homeScenes.commute,
    greetingName: DEFAULT_NICKNAME,
    heroRecommendationStatus: "idle",
    heroRecommendationReason: "",
    showHeroAiTips: false,
    heroLookSource: "",
    heroCopyText: homeScenes.commute.heroDescription,
    heroActionText: homeScenes.commute.cta,
    heroActionDisabled: false,
    heroSelectedLook: homeScenes.commute.lookName,
    showHeroTopSlot: false,
    heroTopSlot: buildHeroSlotViewSafe("top", null),
    heroBottomSlot: buildHeroSlotViewSafe("bottom", null),
    showHeroBottomSlot: false,
    showHeroCanvasHint: false,
    canEditHeroSlots: false,
    heroTopSlotStyle: buildHeroSlotStyle(),
    heroBottomSlotStyle: buildHeroSlotStyle(),
    heroTopSlotBadgeStyle: buildHeroBadgeStyle({}, false, HERO_TOP_BADGE_BASE_STYLE),
    heroBottomSlotBadgeStyle: buildHeroBadgeStyle({}, false, HERO_BOTTOM_BADGE_BASE_STYLE),
    heroTopSlotDeleteStyle: buildHeroBadgeStyle({}, false, HERO_TOP_DELETE_BASE_STYLE),
    heroBottomSlotDeleteStyle: buildHeroBadgeStyle({}, false, HERO_BOTTOM_DELETE_BASE_STYLE),
    heroExtraSlots: [],
    heroPanelTapSlot: "top",
    heroBaseTopItemId: "",
    heroBaseBottomItemId: "",
    showWardrobePicker: false,
    wardrobePickerMode: "slot",
    wardrobePickerSlot: "top",
    wardrobePickerCategory: WARDROBE_PICKER_ALL_CATEGORY,
    wardrobePickerCategories: [],
    wardrobePickerTitle: "\u9009\u62e9\u4e0a\u8863",
    wardrobePickerKeyword: "",
    wardrobePickerSelectedId: "",
    wardrobePickerBaseItemId: "",
    wardrobePickerItems: [],
    wardrobePickerPrimaryText: "\u4fdd\u5b58",
    wardrobePickerSecondaryText: "\u6e05\u7a7a",
    outfitSavePending: false,
    showOnboardingMask: false,
    onboardingStep: 0,
    onboardingTitle: "",
    onboardingText: "",
    ...getGreetingViewState(),
    ...buildWeatherViewState(homeScenes.commute, null)
  },

  onLoad() {
    showNativeShareMenu();
  },

  onShareAppMessage() {
    return getShareAppMessage("home");
  },

  onShareTimeline() {
    return getShareTimeline("home");
  },

  onShow() {
    require("../../utils/theme").applyThemeToPage(this);
    if (!this.weatherReady) {
      const cachedWeather = this.weatherData || loadCachedHomeWeather();
      if (cachedWeather) {
        this.weatherData = cachedWeather;
        this.weatherReady = true;
      }
    }

    this.syncPage();
    this.syncGreeting();
    this.syncTabBar();
    this.syncOnboarding();

    app
      .ensureReady()
      .then(() => {
        const state = app.getState();
        const openId = String((state && state.auth && state.auth.openId) || "").trim();
        const bootstrappedRecently =
          !!openId &&
          app.globalData.lastBootstrapOpenId === openId &&
          app.globalData.lastBootstrapHydratedAt &&
          Date.now() - app.globalData.lastBootstrapHydratedAt < HOME_RECORD_REFRESH_TTL_MS;
        if (bootstrappedRecently) {
          this._lastHomeRecordRefreshAt = app.globalData.lastBootstrapHydratedAt;
          this._lastHomeRecordRefreshOpenId = openId;
          return null;
        }
        return Promise.all([this.refreshHomeRecordCaches(), app.refreshWardrobeAiResults()]);
      })
      .then(() => this.syncPage())
      .then(() => this.syncOnboarding())
      .catch((error) => {
        console.warn("[home] background ready refresh failed", error);
      });

    this.loadWeather();
    this.loadTransferInspirations();
  },

  // 新手引导：首次进入（未登录 / 无真实衣橱）时展示 4 步引导浮层。
  syncOnboarding() {
    const state = app.getState();
    const authState = (state && state.auth) || {};
    const isNewUser = !authState.isLoggedIn;

    if (!isNewUser) {
      this.setData({ showOnboardingMask: false });
      return;
    }

    // 首次未登录进入：若引导从未开始，自动启动。
    if (!state.onboarding || state.onboarding.completedAt) {
      return;
    }
    if (!state.onboarding.active) {
      const nextOnboarding = startOnboarding(state);
      app.updateState({ onboarding: nextOnboarding }, { sync: true });
    }

    const show = shouldShowStep(app.getState(), "home");
    const step = (state.onboarding && state.onboarding.step) || 0;
    if (show) {
      this.setData({
        showOnboardingMask: true,
        onboardingStep: step,
        onboardingTitle: step === 0 ? "先选一个场景" : "看看今天穿什么",
        onboardingText:
          step === 0
            ? "在通勤、约会、运动里挑一个，AI 会按场景搭配你的衣橱。"
            : "回到首页，AI 已经按天气和衣橱为你生成专属搭配。"
      });
    } else {
      this.setData({ showOnboardingMask: false });
    }
  },

  async onOnboardingNext() {
    const state = app.getState();
    const result = advanceStep(state);
    await app.updateState({ onboarding: result.onboarding }, { sync: true });

    if (result.finished) {
      this.setData({ showOnboardingMask: false });
      return;
    }

    const target = result.config ? result.config.page : "home";
    const targetPath = {
      home: "/pages/home/index",
      profile: "/pages/profile/index",
      wardrobe: "/pages/wardrobe/index"
    }[target] || "/pages/home/index";

    if (targetPath !== "/pages/home/index") {
      this.setData({ showOnboardingMask: false });
      wx.switchTab({ url: targetPath });
    } else {
      this.syncOnboarding();
    }
  },

  async onOnboardingSkip() {
    const state = app.getState();
    const nextOnboarding = skipOnboarding(state);
    await app.updateState({ onboarding: nextOnboarding }, { sync: true });
    this.setData({ showOnboardingMask: false });
  },

  async refreshHomeRecordCaches() {
    const now = Date.now();
    const state = app.getState();
    const openId = String((state && state.auth && state.auth.openId) || "").trim();

    if (this._refreshHomeRecordPromise) {
      return this._refreshHomeRecordPromise;
    }
    if (
      this._lastHomeRecordRefreshOpenId === openId &&
      this._lastHomeRecordRefreshAt &&
      now - this._lastHomeRecordRefreshAt < HOME_RECORD_REFRESH_TTL_MS
    ) {
      return null;
    }

    this._refreshHomeRecordPromise = (async () => {
      if (!(app.globalData.cloudReady && openId)) {
        return null;
      }

      try {
        const [remoteAiRecords, remoteOutfitRecords] = await Promise.all([
          cloud.fetchAiRecommendationRecords(openId, {
            caller: "home.refreshHomeRecordCaches"
          }),
          cloud.fetchOutfitRecords(openId, {
            caller: "home.refreshHomeRecordCaches"
          })
        ]);

        const patch = {};
        if (Array.isArray(remoteAiRecords)) {
          patch.aiRecommendationRecords = upsertAiRecommendationRecords(
            state && state.aiRecommendationRecords,
            remoteAiRecords
          );
        }
        if (Array.isArray(remoteOutfitRecords)) {
          patch.outfitRecords = remoteOutfitRecords;
        }

        if (Object.keys(patch).length) {
          await app.updateState(patch, { sync: false });
        }
        this._lastHomeRecordRefreshAt = Date.now();
        this._lastHomeRecordRefreshOpenId = openId;
      } catch (error) {
        console.warn("[home] refresh record caches failed", error);
      }
      return null;
    })().finally(() => {
      this._refreshHomeRecordPromise = null;
    });

    return this._refreshHomeRecordPromise;
  },

  onHide() {
    this.clearScheduledHeroMeasurement();
    this.syncTabBarVisibility(false);
  },

  onUnload() {
    this.clearScheduledHeroMeasurement();
    this.syncTabBarVisibility(false);
  },

  syncTabBar() {
    this.syncTabBarVisibility(!!this.data.showWardrobePicker);
  },

  syncTabBarVisibility(hidden = false) {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar) {
      tabBar.setData({
        selected: "/pages/home/index",
        hidden: !!hidden
      });
    }
  },

  async loadTransferInspirations() {
    const now = Date.now();
    const state = app.getState();
    const authState = (state && state.auth) || {};
    const openId = String(authState.openId || "").trim();

    if (this._loadTransferInspirationsPromise) {
      return this._loadTransferInspirationsPromise;
    }
    if (
      this._lastTransferInspirationsOpenId === openId &&
      this._lastTransferInspirationsRefreshAt &&
      now - this._lastTransferInspirationsRefreshAt < HOME_TRANSFER_INSPIRATION_TTL_MS
    ) {
      return null;
    }

    if (!authState.isLoggedIn || !app.globalData.cloudReady) {
      this._homeTransferInspirations = [];
      this.syncPage();
      return;
    }

    this._loadTransferInspirationsPromise = cloud
      .fetchTransferPosts({
        tab: "discover",
        category: "all",
        limit: 40
      })
      .then((payload) => {
        this._homeTransferInspirations = Array.isArray(payload.posts) ? payload.posts : [];
        this._lastTransferInspirationsRefreshAt = Date.now();
        this._lastTransferInspirationsOpenId = openId;
        this.syncPage();
      })
      .catch((error) => {
        console.warn("[home] load transfer inspirations failed", error);
        this._homeTransferInspirations = [];
        this.syncPage();
      })
      .finally(() => {
        this._loadTransferInspirationsPromise = null;
      });

    return this._loadTransferInspirationsPromise;
  },

  syncPage() {
    const state = app.getState();
    const authState = (state && state.auth) || {};
    const selectedSceneId = this.data.selectedScene || HOME_FIXED_SCENE_ID;
    const today = getTodayString();
    const wardrobeItems = getUserWardrobeItems(state);
    const wardrobeMap = buildWardrobeMap(wardrobeItems);
    const effectiveWeatherData = this.weatherReady && this.weatherData ? this.weatherData : null;
    const weatherCompatibleItems = filterWeatherCompatibleWardrobeItems(wardrobeItems, effectiveWeatherData);
    const sceneSourceItems =
      weatherCompatibleItems.length || !effectiveWeatherData ? weatherCompatibleItems : wardrobeItems;
    let currentScene = buildCurrentSceneView(state, sceneSourceItems, selectedSceneId);
    const localManualSelectionPatch = sanitizeHomeManualSelectionByWardrobe(
      getHomeManualSelectionPatch(state, currentScene.id, today),
      wardrobeMap
    );
    const hasLocalManualSelection = hasManualSelectionChange(localManualSelectionPatch);
    const recordedDisplayState =
      hasLocalManualSelection
        ? null
        : getTodayRecordDisplayStateSafe(state, currentScene, wardrobeItems, today);
    const heroRecommendationState =
      recordedDisplayState ||
      this.getHeroRecommendationStateSafe(state, currentScene, wardrobeItems, weatherCompatibleItems, today);
    const manualSelectionSource =
      recordedDisplayState && recordedDisplayState.manualSelection
        ? hasLocalManualSelection
          ? mergeHomeManualSelection(recordedDisplayState.manualSelection, localManualSelectionPatch)
          : recordedDisplayState.manualSelection
        : getHomeManualSelection(state, currentScene.id, today);
    const manualSelection = sanitizeHomeManualSelectionByWardrobe(manualSelectionSource, wardrobeMap);

    if (heroRecommendationState.sceneOverride) {
      currentScene = heroRecommendationState.sceneOverride;
    }

    const heroDisplayState = buildHomeHeroDisplayStateSafe({
      scene: currentScene,
      wardrobeItems,
      recommendationStatus: heroRecommendationState.status,
      reason: heroRecommendationState.reason,
      manualSelection,
      hasLocalManualSelection,
      showSceneEffectSlots: !authState.isLoggedIn
    });
    const showHeroAiTips =
      typeof heroRecommendationState.showAiTips === "boolean"
        ? heroRecommendationState.showAiTips
        : shouldShowHeroAiTips(heroRecommendationState.status, manualSelection, heroDisplayState);
    const hasCompleteLook =
      !heroDisplayState.topSlot.empty &&
      (!heroDisplayState.showBottomSlot || !heroDisplayState.bottomSlot.empty);
    const hasManualSelection = hasManualSelectionChange(manualSelection);
    const recommendationLookSource = hasCompleteLook
      ? String(heroRecommendationState.lookSource || "").trim()
      : "";
    const heroLookSource =
      (hasManualSelection && hasCompleteLook
        ? HOME_LOOK_SOURCE_USER
        : recommendationLookSource) ||
      (hasCompleteLook ? (showHeroAiTips ? HOME_LOOK_SOURCE_AI : HOME_LOOK_SOURCE_USER) : "");
    const heroCanvasSource =
      hasLocalManualSelection
        ? "localManualSelection"
        : recordedDisplayState
          ? recordedDisplayState.displaySource || "recordRecord"
          : "runtimeState";
    currentScene = heroDisplayState.scene;
    const heroExtraSlots = manualSelection.extraItemIds
      .map((itemId, index) => buildHeroExtraSlotSafe(wardrobeMap[itemId], index))
      .filter(Boolean);
    currentScene = Object.assign({}, currentScene, {
      options: buildTransferInspirationOptions(this._homeTransferInspirations, state, currentScene.options)
    });

    logHeroCanvasSourceDebug(this, {
      source: heroCanvasSource,
      selectedSceneId,
      currentSceneId: currentScene.id,
      recommendationStatus: heroRecommendationState.status,
      lookSource: heroLookSource,
      sourceRecord: recordedDisplayState && recordedDisplayState.sourceRecord,
      topSlot: heroDisplayState.topSlot,
      bottomSlot: heroDisplayState.bottomSlot,
      heroExtraSlots
    });

    this.ensureHeroSlotRuntime();
    if (this._heroSlotLayoutSceneId && this._heroSlotLayoutSceneId !== currentScene.id) {
      this.resetHeroSlotOffsets();
    }
    if (!heroDisplayState.showTopSlot || heroDisplayState.topSlot.empty) {
      this.resetHeroSlotOffset("top");
    }
    if (!heroDisplayState.showBottomSlot || heroDisplayState.bottomSlot.empty) {
      this.resetHeroSlotOffset("bottom");
    }
    this.pruneHeroSlotRuntime(["top", "bottom"].concat(heroExtraSlots.map((item) => item.dragKey)));
    this._heroSlotLayoutSceneId = currentScene.id;

    const cachedScene = Object.assign({}, currentScene, {
      heroTop: cloud.getCachedProcessedImageUrl(currentScene.heroTop),
      heroBottom: cloud.getCachedProcessedImageUrl(currentScene.heroBottom),
      options: (Array.isArray(currentScene.options) ? currentScene.options : []).map((item) =>
        Object.assign({}, item, {
          image: cloud.getCachedProcessedImageUrl(item && item.image)
        })
      )
    });
    const renderedTopSlot = heroDisplayState.topSlot
      ? Object.assign({}, heroDisplayState.topSlot, {
          image: cloud.getCachedProcessedImageUrl(heroDisplayState.topSlot.image)
        })
      : heroDisplayState.topSlot;
    const renderedBottomSlot = heroDisplayState.bottomSlot
      ? Object.assign({}, heroDisplayState.bottomSlot, {
          image: cloud.getCachedProcessedImageUrl(heroDisplayState.bottomSlot.image)
        })
      : heroDisplayState.bottomSlot;
    const renderedExtraSlots = heroExtraSlots.map((item) =>
      Object.assign({}, item, {
        image: cloud.getCachedProcessedImageUrl(item.image),
        style: buildHeroSlotStyle(
          this.getHeroSlotOffset(item.dragKey),
          this._heroDraggingSlot === item.dragKey,
          item.baseStyle,
          this._heroActiveSlot === item.dragKey,
          this.getHeroSlotScale(item.dragKey)
        ),
        badgeStyle: buildHeroExtraBadgeStyle(
          item,
          this.getHeroSlotOffset(item.dragKey),
          this.getHeroSlotScale(item.dragKey),
          this._heroDraggingSlot === item.dragKey,
          this._heroActiveSlot === item.dragKey
        ),
        deleteStyle: buildHeroExtraDeleteStyle(
          item,
          this.getHeroSlotOffset(item.dragKey),
          this.getHeroSlotScale(item.dragKey),
          this._heroDraggingSlot === item.dragKey,
          this._heroActiveSlot === item.dragKey
        )
      })
    );

    this.setData({
      selectedScene: selectedSceneId,
      currentScene: cachedScene,
      greetingName: getDisplayNickname(state),
      heroSelectedLook: cachedScene.lookName,
      canEditHeroSlots: !!authState.isLoggedIn,
      showHeroAiTips,
      heroLookSource,
      ...(heroDisplayState.viewState || heroRecommendationState.viewState),
      showHeroTopSlot: heroDisplayState.showTopSlot,
      heroTopSlot: renderedTopSlot,
      heroBottomSlot: renderedBottomSlot,
      showHeroBottomSlot: heroDisplayState.showBottomSlot,
      heroTopSlotStyle: buildHeroSlotStyle(
        this.getHeroSlotOffset("top"),
        this._heroDraggingSlot === "top",
        "",
        this._heroActiveSlot === "top",
        this.getHeroSlotScale("top")
      ),
      heroBottomSlotStyle: buildHeroSlotStyle(
        this.getHeroSlotOffset("bottom"),
        this._heroDraggingSlot === "bottom",
        "",
        this._heroActiveSlot === "bottom",
        this.getHeroSlotScale("bottom")
      ),
      heroTopSlotBadgeStyle: buildHeroBadgeStyle(
        this.getHeroSlotOffset("top"),
        this._heroDraggingSlot === "top",
        HERO_TOP_BADGE_BASE_STYLE,
        this._heroActiveSlot === "top"
      ),
      heroBottomSlotBadgeStyle: buildHeroBadgeStyle(
        this.getHeroSlotOffset("bottom"),
        this._heroDraggingSlot === "bottom",
        HERO_BOTTOM_BADGE_BASE_STYLE,
        this._heroActiveSlot === "bottom"
      ),
      heroTopSlotDeleteStyle: buildHeroBadgeStyle(
        this.getHeroSlotOffset("top"),
        this._heroDraggingSlot === "top",
        HERO_TOP_DELETE_BASE_STYLE,
        this._heroActiveSlot === "top"
      ),
      heroBottomSlotDeleteStyle: buildHeroBadgeStyle(
        this.getHeroSlotOffset("bottom"),
        this._heroDraggingSlot === "bottom",
        HERO_BOTTOM_DELETE_BASE_STYLE,
        this._heroActiveSlot === "bottom"
      ),
      heroExtraSlots: renderedExtraSlots,
      showHeroCanvasHint:
        !!authState.isLoggedIn &&
        !heroDisplayState.showTopSlot &&
        heroRecommendationState.status !== "checking",
      heroPanelTapSlot: heroDisplayState.panelTapSlot,
      heroBaseTopItemId: heroDisplayState.baseTopItemId,
      heroBaseBottomItemId: heroDisplayState.baseBottomItemId,
      ...buildWeatherViewState(cachedScene, effectiveWeatherData, {
        weatherLoading: !!this.data.weatherLoading
      })
    });

    this.scheduleMeasureHeroSlots();
    this.hydrateSceneImages(cachedScene, renderedTopSlot, renderedBottomSlot, renderedExtraSlots);
    if (this.weatherReady && effectiveWeatherData) {
      this.ensureHomeAiRecommendationSafe(
        state,
        wardrobeItems,
        weatherCompatibleItems,
        today,
        selectedSceneId
      );
    }
  },

  ensureHeroSlotRuntime() {
    if (!this._heroSlotOffsets) {
      this._heroSlotOffsets = {
        top: { x: 0, y: 0 },
        bottom: { x: 0, y: 0 }
      };
    }
    if (!this._heroSlotScales) {
      this._heroSlotScales = {
        top: 1,
        bottom: 1
      };
    }
    if (!this._heroSlotMetrics) {
      this._heroSlotMetrics = {};
    }
  },

  getHeroSlotOffset(slot) {
    this.ensureHeroSlotRuntime();
    const normalizedSlot = String(slot || "top").trim() || "top";
    const currentOffset = this._heroSlotOffsets[normalizedSlot] || {};
    return {
      x: Number.isFinite(currentOffset.x) ? currentOffset.x : 0,
      y: Number.isFinite(currentOffset.y) ? currentOffset.y : 0
    };
  },

  getHeroSlotScale(slot) {
    this.ensureHeroSlotRuntime();
    const normalizedSlot = String(slot || "top").trim() || "top";
    const currentScale = Number(this._heroSlotScales[normalizedSlot] || 1);
    return clampNumber(currentScale || 1, HERO_EXTRA_MIN_SCALE, HERO_EXTRA_MAX_SCALE);
  },

  resetHeroSlotOffset(slot) {
    this.ensureHeroSlotRuntime();
    const normalizedSlot = String(slot || "top").trim() || "top";
    this._heroSlotOffsets[normalizedSlot] = { x: 0, y: 0 };
  },

  resetHeroSlotScale(slot) {
    this.ensureHeroSlotRuntime();
    const normalizedSlot = String(slot || "top").trim() || "top";
    this._heroSlotScales[normalizedSlot] = 1;
  },

  resetHeroSlotOffsets() {
    this.resetHeroSlotOffset("top");
    this.resetHeroSlotOffset("bottom");
    this.resetHeroSlotScale("top");
    this.resetHeroSlotScale("bottom");
    (Array.isArray(this.data.heroExtraSlots) ? this.data.heroExtraSlots : []).forEach((item) =>
      {
        this.resetHeroSlotOffset(item.dragKey);
        this.resetHeroSlotScale(item.dragKey);
      }
    );
  },

  pruneHeroSlotRuntime(validKeys) {
    this.ensureHeroSlotRuntime();
    const allowedKeys = (Array.isArray(validKeys) ? validKeys : []).reduce((result, item) => {
      const key = String(item || "").trim();
      if (key) {
        result[key] = true;
      }
      return result;
    }, {});

    Object.keys(this._heroSlotOffsets).forEach((key) => {
      if (!allowedKeys[key]) {
        delete this._heroSlotOffsets[key];
      }
    });
    Object.keys(this._heroSlotScales).forEach((key) => {
      if (!allowedKeys[key]) {
        delete this._heroSlotScales[key];
      }
    });
    Object.keys(this._heroSlotMetrics).forEach((key) => {
      if (!allowedKeys[key]) {
        delete this._heroSlotMetrics[key];
      }
    });
  },

  syncHeroSlotStyles(targetSlot = "") {
    if (targetSlot === "top") {
      const offset = this.getHeroSlotOffset("top");
      const dragging = this._heroDraggingSlot === "top";
      const active = this._heroActiveSlot === "top";
      this.setData({
        heroTopSlotStyle: buildHeroSlotStyle(offset, dragging, "", active, this.getHeroSlotScale("top")),
        heroTopSlotBadgeStyle: buildHeroBadgeStyle(offset, dragging, HERO_TOP_BADGE_BASE_STYLE, active),
        heroTopSlotDeleteStyle: buildHeroBadgeStyle(offset, dragging, HERO_TOP_DELETE_BASE_STYLE, active)
      });
      return;
    }

    if (targetSlot === "bottom") {
      const offset = this.getHeroSlotOffset("bottom");
      const dragging = this._heroDraggingSlot === "bottom";
      const active = this._heroActiveSlot === "bottom";
      this.setData({
        heroBottomSlotStyle: buildHeroSlotStyle(offset, dragging, "", active, this.getHeroSlotScale("bottom")),
        heroBottomSlotBadgeStyle: buildHeroBadgeStyle(offset, dragging, HERO_BOTTOM_BADGE_BASE_STYLE, active),
        heroBottomSlotDeleteStyle: buildHeroBadgeStyle(offset, dragging, HERO_BOTTOM_DELETE_BASE_STYLE, active)
      });
      return;
    }

    if (targetSlot) {
      const extraSlots = Array.isArray(this.data.heroExtraSlots) ? this.data.heroExtraSlots : [];
      const index = extraSlots.findIndex((item) => item && item.dragKey === targetSlot);
      if (index >= 0) {
        const item = extraSlots[index];
        const offset = this.getHeroSlotOffset(targetSlot);
        const scale = this.getHeroSlotScale(targetSlot);
        const dragging = this._heroDraggingSlot === targetSlot;
        const active = this._heroActiveSlot === targetSlot;
        this.setData({
          [`heroExtraSlots[${index}].style`]: buildHeroSlotStyle(offset, dragging, item.baseStyle, active, scale),
          [`heroExtraSlots[${index}].badgeStyle`]: buildHeroExtraBadgeStyle(item, offset, scale, dragging, active),
          [`heroExtraSlots[${index}].deleteStyle`]: buildHeroExtraDeleteStyle(item, offset, scale, dragging, active)
        });
        return;
      }
    }

    this.setData({
      heroTopSlotStyle: buildHeroSlotStyle(
        this.getHeroSlotOffset("top"),
        this._heroDraggingSlot === "top",
        "",
        this._heroActiveSlot === "top",
        this.getHeroSlotScale("top")
      ),
      heroBottomSlotStyle: buildHeroSlotStyle(
        this.getHeroSlotOffset("bottom"),
        this._heroDraggingSlot === "bottom",
        "",
        this._heroActiveSlot === "bottom",
        this.getHeroSlotScale("bottom")
      ),
      heroTopSlotBadgeStyle: buildHeroBadgeStyle(
        this.getHeroSlotOffset("top"),
        this._heroDraggingSlot === "top",
        HERO_TOP_BADGE_BASE_STYLE,
        this._heroActiveSlot === "top"
      ),
      heroBottomSlotBadgeStyle: buildHeroBadgeStyle(
        this.getHeroSlotOffset("bottom"),
        this._heroDraggingSlot === "bottom",
        HERO_BOTTOM_BADGE_BASE_STYLE,
        this._heroActiveSlot === "bottom"
      ),
      heroTopSlotDeleteStyle: buildHeroBadgeStyle(
        this.getHeroSlotOffset("top"),
        this._heroDraggingSlot === "top",
        HERO_TOP_DELETE_BASE_STYLE,
        this._heroActiveSlot === "top"
      ),
      heroBottomSlotDeleteStyle: buildHeroBadgeStyle(
        this.getHeroSlotOffset("bottom"),
        this._heroDraggingSlot === "bottom",
        HERO_BOTTOM_DELETE_BASE_STYLE,
        this._heroActiveSlot === "bottom"
      ),
      heroExtraSlots: (Array.isArray(this.data.heroExtraSlots) ? this.data.heroExtraSlots : []).map((item) =>
        Object.assign({}, item, {
          style: buildHeroSlotStyle(
            this.getHeroSlotOffset(item.dragKey),
            this._heroDraggingSlot === item.dragKey,
            item.baseStyle,
            this._heroActiveSlot === item.dragKey,
            this.getHeroSlotScale(item.dragKey)
          ),
          badgeStyle: buildHeroExtraBadgeStyle(
            item,
            this.getHeroSlotOffset(item.dragKey),
            this.getHeroSlotScale(item.dragKey),
            this._heroDraggingSlot === item.dragKey,
            this._heroActiveSlot === item.dragKey
          ),
          deleteStyle: buildHeroExtraDeleteStyle(
            item,
            this.getHeroSlotOffset(item.dragKey),
            this.getHeroSlotScale(item.dragKey),
            this._heroDraggingSlot === item.dragKey,
            this._heroActiveSlot === item.dragKey
          )
        })
      )
    });
  },

  scheduleHeroSlotStyleSync(targetSlot) {
    const now = Date.now();
    const lastSync = this._lastHeroStyleSyncAt || 0;
    this._pendingHeroStyleSlot = targetSlot;

    if (now - lastSync >= 16) {
      if (this._heroStyleSyncTimer) {
        clearTimeout(this._heroStyleSyncTimer);
        this._heroStyleSyncTimer = null;
      }
      this._lastHeroStyleSyncAt = now;
      this.syncHeroSlotStyles(targetSlot);
      return;
    }

    if (!this._heroStyleSyncTimer) {
      this._heroStyleSyncTimer = setTimeout(() => {
        this._heroStyleSyncTimer = null;
        this._lastHeroStyleSyncAt = Date.now();
        this.syncHeroSlotStyles(this._pendingHeroStyleSlot || "");
      }, 16 - (now - lastSync));
    }
  },

  scheduleMeasureHeroSlots() {
    if (this._measureHeroSlotsTimer) {
      clearTimeout(this._measureHeroSlotsTimer);
    }

    this._measureHeroSlotsTimer = setTimeout(() => {
      this._measureHeroSlotsTimer = null;
      this.measureHeroSlots();
    }, 100);
  },

  clearScheduledHeroMeasurement() {
    if (!this._measureHeroSlotsTimer) {
      return;
    }

    clearTimeout(this._measureHeroSlotsTimer);
    this._measureHeroSlotsTimer = null;
  },

  measureHeroSlots() {
    wx.nextTick(() => {
      const query = this.createSelectorQuery();
      query.select(".hero-visual").boundingClientRect();
      query.select("#hero-slot-top").boundingClientRect();
      query.select("#hero-slot-bottom").boundingClientRect();
      query.selectAll(".hero-extra-slot").boundingClientRect();
      query.exec((rects) => {
        const containerRect = rects && rects[0];
        const topRect = rects && rects[1];
        const bottomRect = rects && rects[2];
        const extraRects = (rects && rects[3]) || [];
        if (!containerRect) {
          return;
        }

        this.ensureHeroSlotRuntime();
        this._heroSlotMetrics = {
          top: buildHeroSlotMetric(containerRect, topRect, this.getHeroSlotOffset("top")),
          bottom: buildHeroSlotMetric(containerRect, bottomRect, this.getHeroSlotOffset("bottom"))
        };
        (Array.isArray(this.data.heroExtraSlots) ? this.data.heroExtraSlots : []).forEach((item, index) => {
          this._heroSlotMetrics[item.dragKey] = buildHeroSlotMetric(
            containerRect,
            extraRects[index],
            this.getHeroSlotOffset(item.dragKey)
          );
        });

        const changed = Object.keys(this._heroSlotMetrics).reduce((result, key) => {
          const metric = this._heroSlotMetrics[key];
          const currentOffset = this.getHeroSlotOffset(key);
          const nextOffset = metric
            ? {
                x: clampNumber(currentOffset.x, metric.minX, metric.maxX),
                y: clampNumber(currentOffset.y, metric.minY, metric.maxY)
              }
            : currentOffset;

          if (nextOffset.x !== currentOffset.x || nextOffset.y !== currentOffset.y) {
            this._heroSlotOffsets[key] = nextOffset;
            return true;
          }
          return result;
        }, false);

        if (changed) {
          this.syncHeroSlotStyles();
        }
      });
    });
  },

  syncGreeting() {
    this.setData(getGreetingViewState());
  },

  async persistHomeAiRecommendationResult(state, records, metaPatch, matches) {
    await app.updateState((currentState) => {
      const nextState = currentState || state || {};
      return {
        homeRecommendationMatches: Array.isArray(matches) ? matches : [],
        homeRecommendationMeta: Object.assign({}, (nextState && nextState.homeRecommendationMeta) || {}, metaPatch),
        aiRecommendationRecords: upsertAiRecommendationRecords(nextState.aiRecommendationRecords, records)
      };
    });
  },

  async persistUnavailableHomeAiRecommendationIfNeeded(
    state,
    today,
    currentSceneId,
    recommendationKey,
    reason,
    metaPatch = {}
  ) {
    const existingAiRecord = findLatestSceneRecord(
      state && state.aiRecommendationRecords,
      today,
      currentSceneId,
      "generatedAt"
    );

    if (
      existingAiRecord &&
      String((existingAiRecord && existingAiRecord.recommendationKey) || "").trim() === recommendationKey &&
      String((existingAiRecord && existingAiRecord.status) || "").trim() === HOME_RECOMMENDATION_STATUS_UNAVAILABLE
    ) {
      return false;
    }

    const currentState = state || app.getState();
    const userProfile = (currentState && currentState.userProfile) || {};
    const preferences = (currentState && currentState.preferences) || {};
    const weatherData = this.weatherData || {};

    await this.persistHomeAiRecommendationResult(
      currentState,
      sceneOrder.map((scene) =>
        buildLiveUnavailableAiRecordSafe(reason, today, scene, weatherData, recommendationKey)
      ),
      Object.assign(
        {
          status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
          error: "",
          generatedAt: new Date().toISOString(),
          weather: weatherData.weather || "",
          temperature: weatherData.temperature || "",
          city: weatherData.city || "",
          scene: currentSceneId,
          stylePref: preferences.style || userProfile.styleTag || "",
          homeRecommendationKey: recommendationKey
        },
        metaPatch
      ),
      []
    );

    return true;
  },

  hydrateSceneImages(scene, topSlotArg, bottomSlotArg, extraSlotsArg) {
    const currentScene = scene || this.data.currentScene;
    if (!currentScene) {
      return;
    }

    const topSlot = topSlotArg || this.data.heroTopSlot || {};
    const bottomSlot = bottomSlotArg || this.data.heroBottomSlot || {};
    const extraSlots = Array.isArray(extraSlotsArg) ? extraSlotsArg : (this.data.heroExtraSlots || []);

    const fileIDs = []
      .concat(
        currentScene.heroTop || "",
        currentScene.heroBottom || "",
        topSlot.image || "",
        bottomSlot.image || ""
      )
      .concat(
        extraSlots.map((item) => String((item && item.image) || "").trim())
      )
      .concat(
        (Array.isArray(currentScene.options) ? currentScene.options : []).map((item) =>
          String((item && item.image) || "").trim()
        )
      )
      .filter((item) => item.indexOf("cloud://") === 0);

    if (!fileIDs.length) {
      return;
    }

    const requestId = `${currentScene.id}-${fileIDs.join("|")}`;
    this._sceneImageRequestId = requestId;

    cloud
      .getProcessedImageUrls(fileIDs)
      .then((previewMap) => {
        if (this._sceneImageRequestId !== requestId) {
          return;
        }

        const latestScene = this.data.currentScene || currentScene;
        const latestTopSlot = this.data.heroTopSlot || topSlot;
        const latestBottomSlot = this.data.heroBottomSlot || bottomSlot;
        const latestExtraSlots = Array.isArray(this.data.heroExtraSlots) ? this.data.heroExtraSlots : extraSlots;

        const patch = {
          currentScene: Object.assign({}, latestScene, {
            heroTop: previewMap[latestScene.heroTop] || latestScene.heroTop,
            heroBottom: previewMap[latestScene.heroBottom] || latestScene.heroBottom,
            options: (Array.isArray(latestScene.options) ? latestScene.options : []).map((item) =>
              Object.assign({}, item, {
                image: previewMap[item.image] || item.image
              })
            )
          })
        };

        if (latestTopSlot && latestTopSlot.image && previewMap[latestTopSlot.image]) {
          patch.heroTopSlot = Object.assign({}, latestTopSlot, {
            image: previewMap[latestTopSlot.image]
          });
        }
        if (latestBottomSlot && latestBottomSlot.image && previewMap[latestBottomSlot.image]) {
          patch.heroBottomSlot = Object.assign({}, latestBottomSlot, {
            image: previewMap[latestBottomSlot.image]
          });
        }
        if (latestExtraSlots.some((item) => item && item.image && previewMap[item.image])) {
          patch.heroExtraSlots = latestExtraSlots.map((item) =>
            item && item.image && previewMap[item.image]
              ? Object.assign({}, item, { image: previewMap[item.image] })
              : item
          );
        }

        this.setData(patch);
      })
      .catch(() => {});
  },

  async loadWeather() {
    if (this.weatherLoadingPromise) {
      return this.weatherLoadingPromise;
    }

    const cachedWeather = this.weatherData || loadCachedHomeWeather();
    if (cachedWeather && !this.weatherReady) {
      this.weatherData = cachedWeather;
      this.weatherReady = true;
      this.syncPage();
    }

    if (!app.globalData.cloudReady) {
      return this.weatherLoadingPromise;
    }

    if (!this.weatherData) {
      this.setData(
        buildWeatherViewState(this.data.currentScene, this.weatherData, {
          weatherLoading: true
        })
      );
    }

    this.weatherLoadingPromise = cloud
      .fetchAutoWeatherForecast()
      .then((forecast) => normalizeForecastWeather(forecast))
      .catch((forecastError) => {
        console.warn("[home] fetch weather forecast failed", forecastError);
        return cloud.fetchAutoCurrentWeather();
      })
      .then((weatherData) => {
        this.weatherData = weatherData;
        this.weatherReady = !!weatherData;
        if (weatherData) {
          saveCachedHomeWeather(weatherData);
        }
        this.syncPage();
      })
      .catch((error) => {
        console.warn("[home] fetch weather failed", error);
        this.weatherReady = !!this.weatherData;
        this.setData(
          buildWeatherViewState(this.data.currentScene, this.weatherData, {
            weatherLoading: false
          })
        );
      })
      .finally(() => {
        this.weatherLoadingPromise = null;
      });

    return this.weatherLoadingPromise;
  },

async onSceneTap(event) {
    const scene = String(event.currentTarget.dataset.scene || "").trim();
    if (!scene || !homeScenes[scene]) {
      return;
    }

    this.setData(
      {
        selectedScene: scene
      },
      () => {
        this.syncPage();
        this.loadTransferInspirations();
      }
    );
  },

  getHeroRecommendationStateSafe(state, currentScene, wardrobeItems, weatherCompatibleItems, today) {
    const authState = (state && state.auth) || {};
    const userProfile = (state && state.userProfile) || {};

    if (!authState.isLoggedIn) {
      return {
        status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
        reason: HOME_LOGIN_RECOMMENDATION_TEXT,
        viewState: buildHeroRecommendationViewStateSafe(currentScene, {
          status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
          reason: HOME_LOGIN_RECOMMENDATION_TEXT,
          actionText: currentScene.cta,
          actionDisabled: false,
          copyText: currentScene.heroDescription
        }),
        sceneOverride: null,
        showAiTips: true,
        lookSource: ""
      };
    }

    if (!wardrobeItems.length) {
      return {
        status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
        reason: "\u6682\u65e0\u63a8\u8350",
        viewState: buildHeroRecommendationViewStateSafe(currentScene, {
          status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
          reason: "\u6682\u65e0\u63a8\u8350",
          copyText: HOME_NO_RECOMMENDATION_COPY
        }),
        sceneOverride: null,
        showAiTips: true,
        lookSource: HOME_LOOK_SOURCE_AI
      };
    }

    if (!this.weatherReady || !this.weatherData) {
      return {
        status: "checking",
        reason: HOME_RECOMMENDATION_CHECKING_TEXT,
        viewState: buildHeroRecommendationViewStateSafe(currentScene, {
          status: "checking",
          reason: HOME_RECOMMENDATION_CHECKING_TEXT
        }),
        sceneOverride: null,
        showAiTips: false,
        lookSource: ""
      };
    }

    if (!String(userProfile.height || "").trim() || !String(userProfile.weight || "").trim()) {
      return {
        status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
        reason: "\u6682\u65e0\u63a8\u8350",
        viewState: buildHeroRecommendationViewStateSafe(currentScene, {
          status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
          reason: "\u6682\u65e0\u63a8\u8350",
          copyText: HOME_PROFILE_REQUIRED_TEXT
        }),
        sceneOverride: null,
        showAiTips: true,
        lookSource: HOME_LOOK_SOURCE_AI
      };
    }

    const recommendationKey = today;
    if (this._homeRecommendationPendingKey === recommendationKey) {
      return {
        status: "checking",
        reason: HOME_RECOMMENDATION_CHECKING_TEXT,
        viewState: buildHeroRecommendationViewStateSafe(currentScene, {
          status: "checking",
          reason: HOME_RECOMMENDATION_CHECKING_TEXT
        }),
        sceneOverride: null,
        showAiTips: false,
        lookSource: ""
      };
    }

    const unavailableCache = this._homeRecommendationUnavailableCache || {};
    if (unavailableCache[recommendationKey]) {
      return {
        status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
        reason: "\u6682\u65e0\u63a8\u8350",
        viewState: buildHeroRecommendationViewStateSafe(currentScene, {
          status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
          reason: "\u6682\u65e0\u63a8\u8350",
          copyText: HOME_NO_RECOMMENDATION_COPY
        }),
        sceneOverride: null,
        showAiTips: true,
        lookSource: HOME_LOOK_SOURCE_AI
      };
    }

    const retryAtCache = this._homeRecommendationRetryAtCache || {};
    if (Number(retryAtCache[recommendationKey] || 0) > Date.now()) {
      return {
        status: "checking",
        reason: HOME_RECOMMENDATION_CHECKING_TEXT,
        viewState: buildHeroRecommendationViewStateSafe(currentScene, {
          status: "checking",
          reason: HOME_RECOMMENDATION_CHECKING_TEXT
        }),
        sceneOverride: null,
        showAiTips: false,
        lookSource: ""
      };
    }

    return {
      status: "checking",
      reason: HOME_RECOMMENDATION_CHECKING_TEXT,
      viewState: buildHeroRecommendationViewStateSafe(currentScene, {
        status: "checking",
        reason: HOME_RECOMMENDATION_CHECKING_TEXT
      }),
      sceneOverride: null,
      showAiTips: false,
      lookSource: ""
    };
  },

  async ensureHomeAiRecommendationSafe(
    state,
    wardrobeItems,
    weatherCompatibleItems,
    today,
    selectedSceneId = HOME_FIXED_SCENE_ID
  ) {
    const authState = (state && state.auth) || {};
    const userProfile = (state && state.userProfile) || {};
    const preferences = (state && state.preferences) || {};
    const compatibleItems = Array.isArray(weatherCompatibleItems) ? weatherCompatibleItems : [];
    const recommendationItems = getHomeRecommendationCandidateItems(wardrobeItems, compatibleItems);
    const currentSceneId = String(selectedSceneId || HOME_FIXED_SCENE_ID).trim() || HOME_FIXED_SCENE_ID;

    if (!authState.isLoggedIn || !this.weatherReady || !this.weatherData) {
      return;
    }

    const recommendationKey = today;
    const rememberUnavailableReason = (reason) => {
      const nextReason = String(reason || HOME_NO_RECOMMENDATION_COPY).trim() || HOME_NO_RECOMMENDATION_COPY;
      if (!this._homeRecommendationUnavailableCache) {
        this._homeRecommendationUnavailableCache = {};
      }
      this._homeRecommendationUnavailableCache[recommendationKey] = nextReason;
      return nextReason;
    };
    const existingAiRecord = findLatestSceneRecord(
      state && state.aiRecommendationRecords,
      today,
      currentSceneId,
      "generatedAt"
    );
    const wardrobeMap = buildWardrobeMap(wardrobeItems);
    const unavailableCache = this._homeRecommendationUnavailableCache || {};

    if (
      existingAiRecord &&
      String((existingAiRecord && existingAiRecord.recommendationKey) || "").trim() === recommendationKey &&
      (
        (
          compatibleItems.length > 0 &&
          String((existingAiRecord && existingAiRecord.status) || "").trim() ===
            HOME_RECOMMENDATION_STATUS_UNAVAILABLE
        ) ||
        isHomeReadyRecordAvailable(existingAiRecord, wardrobeMap)
      )
    ) {
      return;
    }

    if (this._homeRecommendationPendingKey === recommendationKey || unavailableCache[recommendationKey]) {
      return;
    }

    const retryAtCache = this._homeRecommendationRetryAtCache || {};
    if (Number(retryAtCache[recommendationKey] || 0) > Date.now()) {
      return;
    }

    if (!String(userProfile.height || "").trim() || !String(userProfile.weight || "").trim()) {
      const unavailableReason = rememberUnavailableReason(HOME_PROFILE_REQUIRED_TEXT);
      await this.persistUnavailableHomeAiRecommendationIfNeeded(
        state,
        today,
        currentSceneId,
        recommendationKey,
        unavailableReason
      );
      return;
    }

    if (!recommendationItems.length) {
      const unavailableReason = rememberUnavailableReason(HOME_NO_RECOMMENDATION_COPY);
      await this.persistUnavailableHomeAiRecommendationIfNeeded(
        state,
        today,
        currentSceneId,
        recommendationKey,
        unavailableReason
      );
      return;
    }

    this._homeRecommendationPendingKey = recommendationKey;

    try {
      const aiMatchClothes = buildAiMatchClothesPayload(recommendationItems);
      if (!aiMatchClothes.length) {
        const unavailableReason = rememberUnavailableReason(HOME_NO_RECOMMENDATION_COPY);
        await this.persistUnavailableHomeAiRecommendationIfNeeded(
          state,
          today,
          currentSceneId,
          recommendationKey,
          unavailableReason
        );
        this.syncPage();
        return;
      }

      const weatherCheckResult = await cloud.checkWeatherRecommendation({
        clothes: aiMatchClothes,
        weather: this.weatherData.weather || "晴",
        temperature: this.weatherData.temperature || "",
        lowest: this.weatherData.lowest || "",
        highest: this.weatherData.highest || ""
      });

      if (!weatherCheckResult || weatherCheckResult.hasRecommendation !== true) {
        const unavailableReason = rememberUnavailableReason(
          String((weatherCheckResult && weatherCheckResult.reason) || "").trim() ||
            HOME_NO_RECOMMENDATION_COPY
        );
        await this.persistUnavailableHomeAiRecommendationIfNeeded(
          state,
          today,
          currentSceneId,
          recommendationKey,
          unavailableReason
        );
        this.syncPage();
        return;
      }

      const generatedAt = new Date().toISOString();
      const result = await cloud.matchWardrobeOutfits({
        clothes: aiMatchClothes,
        temp: getWeatherReferenceTemp(this.weatherData),
        higher: toNumber(userProfile.height),
        weight: toNumber(userProfile.weight),
        weather: this.weatherData.weather || "\u6674",
        apparentTemperature: this.weatherData.apparentTemperature || this.weatherData.temperature || "",
        airQuality: this.weatherData.airQuality || "",
        dressingIndex: this.weatherData.dressingIndex || "",
        tempSensitivity: preferences.temperature || "",
        gender: userProfile.gender || "female",
        scene: (SCENE_RECOMMENDATION_MAP[currentSceneId] || {}).label || "\u901a\u52e4",
        stylePref: preferences.style || userProfile.styleTag || "\u7b80\u7ea6"
      });

      await this.persistHomeAiRecommendationResult(
        state,
        sceneOrder.map((scene) =>
          buildAiRecommendationRecordSafe(
            scene,
            result.matches[getSceneMatchIndex(scene.id)],
            recommendationItems,
            today,
            this.weatherData,
            recommendationKey,
            generatedAt
          )
        ),
        {
          status: "done",
          error: "",
          generatedAt,
          weather: this.weatherData.weather || "",
          temperature: this.weatherData.temperature || "",
          city: this.weatherData.city || "",
          scene: currentSceneId,
          stylePref: preferences.style || userProfile.styleTag || "",
          homeRecommendationKey: recommendationKey
        },
        result.matches
      );

      if (this._homeRecommendationUnavailableCache) {
        delete this._homeRecommendationUnavailableCache[recommendationKey];
      }
      if (this._homeRecommendationRetryAtCache) {
        delete this._homeRecommendationRetryAtCache[recommendationKey];
      }

      this.syncPage();
    } catch (error) {
      if (isTransientRecommendationError(error)) {
        if (!this._homeRecommendationRetryAtCache) {
          this._homeRecommendationRetryAtCache = {};
        }
        this._homeRecommendationRetryAtCache[recommendationKey] =
          Date.now() + HOME_RECOMMENDATION_RETRY_COOLDOWN_MS;
        this.syncPage();
        return;
      }

      console.warn("[home] generate recommendation failed", error);

      if (!this._homeRecommendationUnavailableCache) {
        this._homeRecommendationUnavailableCache = {};
      }
      this._homeRecommendationUnavailableCache[recommendationKey] =
        error.message || HOME_NO_RECOMMENDATION_COPY;

      await this.persistUnavailableHomeAiRecommendationIfNeeded(
        state,
        today,
        currentSceneId,
        recommendationKey,
        HOME_NO_RECOMMENDATION_COPY,
        {
          error: error.message || "",
        }
      );
      this.syncPage();
    } finally {
      if (this._homeRecommendationPendingKey === recommendationKey) {
        this._homeRecommendationPendingKey = "";
      }
    }
  },

  async openWardrobePickerForSlot(slot, options = {}) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    if (this.data.heroRecommendationStatus === "checking") {
      return;
    }

    const normalizedSlot = slot === "bottom" ? "bottom" : "top";
    this._heroActiveSlot = normalizedSlot;
    const currentItemId =
      normalizedSlot === "top" ? this.data.heroTopSlot.itemId : this.data.heroBottomSlot.itemId;
    const pickerItems = buildHomeWardrobePickerItemsSafe(
      getUserWardrobeItems(app.getState()),
      normalizedSlot,
      currentItemId,
      ""
    );
    const emptyPickerToastTitle =
      normalizedSlot === "top"
        ? "\u8863\u6a71\u91cc\u8fd8\u6ca1\u6709\u53ef\u9009\u4e0a\u8863"
        : "\u8863\u6a71\u91cc\u8fd8\u6ca1\u6709\u53ef\u9009\u4e0b\u88c5";
    const slotPickerTitle =
      normalizedSlot === "top" ? "\u9009\u62e9\u4e0a\u8863" : "\u9009\u62e9\u4e0b\u88c5";

    if (!pickerItems.length) {
      wx.showToast({
        title: emptyPickerToastTitle,
        icon: "none"
      });
      return;
    }

    this._pendingHeroPickerNextSlot = options.nextSlot || "";
    this.setData({
      showWardrobePicker: true,
      wardrobePickerMode: "slot",
      wardrobePickerSlot: normalizedSlot,
      wardrobePickerCategory: WARDROBE_PICKER_ALL_CATEGORY,
      wardrobePickerCategories: [],
      wardrobePickerTitle: slotPickerTitle,
      wardrobePickerKeyword: "",
      wardrobePickerSelectedId: currentItemId,
      wardrobePickerBaseItemId:
        normalizedSlot === "top" ? this.data.heroBaseTopItemId : this.data.heroBaseBottomItemId,
      wardrobePickerItems: pickerItems,
      wardrobePickerPrimaryText: "\u4fdd\u5b58",
      wardrobePickerSecondaryText: "\u6e05\u7a7a"
    });
    this.syncHeroSlotStyles();
    this.syncTabBarVisibility(true);
    return;

    if (!pickerItems.length) {
      wx.showToast({
        title: normalizedSlot === "top" ? "衣橱里还没有可选上衣" : "衣橱里还没有可选下装",
        icon: "none"
      });
      return;
    }

    this._pendingHeroPickerNextSlot = options.nextSlot || "";
    this.setData({
      showWardrobePicker: true,
      wardrobePickerMode: "slot",
      wardrobePickerSlot: normalizedSlot,
      wardrobePickerCategory: WARDROBE_PICKER_ALL_CATEGORY,
      wardrobePickerCategories: [],
      wardrobePickerTitle: normalizedSlot === "top" ? "选择上衣" : "选择下装",
      wardrobePickerKeyword: "",
      wardrobePickerSelectedId: currentItemId,
      wardrobePickerBaseItemId:
        normalizedSlot === "top" ? this.data.heroBaseTopItemId : this.data.heroBaseBottomItemId,
      wardrobePickerItems: pickerItems,
      wardrobePickerPrimaryText: "保存",
      wardrobePickerSecondaryText: "清空"
    });
    this.syncHeroSlotStyles();
    this.syncTabBarVisibility(true);
  },

  async openWardrobePickerForCanvas() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    if (this.data.heroRecommendationStatus === "checking") {
      return;
    }

    await app.refreshWardrobeAiResults();
    const wardrobeItems = getUserWardrobeItems(app.getState());
    const pickerItems = buildHomeCanvasPickerItems(
      wardrobeItems,
      "",
      "",
      WARDROBE_PICKER_ALL_CATEGORY
    );
    const pickerCategories = buildHomeCanvasPickerCategories(
      wardrobeItems,
      WARDROBE_PICKER_ALL_CATEGORY
    );

    if (!pickerItems.length) {
      wx.showToast({
        title: "\u8863\u6a71\u91cc\u8fd8\u6ca1\u6709\u53ef\u9009\u5355\u54c1",
        icon: "none"
      });
      return;
    }

    this._pendingHeroPickerNextSlot = "";
    this.setData({
      showWardrobePicker: true,
      wardrobePickerMode: "canvas",
      wardrobePickerSlot: "canvas",
      wardrobePickerCategory: WARDROBE_PICKER_ALL_CATEGORY,
      wardrobePickerCategories: pickerCategories,
      wardrobePickerTitle: "\u6dfb\u52a0\u5355\u54c1",
      wardrobePickerKeyword: "",
      wardrobePickerSelectedId: "",
      wardrobePickerBaseItemId: "",
      wardrobePickerItems: pickerItems,
      wardrobePickerPrimaryText: "\u6dfb\u52a0",
      wardrobePickerSecondaryText: "\u53d6\u6d88"
    });
    this.syncHeroSlotStyles();
    this.syncTabBarVisibility(true);
  },

  async openWardrobePickerForExtra(itemId = "") {
    if (!(await app.requireLoginAction())) {
      return;
    }

    if (this.data.heroRecommendationStatus === "checking") {
      return;
    }

    const currentItemId = String(itemId || "").trim();
    this._heroActiveSlot = currentItemId ? getHeroExtraDragKey(currentItemId) : "";
    const wardrobeItems = getUserWardrobeItems(app.getState());
    const pickerItems = buildHomeExtraPickerItemsSafe(
      wardrobeItems,
      currentItemId,
      "",
      WARDROBE_PICKER_ALL_CATEGORY
    );
    const pickerCategories = buildHomeExtraPickerCategoriesSafe(
      wardrobeItems,
      WARDROBE_PICKER_ALL_CATEGORY
    );

    if (!pickerItems.length) {
      wx.showToast({
        title: "\u8863\u6a71\u91cc\u6682\u65f6\u6ca1\u6709\u5916\u5957\u6216\u978b\u5305",
        icon: "none"
      });
      return;
    }

    this._pendingHeroPickerNextSlot = "";
    this.setData({
      showWardrobePicker: true,
      wardrobePickerMode: "extra",
      wardrobePickerSlot: "extra",
      wardrobePickerCategory: WARDROBE_PICKER_ALL_CATEGORY,
      wardrobePickerCategories: pickerCategories,
      wardrobePickerTitle: currentItemId ? "\u66ff\u6362\u5355\u54c1" : "\u6dfb\u52a0\u5355\u54c1",
      wardrobePickerKeyword: "",
      wardrobePickerSelectedId: currentItemId,
      wardrobePickerBaseItemId: currentItemId,
      wardrobePickerItems: pickerItems,
      wardrobePickerPrimaryText: currentItemId ? "\u4fdd\u5b58" : "\u6dfb\u52a0",
      wardrobePickerSecondaryText: currentItemId ? "\u79fb\u9664" : "\u53d6\u6d88"
    });
    this.syncHeroSlotStyles();
    this.syncTabBarVisibility(true);
  },

  closeWardrobePicker() {
    this._pendingHeroPickerNextSlot = "";
    this.setData({
      showWardrobePicker: false,
      wardrobePickerCategory: WARDROBE_PICKER_ALL_CATEGORY,
      wardrobePickerCategories: [],
      wardrobePickerKeyword: "",
      wardrobePickerSelectedId: "",
      wardrobePickerItems: [],
      wardrobePickerBaseItemId: "",
      wardrobePickerMode: "slot",
      wardrobePickerPrimaryText: "\u4fdd\u5b58",
      wardrobePickerSecondaryText: "\u6e05\u7a7a"
    });
    this.syncTabBarVisibility(false);
  },

  async onHeroVisualTap() {
    if (this.data.heroRecommendationStatus === "checking") {
      return;
    }

    const wardrobeMap = buildWardrobeMap(getUserWardrobeItems(app.getState()));
    const topItem = wardrobeMap[String((this.data.heroTopSlot && this.data.heroTopSlot.itemId) || "").trim()] || null;
    const hasTop = !!(this.data.heroTopSlot && !this.data.heroTopSlot.empty);
    const hasBottom = !!(this.data.heroBottomSlot && !this.data.heroBottomSlot.empty);
    const topIsDress = isDressItem(topItem);

    if (!this.data.showHeroTopSlot && !this.data.showHeroBottomSlot) {
      await this.openWardrobePickerForCanvas();
      return;
    }

    if (hasTop && !hasBottom && !topIsDress) {
      await this.openWardrobePickerForSlot("bottom");
      return;
    }

    if (!hasTop && hasBottom) {
      await this.openWardrobePickerForSlot("top");
      return;
    }

    if (!this.data.showHeroBottomSlot) {
      if (hasTop) {
        await this.openWardrobePickerForExtra();
        return;
      }

      await this.openWardrobePickerForSlot("top");
      return;
    }

    if (!this.data.heroTopSlot.empty && !this.data.heroBottomSlot.empty) {
      await this.openWardrobePickerForExtra();
      return;
    }

    const nextSlot = this.data.heroPanelTapSlot || "top";
    await this.openWardrobePickerForSlot(nextSlot, {
      nextSlot: ""
    });
  },

  async onHeroSlotTap(event) {
    if ((this._heroSlotTapSuppressedUntil || 0) > Date.now()) {
      return;
    }

    const slot = event.currentTarget.dataset.slot;
    if (!slot) {
      return;
    }

    await this.openWardrobePickerForSlot(slot);
  },

  async onHeroSlotBadgeTap(event) {
    const slot = event.currentTarget.dataset.slot;
    if (!slot) {
      return;
    }

    this._heroSlotTapSuppressedUntil = 0;
    await this.openWardrobePickerForSlot(slot);
  },

  async onHeroSlotDeleteTap(event) {
    const slot = event.currentTarget.dataset.slot;
    if (!slot) {
      return;
    }

    const sceneId = this.data.selectedScene || "commute";

    await app.updateState((state) => {
      const selectionMap = Object.assign({}, getHomeManualSelectionMap(state));
        selectionMap[sceneId] = buildTodayHomeManualSelection({
          topId: HERO_SLOT_HIDDEN_VALUE,
          bottomId: HERO_SLOT_HIDDEN_VALUE,
          extraItemIds: []
        });
      return {
        homeManualOutfitSelection: selectionMap
      };
    });

    this._heroSlotTapSuppressedUntil = 0;
    this.syncPage();
  },

  async onHeroExtraSlotTap(event) {
    if ((this._heroSlotTapSuppressedUntil || 0) > Date.now()) {
      return;
    }

    const itemId = String(event.currentTarget.dataset.itemId || "").trim();
    if (!itemId) {
      return;
    }

    await this.openWardrobePickerForExtra(itemId);
  },

  async onHeroExtraSlotBadgeTap(event) {
    const itemId = String(event.currentTarget.dataset.itemId || "").trim();
    if (!itemId) {
      return;
    }

    this._heroSlotTapSuppressedUntil = 0;
    await this.openWardrobePickerForExtra(itemId);
  },

  async onHeroExtraSlotDeleteTap(event) {
    const itemId = String(event.currentTarget.dataset.itemId || "").trim();
    if (!itemId) {
      return;
    }

    const sceneId = this.data.selectedScene || "commute";
    await app.updateState((state) => {
      const selectionMap = Object.assign({}, getHomeManualSelectionMap(state));
      selectionMap[sceneId] = buildTodayHomeManualSelection({
        topId: HERO_SLOT_HIDDEN_VALUE,
        bottomId: HERO_SLOT_HIDDEN_VALUE,
        extraItemIds: []
      });
      return {
        homeManualOutfitSelection: selectionMap
      };
    });

    this._heroSlotTapSuppressedUntil = 0;
    this.syncPage();
  },

  onHeroSlotTouchStart(event) {
    const slot = String(event.currentTarget.dataset.dragKey || event.currentTarget.dataset.slot || "").trim();
    const slotView =
      slot === "top"
        ? this.data.heroTopSlot
        : slot === "bottom"
          ? this.data.heroBottomSlot
          : (Array.isArray(this.data.heroExtraSlots) ? this.data.heroExtraSlots : []).find(
              (item) => item.dragKey === slot
            );
    const touch = event.touches && event.touches[0];

    if (!touch || !slotView || slotView.empty || !slotView.image) {
      return;
    }

    this.ensureHeroSlotRuntime();
    this._heroSlotTapSuppressedUntil = 0;
    this._heroDraggingSlot = slot;
    this._heroActiveSlot = slot;
    const touches = Array.isArray(event.touches) ? event.touches : [];
    if (touches.length >= 2) {
      this._heroSlotDragState = {
        type: "scale",
        slot,
        startDistance: getTouchDistance(touches),
        originScale: this.getHeroSlotScale(slot),
        moved: false
      };
    } else {
      const currentOffset = this.getHeroSlotOffset(slot);
      this._heroSlotDragState = {
        type: "drag",
        slot,
        startX: touch.clientX,
        startY: touch.clientY,
        originX: currentOffset.x,
        originY: currentOffset.y,
        moved: false
      };
    }
    this.syncHeroSlotStyles();
    if (!this._heroSlotMetrics[slot]) {
      this.measureHeroSlots();
    }
  },

  onHeroSlotTouchMove(event) {
    const dragState = this._heroSlotDragState;
    const touches = Array.isArray(event.touches) ? event.touches : [];
    const touch = touches[0];
    if (!dragState || !touch) {
      return;
    }

    if (dragState.type === "scale") {
      if (touches.length < 2) {
        return;
      }

      const distance = getTouchDistance(touches);
      if (!distance || !dragState.startDistance) {
        return;
      }

      const nextScale = clampNumber(
        dragState.originScale * (distance / dragState.startDistance),
        HERO_EXTRA_MIN_SCALE,
        HERO_EXTRA_MAX_SCALE
      );

      if (Math.abs(nextScale - this.getHeroSlotScale(dragState.slot)) > 0.01) {
        dragState.moved = true;
        this._heroSlotScales[dragState.slot] = nextScale;
        this.scheduleHeroSlotStyleSync(dragState.slot);
      }
      return;
    }

    const metric = this._heroSlotMetrics[dragState.slot];
    if (!metric) {
      return;
    }

    const deltaX = touch.clientX - dragState.startX;
    const deltaY = touch.clientY - dragState.startY;
    const nextOffset = {
      x: clampNumber(dragState.originX + deltaX, metric.minX, metric.maxX),
      y: clampNumber(dragState.originY + deltaY, metric.minY, metric.maxY)
    };

    if (Math.abs(deltaX) > 6 || Math.abs(deltaY) > 6) {
      dragState.moved = true;
    }

    const currentOffset = this.getHeroSlotOffset(dragState.slot);
    if (currentOffset.x === nextOffset.x && currentOffset.y === nextOffset.y) {
      return;
    }

    this._heroSlotOffsets[dragState.slot] = nextOffset;
    this.scheduleHeroSlotStyleSync(dragState.slot);
  },

  onHeroSlotTouchEnd() {
    if (this._heroStyleSyncTimer) {
      clearTimeout(this._heroStyleSyncTimer);
      this._heroStyleSyncTimer = null;
    }
    const lastSlot = this._heroSlotDragState && this._heroSlotDragState.slot;
    if (this._heroSlotDragState && this._heroSlotDragState.moved) {
      this._heroSlotTapSuppressedUntil = Date.now() + 120;
    }
    if (this._heroSlotDragState && this._heroSlotDragState.type === "scale") {
      this.measureHeroSlots();
    }
    this._heroSlotDragState = null;
    this._heroDraggingSlot = "";
    this.syncHeroSlotStyles(lastSlot || "");
  },

  onHeroSlotTouchCancel() {
    this.onHeroSlotTouchEnd();
  },

  onCloseWardrobePicker() {
    this.closeWardrobePicker();
  },

  onToggleWardrobePickerItem(event) {
    const itemId = String(event.currentTarget.dataset.id || "").trim();
    if (!itemId) {
      return;
    }

    this.setData({
      wardrobePickerSelectedId: itemId,
      wardrobePickerItems:
        this.data.wardrobePickerMode === "canvas"
          ? buildHomeCanvasPickerItems(
              getUserWardrobeItems(app.getState()),
              itemId,
              this.data.wardrobePickerKeyword,
              this.data.wardrobePickerCategory
            )
          : this.data.wardrobePickerMode === "extra"
            ? buildHomeExtraPickerItemsSafe(
                getUserWardrobeItems(app.getState()),
                itemId,
                this.data.wardrobePickerKeyword,
                this.data.wardrobePickerCategory
              )
            : buildHomeWardrobePickerItemsSafe(
                getUserWardrobeItems(app.getState()),
                this.data.wardrobePickerSlot,
                itemId,
                this.data.wardrobePickerKeyword
              )
    });
  },

  onWardrobePickerKeywordInput(event) {
    const keyword = String((event && event.detail && event.detail.value) || "");
    this.setData({
      wardrobePickerKeyword: keyword,
      wardrobePickerItems:
        this.data.wardrobePickerMode === "canvas"
          ? buildHomeCanvasPickerItems(
              getUserWardrobeItems(app.getState()),
              this.data.wardrobePickerSelectedId,
              keyword,
              this.data.wardrobePickerCategory
            )
          : this.data.wardrobePickerMode === "extra"
            ? buildHomeExtraPickerItemsSafe(
                getUserWardrobeItems(app.getState()),
                this.data.wardrobePickerSelectedId,
                keyword,
                this.data.wardrobePickerCategory
              )
            : buildHomeWardrobePickerItemsSafe(
                getUserWardrobeItems(app.getState()),
                this.data.wardrobePickerSlot,
                this.data.wardrobePickerSelectedId,
                keyword
              )
    });
  },

  onWardrobePickerCategoryTap(event) {
    if (this.data.wardrobePickerMode !== "extra" && this.data.wardrobePickerMode !== "canvas") {
      return;
    }

    const category =
      String(event.currentTarget.dataset.category || "").trim() || WARDROBE_PICKER_ALL_CATEGORY;
    const wardrobeItems = getUserWardrobeItems(app.getState());
    this.setData({
      wardrobePickerCategory: category,
      wardrobePickerCategories:
        this.data.wardrobePickerMode === "canvas"
          ? buildHomeCanvasPickerCategories(wardrobeItems, category)
          : buildHomeExtraPickerCategoriesSafe(wardrobeItems, category),
      wardrobePickerItems:
        this.data.wardrobePickerMode === "canvas"
          ? buildHomeCanvasPickerItems(
              wardrobeItems,
              this.data.wardrobePickerSelectedId,
              this.data.wardrobePickerKeyword,
              category
            )
          : buildHomeExtraPickerItemsSafe(
              wardrobeItems,
              this.data.wardrobePickerSelectedId,
              this.data.wardrobePickerKeyword,
              category
            )
    });
  },

  async onClearWardrobePickerSelection() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    if (this.data.wardrobePickerMode === "canvas") {
      this.closeWardrobePicker();
      return;
    }

    if (this.data.wardrobePickerMode === "extra") {
      const baseItemId = String(this.data.wardrobePickerBaseItemId || "").trim();
      if (!baseItemId) {
        this.closeWardrobePicker();
        return;
      }

      const sceneId = this.data.selectedScene || "commute";
      await app.updateState((state) => {
        const selectionMap = Object.assign({}, getHomeManualSelectionMap(state));
        const currentSelection = getHomeManualSelection(state, sceneId);
        selectionMap[sceneId] = buildTodayHomeManualSelection(Object.assign({}, currentSelection, {
          extraItemIds: currentSelection.extraItemIds.filter((itemId) => itemId !== baseItemId)
        }));
        return {
          homeManualOutfitSelection: selectionMap
        };
      });

      this.closeWardrobePicker();
      this.syncPage();
      return;
    }

    const sceneId = this.data.selectedScene || "commute";
    const slotKey = this.data.wardrobePickerSlot === "bottom" ? "bottomId" : "topId";

    await app.updateState((state) => {
      const selectionMap = Object.assign({}, getHomeManualSelectionMap(state));
      selectionMap[sceneId] = buildTodayHomeManualSelection(Object.assign({}, getHomeManualSelection(state, sceneId), {
        [slotKey]: HERO_SLOT_HIDDEN_VALUE
      }));
      return {
        homeManualOutfitSelection: selectionMap
      };
    });

    this.closeWardrobePicker();
    this.syncPage();
  },

  async onConfirmWardrobePicker() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const selectedId = String(this.data.wardrobePickerSelectedId || "").trim();
    if (!selectedId) {
      wx.showToast({
        title: "\u8bf7\u9009\u62e9\u4e00\u4ef6\u8863\u7269",
        icon: "none"
      });
      return;
    }

    const sceneId = this.data.selectedScene || "commute";
    if (this.data.wardrobePickerMode === "canvas") {
      const wardrobeMap = buildWardrobeMap(getUserWardrobeItems(app.getState()));
      const selectedItem = wardrobeMap[selectedId] || null;
      await app.updateState((state) => {
        const selectionMap = Object.assign({}, getHomeManualSelectionMap(state));
        const currentSelection = getHomeManualSelection(state, sceneId);
        const nextSelection = buildCanvasSelectionPatch(selectedItem, currentSelection);
        if (!nextSelection) {
          return {};
        }
        selectionMap[sceneId] = buildTodayHomeManualSelection(nextSelection);
        return {
          homeManualOutfitSelection: selectionMap
        };
      });

      this.closeWardrobePicker();
      this.syncPage();
      wx.showToast({
        title: "\u5df2\u6dfb\u52a0\u5355\u54c1",
        icon: "none"
      });
      return;
    }

    if (this.data.wardrobePickerMode === "extra") {
      await app.updateState((state) => {
        const selectionMap = Object.assign({}, getHomeManualSelectionMap(state));
        const currentSelection = getHomeManualSelection(state, sceneId);
        const baseItemId = String(this.data.wardrobePickerBaseItemId || "").trim();
        const extraItemIds = currentSelection.extraItemIds.filter((itemId) => itemId !== baseItemId);
        if (extraItemIds.indexOf(selectedId) < 0) {
          extraItemIds.push(selectedId);
        }
        selectionMap[sceneId] = buildTodayHomeManualSelection(Object.assign({}, currentSelection, {
          extraItemIds
        }));
        return {
          homeManualOutfitSelection: selectionMap
        };
      });

      this.closeWardrobePicker();
      this.syncPage();
      wx.showToast({
        title: "\u5df2\u6dfb\u52a0\u5355\u54c1",
        icon: "none"
      });
      return;
    }

    const slotKey = this.data.wardrobePickerSlot === "bottom" ? "bottomId" : "topId";
    const normalizedSelectedId =
      selectedId === String(this.data.wardrobePickerBaseItemId || "").trim() ? "" : selectedId;

    await app.updateState((state) => {
      const selectionMap = Object.assign({}, getHomeManualSelectionMap(state));
      selectionMap[sceneId] = buildTodayHomeManualSelection(Object.assign({}, getHomeManualSelection(state, sceneId), {
        [slotKey]: normalizedSelectedId
      }));
      return {
        homeManualOutfitSelection: selectionMap
      };
    });

    const nextSlot = this._pendingHeroPickerNextSlot;
    this.closeWardrobePicker();
    this.syncPage();

    if (nextSlot) {
      await this.openWardrobePickerForSlot(nextSlot);
      return;
    }

    wx.showToast({
      title: "\u5df2\u66f4\u65b0\u4eca\u65e5\u642d\u914d",
      icon: "none"
    });
  },

  noop() {},

  async onPrimaryTap() {
    if ((this._outfitSavePendingUntil || 0) > Date.now()) {
      return;
    }

    if (this.data.heroActionDisabled) {
      return;
    }

    this._outfitSavePendingUntil = Date.now() + 1500;
    if (this._outfitSavePendingTimer) {
      clearTimeout(this._outfitSavePendingTimer);
    }
    this.setData({
      outfitSavePending: true
    });
    this._outfitSavePendingTimer = setTimeout(() => {
      this.setData({
        outfitSavePending: false
      });
    }, 1500);
    if (this.data.heroActionDisabled) {
      wx.showToast({
        title: this.data.heroRecommendationReason || "暂无推荐",
        icon: "none"
      });
      return;
    }

    if (!(await app.requireLoginAction())) {
      return;
    }

    const state = app.getState();
    const currentScene = this.data.currentScene || homeScenes[this.data.selectedScene] || homeScenes.commute;
    const sceneId = String((currentScene && currentScene.id) || this.data.selectedScene || HOME_FIXED_SCENE_ID).trim() || HOME_FIXED_SCENE_ID;
    const topId = String((this.data.heroTopSlot && this.data.heroTopSlot.itemId) || "").trim();
    const bottomId =
      this.data.showHeroBottomSlot
        ? String((this.data.heroBottomSlot && this.data.heroBottomSlot.itemId) || "").trim()
        : "";
    const extraItemIds = normalizeItemIdList(
      (Array.isArray(this.data.heroExtraSlots) ? this.data.heroExtraSlots : []).map((item) => item.itemId)
    );
    const outfitRecord = buildOutfitRecord({
      date: getTodayString(),
      sceneId,
      source: this.data.heroLookSource === HOME_LOOK_SOURCE_AI ? HOME_LOOK_SOURCE_AI : HOME_LOOK_SOURCE_USER,
      lookName: this.data.heroSelectedLook || currentScene.lookName,
      reason: this.data.heroCopyText || currentScene.heroDescription,
      tip: this.data.showHeroAiTips ? this.data.heroCopyText || currentScene.heroDescription : "",
      topId,
      bottomId,
      extraItemIds
    });
    const patch = {
      selectedLook: this.data.heroSelectedLook || currentScene.lookName,
      selectedLooks: (state.selectedLooks || 0) + 1,
      ootdFilter: sceneFilterMap[currentScene.id] || "all"
    };

    if (currentScene.route.indexOf("/pages/travel/") === 0) {
      const wardrobeMap = buildWardrobeMap(getUserWardrobeItems(state));
      const permanentImportImage =
        getWardrobePreviewSource(wardrobeMap[topId]) ||
        getWardrobePreviewSource(wardrobeMap[bottomId]) ||
        "";
      patch.importedTravelLook = this.data.heroSelectedLook || currentScene.lookName;
      patch.pendingTravelLookImport = {
        source: this.data.heroLookSource === HOME_LOOK_SOURCE_AI ? HOME_LOOK_SOURCE_AI : HOME_LOOK_SOURCE_USER,
        sceneId,
        lookName: this.data.heroSelectedLook || currentScene.lookName,
        reason: this.data.heroCopyText || currentScene.heroDescription,
        topId,
        bottomId,
        extraItemIds,
        itemIds: normalizeItemIdList([topId, bottomId].concat(extraItemIds)),
        image: permanentImportImage,
        createdAt: new Date().toISOString()
      };
    }

    const wornItemIds = normalizeItemIdList([topId, bottomId].concat(extraItemIds));
    const wornItemIdMap = wornItemIds.reduce((result, id) => {
      result[id] = true;
      return result;
    }, {});
    const wornAt = new Date().toISOString();

    const nextState = await app.updateState((currentState) => {
      const selectionMap = Object.assign({}, getHomeManualSelectionMap(currentState));
      delete selectionMap[sceneId];

      const currentWardrobeItems = Array.isArray(currentState.wardrobeItems) ? currentState.wardrobeItems : [];
      let wearUpdated = false;
      const nextWardrobeItems = wornItemIds.length
        ? currentWardrobeItems.map((item) => {
            if (!item || !wornItemIdMap[item.id]) {
              return item;
            }
            wearUpdated = true;
            return Object.assign({}, item, {
              wearCount: Math.max(0, parseInt(item.wearCount, 10) || 0) + 1,
              lastWornAt: wornAt,
              isIdle: false,
              updatedAt: wornAt
            });
          })
        : currentWardrobeItems;

      return Object.assign(
        {},
        patch,
        {
          outfitRecords: appendOutfitRecord(currentState.outfitRecords, outfitRecord),
          homeManualOutfitSelection: selectionMap
        },
        wearUpdated ? { wardrobeItems: nextWardrobeItems } : {}
      );
    });
    wx.showToast({
      title: "\u8fd9\u5957\u9020\u578b\uff0c\u5df2\u4e3a\u4f60\u59a5\u5e16\u6536\u5f55",
      icon: "none"
    });

    if (currentScene.route.indexOf("/pages/travel/") === 0) {
      wx.switchTab({
        url: currentScene.route
      });
    }
  },

  async onOptionTap(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const title = event.currentTarget.dataset.title;
    const state = app.getState();
    const sceneId = String((this.data.currentScene && this.data.currentScene.id) || HOME_FIXED_SCENE_ID).trim();

    await app.updateState({
      selectedLook: title || state.selectedLook,
      ootdFilter: sceneFilterMap[sceneId] || "all"
    });

    wx.showToast({
      title: "\u5df2\u9001\u5230\u7075\u611f\u9875",
      icon: "none"
    });

    wx.switchTab({
      url: "/pages/inspiration/index"
    });
  },

  async onViewAll() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const state = app.getState();
    const sceneId = String((this.data.currentScene && this.data.currentScene.id) || HOME_FIXED_SCENE_ID).trim();
    await app.updateState({
      ootdFilter: sceneFilterMap[sceneId] || "all"
    });

    wx.switchTab({
      url: "/pages/inspiration/index"
    });
  }
});
