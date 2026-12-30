/**
 * Who stands where on a battlefield.
 *
 * The record gives each formation a place, a strength and a status, never a
 * drill plan. So the numbers, the sides, the arms of service and the fallen
 * come from the data, and the arrangement (blocks of a thousand, two sides
 * facing across open ground, armour ahead, mages behind, fliers above) is
 * RECONSTRUCTED here, the same way every time.
 */
import type { Dataset } from '@/data/loader';
import { factionKey } from '@/lib/palette';
import { distanceKm } from '@/lib/world';
import { replacesParent } from '@/lib/hierarchy';
import { forcePositionAt, forceSnapshotAt } from '@/simulation/resolver';
import type { Force } from '@/types/dataset';

import { UNITS, type UnitKind } from './units';

export interface Block { x: number; z: number; cos: number; sin: number; dead: number; mode: number; seed: number; count: number; force: string; kind: UnitKind }
export interface Person { id: string; name: string; faction: string; x: number; z: number; rot: number }
export interface Layout {
  key: string;
  blocks: Block[];
  people: Person[];
  /** Persons on the field per side, alive or fallen, as recorded. */
  strength: { empire: number; allied: number };
  fighting: boolean;
  /** Radius that holds every block. */
  radius: number;
}

export const REACH_KM = 26;
export const IDLE = 0, MARCH = 1, FIGHT = 2;

/** Single combatants are people, not formations. */
const single = (f: Force) => /special combatant|construct|^command|strength ceiling|intelligence/i.test(f.unitType);

export function unitKind(f: Force): UnitKind {
  const t = f.unitType.toLowerCase(), side = factionKey(f.faction);
  if (/^armou?r/.test(t)) return 'tank';
  if (/dragon|pegasus|air cavalry/.test(t)) return 'dragon';
  if (/^air|airship/.test(t) && !/infantry/.test(t)) return 'airship';
  if (/wolf|cavalry/.test(t) && !/infantry/.test(t)) return 'wolf';
  if (/undead/.test(t)) return 'undead';
  if (/mage/.test(t)) return 'mage';
  if (/beastmen/.test(t)) return 'beast';
  if (side === 'dwargon') return 'dwarf';
  if (/elite|demons/.test(t)) return 'elite';
  if (side === 'empire') return 'empire';
  if (/heavy infantry/.test(t)) return 'orc';
  return 'green';
}

/** Figures for a strength: a chariot is five persons and 95 of support, an airship its share of the crew. */
function figures(kind: UnitKind, strength: number): number {
  if (kind === 'tank') return Math.max(1, Math.round(strength / 100)); // 200,000 with maintenance teams, 2,000 chariots
  if (kind === 'airship') return Math.max(1, Math.round(strength / 400)); // 40,000 in one hundred ships
  return Math.round(strength);
}

/** The formations within reach of a place at T, most specific tier only. */
export function forcesNear(data: Dataset, x: number, y: number, T: number): { force: Force; strength: number; dead: number; moving: boolean }[] {
  const here: { force: Force; strength: number; dead: number; moving: boolean }[] = [];
  const iT = Math.floor(T);
  for (const force of data.forces) {
    if (single(force)) continue;
    const pos = forcePositionAt(data, force.id, T);
    // Whoever is inside the labyrinth, alive or not, is not on the field above it.
    if (!pos || pos.placeId === 'ramiris-labyrinth' || distanceKm(pos.x, pos.y, x, y) > REACH_KM) continue;
    const snap = forceSnapshotAt(data, force.id, iT);
    if (!snap) continue;
    const gone = /DESTROYED|ANNIHILATED/i.test(snap.status);
    if (gone && iT - snap.f > 432) continue;
    let strength = typeof snap.strength === 'number' ? snap.strength : 0;
    const last = strength > 0 ? null : lastKnown(data, force.id, iT);
    if (gone && last) strength = last;
    if (strength < 2) continue;
    here.push({ force, strength, dead: gone ? 1 : 0, moving: pos.moving });
  }
  const drawn = new Set(here.map((h) => h.force.id));
  return here.filter((h) => !h.force.childIds.some((c) => drawn.has(c) && replacesParent(data.forceById.get(c)!, h.force, data.forces)));
}

function lastKnown(data: Dataset, id: string, T: number): number | null {
  for (let f = T; f > T - 1440; f -= 6) {
    const s = forceSnapshotAt(data, id, f);
    if (!s) return null;
    if (typeof s.strength === 'number' && s.strength > 1) return s.strength;
    f = Math.min(f, s.f + 5);
  }
  return null;
}

const DEPTH: Record<UnitKind, number> = { tank: 0, wolf: 1, elite: 1, orc: 1, dwarf: 1, empire: 2, green: 2, beast: 2, undead: 2, mage: 3, dragon: 2, airship: 3 };

