// Unified multi-factor outfit scoring engine combining weather, scene, season, and color harmony.
"use strict";

const { resolveEffectiveTemp, scoreItemForWeather } = require("./weather-advice");
const { scoreItemForScene, normalizeScene } = require("./scene-matcher");
const { scoreOutfitColorHarmony } = require("./color-harmony");
const { isItemSuitableForSeason } = require("./season-router");

function scoreCandidateItem(item, context) {
  const ctx = context || {};
  const effectiveTemp = resolveEffectiveTemp(ctx.weather, ctx.sensitivity);
  const weatherScore = scoreItemForWeather(item, effectiveTemp);
  const sceneScore = scoreItemForScene(item, ctx.scene);
  const seasonFit = ctx.season ? isItemSuitableForSeason(item, ctx.season, true) : true;
  const seasonBonus = seasonFit ? 10 : -15;
  const raw = Math.round(weatherScore * 0.45 + sceneScore * 0.45 + seasonBonus);
  return Math.max(0, Math.min(100, raw));
}

function evaluateOutfitBundle(items, context) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (!list.length) {
    return {
      totalScore: 0,
      weatherAvg: 0,
      sceneAvg: 0,
      colorScore: 0,
      colorLabel: "无单品",
      scene: normalizeScene(context && context.scene)
    };
  }
  const ctx = context || {};
  const effectiveTemp = resolveEffectiveTemp(ctx.weather, ctx.sensitivity);
  const weatherScores = list.map((it) => scoreItemForWeather(it, effectiveTemp));
  const sceneScores = list.map((it) => scoreItemForScene(it, ctx.scene));
  const colors = list.map((it) => (Array.isArray(it.colors) ? it.colors[0] : it.color)).filter(Boolean);
  const harmony = scoreOutfitColorHarmony(colors);

  const avg = (arr) => Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
  const weatherAvg = avg(weatherScores);
  const sceneAvg = avg(sceneScores);
  const totalScore = Math.round(weatherAvg * 0.4 + sceneAvg * 0.35 + harmony.score * 0.25);

  return {
    totalScore,
    weatherAvg,
    sceneAvg,
    colorScore: harmony.score,
    colorLabel: harmony.label,
    scene: normalizeScene(ctx.scene)
  };
}

module.exports = {
  scoreCandidateItem,
  evaluateOutfitBundle
};
