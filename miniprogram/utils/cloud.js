const { defaultState, travelPlan, normalizeDefaultImageRef } = require("./data");
const { envId } = require("./env");
const { formatUserMessage } = require("./error-catalog");

const USER_STATE_COLLECTION = "user_states";
const WARDROBE_ITEM_COLLECTION = "wardrobe_items";
const AI_RECOMMENDATION_RECORD_COLLECTION = "ai_recommendation_records";
const OUTFIT_RECORD_COLLECTION = "outfit_records";
const TRAVEL_PLAN_COLLECTION = "travel_plans";
const USER_STATE_DOC_PREFIX = "user-state:";
const AI_RECOMMENDATION_RECORD_DOC_PREFIX = "ai-recommendation-records:";
const OUTFIT_RECORD_DOC_PREFIX = "outfit-records:";
const AUTH_LOGIN_FUNCTION = "authLogin";
const WEATHER_FUNCTION = "weatherNow";
// 小程序传入 itemId，由 Worker 推进该衣物的一步处理。
// 线上未配置定时触发器时，页面轮询负责继续推进。
const WARDROBE_MATTING_WORKER_FUNCTION = "wardrobeMatting_Worker";
const AI_MATCH_OUTFIT_FUNCTION = "aiMatchOutfit";
const AI_WEATHER_RECOMMENDATION_CHECK_FUNCTION = "aiWeatherRecommendationCheck";
const REVERSE_GEOCODE_FUNCTION = "reverseGeocode";
const TRANSFER_FUNCTION = "transfer";
const REQUEST_TIMEOUT_MS = 4000;
const AUTH_LOGIN_TIMEOUT_MS = 12000;
const WARDROBE_UPLOAD_TIMEOUT_MS = 30000;
const WARDROBE_MATTING_TIMEOUT_MS = 70000;
const AI_MATCH_OUTFIT_TIMEOUT_MS = 50000;
const AI_WEATHER_RECOMMENDATION_CHECK_TIMEOUT_MS = 35000;
const TRANSFER_TIMEOUT_MS = 15000;
const WEATHER_CACHE_TTL_MS = 60 * 60 * 1000;
const AUTO_WEATHER_CITY_STORAGE_KEY = "weather:auto-city";
const AUTO_WEATHER_CONTEXT_STORAGE_KEY = "weather:auto-context";
const AUTO_WEATHER_LOCATION_TTL_MS = 30 * 60 * 1000;
const LOCATION_REQUEST_TIMEOUT_MS = 3500;
const AVATAR_DIR = "user-avatars";
const WARDROBE_DIR = "wardrobe-items";
const WARDROBE_PREVIEW_RULE = "imageMogr2/thumbnail/720x720>/format/webp";
const WARDROBE_QUERY_BATCH_SIZE = 20;
const AI_RECOMMENDATION_RECORD_BATCH_LIMIT = 15;
const AI_RECOMMENDATION_SCENE_RECORD_LIMIT = 4;
const AI_RECOMMENDATION_RECORD_LIMIT =
  AI_RECOMMENDATION_RECORD_BATCH_LIMIT * AI_RECOMMENDATION_SCENE_RECORD_LIMIT;
const TEMP_URL_CACHE_TTL_MS = 30 * 60 * 1000;
let db = null;
let weatherCache = null;
let weatherForecastCache = null;
let tempUrlCache = {};
const INVALID_USER_STATE_KEYS = [
  "aiOutfitMatches",
  "aiOutfitMeta",
  "homeRecommendationMatches",
  "homeRecommendationMeta",
  "homeManualOutfitSelection",
  "travelDay",
  "importedTravelLook",
  "pendingTravelLookImport",
  "travelPlanTargetId",
  "travelPlansCache",
  "weatherCache",
  "weatherForecastCache",
  "weather_cache",
  "weatherData",
  "weatherForecast"
];

// 只接受固定阶段/结果和业务关联 ID，不输出路径、错误对象或模型内容。
function logUpload(stage, status, itemId, startedAt = Date.now()) {
  let hash = 2166136261;
  const text = String(itemId || "pending");
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619) >>> 0;
  }
  console.log("[衣物上传]", JSON.stringify({
    stage, status, item: `u-${hash.toString(16).padStart(8, "0")}`,
    elapsedMs: Math.max(0, Date.now() - startedAt)
  }));
}

function resolveCloudInitEnv() {
  if (envId) {
    return envId;
  }

  if (typeof wx !== "undefined" && wx.cloud && wx.cloud.DYNAMIC_CURRENT_ENV) {
    return wx.cloud.DYNAMIC_CURRENT_ENV;
  }

  return "";
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function getStorageSync(key) {
  try {
    return wx.getStorageSync(key);
  } catch (error) {
    return "";
  }
}

function setStorageSync(key, value) {
  try {
    wx.setStorageSync(key, value);
  } catch (error) {}
}

function getAutoWeatherCity() {
  return String(getStorageSync(AUTO_WEATHER_CITY_STORAGE_KEY) || "").trim();
}

function setAutoWeatherCity(city) {
  const nextCity = String(city || "").trim();
  if (!nextCity) {
    return;
  }

  setStorageSync(AUTO_WEATHER_CITY_STORAGE_KEY, nextCity);
}

function getAutoWeatherContext() {
  const rawValue = getStorageSync(AUTO_WEATHER_CONTEXT_STORAGE_KEY);
  return rawValue && typeof rawValue === "object" ? rawValue : {};
}

function setAutoWeatherContext(context) {
  if (!context || typeof context !== "object") {
    return;
  }

  setStorageSync(AUTO_WEATHER_CONTEXT_STORAGE_KEY, context);
}

function isWeatherRecommendationCheckTransientError(error) {
  const message = String((error && (error.message || error.errMsg || error.errCode)) || "").toUpperCase();
  return (
    message.indexOf("AI_WEATHER_RECOMMENDATION_CHECK_TIMEOUT") >= 0 ||
    message.indexOf("AI_WEATHER_RECOMMENDATION_CHECK") >= 0
  );
}

function getUserStateDocId(openId) {
  return `${USER_STATE_DOC_PREFIX}${openId}`;
}

function getAiRecommendationRecordDocId(openId) {
  return `${AI_RECOMMENDATION_RECORD_DOC_PREFIX}${openId}`;
}

function getOutfitRecordDocId(openId) {
  return `${OUTFIT_RECORD_DOC_PREFIX}${openId}`;
}

const DEFAULT_WARDROBE_ITEM_IDS = (defaultState.wardrobeItems || []).reduce((result, item) => {
  if (item && item.id) {
    result[item.id] = true;
  }
  return result;
}, {});

function isDefaultWardrobeItem(item) {
  return !!(item && item.id && DEFAULT_WARDROBE_ITEM_IDS[item.id]);
}

function sanitizeWardrobeItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter(Boolean)
    .map((item) => clone(item))
    .filter((item) => item && item.id && !isDefaultWardrobeItem(item));
}

function normalizeAiRecommendationRecords(records) {
  return (Array.isArray(records) ? records : [])
    .filter((record) => record && typeof record === "object")
    .map((record) => clone(record))
    .sort(
      (left, right) =>
        getItemTimestamp((right && right.generatedAt) || "") - getItemTimestamp((left && left.generatedAt) || "")
    );
}

function getAiRecommendationRecordBatchKey(record, index) {
  return (
    String((record && record.recommendationKey) || "").trim() ||
    String((record && record.date) || "").trim() ||
    String((record && record.generatedAt) || "").trim() ||
    `record-${index}`
  );
}

function getAiRecommendationRecordTimestamp(record) {
  return (
    getItemTimestamp(record && record.generatedAt) ||
    getItemTimestamp(record && record.date) ||
    0
  );
}

