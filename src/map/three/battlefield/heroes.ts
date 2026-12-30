/**
 * The people of the war as models, built in code from the atlas's own
 * photocards: hair, horns, clothes, colours and weapons are read off the
 * cards, the geometry is original. Metres, facing -Z, feet at the origin.
 * Drawn in cel shading with an ink outline, so they stand out from the
 * soldiers around them the way the cards do from the map.
 */
import * as THREE from 'three';

import { Kit, PART } from './kit';
import { wolfGeometry } from './units';

type Hair = 'long' | 'straight' | 'ponytail' | 'sidetail' | 'buns' | 'spiky' | 'short' | 'slick' | 'bob' | 'bald' | 'none';
type Legs = 'trousers' | 'hakama' | 'gown' | 'robe' | 'skirt';
type Weapon = 'katana' | 'twin' | 'greatsword' | 'club' | 'staff' | 'pistol' | 'spear' | 'sword' | 'none';

export interface HeroSpec {
  h: number;
  skin?: string;
  eye?: string;
  bulk?: number;
  hair: [Hair, string];
  streak?: string;
  top: string;
  trim: string;
  legs: [Legs, string];
  boots?: string;
  coat?: string;
  cape?: string;
  scarf?: string;
  sash?: string;
  armour?: string;
  shirt?: string;
  horns?: [number, string];
  ears?: 'wolf' | 'fox' | 'long';
  tail?: [('wolf' | 'fox' | 'dragon'), string];
  wings?: [('bat' | 'fairy'), string];
  beard?: [('full' | 'moustache' | 'long'), string];
  glasses?: boolean;
  eyepatch?: boolean;
  mask?: 'clown' | 'skull' | 'sad' | 'fat';
  hat?: string;
  weapon?: Weapon;
  blade?: string;
  aura?: string;
  slender?: boolean;
  special?: 'wolf' | 'insect' | 'boar' | 'goblin' | 'dragonewt';
}

