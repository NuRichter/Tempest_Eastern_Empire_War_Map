/**
 * The rank and file, modelled in metres and facing -Z: imperial riflemen,
 * goblins of the Green Corps, wolf riders, orcs, mages, the undead, Dwarf
 * Knights, beastmen, Magic Guided Chariots, airships, flying dragons. Three
 * levels of detail each: near (a person), mid (a figure), far (a silhouette).
 * Equipment follows the volumes where they describe it (magic rifles and
 * modified bodies for the Empire, chariots with a crew of five); the cut of
 * the uniforms is this atlas's own reconstruction.
 */
import * as THREE from 'three';

import { Kit, PART } from './kit';

export type UnitKind = 'empire' | 'green' | 'wolf' | 'orc' | 'mage' | 'undead' | 'dwarf' | 'beast' | 'elite' | 'tank' | 'airship' | 'dragon';

export interface UnitSpec {
  /** Figures in one block, files across, metres between files and ranks. */
  per: number;
  cols: number;
  step: [number, number];
  /** Metres of free ground around a block. */
  gap: number;
  jitter: number;
  /** Flight height above the ground. */
  alt: number;
  /** Persons one figure stands for (a chariot carries its crew of five). */
  crew: number;
  height: number;
  /** Metres at which the near and the mid model give way. */
  lod: [number, number];
}

const foot = (h: number, dx = 1.3, dz = 1.7): UnitSpec => ({ per: 1000, cols: 40, step: [dx, dz], gap: 16, jitter: 0.35, alt: 0, crew: 1, height: h, lod: [70, 420] });
export const UNITS: Record<UnitKind, UnitSpec> = {
  empire: foot(1.8),
  green: foot(1.55),
  orc: foot(2.2, 1.7, 2),
  mage: foot(1.75, 1.8, 2.2),
  undead: foot(1.8, 1.5, 1.8),
  dwarf: foot(1.45, 1.4, 1.7),
  beast: foot(1.95, 1.7, 2.2),
  elite: { ...foot(1.85, 1.8, 2.2), per: 100, cols: 20 },
  wolf: { per: 100, cols: 20, step: [3.4, 5], gap: 20, jitter: 1.1, alt: 0, crew: 1, height: 2.4, lod: [110, 600] },
  tank: { per: 20, cols: 5, step: [17, 22], gap: 26, jitter: 2, alt: 0, crew: 5, height: 4, lod: [260, 1400] },
  airship: { per: 10, cols: 5, step: [260, 330], gap: 160, jitter: 60, alt: 520, crew: 400, height: 40, lod: [1500, 5000] },
  dragon: { per: 100, cols: 10, step: [30, 34], gap: 60, jitter: 16, alt: 190, crew: 1, height: 5, lod: [260, 1200] },
};

interface Look { cloth: string; trim: string; skin: string; metal: string; h: number; bulk: number; helmet?: 'steel' | 'horn' | 'hood' | 'none'; weapon: 'rifle' | 'spear' | 'axe' | 'staff' | 'sword' | 'claw'; shield?: string; cape?: string; ears?: boolean }

const LOOKS: Partial<Record<UnitKind, Look>> = {
  empire: { cloth: '#7a332c', trim: '#c23a30', skin: '#d8a987', metal: '#6c757e', h: 1.8, bulk: 1, helmet: 'steel', weapon: 'rifle' },
  green: { cloth: '#3d7a54', trim: '#d8b868', skin: '#6f9a4c', metal: '#8b9096', h: 1.55, bulk: 0.95, helmet: 'steel', weapon: 'spear', shield: '#26533a', cape: '#1f6a45', ears: true },
  orc: { cloth: '#7b5a2c', trim: '#d1a23c', skin: '#a98a6d', metal: '#7d838a', h: 2.2, bulk: 1.45, helmet: 'steel', weapon: 'axe', shield: '#8a6a2a' },
  mage: { cloth: '#3b3f78', trim: '#b9a6e6', skin: '#d1a688', metal: '#b9a15a', h: 1.75, bulk: 0.95, helmet: 'hood', weapon: 'staff', cape: '#2d2f60' },
  undead: { cloth: '#3f4148', trim: '#6b6f78', skin: '#d8d2bd', metal: '#5a5f63', h: 1.8, bulk: 0.8, helmet: 'none', weapon: 'sword', shield: '#3a3d44' },
  dwarf: { cloth: '#2f4a72', trim: '#cfd6de', skin: '#c49070', metal: '#a9b4bf', h: 1.45, bulk: 1.35, helmet: 'horn', weapon: 'axe', shield: '#5b7fae' },
  beast: { cloth: '#6b4a34', trim: '#d8b36a', skin: '#b98c5e', metal: '#8b8f92', h: 1.95, bulk: 1.2, helmet: 'none', weapon: 'claw', ears: true },
  elite: { cloth: '#6d1430', trim: '#e2c06a', skin: '#c99b7c', metal: '#2f3338', h: 1.85, bulk: 1.08, helmet: 'horn', weapon: 'sword', cape: '#8c1538' },
};

