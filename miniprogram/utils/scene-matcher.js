// Pure 4-scene outfit matcher & offline fallback composer (commute / casual / refined / sport).
"use strict";

const SCENE_KEYWORDS = {
  commute: ["通勤", "衬衫", "西装", "风衣", "直筒", "针织", "乐福"],
  casual: ["休闲", "卫衣", "T恤", "牛仔", "帆布", "宽松", "棉"],
  refined: ["精致", "约会", "连衣裙", "半裙", "丝绒", "真丝", "法式", "高跟"],
  sport: ["运动", "速干", "瑜伽", "卫裤", "跑鞋", "冲锋衣", "防晒"]
};

function normalizeScene(scene) {
  const raw = String(scene || "").trim().toLowerCase();
  if (raw === "通勤" || raw === "commute") return "commute";
  if (raw === "轻松" || raw === "休闲" || raw === "casual") return "casual";
  if (raw === "精致" || raw === "约会" || raw === "refined" || raw === "date") return "refined";
  if (raw === "运动" || raw === "sport") return "sport";
  return "commute";
}

function scoreItemForScene(item, scene) {
  if (!item) return 0;
  const key = normalizeScene(scene);
  const words = SCENE_KEYWORDS[key] || [];
  const text = [
    item.name,
    item.title,
    item.subCategory,
    item.material,
    Array.isArray(item.styles) ? item.styles.join(" ") : item.style,
    Array.isArray(item.occasions) ? item.occasions.join(" ") : ""
  ]
    .filter(Boolean)
    .join(" ");

  let score = 40;
  words.forEach((word) => {
    if (text.includes(word)) score += 18;
  });
  return Math.min(100, score);
}

function composeFallbackOutfit(items, scene) {
  const active = (Array.isArray(items) ? items : []).filter(
    (it) => it && it.status !== "sold" && it.status !== "archived"
  );
  const ranked = active
    .map((item) => ({ item, score: scoreItemForScene(item, scene) }))
    .sort((a, b) => b.score - a.score);

  const pickByCategory = (cats) => {
    const found = ranked.find((entry) => cats.includes(String(entry.item.category || "").toLowerCase()));
    return found ? found.item : null;
  };

  const dress = pickByCategory(["dress", "裙装", "连衣裙"]);
  const top = pickByCategory(["top", "上衣"]);
  const bottom = pickByCategory(["bottom", "下装"]);
  const outer = pickByCategory(["outer", "外套"]);
  const shoes = pickByCategory(["shoes", "鞋子"]);

  const selected = [];
  if (top && bottom) {
    selected.push(top, bottom);
  } else if (dress) {
    selected.push(dress);
  } else if (ranked[0]) {
    selected.push(ranked[0].item);
  }
  if (outer && selected.every((s) => s.id !== outer.id)) selected.push(outer);
  if (shoes && selected.every((s) => s.id !== shoes.id)) selected.push(shoes);

  return {
    scene: normalizeScene(scene),
    items: selected,
    complete: Boolean((top && bottom) || dress)
  };
}

module.exports = {
  SCENE_KEYWORDS,
  normalizeScene,
  scoreItemForScene,
  composeFallbackOutfit
};