const T = '#1a1a1f';
export const HEROES: Record<string, HeroSpec> = {
  rimuru: { h: 1.6, slender: true, eye: '#f2b632', hair: ['long', '#a9cdf0'], top: '#23365f', trim: '#e8dcc0', legs: ['trousers', '#22242c'], coat: '#2b4f8f', scarf: '#f0e6cf', boots: '#1b1b20', weapon: 'katana', blade: '#20222b', aura: '#7fc4ff' },
  benimaru: { h: 1.8, eye: '#d23a2a', hair: ['spiky', '#c9292b'], horns: [2, '#17171b'], top: '#b3262b', trim: '#e2b54c', legs: ['hakama', '#5b1a26'], coat: '#f1ece2', sash: '#e2b54c', weapon: 'katana', blade: '#e8eef2', aura: '#ff6a2a' },
  testarossa: { h: 1.72, slender: true, eye: '#c22338', hair: ['long', '#f4f3f6'], top: '#bfe6dc', trim: '#ffffff', legs: ['gown', '#a9d9cd'], boots: '#b3262b', aura: '#ff3a56' },
  ultima: { h: 1.48, slender: true, eye: '#a03bd0', hair: ['sidetail', '#b06ac6'], top: '#3a2150', trim: '#d6b4f0', legs: ['skirt', '#2c1840'], boots: '#1e1230', aura: '#b04cff' },
  carrera: { h: 1.66, slender: true, eye: '#e8a92e', hair: ['long', '#f0cf6a'], top: '#f4f2ee', trim: '#e2b54c', legs: ['skirt', '#2d4f93'], coat: '#2d4f93', boots: '#a5794e', aura: '#ffd24c' },
  diablo: { h: 1.85, eye: '#e6b62e', hair: ['long', T], streak: '#c62f35', top: '#16161b', trim: '#c9a64c', legs: ['trousers', '#16161b'], coat: '#121216', shirt: '#f4f2ee', aura: '#a01530' },
  shion: { h: 1.75, slender: true, eye: '#8a4ad0', hair: ['ponytail', '#6a43a0'], horns: [1, '#2a1f38'], top: '#4b3a86', trim: '#f0ecf6', legs: ['trousers', '#3d2f70'], shirt: '#f4f2ee', weapon: 'greatsword', blade: '#6f7687', aura: '#9a5cff' },
  gazel: { h: 1.78, bulk: 1.3, eye: '#5a4030', hair: ['short', '#2a2320'], beard: ['full', '#2a2320'], top: '#c8d0d8', trim: '#d8b45c', armour: '#c8d0d8', legs: ['trousers', '#4a4f58'], cape: '#a3252b', weapon: 'sword', blade: '#e6edf2' },
  gabiru: { h: 2, bulk: 1.15, special: 'dragonewt', skin: '#4f8a55', eye: '#f0c43a', hair: ['none', '#000'], top: '#2f5288', trim: '#f2efe6', armour: '#2f5288', legs: ['trousers', '#6a4a30'], scarf: '#f2efe6', tail: ['dragon', '#4f8a55'], wings: ['bat', '#3d6f48'], weapon: 'spear' },
  gobta: { h: 1.45, special: 'goblin', skin: '#7fae4c', eye: '#3a2a1a', hair: ['none', '#000'], hat: '#6b4a2e', top: '#7a5534', trim: '#e6dcc4', legs: ['trousers', '#4a3626'], coat: '#7a5534', scarf: '#e6dcc4', weapon: 'club' },
  gobwa: { h: 1.6, slender: true, skin: '#8dbb62', hair: ['ponytail', '#8a2f3a'], top: '#9a2430', trim: '#e2b54c', legs: ['trousers', '#2a2024'], ears: 'long', weapon: 'sword' },
  ranga: { h: 2.6, special: 'wolf', hair: ['none', '#000'], top: '#27305a', trim: '#e9edf6', legs: ['trousers', '#000'], aura: '#6a7cff' },
  hakuro: { h: 1.68, eye: '#46506a', hair: ['ponytail', '#eef0f2'], beard: ['long', '#eef0f2'], top: '#f2efe8', trim: '#39404e', legs: ['hakama', '#39404e'], horns: [2, '#e0d8c4'], weapon: 'katana', blade: '#e8eef2' },
  geld: { h: 2.4, bulk: 1.75, special: 'boar', skin: '#a78264', hair: ['none', '#000'], top: '#51402c', trim: '#d1a23c', armour: '#5b5f66', legs: ['trousers', '#33291f'], cape: '#2b2430', weapon: 'greatsword', blade: '#8a8f96' },
  soei: { h: 1.82, eye: '#4a7ad0', hair: ['short', '#2f55a0'], horns: [1, '#e8e4f0'], top: '#1b2440', trim: '#4a5f9a', legs: ['trousers', '#151b30'], scarf: '#eef0f4', weapon: 'twin', blade: '#cfd8e2', aura: '#4a7aff' },
  veldora: { h: 1.95, bulk: 1.15, skin: '#c48c64', eye: '#f0b52e', hair: ['spiky', '#f0c95c'], top: '#c48c64', trim: '#d8b45c', legs: ['trousers', '#18181d'], cape: '#3a1218', aura: '#6a4cff' },
  velgrynd: { h: 1.75, slender: true, eye: '#e0b030', hair: ['buns', '#3f7fd8'], top: '#1b1b24', trim: '#d8b45c', legs: ['gown', '#1b1b24'], boots: '#14141a', aura: '#ff7a2e' },
  calgurio: { h: 1.88, bulk: 1.1, eye: '#8a2a24', hair: ['slick', T], eyepatch: true, top: '#1c1b20', trim: '#d8b45c', legs: ['trousers', '#1c1b20'], coat: '#16151a', weapon: 'sword', blade: '#e6edf2' },
  gaster: { h: 1.84, bulk: 1.15, hair: ['short', '#5a4636'], beard: ['moustache', '#5a4636'], top: '#4a2523', trim: '#d8b45c', legs: ['trousers', '#2a2224'], coat: '#5b2a28', weapon: 'sword' },
  farraga: { h: 1.84, hair: ['short', '#6b6f78'], top: '#4a2523', trim: '#d8b45c', legs: ['trousers', '#2a2224'], coat: '#5b2a28' },
  minitz: { h: 1.85, hair: ['slick', T], beard: ['moustache', T], top: '#1b1b21', trim: '#c9ccd2', legs: ['trousers', '#1b1b21'], shirt: '#f0eee8' },
  masayuki: { h: 1.74, eye: '#4a90d8', hair: ['short', '#f0cf6a'], top: '#2f5aa8', trim: '#f4f2ee', armour: '#e6ebf2', legs: ['trousers', '#f0eee8'], scarf: '#f4f2ee', cape: '#b3262b', weapon: 'sword', blade: '#f2f6ff', aura: '#ffe08a' },
  rudra: { h: 1.82, eye: '#4a90d8', hair: ['long', '#d9b45c'], top: '#7a1620', trim: '#e2b54c', legs: ['trousers', '#241418'], coat: '#4a0f18', cape: '#5a0f1a', weapon: 'sword', aura: '#ffd76a' },
  kondo: { h: 1.8, eye: '#3a3f4a', hair: ['short', '#1b1b20'], top: '#f0f0f2', trim: '#d8b45c', legs: ['trousers', '#f0f0f2'], coat: '#eceef2', hat: '#eceef2', weapon: 'pistol' },
  yuuki: { h: 1.68, eye: '#6a4a90', hair: ['short', '#1c1c22'], top: '#eef0f4', trim: '#4a5f9a', legs: ['trousers', '#2c3140'], coat: '#eef0f4' },
  kagali: { h: 1.7, slender: true, eye: '#4a90a0', hair: ['long', '#ecd48a'], ears: 'long', top: '#23232c', trim: '#c9ccd2', legs: ['trousers', '#23232c'], shirt: '#f4f2ee' },
  laplace: { h: 1.86, slender: true, hair: ['none', '#000'], mask: 'clown', hat: '#5a3a86', top: '#5a3a86', trim: '#c9a6f0', legs: ['trousers', '#4a2f70'], coat: '#5a3a86', sash: '#c62f35' },
  tear: { h: 1.6, slender: true, hair: ['none', '#000'], mask: 'sad', hat: '#e080a8', top: '#e080a8', trim: '#f4e0ea', legs: ['skirt', '#c9608c'] },
  footman: { h: 1.8, bulk: 2, hair: ['none', '#000'], mask: 'fat', hat: '#e0b83a', top: '#e0b83a', trim: '#4a8a4c', legs: ['trousers', '#c99f2a'], sash: '#3f8a4a' },
  ramiris: { h: 0.55, slender: true, eye: '#d2502e', hair: ['ponytail', '#f4d978'], top: '#2c8a6a', trim: '#f4f2ee', legs: ['skirt', '#2c8a6a'], wings: ['fairy', '#c8f0ff'], aura: '#c8ffb0' },
  shuna: { h: 1.55, slender: true, eye: '#c0405a', hair: ['long', '#f2a6c2'], horns: [2, '#f4eee4'], top: '#f6f3ee', trim: '#c62f35', legs: ['hakama', '#c23a3a'], sash: '#c62f35' },
  treyni: { h: 1.7, slender: true, eye: '#4aa05a', hair: ['long', '#6fbf6a'], top: '#8fdcd0', trim: '#4a8a4c', legs: ['gown', '#7fcfc4'], aura: '#8aff9a' },
  gadra: { h: 1.7, hair: ['bald', '#fff'], beard: ['long', '#eceef0'], top: '#4a3a6a', trim: '#d8b45c', legs: ['robe', '#4a3a6a'], weapon: 'staff', aura: '#b0a0ff' },
  adalmann: { h: 1.85, hair: ['none', '#000'], mask: 'skull', skin: '#e4dcc6', top: '#f0ece2', trim: '#d8b45c', legs: ['robe', '#eee8dc'], scarf: '#5a3a86', sash: '#d8b45c', weapon: 'staff', aura: '#a0ffd0' },
  albert: { h: 1.85, hair: ['long', '#d9c48a'], top: '#8a9098', trim: '#5a3a86', armour: '#9aa2ac', legs: ['trousers', '#4a4f58'], cape: '#3a2a50', weapon: 'sword', aura: '#a0ffd0' },
  jiwu: { h: 1.62, slender: true, eye: '#4a90d8', hair: ['long', '#a6d8ee'], top: '#f4f0f4', trim: '#e08ab0', legs: ['skirt', '#e6b8cc'], cape: '#f2dce6', boots: '#6a43a0', weapon: 'staff' },
  bernie: { h: 1.78, hair: ['short', '#6b4a30'], glasses: true, top: '#4a3a5a', trim: '#d8b45c', legs: ['trousers', '#2a2430'], cape: '#5a3a86', weapon: 'staff' },
  zegion: { h: 2.05, bulk: 1.15, special: 'insect', skin: '#1c2440', eye: '#ff4a3a', hair: ['none', '#000'], horns: [1, '#2f3f78'], top: '#232e58', trim: '#5a78d8', armour: '#2f3f78', legs: ['trousers', '#1c2440'], aura: '#5a78ff' },
  kumara: { h: 1.45, slender: true, eye: '#c06a2a', hair: ['bob', '#7a4f2e'], ears: 'fox', tail: ['fox', '#d99a4a'], top: '#e08a3a', trim: '#f4ead4', legs: ['skirt', '#c9702a'], sash: '#f4ead4' },
  albis: { h: 1.78, slender: true, eye: '#d8a02e', hair: ['long', '#d9b45c'], top: '#f4f2ee', trim: '#d8b45c', legs: ['skirt', '#f0ece2'], weapon: 'staff', blade: '#d8b45c' },
  carillon: { h: 1.98, bulk: 1.25, eye: '#d8a02e', hair: ['spiky', '#f0c95c'], top: '#7a4a2a', trim: '#f0e6cf', legs: ['trousers', '#4a3020'], cape: '#c98a3a', ears: 'wolf' },
  phobio: { h: 1.84, hair: ['short', '#3a2a50'], tail: ['wolf', '#2a2038'], ears: 'wolf', top: '#e8e4ee', trim: '#5a3a86', legs: ['trousers', '#3a2a50'] },
  momiji: { h: 1.6, slender: true, hair: ['long', '#f2f2f4'], ears: 'wolf', top: '#f6f4f0', trim: '#c62f35', legs: ['hakama', '#eeeae2'], sash: '#c62f35' },
  esprit: { h: 1.62, slender: true, hair: ['bob', '#f0d47a'], top: '#8a8f98', trim: '#d8dade', legs: ['skirt', '#3a5a9a'] },
  agera: { h: 1.78, hair: ['short', '#6b4a30'], top: '#7a5534', trim: '#e6dcc4', legs: ['hakama', '#8a8d92'], coat: '#7a5534', weapon: 'katana', blade: '#e8eef2' },
  damrada: { h: 1.82, hair: ['slick', '#e0c06a'], top: '#23232c', trim: '#d8b45c', legs: ['trousers', '#23232c'], coat: '#1c1c24' },
  rigurd: { h: 2, bulk: 1.4, skin: '#7fae4c', hair: ['short', '#e8e4d8'], beard: ['full', '#e8e4d8'], top: '#8a6a3a', trim: '#e6dcc4', legs: ['trousers', '#4a3626'] },
  vaughn: { h: 1.6, bulk: 1.45, hair: ['short', '#7a5a3a'], beard: ['full', '#7a5a3a'], top: '#a9b4bf', armour: '#a9b4bf', trim: '#d8b45c', legs: ['trousers', '#3a4a6a'], weapon: 'club' },
  dorf: { h: 1.66, bulk: 1.15, hair: ['short', '#c0c4ca'], top: '#c8d0d8', armour: '#c8d0d8', trim: '#5b8fd8', legs: ['trousers', '#3a4a6a'], cape: '#2f4a72', weapon: 'spear' },
  anrietta: { h: 1.66, slender: true, hair: ['bob', '#2a2a34'], top: '#2a3040', trim: '#5b8fd8', legs: ['trousers', '#22262f'], scarf: '#22262f', weapon: 'twin' },
  jaine: { h: 1.6, hair: ['long', '#d8d8de'], top: '#3a4a7a', trim: '#d8b45c', legs: ['robe', '#2f3d68'], weapon: 'staff' },
  milim: { h: 1.45, slender: true, eye: '#3a8ad8', hair: ['sidetail', '#f08ab8'], top: '#1d1d26', trim: '#e2b54c', legs: ['skirt', '#1d1d26'], boots: '#1d1d26', aura: '#ff8ad0' },
};

