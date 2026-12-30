/**
 * Lines as evenly spaced points with a smoothed normal: the common ground of
 * every ornament a front can carry (teeth, ticks, hatching, trenches, walls).
 * Works in any plane: screen pixels for the 2D map, world units for 3D.
 */
export interface Spaced {
  n: number;
  x: Float32Array;
  y: Float32Array;
  /** Unit normal pointing to the LEFT of the direction of travel (y down): the holder's side. */
  nx: Float32Array;
  ny: Float32Array;
  state: Uint8Array;
  /** Index of the source vertex at or before each point. */
  src: Uint32Array;
  closed: boolean;
  length: number;
}

/** `xy`: x, y per vertex; `from`..`to` (exclusive) is one line; `smooth` is the normal's half window in points. */
export function respace(xy: Float32Array, state: Uint8Array | null, from: number, to: number, step: number, smooth: number): Spaced {
  let length = 0;
  for (let i = from + 1; i < to; i += 1) length += Math.hypot(xy[i * 2] - xy[i * 2 - 2], xy[i * 2 + 1] - xy[i * 2 - 1]);
  const n = Math.max(2, Math.floor(length / step) + 1);
  const gap = length / (n - 1);
  const x = new Float32Array(n), y = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n);
  const st = new Uint8Array(n), src = new Uint32Array(n);
  let i = from, done = 0, seg = Math.hypot(xy[i * 2 + 2] - xy[i * 2], xy[i * 2 + 3] - xy[i * 2 + 1]);
  for (let k = 0; k < n; k += 1) {
    const want = Math.min(length, k * gap);
    while (i < to - 2 && done + seg < want) {
      done += seg;
      i += 1;
      seg = Math.hypot(xy[i * 2 + 2] - xy[i * 2], xy[i * 2 + 3] - xy[i * 2 + 1]);
    }
    const t = seg > 0 ? Math.min(1, (want - done) / seg) : 0;
    x[k] = xy[i * 2] + (xy[i * 2 + 2] - xy[i * 2]) * t;
    y[k] = xy[i * 2 + 1] + (xy[i * 2 + 3] - xy[i * 2 + 1]) * t;
    st[k] = state ? state[i] : 0;
    src[k] = i;
  }
  const closed = n > 8 && Math.hypot(x[0] - x[n - 1], y[0] - y[n - 1]) < gap * 0.6;
  const at = (k: number) => (closed ? (k + (n - 1) * 2) % (n - 1) : Math.max(0, Math.min(n - 1, k)));
  for (let k = 0; k < n; k += 1) {
    const a = at(k - smooth), b = at(k + smooth);
    const dx = x[b] - x[a], dy = y[b] - y[a], d = Math.hypot(dx, dy) || 1;
    nx[k] = dy / d;
    ny[k] = -dx / d;
  }
  return { n, x, y, nx, ny, state: st, src, closed, length };
}
