/**
 * The line of control as lines: what the staff maps of the Second World War
 * draw, computed from the held-ground fields. RECONSTRUCTED, like the field.
 *
 *   contour   the zero line of the Empire's (and the allies') time field on a
 *             grid four times finer than the history, through the shared warp
 *             (warp.ts), chained into polylines with the holder on the LEFT
 *   state     per vertex: DUG_IN where nothing changes, ADVANCE where the
 *             holder is gaining, RETREAT where it is giving ground
 *   phases    the same line as it stood at earlier half-days, kept only where
 *             it differs from today's: the phase lines of the campaign
 *
 * Runs in the field worker. Pure: no DOM.
 */
import { HOLDER_EMPIRE, createFields, evaluateFront, type Front, type FrontFields } from './front';
import { warpAt } from './warp';

export const DUG_IN = 0;
export const ADVANCE = 1;
export const RETREAT = 2;

export interface Polylines {
  /** x, y in simulation coordinates, all lines end to end. */
  pts: Float32Array;
  /** First vertex of each line; one extra entry closes the last. */
  start: Uint32Array;
  /** Per vertex: DUG_IN, ADVANCE or RETREAT (of the holder on the left). */
  state: Uint8Array;
  /** Per vertex: index of the territory the ground belongs to. */
  terr: Int8Array;
  /** Per line: 1 the Empire holds the left side, 2 the allies do. */
  side: Uint8Array;
}

export interface PhaseLine extends Polylines {
  frame: number;
}

export interface Frontline {
  now: Polylines;
  phases: PhaseLine[];
}

const K = 4; // fine cells per history cell
export const PHASE_STEP = 72; // half a simulated day
const PHASES = 4;
const LOOK_BACK = 14;

/** Static lookup tables for one front: warped sample positions and the extension of fields over uncontested ground. */
export interface FrontlineGrid {
  /** Nearest cell on contested ground, for every cell within reach of it (else itself). */
  ext: Int32Array;
  /** Territory indices where ground ever changes hands. */
  contested: Set<number>;
  x0: number; y0: number; w: number; h: number;
  /** Per fine node: base cell and bilinear weights of the displaced lookup. */
  cell: Int32Array; tx: Float32Array; ty: Float32Array;
  /** Per fine node: 1 on contested land. */
  land: Uint8Array;
  owner: Int8Array;
}

const grids = new WeakMap<Front, FrontlineGrid>();

export function contestedTerritories(front: Front): Set<number> {
  const s = new Set<number>();
  for (const i of front.active) s.add(front.owner[i]);
  return s;
}

/**
 * `mask`: contested land at map resolution (255), when the caller has it. The
 * lines are cut there, so they run to the shore and stop at the old border.
 */
export function frontlineGrid(front: Front, mask?: { data: Uint8Array; w: number; h: number } | null): FrontlineGrid {
  const known = grids.get(front);
  if (known) return known;
  const { w, h, owner } = front;
  const contested = contestedTerritories(front);
  // Breadth-first from contested ground outwards, a few cells: the field continues past coasts and borders.
  const ext = new Int32Array(w * h).fill(-1);
  let ring: number[] = [];
  for (let i = 0; i < w * h; i += 1) if (contested.has(owner[i])) { ext[i] = i; ring.push(i); }
  for (let d = 0; d < 5; d += 1) {
    const next: number[] = [];
    for (const i of ring) {
      const x = i % w, y = (i / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (ext[j] < 0) { ext[j] = ext[i]; next.push(j); }
      }
    }
    ring = next;
  }
  for (let i = 0; i < ext.length; i += 1) if (ext[i] < 0) ext[i] = i;

  let ax0 = w, ax1 = 0, ay0 = h, ay1 = 0;
  for (const i of front.active) {
    const x = i % w, y = (i / w) | 0;
    ax0 = Math.min(ax0, x); ax1 = Math.max(ax1, x); ay0 = Math.min(ay0, y); ay1 = Math.max(ay1, y);
  }
  const x0 = Math.max(0, ax0 - 4), y0 = Math.max(0, ay0 - 4);
  const gw = Math.max(2, (Math.min(w - 1, ax1 + 4) - x0) * K + 1), gh = Math.max(2, (Math.min(h - 1, ay1 + 4) - y0) * K + 1);
  const n = gw * gh;
  const cell = new Int32Array(n), tx = new Float32Array(n), ty = new Float32Array(n), land = new Uint8Array(n), own = new Int8Array(n);
  for (let j = 0; j < gh; j += 1) {
    for (let i = 0; i < gw; i += 1) {
      const o = j * gw + i;
      // Position in cell units, cell centres at integers + 0.5 (as the shader's g).
      const px = x0 + i / K + 0.5, py = y0 + j / K + 0.5;
      const [dx, dy] = warpAt(px, py);
      const gx = Math.min(w - 1.001, Math.max(0, px + dx - 0.5)), gy = Math.min(h - 1.001, Math.max(0, py + dy - 0.5));
      const cx = Math.floor(gx), cy = Math.floor(gy);
      cell[o] = cy * w + cx; tx[o] = gx - cx; ty[o] = gy - cy;
      const near = Math.min(h - 1, Math.floor(py)) * w + Math.min(w - 1, Math.floor(px));
      own[o] = owner[ext[near]];
      if (mask) land[o] = mask.data[Math.min(mask.h - 1, Math.floor((py / h) * mask.h)) * mask.w + Math.min(mask.w - 1, Math.floor((px / w) * mask.w))] > 200 ? 1 : 0;
      else land[o] = contested.has(owner[near]) ? 1 : 0;
    }
  }
  const g: FrontlineGrid = { ext, contested, x0, y0, w: gw, h: gh, cell, tx, ty, land, owner: own };
  grids.set(front, g);
  return g;
}

