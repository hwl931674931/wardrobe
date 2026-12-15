const cloud = require("./utils/cloud");
const store = require("./utils/store");
const auth = require("./utils/auth");
const { envId } = require("./utils/env");

function resolveCloudEnv() {
  if (envId) {
    return envId;
  }

  if (typeof wx !== "undefined" && wx.cloud && wx.cloud.DYNAMIC_CURRENT_ENV) {
    return wx.cloud.DYNAMIC_CURRENT_ENV;
  }

  return "";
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

function isTransientCloudAuthError(error) {
  const message = String(
    (error && (error.errMsg || error.message || error.errCode)) || ""
  ).toUpperCase();

  return (
    message.indexOf("FAILED TO FETCH") >= 0 ||
    message.indexOf("AUTH_LOGIN_TIMEOUT") >= 0 ||
    message.indexOf("WEBAPI_GETWXAASYNCSECINFO") >= 0 ||
    message.indexOf("SYSTEM ERROR") >= 0 ||
    message.indexOf("ABORT") >= 0 ||
    message.indexOf("CA:23") >= 0
  );
}

function showConfirmModal(options = {}) {
  return new Promise((resolve) => {
    wx.showModal({
      title: options.title || "\u8bf7\u5148\u767b\u5f55",
      content:
        options.content ||
        "\u5f53\u524d\u64cd\u4f5c\u9700\u8981\u5148\u767b\u5f55\uff0c\u662f\u5426\u524d\u5f80\u4e2a\u4eba\u4e2d\u5fc3\u8fdb\u884c\u6388\u6743\u767b\u5f55\uff1f",
      confirmText: options.confirmText || "\u53bb\u767b\u5f55",
      cancelText: options.cancelText || "\u53d6\u6d88",
      confirmColor: "#74575b",
      success: resolve,
      fail() {
        resolve({
          confirm: false,
          cancel: true
        });
      }
    });
  });
}

function buildNextUserProfile(currentState, profilePatch = {}) {
  return Object.assign(
    {},
    currentState.userProfile || store.defaultState.userProfile,
    profilePatch,
    {
      styleTag:
        profilePatch.styleTag ||
        (currentState.userProfile && currentState.userProfile.styleTag) ||
        (currentState.preferences && currentState.preferences.style) ||
        store.defaultState.userProfile.styleTag
    }
  );
}

async function prepareProfilePatch(cloudReady, openId, profilePatch = {}) {
  const incomingProfilePatch = Object.assign({}, profilePatch);

  if (incomingProfilePatch.avatarTempFilePath && cloudReady && openId) {
    incomingProfilePatch.avatarUrl = await cloud.uploadAvatar(
      incomingProfilePatch.avatarTempFilePath,
      openId
    );
  }

  delete incomingProfilePatch.avatarTempFilePath;
  return incomingProfilePatch;
}

function isSameWardrobeItems(left, right) {
  try {
    return JSON.stringify(left || []) === JSON.stringify(right || []);
  } catch (error) {
    return false;
  }
}

function isSameRecordList(left, right) {
  try {
    return JSON.stringify(left || []) === JSON.stringify(right || []);
  } catch (error) {
    return false;
  }
}

const DEFAULT_WARDROBE_ITEM_ID_MAP = (store.defaultState.wardrobeItems || []).reduce((result, item) => {
  if (item && item.id) {
    result[item.id] = true;
  }
  return result;
}, {});

function normalizeCloudWardrobeItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter((item) => item && item.id && !DEFAULT_WARDROBE_ITEM_ID_MAP[item.id])
    .map((item) => store.clone(item));
}

function buildWardrobeItemStateMap(items) {
  return normalizeCloudWardrobeItems(items).reduce((result, item) => {
    result[item.id] = {
      item,
      serialized: JSON.stringify(item)
    };
    return result;
  }, {});
}

