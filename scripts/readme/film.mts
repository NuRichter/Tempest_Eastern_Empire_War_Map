/**
 * Records the README films from a local production build.
 *
 *   npm run build
 *   npx tsx scripts/readme/film.mts <frames-dir> [clip,clip,...]
 *
 * Frames land as PNG in <frames-dir>/<clip>. scripts/readme/encode.py turns
 * them into the animated WebP files under assets/readme/motion.
 * Set PUPPETEER_EXECUTABLE_PATH to use an installed Chrome.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { simToLngLat } from '../../src/lib/coords.ts';
import { ROOT, Stage, type Film } from './stage.mts';

const FPS = 30;
const out = process.argv[2];
if (!out) throw new Error('usage: film.mts <frames-dir> [clips]');
const wanted = process.argv[3]?.split(',');
const places = new Map((JSON.parse(readFileSync(join(ROOT, 'public/data/places.json'), 'utf8')) as { id: string; x: number; y: number }[]).map((p) => [p.id, p]));
const at = (id: string) => { const p = places.get(id); if (!p) throw new Error(`no place ${id}`); return p; };

/** Only the picture: no bars, panels or buttons. */
const BARE = `main > :not(div.relative), main > div.relative > :not(:has(canvas)), [role=region] button, .maplibregl-control-container { display: none !important; }
  [role=region] > div:not(:has(canvas)):not(.maplibregl-map) { visibility: hidden !important; }`;
const QUIET = { panelOpen: false, railOpen: false, showMinimap: false };

const ease = (u: number) => u * u * (3 - 2 * u);
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

