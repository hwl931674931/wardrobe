// Pure user profile body-measure parsing and wardrobe capacity gauge helpers.
"use strict";

function parseMetricNumber(value, unit) {
  const raw = String(value === undefined || value === null ? "" : value).trim();
  if (!raw) return null;
  const cleaned = unit ? raw.replace(new RegExp(`${unit}$`, "i"), "").trim() : raw;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function calculateBmi(heightCm, weightKg) {
  const h = parseMetricNumber(heightCm, "cm");
  const w = parseMetricNumber(weightKg, "kg");
  if (!h || !w || h < 80 || h > 250 || w < 20 || w > 300) return null;
  const meters = h / 100;
  return Number((w / (meters * meters)).toFixed(1));
}

function classifySilhouetteHint(heightCm, weightKg) {
  const bmi = calculateBmi(heightCm, weightKg);
  if (bmi === null) return "标准";
  if (bmi < 18.5) return "偏瘦修长（适合叠穿与挺括面料增加层次）";
  if (bmi < 24) return "匀称标准（多数版型均可自然驾驭）";
  if (bmi < 28) return "微丰满（推荐 V 领、垂坠直筒与高腰比例）";
  return "大码舒适（优先透气微宽松剪裁与纵向线条）";
}

function calculateCapacityGauge(currentCount, maxCount) {
  const max = Math.max(1, Math.floor(Number(maxCount) || 999));
  const current = Math.max(0, Math.floor(Number(currentCount) || 0));
  const percent = Math.min(100, Math.round((current / max) * 100));
  const level = percent >= 95 ? "critical" : percent >= 80 ? "warning" : "normal";
  return {
    current,
    max,
    remaining: Math.max(0, max - current),
    percent,
    level,
    label: `${current}/${max}`
  };
}

module.exports = {
  parseMetricNumber,
  calculateBmi,
  classifySilhouetteHint,
  calculateCapacityGauge
};
