const app = getApp();
const cloud = require("../../utils/cloud");
const {
  defaultState,
  preferenceOptions,
  sceneFilterMap,
  wardrobeItems: seedWardrobeItems
} = require("../../utils/data");
const { shouldShowStep, advanceStep, skipOnboarding } = require("../../utils/onboarding");
const { exportWardrobeJson, exportWardrobeCsv } = require("../../utils/wardrobe-export");
const { mergeImportedWardrobeAuto } = require("../../utils/wardrobe-backup-merge");
const { buildProfileDiagnostics } = require("../../utils/profile-diagnostics");
const { formatEnvCheckResult } = require("../../utils/env-check-summary");
const {
  resolveCheckinTier,
  rankTopWornItems,
  summarizeScenePreferences
} = require("../../utils/profile-streak");
const { summarizeTasteProfile } = require("../../utils/taste-profile");
const { buildBudgetLedger } = require("../../utils/wardrobe-budget");
const { buildWardrobeWrapped } = require("../../utils/wardrobe-wrapped");
const { buildFitStylingGuide } = require("../../utils/fit-profile");
const { analyzeStyleDna } = require("../../utils/style-dna");
const { buildCpwLeaderboard } = require("../../utils/cpw-leaderboard");
const { inspectLocalStorageUsage } = require("../../utils/store");
const {
  ALLOW_RUNTIME_THEME_SWITCH,
  listThemes,
  getActiveTheme,
  setActiveThemeId,
  applyThemeToPage
} = require("../../utils/theme");


const STYLE_SCENE_MAP = {
  温柔法式: "date",
  极简通勤: "commute",
  假日轻松: "vacation"
};

const PROFILE_SCENE_LABELS = {
  commute: "通勤",
  casual: "轻松",
  date: "精致",
  sport: "运动",
  vacation: "假日"
};

const DEFAULT_NICKNAME = "微信用户";
const DEFAULT_AVATAR_URL = defaultState.userProfile.avatarUrl;
const DEFAULT_MAX_CLOTH = defaultState.max_cloth || 999;
const PROFILE_OUTFIT_RECORD_REFRESH_TTL_MS = 60 * 1000;
const PROFILE_TRAVEL_PLAN_REFRESH_TTL_MS = 3 * 60 * 1000;
const DEMO_WARDROBE_ITEM_IDS = seedWardrobeItems.reduce((result, item) => {
  result[item.id] = true;
  return result;
}, {});
const FEMALE_GENDER_SVG =
  '<svg t="1776257585187" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg"><path d="M686.9 360.7c0 9.8-0.7 19.6-2 29.3 0.5-3.5 0.9-7 1.4-10.5-2.6 18.5-7.5 36.5-14.6 53.7 1.3-3.2 2.7-6.3 4-9.5-7.2 17.1-16.6 33.2-28 48 2.1-2.7 4.1-5.3 6.2-8a218.15 218.15 0 0 1-39 39c2.7-2.1 5.3-4.1 8-6.2-14.8 11.3-30.8 20.7-48 28 3.2-1.3 6.3-2.7 9.5-4-17.2 7.2-35.2 12.1-53.7 14.6 3.5-0.5 7-0.9 10.5-1.4a221.1 221.1 0 0 1-58.6 0c3.5 0.5 7 0.9 10.5 1.4-18.5-2.6-36.5-7.5-53.7-14.6 3.2 1.3 6.3 2.7 9.5 4-17.1-7.2-33.2-16.6-48-28 2.7 2.1 5.3 4.1 8 6.2a218.15 218.15 0 0 1-39-39c2.1 2.7 4.1 5.3 6.2 8-11.3-14.8-20.7-30.8-28-48 1.3 3.2 2.7 6.3 4 9.5-7.2-17.2-12.1-35.2-14.6-53.7 0.5 3.5 0.9 7 1.4 10.5a221.1 221.1 0 0 1 0-58.6c-0.5 3.5-0.9 7-1.4 10.5 2.6-18.5 7.5-36.5 14.6-53.7-1.3 3.2-2.7 6.3-4 9.5 7.2-17.1 16.6-33.2 28-48-2.1 2.7-4.1 5.3-6.2 8 11.3-14.6 24.4-27.7 39-39-2.7 2.1-5.3 4.1-8 6.2 14.8-11.3 30.8-20.7 48-28-3.2 1.3-6.3 2.7-9.5 4 17.2-7.2 35.2-12.1 53.7-14.6-3.5 0.5-7 0.9-10.5 1.4 19.5-2.6 39.2-2.6 58.6 0-3.5-0.5-7-0.9-10.5-1.4 18.5 2.6 36.5 7.5 53.7 14.6-3.2-1.3-6.3-2.7-9.5-4 17.1 7.2 33.2 16.6 48 28-2.7-2.1-5.3-4.1-8-6.2 14.6 11.3 27.7 24.4 39 39-2.1-2.7-4.1-5.3-6.2-8 11.3 14.8 20.7 30.8 28 48-1.3-3.2-2.7-6.3-4-9.5 7.2 17.2 12.1 35.2 14.6 53.7-0.5-3.5-0.9-7-1.4-10.5 1.3 9.7 2 19.5 2 29.3 0 10.2 4.4 20.8 11.6 28 6.9 6.9 18.2 12.1 28 11.6 10.3-0.5 20.9-3.8 28-11.6 7.1-7.7 11.6-17.3 11.6-28-0.1-50.9-15.5-102.8-45.2-144.5-8.1-11.3-16.8-22.4-26.4-32.4-9.7-10.1-20.5-18.8-31.6-27.3-20.1-15.4-42.5-26.7-66.2-35.4-24.2-8.9-50.4-13.4-76.1-14.4-26-1-52.8 2.3-77.8 9.3-47.9 13.5-92.9 41.8-124.6 80.3-8.9 10.8-17.3 22-24.5 33.9-7.3 12.1-13 24.9-18.4 38-9.9 24-14.9 49.4-16.9 75.2-2.1 26.1 0.6 52.9 6.7 78.3 5.9 24.4 15.9 48.4 28.9 69.9 25.6 42.4 64.3 78.4 109.6 98.9 12.9 5.8 26.1 11.2 39.8 15 14 3.9 28.4 6.1 42.8 7.8 26.2 3.1 52.8 1.1 78.6-4.1 49-9.8 95.6-36.1 130.1-72.1 34.7-36.2 59.6-83.3 67.3-133 2.2-14.4 3.9-28.8 3.9-43.4 0-10.1-4.4-20.9-11.6-28-6.9-6.9-18.2-12.1-28-11.6-21.5 0.9-39.5 17.4-39.6 39.6z m-47.1 425.1H384.2c-20.3 0-37-16.6-37-37v-5.4c0-20.3 16.6-37 37-37h255.6c20.3 0 37 16.6 37 37v5.4c0 20.4-16.7 37-37 37z" fill="#F06F9F"></path><path d="M517.3 917.5H512c-20.3 0-37-16.6-37-37V612.6c0-20.3 16.6-37 37-37h5.4c20.3 0 37 16.6 37 37v267.9c-0.1 20.4-16.7 37-37.1 37z" fill="#F06F9F"></path></svg>';
