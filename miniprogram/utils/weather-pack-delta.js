"use strict";

const RAIN_RE = /(雨|雪|雷阵雨|阵雨|暴雨|小雨|rain|snow)/i;

function extractTemps(day) {
  if (!day || typeof day !== "object") return [];
  const nums = [];
  const directFields = [day.highTemp, day.lowTemp, day.tempMax, day.tempMin, day.temp];
  for (let i = 0; i < directFields.length; i += 1) {
    const n = Number(directFields[i]);
    if (Number.isFinite(n)) nums.push(n);
  }
  if (!nums.length) {
    const text = `${day.weatherText || ""} ${day.tempText || ""} ${day.weather || ""}`;
    const matches = text.match(/-?\d+/g);
    if (matches) {
      for (let i = 0; i < matches.length; i += 1) {
        const n = Number(matches[i]);
        if (Number.isFinite(n) && n >= -40 && n <= 55) nums.push(n);
      }
    }
  }
  return nums;
}

function analyzeTripWeatherDelta(dayCards) {
  const days = Array.isArray(dayCards) ? dayCards.filter(Boolean) : [];
  if (!days.length) {
    return {
      dayCount: 0,
      minTemp: null,
      maxTemp: null,
      spanC: 0,
      rainyDays: 0,
      hasSharpDrop: false,
      badges: [],
      summaryText: ""
    };
  }

  let minTemp = Infinity;
  let maxTemp = -Infinity;
  let rainyDays = 0;
  const dailyHighs = [];

  for (let i = 0; i < days.length; i += 1) {
    const day = days[i];
    const cond = `${day.weatherText || ""} ${day.weather || ""} ${day.condition || ""}`;
    if (RAIN_RE.test(cond)) rainyDays += 1;

    const temps = extractTemps(day);
    if (temps.length) {
      const dMin = Math.min(...temps);
      const dMax = Math.max(...temps);
      if (dMin < minTemp) minTemp = dMin;
      if (dMax > maxTemp) maxTemp = dMax;
      dailyHighs.push(dMax);
    }
  }

  if (!Number.isFinite(minTemp) || !Number.isFinite(maxTemp)) {
    const rainPart = rainyDays > 0 ? `含 ${rainyDays} 天降水，记得带折叠伞与防泼水鞋` : "";
    return {
      dayCount: days.length,
      minTemp: null,
      maxTemp: null,
      spanC: 0,
      rainyDays,
      hasSharpDrop: false,
      badges: rainyDays > 0 ? ["备雨具"] : [],
      summaryText: rainPart ? `行程天气差值：${rainPart}` : ""
    };
  }

  let maxDrop = 0;
  for (let i = 1; i < dailyHighs.length; i += 1) {
    const drop = dailyHighs[i - 1] - dailyHighs[i];
    if (drop > maxDrop) maxDrop = drop;
  }

  const spanC = Math.round(maxTemp - minTemp);
  const hasSharpDrop = maxDrop >= 6 || spanC >= 12;
  const badges = [];
  const tips = [];

  if (hasSharpDrop) {
    badges.push(`温差 ${spanC}℃`);
    tips.push(`全程温差达 ${spanC}℃（${Math.round(minTemp)}~${Math.round(maxTemp)}℃），建议分层洋葱打包`);
  } else {
    tips.push(`全程气温 ${Math.round(minTemp)}~${Math.round(maxTemp)}℃ 较平稳`);
  }

  if (rainyDays > 0) {
    badges.push(`${rainyDays} 天有雨`);
    tips.push(`含 ${rainyDays} 天降水，需备雨伞与防水鞋`);
  }

  if (minTemp <= 8) {
    badges.push("需保暖外套");
    tips.push("低温下探 8℃ 以下，务必带厚外套/羽绒内胆");
  }

  return {
    dayCount: days.length,
    minTemp: Math.round(minTemp),
    maxTemp: Math.round(maxTemp),
    spanC,
    rainyDays,
    hasSharpDrop,
    badges,
    summaryText: `行程气候提醒：${tips.join("；")}`
  };
}

module.exports = {
  analyzeTripWeatherDelta
};
