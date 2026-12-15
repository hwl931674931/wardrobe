const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const REQUIRED_SCENES = ["通勤", "轻松", "精致", "运动"];
const MAX_CLOTHES = 24;
const MAX_DESCRIPTION_LENGTH = 120;
// 中文备注：Prompt 实际用英文，中文仅作为代码注释说明。
function buildSystemPrompt(gender) {
  const persona =
    gender === "男性"
      ? "You are a professional men's outfit stylist and wardrobe reuse assistant."
      : "You are a professional women's outfit stylist and wardrobe reuse assistant.";
  return [
    persona,
    "Use only the provided wardrobe items.",
    "Return strict JSON only.",
    "Do not output Markdown.",
    "Do not output explanations.",
    "Write title, combination, reason, and tip in Simplified Chinese.",
    "The only valid scene labels are 通勤, 轻松, 精致, 运动.",
    "The items field must contain only provided wardrobe item ids."
  ].join(" ");
}

function serializeError(error) {
  if (!error) {
    return {
      message: "",
      errMsg: "",
      errCode: "",
      stack: ""
    };
  }

  return {
    message: error.message || "",
    errMsg: error.errMsg || "",
    errCode: error.errCode || error.code || "",
    stack: error.stack || ""
  };
}

function getOptionalModel() {
  return String(process.env.WARDROBE_MODEL || "").trim();
}

function extractJsonObject(text) {
  const rawText = String(text || "").trim();
  const fenceMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const normalized = fenceMatch ? fenceMatch[1].trim() : rawText;
  const start = normalized.indexOf("{");
  const end = normalized.lastIndexOf("}");

  if (start < 0 || end < start) {
    throw new Error("AI_MATCH_OUTFIT_NO_JSON_OBJECT");
  }

  return JSON.parse(normalized.slice(start, end + 1));
}

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function truncateText(value, maxLength = MAX_DESCRIPTION_LENGTH) {
  const text = normalizeText(value);
  if (!text || text.length <= maxLength) {
    return text;
  }

  return `${text.slice(0, maxLength)}...`;
}

function toNumber(value) {
  const matched = String(value || "").match(/-?\d+(\.\d+)?/);
  return matched ? Number(matched[0]) : 0;
}

function normalizeGender(value) {
  return String(value || "").trim().toLowerCase() === "male" ? "男性" : "女性";
}

function normalizeStringList(value, limit = 4) {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeText(item)).filter(Boolean).slice(0, limit);
  }

  const text = normalizeText(value);
  if (!text) {
    return [];
  }

  return text
    .split(/[,，、/]/)
    .map((item) => normalizeText(item))
    .filter(Boolean)
    .slice(0, limit);
}

function normalizeCloth(item = {}, index = 0) {
  const id = normalizeText(item.id) || `cloth-${index + 1}`;
  const title =
    normalizeText(item.title) ||
    normalizeText(item.sub_category) ||
    normalizeText(item.subCategory) ||
    normalizeText(item.category) ||
    `单品${index + 1}`;
  const description = truncateText(item.description || title);
  const temperature = normalizeStringList(item.temperature, 3);

  return {
    id,
    title,
    description,
    temperature,
    category: normalizeText(item.category),
    subCategory: normalizeText(item.sub_category || item.subCategory),
    color: normalizeStringList(item.color, 3),
    season: normalizeStringList(item.season, 4),
    style: normalizeStringList(item.style, 4),
    material: normalizeText(item.material),
    thickness: normalizeText(item.thickness),
    version: normalizeText(item.version),
    kind: normalizeText(item.kind),
    isIdle: Boolean(item.isIdle),
    isSold: Boolean(item.isSold || item.transferStatus === "sold"),
    wearCount: Math.max(0, parseInt(item.wearCount, 10) || 0)
  };
}

function buildClothesIndex(clothes) {
  const byKey = {};

  clothes.forEach((item) => {
    [
      item.id,
      item.title,
      item.subCategory,
      item.description,
      `${item.id}:${item.title}`
    ]
      .map((value) => normalizeText(value).toLowerCase())
      .filter(Boolean)
      .forEach((key) => {
        if (!byKey[key]) {
          byKey[key] = item;
        }
      });
  });

  return byKey;
}

