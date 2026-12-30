/**
 * The line of control as a thing in the landscape: a low curtain of light in
 * two colours, teeth towards the enemy where the front moves, posts where it
 * is dug in, the dated earlier positions as thin lines on the ground, and
 * broad arrows along the axis of an advance. Same polylines as the 2D map.
 */
import * as THREE from 'three';

import { ADVANCE, DUG_IN, type Frontline } from '@/map/field/frontline';
import { respace } from '@/map/field/polyline';
import { FACTION_COLOR } from '@/lib/palette';

const MAX = 9000; // points along all fronts

export interface Frontline3D { group: THREE.Group; set(f: Frontline | null): void; tick(t: number, distance: number): void; dispose(): void }

export function createFrontline3D(wx: number, wz: number, ground: (x: number, y: number) => number): Frontline3D {
  const group = new THREE.Group();
  const E = new THREE.Color(FACTION_COLOR.empire).multiplyScalar(2.3), A = new THREE.Color('#35d6a4').multiplyScalar(1.5);
  const make = (verts: number, tris: number) => {
    const g = new THREE.BufferGeometry();
    for (const [n, k] of [['position', 3], ['aColor', 3], ['aUv', 3]] as const) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(verts * k), k).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(tris * 3), 1).setUsage(THREE.DynamicDrawUsage));
    return g;
  };
  const uniforms = { uTime: { value: 0 }, uScale: { value: 1 } };
  const wall = make(MAX * 2, MAX * 2), flat = make(MAX * 10, MAX * 8);
  const wallMat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec3 aColor; attribute vec3 aUv; uniform float uScale; varying vec3 vC; varying vec3 vU; void main() { vC = aColor; vU = aUv; vec3 p = position; p.y += aUv.y * 1.1 * uScale; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    fragmentShader: `uniform float uTime; varying vec3 vC; varying vec3 vU;
      void main() { float h = 1.0 - vU.y; float w = 0.72 + 0.28 * sin(vU.x * 5.0 - uTime * 1.6) * sin(vU.x * 1.7 + uTime * 0.7);
        float a = pow(h, 2.6) * 0.55 * w + smoothstep(0.93, 1.0, h) * 0.9; a *= 0.65 + 0.6 * vU.z; gl_FragColor = vec4(vC * a, 1.0); }`,
  });
  const flatMat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'attribute vec3 aColor; attribute vec3 aUv; varying vec3 vC; varying vec3 vU; void main() { vC = aColor; vU = aUv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; varying vec3 vC; varying vec3 vU;
      void main() { float a = vU.z; if (vU.y > 0.5) { float d = fract(vU.x * 2.2); if (d > 0.62) discard; }
        if (vU.y < -0.5) a *= 0.35 + 0.65 * smoothstep(0.0, 0.5, vU.x) * (0.75 + 0.25 * sin(vU.x * 9.0 - uTime * 4.0));
        gl_FragColor = vec4(vC, a);
      }`,
  });
  const wallMesh = new THREE.Mesh(wall, wallMat), flatMesh = new THREE.Mesh(flat, flatMat);
  for (const [m, o] of [[wallMesh, 5], [flatMesh, 4]] as const) { m.frustumCulled = false; m.renderOrder = o; group.add(m); }

  const V = { n: 0, i: 0, g: wall }, F = { n: 0, i: 0, g: flat };
  type Pen = typeof V;
  const room = (p: Pen, v: number, i: number) => (p.n + v) * 3 <= p.g.attributes.position.array.length && p.i + i <= p.g.index!.array.length;
  const vert = (p: Pen, x: number, y: number, z: number, c: THREE.Color, u: number, v: number, w: number): number => {
    const o = p.n * 3;
    p.g.attributes.position.array.set([x, y, z], o);
    p.g.attributes.aColor.array.set([c.r, c.g, c.b], o);
    p.g.attributes.aUv.array.set([u, v, w], o);
    p.n += 1;
    return p.n - 1;
  };
  const tri = (p: Pen, a: number, b: number, c: number) => { p.g.index!.array.set([a, b, c], p.i); p.i += 3; };
  const gy = (x: number, z: number) => ground(x / wx + 0.5, z / wz + 0.5);

  const world = (pts: Float32Array) => { const o = new Float32Array(pts.length); for (let i = 0; i < pts.length; i += 2) { o[i] = (pts[i] - 0.5) * wx; o[i + 1] = (pts[i + 1] - 0.5) * wz; } return o; };
  const ribbon = (s: ReturnType<typeof respace>, off: number, half: number, c: THREE.Color, dash: number, alpha: number) => {
    let a = -1, b = -1;
    for (let k = 0; k < s.n; k += 1) {
      if (!room(F, 2, 6)) return;
      const x0 = s.x[k] + s.nx[k] * (off + half), z0 = s.y[k] + s.ny[k] * (off + half), x1 = s.x[k] + s.nx[k] * (off - half), z1 = s.y[k] + s.ny[k] * (off - half);
      const y = gy(s.x[k], s.y[k]) + 0.05;
      const p = vert(F, x0, Math.max(y, gy(x0, z0) + 0.04), z0, c, k * 0.1, dash, alpha), q = vert(F, x1, Math.max(y, gy(x1, z1) + 0.04), z1, c, k * 0.1, dash, alpha);
      if (a >= 0) { tri(F, a, b, p); tri(F, b, q, p); }
      a = p; b = q;
    }
  };

  return {
    group,
    set(f) {
      V.n = V.i = F.n = F.i = 0;
      const white = new THREE.Color(1, 0.97, 0.9), dark = { e: new THREE.Color('#3d0806'), a: new THREE.Color('#06281d') };
      if (f) {
        const pts = world(f.now.pts);
        for (let l = 0; l < f.now.start.length - 1; l += 1) {
          if (f.now.start[l + 1] - f.now.start[l] < 4) continue;
          const s = respace(pts, f.now.state, f.now.start[l], f.now.start[l + 1], 0.1, 4);
          const emp = f.now.side[l] === 1, own = emp ? E : A, foe = emp ? A : E, ink = emp ? dark.e : dark.a, inkFoe = emp ? dark.a : dark.e;
          for (const [c, o] of [[own, 0.035], [foe, -0.035]] as const) {
            let a = -1, b = -1;
            for (let k = 0; k < s.n; k += 1) {
              if (!room(V, 2, 6)) break;
              const x = s.x[k] + s.nx[k] * o, z = s.y[k] + s.ny[k] * o, y = gy(x, z) + 0.03, hot = s.state[k] === DUG_IN ? 0 : 1;
              const p = vert(V, x, y, z, c, k * 0.1, 0, hot), q = vert(V, x, y, z, c, k * 0.1, 1, hot);
              if (a >= 0) { tri(V, a, b, p); tri(V, b, q, p); }
              a = p; b = q;
            }
          }
          ribbon(s, 0, 0.055, white, 0, 0.95);
          ribbon(s, 0.085, 0.03, ink, 0, 0.95);
          ribbon(s, -0.075, 0.018, inkFoe, 0, 0.9);
          ribbon(s, 0.3, 0.012, ink, 0, 0.7);
          ribbon(s, 0.5, 0.012, ink, 1, 0.6);
          for (let k = 3; k < s.n - 3; k += 3) {
            if (!room(F, 3, 3)) break;
            const x = s.x[k], z = s.y[k], nx = s.nx[k], nz = s.ny[k], move = s.state[k] === ADVANCE, h = move ? 0.3 : 0.17, w = move ? 0.1 : 0.022;
            const y = gy(x, z) + 0.06, tipY = Math.max(y, gy(x - nx * h, z - nz * h) + 0.05);
            const c = move ? new THREE.Color(emp ? FACTION_COLOR.empire : FACTION_COLOR.tempest) : ink;
            tri(F, vert(F, x - nz * w - nx * 0.05, y, z + nx * w - nz * 0.05, c, 0, 0, 1), vert(F, x - nx * h, tipY, z - nz * h, c, 0, 0, 1), vert(F, x + nz * w - nx * 0.05, y, z - nx * w - nz * 0.05, c, 0, 0, 1));
          }
          // Arrows along the axis of a long advance.
          const need = 26;
          let run = 0, last = 99;
          for (let k = 0; k < s.n; k += 1) {
            last += 1;
            run = s.state[k] === ADVANCE ? run + 1 : 0;
            if (run < need || last < need * 1.5 || !room(F, 24, 60)) continue;
            let nx = 0, nz = 0;
            for (let j = k - need + 1; j <= k; j += 1) { nx += s.nx[j]; nz += s.ny[j]; }
            const d = Math.hypot(nx, nz);
            if (d < need * 0.55) continue;
            nx /= d; nz /= d;
            const c = k - (need >> 1), L = 2.1, side = emp ? new THREE.Color('#ff6a5c') : new THREE.Color('#4fe0b2');
            const at = (t: number, w: number, u: number) => { const x = s.x[c] - nx * t * L - nz * w, z = s.y[c] - nz * t * L + nx * w; return vert(F, x, gy(x, z) + 0.1 + Math.sin(Math.min(1, u) * Math.PI) * 0.3, z, side, u, -1, 0.95); };
            let pa = -1, pb = -1;
            for (let j = 0; j <= 8; j += 1) { const t = -0.8 + j * 0.16, w = 0.34 - 0.18 * Math.sin((j / 8) * Math.PI * 0.6), a = at(t, w, j / 8), b = at(t, -w, j / 8); if (pa >= 0) { tri(F, pa, pb, a); tri(F, pb, b, a); } pa = a; pb = b; }
            tri(F, at(0.44, 0.44, 1), at(0.44, -0.44, 1), at(0.95, 0, 1));
            last = 0;
          }
        }
        f.phases.forEach((ph, age) => {
          const pp = world(ph.pts);
          for (let l = 0; l < ph.start.length - 1; l += 1) {
            if (ph.start[l + 1] - ph.start[l] < 6) continue;
            ribbon(respace(pp, null, ph.start[l], ph.start[l + 1], 0.14, 4), 0, 0.022, ph.side[l] === 1 ? dark.e : dark.a, 1, 0.85 - age * 0.17);
          }
        });
      }
      for (const p of [V, F]) {
        for (const n of ['position', 'aColor', 'aUv'] as const) p.g.attributes[n].needsUpdate = true;
        p.g.index!.needsUpdate = true;
        p.g.setDrawRange(0, p.i);
      }
    },
    tick(t, distance) {
      uniforms.uTime.value = t;
      uniforms.uScale.value = Math.min(1.3, Math.max(0.3, distance / 45));
    },
    dispose() { wall.dispose(); flat.dispose(); wallMat.dispose(); flatMat.dispose(); },
  };
}