function buildWardrobeSyncDelta(previousItems, nextItems) {
  const previousMap = buildWardrobeItemStateMap(previousItems);
  const nextMap = buildWardrobeItemStateMap(nextItems);
  const creates = [];
  const updates = [];
  const workerFields = ["mattingStage", "mattingLockedAt", "mattingJobId", "mattingJobSubmittedAt", "precheckClothSubject", "aiGenerateMode", "aiGenerateAttemptId", "aiSourceRevision"];
  Object.keys(nextMap).forEach((itemId) => {
    const item = nextMap[itemId].item;
    const previous = previousMap[itemId];
    if (!previous) {
      creates.push(item);
      return;
    }
    if (previous.serialized === nextMap[itemId].serialized) {
      return;
    }

    const arcAi = item.aiPipeline === "arcai-transparent-v1";
    const resetArcAi = arcAi && item.mattingStage === "precheck" && item.aiTaskVersion !== previous.item.aiTaskVersion;
    const resetMatting = resetArcAi || (!arcAi && item.mattingStage === "precheck" && item.mattingStatus === "processing" &&
      item.mattingRequestedAt && item.mattingRequestedAt !== previous.item.mattingRequestedAt);
    const fields = {};
    const arcAiWorkerFields = [
      "aiPipeline", "aiTaskVersion", "aiTaskClaim", "aiFailedStage", "aiTransparentVerified",
      "mattingStatus", "mattingRequestedAt", "mattingCompletedAt", "mattingError", "mattingErrorCode",
      "cutoutStatus", "cutoutRequestedAt", "cutoutCompletedAt", "cutoutError", "cutoutErrorCode",
      "aiRecognitionStatus", "aiRecognitionRequestedAt", "aiRecognitionCompletedAt", "aiRecognitionError", "aiRecognitionErrorCode",
      "sourceImage", "processedImage", "cutoutImage", "image"
    ];
    Object.keys(item).forEach((key) => {
      if (key === "_aiCloudUpdatedAt" || workerFields.indexOf(key) >= 0 || (arcAi && arcAiWorkerFields.indexOf(key) >= 0)) return;
      if (JSON.stringify(item[key]) !== JSON.stringify(previous.item[key])) fields[key] = item[key];
    });
    if (resetArcAi) {
      workerFields.concat(arcAiWorkerFields).forEach((key) => { fields[key] = item[key]; });
    } else if (resetMatting) {
      // Reset even values that are already empty locally: the Worker may have updated them remotely.
      Object.assign(fields, {
        sourceImage: item.sourceImage,
        image: "",
        processedImage: "",
        cutoutImage: "",
        mattingStage: "precheck",
        mattingStatus: "processing",
        mattingLockedAt: "",
        mattingJobId: "",
        mattingJobSubmittedAt: "",
        precheckClothSubject: null,
        mattingError: "",
        mattingErrorCode: "",
        mattingCompletedAt: "",
        cutoutStatus: "processing",
        cutoutRequestedAt: item.mattingRequestedAt,
        cutoutError: "",
        cutoutErrorCode: "",
        cutoutCompletedAt: "",
        aiRecognitionStatus: "processing",
        aiRecognitionRequestedAt: item.mattingRequestedAt,
        aiRecognitionError: "",
        aiRecognitionErrorCode: "",
        aiRecognitionCompletedAt: ""
      });
    }
    if (Object.keys(fields).length) {
      updates.push({ id: itemId, fields });
    }
  });
  const removedIds = Object.keys(previousMap).filter((itemId) => !nextMap[itemId]);
  const transferUpserts = Object.keys(nextMap)
    .filter((itemId) => {
      const previousItem = previousMap[itemId] && previousMap[itemId].item;
      const nextItem = nextMap[itemId] && nextMap[itemId].item;
      const changed = !previousMap[itemId] || previousMap[itemId].serialized !== nextMap[itemId].serialized;
      const touchedTransfer =
        !!(previousItem && (previousItem.isForTransfer || previousItem.transferPostId)) ||
        !!(nextItem && (nextItem.isForTransfer || nextItem.transferPostId));

      return changed && touchedTransfer;
    })
    .map((itemId) => nextMap[itemId].item)
    .concat(
      removedIds
        .map((itemId) => previousMap[itemId] && previousMap[itemId].item)
        .filter((item) => item && (item.isForTransfer || item.transferPostId))
        .map((item) =>
          Object.assign({}, item, {
            isForTransfer: false,
            transferStatus: "offline"
          })
        )
    );

  return {
    creates,
    updates,
    transferUpserts,
    removedIds,
    hasChanges: creates.length > 0 || updates.length > 0 || removedIds.length > 0 || transferUpserts.length > 0
  };
}

