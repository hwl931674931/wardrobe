"use strict";

const WEIGHT_RULES = [
  { pattern: /(大衣|风衣|毛呢|皮衣|coat|trench|leather)/i, grams: 1100 },
  { pattern: /(短靴|马丁靴|长靴|切尔西|靴|boot)/i, grams: 1050 },
  { pattern: /(羽绒|棉服|冲锋衣|down|puffer)/i, grams: 780 },
  { pattern: /(运动鞋|老爹鞋|跑鞋|板鞋|sneaker)/i, grams: 720 },
  { pattern: /(牛仔裤|工装裤|denim|jeans)/i, grams: 620 },
  { pattern: /(西装|夹克|开衫|卫衣|毛衣|hoodie|sweater|blazer)/i, grams: 500 },
  { pattern: /(乐福|皮鞋|牛津|玛丽珍|单鞋|鞋|shoe)/i, grams: 560 },
  { pattern: /(托特包|双肩包|背包|手提包|包|bag)/i, grams: 520 },
  { pattern: /(裤|半身裙|长裙|pants|trousers|skirt)/i, grams: 380 },
  { pattern: /(连衣裙|dress)/i, grams: 360 },
  { pattern: /(衬衫|针织|打底|shirt|blouse|knit)/i, grams: 240 },
  { pattern: /(T恤|背心|吊带|tee|t-shirt)/i, grams: 190 }
];

function estimateItemGrams(item) {
  if (!item || typeof item !== "object") return 0;
  const explicit = Number(item.weightGrams || item.weightG || 0);
  if (Number.isFinite(explicit) && explicit > 0) return Math.round(explicit);

  const text = [item.title, item.subCategory, item.material, item.category]
    .filter(Boolean)
    .join(" ");
  for (let i = 0; i < WEIGHT_RULES.length; i += 1) {
    if (WEIGHT_RULES[i].pattern.test(text)) {
      return WEIGHT_RULES[i].grams;
    }
  }
  const cat = String(item.category || "").toLowerCase();
  if (cat === "outer") return 720;
  if (cat === "shoes") return 650;
  if (cat === "bottom") return 420;
  if (cat === "dress") return 360;
  if (cat === "accessory" || cat === "bag") return 320;
  return 260;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function estimateLuggageWeight(items, options) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  const opts = options && typeof options === "object" ? options : {};
  const bagTareKg = Number.isFinite(Number(opts.bagTareKg)) ? Math.max(0, Number(opts.bagTareKg)) : 2.8;
  const limitKg = Number.isFinite(Number(opts.limitKg)) ? Math.max(1, Number(opts.limitKg)) : 10;

  if (!list.length) {
    return {
      itemCount: 0,
      clothesKg: 0,
      bagTareKg,
      totalKg: round1(bagTareKg),
      limitKg,
      remainingKg: round1(Math.max(0, limitKg - bagTareKg)),
      overweight: false,
      utilizationPct: Math.round((bagTareKg / limitKg) * 100),
      heaviestItems: [],
      summaryText: ""
    };
  }

  const scored = list.map((item) => {
    const grams = estimateItemGrams(item);
    return {
      id: String(item.id || ""),
      title: String(item.title || item.subCategory || "单品"),
      grams
    };
  });

  const clothesGrams = scored.reduce((sum, x) => sum + x.grams, 0);
  const clothesKg = round1(clothesGrams / 1000);
  const totalKg = round1(clothesKg + bagTareKg);
  const remainingKg = round1(limitKg - totalKg);
  const overweight = totalKg > limitKg;
  const utilizationPct = Math.min(200, Math.round((totalKg / limitKg) * 100));
  const heaviestItems = scored
    .slice()
    .sort((a, b) => b.grams - a.grams)
    .slice(0, 3);

  const summaryText = overweight
    ? `预估总重 ${totalKg}kg（含箱 ${bagTareKg}kg），超出 ${limitKg}kg 登机限额 ${round1(totalKg - limitKg)}kg，建议精简「${heaviestItems[0].title}」`
    : `预估总重 ${totalKg}kg（衣物 ${clothesKg}kg + 箱体 ${bagTareKg}kg），距 ${limitKg}kg 登机限额还余 ${remainingKg}kg`;

  return {
    itemCount: list.length,
    clothesKg,
    bagTareKg,
    totalKg,
    limitKg,
    remainingKg,
    overweight,
    utilizationPct,
    heaviestItems,
    summaryText
  };
}

module.exports = {
  estimateItemGrams,
  estimateLuggageWeight
};