/** Anyone without a card of their own: dressed by side. */
export function heroSpec(id: string, faction: string): HeroSpec {
  const known = HEROES[id];
  if (known) return known;
  if (/Empire/.test(faction)) return { h: 1.8, hair: ['short', '#4a3a30'], top: '#4a2523', trim: '#d8b45c', legs: ['trousers', '#2a2224'], coat: '#5b2a28', weapon: 'sword' };
  if (/Dwargon/.test(faction)) return { h: 1.55, bulk: 1.35, hair: ['short', '#5a4636'], beard: ['full', '#5a4636'], top: '#a9b4bf', armour: '#a9b4bf', trim: '#5b8fd8', legs: ['trousers', '#3a4a6a'], weapon: 'club' };
  return { h: 1.75, hair: ['short', '#3a3230'], top: '#2f5c40', trim: '#e6dcc4', legs: ['trousers', '#2a3028'], cape: '#1f6a45', weapon: 'sword' };
}

function face(k: Kit, s: HeroSpec, y: number, r: number): void {
  const z = -r * 0.88;
  if (s.mask) {
    k.ball(r * 1.04, s.mask === 'skull' ? '#e9e2cd' : '#f6f4f0', { at: [0, y, -r * 0.1], scale: [0.88, 1.08, 0.98] }, 18);
    for (const x of [-1, 1]) {
      if (s.mask === 'skull') {
        k.ball(r * 0.27, '#14100f', { at: [x * r * 0.36, y + r * 0.02, -r * 0.92], scale: [1, 1.05, 0.5] }, 10);
        k.ball(r * 0.09, '#ff5a3a', { at: [x * r * 0.36, y + r * 0.02, -r * 1.05] }, 6);
      } else {
        k.box(r * 0.42, r * 0.07, r * 0.06, s.mask === 'sad' ? '#3a6ad0' : '#2a1a30', { at: [x * r * 0.36, y + r * 0.08, -r * 1.02], rot: [0, 0, x * (s.mask === 'sad' ? -0.45 : 0.45)] });
        k.ball(r * 0.09, s.mask === 'sad' ? '#3a6ad0' : '#d0303a', { at: [x * r * 0.5, y - r * 0.25, -r * 0.92] }, 6);
      }
    }
    if (s.mask === 'skull') { for (let i = -2; i <= 2; i += 1) k.box(r * 0.12, r * 0.2, r * 0.08, '#d8cfb6', { at: [i * r * 0.15, y - r * 0.68, -r * 0.78] }); }
    else k.add(new THREE.TorusGeometry(r * 0.42, r * 0.035, 5, 18, Math.PI * 0.8), '#c62f35', { at: [0, y - r * (s.mask === 'sad' ? 0.95 : 0.2), -r * 0.97], rot: [0, 0, s.mask === 'sad' ? Math.PI * 0.1 : Math.PI * 1.1] });
    return;
  }
  const eye = s.eye ?? '#4a3a30';
  const big = s.slender ? 1.12 : 0.92;
  for (const x of [-1, 1]) {
    if (s.eyepatch && x === -1) {
      k.ball(r * 0.27, '#101014', { at: [x * r * 0.36, y - r * 0.02, z + r * 0.04], scale: [1, 0.95, 0.35] }, 12);
      k.box(r * 1.9, r * 0.06, r * 0.05, '#101014', { at: [0, y + r * 0.28, z * 0.98], rot: [0, 0, 0.3] });
      continue;
    }
    const ex = x * r * 0.36, ey = y - r * 0.04;
    k.ball(r * 0.2 * big, '#ffffff', { at: [ex, ey, z], scale: [1.05, 1.1, 0.28] }, 12);
    k.ball(r * 0.15 * big, eye, { at: [ex, ey - r * 0.01, z - r * 0.045], scale: [0.85, 1.12, 0.25] }, 12);
    k.ball(r * 0.075 * big, '#0c0c12', { at: [ex, ey - r * 0.01, z - r * 0.075], scale: [0.8, 1.2, 0.3] }, 8);
    k.ball(r * 0.04, '#ffffff', { at: [ex + r * 0.05, ey + r * 0.09, z - r * 0.1] }, 6);
    k.box(r * 0.46 * big, r * 0.065, r * 0.06, '#17131a', { at: [ex, ey + r * 0.215 * big, z - r * 0.04], rot: [0, x * 0.35, x * 0.12] });
    k.box(r * 0.36, r * 0.05, r * 0.05, s.hair[0] === 'none' ? '#2a2018' : s.hair[1], { at: [ex, ey + r * 0.42, z - r * 0.01], rot: [0, x * 0.35, x * (s.slender ? 0.08 : 0.2)] });
    if (s.glasses) k.add(new THREE.TorusGeometry(r * 0.26, r * 0.025, 5, 16), '#20202a', { at: [ex, ey, z - r * 0.12] });
  }
  k.box(r * 0.2, r * 0.03, r * 0.04, '#8a4a44', { at: [0, y - r * 0.55, -r * 0.8] });
  k.cone(r * 0.05, r * 0.14, s.skin ?? '#f2cfb4', { at: [0, y - r * 0.26, -r * 1], rot: [-0.9, 0, 0] }, 5);
}

