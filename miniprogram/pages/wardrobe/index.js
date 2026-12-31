const app = getApp();
const cloud = require("../../utils/cloud");
const {
  wardrobeCategories,
  wardrobeItems: seedWardrobeItems,
  defaultCloudImages
} = require("../../utils/data");
const { showNativeShareMenu, getShareAppMessage, getShareTimeline } = require("../../utils/share");
const { shouldShowStep, advanceStep, skipOnboarding } = require("../../utils/onboarding");
const {
  describeAiStage,
  formatAiStageSummary,
  formatAiFailureLine
} = require("../../utils/ai-stage");
const { resolveDisplaySubCategory } = require("../../utils/item-display");
const { calculateCpw } = require("../../utils/cpw");
const { validateUploadImageMeta } = require("../../utils/image-guard");
const {
  matchSearchKeyword,
  matchStatusTag
} = require("../../utils/wardrobe-item-helpers");
const {
  COLOR_PALETTE_GROUPS,
  matchColorPalette,
  applyBatchSeasonTag,
  applyBatchIdleFlag,
  applyBatchDelete,
  findSimilarWardrobeItems
} = require("../../utils/wardrobe-batch");
const { analyzeWardrobeGaps } = require("../../utils/wardrobe-gap");
const {
  DEFAULT_SPACE_ID,
  normalizeSpaces,
  addWardrobeSpace,
  filterItemsBySpace
} = require("../../utils/multi-wardrobe");
const { parseOrderTextToDrafts } = require("../../utils/order-import");
const { evaluateGarmentCareStatus, inferCareProfile } = require("../../utils/garment-care");
const { buildSeasonalRotationPlan } = require("../../utils/seasonal-rotation");
const { evaluatePurchaseCandidate } = require("../../utils/purchase-advisor");
const { analyzeWardrobeColorMatrix } = require("../../utils/color-matrix");
const { findWardrobeIslands } = require("../../utils/outfit-islands");
const { buildLaundryPlan } = require("../../utils/laundry-planner");
const { buildDeclutterPlan } = require("../../utils/donation-advisor");
const { buildOnePieceThreeWays } = require("../../utils/outfit-remix");
const { auditSeasonalReadiness } = require("../../utils/capsule-weather-fit");
const {
  CATEGORY_KIND_MAP,
  AI_CATEGORY_MAP,
  ONE_PIECE_DRESS_KEYWORDS,
  STANDALONE_SKIRT_KEYWORDS,
  SHOE_BAG_KEYWORDS
} = require("../../utils/wardrobe-classifier");

const MAX_IMPORT_COUNT = 9;
const MAX_CONCURRENT_UPLOADS = 3;
let wardrobeUploads = null;

function saveUploadFile(filePath) {
  return new Promise((resolve, reject) => {
    wx.getFileSystemManager().saveFile({
      tempFilePath: filePath,
      success: (result) => resolve(result.savedFilePath),
      fail: reject
    });
  });
}

function removeSavedUploadFile(filePath) {
  if (!filePath) return;
  wx.getFileSystemManager().removeSavedFile({
    filePath,
    fail: (error) => console.warn("[wardrobe] remove saved upload file failed", error)
  });
}
const DEFAULT_MAX_CLOTH = 999;
const MAX_CLOTH_LIMIT_NOTICE = "当前入库衣物已达最大数量，正在逐步增加衣橱容量。";
const IMAGE_LIMIT_BYTES = 2 * 1024 * 1024;
// 处理中状态轮询间隔：有条目在「生成效果图/抠图/识别」时定时拉取云端结果，
// 不再只依赖 onShow 刷新，避免定时器完成后页面停着不动一直显示「生成效果图中」。
const AI_PROCESSING_POLL_INTERVAL_MS = 15 * 1000;
// 兜底阈值：处理中超过 10 分钟判定为失败（含批量导入排队时间），给出重试入口
const AI_PROCESSING_STUCK_TIMEOUT_MS = 10 * 60 * 1000;
// 手动推进节流：与云端 wardrobeMatting_Worker 的锁 TTL（70s）保持一致，避免重复跑预检/生图
const MATTING_NUDGE_LOCK_TTL_MS = 70 * 1000;
const DEFAULT_SPOTLIGHT_IMAGE = defaultCloudImages.freshOfficeLook;
const SORT_OPTIONS = [
  { id: "recent", label: "最近录入" },
  { id: "wear", label: "穿着频次" },
  { id: "price-desc", label: "价格从高到低" },
  { id: "cpw-asc", label: "单次成本优先" },
  { id: "favorite", label: "收藏优先" }
];
const STATUS_TAGS = [
  { id: "favorite", label: "本命单品" },
  { id: "frequent", label: "高频常穿" },
  { id: "idle", label: "久未宠幸" },
  { id: "unworn", label: "尚未穿过" }
];
const ALL_CATEGORY = {
  id: "all",
  label: "全部"
};
const DEMO_WARDROBE_ITEM_IDS = seedWardrobeItems.reduce((result, item) => {
  result[item.id] = true;
  return result;
}, {});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function chooseMedia(options) {
  return new Promise((resolve, reject) => {
    wx.chooseMedia(
      Object.assign({}, options, {
        success: resolve,
        fail: reject
      })
    );
  });
}

function compressImage(options) {
  return new Promise((resolve, reject) => {
    wx.compressImage(
      Object.assign({}, options, {
        success: resolve,
        fail: reject
      })
    );
  });
}

function showModal(options) {
  return new Promise((resolve) => {
    wx.showModal(
      Object.assign({}, options, {
        success: resolve,
        fail() {
          resolve({
            confirm: false,
            cancel: true
          });
        }
      })
    );
  });
}

function isCancelError(error) {
  const message = String((error && (error.errMsg || error.message)) || "").toLowerCase();
  return message.indexOf("cancel") >= 0;
}

function getTimestamp(value) {
  const timestamp = new Date(value || "").getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function getCategoryLabel(category) {
  const matched = wardrobeCategories.find((item) => item.id === category);
  return matched ? matched.label : "单品";
}

function buildDefaultItemTitle(category) {
  return "\u65b0\u5f55\u5165" + getCategoryLabel(category);
}

function buildLegacyDefaultItemTitle(category) {
  return "\u65b0\u5f55\u5165?{" + getCategoryLabel(category) + "}";
}

function normalizeTextArray(value) {
  if (Array.isArray(value)) {
    return value.filter(Boolean).map((item) => String(item).trim()).filter(Boolean);
  }

  return String(value || "")
    .split(/[\s,，/、]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function getFileName(value) {
  let rawValue = "";
  if (value && typeof value === "object") {
    rawValue =
      value.name ||
      (value.originalFileObj && value.originalFileObj.name) ||
      value.tempFilePath ||
      value.filePath ||
      "";
  } else {
    rawValue = value || "";
  }

  const normalizedPath = String(rawValue || "")
    .split("?")[0]
    .replace(/\\/g, "/");
  const segments = normalizedPath.split("/").filter(Boolean);
  return segments.length ? segments[segments.length - 1] : "";
}

function toHex32(value) {
  return (`00000000${(value >>> 0).toString(16)}`).slice(-8);
}

function rightRotate32(value, bits) {
  return ((value >>> bits) | (value << (32 - bits))) >>> 0;
}

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
  0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
  0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
  0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
];

function computeSha256HexFromBytes(bytes) {
  const bitLengthLow = (bytes.length << 3) >>> 0;
  const bitLengthHigh = Math.floor(bytes.length / 0x20000000) >>> 0;
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  const words = new Uint32Array(64);
  const hash = new Uint32Array([
    0x6a09e667,
    0xbb67ae85,
    0x3c6ef372,
    0xa54ff53a,
    0x510e527f,
    0x9b05688c,
    0x1f83d9ab,
    0x5be0cd19
  ]);

  padded.set(bytes);
  padded[bytes.length] = 0x80;
  padded[paddedLength - 8] = (bitLengthHigh >>> 24) & 0xff;
  padded[paddedLength - 7] = (bitLengthHigh >>> 16) & 0xff;
  padded[paddedLength - 6] = (bitLengthHigh >>> 8) & 0xff;
  padded[paddedLength - 5] = bitLengthHigh & 0xff;
  padded[paddedLength - 4] = (bitLengthLow >>> 24) & 0xff;
  padded[paddedLength - 3] = (bitLengthLow >>> 16) & 0xff;
  padded[paddedLength - 2] = (bitLengthLow >>> 8) & 0xff;
  padded[paddedLength - 1] = bitLengthLow & 0xff;

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let index = 0; index < 16; index += 1) {
      const wordOffset = offset + index * 4;
      words[index] =
        (padded[wordOffset] << 24) |
        (padded[wordOffset + 1] << 16) |
        (padded[wordOffset + 2] << 8) |
        padded[wordOffset + 3];
    }

    for (let index = 16; index < 64; index += 1) {
      const s0 =
        rightRotate32(words[index - 15], 7) ^
        rightRotate32(words[index - 15], 18) ^
        (words[index - 15] >>> 3);
      const s1 =
        rightRotate32(words[index - 2], 17) ^
        rightRotate32(words[index - 2], 19) ^
        (words[index - 2] >>> 10);
      words[index] = (words[index - 16] + s0 + words[index - 7] + s1) >>> 0;
    }

    let a = hash[0];
    let b = hash[1];
    let c = hash[2];
    let d = hash[3];
    let e = hash[4];
    let f = hash[5];
    let g = hash[6];
    let h = hash[7];

    for (let index = 0; index < 64; index += 1) {
      const s1 = rightRotate32(e, 6) ^ rightRotate32(e, 11) ^ rightRotate32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_K[index] + words[index]) >>> 0;
      const s0 = rightRotate32(a, 2) ^ rightRotate32(a, 13) ^ rightRotate32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    hash[0] = (hash[0] + a) >>> 0;
    hash[1] = (hash[1] + b) >>> 0;
    hash[2] = (hash[2] + c) >>> 0;
    hash[3] = (hash[3] + d) >>> 0;
    hash[4] = (hash[4] + e) >>> 0;
    hash[5] = (hash[5] + f) >>> 0;
    hash[6] = (hash[6] + g) >>> 0;
    hash[7] = (hash[7] + h) >>> 0;
  }

  return Array.from(hash).map(toHex32).join("");
}

function getLocalFilePath(value) {
  if (value && typeof value === "object") {
    return String(value.tempFilePath || value.filePath || "");
  }

  return String(value || "");
}

function readLocalFileArrayBuffer(filePath) {
  return new Promise((resolve, reject) => {
    wx.getFileSystemManager().readFile({
      filePath,
      success(result) {
        resolve(result.data);
      },
      fail: reject
    });
  });
}

async function computeLocalImageHashes(value) {
  const filePath = getLocalFilePath(value);
  if (!filePath || filePath.indexOf("cloud://") === 0) {
    return {
      primaryHash: ""
    };
  }

  const data = await readLocalFileArrayBuffer(filePath);
  const bytes = data instanceof ArrayBuffer
    ? new Uint8Array(data)
    : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return {
    primaryHash: `sha256-${computeSha256HexFromBytes(bytes)}`
  };
}

