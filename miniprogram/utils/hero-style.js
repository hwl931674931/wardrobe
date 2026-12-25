// Pure hero canvas slot CSS transform & z-index builders extracted from pages/home.
"use strict";

function getHeroSlotZIndex(dragging, active) {
  if (dragging) {
    return 6;
  }
  if (active) {
    return 5;
  }
  return 2;
}

function buildHeroSlotStyle(offset, dragging = false, baseStyle = "", active = false, scale = 1) {
  const currentOffset =
    offset && typeof offset === "object"
      ? {
          x: Number.isFinite(offset.x) ? offset.x : 0,
          y: Number.isFinite(offset.y) ? offset.y : 0
        }
      : { x: 0, y: 0 };

  return []
    .concat(baseStyle ? [baseStyle] : [])
    .concat([
      `transform: translate3d(${currentOffset.x}px, ${currentOffset.y}px, 0) scale(${scale})`,
      "transition: none",
      `z-index: ${getHeroSlotZIndex(dragging, active)}`
    ])
    .join("; ");
}

function buildHeroBadgeStyle(offset, dragging = false, baseStyle = "", active = false) {
  const currentOffset =
    offset && typeof offset === "object"
      ? {
          x: Number.isFinite(offset.x) ? offset.x : 0,
          y: Number.isFinite(offset.y) ? offset.y : 0
        }
      : { x: 0, y: 0 };

  return [
    baseStyle,
    `transform: translate3d(${currentOffset.x}px, ${currentOffset.y}px, 0)`,
    "transition: none",
    `z-index: ${getHeroSlotZIndex(dragging, active) + 1}`
  ].join("; ");
}

module.exports = {
  getHeroSlotZIndex,
  buildHeroSlotStyle,
  buildHeroBadgeStyle
};