function soldier(l: Look, lod: 0 | 1): THREE.BufferGeometry {
  const k = new Kit();
  const H = l.h, b = l.bulk;
  const hip = H * 0.5, sh = H * 0.8, seg = lod === 0 ? 8 : 5;
  const leg = H * 0.055 * (0.8 + b * 0.4);
  for (const [s, part] of [[-1, PART.LEG_L], [1, PART.LEG_R]] as const) {
    const x = s * H * 0.055 * b;
    const p = { part, pivot: hip };
    k.cyl(leg * 1.15, leg * 0.85, hip * 0.6, l.cloth, { at: [x, hip * 0.7, 0], ...p }, seg);
    k.cyl(leg * 0.95, leg * 0.8, hip * 0.42, '#1f1c1a', { at: [x, hip * 0.21, 0], ...p }, seg);
    if (lod === 0) k.box(leg * 1.8, H * 0.035, H * 0.15, '#1a1715', { at: [x, H * 0.018, -H * 0.03], ...p });
  }
  // Torso, coat skirt, belt, shoulders.
  k.cyl(H * 0.115 * b, H * 0.09 * b, sh - hip, l.cloth, { at: [0, (sh + hip) / 2, 0], scale: [1, 1, 0.72] }, lod === 0 ? 10 : 6);
  k.cyl(H * 0.09 * b, H * 0.135 * b, H * 0.16, l.cloth, { at: [0, hip - H * 0.05, 0], scale: [1, 1, 0.8] }, lod === 0 ? 10 : 6);
  if (lod === 0) {
    k.cyl(H * 0.097 * b, H * 0.097 * b, H * 0.03, '#241d18', { at: [0, hip + H * 0.035, 0], scale: [1, 1, 0.78] }, 10);
    k.box(H * 0.17 * b, H * 0.17, H * 0.03, l.metal, { at: [0, H * 0.7, -H * 0.075 * b] });
    k.box(H * 0.03, H * 0.24, H * 0.015, l.trim, { at: [0, H * 0.68, -H * 0.093 * b] });
    k.box(H * 0.17, H * 0.2, H * 0.08, '#3a2f25', { at: [0, H * 0.69, H * 0.1 * b] });
    for (const s of [-1, 1]) k.ball(H * 0.06 * b, l.metal, { at: [s * H * 0.135 * b, sh - H * 0.01, 0], scale: [1, 0.75, 1] }, 8);
  }
  // Head and headgear.
  const hy = H * 0.905, hr = H * 0.063;
  k.ball(hr, l.skin, { at: [0, hy, 0], scale: [0.92, 1.12, 1] }, lod === 0 ? 10 : 6);
  if (l.helmet === 'steel' || l.helmet === 'horn') {
    k.add(new THREE.SphereGeometry(hr * 1.24, lod === 0 ? 12 : 6, 5, 0, Math.PI * 2, 0, Math.PI * 0.56), l.metal, { at: [0, hy + hr * 0.15, 0] });
    if (lod === 0) k.cyl(hr * 1.5, hr * 1.55, hr * 0.12, l.metal, { at: [0, hy + hr * 0.08, 0] }, 12);
    if (l.helmet === 'horn') for (const s of [-1, 1]) k.cone(hr * 0.3, hr * 1.5, '#e6dcc4', { at: [s * hr * 1.25, hy + hr * 0.9, 0], rot: [0, 0, -s * 0.55] }, 5);
    else k.box(hr * 0.22, hr * 0.8, hr * 1.7, l.trim, { at: [0, hy + hr * 1.15, 0] });
  } else if (l.helmet === 'hood') {
    k.cone(hr * 1.6, hr * 3, l.cloth, { at: [0, hy + hr * 0.7, hr * 0.25], rot: [0.16, 0, 0] }, seg);
  } else if (l.ears) {
    k.ball(hr * 1.12, '#5d4027', { at: [0, hy + hr * 0.25, hr * 0.25] }, seg);
  }
  if (l.ears) for (const s of [-1, 1]) k.cone(hr * 0.32, hr * 1.3, l.skin, { at: [s * hr * 1.2, hy + hr * 0.1, 0], rot: [0, 0, -s * 1.25] }, 4);
  if (l.cape && lod === 0) k.box(H * 0.24 * b, H * 0.5, H * 0.015, l.cape, { at: [0, H * 0.55, H * 0.13 * b], rot: [0.14, 0, 0], part: PART.CLOTH, pivot: sh });
  else if (l.cape) k.box(H * 0.24 * b, H * 0.5, H * 0.03, l.cape, { at: [0, H * 0.55, H * 0.11 * b] });
  // Arms; the weapon belongs to the right one.
  const arm = H * 0.036 * (0.8 + b * 0.4), ax = H * 0.14 * b;
  const L = { part: PART.ARM_L, pivot: sh }, R = { part: PART.ARM_R, pivot: sh };
  k.cyl(arm * 1.15, arm, H * 0.19, l.cloth, { at: [-ax, sh - H * 0.1, 0], ...L }, seg);
  k.cyl(arm, arm * 0.85, H * 0.17, l.cloth, { at: [-ax, sh - H * 0.21, -H * 0.07], rot: [1.1, 0, 0], ...L }, seg);
  k.cyl(arm * 1.15, arm, H * 0.19, l.cloth, { at: [ax, sh - H * 0.1, 0], ...R }, seg);
  k.cyl(arm, arm * 0.85, H * 0.17, l.cloth, { at: [ax, sh - H * 0.21, -H * 0.07], rot: [1.1, 0, 0], ...R }, seg);
  if (lod === 0) for (const [x, p] of [[-ax, L], [ax, R]] as const) k.ball(arm * 1.2, l.skin, { at: [x, sh - H * 0.245, -H * 0.15], ...p }, 6);
  const hx = ax, hz = -H * 0.15, wy = sh - H * 0.24;
  switch (l.weapon) {
    case 'rifle':
      k.box(H * 0.022, H * 0.045, H * 0.62, '#2d2621', { at: [hx, wy, hz - H * 0.12], ...R });
      k.cyl(H * 0.009, H * 0.009, H * 0.36, '#5a6068', { at: [hx, wy + H * 0.02, hz - H * 0.52], rot: [Math.PI / 2, 0, 0], ...R }, 5);
      if (lod === 0) k.box(H * 0.03, H * 0.03, H * 0.06, '#ff5a3c', { at: [hx, wy + H * 0.035, hz - H * 0.1], ...R });
      break;
    case 'spear':
      k.cyl(H * 0.011, H * 0.011, H * 1.35, '#6d5232', { at: [hx, H * 0.72, hz], rot: [-0.12, 0, 0], ...R }, 5);
      k.cone(H * 0.025, H * 0.13, '#cfd6da', { at: [hx, H * 1.44, hz - H * 0.09], rot: [-0.12, 0, 0], ...R }, 4);
      break;
    case 'axe':
      k.cyl(H * 0.014, H * 0.014, H * 0.62, '#5b4329', { at: [hx, wy + H * 0.12, hz], ...R }, 5);
      k.box(H * 0.02, H * 0.15, H * 0.17, '#b8c0c6', { at: [hx, wy + H * 0.36, hz - H * 0.06], ...R });
      break;
    case 'staff':
      k.cyl(H * 0.011, H * 0.013, H * 1.05, '#5b4329', { at: [hx, H * 0.56, hz], ...R }, 5);
      k.ball(H * 0.034, '#a9c4ff', { at: [hx, H * 1.11, hz], ...R }, 6);
      break;
    case 'sword':
      k.box(H * 0.012, H * 0.5, H * 0.04, '#d3dade', { at: [hx, wy + H * 0.27, hz - H * 0.05], rot: [-0.25, 0, 0], ...R });
      k.box(H * 0.05, H * 0.018, H * 0.06, l.trim, { at: [hx, wy + H * 0.02, hz], ...R });
      break;
    default:
      for (const p of [L, R]) k.cone(H * 0.03, H * 0.12, '#e8e0cc', { at: [p === L ? -ax : ax, wy, hz - H * 0.05], rot: [-Math.PI / 2, 0, 0], ...p }, 4);
  }
  if (l.shield) {
    k.cyl(H * 0.17, H * 0.17, H * 0.025, l.shield, { at: [-ax - H * 0.03, sh - H * 0.2, -H * 0.15], rot: [Math.PI / 2, 0, 0], ...L }, lod === 0 ? 14 : 6);
    if (lod === 0) k.ball(H * 0.045, l.trim, { at: [-ax - H * 0.03, sh - H * 0.2, -H * 0.165], ...L }, 8);
  }
  return k.build();
}

