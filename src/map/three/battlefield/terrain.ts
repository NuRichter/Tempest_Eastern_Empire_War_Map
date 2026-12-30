/**
 * The ground of one battlefield, in metres (1 unit = 1 m, no vertical
 * exaggeration), computed in a worker.
 *
 * The atlas relief has one value every ~5 km, so it fixes the large shape and
 * everything below that is synthesised, always the same for the same place:
 *   macro      the atlas relief, interpolated smoothly
 *   massif     Mount Kanaat at its true bearing, distance and height
 *   hills      warped ridged noise, growing with distance from the field
 *   gullies    noise stripes laid along the steepest slope, three octaves, each
 *              reading the slope the last one left: the look of water erosion
 *              without simulating it (after R. S. Johansen's erosion filter)
 *   rivers     the traced rivers of the atlas, cut as channels with a meander
 * STYLISED, like the relief itself: the novels give no survey.
 */
import { noise2 } from '@/map/field/warp';

export interface GroundSpec {
  /** Centre in simulation units, and the size of one simulation unit in metres. */
  x: number;
  y: number;
  mx: number;
  my: number;
  relief: { w: number; h: number; v: Float32Array };
  /** Rivers and lake rings in simulation units. */
  rivers: [number, number][][];
  lakes: [number, number][][];
  /** 0..1 woodland around the field. */
  forest: number;
  /** Radius of the open ground the armies stand on. */
  field: number;
  /** A sheer rock face `cliff` metres high beyond the field, towards the massif (the gate is cut into it). */
  cliff: number;
  /** Grid points along one side. */
  n: number;
  trees: number;
}

export interface Ground {
  n: number;
  /** x, y, z per vertex. */
  position: Float32Array;
  normal: Float32Array;
  /** Woodland, rock, wetness, trampled earth per vertex (0..255). */
  cover: Uint8Array;
  /** Heights on an even grid, for standing on: `size` x `size` over +-`half` metres. */
  height: Float32Array;
  size: number;
  half: number;
  water: number | null;
  /** x, y, z, scale per tree. */
  trees: Float32Array;
  /** Foot of the rock face towards the massif, if any: position and facing. */
  face: { x: number; z: number; dirX: number; dirZ: number } | null;
}

export const EDGE = 60000; // metres from the centre to the horizon mesh's edge
const INNER = 4200;
/** Mesh rows: dense where the armies stand, coarse towards the horizon. */
export const spread = (u: number): number => INNER * u + (EDGE - INNER) * u * u * u * u * u;

const KANAAT = { x: 0.6649, y: 0.40564 - 14 / 4070, a: 22000, b: 20000 };
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

function ridged(x: number, y: number, oct: number, seed: number): number {
  let amp = 0.5, sum = 0, prev = 1;
  for (let i = 0; i < oct; i += 1) {
    const n = 1 - Math.abs(noise2(x, y, seed + i));
    const v = n * n;
    sum += v * amp * prev;
    prev = v;
    x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; amp *= 0.5;
  }
  return sum;
}
function fbm(x: number, y: number, oct: number, seed: number): number {
  let amp = 0.5, sum = 0;
  for (let i = 0; i < oct; i += 1) { sum += noise2(x, y, seed + i) * amp; x = x * 2.03 + 5.3; y = y * 2.03 + 3.1; amp *= 0.5; }
  return sum;
}

