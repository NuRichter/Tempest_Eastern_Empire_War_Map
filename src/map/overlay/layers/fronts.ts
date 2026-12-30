import { simToLngLat } from '@/lib/coords';
import { FACTION_COLOR } from '@/lib/palette';
import { territoryControlAt } from '@/simulation/resolver';
import { getField } from '@/map/field/fieldStore';
import { ADVANCE, DUG_IN, RETREAT, type Polylines } from '@/map/field/frontline';
import { respace, type Spaced } from '@/map/field/polyline';
import { type DrawContext, haloText, textWidth } from '@/map/overlay/context';
import { translate } from '@/i18n';

type ToScreen = (x: number, y: number) => { sx: number; sy: number; occluded: boolean };

/** Darker shades of the side colours: a line has to read on its own side's fill. */
const INK = { empire: '#5d0f0b', allied: '#0c4a37' } as const;
const STEP = 3; // px between resampled points

/** One line on the screen, cut to the visible part. */
interface ScreenLine { s: Spaced; empire: boolean }

function toScreenLines(dc: DrawContext, lines: Polylines, toScreen: ToScreen, step = STEP): ScreenLine[] {
  const out: ScreenLine[] = [];
  const pad = 60;
  for (let l = 0; l < lines.start.length - 1; l += 1) {
    const a = lines.start[l], b = lines.start[l + 1];
    const xy = new Float32Array((b - a) * 2);
    const st = new Uint8Array(b - a);
    let n = 0;
    const flush = () => {
      if (n > 2) {
        const s = respace(xy, st, 0, n, step, 3);
        if (s.length > 10) out.push({ s, empire: lines.side[l] === 1 });
      }
      n = 0;
    };
    for (let i = a; i < b; i += 1) {
      const p = toScreen(lines.pts[i * 2], lines.pts[i * 2 + 1]);
      if (p.occluded || p.sx < -pad || p.sy < -pad || p.sx > dc.width + pad || p.sy > dc.height + pad) { flush(); continue; }
      xy[n * 2] = p.sx; xy[n * 2 + 1] = p.sy; st[n] = lines.state[i]; n += 1;
    }
    flush();
  }
  return out;
}

/** The line shifted `off` px towards the holder (positive) or the enemy (negative). */
function traceOffset(ctx: CanvasRenderingContext2D, s: Spaced, off: number, keep?: (k: number) => boolean): void {
  let open = false;
  for (let k = 0; k < s.n; k += 1) {
    if (keep && !keep(k)) { open = false; continue; }
    const x = s.x[k] + s.nx[k] * off, y = s.y[k] + s.ny[k] * off;
    if (open) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
    open = true;
  }
}

/** A small stable hash for breaks in the rear lines. */
const jitter = (v: number, seed: number) => {
  const h = Math.imul(v ^ (seed * 7919), 2654435761) >>> 0;
  return (h >>> 8) / 16777215;
};

const dayText = (f: number) => {
  const d = Math.floor(f / 144) - 43;
  return `D${d < 0 ? '-' : '+'}${String(Math.abs(d)).padStart(2, '0')}`;
};

/**
 * Fronts in the manner of the situation maps of the Second World War. The
 * trace is the contour of the held-ground field (frontline.ts), so everything
 * here is RECONSTRUCTED; the ornaments only say what that line is doing:
 *
 *   main line of resistance   two inks back to back: the holder's and the enemy's
 *   closed teeth              the holder is attacking, teeth towards the enemy
 *   comb of short ticks       dug in: a fortified line that has not moved
 *   open teeth, broken line   giving ground
 *   second and third line     support trenches and the reserve line behind it
 *   diagonal strokes          no man's land
 *   dashed, dated             phase lines: where the front stood half a day apart
 *   broad arrows              the axis of an advance, where a long stretch gains
 */
