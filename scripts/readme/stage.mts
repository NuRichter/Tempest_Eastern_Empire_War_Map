/**
 * A film stage for the README recordings.
 *
 * Real-time screen capture drops frames: the old recordings ran at 3 to 12 fps.
 * Here the page runs on a virtual clock instead. Every requestAnimationFrame,
 * timer, Date, performance.now and CSS animation advances by exactly one film
 * frame, the picture is taken, and only then does time move on. However long a
 * frame takes to render, the film plays back evenly.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer, { type Browser, type CDPSession, type Page } from 'puppeteer';

export const ROOT = join(import.meta.dirname, '..', '..');

/** Runs in the page before any of its scripts. */
function installVirtualClock(): void {
  const w = window as unknown as Record<string, unknown>;
  const raf = window.requestAnimationFrame.bind(window);
  const realNow = performance.now.bind(performance);
  const realDate = Date.now.bind(Date);
  const epoch = realDate() - realNow();
  let held = false;
  let starting = false;
  let now = realNow();
  let seq = 1;
  let frames = new Map<number, FrameRequestCallback>();
  const timers = new Map<number, { at: number; every: number | null; run: () => void }>();
  const anims = new Map<Animation, number>();
  const over = new WeakSet<Animation>();

  performance.now = () => now;
  Date.now = () => Math.round(epoch + now);
  window.requestAnimationFrame = (cb) => { frames.set(seq, cb); return seq++; };
  window.cancelAnimationFrame = (id) => { frames.delete(id); };
  const add = (run: unknown, ms: unknown, every: boolean, args: unknown[]) => {
    const wait = Math.max(0, Number(ms) || 0);
    timers.set(seq, { at: now + wait, every: every ? Math.max(4, wait) : null, run: () => { if (typeof run === 'function') run(...args); } });
    return seq++;
  };
  window.setTimeout = ((run: unknown, ms?: unknown, ...args: unknown[]) => add(run, ms, false, args)) as typeof window.setTimeout;
  window.setInterval = ((run: unknown, ms?: unknown, ...args: unknown[]) => add(run, ms, true, args)) as typeof window.setInterval;
  window.clearTimeout = window.clearInterval = ((id?: number) => { if (id !== undefined) timers.delete(id); }) as typeof window.clearTimeout;

  const guard = (run: () => void) => { try { run(); } catch (e) { console.error(e); } };
  const turn = () => {
    for (const [id, t] of [...timers].filter(([, t]) => t.at <= now).sort((a, b) => a[1].at - b[1].at)) {
      if (!timers.has(id)) continue;
      if (t.every === null) timers.delete(id); else t.at = now + t.every;
      guard(t.run);
    }
    const due = frames;
    frames = new Map();
    for (const cb of due.values()) guard(() => cb(now));
  };
  /**
   * CSS animations and transitions follow the virtual clock too. A finished one
   * that keeps its last state is still listed, and must not start over.
   */
  const holdAnimations = (dt: number) => {
    for (const a of document.getAnimations()) {
      if (over.has(a)) continue;
      const at = anims.get(a);
      if (at === undefined) {
        if (a.playState === 'finished') { over.add(a); continue; }
        const from = starting ? Number(a.currentTime ?? 0) : 0;
        a.pause();
        anims.set(a, from);
        a.currentTime = from;
        continue;
      }
      const end = Number(a.effect?.getComputedTiming().endTime ?? Infinity);
      const next = at + dt;
      if (next >= end) { a.finish(); anims.delete(a); over.add(a); } else { anims.set(a, next); a.currentTime = next; }
    }
  };
  const live = () => { if (!held) { now = realNow(); turn(); } raf(live); };
  raf(live);

  w.__film = {
    hold: () => { held = true; starting = true; holdAnimations(0); starting = false; },
    step: (dt: number) => new Promise<void>((done) => raf(() => {
      now += dt;
      holdAnimations(dt);
      turn();
      holdAnimations(0);
      raf(() => done());
    })),
  };
}

export interface Shot {
  width: number;
  height: number;
  query?: string;
  locale?: string;
  prefs?: Record<string, unknown>;
  css?: string;
  /** Rendering pixel ratio. 1.5 keeps text crisp after the downscale. */
  ratio?: number;
}

