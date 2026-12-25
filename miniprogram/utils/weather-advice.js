// Pure weather & thermal-sensitivity outfit advisor (zero wx dependency).
"use strict";

const SENSITIVITY_OFFSETS = {
  偏怕冷: -3,
  cold: -3,
  正常: 0,
  normal: 0,
  偏怕热: 3,
  warm: 3
};

function parseTempNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const match = String(value || "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function resolveEffectiveTemp(weather, sensitivity) {
  const low = parseTempNumber(weather && weather.lowest);
  const high = parseTempNumber(weather && weather.highest);
  const real = parseTempNumber(weather && weather.real);
  let base = real;
  if (base === null && low !== null && high !== null) {
    base = (low + high) / 2;
  } else if (base === null) {
    base = high !== null ? high : low;
  }
  if (base === null) return null;

  const key = String(sensitivity || "正常").trim();
  const offset = Object.prototype.hasOwnProperty.call(SENSITIVITY_OFFSETS, key)
    ? SENSITIVITY_OFFSETS[key]
    : 0;
  return Number((base + offset).toFixed(1));
}

function classifyTempBand(tempC) {
  if (tempC === null || !Number.isFinite(tempC)) return "mild";
  if (tempC < 8) return "freezing";
  if (tempC < 15) return "chilly";
  if (tempC < 22) return "mild";
  if (tempC < 28) return "warm";
  return "hot";
}

function buildLayerAdvice(weather, sensitivity) {
  const effectiveTemp = resolveEffectiveTemp(weather, sensitivity);
  const band = classifyTempBand(effectiveTemp);
  const desc = String((weather && weather.weather) || "");
  const isRainy = /雨|阵雨|雷/.test(desc);
  const isWindy = /风|大风/.test(desc);

  const tipsByBand = {
    freezing: "气温偏低，建议保暖内搭 + 针织/卫衣 + 厚羽绒或羊毛大衣。",
    chilly: "体感偏凉，推荐长袖打底叠穿风衣、西装或中厚针织开衫。",
    mild: "温度舒适，单层衬衫/薄针织搭配长裤或半裙即可，早晚可备薄外套。",
    warm: "气候偏暖，优先选择透气棉麻短袖、轻薄衬衫与宽松下装。",
    hot: "高温炎热，建议轻薄无袖/短袖与浅色透气面料，注意防晒。"
  };

  const extras = [];
  if (isRainy) extras.push("有降雨，建议携带雨具并避免易吸水绒面鞋裤。");
  if (isWindy) extras.push("风力较明显，外层建议选防风面料。");

  return {
    effectiveTemp,
    band,
    isRainy,
    isWindy,
    summary: [tipsByBand[band]].concat(extras).join(" ")
  };
}

function scoreItemForWeather(item, effectiveTemp) {
  if (!item || effectiveTemp === null || !Number.isFinite(effectiveTemp)) return 50;
  const minT = parseTempNumber(item.tempMin);
  const maxT = parseTempNumber(item.tempMax);
  if (minT === null || maxT === null) return 50;
  if (effectiveTemp >= minT && effectiveTemp <= maxT) {
    const center = (minT + maxT) / 2;
    const distance = Math.abs(effectiveTemp - center);
    return Math.max(70, Math.round(100 - distance * 2));
  }
  const gap = effectiveTemp < minT ? minT - effectiveTemp : effectiveTemp - maxT;
  return Math.max(0, Math.round(60 - gap * 6));
}

module.exports = {
  SENSITIVITY_OFFSETS,
  parseTempNumber,
  resolveEffectiveTemp,
  classifyTempBand,
  buildLayerAdvice,
  scoreItemForWeather
};