function limitAiRecommendationRecords(records) {
  const normalizedRecords = normalizeAiRecommendationRecords(records);
  const batchMap = {};
  const batches = [];

  normalizedRecords.forEach((record, index) => {
    const key = getAiRecommendationRecordBatchKey(record, index);
    let batch = batchMap[key];
    if (!batch) {
      batch = {
        key,
        firstIndex: index,
        timestamp: getAiRecommendationRecordTimestamp(record),
        sceneMap: {},
        records: []
      };
      batchMap[key] = batch;
      batches.push(batch);
    }

    batch.timestamp = Math.max(batch.timestamp, getAiRecommendationRecordTimestamp(record));

    const sceneId = String((record && record.sceneId) || "").trim();
    if (sceneId && batch.sceneMap[sceneId]) {
      return;
    }
    if (batch.records.length >= AI_RECOMMENDATION_SCENE_RECORD_LIMIT) {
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
    .slice(0, AI_RECOMMENDATION_RECORD_BATCH_LIMIT)
    .reduce((result, batch) => result.concat(batch.records), [])
    .slice(0, AI_RECOMMENDATION_RECORD_LIMIT);
}

function sanitizeAiRecommendationRecords(records) {
  return limitAiRecommendationRecords(records);
}

function sanitizeOutfitRecords(records) {
  return (Array.isArray(records) ? records : [])
    .filter((record) => record && typeof record === "object")
    .map((record) => clone(record))
    .sort(
      (left, right) =>
        getItemTimestamp((right && right.savedAt) || "") - getItemTimestamp((left && left.savedAt) || "")
    );
}

function sanitizeUserStatePayload(state, options = {}) {
  const nextState = JSON.parse(JSON.stringify(state || defaultState));
  delete nextState.auth;
  if (options.removeWardrobeItems !== false) {
    delete nextState.wardrobeItems;
  }
  if (options.removeAiRecommendationRecords !== false) {
    delete nextState.aiRecommendationRecords;
  }
  if (options.removeOutfitRecords !== false) {
    delete nextState.outfitRecords;
  }
  INVALID_USER_STATE_KEYS.forEach((key) => {
    delete nextState[key];
  });
  return nextState;
}

function sanitizeCloudState(state) {
  return sanitizeUserStatePayload(state);
}

function hasInvalidUserStateFields(state) {
  const sourceState = state && typeof state === "object" ? state : {};
  return INVALID_USER_STATE_KEYS.some((key) => Object.prototype.hasOwnProperty.call(sourceState, key));
}

function normalizeTravelWeatherBadge(value) {
  const badge = String(value || "").trim();
  return badge === "进行中" ? "Ongoing" : badge;
}

function sanitizeTravelPlan(plan) {
  const template = clone(travelPlan);
  const source = plan || {};
  const days = Array.isArray(source.days) && source.days.length ? source.days : template.days;
  const packingItems =
    Array.isArray(source.packingItems) && source.packingItems.length
      ? source.packingItems
      : template.packingItems;

  return {
    title: source.title || template.title,
    city: source.city || "",
    startDate: source.startDate || "",
    endDate: source.endDate || "",
    duration: source.duration || template.duration,
    weather: source.weather || template.weather,
    weatherBadge: normalizeTravelWeatherBadge(source.weatherBadge || template.weatherBadge),
    days: clone(days).map((day) =>
      Object.assign({}, day, {
        image: normalizeDefaultImageRef(day && day.image),
        outfitItemIds: Array.isArray(day && day.outfitItemIds)
          ? day.outfitItemIds.map((item) => String(item || "").trim()).filter(Boolean)
          : []
      })
    ),
    packingItems: clone(packingItems),
    currentDay: String(source.currentDay || "1"),
    importedTravelLook: source.importedTravelLook || "",
    importedDayId: String(source.importedDayId || ""),
    packing: Object.assign({}, defaultState.packing, source.packing || {})
  };
}

function normalizeTravelPlanDoc(record) {
  if (!record) {
    return null;
  }

  return Object.assign(
    {
      id: record._id || ""
    },
    sanitizeTravelPlan(record)
  );
}

function maskText(value) {
  const text = String(value || "");
  if (!text) {
    return "";
  }

  if (text.length <= 10) {
    return text;
  }

  return `${text.slice(0, 6)}...${text.slice(-4)}`;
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

function logInfo(scope, extra) {
  return {
    scope,
    env: envId || "DYNAMIC_CURRENT_ENV",
    extra: extra || {}
  };
}

function logError(scope, error, extra) {
  return {
    scope,
    env: envId || "DYNAMIC_CURRENT_ENV",
    extra: extra || {},
    error: serializeError(error)
  };
}

function isCloudPermissionDenied(error) {
  const message = String((error && (error.errMsg || error.message || error.errCode)) || "").toUpperCase();
  return message.indexOf("PERMISSION_DENIED") >= 0 || message.indexOf("-501023") >= 0;
}

function isCloudDocumentNotFound(error) {
  const message = String((error && (error.errMsg || error.message || error.errCode)) || "").toUpperCase();
  return (
    message.indexOf("CANNOT FIND DOCUMENT") >= 0 ||
    message.indexOf("DOCUMENT NOT EXISTS") >= 0 ||
    message.indexOf("DOCUMENT_NOT_EXISTS") >= 0 ||
    message.indexOf("DOCUMENT NOT FOUND") >= 0 ||
    message.indexOf("DOCUMENT_NOT_FOUND") >= 0 ||
    message.indexOf("-502005") >= 0
  );
}

function getCloudUpdatedCount(result) {
  if (!result || typeof result !== "object") {
    return null;
  }

  if (typeof result.updated === "number") {
    return result.updated;
  }

  if (result.stats && typeof result.stats.updated === "number") {
    return result.stats.updated;
  }

  return null;
}

function ensureCloudUpdateApplied(result, errorCode) {
  const updatedCount = getCloudUpdatedCount(result);
  if (updatedCount === null || updatedCount > 0) {
    return updatedCount;
  }

  const error = new Error(errorCode || "CLOUD_UPDATE_NO_DOCUMENT");
  error.code = errorCode || "CLOUD_UPDATE_NO_DOCUMENT";
  error.updatedCount = updatedCount;
  throw error;
}

function withTimeout(taskPromise, label, timeoutMs = REQUEST_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const timeoutLabel = `${label || "CLOUD_REQUEST"}_TIMEOUT`;
      console.warn("[cloud] timeout", {
        label: label || "CLOUD_REQUEST",
        timeoutLabel,
        timeoutMs
      });
      reject(new Error(timeoutLabel));
    }, timeoutMs);

    Promise.resolve(taskPromise)
      .then((result) => {
        clearTimeout(timer);
        resolve(result);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

function isAuthLoginTimeoutError(error) {
  const message = String((error && (error.message || error.errMsg || error.errCode)) || "").toUpperCase();
  return message.indexOf("AUTH_LOGIN_TIMEOUT") >= 0;
}

function isLocationUnauthorizedError(error) {
  const message = String((error && (error.message || error.errMsg || error.errCode)) || "").toUpperCase();
  return message.indexOf("GETLOCATION") >= 0 &&
    (message.indexOf("NOT AUTHORIZED") >= 0 || message.indexOf("-80424") >= 0);
}

function getSetting() {
  return new Promise((resolve, reject) => {
    wx.getSetting({
      success: resolve,
      fail: reject
    });
  });
}

function getLocation(options = {}) {
  return new Promise((resolve, reject) => {
    wx.getLocation(
      Object.assign(
        {
          type: "gcj02"
        },
        options,
        {
          success: resolve,
          fail: reject
        }
      )
    );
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

function normalizeLocationNumber(value) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? Number(numericValue.toFixed(6)) : 0;
}

function normalizeAutoWeatherContext(context = {}) {
  return {
    city: String(context.city || "").trim(),
    weatherCity: String(context.weatherCity || "").trim(),
    province: String(context.province || "").trim(),
    district: String(context.district || "").trim(),
    formattedAddress: String(context.formattedAddress || "").trim(),
    latitude: normalizeLocationNumber(context.latitude),
    longitude: normalizeLocationNumber(context.longitude),
    updatedAt: Number(context.updatedAt || 0) || 0,
    source: String(context.source || "").trim() || ""
  };
}

function isAutoWeatherContextFresh(context = {}, now = Date.now()) {
  const nextContext = normalizeAutoWeatherContext(context);
  return !!nextContext.city && !!nextContext.updatedAt && now - nextContext.updatedAt < AUTO_WEATHER_LOCATION_TTL_MS;
}

function areCoordinatesClose(left = {}, right = {}) {
  const leftLatitude = normalizeLocationNumber(left.latitude);
  const leftLongitude = normalizeLocationNumber(left.longitude);
  const rightLatitude = normalizeLocationNumber(right.latitude);
  const rightLongitude = normalizeLocationNumber(right.longitude);

  if (!leftLatitude || !leftLongitude || !rightLatitude || !rightLongitude) {
    return false;
  }

  return Math.abs(leftLatitude - rightLatitude) <= 0.02 && Math.abs(leftLongitude - rightLongitude) <= 0.02;
}

async function hasLocationPermissionGranted() {
  try {
    const settingResult = await getSetting();
    const authSetting = (settingResult && settingResult.authSetting) || {};
    return authSetting["scope.userLocation"] === true;
  } catch (error) {
    return false;
  }
}

async function resolveAutoWeatherContext(options = {}) {
  const force = !!options.force;
  const now = Date.now();
  const cachedContext = normalizeAutoWeatherContext(getAutoWeatherContext());

  const permissionGranted = await hasLocationPermissionGranted();

  if (!permissionGranted) {
    return Object.assign({}, cachedContext, {
      permissionGranted: false
    });
  }

  if (!force && isAutoWeatherContextFresh(cachedContext, now)) {
    return Object.assign({}, cachedContext, {
      permissionGranted: true
    });
  }

  let locationResult = null;
  try {
    locationResult = await withTimeout(
      getLocation({
        type: "wgs84"
      }),
      "GET_CURRENT_LOCATION",
      LOCATION_REQUEST_TIMEOUT_MS
    );
  } catch (error) {
    if (isLocationUnauthorizedError(error)) {
      try {
        await authorizeLocation();
        locationResult = await withTimeout(
          getLocation({
            type: "wgs84"
          }),
          "GET_CURRENT_LOCATION_RETRY",
          LOCATION_REQUEST_TIMEOUT_MS
        );
      } catch (retryError) {
        console.warn("[cloud] weather:auto location reauthorize failed", {
          original: serializeError(error),
          retry: serializeError(retryError)
        });
        return Object.assign({}, cachedContext, {
          permissionGranted: false,
          locationUnavailable: true
        });
      }
    } else {
      logError("weather:auto location failed", error, {});
      return Object.assign({}, cachedContext, {
        permissionGranted: true
      });
    }
  }

  const nextLocation = {
    latitude: normalizeLocationNumber(locationResult.latitude),
    longitude: normalizeLocationNumber(locationResult.longitude)
  };

  if (!force && cachedContext.city && areCoordinatesClose(cachedContext, nextLocation)) {
    const reusedContext = Object.assign({}, cachedContext, nextLocation, {
      updatedAt: now
    });
    setAutoWeatherContext(reusedContext);
    setAutoWeatherCity(reusedContext.weatherCity || reusedContext.city);
    return Object.assign({}, reusedContext, {
      permissionGranted: true
    });
  }

  let result = null;
  try {
    result = await withTimeout(
      wx.cloud.callFunction({
        name: REVERSE_GEOCODE_FUNCTION,
        data: nextLocation
      }),
      "REVERSE_GEOCODE",
      REQUEST_TIMEOUT_MS
    );
  } catch (error) {
    logError("weather:auto geocode failed", error, nextLocation);
    return Object.assign({}, cachedContext, nextLocation, {
      permissionGranted: true
    });
  }

  const payload = (result && result.result) || {};
  if (payload.error || !payload.city) {
    const payloadError = new Error(
      payload.errorMessage || payload.error || "REVERSE_GEOCODE_INVALID_PAYLOAD"
    );
    logError("weather:auto geocode invalid", payloadError, {
      payload,
      latitude: nextLocation.latitude,
      longitude: nextLocation.longitude
    });
    return Object.assign({}, cachedContext, nextLocation, {
      permissionGranted: true
    });
  }

  const nextContext = normalizeAutoWeatherContext(
    Object.assign({}, payload, nextLocation, {
      updatedAt: now,
      source: payload.source || "gps"
    })
  );
  setAutoWeatherContext(nextContext);
  setAutoWeatherCity(nextContext.weatherCity || nextContext.city);

  return Object.assign({}, nextContext, {
    permissionGranted: true
  });
}

function getTempFileURL(options) {
  return new Promise((resolve, reject) => {
    wx.cloud.getTempFileURL(
      Object.assign({}, options, {
        success: resolve,
        fail: reject
      })
    );
  });
}

function appendProcessRule(url, rule, sourceRef = "") {
  const nextUrl = String(url || "");
  const nextRule = String(rule || "").trim();

  if (!nextUrl || !nextRule) {
    return nextUrl;
  }

  // 已在后端统一压缩为 800px 透明 WebP 的图直出 CDN，避免重复走数据万象转码耗时与计费。
  const refLower = String(sourceRef || nextUrl).toLowerCase().split("?")[0];
  if (nextRule === WARDROBE_PREVIEW_RULE && refLower.endsWith(".webp")) {
    return nextUrl;
  }

  if (nextUrl.indexOf(nextRule) >= 0) {
    return nextUrl;
  }

  return `${nextUrl}${nextUrl.indexOf("?") >= 0 ? "&" : "?"}${nextRule}`;
}

function getItemTimestamp(value) {
  const timestamp = new Date(value || "").getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

async function getCollectionDoc(collection, docId, timeoutLabel, options = {}) {
  const collectionName = String(options.collectionName || "").trim();
  const openId = String(options.openId || "").trim();
  const caller = String(options.caller || "").trim() || "unknown";
  const throwOnError = options.throwOnError === true;

  try {
    const response = await withTimeout(
      collection.doc(docId).get(),
      timeoutLabel
    );
    return response.data || null;
  } catch (error) {
    const permissionDenied = isCloudPermissionDenied(error);
    const documentNotFound = isCloudDocumentNotFound(error);

    if (documentNotFound) {
      return null;
    }

    console.error(
      "[cloud]",
      logError(permissionDenied ? "collectionDoc:get permission denied" : "collectionDoc:get failed", error, {
        collectionName,
        docId: maskText(docId),
        openId: maskText(openId),
        timeoutLabel,
        caller,
        permissionDenied,
        errorMessage: String((error && (error.message || error.errMsg || error.errCode)) || ""),
        errorCode: String((error && error.errCode) || ""),
        errorStack: String((error && error.stack) || "")
      })
    );

    if (throwOnError) {
      throw error;
    }

    return null;
  }
}

async function getUserStateDoc(collection, openId) {
  return getCollectionDoc(collection, getUserStateDocId(openId), "GET_USER_STATE");
}

async function fetchPagedCollectionDocs(collection, filter, timeoutLabel, options = {}) {
  const result = [];
  const batchSize = Number(options.batchSize) > 0 ? Number(options.batchSize) : WARDROBE_QUERY_BATCH_SIZE;
  const orderByField = String(options.orderByField || "").trim();
  const orderByDirection = options.orderByDirection === "asc" ? "asc" : "desc";
  let offset = 0;

  while (true) {
    let query = collection.where(filter);
    if (orderByField) {
      query = query.orderBy(orderByField, orderByDirection);
    }

    const response = await withTimeout(
      query
        .skip(offset)
        .limit(batchSize)
        .get(),
      timeoutLabel
    );

    const list = response.data || [];
    result.push.apply(result, list);

    if (list.length < batchSize) {
      break;
    }

    offset += list.length;
  }

  return result;
}

async function fetchWardrobeItemDocs(openId) {
  if (!db || !openId) {
    return [];
  }

  const collection = db.collection(WARDROBE_ITEM_COLLECTION);
  const result = await fetchPagedCollectionDocs(
    collection,
    {
      userOpenId: openId
    },
    "GET_WARDROBE_ITEMS"
  );

  result.sort((left, right) => getItemTimestamp(right.updatedAt) - getItemTimestamp(left.updatedAt));
  return result;
}

function normalizeWardrobeItemDoc(record) {
  if (!record) {
    return null;
  }

  const nextRecord = clone(record);
  delete nextRecord._id;
  delete nextRecord._openid;
  delete nextRecord.userOpenId;
  nextRecord.image = normalizeDefaultImageRef(nextRecord.image);
  nextRecord.sourceImage = normalizeDefaultImageRef(nextRecord.sourceImage);
  nextRecord.processedImage = normalizeDefaultImageRef(nextRecord.processedImage);
  nextRecord.cutoutImage = normalizeDefaultImageRef(nextRecord.cutoutImage);
  nextRecord.displayImage = normalizeDefaultImageRef(nextRecord.displayImage);
  nextRecord._aiCloudUpdatedAt = record.updatedAt instanceof Date ? record.updatedAt.toISOString() : String(record.updatedAt || "");
  return nextRecord;
}

async function fetchWardrobeItems(openId) {
  const records = await fetchWardrobeItemDocs(openId);
  return records.map(normalizeWardrobeItemDoc).filter(Boolean);
}

// Only merge AI-owned fields. A delayed reply must not restore an old image after replacement.
function mergeWardrobeAiResult(item, remote) {
  if (!item || !remote || String(remote.sourceImage || "") !== String(item.sourceImage || "")) return item;
  const arc = "arcai-transparent-v1";
  if ((item.aiPipeline === arc && remote.aiPipeline !== arc) ||
      getItemTimestamp(remote._aiCloudUpdatedAt) < getItemTimestamp(item._aiCloudUpdatedAt)) return item;

  const fields = [
    "_aiCloudUpdatedAt", "aiPipeline", "aiTaskVersion", "aiTaskClaim", "aiFailedStage", "aiTransparentVerified",
    "mattingStatus", "mattingError", "mattingErrorCode", "mattingRequestedAt", "mattingCompletedAt", "mattingStage",
    "mattingLockedAt", "mattingJobId", "mattingJobSubmittedAt", "precheckClothSubject", "processedImage",
    "aiSourceRevision", "aiGenerateMode", "aiGenerateAttemptId",
    "cutoutStatus", "cutoutError", "cutoutErrorCode", "cutoutRequestedAt", "cutoutCompletedAt", "cutoutImage", "image",
    "aiRecognitionStatus", "aiRecognitionError", "aiRecognitionErrorCode", "aiRecognitionRequestedAt", "aiRecognitionCompletedAt"
  ];
  const newRecognition = remote.aiRecognitionStatus === "done" &&
    (remote.aiPipeline !== arc || (remote.aiTransparentVerified === true && remote.mattingStage === "done" &&
      remote.cutoutStatus === "done" && !!remote.cutoutImage && remote.cutoutImage === remote.processedImage)) &&
    (item.aiRecognitionStatus !== "done" || item.aiRecognitionCompletedAt !== remote.aiRecognitionCompletedAt);
  if (newRecognition) {
    fields.push("category", "kind", "title", "colors", "season", "styles", "temperature", "occasions", "material",
      "thickness", "version", "viewAngle", "description", "recognizedCategory", "subCategory");
  }

  const patch = {};
  for (const field of fields) {
    if (remote[field] !== undefined && JSON.stringify(remote[field]) !== JSON.stringify(item[field])) {
      patch[field] = remote[field];
    }
  }
  return Object.keys(patch).length ? Object.assign({}, item, patch) : item;
}

async function fetchAiRecommendationRecords(openId, options = {}) {
  const caller = String(options.caller || "").trim() || "unknown";

  if (!db || !openId) {
    return [];
  }

  const docId = getAiRecommendationRecordDocId(openId);

  const collection = db.collection(AI_RECOMMENDATION_RECORD_COLLECTION);
  const record = await getCollectionDoc(
    collection,
    docId,
    "GET_AI_RECOMMENDATION_RECORDS",
    {
      collectionName: AI_RECOMMENDATION_RECORD_COLLECTION,
      openId,
      caller,
      throwOnError: true
    }
  );
  const rawRecords = normalizeAiRecommendationRecords(record && record.records);
  const records = limitAiRecommendationRecords(rawRecords);

  if (rawRecords.length > records.length) {
    logInfo("aiRecommendationRecords:trim stale records", {
      openId: maskText(openId),
      before: rawRecords.length,
      after: records.length
    });
    saveAiRecommendationRecords(records, openId).catch((error) => {
      logError("aiRecommendationRecords:background trim failed", error, {
        openId: maskText(openId),
        before: rawRecords.length,
        after: records.length
      });
    });
  }

  return records;
}

async function fetchOutfitRecords(openId, options = {}) {
  const caller = String(options.caller || "").trim() || "unknown";

  if (!db || !openId) {
    return [];
  }

  const docId = getOutfitRecordDocId(openId);

  const collection = db.collection(OUTFIT_RECORD_COLLECTION);
  const record = await getCollectionDoc(collection, docId, "GET_OUTFIT_RECORDS", {
    collectionName: OUTFIT_RECORD_COLLECTION,
    openId,
    caller,
    throwOnError: true
  });
  const records = sanitizeOutfitRecords(record && record.records);

  return records;
}

function hasLegacyAiRecommendationRecords(state) {
  return !!(state && Object.prototype.hasOwnProperty.call(state, "aiRecommendationRecords"));
}

function extractLegacyAiRecommendationRecords(state) {
  return sanitizeAiRecommendationRecords(state && state.aiRecommendationRecords);
}

function hasLegacyOutfitRecords(state) {
  return !!(state && Object.prototype.hasOwnProperty.call(state, "outfitRecords"));
}

function extractLegacyOutfitRecords(state) {
  return sanitizeOutfitRecords(state && state.outfitRecords);
}

function hasLegacySplitCollections(state) {
  return hasLegacyAiRecommendationRecords(state) || hasLegacyOutfitRecords(state);
}

async function cleanupLegacySplitCollections(collection, openId, state) {
  try {
    await withTimeout(
      collection.doc(getUserStateDocId(openId)).update({
        data: {
          state: sanitizeUserStatePayload(state, {
            removeWardrobeItems: false
          }),
          updatedAt: db.serverDate()
        }
      }),
      "CLEANUP_LEGACY_SPLIT_COLLECTIONS"
    );
  } catch (error) {
    logError("userState:cleanup legacy split collections failed", error, {
      openId: maskText(openId)
    });
  }
}

async function migrateLegacyUserState(collection, openId) {
  const response = await withTimeout(
    collection.where({
      _openid: openId
    }).limit(1).get(),
    "GET_LEGACY_USER_STATE"
  );

  if (!response.data.length) {
    return null;
  }

  const legacyRecord = response.data[0];
  const nextState = legacyRecord.state || defaultState;

  await withTimeout(
    collection.doc(getUserStateDocId(openId)).set({
      data: {
        state: sanitizeUserStatePayload(nextState, {
          removeWardrobeItems: false,
          removeAiRecommendationRecords: false,
          removeOutfitRecords: false
        }),
        createdAt: legacyRecord.createdAt || db.serverDate(),
        updatedAt: db.serverDate()
      }
    }),
    "MIGRATE_USER_STATE"
  );

  return nextState;
}

function init() {
  if (!wx.cloud) {
    console.warn("wx.cloud is unavailable");
    return false;
  }

  const resolvedEnv = resolveCloudInitEnv();
  logInfo("init:start", {
    requestedEnv: resolvedEnv || "DYNAMIC_CURRENT_ENV"
  });
  try {
    wx.cloud.init({
      env: resolvedEnv,
      traceUser: true
    });

    db = wx.cloud.database();
    logInfo("init:done", {
      databaseReady: !!db
    });
    return true;
  } catch (error) {
    db = null;
    console.error("[cloud] init failed", logError("init failed", error, {
      requestedEnv: resolvedEnv || "DYNAMIC_CURRENT_ENV"
    }));
    return false;
  }
}

async function login() {
  logInfo("authLogin:start", {
    functionName: AUTH_LOGIN_FUNCTION,
    timeoutMs: AUTH_LOGIN_TIMEOUT_MS
  });

  let result;
  try {
    result = await withTimeout(
      wx.cloud.callFunction({
        name: AUTH_LOGIN_FUNCTION
      }),
      "AUTH_LOGIN",
      AUTH_LOGIN_TIMEOUT_MS
    );
  } catch (error) {
    if (!isAuthLoginTimeoutError(error)) {
      logError("authLogin:call failed", error, {
        functionName: AUTH_LOGIN_FUNCTION
      });
      throw error;
    }

    logError("authLogin:call timeout, retrying", error, {
      functionName: AUTH_LOGIN_FUNCTION
    });

    try {
      result = await withTimeout(
        wx.cloud.callFunction({
          name: AUTH_LOGIN_FUNCTION
        }),
        "AUTH_LOGIN_RETRY",
        AUTH_LOGIN_TIMEOUT_MS
      );
    } catch (retryError) {
      logError("authLogin:retry failed", retryError, {
        functionName: AUTH_LOGIN_FUNCTION
      });
      throw retryError;
    }
  }

  const payload = result.result || {};
  if (!payload.openId) {
    const payloadError = new Error(payload.errorMessage || "AUTH_LOGIN_NO_OPENID");
    logError("authLogin:invalid payload", payloadError, {
      functionName: AUTH_LOGIN_FUNCTION,
      payload
    });
    throw payloadError;
  }

  logInfo("authLogin:success", {
    functionName: AUTH_LOGIN_FUNCTION,
    openId: maskText(payload.openId),
    unionIdPresent: !!payload.unionId,
    appId: payload.appId || ""
  });

  return payload;
}

async function fetchCurrentWeather(options = {}) {
  const requestedCity = String(options.city || "").trim();
  const city = requestedCity || getAutoWeatherCity();
  const force = !!options.force;
  const now = Date.now();

  if (
    !force &&
    weatherCache &&
    now - weatherCache.fetchedAt < WEATHER_CACHE_TTL_MS &&
    weatherCache.city === city
  ) {
    logInfo("weather:cache hit", {
      city: city || "auto"
    });
    return weatherCache.data;
  }

  logInfo("weather:fetch start", {
    functionName: WEATHER_FUNCTION,
    city: city || "auto",
    timeoutMs: REQUEST_TIMEOUT_MS
  });

  let result;
  try {
    result = await withTimeout(
      wx.cloud.callFunction({
        name: WEATHER_FUNCTION,
        data: city
          ? {
              city
            }
          : {}
      }),
      "FETCH_CURRENT_WEATHER"
    );
  } catch (error) {
    logError("weather:call failed", error, {
      functionName: WEATHER_FUNCTION,
      city: city || "auto"
    });
    throw error;
  }

  const payload = result.result || {};
  if (!payload.city || !payload.weather) {
    const payloadError = new Error(payload.errorMessage || "WEATHER_PAYLOAD_INVALID");
    logError("weather:invalid payload", payloadError, {
      functionName: WEATHER_FUNCTION,
      city: city || "auto",
      payload
    });
    throw payloadError;
  }

  weatherCache = {
    city: city || payload.city,
    fetchedAt: now,
    data: payload
  };

  if (!requestedCity) {
    setAutoWeatherCity(payload.city);
  }

  logInfo("weather:fetch success", {
    functionName: WEATHER_FUNCTION,
    city: payload.city,
    weather: payload.weather,
    temperature: payload.temperature
  });

  return payload;
}

async function fetchWeatherForecast(options = {}) {
  const requestedCity = String(options.city || "").trim();
  const city = requestedCity || getAutoWeatherCity();
  const force = !!options.force;
  const now = Date.now();

  if (
    !force &&
    weatherForecastCache &&
    now - weatherForecastCache.fetchedAt < WEATHER_CACHE_TTL_MS &&
    weatherForecastCache.city === city
  ) {
    logInfo("weatherForecast:cache hit", {
      city: city || "auto"
    });
    return weatherForecastCache.data;
  }

  logInfo("weatherForecast:fetch start", {
    functionName: WEATHER_FUNCTION,
    city: city || "auto",
    timeoutMs: REQUEST_TIMEOUT_MS
  });

  let result;
  try {
    result = await withTimeout(
      wx.cloud.callFunction({
        name: WEATHER_FUNCTION,
        data: city
          ? {
              city,
              type: "forecast"
            }
          : {
              type: "forecast"
            }
      }),
      "FETCH_WEATHER_FORECAST"
    );
  } catch (error) {
    logError("weatherForecast:call failed", error, {
      functionName: WEATHER_FUNCTION,
      city: city || "auto"
    });
    throw error;
  }

  const payload = result.result || {};
  if (!payload.city || !Array.isArray(payload.list) || !payload.list.length) {
    const payloadError = new Error(payload.errorMessage || "WEATHER_FORECAST_PAYLOAD_INVALID");
    logError("weatherForecast:invalid payload", payloadError, {
      functionName: WEATHER_FUNCTION,
      city: city || "auto",
      payload
    });
    throw payloadError;
  }

  weatherForecastCache = {
    city: city || payload.city,
    fetchedAt: now,
    data: payload
  };

  if (!requestedCity) {
    setAutoWeatherCity(payload.city);
  }

  logInfo("weatherForecast:fetch success", {
    functionName: WEATHER_FUNCTION,
    city: payload.city,
    count: payload.list.length
  });

  return payload;
}

async function fetchAutoWeatherForecast(options = {}) {
  const context = await resolveAutoWeatherContext({
    force: !!options.forceLocation
  });
  const city = String((context && (context.weatherCity || context.city)) || "").trim();

  return fetchWeatherForecast(
    city
      ? {
          city,
          force: !!options.forceWeather
        }
      : {
          force: !!options.forceWeather
        }
  );
}

async function fetchAutoCurrentWeather(options = {}) {
  const context = await resolveAutoWeatherContext({
    force: !!options.forceLocation
  });
  const city = String((context && (context.weatherCity || context.city)) || "").trim();

  return fetchCurrentWeather(
    city
      ? {
          city,
          force: !!options.forceWeather
        }
      : {
          force: !!options.forceWeather
        }
  );
}

async function fetchUserState(openId) {
  if (!db || !openId) {
    logInfo("userState:skip fetch", {
      databaseReady: !!db,
      openId: maskText(openId)
    });
    return null;
  }

  logInfo("userState:fetch start", {
    openId: maskText(openId)
  });

  const collection = db.collection(USER_STATE_COLLECTION);
  const [currentRecord, fetchedWardrobeItems, fetchedAiRecords, fetchedOutfitRecords] = await Promise.all([
    getUserStateDoc(collection, openId),
    fetchWardrobeItems(openId).catch((error) => {
      logError("wardrobeItems:fetch failed", error, {
        openId: maskText(openId)
      });
      throw error;
    }),
    fetchAiRecommendationRecords(openId, {
      caller: "fetchUserState"
    }).catch((error) => {
      logError("aiRecommendationRecords:fetch failed", error, {
        openId: maskText(openId)
      });
      throw error;
    }),
    fetchOutfitRecords(openId, {
      caller: "fetchUserState"
    }).catch((error) => {
      logError("outfitRecords:fetch failed", error, {
        openId: maskText(openId)
      });
      throw error;
    })
  ]);
  let statePayload = currentRecord ? currentRecord.state || {} : null;

  if (!statePayload) {
    try {
      const migratedState = await migrateLegacyUserState(collection, openId);
      if (migratedState) {
        statePayload = migratedState;
        logInfo("userState:migrated legacy", {
          openId: maskText(openId)
        });
      }
    } catch (error) {
      logError("userState:migrate legacy failed", error, {
        openId: maskText(openId)
      });
      throw error;
    }
  }

  if (!statePayload) {
    try {
      await withTimeout(
        collection.doc(getUserStateDocId(openId)).set({
          data: {
            state: sanitizeCloudState(defaultState),
            createdAt: db.serverDate(),
            updatedAt: db.serverDate()
          }
        }),
        "INIT_USER_STATE"
      );
      logInfo("userState:initialized", {
        openId: maskText(openId)
      });
    } catch (error) {
      logError("userState:init failed", error, {
        openId: maskText(openId)
      });
      throw error;
    }

    return null;
  }

  if (hasInvalidUserStateFields(statePayload)) {
    const sanitizedStatePayload = sanitizeUserStatePayload(statePayload, {
      removeWardrobeItems: false,
      removeAiRecommendationRecords: false,
      removeOutfitRecords: false
    });
    statePayload = sanitizedStatePayload;
    withTimeout(
      collection.doc(getUserStateDocId(openId)).update({
        data: {
          state: sanitizedStatePayload,
          updatedAt: db.serverDate()
        }
      }),
      "CLEANUP_USER_STATE"
    ).catch((error) => {
      console.warn("[cloud]", logError("userState:cleanup invalid fields failed", error, {
        openId: maskText(openId)
      }));
    });
  }

  const wardrobeItems = fetchedWardrobeItems || [];
  let aiRecommendationRecords = fetchedAiRecords || [];
  let outfitRecords = fetchedOutfitRecords || [];

  const legacyAiRecommendationRecords = extractLegacyAiRecommendationRecords(statePayload);
  const legacyOutfitRecords = extractLegacyOutfitRecords(statePayload);

  if (!aiRecommendationRecords.length && legacyAiRecommendationRecords.length) {
    const limitedLegacyAiRecommendationRecords = sanitizeAiRecommendationRecords(legacyAiRecommendationRecords);
    await saveAiRecommendationRecords(limitedLegacyAiRecommendationRecords, openId);
    aiRecommendationRecords = limitedLegacyAiRecommendationRecords;
    logInfo("aiRecommendationRecords:migrated legacy", {
      openId: maskText(openId),
      legacyCount: legacyAiRecommendationRecords.length,
      count: aiRecommendationRecords.length
    });
  }

  if (!outfitRecords.length && legacyOutfitRecords.length) {
    await saveOutfitRecords(legacyOutfitRecords, openId);
    outfitRecords = legacyOutfitRecords;
    logInfo("outfitRecords:migrated legacy", {
      openId: maskText(openId),
      legacyCount: legacyOutfitRecords.length
    });
  }

  if (hasLegacySplitCollections(statePayload)) {
    cleanupLegacySplitCollections(collection, openId, statePayload);
  }

  logInfo("userState:fetch hit", {
    openId: maskText(openId),
    wardrobeCount: wardrobeItems.length,
    aiRecommendationRecordCount: aiRecommendationRecords.length,
    outfitRecordCount: outfitRecords.length
  });

  return Object.assign({}, sanitizeCloudState(statePayload), {
    wardrobeItems,
    aiRecommendationRecords,
    outfitRecords
  });
}

async function saveUserState(state, openId) {
  if (!db || !openId) {
    logInfo("userState:skip save", {
      databaseReady: !!db,
      openId: maskText(openId)
    });
    return;
  }

  logInfo("userState:save start", {
    openId: maskText(openId)
  });

  const collection = db.collection(USER_STATE_COLLECTION);
  const docId = getUserStateDocId(openId);

  try {
    const updateResult = await withTimeout(
      collection.doc(docId).update({
        data: {
          state: sanitizeCloudState(state),
          updatedAt: db.serverDate()
        }
      }),
      "UPDATE_USER_STATE"
    );
    const updatedCount = ensureCloudUpdateApplied(updateResult, "UPDATE_USER_STATE_NO_DOCUMENT");
    logInfo("userState:update success", {
      openId: maskText(openId),
      updatedCount
    });
    return;
  } catch (error) {
    logError("userState:update failed, fallback set", error, {
      openId: maskText(openId),
      updatedCount: Number(error && error.updatedCount) || 0
    });
    try {
      await withTimeout(
        collection.doc(docId).set({
          data: {
            state: sanitizeCloudState(state),
            createdAt: db.serverDate(),
            updatedAt: db.serverDate()
          }
        }),
        "UPSERT_USER_STATE"
      );
      logInfo("userState:upsert success", {
        openId: maskText(openId)
      });
    } catch (setError) {
      logError("userState:upsert failed", setError, {
        openId: maskText(openId)
      });
      throw setError;
    }
  }
}

async function saveRecordCollection(options = {}) {
  const {
    collectionName,
    docId,
    openId,
    records,
    sanitizeRecords,
    logPrefix,
    updateTimeoutLabel,
    upsertTimeoutLabel
  } = options;

  if (!db || !openId) {
    logInfo(`${logPrefix}:skip save`, {
      databaseReady: !!db,
      openId: maskText(openId)
    });
    return;
  }

  const collection = db.collection(collectionName);
  const nextRecords = sanitizeRecords(records);

  logInfo(`${logPrefix}:save start`, {
    openId: maskText(openId),
    count: nextRecords.length
  });

  try {
    const updateResult = await withTimeout(
      collection.doc(docId).update({
        data: {
          userOpenId: openId,
          records: nextRecords,
          updatedAt: db.serverDate()
        }
      }),
      updateTimeoutLabel
    );
    const updatedCount = ensureCloudUpdateApplied(updateResult, `${updateTimeoutLabel}_NO_DOCUMENT`);
    logInfo(`${logPrefix}:update success`, {
      openId: maskText(openId),
      count: nextRecords.length,
      updatedCount
    });
    return;
  } catch (error) {
    console.warn(`[cloud] ${logPrefix}:update failed, fallback set`, {
      collectionName,
      docId,
      openId: maskText(openId),
      count: nextRecords.length,
      updatedCount: Number(error && error.updatedCount) || 0,
      error: serializeError(error)
    });
    logError(`${logPrefix}:update failed, fallback set`, error, {
      openId: maskText(openId),
      count: nextRecords.length,
      updatedCount: Number(error && error.updatedCount) || 0
    });
  }

  try {
    await withTimeout(
      collection.doc(docId).set({
        data: {
          userOpenId: openId,
          records: nextRecords,
          createdAt: db.serverDate(),
          updatedAt: db.serverDate()
        }
      }),
      upsertTimeoutLabel
    );
    logInfo(`${logPrefix}:upsert success`, {
      openId: maskText(openId),
      count: nextRecords.length
    });
  } catch (error) {
    console.error(`[cloud] ${logPrefix}:upsert failed`, {
      collectionName,
      docId,
      openId: maskText(openId),
      count: nextRecords.length,
      error: serializeError(error)
    });
    logError(`${logPrefix}:upsert failed`, error, {
      openId: maskText(openId),
      count: nextRecords.length
    });
    throw error;
  }
}

async function saveAiRecommendationRecords(records, openId) {
  return saveRecordCollection({
    collectionName: AI_RECOMMENDATION_RECORD_COLLECTION,
    docId: getAiRecommendationRecordDocId(openId),
    openId,
    records,
    sanitizeRecords: sanitizeAiRecommendationRecords,
    logPrefix: "aiRecommendationRecords",
    updateTimeoutLabel: "UPDATE_AI_RECOMMENDATION_RECORDS",
    upsertTimeoutLabel: "UPSERT_AI_RECOMMENDATION_RECORDS"
  });
}

async function saveOutfitRecords(records, openId) {
  return saveRecordCollection({
    collectionName: OUTFIT_RECORD_COLLECTION,
    docId: getOutfitRecordDocId(openId),
    openId,
    records,
    sanitizeRecords: sanitizeOutfitRecords,
    logPrefix: "outfitRecords",
    updateTimeoutLabel: "UPDATE_OUTFIT_RECORDS",
    upsertTimeoutLabel: "UPSERT_OUTFIT_RECORDS"
  });
}

async function syncWardrobeItemsDelta(delta, openId) {
  if (!db || !openId) {
    logInfo("wardrobeItems:skip delta sync", {
      databaseReady: !!db,
      openId: maskText(openId)
    });
    return;
  }

  const payload = delta && typeof delta === "object" ? delta : {};
  const creates = sanitizeWardrobeItems(payload.creates);
  const updates = Array.isArray(payload.updates) ? payload.updates : [];
  const removedIds = Array.from(
    new Set(
      (Array.isArray(payload.removedIds) ? payload.removedIds : [])
        .map((itemId) => String(itemId || "").trim())
        .filter(Boolean)
    )
  );

  if (!creates.length && !updates.length && !removedIds.length) {
    return;
  }

  const collection = db.collection(WARDROBE_ITEM_COLLECTION);
  const counts = {
    openId: maskText(openId),
    createdCount: creates.length,
    updatedCount: updates.length,
    removedCount: removedIds.length
  };
  logInfo("wardrobeItems:delta sync start", counts);

  function writableFields(item) {
    const data = clone(item);
    delete data._id;
    delete data._openid;
    delete data.userOpenId;
    delete data.id;
    delete data._aiCloudUpdatedAt;
    return data;
  }

  const createTasks = creates.map(async (item) => {
    try {
      return await withTimeout(collection.add({ data: Object.assign(writableFields(item), {
        _id: String(item.id), id: String(item.id), userOpenId: openId
      }) }), "CREATE_WARDROBE_ITEM");
    } catch (error) {
      if (item.aiPipeline === "arcai-transparent-v1") {
        const existing = await withTimeout(collection.doc(String(item.id)).get(), "READ_WARDROBE_ITEM").catch(() => null);
        const data = existing && existing.data;
        if (data && String(data._openid || data.userOpenId || "") === openId && data.sourceImage === item.sourceImage) return;
      }
      throw error;
    }
  });
  const updateTasks = updates.map(async ({ id, fields }) => {
    const data = writableFields(fields);
    if (!Object.keys(data).length) return;
    if (data.precheckClothSubject === null) {
      data.precheckClothSubject = db.command.set(null);
    }
    const result = await withTimeout(
      collection.doc(String(id)).update({ data }),
      "UPDATE_WARDROBE_ITEM"
    );
    ensureCloudUpdateApplied(result, "UPDATE_WARDROBE_ITEM_NO_DOCUMENT");
  });

  const removeTasks = removedIds.map((itemId) =>
    withTimeout(
      collection.doc(itemId).remove(),
      "REMOVE_WARDROBE_ITEM"
    ).catch((error) => {
      if (isMissingRecordError(error)) {
        return null;
      }
      throw error;
    })
  );

  try {
    await Promise.all(createTasks.concat(updateTasks, removeTasks));
    logInfo("wardrobeItems:delta sync success", counts);
  } catch (error) {
    logError("wardrobeItems:delta sync failed", error, counts);
    throw error;
  }
}

function isMissingRecordError(error) {
  const message = String((error && (error.errMsg || error.message || error.errCode)) || "").toLowerCase();
  return (
    message.indexOf("not exist") >= 0 ||
    message.indexOf("does not exist") >= 0 ||
    message.indexOf("document") >= 0 && message.indexOf("exist") >= 0 ||
    message.indexOf("不存在") >= 0
  );
}

async function fetchTravelPlans(openId) {
  if (!db || !openId) {
    logInfo("travelPlan:skip fetch", {
      databaseReady: !!db,
      openId: maskText(openId)
    });
    return [];
  }

  logInfo("travelPlan:fetch start", {
    openId: maskText(openId)
  });

  const collection = db.collection(TRAVEL_PLAN_COLLECTION);

  try {
    let records = await fetchPagedCollectionDocs(
      collection,
      {
        userOpenId: openId
      },
      "GET_TRAVEL_PLANS",
      {
        orderByField: "updatedAt",
        orderByDirection: "desc"
      }
    );

    if (!records.length) {
      records = await fetchPagedCollectionDocs(
        collection,
        {
          _openid: openId
        },
        "GET_TRAVEL_PLANS_LEGACY",
        {
          orderByField: "updatedAt",
          orderByDirection: "desc"
        }
      );
    }

    const plans = records
      .map(normalizeTravelPlanDoc)
      .filter(Boolean)
      .sort((left, right) => getItemTimestamp(right.updatedAt) - getItemTimestamp(left.updatedAt));
    logInfo("travelPlan:fetch success", {
      openId: maskText(openId),
      count: plans.length
    });
    return plans;
  } catch (error) {
    logError("travelPlan:fetch failed", error, {
      openId: maskText(openId)
    });
    throw error;
  }
}

async function createTravelPlan(plan, openId) {
  if (!db || !openId) {
    const error = new Error("CREATE_TRAVEL_PLAN_UNAVAILABLE");
    logError("travelPlan:create unavailable", error, {
      databaseReady: !!db,
      openId: maskText(openId)
    });
    throw error;
  }

  const payload = sanitizeTravelPlan(plan);
  const collection = db.collection(TRAVEL_PLAN_COLLECTION);

  logInfo("travelPlan:create start", {
    openId: maskText(openId),
    title: payload.title
  });

  try {
    const result = await withTimeout(
      collection.add({
        data: Object.assign({}, payload, {
          userOpenId: openId,
          createdAt: db.serverDate(),
          updatedAt: db.serverDate()
        })
      }),
      "CREATE_TRAVEL_PLAN"
    );

    const createdPlan = Object.assign(
      {
        id: result && result._id ? result._id : ""
      },
      payload
    );

    logInfo("travelPlan:create success", {
      openId: maskText(openId),
      planId: createdPlan.id
    });
    return createdPlan;
  } catch (error) {
    logError("travelPlan:create failed", error, {
      openId: maskText(openId),
      title: payload.title
    });
    throw error;
  }
}

async function updateTravelPlan(planId, patch, openId) {
  if (!db || !openId || !planId) {
    logInfo("travelPlan:skip update", {
      databaseReady: !!db,
      openId: maskText(openId),
      planId: planId || ""
    });
    return null;
  }

  const nextPatch = Object.assign({}, patch || {});
  if (Array.isArray(nextPatch.days) || Array.isArray(nextPatch.packingItems)) {
    const mergedPlan = sanitizeTravelPlan(Object.assign({}, travelPlan, nextPatch));
    if (Array.isArray(nextPatch.days)) {
      nextPatch.days = mergedPlan.days;
    }
    if (Array.isArray(nextPatch.packingItems)) {
      nextPatch.packingItems = mergedPlan.packingItems;
    }
  }

  if (nextPatch.packing) {
    nextPatch.packing = Object.assign({}, defaultState.packing, nextPatch.packing);
  }

  if (Object.prototype.hasOwnProperty.call(nextPatch, "currentDay")) {
    nextPatch.currentDay = String(nextPatch.currentDay || "1");
  }

  const collection = db.collection(TRAVEL_PLAN_COLLECTION);

  logInfo("travelPlan:update start", {
    openId: maskText(openId),
    planId
  });

  try {
    await withTimeout(
      collection.doc(planId).update({
        data: Object.assign({}, nextPatch, {
          updatedAt: db.serverDate()
        })
      }),
      "UPDATE_TRAVEL_PLAN"
    );

    logInfo("travelPlan:update success", {
      openId: maskText(openId),
      planId
    });
    return true;
  } catch (error) {
    logError("travelPlan:update failed", error, {
      openId: maskText(openId),
      planId
    });
    throw error;
  }
}

async function deleteTravelPlan(planId, openId) {
  if (!db || !openId || !planId) {
    logInfo("travelPlan:skip delete", {
      databaseReady: !!db,
      openId: maskText(openId),
      planId: planId || ""
    });
    return null;
  }

  const collection = db.collection(TRAVEL_PLAN_COLLECTION);

  logInfo("travelPlan:delete start", {
    openId: maskText(openId),
    planId
  });

  try {
    await withTimeout(
      collection.doc(planId).remove(),
      "DELETE_TRAVEL_PLAN"
    );

    logInfo("travelPlan:delete success", {
      openId: maskText(openId),
      planId
    });
    return true;
  } catch (error) {
    logError("travelPlan:delete failed", error, {
      openId: maskText(openId),
      planId
    });
    throw error;
  }
}

function getFileExtension(filePath) {
  const rawPath = String(filePath || "").split("?")[0];
  const matched = rawPath.match(/\.([a-zA-Z0-9]+)$/);
  return matched ? matched[1].toLowerCase() : "png";
}

async function uploadAvatar(filePath, openId) {
  if (!filePath) {
    return "";
  }

  const nextOpenId = String(openId || "").trim();
  if (!nextOpenId) {
    throw new Error("UPLOAD_AVATAR_NO_OPENID");
  }

  const extension = getFileExtension(filePath);
  const cloudPath = `${AVATAR_DIR}/${nextOpenId}/${Date.now()}.${extension}`;

  logInfo("avatar:upload start", {
    openId: maskText(nextOpenId),
    cloudPath
  });

  let result;
  try {
    result = await withTimeout(
      wx.cloud.uploadFile({
        cloudPath,
        filePath
      }),
      "UPLOAD_AVATAR"
    );
  } catch (error) {
    logError("avatar:upload failed", error, {
      openId: maskText(nextOpenId),
      cloudPath
    });
    throw error;
  }

  const fileID = result && result.fileID;
  if (!fileID) {
    const uploadError = new Error("UPLOAD_AVATAR_NO_FILE_ID");
    logError("avatar:upload invalid payload", uploadError, {
      openId: maskText(nextOpenId),
      cloudPath
    });
    throw uploadError;
  }

  logInfo("avatar:upload success", {
    openId: maskText(nextOpenId),
    cloudPath,
    fileID: maskText(fileID)
  });

  return fileID;
}

async function uploadWardrobeImage(filePath, openId, uploadId) {
  if (!filePath) {
    return "";
  }

  const nextOpenId = String(openId || "").trim();
  if (!nextOpenId) {
    throw new Error("UPLOAD_WARDROBE_IMAGE_NO_OPENID");
  }

  const extension = getFileExtension(filePath);
  const fileName = /^[a-z0-9_-]{1,128}$/i.test(String(uploadId || ""))
    ? uploadId : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const cloudPath = `${WARDROBE_DIR}/${nextOpenId}/${fileName}.${extension}`;

  const startedAt = Date.now();
  const result = await withTimeout(
    wx.cloud.uploadFile({ cloudPath, filePath }),
    "UPLOAD_WARDROBE_IMAGE",
    WARDROBE_UPLOAD_TIMEOUT_MS
  );
  const fileID = result && result.fileID;
  if (!fileID) throw new Error("UPLOAD_WARDROBE_IMAGE_NO_FILE_ID");
  logUpload("原图上传", "成功", uploadId || fileName, startedAt);

  return {
    fileID,
    cloudPath
  };
}

function getCachedProcessedImageUrl(fileID, rule = WARDROBE_PREVIEW_RULE) {
  const nextFileID = String(fileID || "").trim();
  if (!nextFileID) {
    return "";
  }
  if (nextFileID.indexOf("cloud://") !== 0) {
    return nextFileID;
  }
  const cacheEntry = tempUrlCache[nextFileID];
  if (cacheEntry && cacheEntry.url && cacheEntry.expireAt > Date.now()) {
    return appendProcessRule(cacheEntry.url, rule, nextFileID);
  }
  return nextFileID;
}

async function getProcessedImageUrls(fileIDs = [], rule = WARDROBE_PREVIEW_RULE) {
  const nextFileIDs = Array.from(new Set((fileIDs || []).filter(Boolean)));
  if (!nextFileIDs.length) {
    return {};
  }

  const now = Date.now();
  const resultMap = {};
  const missingFileIDs = [];

  nextFileIDs.forEach((fileID) => {
    const cacheEntry = tempUrlCache[fileID];
    if (
      cacheEntry &&
      cacheEntry.url &&
      cacheEntry.expireAt > now
    ) {
      resultMap[fileID] = appendProcessRule(cacheEntry.url, rule, fileID);
      return;
    }

    if (String(fileID).indexOf("cloud://") !== 0) {
      resultMap[fileID] = fileID;
      return;
    }

    missingFileIDs.push(fileID);
  });

  if (!missingFileIDs.length) {
    return resultMap;
  }

  logInfo("wardrobeImage:tempUrl start", {
    count: missingFileIDs.length
  });

  const chunks = [];
  for (let index = 0; index < missingFileIDs.length; index += 50) {
    chunks.push(missingFileIDs.slice(index, index + 50));
  }

  const chunkResults = await Promise.all(
    chunks.map((chunk) =>
      withTimeout(
        getTempFileURL({
          fileList: chunk
        }),
        "GET_WARDROBE_TEMP_URL"
      ).catch((error) => {
        logError("wardrobeImage:tempUrl failed", error, {
          count: chunk.length
        });
        return { fileList: [] };
      })
    )
  );

  chunkResults.forEach((response) => {
    ((response && response.fileList) || []).forEach((item) => {
      const fileID = item.fileID || "";
      const tempFileURL = item.tempFileURL || "";
      const fallbackUrl = tempFileURL || fileID;

      if (fileID) {
        tempUrlCache[fileID] = {
          url: fallbackUrl,
          expireAt: now + TEMP_URL_CACHE_TTL_MS
        };
        resultMap[fileID] = appendProcessRule(fallbackUrl, rule, fileID);
      }
    });
  });

  missingFileIDs.forEach((fileID) => {
    if (!resultMap[fileID]) {
      resultMap[fileID] = fileID;
    }
  });

  logInfo("wardrobeImage:tempUrl success", {
    count: missingFileIDs.length
  });

  return resultMap;
}

async function resolveWardrobeImageUrl(fileIDOrUrl) {
  const nextValue = String(fileIDOrUrl || "").trim();
  if (!nextValue) {
    throw new Error("WARDROBE_RECOGNIZE_NO_IMAGE");
  }

  if (nextValue.indexOf("cloud://") !== 0) {
    return nextValue;
  }

  const response = await withTimeout(
    getTempFileURL({
      fileList: [nextValue]
    }),
    "GET_WARDROBE_RECOGNIZE_TEMP_URL"
  );
  const fileInfo =
    (response.fileList || []).find((item) => item.fileID === nextValue) ||
    (response.fileList || [])[0];
  const tempFileURL = fileInfo && (fileInfo.tempFileURL || fileInfo.download_url || fileInfo.tempFileUrl);
  if (!tempFileURL) {
    throw new Error("WARDROBE_RECOGNIZE_NO_TEMP_URL");
  }

  return tempFileURL;
}

// 手动推进一条衣物图片的异步处理（调用 wardrobeMatting_Worker 的手动触发模式，推进一步）。
// 用途：定时器未触发/排队卡住时，由前端轮询主动推进，不等定时器。
// 约定「永不抛错」：预检/生图是重活，调用可能接近云函数超时上限，
// 调用方不应因为一次推进失败而回滚 UI 状态，统一返回 { ok, reason }。
async function advanceWardrobeMattingStep(itemId, options = {}) {
  const nextItemId = String(itemId || "").trim();
  if (!nextItemId) {
    return { ok: false, reason: "ADVANCE_MATTING_NO_ITEM_ID" };
  }

  const startedAt = Date.now();
  const data = options.retry ? {
    itemId: nextItemId, action: "retry", version: String(options.version || ""),
    sourceImage: String(options.sourceImage || ""), updatedAt: String(options.updatedAt || ""),
    confirmRecreate: options.confirmRecreate === true
  } : {
    itemId: nextItemId, version: String(options.version || ""), stage: String(options.stage || "")
  };

  try {
    const result = await withTimeout(
      wx.cloud.callFunction({ name: WARDROBE_MATTING_WORKER_FUNCTION, data }),
      "ADVANCE_WARDROBE_MATTING",
      WARDROBE_MATTING_TIMEOUT_MS
    );
    const payload = (result && result.result) || {};
    if (payload.error) {
      logUpload("Worker调用", "失败", nextItemId, startedAt);
      return { ok: false, reason: String(payload.errorMessage || payload.error) };
    }

    // 业务阶段结果由页面状态日志汇总；正常调度与抢锁跳过不重复打印。
    return {
      ok: true,
      processed: Number(payload.processed || 0),
      results: Array.isArray(payload.results) ? payload.results : []
    };
  } catch (error) {
    logUpload("Worker调用", "失败（调用异常/超时）", nextItemId, startedAt);
    return { ok: false, reason: (error && (error.message || error.errMsg)) || "ADVANCE_MATTING_FAILED" };
  }
}


async function matchWardrobeOutfits(options = {}) {
  const clothes = Array.isArray(options.clothes) ? options.clothes.filter(Boolean) : [];
  if (!clothes.length) {
    throw new Error("AI_MATCH_OUTFIT_NO_CLOTHES");
  }

  logInfo("aiMatchOutfit:start", {
    functionName: AI_MATCH_OUTFIT_FUNCTION,
    timeoutMs: AI_MATCH_OUTFIT_TIMEOUT_MS,
    clothesCount: clothes.length
  });

  let result;
  try {
    result = await withTimeout(
      wx.cloud.callFunction({
        name: AI_MATCH_OUTFIT_FUNCTION,
        data: {
          clothes,
          temp: options.temp,
          higher: options.higher,
          weight: options.weight,
          weather: options.weather,
          apparentTemperature: options.apparentTemperature,
          airQuality: options.airQuality,
          dressingIndex: options.dressingIndex,
          tempSensitivity: options.tempSensitivity,
          gender: options.gender,
          scene: options.scene,
          stylePref: options.stylePref
        }
      }),
      "AI_MATCH_OUTFIT",
      AI_MATCH_OUTFIT_TIMEOUT_MS
    );
  } catch (error) {
    logError("aiMatchOutfit:call failed", error, {
      functionName: AI_MATCH_OUTFIT_FUNCTION,
      clothesCount: clothes.length
    });
    throw error;
  }

  const payload = result.result || {};
  if (payload.error) {
    const payloadError = new Error(payload.errorMessage || payload.error || "AI_MATCH_OUTFIT_REMOTE_ERROR");
    logError("aiMatchOutfit:remote error", payloadError, {
      functionName: AI_MATCH_OUTFIT_FUNCTION,
      payload
    });
    throw payloadError;
  }

  if (!Array.isArray(payload.matches) || !payload.matches.length) {
    const payloadError = new Error(payload.errorMessage || "AI_MATCH_OUTFIT_INVALID_PAYLOAD");
    logError("aiMatchOutfit:invalid payload", payloadError, {
      functionName: AI_MATCH_OUTFIT_FUNCTION,
      payload
    });
    throw payloadError;
  }

  logInfo("aiMatchOutfit:success", {
    functionName: AI_MATCH_OUTFIT_FUNCTION,
    matchCount: payload.matches.length
  });

  return payload;
}

async function checkWeatherRecommendation(options = {}) {
  const clothes = Array.isArray(options.clothes) ? options.clothes.filter(Boolean) : [];
  if (!clothes.length) {
    return {
      hasRecommendation: false,
      reason: "衣橱中暂无可检测衣物",
      matchedItems: [],
      suggestion: ""
    };
  }

  logInfo("aiWeatherRecommendationCheck:start", {
    functionName: AI_WEATHER_RECOMMENDATION_CHECK_FUNCTION,
    timeoutMs: AI_WEATHER_RECOMMENDATION_CHECK_TIMEOUT_MS,
    clothesCount: clothes.length
  });

  let result;
  try {
    result = await withTimeout(
      wx.cloud.callFunction({
        name: AI_WEATHER_RECOMMENDATION_CHECK_FUNCTION,
        data: {
          clothes,
          weather: options.weather,
          temperature: options.temperature,
          lowest: options.lowest,
          highest: options.highest
        }
      }),
      "AI_WEATHER_RECOMMENDATION_CHECK",
      AI_WEATHER_RECOMMENDATION_CHECK_TIMEOUT_MS
    );
  } catch (error) {
    if (isWeatherRecommendationCheckTransientError(error)) {
      logInfo("aiWeatherRecommendationCheck:call transient", {
        functionName: AI_WEATHER_RECOMMENDATION_CHECK_FUNCTION,
        clothesCount: clothes.length,
        message: error.message || ""
      });
    } else {
      logError("aiWeatherRecommendationCheck:call failed", error, {
        functionName: AI_WEATHER_RECOMMENDATION_CHECK_FUNCTION,
        clothesCount: clothes.length
      });
    }
    throw error;
  }

  const payload = result.result || {};
  if (payload.error) {
    const payloadError = new Error(
      payload.errorMessage || payload.error || "AI_WEATHER_RECOMMENDATION_CHECK_REMOTE_ERROR"
    );
    if (isWeatherRecommendationCheckTransientError(payloadError)) {
      logInfo("aiWeatherRecommendationCheck:remote transient", {
        functionName: AI_WEATHER_RECOMMENDATION_CHECK_FUNCTION,
        message: payloadError.message || ""
      });
    } else {
      logError("aiWeatherRecommendationCheck:remote error", payloadError, {
        functionName: AI_WEATHER_RECOMMENDATION_CHECK_FUNCTION,
        payload
      });
    }
    throw payloadError;
  }

  if (typeof payload.hasRecommendation !== "boolean") {
    const payloadError = new Error(
      payload.errorMessage || "AI_WEATHER_RECOMMENDATION_CHECK_INVALID_PAYLOAD"
    );
    logError("aiWeatherRecommendationCheck:invalid payload", payloadError, {
      functionName: AI_WEATHER_RECOMMENDATION_CHECK_FUNCTION,
      payload
    });
    throw payloadError;
  }

  logInfo("aiWeatherRecommendationCheck:success", {
    functionName: AI_WEATHER_RECOMMENDATION_CHECK_FUNCTION,
    hasRecommendation: payload.hasRecommendation
  });

  return payload;
}

async function callTransferAction(action, data = {}, timeoutMs = TRANSFER_TIMEOUT_MS) {
  const nextAction = String(action || "").trim();
  if (!nextAction) {
    throw new Error("TRANSFER_ACTION_REQUIRED");
  }

  logInfo("transfer:call start", {
    functionName: TRANSFER_FUNCTION,
    action: nextAction,
    timeoutMs
  });

  let result;
  try {
    result = await withTimeout(
      wx.cloud.callFunction({
        name: TRANSFER_FUNCTION,
        data: Object.assign({}, data || {}, {
          action: nextAction
        })
      }),
      `TRANSFER_${nextAction}`,
      timeoutMs
    );
  } catch (error) {
    logError("transfer:call failed", error, {
      functionName: TRANSFER_FUNCTION,
      action: nextAction
    });
    throw error;
  }

  const payload = result.result || {};
  if (payload.error) {
    const payloadError = new Error(payload.errorMessage || payload.error || "TRANSFER_REMOTE_ERROR");
    logError("transfer:remote error", payloadError, {
      functionName: TRANSFER_FUNCTION,
      action: nextAction,
      payload
    });
    throw payloadError;
  }

  return payload;
}

async function publishTransferPost(wardrobeItem, options = {}) {
  const item = wardrobeItem && typeof wardrobeItem === "object" ? wardrobeItem : {};
  const wardrobeItemId = String(item.id || item._id || options.wardrobeItemId || "").trim();

  return callTransferAction("publishTransferPost", {
    wardrobeItemId,
    outfitItemIds: Array.isArray(options.outfitItemIds) ? options.outfitItemIds : (wardrobeItemId ? [wardrobeItemId] : []),
    wardrobeItem: item,
    userProfile: options.userProfile || {},
    ownerNickname: options.ownerNickname || "",
    ownerAvatar: options.ownerAvatar || "",
    categoryLabel: options.categoryLabel || "",
    sceneLabel: options.sceneLabel || "",
    title: options.title || "",
    caption: options.caption || "",
    image: options.image || ""
  });
}

// 发布穿搭分享（多单品）：分享一套由多件单品组成的搭配。
async function publishOutfitPost(options = {}) {
  return callTransferAction("publishTransferPost", {
    outfitItemIds: Array.isArray(options.outfitItemIds) ? options.outfitItemIds : [],
    outfitItems: Array.isArray(options.outfitItems) ? options.outfitItems : [],
    userProfile: options.userProfile || {},
    ownerNickname: options.ownerNickname || "",
    ownerAvatar: options.ownerAvatar || "",
    categoryLabel: options.categoryLabel || "",
    sceneLabel: options.sceneLabel || "",
    title: options.title || "",
    caption: options.caption || "",
    image: options.image || "",
    category: options.category || ""
  });
}

async function syncTransferPostsForWardrobeDelta(delta, options = {}) {
  const payload = delta && typeof delta === "object" ? delta : {};
  const transferUpserts = Array.isArray(payload.transferUpserts) ? payload.transferUpserts : payload.upserts;
  const upserts = sanitizeWardrobeItems(transferUpserts).filter(
    (item) =>
      item &&
      (item.isForTransfer ||
        item.transferPostId ||
        String(item.transferStatus || "").trim() === "offline" ||
        String(item.transferStatus || "").trim() === "sold")
  );

  if (!upserts.length) {
    return [];
  }

  const results = [];
  for (let index = 0; index < upserts.length; index += 1) {
    const item = upserts[index];
    try {
      const result = await publishTransferPost(item, {
        userProfile: options.userProfile || {}
      });
      results.push({
        itemId: item.id,
        ok: true,
        result
      });
    } catch (error) {
      console.warn("[cloud] transfer:publish from wardrobe delta failed", {
        itemId: item && item.id,
        error: serializeError(error)
      });
      results.push({
        itemId: item && item.id,
        ok: false,
        error: serializeError(error)
      });
    }
  }

  return results;
}

async function fetchTransferPosts(options = {}) {
  return callTransferAction("fetchTransferPosts", {
    tab: options.tab || "",
    category: options.category || options.filter || "",
    sort: options.sort || "",
    limit: options.limit || 40
  });
}

async function fetchTransferPostDetail(postId) {
  return callTransferAction("fetchTransferPostDetail", {
    postId
  });
}

async function toggleTransferFavorite(postId) {
  return callTransferAction("toggleTransferFavorite", {
    postId
  });
}

async function incrementTransferPostView(postId) {
  return callTransferAction("incrementTransferPostView", {
    postId
  });
}

// 跟着穿：把别人的穿搭分享收藏到「跟着穿」列表（不污染个人单品库）。
async function followOutfitToWardrobe(postId) {
  return callTransferAction("followOutfitToWardrobe", {
    postId
  });
}

async function deleteTransferPost(postId) {
  return callTransferAction("deleteTransferPost", {
    postId
  });
}

async function reportTransferPost(postId, reason = "") {
  return callTransferAction("reportTransferPost", {
    postId,
    reason
  });
}

async function fetchFollowedOutfits(options = {}) {
  return callTransferAction("fetchFollowedOutfits", {
    limit: options.limit || 40
  });
}

function formatCloudError(error, fallback) {
  if (!error) return formatUserMessage("", fallback);
  const code = typeof error === "string" ? error : error.code || error.message || "";
  return formatUserMessage(code, fallback || (error && error.message) || "");
}

module.exports = {
  init,
  formatCloudError,
  login,
  fetchWeatherForecast,
  fetchAutoCurrentWeather,
  fetchAutoWeatherForecast,
  resolveAutoWeatherContext,
  fetchUserState,
  saveUserState,
  fetchWardrobeItems,
  mergeWardrobeAiResult,
  fetchAiRecommendationRecords,
  saveAiRecommendationRecords,
  fetchOutfitRecords,
  saveOutfitRecords,
  syncWardrobeItemsDelta,
  fetchTravelPlans,
  createTravelPlan,
  updateTravelPlan,
  deleteTravelPlan,
  uploadAvatar,
  logUpload,
  uploadWardrobeImage,
  getCachedProcessedImageUrl,
  getProcessedImageUrls,
  resolveWardrobeImageUrl,
  advanceWardrobeMattingStep,
  matchWardrobeOutfits,
  checkWeatherRecommendation,
  publishOutfitPost,
  syncTransferPostsForWardrobeDelta,
  fetchTransferPosts,
  fetchTransferPostDetail,
  toggleTransferFavorite,
  incrementTransferPostView,
  followOutfitToWardrobe,
  deleteTransferPost,
  reportTransferPost,
  fetchFollowedOutfits
};
