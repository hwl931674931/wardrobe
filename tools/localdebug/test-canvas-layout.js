"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  MIN_SCALE,
  MAX_SCALE,
  clampCanvasSlot,
  bringSlotToFront,
  buildDefaultSlotPositions
} = require("../../miniprogram/utils/canvas-layout");

test("clampCanvasSlot bounds position and scale safely", () => {
  const clamped = clampCanvasSlot({ id: "s1", x: 9999, y: -9999, scale: 5, zIndex: 0 }, { width: 686, height: 780 });
  assert.equal(clamped.scale, MAX_SCALE);
  assert.ok(clamped.x <= 686);
  assert.ok(clamped.y >= -200);
  assert.equal(clamped.zIndex, 1);

  const tiny = clampCanvasSlot({ id: "s2", scale: 0.1 });
  assert.equal(tiny.scale, MIN_SCALE);
});

test("bringSlotToFront promotes target slot to top zIndex without mutating input", () => {
  const orig = [
    { id: "top", zIndex: 1 },
    { id: "bottom", zIndex: 2 },
    { id: "shoes", zIndex: 3 }
  ];
  const next = bringSlotToFront(orig, "top");
  assert.equal(next[next.length - 1].id, "top");
  assert.equal(next[next.length - 1].zIndex, 3);
  assert.equal(orig[0].zIndex, 1);
  assert.equal(buildDefaultSlotPositions(4).length, 4);
});
