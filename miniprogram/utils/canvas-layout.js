// Pure outfit canvas coordinate clamping, scale bounds, and z-index layer utilities.
"use strict";

const MIN_SCALE = 0.55;
const MAX_SCALE = 1.85;

function clampNumber(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function clampCanvasSlot(slot, bounds) {
  const b = bounds || { width: 686, height: 780 };
  const s = slot || {};
  const scale = Number(clampNumber(s.scale === undefined ? 1 : s.scale, MIN_SCALE, MAX_SCALE).toFixed(2));
  const width = Math.max(40, Number(s.width || 280));
  const height = Math.max(40, Number(s.height || 340));
  const maxX = Math.max(0, b.width - Math.round(width * 0.4));
  const maxY = Math.max(0, b.height - Math.round(height * 0.4));
  const minX = -Math.round(width * 0.4);
  const minY = -Math.round(height * 0.4);

  return {
    id: String(s.id || ""),
    x: Math.round(clampNumber(s.x || 0, minX, maxX)),
    y: Math.round(clampNumber(s.y || 0, minY, maxY)),
    scale,
    zIndex: Math.max(1, Math.floor(Number(s.zIndex || 1)))
  };
}

function bringSlotToFront(slots, targetId) {
  const list = Array.isArray(slots) ? slots.map((s) => Object.assign({}, s)) : [];
  const target = String(targetId || "");
  if (!target || !list.length) return list;

  const others = list.filter((s) => String(s.id || "") !== target);
  const hit = list.find((s) => String(s.id || "") === target);
  if (!hit) return list;

  const ordered = others.concat([hit]);
  return ordered.map((slot, index) => Object.assign({}, slot, { zIndex: index + 1 }));
}

function buildDefaultSlotPositions(itemCount, canvasWidth, canvasHeight) {
  const count = Math.max(0, Math.min(6, Math.floor(Number(itemCount) || 0)));
  const cw = Number(canvasWidth || 686);
  const ch = Number(canvasHeight || 780);
  const presets = [
    { x: Math.round(cw * 0.1), y: Math.round(ch * 0.08), scale: 1, zIndex: 1 },
    { x: Math.round(cw * 0.46), y: Math.round(ch * 0.36), scale: 1, zIndex: 2 },
    { x: Math.round(cw * 0.12), y: Math.round(ch * 0.52), scale: 0.9, zIndex: 3 },
    { x: Math.round(cw * 0.52), y: Math.round(ch * 0.08), scale: 0.88, zIndex: 4 },
    { x: Math.round(cw * 0.3), y: Math.round(ch * 0.24), scale: 0.85, zIndex: 5 },
    { x: Math.round(cw * 0.28), y: Math.round(ch * 0.62), scale: 0.82, zIndex: 6 }
  ];
  return presets.slice(0, count);
}

module.exports = {
  MIN_SCALE,
  MAX_SCALE,
  clampCanvasSlot,
  bringSlotToFront,
  buildDefaultSlotPositions
};