/** The far figure: body, head and weapon as nine-sided nothing. */
function silhouette(l: Look): THREE.BufferGeometry {
  const k = new Kit();
  const H = l.h;
  k.cyl(H * 0.15 * l.bulk, H * 0.1 * l.bulk, H * 0.82, l.cloth, { at: [0, H * 0.41, 0] }, 3);
  k.cone(H * 0.09, H * 0.2, l.helmet === 'none' ? l.skin : l.metal, { at: [0, H * 0.92, 0] }, 3);
  return k.build();
}

export function wolfGeometry(lod: 0 | 1, rider: boolean, fur = '#3d4350', pale = '#c9ced6'): THREE.BufferGeometry {
  const k = new Kit();
  const s = lod === 0 ? 10 : 6;
  k.ball(0.36, fur, { at: [0, 1.08, -0.42], scale: [0.95, 1.1, 1.35] }, s);
  k.ball(0.31, fur, { at: [0, 1.04, 0.42], scale: [0.9, 1, 1.5] }, s);
  k.ball(0.3, pale, { at: [0, 0.93, -0.45], scale: [0.8, 0.9, 1.2] }, s);
  k.cyl(0.17, 0.27, 0.5, fur, { at: [0, 1.38, -0.85], rot: [-0.85, 0, 0] }, s);
  k.ball(0.2, fur, { at: [0, 1.6, -1.1], scale: [0.95, 0.95, 1.15] }, s);
  k.cone(0.12, 0.38, pale, { at: [0, 1.54, -1.36], rot: [-Math.PI / 2, 0, 0] }, s);
  k.ball(0.035, '#101010', { at: [0, 1.57, -1.54] }, 5);
  for (const x of [-1, 1]) {
    k.cone(0.075, 0.24, fur, { at: [x * 0.11, 1.84, -1.04], rot: [0.1, 0, -x * 0.15] }, 4);
    if (lod === 0) k.ball(0.03, '#ffd75a', { at: [x * 0.1, 1.65, -1.27] }, 5);
    for (const [z, part] of [[-0.55, x < 0 ? PART.LEG_L : PART.LEG_R], [0.62, x < 0 ? PART.LEG_R : PART.LEG_L]] as const) {
      const o = { part, pivot: 1 };
      k.cyl(0.12, 0.075, 0.55, fur, { at: [x * 0.2, 0.75, z], ...o }, 5);
      k.cyl(0.065, 0.055, 0.5, pale, { at: [x * 0.2, 0.27, z], ...o }, 5);
      k.ball(0.09, pale, { at: [x * 0.2, 0.06, z - 0.04], ...o }, 5);
    }
  }
  k.strand([[0, 1.15, 0.95], [0, 1.2, 1.3], [0, 1.45, 1.65]], 0.12, 0.04, fur, {}, 5);
  if (rider) {
    k.cyl(0.17, 0.14, 0.5, '#2f5c40', { at: [0, 1.72, 0] }, 6);
    k.ball(0.13, '#6f9a4c', { at: [0, 2.12, 0] }, s);
    k.ball(0.15, '#8b9096', { at: [0, 2.2, 0.02], scale: [1, 0.7, 1] }, s);
    for (const x of [-1, 1]) k.cyl(0.075, 0.06, 0.55, '#33291f', { at: [x * 0.33, 1.25, -0.02], rot: [0, 0, x * 0.3] }, 5);
    k.cyl(0.05, 0.04, 0.5, '#2f5c40', { at: [0.22, 1.72, -0.2], rot: [0.9, 0, 0], part: PART.ARM_R, pivot: 1.95 }, 5);
    k.cyl(0.018, 0.018, 2.6, '#6d5232', { at: [0.26, 1.75, -0.7], rot: [1.2, 0, 0], part: PART.ARM_R, pivot: 1.95 }, 5);
    k.cone(0.05, 0.25, '#cfd6da', { at: [0.26, 2.27, -2.02], rot: [-Math.PI / 2 + 0.37, 0, 0], part: PART.ARM_R, pivot: 1.95 }, 4);
    k.box(0.34, 0.55, 0.03, '#1f6a45', { at: [0, 1.7, 0.2], rot: [0.3, 0, 0], part: PART.CLOTH, pivot: 1.95 });
  }
  return k.build();
}

