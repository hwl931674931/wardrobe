"use strict";

const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

// All 11 CloudBase collections required by AI Wardrobe.
const REQUIRED_COLLECTIONS = [
  { name: "user_states", access: "creator-only", description: "用户偏好、个人资料、收藏状态" },
  { name: "wardrobe_items", access: "creator-only", description: "衣橱衣物单品与 AI 处理状态" },
  { name: "outfit_records", access: "creator-only", description: "历史穿搭确认记录" },
  { name: "ai_recommendation_records", access: "creator-only", description: "AI 推荐记录缓存" },
  { name: "travel_plans", access: "creator-only", description: "旅行计划与打包清单" },
  { name: "weather_cache", access: "admin-only", description: "城市天气缓存" },
  { name: "transfer_posts", access: "admin-only", description: "穿搭分享帖子" },
  { name: "transfer_post_favorites", access: "admin-only", description: "帖子点赞记录" },
  { name: "transfer_post_views", access: "admin-only", description: "帖子浏览去重记录" },
  { name: "transfer_sync_records", access: "admin-only", description: "「跟着穿」独立收藏记录" },
  { name: "transfer_post_reports", access: "admin-only", description: "社区内容举报记录" }
];

function isAlreadyExistsError(error) {
  const text = String((error && (error.errMsg || error.message)) || error || "");
  return /already exist|EXIST|-501001|Table exist/i.test(text);
}

async function initCollections(dbInstance) {
  const db = dbInstance || cloud.database();
  const created = [];
  const existed = [];
  const failed = [];

  for (let i = 0; i < REQUIRED_COLLECTIONS.length; i += 1) {
    const col = REQUIRED_COLLECTIONS[i];
    try {
      await db.createCollection(col.name);
      created.push(col.name);
    } catch (error) {
      if (isAlreadyExistsError(error)) {
        existed.push(col.name);
      } else {
        failed.push({
          name: col.name,
          error: String((error && (error.errMsg || error.message)) || error || "UNKNOWN")
        });
      }
    }
  }

  return {
    ok: failed.length === 0,
    total: REQUIRED_COLLECTIONS.length,
    created,
    existed,
    failed,
    permissionReminder: REQUIRED_COLLECTIONS.map((item) => ({
      name: item.name,
      recommendedAccess: item.access
    }))
  };
}

exports.REQUIRED_COLLECTIONS = REQUIRED_COLLECTIONS;
exports.isAlreadyExistsError = isAlreadyExistsError;
exports.initCollections = initCollections;

exports.main = async () => {
  return initCollections(cloud.database());
};