function hair(k: Kit, s: HeroSpec, y: number, r: number, H: number): void {
  const [style, c] = s.hair;
  if (style === 'none' || style === 'bald') return;
  const back = { part: PART.CLOTH, pivot: y } as const;
  // Cap, then the fringe as tapering locks.
  k.add(new THREE.SphereGeometry(r * 1.1, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), c, { at: [0, y + r * 0.12, r * 0.06], scale: [0.98, 1.06, 1.05] });
  k.ball(r * 1.08, c, { at: [0, y + r * 0.02, r * 0.24], scale: [0.97, 1.02, 0.92] }, 18);
  if (style === 'slick') {
    for (let i = -3; i <= 3; i += 1) k.strand([[i * r * 0.2, y + r * 0.75, -r * 0.85], [i * r * 0.27, y + r * 1.2, -r * 0.2], [i * r * 0.26, y + r * 0.7, r * 0.9], [i * r * 0.2, y - r * 0.3, r * 1.1]], r * 0.17, r * 0.05, c);
    return;
  }
  const n = 7;
  for (let i = 0; i < n; i += 1) {
    const t = (i / (n - 1) - 0.5) * 2, a = t * 1.15;
    const long = 0.55 + Math.abs(t) * 0.6 + (i % 2) * 0.12;
    k.strand([[Math.sin(a) * r * 0.62, y + r * 1.02, -Math.cos(a) * r * 0.6], [Math.sin(a) * r * 1.0, y + r * 0.62, -Math.cos(a) * r * 1.02], [Math.sin(a * 1.08) * r * 1.02, y + r * (0.75 - long), -Math.cos(a) * r * 1.0]], r * 0.21, r * 0.02, i === 3 && s.streak ? s.streak : c);
  }
  for (const x of [-1, 1]) {
    const drop = style === 'short' || style === 'spiky' ? 0.55 : 1.7;
    k.strand([[x * r * 0.85, y + r * 0.7, -r * 0.3], [x * r * 1.08, y, -r * 0.42], [x * r * 0.98, y - r * drop, -r * 0.5]], r * 0.2, r * 0.03, s.streak && x < 0 ? s.streak : c, back);
  }
  if (style === 'spiky' || style === 'short') {
    const m = style === 'spiky' ? 20 : 13;
    for (let i = 0; i < m; i += 1) {
      const a = i * 2.399, u = Math.sqrt((i + 0.5) / m) * 1.35;
      const dx = Math.sin(a) * Math.sin(u), dz = Math.cos(a) * Math.sin(u) + 0.25, dy = Math.cos(u);
      const L = r * (style === 'spiky' ? 0.85 : 0.35);
      k.strand([[dx * r * 0.85, y + r * 0.1 + dy * r * 0.9, dz * r * 0.85], [dx * (r + L * 0.5), y + r * 0.12 + dy * (r + L * 0.55), dz * (r + L * 0.5)], [dx * (r + L) , y + dy * (r + L) + r * 0.1 - L * 0.1, dz * (r + L) + L * 0.25]], r * 0.27, r * 0.015, c, {}, 5);
    }
    return;
  }
  if (style === 'long' || style === 'straight') {
    const len = H * 0.36;
    for (let i = 0; i < 9; i += 1) {
      const t = (i / 8 - 0.5) * 2;
      k.strand([[t * r * 0.8, y + r * 0.55, r * 0.75], [t * r * 1.15, y - r * 0.7, r * (1.2 - Math.abs(t) * 0.4)], [t * r * 1.45, y - len * 0.6, r * 1.25], [t * r * 1.3 + (i % 2 ? 0.02 : -0.02), y - len * (1 - Math.abs(t) * 0.12), r * 1.35]], r * 0.34, r * 0.04, s.streak && i % 4 === 1 ? s.streak : c, back);
    }
  } else if (style === 'bob') {
    for (let i = 0; i < 11; i += 1) { const a = 0.75 + (i / 10) * (Math.PI * 2 - 1.5); k.strand([[-Math.sin(a) * r * 0.8, y + r * 0.6, -Math.cos(a) * r * 0.8], [-Math.sin(a) * r * 1.15, y - r * 0.2, -Math.cos(a) * r * 1.12], [-Math.sin(a) * r * 0.98, y - r * 1.05, -Math.cos(a) * r * 0.95]], r * 0.27, r * 0.06, c); }
  } else if (style === 'ponytail' || style === 'sidetail') {
    const sx = style === 'sidetail' ? -r * 0.95 : 0, zz = style === 'sidetail' ? r * 0.25 : r * 1.05;
    k.ball(r * 0.24, s.trim, { at: [sx * 1.05, y + r * 0.75, zz] }, 10);
    for (let i = 0; i < 4; i += 1) { const o = (i - 1.5) * r * 0.2; k.strand([[sx + o * 0.3, y + r * 0.75, zz], [sx * 1.6 + o, y + r * 0.75, zz + r * 0.55], [sx * 1.7 + o * 1.4, y - r * 1.2, zz + r * 0.75], [sx * 1.5 + o, y - H * (0.27 + (i % 2) * 0.04), zz + r * 0.55]], r * 0.27, r * 0.03, c, back); }
  } else if (style === 'buns') {
    for (const x of [-1, 1]) {
      k.ball(r * 0.46, c, { at: [x * r * 0.85, y + r * 0.95, r * 0.2] }, 14);
      k.ball(r * 0.2, s.trim, { at: [x * r * 0.85, y + r * 0.62, r * 0.12] }, 8);
      for (const o of [-0.12, 0.12]) k.strand([[x * r * 0.95, y + r * 0.8, r * 0.35], [x * r * 1.7, y - r * 0.4, r * 0.7 + o], [x * r * 1.9, y - H * 0.25, r * 0.8 + o], [x * r * 1.6, y - H * 0.42, r + o]], r * 0.25, r * 0.03, c, back);
    }
  }
}