const rnd = (n: number, s: number) => { const v = Math.sin(n * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Stripes that run down the slope (gx, gy): cosine waves around jittered cell points, blended. */
function gully(x: number, y: number, gx: number, gy: number, seed: number): number {
  const cx = Math.floor(x), cy = Math.floor(y);
  const len = Math.hypot(gx, gy) || 1;
  const px = -gy / len, py = gx / len;
  let sum = 0, w = 0;
  for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) {
    const h = (cx + i) * 57 + (cy + j) * 113 + seed * 7;
    const dx = x - (cx + i + 0.5 + (rnd(h, 1) - 0.5) * 0.9), dy = y - (cy + j + 0.5 + (rnd(h, 2) - 0.5) * 0.9);
    const k = Math.exp(-2.2 * (dx * dx + dy * dy));
    sum += k * Math.cos((dx * px + dy * py) * 6.2832);
    w += k;
  }
  return w > 0 ? sum / w : 0;
}

/** Distance in metres to the nearest of some polylines. */
function nearestLine(lines: Float32Array[], x: number, z: number): number {
  let best = 1e9;
  for (const l of lines) for (let i = 0; i < l.length - 2; i += 2) {
    const ax = l[i], az = l[i + 1], bx = l[i + 2] - ax, bz = l[i + 3] - az;
    const t = clamp01(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1));
    const d = Math.hypot(x - ax - bx * t, z - az - bz * t);
    if (d < best) best = d;
  }
  return best;
}
function inside(ring: Float32Array, x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    if (ring[i + 1] > z !== ring[j + 1] > z && x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) c = !c;
  }
  return c;
}

