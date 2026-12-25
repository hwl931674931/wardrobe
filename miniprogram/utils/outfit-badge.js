// Pure live outfit score & color-harmony badge formatter for the Home canvas.
"use strict";

const { evaluateOutfitBundle } = require("./outfit-scoring");
const { resolveEffectiveTemp } = require("./weather-advice");

function buildOutfitScoreBadge(items, options) {
  const opts = options || {};
  const validItems = (Array.isArray(items) ? items : []).filter(
    (item) => item && typeof item === "object" && (item.id || item.title)
  );
  if (validItems.length < 2) {
    return { visible: false, score: 0, colorLabel: "", text: "" };
  }

  const effectiveTemp = resolveEffectiveTemp(opts.weather || null, opts.sensitivity || "正常");
  const evalResult = evaluateOutfitBundle(validItems, {
    effectiveTemp: effectiveTemp === null ? 20 : effectiveTemp,
    scene: String(opts.scene || "commute").trim()
  });

  const score = Math.max(0, Math.min(100, Math.round(Number(evalResult.totalScore || 0))));
  const colorLabel = String(evalResult.colorLabel || "").trim();
  const text = colorLabel ? `搭配 ${score} 分 · ${colorLabel}` : `搭配 ${score} 分`;

  return {
    visible: score > 0,
    score,
    colorLabel,
    text
  };
}

module.exports = {
  buildOutfitScoreBadge
};
