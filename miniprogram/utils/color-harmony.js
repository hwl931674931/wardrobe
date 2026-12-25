// Pure garment color-family classifier and outfit color harmony scorer.
"use strict";

const COLOR_FAMILIES = {
  neutral: ["黑", "白", "灰", "米", "米白", "奶白", "燕麦", "卡其", "驼", "棕", "咖", "杏"],
  warm: ["红", "酒红", "粉", "橘", "橙", "黄", "焦糖", "姜黄", "珊瑚"],
  cool: ["蓝", "牛仔蓝", "藏青", "绿", "薄荷绿", "墨绿", "鼠尾草", "紫", "薰衣草"]
};

function classifyColorFamily(colorName) {
  const text = String(colorName || "").trim();
  if (!text) return "neutral";
  if (COLOR_FAMILIES.neutral.some((k) => text.includes(k))) return "neutral";
  if (COLOR_FAMILIES.warm.some((k) => text.includes(k))) return "warm";
  if (COLOR_FAMILIES.cool.some((k) => text.includes(k))) return "cool";
  return "neutral";
}

function scoreOutfitColorHarmony(colorList) {
  const colors = (Array.isArray(colorList) ? colorList : [])
    .map((c) => String(c || "").trim())
    .filter(Boolean);
  if (colors.length <= 1) {
    return { score: 92, label: "极简同色系", families: colors.map(classifyColorFamily) };
  }

  const families = colors.map(classifyColorFamily);
  const nonNeutral = families.filter((f) => f !== "neutral");
  const distinctColors = new Set(colors).size;

  if (distinctColors > 4) {
    return { score: 62, label: "色彩偏多，建议精简至 3 色以内", families };
  }
  if (nonNeutral.length === 0) {
    return { score: 95, label: "高级中性色顺色搭配", families };
  }
  const uniqueAccentFamilies = new Set(nonNeutral);
  if (uniqueAccentFamilies.size === 1) {
    return { score: 90, label: "中性色 + 单一主色调，层次清晰", families };
  }
  return { score: 78, label: "冷暖撞色搭配，建议用基础色平衡", families };
}

module.exports = {
  COLOR_FAMILIES,
  classifyColorFamily,
  scoreOutfitColorHarmony
};