function normalizeWardrobeItem(item = {}, index = 0) {
  const category = item.category || "tops";
  const createdAt = item.createdAt || new Date().toISOString();
  const legacyImage = String(item.image || "");
  const cutoutImage = String(item.cutoutImage || "");
  const image = cutoutImage || legacyImage;
  const sourceImage = String(item.sourceImage || legacyImage || "");
  const mattingStatus = String(item.mattingStatus || (sourceImage ? "done" : "idle"));
  const aiPipeline = String(item.aiPipeline || "");
  const categoryKind = CATEGORY_KIND_MAP[category] || "Item";
  const kind = String(item.kind || "").trim();
  const subCategory = String(item.subCategory || "").trim();
  const nextSubCategory = subCategory || (kind && kind !== categoryKind ? kind : "");

  return {
    id: String(item.id || `wardrobe-item-${index}`),
    category,
    kind: categoryKind,
    title: resolveWardrobeItemTitle(item, category),
    // 卡片副标题的展示值。⚠️ 绝不能直接渲染 item.kind —— kind 是英文枚举
    // （Top/Bottom/Dress/Outer/Shoes/Transfer），subCategory 为空时把英文露给用户。
    // 统一走 utils/item-display 的判据；subCategory 与 kind 本身保持原样，供搜索和下游逻辑使用。
    displaySubCategory: resolveDisplaySubCategory(
      { subCategory: nextSubCategory, category },
      category
    ),
    image,
    sourceImage,
    processedImage: String(item.processedImage || (!cutoutImage && mattingStatus === "done" ? legacyImage : "")),
    cutoutImage,
    mattingStatus,
    mattingError: String(item.mattingError || ""),
    // 机器可读的错误码（如 WORKER_TEMP_URL_TIMEOUT），供 utils/ai-stage.js 翻译成人话
    mattingErrorCode: String(item.mattingErrorCode || ""),
    mattingRequestedAt: String(item.mattingRequestedAt || ""),
    mattingCompletedAt: String(item.mattingCompletedAt || ""),
    // 保留 Worker 的阶段和异步任务信息供页面刷新、展示和恢复使用。
    mattingStage: String(item.mattingStage || ""),
    aiPipeline,
    aiTaskVersion: String(item.aiTaskVersion || ""),
    aiTaskClaim: String(item.aiTaskClaim || ""),
    aiSourceRevision: String(item.aiSourceRevision || ""),
    aiGenerateMode: String(item.aiGenerateMode || ""),
    aiGenerateAttemptId: String(item.aiGenerateAttemptId || ""),
    aiFailedStage: String(item.aiFailedStage || ""),
    aiTransparentVerified: item.aiTransparentVerified === true,
    _aiCloudUpdatedAt: String(item._aiCloudUpdatedAt || ""),
    mattingLockedAt: String(item.mattingLockedAt || ""),
    mattingJobId: String(item.mattingJobId || ""),
    mattingJobSubmittedAt: String(item.mattingJobSubmittedAt || ""),
    precheckClothSubject: item.precheckClothSubject || null,
    cutoutStatus: String(item.cutoutStatus || "idle"),
    cutoutError: String(item.cutoutError || ""),
    cutoutErrorCode: String(item.cutoutErrorCode || ""),
    cutoutRequestedAt: String(item.cutoutRequestedAt || ""),
    cutoutCompletedAt: String(item.cutoutCompletedAt || ""),
    aiRecognitionStatus: String(item.aiRecognitionStatus || "idle"),
    aiRecognitionError: String(item.aiRecognitionError || ""),
    aiRecognitionErrorCode: String(item.aiRecognitionErrorCode || ""),
    aiRecognitionRequestedAt: String(item.aiRecognitionRequestedAt || ""),
    aiRecognitionCompletedAt: String(item.aiRecognitionCompletedAt || ""),
    recognizedCategory: String(item.recognizedCategory || ""),
    subCategory: nextSubCategory,
    sourceFileName: String(item.sourceFileName || ""),
    sourceImageHash: String(item.sourceImageHash || ""),
    brand: String(item.brand || ""),
    season: normalizeTextArray(item.season),
    occasions: normalizeTextArray(item.occasions),
    colors: normalizeTextArray(item.colors),
    styles: normalizeTextArray(item.styles),
    temperature: normalizeTextArray(item.temperature),
    material: String(item.material || ""),
    thickness: String(item.thickness || ""),
    version: String(item.version || ""),
    viewAngle: String(item.viewAngle || ""),
    description: String(item.description || ""),
    purchaseDate: String(item.purchaseDate || ""),
    purchasePrice: String(item.purchasePrice || ""),
    wearCount: Math.max(0, parseInt(item.wearCount, 10) || 0),
    isIdle: !!item.isIdle,
    isForTransfer: !!item.isForTransfer,
    transferChannel: String(item.transferChannel || "xianyu"),
    transferCommand: String(item.transferCommand || item.transferCode || item.transferLink || ""),
    transferNote: String(item.transferNote || ""),
    transferPriceText: String(item.transferPriceText || ""),
    transferStatus: String(item.transferStatus || (item.isForTransfer ? "published" : "offline")),
    transferPostId: String(item.transferPostId || ""),
    transferPublishedAt: String(item.transferPublishedAt || ""),
    transferSoldAt: String(item.transferSoldAt || ""),
    transferUpdatedAt: String(item.transferUpdatedAt || ""),
    createdAt,
    updatedAt: item.updatedAt || createdAt
  };
}

function isDemoWardrobeItem(item = {}) {
  return !!DEMO_WARDROBE_ITEM_IDS[item.id];
}

function getUserWardrobeItems(state) {
  const source = Array.isArray(state.wardrobeItems) ? state.wardrobeItems : [];
  return source.filter((item) => !isDemoWardrobeItem(item));
}

function getWardrobeItems(state) {
  const authState = (state && state.auth) || {};
  const source = authState.isLoggedIn ? getUserWardrobeItems(state) : seedWardrobeItems;

  return source
    .filter((item) => item && String(item.kind || "").trim() !== "Outfit")
    .map((item, index) => normalizeWardrobeItem(item, index));
}

function buildCategoryList(items) {
  const normalizedItems = Array.isArray(items) ? items : [];
  return [
    Object.assign({}, ALL_CATEGORY, {
      count: normalizedItems.length
    })
  ].concat(
    wardrobeCategories.map((category) =>
      Object.assign({}, category, {
        count: normalizedItems.filter((item) => item.category === category.id).length
      })
    )
  );
}

function getEditableCategory(category) {
  const nextCategory = String(category || "").trim();
  return wardrobeCategories.some((item) => item.id === nextCategory) ? nextCategory : "tops";
}

function isFavoriteItem(itemId, favoriteMap) {
  return !!favoriteMap[itemId];
}

function isSoldItem(item) {
  return String((item && item.transferStatus) || "").trim() === "sold";
}

function isActiveTransferItem(item) {
  return !!(item && item.isForTransfer) && !isSoldItem(item);
}

function computeItemCpw(item) {
  const price = parseFloat(item && item.purchasePrice);
  const wearCount = Math.max(0, parseInt(item && item.wearCount, 10) || 0);
  if (!Number.isFinite(price) || price <= 0 || wearCount <= 0) {
    return null;
  }
  return calculateCpw(price, wearCount);
}

function formatCpwText(item) {
  const cpw = computeItemCpw(item);
  if (cpw === null) {
    return "";
  }
  return `¥${Number.isInteger(cpw) ? cpw : cpw.toFixed(1)}/次`;
}

function buildWardrobeDiagnosis(items, favoriteMap) {
  const list = Array.isArray(items) ? items : [];
  const totalCount = list.length;
  const totalValue = list.reduce((sum, item) => sum + (parseFloat(item.purchasePrice) || 0), 0);
  const totalWears = list.reduce((sum, item) => sum + (Math.max(0, parseInt(item.wearCount, 10) || 0)), 0);
  const idleCount = list.filter((item) => item.isIdle).length;
  const unwornCount = list.filter((item) => (parseInt(item.wearCount, 10) || 0) === 0).length;
  const favoriteCount = list.filter((item) => isFavoriteItem(item.id, favoriteMap)).length;
  const avgWear = totalCount ? (totalWears / totalCount).toFixed(1) : "0.0";
  const idleRate = totalCount ? Math.round((idleCount / totalCount) * 100) : 0;

  const categoryBreakdown = wardrobeCategories.map((category) => {
    const count = list.filter((item) => item.category === category.id).length;
    const percent = totalCount ? Math.round((count / totalCount) * 100) : 0;
    return {
      id: category.id,
      label: category.label,
      count,
      percent
    };
  });

  const seasonKeys = ["春", "夏", "秋", "冬"];
  const seasonBreakdown = seasonKeys.map((season) => ({
    season,
    count: list.filter((item) => (item.season || []).some((entry) => String(entry || "").indexOf(season) >= 0)).length
  }));
  const weakSeasons = seasonBreakdown.filter((entry) => entry.count === 0).map((entry) => `${entry.season}季`);

  const pricedWithWear = list
    .map((item) => ({ item, cpw: computeItemCpw(item) }))
    .filter((entry) => entry.cpw !== null)
    .sort((left, right) => left.cpw - right.cpw);
  const bestValueItem = pricedWithWear.length
    ? {
        title: pricedWithWear[0].item.title,
        cpwText: formatCpwText(pricedWithWear[0].item),
        wearCount: pricedWithWear[0].item.wearCount
      }
    : null;

  const tips = [];
  if (!totalCount) {
    tips.push("先录入几件常穿单品，就能生成专属衣橱诊断报告。");
  } else {
    const topCount = (categoryBreakdown.find((c) => c.id === "tops") || {}).count || 0;
    const bottomCount = (categoryBreakdown.find((c) => c.id === "bottoms") || {}).count || 0;
    if (topCount > 0 && bottomCount === 0) {
      tips.push("当前缺少下装，建议补充 1~2 条百搭裤装或半裙以提升组合率。");
    } else if (bottomCount > 0 && topCount === 0) {
      tips.push("当前缺少上衣，建议补充基础款衬衫或针织衫。");
    } else if (topCount > bottomCount * 3 && bottomCount > 0) {
      tips.push("上衣数量远多于下装，补一条百搭下装可明显翻倍可穿组合。");
    }
    if (weakSeasons.length && weakSeasons.length < 4) {
      tips.push(`${weakSeasons.join("、")}单品目前为空，换季前可提前补齐。`);
    }
    if (unwornCount >= Math.max(3, Math.ceil(totalCount * 0.4))) {
      tips.push(`有 ${unwornCount} 件单品还未记录穿着，可在首页确认穿搭自动累计频次。`);
    }
    if (idleRate >= 25) {
      tips.push(`久未宠幸占比达 ${idleRate}%，建议先筛出闲置单品尝试重新搭配。`);
    }
    if (!tips.length) {
      tips.push("衣橱品类结构均衡，保持记录每日穿搭即可持续沉淀高性价比单品。");
    }
  }

  return {
    totalCount,
    totalValueText: totalValue > 0 ? `¥${Math.round(totalValue)}` : "未录入",
    avgWearText: `${avgWear} 次`,
    idleRateText: `${idleRate}%`,
    idleCount,
    unwornCount,
    favoriteCount,
    categoryBreakdown,
    seasonBreakdown,
    bestValueItem,
    tips
  };
}

function sortWardrobeItems(items, sortKey, favoriteMap) {
  return items.slice().sort((left, right) => {
    if (sortKey === "wear") {
      return right.wearCount - left.wearCount || getTimestamp(right.updatedAt) - getTimestamp(left.updatedAt);
    }

    if (sortKey === "price-desc") {
      return (
        (parseFloat(right.purchasePrice) || 0) - (parseFloat(left.purchasePrice) || 0) ||
        getTimestamp(right.updatedAt) - getTimestamp(left.updatedAt)
      );
    }

    if (sortKey === "cpw-asc") {
      const leftCpw = computeItemCpw(left);
      const rightCpw = computeItemCpw(right);
      const leftVal = leftCpw === null ? Number.MAX_SAFE_INTEGER : leftCpw;
      const rightVal = rightCpw === null ? Number.MAX_SAFE_INTEGER : rightCpw;
      return leftVal - rightVal || right.wearCount - left.wearCount;
    }

    if (sortKey === "favorite") {
      return (
        Number(isFavoriteItem(right.id, favoriteMap)) - Number(isFavoriteItem(left.id, favoriteMap)) ||
        right.wearCount - left.wearCount ||
        getTimestamp(right.updatedAt) - getTimestamp(left.updatedAt)
      );
    }

    return getTimestamp(right.updatedAt) - getTimestamp(left.updatedAt);
  });
}

function getItemBadge(item, favoriteMap) {
  if (item.mattingStatus === "processing") {
    return "处理中";
  }

  if (item.mattingStatus === "failed" && !isResolvedMattingFailure(item)) {
    return "主图生成失败";
  }

  if (isFavoriteItem(item.id, favoriteMap)) {
    return "本命单品";
  }

  if (item.isIdle) {
    return "久未宠幸";
  }

  const cpwText = formatCpwText(item);
  if (cpwText) {
    return `${item.wearCount}次 · ${cpwText}`;
  }

  if (item.wearCount >= 1) {
    return `已穿 ${item.wearCount} 次`;
  }

  if (item.purchasePrice) {
    return `¥${item.purchasePrice}`;
  }

  return "待完善";
}

function isResolvedMattingFailure(item) {
  return !!(
    item &&
    item.mattingStatus === "failed" &&
    (
      item.processedImage ||
      item.cutoutImage ||
      item.aiRecognitionStatus === "done" ||
      item.cutoutStatus === "done"
    )
  );
}

function getPreviewSource(item) {
  if (!item) {
    return "";
  }

  return String(item.cutoutImage || item.image || item.sourceImage || item.processedImage || "");
}

function getDetailPreviewSource(item) {
  if (!item) {
    return "";
  }

  return String(item.processedImage || item.sourceImage || item.image || item.cutoutImage || "");
}

function isCloudFileID(value) {
  return String(value || "").trim().indexOf("cloud://") === 0;
}

function isRenderableImageSource(value) {
  const nextValue = String(value || "").trim();
  return !!nextValue && !isCloudFileID(nextValue);
}

function getRenderableImageSource(source, previewUrlMap = {}, fallback = "") {
  const nextSource = String(source || "").trim();
  const cachedUrl = previewUrlMap[nextSource] || "";
  if (isRenderableImageSource(cachedUrl)) {
    return cachedUrl;
  }

  if (isRenderableImageSource(nextSource)) {
    return nextSource;
  }

  if (isRenderableImageSource(fallback)) {
    return fallback;
  }

  return "";
}

function applyEditFormDisplayImage(form, previewUrlMap = {}) {
  const nextForm = Object.assign({}, form || {});
  const displaySource = nextForm.detailImage || nextForm.image || "";
  nextForm.displayImage = getRenderableImageSource(displaySource, previewUrlMap);
  return nextForm;
}

