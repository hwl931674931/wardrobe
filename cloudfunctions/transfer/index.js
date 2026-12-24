const cloud = require("wx-server-sdk");
const crypto = require("crypto");

const WARDROBE_ITEM_COLLECTION = "wardrobe_items";
// 集合复用：transfer_posts / transfer_post_favorites 承载「穿搭分享」语义（原闲置流转已下线）。
const TRANSFER_POST_COLLECTION = "transfer_posts";
const TRANSFER_FAVORITE_COLLECTION = "transfer_post_favorites";
const TRANSFER_VIEW_COLLECTION = "transfer_post_views";
const TRANSFER_SYNC_COLLECTION = "transfer_sync_records";
const TRANSFER_REPORT_COLLECTION = "transfer_post_reports";
const MAX_IMG_SEC_CHECK_BYTES = 1024 * 1024;
const DEFAULT_LIMIT = 40;
const MAX_LIMIT = 80;

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const _ = db.command;

function normalizeText(value) {
  return String(value || "").trim();
}

/**
 * 文本内容安全检测（msgSecCheck 2.0）。
 * - 命中 risky / block / reject 或 87014：直接抛错拒绝发布。
 * - 接口偶发异常时容错放行，避免阻断正常发布。
 */
async function checkTextSafety(text, openId) {
  const content = normalizeText(text);
  if (!content) {
    return "pass";
  }

  try {
    const response = await cloud.openapi.security.msgSecCheck({
      version: 2,
      scene: 2,
      openid: openId || undefined,
      content
    });
    const suggest = normalizeText(response && response.result && response.result.suggest).toLowerCase();
    const errCode = Number(response && response.errCode);
    if (errCode === 87014 || suggest === "risky" || suggest === "block" || suggest === "reject") {
      throw new Error("TRANSFER_CONTENT_ILLEGAL");
    }
    return suggest || "pass";
  } catch (error) {
    const errCode = Number(error && error.errCode);
    if ((error && error.message === "TRANSFER_CONTENT_ILLEGAL") || errCode === 87014) {
      throw new Error("TRANSFER_CONTENT_ILLEGAL");
    }
    console.warn("TRANSFER_MSG_SEC_CHECK_FAILED", {
      openId: maskOpenId(openId),
      message: error && (error.errMsg || error.message || error.errCode || "")
    });
    return "pass";
  }
}

function resolveImageContentType(fileRef) {
  const lower = normalizeText(fileRef).toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

/**
 * 图片内容安全检测（imgSecCheck）。
 * 仅校验 cloud:// 云存储图片，命中 87014 违规直接拒绝发布。
 */
async function checkImageSafety(imageRef, openId) {
  const ref = normalizeText(imageRef);
  if (!ref || ref.indexOf("cloud://") !== 0) {
    return "pass";
  }

  try {
    const downloaded = await cloud.downloadFile({ fileID: ref });
    const buffer = downloaded && downloaded.fileContent;
    if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > MAX_IMG_SEC_CHECK_BYTES) {
      return "pass";
    }
    const response = await cloud.openapi.security.imgSecCheck({
      media: {
        contentType: resolveImageContentType(ref),
        value: buffer
      }
    });
    if (Number(response && response.errCode) === 87014) {
      throw new Error("TRANSFER_IMAGE_ILLEGAL");
    }
    return "pass";
  } catch (error) {
    const errCode = Number(error && error.errCode);
    if ((error && error.message === "TRANSFER_IMAGE_ILLEGAL") || errCode === 87014) {
      throw new Error("TRANSFER_IMAGE_ILLEGAL");
    }
    console.warn("TRANSFER_IMG_SEC_CHECK_FAILED", {
      openId: maskOpenId(openId),
      message: error && (error.errMsg || error.message || error.errCode || "")
    });
    return "pass";
  }
}

function maskOpenId(openId) {
  const value = normalizeText(openId);
  return value.length > 8 ? `${value.slice(0, 4)}...${value.slice(-4)}` : value;
}

