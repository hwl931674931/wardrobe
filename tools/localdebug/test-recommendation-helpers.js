"use strict";

const assert = require("node:assert/strict");
const { createHomeRecommendationHelpers } = require("../../miniprogram/pages/home/recommendation-helpers");

const helpers = createHomeRecommendationHelpers({
  homeScenes: {
    commute: {
      id: "commute",
      lookName: "默认通勤搭配",
      heroTop: "/assets/top.png",
      heroBottom: "/assets/bottom.png",
      heroDescription: "简约通勤"
    }
  },
  HOME_LOOK_SOURCE_AI: "ai",
  HOME_LOOK_SOURCE_USER: "user",
  HOME_RECOMMENDATION_STATUS_READY: "ready",
  HOME_RECOMMENDATION_STATUS_UNAVAILABLE: "unavailable",
  HOME_NO_RECOMMENDATION_COPY: "暂无可以推荐的穿搭单品，可手动搭配",
  HOME_RECOMMENDATION_CHECKING_TEXT: "推荐穿搭正在生成...",
  buildWardrobeMap: () => ({}),
  hasManualSelectionChange: (sel) => Boolean(sel && sel.changed),
  isHeroSlotHidden: () => false,
  isDressItem: () => false,
  getWardrobePreviewSource: (item) => (item && item.image) || "",
  buildWardrobeHeroDescription: (_s, _items, fallback) => fallback,
  buildWardrobeLookName: (_items, fallback) => fallback,
  findLatestSceneRecord: () => null,
  buildSavedSceneFromRecord: () => null,
  normalizeItemIdList: (v) => v || [],
  buildAiHeroScene: () => null
});

assert.equal(
  helpers.shouldShowHeroAiTips("ready", { changed: false }, { baseTopItemId: "t1", baseBottomItemId: "b1", showBottomSlot: true }),
  true
);
assert.equal(
  helpers.shouldShowHeroAiTips("ready", { changed: true }, { baseTopItemId: "t1", baseBottomItemId: "b1", showBottomSlot: true }),
  false
);

const emptySlot = helpers.buildHeroSlotViewSafe("top", null);
assert.equal(emptySlot.empty, true);
assert.equal(emptySlot.title, "添加上衣");

const filledSlot = helpers.buildHeroSlotViewSafe("bottom", { id: "b1", title: "直筒牛仔裤", image: "/assets/jeans.png" });
assert.equal(filledSlot.empty, false);
assert.equal(filledSlot.itemId, "b1");

const checking = helpers.buildHeroRecommendationViewStateSafe({}, { status: "checking" });
assert.equal(checking.heroActionDisabled, true);
assert.equal(checking.heroActionText, "检测中");

const unavailable = helpers.buildHeroRecommendationViewStateSafe({}, { status: "unavailable" });
assert.equal(unavailable.heroActionDisabled, true);
assert.equal(unavailable.heroRecommendationStatus, "unavailable");

console.log("test-recommendation-helpers passed");
