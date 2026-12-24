// 单品「副标题」展示值的统一翻译层。
//
// 背景：`kind` 是**英文枚举**（Top / Bottom / Dress / Outer / Shoes / Transfer），
// 属于内部标识，不是可展示文案。历史缺陷是多个页面直接渲染
// `item.subCategory || item.kind`，一旦 subCategory 为空（例如 AI 识别失败、
// 或 transfer-sync 导入的条目 kind="Transfer"）就把英文露给用户。
//
// 设计约束：
//  1. 零依赖、纯函数 —— 不 require wx / app / cloud，可在 Node 里直接跑离线测试
//     （tools/localdebug/test-display-sub-category.js）。
//  2. ES2017 语法 —— 小程序「增强编译」对可选链、?? 的支持不可控，一律手写兼容写法。
//  3. 只读不改 —— 本模块绝不修改传入的 item，也不改写 subCategory / kind 本身，
//     那两个字段仍要供搜索、下游 payload 使用。
//
// ⚠️ 为什么用「白名单枚举」而不是「纯 ASCII 判定」：
//    实测全库 subCategory 全是中文（含 T恤 / Polo衫 这类中英混排），没有纯 ASCII 值，
//    理论上两者等价。但白名单更稳 —— 将来若出现 "T恤2" 之类纯 ASCII 的合法款式名，
//    ASCII 判定会误伤，而枚举白名单不会。

const KIND_ENUM_VALUES = ["Top", "Bottom", "Dress", "Outer", "Shoes", "Item", "Transfer"];

const CATEGORY_LABELS = {
  tops: "上装",
  bottoms: "下装",
  dresses: "连衣裙",
  outers: "外套",
  shoes: "鞋包"
};

/**
 * 判断一个值是否是 kind 的英文枚举（不可直接展示）。
 * @param {string} value
 * @returns {boolean}
 */
function isKindEnumValue(value) {
  return KIND_ENUM_VALUES.indexOf(String(value || "").trim()) >= 0;
}

/**
 * 取品类中文名。
 * @param {string} category
 * @returns {string}
 */
function getCategoryLabel(category) {
  return CATEGORY_LABELS[String(category || "").trim()] || "单品";
}

/**
 * 计算单品副标题的展示值。
 *
 * 取值优先级：subCategory（中文款式名）→ 品类中文 label。
 * subCategory 为空或本身就是 kind 枚举时，一律回落中文 label，
 * **绝不返回英文枚举**。
 *
 * @param {object} item 衣橱条目
 * @param {string} [fallbackCategory] item.category 缺失时的兜底品类
 * @returns {string} 可直接渲染的中文文案
 */
function resolveDisplaySubCategory(item, fallbackCategory) {
  const source = item && typeof item === "object" ? item : {};
  const subCategory = String(source.subCategory || "").trim();

  if (subCategory && !isKindEnumValue(subCategory)) {
    return subCategory;
  }

  // subCategory 为空 → 回落中文品类名；不要再去看 kind，它一定是英文枚举。
  return getCategoryLabel(source.category || fallbackCategory);
}

module.exports = {
  KIND_ENUM_VALUES,
  CATEGORY_LABELS,
  isKindEnumValue,
  getCategoryLabel,
  resolveDisplaySubCategory
};
