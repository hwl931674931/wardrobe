"use strict";

// Border flood-fill background removal for solid/studio-background PNG images.
// Uses pure JS + pngjs (already bundled in aiGateway) so serverless CloudFunctions
// can turn clean studio garment outputs from Aliyun image-to-image into real RGBA cutouts
// within ~50-250ms, well inside the 60s WeChat CloudFunction limit.

function colorDistance(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function sampleCornerBackground(data, width, height) {
  const points = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1]
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (let i = 0; i < points.length; i += 1) {
    const idx = (points[i][1] * width + points[i][0]) * 4;
    if (data[idx + 3] > 8) {
      r += data[idx];
      g += data[idx + 1];
      b += data[idx + 2];
      count += 1;
    }
  }
  if (count === 0) return null;
  return {
    r: Math.round(r / count),
    g: Math.round(g / count),
    b: Math.round(b / count)
  };
}

function hasTransparentCorners(data, width, height) {
  const cw = Math.max(1, Math.floor(width * 0.08));
  const ch = Math.max(1, Math.floor(height * 0.08));
  return [0, height - ch].every((top) =>
    [0, width - cw].every((left) => {
      let clear = 0;
      for (let y = top; y < top + ch; y += 1) {
        for (let x = left; x < left + cw; x += 1) {
          if (data[(y * width + x) * 4 + 3] <= 8) clear += 1;
        }
      }
      return clear >= cw * ch * 0.5;
    })
  );
}

/**
 * Flood-fills connected border pixels close to the corner background color and clears their alpha,
 * with a 1-pixel soft-edge feather to avoid jagged halos.
 *
 * @param {Buffer|Uint8Array} rgbaData - RGBA pixel buffer (mutated on a fresh copy)
 * @param {number} width
 * @param {number} height
 * @param {number} [tolerance=28] - Euclidean RGB threshold (8..80)
 * @returns {{ data: Buffer, removedPixels: number, alreadyTransparent: boolean }}
 */
function keyOutBorderBackground(rgbaData, width, height, tolerance = 28) {
  const out = Buffer.from(rgbaData);
  if (hasTransparentCorners(out, width, height)) {
    return { data: out, removedPixels: 0, alreadyTransparent: true };
  }

  const bg = sampleCornerBackground(out, width, height);
  if (!bg) {
    return { data: out, removedPixels: 0, alreadyTransparent: true };
  }

  const total = width * height;
  const visited = new Uint8Array(total);
  const removed = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  function trySeed(x, y) {
    const pos = y * width + x;
    if (visited[pos]) return;
    const idx = pos * 4;
    if (out[idx + 3] <= 8) {
      visited[pos] = 1;
      return;
    }
    const dist = colorDistance(out[idx], out[idx + 1], out[idx + 2], bg.r, bg.g, bg.b);
    if (dist <= tolerance) {
      visited[pos] = 1;
      queue[tail] = pos;
      tail += 1;
    }
  }

  for (let x = 0; x < width; x += 1) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += 1) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  let removedPixels = 0;
  while (head < tail) {
    const pos = queue[head];
    head += 1;
    removed[pos] = 1;
    out[pos * 4 + 3] = 0;
    removedPixels += 1;

    const x = pos % width;
    const y = (pos - x) / width;
    if (x > 0) trySeed(x - 1, y);
    if (x + 1 < width) trySeed(x + 1, y);
    if (y > 0) trySeed(x, y - 1);
    if (y + 1 < height) trySeed(x, y + 1);
  }

  // Soft 1-px anti-alias feather on foreground pixels directly touching removed background
  const featherMax = tolerance * 1.45;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const pos = y * width + x;
      if (removed[pos]) continue;
      if (!removed[pos - 1] && !removed[pos + 1] && !removed[pos - width] && !removed[pos + width]) {
        continue;
      }
      const idx = pos * 4;
      const dist = colorDistance(out[idx], out[idx + 1], out[idx + 2], bg.r, bg.g, bg.b);
      if (dist < featherMax) {
        const ratio = Math.max(0, Math.min(1, (dist - tolerance) / Math.max(1, featherMax - tolerance)));
        out[idx + 3] = Math.round(out[idx + 3] * ratio);
      }
    }
  }

  return { data: out, removedPixels, alreadyTransparent: false };
}

module.exports = {
  colorDistance,
  sampleCornerBackground,
  hasTransparentCorners,
  keyOutBorderBackground
};
