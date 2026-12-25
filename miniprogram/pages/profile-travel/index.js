const app = getApp();
const cloud = require("../../utils/cloud");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function isGuestTravelPlan(plan) {
  const planId = String((plan && plan.id) || "").trim();
  const weatherBadge = String((plan && plan.weatherBadge) || "").trim();
  return planId.indexOf("guest-trip-") === 0 || weatherBadge === "Demo";
}

function getRealTravelPlans(plans) {
  return (Array.isArray(plans) ? plans : []).filter((plan) => plan && !isGuestTravelPlan(plan));
}

function sortTravelPlans(plans) {
  return clone(plans || []).sort((left, right) => {
    const leftDate = String((left && left.startDate) || "9999-12-31");
    const rightDate = String((right && right.startDate) || "9999-12-31");

    if (leftDate !== rightDate) {
      return leftDate.localeCompare(rightDate);
    }

    return String((left && left.title) || "").localeCompare(String((right && right.title) || ""));
  });
}

function buildProgress(plan) {
  const packingItems = Array.isArray(plan && plan.packingItems) ? plan.packingItems : [];
  const packing = plan && plan.packing ? plan.packing : {};
  const checkedCount = packingItems.filter((item) => packing[item.id]).length;
  const total = packingItems.length;

  return {
    checkedCount,
    total,
    progressText: total ? `${checkedCount} / ${total}` : "0 / 0"
  };
}

function buildTravelCards(plans) {
  return sortTravelPlans(plans).map((plan) => {
    const progress = buildProgress(plan);
    const dayCount = Array.isArray(plan.days) && plan.days.length ? plan.days.length : 0;

    return {
      id: String(plan.id || "").trim(),
      title: String(plan.title || "").trim() || "未命名旅行计划",
      duration: String(plan.duration || "").trim() || "待补充日期",
      weather: String(plan.weather || "").trim() || "天气待更新",
      dayCountText: dayCount ? `${dayCount} 天行程` : "待补充",
      progressText: progress.progressText
    };
  });
}

Page({
  data: {
    items: [],
    count: 0
  },

  onShow() {
    require("../../utils/theme").applyThemeToPage(this);
    this.syncPage({ preferCache: true }).catch((error) => {
      console.warn("[profile-travel] local sync failed", error);
    });

    app
      .ensureReady()
      .then(() => this.syncPage())
      .catch((error) => {
        console.warn("[profile-travel] background sync failed", error);
      });
  },

  async syncPage(options = {}) {
    const state = app.getState();
    let plans = getRealTravelPlans(state.travelPlansCache);

    if (!options.preferCache && app.globalData.cloudReady && state.auth && state.auth.openId) {
      try {
        const remotePlans = await cloud.fetchTravelPlans(state.auth.openId);
        if (Array.isArray(remotePlans)) {
          plans = getRealTravelPlans(remotePlans);
          await app.updateState(
            {
              travelPlansCache: clone(remotePlans)
            },
            { sync: false }
          );
        }
      } catch (error) {}
    }

    const items = buildTravelCards(plans);
    this.setData({
      items,
      count: items.length
    });
  },

  async onTravelTap(event) {
    const tripId = String(event.currentTarget.dataset.id || "").trim();
    if (!tripId) {
      return;
    }

    await app.updateState(
      {
        travelPlanTargetId: tripId
      },
      { sync: false }
    );

    wx.switchTab({
      url: "/pages/travel/index"
    });
  },

  async onOpenTravelTab() {
    await app.updateState(
      {
        travelPlanTargetId: ""
      },
      { sync: false }
    );

    wx.switchTab({
      url: "/pages/travel/index"
    });
  }
});