function resolveClothItem(rawItem, clothesIndex) {
  const query =
    typeof rawItem === "object" && rawItem
      ? normalizeText(rawItem.id || rawItem.title || rawItem.name || rawItem.description)
      : normalizeText(rawItem);
  if (!query) {
    return null;
  }

  const direct = clothesIndex[query.toLowerCase()];
  if (direct) {
    return direct;
  }

  const normalizedQuery = query.toLowerCase();
  const matchedKey = Object.keys(clothesIndex).find(
    (key) => key.indexOf(normalizedQuery) >= 0 || normalizedQuery.indexOf(key) >= 0
  );

  return matchedKey ? clothesIndex[matchedKey] : null;
}

function shuffleItems(items) {
  const nextItems = Array.isArray(items) ? items.slice() : [];
  for (let index = nextItems.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const current = nextItems[index];
    nextItems[index] = nextItems[swapIndex];
    nextItems[swapIndex] = current;
  }
  return nextItems;
}

function parseTemperatureRanges(temperatureList) {
  return (Array.isArray(temperatureList) ? temperatureList : [])
    .map((entry) => {
      const text = String(entry || "");
      const rangeMatch = text.match(/(-?\d+)\s*[~～\-至到]\s*(-?\d+)/);
      if (rangeMatch) {
        const low = Number(rangeMatch[1]);
        const high = Number(rangeMatch[2]);
        return { min: Math.min(low, high), max: Math.max(low, high) };
      }
      const singleMatch = text.match(/(-?\d+)/);
      if (singleMatch) {
        const val = Number(singleMatch[1]);
        if (/以上|>=|>/.test(text)) return { min: val, max: 50 };
        if (/以下|<=|</.test(text)) return { min: -30, max: val };
        return { min: val - 5, max: val + 5 };
      }
      return null;
    })
    .filter(Boolean);
}

function getPreferredSeasonsByTemp(temp) {
  if (!Number.isFinite(temp)) {
    return [];
  }
  if (temp <= 10) return ["冬", "秋"];
  if (temp <= 18) return ["春", "秋"];
  if (temp <= 25) return ["春", "秋", "夏"];
  return ["夏"];
}

function scoreClothRelevance(item, input = {}) {
  let score = 0;
  const temp = Number.isFinite(Number(input.temp)) ? Number(input.temp) : null;
  const ranges = parseTemperatureRanges(item.temperature);

  if (temp !== null && ranges.length) {
    const inRange = ranges.some((range) => temp >= range.min && temp <= range.max);
    if (inRange) {
      score += 8;
    } else {
      const minGap = Math.min(
        ...ranges.map((range) => (temp < range.min ? range.min - temp : temp - range.max))
      );
      if (minGap <= 4) score += 3;
      else if (minGap >= 10) score -= 8;
      else score -= 3;
    }
  }

  if (temp !== null) {
    const preferredSeasons = getPreferredSeasonsByTemp(temp);
    if (item.season && item.season.length) {
      const seasonMatched = item.season.some((s) => preferredSeasons.some((p) => s.indexOf(p) >= 0));
      score += seasonMatched ? 5 : -5;
    }
    if (item.thickness) {
      if (temp >= 25 && item.thickness.indexOf("厚") >= 0) score -= 6;
      if (temp >= 25 && item.thickness.indexOf("薄") >= 0) score += 3;
      if (temp <= 10 && item.thickness.indexOf("厚") >= 0) score += 4;
      if (temp <= 10 && item.thickness.indexOf("薄") >= 0) score -= 4;
    }
  }

  const stylePref = normalizeText(input.stylePref);
  if (stylePref && Array.isArray(item.style) && item.style.length) {
    if (item.style.some((s) => stylePref.indexOf(s) >= 0 || s.indexOf(stylePref) >= 0)) {
      score += 3;
    }
  }

  if (item.isIdle) score -= 6;
  if (item.isSold) score -= 20;
  if (item.kind === "Outfit") score -= 25;

  // 轻微随机扰动，确保同温度下多次刷新仍有一定变化，同时保持相关性主导
  score += Math.random() * 1.5;
  return score;
}