const MALE_GENDER_SVG =
  '<svg t="1776257855637" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg"><path d="M865.44219 382.605776V224.815429c-31.312481 30.493854-125.352253 121.975417-174.060557 169.353453 47.889677 58.531828 76.643949 132.719896 76.643949 213.559308 0 188.079544-155.334466 341.162786-346.279204 341.162786S75.467173 795.807735 75.467173 607.72819s155.334466-341.162786 346.279205-341.162786c74.69971 0 143.77136 23.637854 200.461277 63.44359C670.301989 284.268212 767.104627 192.377336 800.054362 160.962526H627.017088v-94.1421h330.008994V382.503448h-91.583892z m-694.400319 225.122414c0 136.199061 112.458879 247.020686 250.806835 247.020686s250.806835-110.821625 250.806835-247.020686-112.663536-247.020686-250.909163-247.020685-250.704507 110.821625-250.704507 247.020685z" fill="#2D81FF"></path></svg>';

function toSvgDataUri(svg) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const FEMALE_GENDER_ICON = toSvgDataUri(FEMALE_GENDER_SVG);
const MALE_GENDER_ICON = toSvgDataUri(MALE_GENDER_SVG);

function normalizeGender(value) {
  return String(value || "").trim().toLowerCase() === "male" ? "male" : "female";
}

function getGenderIcon(gender) {
  return normalizeGender(gender) === "male" ? MALE_GENDER_ICON : FEMALE_GENDER_ICON;
}

function isUserProfileCompleted(userProfile) {
  const nickname = String((userProfile && userProfile.nickname) || "").trim();
  const avatarUrl = String((userProfile && userProfile.avatarUrl) || "").trim();

  return !!nickname && nickname !== DEFAULT_NICKNAME && !!avatarUrl && avatarUrl !== DEFAULT_AVATAR_URL;
}

function hasHeightWeight(userProfile) {
  const height = String((userProfile && userProfile.height) || "").trim();
  const weight = String((userProfile && userProfile.weight) || "").trim();

  return !!height && !!weight;
}

function stripUnit(value, unit) {
  const text = String(value || "").trim();
  if (!text) {
    return "";
  }

  if (text.toLowerCase().endsWith(unit.toLowerCase())) {
    return text.slice(0, -unit.length).trim();
  }

  return text;
}

function buildPreferences(state) {
  const preferences = state.preferences || {};

  return [
    {
      id: "style",
      label: "风格偏好",
      value: preferences.style || defaultState.preferences.style
    },
    {
      id: "temperature",
      label: "温度敏感",
      value: preferences.temperature || defaultState.preferences.temperature
    },
    {
      id: "wardrobeCapacity",
      label: "衣橱容量",
      value: buildWardrobeCapacityText(state)
    }
  ];
}