function getProcessingOverlay(item) {
  if (!item) {
    return null;
  }

  const TOTAL_STEPS = 3;

  if (item.aiPipeline === "arcai-transparent-v1") {
    if (item.mattingStatus === "processing") {
      const stageLabels = { precheck: "正在检查原图", prechecking: "正在检查原图", generate: "正在生成透明图和描述", generating: "正在生成透明图和描述", recognize: "正在补全衣物描述", recognizing: "正在补全衣物描述" };
      const index = item.mattingStage === "recognize" || item.mattingStage === "recognizing" ? 3 : item.mattingStage === "generate" || item.mattingStage === "generating" ? 2 : 1;
      return { title: "AI 处理图片中", text: `第 ${index} 步 / 共 ${TOTAL_STEPS} 步 · ${stageLabels[item.mattingStage] || "等待处理"}` };
    }
    if (item.aiRecognitionStatus === "processing") return { title: "识别衣物信息中", text: `第 3 步 / 共 ${TOTAL_STEPS} 步 · 正在解析透明图` };
  }

  return null;
}

function compactFailureReason(message, fallback) {
  const rawMessage = String(message || "").trim();
  const fallbackReason = fallback || "请重新上传";
  if (!rawMessage) {
    return fallbackReason;
  }

  const normalizedMessage = rawMessage
    .replace(/^图片不符合上传要求[:：]?/, "")
    .replace(/^图片不满足白底主图生成要求[:：]?/, "")
    .replace(/^白底主图生成失败[:：]?/, "")
    .replace(/^透明抠图失败[:：]?/, "")
    .replace(/^衣物识别失败[:：]?/, "")
    .trim();
  const upperMessage = normalizedMessage.toUpperCase();

  if (normalizedMessage.indexOf("处理中断") >= 0) {
    return "处理中断，请重新上传";
  }

  if (normalizedMessage.indexOf("超时") >= 0 || upperMessage.indexOf("TIMEOUT") >= 0) {
    return "处理超时，请稍后重试";
  }

  if (
    normalizedMessage.indexOf("人脸") >= 0 ||
    normalizedMessage.indexOf("色情") >= 0 ||
    normalizedMessage.indexOf("成人") >= 0 ||
    normalizedMessage.indexOf("裸露") >= 0
  ) {
    return "图片含人脸或敏感内容";
  }

  if (
    normalizedMessage.indexOf("单件") >= 0 ||
    normalizedMessage.indexOf("清晰") >= 0 ||
    normalizedMessage.indexOf("衣物") >= 0
  ) {
    return "请上传单件清晰衣物图";
  }

  if (
    upperMessage.indexOf("403") >= 0 ||
    upperMessage.indexOf("PERMISSION") >= 0 ||
    upperMessage.indexOf("API_KEY") >= 0 ||
    normalizedMessage.indexOf("权限") >= 0 ||
    normalizedMessage.indexOf("拒绝访问") >= 0 ||
    normalizedMessage.indexOf("无权读取") >= 0
  ) {
    return "服务暂不可用，请稍后重试";
  }

  if (
    upperMessage.indexOf("NO_TEMP_URL") >= 0 ||
    upperMessage.indexOf("DOWNLOAD") >= 0 ||
    normalizedMessage.indexOf("临时链接") >= 0 ||
    normalizedMessage.indexOf("读取") >= 0
  ) {
    return "图片读取失败，请重新上传";
  }

  const readableMessage = normalizedMessage.replace(/^[A-Z0-9_]+[:：]?/, "").trim();
  if (!readableMessage) {
    return fallbackReason;
  }

  return readableMessage.length > 18 ? `${readableMessage.slice(0, 18)}…` : readableMessage;
}

function getFailureOverlay(item) {
  if (!item) {
    return null;
  }

  if (isArcAiTask(item) && item.aiFailedStage) {
    const titles = { precheck: "原图预检失败", generate: "透明图生成失败", recognize: "属性识别失败" };
    const report = describeAiStage(item);
    return { title: titles[item.aiFailedStage], text: (report.failure && report.failure.reason) || "请重试" };
  }
  if (!isArcAiTask(item) && hasProcessingStatus(item)) {
    return { title: "旧处理任务已停止", text: "请删除后重新录入" };
  }

  if (item.mattingStatus === "failed" && !isResolvedMattingFailure(item)) {
    return {
      title: "上传失败",
      text: compactFailureReason(item.mattingError, "请重新上传图片")
    };
  }

  if (item.aiRecognitionStatus === "failed") {
    return {
      title: "识别失败",
      text: compactFailureReason(item.aiRecognitionError, "可点击重新识别")
    };
  }

  if (item.cutoutStatus === "failed") {
    return {
      title: "抠图失败",
      text: compactFailureReason(item.cutoutError, "可继续使用原图")
    };
  }

  return null;
}

function buildStatusList(items, favoriteMap, activeTag) {
  return STATUS_TAGS.map((tag) =>
    Object.assign({}, tag, {
      active: activeTag === tag.id,
      count: items.filter((item) => matchStatusTag(item, tag.id, favoriteMap)).length
    })
  );
}

function buildRecordItemCountMap(records, readyOnly = false) {
  const countMap = {};

  (Array.isArray(records) ? records : []).forEach((record) => {
    if (!record || (readyOnly && String(record.status || "").trim() !== "ready")) {
      return;
    }

    const itemIds = Array.from(
      new Set(
        (Array.isArray(record.itemIds) ? record.itemIds : [])
          .map((itemId) => String(itemId || "").trim())
          .filter(Boolean)
      )
    );

    itemIds.forEach((itemId) => {
      countMap[itemId] = (countMap[itemId] || 0) + 1;
    });
  });

  return countMap;
}

function buildWardrobeStatusSummary(items, idleCount, transferCount) {
  const parts = [`衣橱里已收纳 ${items.length} 件单品`];

  if (idleCount > 0) {
    parts.push(`${idleCount} 件等待再次被想起`);
  }

  if (transferCount > 0) {
    parts.push(`${transferCount} 件适合温柔告别`);
  }

  return `${parts.join("，")}。`;
}

function buildSpotlightWithRecords(items, outfitRecords, aiRecommendationRecords) {
  if (!items.length) {
    return {
      title: "开始搭建你的电子衣橱",
      text: "从一件让你心动的单品开始收藏吧。无论是拍照还是相册导入，这里都会慢慢沉淀出更懂你气质的衣橱。",
      image: DEFAULT_SPOTLIGHT_IMAGE
    };
  }

  const outfitCountMap = buildRecordItemCountMap(outfitRecords);
  const aiCountMap = buildRecordItemCountMap(aiRecommendationRecords, true);
  const ranked = items
    .slice()
    .sort((left, right) => {
      const rightOutfitCount = outfitCountMap[right.id] || 0;
      const leftOutfitCount = outfitCountMap[left.id] || 0;
      const rightAiCount = aiCountMap[right.id] || 0;
      const leftAiCount = aiCountMap[left.id] || 0;

      return (
        rightOutfitCount - leftOutfitCount ||
        rightAiCount - leftAiCount ||
        right.wearCount - left.wearCount ||
        getTimestamp(right.updatedAt) - getTimestamp(left.updatedAt)
      );
    });
  const topItem = ranked[0];
  const topOutfitCount = outfitCountMap[topItem.id] || 0;
  const topAiCount = aiCountMap[topItem.id] || 0;
  const idleCount = items.filter((item) => item.isIdle).length;
  const transferCount = items.filter((item) => item.isForTransfer).length;
  const statusSummary = buildWardrobeStatusSummary(items, idleCount, transferCount);

  if (topOutfitCount > 0) {
    return {
      title: "高频搭配单品",
      text: `${topItem.title} 最近格外偏爱，已经陪你完成 ${topOutfitCount} 次被认真选中的造型${topAiCount ? `，连 AI 也为它送来过 ${topAiCount} 次搭配灵感` : ""}。${statusSummary}`,
      image: getPreviewSource(topItem) || DEFAULT_SPOTLIGHT_IMAGE
    };
  }

  if (topAiCount > 0) {
    return {
      title: "AI 常推荐单品",
      text: `${topItem.title} 最近总被灵感反复想起，AI 已为它送来 ${topAiCount} 次搭配提案。${statusSummary}`,
      image: getPreviewSource(topItem) || DEFAULT_SPOTLIGHT_IMAGE
    };
  }

  return {
    title: "本月高频单品",
    text: `${topItem.title} 最近陪你出现了 ${topItem.wearCount} 次，低调却很有分量，是衣橱里那种越穿越喜欢的存在。${statusSummary}`,
    image: getPreviewSource(topItem) || DEFAULT_SPOTLIGHT_IMAGE
  };
}

function buildWardrobeSpotlight(items, isLoggedIn, outfitRecords, aiRecommendationRecords) {
  if (!items.length) {
    if (isLoggedIn) {
      return {
        title: "\u4f60\u7684\u8863\u6a71\u8fd8\u6ca1\u6709\u8863\u670d",
        text:
          "\u4ece\u4e00\u4ef6\u8ba9\u4f60\u5fc3\u52a8\u7684\u5355\u54c1\u5f00\u59cb\u6536\u85cf\u5427\u3002\u65e0\u8bba\u662f\u62cd\u7167\u8fd8\u662f\u76f8\u518c\u5bfc\u5165\uff0c\u8fd9\u91cc\u90fd\u4f1a\u6162\u6162\u6c89\u6dc0\u51fa\u66f4\u61c2\u4f60\u6c14\u8d28\u7684\u8863\u6a71\u3002",
        image: DEFAULT_SPOTLIGHT_IMAGE
      };
    }

    return {
      title: "\u767b\u5f55\u524d\u8863\u6a71\u529f\u80fd\u6f14\u793a",
      text:
        "\u73b0\u5728\u770b\u5230\u7684\u662f\u793a\u610f\u5185\u5bb9\u3002\u767b\u5f55\u4e4b\u540e\uff0c\u8fd9\u91cc\u4f1a\u6362\u6210\u5c5e\u4e8e\u4f60\u7684\u8863\u6a71\uff0c\u628a\u504f\u7231\u3001\u9891\u7387\u4e0e\u72b6\u6001\u90fd\u7ec6\u81f4\u6536\u7eb3\u8d77\u6765\u3002",
      image: DEFAULT_SPOTLIGHT_IMAGE
    };
  }

  return buildSpotlightWithRecords(items, outfitRecords, aiRecommendationRecords);
}

function buildEditForm(item, fallbackCategory) {
  const source = item
    ? normalizeWardrobeItem(item)
    : normalizeWardrobeItem({
        category: fallbackCategory || "tops",
        title: "",
        image: "",
        brand: "",
        purchaseDate: "",
        purchasePrice: "",
        wearCount: 0,
        season: [],
        occasions: [],
        colors: [],
        styles: []
      });

  const detailImage = getDetailPreviewSource(source);

  return {
    id: item ? source.id : "",
    title: source.title || "",
    category: source.category,
    temperatureText: source.temperature.join("、"),
    brand: source.brand,
    seasonText: source.season.join("、"),
    purchasePrice: source.purchasePrice,
    colorsText: source.colors.join("、"),
    occasionsText: source.occasions.join("、"),
    stylesText: source.styles.join("、"),
    wearCount: String(source.wearCount || 0),
    isIdle: !!source.isIdle,
    inLaundry: !!source.inLaundry,
    careProfile: inferCareProfile(source),
    isForTransfer: !!source.isForTransfer,
    isSold: isSoldItem(source),
    transferCommand: source.transferCommand || "",
    transferNote: source.transferNote || "",
    transferPriceText: source.transferPriceText || "",
    transferStatus: source.transferStatus || (source.isForTransfer ? "published" : "offline"),
    transferSoldAt: source.transferSoldAt || "",
    image: source.image || "",
    detailImage,
    displayImage: getRenderableImageSource(detailImage)
  };
}

function getComparableEditFormValue(value) {
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }

  return String(value || "").trim();
}

function isEditFormFieldChanged(form, baseline, field) {
  if (!baseline) {
    return true;
  }

  return getComparableEditFormValue(form && form[field]) !== getComparableEditFormValue(baseline[field]);
}

function mergeUnchangedEditFormFieldsWithLatestItem(form, baseline, latestItem) {
  if (!baseline || !latestItem) {
    return form;
  }

  const latestForm = buildEditForm(latestItem, latestItem.category);
  const nextForm = Object.assign({}, form || {});
  [
    "title",
    "category",
    "temperatureText",
    "brand",
    "seasonText",
    "purchasePrice",
    "colorsText",
    "occasionsText",
    "stylesText",
    "wearCount",
    "isIdle",
    "isForTransfer",
    "isSold",
    "transferCommand",
    "transferNote",
    "transferPriceText",
    "transferStatus",
    "transferSoldAt",
    "image",
    "detailImage"
  ].forEach((field) => {
    if (!isEditFormFieldChanged(nextForm, baseline, field)) {
      nextForm[field] = latestForm[field];
    }
  });

  return nextForm;
}

function buildEmptyText(activeTag, searchKeyword) {
  if (String(searchKeyword || "").trim()) {
    return `没有找到包含「${String(searchKeyword).trim()}」的单品`;
  }

  if (activeTag === "favorite") {
    return "当前类目还没有收藏单品";
  }

  if (activeTag === "frequent") {
    return "当前类目还没有高频常穿单品";
  }

  if (activeTag === "idle") {
    return "当前类目没有久未穿的单品";
  }

  if (activeTag === "unworn") {
    return "当前类目的衣服都已经穿过了";
  }

  return "当前类目暂时还没有单品";
}

