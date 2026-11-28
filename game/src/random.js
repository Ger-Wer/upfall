// A seeded random source (mulberry32) and the smooth one-dimensional noise the islands are
// shaped with: one seed always grows the same world.

export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number in [min, max]. */
export function randInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/**
 * Smooth value noise over x: control points every `step` columns, cosine-interpolated,
 * with `octaves` finer passes for the ragged edges of the islands.
 */
export function makeNoise1d(random, width, step, octaves = 2) {
  const layers = [];
  for (let o = 0; o < octaves; o += 1) {
    const size = Math.ceil(width / step) + 2;
    const points = new Float32Array(size);
    for (let i = 0; i < size; i += 1) points[i] = random();
    layers.push({ points, step });
    step = Math.max(2, step >> 1);
  }
  return function noise(x) {
    let sum = 0;
    let norm = 0;
    let amp = 1;
    for (const layer of layers) {
      const p = x / layer.step;
      const i = Math.floor(p);
      const f = p - i;
      const s = f * f * (3 - 2 * f);
      const a = layer.points[Math.min(i, layer.points.length - 1)];
      const b = layer.points[Math.min(i + 1, layer.points.length - 1)];
      sum += (a + (b - a) * s) * amp;
      norm += amp;
      amp *= 0.5;
    }
    return sum / norm;
  };
}
