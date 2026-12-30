/**
 * The held-ground field for a time T, as pure computation (no DOM): the time
 * fields from front.ts, a light smoothing for rendering, the front seams and
 * each territory's held share. Runs in the field worker (field.worker.ts),
 * and on the main thread only as a fallback.
 */
import { createFields, evaluateFront, heldShare, type Front, type FrontFields } from './front';
import { extendFields, frontlineGrid, phaseLines, toSegments, traceFront, type Frontline } from './frontline';

export interface FieldResult {
  front: Front;
  fields: FrontFields;
  T: number;
  /** The line of control as chained lines, with its state and its earlier positions. */
  frontline: Frontline;
  /** Front segments in simulation coordinates: x0,y0,x1,y1 repeated. */
  seams: Float32Array;
  /** Share of each territory held by the other side, 0..1, for the Situation panel. */
  occupiedShare: Record<string, number>;
  /** The fields already interleaved for the GPU (made by the worker): RGBA32F and RGBA8. */
  packed?: { fields: Float32Array; pale: Uint8Array };
}

/**
 * A 3x3 box filter over a time field (rendering only; the data and the tests
 * use exact values). It rounds the cell-sized steps out of the contour so the
 * front reads as a smooth line, as in the reference maps.
 */
export function smoothField(front: Front, f: Float32Array, tmp: Float32Array): void {
  const { w, h } = front;
  tmp.set(f);
  for (let y = 1; y < h - 1; y += 1) {
    const r = y * w;
    for (let x = 1; x < w - 1; x += 1) {
      const i = r + x;
      f[i] = (tmp[i - w - 1] + tmp[i - w] + tmp[i - w + 1] + tmp[i - 1] + tmp[i] + tmp[i + 1] + tmp[i + w - 1] + tmp[i + w] + tmp[i + w + 1]) / 9;
    }
  }
}

let smoothTmp: Float32Array | null = null;
/** The fields as the renderers use them: continued past coasts and borders, then lightly smoothed. */
function prepare(front: Front, T: number, fields: FrontFields): void {
  if (!smoothTmp || smoothTmp.length !== fields.E.length) smoothTmp = new Float32Array(fields.E.length);
  evaluateFront(front, T, fields);
  extendFields(frontlineGrid(front), fields);
  for (const f of [fields.E, fields.A, fields.P, fields.Q]) smoothField(front, f, smoothTmp);
}

/** Evaluates everything for T into `fields` (reused), with `tmp` as smoothing scratch. */
export function computeFieldInto(front: Front, T: number, fields: FrontFields, tmp: Float32Array): FieldResult {
  evaluateFront(front, T, fields);
  const share = heldShare(front, fields); // before the fields are continued past the border
  const grid = frontlineGrid(front);
  extendFields(grid, fields);
  for (const f of [fields.E, fields.A, fields.P, fields.Q]) smoothField(front, f, tmp);
  const occupiedShare: Record<string, number> = {};
  for (const [id, s] of Object.entries(share)) occupiedShare[id] = Math.max(s.empire, s.allied);
  const now = traceFront(front, grid, fields);
  const frontline = { now, phases: phaseLines(front, grid, T, fields, prepare) };
  return { front, fields, T, frontline, seams: toSegments(now), occupiedShare };
}

export { createFields };