/** Continues the fields over uncontested ground and sea, so contours reach the shore instead of bending back. In place. */
export function extendFields(g: FrontlineGrid, fields: FrontFields): void {
  const { ext } = g;
  for (const a of [fields.E, fields.A, fields.P, fields.Q]) for (let i = 0; i < ext.length; i += 1) if (ext[i] !== i) a[i] = a[ext[i]];
  for (const a of [fields.paleOf, fields.paleTo]) for (let i = 0; i < ext.length; i += 1) if (ext[i] !== i) a[i] = a[ext[i]];
}

let nodes = new Float32Array(0);
function sampleNodes(g: FrontlineGrid, f: Float32Array, stride: number): Float32Array {
  if (nodes.length !== g.cell.length) nodes = new Float32Array(g.cell.length);
  for (let o = 0; o < nodes.length; o += 1) {
    const i = g.cell[o], a = g.tx[o], b = g.ty[o];
    nodes[o] = (f[i] * (1 - a) + f[i + 1] * a) * (1 - b) + (f[i + stride] * (1 - a) + f[i + stride + 1] * a) * b;
  }
  return nodes;
}

/** Oriented marching squares: every segment keeps the positive side on its left (screen coordinates, y down). */
// Corners a(0,0) b(1,0) c(1,1) d(0,1), bits 8 4 2 1; edges 0 top, 1 right, 2 bottom, 3 left.
const CASES: readonly (readonly [number, number])[][] = [
  [], [[2, 3]], [[1, 2]], [[1, 3]], [[0, 1]], [[0, 3], [2, 1]], [[0, 2]], [[0, 3]],
  [[3, 0]], [[2, 0]], [[3, 2], [1, 0]], [[1, 0]], [[3, 1]], [[2, 1]], [[3, 2]], [],
];

interface Builder { pts: number[]; start: number[]; state: number[]; terr: number[]; side: number[] }

function trace(front: Front, g: FrontlineGrid, fields: FrontFields, f: Float32Array, side: number, out: Builder): void {
  const v = sampleNodes(g, f, front.w);
  const { w, h } = g;
  const next = new Map<number, number>();
  const prev = new Set<number>();
  // Edge ids: horizontal edge right of node o = 2o, vertical edge below node o = 2o + 1.
  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      const o = y * w + x;
      const code = (v[o] > 0 ? 8 : 0) | (v[o + 1] > 0 ? 4 : 0) | (v[o + w + 1] > 0 ? 2 : 0) | (v[o + w] > 0 ? 1 : 0);
      if (code === 0 || code === 15) continue;
      if (!(g.land[o] && g.land[o + 1] && g.land[o + w] && g.land[o + w + 1])) continue;
      const id = [2 * o, 2 * (o + 1) + 1, 2 * (o + w), 2 * o + 1];
      for (const [p, q] of CASES[code]) { next.set(id[p], id[q]); prev.add(id[q]); }
    }
  }
  const point = (e: number): [number, number] => {
    const o = e >> 1, vert = e & 1, b = vert ? o + w : o + 1;
    const t = Math.abs(v[o] - v[b]) < 1e-6 ? 0.5 : v[o] / (v[o] - v[b]);
    return [(o % w) + (vert ? 0 : t), ((o / w) | 0) + (vert ? t : 0)];
  };
  const walk = (first: number) => {
    const edges: number[] = [first];
    let e = first;
    for (;;) {
      const n = next.get(e);
      if (n === undefined) break;
      next.delete(e);
      edges.push(n);
      if (n === first) break;
      e = n;
    }
    if (edges.length < 7) return; // specks smaller than a village
    out.start.push(out.pts.length / 2);
    out.side.push(side);
    for (const k of edges) {
      const [x, y] = point(k);
      out.pts.push((g.x0 + x / K + 0.5) / front.w, (g.y0 + y / K + 0.5) / front.h);
      const o = k >> 1;
      const i = g.cell[o];
      out.terr.push(g.owner[o]);
      // The fields are times: where the front stands still they jump across it, where it moves they pass smoothly.
      const b = k & 1 ? o + w : o + 1;
      const slope = Math.abs(v[o] - v[b]) * K;
      const nx = o + 1 < v.length ? Math.abs(v[o + 1] - v[o]) * K : 0;
      const ny = o + w < v.length ? Math.abs(v[o + w] - v[o]) * K : 0;
      const moving = Math.max(slope, nx, ny) < 9 && fields.paleOf[i] !== fields.paleTo[i];
      out.state.push(!moving ? DUG_IN : fields.paleTo[i] === side ? ADVANCE : RETREAT);
    }
  };
  for (const e of [...next.keys()]) if (next.has(e) && !prev.has(e)) walk(e);
  for (const e of [...next.keys()]) if (next.has(e)) walk(e);
}