/** A Magic Guided Chariot: tracked hull, sloped glacis, turret with a magic cannon, vents aglow. */
function tank(lod: 0 | 1 | 2): THREE.BufferGeometry {
  const k = new Kit();
  const steel = '#4a4e50', dark = '#262829', red = '#8f2a24', brass = '#a98743';
  if (lod === 2) return k.box(3.4, 1.6, 7, steel, { at: [0, 1.1, 0] }).box(2, 0.9, 2.8, dark, { at: [0, 2.3, 0.3] }).cyl(0.14, 0.14, 4, dark, { at: [0, 2.4, -3], rot: [Math.PI / 2, 0, 0] }, 4).build();
  k.box(2.5, 1.1, 7, steel, { at: [0, 1.25, 0] });
  k.box(2.5, 0.75, 1.7, steel, { at: [0, 1.62, -3.3], rot: [0.62, 0, 0] });
  k.box(3.6, 0.14, 6.6, steel, { at: [0, 1.86, 0.1] });
  for (const s of [-1, 1]) {
    k.box(0.66, 0.95, 7.2, dark, { at: [s * 1.6, 0.72, 0] });
    for (const e of [-1, 1]) k.cyl(0.48, 0.48, 0.66, dark, { at: [s * 1.6, 0.72, e * 3.6], rot: [0, 0, Math.PI / 2] }, lod === 0 ? 14 : 7);
    if (lod === 0) {
      for (let i = 0; i < 6; i += 1) k.cyl(0.42, 0.42, 0.1, '#5e6366', { at: [s * 1.96, 0.55, -2.8 + i * 1.12], rot: [0, 0, Math.PI / 2] }, 12);
      for (let i = 0; i < 17; i += 1) k.box(0.74, 0.07, 0.2, '#3a3d3e', { at: [s * 1.6, 1.22, -3.5 + i * 0.44] });
      k.box(0.05, 0.42, 4.6, red, { at: [s * 1.96, 1.38, 0.2] });
      k.cyl(0.16, 0.16, 1.5, brass, { at: [s * 1.1, 2.05, 2.7], rot: [Math.PI / 2, 0, 0] }, 8);
    }
  }
  k.cyl(1.05, 1.42, 0.95, steel, { at: [0, 2.42, 0.4] }, lod === 0 ? 12 : 7);
  k.box(1.5, 0.8, 1.2, steel, { at: [0, 2.42, -0.85] });
  k.cyl(0.17, 0.2, 4.6, dark, { at: [0, 2.5, -3.5], rot: [-Math.PI / 2, 0, 0] }, lod === 0 ? 12 : 6);
  k.cyl(0.29, 0.29, 0.6, brass, { at: [0, 2.5, -5.7], rot: [Math.PI / 2, 0, 0] }, lod === 0 ? 12 : 6);
  if (lod === 0) {
    k.cyl(0.24, 0.24, 0.12, '#ff6a3a', { at: [0, 2.5, -6.02], rot: [Math.PI / 2, 0, 0] }, 12);
    for (const z of [-2.2, -3.1, -4]) k.cyl(0.25, 0.25, 0.12, brass, { at: [0, 2.5, z], rot: [Math.PI / 2, 0, 0] }, 10);
    k.cyl(0.42, 0.46, 0.3, dark, { at: [0.4, 3.02, 0.6] }, 10).cyl(0.02, 0.02, 2.2, dark, { at: [-0.7, 3.7, 1.2] }, 4);
    k.box(1.7, 0.5, 0.8, '#5a4a38', { at: [0, 2.4, 1.95] });
    k.box(0.7, 0.08, 0.5, '#ff6a3a', { at: [0, 1.95, 3.1] });
  }
  return k.build();
}