export function drawFronts(dc: DrawContext, toScreen: ToScreen): void {
  if (!dc.prefs.layers.occupation) return;
  const front = getField()?.frontline;
  if (!front || front.now.pts.length === 0) return;
  const { ctx } = dc;
  // Ornaments grow with the map, from a plain seam on the whole world to full detail over a theatre.
  const k = Math.max(0, Math.min(1, (dc.zoom - 1.9) / 2.9));
  const u = 0.8 + k * 0.75; // unit of ornament size
  const lines = toScreenLines(dc, front.now, toScreen);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (dc.zoom > 2.1) drawPhases(dc, toScreen, k);

  for (const { s, empire } of lines) {
    const own = empire ? INK.empire : INK.allied;
    const foe = empire ? INK.allied : INK.empire;
    const bright = empire ? FACTION_COLOR.empire : FACTION_COLOR.tempest;

    if (dc.zoom > 2.35) {
      // No man's land: short diagonal strokes on the enemy's side.
      ctx.beginPath();
      for (let i = 2; i < s.n - 2; i += 2) {
        const x = s.x[i] - s.nx[i] * 3 * u, y = s.y[i] - s.ny[i] * 3 * u;
        const tx = -s.ny[i], ty = s.nx[i];
        const len = (5 + 4 * jitter(s.src[i], 3)) * u;
        ctx.moveTo(x, y);
        ctx.lineTo(x - (s.nx[i] * 0.8 - tx * 0.6) * len, y - (s.ny[i] * 0.8 - ty * 0.6) * len);
      }
      ctx.strokeStyle = foe;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = 0.7;
      ctx.stroke();

      // Support line with traverses, then the reserve line: only where the front has settled.
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = own;
      ctx.lineWidth = 1 * u;
      ctx.beginPath();
      traceOffset(ctx, s, 8 * u, (i) => s.state[i] !== ADVANCE && jitter(s.src[i] >> 4, 1) > 0.16);
      ctx.stroke();
      ctx.beginPath();
      for (let i = 4; i < s.n - 4; i += 5) {
        if (s.state[i] === ADVANCE || jitter(s.src[i] >> 3, 5) < 0.45) continue;
        // Communication trenches between the first and the second line.
        ctx.moveTo(s.x[i] + s.nx[i] * 2 * u, s.y[i] + s.ny[i] * 2 * u);
        ctx.lineTo(s.x[i + 1] + s.nx[i + 1] * 5 * u, s.y[i + 1] + s.ny[i + 1] * 5 * u);
        ctx.lineTo(s.x[i] + s.nx[i] * 8 * u, s.y[i] + s.ny[i] * 8 * u);
      }
      ctx.lineWidth = 0.7 * u;
      ctx.globalAlpha = 0.6;
      ctx.stroke();
      if (dc.zoom > 3) {
        ctx.beginPath();
        traceOffset(ctx, s, 15 * u, (i) => s.state[i] === DUG_IN && jitter(s.src[i] >> 5, 2) > 0.3);
        ctx.setLineDash([7 * u, 3 * u, 1.5 * u, 3 * u]);
        ctx.lineWidth = 0.9 * u;
        ctx.globalAlpha = 0.55;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
    }

    // The main line: pale casing, the enemy's ink outside, the holder's inside.
    ctx.beginPath();
    traceOffset(ctx, s, 0);
    ctx.strokeStyle = dc.theme.seam;
    ctx.lineWidth = 5.2 * u;
    ctx.globalAlpha = 0.9;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    traceOffset(ctx, s, -1.3 * u);
    ctx.strokeStyle = foe;
    ctx.lineWidth = 1.1 * u;
    ctx.stroke();
    const giving = (i: number) => s.state[i] === RETREAT && (i >> 2) % 3 === 2;
    ctx.beginPath();
    traceOffset(ctx, s, 1.1 * u, (i) => !giving(i));
    ctx.strokeStyle = own;
    ctx.lineWidth = 2.2 * u;
    ctx.stroke();

    if (dc.zoom > 2) {
      // Teeth and ticks on the enemy's side.
      const pitch = Math.max(3, Math.round((9 * u) / STEP));
      const solid = new Path2D(), open = new Path2D(), comb = new Path2D();
      for (let i = pitch; i < s.n - pitch; i += pitch) {
        const x = s.x[i], y = s.y[i], nx = s.nx[i], ny = s.ny[i], tx = -ny, ty = nx;
        if (s.state[i] === DUG_IN) {
          for (const o of [-0.25, 0.25]) {
            const bx = x + tx * o * pitch * STEP, by = y + ty * o * pitch * STEP;
            comb.moveTo(bx - nx * 1.6 * u, by - ny * 1.6 * u);
            comb.lineTo(bx - nx * 5 * u, by - ny * 5 * u);
          }
          continue;
        }
        const p = s.state[i] === ADVANCE ? solid : open;
        const h = (s.state[i] === ADVANCE ? 7.5 : 5.5) * u, w = 3.1 * u;
        p.moveTo(x + tx * w - nx * 1.6 * u, y + ty * w - ny * 1.6 * u);
        p.lineTo(x - nx * h, y - ny * h);
        p.lineTo(x - tx * w - nx * 1.6 * u, y - ty * w - ny * 1.6 * u);
      }
      ctx.lineWidth = 1.2 * u;
      ctx.strokeStyle = own;
      ctx.stroke(comb);
      ctx.fillStyle = bright;
      ctx.fill(solid);
      ctx.lineWidth = 0.9 * u;
      ctx.stroke(solid);
      ctx.fillStyle = dc.theme.seam;
      ctx.fill(open);
      ctx.stroke(open);
    }
  }
  if (dc.zoom > 2.2) for (const { s, empire } of lines) drawThrusts(ctx, s, empire, u, dc.theme.seam);
  ctx.restore();
}

/** Broad arrows across long stretches that are gaining ground. */
function drawThrusts(ctx: CanvasRenderingContext2D, s: Spaced, empire: boolean, u: number, casing: string): void {
  const need = Math.round((46 * u) / STEP);
  let run = 0;
  let sinceLast = 1e9;
  for (let i = 0; i <= s.n; i += 1) {
    sinceLast += 1;
    if (i < s.n && s.state[i] === ADVANCE) { run += 1; if (run < need) continue; }
    else { run = 0; continue; }
    if (sinceLast < need * 1.6) continue;
    const c = i - (need >> 1);
    // Average direction over the stretch: the axis, not a single notch.
    let nx = 0, ny = 0;
    for (let j = i - need + 1; j <= i; j += 1) { nx += s.nx[j]; ny += s.ny[j]; }
    const d = Math.hypot(nx, ny);
    if (d < need * 0.55) continue;
    nx /= d; ny /= d;
    const tx = -ny, ty = nx;
    const L = 40 * u;
    const at = (f: number, w: number): [number, number] => [s.x[c] - nx * (f * L) + tx * w * u, s.y[c] - ny * (f * L) + ty * w * u];
    ctx.beginPath();
    ctx.moveTo(...at(-0.75, 7.5));
    ctx.quadraticCurveTo(...at(0, 3.2), ...at(0.45, 3.6));
    ctx.lineTo(...at(0.42, 8.5));
    ctx.lineTo(...at(0.95, 0));
    ctx.lineTo(...at(0.42, -8.5));
    ctx.lineTo(...at(0.45, -3.6));
    ctx.quadraticCurveTo(...at(0, -3.2), ...at(-0.75, -7.5));
    ctx.quadraticCurveTo(...at(-0.55, 0), ...at(-0.75, 7.5));
    const [ax, ay] = at(-0.75, 0), [bx, by] = at(0.95, 0);
    const g = ctx.createLinearGradient(ax, ay, bx, by);
    const c0 = empire ? '201,71,61' : '47,158,126';
    g.addColorStop(0, `rgba(${c0},0)`);
    g.addColorStop(0.45, `rgba(${c0},0.85)`);
    g.addColorStop(1, `rgba(${c0},1)`);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.1 * u;
    ctx.strokeStyle = casing;
    ctx.stroke();
    sinceLast = 0;
  }
}

/** Where the line stood at earlier half-days, dated, fading with age. */
function drawPhases(dc: DrawContext, toScreen: ToScreen, k: number): void {
  const { ctx } = dc;
  const phases = getField()!.frontline.phases;
  const size = Math.round((8 + 2 * k) * dc.labelScale);
  phases.forEach((ph, age) => {
    const alpha = 0.85 - age * 0.16;
    for (const { s, empire } of toScreenLines(dc, ph, toScreen, 4)) {
      if (s.length < 26) continue;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      traceOffset(ctx, s, 0);
      ctx.strokeStyle = empire ? INK.empire : INK.allied;
      ctx.setLineDash(age % 2 ? [2, 4] : [8, 4]);
      ctx.lineWidth = 1.3 + k * 0.4;
      ctx.stroke();
      ctx.setLineDash([]);
      if (s.length < 130) continue;
      const hour = Math.round((((ph.frame % 144) + 144) % 144) / 6);
      const text = `${dayText(ph.frame)} ${String(hour).padStart(2, '0')}:00`;
      ctx.font = `700 ${size}px ${dc.fonts.mono}`;
      const w = textWidth(ctx, text), m = s.n >> 1;
      if (!dc.labels.place(s.x[m] - w / 2, s.y[m] - size, w, size + 4)) continue;
      let ang = Math.atan2(s.nx[m], -s.ny[m]);
      if (ang > Math.PI / 2) ang -= Math.PI;
      if (ang < -Math.PI / 2) ang += Math.PI;
      ctx.save();
      ctx.translate(s.x[m], s.y[m]);
      ctx.rotate(ang);
      haloText(ctx, text, -w / 2, size * 0.36, empire ? INK.empire : INK.allied, dc.theme.seam, 4);
      ctx.restore();
    }
  });
  ctx.globalAlpha = 1;
}

/** Labels a territory whose control is changing on a reconstructed basis. */
export function drawControlChangeLabels(dc: DrawContext): void {
  if (!dc.prefs.layers.territories) return;
  const { ctx } = dc;
  for (const t of dc.data.territories) {
    const c = territoryControlAt(t, dc.frame);
    if (!c.previous || c.transition >= 1) continue;
    const reconstructed = c.segment.provenance !== 'CANONICAL';
    if (!reconstructed) continue;
    const p = dc.project(t.labelPoint[0], t.labelPoint[1] + 0.02);
    if (!dc.onScreen(p, 0)) continue;
    const size = Math.round(10 * dc.labelScale);
    ctx.font = `700 ${size}px ${dc.fonts.mono}`;
    const text = translate('RECONSTRUCTED CONTROL CHANGE');
    const w = textWidth(ctx, text);
    ctx.globalAlpha = 0.4 + 0.6 * Math.sin(Math.PI * c.transition);
    haloText(ctx, text, p.sx - w / 2, p.sy, dc.theme.accent, dc.theme.halo, 3);
    ctx.globalAlpha = 1;
    dc.labels.reserve(p.sx - w / 2, p.sy - size, w, size + 4);
  }
}

/** A projector for simulation points: affine in the flat atlas, exact on the globe. */
export function makeProjector(map: { project: (ll: [number, number]) => { x: number; y: number }; getPitch?: () => number }, globe: boolean, fallback: DrawContext['project']) {
  // A tilted camera is a perspective view, not an affine one: project each point.
  if (globe || (map.getPitch?.() ?? 0) > 0.3) return fallback;
  // In the flat projection simulation space maps to the screen affinely
  // (x is linear in longitude, y linear in Mercator y), so three points define it.
  const o = map.project(toLL(0, 0));
  const ex = map.project(toLL(1, 0));
  const ey = map.project(toLL(0, 1));
  return (x: number, y: number) => ({
    sx: o.x + (ex.x - o.x) * x + (ey.x - o.x) * y,
    sy: o.y + (ex.y - o.y) * x + (ey.y - o.y) * y,
    occluded: false,
  });
}

function toLL(x: number, y: number): [number, number] {
  const { lng, lat } = simToLngLat(x, y);
  return [lng, lat];
}
