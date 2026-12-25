"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  hasTransparentCorners,
  sampleCornerBackground,
  keyOutBorderBackground
} = require("../../cloudfunctions/aiGateway/providers/aliyun-alpha");

function makeStudioGarmentRgba(width, height) {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const insideGarment = x >= 6 && x < width - 6 && y >= 6 && y < height - 6;
      const whitePocketInsideGarment = x >= 11 && x <= 13 && y >= 11 && y <= 13;
      if (insideGarment && !whitePocketInsideGarment) {
        // Navy sweater foreground
        data[idx] = 35;
        data[idx + 1] = 60;
        data[idx + 2] = 110;
        data[idx + 3] = 255;
      } else {
        // Pure white background (or interior white pocket!)
        data[idx] = 252;
        data[idx + 1] = 252;
        data[idx + 2] = 252;
        data[idx + 3] = 255;
      }
    }
  }
  return data;
}

test("keyOutBorderBackground removes connected studio background while preserving interior white details", () => {
  const width = 24;
  const height = 24;
  const rgba = makeStudioGarmentRgba(width, height);
  assert.equal(hasTransparentCorners(rgba, width, height), false);
  const bg = sampleCornerBackground(rgba, width, height);
  assert.deepEqual(bg, { r: 252, g: 252, b: 252 });

  const result = keyOutBorderBackground(rgba, width, height, 28);
  assert.equal(result.alreadyTransparent, false);
  assert.ok(result.removedPixels > 200);
  assert.equal(hasTransparentCorners(result.data, width, height), true);

  // Corner pixel is transparent
  assert.equal(result.data[3], 0);
  // Navy garment pixel stays opaque
  assert.equal(result.data[(8 * width + 8) * 4 + 3], 255);
  // White pocket enclosed inside the navy garment is NOT removed by border flood-fill!
  assert.equal(result.data[(12 * width + 12) * 4 + 3], 255);
});

test("keyOutBorderBackground is a no-op when image already has transparent corners", () => {
  const width = 16;
  const height = 16;
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 4; y < 12; y += 1) {
    for (let x = 4; x < 12; x += 1) {
      const idx = (y * width + x) * 4;
      rgba[idx] = 200;
      rgba[idx + 1] = 120;
      rgba[idx + 2] = 80;
      rgba[idx + 3] = 255;
    }
  }
  const result = keyOutBorderBackground(rgba, width, height, 28);
  assert.equal(result.alreadyTransparent, true);
  assert.equal(result.removedPixels, 0);
});