function finish(b: Builder): Polylines {
  // One light pass along each line takes the lattice out of the vertices; the shape stays.
  const pts = new Float32Array(b.pts);
  b.start.push(b.pts.length / 2);
  for (let l = 0; l < b.start.length - 1; l += 1) {
    for (let i = b.start[l] + 1; i < b.start[l + 1] - 1; i += 1) {
      pts[i * 2] = b.pts[i * 2] * 0.5 + (b.pts[i * 2 - 2] + b.pts[i * 2 + 2]) * 0.25;
      pts[i * 2 + 1] = b.pts[i * 2 + 1] * 0.5 + (b.pts[i * 2 - 1] + b.pts[i * 2 + 3]) * 0.25;
    }
  }
  return { pts, start: new Uint32Array(b.start), state: new Uint8Array(b.state), terr: new Int8Array(b.terr), side: new Uint8Array(b.side) };
}

const empty = (): Builder => ({ pts: [], start: [], state: [], terr: [], side: [] });

/** The lines for fields already extended and smoothed. */
export function traceFront(front: Front, g: FrontlineGrid, fields: FrontFields): Polylines {
  const b = empty();
  trace(front, g, fields, fields.E, HOLDER_EMPIRE, b);
  trace(front, g, fields, fields.A, 2, b);
  return finish(b);
}

export type Prepare = (front: Front, T: number, fields: FrontFields) => void;

const phaseCache = new WeakMap<Front, Map<number, Polylines>>();
let phaseFields: FrontFields | null = null;

/** Earlier positions of the line, at whole half-days, without the stretches that have not moved since. */
export function phaseLines(front: Front, g: FrontlineGrid, T: number, now: FrontFields, prepare: Prepare): PhaseLine[] {
  let cache = phaseCache.get(front);
  if (!cache) phaseCache.set(front, (cache = new Map()));
  const out: PhaseLine[] = [];
  const base = Math.floor(T / PHASE_STEP) * PHASE_STEP;
  let last = 0;
  for (let k = 0; k < LOOK_BACK && out.length < PHASES; k += 1) {
    const frame = base - k * PHASE_STEP;
    if (frame <= 0 || T - frame < 12) continue;
    let line = cache.get(frame);
    if (!line) {
      if (!phaseFields || phaseFields.E.length !== front.w * front.h) phaseFields = createFields(front);
      prepare(front, frame, phaseFields);
      line = traceFront(front, g, phaseFields);
      if (cache.size > 24) cache.delete(cache.keys().next().value!);
      cache.set(frame, line);
    }
    // Keep only the stretches that today's line has left behind.
    const b = empty();
    for (let l = 0; l < line.start.length - 1; l += 1) {
      let open = false;
      for (let i = line.start[l]; i < line.start[l + 1]; i += 1) {
        const x = line.pts[i * 2], y = line.pts[i * 2 + 1];
        const f = line.side[l] === HOLDER_EMPIRE ? now.E : now.A;
        const gx = Math.floor(x * front.w), gy = Math.floor(y * front.h), c = gy * front.w + gx;
        const lo = Math.min(f[c], f[c + 1], f[c - 1], f[c + front.w], f[c - front.w]), hi = Math.max(f[c], f[c + 1], f[c - 1], f[c + front.w], f[c - front.w]);
        if (lo < 0 && hi > 0) { open = false; continue; } // today's line runs here
        if (!open) { b.start.push(b.pts.length / 2); b.side.push(line.side[l]); open = true; }
        b.pts.push(x, y); b.state.push(DUG_IN); b.terr.push(line.terr[i]);
      }
    }
    // A half-day on which nothing moved repeats the newer phase line: skip it.
    if (b.pts.length <= 40 || Math.abs(b.pts.length - last) < last * 0.06) continue;
    last = b.pts.length;
    out.push({ ...finish(b), frame });
  }
  return out;
}

export function evaluateRaw(front: Front, T: number, fields: FrontFields): void {
  evaluateFront(front, T, fields);
}

/** The lines as loose segments (x0, y0, x1, y1 repeated), for readers that only need nearness. */
export function toSegments(l: Polylines): Float32Array {
  const out: number[] = [];
  for (let k = 0; k < l.start.length - 1; k += 1) {
    for (let i = l.start[k]; i < l.start[k + 1] - 1; i += 3) {
      const j = Math.min(l.start[k + 1] - 1, i + 3);
      out.push(l.pts[i * 2], l.pts[i * 2 + 1], l.pts[j * 2], l.pts[j * 2 + 1]);
    }
  }
  return new Float32Array(out);
}
