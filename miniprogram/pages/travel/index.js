const app = getApp();
const cloud = require("../../utils/cloud");
const { travelPlan, defaultState, defaultCloudImages } = require("../../utils/data");
const { showNativeShareMenu, getShareAppMessage, getShareTimeline } = require("../../utils/share");
const { resolveDisplaySubCategory } = require("../../utils/item-display");

const FORECAST_DAY_LIMIT = 7;
const PICKER_MAX_DATE = "2099-12-31";
const TRAVEL_PLAN_REFRESH_TTL_MS = 3 * 60 * 1000;
const DEFAULT_REGION = ["上海市", "上海市", "黄浦区"];
const OUTFIT_IMAGES = {
  hot: defaultCloudImages.mintSuitSet,
  warm: defaultCloudImages.blackVelvetDress,
  mild: defaultCloudImages.freshOfficeLook,
  cool: defaultCloudImages.creamKnitCardigan,
  cold: defaultCloudImages.taupeMidiSkirt,
  rain: defaultCloudImages.creamKnitCardigan
};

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

function toDate(dateString) {
  return new Date(`${dateString}T00:00:00`);
}

function formatDate(date) {
  return `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}-${padNumber(date.getDate())}`;
}

function addDays(dateString, days) {
  const nextDate = toDate(dateString);
  nextDate.setDate(nextDate.getDate() + days);
  return formatDate(nextDate);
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

function getForecastHorizonEnd() {
  return addDays(getTodayString(), FORECAST_DAY_LIMIT - 1);
}

function formatDateLabel(dateString) {
  const current = toDate(dateString);
  if (Number.isNaN(current.getTime())) {
    return dateString;
  }

  return `${padNumber(current.getMonth() + 1)}.${padNumber(current.getDate())}`;
}

function getTripDayCount(startDate, endDate) {
  const start = toDate(startDate);
  const end = toDate(endDate);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 1;
  }

  const diff = Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
  return Math.max(diff + 1, 1);
}

function isCountyLevelName(name) {
  const text = String(name || "").trim();
  if (!text || text === "市辖区") {
    return false;
  }

  if (/区$/.test(text) && !/林区$/.test(text)) {
    return false;
  }

  return /(县|自治县|旗|自治旗|林区|特区|市)$/.test(text);
}

function getDestinationName(region) {
  const values = Array.isArray(region) ? region : [];
  const province = String(values[0] || DEFAULT_REGION[0]).trim() || DEFAULT_REGION[0];
  const city = String(values[1] || province).trim() || province;
  const district = String(values[2] || "").trim();

  if (isCountyLevelName(district)) {
    return district;
  }

  if (city === "市辖区" || city === "直辖县级行政区划") {
    return province;
  }

  return city;
}

function createEmptyTripForm() {
  const today = getTodayString();
  const defaultEndDate = addDays(today, Math.min(2, FORECAST_DAY_LIMIT - 1));

  return {
    region: clone(DEFAULT_REGION),
    city: getDestinationName(DEFAULT_REGION),
    startDate: today,
    endDate: defaultEndDate
  };
}

function getBaseTravelPlan() {
  return Object.assign({}, clone(travelPlan), {
    city: "",
    startDate: "",
    endDate: "",
    currentDay: "1",
    importedTravelLook: "",
    importedDayId: "",
    packing: clone(defaultState.packing)
  });
}

function createGuestTravelPlans() {
  return [
    Object.assign({}, getBaseTravelPlan(), {
      id: "guest-trip-sanya",
      title: "\u4e09\u4e9a 5 \u65e5\u6e38",
      city: "\u4e09\u4e9a",
      startDate: "2026-05-01",
      endDate: "2026-05-05",
      duration: "05.01 - 05.05 \u00b7 5\u59294\u665a",
      weather: "26\u00b0C~31\u00b0C \u6674 / \u591a\u4e91",
      weatherBadge: "示例",
      currentDay: "1",
      days: [
        {
          id: "1",
          label: "第1天",
          date: "2026-05-01",
          weather: "26\u00b0C~30\u00b0C \u6674",
          title: "",
          image: "",
          outfitItemIds: []
        },
        {
          id: "2",
          label: "第2天",
          date: "2026-05-02",
          weather: "27\u00b0C~31\u00b0C \u591a\u4e91",
          title: "",
          image: "",
          outfitItemIds: []
        },
        {
          id: "3",
          label: "第3天",
          date: "2026-05-03",
          weather: "26\u00b0C~29\u00b0C \u9635\u96e8",
          title: "",
          image: "",
          outfitItemIds: []
        },
        {
          id: "4",
          label: "第4天",
          date: "2026-05-04",
          weather: "25\u00b0C~30\u00b0C \u6674",
          title: "",
          image: "",
          outfitItemIds: []
        },
        {
          id: "5",
          label: "第5天",
          date: "2026-05-05",
          weather: "26\u00b0C~30\u00b0C \u591a\u4e91",
          title: "",
          image: "",
          outfitItemIds: []
        }
      ],
      packingItems: [
        { id: "toiletries", label: "\u62a4\u80a4\u54c1\u5206\u88c5\u74f6" },
        { id: "sunscreen", label: "\u9632\u6652\u55b7\u96fe SPF50+" },
        { id: "documents", label: "\u8bc1\u4ef6\u4e0e\u5145\u7535\u5b9d" },
        { id: "swimwear", label: "\u6cf3\u8863\u4e0e\u9632\u6c34\u6536\u7eb3\u888b" },
        { id: "sandals", label: "\u6c99\u6ee9\u51c9\u978b\u4e0e\u5907\u7528\u62d6\u978b" }
      ],
      packing: Object.assign({}, clone(defaultState.packing), {
        toiletries: true,
        sunscreen: true,
        documents: true,
        swimwear: false,
        sandals: false
      }),
      importedTravelLook: "",
      importedDayId: ""
    })
  ];
}

function isGuestTravelPlan(plan) {
  return String((plan && plan.id) || "").trim().indexOf("guest-trip-") === 0;
}

function shouldUseGuestTravelPlans(state = app.getState()) {
  const authState = (state && state.auth) || {};
  return !(authState.isLoggedIn || String(authState.openId || "").trim());
}

function getDisplayableLocalTravelPlans(localTravelPlans, state = app.getState()) {
  const plans = Array.isArray(localTravelPlans) ? localTravelPlans.filter(Boolean) : [];
  if (!plans.length) {
    return [];
  }

  if (shouldUseGuestTravelPlans(state)) {
    return plans;
  }

  return plans.filter((plan) => !isGuestTravelPlan(plan));
}

function getDisplayCity(city) {
  const raw = String(city || "").trim();
  return raw.replace(/特别行政区|维吾尔自治区|回族自治区|壮族自治区|自治区|省|市/g, "") || raw;
}

function parseTemperature(value) {
  const matched = String(value || "").match(/-?\d+/);
  return matched ? Number(matched[0]) : null;
}

