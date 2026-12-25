// Pure garment category classification constants and heuristics extracted from pages/wardrobe.
"use strict";

const CATEGORY_KIND_MAP = {
  tops: "Top",
  bottoms: "Bottom",
  dresses: "Dress",
  outers: "Outer",
  shoes: "Shoes"
};

const AI_CATEGORY_MAP = {
  上衣: "tops",
  下装: "bottoms",
  半身裙: "bottoms",
  半裙: "bottoms",
  短裙: "bottoms",
  长裙: "bottoms",
  百褶裙: "bottoms",
  A字裙: "bottoms",
  包臀裙: "bottoms",
  牛仔裙: "bottoms",
  伞裙: "bottoms",
  鱼尾裙: "bottoms",
  迷笛裙: "bottoms",
  裙子: "bottoms",
  连衣裙: "dresses",
  连身裙: "dresses",
  裙装: "dresses",
  外套: "outers",
  鞋子: "shoes",
  鞋履: "shoes",
  运动鞋: "shoes",
  休闲鞋: "shoes",
  乐福鞋: "shoes",
  单鞋: "shoes",
  平底鞋: "shoes",
  高跟鞋: "shoes",
  短靴: "shoes",
  长靴: "shoes",
  靴子: "shoes",
  凉鞋: "shoes",
  拖鞋: "shoes",
  配饰: "shoes",
  包袋: "shoes",
  包包: "shoes",
  手袋: "shoes",
  手提包: "shoes",
  单肩包: "shoes",
  斜挎包: "shoes",
  斜跨包: "shoes",
  托特包: "shoes",
  水桶包: "shoes",
  通勤包: "shoes",
  背包: "shoes",
  双肩包: "shoes",
  手拿包: "shoes",
  钱包: "shoes",
  卡包: "shoes",
  腰包: "shoes",
  链条包: "shoes"
};

const ONE_PIECE_DRESS_KEYWORDS = [
  "连衣裙",
  "连身裙",
  "茶歇裙",
  "衬衫裙",
  "吊带裙"
];

const STANDALONE_SKIRT_KEYWORDS = [
  "半身裙",
  "半裙",
  "百褶裙",
  "短裙",
  "长裙",
  "A字裙",
  "包臀裙",
  "牛仔裙",
  "伞裙",
  "鱼尾裙",
  "裙子"
];

const SHOE_BAG_KEYWORDS = [
  "鞋子",
  "鞋履",
  "运动鞋",
  "休闲鞋",
  "乐福鞋",
  "单鞋",
  "平底鞋",
  "高跟鞋",
  "短靴",
  "长靴",
  "靴子",
  "凉鞋",
  "拖鞋",
  "配饰",
  "包袋",
  "包包",
  "手袋",
  "手提包",
  "单肩包",
  "斜挎包",
  "斜跨包",
  "托特包",
  "水桶包",
  "通勤包",
  "背包",
  "双肩包",
  "手拿包",
  "钱包",
  "卡包",
  "腰包",
  "链条包",
  "shoe",
  "sneaker",
  "loafer",
  "boot",
  "sandal",
  "flat",
  "heel",
  "bag",
  "handbag",
  "tote",
  "crossbody",
  "shoulder bag",
  "backpack",
  "clutch",
  "purse",
  "wallet"
];

function classifyGarmentCategory(rawCategory, hintText) {
  const raw = String(rawCategory || "").trim();
  const hint = String(hintText || "").trim();
  const combinedLower = `${raw} ${hint}`.toLowerCase();

  if (ONE_PIECE_DRESS_KEYWORDS.some((kw) => combinedLower.includes(kw.toLowerCase()))) {
    return "dresses";
  }
  if (STANDALONE_SKIRT_KEYWORDS.some((kw) => combinedLower.includes(kw.toLowerCase()))) {
    return "bottoms";
  }
  if (SHOE_BAG_KEYWORDS.some((kw) => combinedLower.includes(kw.toLowerCase()))) {
    return "shoes";
  }
  if (AI_CATEGORY_MAP[raw]) {
    return AI_CATEGORY_MAP[raw];
  }
  if (CATEGORY_KIND_MAP[raw.toLowerCase()]) {
    return raw.toLowerCase();
  }
  return "tops";
}

module.exports = {
  CATEGORY_KIND_MAP,
  AI_CATEGORY_MAP,
  ONE_PIECE_DRESS_KEYWORDS,
  STANDALONE_SKIRT_KEYWORDS,
  SHOE_BAG_KEYWORDS,
  classifyGarmentCategory
};
