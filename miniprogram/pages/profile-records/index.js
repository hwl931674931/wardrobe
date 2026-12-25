const app = getApp();
const cloud = require("../../utils/cloud");
const { sceneFilterMap } = require("../../utils/data");

const PROFILE_RECORDS_REFRESH_TTL_MS = 60 * 1000;
const DELETE_ICON = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#B65454" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6"/><path d="M4 7h16"/><path d="M7 7l1 12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-12"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>'
)}`;

function padNumber(value) {
  return value < 10 ? `0${value}` : `${value}`;
}

function formatDateParts(value) {
  const timestamp = new Date(value || "").getTime();
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return {
      dateText: "\u672a\u77e5\u65e5\u671f",
      timeText: ""
    };
  }

  const date = new Date(timestamp);
  return {
    dateText: `${padNumber(date.getMonth() + 1)}.${padNumber(date.getDate())}`,
    timeText: `${padNumber(date.getHours())}:${padNumber(date.getMinutes())}`
  };
}

function getWardrobePreviewSource(item) {
  return String((item && (item.displayImage || item.cutoutImage || item.processedImage || item.image)) || "").trim();
}

function normalizeItemIdList(list) {
  return (Array.isArray(list) ? list : [])
    .map((itemId) => String(itemId || "").trim())
    .filter(Boolean);
}

function buildRecordMatchKeys(record) {
  const date = String((record && record.date) || "").trim();
  const sceneId = String((record && record.sceneId) || "").trim();
  const lookName = String((record && record.lookName) || "").trim();
  const topId = String((record && record.topId) || "").trim();
  const bottomId = String((record && record.bottomId) || "").trim();
  const extraItemIds = normalizeItemIdList(record && record.extraItemIds);
  const itemIds = normalizeItemIdList(record && record.itemIds);
  const keys = [];

  if (!(date && sceneId)) {
    return keys;
  }

  if (itemIds.length) {
    keys.push(`items:${date}::${sceneId}::${itemIds.join(",")}`);
  }

  if (topId || bottomId || extraItemIds.length) {
    keys.push(`slots:${date}::${sceneId}::${topId}::${bottomId}::${extraItemIds.join(",")}`);
  }

  if (!itemIds.length && !(topId || bottomId || extraItemIds.length) && lookName) {
    keys.push(`look:${date}::${sceneId}::${lookName}`);
  }

  return keys;
}

function buildAiRecommendationLookup(records) {
  return (Array.isArray(records) ? records : []).reduce((result, record) => {
    const source = String((record && record.source) || "").trim();
    const status = String((record && record.status) || "").trim();

    if (source !== "ai" || status === "unavailable") {
      return result;
    }

    buildRecordMatchKeys(record).forEach((key) => {
      result[key] = true;
    });
    return result;
  }, {});
}

function isAiRecommendedRecord(record, aiRecommendationLookup) {
  const source = String((record && record.source) || "").trim();

  if (source === "ai") {
    return true;
  }

  if (source) {
    return false;
  }

  return buildRecordMatchKeys(record).some((key) => aiRecommendationLookup[key]);
}

function buildRecordCards(state) {
  const wardrobeMap = (Array.isArray(state && state.wardrobeItems) ? state.wardrobeItems : []).reduce(
    (result, item) => {
      const id = String((item && item.id) || "").trim();
      if (id) {
        result[id] = item;
      }
      return result;
    },
    {}
  );
  const aiRecommendationLookup = buildAiRecommendationLookup(state && state.aiRecommendationRecords);
  const records = Array.isArray(state && state.outfitRecords) ? state.outfitRecords : [];
  const timeField = "savedAt";

  return records
    .slice()
    .sort(
      (left, right) =>
        new Date((right && right[timeField]) || 0).getTime() - new Date((left && left[timeField]) || 0).getTime()
    )
    .map((record, index) => {
      const sceneId = String((record && record.sceneId) || "").trim() || "commute";
      const itemIds = Array.isArray(record && record.itemIds) ? record.itemIds : [];
      const previewItems = itemIds
        .map((itemId) => wardrobeMap[String(itemId || "").trim()])
        .filter(Boolean)
        .slice(0, 3)
        .map((item) => ({
          id: String(item.id || "").trim(),
          title: String(item.title || "").trim() || "\u8863\u6a71\u5355\u54c1",
          image: getWardrobePreviewSource(item)
        }));
      const dateParts = formatDateParts(record && record[timeField]);

      return {
        id: String((record && record.id) || "").trim() || `outfit-record-${index}`,
        sceneId,
        lookName: String((record && record.lookName) || "").trim() || "\u672a\u547d\u540d\u642d\u914d",
        reason: String((record && record.reason) || "").trim(),
        dateText: dateParts.dateText,
        timeText: dateParts.timeText,
        previewItems,
        extraCount: Math.max(0, itemIds.length - previewItems.length),
        isAiRecommended: isAiRecommendedRecord(record, aiRecommendationLookup),
        canDelete: true
      };
    });
}

Page({
  data: {
    records: [],
    count: 0,
    deleteIcon: DELETE_ICON
  },

  onShow() {
    require("../../utils/theme").applyThemeToPage(this);
    this.syncPage();

    app
      .ensureReady()
      .then(() => this.refreshOutfitRecords())
      .then(() => this.syncPage())
      .catch((error) => {
        console.warn("[profile-records] background refresh failed", error);
      });
  },

  async refreshOutfitRecords() {
    const now = Date.now();
    const state = app.getState();
    const openId = String((state && state.auth && state.auth.openId) || "").trim();

    if (this._refreshOutfitRecordsPromise) {
      return this._refreshOutfitRecordsPromise;
    }
    if (
      this._lastOutfitRecordsRefreshOpenId === openId &&
      this._lastOutfitRecordsRefreshAt &&
      now - this._lastOutfitRecordsRefreshAt < PROFILE_RECORDS_REFRESH_TTL_MS
    ) {
      return null;
    }

    this._refreshOutfitRecordsPromise = (async () => {
      if (!(app.globalData.cloudReady && openId)) {
        return null;
      }

      try {
        const [remoteAiRecords, remoteOutfitRecords] = await Promise.all([
          cloud.fetchAiRecommendationRecords(openId, {
            caller: "profile-records.refreshOutfitRecords"
          }),
          cloud.fetchOutfitRecords(openId, {
            caller: "profile-records.refreshOutfitRecords"
          })
        ]);
        const patch = {};

        if (Array.isArray(remoteAiRecords)) {
          patch.aiRecommendationRecords = remoteAiRecords;
        }

        if (Array.isArray(remoteOutfitRecords)) {
          patch.outfitRecords = remoteOutfitRecords;
        }

        if (Object.keys(patch).length) {
          await app.updateState(patch, { sync: false });
        }
        this._lastOutfitRecordsRefreshAt = Date.now();
        this._lastOutfitRecordsRefreshOpenId = openId;
      } catch (error) {
        console.warn("[profile-records] refresh outfit records failed", error);
      }
      return null;
    })().finally(() => {
      this._refreshOutfitRecordsPromise = null;
    });

    return this._refreshOutfitRecordsPromise;
  },

  syncPage() {
    const state = app.getState();
    const records = buildRecordCards(state);
    const { summarizeMonthlyOutfits, calculateWearStreak } = require("../../utils/outfit-calendar");
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const rawRecords = Array.isArray(state && state.outfitRecords) ? state.outfitRecords : [];
    const summary = summarizeMonthlyOutfits(now.getFullYear(), now.getMonth() + 1, rawRecords);
    const wearStreak = calculateWearStreak(rawRecords, todayKey);
    this.setData({
      records,
      count: records.length,
      monthLoggedDays: summary.loggedDays,
      wearStreak,
      monthCoverageText: `${Math.round(summary.coverageRate * 100)}%`
    });
  },

  async onRecordTap(event) {
    const sceneId = String(event.currentTarget.dataset.scene || "").trim() || "commute";
    const lookName = String(event.currentTarget.dataset.look || "").trim();

    await app.updateState(
      {
        scene: sceneId,
        selectedLook: lookName,
        ootdFilter: sceneFilterMap[sceneId] || "all"
      },
      { sync: false }
    );

    wx.switchTab({
      url: "/pages/home/index"
    });
  },

  async onDeleteTap(event) {
    const recordId = String(event.currentTarget.dataset.id || "").trim();
    if (!recordId) {
      return;
    }

    const modalResult = await new Promise((resolve) => {
      wx.showModal({
        title: "\u5220\u9664\u8bb0\u5f55",
        content: "\u5220\u9664\u540e\u8fd9\u6761\u7a7f\u642d\u8bb0\u5f55\u5c06\u65e0\u6cd5\u6062\u590d\uff0c\u662f\u5426\u7ee7\u7eed\uff1f",
        confirmText: "\u5220\u9664",
        confirmColor: "#b65454",
        cancelText: "\u53d6\u6d88",
        success: resolve,
        fail() {
          resolve({
            confirm: false,
            cancel: true
          });
        }
      });
    });

    if (!modalResult.confirm) {
      return;
    }

    const currentState = app.getState();
    const nextRecords = (Array.isArray(currentState.outfitRecords) ? currentState.outfitRecords : []).filter(
      (record) => String((record && record.id) || "").trim() !== recordId
    );

    await app.updateState({
      outfitRecords: nextRecords
    });

    this.syncPage();
    wx.showToast({
      title: "\u5df2\u5220\u9664",
      icon: "none"
    });
  }
});
