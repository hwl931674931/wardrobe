"use strict";

const STYLE_AXES = [
  {
    key: "minimal",
    label: "极简通勤",
    pattern: /(极简|通勤|西装|衬衫|风衣|大衣|乐福|烟管|直筒|黑白|纯色|羊绒|minimal|classic|clean)/i
  },
  {
    key: "smart_casual",
    label: "松弛知识分子",
    pattern: /(针织|开衫|牛津|卡其|米白|驼色|亚麻|棉麻|马甲|学院|老钱|智性|smart|preppy)/i
  },
  {
    key: "street",
    label: "街头潮流",
    pattern: /(卫衣|工装|廓形|oversize|老爹|板鞋|牛仔|棒球|涂鸦|潮|street|hiphop)/i
  },
  {
    key: "vintage",
    label: "复古文艺",
    pattern: /(复古|灯芯绒|格纹|碎花|玛丽珍|丝绒|酒红|波点|法式|油画|vintage|retro)/i
  },
  {
    key: "outdoor",
    label: "户外机能",
    pattern: /(冲锋衣|机能|防风|速干|登山|羽绒|马丁|尼龙|摇粒绒|军绿|gorp|outdoor|sport)/i
  }
];

function collectItemText(item) {
  if (!item || typeof item !== "object") return "";
  return [
    item.title,
    item.subCategory,
    item.color,
    item.material,
    item.style,
    Array.isArray(item.styleTags) ? item.styleTags.join(" ") : "",
    Array.isArray(item.scenes) ? item.scenes.join(" ") : ""
  ]
    .filter(Boolean)
    .join(" ");
}

function analyzeStyleDna(wardrobeItems, outfitRecords) {
  const items = Array.isArray(wardrobeItems) ? wardrobeItems.filter((x) => x && !x.sold) : [];
  const records = Array.isArray(outfitRecords) ? outfitRecords.filter(Boolean) : [];

  if (!items.length) {
    return {
      ready: false,
      primaryArchetype: "",
      secondaryArchetype: "",
      dnaLabel: "",
      axes: [],
      summaryText: ""
    };
  }

  const wornBoostById = {};
  for (let i = 0; i < records.length; i += 1) {
    const ids = Array.isArray(records[i].itemIds)
      ? records[i].itemIds
      : (Array.isArray(records[i].items) ? records[i].items.map((x) => (x && x.id) || "") : []);
    for (let j = 0; j < ids.length; j += 1) {
      const id = String(ids[j] || "").trim();
      if (id) wornBoostById[id] = (wornBoostById[id] || 0) + 1;
    }
  }

  const rawScores = {};
  for (let i = 0; i < STYLE_AXES.length; i += 1) {
    rawScores[STYLE_AXES[i].key] = 0;
  }

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const txt = collectItemText(item);
    const weight = 1 + Math.min(3, (wornBoostById[String(item.id || "")] || 0) * 0.5);
    for (let k = 0; k < STYLE_AXES.length; k += 1) {
      if (STYLE_AXES[k].pattern.test(txt)) {
        rawScores[STYLE_AXES[k].key] += weight;
      }
    }
  }

  const maxRaw = Math.max(0, ...Object.values(rawScores));
  if (maxRaw <= 0) {
    return {
      ready: true,
      primaryArchetype: "日常百搭",
      secondaryArchetype: "",
      dnaLabel: "日常百搭派",
      axes: STYLE_AXES.map((a) => ({ key: a.key, label: a.label, score: 20 })),
      summaryText: "你的衣橱以日常基础单品为主，风格包容度高，易于向任意方向延展"
    };
  }

  const axes = STYLE_AXES.map((axis) => ({
    key: axis.key,
    label: axis.label,
    score: Math.round((rawScores[axis.key] / maxRaw) * 100)
  })).sort((a, b) => b.score - a.score);

  const primary = axes[0];
  const secondary = axes[1] && axes[1].score >= 35 ? axes[1] : null;
  const dnaLabel = secondary ? `${primary.label} × ${secondary.label}` : `${primary.label}主理人`;
  const summaryText = secondary
    ? `风格 DNA 以「${primary.label}」为基底，融合「${secondary.label}」气质（占比 ${primary.score}% / ${secondary.score}%）`
    : `风格 DNA 高度聚焦「${primary.label}」，辨识度清晰稳定`;

  return {
    ready: true,
    primaryArchetype: primary.label,
    secondaryArchetype: secondary ? secondary.label : "",
    dnaLabel,
    axes,
    summaryText
  };
}

module.exports = {
  analyzeStyleDna
};
