import { WORLD_H_KM, WORLD_W_KM } from '@/lib/world';

type XY = readonly [number, number];

/**
 * A traced river with the bends its 40 km vertices leave out: up to about 6 km
 * either side, pinned at both ends. The same course as `meander` in
 * scripts/cartography/build_terrain.py, so the drawn river lies on the painted
 * one. `seed` is the river's index in the source file.
 */
export function meander(line: readonly XY[], seed: number): XY[] {
  let pts: XY[] = [...line];
  for (let k = 0; k < 5; k += 1) {
    const next: XY[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      next.push([0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by], [0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by]);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  const km = pts.map(([x, y]): XY => [x * WORLD_W_KM, y * WORLD_H_KM]);
  const s = [0];
  for (let i = 1; i < km.length; i += 1) s.push(s[i - 1] + Math.hypot(km[i][0] - km[i - 1][0], km[i][1] - km[i - 1][1]));
  const total = s[s.length - 1];
  return km.map(([x, y], i): XY => {
    const a = km[Math.max(0, i - 1)], b = km[Math.min(km.length - 1, i + 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1], len = Math.hypot(tx, ty) + 1e-6, d = s[i];
    const off = (Math.sin(d / 6.1 + seed) * 3.4 + Math.sin(d / 2.7 + seed * 2.1) * 1.5 + Math.sin(d / 14.3 + seed * 0.7) * 2.2) * Math.min(1, Math.min(d, total - d) / 25);
    return [(x - (ty / len) * off) / WORLD_W_KM, (y + (tx / len) * off) / WORLD_H_KM];
  });
}