function weapon(k: Kit, s: HeroSpec, H: number, hx: number, hy: number, hz: number): void {
  const steel = s.blade ?? '#dfe6ea';
  const R = {};
  switch (s.weapon) {
    case 'katana': case 'sword': {
      const L = H * (s.weapon === 'katana' ? 0.56 : 0.5), curve = s.weapon === 'katana' ? 0.05 : 0;
      // Held low, point to the ground at the side.
      k.strand([[hx, hy, hz + 0.1], [hx, hy, hz - 0.1]], 0.02, 0.018, '#2a2024', R, 6);
      k.cyl(0.048, 0.048, 0.014, s.trim, { at: [hx, hy, hz - 0.11], rot: [Math.PI / 2, 0, 0] }, 12);
      k.strand([[hx, hy, hz - 0.12], [hx + 0.02, hy - L * 0.24, hz - L * 0.42 - curve], [hx + 0.05, hy - L * 0.55, hz - L * 0.78]], 0.026, 0.006, steel, R, 4);
      if (s.weapon === 'katana') k.strand([[-hx * 0.9, H * 0.54, -0.1], [-hx * 1.1, H * 0.46, 0.18], [-hx * 1.25, H * 0.42, 0.55]], 0.024, 0.02, '#17171c', {}, 6);
      break;
    }
    case 'twin':
      for (const x of [-1, 1]) k.box(0.012, 0.52, 0.03, steel, { at: [x * hx * 1.05, hy + 0.02, hz + 0.2], rot: [1.25, 0, 0] }).cyl(0.016, 0.016, 0.14, '#20202a', { at: [x * hx * 1.05, hy, hz], rot: [Math.PI / 2, 0, 0] }, 6);
      break;
    case 'greatsword':
      k.cyl(0.024, 0.024, 0.42, '#2a2024', { at: [hx, hy + 0.02, hz], rot: [0.12, 0, 0] }, 8);
      k.box(0.3, 0.05, 0.07, s.trim, { at: [hx, hy + 0.25, hz + 0.03] });
      k.box(0.17, H * 0.78, 0.035, steel, { at: [hx, hy + 0.27 + H * 0.39, hz + 0.09], rot: [0.12, 0, 0] });
      k.box(0.05, H * 0.72, 0.042, '#3a3f4c', { at: [hx, hy + 0.27 + H * 0.38, hz + 0.09], rot: [0.12, 0, 0] });
      k.cone(0.12, 0.25, steel, { at: [hx, hy + 0.38 + H * 0.78, hz + 0.19], rot: [0.12, 0, 0], scale: [1, 1, 0.2] }, 4);
      break;
    case 'club':
      k.cyl(0.055, 0.02, 0.62, '#6d5232', { at: [hx, hy + 0.2, hz - 0.05], rot: [-0.3, 0, 0] }, 8).ball(0.09, '#5b4329', { at: [hx, hy + 0.5, hz - 0.15] }, 8);
      break;
    case 'staff':
      k.cyl(0.018, 0.02, H * 1.05, s.blade ?? '#6d4a32', { at: [hx, H * 0.53, hz] }, 8);
      k.ball(0.075, s.aura ?? '#ff5a4a', { at: [hx, H * 1.09, hz] }, 14).add(new THREE.TorusGeometry(0.11, 0.014, 6, 22), s.trim, { at: [hx, H * 1.09, hz] });
      break;
    case 'spear':
      k.cyl(0.018, 0.018, H * 1.3, '#6d5232', { at: [hx, H * 0.66, hz] }, 8).cone(0.05, 0.3, steel, { at: [hx, H * 1.38, hz], scale: [1, 1, 0.35] }, 4);
      for (const x of [-1, 1]) k.cone(0.03, 0.2, steel, { at: [hx + x * 0.08, H * 1.26, hz], rot: [0, 0, -x * 0.35] }, 4);
      break;
    case 'pistol':
      k.box(0.03, 0.045, 0.22, '#1c1c22', { at: [hx, hy + 0.03, hz - 0.1] }).box(0.028, 0.11, 0.04, '#3a2a20', { at: [hx, hy - 0.03, hz], rot: [0.2, 0, 0] });
      break;
    default:
  }
}

