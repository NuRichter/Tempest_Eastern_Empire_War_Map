/**
 * The battlefield at life size: 1 unit = 1 m, one figure per soldier.
 *
 * The atlas shows the war at 53 km to a unit. When the reader (or the
 * director) goes closer than the atlas can hold, this stage opens under the
 * cloud at the same place, the same hour and the same bearing: real distances,
 * true heights, the recorded numbers as people, the named ones as models.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import type { Dataset } from '@/data/loader';
import { factionKey } from '@/lib/palette';
import { distanceKm, WORLD_H_KM, WORLD_W_KM } from '@/lib/world';
import type { QualityLevel } from '@/perf/quality';

import { textSprite } from '../sprites';
import { Effects, type Emitter } from './effects';
import { createHero, disposeHeroCaches, heroSpec, type HeroModel } from './heroes';
import { forcesNear, layoutField, layoutKey, REACH_KM, type Layout } from './layout';
import { campMesh, trenchMesh, forestMeshes, gateMesh, grassMesh, groundMesh, noiseTexture, portalMesh, skyMaterial, townMeshes } from './scenery';
import { useBattlefield } from './store';
import { EDGE, standAt, type Ground, type GroundSpec } from './terrain';
import { Troops } from './troops';
import { dragonGeometry, UNITS } from './units';

export const LEAVE_ALTITUDE = 9000;

interface Site { x: number; y: number; placeId: string | null }
interface Shot { name: 'crane' | 'dolly' | 'person' | 'overhead' | 'ranks' | 'flank'; t0: number; len: number; person?: string; side: number }

const GRID: Record<QualityLevel, number> = { 0: 321, 1: 449, 2: 641 };
const TREES: Record<QualityLevel, number> = { 0: 9000, 1: 22000, 2: 42000 };
const RATIO: Record<QualityLevel, number> = { 0: 10, 1: 4, 2: 1 };

export class BattleStage {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private worker: Worker | null = null;
  private job = 0;
  private pending: { site: Site; id: number } | null = null;
  site: Site | null = null;
  private ground: Ground | null = null;
  private fixed = new THREE.Group();
  private troops = new Troops();
  private noise = noiseTexture();
  private effects = new Effects(this.noise);
  private heroes = new Map<string, HeroModel & { label: THREE.Sprite; beam: THREE.Mesh | null; x: number; y: number; z: number }>();
  private layout: Layout | null = null;
  private hemi = new THREE.HemisphereLight(0xcfe6ff, 0x4a4030, 1);
  private sun = new THREE.DirectionalLight(0xfff1d6, 3);
  private skyMat = skyMaterial(this.noise);
  private sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 20), this.skyMat);
  private water: THREE.Mesh | null = null;
  private grass: ReturnType<typeof grassMesh> | null = null;
  private dragon: THREE.Mesh | null = null;
  private fall = 1;
  private checked = 0;
  private quality: QualityLevel;
  private shot: Shot | null = null;
  private shotNo = 0;
  private fly: { from: THREE.Vector3; fromT: THREE.Vector3; to: THREE.Vector3; toT: THREE.Vector3; t: number; len: number } | null = null;
  private disposed = false;
  private altitudeShown = -1;
  night = 0;

  constructor(private data: Dataset, private relief: { w: number; h: number; v: Float32Array }, dom: HTMLElement, aspect: number, quality: QualityLevel) {
    this.quality = quality;
    this.camera = new THREE.PerspectiveCamera(38, aspect, 0.3, 90000);
    this.controls = new OrbitControls(this.camera, dom);
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = LEAVE_ALTITUDE * 1.4;
    this.controls.maxPolarAngle = 1.53;
    this.controls.zoomSpeed = 1.7;
    this.controls.zoomToCursor = true;
    this.controls.addEventListener('start', () => { this.fly = null; });
    this.scene.fog = new THREE.FogExp2(0xb8c8d4, 0.00007);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(quality === 2 ? 4096 : 2048);
    this.sun.shadow.bias = -0.0004;
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.sky, this.fixed, this.troops.group, this.effects.group);
  }

  /** The field a dive at (x, y) would open: the nearest place with formations on it, a live battle first. */
  siteFor(x: number, y: number, T: number): Site {
    let best: { s: Site; d: number } | null = null;
    for (const p of this.data.places) {
      if (p.x == null || p.y == null) continue;
      const d = distanceKm(p.x, p.y, x, y);
      if (d > 90) continue;
      const live = this.data.battles.some((b) => b.placeId === p.id && T >= b.startFrame && T <= b.endFrame && b.endFrame - b.startFrame < 144);
      const score = d - (live ? 60 : 0);
      if (best && score >= best.d) continue;
      if (forcesNear(this.data, p.x, p.y, T).length === 0) continue;
      best = { s: { x: p.x, y: p.y, placeId: p.id }, d: score };
    }
    if (best) return best.s;
    const town = this.data.settlements.map((s) => ({ s, d: distanceKm(s.x, s.y, x, y) })).filter((s) => s.d < 60).sort((a, b) => a.d - b.d)[0];
    return town ? { x: town.s.x, y: town.s.y, placeId: null } : { x, y, placeId: null };
  }

  /** Starts building the ground for a site; `ready` tells when it stands. */
  prepare(site: Site, T: number): void {
    const same = (s: Site | null | undefined) => Boolean(s && distanceKm(s.x, s.y, site.x, site.y) < 6);
    if (this.pending ? same(this.pending.site) : same(this.site)) return;
    const layout = layoutField(this.data, site.x, site.y, T);
    const g = this.data.geography as unknown as { rivers: { line: [number, number][] }[]; lakes: { ring: [number, number][] }[]; forests: { ring: [number, number][] }[] };
    const gate = this.data.places.find((p) => p.id === 'dwargon-main-gate');
    const atGate = gate?.x != null && gate.y != null && distanceKm(gate.x, gate.y, site.x, site.y) < REACH_KM;
    const wooded = g.forests.some((f) => { let c = false; const r = f.ring; for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1) if (r[i][1] > site.y !== r[j][1] > site.y && site.x < ((r[j][0] - r[i][0]) * (site.y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; });
    const spec: GroundSpec = {
      x: site.x, y: site.y, mx: WORLD_W_KM * 1000, my: WORLD_H_KM * 1000, relief: this.relief,
      rivers: g.rivers.map((r) => r.line), lakes: g.lakes.map((l) => l.ring),
      forest: wooded ? 0.95 : atGate ? 0.42 : 0.3, field: Math.min(2600, Math.max(620, layout.radius + 130)), cliff: atGate ? 330 : 0,
      n: GRID[this.quality], trees: TREES[this.quality],
    };
    this.job += 1;
    this.pending = { site, id: this.job };
    if (!this.worker) {
      this.worker = new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module', name: 'battlefield-ground' });
      this.worker.onmessage = (e: MessageEvent<{ id: number; ground: Ground }>) => {
        if (this.disposed || !this.pending || e.data.id !== this.pending.id) return;
        const at = this.pending.site;
        this.pending = null;
        this.build(at, e.data.ground);
      };
    }
    this.worker.postMessage({ id: this.job, spec });
  }

  get ready(): boolean {
    return this.site !== null && this.pending === null && this.ground !== null;
  }

  private stand = (x: number, z: number): number => (this.ground ? standAt(this.ground, x, z) : 0);

  private build(site: Site, ground: Ground): void {
    this.clearField();
    this.site = site;
    this.ground = ground;
    const lum = this.relief.v[Math.floor(site.y * this.relief.h) * this.relief.w + Math.floor(site.x * this.relief.w)] ?? 0.1;
    const altitude = Math.max(20, (lum * 65535 - 5243) * 0.1);
    this.troops.setGround(ground);
    this.fixed.add(groundMesh(ground, this.noise, 0, altitude), forestMeshes(ground));
    if (ground.face) {
      const gate = gateMesh();
      gate.position.set(ground.face.x + ground.face.dirX * 30, this.stand(ground.face.x + ground.face.dirX * 60, ground.face.z + ground.face.dirZ * 60) - 2, ground.face.z + ground.face.dirZ * 30);
      gate.rotation.y = Math.atan2(-ground.face.dirX, -ground.face.dirZ);
      this.fixed.add(gate);
    }
    const metres = (x: number, y: number): [number, number] => [(x - site.x) * WORLD_W_KM * 1000, (y - site.y) * WORLD_H_KM * 1000];
    for (const s of this.data.settlements) {
      const [x, z] = metres(s.x, s.y), d = Math.hypot(x, z);
      if (d > 14000 || (ground.face && /dwargon/.test(s.id))) continue;
      if (s.kind === 'labyrinth') {
        const portal = portalMesh();
        // The entrance stands at the edge of the field the camp was pitched on.
        const a = d > 60 ? Math.atan2(z, x) : -Math.PI / 2, r = Math.min(d, 420);
        portal.position.set(Math.cos(a) * r, this.stand(Math.cos(a) * r, Math.sin(a) * r), Math.sin(a) * r);
        this.fixed.add(portal);
      } else this.fixed.add(townMeshes(s.kind === 'capital' ? 620 : 380, this.stand, x, d < 2500 ? z - 2600 : z));
    }
    if (ground.water !== null) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x18353c, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.93 });
      this.water = new THREE.Mesh(new THREE.PlaneGeometry(EDGE * 2, EDGE * 2), mat);
      this.water.rotation.x = -Math.PI / 2;
      this.water.position.y = ground.water;
      this.fixed.add(this.water);
    }
    const tex = new THREE.DataTexture(ground.height, ground.size, ground.size, THREE.RedFormat, THREE.FloatType);
    tex.needsUpdate = true;
    this.grass = grassMesh(tex, ground.half, this.quality === 2 ? 60000 : this.quality === 1 ? 26000 : 8000, 0);
    this.grass.mesh.userData.height = tex;
    this.fixed.add(this.grass.mesh);
    this.layout = null;
    this.checked = -1e9;
  }

  /** Draws the armies up again when the record changes. */
  private sync(T: number, now: number): void {
    if (!this.site || !this.ground || now - this.checked < 300) return;
    this.checked = now;
    const key = layoutKey(this.data, this.site.x, this.site.y, T);
    if (this.layout?.key === key) return;
    const before = this.layout;
    const l = layoutField(this.data, this.site.x, this.site.y, T);
    l.key = key;
    this.layout = l;
    const ratio = RATIO[this.quality];
    this.troops.setBlocks(l.blocks, this.stand, ratio);
    // Formations that were standing a moment ago fall now; older ruins already lie there.
    const stood = new Set(before?.blocks.filter((b) => !b.dead).map((b) => b.force));
    this.fall = before && l.blocks.some((b) => b.dead && stood.has(b.force)) ? 0 : 1;

    const keep = new Set(l.people.map((p) => p.id));
    for (const [id, h] of this.heroes) if (!keep.has(id)) this.dropHero(id, h);
    for (const p of l.people) {
      let h = this.heroes.get(p.id);
      if (!h) {
        const model = createHero(p.id, p.faction);
        const label = textSprite(p.name, factionKey(p.faction) === 'empire' ? '#ffd9d2' : '#d9fff0', 44, 600, 0.026);
        const spec = heroSpec(p.id, p.faction);
        const glow = new THREE.Color(spec.aura ?? (factionKey(p.faction) === 'empire' ? '#ff6a5a' : '#6affc4'));
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
        this.scene.add(model.group, label, beam);
        h = { ...model, label, beam, x: 0, y: 0, z: 0 };
        this.heroes.set(p.id, h);
      }
      h.x = p.x; h.z = p.z; h.y = this.stand(p.x, p.z);
      h.group.position.set(h.x, h.y, h.z);
      h.group.rotation.y = p.rot;
    }

    const emitters: Emitter[] = [], shots: Parameters<Effects['set']>[1] = [];
    const land = l.blocks.filter((b) => UNITS[b.kind].alt === 0);
    const pick = (list: typeof land, i: number) => list[Math.floor(((i * 0.6180339) % 1) * list.length)];
    const E = land.filter((b) => b.cos > 0), A = land.filter((b) => b.cos < 0);
    if (l.fighting && land.length) {
      const span = Math.max(260, ...land.map((b) => Math.abs(b.x)));
      for (let i = 0; i < 64; i += 1) { const x = (((i * 0.6180339) % 1) - 0.5) * span * 1.7, z = (((i * 0.7548776) % 1) - 0.4) * 420; emitters.push({ x, y: this.stand(x, z), z, kind: i % 3 === 0 ? 2 : 0, size: i % 3 === 0 ? 12 : 30 }); }
      if (E.length) for (let i = 0; i < 260; i += 1) {
        const from = pick(E, i), to = A.length ? pick(A, i * 3 + 1) : null, tx = to ? to.x : from.x * 0.6, tz = to ? to.z : -420;
        const empire = i % 4 !== 0 || !to;
        const a = empire ? [from.x, from.z] : [tx, tz], b = empire ? [tx, tz] : [from.x, from.z];
        shots.push({ from: [a[0], this.stand(a[0], a[1]) + 2.4, a[1]], to: [b[0], this.stand(b[0], b[1]) + 1, b[1]], seed: (i * 0.7548776) % 1, color: empire ? new THREE.Color(2.6, 0.8, 0.25) : new THREE.Color(0.3, 1.4, 2.2) });
      }
    }
    for (let i = 0; i < Math.min(40, land.filter((b) => b.dead).length); i += 1) { const b = pick(land.filter((k) => k.dead), i); emitters.push({ x: b.x, y: this.stand(b.x, b.z), z: b.z, kind: 0, size: 24 }, { x: b.x + 4, y: this.stand(b.x + 4, b.z), z: b.z, kind: 1, size: b.kind === 'tank' ? 4 : 1.6 }); }
    const old = this.fixed.getObjectByName('camp') as THREE.InstancedMesh | undefined;
    if (old) { this.fixed.remove(old); old.geometry.dispose(); (old.material as THREE.Material).dispose(); old.dispose(); }
    if (E.length && !l.fighting) {
      const back = Math.max(...E.map((b) => b.z)) + 60, wide = Math.max(...E.map((b) => Math.abs(b.x))), spots: [number, number][] = [];
      for (let r = 0; r < 6; r += 1) for (let x = -wide; x <= wide; x += 15) spots.push([x + (r % 2) * 7, back + r * 17]);
      const camp = campMesh(spots.slice(0, 1400), this.stand);
      camp.name = 'camp';
      this.fixed.add(camp);
      for (let i = 0; i < 14; i += 1) { const x = (((i * 0.618) % 1) - 0.5) * wide * 1.9, z = back + 40; emitters.push({ x, y: this.stand(x, z), z, kind: 1, size: 1.1 }, { x, y: this.stand(x, z) + 2, z, kind: 0, size: 3 }); }
    }
    const dug = this.fixed.getObjectByName('trenches');
    if (dug) { this.fixed.remove(dug); dug.traverse((o) => { const m = o as THREE.InstancedMesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); if (m.isInstancedMesh) m.dispose(); }); }
    const lines = new THREE.Group();
    lines.name = 'trenches';
    for (const side of [E, A]) {
      // Infantry digs in where it stands; chariots and riders do not.
      const foot = side.filter((b) => b.kind !== 'tank' && b.kind !== 'wolf');
      if (foot.length < 6 || side.length !== foot.length) continue;
      const dir = side === E ? 1 : -1, edge = Math.min(...foot.map((b) => b.z * dir - (Math.ceil(UNITS[b.kind].per / UNITS[b.kind].cols) * UNITS[b.kind].step[1]) / 2));
      const wide = Math.max(...foot.filter((b) => b.z * dir < edge + 160).map((b) => Math.abs(b.x))) * 2 + 80;
      lines.add(trenchMesh(wide, (edge - 7) * dir, dir, this.stand), trenchMesh(wide * 0.9, (edge - 40) * dir, dir, this.stand));
    }
    this.fixed.add(lines);
    this.effects.set(emitters, shots);

    // Veldora over the forest, in his own body, when the record has him in the sky.
    const storm = forcesNearSingle(this.data, 'F-DRG-001', this.site, T);
    if (storm && !this.dragon) {
      this.dragon = new THREE.Mesh(dragonGeometry(0, '#17161f', '#2b2140', false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide }));
      this.dragon.scale.setScalar(12);
      this.scene.add(this.dragon);
    } else if (!storm && this.dragon) { this.scene.remove(this.dragon); this.dragon.geometry.dispose(); (this.dragon.material as THREE.Material).dispose(); this.dragon = null; }
    useBattlefield.setState({ placeId: this.site.placeId, people: l.people.map(({ id, name, faction }) => ({ id, name, faction })), strength: l.strength, ratio });
  }

  /** Opens the view high over the field, looking the way the atlas looked. */
  enter(azimuth: number): void {
    const d = 5200, el = 0.72;
    this.controls.target.set(0, this.stand(0, 0), 0);
    this.camera.position.set(Math.sin(azimuth) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(azimuth) * Math.cos(el) * d);
    this.camera.fov = 38;
    this.controls.enabled = true;
    this.controls.update();
    this.shot = null;
    this.shotNo = 0;
    const to = this.view('overview');
    this.glide(to.pos, to.at, 4.5);
  }

  leave(): number {
    this.controls.enabled = false;
    this.fly = null;
    useBattlefield.setState({ focus: null });
    return Math.atan2(this.camera.position.x - this.controls.target.x, this.camera.position.z - this.controls.target.z);
  }

  private view(v: 'overview' | 'line'): { pos: THREE.Vector3; at: THREE.Vector3 } {
    const r = this.layout?.radius ?? 700;
    if (v === 'overview') return { pos: new THREE.Vector3(r * 0.55, r * 0.62 + 60, r * 1.25), at: new THREE.Vector3(0, this.stand(0, 0), -r * 0.12) };
    const y = this.stand(38, 26);
    return { pos: new THREE.Vector3(38, y + 2.2, 26), at: new THREE.Vector3(-30, this.stand(-30, -10) + 1.5, -10) };
  }

  private glide(pos: THREE.Vector3, at: THREE.Vector3, len: number): void {
    this.fly = { from: this.camera.position.clone(), fromT: this.controls.target.clone(), to: pos, toT: at, t: 0, len };
  }

  command(c: NonNullable<ReturnType<typeof useBattlefield.getState>['command']>): void {
    if (c.type === 'view') { const v = this.view(c.view); this.glide(v.pos, v.at, 2.6); useBattlefield.setState({ focus: null }); }
    if (c.type === 'person') {
      const h = this.heroes.get(c.id);
      if (!h) return;
      // On a phone the panel covers the upper half: step back and aim over the head.
      const tall = this.camera.aspect < 0.8;
      const f = this.facing(h, tall ? 7.5 : 4.4, 0.42, 0.1);
      if (tall) f.at.y = h.y + h.height * 1.35;
      this.glide(f.pos, f.at, 2.4);
      useBattlefield.setState({ focus: c.id });
    }
  }

  /** A camera `d` metres in front of someone, turned `turn` radians aside. */
  private facing(h: { x: number; y: number; z: number; height: number; group: THREE.Group }, d: number, turn: number, up: number) {
    const a = h.group.rotation.y + Math.PI + turn, k = Math.max(1, h.height / 1.8);
    const pos = new THREE.Vector3(h.x + Math.sin(a) * d * k, 0, h.z + Math.cos(a) * d * k);
    pos.y = Math.max(this.stand(pos.x, pos.z) + 0.5, h.y + h.height * (0.72 + up));
    return { pos, at: new THREE.Vector3(h.x, h.y + h.height * 0.62, h.z) };
  }

  private direct(now: number, still: boolean): void {
    const r = this.layout?.radius ?? 700;
    if (!this.shot || now - this.shot.t0 > this.shot.len) {
      const people = this.layout?.people ?? [];
      const order: Shot['name'][] = people.length ? ['crane', 'person', 'dolly', 'person', 'flank', 'person', 'ranks', 'person', 'overhead'] : ['crane', 'dolly', 'flank', 'ranks', 'overhead'];
      const name = order[this.shotNo % order.length];
      const nth = Math.floor(this.shotNo / order.length) * order.filter((o) => o === 'person').length + order.slice(0, this.shotNo % order.length).filter((o) => o === 'person').length;
      this.shot = { name, t0: now, len: name === 'crane' ? 6500 : name === 'overhead' ? 5000 : 4600, person: name === 'person' ? people[nth % people.length].id : undefined, side: this.shotNo % 2 ? 1 : -1 };
      this.shotNo += 1;
      useBattlefield.setState({ focus: this.shot.person ?? null });
    }
    const s = this.shot, k = still ? 0.6 : (now - s.t0) / s.len, e = k * k * (3 - 2 * k);
    const pos = this.camera.position, at = this.controls.target;
    const mix = THREE.MathUtils.lerp;
    let fov = 38;
    if (s.name === 'crane') { pos.set(mix(r * 0.9, 60, e), mix(r * 0.8 + 200, 26, e), mix(r * 1.5, 190, e)); at.set(0, 4, mix(-r * 0.2, -40, e)); }
    else if (s.name === 'dolly') { const x = s.side * mix(110, -70, k); pos.set(x, 0, 12); pos.y = this.stand(x, 12) + 1.9; at.set(x - s.side * 60, pos.y + 0.4, 46); fov = 34; }
    else if (s.name === 'flank') { const x = s.side * (r * 0.75), z = mix(140, 40, k); pos.set(x, this.stand(x, z) + mix(46, 24, e), z); at.set(-s.side * r * 0.1, 0, 0); fov = 24; }
    else if (s.name === 'ranks') { const z = mix(150, 118, k), x = s.side * 14; pos.set(x, this.stand(x, z) + mix(9, 5, e), z); at.set(-s.side * 10, this.stand(0, -80) + 6, -80); fov = 30; }
    else if (s.name === 'overhead') { const a = k * 0.35; pos.set(Math.sin(a) * 50, r * 1.75, Math.cos(a) * 50); at.set(0, 0, 0); }
    else {
      const h = this.heroes.get(s.person!);
      if (h) { const f = this.facing(h, mix(5.2, 3.1, e), s.side * mix(0.75, 0.3, k), mix(-0.25, 0.12, e)); pos.copy(f.pos); at.copy(f.at); fov = 32; }
    }
    this.camera.fov = fov;
    pos.y = Math.max(pos.y, this.stand(pos.x, pos.z) + 1.1);
    this.camera.lookAt(at);
  }

  /** The named person under a point of the screen (normalised device coordinates), if any. */
  pick(x: number, y: number): string | null {
    const v = new THREE.Vector3();
    let best: string | null = null, near = 0.07;
    for (const [id, h] of this.heroes) {
      v.set(h.x, h.y + h.height * 0.55, h.z).project(this.camera);
      if (v.z > 1) continue;
      const d = Math.hypot((v.x - x) * this.camera.aspect, v.y - y);
      if (d < near) { near = d; best = id; }
    }
    return best;
  }

  setLight(T: number): number {
    const hour = ((T % 144) * 10) / 60, elev = Math.sin(((hour - 6) / 12) * Math.PI);
    const day = THREE.MathUtils.smoothstep(elev, -0.12, 0.22), dusk = Math.max(0, 1 - Math.abs(elev) / 0.36);
    this.night = 1 - day;
    const az = ((hour - 6) / 12) * Math.PI;
    // At night the moon takes the sun's place, on the other side of the sky.
    const dir = elev > -0.02 ? new THREE.Vector3(Math.cos(az), Math.max(0.09, elev * 0.95), 0.42) : new THREE.Vector3(-Math.cos(az), Math.max(0.3, -elev * 0.8), 0.45);
    dir.normalize();
    this.sun.userData.dir = dir;
    this.sun.color.set(day > 0.35 ? '#fff0d2' : '#9db8ff').lerp(new THREE.Color('#ff9a55'), day > 0.05 ? dusk * 0.75 : 0);
    this.sun.intensity = 1.9 + day * 1.95;
    this.hemi.intensity = 1.5 + day * 0.15;
    this.hemi.color.set('#7f95c8').lerp(new THREE.Color('#cfe4ff'), day);
    this.hemi.groundColor.set('#23232c').lerp(new THREE.Color('#5a4c36'), day);
    const u = this.skyMat.uniforms;
    u.uTop.value.set('#0a1024').lerp(new THREE.Color('#2a62a8'), day);
    u.uHorizon.value.set('#26304a').lerp(new THREE.Color('#b9cbd8'), day).lerp(new THREE.Color('#e79a62'), dusk * 0.6 * Math.min(1, day + 0.25));
    u.uSun.value.copy(dir);
    u.uSunColor.value.copy(this.sun.color).multiplyScalar(0.25 + day);
    u.uNight.value = 1 - day;
    u.uCover.value = this.layout?.fighting ? 0.62 : 0.5;
    (this.scene.fog as THREE.FogExp2).color.copy(u.uHorizon.value);
    return day;
  }

  /** One frame. Returns true when the reader has pulled back far enough to return to the atlas. */
  update(now: number, dt: number, T: number, auto: boolean, still: boolean): boolean {
    this.sync(T, now);
    const t = now / 1000;
    this.setLight(T);
    this.fall = Math.min(1, this.fall + dt / 5);
    if (this.fly) {
      const f = this.fly;
      f.t = still ? 1 : Math.min(1, f.t + dt / f.len);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      this.camera.position.lerpVectors(f.from, f.to, e);
      this.controls.target.lerpVectors(f.fromT, f.toT, e);
      this.camera.lookAt(this.controls.target);
      if (f.t >= 1) this.fly = null;
    } else if (auto) this.direct(now, still);
    else {
      const c = this.controls, d = this.camera.position.distanceTo(c.target);
      const g = this.stand(c.target.x, c.target.z) + (d < 60 ? 1.25 : 0);
      const lift = (g - c.target.y) * Math.min(1, dt * (d < 60 && useBattlefield.getState().focus ? 0 : 4));
      c.target.y += lift;
      this.camera.position.y += lift;
      const R = 4300, len = Math.hypot(c.target.x, c.target.z);
      if (len > R) { c.target.x *= R / len; c.target.z *= R / len; }
      c.update();
      this.camera.fov = 38;
    }
    const cam = this.camera;
    const ground = Math.abs(cam.position.x) < (this.ground?.half ?? 0) && Math.abs(cam.position.z) < (this.ground?.half ?? 0) ? this.stand(cam.position.x, cam.position.z) : 0;
    cam.position.y = Math.max(cam.position.y, ground + 0.6);
    const above = cam.position.y - ground;
    cam.near = Math.min(12, Math.max(0.12, above * 0.05));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    this.sky.position.copy(cam.position);
    this.skyMat.uniforms.uTime.value = t;
    (this.scene.fog as THREE.FogExp2).density = 0.000042 + 0.00005 * Math.exp(-above / 700);

    // The shadow map follows what the camera is looking at.
    const reach = Math.min(2600, Math.max(26, cam.position.distanceTo(this.controls.target) * 1.1));
    const dir = this.sun.userData.dir as THREE.Vector3;
    this.sun.target.position.copy(this.controls.target);
    this.sun.position.copy(this.controls.target).addScaledVector(dir, 4000);
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = sc.bottom = -reach; sc.right = sc.top = reach; sc.near = 200; sc.far = 9000;
    sc.updateProjectionMatrix();
    this.sun.shadow.normalBias = reach * 0.0009;

    this.troops.update(t, this.fall, cam, this.quality === 2 ? 1 : 0.6);
    this.effects.update(t, new THREE.Color().setScalar(0.35 + (1 - this.night) * 0.9));
    if (this.grass) { this.grass.uniforms.uEye.value.copy(cam.position); this.grass.uniforms.uTime.value = t; this.grass.mesh.visible = above < 45; }
    for (const h of this.heroes.values()) {
      const d = Math.hypot(cam.position.x - h.x, cam.position.y - h.y, cam.position.z - h.z);
      h.group.visible = d < 900;
      if (h.group.visible) h.tick(t);
      h.label.visible = d < 260 && d > 5.5;
      h.label.position.set(h.x, h.y + h.height * 1.14 + d * 0.02, h.z);
      (h.label.material as THREE.SpriteMaterial).opacity = THREE.MathUtils.smoothstep(d, 5.5, 9) * (1 - THREE.MathUtils.smoothstep(d, 140, 260));
      if (h.beam) {
        // A thread of light from afar, gone by the time the figure can be read.
        h.beam.visible = d > 60;
        const w = d * 0.0009, tall = 60 + d * 0.12;
        h.beam.scale.set(w, tall, w);
        h.beam.position.set(h.x, h.y + tall / 2 + h.height, h.z);
        (h.beam.material as THREE.MeshBasicMaterial).opacity = 0.22 * THREE.MathUtils.smoothstep(d, 60, 260);
      }
    }
    if (this.dragon) {
      const a = t * 0.12;
      this.dragon.position.set(Math.cos(a) * 900, 520 + Math.sin(t * 0.4) * 40, Math.sin(a) * 900);
      this.dragon.rotation.set(0, -a + Math.PI, 0.3);
    }
    const shown = above < 20 ? Math.round(above * 10) / 10 : above < 1000 ? Math.round(above) : Math.round(above / 100) * 100;
    if (shown !== this.altitudeShown) { this.altitudeShown = shown; useBattlefield.setState({ altitude: shown }); }
    return !auto && !this.fly && cam.position.distanceTo(this.controls.target) > LEAVE_ALTITUDE;
  }

  private dropHero(id: string, h: HeroModel & { label: THREE.Sprite; beam: THREE.Mesh | null }): void {
    this.scene.remove(h.group, h.label);
    h.label.material.map?.dispose();
    h.label.material.dispose();
    if (h.beam) { this.scene.remove(h.beam); h.beam.geometry.dispose(); (h.beam.material as THREE.Material).dispose(); }
    h.dispose();
    this.heroes.delete(id);
  }

  private clearField(): void {
    this.fixed.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | undefined;
      mat?.dispose();
      if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
      (o.userData.height as THREE.Texture | undefined)?.dispose();
    });
    this.fixed.clear();
    this.grass = null;
    this.water = null;
    this.effects.clear();
  }

  setQuality(q: QualityLevel): void {
    if (q === this.quality) return;
    this.quality = q;
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.sun.shadow.mapSize.setScalar(q === 2 ? 4096 : q === 1 ? 2048 : 1024);
    if (this.layout) { this.layout.key = ''; this.checked = -1e9; }
  }

  dispose(): void {
    this.disposed = true;
    this.worker?.terminate();
    this.clearField();
    for (const [id, h] of this.heroes) this.dropHero(id, h);
    this.troops.dispose();
    if (this.dragon) { this.dragon.geometry.dispose(); (this.dragon.material as THREE.Material).dispose(); }
    this.sky.geometry.dispose();
    this.skyMat.dispose();
    this.noise.dispose();
    this.sun.dispose();
    this.controls.dispose();
    disposeHeroCaches();
    useBattlefield.setState({ phase: 'atlas', people: [], focus: null, command: null, placeId: null });
  }
}

function forcesNearSingle(data: Dataset, id: string, site: Site, T: number): boolean {
  const b = data.battles.find((k) => k.id === 'BTL-008');
  if (!b || T < b.startFrame || T > b.endFrame || !data.forceById.has(id)) return false;
  const p = b.placeId ? data.placeById.get(b.placeId) : null;
  return p?.x != null && p.y != null && distanceKm(p.x, p.y, site.x, site.y) < 120;
}