function isDateWithinForecastRange(dateString) {
  const date = String(dateString || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  return date >= getTodayString() && date <= getForecastHorizonEnd();
}

function isForecastUnavailable(forecast) {
  return String((forecast && forecast.weather) || "").trim() === "暂无预告";
}

function buildUnavailableForecast(date) {
  const templateDay = travelPlan.days[0] || {};

  return {
    date,
    week: "",
    weather: "暂无预告",
    highest: "",
    lowest: "",
    temperature: "",
    tips: "所选行程已超出近 7 日预报范围，先备几套柔和百搭的基础穿搭。",
    image: templateDay.image || OUTFIT_IMAGES.mild
  };
}

function normalizeForecastTimeline(startDate, endDate, forecastList) {
  const totalDays = getTripDayCount(startDate, endDate);
  const dateList = Array.from({ length: totalDays }, (_, index) => addDays(startDate, index));
  const incoming = Array.isArray(forecastList) ? forecastList : [];
  const startWithinForecastRange = isDateWithinForecastRange(startDate);
  const forecastMap = incoming.reduce((result, item) => {
    const key = String(item && item.date ? item.date : "").trim();
    if (key) {
      result[key] = item;
    }
    return result;
  }, {});

  return dateList.map((date) => {
    const source =
      startWithinForecastRange && isDateWithinForecastRange(date) && forecastMap[date]
        ? forecastMap[date]
        : buildUnavailableForecast(date);

    return Object.assign({}, source, {
      date
    });
  });
}

function isRainyWeather(weather) {
  return /雨|雷|雪/.test(String(weather || ""));
}

function buildDayWeather(forecast) {
  if (isForecastUnavailable(forecast)) {
    return "暂无预告";
  }

  const lowest = parseTemperature(forecast.lowest || forecast.temperature);
  const highest = parseTemperature(forecast.highest || forecast.temperature);
  const weather = String(forecast.weather || "").trim() || "天气待更新";

  if (highest === null || lowest === null) {
    return weather;
  }

  return `${lowest}°C~${highest}°C ${weather}`;
}

function buildTripWeatherSummary(forecastList) {
  const highs = forecastList
    .map((item) => parseTemperature(item.highest || item.temperature))
    .filter((item) => item !== null);
  const lows = forecastList
    .map((item) => parseTemperature(item.lowest || item.temperature))
    .filter((item) => item !== null);
  const conditions = [];

  forecastList.forEach((item) => {
    const weather = String(item.weather || "").trim();
    if (weather && conditions.indexOf(weather) < 0) {
      conditions.push(weather);
    }
  });

  if (!highs.length || !lows.length) {
    return "暂无预告";
  }

  const tempText = `${Math.min.apply(null, lows)}°C~${Math.max.apply(null, highs)}°C`;
  const hasUnavailableForecast = forecastList.some((item) => isForecastUnavailable(item));
  const weatherText = hasUnavailableForecast
    ? "部分日期暂未更新"
    : conditions.slice(0, 2).join(" / ") || "温柔出行";

  return `${tempText} ${weatherText}`;
}

function buildPackingItems(forecastList) {
  const items = [
    { id: "toiletries", label: "护肤品分装瓶" },
    { id: "documents", label: "证件与充电宝" },
    { id: "changing", label: "换洗内搭与睡衣" }
  ];
  const highs = forecastList
    .map((item) => parseTemperature(item.highest || item.temperature))
    .filter((item) => item !== null);
  const lows = forecastList
    .map((item) => parseTemperature(item.lowest || item.temperature))
    .filter((item) => item !== null);
  const maxHigh = highs.length ? Math.max.apply(null, highs) : 26;
  const minLow = lows.length ? Math.min.apply(null, lows) : 18;
  const hasRain = forecastList.some((item) => isRainyWeather(item.weather));

  if (maxHigh >= 26) {
    items.push({ id: "sunscreen", label: "防晒喷雾 SPF50+" });
  }
  if (minLow <= 18) {
    items.push({ id: "outerwear", label: "薄外套或针织开衫" });
  }
  if (hasRain) {
    items.push({ id: "umbrella", label: "折叠伞与防水收纳袋" });
  }

  return items;
}

function buildPackingState(packingItems) {
  return packingItems.reduce((result, item) => {
    result[item.id] = item.id === "toiletries" || item.id === "sunscreen";
    return result;
  }, Object.assign({}, defaultState.packing));
}

function buildTravelPlanFromForm(form, forecastList, existingCount) {
  const timeline = normalizeForecastTimeline(form.startDate, form.endDate, forecastList);
  const dayCount = timeline.length;
  const cityLabel = getDisplayCity(form.city);
  const days = timeline.map((forecast, index) => ({
    id: String(index + 1),
    label: `第${index + 1}天`,
    date: forecast.date,
    weather: buildDayWeather(forecast),
    title: "",
    image: "",
    outfitItemIds: []
  }));
  const packingItems = buildPackingItems(timeline);
  const packing = buildPackingState(packingItems);
  const title =
    existingCount > 0
      ? `${cityLabel} ${dayCount} 日旅行 ${existingCount + 1}`
      : `${cityLabel} ${dayCount} 日旅行`;

  return Object.assign({}, getBaseTravelPlan(), {
    title,
    city: form.city,
    startDate: form.startDate,
    endDate: form.endDate,
    duration: `${formatDateLabel(form.startDate)} - ${formatDateLabel(form.endDate)} · ${dayCount}天${Math.max(dayCount - 1, 0)}晚`,
    weather: buildTripWeatherSummary(timeline),
    weatherBadge: "Ongoing",
    days,
    packingItems,
    packing,
    currentDay: "1",
    importedTravelLook: "",
    importedDayId: ""
  });
}

function getSortableDate(plan) {
  const date = String((plan && plan.startDate) || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "9999-12-31";
}

function sortTravelPlans(plans) {
  return clone(plans || []).sort((left, right) => {
    const dateCompare = getSortableDate(left).localeCompare(getSortableDate(right));
    if (dateCompare !== 0) {
      return dateCompare;
    }

    return String(left.title || "").localeCompare(String(right.title || ""));
  });
}

function normalizeWeatherBadge(value) {
  const badge = String(value || "").trim();
  return badge === "进行中" ? "Ongoing" : badge;
}

function normalizeTripSource(tripSource) {
  const nextTrip = Object.assign({}, getBaseTravelPlan(), clone(tripSource || {}));
  nextTrip.weatherBadge = normalizeWeatherBadge(nextTrip.weatherBadge) || travelPlan.weatherBadge;
  nextTrip.days =
    Array.isArray(nextTrip.days) && nextTrip.days.length ? nextTrip.days : clone(travelPlan.days);
  nextTrip.packingItems =
    Array.isArray(nextTrip.packingItems) && nextTrip.packingItems.length
      ? nextTrip.packingItems
      : clone(travelPlan.packingItems);
  nextTrip.packing = Object.assign({}, defaultState.packing, nextTrip.packing || {});
  return nextTrip;
}

function buildTripProgress(tripSource) {
  const nextTrip = normalizeTripSource(tripSource);
  const packingItems = nextTrip.packingItems.map((item) =>
    Object.assign({}, item, {
      checked: !!nextTrip.packing[item.id]
    })
  );
  const checkedCount = packingItems.filter((item) => item.checked).length;
  const total = packingItems.length;
  const percent = total ? Math.round((checkedCount / total) * 100) : 0;

  return {
    packingItems,
    checkedCount,
    total,
    percent,
    progressText: `${percent}%`,
    progressCount: `${checkedCount} / ${total}`
  };
}

function buildTripCards(travelPlans) {
  return (travelPlans || []).map((plan) => {
    const progress = buildTripProgress(plan);
    return Object.assign({}, plan, {
      progressText: progress.progressText,
      progressCount: progress.progressCount
    });
  });
}

function showEditableModal(options) {
  return new Promise((resolve) => {
    wx.showModal(
      Object.assign({}, options, {
        editable: true,
        success: resolve,
        fail() {
          resolve({
            confirm: false,
            cancel: true,
            content: ""
          });
        }
      })
    );
  });
}

function createPackingItemId(label) {
  const normalized = String(label || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `pack-${normalized || "item"}-${Date.now()}`;
}

function createStablePackingItemId(label, index = 0) {
  const normalized = String(label || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `pack-${normalized || "item"}${index > 0 ? `-${index + 1}` : ""}`;
}

function buildSelectedWardrobePackingItems(days, wardrobeMap) {
  const groupedByItemId = {};
  const seenCountMap = {};

  (Array.isArray(days) ? days : []).forEach((day, index) => {
    const dayLabel = String((day && day.label) || "").trim() || `第${index + 1}天`;

    normalizeIdList(day && day.outfitItemIds).forEach((itemId) => {
      const wardrobeItem = wardrobeMap[itemId];
      if (!wardrobeItem) {
        return;
      }

      const label = String((wardrobeItem && wardrobeItem.title) || "").trim() || "未命名单品";
      if (!groupedByItemId[itemId]) {
        groupedByItemId[itemId] = {
          label,
          dayLabels: []
        };
      }

      if (groupedByItemId[itemId].dayLabels.indexOf(dayLabel) < 0) {
        groupedByItemId[itemId].dayLabels.push(dayLabel);
      }
    });
  });

  return Object.keys(groupedByItemId).map((itemId) => {
    const entry = groupedByItemId[itemId];
    const key = String(entry.label || "").trim().toLowerCase();
    const currentCount = seenCountMap[key] || 0;
    seenCountMap[key] = currentCount + 1;

    return {
      id: createStablePackingItemId(entry.label, currentCount),
      label: entry.label,
      reason: `生成自旅行穿搭：${entry.dayLabels.join(" / ")}`
    };
  });
}

function mergePackingItems(primaryItems, secondaryItems) {
  const seenMap = {};

  return []
    .concat(Array.isArray(primaryItems) ? primaryItems : [])
    .concat(Array.isArray(secondaryItems) ? secondaryItems : [])
    .filter((item) => {
      const label = String((item && item.label) || "").trim();
      const key = label.toLowerCase();
      if (!key || seenMap[key]) {
        return false;
      }

      seenMap[key] = true;
      return true;
    });
}

function buildPackingStateFromAiItems(items, previousPacking, previousItems) {
  const checkedByLabelMap = {};

  (Array.isArray(previousItems) ? previousItems : []).forEach((item) => {
    const label = String((item && item.label) || "").trim().toLowerCase();
    const itemId = String((item && item.id) || "").trim();
    if (!label || !itemId) {
      return;
    }

    checkedByLabelMap[label] = !!(previousPacking && previousPacking[itemId]);
  });

  return (Array.isArray(items) ? items : []).reduce((result, item) => {
    result[item.id] = !!checkedByLabelMap[String(item.label || "").trim().toLowerCase()];
    return result;
  }, Object.assign({}, defaultState.packing));
}

function isTravelWardrobePackingItem(item) {
  const reason = String((item && item.reason) || "").trim();
  return (
    reason.indexOf("生成自旅行穿搭：") === 0 ||
    reason.indexOf("来自旅行穿搭：") === 0 ||
    reason.indexOf("已选穿搭：") === 0
  );
}

function getUserWardrobeItems(state) {
  const authState = (state && state.auth) || {};
  if (!authState.isLoggedIn) {
    return [];
  }

  return Array.isArray(state && state.wardrobeItems) ? state.wardrobeItems.filter(Boolean) : [];
}

function getWardrobePreviewSource(item) {
  return String(
    (item && (item.displayImage || item.cutoutImage || item.processedImage || item.image || item.sourceImage)) || ""
  ).trim();
}

function normalizeIdList(value) {
  return (Array.isArray(value) ? value : [])
    .map((item) => String(item || "").trim())
    .filter(Boolean);
}

function normalizePendingTravelLookImport(value) {
  if (!value || typeof value !== "object") {
    return null;
  }

  const topId = String(value.topId || "").trim();
  const bottomId = String(value.bottomId || "").trim();
  const extraItemIds = normalizeIdList(value.extraItemIds);
  const itemIds = normalizeIdList(
    Array.isArray(value.itemIds) && value.itemIds.length ? value.itemIds : [topId, bottomId].concat(extraItemIds)
  );

  if (!itemIds.length) {
    return null;
  }

  return {
    source: String(value.source || "").trim(),
    sceneId: String(value.sceneId || "").trim(),
    lookName: String(value.lookName || "").trim(),
    reason: String(value.reason || "").trim(),
    image: String(value.image || "").trim(),
    topId,
    bottomId,
    extraItemIds,
    itemIds,
    createdAt: String(value.createdAt || "").trim()
  };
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

function buildTravelDayCard(day, wardrobeMap) {
  const nextDay = Object.assign({}, day || {});
  const outfitItemIds = normalizeIdList(nextDay.outfitItemIds);
  const outfitItems = outfitItemIds.map((itemId) => wardrobeMap[itemId]).filter(Boolean);
  const previewItems = outfitItems.slice(0, 2);
  const titles = outfitItems
    .map((item) => String((item && item.title) || "").trim())
    .filter(Boolean)
    .slice(0, 3);
  const missingSelection = outfitItemIds.length > 0 && !outfitItems.length;

  return Object.assign({}, nextDay, {
    outfitItemIds,
    hasOutfit: outfitItems.length > 0,
    primaryImage: getWardrobePreviewSource(previewItems[0]) || String(nextDay.image || "").trim(),
    secondaryImage: getWardrobePreviewSource(previewItems[1]),
    selectionCount: outfitItems.length,
    extraCount: Math.max(0, outfitItems.length - 2),
    displayTitle: outfitItems.length
      ? titles.join(" + ")
      : missingSelection
        ? "原搭配单品已失效，请重新挑选"
        : "轻点从衣橱挑选当天搭配"
  });
}

function applyTravelDayFallback(card, day) {
  const nextCard = Object.assign({}, card || {});
  const sourceDay = day || {};

  if (!String(nextCard.primaryImage || "").trim() && String(sourceDay.image || "").trim()) {
    nextCard.primaryImage = String(sourceDay.image || "").trim();
  }

  if (!nextCard.hasOutfit && String(sourceDay.title || "").trim()) {
    nextCard.displayTitle = String(sourceDay.title || "").trim();
  }

  return nextCard;
}

function buildTravelImportPatch(tripSource, importedLook, dayId) {
  const trip = normalizeTripSource(tripSource);
  const nextImport = normalizePendingTravelLookImport(importedLook);

  if (!trip.days.length || !nextImport) {
    return null;
  }

  const targetDayId = trip.days.some((day) => String(day.id) === String(dayId || "").trim())
    ? String(dayId || "").trim()
    : String((trip.days[0] && trip.days[0].id) || "1");

  return {
    currentDay: targetDayId,
    importedTravelLook: nextImport,
    importedDayId: targetDayId,
    days: trip.days.map((day) =>
      String(day.id) === targetDayId
        ? Object.assign({}, day, {
            outfitItemIds: nextImport.itemIds,
            title: nextImport.lookName || day.title || "",
            image: nextImport.image || day.image || ""
          })
        : day
    )
  };
}

function buildWardrobePickerItems(items, selectedIds, keyword = "") {
  const selectedIdMap = normalizeIdList(selectedIds).reduce((result, itemId) => {
    result[itemId] = true;
    return result;
  }, {});
  const searchKeyword = normalizeSearchKeyword(keyword);

  return (Array.isArray(items) ? items : [])
    .map((item) => {
      const id = String((item && item.id) || "").trim();
      const image = getWardrobePreviewSource(item);
      if (!id || !image) {
        return null;
      }

      return {
        id,
        image,
        title: String((item && item.title) || "").trim() || "未命名单品",
        // ⚠️ 原写法是 `item.kind || item.subCategory` —— 顺序反了，kind 是英文枚举
        // （Top/Bottom/…/Transfer）且几乎总有值，于是 subCategory 永远轮不到，
        // 选衣橱弹层里必然显示英文。改为展示专用字段，kind 保留给搜索用。
        kind: String((item && (item.kind || item.subCategory)) || "").trim(),
        displaySubCategory: resolveDisplaySubCategory(item),
        checked: !!selectedIdMap[id]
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

Page({
  data: {
    topBlankPaddingTop: getStatusBarHeight() + 18,
    hasTrip: false,
    trip: getBaseTravelPlan(),
    tripId: "",
    currentTripIndex: 0,
    tripCards: [],
    travelPlans: [],
    currentDay: "1",
    progressText: "0%",
    progressCount: "0 / 0",
    swipedPackKey: "",
    showUndoDeleteBar: false,
    undoDeleteTitle: "",
    packingItems: [],
    dayCards: [],
    showCreateForm: false,
    createPending: false,
    generatePending: false,
    formMode: "create",
    editingTripId: "",
    createForm: createEmptyTripForm(),
    createTripDays: 3,
    today: getTodayString(),
    pickerMaxDate: PICKER_MAX_DATE,
    showWardrobePicker: false,
    wardrobePickerDayId: "",
    wardrobePickerDayLabel: "",
    wardrobePickerItems: [],
    wardrobePickerSelectedIds: [],
    wardrobePickerKeyword: ""
  },

  onLoad() {
    showNativeShareMenu();
  },

  onShareAppMessage() {
    return getShareAppMessage("travel");
  },

  onShareTimeline() {
    return getShareTimeline("travel");
  },

  persistTravelPlansCache(plans) {
    if (this._suppressTravelPlansCachePersist) {
      return;
    }

    app.updateState(
      {
        travelPlansCache: clone(plans || [])
      },
      { sync: false }
    ).catch(() => {});
  },

  onShow() {
    require("../../utils/theme").applyThemeToPage(this);
    const state = app.getState();
    const localTravelPlans = getDisplayableLocalTravelPlans(this.localTravelPlans, state);
    if (localTravelPlans.length) {
      this.localTravelPlans = clone(localTravelPlans);
    } else if (shouldUseGuestTravelPlans(state)) {
      this.localTravelPlans = createGuestTravelPlans();
    } else {
      this.localTravelPlans = [];
    }
    this.syncTabBar();
    this.syncPage({
      preferCache: true,
      skipPendingImport: true
    }).catch((error) => {
      console.warn("[travel] local sync failed", error);
    });

    app
      .ensureReady()
      .then(() => this.syncPage())
      .then(() => this.syncTabBar())
      .catch((error) => {
        console.warn("[travel] background refresh failed", error);
      });
  },

  onHide() {
    this.syncTabBarVisibility(false);
    this.commitPendingTripDeletion();
  },

  onUnload() {
    this.syncTabBarVisibility(false);
    this.commitPendingTripDeletion();
  },

  syncTabBar() {
    this.syncTabBarVisibility(!!this.data.showWardrobePicker);
  },

  syncTabBarVisibility(hidden = false) {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar) {
      tabBar.setData({
        selected: "/pages/travel/index",
        hidden: !!hidden
      });
    }
  },

  canUseTravelPlanCloud() {
    const state = app.getState();
    return !!(app.globalData.cloudReady && state.auth && state.auth.openId);
  },

  syncEmptyTripView() {
    const state = app.getState();
    const localTravelPlans = getDisplayableLocalTravelPlans(this.localTravelPlans, state);
    this.setData({
      hasTrip: false,
      trip: getBaseTravelPlan(),
      tripId: "",
      currentTripIndex: 0,
      tripCards: [],
      travelPlans: this.canUseTravelPlanCloud()
        ? []
        : clone(
            localTravelPlans.length
              ? localTravelPlans
              : shouldUseGuestTravelPlans(state)
                ? createGuestTravelPlans()
                : []
          ),
      currentDay: "1",
      progressText: "0%",
      progressCount: "0 / 0",
      swipedPackKey: "",
      showUndoDeleteBar: false,
      undoDeleteTitle: "",
      packingItems: [],
      dayCards: [],
      showWardrobePicker: false,
      wardrobePickerDayId: "",
      wardrobePickerDayLabel: "",
      wardrobePickerItems: [],
      wardrobePickerSelectedIds: [],
      wardrobePickerKeyword: ""
    });
    this.syncTabBarVisibility(false);
    this.persistTravelPlansCache([]);
  },

  closeWardrobePicker() {
    this.setData({
      showWardrobePicker: false,
      wardrobePickerDayId: "",
      wardrobePickerDayLabel: "",
      wardrobePickerItems: [],
      wardrobePickerSelectedIds: [],
      wardrobePickerKeyword: ""
    });
    this.syncTabBarVisibility(false);
  },

  setActiveTrip(travelPlans, activeTripId, state = app.getState()) {
    const sortedPlans = sortTravelPlans(travelPlans);
    if (!sortedPlans.length) {
      this.syncEmptyTripView();
      return;
    }

    const requestedIndex = sortedPlans.findIndex((item) => item.id === activeTripId);
    const currentTripIndex = requestedIndex >= 0 ? requestedIndex : 0;
    const baseTrip = normalizeTripSource(sortedPlans[currentTripIndex]);
    const currentDay = String(baseTrip.currentDay || state.travelDay || "1");
    const progress = buildTripProgress(baseTrip);
    const wardrobeMap = buildWardrobeMap(getUserWardrobeItems(state));
    const dayCards = baseTrip.days.map((day) =>
      applyTravelDayFallback(buildTravelDayCard(day, wardrobeMap), day)
    );

    this.setData({
      hasTrip: true,
      travelPlans: sortedPlans,
      tripCards: buildTripCards(sortedPlans),
      tripId: baseTrip.id || "",
      currentTripIndex,
      trip: Object.assign({}, baseTrip, {
        currentDay
      }),
      currentDay,
      progressText: progress.progressText,
      progressCount: progress.progressCount,
      swipedPackKey: "",
      packingItems: progress.packingItems,
      dayCards,
      showWardrobePicker: false,
      wardrobePickerDayId: "",
      wardrobePickerDayLabel: "",
      wardrobePickerItems: [],
      wardrobePickerSelectedIds: [],
      wardrobePickerKeyword: ""
    });
    this.syncTabBarVisibility(false);

    if (!this.canUseTravelPlanCloud()) {
      this.localTravelPlans = clone(sortedPlans);
    }
    this.persistTravelPlansCache(sortedPlans);
  },

  async syncPage(options = {}) {
    const preferCache = !!options.preferCache;
    const skipPendingImport = !!options.skipPendingImport;
    const state = app.getState();
    const requestedTripId = String((state && state.travelPlanTargetId) || this.data.tripId || "").trim();
    const cachedTravelPlans = Array.isArray(state && state.travelPlansCache) ? state.travelPlansCache : [];
    const localTravelPlans = getDisplayableLocalTravelPlans(this.localTravelPlans, state);
    let travelPlans = [];

    if (preferCache) {
      if (cachedTravelPlans.length) {
        travelPlans = clone(cachedTravelPlans);
      } else if (localTravelPlans.length) {
        travelPlans = clone(localTravelPlans);
      } else if (shouldUseGuestTravelPlans(state)) {
        travelPlans = createGuestTravelPlans();
        this.localTravelPlans = clone(travelPlans);
      } else {
        this.localTravelPlans = [];
      }
    } else if (this.canUseTravelPlanCloud()) {
      const openId = String((state && state.auth && state.auth.openId) || "").trim();
      try {
        if (this._travelPlansFetchPromise) {
          travelPlans = await this._travelPlansFetchPromise;
        } else if (
          this._lastTravelPlansRefreshOpenId === openId &&
          this._lastTravelPlansRefreshAt &&
          Date.now() - this._lastTravelPlansRefreshAt < TRAVEL_PLAN_REFRESH_TTL_MS &&
          cachedTravelPlans.length
        ) {
          travelPlans = clone(cachedTravelPlans);
        } else {
          this._travelPlansFetchPromise = cloud.fetchTravelPlans(openId).finally(() => {
            this._travelPlansFetchPromise = null;
          });
          travelPlans = await this._travelPlansFetchPromise;
          this._lastTravelPlansRefreshAt = Date.now();
          this._lastTravelPlansRefreshOpenId = openId;
        }
      } catch (error) {
        console.warn("[travel] fetchTravelPlans failed", error);
        travelPlans = clone(cachedTravelPlans);
      }
    } else if (localTravelPlans.length) {
      travelPlans = clone(localTravelPlans);
    } else if (cachedTravelPlans.length) {
      travelPlans = clone(cachedTravelPlans);
    } else if (shouldUseGuestTravelPlans(state)) {
      travelPlans = createGuestTravelPlans();
      this.localTravelPlans = clone(travelPlans);
    } else {
      this.localTravelPlans = [];
    }

    this._suppressTravelPlansCachePersist = preferCache;
    try {
      this.setActiveTrip(travelPlans, requestedTripId, state);
    } finally {
      this._suppressTravelPlansCachePersist = false;
    }

    if (requestedTripId && !skipPendingImport) {
      await app.updateState(
        {
          travelPlanTargetId: ""
        },
        { sync: false }
      );
    }
    if (!skipPendingImport) {
      await this.consumePendingTravelLookImport(state, travelPlans, requestedTripId);
    }
  },

  async consumePendingTravelLookImport(state = app.getState(), travelPlans = null, activeTripId = "") {
    const importedLook = normalizePendingTravelLookImport(state && state.pendingTravelLookImport);
    const sourcePlans = Array.isArray(travelPlans) ? clone(travelPlans) : clone(this.data.travelPlans || []);

    if (!importedLook || !sourcePlans.length) {
      return false;
    }

    const targetTrip =
      sourcePlans.find((item) => item.id === activeTripId) ||
      sourcePlans.find((item) => item.id === this.data.tripId) ||
      sourcePlans[0];

    if (!targetTrip) {
      return false;
    }

    const targetDayId = String(
      (targetTrip && targetTrip.currentDay) ||
      (state && state.travelDay) ||
      this.data.currentDay ||
      "1"
    );
    const patch = buildTravelImportPatch(targetTrip, importedLook, targetDayId);

    if (!patch) {
      return false;
    }

    const nextPlans = sourcePlans.map((item) =>
      item.id === targetTrip.id ? Object.assign({}, item, patch) : item
    );

    await app.updateState(
      {
        travelDay: patch.currentDay,
        importedTravelLook: importedLook.lookName || "",
        pendingTravelLookImport: null
      },
      { sync: false }
    );

    this.setActiveTrip(nextPlans, targetTrip.id, app.getState());
    await this.persistTripPatch(patch);

    wx.showToast({
      title: `已同步到${targetTrip.title || "旅行规划"}`,
      icon: "none"
    });

    return true;
  },

  refreshCreateForm(formPatch = {}) {
    const nextForm = Object.assign({}, this.data.createForm, formPatch);
    this.setData({
      createForm: nextForm,
      createTripDays: getTripDayCount(nextForm.startDate, nextForm.endDate)
    });
  },

  async onShowCreateForm() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    this.refreshCreateForm(createEmptyTripForm());
    this.setData({
      showCreateForm: true,
      formMode: "create",
      editingTripId: ""
    });
  },

  async onShowEditForm() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    if (!this.data.hasTrip) {
      return;
    }

    const nextForm = {
      region: clone(DEFAULT_REGION),
      city: this.data.trip.city || getDestinationName(DEFAULT_REGION),
      startDate: this.data.trip.startDate || this.data.today,
      endDate: this.data.trip.endDate || this.data.today
    };

    this.refreshCreateForm(nextForm);
    this.setData({
      showCreateForm: true,
      formMode: "edit",
      editingTripId: this.data.tripId || ""
    });
  },

  onCancelCreateForm() {
    this.setData({
      showCreateForm: false,
      formMode: "create",
      editingTripId: ""
    });
  },

  onRegionChange(event) {
    const region = event.detail.value || [];
    this.refreshCreateForm({
      region,
      city: getDestinationName(region)
    });
  },

  onStartDateChange(event) {
    const startDate = event.detail.value;
    const endDate = this.data.createForm.endDate < startDate ? startDate : this.data.createForm.endDate;

    this.refreshCreateForm({
      startDate,
      endDate
    });
  },

  onEndDateChange(event) {
    const endDate = event.detail.value;
    const startDate = this.data.createForm.startDate;

    this.refreshCreateForm({
      endDate: endDate < startDate ? startDate : endDate
    });
  },

  async loadForecast(city, startDate) {
    if (!app.globalData.cloudReady || !isDateWithinForecastRange(startDate)) {
      return [];
    }

    try {
      const forecast = await cloud.fetchWeatherForecast({
        city
      });
      return Array.isArray(forecast.list) ? forecast.list : [];
    } catch (error) {
      console.warn("[travel] fetchWeatherForecast failed", error);
      return [];
    }
  },

  async onCreateTripConfirm() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    if (this.data.createPending) {
      return;
    }

    const form = clone(this.data.createForm);
    const dayCount = getTripDayCount(form.startDate, form.endDate);

    if (!form.city) {
      wx.showToast({
        title: "请先选择国内城市",
        icon: "none"
      });
      return;
    }

    if (false && dayCount > FORECAST_DAY_LIMIT) {
      wx.showToast({
        title: "当前最多生成 7 天天气排期",
        icon: "none"
      });
      return;
    }

    this.setData({
      createPending: true
    });

    const isEditMode = this.data.formMode === "edit" && this.data.editingTripId;

    try {
      const forecastList = await this.loadForecast(form.city, form.startDate);
      const nextTrip = buildTravelPlanFromForm(
        form,
        forecastList,
        isEditMode ? 0 : this.data.travelPlans.length
      );

      await app.updateState(
        {
          travelDay: "1",
          importedTravelLook: "",
          packing: nextTrip.packing
        },
        { sync: false }
      );

      if (isEditMode) {
        const editingTripId = this.data.editingTripId;
        const nextPlans = (this.data.travelPlans || []).map((item) =>
          item.id === editingTripId ? Object.assign({}, item, nextTrip) : item
        );

        if (this.canUseTravelPlanCloud()) {
          await cloud.updateTravelPlan(editingTripId, nextTrip, app.getState().auth.openId);
        }

        this.setData({
          showCreateForm: false,
          createPending: false,
          formMode: "create",
          editingTripId: ""
        });
        this.setActiveTrip(nextPlans, editingTripId);
        await this.consumePendingTravelLookImport(app.getState(), nextPlans, editingTripId);
        wx.showToast({
          title: "旅行计划已修改",
          icon: "none"
        });
        return;
      }

      if (this.canUseTravelPlanCloud()) {
        try {
          const createdTrip = await cloud.createTravelPlan(nextTrip, app.getState().auth.openId);
          this.setData({
            showCreateForm: false,
            createPending: false,
            formMode: "create",
            editingTripId: ""
          });
          this.setActiveTrip([createdTrip].concat(this.data.travelPlans || []), createdTrip.id);
          await this.consumePendingTravelLookImport(
            app.getState(),
            [createdTrip].concat(this.data.travelPlans || []),
            createdTrip.id
          );
          wx.showToast({
            title: "旅行计划已创建",
            icon: "none"
          });
          return;
        } catch (error) {
          console.warn("[travel] createTravelPlan failed", error);
        }
      }

      const localTrip = Object.assign(
        {
          id: `local-${Date.now()}`
        },
        nextTrip
      );
      this.setData({
        showCreateForm: false,
        createPending: false,
        formMode: "create",
        editingTripId: ""
      });
      this.setActiveTrip([localTrip].concat(this.data.travelPlans || []), localTrip.id);
      await this.consumePendingTravelLookImport(
        app.getState(),
        [localTrip].concat(this.data.travelPlans || []),
        localTrip.id
      );
      wx.showToast({
        title: "旅行计划已创建",
        icon: "none"
      });
    } catch (error) {
      console.warn("[travel] onCreateTripConfirm failed", error);
      this.setData({
        createPending: false
      });
      wx.showToast({
        title: isEditMode ? "保存失败，请稍后重试" : "创建失败，请稍后重试",
        icon: "none"
      });
    }
  },

  async onTripSwiperChange(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const current = Number(event.detail.current);
    const nextPlans = this.data.travelPlans || [];

    if (!nextPlans.length || Number.isNaN(current) || current < 0 || current >= nextPlans.length) {
      return;
    }

    const selectedTrip = nextPlans[current];
    if (!selectedTrip || selectedTrip.id === this.data.tripId) {
      return;
    }

    await app.updateState(
      {
        travelDay: String(selectedTrip.currentDay || "1"),
        importedTravelLook: selectedTrip.importedTravelLook || "",
        packing: Object.assign({}, defaultState.packing, selectedTrip.packing || {})
      },
      { sync: false }
    );

    this.setActiveTrip(nextPlans, selectedTrip.id);
  },

  async persistTripPatch(patch) {
    if (!this.data.tripId) {
      return;
    }

    if (!this.canUseTravelPlanCloud()) {
      return;
    }

    try {
      await cloud.updateTravelPlan(this.data.tripId, clone(patch), app.getState().auth.openId);
    } catch (error) {
      console.warn("[travel] updateTravelPlan failed", error);
    }
  },

  clearPendingTripDeletionTimer() {
    if (this.pendingTripDeletionTimer) {
      clearTimeout(this.pendingTripDeletionTimer);
      this.pendingTripDeletionTimer = null;
    }
  },

  async commitPendingTripDeletion() {
    const pending = this.pendingDeletedTrip;
    if (!pending) {
      return;
    }

    this.clearPendingTripDeletionTimer();
    this.pendingDeletedTrip = null;
    this.setData({
      showUndoDeleteBar: false,
      undoDeleteTitle: ""
    });

    if (!pending.shouldSyncDelete) {
      return;
    }

    try {
      await cloud.deleteTravelPlan(pending.trip.id, app.getState().auth.openId);
    } catch (error) {
      console.warn("[travel] deleteTravelPlan failed", error);
      this.setActiveTrip(pending.previousPlans, pending.trip.id);
      wx.showToast({
        title: "删除失败，已恢复",
        icon: "none"
      });
    }
  },

  undoPendingTripDeletion() {
    const pending = this.pendingDeletedTrip;
    if (!pending) {
      return;
    }

    this.clearPendingTripDeletionTimer();
    this.pendingDeletedTrip = null;
    this.setData({
      showUndoDeleteBar: false,
      undoDeleteTitle: ""
    });
    this.setActiveTrip(pending.previousPlans, pending.trip.id);
    wx.showToast({
      title: "已撤销删除",
      icon: "none"
    });
  },

  schedulePendingTripDeletion(deletedTrip, previousPlans) {
    this.clearPendingTripDeletionTimer();
    this.pendingDeletedTrip = {
      trip: clone(deletedTrip),
      previousPlans: clone(previousPlans),
      shouldSyncDelete: this.canUseTravelPlanCloud()
    };
    this.setData({
      showUndoDeleteBar: true,
      undoDeleteTitle: deletedTrip.title || "旅行计划"
    });
    this.pendingTripDeletionTimer = setTimeout(() => {
      this.commitPendingTripDeletion();
    }, 3000);
  },

  async onDeleteTrip() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    if (!this.data.tripId) {
      return;
    }

    await this.commitPendingTripDeletion();

    const modal = await wx.showModal({
      title: "删除旅行计划",
      content: `确认删除“${this.data.trip.title || "当前计划"}”吗？`,
      confirmText: "删除",
      confirmColor: "#b05b63"
    });

    if (!modal.confirm) {
      return;
    }

    const previousPlans = clone(this.data.travelPlans || []);
    const nextPlans = previousPlans.filter((item) => item.id !== this.data.tripId);
    const deletedTrip = clone(this.data.trip);

    this.setData({
      showCreateForm: false,
      formMode: "create",
      editingTripId: ""
    });
    this.setActiveTrip(nextPlans, nextPlans[0] && nextPlans[0].id ? nextPlans[0].id : "");
    this.schedulePendingTripDeletion(deletedTrip, previousPlans);
  },

  onUndoDeleteTrip() {
    this.undoPendingTripDeletion();
  },

  async onDayTap(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const day = event.currentTarget.dataset.day;
    if (!day || !this.data.hasTrip) {
      return;
    }

    const nextTrip = Object.assign({}, this.data.trip, {
      currentDay: String(day)
    });
    const nextPlans = (this.data.travelPlans || []).map((item) =>
      item.id === this.data.tripId ? Object.assign({}, item, { currentDay: String(day) }) : item
    );

    await app.updateState(
      {
        travelDay: String(day)
      },
      { sync: false }
    );

    this.setActiveTrip(nextPlans, nextTrip.id || this.data.tripId);
    await this.persistTripPatch({
      currentDay: String(day)
    });
  },

  async onTogglePack(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const key = event.currentTarget.dataset.key;
    if (!key || !this.data.hasTrip) {
      return;
    }

    if (this.data.swipedPackKey) {
      this.setData({
        swipedPackKey: ""
      });
      return;
    }

    const currentPacking = Object.assign({}, defaultState.packing, this.data.trip.packing || {});
    const nextPacking = Object.assign({}, currentPacking, {
      [key]: !currentPacking[key]
    });
    const nextPlans = (this.data.travelPlans || []).map((item) =>
      item.id === this.data.tripId ? Object.assign({}, item, { packing: nextPacking }) : item
    );

    await app.updateState(
      {
        packing: nextPacking
      },
      { sync: false }
    );

    this.setActiveTrip(nextPlans, this.data.tripId);
    await this.persistTripPatch({
      packing: nextPacking
    });
  },

  onPackTouchStart(event) {
    const touch = event.touches && event.touches[0];
    this.packTouchStartX = touch ? touch.clientX : 0;
  },

  onPackTouchEnd(event) {
    const key = event.currentTarget.dataset.key;
    const touch = event.changedTouches && event.changedTouches[0];
    const endX = touch ? touch.clientX : 0;
    const deltaX = endX - (this.packTouchStartX || 0);

    this.packTouchStartX = 0;

    if (!key || !this.data.hasTrip) {
      return;
    }

    if (deltaX <= -60) {
      this.setData({
        swipedPackKey: key
      });
      return;
    }

    if (deltaX >= 40 && this.data.swipedPackKey === key) {
      this.setData({
        swipedPackKey: ""
      });
    }
  },

  async onDeletePack(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const key = event.currentTarget.dataset.key;
    if (!key || !this.data.hasTrip) {
      return;
    }

    const nextPackingItems = (this.data.trip.packingItems || []).filter((item) => item.id !== key);
    const nextPacking = Object.assign({}, defaultState.packing, this.data.trip.packing || {});
    delete nextPacking[key];
    const patch = {
      packingItems: nextPackingItems,
      packing: nextPacking
    };
    const nextPlans = (this.data.travelPlans || []).map((item) =>
      item.id === this.data.tripId ? Object.assign({}, item, patch) : item
    );

    await app.updateState(
      {
        packing: nextPacking
      },
      { sync: false }
    );

    this.setActiveTrip(nextPlans, this.data.tripId);
    await this.persistTripPatch(patch);
    wx.showToast({
      title: "已删除行李项",
      icon: "none"
    });
  },

  async onEditPack(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const key = event.currentTarget.dataset.key;
    if (!key || !this.data.hasTrip) {
      return;
    }

    const targetItem = (this.data.trip.packingItems || []).find((item) => item.id === key);
    if (!targetItem) {
      return;
    }

    const modal = await showEditableModal({
      title: "修改行李名称",
      placeholderText: "请输入新的行李名称",
      content: String(targetItem.label || "")
    });

    if (!modal.confirm) {
      return;
    }

    const nextLabel = String(modal.content || "").trim();
    if (!nextLabel) {
      wx.showToast({
        title: "行李名称不能为空",
        icon: "none"
      });
      return;
    }

    const nextPackingItems = (this.data.trip.packingItems || []).map((item) =>
      item.id === key ? Object.assign({}, item, { label: nextLabel }) : item
    );
    const patch = {
      packingItems: nextPackingItems
    };
    const nextPlans = (this.data.travelPlans || []).map((item) =>
      item.id === this.data.tripId ? Object.assign({}, item, patch) : item
    );

    this.setData({
      swipedPackKey: ""
    });
    this.setActiveTrip(nextPlans, this.data.tripId);
    await this.persistTripPatch(patch);
    wx.showToast({
      title: "已更新行李名称",
      icon: "none"
    });
  },

  async onAddPack() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    if (!this.data.hasTrip) {
      return;
    }

    const modal = await showEditableModal({
      title: "新增行李项",
      placeholderText: "请输入行李名称",
      content: ""
    });

    if (!modal.confirm) {
      return;
    }

    const nextLabel = String(modal.content || "").trim();
    if (!nextLabel) {
      wx.showToast({
        title: "行李名称不能为空",
        icon: "none"
      });
      return;
    }

    const nextItem = {
      id: createPackingItemId(nextLabel),
      label: nextLabel
    };
    const nextPackingItems = (this.data.trip.packingItems || []).concat(nextItem);
    const nextPacking = Object.assign({}, defaultState.packing, this.data.trip.packing || {}, {
      [nextItem.id]: false
    });
    const patch = {
      packingItems: nextPackingItems,
      packing: nextPacking
    };
    const nextPlans = (this.data.travelPlans || []).map((item) =>
      item.id === this.data.tripId ? Object.assign({}, item, patch) : item
    );

    await app.updateState(
      {
        packing: nextPacking
      },
      { sync: false }
    );

    this.setData({
      swipedPackKey: ""
    });
    this.setActiveTrip(nextPlans, this.data.tripId);
    await this.persistTripPatch(patch);
    wx.showToast({
      title: "已新增行李项",
      icon: "none"
    });
  },

  async onOpenWardrobePicker(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    if (!this.data.hasTrip) {
      return;
    }

    const dayId = String(event.currentTarget.dataset.day || this.data.currentDay || "1");
    const targetDay = (this.data.trip.days || []).find((item) => String(item.id) === dayId);
    const wardrobeItems = getUserWardrobeItems(app.getState());

    if (!wardrobeItems.length) {
      wx.showToast({
        title: "衣橱里还没有可选单品",
        icon: "none"
      });
      return;
    }

    this.setData({
      currentDay: dayId,
      showWardrobePicker: true,
      wardrobePickerDayId: dayId,
      wardrobePickerDayLabel: (targetDay && targetDay.label) || `第${dayId}天`,
      wardrobePickerKeyword: "",
      wardrobePickerSelectedIds: normalizeIdList(targetDay && targetDay.outfitItemIds),
      wardrobePickerItems: buildWardrobePickerItems(
        wardrobeItems,
        normalizeIdList(targetDay && targetDay.outfitItemIds),
        ""
      )
    });
    this.syncTabBarVisibility(true);
  },

  onCloseWardrobePicker() {
    this.closeWardrobePicker();
  },

  onToggleWardrobePickerItem(event) {
    const itemId = String(event.currentTarget.dataset.id || "").trim();
    if (!itemId) {
      return;
    }

    const selectedIds = normalizeIdList(this.data.wardrobePickerSelectedIds);
    const nextSelectedIds = selectedIds.indexOf(itemId) >= 0
      ? selectedIds.filter((currentId) => currentId !== itemId)
      : selectedIds.concat(itemId);

    this.setData({
      wardrobePickerSelectedIds: nextSelectedIds,
      wardrobePickerItems: buildWardrobePickerItems(
        getUserWardrobeItems(app.getState()),
        nextSelectedIds,
        this.data.wardrobePickerKeyword
      )
    });
  },

  onWardrobePickerKeywordInput(event) {
    const keyword = String((event && event.detail && event.detail.value) || "");
    this.setData({
      wardrobePickerKeyword: keyword,
      wardrobePickerItems: buildWardrobePickerItems(
        getUserWardrobeItems(app.getState()),
        this.data.wardrobePickerSelectedIds,
        keyword
      )
    });
  },

  async onClearWardrobeSelection() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    if (!this.data.hasTrip || !this.data.wardrobePickerDayId) {
      return;
    }

    const targetDayId = this.data.wardrobePickerDayId;
    const nextDays = (this.data.trip.days || []).map((day) =>
      String(day.id) === targetDayId ? Object.assign({}, day, { outfitItemIds: [] }) : day
    );
    const patch = {
      days: nextDays,
      importedTravelLook: "",
      importedDayId: ""
    };
    const nextPlans = (this.data.travelPlans || []).map((item) =>
      item.id === this.data.tripId ? Object.assign({}, item, patch) : item
    );

    this.closeWardrobePicker();
    this.setActiveTrip(nextPlans, this.data.tripId);
    await this.persistTripPatch(patch);
    wx.showToast({
      title: `已清空第${targetDayId}天搭配`,
      icon: "none"
    });
  },

  async onConfirmWardrobeSelection() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    if (!this.data.hasTrip || !this.data.wardrobePickerDayId) {
      return;
    }

    const targetDayId = this.data.wardrobePickerDayId;
    const selectedIds = normalizeIdList(this.data.wardrobePickerSelectedIds);
    const nextDays = (this.data.trip.days || []).map((day) =>
      String(day.id) === targetDayId ? Object.assign({}, day, { outfitItemIds: selectedIds }) : day
    );
    const patch = {
      days: nextDays,
      importedTravelLook: "",
      importedDayId: ""
    };
    const nextPlans = (this.data.travelPlans || []).map((item) =>
      item.id === this.data.tripId ? Object.assign({}, item, patch) : item
    );

    this.closeWardrobePicker();
    this.setActiveTrip(nextPlans, this.data.tripId);
    await this.persistTripPatch(patch);
    wx.showToast({
      title: selectedIds.length ? `已保存第${targetDayId}天搭配` : `已清空第${targetDayId}天搭配`,
      icon: "none"
    });
  },

  async onGeneratePackingList() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    if (!this.data.hasTrip) {
      wx.showToast({
        title: "\u8bf7\u5148\u521b\u5efa\u65c5\u884c\u8ba1\u5212",
        icon: "none"
      });
      return;
    }

    if (this.data.generatePending) {
      return;
    }

    this.setData({
      generatePending: true
    });

    try {
      const state = app.getState();
      const trip = clone(this.data.trip);
      const wardrobeItems = getUserWardrobeItems(state);
      const wardrobeMap = buildWardrobeMap(wardrobeItems);
      const selectedWardrobePackingItems = buildSelectedWardrobePackingItems(trip.days, wardrobeMap);
      const basePackingItems = (Array.isArray(trip.packingItems) ? trip.packingItems : []).filter(
        (item) => !isTravelWardrobePackingItem(item)
      );
      const nextPackingItems = mergePackingItems(basePackingItems, selectedWardrobePackingItems);

      if (!nextPackingItems.length) {
        wx.showToast({
          title: "请先在穿搭排期中选择单品",
          icon: "none"
        });
        return;
      }

      const nextPacking = buildPackingStateFromAiItems(
        nextPackingItems,
        Object.assign({}, defaultState.packing, trip.packing || {}),
        trip.packingItems
      );
      const patch = {
        packingItems: nextPackingItems,
        packing: nextPacking
      };
      const nextPlans = (this.data.travelPlans || []).map((item) =>
        item.id === this.data.tripId ? Object.assign({}, item, patch) : item
      );

      await app.updateState(
        {
          packing: nextPacking
        },
        { sync: false }
      );

      this.setActiveTrip(nextPlans, this.data.tripId);
      await this.persistTripPatch(patch);
      wx.showToast({
        title: "已生成打包清单",
        icon: "none"
      });
    } catch (error) {
      console.warn("[travel] generatePackingList failed", error);
      wx.showToast({
        title: "生成失败，已保留当前清单",
        icon: "none"
      });
    } finally {
      this.setData({
        generatePending: false
      });
    }
  },

  noop() {},

  async onGenerate() {
    return this.onGeneratePackingList();
  }
});