function buildStats(state) {
  const authState = state.auth || defaultState.auth;
  const recordCount = getProfileRecordCount(state);
  const travelPlanCount = getProfileTravelPlanCount(state);
  const favoriteCount = getProfileFavoriteCount(state);
  const transferCount = getProfileTransferCount(state);

  if (!authState.isLoggedIn) {
    return [
      {
        title: "我的收藏",
        summary: "0 个已收藏单品",
        route: "/pages/profile-favorites/index",
        action: "navigate"
      },
      {
        title: "穿搭记录",
        summary: "0 条搭配已收录",
        route: "/pages/profile-records/index",
        action: "navigate"
      },
      {
        title: "穿搭分享",
        summary: "0 条穿搭分享",
        route: "/pages/inspiration/index",
        action: "navigate"
      },
      {
        title: "旅行计划",
        summary: "0 个旅行计划",
        route: "/pages/profile-travel/index",
        action: "navigate"
      }
    ];
  }

  return [
    {
      title: "我的收藏",
      summary: `${favoriteCount} 个已收藏单品`,
      route: "/pages/profile-favorites/index",
      action: "navigate"
    },
    {
      title: "穿搭记录",
      summary: `${recordCount} 条搭配已收录`,
      route: "/pages/profile-records/index",
      action: "navigate"
    },
    {
      title: "穿搭分享",
      summary: transferCount ? `${transferCount} 条穿搭分享` : "暂无穿搭分享",
      route: "/pages/inspiration/index",
      action: "navigate"
    },
    {
      title: "旅行计划",
      summary: travelPlanCount ? `${travelPlanCount} 个旅行计划` : "暂无旅行计划",
      route: "/pages/profile-travel/index",
      action: "navigate"
    }
  ];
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

function getProfileFavoriteCount(state) {
  const wardrobeMap = buildWardrobeMap(state && state.wardrobeItems);
  const favoriteIds = Array.isArray(state && state.favorites) ? state.favorites : [];
  return favoriteIds.map((id) => wardrobeMap[String(id || "").trim()]).filter(Boolean).length;
}

function getProfileTransferCount(state) {
  // 穿搭分享：统计用户发布的穿搭分享帖子数。
  const posts = Array.isArray(state && state.transferPosts) ? state.transferPosts : [];
  return posts.length;
}

function getProfileRecordCount(state) {
  return (Array.isArray(state && state.outfitRecords) ? state.outfitRecords : []).length;
}

function getMaxClothLimit(state) {
  const maxCloth = parseInt(state && state.max_cloth, 10);
  return maxCloth > 0 ? maxCloth : DEFAULT_MAX_CLOTH;
}

function getProfileWardrobeItemCount(state) {
  const authState = (state && state.auth) || defaultState.auth;
  if (!authState.isLoggedIn) {
    return 0;
  }

  return (Array.isArray(state && state.wardrobeItems) ? state.wardrobeItems : []).filter(
    (item) => item && !DEMO_WARDROBE_ITEM_IDS[item.id]
  ).length;
}

function buildWardrobeCapacityText(state) {
  return `${getProfileWardrobeItemCount(state)}/${getMaxClothLimit(state)}`;
}

function isGuestTravelPlan(plan) {
  const planId = String((plan && plan.id) || "").trim();
  const weatherBadge = String((plan && plan.weatherBadge) || "").trim();
  return planId.indexOf("guest-trip-") === 0 || weatherBadge === "Demo";
}

function getProfileTravelPlans(state) {
  return (Array.isArray(state && state.travelPlansCache) ? state.travelPlansCache : []).filter(
    (plan) => plan && !isGuestTravelPlan(plan)
  );
}

function getProfileTravelPlanCount(state) {
  return getProfileTravelPlans(state).length;
}

function getDisplayNickname(userProfile) {
  return (userProfile && userProfile.nickname) || DEFAULT_NICKNAME;
}

function getAvatarText(name) {
  return (name || DEFAULT_NICKNAME).slice(0, 1).toUpperCase();
}

function getProfileInitialState() {
  const state = app.getState ? app.getState() : {};
  const authState = (state && state.auth) || defaultState.auth;
  const userProfile = (state && state.userProfile) || defaultState.userProfile;
  const preferences = (state && state.preferences) || defaultState.preferences;
  const isLoggedIn = !!authState.isLoggedIn;
  const profileName = isLoggedIn ? getDisplayNickname(userProfile) : "点击登录";
  const profileSizeText = isLoggedIn
    ? (hasHeightWeight(userProfile) ? `${userProfile.height} / ${userProfile.weight}` : "点击输入身高体重")
    : "点击这里登录";
  const profileGender = normalizeGender(userProfile.gender || defaultState.userProfile.gender);

  return {
    isLoggedIn,
    avatarText: getAvatarText(profileName),
    avatarUrl: String((isLoggedIn && userProfile.avatarUrl) || "").trim() || DEFAULT_AVATAR_URL,
    defaultAvatarUrl: DEFAULT_AVATAR_URL,
    profileGender,
    profileGenderIcon: getGenderIcon(profileGender),
    profileName,
    profileSizeText,
    profileStyleTag: preferences.style || userProfile.styleTag || defaultState.preferences.style
  };
}

function normalizeMeasure(value, unit) {
  const nextValue = String(value || "").trim();
  if (!nextValue) {
    return "";
  }

  if (/^\d+(\.\d+)?$/.test(nextValue)) {
    return `${nextValue}${unit}`;
  }

  return nextValue;
}

function serializeError(error) {
  if (!error) {
    return {
      message: "",
      errMsg: "",
      errCode: "",
      stack: ""
    };
  }

  return {
    message: error.message || "",
    errMsg: error.errMsg || "",
    errCode: error.errCode || "",
    stack: error.stack || ""
  };
}

function isCloudAuthPermissionError(error) {
  const message = String(
    (error && (error.errMsg || error.message || error.errCode)) || ""
  ).toUpperCase();

  return message.indexOf("PERMISSION_DENIED") >= 0 || message.indexOf("-501023") >= 0;
}

function showConfirmModal(options) {
  return new Promise((resolve) => {
    wx.showModal({
      title: options.title,
      content: options.content,
      confirmText: options.confirmText || "确定",
      cancelText: options.cancelText || "取消",
      success: resolve,
      fail() {
        resolve({ confirm: false, cancel: true });
      }
    });
  });
}

function getSetting() {
  return new Promise((resolve, reject) => {
    wx.getSetting({
      success: resolve,
      fail: reject
    });
  });
}

function authorizeLocation() {
  return new Promise((resolve, reject) => {
    wx.authorize({
      scope: "scope.userLocation",
      success: resolve,
      fail: reject
    });
  });
}

function openSetting() {
  return new Promise((resolve, reject) => {
    wx.openSetting({
      success: resolve,
      fail: reject
    });
  });
}

Page({
  data: {
    stats: [],
    preferences: [],
    isLoggedIn: false,
    avatarText: "微",
    avatarUrl: DEFAULT_AVATAR_URL,
    defaultAvatarUrl: DEFAULT_AVATAR_URL,
    profileGender: "female",
    profileGenderIcon: FEMALE_GENDER_ICON,
    profileName: "点击登录",
    profileSizeText: "点击这里登录",
    profileStyleTag: defaultState.preferences.style,
    ...getProfileInitialState(),
    loginPending: false,
    showLoginSheet: false,
    pendingNickname: "",
    pendingAvatarUrl: DEFAULT_AVATAR_URL,
    pendingAvatarTempFilePath: "",
    showMeasureSheet: false,
    measurePending: false,
    pendingHeight: "",
    pendingWeight: "",
    showPreferenceSheet: false,
    preferenceSheetTitle: "",
    showOnboardingMask: false,
    onboardingStep: 0,
    onboardingTitle: "",
    onboardingText: "",
    preferenceSheetKey: "",
    preferenceSheetValue: "",
    preferenceSheetOptions: [],
    themeId: "cream",
    themeName: "法式奶油",
    themeStyle: "",
    isDarkTheme: false,
    allowThemeSwitch: ALLOW_RUNTIME_THEME_SWITCH,
    themeOptions: listThemes(),
    showDiagnosticsSheet: false,
    diagnosticsReport: { summaryBadge: "", rows: [] },
    envCheckPending: false,
    envCheckReport: null,
    checkinTier: resolveCheckinTier(0),
    topWornItems: [],
    favoriteSceneLabel: "",
    tasteSummary: summarizeTasteProfile(null),
    budgetLedger: buildBudgetLedger([]),
    fitGuide: buildFitStylingGuide({}),
    styleDna: analyzeStyleDna([], []),
    cpwBoard: buildCpwLeaderboard([]),
    showWrappedSheet: false,
    wrappedReport: buildWardrobeWrapped({})
  },

  onShow() {
    applyThemeToPage(this);
    this.syncPage();
    this.syncTabBar();
    this.syncOnboarding();

    app
      .ensureReady()
      .then(() =>
        Promise.all([this.refreshOutfitRecords(), this.refreshTravelPlansCache()])
      )
      .then(() => this.syncPage())
      .catch((error) => {
        console.warn("[profile] background refresh failed", serializeError(error));
      });
  },

  onExportWardrobeTap() {
    const state = app.getState ? app.getState() : {};
    const items = Array.isArray(state && state.wardrobeItems) ? state.wardrobeItems : [];
    wx.showActionSheet({
      itemList: [
        "复制 JSON 备份（含完整结构）",
        "复制 CSV 表格（Excel 兼容）",
        "从剪贴板恢复备份（支持 JSON / CSV，自动同步）"
      ],
      success: (res) => {
        const idx = res && res.tapIndex;
        if (idx === 2) {
          this.handleImportBackupFromClipboard();
          return;
        }
        const isCsv = idx === 1;
        const payload = isCsv ? exportWardrobeCsv(items) : exportWardrobeJson(items);
        wx.setClipboardData({
          data: payload,
          success: () => {
            wx.showToast({
              title: isCsv ? `已复制 ${items.length} 件单品 CSV` : `已复制 ${items.length} 件单品 JSON`,
              icon: "none"
            });
          }
        });
      }
    });
  },

  handleImportBackupFromClipboard() {
    if (typeof wx.getClipboardData !== "function") {
      wx.showToast({ title: "当前环境不支持读取剪贴板", icon: "none" });
      return;
    }
    wx.getClipboardData({
      success: (clip) => {
        const raw = String((clip && clip.data) || "").trim();
        const state = app.getState ? app.getState() : {};
        const existing = Array.isArray(state && state.wardrobeItems) ? state.wardrobeItems : [];
        const result = mergeImportedWardrobeAuto(existing, raw);
        if (!result.ok) {
          wx.showToast({ title: "剪贴板不是有效的衣橱 JSON 或 CSV 备份", icon: "none" });
          return;
        }
        if (result.addedCount === 0) {
          wx.showToast({ title: `无需导入（已跳过 ${result.skippedCount} 件重复单品）`, icon: "none" });
          return;
        }
        const canCloudSync = Boolean(app && app.globalData && app.globalData.cloudReady && state.auth && state.auth.isLoggedIn);
        const formatLabel = result.format === "csv" ? "CSV" : "JSON";
        wx.showModal({
          title: `确认恢复 ${formatLabel} 备份`,
          content: `检测到 ${result.addedCount} 件新单品（跳过 ${result.skippedCount} 件已有单品），${canCloudSync ? "将安全合并并增量同步至云端衣橱" : "将安全合并至本地衣橱"}。`,
          confirmText: "合并恢复",
          success: async (modalRes) => {
            if (!modalRes || !modalRes.confirm) return;
            await app.updateState({ wardrobeItems: result.mergedItems }, { sync: canCloudSync });
            this.syncPage();
            wx.showToast({
              title: canCloudSync ? `已恢复 ${result.addedCount} 件并同步云端` : `已恢复 ${result.addedCount} 件单品`,
              icon: "none"
            });
          }
        });
      },
      fail: () => {
        wx.showToast({ title: "未能读取剪贴板内容", icon: "none" });
      }
    });
  },

  onOpenDiagnosticsTap() {
    const state = app.getState ? app.getState() : {};
    const authState = (state && state.auth) || defaultState.auth;
    const report = buildProfileDiagnostics({
      cloudReady: Boolean(app && app.globalData && app.globalData.cloudReady),
      isLoggedIn: Boolean(authState && authState.isLoggedIn),
      theme: getActiveTheme(),
      storageUsage: inspectLocalStorageUsage(),
      wardrobeItems: Array.isArray(state && state.wardrobeItems) ? state.wardrobeItems : [],
      outfitRecords: Array.isArray(state && state.outfitRecords) ? state.outfitRecords : []
    });
    this.setData({
      showDiagnosticsSheet: true,
      diagnosticsReport: report
    });
  },

  onCloseDiagnosticsSheet() {
    this.setData({ showDiagnosticsSheet: false });
  },

  async onRunCloudEnvCheckTap() {
    if (this.data.envCheckPending) return;
    if (!(app && app.globalData && app.globalData.cloudReady && wx.cloud && typeof wx.cloud.callFunction === "function")) {
      this.setData({
        envCheckReport: formatEnvCheckResult(null, new Error("wx.cloud 未初始化（离线演示模式）"))
      });
      return;
    }
    this.setData({ envCheckPending: true });
    try {
      const res = await wx.cloud.callFunction({
        name: "aiGateway",
        data: { action: "envCheck" }
      });
      this.setData({
        envCheckReport: formatEnvCheckResult(res && res.result, null)
      });
    } catch (error) {
      this.setData({
        envCheckReport: formatEnvCheckResult(null, error)
      });
    } finally {
      this.setData({ envCheckPending: false });
    }
  },

  onDiagnosticsPanelTap() {},

  onOpenWrappedTap() {
    const state = app.getState ? app.getState() : {};
    const authState = (state && state.auth) || defaultState.auth;
    const filteredItems = authState.isLoggedIn
      ? (Array.isArray(state.wardrobeItems) ? state.wardrobeItems : []).filter(
          (item) => item && !DEMO_WARDROBE_ITEM_IDS[item.id]
        )
      : [];
    const wrappedReport = buildWardrobeWrapped({
      wardrobeItems: filteredItems,
      outfitRecords: authState.isLoggedIn ? state.outfitRecords : [],
      tasteProfile: authState.isLoggedIn ? state.tasteProfile : null
    });
    this.setData({
      wrappedReport,
      showWrappedSheet: true
    });
  },

  onCloseWrappedSheet() {
    this.setData({ showWrappedSheet: false });
  },

  onCopyWrappedTap() {
    const text = String((this.data.wrappedReport && this.data.wrappedReport.shareText) || "").trim();
    if (!text) return;
    wx.setClipboardData({
      data: text,
      success: () => {
        wx.showToast({ title: "战报分享文案已复制", icon: "none" });
      }
    });
  },

  onSelectTheme(event) {
    const nextId = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.themeId;
    if (!nextId) return;
    setActiveThemeId(nextId);
    const applied = applyThemeToPage(this);
    wx.showToast({
      title: `已切换「${applied.name}」`,
      icon: "none"
    });
  },

  syncOnboarding() {
    const state = app.getState();
    if (!shouldShowStep(state, "profile")) {
      this.setData({ showOnboardingMask: false });
      return;
    }
    this.setData({
      showOnboardingMask: true,
      onboardingStep: 1,
      onboardingTitle: "补上身高体重",
      onboardingText: "在个人中心填写身高和体重，AI 推荐会更贴合你的身形比例。"
    });
  },

  async onOnboardingNext() {
    const state = app.getState();
    const result = advanceStep(state);
    await app.updateState({ onboarding: result.onboarding }, { sync: true });
    this.setData({ showOnboardingMask: false });

    if (result.finished) {
      return;
    }
    const target = result.config ? result.config.page : "home";
    const targetPath = {
      home: "/pages/home/index",
      profile: "/pages/profile/index",
      wardrobe: "/pages/wardrobe/index"
    }[target] || "/pages/home/index";
    if (targetPath !== "/pages/profile/index") {
      wx.switchTab({ url: targetPath });
    }
  },

  async onOnboardingSkip() {
    const state = app.getState();
    const nextOnboarding = skipOnboarding(state);
    await app.updateState({ onboarding: nextOnboarding }, { sync: true });
    this.setData({ showOnboardingMask: false });
  },

  async refreshOutfitRecords() {
    const now = Date.now();
    const state = app.getState();
    const authState = (state && state.auth) || defaultState.auth;
    const openId = String(authState.openId || "").trim();

    if (this._refreshOutfitRecordsPromise) {
      return this._refreshOutfitRecordsPromise;
    }
    if (
      this._lastOutfitRecordsRefreshOpenId === openId &&
      this._lastOutfitRecordsRefreshAt &&
      now - this._lastOutfitRecordsRefreshAt < PROFILE_OUTFIT_RECORD_REFRESH_TTL_MS
    ) {
      return null;
    }

    this._refreshOutfitRecordsPromise = (async () => {
      if (!(app.globalData.cloudReady && openId)) {
        return null;
      }

      try {
        const remoteRecords = await cloud.fetchOutfitRecords(openId, {
          caller: "profile.refreshOutfitRecords"
        });
        const patch = {};

        if (Array.isArray(remoteRecords)) {
          patch.outfitRecords = remoteRecords;
        }

        if (Object.keys(patch).length) {
          await app.updateState(patch, { sync: false });
        }
        this._lastOutfitRecordsRefreshAt = Date.now();
        this._lastOutfitRecordsRefreshOpenId = openId;
      } catch (error) {
        console.warn("[profile] refresh outfit records failed", serializeError(error));
      }
      return null;
    })().finally(() => {
      this._refreshOutfitRecordsPromise = null;
    });

    return this._refreshOutfitRecordsPromise;
  },

  async refreshTravelPlansCache() {
    const now = Date.now();
    const state = app.getState();
    const authState = (state && state.auth) || defaultState.auth;
    const openId = String(authState.openId || "").trim();

    if (this._refreshTravelPlansPromise) {
      return this._refreshTravelPlansPromise;
    }
    if (
      this._lastTravelPlansRefreshOpenId === openId &&
      this._lastTravelPlansRefreshAt &&
      now - this._lastTravelPlansRefreshAt < PROFILE_TRAVEL_PLAN_REFRESH_TTL_MS
    ) {
      return null;
    }

    this._refreshTravelPlansPromise = (async () => {
      if (!(app.globalData.cloudReady && openId)) {
        return null;
      }

      try {
        const remotePlans = await cloud.fetchTravelPlans(openId);
        if (Array.isArray(remotePlans)) {
          await app.updateState(
            {
              travelPlansCache: remotePlans
            },
            { sync: false }
          );
        }
        this._lastTravelPlansRefreshAt = Date.now();
        this._lastTravelPlansRefreshOpenId = openId;
      } catch (error) {
        console.warn("[profile] refresh travel plans failed", serializeError(error));
      }
      return null;
    })().finally(() => {
      this._refreshTravelPlansPromise = null;
    });

    return this._refreshTravelPlansPromise;
  },

  syncTabBar() {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar) {
      tabBar.setData({ selected: "/pages/profile/index" });
    }
  },

  syncPage() {
    const state = app.getState();
    const authState = state.auth || defaultState.auth;
    const userProfile = state.userProfile || defaultState.userProfile;
    const preferences = state.preferences || defaultState.preferences;
    const profileName = authState.isLoggedIn ? getDisplayNickname(userProfile) : "点击登录";
    const profileSizeText = authState.isLoggedIn
      ? (hasHeightWeight(userProfile) ? `${userProfile.height} / ${userProfile.weight}` : "点击输入身高体重")
      : "点击这里登录";
    const styleTag = preferences.style || userProfile.styleTag || defaultState.userProfile.styleTag;
    const profileGender = normalizeGender(userProfile.gender || defaultState.userProfile.gender);
    const stats = buildStats(state);
    const checkinTier = resolveCheckinTier(getProfileRecordCount(state));
    const userWardrobeItems = authState.isLoggedIn
      ? (Array.isArray(state.wardrobeItems) ? state.wardrobeItems : []).filter(
          (item) => item && !DEMO_WARDROBE_ITEM_IDS[item.id]
        )
      : [];
    const topWornItems = rankTopWornItems(userWardrobeItems, 3);
    const sceneSummary = summarizeScenePreferences(authState.isLoggedIn ? state.outfitRecords : []);
    const favoriteSceneLabel = PROFILE_SCENE_LABELS[sceneSummary.favoriteScene] || "";
    const tasteSummary = summarizeTasteProfile(authState.isLoggedIn ? state.tasteProfile : null);
    const budgetLedger = buildBudgetLedger(userWardrobeItems);
    const fitGuide = buildFitStylingGuide(authState.isLoggedIn ? userProfile : {});
    const styleDna = analyzeStyleDna(
      userWardrobeItems,
      authState.isLoggedIn ? state.outfitRecords : []
    );
    const cpwBoard = buildCpwLeaderboard(userWardrobeItems);

    this.setData({
      stats,
      checkinTier,
      topWornItems,
      favoriteSceneLabel,
      tasteSummary,
      budgetLedger,
      fitGuide,
      styleDna,
      cpwBoard,
      preferences: buildPreferences(state),
      isLoggedIn: !!authState.isLoggedIn,
      avatarText: getAvatarText(profileName),
      avatarUrl: String((authState.isLoggedIn && userProfile.avatarUrl) || "").trim() || DEFAULT_AVATAR_URL,
      profileName,
      profileGender,
      profileGenderIcon: getGenderIcon(profileGender),
      profileSizeText,
      profileStyleTag: styleTag
    });
  },

  async onCardTap(event) {
    const state = app.getState();
    if (!(state.auth && state.auth.isLoggedIn)) {
      await app.requireLoginAction();
      return;
    }

    const action = event.currentTarget.dataset.action;
    if (action === "coming-soon") {
      wx.showToast({
        title: "社区发布功能筹备中",
        icon: "none"
      });
      return;
    }

    const route = event.currentTarget.dataset.route;
    if (!route) {
      return;
    }

    wx.navigateTo({
      url: route
    });
  },

  openLoginSheet(profileState) {
    const userProfile = (profileState && profileState.userProfile) || {};

    this.setData({
      showLoginSheet: true,
      pendingNickname: isUserProfileCompleted(userProfile) ? userProfile.nickname : "",
      pendingAvatarUrl: userProfile.avatarUrl || DEFAULT_AVATAR_URL,
      pendingAvatarTempFilePath: ""
    });
  },

  onLoginPanelTap() {},

  onMeasurePanelTap() {},

  onPreferencePanelTap() {},

  onLoginCancel() {
    if (this.data.loginPending) {
      return;
    }

    this.setData({
      showLoginSheet: false,
      pendingNickname: "",
      pendingAvatarUrl: DEFAULT_AVATAR_URL,
      pendingAvatarTempFilePath: ""
    });
  },

  onChooseAvatar(event) {
    const avatarUrl = (event.detail && event.detail.avatarUrl) || "";

    if (!avatarUrl) {
      return;
    }

    this.setData({
      pendingAvatarUrl: avatarUrl,
      pendingAvatarTempFilePath: avatarUrl
    });
  },

  onNicknameInput(event) {
    this.setData({
      pendingNickname: (event.detail && event.detail.value) || ""
    });
  },

  onNicknameBlur(event) {
    this.setData({
      pendingNickname: (event.detail && event.detail.value) || ""
    });
  },

  openMeasureSheet(profileState) {
    const userProfile = (profileState && profileState.userProfile) || {};

    this.setData({
      showMeasureSheet: true,
      pendingHeight: stripUnit(userProfile.height, "cm"),
      pendingWeight: stripUnit(userProfile.weight, "kg")
    });
  },

  onMeasureCancel() {
    if (this.data.measurePending) {
      return;
    }

    this.setData({
      showMeasureSheet: false,
      pendingHeight: "",
      pendingWeight: ""
    });
  },

  onHeightInput(event) {
    this.setData({
      pendingHeight: String((event.detail && event.detail.value) || "").replace(/[^\d.]/g, "")
    });
  },

  onWeightInput(event) {
    this.setData({
      pendingWeight: String((event.detail && event.detail.value) || "").replace(/[^\d.]/g, "")
    });
  },

  async onMeasureConfirm() {
    if (this.data.measurePending) {
      return;
    }

    const height = normalizeMeasure(this.data.pendingHeight, "cm");
    const weight = normalizeMeasure(this.data.pendingWeight, "kg");

    if (!height || !weight) {
      wx.showToast({
        title: "请填写身高和体重",
        icon: "none"
      });
      return;
    }

    this.setData({ measurePending: true });

    try {
      await app.updateState({
        userProfile: {
          height,
          weight
        }
      });

      this.setData({
        showMeasureSheet: false,
        pendingHeight: "",
        pendingWeight: ""
      });

      this.syncPage();
      wx.showToast({
        title: "身高体重已更新",
        icon: "none"
      });
    } finally {
      this.setData({ measurePending: false });
    }
  },

  async requestLocationPermissionAfterLogin() {
    try {
      const settingResult = await getSetting();
      const authSetting = (settingResult && settingResult.authSetting) || {};

      if (authSetting["scope.userLocation"] === true) {
        try {
          await app.ensureReady();
          await require("../../utils/cloud").resolveAutoWeatherContext({
            force: true
          });
        } catch (error) {}
        return true;
      }

      const modalResult = await showConfirmModal({
        title: "开启定位权限",
        content: "用于天气和出行穿搭推荐",
        confirmText: "去授权",
        cancelText: "暂不"
      });

      if (!modalResult.confirm) {
        return false;
      }

      try {
        await authorizeLocation();
        try {
          await app.ensureReady();
          await require("../../utils/cloud").resolveAutoWeatherContext({
            force: true
          });
        } catch (error) {}
        wx.showToast({
          title: "定位权限已开启",
          icon: "none"
        });
        return true;
      } catch (error) {
        const openSettingModal = await showConfirmModal({
          title: "定位权限未开启",
          content: "请在设置中打开定位权限",
          confirmText: "打开设置",
          cancelText: "暂不"
        });

        if (!openSettingModal.confirm) {
          return false;
        }

        try {
          const settingOpenResult = await openSetting();
          const nextAuthSetting = (settingOpenResult && settingOpenResult.authSetting) || {};
          const granted = nextAuthSetting["scope.userLocation"] === true;

          if (granted) {
            try {
              await app.ensureReady();
              await require("../../utils/cloud").resolveAutoWeatherContext({
                force: true
              });
            } catch (error) {}
            wx.showToast({
              title: "定位权限已开启",
              icon: "none"
            });
          }

          return granted;
        } catch (openSettingError) {
          return false;
        }
      }
    } catch (error) {
      return false;
    }
  },

  async onHeroTap() {
    const state = app.getState();
    const isLoggedIn = !!(state.auth && state.auth.isLoggedIn);
    const profileCompleted = isUserProfileCompleted(state.userProfile);

    if (this.data.loginPending) {
      return;
    }

    if (isLoggedIn && profileCompleted) {
      return;
    }

    this.setData({ loginPending: true });

    try {
      if (!isLoggedIn) {
        const loginResult = await app.login();
        const nextState = (loginResult && loginResult.state) || state;
        const needsProfile = !isUserProfileCompleted(nextState.userProfile);

        if ((loginResult && loginResult.isNewUser) || needsProfile) {
          this.syncPage();
          this.openLoginSheet(nextState);
          return;
        }

        await this.requestLocationPermissionAfterLogin();
        this.syncPage();

        wx.showToast({
          title: "登录成功",
          icon: "none"
        });
        return;
      }

      this.openLoginSheet(state);
    } catch (error) {
      wx.showToast({
        title: isCloudAuthPermissionError(error) ? "云函数无调用权限" : "微信登录失败",
        icon: "none"
      });
    } finally {
      this.setData({ loginPending: false });
    }
  },

  async onLoginConfirm() {
    if (this.data.loginPending) {
      return;
    }

    const state = app.getState();
    const nickname = String(this.data.pendingNickname || "").trim();
    const avatarTempFilePath = this.data.pendingAvatarTempFilePath || "";

    if (!avatarTempFilePath) {
      wx.showToast({
        title: "请先选择头像",
        icon: "none"
      });
      return;
    }

    if (!nickname) {
      wx.showToast({
        title: "请填写昵称",
        icon: "none"
      });
      return;
    }

    this.setData({ loginPending: true });

    const styleTag =
      (state.preferences && state.preferences.style) ||
      (state.userProfile && state.userProfile.styleTag) ||
      defaultState.userProfile.styleTag;

    try {
      await app.loginFast({
        nickname,
        styleTag
      });

      this.setData({
        showLoginSheet: false,
        pendingNickname: "",
        pendingAvatarUrl: DEFAULT_AVATAR_URL,
        pendingAvatarTempFilePath: "",
        loginPending: false
      });

      this.syncPage();
      app
        .finishLoginSync({
          nickname,
          avatarTempFilePath,
          styleTag
        })
        .then(() => {
          this.syncPage();
          return this.requestLocationPermissionAfterLogin();
        })
        .catch((error) => {
          console.warn("[profile] finish login sync failed", serializeError(error));
        });

      if (!hasHeightWeight(app.getState().userProfile)) {
        wx.showToast({
          title: "请点击输入身高体重",
          icon: "none"
        });
        return;
      }

      wx.showToast({
        title: "登录成功",
        icon: "none"
      });
    } catch (error) {
      wx.showToast({
        title: isCloudAuthPermissionError(error) ? "云函数无调用权限" : "微信登录失败",
        icon: "none"
      });
    } finally {
      this.setData({ loginPending: false });
    }
  },

  async onGenderToggle() {
    if (!(await app.requireLoginAction())) {
      this.syncPage();
      return;
    }

    const state = app.getState();
    const currentGender = normalizeGender(
      (state.userProfile && state.userProfile.gender) || defaultState.userProfile.gender
    );
    const nextGender = currentGender === "male" ? "female" : "male";

    await app.updateState({
      userProfile: {
        gender: nextGender
      }
    });

    this.syncPage();
    wx.showToast({
      title: nextGender === "male" ? "已切换为男性" : "已切换为女性",
      icon: "none"
    });
  },

  async onHeightWeightTap() {
    const state = app.getState();
    if (!(state.auth && state.auth.isLoggedIn)) {
      await app.requireLoginAction();
      return;
    }

    this.openMeasureSheet(state);
  },

  async onPreferenceTap(event) {
    const key = event.currentTarget.dataset.key;

    if (key === "wardrobeCapacity") {
      return;
    }

    const state = app.getState();

    if (!(state.auth && state.auth.isLoggedIn)) {
      await app.requireLoginAction();
      return;
    }

    if (key === "style" || key === "temperature") {
      const options = preferenceOptions[key] || [];
      this.setData({
        showPreferenceSheet: true,
        preferenceSheetTitle: key === "style" ? "选择风格偏好" : "选择温度敏感",
        preferenceSheetKey: key,
        preferenceSheetValue:
          (state.preferences && state.preferences[key]) || defaultState.preferences[key] || "",
        preferenceSheetOptions: options
      });
      return;
      wx.showActionSheet({
        itemList: options,
        success: async (result) => {
          const nextValue = options[result.tapIndex];
          if (!nextValue) {
            return;
          }

          const patch = {
            preferences: {
              [key]: nextValue
            }
          };

          if (key === "style") {
            const nextScene = STYLE_SCENE_MAP[nextValue] || state.scene || "commute";
            patch.userProfile = {
              styleTag: nextValue
            };
            patch.scene = nextScene;
            patch.ootdFilter = sceneFilterMap[nextScene] || "all";
          }

          await app.updateState(patch);
          this.syncPage();
          wx.showToast({
            title: key === "style" ? "风格偏好已更新" : "温度敏感已更新",
            icon: "none"
          });
        }
      });
    }
  },

  onPreferenceSheetClose() {
    this.setData({
      showPreferenceSheet: false,
      preferenceSheetTitle: "",
      preferenceSheetKey: "",
      preferenceSheetValue: "",
      preferenceSheetOptions: []
    });
  },

  async onPreferenceOptionTap(event) {
    const key = String(this.data.preferenceSheetKey || "").trim();
    const nextValue = String(event.currentTarget.dataset.value || "").trim();
    const state = app.getState();

    if (!key || !nextValue) {
      return;
    }

    const patch = {
      preferences: {
        [key]: nextValue
      }
    };

    if (key === "style") {
      const nextScene = STYLE_SCENE_MAP[nextValue] || state.scene || "commute";
      patch.userProfile = {
        styleTag: nextValue
      };
      patch.scene = nextScene;
      patch.ootdFilter = sceneFilterMap[nextScene] || "all";
    }

    await app.updateState(patch);
    this.onPreferenceSheetClose();
    this.syncPage();
    wx.showToast({
      title: key === "style" ? "风格偏好已更新" : "温度敏感已更新",
      icon: "none"
    });
  },

  async onLogoutTap() {
    await app.resetState();
    this.syncPage();
    wx.showToast({
      title: "已退出登录",
      icon: "none"
    });

    wx.switchTab({
      url: "/pages/home/index"
    });
  }
});