function sampleClothes(items, limit = MAX_CLOTHES, input = {}) {
  const sourceItems = (Array.isArray(items) ? items : []).filter(
    (item) => item && !item.isSold && item.kind !== "Outfit"
  );
  const candidates = sourceItems.length ? sourceItems : (Array.isArray(items) ? items.slice() : []);
  if (candidates.length <= limit) {
    return candidates;
  }

  const scored = candidates
    .map((item) => ({ item, score: scoreClothRelevance(item, input) }))
    .sort((left, right) => right.score - left.score);

  const categoryBuckets = scored.reduce((result, entry) => {
    const categoryKey = normalizeText(entry.item && entry.item.category).toLowerCase() || "__uncategorized__";
    if (!result[categoryKey]) {
      result[categoryKey] = [];
    }
    result[categoryKey].push(entry);
    return result;
  }, {});

  // 先按品类各保底取相关性最高的前 2 件（保证上衣/下装/外套/鞋履齐全）
  const seededItems = [];
  const usedItemIds = {};
  const categoryKeys = Object.keys(categoryBuckets);
  for (let round = 0; round < 2 && seededItems.length < limit; round += 1) {
    categoryKeys.forEach((categoryKey) => {
      const entry = categoryBuckets[categoryKey][round];
      if (!entry || seededItems.length >= limit) return;
      const itemId = normalizeText(entry.item && entry.item.id);
      if (itemId && !usedItemIds[itemId]) {
        usedItemIds[itemId] = true;
        seededItems.push(entry.item);
      }
    });
  }

  if (seededItems.length >= limit) {
    return seededItems.slice(0, limit);
  }

  const remainingItems = scored
    .map((entry) => entry.item)
    .filter((item) => {
      const itemId = normalizeText(item && item.id);
      return itemId && !usedItemIds[itemId];
    });

  return seededItems.concat(remainingItems).slice(0, limit);
}

function buildCategoryCountMap(items) {
  return (Array.isArray(items) ? items : []).reduce((result, item) => {
    const categoryKey = normalizeText(item && item.category).toLowerCase() || "__uncategorized__";
    result[categoryKey] = (result[categoryKey] || 0) + 1;
    return result;
  }, {});
}

function fallbackItemsForScene(sceneLabel, clothes) {
  if (!clothes.length) {
    return [];
  }

  const preferredTitles =
    sceneLabel === "运动"
      ? ["运动", "跑鞋", "球鞋", "短裤"]
      : sceneLabel === "精致"
        ? ["裙", "衬衫", "西装", "单鞋", "高跟", "套装"]
        : sceneLabel === "轻松"
          ? ["针织", "卫衣", "牛仔", "球鞋", "开衫", "休闲"]
          : ["衬衫", "西裤", "半裙", "乐福鞋"];

  const matched = clothes.filter((item) =>
    preferredTitles.some((keyword) => item.title.indexOf(keyword) >= 0 || item.description.indexOf(keyword) >= 0)
  );

  return (matched.length ? matched : clothes).slice(0, 3);
}

function buildResolvedItem(item) {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    category: item.category,
    subCategory: item.subCategory,
    color: item.color,
    material: item.material
  };
}

function getResolvedItemTitles(items) {
  return (Array.isArray(items) ? items : [])
    .map((item) => normalizeText(item && (item.title || item.subCategory || item.id)))
    .filter(Boolean);
}

function buildDefaultReason(sceneLabel, input, items) {
  const combination = items.join(" + ") || "现有衣橱单品";
  return `这套${sceneLabel}搭配基于${combination}展开，结合${input.weather}、${input.temp}℃与${
    input.stylePref
  }偏好，优先选择适合${input.apparentTemperature || `${input.temp}℃`}体感的单品组合，整体更贴合${
    input.gender
  }用户的日常穿着比例，也方便直接从现有衣橱里复用。`;
}

function buildDefaultTip(sceneLabel) {
  if (sceneLabel === "运动") {
    return "优先保持透气和活动量，避免叠穿过厚。";
  }
  if (sceneLabel === "精致") {
    return "保留一处重点单品，配色和轮廓尽量利落。";
  }
  if (sceneLabel === "轻松") {
    return "优先选择舒适版型和柔和配色，避免行动受限。";
  }

  return "通勤场景优先利落与舒适并存，方便全天久穿。";
}