export class Stage {
  private constructor(private server: ChildProcess, private browser: Browser, private origin: string) {}

  static async open(): Promise<Stage> {
    const port: number = await new Promise((res) => {
      const s = createServer();
      s.listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => res(p)); });
    });
    const server = spawn(process.execPath, [join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-p', String(port), '-H', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const origin = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 60 && !(await fetch(origin).then((r) => r.ok, () => false)); i++) await sleep(500);
    const angle = process.platform === 'win32' ? 'd3d11' : 'default';
    const browser = await puppeteer.launch({ headless: true, protocolTimeout: 240000, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', `--use-angle=${angle}`, '--hide-scrollbars', '--force-color-profile=srgb'] });
    return new Stage(server, browser, origin);
  }

  async page({ width, height, query = '', locale = 'en', prefs = {}, css, ratio = 1 }: Shot): Promise<Film> {
    const page = await this.browser.newPage();
    await page.setBypassCSP(true);
    await page.setViewport({ width, height, deviceScaleFactor: ratio });
    await page.evaluateOnNewDocument((p: Record<string, unknown>, l: string) => {
      localStorage.setItem('tempest-atlas.preferences.v3', JSON.stringify({ state: { tourDone: true, music: false, graphics: 'high', themeCursor: false, reducedMotion: 'full', ...p }, version: 3 }));
      localStorage.setItem('tempest-atlas.locale.v1', JSON.stringify({ state: { locale: l, chosen: true }, version: 0 }));
    }, prefs, locale);
    await page.evaluateOnNewDocument('globalThis.__name ??= (f) => f'); // tsx marks function names, the page has no such helper
    await page.evaluateOnNewDocument(installVirtualClock);
    page.on('pageerror', (e) => console.error('page error:', (e as Error).message));
    await page.goto(`${this.origin}/?${query}`, { waitUntil: 'networkidle2', timeout: 90000 });
    await page.waitForFunction('Boolean(window.__atlasClock)', { timeout: 60000 });
    if (css) await page.addStyleTag({ content: css });
    return new Film(page, await page.createCDPSession());
  }

  async close(): Promise<void> {
    await this.browser.close();
    this.server.kill();
  }
}

export class Film {
  private n = 0;
  private dir = '';
  constructor(readonly page: Page, private cdp: CDPSession) {}

  /** Frames go to a fresh folder. */
  into(dir: string): this {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    this.dir = dir;
    this.n = 0;
    return this;
  }

  /** Carries on after the frames already in the folder. */
  append(dir: string): this {
    this.dir = dir;
    this.n = readdirSync(dir).length;
    return this;
  }

  hold(): Promise<void> { return this.page.evaluate('window.__film.hold()') as Promise<void>; }
  seek(frame: number): Promise<void> { return this.page.evaluate(`window.__atlasClock.seek(${frame})`) as Promise<void>; }
  run<T>(js: string): Promise<T> { return this.page.evaluate(js) as Promise<T>; }

  async step(dt: number): Promise<void> { await this.page.evaluate(`window.__film.step(${dt})`); }

  /** Lets real time pass (tiles, workers, decoders) without moving the film. */
  async settle(ms: number): Promise<void> {
    const until = Date.now() + ms;
    while (Date.now() < until) { await this.step(0); await sleep(40); }
  }

  async shoot(): Promise<void> {
    const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
    await writeFile(join(this.dir, `${String(this.n++).padStart(5, '0')}.png`), Buffer.from(data, 'base64'));
  }

  /** Records `seconds` of film. `before` may move the scene before each frame (k counts from 0, u runs 0 to 1). */
  async roll(seconds: number, fps: number, before?: (k: number, u: number) => Promise<void> | void): Promise<void> {
    const total = Math.round(seconds * fps);
    for (let k = 0; k < total; k++) {
      await before?.(k, total > 1 ? k / (total - 1) : 0);
      await this.step(1000 / fps);
      await this.shoot();
    }
  }

  close(): Promise<void> { return this.page.close(); }
}