/** The figure as one geometry (colours per vertex; hair, capes and tails marked as cloth). */
export function heroGeometry(s: HeroSpec): THREE.BufferGeometry {
  if (s.special === 'wolf') {
    const own = new Kit();
    own.cone(0.09, 0.75, '#e9edf6', { at: [0, 2.75, -1.75], rot: [-0.5, 0, 0] }, 8);
    const base = wolfGeometry(0, false, s.top, s.trim).scale(1.45, 1.45, 1.45);
    return merge(base, own.build());
  }
  const k = new Kit();
  const H = s.h, b = s.bulk ?? 1, skin = s.skin ?? '#f2cfb4';
  const slim = s.slender ? 0.86 : 1;
  const r = H * (s.h < 1 ? 0.085 : 0.071) * (s.special === 'goblin' ? 1.25 : 1);
  const headY = H - r * 1.12, sh = H * 0.815, waist = H * 0.6, hip = H * 0.52;
  const [legs, legCol] = s.legs;
  const boots = s.boots ?? '#1b1a1f';

  // Legs, or what covers them.
  const covered = legs === 'gown' || legs === 'robe';
  for (const x of [-1, 1]) {
    const lx = x * H * 0.05 * b, bare = legs === 'skirt';
    k.capsule(H * 0.041 * b * slim, H * 0.2, bare ? '#2a2630' : legCol, { at: [lx, hip * 0.72, 0] }, 12);
    k.capsule(H * 0.031 * b * slim, H * 0.17, boots, { at: [lx * 1.08, hip * 0.29, 0.005 * H] }, 12);
    k.ball(H * 0.036 * b, boots, { at: [lx * 1.1, H * 0.022, -H * 0.03], scale: [0.85, 0.62, 1.7] }, 12);
    k.cyl(H * 0.039 * b * slim, H * 0.037 * b * slim, H * 0.018, s.trim, { at: [lx * 1.08, hip * 0.46, 0] }, 12);
  }
  const cloth = { part: PART.CLOTH, pivot: hip } as const;
  if (covered) k.lathe([[H * 0.075 * b * slim, waist], [H * 0.1 * b, hip], [H * 0.125 * b, H * 0.3], [H * 0.175 * b, H * 0.03], [H * 0.17 * b, H * 0.02]], legCol, { ...cloth, flat: 0.85 }, 28).lathe([[H * 0.177 * b, H * 0.045], [H * 0.179 * b, H * 0.022]], s.trim, { ...cloth, flat: 0.86 }, 28);
  if (legs === 'hakama') for (const x of [-1, 1]) k.lathe([[H * 0.055 * b, hip + H * 0.06], [H * 0.075 * b, H * 0.34], [H * 0.1 * b, H * 0.07]], legCol, { ...cloth, at: [x * H * 0.052, 0, 0], flat: 0.85 }, 14);
  if (legs === 'skirt') k.lathe([[H * 0.072 * slim, waist], [H * 0.1, hip + H * 0.01], [H * 0.15, H * 0.4], [H * 0.147, H * 0.395]], legCol, { ...cloth, flat: 0.9 }, 24).lathe([[H * 0.152, H * 0.408], [H * 0.153, H * 0.396]], s.trim, { ...cloth, flat: 0.9 }, 24);

  // Trunk.
  const chest = H * 0.098 * b * (s.slender ? 0.88 : 1.04);
  k.lathe([[H * 0.075 * b, hip - H * 0.03], [H * 0.082 * b * slim, hip + H * 0.02], [H * 0.068 * b * slim, waist + H * 0.01], [chest * 0.92, H * 0.7], [chest, H * 0.755], [chest * 0.82, sh - H * 0.004], [H * 0.03, sh + H * 0.02]], s.top, { flat: 0.7 }, 24);
  k.cyl(H * 0.028 * b, H * 0.033 * b, H * 0.075, skin, { at: [0, sh + H * 0.03, 0] }, 12);
  if (s.shirt) k.box(H * 0.055, H * 0.16, H * 0.02, s.shirt, { at: [0, H * 0.735, -chest * 0.68], rot: [-0.06, 0, 0] }).box(H * 0.018, H * 0.13, H * 0.024, s.streak ?? '#23232c', { at: [0, H * 0.73, -chest * 0.71], rot: [-0.06, 0, 0] });
  else k.box(H * 0.012, H * 0.2, H * 0.012, s.trim, { at: [0, H * 0.7, -chest * 0.71] });
  k.cyl(H * 0.076 * b * slim, H * 0.08 * b * slim, H * (s.sash ? 0.06 : 0.026), s.sash ?? '#241d1a', { at: [0, waist - H * 0.015, 0], scale: [1, 1, 0.76] }, 20);
  if (s.sash) k.strand([[H * 0.05, waist, -H * 0.05], [H * 0.09, hip, -H * 0.08], [H * 0.08, H * 0.36, -H * 0.09]], H * 0.018, H * 0.012, s.sash, cloth, 5);
  if (s.armour) {
    k.lathe([[H * 0.074 * b, waist + H * 0.02], [chest * 1.04, H * 0.7], [chest * 1.08, H * 0.76], [chest * 0.7, sh]], s.armour, { flat: 0.74 }, 20);
    k.box(H * 0.03, H * 0.13, H * 0.02, s.trim, { at: [0, H * 0.72, -chest * 0.8] });
    for (const x of [-1, 1]) k.ball(H * 0.062 * b, s.armour, { at: [x * chest * 1.22, sh - H * 0.012, 0], scale: [1.05, 0.8, 1.05] }, 14).cyl(H * 0.05 * b, H * 0.056 * b, H * 0.012, s.trim, { at: [x * chest * 1.24, sh - H * 0.045, 0] }, 14);
  } else for (const x of [-1, 1]) k.ball(H * 0.043 * b * slim, s.coat ?? s.top, { at: [x * chest * 1.02, sh - H * 0.018, 0] }, 12);

  // Arms: upper, fore, hand. The right one brings the weapon forward.
  const hold = s.weapon && s.weapon !== 'none';
  const sleeve = s.coat ?? s.top;
  let hand: [number, number, number] = [0, 0, 0];
  for (const x of [-1, 1]) {
    const fwd = x === 1 && hold ? 1 : 0;
    const S: [number, number, number] = [x * chest * 1.1, sh - H * 0.03, 0];
    const E: [number, number, number] = [x * (chest * 1.1 + H * 0.045), sh - H * 0.17, H * (0.012 - fwd * 0.01)];
    const W: [number, number, number] = [x * (chest * 1.1 + H * (0.055 + fwd * 0.02)), sh - H * (0.31 - fwd * 0.05), -H * (0.03 + fwd * 0.1)];
    const wide = legs === 'hakama' || legs === 'robe';
    k.strand([S, E], H * 0.034 * b * slim, H * 0.029 * b * slim, sleeve, {}, 10);
    k.strand([E, W], H * 0.029 * b * slim, H * (wide ? 0.048 : 0.024) * b * slim, sleeve, {}, 10);
    k.ball(H * (wide ? 0.047 : 0.027) * b * slim, s.trim, { at: W, scale: [1, 0.35, 1] }, 10);
    k.ball(H * 0.024 * (0.7 + b * 0.3), s.special === 'insect' ? s.top : skin, { at: [W[0], W[1] - H * 0.02, W[2] - H * 0.008], scale: [0.8, 1.25, 1] }, 10);
    if (x === 1) hand = [W[0], W[1] - H * 0.024, W[2] - H * 0.012];
  }
  weapon(k, s, H, hand[0], hand[1], hand[2]);

  // Coat skirts open at the front, capes from the shoulders.
  if (s.coat) k.lathe([[H * 0.083 * b * slim, waist], [H * 0.108 * b, hip], [H * 0.135 * b, H * 0.36], [H * 0.16 * b, H * 0.2], [H * 0.156 * b, H * 0.197]], s.coat, { ...cloth, from: Math.PI + 0.5, sweep: Math.PI * 2 - 1, flat: 0.88 }, 26).lathe([[H * 0.162 * b, H * 0.216], [H * 0.163 * b, H * 0.198]], s.trim, { ...cloth, from: Math.PI + 0.5, sweep: Math.PI * 2 - 1, flat: 0.88 }, 26);
  if (s.coat) for (const x of [-1, 1]) k.box(H * 0.028, H * 0.2, H * 0.016, s.trim, { at: [x * H * 0.036, H * 0.725, -chest * 0.7], rot: [-0.05, 0, x * -0.16] });
  if (s.cape) k.lathe([[chest * 0.9, sh + H * 0.012], [chest * 1.42, sh - H * 0.05], [chest * 1.5, H * 0.5], [chest * 1.95, H * 0.1], [chest * 1.92, H * 0.095]], s.cape, { part: PART.CLOTH, pivot: sh, from: -1.25, sweep: 2.5, flat: 0.95, at: [0, 0, H * 0.012] }, 22);
  if (s.scarf) {
    k.add(new THREE.TorusGeometry(H * 0.052 * b, H * 0.027, 8, 20), s.scarf, { at: [0, sh + H * 0.028, 0], rot: [Math.PI / 2, 0, 0] });
    k.strand([[H * 0.03, sh + H * 0.02, H * 0.05], [H * 0.06, sh - H * 0.08, H * 0.11], [H * 0.08, sh - H * 0.27, H * 0.15]], H * 0.024, H * 0.02, s.scarf, { part: PART.CLOTH, pivot: sh });
  }

  // Head.
  k.ball(r, skin, { at: [0, headY, 0], scale: [0.9, 1.08, 0.96] }, 22);
  if (s.special !== 'boar' && s.special !== 'dragonewt') k.cone(r * 0.62, r * 0.85, skin, { at: [0, headY - r * 0.72, -r * 0.16], rot: [Math.PI, 0, 0] }, 14);
  if (s.special === 'dragonewt' || s.special === 'boar') {
    const sn = s.special === 'boar';
    k.ball(r * 0.62, skin, { at: [0, headY - r * 0.3, -r * 0.95], scale: [0.95, 0.75, sn ? 0.9 : 1.55] }, 14);
    if (sn) { k.cyl(r * 0.36, r * 0.36, r * 0.15, '#c79a80', { at: [0, headY - r * 0.22, -r * 1.5], rot: [Math.PI / 2, 0, 0] }, 12); for (const x of [-1, 1]) k.strand([[x * r * 0.42, headY - r * 0.62, -r * 1.1], [x * r * 0.62, headY - r * 0.4, -r * 1.4], [x * r * 0.62, headY + r * 0.05, -r * 1.42]], r * 0.12, r * 0.02, '#f2ead2').cone(r * 0.3, r * 0.6, skin, { at: [x * r * 0.75, headY + r * 0.95, 0], rot: [0, 0, -x * 0.6] }, 6); }
    else for (const x of [-1, 1]) k.strand([[x * r * 0.5, headY + r * 0.8, r * 0.1], [x * r * 0.85, headY + r * 1.4, r * 0.5], [x * r * 0.8, headY + r * 1.9, r * 1.1]], r * 0.2, r * 0.02, '#e6d9b8');
    for (const x of [-1, 1]) k.ball(r * 0.16, s.eye ?? '#f0c43a', { at: [x * r * 0.48, headY + r * 0.22, -r * 0.78] }, 10).ball(r * 0.07, '#0c0c10', { at: [x * r * 0.5, headY + r * 0.22, -r * 0.92] }, 6);
  } else if (s.special === 'insect') {
    k.ball(r * 1.12, s.armour!, { at: [0, headY + r * 0.1, r * 0.05], scale: [0.9, 1.05, 1.05] }, 16);
    for (const x of [-1, 1]) k.ball(r * 0.3, s.eye!, { at: [x * r * 0.45, headY, -r * 0.85], scale: [1, 0.55, 0.5], rot: [0, 0, x * 0.35] }, 10).box(H * 0.012, H * 0.17, H * 0.05, s.trim, { at: [x * H * 0.155 * b, sh - H * 0.25, 0.03], rot: [0.2, 0, x * 0.2] });
  } else face(k, s, headY, r);
  hair(k, s, headY, r, H);

  if (s.horns) {
    const [n, c] = s.horns;
    for (const x of n === 1 ? [0] : [-1, 1]) k.strand([[x * r * 0.42, headY + r * 0.82, -r * 0.72], [x * r * 0.62, headY + r * 1.35, -r * 0.92], [x * r * 0.6, headY + r * 1.95, -r * 0.7]], r * 0.17, r * 0.015, c);
  }
  if (s.ears === 'long' || s.special === 'goblin') for (const x of [-1, 1]) k.cone(r * 0.22, r * (s.special === 'goblin' ? 1.5 : 1), skin, { at: [x * r * 1.35, headY + r * 0.12, r * 0.12], rot: [0.2, 0, -x * 1.2], scale: [1, 1, 0.5] }, 6);
  if (s.ears === 'wolf' || s.ears === 'fox') for (const x of [-1, 1]) k.cone(r * 0.32, r * (s.ears === 'fox' ? 1 : 0.8), s.hair[1], { at: [x * r * 0.6, headY + r * 1.3, r * 0.05], rot: [0, 0, -x * 0.2], scale: [1, 1, 0.55] }, 6).cone(r * 0.18, r * 0.55, '#f2c4b8', { at: [x * r * 0.6, headY + r * 1.24, -r * 0.09], rot: [0, 0, -x * 0.2], scale: [1, 1, 0.4] }, 5);
  if (s.beard) {
    const [kind, c] = s.beard;
    if (kind !== 'long') for (const x of [-1, 1]) k.strand([[0, headY - r * 0.4, -r * 1.02], [x * r * 0.3, headY - r * 0.42, -r * 0.98], [x * r * 0.5, headY - r * 0.58, -r * 0.8]], r * 0.09, r * 0.02, c);
    if (kind === 'full') k.ball(r * 0.66, c, { at: [0, headY - r * 0.98, -r * 0.36], scale: [1.02, 0.72, 0.85] }, 14);
    if (kind === 'long') for (let i = -1; i <= 1; i += 1) k.strand([[i * r * 0.25, headY - r * 0.55, -r * 0.8], [i * r * 0.3, headY - r * 1.8, -r * 1.25], [i * r * 0.1, headY - r * 3.3, -r * 1.2]], r * 0.3, r * 0.03, c);
  }
  if (s.hat) {
    if (s.mask) for (const x of [-1, 0, 1]) k.strand([[x * r * 0.4, headY + r * 0.6, 0], [x * r * 1.1, headY + r * 1.5, r * 0.2], [x * r * 1.9, headY + r * (x ? 1.1 : 2.2), r * 0.3]], r * 0.6, r * 0.06, x ? s.hat : s.trim).ball(r * 0.17, '#e2b54c', { at: [x * r * 1.95, headY + r * (x ? 1.05 : 2.25), r * 0.3] }, 8);
    else k.add(new THREE.SphereGeometry(r * 1.2, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), s.hat, { at: [0, headY + r * 0.25, 0] }).cyl(r * 1.28, r * 1.3, r * 0.16, s.trim, { at: [0, headY + r * 0.45, 0] }, 18);
  }
  if (s.tail) {
    const [kind, c] = s.tail, fat = kind === 'fox' ? 0.075 : kind === 'dragon' ? 0.07 : 0.04;
    const n = kind === 'fox' ? 3 : 1;
    for (let i = 0; i < n; i += 1) { const o = (i - (n - 1) / 2) * H * 0.12; k.strand([[0, hip, H * 0.06], [o * 0.6, hip - H * 0.12, H * 0.2], [o * 1.4, kind === 'dragon' ? H * 0.08 : H * 0.3, H * 0.36], [o * 2, kind === 'dragon' ? H * 0.05 : H * 0.52, H * 0.55]], H * fat, H * 0.01, c, cloth, 9); }
  }
  if (s.wings) {
    const [kind, c] = s.wings;
    for (const x of [-1, 1]) {
      const g = new THREE.BufferGeometry();
      const p = kind === 'fairy' ? [[0, 0.72, 0.06], [0.32, 0.98, 0.16], [0.42, 0.78, 0.16], [0.3, 0.55, 0.14]] : [[0, 0.76, 0.07], [0.3, 1.05, 0.2], [0.72, 0.86, 0.28], [0.5, 0.62, 0.22], [0.26, 0.5, 0.16]];
      const v: number[] = [];
      for (let i = 1; i < p.length - 1; i += 1) for (const q of [p[0], p[i], p[i + 1], p[0], p[i + 1], p[i]]) v.push(q[0] * H * x, q[1] * H, q[2] * H);
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      k.add(g, c, { part: PART.FLAP, pivot: x });
    }
  }
  return k.build();
}