function buildWardrobeEmptyText(activeTag, isLoggedIn, totalItemCount, searchKeyword) {
  if (isLoggedIn && totalItemCount === 0) {
    return "\u8863\u6a71\u91cc\u8fd8\u6ca1\u6709\u8863\u670d\uff0c\u5148\u5f55\u5165\u4f60\u7684\u7b2c\u4e00\u4ef6\u5355\u54c1\u5427\u3002";
  }

  return buildEmptyText(activeTag, searchKeyword);
}

async function compressTempFile(tempFile, traceId) {
  const startedAt = Date.now();
  cloud.logUpload("压缩", "开始", traceId, startedAt);
  const filePath = tempFile && (tempFile.tempFilePath || tempFile.filePath || tempFile);
  const fileSize = tempFile && tempFile.size ? tempFile.size : 0;

  if (!filePath || !fileSize || fileSize <= IMAGE_LIMIT_BYTES) {
    cloud.logUpload("压缩", "跳过（无需压缩）", traceId, startedAt);
    return filePath;
  }

  try {
    const result = await compressImage({
      src: filePath,
      quality: 82
    });
    cloud.logUpload("压缩", "成功", traceId, startedAt);
    return result.tempFilePath || filePath;
  } catch (error) {
    cloud.logUpload("压缩", "失败（沿用原图）", traceId, startedAt);
    return filePath;
  }
}

function buildTransparentTask(sourceImage, now) {
  return {
    aiPipeline: "arcai-transparent-v1",
    aiTaskVersion: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    aiGenerateMode: "",
    aiGenerateAttemptId: "",
    aiSourceRevision: "",
    aiTaskClaim: "",
    aiFailedStage: "",
    aiTransparentVerified: false,
    image: "",
    sourceImage,
    processedImage: "",
    cutoutImage: "",
    mattingStatus: "processing",
    mattingStage: "precheck",
    mattingRequestedAt: now,
    mattingCompletedAt: "",
    mattingLockedAt: "",
    mattingJobId: "",
    mattingJobSubmittedAt: "",
    mattingError: "",
    mattingErrorCode: "",
    precheckClothSubject: null,
    cutoutStatus: "idle",
    cutoutError: "",
    cutoutErrorCode: "",
    cutoutRequestedAt: now,
    cutoutCompletedAt: "",
    aiRecognitionStatus: "idle",
    aiRecognitionError: "",
    aiRecognitionErrorCode: "",
    aiRecognitionRequestedAt: "",
    aiRecognitionCompletedAt: ""
  };
}

function createImportedItem(upload, filePath, sourceImageHash) {
  const now = new Date().toISOString();
  const category = upload.category;
  return normalizeWardrobeItem(Object.assign(buildTransparentTask(filePath, now), {
    id: upload.id,
    category,
    kind: CATEGORY_KIND_MAP[category] || "Item",
    title: `新录入${getCategoryLabel(category)}`,
    sourceFileName: upload.name,
    sourceImageHash: String(sourceImageHash || ""),
    createdAt: now,
    updatedAt: now,
    wearCount: 0,
    isIdle: false,
    isForTransfer: false
  }));
}

function toFavoriteMap(favorites) {
  const favoriteMap = {};
  (favorites || []).forEach((id) => {
    favoriteMap[id] = true;
  });
  return favoriteMap;
}

function isMattingPending(item) {
  return !!item && item.mattingStatus === "processing" && String(item.sourceImage || "").indexOf("cloud://") === 0;
}

function isRecognitionPending(item) {
  if (!item || item.aiRecognitionStatus !== "processing") {
    return false;
  }

  return [item.processedImage, item.sourceImage, item.image, item.cutoutImage].some((source) =>
    isCloudFileID(source)
  );
}

function isCutoutPending(item) {
  if (!item || item.cutoutStatus !== "processing") {
    return false;
  }

  const cutoutSource = String(item.processedImage || item.sourceImage || item.image || "").trim();
  return cutoutSource.indexOf("cloud://") === 0;
}

function isAiProcessingPending(item) {
  return isArcAiTask(item) && (isMattingPending(item) || isRecognitionPending(item) || isCutoutPending(item));
}

function isArcAiTask(item) {
  return !!item && item.aiPipeline === "arcai-transparent-v1";
}

function hasProcessingStatus(item) {
  return [item.mattingStatus, item.cutoutStatus, item.aiRecognitionStatus].includes("processing");
}

function needsConfirmedGeneration(item) {
  return isArcAiTask(item) && item.aiFailedStage === "generate" &&
    ["AI_GATEWAY_FASTAPI_NEED_GENERATE", "AI_GATEWAY_FASTAPI_DAILY_QUOTA"].includes(item.mattingErrorCode);
}

function canRetryAiProcessing(item) {
  if (!isArcAiTask(item) || !isCloudFileID(item.sourceImage) || ["PRECHECK_REJECTED", "WORKER_SOURCE_NOT_OWNED",
    "AI_GATEWAY_FASTAPI_SAFETY_REJECTED", "AI_GATEWAY_FASTAPI_GENERATION_UNCERTAIN",
    "AI_GATEWAY_FASTAPI_TASK_NOT_FOUND"].includes(item.mattingErrorCode) ||
      item.aiRecognitionErrorCode === "AI_CLOTH_PARSE_SAFETY_REJECTED") return false;
  return item.mattingStage === "failed" && !!item.aiFailedStage;
}

function textContainsAnyKeyword(value, keywords) {
  const text = String(value || "").trim();
  const lowerText = text.toLowerCase();
  return (Array.isArray(keywords) ? keywords : []).some((keyword) => {
    const nextKeyword = String(keyword || "").trim();
    return nextKeyword && lowerText.indexOf(nextKeyword.toLowerCase()) >= 0;
  });
}

function isOnePieceDressSubCategory(value) {
  return textContainsAnyKeyword(value, ONE_PIECE_DRESS_KEYWORDS);
}

function isStandaloneSkirtSubCategory(value) {
  const text = String(value || "").trim();
  if (!text || isOnePieceDressSubCategory(text)) {
    return false;
  }

  return textContainsAnyKeyword(text, STANDALONE_SKIRT_KEYWORDS);
}

function isShoeBagSubCategory(value) {
  return textContainsAnyKeyword(value, SHOE_BAG_KEYWORDS);
}

function mapRecognizedCategoryToWardrobeCategory(value, fallbackCategory, subCategory = "") {
  const nextValue = String(value || "").trim();
  const nextSubCategory = String(subCategory || "").trim();

  if (isShoeBagSubCategory(nextSubCategory) || isShoeBagSubCategory(nextValue)) {
    return "shoes";
  }

  if (isStandaloneSkirtSubCategory(nextSubCategory)) {
    return "bottoms";
  }

  if (isOnePieceDressSubCategory(nextSubCategory)) {
    return "dresses";
  }

  if (isStandaloneSkirtSubCategory(nextValue)) {
    return "bottoms";
  }

  if (isOnePieceDressSubCategory(nextValue)) {
    return "dresses";
  }

  return AI_CATEGORY_MAP[nextValue] || fallbackCategory || "tops";
}

// ⚠️ 这些值是 kind 的英文枚举，不是可展示的中文单品名。
// 历史缺陷：buildRecognizedItemTitle 曾用 `item.subCategory || item.kind` 兜底，
// 把 kind 当中文 sub_category 拼进标题，导致建库时 title 就被写成 "Top" 之类的脏值，
// 且后续 Worker / 前端都认不出它是自动生成的，AI 识别结果再也覆盖不回来。
// 现在两处都靠这个集合识别脏标题。
// 含 "Item"：normalizeWardrobeItem / createImportedItem 在 category 非法时会兜底成 "Item"，
// 同样可能经旧逻辑污染标题，必须一并识别。
const CATEGORY_KIND_VALUES = Object.values(CATEGORY_KIND_MAP).concat(["Item"]);

function isAutoGeneratedItemTitle(title, category) {
  const nextTitle = String(title || "").trim();
  if (!nextTitle) {
    return true;
  }

  // 兜底：title 等于任一 kind 枚举值 → 一定是自动生成的脏标题（用户不会手填 "Top"）。
  if (CATEGORY_KIND_VALUES.indexOf(nextTitle) >= 0) {
    return true;
  }

  const label = getCategoryLabel(category);
  return (
    nextTitle.indexOf("新录入") === 0 ||
    nextTitle === buildDefaultItemTitle(category) ||
    nextTitle === buildLegacyDefaultItemTitle(category) ||
    nextTitle === label
  );
}

function buildRecognizedItemTitle(cloth, fallbackCategory) {
  const subCategory = String((cloth && cloth.sub_category) || "").trim();
  const recognizedCategory = mapRecognizedCategoryToWardrobeCategory(
    cloth && cloth.category,
    fallbackCategory,
    subCategory
  );
  const baseName = subCategory || getCategoryLabel(recognizedCategory || fallbackCategory || "tops");
  const colors = normalizeTextArray(cloth && cloth.color);
  const primaryColor = String(colors[0] || "").trim();

  if (primaryColor && baseName.indexOf(primaryColor) < 0) {
    return `${primaryColor}${baseName}`;
  }

  return baseName;
}

function resolveWardrobeItemTitle(item, fallbackCategory) {
  const currentTitle = String((item && item.title) || "").trim();
  const category = String((item && item.category) || fallbackCategory || "tops").trim() || "tops";

  if (!isAutoGeneratedItemTitle(currentTitle, category)) {
    return currentTitle || buildDefaultItemTitle(category);
  }

  // ⚠️ 不得回落 kind：kind 是英文枚举（Top/Bottom/...），当中文 sub_category 用会污染标题。
  const subCategory = String((item && item.subCategory) || "").trim();
  // 还没有识别出细分款式 → 保持「未命名」语义（createImportedItem 的原始意图），
  // 不能退化成裸品类 label（「上装」看起来像已识别完成）。
  if (!subCategory) {
    return buildDefaultItemTitle(category);
  }

  const recognizedTitle = buildRecognizedItemTitle(
    {
      category: (item && item.recognizedCategory) || "",
      sub_category: subCategory,
      color: (item && item.colors) || [],
      style: (item && item.styles) || []
    },
    category
  );

  return recognizedTitle || buildDefaultItemTitle(category);
}

function getMaxClothLimit(state) {
  const maxCloth = parseInt(state && state.max_cloth, 10);
  return maxCloth > 0 ? maxCloth : DEFAULT_MAX_CLOTH;
}

