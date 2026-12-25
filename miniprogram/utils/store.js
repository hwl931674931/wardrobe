const { defaultState, normalizeDefaultImageRef } = require("./data");
const { estimateUtf8Bytes, DEFAULT_STORAGE_LIMIT_BYTES } = require("./storage-quota");

const STORAGE_KEY = "closet_codex_state_v1";
const SHARDED_STATE_KEYS = [
  "wardrobeItems",
  "outfitRecords",
  "aiRecommendationRecords",
  "travelPlansCache",
  "followedOutfits"
];
const STORAGE_SHARD_PREFIX = "closet_codex_shard_";
const STORAGE_SHARD_SUFFIX = "_v1";
const LOCAL_VOLATILE_STATE_KEYS = ["homeManualOutfitSelection"];
const ASYNC_SAVE_DEBOUNCE_MS = 120;

let saveDebounceTimer = null;
let pendingSaveSnapshot = null;
const lastSerializedCache = {};

function getShardStorageKey(field) {
  return `${STORAGE_SHARD_PREFIX}${field}${STORAGE_SHARD_SUFFIX}`;
}

function isObjectRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeWardrobeItems(items) {
  return (Array.isArray(items) ? items : []).map((item) => {
    if (!item || typeof item !== "object") {
      return item;
    }

    return Object.assign({}, item, {
      image: normalizeDefaultImageRef(item.image),
      sourceImage: normalizeDefaultImageRef(item.sourceImage),
      processedImage: normalizeDefaultImageRef(item.processedImage),
      cutoutImage: normalizeDefaultImageRef(item.cutoutImage),
      displayImage: normalizeDefaultImageRef(item.displayImage)
    });
  });
}

function sanitizeLocalPersistedState(state) {
  const nextState = clone(state || defaultState);
  LOCAL_VOLATILE_STATE_KEYS.forEach((key) => {
    nextState[key] = clone(defaultState[key]);
  });
  return nextState;
}

function mergeState(baseState, patchState) {
  const nextState = clone(baseState || defaultState);
  const patch = isObjectRecord(patchState) ? patchState : {};

  Object.keys(patch).forEach((key) => {
    if (
      key === "packing" ||
      key === "preferences" ||
      key === "auth" ||
      key === "userProfile" ||
      key === "onboarding" ||
      key === "aiOutfitMeta" ||
      key === "homeRecommendationMeta" ||
      key === "homeManualOutfitSelection"
    ) {
      const defaultValue = defaultState[key];
      if (isObjectRecord(patch[key])) {
        nextState[key] = Object.assign(
          {},
          isObjectRecord(nextState[key]) ? nextState[key] : defaultValue,
          patch[key]
        );
      }
      return;
    }
    nextState[key] = patch[key];
  });

  if (!Array.isArray(nextState.favorites)) {
    nextState.favorites = clone(defaultState.favorites);
  }

  if (!Array.isArray(nextState.wardrobeItems)) {
    nextState.wardrobeItems = clone(defaultState.wardrobeItems);
  }
  nextState.wardrobeItems = normalizeWardrobeItems(nextState.wardrobeItems);

  if (!isObjectRecord(nextState.packing)) {
    nextState.packing = clone(defaultState.packing);
  }

  if (!isObjectRecord(nextState.preferences)) {
    nextState.preferences = clone(defaultState.preferences);
  }

  if (!isObjectRecord(nextState.auth)) {
    nextState.auth = clone(defaultState.auth);
  }

  if (!isObjectRecord(nextState.userProfile)) {
    nextState.userProfile = clone(defaultState.userProfile);
  }

  if (!isObjectRecord(nextState.onboarding)) {
    nextState.onboarding = clone(defaultState.onboarding);
  }

  if (!Array.isArray(nextState.aiOutfitMatches)) {
    nextState.aiOutfitMatches = clone(defaultState.aiOutfitMatches);
  }

  if (!isObjectRecord(nextState.aiOutfitMeta)) {
    nextState.aiOutfitMeta = clone(defaultState.aiOutfitMeta);
  }

  if (!isObjectRecord(nextState.homeRecommendationMeta)) {
    nextState.homeRecommendationMeta = clone(defaultState.homeRecommendationMeta);
  }

  if (!isObjectRecord(nextState.homeManualOutfitSelection)) {
    nextState.homeManualOutfitSelection = clone(defaultState.homeManualOutfitSelection);
  }

  if (!Array.isArray(nextState.aiRecommendationRecords)) {
    nextState.aiRecommendationRecords = clone(defaultState.aiRecommendationRecords);
  }

  if (!Array.isArray(nextState.outfitRecords)) {
    nextState.outfitRecords = clone(defaultState.outfitRecords);
  }

  if (!Array.isArray(nextState.followedOutfits)) {
    nextState.followedOutfits = clone(defaultState.followedOutfits);
  }

  if (!Array.isArray(nextState.travelPlansCache)) {
    nextState.travelPlansCache = clone(defaultState.travelPlansCache);
  }

  return nextState;
}