function buildScopedAuthState(authPatch = {}, baseState = null) {
  const nextBaseState = baseState || store.defaultState;
  return store.mergeState(nextBaseState, {
    auth: authPatch
  });
}

function shouldReuseLocalUserState(previousOpenId, nextOpenId) {
  return !!previousOpenId && !!nextOpenId && previousOpenId === nextOpenId;
}

App({
  globalData: {
    env: resolveCloudEnv(),
    envId,
    readyPromise: null,
    state: store.loadState(),
    cloudReady: false,
    lastBootstrapHydratedAt: 0,
    lastBootstrapOpenId: "",
    stateUpdateQueue: Promise.resolve()
  },

  onLaunch() {
    this.globalData.readyPromise = this.bootstrap();
  },

  onHide() {
    store.flushState();
  },

  async bootstrap() {
    const localState = this.globalData.state || store.loadState();
    this.globalData.state = localState;

    this.globalData.cloudReady = cloud.init();
    if (!this.globalData.cloudReady) {
      return localState;
    }

    const authState = localState.auth || store.defaultState.auth;
    if (!authState.isLoggedIn || !authState.openId) {
      return localState;
    }

    // 与 authLogin 并发预取已知 openId 的云端数据，将冷启动云函数耗时与 4 路查库重叠。
    const speculativeFetch = cloud
      .fetchUserState(authState.openId)
      .then((data) => ({ ok: true, data }))
      .catch((error) => ({ ok: false, error }));

    let refreshedAuth = null;
    let authRefreshTransientError = false;
    try {
      const authResult = await cloud.login();
      refreshedAuth = {
        isLoggedIn: true,
        openId: authResult.openId || "",
        unionId: authResult.unionId || authState.unionId || "",
        loginAt: authState.loginAt || new Date().toISOString(),
        sessionValid: true
      };
    } catch (error) {
      authRefreshTransientError = isTransientCloudAuthError(error);
      console.error("[app] bootstrap:refresh auth failed", serializeError(error));
    }

    if (!refreshedAuth || !refreshedAuth.openId) {
      if (authRefreshTransientError) {
        this.globalData.state = localState;
        return localState;
      }

      const preservedState = store.mergeState(localState, {
        auth: Object.assign({}, authState, {
          sessionValid: false
        })
      });
      this.globalData.state = preservedState;
      store.saveState(preservedState);
      return preservedState;
    }

    const sameAccount = shouldReuseLocalUserState(authState.openId, refreshedAuth.openId);
    const hydratedState = sameAccount
      ? buildScopedAuthState(refreshedAuth, localState)
      : buildScopedAuthState(refreshedAuth);
    this.globalData.state = hydratedState;

    let mergedState = hydratedState;
    try {
      let remoteState = null;
      if (sameAccount) {
        const speculativeResult = await speculativeFetch;
        if (!speculativeResult.ok) {
          throw speculativeResult.error;
        }
        remoteState = speculativeResult.data;
      } else {
        remoteState = await cloud.fetchUserState(refreshedAuth.openId);
      }

      if (remoteState) {
        mergedState = store.mergeState(hydratedState, remoteState);
        this.globalData.state = mergedState;
      }
      this.globalData.lastBootstrapHydratedAt = Date.now();
      this.globalData.lastBootstrapOpenId = refreshedAuth.openId;
    } catch (error) {
      console.error("[app] bootstrap:hydrate failed", serializeError(error));
    }

    store.saveState(mergedState);
    return this.globalData.state;
  },

  async ensureReady() {
    if (this.globalData.readyPromise) {
      await this.globalData.readyPromise;
    }
    return this.globalData.state;
  },

  getState() {
    return this.globalData.state;
  },

  async refreshWardrobeAiResults() {
    const { auth: authState, wardrobeItems } = this.getState();
    const openId = authState && authState.openId;
    if (!this.globalData.cloudReady || !openId || !authState.isLoggedIn ||
        !wardrobeItems.some((item) => item && item.id && !DEFAULT_WARDROBE_ITEM_ID_MAP[item.id])) return false;

    try {
      const remoteItems = await cloud.fetchWardrobeItems(openId);
      const remoteById = new Map(remoteItems.map((item) => [item.id, item]));
      let changed = false;
      await this.updateState((state) => {
        if ((state.auth || {}).openId !== openId) return {};
        const items = state.wardrobeItems.map((item) => {
          if (!item || !item.id || DEFAULT_WARDROBE_ITEM_ID_MAP[item.id]) return item;
          const next = cloud.mergeWardrobeAiResult(item, remoteById.get(item.id));
          if (next !== item) changed = true;
          return next;
        });
        return changed ? { wardrobeItems: items } : {};
      }, { sync: false });
      return changed;
    } catch (error) {
      console.warn("[衣物上传] 同步处理结果失败");
      return false;
    }
  },

  async updateState(updater, options = {}) {
    const previousQueue = this.globalData.stateUpdateQueue || Promise.resolve();
    const runUpdate = async () => {
      const sync = options.sync !== false;
      const currentState = this.globalData.state || store.loadState();
      const nextPatch = typeof updater === "function" ? updater(store.clone(currentState)) : updater;
      const nextState = store.mergeState(currentState, nextPatch);
      const wardrobeChanged = !isSameWardrobeItems(currentState.wardrobeItems, nextState.wardrobeItems);
      const aiRecommendationRecordsChanged = !isSameRecordList(
        currentState.aiRecommendationRecords,
        nextState.aiRecommendationRecords
      );
      const outfitRecordsChanged = !isSameRecordList(currentState.outfitRecords, nextState.outfitRecords);
      const wardrobeSyncDelta = wardrobeChanged
        ? buildWardrobeSyncDelta(currentState.wardrobeItems, nextState.wardrobeItems)
        : null;
      const openId = nextState.auth && nextState.auth.openId;
      const commitWardrobeFirst = options.commitWardrobeFirst && wardrobeSyncDelta && wardrobeSyncDelta.hasChanges;
      if (commitWardrobeFirst) {
        if (!this.globalData.cloudReady || !openId) throw new Error("WARDROBE_CLOUD_NOT_READY");
        await cloud.syncWardrobeItemsDelta(wardrobeSyncDelta, openId);
      }
      this.globalData.state = nextState;
      store.saveState(nextState);

      if (sync && this.globalData.cloudReady && openId) {
        try {
          await cloud.saveUserState(nextState, openId);
        } catch (error) {
          console.warn("cloud sync failed", error);
        }

        if (wardrobeChanged) {
          try {
            if (wardrobeSyncDelta && wardrobeSyncDelta.hasChanges) {
              if (!commitWardrobeFirst) await cloud.syncWardrobeItemsDelta(wardrobeSyncDelta, openId);
              await cloud.syncTransferPostsForWardrobeDelta(wardrobeSyncDelta, {
                userProfile: nextState.userProfile || {}
              });
            }
          } catch (error) {
            console.warn("cloud wardrobe delta sync failed", error);
          }
        }

        if (aiRecommendationRecordsChanged) {
          try {
            await cloud.saveAiRecommendationRecords(nextState.aiRecommendationRecords, openId);
          } catch (error) {
            console.warn("cloud ai recommendation records sync failed", error);
          }
        }

        if (outfitRecordsChanged) {
          try {
            await cloud.saveOutfitRecords(nextState.outfitRecords, openId);
          } catch (error) {
            console.warn("[app] updateState:sync outfitRecords failed", serializeError(error));
          }
        }
      } else if (outfitRecordsChanged) {
        console.warn("[app] updateState:skip outfitRecords cloud sync", {
          sync,
          cloudReady: !!this.globalData.cloudReady,
          hasOpenId: !!openId,
          openId: openId || ""
        });
      }

      return nextState;
    };

    const nextQueue = previousQueue.catch(() => {}).then(runUpdate);
    this.globalData.stateUpdateQueue = nextQueue.catch(() => {});
    return nextQueue;
  },

  async resetState() {
    const currentState = this.globalData.state || store.loadState();
    const nextState = store.clone(store.defaultState);
    this.globalData.state = nextState;
    store.saveState(nextState);
    auth.clearSession();

    return nextState;
  },

  async login(profilePatch = {}) {
    const currentState = this.globalData.state || store.loadState();
    const loginAt = new Date().toISOString();

    if (!this.globalData.cloudReady) {
      console.warn("[app] login:cloud unavailable, use local fallback");
      const nextUserProfile = buildNextUserProfile(currentState, profilePatch);
      const nextState = store.mergeState(currentState, {
        auth: {
          isLoggedIn: true,
          openId: "",
          unionId: "",
          loginAt,
          sessionValid: false
        },
        userProfile: nextUserProfile
      });
      this.globalData.state = nextState;
      store.saveState(nextState);
      return {
        state: nextState,
        isNewUser: false
      };
    }

    try {
      const authResult = await cloud.login();
      const nextAuth = {
        isLoggedIn: true,
        openId: authResult.openId || "",
        unionId: authResult.unionId || "",
        loginAt,
        sessionValid: true
      };

      auth.saveSession({
        openId: nextAuth.openId,
        loginAt: nextAuth.loginAt
      });
      const shouldReuseCurrentState = shouldReuseLocalUserState(
        (currentState.auth && currentState.auth.openId) || "",
        nextAuth.openId
      );
      let nextState = shouldReuseCurrentState
        ? buildScopedAuthState(nextAuth, currentState)
        : buildScopedAuthState(nextAuth);
      let remoteState = null;
      let isNewUser = false;

      try {
        remoteState = await cloud.fetchUserState(nextAuth.openId);
        if (remoteState) {
          nextState = store.mergeState(nextState, remoteState);
        } else {
          isNewUser = true;
        }
      } catch (error) {
        console.error("[app] login:fetch remote state failed", serializeError(error));
      }

      const preparedProfilePatch = await prepareProfilePatch(
        this.globalData.cloudReady,
        nextAuth.openId,
        profilePatch
      );

      if (Object.keys(preparedProfilePatch).length) {
        const nextUserProfile = buildNextUserProfile(nextState, preparedProfilePatch);
        nextState = store.mergeState(nextState, {
          userProfile: nextUserProfile
        });
      }

      this.globalData.state = nextState;
      store.saveState(nextState);

      try {
        if (Object.keys(preparedProfilePatch).length) {
          await cloud.saveUserState(nextState, nextAuth.openId);
        }
        await cloud.saveAiRecommendationRecords(nextState.aiRecommendationRecords, nextAuth.openId);
        await cloud.saveOutfitRecords(nextState.outfitRecords, nextAuth.openId);
      } catch (error) {
        console.error("[app] login:save remote data failed", serializeError(error));
      }

      return {
        state: nextState,
        isNewUser
      };
    } catch (error) {
      console.error("[app] login:cloud auth failed, fallback to local auth", serializeError(error));
      if (isCloudAuthPermissionError(error)) {
        throw error;
      }
      const preparedProfilePatch = Object.assign({}, profilePatch);
      delete preparedProfilePatch.avatarTempFilePath;
      const fallbackState = store.mergeState(currentState, {
        auth: {
          isLoggedIn: true,
          openId: "",
          unionId: "",
          loginAt,
          sessionValid: false
        },
        userProfile: buildNextUserProfile(currentState, preparedProfilePatch)
      });
      this.globalData.state = fallbackState;
      store.saveState(fallbackState);
      return {
        state: fallbackState,
        isNewUser: false
      };
    }
  },

  async loginFast(profilePatch = {}) {
    const currentState = this.globalData.state || store.loadState();
    const loginAt = new Date().toISOString();
    const localProfilePatch = Object.assign({}, profilePatch);
    delete localProfilePatch.avatarTempFilePath;

    if (!this.globalData.cloudReady) {
      console.warn("[app] loginFast:cloud unavailable, use local fallback");
      const nextState = store.mergeState(currentState, {
        auth: {
          isLoggedIn: true,
          openId: "",
          unionId: "",
          loginAt,
          sessionValid: false
        },
        userProfile: buildNextUserProfile(currentState, localProfilePatch)
      });
      this.globalData.state = nextState;
      store.saveState(nextState);
      return {
        state: nextState,
        isNewUser: false
      };
    }

    try {
      const authResult = await cloud.login();
      const nextAuth = {
        isLoggedIn: true,
        openId: authResult.openId || "",
        unionId: authResult.unionId || "",
        loginAt,
        sessionValid: true
      };
      auth.saveSession({
        openId: nextAuth.openId,
        loginAt: nextAuth.loginAt
      });

      const shouldReuseCurrentState = shouldReuseLocalUserState(
        (currentState.auth && currentState.auth.openId) || "",
        nextAuth.openId
      );
      const scopedState = shouldReuseCurrentState
        ? buildScopedAuthState(nextAuth, currentState)
        : buildScopedAuthState(nextAuth);
      const nextState = store.mergeState(scopedState, {
        userProfile: buildNextUserProfile(scopedState, localProfilePatch)
      });

      this.globalData.state = nextState;
      store.saveState(nextState);
      return {
        state: nextState,
        isNewUser: false
      };
    } catch (error) {
      console.error("[app] loginFast:cloud auth failed", serializeError(error));
      if (isCloudAuthPermissionError(error)) {
        throw error;
      }

      const fallbackState = store.mergeState(currentState, {
        auth: {
          isLoggedIn: true,
          openId: "",
          unionId: "",
          loginAt,
          sessionValid: false
        },
        userProfile: buildNextUserProfile(currentState, localProfilePatch)
      });
      this.globalData.state = fallbackState;
      store.saveState(fallbackState);
      return {
        state: fallbackState,
        isNewUser: false
      };
    }
  },

  async finishLoginSync(profilePatch = {}) {
    const currentState = this.globalData.state || store.loadState();
    const authState = currentState.auth || store.defaultState.auth;
    const openId = authState.openId || "";

    if (!(this.globalData.cloudReady && openId)) {
      return currentState;
    }

    let nextState = currentState;
    try {
      const remoteState = await cloud.fetchUserState(openId);
      if (remoteState) {
        nextState = store.mergeState(nextState, remoteState);
      }
    } catch (error) {
      console.error("[app] finishLoginSync:fetch remote state failed", serializeError(error));
    }

    const preparedProfilePatch = await prepareProfilePatch(
      this.globalData.cloudReady,
      openId,
      profilePatch
    );

    nextState = store.mergeState(nextState, {
      auth: authState,
      userProfile: buildNextUserProfile(nextState, preparedProfilePatch)
    });

    this.globalData.state = nextState;
    store.saveState(nextState);

    try {
      await cloud.saveUserState(nextState, openId);
      await cloud.saveAiRecommendationRecords(nextState.aiRecommendationRecords, openId);
      await cloud.saveOutfitRecords(nextState.outfitRecords, openId);
    } catch (error) {
      console.error("[app] finishLoginSync:save remote data failed", serializeError(error));
      throw error;
    }

    return nextState;
  },

  isLoggedIn() {
    const state = this.globalData.state || store.loadState();
    return !!(state.auth && state.auth.isLoggedIn);
  },

  async requireLoginAction() {
    await this.ensureReady();
    if (this.isLoggedIn()) {
      return true;
    }

    const modalResult = await showConfirmModal();
    if (!modalResult.confirm) {
      return false;
    }

    return new Promise((resolve) => {
      wx.switchTab({
        url: "/pages/profile/index",
        success() {
          resolve(false);
        },
        fail() {
          resolve(false);
        }
      });
    });
  }
});