export function layoutField(data: Dataset, x: number, y: number, T: number): Layout {
  const near = forcesNear(data, x, y, T);
  const battle = data.battles.find((b) => T >= b.startFrame && T <= b.endFrame && b.placeId && (() => { const p = data.placeById.get(b.placeId!); return p?.x != null && p.y != null && distanceKm(p.x, p.y, x, y) <= REACH_KM; })());
  const blocks: Block[] = [];
  const strength = { empire: 0, allied: 0 };
  const sides: Record<'empire' | 'allied', typeof near> = { empire: [], allied: [] };
  for (const n of near) sides[factionKey(n.force.faction) === 'empire' ? 'empire' : 'allied'].push(n);
  const bothHere = sides.empire.length > 0 && sides.allied.length > 0;
  let radius = 500;
  (['empire', 'allied'] as const).forEach((side) => {
    // The Empire comes from the south and looks north (-Z); the others face it.
    const dir = side === 'empire' ? 1 : -1;
    const cos = dir, sin = 0;
    let z = battle ? 60 : 160;
    const list = [...sides[side]].sort((a, b) => DEPTH[unitKind(a.force)] - DEPTH[unitKind(b.force)] || a.force.id.localeCompare(b.force.id));
    for (const { force, strength: st, dead, moving } of list) {
      const kind = unitKind(force), u = UNITS[kind];
      strength[side] += st;
      let left = Math.min(figures(kind, st), kind === 'tank' ? 2000 : 1e6);
      const n = Math.ceil(left / u.per);
      const bw = u.cols * u.step[0] + u.gap, bd = Math.ceil(u.per / u.cols) * u.step[1] + u.gap;
      const wide = Math.max(1, Math.min(n, Math.ceil(Math.sqrt((n * bd) / bw) * 1.7)));
      const rows = Math.ceil(n / wide);
      const fly = u.alt > 0;
      const z0 = fly ? 120 : z;
      for (let i = 0; i < n; i += 1) {
        const r = Math.floor(i / wide), inRow = Math.min(wide, n - r * wide), c = i % wide;
        // Lines bow back at the wings and carry a lane every five blocks.
        const bx = (c - (inRow - 1) / 2) * bw + Math.round((c - (inRow - 1) / 2) / 5) * 12;
        const bz = z0 + bd / 2 + r * bd + Math.abs(bx) * 0.08;
        blocks.push({ x: bx, z: bz * dir, cos, sin, dead, mode: battle ? FIGHT : moving ? MARCH : IDLE, seed: (blocks.length * 0.618) % 1, count: Math.min(u.per, left), force: force.id, kind });
        left -= u.per;
        if (!fly) radius = Math.max(radius, Math.hypot(bx, bz) + bd / 2);
      }
      if (!fly) z += rows * bd + 24;
    }
  });
  if (!bothHere) {
    // One side alone: centre it on the field, on parade.
    const ground = blocks.filter((b) => UNITS[b.kind].alt === 0);
    if (ground.length) {
      const mid = (Math.min(...ground.map((b) => b.z)) + Math.max(...ground.map((b) => b.z))) / 2;
      const off = mid * 0.72;
      for (const b of blocks) b.z -= off;
      radius = Math.max(400, ...ground.map((b) => Math.hypot(b.x, b.z) + 60));
    }
  }

  // The people of the last twelve hours here, on their own side of the open ground.
  const people: Person[] = [];
  const seen = new Set<string>();
  const add = (id: string) => {
    const c = data.characterById.get(id);
    if (!c || seen.has(id) || people.length >= 16) return;
    seen.add(id);
    people.push({ id, name: c.name, faction: c.faction, x: 0, z: 0, rot: 0 });
  };
  const iT = Math.floor(T);
  for (let i = data.events.length - 1; i >= 0; i -= 1) {
    const e = data.events[i];
    if (e.frame > iT || iT - e.frame > 72) continue;
    const p = e.placeId ? data.placeById.get(e.placeId) ?? data.nationById.get(e.placeId) : null;
    if (p?.x == null || p.y == null || distanceKm(p.x, p.y, x, y) > REACH_KM) continue;
    e.presentIds.forEach(add);
  }
  for (const c of data.commanders) if (c.characterId && near.some((n) => c.forceIds.includes(n.force.id)) && T >= (c.startFrame ?? 0) && T <= (c.endFrame ?? 1e9)) add(c.characterId);
  const front = (side: 'empire' | 'allied') => { const zs = blocks.filter((b) => UNITS[b.kind].alt === 0 && (factionKey(data.forceById.get(b.force)!.faction) === 'empire') === (side === 'empire')).map((b) => b.z - Math.sign(b.z || 1) * Math.ceil(UNITS[b.kind].per / UNITS[b.kind].cols) * UNITS[b.kind].step[1] / 2); return zs.length ? (side === 'empire' ? Math.min(...zs) : Math.max(...zs)) : null; };
  (['empire', 'allied'] as const).forEach((side) => {
    const dir = side === 'empire' ? 1 : -1;
    const f = front(side) ?? dir * 40;
    const mine = people.filter((p) => (factionKey(p.faction) === 'empire') === (side === 'empire'));
    mine.forEach((p, i) => {
      const o = (i % 2 ? 1 : -1) * Math.ceil(i / 2);
      p.x = o * 3.4;
      p.z = f - dir * (16 - Math.abs(o) * 0.9);
      p.rot = (side === 'empire' ? 0 : Math.PI) + o * 0.05 * dir;
    });
  });
  return { key: '', blocks, people, strength, fighting: Boolean(battle), radius };
}

/** Changes when the field must be drawn up again (not on every tick of the clock). */
export function layoutKey(data: Dataset, x: number, y: number, T: number): string {
  const f = forcesNear(data, x, y, T).map((n) => `${n.force.id}:${n.strength}:${n.dead}:${n.moving ? 1 : 0}`).join('|');
  const b = data.battles.filter((k) => T >= k.startFrame && T <= k.endFrame).map((k) => k.id).join();
  const e = data.events.reduce((n, ev) => (ev.frame <= T && T - ev.frame <= 72 ? n + 1 : n), 0);
  return `${f}#${b}#${e}`;
}