function normalizeItems(sourceItems, sceneLabel, clothes, clothesIndex) {
  const resolved = (Array.isArray(sourceItems) ? sourceItems : [])
    .map((item) => resolveClothItem(item, clothesIndex))
    .filter(Boolean);

  const deduped = [];
  const usedMap = {};
  resolved.forEach((item) => {
    if (!usedMap[item.id]) {
      usedMap[item.id] = true;
      deduped.push(item);
    }
  });

  if (deduped.length) {
    return deduped.slice(0, 4);
  }

  return fallbackItemsForScene(sceneLabel, clothes);
}

function normalizeMatch(source, sceneLabel, clothes, clothesIndex, input) {
  const resolvedItems = normalizeItems(source && source.items, sceneLabel, clothes, clothesIndex);
  const itemTitles = getResolvedItemTitles(resolvedItems);
  const items = resolvedItems.map((item) => item.id);
  const title = normalizeText((source && source.title) || sceneLabel) || sceneLabel;
  const reason = normalizeText(source && source.reason) || buildDefaultReason(sceneLabel, input, itemTitles);
  const tip = normalizeText(source && source.tip) || buildDefaultTip(sceneLabel);
  const combination =
    normalizeText(source && source.combination) ||
    itemTitles.map((item, index) => `${index === 0 ? "上衣" : index === 1 ? "下装" : index === 2 ? "鞋履" : "配饰"}：${item}`).join("；");

  return {
    scene: sceneLabel,
    title,
    items,
    resolvedItems: resolvedItems.map(buildResolvedItem),
    combination,
    reason,
    tip
  };
}

function pickSceneMatch(rawMatches, sceneLabel, index) {
  const sourceList = Array.isArray(rawMatches) ? rawMatches : [];
  const byScene = sourceList.find((item) => normalizeText(item && item.scene) === sceneLabel);
  return byScene || sourceList[index] || {};
}

function normalizeMatches(rawMatches, clothes, input) {
  const clothesIndex = buildClothesIndex(clothes);

  return {
    matches: REQUIRED_SCENES.map((sceneLabel, index) =>
      normalizeMatch(pickSceneMatch(rawMatches, sceneLabel, index), sceneLabel, clothes, clothesIndex, input)
    )
  };
}

function buildPrompt(input, clothes) {
  const clothesLines = clothes
    .slice(0, MAX_CLOTHES)
    .map((item, index) => {
      const style = item.style.length ? item.style.join(" / ") : "未标注";
      const season = item.season.length ? item.season.join(" / ") : "未标注";
      const thickness = item.thickness || "未标注";
      const category = item.category || "未标注";
      return [
        `${index + 1}.`,
        `id=${item.id};`,
        `title=${item.title};`,
        `category=${category};`,
        `style=${style};`,
        `season=${season};`,
        `thickness=${thickness};`,
        `description=${item.description}`
      ].join(" ");
    })
    .join("\n");

  return [
    "Generate 4 practical outfit plans using only the provided wardrobe items.",
    "The output order must be fixed as: 通勤, 轻松, 精致, 运动.",
    "Prioritize wearability, weather fit, and scene fit over creativity.",
    "",
    "[User Profile]",
    `Gender: ${input.gender}`,
    `Height: ${input.higher} cm`,
    `Weight: ${input.weight} kg`,
    `Style preference: ${input.stylePref}`,
    `Temperature sensitivity: ${input.tempSensitivity}`,
    "",
    "[Weather]",
    `Temperature: ${input.temp}`,
    `Weather: ${input.weather}`,
    `Feels like: ${input.apparentTemperature || input.temp}`,
    `Dressing index: ${input.dressingIndex || "舒适"}`,
    `Air quality: ${input.airQuality || "良好"}`,
    "",
    "[Primary Focus Scene]",
    input.scene,
    "",
    "[Wardrobe Items]",
    clothesLines,
    "",
    "[Rules]",
    "1. Use only provided wardrobe items. Never invent new items.",
    "2. Each scene must return exactly one outfit.",
    "3. Prefer a complete base look: top + bottom. A dress may stand alone. A skirt used as a bottom still requires a top.",
    "4. Keep materials, thickness, season, and style internally consistent within each outfit.",
    "5. Scene priorities:",
    "   - 通勤: clean, neat, durable, suitable for all-day wear.",
    "   - 轻松: comfortable, relaxed, easy to move in, suitable for casual daily plans.",
    "   - 精致: polished, refined, expressive but realistic, suitable for dinners, social moments, or elevated daily plans.",
    "   - 运动: light, breathable, easy to move in.",
    "6. The reason must explain weather fit, scene fit, style fit, and body proportion fit.",
    "7. reason must be written in Simplified Chinese, around 80 to 120 Chinese characters.",
    "8. tip must be a short Simplified Chinese reminder sentence.",
    "9. combination must be written in readable Chinese, such as 上衣/下装/鞋履/外套.",
    "10. items must contain only ids from the wardrobe list above.",
    "",
    "[Output JSON Only]",
    "{",
    '  "matches": [',
    '    {',
    '      "scene": "通勤",',
    '      "title": "通勤推荐标题",',
    '      "items": ["衣橱单品id1", "衣橱单品id2"],',
    '      "combination": "上衣：...；下装：...；鞋履：..." ,',
    '      "reason": "80~120字中文推荐理由",',
    '      "tip": "一句简短提醒"',
    "    }",
    "  ]",
    "}"
  ].join("\n");
}

