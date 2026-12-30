/**
 * The raggedness of the line of control, shared by every renderer.
 *
 * The held-ground history lives on cells of about 15 km. Read straight, its
 * contour is a smooth curve no army ever held. Every lookup is therefore
 * displaced by a fixed fractal noise (bulges of ~75 km down to notches of a
 * few km), so the front breaks into salients, re-entrants and spurs. The
 * noise is an integer hash: the CPU (contours, arrows, trenches) and the GPU
 * (the fill) get the same number for the same place, so line and colour
 * always agree. Fixed in space and time: the same T gives the same line.
 */
const OCT: readonly (readonly [cell: number, amp: number])[] = [[5.3, 0.95], [2.1, 0.5], [0.85, 0.24], [0.34, 0.1]];

function hash(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Value noise, -1..1. */
export function noise2(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, seed), b = hash(x0 + 1, y0, seed), c = hash(x0, y0 + 1, seed), d = hash(x0 + 1, y0 + 1, seed);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

/** Displacement, in cells, at grid position (gx, gy). */
export function warpAt(gx: number, gy: number): [number, number] {
  let dx = 0, dy = 0;
  OCT.forEach(([cell, amp], k) => {
    dx += amp * noise2(gx / cell, gy / cell, 11 + k);
    dy += amp * noise2(gx / cell, gy / cell, 41 + k);
  });
  return [dx, dy];
}

const f = (n: number) => n.toFixed(4);
export const WARP_GLSL = /* glsl */ `
float whash(ivec2 p, int seed) {
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u + uint(seed) * 1442695041u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float(h ^ (h >> 16)) / 4294967295.0;
}
float wnoise(vec2 p, int seed) {
  vec2 i = floor(p); vec2 t = p - i; vec2 u = t * t * (3.0 - 2.0 * t);
  ivec2 c = ivec2(i);
  float a = whash(c, seed), b = whash(c + ivec2(1, 0), seed), d = whash(c + ivec2(0, 1), seed), e = whash(c + ivec2(1, 1), seed);
  return mix(mix(a, b, u.x), mix(d, e, u.x), u.y) * 2.0 - 1.0;
}
// Displacement of a lookup, in cells, at grid position g (src/map/field/warp.ts).
vec2 frontWarp(vec2 g) {
  vec2 d = vec2(0.0);
${OCT.map(([c, a], k) => `  d += ${f(a)} * vec2(wnoise(g / ${f(c)}, ${11 + k}), wnoise(g / ${f(c)}, ${41 + k}));`).join('\n')}
  return d;
}
`;