function merge(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const n of ['position', 'normal', 'color', 'aPart'] as const) {
    const p = a.getAttribute(n), q = b.getAttribute(n);
    const out = new Float32Array(p.array.length + q.array.length);
    out.set(p.array);
    out.set(q.array, p.array.length);
    g.setAttribute(n, new THREE.BufferAttribute(out, p.itemSize));
  }
  a.dispose();
  b.dispose();
  g.computeBoundingSphere();
  return g;
}

/* ------------------------------------------------------------------ materials */

const SWAY = /* glsl */ `
  attribute vec2 aPart;
  uniform float uTime;
  uniform float uSeed;
  void heroPose(inout vec3 p) {
    float breathe = sin(uTime * 1.7 + uSeed) * 0.004;
    p.y += p.y * breathe;
    if (aPart.x > 6.5) {
      float d = clamp((aPart.y - p.y), 0.0, 2.0);
      p.z += (sin(uTime * 2.1 + p.y * 3.0 + uSeed) * 0.5 + 0.65) * d * d * 0.16;
      p.x += sin(uTime * 1.6 + p.y * 2.4 + uSeed * 2.0) * d * d * 0.07;
    } else if (aPart.x > 5.5) {
      float a = sin(uTime * 5.0 + uSeed) * 0.3 * aPart.y;
      p.z += abs(p.x) * sin(uTime * 5.0 + uSeed) * 0.25;
      p.y += abs(p.x) * a * aPart.y;
    }
  }`;