async function requestOutfitMatches(input) {
  const model = getOptionalModel();
  const clothes = sampleClothes(input.clothes, MAX_CLOTHES, input);
  const prompt = buildPrompt(input, clothes);

  const gatewayResult = await cloud.callFunction({
    name: "aiGateway",
    data: {
      action: "chat",
      purpose: "outfit-match",
      ...(model ? { model } : {}),
      timeoutMs: 40000,
      temperature: 0.2,
      max_tokens: 1200,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: buildSystemPrompt(input.gender)
        },
        {
          role: "user",
          content: prompt
        }
      ]
    }
  });

  const payload = gatewayResult.result || {};
  if (payload.error) {
    throw new Error(payload.errorMessage || payload.error || "AI_MATCH_OUTFIT_GATEWAY_ERROR");
  }

  const content = String(payload.content || "").trim();
  if (!content) {
    throw new Error("AI_MATCH_OUTFIT_EMPTY_RESPONSE");
  }

  const parsed = extractJsonObject(content);
  return normalizeMatches(parsed.matches, clothes, input);
}

function normalizeInput(event) {
  const clothes = (Array.isArray(event.clothes) ? event.clothes : [])
    .map((item, index) => normalizeCloth(item, index))
    .filter((item) => item.title && item.description);
  const higher = toNumber(event.higher);
  const weight = toNumber(event.weight);
  const temp = toNumber(event.temp);
  const weather = normalizeText(event.weather) || "晴";
  const scene = normalizeText(event.scene) || "通勤";
  const stylePref = normalizeText(event.stylePref) || "简约休闲";
  const apparentTemperature = normalizeText(event.apparentTemperature) || `${temp || 0}`;
  const airQuality = normalizeText(event.airQuality) || "";
  const dressingIndex = normalizeText(event.dressingIndex) || "";
  const tempSensitivity = normalizeText(event.tempSensitivity) || "适中";
  const gender = normalizeGender(event.gender);

  if (!clothes.length) {
    throw new Error("AI_MATCH_OUTFIT_NO_CLOTHES");
  }

  if (!higher || !weight) {
    throw new Error("AI_MATCH_OUTFIT_INVALID_BODY_PROFILE");
  }

  return {
    clothes,
    higher,
    weight,
    temp,
    weather,
    apparentTemperature,
    airQuality,
    dressingIndex,
    tempSensitivity,
    scene,
    stylePref,
    gender
  };
}

exports.main = async (event = {}) => {
  try {
    const input = normalizeInput(event);
    return await requestOutfitMatches(input);
  } catch (error) {
    console.error("[aiMatchOutfit] failed", serializeError(error));
    return {
      error: error.message || "AI_MATCH_OUTFIT_FAILED",
      errorMessage: error.message || "",
      details: serializeError(error)
    };
  }
};