function writeStorageKeyAsync(key, value) {
  let serialized = "";
  try {
    serialized = JSON.stringify(value);
  } catch (error) {
    return;
  }

  if (lastSerializedCache[key] === serialized) {
    return;
  }

  if (typeof wx !== "undefined" && typeof wx.setStorage === "function") {
    wx.setStorage({
      key,
      data: value,
      success() {
        lastSerializedCache[key] = serialized;
      },
      fail(error) {
        console.warn("save local state shard failed", key, error);
      }
    });
    return;
  }

  if (typeof wx !== "undefined" && typeof wx.setStorageSync === "function") {
    try {
      wx.setStorageSync(key, value);
      lastSerializedCache[key] = serialized;
    } catch (error) {
      console.warn("save local state sync fallback failed", key, error);
    }
  }
}

function persistShardedState(state) {
  const sanitized = sanitizeLocalPersistedState(state);
  const coreState = Object.assign({}, sanitized, { __sharded: true });

  SHARDED_STATE_KEYS.forEach((field) => {
    const fieldValue = sanitized[field];
    delete coreState[field];
    writeStorageKeyAsync(getShardStorageKey(field), fieldValue);
  });

  writeStorageKeyAsync(STORAGE_KEY, coreState);
}

function loadState() {
  try {
    const raw = wx.getStorageSync(STORAGE_KEY);
    if (!raw || typeof raw !== "object") {
      return clone(defaultState);
    }

    const hydrated = Object.assign({}, raw);
    if (hydrated.__sharded) {
      SHARDED_STATE_KEYS.forEach((field) => {
        try {
          const shard = wx.getStorageSync(getShardStorageKey(field));
          if (shard !== "" && shard !== undefined && shard !== null) {
            hydrated[field] = shard;
          }
        } catch (error) {
          console.warn("load local state shard failed", field, error);
        }
      });
      delete hydrated.__sharded;
    }

    return mergeState(defaultState, sanitizeLocalPersistedState(hydrated));
  } catch (error) {
    return clone(defaultState);
  }
}

function saveState(state, options = {}) {
  pendingSaveSnapshot = state;
  if (options && options.immediate) {
    if (saveDebounceTimer) {
      clearTimeout(saveDebounceTimer);
      saveDebounceTimer = null;
    }
    const snapshot = pendingSaveSnapshot;
    pendingSaveSnapshot = null;
    persistShardedState(snapshot);
    return;
  }

  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
  }
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    const snapshot = pendingSaveSnapshot;
    pendingSaveSnapshot = null;
    if (snapshot) {
      persistShardedState(snapshot);
    }
  }, ASYNC_SAVE_DEBOUNCE_MS);
}

function flushState() {
  if (pendingSaveSnapshot) {
    saveState(pendingSaveSnapshot, { immediate: true });
  }
}

function inspectLocalStorageUsage() {
  const shards = {};
  let totalBytes = 0;
  const allKeys = [STORAGE_KEY].concat(SHARDED_STATE_KEYS.map(getShardStorageKey));
  allKeys.forEach((key) => {
    try {
      const value = typeof wx !== "undefined" && wx.getStorageSync ? wx.getStorageSync(key) : null;
      const bytes = value ? estimateUtf8Bytes(value) : 0;
      shards[key] = bytes;
      totalBytes += bytes;
    } catch (error) {
      shards[key] = 0;
    }
  });
  return {
    totalBytes,
    limitBytes: DEFAULT_STORAGE_LIMIT_BYTES,
    ratio: Number((totalBytes / DEFAULT_STORAGE_LIMIT_BYTES).toFixed(3)),
    shards
  };
}

module.exports = {
  STORAGE_KEY,
  SHARDED_STATE_KEYS,
  defaultState,
  clone,
  mergeState,
  loadState,
  saveState,
  flushState,
  inspectLocalStorageUsage
};