Page({
  data: {
    categories: buildCategoryList([]),
    editorCategories: wardrobeCategories,
    wardrobeSpaces: normalizeSpaces([]),
    activeSpaceId: DEFAULT_SPACE_ID,
    currentCategory: "all",
    statusTags: buildStatusList([], {}, ""),
    colorPalettes: COLOR_PALETTE_GROUPS,
    activeColorPalette: "all",
    initialLoading: true,
    brokenImageMap: {},
    batchMode: false,
    selectedBatchMap: {},
    selectedBatchCount: 0,
    similarItemsHint: "",
    items: [],
    uploadJobs: [],
    favoriteMap: {},
    activeTag: "",
    searchKeyword: "",
    showDiagnosisSheet: false,
    diagnosisReport: buildWardrobeDiagnosis([], {}),
    gapReport: analyzeWardrobeGaps([]),
    rotationPlan: buildSeasonalRotationPlan([]),
    colorMatrix: analyzeWardrobeColorMatrix([]),
    islandReport: findWardrobeIslands([]),
    laundryPlan: buildLaundryPlan([]),
    declutterPlan: buildDeclutterPlan([]),
    remixPlan: buildOnePieceThreeWays(null, []),
    seasonalReadiness: auditSeasonalReadiness([]),
    showOrderImportSheet: false,
    orderImportText: "",
    orderImportDrafts: [],
    orderImportSkipped: 0,
    showOnboardingMask: false,
    onboardingStep: 0,
    onboardingTitle: "",
    onboardingText: "",
    sortKey: "recent",
    sortLabel: SORT_OPTIONS[0].label,
    sortOptions: SORT_OPTIONS,
    spotlightTitle: "本月高频单品",
    spotlightText: "",
    spotlightImage: "",
    emptyText: "当前类目暂时还没有单品",
    showEditorSheet: false,
    editorSubmitting: false,
    isLoggedIn: false,
    editForm: buildEditForm(null, "tops")
  },

  onLoad() {
    showNativeShareMenu();
    this.restoreWardrobeUploads();
  },

  restoreWardrobeUploads() {
    if (!wardrobeUploads) {
      wardrobeUploads = {};
      try {
        const saved = wx.getStorageSync("wardrobe-upload-retry-v1");
        (Array.isArray(saved) ? saved : []).forEach((job) => {
          if (!job || !job.id || !job.owner || (!job.savedPath && !job.fileID)) return;
          wardrobeUploads[job.id] = Object.assign({}, job, {
            path: job.savedPath, status: "failed", errorText: job.errorText || "上传已中断，可重试"
          });
        });
      } catch (error) {
        console.warn("[wardrobe] restore upload retries failed", error);
      }
    }
    this._wardrobeUploads = wardrobeUploads;
    this.renderWardrobeUploads();
  },

  persistWardrobeUploads() {
    try {
      const jobs = Object.values(this._wardrobeUploads || {}).map((job) => ({
        id: job.id, owner: job.owner, savedPath: job.savedPath || "",
        fileID: job.fileID || "", sourceImageHash: job.sourceImageHash || "", item: job.item || null,
        category: job.category, categoryFilter: job.categoryFilter, name: job.name, trace: job.trace,
        errorText: job.errorText || ""
      })).filter((job) => job.savedPath || job.fileID);
      wx.setStorageSync("wardrobe-upload-retry-v1", jobs);
    } catch (error) {
      console.warn("[wardrobe] persist upload retries failed", error);
    }
  },

  onShareAppMessage() {
    return getShareAppMessage("wardrobe");
  },

  onShareTimeline() {
    return getShareTimeline("wardrobe");
  },

  onShow() {
    require("../../utils/theme").applyThemeToPage(this);
    this.syncPage().catch((error) => {
      console.warn("[wardrobe] local sync failed", error);
    });
    this.syncTabBar();
    this.syncEditorTabBarVisibility();
    this.syncOnboarding();

    app
      .ensureReady()
      .then(() => this.syncPage())
      .then(() => this.refreshWardrobeItemsFromCloud())
      .then(() => this.resumePendingAiProcessing())
      .then(() => {
        this.renderWardrobeUploads();
        this.logAiProcessingStages();
        this.startAiProcessingPolling();
        this.syncTabBar();
        this.syncEditorTabBarVisibility();
        this.syncOnboarding();
      })
      .catch((error) => {
        console.warn("[wardrobe] background refresh failed", error);
      });
  },

  syncOnboarding() {
    const state = app.getState();
    if (!shouldShowStep(state, "wardrobe")) {
      this.setData({ showOnboardingMask: false });
      return;
    }
    this.setData({
      showOnboardingMask: true,
      onboardingStep: 2,
      onboardingTitle: "录入你的第一件衣服",
      onboardingText: "点击右下角的「＋」按钮，拍照或从相册上传一件衣物，AI 会自动识别品类、颜色和风格。"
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
    if (targetPath !== "/pages/wardrobe/index") {
      wx.switchTab({ url: targetPath });
    }
  },

  async onOnboardingSkip() {
    const state = app.getState();
    const nextOnboarding = skipOnboarding(state);
    await app.updateState({ onboarding: nextOnboarding }, { sync: true });
    this.setData({ showOnboardingMask: false });
  },

  onHide() {
    this.stopAiProcessingPolling();
    this.showGlobalTabBar();
  },

  onUnload() {
    this.stopAiProcessingPolling();
    this.showGlobalTabBar();
  },

  syncTabBar() {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar) {
      tabBar.setData({
        selected: "/pages/wardrobe/index"
      });
    }
  },

  showGlobalTabBar() {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar) {
      tabBar.setData({
        selected: "/pages/wardrobe/index",
        hidden: false
      });
    }
  },

  syncEditorTabBarVisibility() {
    this.showGlobalTabBar();
  },

  async syncPage() {
    const state = app.getState();
    const authState = state.auth || {};
    const isLoggedIn = !!authState.isLoggedIn;
    const wardrobeSpaces = normalizeSpaces(state.wardrobeSpaces);
    const activeSpaceId = wardrobeSpaces.some((space) => space.id === this.data.activeSpaceId)
      ? this.data.activeSpaceId
      : DEFAULT_SPACE_ID;
    const allWardrobeItems = getWardrobeItems(state);
    const wardrobeItems = isLoggedIn
      ? filterItemsBySpace(allWardrobeItems, activeSpaceId)
      : allWardrobeItems;
    const favoriteMap = toFavoriteMap(state.favorites || []);
    const categories = buildCategoryList(wardrobeItems);
    const savedCategory = state.wardrobeCategory || "all";
    const currentCategory = this.data.currentCategory || savedCategory;
    const nextCategory = categories.some((item) => item.id === currentCategory)
      ? currentCategory
      : (categories.some((item) => item.id === savedCategory) ? savedCategory : "all");
    const categoryItems = nextCategory === "all"
      ? wardrobeItems
      : wardrobeItems.filter((item) => item.category === nextCategory);
    const spotlight = buildWardrobeSpotlight(
      wardrobeItems,
      isLoggedIn,
      state.outfitRecords,
      state.aiRecommendationRecords
    );
    const previewUrlMap = this._previewUrlMap || {};
    const spotlightSource = String(spotlight.image || "");
    const statusTags = buildStatusList(categoryItems, favoriteMap, this.data.activeTag);
    const filteredItems = categoryItems
      .filter((item) => matchStatusTag(item, this.data.activeTag, favoriteMap))
      .filter((item) => matchColorPalette(item, this.data.activeColorPalette))
      .filter((item) => matchSearchKeyword(item, this.data.searchKeyword));
    const items = sortWardrobeItems(filteredItems, this.data.sortKey, favoriteMap).map((item) => {
      const processingOverlay = getProcessingOverlay(item);
      const failureOverlay = processingOverlay ? null : getFailureOverlay(item);
      const previewSource = getPreviewSource(item);
      const careInfo = evaluateGarmentCareStatus(item);
      return Object.assign({}, item, {
        badge: getItemBadge(item, favoriteMap),
        cpwText: formatCpwText(item),
        careStatus: careInfo.status,
        careBadgeText: careInfo.status === "ready" ? "" : careInfo.badgeText,
        previewSource,
        isSold: isSoldItem(item),
        canRetryRecognition: !processingOverlay && canRetryAiProcessing(item),
        recognitionActionText: needsConfirmedGeneration(item) ? "重新生成" :
          (isArcAiTask(item) && item.aiFailedStage === "recognize" ? "重新识别" : "重试处理"),
        displayImage: getRenderableImageSource(previewSource || item.image, previewUrlMap),
        isProcessing: !!processingOverlay,
        processingTitle: processingOverlay ? processingOverlay.title : "",
        processingText: processingOverlay ? processingOverlay.text : "",
        isFailed: !!failureOverlay,
        failureTitle: failureOverlay ? failureOverlay.title : "",
        failureText: failureOverlay ? failureOverlay.text : ""
      });
    });
    const sortOption = SORT_OPTIONS.find((option) => option.id === this.data.sortKey) || SORT_OPTIONS[0];
    const diagnosisReport = buildWardrobeDiagnosis(wardrobeItems, favoriteMap);
    const gapReport = analyzeWardrobeGaps(wardrobeItems);
    const rotationPlan = buildSeasonalRotationPlan(wardrobeItems);
    const colorMatrix = analyzeWardrobeColorMatrix(wardrobeItems);
    const islandReport = findWardrobeIslands(wardrobeItems);
    const laundryPlan = buildLaundryPlan(wardrobeItems);
    const declutterPlan = buildDeclutterPlan(wardrobeItems);
    const remixPlan = buildOnePieceThreeWays(null, wardrobeItems);
    const seasonalReadiness = auditSeasonalReadiness(wardrobeItems);

    this.setData({
      initialLoading: false,
      wardrobeSpaces,
      activeSpaceId,
      categories,
      editorCategories: wardrobeCategories,
      currentCategory: nextCategory,
      statusTags,
      items,
      favoriteMap,
      isLoggedIn,
      sortLabel: sortOption.label,
      diagnosisReport,
      gapReport,
      rotationPlan,
      colorMatrix,
      islandReport,
      laundryPlan,
      declutterPlan,
      remixPlan,
      seasonalReadiness,
      spotlightTitle: spotlight.title,
      spotlightText: spotlight.text,
      spotlightImage: getRenderableImageSource(spotlightSource, previewUrlMap),
      emptyText: buildWardrobeEmptyText(
        this.data.activeTag,
        isLoggedIn,
        wardrobeItems.length,
        this.data.searchKeyword
      )
    });

    await this.hydrateProcessedImages(items, spotlightSource);
  },

  async hydrateProcessedImages(items, spotlightSource = "") {
    const nextItems = Array.isArray(items) ? items : [];
    const fileIDs = nextItems
      .map((item) => item.previewSource || item.image)
      .concat(spotlightSource)
      .filter((image) => isCloudFileID(image));

    if (!fileIDs.length || !app.globalData.cloudReady) {
      return;
    }

    const requestId = `${Date.now()}-${nextItems.map((item) => item.id).join(",")}`;
    this._previewRequestId = requestId;

    const previewMap = await cloud.getProcessedImageUrls(fileIDs);
    if (this._previewRequestId !== requestId) {
      return;
    }
    this._previewUrlMap = Object.assign({}, this._previewUrlMap || {}, previewMap);

    this.setData({
      spotlightImage: getRenderableImageSource(spotlightSource, this._previewUrlMap || {}),
      items: nextItems.map((item) =>
        Object.assign({}, item, {
          displayImage: getRenderableImageSource(item.previewSource || item.image, this._previewUrlMap || {})
        })
      )
    });
  },

  async hydrateEditFormImage(source) {
    const nextSource = String(source || "").trim();
    if (!isCloudFileID(nextSource)) {
      return;
    }

    const requestId = `${Date.now()}-${nextSource}`;
    this._editorPreviewRequestId = requestId;

    const previewMap = await cloud.getProcessedImageUrls([nextSource]);
    if (this._editorPreviewRequestId !== requestId) {
      return;
    }

    this._previewUrlMap = Object.assign({}, this._previewUrlMap || {}, previewMap);

    const currentForm = this.data.editForm || {};
    const currentSource = String(currentForm.detailImage || currentForm.image || "").trim();
    if (currentSource !== nextSource) {
      return;
    }

    this.setData({
      editForm: applyEditFormDisplayImage(currentForm, this._previewUrlMap || {})
    });
  },

  async resumePendingAiProcessing() {
    const state = app.getState();
    const authState = state.auth || {};
    const openId = authState.openId || "";

    if (!authState.isLoggedIn || !openId) {
      return;
    }

    this.nudgeStuckMattingItem();
  },

  // ---- 处理中状态轮询与兜底 ----
  // 只要衣橱里还有「处理中」的条目，就定时从云端拉结果并推进一步，
  // 让页面停着不动也能感知到「生成效果图」完成/失败。
  startAiProcessingPolling() {
    if (this._aiPollingTimer) {
      return;
    }
    this._aiPollingTimer = setTimeout(() => {
      this._aiPollingTimer = null;
      this.runAiProcessingPollTick();
    }, AI_PROCESSING_POLL_INTERVAL_MS);
  },

  stopAiProcessingPolling() {
    if (this._aiPollingTimer) {
      clearTimeout(this._aiPollingTimer);
      this._aiPollingTimer = null;
    }
  },

  // 打印正在处理的 ArcAI 阶段（①原图预检 → ②透明图 → ③属性识别）。
  // 输出翻译后的中文结论，不再是 mattingStage=generating 这种机器字段。
  //
  // ⚠️ 为什么要用「跟踪制」而不是只扫 isAiProcessingPending：
  // 条目一旦跑到 failed / done 就不再 pending，轮询也会随之停止；
  // 若这里跟着停，用户永远看不到「到底失败在哪一步」。
  // 因此只要某条目进入过 tracking（_aiStageSnapshot 里有记录），就一直跟踪到
  // 打印出「AI失败 …」或「AI完成 …」的结论为止，然后再移出跟踪。
  //
  // 输出节奏：
  //   阶段变化 → 一条带完整阶段摘要的日志
  //   阶段不变 → 静默，避免每轮轮询重复刷屏
  //   出现失败 → 错误原因、错误码、阶段快照和累计耗时合并为一条
  //   流水线终结 → 打印一次「完成」或已由上面的失败分支给出结论
  logAiProcessingStages() {
    const items = getUserWardrobeItems(app.getState()).map((item, index) =>
      normalizeWardrobeItem(item, index)
    );
    const previous = this._aiStageSnapshot || {};
    const nextSnapshot = {};

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      const previousState = previous[item.id] || null;
      if (!isAiProcessingPending(item) && !previousState) {
        continue;
      }

      const described = describeAiStage(item);
      const requestedAt = getTimestamp(item.mattingRequestedAt) || Date.now();
      const elapsedSeconds = ((Date.now() - requestedAt) / 1000).toFixed(1);

      const reportedFailure = previousState ? !!previousState.reportedFailure : false;
      if (described.failure && !reportedFailure) {
        cloud.logUpload(
          `AI失败 ${formatAiFailureLine(described)} | ${formatAiStageSummary(described)} | 累计${elapsedSeconds}s`,
          "失败",
          item.id,
          requestedAt
        );
      }

      // 流水线已终结：给出结论后移出跟踪（不再写 nextSnapshot）
      if (!isAiProcessingPending(item)) {
        if (!described.failure && !(previousState && previousState.reportedDone)) {
          cloud.logUpload(
            `AI完成 ${formatAiStageSummary(described)} | 累计${elapsedSeconds}s`,
            "完成",
            item.id,
            requestedAt
          );
        }
        continue;
      }

      const reportedDone = previousState ? !!previousState.reportedDone : false;
      if (!previousState || previousState.stageKey !== described.stageKey) {
        cloud.logUpload(
          `AI阶段 ${described.headline} | ${formatAiStageSummary(described)} | 已用${elapsedSeconds}s`,
          previousState ? "推进" : "开始",
          item.id,
          requestedAt
        );
      }

      nextSnapshot[item.id] = {
        stageKey: described.stageKey,
        reportedFailure: reportedFailure || !!described.failure,
        reportedDone
      };
    }

    this._aiStageSnapshot = nextSnapshot;
  },

  async runAiProcessingPollTick() {
    try {
      await this.refreshWardrobeItemsFromCloud();
      this.logAiProcessingStages();
      this.nudgeStuckMattingItem();
    } catch (error) {
      console.warn("[wardrobe] ai processing poll tick failed", error);
    }

    const hasPending = getUserWardrobeItems(app.getState()).some((item, index) =>
      isAiProcessingPending(normalizeWardrobeItem(item, index))
    );
    if (hasPending) {
      this.startAiProcessingPolling();
    }
  },

  // 云端按任务版本和阶段认领，页面同时为不同单品补发推进请求。
  nudgeStuckMattingItem() {
    const items = getUserWardrobeItems(app.getState()).map(normalizeWardrobeItem);
    const now = Date.now();
    const lastAttempt = this._mattingNudgeAtMap || (this._mattingNudgeAtMap = {});
    const inFlight = this._mattingNudgeInFlight || (this._mattingNudgeInFlight = new Set());
    const taskKey = (item) => `${item.id}:${item.aiTaskVersion}:${item.mattingStage}`;

    Object.keys(lastAttempt).forEach((key) => {
      if (now - lastAttempt[key] > AI_PROCESSING_STUCK_TIMEOUT_MS) delete lastAttempt[key];
    });

    items.filter((item) => {
      if (!isAiProcessingPending(item) || !isCloudFileID(item.sourceImage) || inFlight.has(item.id)) return false;
      const lockedAt = getTimestamp(item.mattingLockedAt);
      const waitingTask = item.mattingStage === "generate" && /^[a-f0-9]{64}$/.test(String(item.mattingJobId || ""));
      const interval = waitingTask ? AI_PROCESSING_POLL_INTERVAL_MS : MATTING_NUDGE_LOCK_TTL_MS;
      return now - (lastAttempt[taskKey(item)] || 0) >= interval &&
        now - lockedAt >= interval;
    }).slice(0, Math.max(0, MAX_CONCURRENT_UPLOADS - inFlight.size)).forEach((item) => {
      const previousStage = item.mattingStage;
      lastAttempt[taskKey(item)] = now;
      inFlight.add(item.id);
      cloud.advanceWardrobeMattingStep(item.id, { version: item.aiTaskVersion, stage: previousStage })
        .then(async (response) => {
          const stepResult = response && response.results && response.results[0];
          if (!stepResult || stepResult.skipped) return;
          await this.refreshWardrobeItemsFromCloud();
          this.logAiProcessingStages();
          if (previousStage === "precheck" && stepResult.ok && stepResult.advanced === "generate") {
            this.nudgeStuckMattingItem();
          }
        })
        .catch(() => {})
        .finally(() => inFlight.delete(item.id));
    });
  },

  // 从云端拉取 wardrobe_items 最新值，并把「AI 处理状态相关字段」合并回本地 state。
  // 这是异步生图的关键一环：定时器在云端回写 processedImage 后，前端靠这里感知到结果。
  async refreshWardrobeItemsFromCloud() {
    const changed = await app.refreshWardrobeAiResults();
    if (changed) await this.syncPage();
    return changed;
  },

  getWardrobeItemSnapshot(itemId) {
    const state = app.getState();
    const items = getUserWardrobeItems(state).map((item, index) => normalizeWardrobeItem(item, index));
    return items.find((item) => item.id === itemId) || null;
  },

  async ensureWardrobeEditable() {
    await app.ensureReady();
    const state = app.getState();
    const authState = state.auth || {};

    if (!authState.isLoggedIn || !authState.openId) {
      wx.showToast({
        title: "请先登录后管理衣橱",
        icon: "none"
      });
      return null;
    }

    return {
      state,
      openId: authState.openId
    };
  },

  async onCategoryTap(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const category = event.currentTarget.dataset.category;
    this.setData({
      currentCategory: category
    });
    await this.syncPage();
    app.updateState({
      wardrobeCategory: category
    }).catch(() => {});
  },

  async onToggleFavorite(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const id = event.currentTarget.dataset.id;
    const state = app.getState();
    const favorites = (state.favorites || []).slice();
    const index = favorites.indexOf(id);
    let title = "已收藏到个人主页";

    if (index >= 0) {
      favorites.splice(index, 1);
      title = "已取消收藏";
    } else {
      favorites.push(id);
    }

    await app.updateState({ favorites });
    await this.syncPage();
    wx.showToast({
      title,
      icon: "none"
    });
  },

  async onQuickDelete(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const editable = await this.ensureWardrobeEditable();
    if (!editable) {
      return;
    }

    const id = String(event.currentTarget.dataset.id || "");
    if (!id) {
      return;
    }

    const modalResult = await showModal({
      title: "删除单品",
      content: "确认删除这件衣服吗？",
      confirmColor: "#74575b"
    });

    if (!modalResult.confirm) {
      return;
    }

    const items = getUserWardrobeItems(editable.state)
      .map((item, index) => normalizeWardrobeItem(item, index))
      .filter((item) => item.id !== id);
    const favorites = (editable.state.favorites || []).filter((favoriteId) => favoriteId !== id);

    await app.updateState({
      wardrobeItems: items,
      favorites
    });
    await this.syncPage();

    wx.showToast({
      title: "已删除单品",
      icon: "none"
    });
  },

  async onRetryRecognizeTap(event) {
    const { id, version, source, updated } = event.currentTarget.dataset;
    const itemId = String(id || "");
    if (!itemId || !(await app.requireLoginAction()) || !(await this.ensureWardrobeEditable())) return;

    const currentItem = this.getWardrobeItemSnapshot(itemId);
    if (!currentItem || !canRetryAiProcessing(currentItem)) return;
    const sourceImage = String(source || "");
    const updatedAt = String(updated || "");
    if (sourceImage !== currentItem.sourceImage || String(version || "") !== currentItem.aiTaskVersion ||
        updatedAt !== currentItem._aiCloudUpdatedAt) return;
    const retrying = this._wardrobeRetrying || (this._wardrobeRetrying = new Set());
    if (retrying.has(itemId)) return;
    retrying.add(itemId);
    try {
      const confirmRecreate = needsConfirmedGeneration(currentItem);
      if (confirmRecreate && !(await new Promise((resolve) => wx.showModal({
        title: "重新生成透明图",
        content: "将使用此单品的原图重新处理。通过预检后会使用一次生图额度。",
        confirmText: "重新生成",
        success: (result) => resolve(result.confirm === true),
        fail: () => resolve(false)
      })))) return;
      const response = await cloud.advanceWardrobeMattingStep(itemId, { retry: true, version, sourceImage, updatedAt, confirmRecreate });
      const result = response.results && response.results[0];
      if (!result || !result.ok) {
        await this.refreshWardrobeItemsFromCloud();
        wx.showToast({ title: result && result.error === "WORKER_REPLACE_IMAGE_REQUIRED" ? "请更换图片" : "未能重试，请刷新后再试", icon: "none" });
        return;
      }
      if (this._aiStageSnapshot) delete this._aiStageSnapshot[itemId];
      await this.refreshWardrobeItemsFromCloud();
      this.logAiProcessingStages();
      this.startAiProcessingPolling();
      this.nudgeStuckMattingItem();
      wx.showToast({ title: "已重新排队", icon: "none" });
    } finally {
      retrying.delete(itemId);
    }
  },

  async onTagTap(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const tag = event.currentTarget.dataset.tag;
    this.setData({
      activeTag: this.data.activeTag === tag ? "" : tag
    });
    this.syncPage();
  },

  async onImportTap() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const editable = await this.ensureWardrobeEditable();
    if (!editable) {
      return;
    }

    const currentItems = getUserWardrobeItems(editable.state).map((item, index) =>
      normalizeWardrobeItem(item, index)
    );
    const maxCloth = getMaxClothLimit(editable.state);
    const remainingCount = maxCloth - currentItems.length;

    if (remainingCount <= 0) {
      wx.showModal({
        title: "衣橱容量已满",
        content: MAX_CLOTH_LIMIT_NOTICE,
        showCancel: false,
        confirmText: "知道了",
        confirmColor: "#74575b"
      });
      return;
    }

    const selectionStartedAt = Date.now();
    const batchTrace = `selection-${selectionStartedAt}`;
    cloud.logUpload("选图", "开始", batchTrace, selectionStartedAt);
    let mediaResult;
    try {
      mediaResult = await chooseMedia({
        count: Math.min(MAX_IMPORT_COUNT, remainingCount),
        mediaType: ["image"],
        sizeType: ["compressed", "original"],
        sourceType: ["album", "camera"]
      });
      cloud.logUpload("选图", "成功", batchTrace, selectionStartedAt);
    } catch (error) {
      cloud.logUpload("选图", isCancelError(error) ? "取消" : "失败", batchTrace, selectionStartedAt);
      if (!isCancelError(error)) {
        wx.showToast({
          title: "选择图片失败",
          icon: "none"
        });
      }
      return;
    }

    const rawTempFiles = mediaResult.tempFiles || [];
    if (!rawTempFiles.length) {
      return;
    }

    const rejectedReasons = [];
    const tempFiles = rawTempFiles.filter((file) => {
      const check = validateUploadImageMeta({
        path: file.tempFilePath || file.filePath || "",
        size: file.size || 0
      });
      if (!check.ok) {
        rejectedReasons.push(check.message || "图片格式或大小不符合要求");
        return false;
      }
      return true;
    });

    if (rejectedReasons.length) {
      wx.showToast({
        title: rejectedReasons[0],
        icon: "none"
      });
    }
    if (!tempFiles.length) {
      return;
    }

    const currentCategory = this.data.currentCategory || "all";
    const importCategory = getEditableCategory(currentCategory);
    const uploads = this._wardrobeUploads;
    tempFiles.forEach((file, index) => {
      const id = `wardrobe-${Date.now()}-${Math.random().toString(36).slice(2, 10)}-${index}`;
      const upload = {
        id, file, category: importCategory, categoryFilter: currentCategory, owner: editable.openId,
        name: getFileName(file.tempFilePath || file.filePath) || `图片 ${index + 1}`,
        trace: `${batchTrace}-${index}`, status: "queued"
      };
      uploads[id] = upload;
    });
    this.renderWardrobeUploads();
    this.startWardrobeUploadQueue();
  },

  renderWardrobeUploads() {
    const owner = (app.getState().auth || {}).openId;
    const uploadJobs = Object.values(this._wardrobeUploads || {}).filter((upload) => upload.owner === owner).map((upload) => ({
      id: upload.id,
      name: upload.name,
      status: upload.status,
      message: upload.status === "failed" ? upload.errorText : ""
    }));
    this.setData({ uploadJobs });
    this.persistWardrobeUploads();
  },

  startWardrobeUploadQueue() {
    const uploads = this._wardrobeUploads || {};
    const owner = (app.getState().auth || {}).openId;
    const active = Object.values(uploads).filter((upload) => upload.status === "uploading").length;
    Object.values(uploads)
      .filter((upload) => upload.owner === owner && upload.status === "queued")
      .slice(0, Math.max(0, MAX_CONCURRENT_UPLOADS - active))
      .forEach((upload) => {
        upload.status = "uploading";
        this.runWardrobeUpload(upload).finally(() => {
          this.renderWardrobeUploads();
          this.startWardrobeUploadQueue();
        });
      });
    this.renderWardrobeUploads();
  },

  async runWardrobeUpload(upload) {
    const startedAt = Date.now();
    let phase = "图片准备";
    try {
      if (!upload.fileID) {
        if (!upload.path) {
          upload.path = await compressTempFile(upload.file, upload.trace);
          upload.savedPath = await saveUploadFile(upload.path).catch((error) => {
            console.warn("[wardrobe] could not retain original for restart", error);
            return "";
          });
          if (upload.savedPath) upload.path = upload.savedPath;
          this.persistWardrobeUploads();
        }
        const { primaryHash } = await computeLocalImageHashes(upload.path);
        upload.sourceImageHash = primaryHash;
        phase = "原图上传";
        const result = await cloud.uploadWardrobeImage(upload.path, upload.owner, upload.id);
        upload.fileID = result.fileID;
      }
      upload.item = upload.item || createImportedItem(upload, upload.fileID, upload.sourceImageHash);
      this.persistWardrobeUploads();
      phase = "衣物入库";
      await app.updateState((state) => {
        if ((state.auth || {}).openId !== upload.owner) throw new Error("WARDROBE_UPLOAD_OWNER_CHANGED");
        const items = getUserWardrobeItems(state);
        if (items.some((item) => item.id === upload.id)) return {};
        if (items.length >= getMaxClothLimit(state)) throw new Error("WARDROBE_UPLOAD_CAPACITY");
        return { wardrobeItems: [upload.item].concat(items), wardrobeCategory: upload.categoryFilter };
      }, { commitWardrobeFirst: true });
      cloud.logUpload("衣物入库", "成功", upload.id, startedAt);
    } catch (error) {
      cloud.logUpload(phase, "失败", upload.id, startedAt);
      upload.status = "failed";
      const message = String((error && (error.errMsg || error.message)) || "");
      upload.errorText = message.includes("WARDROBE_UPLOAD_CAPACITY") ? "衣橱容量已满" : `${phase}失败，可重试`;
      return;
    }
    delete this._wardrobeUploads[upload.id];
    this.persistWardrobeUploads();
    removeSavedUploadFile(upload.savedPath);
    this.logAiProcessingStages();
    this.startAiProcessingPolling();
    this.syncPage().catch((error) => console.warn("[wardrobe] refresh after upload failed", error));
    this.nudgeStuckMattingItem();
  },

  async onRetryWardrobeUpload(event) {
    const upload = (this._wardrobeUploads || {})[event.currentTarget.dataset.id];
    if (!upload || upload.status !== "failed" || !(await app.requireLoginAction())) return;
    if (upload.owner !== (app.getState().auth || {}).openId || upload.status !== "failed") return;
    upload.status = "queued";
    this.startWardrobeUploadQueue();
  },

  onDismissWardrobeUpload(event) {
    const id = event.currentTarget.dataset.id;
    const upload = (this._wardrobeUploads || {})[id];
    if (!upload || upload.status !== "failed" || upload.owner !== (app.getState().auth || {}).openId) return;
    delete this._wardrobeUploads[id];
    this.renderWardrobeUploads();
    removeSavedUploadFile(upload.savedPath);
  },

  async onItemTap(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const editable = await this.ensureWardrobeEditable();
    if (!editable) {
      return;
    }

    const { id } = event.currentTarget.dataset;
    if (this.data.batchMode) {
      this.toggleBatchSelection(id);
      return;
    }
    const items = getUserWardrobeItems(editable.state).map((item, index) =>
      normalizeWardrobeItem(item, index)
    );
    const currentItem = items.find((item) => item.id === id);
    if (!currentItem) {
      return;
    }

    const editForm = applyEditFormDisplayImage(
      buildEditForm(currentItem, currentItem.category),
      this._previewUrlMap || {}
    );
    const similar = findSimilarWardrobeItems(items, currentItem);
    this._editFormBaseline = clone(editForm);
    this.setData({
      showEditorSheet: true,
      editForm,
      similarItemsHint: similar.summary
    }, () => this.syncEditorTabBarVisibility());
    this.hydrateEditFormImage(editForm.detailImage || editForm.image);
  },

  onEditorCancel() {
    if (this.data.editorSubmitting) {
      return;
    }

    this.setData({
      showEditorSheet: false,
      editForm: buildEditForm(null, getEditableCategory(this.data.currentCategory))
    }, () => this.syncEditorTabBarVisibility());
    this._editFormBaseline = null;
  },

  onPanelTap() {},

  updateEditForm(patch) {
    this.setData({
      editForm: Object.assign({}, this.data.editForm, patch)
    }, () => this.syncEditorTabBarVisibility());
  },

  onEditorInput(event) {
    const field = event.currentTarget.dataset.field;
    const value = event.detail.value || "";
    this.updateEditForm({
      [field]: value
    });
  },

  onEditorSwitchChange(event) {
    const field = event.currentTarget.dataset.field;
    const checked = !!event.detail.value;
    if (field === "isForTransfer") {
      this.updateEditForm({
        isForTransfer: checked,
        transferStatus: checked ? "published" : "offline",
        transferSoldAt: ""
      });
      return;
    }

    this.updateEditForm({
      [field]: checked
    });
  },

  onEditorCategoryTap(event) {
    const category = event.currentTarget.dataset.category;
    const nextPatch = {
      category
    };

    if (!String(this.data.editForm.title || "").trim()) {
      nextPatch.title = buildDefaultItemTitle(category);
    }

    this.updateEditForm(nextPatch);
  },

  async onPreviewEditorImage() {
    const image = String(this.data.editForm.detailImage || this.data.editForm.image || this.data.spotlightImage || "").trim();
    if (!image) {
      return;
    }

    try {
      const previewUrl = await cloud.resolveWardrobeImageUrl(image);
      wx.previewImage({
        current: previewUrl,
        urls: [previewUrl]
      });
    } catch (error) {
      wx.showToast({
        title: "图片预览失败",
        icon: "none"
      });
    }
  },

  buildItemFromForm(form, originalItem, nextImage, extraPatch = {}) {
    const now = new Date().toISOString();
    const normalizedOriginal = originalItem ? normalizeWardrobeItem(originalItem) : null;
    const isForTransfer = !!form.isForTransfer;
    const transferStatus = isForTransfer
      ? String(form.transferStatus || "published").trim() || "published"
      : "offline";

    return normalizeWardrobeItem(Object.assign({}, {
      id: normalizedOriginal ? normalizedOriginal.id : `wardrobe-${Date.now()}`,
      category: form.category || "tops",
      kind: CATEGORY_KIND_MAP[form.category] || "Item",
      title: String(form.title || "").trim() || buildDefaultItemTitle(form.category || "tops"),
      image: nextImage || form.image || (normalizedOriginal && normalizedOriginal.image) || "",
      brand: String(form.brand || "").trim(),
      purchaseDate: normalizedOriginal ? normalizedOriginal.purchaseDate : "",
      purchasePrice: String(form.purchasePrice || "").trim(),
      season: normalizeTextArray(form.seasonText),
      colors: normalizeTextArray(form.colorsText),
      occasions: normalizeTextArray(form.occasionsText),
      styles: normalizeTextArray(form.stylesText),
      wearCount: Math.max(0, parseInt(form.wearCount, 10) || 0),
      isIdle: !!form.isIdle,
      inLaundry: !!form.inLaundry,
      wearsSinceWash: normalizedOriginal && normalizedOriginal.inLaundry && !form.inLaundry
        ? 0
        : (normalizedOriginal && normalizedOriginal.wearsSinceWash) || 0,
      isForTransfer,
      transferChannel: "xianyu",
      transferCommand: String(form.transferCommand || "").trim(),
      transferNote: String(form.transferNote || "").trim(),
      transferPriceText: String(form.transferPriceText || "").trim(),
      transferStatus,
      transferPostId: normalizedOriginal && normalizedOriginal.transferPostId ? normalizedOriginal.transferPostId : "",
      transferPublishedAt:
        normalizedOriginal && normalizedOriginal.transferPublishedAt
          ? normalizedOriginal.transferPublishedAt
          : isForTransfer
            ? now
            : "",
      transferSoldAt:
        isForTransfer && transferStatus === "sold"
          ? String(form.transferSoldAt || (normalizedOriginal && normalizedOriginal.transferSoldAt) || now)
          : "",
      transferUpdatedAt: isForTransfer ? now : "",
      createdAt: normalizedOriginal ? normalizedOriginal.createdAt : now,
      updatedAt: now,
      sourceImage: normalizedOriginal ? normalizedOriginal.sourceImage : nextImage,
      processedImage: normalizedOriginal ? normalizedOriginal.processedImage : "",
      cutoutImage: normalizedOriginal ? normalizedOriginal.cutoutImage : "",
      mattingStatus: normalizedOriginal ? normalizedOriginal.mattingStatus : "done",
      mattingError: normalizedOriginal ? normalizedOriginal.mattingError : "",
      mattingRequestedAt: normalizedOriginal ? normalizedOriginal.mattingRequestedAt : "",
      mattingCompletedAt: normalizedOriginal ? normalizedOriginal.mattingCompletedAt : "",
      mattingStage: normalizedOriginal ? normalizedOriginal.mattingStage : "",
      aiPipeline: normalizedOriginal ? normalizedOriginal.aiPipeline : "",
      aiTaskVersion: normalizedOriginal ? normalizedOriginal.aiTaskVersion : "",
      aiTaskClaim: normalizedOriginal ? normalizedOriginal.aiTaskClaim : "",
      aiSourceRevision: normalizedOriginal ? normalizedOriginal.aiSourceRevision : "",
      aiGenerateMode: normalizedOriginal ? normalizedOriginal.aiGenerateMode : "",
      aiGenerateAttemptId: normalizedOriginal ? normalizedOriginal.aiGenerateAttemptId : "",
      aiFailedStage: normalizedOriginal ? normalizedOriginal.aiFailedStage : "",
      aiTransparentVerified: normalizedOriginal ? normalizedOriginal.aiTransparentVerified : false,
      mattingLockedAt: normalizedOriginal ? normalizedOriginal.mattingLockedAt : "",
      mattingJobId: normalizedOriginal ? normalizedOriginal.mattingJobId : "",
      mattingJobSubmittedAt: normalizedOriginal ? normalizedOriginal.mattingJobSubmittedAt : "",
      mattingErrorCode: normalizedOriginal ? normalizedOriginal.mattingErrorCode : "",
      cutoutErrorCode: normalizedOriginal ? normalizedOriginal.cutoutErrorCode : "",
      aiRecognitionErrorCode: normalizedOriginal ? normalizedOriginal.aiRecognitionErrorCode : "",
      precheckClothSubject: normalizedOriginal ? normalizedOriginal.precheckClothSubject : null,
      cutoutStatus: normalizedOriginal ? normalizedOriginal.cutoutStatus : "idle",
      cutoutError: normalizedOriginal ? normalizedOriginal.cutoutError : "",
      cutoutRequestedAt: normalizedOriginal ? normalizedOriginal.cutoutRequestedAt : "",
      cutoutCompletedAt: normalizedOriginal ? normalizedOriginal.cutoutCompletedAt : "",
      aiRecognitionStatus: normalizedOriginal ? normalizedOriginal.aiRecognitionStatus : "idle",
      aiRecognitionError: normalizedOriginal ? normalizedOriginal.aiRecognitionError : "",
      aiRecognitionRequestedAt: normalizedOriginal ? normalizedOriginal.aiRecognitionRequestedAt : "",
      aiRecognitionCompletedAt: normalizedOriginal ? normalizedOriginal.aiRecognitionCompletedAt : "",
      recognizedCategory: normalizedOriginal ? normalizedOriginal.recognizedCategory : "",
      subCategory: normalizedOriginal ? normalizedOriginal.subCategory : "",
      sourceFileName: normalizedOriginal ? normalizedOriginal.sourceFileName : "",
      sourceImageHash: String((normalizedOriginal && normalizedOriginal.sourceImageHash) || ""),
      temperature: normalizedOriginal ? normalizedOriginal.temperature : [],
      material: normalizedOriginal ? normalizedOriginal.material : "",
      thickness: normalizedOriginal ? normalizedOriginal.thickness : "",
      version: normalizedOriginal ? normalizedOriginal.version : "",
      viewAngle: normalizedOriginal ? normalizedOriginal.viewAngle : "",
      description: normalizedOriginal ? normalizedOriginal.description : ""
    }, extraPatch || {}));
  },

  async onEditorConfirm() {
    const editable = await this.ensureWardrobeEditable();
    if (!editable || this.data.editorSubmitting) {
      return;
    }

    const form = clone(this.data.editForm);
    if (!String(form.title || "").trim()) {
      wx.showToast({
        title: "请输入单品名称",
        icon: "none"
      });
      return;
    }

    if (
      form.isForTransfer &&
      !String(form.transferCommand || "").trim()
    ) {
      wx.showToast({
        title: "请填写闲鱼链接/口令",
        icon: "none"
      });
      return;
    }

    this.setData({
      editorSubmitting: true
    });

    try {
      let nextItem = null;

      await app.updateState((state) => {
        if ((state.auth || {}).openId !== editable.openId) throw new Error("WARDROBE_UPLOAD_OWNER_CHANGED");
        const items = getUserWardrobeItems(state);
        const originalItem = items.find((item) => item.id === form.id);
        const effectiveForm = mergeUnchangedEditFormFieldsWithLatestItem(
          form,
          this._editFormBaseline,
          originalItem
        );
        const nextImage = effectiveForm.image || "";
        nextItem = this.buildItemFromForm(effectiveForm, originalItem, nextImage, null);

        const nextItems = items.slice();
        const currentIndex = nextItems.findIndex((item) => item.id === nextItem.id);

        if (currentIndex >= 0) {
          nextItems[currentIndex] = nextItem;
        } else {
          nextItems.unshift(nextItem);
        }

        return {
          wardrobeItems: nextItems,
          wardrobeCategory: this.data.currentCategory === "all" ? "all" : nextItem.category
        };
      });

      this.setData({
        showEditorSheet: false,
        editorSubmitting: false,
        currentCategory: this.data.currentCategory === "all" ? "all" : nextItem.category,
        editForm: buildEditForm(null, this.data.currentCategory === "all" ? "tops" : nextItem.category)
      }, () => this.syncEditorTabBarVisibility());
      this._editFormBaseline = null;
      await this.syncPage();

      wx.showToast({
        title: "衣物信息已保存",
        icon: "none"
      });
    } catch (error) {
      this.setData({
        editorSubmitting: false
      });
      wx.showToast({
        title: "保存失败，请稍后再试",
        icon: "none"
      });
    }
  },

  async onEditorDelete() {
    const editable = await this.ensureWardrobeEditable();
    if (!editable || this.data.editorSubmitting || !this.data.editForm.id) {
      return;
    }

    const modalResult = await showModal({
      title: "删除单品",
      content: "删除后将从你的电子衣橱中移除，确认继续吗？",
      confirmColor: "#74575b"
    });

    if (!modalResult.confirm) {
      return;
    }

    const items = getUserWardrobeItems(editable.state)
      .map((item, index) => normalizeWardrobeItem(item, index))
      .filter((item) => item.id !== this.data.editForm.id);
    const favorites = (editable.state.favorites || []).filter((id) => id !== this.data.editForm.id);

    await app.updateState({
      wardrobeItems: items,
      favorites
    });

    this.setData({
      showEditorSheet: false,
      editForm: buildEditForm(null, getEditableCategory(this.data.currentCategory))
    }, () => this.syncEditorTabBarVisibility());
    this._editFormBaseline = null;
    await this.syncPage();

    wx.showToast({
      title: "已删除单品",
      icon: "none"
    });
  },

  async onEditorToggleSold() {
    const editable = await this.ensureWardrobeEditable();
    const form = this.data.editForm || {};
    if (!editable || this.data.editorSubmitting || !form.id || !form.isForTransfer) {
      return;
    }

    const isSold = !!form.isSold || String(form.transferStatus || "").trim() === "sold";
    const modalResult = await showModal({
      title: isSold ? "回退待流转" : "标记已售出",
      content: isSold
        ? "恢复后这件单品会重新进入待流转分类。"
        : "标记后这件单品会从待流转中移除，并进入已售出分类。",
      confirmColor: "#74575b"
    });

    if (!modalResult.confirm) {
      return;
    }

    const now = new Date().toISOString();
    const items = getUserWardrobeItems(editable.state).map((item, index) => {
      const normalized = normalizeWardrobeItem(item, index);
      if (normalized.id !== form.id) {
        return normalized;
      }

      return normalizeWardrobeItem(Object.assign({}, normalized, {
        isForTransfer: true,
        transferStatus: isSold ? "published" : "sold",
        transferSoldAt: isSold ? "" : normalized.transferSoldAt || now,
        transferUpdatedAt: now,
        updatedAt: now
      }));
    });

    await app.updateState({
      wardrobeItems: items
    });

    this.setData({
      showEditorSheet: false,
      editForm: buildEditForm(null, getEditableCategory(this.data.currentCategory))
    }, () => this.syncEditorTabBarVisibility());
    this._editFormBaseline = null;
    await this.syncPage();

    wx.showToast({
      title: isSold ? "已回退待流转" : "已标记为已售出",
      icon: "none"
    });
  },

  async onEditorSecondaryAction() {
    if (this.data.editForm && this.data.editForm.isForTransfer) {
      await this.onEditorToggleSold();
      return;
    }

    await this.onEditorDelete();
  },

  onSearchInput(event) {
    this.setData({
      searchKeyword: String((event && event.detail && event.detail.value) || "")
    });
    this.syncPage();
  },

  onClearSearch() {
    this.setData({ searchKeyword: "" });
    this.syncPage();
  },

  onSortTap() {
    const labels = SORT_OPTIONS.map((item) => item.label);
    wx.showActionSheet({
      itemList: labels,
      success: (res) => {
        const picked = SORT_OPTIONS[res.tapIndex];
        if (!picked) return;
        this.setData({
          sortKey: picked.id,
          sortLabel: picked.label
        });
        this.syncPage();
      }
    });
  },

  async onAnalyzeTap() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const state = app.getState();
    const wardrobeItems = getWardrobeItems(state);
    const favoriteMap = toFavoriteMap(state.favorites || []);
    this.setData({
      diagnosisReport: buildWardrobeDiagnosis(wardrobeItems, favoriteMap),
      gapReport: analyzeWardrobeGaps(wardrobeItems),
      rotationPlan: buildSeasonalRotationPlan(wardrobeItems),
      colorMatrix: analyzeWardrobeColorMatrix(wardrobeItems),
      islandReport: findWardrobeIslands(wardrobeItems),
      laundryPlan: buildLaundryPlan(wardrobeItems),
      declutterPlan: buildDeclutterPlan(wardrobeItems),
      remixPlan: buildOnePieceThreeWays(null, wardrobeItems),
      seasonalReadiness: auditSeasonalReadiness(wardrobeItems),
      showDiagnosisSheet: true
    });
  },

  onCloseDiagnosisSheet() {
    this.setData({ showDiagnosisSheet: false });
  },

  onDiagnosisFilterIdle() {
    this.setData({
      showDiagnosisSheet: false,
      currentCategory: "all",
      activeTag: "idle",
      activeColorPalette: "all",
      searchKeyword: ""
    });
    this.syncPage();
  },

  onColorPaletteTap(event) {
    const palette = String((event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.palette) || "all");
    this.setData({
      activeColorPalette: this.data.activeColorPalette === palette ? "all" : palette
    });
    this.syncPage();
  },

  onSpaceTap(event) {
    const nextId = String((event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.spaceId) || DEFAULT_SPACE_ID);
    if (nextId === this.data.activeSpaceId) return;
    this.setData({ activeSpaceId: nextId, currentCategory: "all" });
    this.syncPage();
  },

  async onAddSpaceTap() {
    if (!(await app.requireLoginAction())) return;
    wx.showModal({
      title: "新建衣橱空间",
      editable: true,
      placeholderText: "如：伴侣衣橱、换季收纳",
      confirmText: "创建",
      success: async (res) => {
        if (!res || !res.confirm) return;
        const state = app.getState();
        const result = addWardrobeSpace(state.wardrobeSpaces, res.content);
        if (!result.ok) {
          const msgMap = {
            SPACE_NAME_REQUIRED: "请输入空间名称",
            SPACE_LIMIT_REACHED: "最多支持创建 5 个衣橱空间",
            SPACE_NAME_DUPLICATE: "该空间名称已存在"
          };
          wx.showToast({ title: msgMap[result.error] || "创建失败", icon: "none" });
          return;
        }
        await app.updateState({ wardrobeSpaces: result.spaces }, { sync: false });
        this.setData({
          wardrobeSpaces: result.spaces,
          activeSpaceId: result.space.id,
          currentCategory: "all"
        });
        this.syncPage();
        wx.showToast({ title: `已创建「${result.space.name}」`, icon: "none" });
      }
    });
  },

  async onOpenOrderImportTap() {
    if (!(await app.requireLoginAction())) return;
    this.setData({
      showOrderImportSheet: true,
      orderImportText: "",
      orderImportDrafts: [],
      orderImportSkipped: 0
    });
  },

  onCloseOrderImportSheet() {
    this.setData({ showOrderImportSheet: false });
  },

  refreshOrderImportPreview(rawText) {
    const state = app.getState();
    const existing = getUserWardrobeItems(state);
    const parsed = parseOrderTextToDrafts(rawText, existing);
    const enrichedDrafts = parsed.drafts.map((draft) =>
      Object.assign({}, draft, {
        purchaseAdvice: evaluatePurchaseCandidate(draft, existing)
      })
    );
    this.setData({
      orderImportText: rawText,
      orderImportDrafts: enrichedDrafts,
      orderImportSkipped: parsed.skippedCount
    });
  },

  onOrderImportInput(event) {
    const value = String((event && event.detail && event.detail.value) || "");
    this.refreshOrderImportPreview(value);
  },

  onPasteOrderClipboardTap() {
    if (typeof wx.getClipboardData !== "function") {
      wx.showToast({ title: "当前环境不支持读取剪贴板", icon: "none" });
      return;
    }
    wx.getClipboardData({
      success: (res) => {
        const text = String((res && res.data) || "");
        if (!text.trim()) {
          wx.showToast({ title: "剪贴板为空", icon: "none" });
          return;
        }
        this.refreshOrderImportPreview(text);
      }
    });
  },

  async onConfirmOrderImportTap() {
    const drafts = Array.isArray(this.data.orderImportDrafts) ? this.data.orderImportDrafts : [];
    if (!drafts.length) {
      wx.showToast({ title: "请先粘贴商品或订单文本", icon: "none" });
      return;
    }
    const editable = await this.ensureWardrobeEditable();
    if (!editable) return;

    const now = new Date().toISOString();
    const spaceId = this.data.activeSpaceId || DEFAULT_SPACE_ID;
    const created = drafts.map((draft, idx) =>
      normalizeWardrobeItem({
        id: `order-${Date.now()}-${idx + 1}`,
        category: draft.category || "tops",
        kind: CATEGORY_KIND_MAP[draft.category] || "Item",
        title: draft.title,
        image: DEFAULT_SPOTLIGHT_IMAGE,
        brand: "",
        purchasePrice: draft.purchasePrice || "",
        season: draft.season || ["春", "秋"],
        colors: draft.colors || [],
        material: draft.material || "",
        wearCount: 0,
        wardrobeSpaceId: spaceId,
        createdAt: now,
        updatedAt: now
      })
    );

    await app.updateState((state) => {
      const items = getUserWardrobeItems(state);
      return { wardrobeItems: created.concat(items) };
    });

    this.setData({
      showOrderImportSheet: false,
      orderImportText: "",
      orderImportDrafts: [],
      orderImportSkipped: 0
    });
    await this.syncPage();
    wx.showToast({ title: `已批量入库 ${created.length} 件单品`, icon: "none" });
  },

  onWardrobeImageError(event) {
    const id = String((event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.id) || "");
    if (!id) return;
    const nextBroken = Object.assign({}, this.data.brokenImageMap, { [id]: true });
    this.setData({ brokenImageMap: nextBroken });
  },

  onRetryWardrobeImage(event) {
    const id = String((event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.id) || "");
    if (!id) return;
    const nextBroken = Object.assign({}, this.data.brokenImageMap);
    delete nextBroken[id];
    this.setData({ brokenImageMap: nextBroken });
    this.syncPage();
  },

  async onToggleBatchMode() {
    if (!(await app.requireLoginAction())) return;
    const nextMode = !this.data.batchMode;
    this.setData({
      batchMode: nextMode,
      selectedBatchMap: {},
      selectedBatchCount: 0
    });
  },

  toggleBatchSelection(id) {
    const itemId = String(id || "").trim();
    if (!itemId) return;
    const nextMap = Object.assign({}, this.data.selectedBatchMap);
    if (nextMap[itemId]) {
      delete nextMap[itemId];
    } else {
      nextMap[itemId] = true;
    }
    this.setData({
      selectedBatchMap: nextMap,
      selectedBatchCount: Object.keys(nextMap).length
    });
  },

  onBatchSelectAll() {
    const visible = Array.isArray(this.data.items) ? this.data.items : [];
    const allSelected = visible.length > 0 && visible.every((i) => this.data.selectedBatchMap[i.id]);
    const nextMap = {};
    if (!allSelected) {
      visible.forEach((i) => {
        if (i && i.id) nextMap[i.id] = true;
      });
    }
    this.setData({
      selectedBatchMap: nextMap,
      selectedBatchCount: Object.keys(nextMap).length
    });
  },

  async onBatchTagSeason() {
    if (!this.data.selectedBatchCount) {
      wx.showToast({ title: "请先勾选单品", icon: "none" });
      return;
    }
    const seasons = ["春", "夏", "秋", "冬"];
    wx.showActionSheet({
      itemList: seasons.map((s) => `批量添加「${s}季」标签`),
      success: async (res) => {
        const picked = seasons[res.tapIndex];
        if (!picked) return;
        const editable = await this.ensureWardrobeEditable();
        if (!editable) return;
        const current = getUserWardrobeItems(editable.state).map((item, idx) => normalizeWardrobeItem(item, idx));
        const result = applyBatchSeasonTag(current, this.data.selectedBatchMap, picked);
        await app.updateState({ wardrobeItems: result.items });
        this.setData({ batchMode: false, selectedBatchMap: {}, selectedBatchCount: 0 });
        await this.syncPage();
        wx.showToast({ title: `已为 ${result.updatedCount} 件添加「${picked}」`, icon: "none" });
      }
    });
  },

  async onBatchMarkIdle() {
    if (!this.data.selectedBatchCount) {
      wx.showToast({ title: "请先勾选单品", icon: "none" });
      return;
    }
    const editable = await this.ensureWardrobeEditable();
    if (!editable) return;
    const current = getUserWardrobeItems(editable.state).map((item, idx) => normalizeWardrobeItem(item, idx));
    const result = applyBatchIdleFlag(current, this.data.selectedBatchMap, true);
    await app.updateState({ wardrobeItems: result.items });
    this.setData({ batchMode: false, selectedBatchMap: {}, selectedBatchCount: 0 });
    await this.syncPage();
    wx.showToast({ title: `已标记 ${result.updatedCount} 件为久未宠幸`, icon: "none" });
  },

  async onBatchDelete() {
    const count = this.data.selectedBatchCount;
    if (!count) {
      wx.showToast({ title: "请先勾选单品", icon: "none" });
      return;
    }
    const editable = await this.ensureWardrobeEditable();
    if (!editable) return;
    const modal = await showModal({
      title: "批量删除确认",
      content: `确认删除已勾选的 ${count} 件单品吗？删除后无法恢复。`,
      confirmColor: "#b44b4b"
    });
    if (!modal.confirm) return;
    const current = getUserWardrobeItems(editable.state).map((item, idx) => normalizeWardrobeItem(item, idx));
    const result = applyBatchDelete(current, editable.state.favorites || [], this.data.selectedBatchMap);
    await app.updateState({ wardrobeItems: result.items, favorites: result.favorites });
    this.setData({ batchMode: false, selectedBatchMap: {}, selectedBatchCount: 0 });
    await this.syncPage();
    wx.showToast({ title: `已删除 ${result.removedCount} 件单品`, icon: "none" });
  }
});