/** An imperial airship: a ribbed envelope, a gondola the length of a street, fins, engine pods. */
export function airshipGeometry(lod: 0 | 1 | 2, flagship = false): THREE.BufferGeometry {
  const k = new Kit();
  const hull = flagship ? '#2b2430' : '#5d3431', rib = flagship ? '#d8b45c' : '#c08a4a', deck = '#3a2c24';
  const L = 180, R = 22, seg = lod === 0 ? 24 : lod === 1 ? 12 : 6;
  const prof: [number, number][] = [];
  const n = lod === 0 ? 16 : 7;
  for (let i = 0; i <= n; i += 1) { const t = i / n; prof.push([R * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.82)), 0.72), -L / 2 + L * t]); }
  k.lathe(prof, hull, { rot: [Math.PI / 2, 0, 0], at: [0, 34, 0] }, seg);
  k.box(13, 8, 92, deck, { at: [0, 8, 4] });
  k.box(9, 5, 30, deck, { at: [0, 13.5, -10] });
  for (const s of [-1, 1]) {
    k.box(1.6, 26, 26, rib, { at: [0, 34 + s * 24, 74], rot: [s * 0.35, 0, 0] });
    k.box(26, 1.6, 26, rib, { at: [s * 24, 34, 74], rot: [0, -s * 0.35, 0] });
    if (lod < 2) {
      k.cyl(4, 3, 16, '#4c5258', { at: [s * 17, 14, 22], rot: [Math.PI / 2, 0, 0] }, 8).cyl(4, 3, 16, '#4c5258', { at: [s * 17, 14, -26], rot: [Math.PI / 2, 0, 0] }, 8);
      k.box(9, 1.2, 4, rib, { at: [s * 11, 13, 22] }).box(9, 1.2, 4, rib, { at: [s * 11, 13, -26] });
    }
  }
  if (lod === 0) {
    for (const t of [0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.87]) {
      const r = R * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.82)), 0.72);
      k.add(new THREE.TorusGeometry(r + 0.25, 0.55, 5, 28), rib, { at: [0, 34, -L / 2 + L * t] });
    }
    for (let i = 0; i < 16; i += 1) for (const s of [-1, 1]) k.box(0.4, 1.6, 2.6, '#ffcf7a', { at: [s * 6.6, 9, -34 + i * 5] });
    for (const z of [-30, -6, 18, 40]) k.cyl(0.9, 0.9, 11, '#26282a', { at: [0, 3, z - 5], rot: [Math.PI / 2, 0, 0] }, 8);
    for (const s of [-1, 1]) for (const z of [-20, 6, 32]) k.cyl(0.35, 0.35, 14, rib, { at: [s * 6, 15, z], rot: [0, 0, -s * 0.25] }, 5);
    k.box(0.5, 14, 24, '#a02a24', { at: [22.3, 36, -8] }).box(0.5, 14, 24, '#a02a24', { at: [-22.3, 36, -8] });
  }
  return k.build();
}

