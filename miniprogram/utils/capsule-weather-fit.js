"use strict";

const THERMAL_ZONES = [
  { key: "hot", label: "炎热 (≥26℃)", seasons: ["夏", "summer"], pattern: /(短袖|T恤|背心|吊带|短裤|短裙|亚麻|雪纺|凉鞋)/i },
  { key: "mild", label: "温和 (18~25℃)", seasons: ["春", "秋", "spring", "autumn"], pattern: /(衬衫|长袖|薄针织|卫衣|牛仔裤|西装裤|半身裙|乐福)/i },
  { key: "cool", label: "微凉 (10~17℃)", seasons: ["秋", "春", "autumn", "spring"], pattern: /(风衣|西装外套|开衫|夹克|毛衣|皮衣|针织衫|短靴)/i },
  { key: "cold", label: "寒冷 (≤9℃)", seasons: ["冬", "winter"], pattern: /(羽绒|大衣|棉服|羊绒|毛呢|加绒|羊羔绒|冲锋衣|雪地靴)/i }
];

function itemMatchesZone(item, zone) {
  const seasonRaw = Array.isArray(item.seasons)
    ? item.seasons.join(" ")
    : String(item.season || "");
  if (seasonRaw && zone.seasons.some((s) => seasonRaw.toLowerCase().includes(s))) {
    return true;
  }
  const text = [item.title, item.subCategory, item.material, item.category]
    .filter(Boolean)
    .join(" ");
  return zone.pattern.test(text);
}

function getTargetZoneForMonth(month) {
  const m = Number(month);
  if (m >= 6 && m <= 8) return "hot";
  if (m === 12 || m === 1 || m === 2) return "cold";
  if (m === 3 || m === 11) return "cool";
  return "mild";
}

function auditSeasonalReadiness(wardrobeItems, currentMonth) {
  const items = (Array.isArray(wardrobeItems) ? wardrobeItems : []).filter(
    (x) => x && !x.sold
  );
  if (!items.length) {
    return {
      readinessScore: 0,
      targetZone: getTargetZoneForMonth(currentMonth || (new Date().getMonth() + 1)),
      zones: [],
      gaps: [],
      summaryText: ""
    };
  }

  const month = Number(currentMonth) >= 1 && Number(currentMonth) <= 12
    ? Math.floor(Number(currentMonth))
    : (new Date().getMonth() + 1);
  const targetZone = getTargetZoneForMonth(month);

  const zones = THERMAL_ZONES.map((z) => {
    const count = items.filter((item) => itemMatchesZone(item, z)).length;
    const targetMin = z.key === targetZone ? 4 : 2;
    const ratio = Math.min(1, count / targetMin);
    return {
      key: z.key,
      label: z.label,
      count,
      targetMin,
      sufficient: count >= targetMin,
      score: Math.round(ratio * 100)
    };
  });

  const weighted = zones.reduce((acc, z) => {
    const w = z.key === targetZone ? 2 : 1;
    return { sum: acc.sum + z.score * w, weight: acc.weight + w };
  }, { sum: 0, weight: 0 });
  const readinessScore = Math.round(weighted.sum / weighted.weight);

  const gaps = zones
    .filter((z) => !z.sufficient)
    .map((z) => `${z.label}偏少（仅 ${z.count} 件，建议至少 ${z.targetMin} 件）`);

  const summaryText = gaps.length
    ? `四季气候覆盖度 ${readinessScore} 分：${gaps[0]}`
    : `四季气候覆盖度 ${readinessScore} 分：四大温区单品均衡完备，换季无忧`;

  return {
    readinessScore,
    targetZone,
    zones,
    gaps,
    summaryText
  };
}

module.exports = {
  auditSeasonalReadiness
};
