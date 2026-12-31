"use strict";

const VIBE_PROFILES = [
  { key: "commute", label: "利落通勤", pattern: /(西装|衬衫|烟管|乐福|风衣|大衣|通勤|极简|直筒|黑|白|藏蓝)/i },
  { key: "casual", label: "周末松弛", pattern: /(卫衣|牛仔|阔腿|T恤|板鞋|运动|帆布|工装|休闲|卡其|米)/i },
  { key: "date", label: "质感约会", pattern: /(针织|开衫|半身裙|真丝|羊绒|玛丽珍|短靴|法式|米白|酒红|驼)/i }
];

function resolveCategory(item) {
  const cat = String((item && item.category) || "").toLowerCase();
  if (["top", "bottom", "outer", "shoes", "dress", "accessory"].includes(cat)) return cat;
  const txt = `${(item && item.title) || ""} ${(item && item.subCategory) || ""}`;
  if (/(连衣裙)/.test(txt)) return "dress";
  if (/(裤|裙)/.test(txt)) return "bottom";
  if (/(外套|大衣|风衣|夹克|西装|羽绒|开衫)/.test(txt)) return "outer";
  if (/(鞋|靴)/.test(txt)) return "shoes";
  return "top";
}

function itemText(item) {
  return [
    item && item.title,
    item && item.subCategory,
    item && item.color,
    item && item.material,
    Array.isArray(item && item.styleTags) ? item.styleTags.join(" ") : ""
  ]
    .filter(Boolean)
    .join(" ");
}

function pickPartner(candidates, vibe, usedIds) {
  if (!candidates.length) return null;
  const scored = candidates.map((item) => {
    const id = String(item.id || "");
    let score = 50;
    if (vibe.pattern.test(itemText(item))) score += 30;
    if (!usedIds.has(id)) score += 20;
    return { item, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].item;
}

function selectDefaultAnchor(wardrobeItems) {
  const pool = (Array.isArray(wardrobeItems) ? wardrobeItems : []).filter(
    (x) => x && !x.sold && x.laundryStatus !== "washing" && ["top", "bottom", "outer"].includes(resolveCategory(x))
  );
  if (!pool.length) return null;
  // Prefer an under-worn anchor item so remixing actively boosts wardrobe utilization
  return pool
    .slice()
    .sort((a, b) => Number(a.wearCount || 0) - Number(b.wearCount || 0))[0];
}

function buildOnePieceThreeWays(anchorItem, wardrobeItems) {
  const list = Array.isArray(wardrobeItems) ? wardrobeItems.filter(Boolean) : [];
  const anchor = anchorItem || selectDefaultAnchor(list);
  if (!anchor) {
    return {
      anchorId: "",
      anchorTitle: "",
      lookCount: 0,
      looks: [],
      summaryText: ""
    };
  }

  const anchorId = String(anchor.id || "");
  const anchorCat = resolveCategory(anchor);
  const available = list.filter(
    (item) =>
      item &&
      !item.sold &&
      item.laundryStatus !== "washing" &&
      String(item.id || "") !== anchorId
  );

  const tops = available.filter((x) => resolveCategory(x) === "top");
  const bottoms = available.filter((x) => resolveCategory(x) === "bottom");
  const outers = available.filter((x) => resolveCategory(x) === "outer");
  const shoes = available.filter((x) => resolveCategory(x) === "shoes");

  const usedPartnerIds = new Set();
  const seenSignatures = new Set();
  const looks = [];

  for (let i = 0; i < VIBE_PROFILES.length; i += 1) {
    const vibe = VIBE_PROFILES[i];
    const pieces = [anchor];
    let primaryPartner = null;

    if (anchorCat === "top") {
      primaryPartner = pickPartner(bottoms, vibe, usedPartnerIds);
      if (primaryPartner) pieces.push(primaryPartner);
      const outer = pickPartner(outers, vibe, usedPartnerIds);
      if (outer && i !== 1) pieces.push(outer);
    } else if (anchorCat === "bottom") {
      primaryPartner = pickPartner(tops, vibe, usedPartnerIds);
      if (primaryPartner) pieces.push(primaryPartner);
      const outer = pickPartner(outers, vibe, usedPartnerIds);
      if (outer && i === 0) pieces.push(outer);
    } else {
      const top = pickPartner(tops, vibe, usedPartnerIds);
      const bottom = pickPartner(bottoms, vibe, usedPartnerIds);
      primaryPartner = top || bottom;
      if (top) pieces.push(top);
      if (bottom) pieces.push(bottom);
    }

    const shoe = pickPartner(shoes, vibe, usedPartnerIds);
    if (shoe) pieces.push(shoe);

    if (pieces.length < 2) continue;

    const sig = pieces.map((p) => String(p.id || p.title || "")).sort().join("|");
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);

    for (let k = 1; k < pieces.length; k += 1) {
      if (pieces[k].id) usedPartnerIds.add(String(pieces[k].id));
    }

    const partnerTitles = pieces
      .slice(1)
      .map((p) => String(p.title || p.subCategory || "单品"));

    looks.push({
      vibeKey: vibe.key,
      vibeLabel: vibe.label,
      itemIds: pieces.map((p) => String(p.id || "")).filter(Boolean),
      description: `${vibe.label}：搭 ${partnerTitles.join(" + ")}`
    });
  }

  const anchorTitle = String(anchor.title || anchor.subCategory || "核心单品");
  const summaryText = looks.length
    ? `「${anchorTitle}」一衣多穿：已解锁 ${looks.length} 套不同风格搭法`
    : "";

  return {
    anchorId,
    anchorTitle,
    lookCount: looks.length,
    looks,
    summaryText
  };
}

module.exports = {
  buildOnePieceThreeWays
};