function normalizeNumber(value) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : 0;
}

function normalizeArray(value) {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeText(item)).filter(Boolean);
  }

  return normalizeText(value)
    .split(/[\s,，、]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function hashId(parts) {
  return crypto.createHash("sha1").update(parts.map((item) => normalizeText(item)).join("|")).digest("hex");
}

function normalizeLimit(value) {
  const limit = parseInt(value, 10);
  if (!limit || limit < 1) {
    return DEFAULT_LIMIT;
  }

  return Math.min(limit, MAX_LIMIT);
}

function normalizeCategory(value) {
  const category = normalizeText(value || "all");
  return category || "all";
}

function normalizePostId(value) {
  const postId = normalizeText(value);
  if (!postId) {
    throw new Error("TRANSFER_POST_ID_REQUIRED");
  }
  return postId;
}

function getContext() {
  const wxContext = cloud.getWXContext();
  const openId = normalizeText(wxContext.OPENID);
  if (!openId) {
    throw new Error("TRANSFER_NO_OPENID");
  }

  return {
    openId,
    appId: wxContext.APPID || "",
    unionId: wxContext.UNIONID || ""
  };
}

function getPostDocId(openId, wardrobeItemId, fallbackPostId) {
  const existingPostId = normalizeText(fallbackPostId);
  if (existingPostId && existingPostId.indexOf("mock-transfer-") !== 0 && existingPostId.indexOf("local-transfer-") !== 0) {
    return existingPostId;
  }

  return `transfer-post-${hashId([openId, wardrobeItemId]).slice(0, 24)}`;
}

function getFavoriteDocId(openId, postId) {
  return `favorite-${hashId([openId, postId]).slice(0, 24)}`;
}

function getViewDocId(openId, postId, viewDate) {
  return `view-${hashId([openId, postId, viewDate]).slice(0, 24)}`;
}

function getSyncDocId(openId, postId) {
  return `sync-${hashId([openId, postId]).slice(0, 24)}`;
}

function getReportDocId(openId, postId) {
  return `report-${hashId([openId, postId]).slice(0, 24)}`;
}

async function getDoc(collectionName, docId) {
  try {
    const result = await db.collection(collectionName).doc(docId).get();
    return result.data || null;
  } catch (error) {
    const message = String(error && (error.errMsg || error.message || error.errCode) || "").toUpperCase();
    if (
      message.indexOf("DOCUMENT") >= 0 &&
      (message.indexOf("NOT") >= 0 || message.indexOf("CANNOT FIND") >= 0)
    ) {
      return null;
    }
    throw error;
  }
}

function pickWardrobeImage(item) {
  const target = item && typeof item === "object" ? item : {};
  return normalizeText(
    target.displayImage || target.cutoutImage || target.processedImage || target.image || target.sourceImage
  );
}

function normalizePostRecord(record = {}, options = {}) {
  const postId = normalizeText(record._id || record.id);
  const viewerOpenId = normalizeText(options && options.viewerOpenId);
  const ownerOpenId = normalizeText(record.ownerOpenId);
  // 历史数据用 favoriteCount/syncCount/transferNote 字段存储；
  // 对外统一输出「穿搭分享」语义的 likeCount/followCount/caption。
  const rawLikeCount = record.likeCount !== undefined ? record.likeCount : record.favoriteCount;
  const rawFollowCount = record.followCount !== undefined ? record.followCount : record.syncCount;

  const result = {
    id: postId,
    title: normalizeText(record.title) || "穿搭分享",
    image: normalizeText(record.image),
    author: normalizeText(record.ownerNickname) || "衣橱用户",
    ownerAvatar: normalizeText(record.ownerAvatar),
    isOwner: Boolean(viewerOpenId && ownerOpenId && viewerOpenId === ownerOpenId),
    caption: normalizeText(record.caption || record.transferNote) || "这套穿搭欢迎「跟着穿」到你的衣橱。",
    sceneLabel: normalizeText(record.sceneLabel),
    category: normalizeText(record.category) || "tops",
    categoryLabel: normalizeText(record.categoryLabel),
    outfitItemIds: Array.isArray(record.outfitItemIds) ? record.outfitItemIds.map(normalizeText).filter(Boolean) : [],
    outfitItems: Array.isArray(record.outfitItems)
      ? record.outfitItems
          .filter((item) => item && typeof item === "object")
          .slice(0, 6)
          .map((item) => ({
            id: normalizeText(item.id),
            title: normalizeText(item.title),
            category: normalizeText(item.category),
            image: normalizeText(item.image)
          }))
      : [],
    brand: normalizeText(record.brand),
    styles: normalizeArray(record.styles),
    colors: normalizeArray(record.colors),
    tags: ["outfit", normalizeText(record.category)].concat(normalizeArray(record.styles)).filter(Boolean),
    viewCount: normalizeNumber(record.viewCount),
    likeCount: normalizeNumber(rawLikeCount),
    followCount: normalizeNumber(rawFollowCount),
    status: normalizeText(record.status) || "published",
    accent: "outfit",
    createdAt: normalizeText(record.publishedAt || record.createdAt || record.updatedAt),
    updatedAt: normalizeText(record.updatedAt)
  };

  return result;
}

async function publishTransferPost(event = {}) {
  const { openId } = getContext();
  const now = new Date().toISOString();

  // 穿搭分享：分享一套由多件单品组成的搭配。核心入参 outfitItemIds（单品 ID 列表）。
  const outfitItemIds = (Array.isArray(event.outfitItemIds) ? event.outfitItemIds : [])
    .map(normalizeText)
    .filter(Boolean);
  const fallbackItem = event.wardrobeItem && typeof event.wardrobeItem === "object" ? event.wardrobeItem : null;
  const singleItemId = normalizeText(event.wardrobeItemId || (fallbackItem && fallbackItem.id));

  // 兼容旧「单品流转」入口：没有 outfitItemIds 时回退到单个 wardrobeItemId。
  const nextOutfitItemIds = outfitItemIds.length
    ? outfitItemIds
    : (singleItemId ? [singleItemId] : []);

  if (!nextOutfitItemIds.length) {
    throw new Error("TRANSFER_OUTFIT_ITEM_IDS_REQUIRED");
  }

  // 文本 + 图片内容安全检测：违规直接拒绝发布（合规硬门槛）。
  const titleText = normalizeText(event.title) || normalizeText(fallbackItem && fallbackItem.title) || "穿搭分享";
  const captionText = normalizeText(event.caption) || normalizeText(fallbackItem && fallbackItem.transferNote);
  const coverImage = normalizeText(event.image) || pickWardrobeImage(fallbackItem) || "";
  await checkTextSafety([titleText, captionText, normalizeText(event.sceneLabel)].filter(Boolean).join(" "), openId);
  await checkImageSafety(coverImage, openId);

  const profile = event.userProfile && typeof event.userProfile === "object" ? event.userProfile : {};
  const firstWardrobeItemId = nextOutfitItemIds[0];
  const postId = getPostDocId(openId, firstWardrobeItemId, event.postId || (fallbackItem && fallbackItem.transferPostId));
  const existingPost = await getDoc(TRANSFER_POST_COLLECTION, postId);
  if (existingPost && normalizeText(existingPost.ownerOpenId) && normalizeText(existingPost.ownerOpenId) !== openId) {
    throw new Error("TRANSFER_POST_FORBIDDEN");
  }

  const outfitItems = Array.isArray(event.outfitItems)
    ? event.outfitItems
        .filter((item) => item && typeof item === "object")
        .slice(0, 6)
        .map((item) => ({
          id: normalizeText(item.id),
          title: normalizeText(item.title),
          category: normalizeText(item.category),
          image: normalizeText(item.image)
        }))
        .filter((item) => item.id || item.title)
    : [];

  const postData = {
    ownerOpenId: openId,
    ownerNickname: normalizeText(profile.nickname || event.ownerNickname) || "衣橱用户",
    ownerAvatar: normalizeText(profile.avatarUrl || event.ownerAvatar),
    outfitItemIds: nextOutfitItemIds,
    outfitItems,
    title: titleText,
    image: coverImage,
    caption: captionText,
    sceneLabel: normalizeText(event.sceneLabel),
    category: normalizeText(event.category) || normalizeText(fallbackItem && fallbackItem.category) || "tops",
    categoryLabel: normalizeText(event.categoryLabel),
    brand: normalizeText(fallbackItem && fallbackItem.brand),
    styles: normalizeArray(event.styles || (fallbackItem && fallbackItem.styles)),
    colors: normalizeArray(event.colors || (fallbackItem && fallbackItem.colors)),
    status: "published",
    // 数据库字段保留旧名 favoriteCount/syncCount（历史兼容），输出层再映射 likeCount/followCount。
    favoriteCount: existingPost ? normalizeNumber(existingPost.favoriteCount) : 0,
    viewCount: existingPost ? normalizeNumber(existingPost.viewCount) : 0,
    syncCount: existingPost ? normalizeNumber(existingPost.syncCount) : 0,
    publishedAt: existingPost && existingPost.publishedAt ? existingPost.publishedAt : now,
    createdAt: existingPost && existingPost.createdAt ? existingPost.createdAt : now,
    updatedAt: now,
    revision: existingPost ? normalizeNumber(existingPost.revision) + 1 : 1
  };

  await db.collection(TRANSFER_POST_COLLECTION).doc(postId).set({
    data: postData
  });

  // 仅当单品归属当前用户时才回写关联关系，防止越权修改他人衣橱记录。
  if (singleItemId) {
    try {
      const targetItem = await getDoc(WARDROBE_ITEM_COLLECTION, singleItemId);
      const itemOwner = normalizeText(targetItem && (targetItem._openid || targetItem.userOpenId));
      if (targetItem && (!itemOwner || itemOwner === openId)) {
        await db.collection(WARDROBE_ITEM_COLLECTION).doc(singleItemId).update({
          data: {
            transferPostId: postId,
            updatedAt: now
          }
        });
      }
    } catch (error) {
      console.warn("TRANSFER_WARDROBE_ITEM_LINK_WRITE_FAILED", {
        postId,
        message: error.message || error.errMsg || ""
      });
    }
  }

  return {
    postId,
    status: "published",
    publishedAt: postData.publishedAt,
    post: normalizePostRecord(Object.assign({ _id: postId }, postData), { viewerOpenId: openId })
  };
}

async function fetchFavoritePostIdMap(openId, postIds = []) {
  const result = {};
  if (!openId || !postIds.length) {
    return result;
  }

  const uniquePostIds = Array.from(new Set(postIds.map(normalizeText).filter(Boolean)));
  for (let index = 0; index < uniquePostIds.length; index += 20) {
    const batchIds = uniquePostIds.slice(index, index + 20);
    const response = await db.collection(TRANSFER_FAVORITE_COLLECTION)
      .where({
        userOpenId: openId,
        postId: _.in(batchIds)
      })
      .get();

    (response.data || []).forEach((item) => {
      if (!item.deletedAt) {
        result[normalizeText(item.postId)] = true;
      }
    });
  }

  return result;
}

async function fetchTransferPosts(event = {}) {
  const { openId } = getContext();
  const tab = normalizeText(event.tab || "discover");
  const category = normalizeCategory(event.category || event.filter || "all");
  const limit = normalizeLimit(event.limit);
  const condition = {
    status: "published"
  };
  if (category !== "all") {
    condition.category = category;
  }
  let query = db.collection(TRANSFER_POST_COLLECTION).where(condition);

  if (tab === "following") {
    const favoriteResponse = await db.collection(TRANSFER_FAVORITE_COLLECTION)
      .where({
        userOpenId: openId
      })
      .orderBy("createdAt", "desc")
      .limit(limit)
      .get();
    const favoritePostIds = (favoriteResponse.data || [])
      .filter((item) => item && !item.deletedAt)
      .map((item) => normalizeText(item.postId))
      .filter(Boolean);

    if (!favoritePostIds.length) {
      return {
        posts: [],
        favoritePostIds: [],
        source: "cloud"
      };
    }

    const postResponse = await db.collection(TRANSFER_POST_COLLECTION)
      .where({
        _id: _.in(favoritePostIds),
        status: "published"
      })
      .limit(limit)
      .get();
    let posts = (postResponse.data || []).map((item) => normalizePostRecord(item, { viewerOpenId: openId }));
    if (category !== "all") {
      posts = posts.filter((item) => item.category === category || item.tags.indexOf(category) >= 0);
    }

    const orderMap = favoritePostIds.reduce((result, postId, index) => {
      result[postId] = index;
      return result;
    }, {});
    posts.sort((left, right) => (orderMap[left.id] || 0) - (orderMap[right.id] || 0));

    return {
      posts,
      favoritePostIds,
      source: "cloud"
    };
  }

  if (tab === "trending") {
    query = query.orderBy("viewCount", "desc").orderBy("updatedAt", "desc");
  } else {
    query = query.orderBy("updatedAt", "desc");
  }

  const response = await query.limit(limit).get();
  const posts = (response.data || []).map((item) => normalizePostRecord(item, { viewerOpenId: openId }));
  const favoriteMap = await fetchFavoritePostIdMap(openId, posts.map((item) => item.id));

  return {
    posts,
    favoritePostIds: Object.keys(favoriteMap),
    source: "cloud"
  };
}

async function fetchTransferPostDetail(event = {}) {
  const { openId } = getContext();
  const postId = normalizePostId(event.postId);
  const post = await getDoc(TRANSFER_POST_COLLECTION, postId);

  if (!post || post.status !== "published") {
    throw new Error("TRANSFER_POST_NOT_FOUND");
  }

  const favoriteDoc = await getDoc(TRANSFER_FAVORITE_COLLECTION, getFavoriteDocId(openId, postId));

  return {
    post: normalizePostRecord(Object.assign({ _id: postId }, post), { viewerOpenId: openId }),
    liked: !!(favoriteDoc && !favoriteDoc.deletedAt)
  };
}

async function toggleTransferFavorite(event = {}) {
  const { openId } = getContext();
  const postId = normalizePostId(event.postId);
  const post = await getDoc(TRANSFER_POST_COLLECTION, postId);

  if (!post || post.status !== "published") {
    throw new Error("TRANSFER_POST_NOT_FOUND");
  }

  const favoriteDocId = getFavoriteDocId(openId, postId);
  const favoriteDoc = await getDoc(TRANSFER_FAVORITE_COLLECTION, favoriteDocId);
  const isActive = !!(favoriteDoc && !favoriteDoc.deletedAt);
  const now = new Date().toISOString();

  if (isActive) {
    await db.collection(TRANSFER_FAVORITE_COLLECTION).doc(favoriteDocId).remove();
    await db.collection(TRANSFER_POST_COLLECTION).doc(postId).update({
      data: {
        favoriteCount: _.inc(-1),
        updatedAt: now
      }
    });
    const nextLikeCount = Math.max(0, normalizeNumber(post.favoriteCount) - 1);
    return {
      liked: false,
      likeCount: nextLikeCount
    };
  }

  await db.collection(TRANSFER_FAVORITE_COLLECTION).doc(favoriteDocId).set({
    data: {
      userOpenId: openId,
      postId,
      ownerOpenId: normalizeText(post.ownerOpenId),
      postStatusSnapshot: normalizeText(post.status),
      createdAt: favoriteDoc && favoriteDoc.createdAt ? favoriteDoc.createdAt : now,
      updatedAt: now,
      deletedAt: null
    }
  });
  await db.collection(TRANSFER_POST_COLLECTION).doc(postId).update({
    data: {
      favoriteCount: _.inc(1),
      updatedAt: now
    }
  });

  const nextLikeCount = normalizeNumber(post.favoriteCount) + 1;
  return {
    liked: true,
    likeCount: nextLikeCount
  };
}

async function incrementTransferPostView(event = {}) {
  const { openId } = getContext();
  const postId = normalizePostId(event.postId);
  const post = await getDoc(TRANSFER_POST_COLLECTION, postId);

  if (!post || post.status !== "published") {
    throw new Error("TRANSFER_POST_NOT_FOUND");
  }

  const now = new Date();
  const nowText = now.toISOString();
  const viewDate = nowText.slice(0, 10);
  const viewDocId = getViewDocId(openId, postId, viewDate);

  try {
    const existingView = await getDoc(TRANSFER_VIEW_COLLECTION, viewDocId);

    if (existingView) {
      await db.collection(TRANSFER_VIEW_COLLECTION).doc(viewDocId).update({
        data: {
          viewCount: _.inc(1),
          lastViewedAt: nowText,
          updatedAt: nowText
        }
      });
      return {
        counted: false,
        viewCount: normalizeNumber(post.viewCount)
      };
    }

    await db.collection(TRANSFER_VIEW_COLLECTION).doc(viewDocId).set({
      data: {
        postId,
        ownerOpenId: normalizeText(post.ownerOpenId),
        viewerOpenId: openId,
        viewDate,
        viewCount: 1,
        lastViewedAt: nowText,
        createdAt: nowText,
        updatedAt: nowText
      }
    });
  } catch (error) {
    console.warn("TRANSFER_VIEW_EVENT_WRITE_FAILED", {
      postId,
      message: error.message || error.errMsg || ""
    });
  }

  await db.collection(TRANSFER_POST_COLLECTION).doc(postId).update({
    data: {
      viewCount: _.inc(1),
      updatedAt: nowText
    }
  });

  return {
    counted: true,
    viewCount: normalizeNumber(post.viewCount) + 1
  };
}

async function deleteTransferPost(event = {}) {
  const { openId } = getContext();
  const postId = normalizePostId(event.postId);
  const post = await getDoc(TRANSFER_POST_COLLECTION, postId);

  if (!post || post.status === "deleted") {
    throw new Error("TRANSFER_POST_NOT_FOUND");
  }
  if (normalizeText(post.ownerOpenId) !== openId) {
    throw new Error("TRANSFER_POST_FORBIDDEN");
  }

  const now = new Date().toISOString();
  await db.collection(TRANSFER_POST_COLLECTION).doc(postId).update({
    data: {
      status: "deleted",
      deletedAt: now,
      updatedAt: now
    }
  });

  return {
    postId,
    deleted: true,
    deletedAt: now
  };
}

async function reportTransferPost(event = {}) {
  const { openId } = getContext();
  const postId = normalizePostId(event.postId);
  const reason = normalizeText(event.reason) || "内容违规/不适宜展示";
  const post = await getDoc(TRANSFER_POST_COLLECTION, postId);

  if (!post || post.status !== "published") {
    throw new Error("TRANSFER_POST_NOT_FOUND");
  }

  const now = new Date().toISOString();
  const reportDocId = getReportDocId(openId, postId);
  await db.collection(TRANSFER_REPORT_COLLECTION).doc(reportDocId).set({
    data: {
      postId,
      postOwnerOpenId: normalizeText(post.ownerOpenId),
      reporterOpenId: openId,
      reason: reason.slice(0, 120),
      status: "pending",
      createdAt: now,
      updatedAt: now
    }
  });

  return {
    postId,
    reported: true
  };
}

function buildFollowedOutfitSnapshot(postId, post = {}, now = "") {
  return {
    id: `follow-${postId}`,
    postId,
    title: normalizeText(post.title) || "穿搭分享",
    image: normalizeText(post.image),
    author: normalizeText(post.ownerNickname) || "衣橱用户",
    caption: normalizeText(post.caption || post.transferNote),
    sceneLabel: normalizeText(post.sceneLabel),
    category: normalizeText(post.category) || "tops",
    colors: normalizeArray(post.colors),
    styles: normalizeArray(post.styles),
    outfitItemIds: Array.isArray(post.outfitItemIds) ? post.outfitItemIds.map(normalizeText).filter(Boolean) : [],
    outfitItems: Array.isArray(post.outfitItems) ? post.outfitItems.slice(0, 6) : [],
    followedAt: now || new Date().toISOString()
  };
}

async function followOutfitToWardrobe(event = {}) {
  const { openId } = getContext();
  const postId = normalizePostId(event.postId);
  const post = await getDoc(TRANSFER_POST_COLLECTION, postId);

  if (!post || post.status !== "published") {
    throw new Error("TRANSFER_POST_NOT_FOUND");
  }

  const syncDocId = getSyncDocId(openId, postId);
  const now = new Date().toISOString();
  try {
    const existingSync = await getDoc(TRANSFER_SYNC_COLLECTION, syncDocId);
    if (existingSync && !existingSync.deletedAt) {
      const snapshot =
        existingSync.outfitSnapshot ||
        buildFollowedOutfitSnapshot(postId, post, normalizeText(existingSync.createdAt) || now);
      return {
        alreadyFollowed: true,
        followedOutfit: snapshot,
        wardrobeItem: null
      };
    }
  } catch (error) {
    console.warn("TRANSFER_SYNC_RECORD_READ_FAILED", {
      postId,
      message: error.message || error.errMsg || ""
    });
  }

  // 跟着穿：独立沉淀到穿搭收藏记录（transfer_sync_records），不再把整套穿搭写入 wardrobe_items 污染单品库。
  const followedOutfit = buildFollowedOutfitSnapshot(postId, post, now);
  await db.collection(TRANSFER_SYNC_COLLECTION).doc(syncDocId).set({
    data: {
      userOpenId: openId,
      postId,
      sourceOwnerOpenId: normalizeText(post.ownerOpenId),
      outfitSnapshot: followedOutfit,
      createdAt: now,
      updatedAt: now,
      deletedAt: null
    }
  });
  await db.collection(TRANSFER_POST_COLLECTION).doc(postId).update({
    data: {
      syncCount: _.inc(1),
      updatedAt: now
    }
  });

  return {
    alreadyFollowed: false,
    followedOutfit,
    wardrobeItem: null
  };
}

async function fetchFollowedOutfits(event = {}) {
  const { openId } = getContext();
  const limit = normalizeLimit(event.limit);
  const response = await db.collection(TRANSFER_SYNC_COLLECTION)
    .where({
      userOpenId: openId
    })
    .orderBy("updatedAt", "desc")
    .limit(limit)
    .get();

  const outfits = (response.data || [])
    .filter((item) => item && !item.deletedAt)
    .map((item) => item.outfitSnapshot || {
      id: `follow-${normalizeText(item.postId)}`,
      postId: normalizeText(item.postId),
      title: "穿搭分享",
      followedAt: normalizeText(item.createdAt || item.updatedAt)
    });

  return {
    outfits,
    source: "cloud"
  };
}

exports.main = async (event = {}) => {
  const action = normalizeText(event.action);

  switch (action) {
    case "publishTransferPost":
      return publishTransferPost(event);
    case "fetchTransferPosts":
      return fetchTransferPosts(event);
    case "fetchTransferPostDetail":
      return fetchTransferPostDetail(event);
    case "toggleTransferFavorite":
      return toggleTransferFavorite(event);
    case "incrementTransferPostView":
      return incrementTransferPostView(event);
    case "deleteTransferPost":
      return deleteTransferPost(event);
    case "reportTransferPost":
      return reportTransferPost(event);
    case "fetchFollowedOutfits":
      return fetchFollowedOutfits(event);
    case "followOutfitToWardrobe":
      return followOutfitToWardrobe(event);
    // 兼容旧 action 名，避免前端过渡期调用失败。
    case "syncTransferPostToWardrobe":
      return followOutfitToWardrobe(event);
    default:
      throw new Error("TRANSFER_UNKNOWN_ACTION");
  }
};