/** A monotone curve through [second, frame] keys: the pace changes without a jolt. */
function pace(keys: [number, number][]): (s: number) => number {
  const n = keys.length;
  const d = keys.slice(1).map(([s, f], i) => (f - keys[i][1]) / (s - keys[i][0]));
  const m = keys.map((_, i) => (i === 0 || i === n - 1 ? (i === 0 ? d[0] : d[n - 2]) : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (s) => {
    let i = 0;
    while (i < n - 2 && s > keys[i + 1][0]) i++;
    const [s0, f0] = keys[i], [s1, f1] = keys[i + 1], h = s1 - s0, u = Math.min(1, Math.max(0, (s - s0) / h));
    return (1 + 2 * u) * (1 - u) ** 2 * f0 + u * (1 - u) ** 2 * h * m[i] + u * u * (3 - 2 * u) * f1 + u * u * (u - 1) * h * m[i + 1];
  };
}

const look = (f: Film, x: number, y: number, zoom: number) => { const c = simToLngLat(x, y); return f.run(`window.__atlasMap.jumpTo({ center: [${c.lng}, ${c.lat}], zoom: ${zoom} })`); };

/** The flat map with a fixed camera while the war runs along `keys`. */
async function front(stage: Stage, dir: string, o: { x: number; y: number; zoom: number; keys: [number, number][]; css?: string; width?: number; height?: number }): Promise<void> {
  const f = await stage.page({ width: o.width ?? 960, height: o.height ?? 540, ratio: 1.5, query: `frame=${Math.round(o.keys[0][1])}`, locale: 'id', prefs: QUIET, css: o.css ?? BARE });
  await sleep(1500);
  await look(f, o.x, o.y, o.zoom);
  await sleep(3500);
  f.into(dir);
  await f.hold();
  const T = pace(o.keys);
  const seconds = o.keys[o.keys.length - 1][0];
  await f.seek(T(0));
  await f.settle(1200);
  await f.roll(seconds, FPS, (k) => f.seek(T(k / FPS)));
  await f.close();
}

const clips: Record<string, (stage: Stage, dir: string) => Promise<void>> = {
  /** From the atlas, through the clouds, to the front rank of 700,000. Starts and ends inside the clouds, so it loops. */
  async dive(stage, dir) {
    const f = await stage.page({ width: 1280, height: 720, query: 'frame=6246', locale: 'id', prefs: { ...QUIET, view3d: true }, css: BARE });
    await sleep(5000);
    const WX = 100, WZ = (100 * 2035) / 2641;
    const camp = at('imperial-infantry-camp');
    const x = (camp.x - 0.5) * WX, z = (camp.y - 0.5) * WZ;
    const camera = (dx: number, dy: number, dz: number, tx = x, tz = z) => f.run(`(() => { const a = window.__atlas3d; a.controls.target.set(${tx}, 0.5, ${tz}); a.camera.position.set(${tx + dx}, ${0.5 + dy}, ${tz + dz}); a.controls.update(); })()`);
    const mode = () => f.run<string>('window.__atlas3d.field().mode');
    const press = (icon: string) => f.run(`document.querySelector('.lucide-${icon}').closest('button').click()`);
    /** Under the clouds: wait in real time for the ground to be built, the film stands still. */
    const land = async () => { for (let k = 0; k < 600 && (await mode()) === 'in'; k++) { await f.step(0.5); await sleep(40); } };
    await camera(-4, 14, 16);
    await f.hold();
    // One unrecorded round trip, so the film can open in the clouds it closes in.
    await press('swords');
    for (let k = 0; k < 45; k++) await f.step(1000 / FPS);
    await land();
    for (let k = 0; k < 60; k++) await f.step(1000 / FPS);
    await press('arrow-up-from-line');
    for (let k = 0; k < 90 && (await mode()) !== 'atlas'; k++) await f.step(1000 / FPS);
    f.into(dir);
    const path = (u: number) => { const e = ease(u); return camera(mix(13, -3, e), mix(30, 12, e), mix(33, 15, e), mix(x + 5, x, e), mix(z - 6, z, e)); };
    await path(0);
    await f.roll(4.2, FPS, (_, u) => path(u));
    await press('swords');
    await f.roll(1.3, FPS);
    await land();
    await f.roll(4.6, FPS);
    await press('eye');
    await f.roll(4.4, FPS);
    await press('arrow-up-from-line');
    for (let k = 0; k < 60 && (await mode()) !== 'atlas'; k++) { await f.step(1000 / FPS); await f.shoot(); }
    await f.close();
  },

  /** The whole war on the flat map, slower where it is decided. */
  async war(stage, dir) {
    await front(stage, dir, {
      x: 0.676, y: 0.474, zoom: 3.28, width: 1280, height: 720,
      css: `main > header, main > div.relative > :not(:has(canvas)), .maplibregl-control-container, [role=region] button { display: none !important; }`,
      keys: [[0, 2640], [1, 3000], [3.2, 5640], [5, 5960], [7.4, 6262], [8.6, 6300], [10, 7480], [12.6, 7760], [13.8, 8410], [17.6, 8532], [18.4, 8560]],
    });
  },

  async 'front-gate'(stage, dir) { await front(stage, dir, { x: 0.666, y: 0.441, zoom: 4.4, keys: [[0, 5880], [2.2, 6080], [4.6, 6264], [6.2, 6278], [8, 6330]] }); },
  async 'front-split'(stage, dir) { await front(stage, dir, { x: 0.672, y: 0.5, zoom: 4.05, keys: [[0, 5560], [1.6, 5770], [5.6, 6150], [7, 6230]] }); },
  async 'front-pocket'(stage, dir) { await front(stage, dir, { x: 0.664, y: 0.525, zoom: 4.15, keys: [[0, 7660], [1.4, 7695], [5.6, 7770], [7, 7830]] }); },
  async 'front-night'(stage, dir) { await front(stage, dir, { x: 0.733, y: 0.421, zoom: 5.5, keys: [[0, 8440], [2, 8462], [6.4, 8504], [8, 8530]] }); },

  /** Two takes from the film: the war begins, and the long night. */
  async cinema(stage, dir) {
    let first = true;
    for (const [frame, skip, seconds] of [[6257, 1.2, 5.6], [8474, 0.6, 6.2]] as const) {
      const f = await stage.page({ width: 1280, height: 720, query: `frame=${frame}&view=cinematic`, locale: 'id', prefs: { cinema3d: true, autoTiming: true }, css: 'button[aria-label*="sinematik"] { display: none !important; }' });
      await sleep(5000);
      if (first) f.into(dir); else f.append(dir);
      first = false;
      await f.hold();
      await f.page.keyboard.press('Enter');
      await f.step(33);
      for (let k = 0; k < 11; k++) { await f.run('window.__atlasClock.pause()'); for (let j = 0; j < 30; j++) await f.step(33.3); await sleep(150); }
      await f.seek(frame);
      await f.run('window.__atlasClock.play()');
      for (let k = 0; k < skip * FPS; k++) await f.step(1000 / FPS);
      await f.roll(seconds, FPS);
      await f.close();
    }
  },

  /** The tour: the spotlight glides from one control to the next. */
  async tour(stage, dir) {
    const f = await stage.page({ width: 1024, height: 640, ratio: 1.5, query: 'tour=1', locale: 'id', prefs: { panelOpen: true } });
    await sleep(6000);
    f.into(dir);
    await f.hold();
    await f.settle(600);
    for (let s = 0; s < 18; s++) {
      await f.roll(0.9, FPS);
      await f.roll(0.5, 10);
      if (s < 17) await f.page.keyboard.press('ArrowRight');
      if (s < 17) await f.settle(200);
    }
    await f.close();
  },

  /** One still per language, and one per theme. encode.py makes the transitions. */
  async stills(stage, dir) {
    let first = true;
    const shots: [string, string][] = [['id', 'dark'], ['ja', 'dark'], ['ko', 'dark'], ['zh-Hans', 'dark'], ['ar', 'dark'], ['ru', 'dark'], ['es', 'dark'], ['hi', 'dark'], ['th', 'dark'], ['el', 'dark'], ['id', 'light']];
    for (const [locale, uiTheme] of shots) {
      const f = await stage.page({ width: 1024, height: 640, ratio: 1.5, query: 'frame=7707', locale, prefs: { panelOpen: true, uiTheme } });
      await sleep(4500);
      if (first) f.into(dir); else f.append(dir);
      first = false;
      await f.hold();
      await f.settle(600);
      await f.shoot();
      await f.close();
    }
  },
};

const stage = await Stage.open();
try {
  for (const [name, record] of Object.entries(clips)) {
    if (wanted && !wanted.includes(name)) continue;
    const t = Date.now();
    await record(stage, join(out, name));
    console.log(`${name.padEnd(13)} ${((Date.now() - t) / 1000).toFixed(0)} s`);
  }
} finally {
  await stage.close();
}
process.exit(0);