export function buildGround(s: GroundSpec): Ground {
  const { relief: r } = s;
  const level = (ix: number, iy: number) => r.v[Math.min(r.h - 1, Math.max(0, iy)) * r.w + Math.min(r.w - 1, Math.max(0, ix))];
  const cubic = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const macro = (x: number, z: number): number => {
    const fx = (s.x + x / s.mx) * r.w - 0.5, fy = (s.y + z / s.my) * r.h - 0.5;
    const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const row = (j: number) => cubic(level(ix - 1, j), level(ix, j), level(ix + 1, j), level(ix + 2, j), tx);
    return (cubic(row(iy - 1), row(iy), row(iy + 1), row(iy + 2), ty) * 65535 - 5243) * 0.1;
  };
  const datum = Math.max(20, macro(0, 0));
  // Mount Kanaat, seen from here: true bearing and distance.
  const kx = (KANAAT.x - s.x) * s.mx, kz = (KANAAT.y - s.y) * s.my, kd = Math.hypot(kx, kz) || 1;
  const ux = kx / kd, uz = kz / kd;
  const toLocal = (l: [number, number][]) => new Float32Array(l.flatMap(([x, y]) => [(x - s.x) * s.mx, (y - s.y) * s.my]));
  // The traced lines run every few km; the field itself stays dry.
  const near = (l: Float32Array) => { for (let i = 0; i < l.length; i += 2) if (Math.hypot(l[i], l[i + 1]) < 45000) return true; return false; };
  const rivers = s.rivers.map(toLocal).filter(near), lakes = s.lakes.map(toLocal).filter(near);
  const wet = rivers.length + lakes.length > 0;
  const water = wet ? -7 : null;
  const faceAt = s.field + 420;

  const base = (x: number, z: number): number => {
    const d = Math.hypot(x, z);
    const away = smooth(s.field * 0.8, s.field + 5200, d);
    const wx = x + fbm(x / 5200, z / 5200, 3, 71) * 1500, wz = z + fbm(x / 5200, z / 5200, 3, 77) * 1500;
    const m = macro(x, z);
    let h = (m - datum) * smooth(0, 5000, d);
    h += fbm(x / 1500, z / 1500, 3, 3) * (5 + 34 * away) + fbm(x / 210, z / 210, 2, 13) * (0.9 + 3 * away);
    h += away * ridged(wx / 7200, wz / 7200, 5, 23) * (130 + 0.55 * Math.max(0, m - 250));
    // The massif: a compact core with ridges, nothing beyond its true footprint and foothills.
    const kr = Math.hypot((x - kx) / KANAAT.a, (z - kz) / KANAAT.b);
    if (kr < 1.6) {
      const rr = ridged(wx / 9000, wz / 9000, 6, 31);
      h += smooth(1.45, 0.1, kr) ** 1.6 * (700 + 1900 * rr) * smooth(s.field * 0.9, s.field + 6500, d);
    }
    if (s.cliff > 0) {
      const f = x * ux + z * uz, side = Math.abs(-x * uz + z * ux);
      const line = faceAt + fbm(side / 700, 3.7, 3, 91) * 260 * smooth(120, 900, side) + side * side * 0.00012;
      const step = smooth(line, line + 70, f);
      h += step * (s.cliff * (0.75 + 0.5 * ridged(x / 900, z / 900, 4, 47)) + smooth(0, 5000, f - line) * 700 * ridged(wx / 2600, wz / 2600, 5, 53)) * smooth(9000, 2500, side);
    }
    return h;
  };
  const heightAt = (x: number, z: number): number => {
    let h = base(x, z);
    const d = Math.hypot(x, z);
    const away = smooth(s.field, s.field + 2600, d);
    if (away > 0.01) {
      const e = 40;
      let gx = (base(x + e, z) - h) / e, gz = (base(x, z + e) - h) / e;
      let size = 900;
      for (let o = 0; o < (d < 16000 ? 3 : 2); o += 1) {
        const slope = Math.hypot(gx, gz);
        const v = gully(x / size, z / size, gx, gz, 5 + o * 3);
        const amp = size * 0.13 * smooth(0.05, 0.6, slope) * away;
        h += (v - 0.35) * amp;
        // The next octave runs down the sides of these gullies too.
        const len = slope || 1;
        const side = Math.sin(v * 3) * smooth(0.05, 0.6, slope) * 0.5;
        const ngx = gx - (gz / len) * side, ngz = gz + (gx / len) * side;
        gx = ngx; gz = ngz; size *= 0.42;
      }
    }
    if (wet) {
      const w = fbm(x / 1700, z / 1700, 3, 61) * 900, w2 = fbm(x / 1700, z / 1700, 3, 67) * 900;
      let dist = rivers.length ? nearestLine(rivers, x + w, z + w2) - 70 : 1e9;
      for (const l of lakes) { const q = nearestLine([l], x + w, z + w2); dist = Math.min(dist, inside(l, x + w, z + w2) ? -q : q); }
      dist = Math.max(dist, (s.field * 1.12 - d) * 1.5); // the river bends around the field
      const bank = smooth(0, 1500, dist);
      const dry = Math.max(h, -4.5 + 3 * smooth(0, 300, dist));
      h = dry * bank + (-4.5 + smooth(0, 200, dist) * 4) * (1 - bank);
      if (dist < 0) h = -5 - Math.min(14, -dist * 0.12);
    }
    return h;
  };

  const n = s.n, count = n * n;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), cover = new Uint8Array(count * 4);
  const axis = Float32Array.from({ length: n }, (_, i) => spread((i / (n - 1)) * 2 - 1));
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
    const k = (j * n + i) * 3;
    position[k] = axis[i];
    position[k + 1] = heightAt(axis[i], axis[j]);
    position[k + 2] = axis[j];
  }
  const woods = (x: number, z: number, h: number, slope: number): number => {
    const d = Math.hypot(x, z);
    const edge = s.field + fbm(x / 500, z / 500, 3, 83) * 260;
    const patch = smooth(-0.18 - s.forest * 0.6, 0.2 - s.forest * 0.5, fbm(x / 2300, z / 2300, 4, 87));
    const front = s.cliff > 0 ? smooth(faceAt - 40, faceAt - 380, x * ux + z * uz) + smooth(500, 1400, Math.abs(-x * uz + z * ux)) : 1;
    return clamp01(s.forest * 1.25) * patch * smooth(edge, edge + 160, d) * smooth(0.95, 0.5, slope) * smooth(1500, 900, h) * (water !== null && h < water + 5 ? 0 : 1) * clamp01(front);
  };
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
    const k = j * n + i;
    const l = j * n + Math.max(0, i - 1), rr = j * n + Math.min(n - 1, i + 1), u = Math.max(0, j - 1) * n + i, d = Math.min(n - 1, j + 1) * n + i;
    const gx = (position[rr * 3 + 1] - position[l * 3 + 1]) / (position[rr * 3] - position[l * 3]);
    const gz = (position[d * 3 + 1] - position[u * 3 + 1]) / (position[d * 3 + 2] - position[u * 3 + 2]);
    const inv = 1 / Math.hypot(gx, 1, gz);
    normal[k * 3] = -gx * inv; normal[k * 3 + 1] = inv; normal[k * 3 + 2] = -gz * inv;
    const x = axis[i], z = axis[j], h = position[k * 3 + 1], slope = Math.hypot(gx, gz);
    cover[k * 4] = 255 * woods(x, z, h, slope);
    cover[k * 4 + 1] = 255 * smooth(0.55, 1.05, slope + fbm(x / 130, z / 130, 2, 19) * 0.25);
    cover[k * 4 + 2] = water === null ? 0 : 255 * smooth(water + 9, water + 1, h);
    cover[k * 4 + 3] = 255 * smooth(s.field * 1.02, s.field * 0.45, Math.hypot(x, z) + fbm(x / 300, z / 300, 3, 29) * 300);
  }

  const size = 768, half = 4600;
  const height = new Float32Array(size * size);
  // The grid people stand on is read off the mesh itself, so nobody floats or sinks.
  const cellOf = (v: number): [number, number] => {
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (axis[m] <= v) lo = m; else hi = m; }
    return [lo, (v - axis[lo]) / (axis[hi] - axis[lo])];
  };
  const onMesh = (x: number, z: number): number => {
    const [i, a] = cellOf(x), [j, b] = cellOf(z);
    const at = (q: number, w: number) => position[(w * n + q) * 3 + 1];
    // Same diagonal as the index buffer in stage.ts.
    return a + b <= 1 ? at(i, j) + (at(i + 1, j) - at(i, j)) * a + (at(i, j + 1) - at(i, j)) * b : at(i + 1, j + 1) + (at(i, j + 1) - at(i + 1, j + 1)) * (1 - a) + (at(i + 1, j) - at(i + 1, j + 1)) * (1 - b);
  };
  for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) height[j * size + i] = onMesh(((i + 0.5) / size * 2 - 1) * half, ((j + 0.5) / size * 2 - 1) * half);

  // Trees: thick at the edge of the clearing, thinning into the painted canopy behind.
  const trees: number[] = [];
  for (let k = 0; k < s.trees * 4 && trees.length < s.trees * 4; k += 1) {
    const a = rnd(k, 3) * Math.PI * 2, q = rnd(k, 5);
    const d = s.field * 0.8 + Math.pow(q, 1.7) * 6500;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const e = 12, h = onMesh(x, z);
    const slope = Math.hypot(onMesh(x + e, z) - h, onMesh(x, z + e) - h) / e;
    const w = woods(x, z, h, slope);
    if (rnd(k, 7) < w) trees.push(x, h - 0.6, z, 0.7 + rnd(k, 9) * 0.75);
  }
  const face = s.cliff > 0 ? { x: ux * faceAt, z: uz * faceAt, dirX: -ux, dirZ: -uz } : null;
  return { n, position, normal, cover, height, size, half, water, trees: new Float32Array(trees), face };
}

/** Ground height at (x, z), from the even grid; the edge value beyond it. */
export function standAt(g: Ground, x: number, z: number): number {
  const fx = Math.max(0, Math.min(g.size - 1.001, ((x / g.half + 1) / 2) * g.size - 0.5)), fz = Math.max(0, Math.min(g.size - 1.001, ((z / g.half + 1) / 2) * g.size - 0.5));
  const i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, o = j * g.size + i;
  return (g.height[o] * (1 - a) + g.height[o + 1] * a) * (1 - b) + (g.height[o + g.size] * (1 - a) + g.height[o + g.size + 1] * a) * b;
}
