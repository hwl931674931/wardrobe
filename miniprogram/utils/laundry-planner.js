"use strict";

const DRY_CLEAN_RE = /(大衣|羽绒|皮衣|真皮|皮裙|麂皮|西装|毛呢|羊羔绒|leather|suede|down|blazer|coat)/i;
const DELICATE_RE = /(真丝|桑蚕丝|丝绸|缎面|羊绒|羊毛|蕾丝|雪纺|针织|毛衣|silk|cashmere|wool|lace)/i;
const LIGHT_COLOR_RE = /(白|米|杏|浅灰|浅黄|奶白|浅粉|象牙|ivory|white|cream)/i;
const DARK_COLOR_RE = /(黑|深蓝|藏蓝|牛仔|炭灰|深灰|酒红|墨绿|深棕|深咖|black|navy|denim|dark)/i;

function itemText(item) {
  return [item.title, item.subCategory, item.material, item.fabric, item.color, item.category]
    .filter(Boolean)
    .join(" ");
}

function needsWashing(item) {
  if (!item || typeof item !== "object" || item.sold) return false;
  if (item.laundryStatus === "washing" || item.laundryStatus === "dirty" || item.needsWash) {
    return true;
  }
  const wearsSinceWash = Number(item.wearsSinceWash || item.wearCountSinceWash || 0);
  const cat = String(item.category || "").toLowerCase();
  const cycle = cat === "outer" ? 6 : cat === "bottom" ? 4 : 2;
  return wearsSinceWash >= cycle;
}

function classifyWashGroup(item) {
  const txt = itemText(item);
  if (DRY_CLEAN_RE.test(txt)) {
    return { key: "dry_clean", label: "专业干洗/局部护理组", careTip: "不可水洗机搅，建议送洗或局部软刷清洁" };
  }
  if (DELICATE_RE.test(txt)) {
    return { key: "delicate_hand", label: "冷水轻柔手洗组", careTip: "中性柔顺洗涤剂冷水手洗，切勿甩干暴晒" };
  }
  if (DARK_COLOR_RE.test(txt)) {
    return { key: "dark_machine", label: "深色/牛仔机洗组", careTip: "反面套洗衣袋冷水机洗，防止深色掉色串染" };
  }
  if (LIGHT_COLOR_RE.test(txt)) {
    return { key: "light_machine", label: "浅色常规机洗组", careTip: "浅色单独一桶，保持亮白不发灰" };
  }
  return { key: "dark_machine", label: "深色/常规机洗组", careTip: "与纯白浅色分开，常温轻柔洗" };
}

function buildLaundryPlan(wardrobeItems) {
  const list = Array.isArray(wardrobeItems) ? wardrobeItems.filter(needsWashing) : [];
  if (!list.length) {
    return {
      totalNeedWash: 0,
      batchCount: 0,
      batches: [],
      hasDyeRisk: false,
      summaryText: "当前待洗篮清爽，暂无需要分批清洗的衣物",
      warningText: ""
    };
  }

  const map = {};
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    const group = classifyWashGroup(item);
    if (!map[group.key]) {
      map[group.key] = {
        key: group.key,
        label: group.label,
        careTip: group.careTip,
        count: 0,
        titles: []
      };
    }
    map[group.key].count += 1;
    if (map[group.key].titles.length < 4) {
      map[group.key].titles.push(String(item.title || item.subCategory || "衣物"));
    }
  }

  const order = ["light_machine", "dark_machine", "delicate_hand", "dry_clean"];
  const batches = order.filter((k) => map[k]).map((k) => map[k]);
  const hasDyeRisk = Boolean(map.light_machine && map.dark_machine);
  const warnings = [];
  if (hasDyeRisk) {
    warnings.push("含深浅两色待洗衣物，务必分桶清洗防串色");
  }
  if (map.delicate_hand && (map.light_machine || map.dark_machine)) {
    warnings.push("真丝/羊绒等娇贵面料已独立分组，勿混入机洗桶");
  }

  const summaryText = `共 ${list.length} 件待洗，建议拆为 ${batches.length} 批处理（${batches.map((b) => `${b.label} ${b.count}件`).join(" / ")}）`;

  return {
    totalNeedWash: list.length,
    batchCount: batches.length,
    batches,
    hasDyeRisk,
    summaryText,
    warningText: warnings.join("；")
  };
}

module.exports = {
  classifyWashGroup,
  buildLaundryPlan
};