let ramp: THREE.DataTexture | null = null;
function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  ramp = new THREE.DataTexture(new Uint8Array([95, 150, 225, 255]), 4, 1, THREE.RedFormat);
  ramp.magFilter = THREE.NearestFilter;
  ramp.minFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

export interface HeroModel { group: THREE.Group; tick(t: number): void; dispose(): void; height: number }

export function createHero(id: string, faction: string): HeroModel {
  const spec = heroSpec(id, faction);
  const geo = heroGeometry(spec);
  const uniforms = { uTime: { value: 0 }, uSeed: { value: (id.length * 7.13 + id.charCodeAt(0)) % 6.28 } };
  const patch = (m: THREE.Material, grow: number) => {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${SWAY}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n heroPose(transformed);${grow ? `\n { float dist = length((modelViewMatrix * vec4(transformed, 1.0)).xyz); transformed += normal * clamp(dist * 0.0012, 0.0035, ${grow.toFixed(3)}); }` : ''}`);
    };
    m.customProgramCacheKey = () => `hero${grow}`;
  };
  const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), side: THREE.DoubleSide });
  patch(toon, 0);
  const ink = new THREE.MeshBasicMaterial({ color: 0x120d12, side: THREE.BackSide });
  patch(ink, 0.05);
  const group = new THREE.Group();
  const body = new THREE.Mesh(geo, toon);
  body.castShadow = true;
  body.receiveShadow = true;
  const line = new THREE.Mesh(geo, ink);
  group.add(body, line);
  let aura: THREE.Mesh | null = null;
  if (spec.aura) {
    // Magicules at the feet: a slow rotating ring of light, no wall of glow over the figure.
    aura = new THREE.Mesh(new THREE.RingGeometry(spec.h * 0.42, spec.h * 0.5, 48, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.aura).multiplyScalar(1.8), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.06;
    group.add(aura);
  }
  if (spec.h < 1) for (const c of group.children) c.position.y += 1.5; // Ramiris flies at eye level
  return {
    group,
    height: spec.h < 1 ? 2.1 : spec.h,
    tick(t) {
      uniforms.uTime.value = t;
      if (aura) aura.scale.setScalar(1 + Math.sin(t * 2.2) * 0.07);
    },
    dispose() {
      geo.dispose();
      toon.dispose();
      ink.dispose();
      if (aura) { aura.geometry.dispose(); (aura.material as THREE.Material).dispose(); }
    },
  };
}

export function disposeHeroCaches(): void {
  ramp?.dispose();
  ramp = null;
}
