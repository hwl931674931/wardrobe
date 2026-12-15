function createHomeRecommendationHelpers(deps = {}) {
  const {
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
  } = deps;
  const HOME_MANUAL_LOOK_READY_COPY = "当前搭配已准备就绪，点击下方按钮即可收录为今日穿搭。";
  const HOME_MANUAL_LOOK_EMPTY_COPY = "当前画布已清空，点击空白区域即可重新添加单品。";

  function shouldShowHeroAiTips(recommendationStatus, manualSelection, heroDisplayState) {
    return (
      recommendationStatus === HOME_RECOMMENDATION_STATUS_READY &&
      !hasManualSelectionChange(manualSelection) &&
      !!String((heroDisplayState && heroDisplayState.baseTopItemId) || "").trim() &&
      (!!String((heroDisplayState && heroDisplayState.baseBottomItemId) || "").trim() ||
        !(heroDisplayState && heroDisplayState.showBottomSlot))
    );
  }

  function buildHeroSlotScene(currentScene, sceneId, topItem, bottomItem, description) {
    const heroItems = [topItem, bottomItem].filter(Boolean);

    return Object.assign({}, currentScene, {
      heroTop: getWardrobePreviewSource(topItem) || currentScene.heroTop,
      heroBottom:
        getWardrobePreviewSource(bottomItem) ||
        getWardrobePreviewSource(topItem) ||
        currentScene.heroBottom,
      heroDescription:
        description || buildWardrobeHeroDescription(sceneId, heroItems, currentScene.heroDescription),
      lookName: buildWardrobeLookName(heroItems, currentScene.lookName),
      heroTopItemId: String((topItem && topItem.id) || "").trim(),
      heroBottomItemId: String((bottomItem && bottomItem.id) || "").trim()
    });
  }

  function buildHeroSlotViewSafe(slot, item) {
    const slotLabel = slot === "top" ? "\u4e0a\u8863" : "\u4e0b\u88c5";
    const image = getWardrobePreviewSource(item);

    if (!item || !image) {
      return {
        slot,
        itemId: "",
        image: "",
        empty: true,
        title: `\u6dfb\u52a0${slotLabel}`,
        subtitle: `\u70b9\u51fb\u9009\u62e9${slotLabel}`
      };
    }

    return {
      slot,
      itemId: String(item.id || "").trim(),
      image,
      empty: false,
      title: String(item.title || "").trim() || slotLabel,
      subtitle: `\u70b9\u51fb\u66f4\u6362${slotLabel}`
    };
  }

  function buildHeroSceneSlotView(slot, scene) {
    const currentScene = scene || homeScenes.commute;
    const image = String(
      slot === "bottom" ? currentScene.heroBottom || "" : currentScene.heroTop || ""
    ).trim();

    if (!image) {
      return buildHeroSlotViewSafe(slot, null);
    }

    return {
      slot,
      itemId: "",
      image,
      empty: false,
      title: String(currentScene.lookName || "").trim(),
      subtitle: String(currentScene.heroDescription || "").trim()
    };
  }

  function buildHeroRecommendationViewStateSafe(currentScene, options = {}) {
    const status = options.status || HOME_RECOMMENDATION_STATUS_READY;
    const reason = String(options.reason || "").trim();
    const copyText = String(options.copyText || reason || "").trim();

    if (status === "checking") {
      return {
        heroRecommendationStatus: "checking",
        heroRecommendationReason: reason || HOME_RECOMMENDATION_CHECKING_TEXT,
        heroActionText: "\u68c0\u6d4b\u4e2d",
        heroActionDisabled: true,
        heroCopyText: copyText || HOME_RECOMMENDATION_CHECKING_TEXT
      };
    }

    if (status === HOME_RECOMMENDATION_STATUS_UNAVAILABLE) {
      return {
        heroRecommendationStatus: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
        heroRecommendationReason: reason || "\u6682\u65e0\u63a8\u8350",
        heroActionText: options.actionText || "\u6682\u65e0\u63a8\u8350",
        heroActionDisabled:
          typeof options.actionDisabled === "boolean" ? options.actionDisabled : true,
        heroCopyText: copyText || HOME_NO_RECOMMENDATION_COPY
      };
    }

    return {
      heroRecommendationStatus: HOME_RECOMMENDATION_STATUS_READY,
      heroRecommendationReason: reason,
      heroActionText: options.actionText || currentScene.cta,
      heroActionDisabled:
        typeof options.actionDisabled === "boolean" ? options.actionDisabled : false,
      heroCopyText: copyText || currentScene.heroDescription
    };
  }

  function buildHomeHeroDisplayStateSafe(options = {}) {
    const scene = options.scene || homeScenes.commute;
    const wardrobeMap = buildWardrobeMap((options.wardrobeItems || []).filter(getWardrobePreviewSource));
    const manualSelection = options.manualSelection || {};
    const hasLocalManualSelection = !!options.hasLocalManualSelection;
    const allowRecommendationSlots = options.recommendationStatus === HOME_RECOMMENDATION_STATUS_READY;
    const showSceneEffectSlots = !!options.showSceneEffectSlots;
    const baseTopItem = allowRecommendationSlots ? wardrobeMap[scene.heroTopItemId] || null : null;
    const baseBottomItem = allowRecommendationSlots ? wardrobeMap[scene.heroBottomItemId] || null : null;
    const topItem = isHeroSlotHidden(manualSelection.topId)
      ? null
      : wardrobeMap[manualSelection.topId] || baseTopItem || null;
    const bottomItem = isHeroSlotHidden(manualSelection.bottomId)
      ? null
      : wardrobeMap[manualSelection.bottomId] || baseBottomItem || null;
    const singlePieceMode = (allowRecommendationSlots || !!topItem) && isDressItem(topItem);
    const hasTop = !!topItem;
    const hasBottom = !!bottomItem;
    const hasCompleteLook = hasTop && (hasBottom || singlePieceMode);
    const hasManualSelection = hasManualSelectionChange(manualSelection);
    const showTopSlot = showSceneEffectSlots ? true : hasTop;
    const showBottomSlot = showSceneEffectSlots
      ? !!String(scene.heroBottom || "").trim()
      : !singlePieceMode && hasBottom;
    const missingLabel = hasTop ? "\u4e0b\u88c5" : "\u4e0a\u8863";
    let nextScene = scene;
    let viewState = null;

    if (hasTop || hasBottom) {
      const manualReason = singlePieceMode
        ? `\u5df2\u4e3a\u4f60\u624b\u52a8\u642d\u914d ${buildWardrobeLookName([topItem], scene.lookName)}\u3002`
        : hasTop && hasBottom
          ? `\u5df2\u4e3a\u4f60\u624b\u52a8\u642d\u914d ${buildWardrobeLookName([topItem, bottomItem], scene.lookName)}\u3002`
          : `\u5148\u9009\u597d${hasTop ? "\u4e0a\u8863" : "\u4e0b\u88c5"}\uff0c\u518d\u8865\u4e00\u4ef6${missingLabel}\u5c31\u80fd\u7ec4\u6210\u4eca\u65e5\u7a7f\u642d\u3002`;
      nextScene = buildHeroSlotScene(
        scene,
        scene.id,
        topItem,
        bottomItem,
        allowRecommendationSlots ? scene.heroDescription : manualReason
      );
    }

    if (hasCompleteLook && hasLocalManualSelection) {
      viewState = buildHeroRecommendationViewStateSafe(nextScene, {
        status: HOME_RECOMMENDATION_STATUS_READY,
        copyText: HOME_MANUAL_LOOK_READY_COPY
      });
    } else if (hasLocalManualSelection) {
      const manualPendingCopy =
        hasTop || hasBottom
          ? `还差一件${missingLabel}，点击空白区域继续补齐今日搭配。`
          : HOME_MANUAL_LOOK_EMPTY_COPY;
      viewState = buildHeroRecommendationViewStateSafe(nextScene, {
        status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
        reason: hasTop || hasBottom ? `\u8fd8\u5dee\u4e00\u4ef6${missingLabel}` : "\u5f53\u524d\u7a7f\u642d\u5df2\u6e05\u7a7a",
        actionText: "\u7ee7\u7eed\u9009\u62e9",
        copyText: manualPendingCopy
      });
    } else if (!allowRecommendationSlots && !showSceneEffectSlots) {
      viewState = buildHeroRecommendationViewStateSafe(nextScene, {
        status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
        reason: String(options.reason || "\u6682\u65e0\u63a8\u8350").trim() || "\u6682\u65e0\u63a8\u8350",
        copyText: HOME_NO_RECOMMENDATION_COPY
      });
    }

    return {
      scene: nextScene,
      viewState,
      topSlot: showSceneEffectSlots ? buildHeroSceneSlotView("top", nextScene) : buildHeroSlotViewSafe("top", topItem),
      bottomSlot: showSceneEffectSlots
        ? buildHeroSceneSlotView("bottom", nextScene)
        : buildHeroSlotViewSafe("bottom", bottomItem),
      showTopSlot,
      showBottomSlot,
      panelTapSlot: showBottomSlot && hasTop && !hasBottom ? "bottom" : "top",
      baseTopItemId: String((baseTopItem && baseTopItem.id) || "").trim(),
      baseBottomItemId: String((baseBottomItem && baseBottomItem.id) || "").trim()
    };
  }

  function buildManualSelectionFromRecord(record) {
    const source = String((record && record.source) || "").trim();
    const topId = String((record && record.topId) || "").trim();
    const bottomId = String((record && record.bottomId) || "").trim();
    const explicitExtraItemIds = normalizeItemIdList(record && record.extraItemIds);
    const fallbackExtraItemIds = normalizeItemIdList(record && record.itemIds).filter(
      (itemId) => itemId !== topId && itemId !== bottomId
    );
    const extraItemIds = explicitExtraItemIds.length ? explicitExtraItemIds : fallbackExtraItemIds;

    if (source === HOME_LOOK_SOURCE_AI) {
      return {
        topId: "",
        bottomId: "",
        extraItemIds
      };
    }

    return {
      topId,
      bottomId,
      extraItemIds
    };
  }

  function buildLiveUnavailableAiRecordSafe(reason, today, scene, weatherData, recommendationKey) {
    const normalizedReason =
      String(reason || HOME_NO_RECOMMENDATION_COPY).trim() || HOME_NO_RECOMMENDATION_COPY;
    return {
      date: today,
      sceneId: scene.id,
      source: HOME_LOOK_SOURCE_AI,
      status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
      lookName: scene.lookName,
      reason: normalizedReason,
      tip: normalizedReason,
      topId: "",
      bottomId: "",
      extraItemIds: [],
      itemIds: [],
      generatedAt: new Date().toISOString(),
      weather: String((weatherData && weatherData.weather) || "").trim(),
      temperature: String((weatherData && weatherData.temperature) || "").trim(),
      city: String((weatherData && weatherData.city) || "").trim(),
      recommendationKey: recommendationKey || today
    };
  }

  function buildAiRecommendationRecordSafe(
    scene,
    match,
    wardrobeItems,
    today,
    weatherData,
    recommendationKey,
    generatedAt
  ) {
    const nextScene = buildAiHeroScene(scene, match, wardrobeItems);
    const topId = String(nextScene.heroTopItemId || "").trim();
    const bottomId = String(nextScene.heroBottomItemId || "").trim();
    const matchedItemIds = normalizeItemIdList(match && match.items);
    const extraItemIds = matchedItemIds.filter((itemId) => itemId !== topId && itemId !== bottomId);
    const itemIds = normalizeItemIdList([topId, bottomId].concat(extraItemIds));
    const reasoning =
      String((match && (match.reason || match.tip)) || "").trim() ||
      String((nextScene && nextScene.heroDescription) || "").trim() ||
      HOME_NO_RECOMMENDATION_COPY;

    return {
      date: today,
      sceneId: scene.id,
      source: HOME_LOOK_SOURCE_AI,
      status: itemIds.length ? HOME_RECOMMENDATION_STATUS_READY : HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
      lookName:
        String((nextScene && nextScene.lookName) || "").trim() ||
        `${String((scene && scene.label) || "").trim() || "搭配"}推荐`,
      reason: reasoning,
      tip: reasoning,
      topId,
      bottomId,
      extraItemIds,
      itemIds,
      generatedAt: generatedAt || new Date().toISOString(),
      weather: String((weatherData && weatherData.weather) || "").trim(),
      temperature: String((weatherData && weatherData.temperature) || "").trim(),
      city: String((weatherData && weatherData.city) || "").trim(),
      recommendationKey: recommendationKey || today
    };
  }

  function getTodayRecordDisplayStateSafe(state, currentScene, wardrobeItems, today) {
    const sceneId = String((currentScene && currentScene.id) || "").trim() || "commute";
    const outfitRecord = findLatestSceneRecord(state && state.outfitRecords, today, sceneId, "savedAt");
    const aiRecord = findLatestSceneRecord(state && state.aiRecommendationRecords, today, sceneId, "generatedAt");

    if (outfitRecord) {
      const sceneOverride = buildSavedSceneFromRecord(currentScene, outfitRecord, wardrobeItems);
      if (sceneOverride) {
        const copyText =
          String((outfitRecord && (outfitRecord.reason || outfitRecord.tip)) || "").trim() || sceneOverride.heroDescription;
        return {
          status: HOME_RECOMMENDATION_STATUS_READY,
          reason: String((outfitRecord && outfitRecord.reason) || "").trim() || copyText,
          sceneOverride,
          manualSelection: buildManualSelectionFromRecord(outfitRecord),
          displaySource: "outfitRecord",
          sourceRecord: outfitRecord,
          showAiTips: false,
          lookSource: String((outfitRecord && outfitRecord.source) || "").trim() || HOME_LOOK_SOURCE_USER,
          viewState: buildHeroRecommendationViewStateSafe(sceneOverride, {
            status: HOME_RECOMMENDATION_STATUS_READY,
            copyText
          })
        };
      }
    }

    if (!aiRecord) {
      return null;
    }

    if (String(aiRecord.status || "").trim() === HOME_RECOMMENDATION_STATUS_UNAVAILABLE) {
      return {
        status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
        reason: "\u6682\u65e0\u63a8\u8350",
        sceneOverride: null,
        manualSelection: {
          topId: "",
          bottomId: "",
          extraItemIds: []
        },
        displaySource: "aiUnavailableRecord",
        sourceRecord: aiRecord,
        showAiTips: false,
        lookSource: "",
        viewState: buildHeroRecommendationViewStateSafe(currentScene, {
          status: HOME_RECOMMENDATION_STATUS_UNAVAILABLE,
          reason: "\u6682\u65e0\u63a8\u8350",
          copyText: HOME_NO_RECOMMENDATION_COPY
        })
      };
    }

    const sceneOverride = buildSavedSceneFromRecord(currentScene, aiRecord, wardrobeItems);
    if (!sceneOverride) {
      return null;
    }

    const copyText =
      String((aiRecord && (aiRecord.reason || aiRecord.tip)) || "").trim() || sceneOverride.heroDescription;
    return {
      status: HOME_RECOMMENDATION_STATUS_READY,
      reason: String((aiRecord && aiRecord.reason) || "").trim() || copyText,
      sceneOverride,
      manualSelection: buildManualSelectionFromRecord(aiRecord),
      displaySource: "aiRecord",
      sourceRecord: aiRecord,
      showAiTips: true,
      lookSource: HOME_LOOK_SOURCE_AI,
      viewState: buildHeroRecommendationViewStateSafe(sceneOverride, {
        status: HOME_RECOMMENDATION_STATUS_READY,
        copyText
      })
    };
  }

  return {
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
  };
}

module.exports = {
  createHomeRecommendationHelpers
};