/** A winged dragon, 9 m nose to tail at scale 1. Wings beat in the shader. */
export function dragonGeometry(lod: 0 | 1 | 2, skin = '#3f6f7e', wing = '#2c4f63', rider = true): THREE.BufferGeometry {
  const k = new Kit();
  const s = lod === 0 ? 9 : 5;
  if (lod < 2) {
    k.strand([[0, 0.55, -3.9], [0, 0.95, -3], [0, 0.55, -1.8], [0, 0, -0.4], [0, 0, 1.2], [0, 0.1, 3], [0, 0.4, 5.2]], 0.34, 0.06, skin, {}, s);
    k.ball(0.75, skin, { at: [0, 0, -0.2], scale: [0.95, 0.95, 1.9] }, s);
    k.ball(0.36, skin, { at: [0, 0.6, -4], scale: [0.9, 0.8, 1.2] }, s);
    k.cone(0.27, 0.95, skin, { at: [0, 0.5, -4.6], rot: [-Math.PI / 2, 0, 0], scale: [1, 1, 0.7] }, s);
    for (const x of [-1, 1]) {
      k.strand([[x * 0.18, 0.85, -3.8], [x * 0.35, 1.15, -3.3], [x * 0.4, 1.5, -2.9]], 0.09, 0.01, '#e8dcc0', {}, 5);
      if (lod === 0) k.ball(0.06, '#ffd23f', { at: [x * 0.28, 0.72, -4.25] }, 5);
      for (const z of [-0.9, 1.1]) k.strand([[x * 0.5, -0.3, z], [x * 0.7, -0.9, z + 0.3], [x * 0.6, -1.2, z - 0.1]], 0.17, 0.05, skin, {}, 5);
    }
    if (lod === 0) for (let i = 0; i < 9; i += 1) k.cone(0.12, 0.42 - Math.abs(i - 3) * 0.03, wing, { at: [0, 0.85 - Math.abs(i - 2) * 0.09, -1.5 + i * 0.62] }, 4);
  } else k.box(0.8, 0.7, 8, skin);
  for (const x of [-1, 1]) {
    const g = new THREE.BufferGeometry();
    const w = [[0.4, 0.3, -1], [3.2, 0.9, -1.7], [6.4, 0.6, -0.8], [5.2, 0.35, 1.2], [3.4, 0.35, 0.9], [2, 0.3, 1.7], [0.4, 0.25, 1.2]].map(([a, b, c]) => [a * x, b, c]);
    const tri = [[0, 1, 6], [1, 5, 6], [1, 4, 5], [1, 2, 4], [2, 3, 4]];
    const p: number[] = [];
    for (const t of tri) { for (const i of t) p.push(...w[i]); for (const i of [t[0], t[2], t[1]]) p.push(w[i][0], w[i][1] - 0.03, w[i][2]); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    k.add(g, wing, { part: PART.FLAP, pivot: x });
    if (lod === 0) k.strand([[x * 0.4, 0.35, -1], [x * 3.2, 0.95, -1.7], [x * 6.4, 0.65, -0.8]], 0.14, 0.04, skin, { part: PART.FLAP, pivot: x }, 5);
  }
  if (rider && lod === 0) k.cyl(0.22, 0.18, 0.75, '#26486b', { at: [0, 1.15, -0.7] }, 7).ball(0.17, '#a9b4bf', { at: [0, 1.7, -0.7] }, 8).cyl(0.03, 0.03, 3, '#6d5232', { at: [0.35, 1.3, -1.6], rot: [1.35, 0, 0] }, 5);
  return k.build();
}

export function unitGeometry(kind: UnitKind, lod: 0 | 1 | 2): THREE.BufferGeometry {
  if (kind === 'tank') return tank(lod);
  if (kind === 'airship') return airshipGeometry(lod);
  if (kind === 'dragon') return dragonGeometry(lod);
  if (kind === 'wolf') return lod === 2 ? new Kit().box(0.6, 1.1, 2.2, '#3d4350', { at: [0, 0.9, 0] }).box(0.4, 0.8, 0.4, '#2f5c40', { at: [0, 1.9, 0] }).build() : wolfGeometry(lod, true);
  const l = LOOKS[kind]!;
  return lod === 2 ? silhouette(l) : soldier(l, lod);
}
