/** Ground, woods, grass, water, sky and the works of men around a battlefield. */
import * as THREE from 'three';

import { Kit } from './kit';
import type { Ground } from './terrain';

/** Tiling noise (four octave seeds in RGBA), so shaders read detail instead of computing it. */
export function noiseTexture(): THREE.DataTexture {
  const n = 256, d = new Uint8Array(n * n * 4);
  const lattice = (cells: number, seed: number) => {
    const g = new Float32Array(cells * cells).map((_, i) => { const v = Math.sin((i + 1) * 78.233 + seed * 37.7) * 43758.5453; return v - Math.floor(v); });
    return (x: number, y: number) => {
      const fx = (x / n) * cells, fy = (y / n) * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty), at = (a: number, b: number) => g[((b + cells) % cells) * cells + ((a + cells) % cells)];
      return (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v;
    };
  };
  for (let c = 0; c < 4; c += 1) {
    const o = [8, 16, 32, 64, 128].map((k, i) => lattice(k, c * 9 + i));
    for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) d[(y * n + x) * 4 + c] = 255 * (o[0](x, y) * 0.42 + o[1](x, y) * 0.26 + o[2](x, y) * 0.16 + o[3](x, y) * 0.1 + o[4](x, y) * 0.06);
  }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export function groundMesh(g: Ground, noise: THREE.Texture, arid: number, altitude: number): THREE.Mesh {
  const { n } = g;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(g.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3));
  geo.setAttribute('aCover', new THREE.BufferAttribute(g.cover, 4, true));
  const idx = new Uint32Array((n - 1) * (n - 1) * 6);
  let k = 0;
  for (let j = 0; j < n - 1; j += 1) for (let i = 0; i < n - 1; i += 1) {
    const a = j * n + i;
    idx.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], k);
    k += 6;
  }
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: { value: noise }, uArid: { value: arid }, uAltitude: { value: altitude } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCover; varying vec4 vCover; varying vec3 vPos; varying vec3 vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vCover = aCover; vPos = position; vUp = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uNoise; uniform float uArid; uniform float uAltitude;
varying vec4 vCover; varying vec3 vPos; varying vec3 vUp;
float gBump;`)
      .replace('#include <map_fragment>', `
  float dist = length(cameraPosition - vPos);
  vec4 n1 = texture2D(uNoise, vPos.xz / 23.0);
  vec4 n2 = texture2D(uNoise, vPos.xz / 310.0);
  vec4 n3 = texture2D(uNoise, vPos.xz / 5200.0 + 0.3);
  vec4 n0 = texture2D(uNoise, vPos.xz / 2.7);
  float fine = mix(n0.r, 0.5, smoothstep(30.0, 260.0, dist));
  vec3 grass = mix(vec3(0.085, 0.118, 0.032), vec3(0.19, 0.185, 0.062), smoothstep(0.36, 0.64, n2.r * 0.6 + n1.g * 0.4));
  grass = mix(grass, vec3(0.26, 0.225, 0.10), smoothstep(0.52, 0.7, n3.g) * 0.55);
  vec3 sand = mix(vec3(0.36, 0.27, 0.165), vec3(0.47, 0.37, 0.235), n2.g);
  grass = mix(grass, sand, uArid);
  vec3 earth = mix(vec3(0.115, 0.082, 0.052), vec3(0.21, 0.158, 0.104), n1.r);
  float mud = vCover.a * smoothstep(0.62, 0.34, n2.b * 0.55 + n1.b * 0.45);
  vec3 col = mix(grass, earth, clamp(mud * 1.15, 0.0, 0.92));
  // The canopy seen from above: dark crowns with lit tops.
  float crown = texture2D(uNoise, vPos.xz / 95.0).b;
  vec3 wood = mix(vec3(0.018, 0.034, 0.017), vec3(0.055, 0.09, 0.034), smoothstep(0.35, 0.68, crown));
  float woodK = smoothstep(0.12, 0.6, vCover.r + (crown - 0.5) * 0.35);
  col = mix(col, wood, woodK);
  float strata = texture2D(uNoise, vec2(vPos.y / 60.0 + n2.r * 0.5, (vPos.x + vPos.z) / 900.0)).r;
  vec3 rock = mix(vec3(0.125, 0.118, 0.112), vec3(0.30, 0.285, 0.265), strata * 0.65 + n1.a * 0.35);
  float rockK = smoothstep(0.35, 0.65, vCover.g + (n1.b - 0.5) * 0.5);
  col = mix(col, rock, rockK);
  float hi = vPos.y + uAltitude + (n2.a - 0.5) * 500.0;
  col = mix(col, rock * 1.05, smoothstep(900.0, 1500.0, hi) * (1.0 - rockK) * 0.8);
  float snow = smoothstep(1500.0, 1950.0, hi) * smoothstep(0.55, 0.8, vUp.y + (n1.r - 0.5) * 0.3);
  col = mix(col, vec3(0.80, 0.84, 0.90), snow);
  col = mix(col, vec3(0.055, 0.06, 0.05), vCover.b * 0.75);
  col *= 0.72 + 0.56 * fine;
  gBump = (n1.r * 0.7 + fine * 0.35) * (1.0 - woodK) + crown * 5.0 * woodK + rockK * n1.a * 2.4;
  diffuseColor.rgb = col;`)
      .replace('#include <normal_fragment_maps>', `
  {
    // Detail relief from the noise itself, fading before it can shimmer.
    vec3 dpx = dFdx(vViewPosition), dpy = dFdy(vViewPosition);
    float dbx = dFdx(gBump), dby = dFdy(gBump);
    vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
    float det = dot(dpx, r1);
    vec3 grad = sign(det) * (dbx * r1 + dby * r2) * smoothstep(7000.0, 400.0, dist);
    normal = normalize(abs(det) * normal + grad * 0.75);
  }`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

/** Conifers in square chunks, so only the ones in view (and in the light) are drawn. */
export function forestMeshes(g: Ground): THREE.Group {
  const group = new THREE.Group();
  const near = new Kit();
  near.cyl(0.35, 0.6, 7, '#3a2a1c', { at: [0, 3, 0] }, 5);
  const greens = ['#16301a', '#1b3a1e', '#224524', '#2b522b'];
  for (let i = 0; i < 4; i += 1) near.cone(5.4 - i * 1.15, 8.2 - i * 0.5, greens[i], { at: [0, 8 + i * 4.7, 0], rot: [0, i * 0.7, 0] }, 7);
  const geo = near.build();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
  const cell = 1400, bins = new Map<string, number[]>();
  for (let i = 0; i < g.trees.length; i += 4) {
    const k = `${Math.floor(g.trees[i] / cell)},${Math.floor(g.trees[i + 2] / cell)}`;
    (bins.get(k) ?? bins.set(k, []).get(k)!).push(i);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  for (const list of bins.values()) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((i, k) => {
      const s = g.trees[i + 3];
      m.compose(new THREE.Vector3(g.trees[i], g.trees[i + 1], g.trees[i + 2]), q.setFromAxisAngle(up, i), new THREE.Vector3(s * (0.85 + (i % 7) * 0.05), s * (0.9 + (i % 5) * 0.09), s));
      im.setMatrixAt(k, m);
      im.setColorAt(k, c.setScalar(0.75 + ((i * 0.618) % 1) * 0.6));
    });
    im.castShadow = true;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
  }
  return group;
}

/** Grass around the camera: a fixed carpet of tufts that wraps as the camera moves. */
export function grassMesh(height: THREE.Texture, half: number, count: number, arid: number): { mesh: THREE.Mesh; uniforms: { uEye: { value: THREE.Vector3 }; uTime: { value: number } } } {
  const geo = new THREE.InstancedBufferGeometry();
  const p: number[] = [];
  for (let b = 0; b < 5; b += 1) { const a = b * 1.26, x = Math.cos(a) * 0.09, z = Math.sin(a) * 0.09, w = 0.007; p.push(x - w * Math.sin(a), 0, z + w * Math.cos(a), x + w * Math.sin(a), 0, z - w * Math.cos(a), x * 2.1, 0.13 + (b % 3) * 0.05, z * 2.1); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.instanceCount = count;
  const uniforms = { uEye: { value: new THREE.Vector3() }, uTime: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ color: arid > 0.5 ? 0x8a7340 : 0x5f6b28, roughness: 1, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uHeight: { value: height }, uHalf: { value: half } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform vec3 uEye; uniform float uTime; uniform highp sampler2D uHeight; uniform float uHalf;
float gh(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float gAt(vec2 p) { ivec2 sz = textureSize(uHeight, 0); vec2 g = clamp((p / uHalf * 0.5 + 0.5) * vec2(sz) - 0.5, vec2(0.0), vec2(sz) - 1.001); ivec2 i = ivec2(g); vec2 f = g - vec2(i);
  return mix(mix(texelFetch(uHeight, i, 0).r, texelFetch(uHeight, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHeight, i + ivec2(0, 1), 0).r, texelFetch(uHeight, i + ivec2(1, 1), 0).r, f.x), f.y); }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
  float id = float(gl_InstanceID) + 0.5; const float S = 56.0;
  vec2 o = vec2(gh(id), gh(id + 311.7)) * S;
  vec2 at = uEye.xz + mod(o - uEye.xz, S) - S * 0.5;
  float d = length(at - uEye.xz);
  float s = (0.6 + gh(id + 7.0) * 1.1) * smoothstep(S * 0.5, S * 0.28, d);
  vec3 transformed = position * s;
  transformed.xz += vec2(sin(uTime * 1.8 + at.x * 0.3), cos(uTime * 1.5 + at.y * 0.3)) * position.y * 0.16;
  transformed += vec3(at.x, gAt(at) - 0.02, at.y);`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return { mesh, uniforms };
}

export function skyMaterial(noise: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uNight: { value: 0 }, uTime: { value: 0 }, uNoise: { value: noise }, uCover: { value: 0.5 } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `
      uniform vec3 uTop, uHorizon, uSun, uSunColor; uniform float uNight, uTime, uCover; uniform sampler2D uNoise; varying vec3 vDir;
      float layer(vec2 p) { return texture2D(uNoise, p).r * 0.62 + texture2D(uNoise, p * 3.1 + 0.2).g * 0.26 + texture2D(uNoise, p * 9.0).b * 0.12; }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 c = mix(uHorizon, uTop, 1.0 - exp(-h * 4.2));
        float s = max(dot(d, uSun), 0.0);
        c += uSunColor * (pow(s, 6.0) * 0.16 + pow(s, 60.0) * 0.35 + smoothstep(0.9996, 0.99985, s) * 14.0 * (1.0 - uNight * 0.75));
        vec2 star = floor(d.xz / (0.2 + d.y) * 260.0);
        float tw = fract(sin(dot(star, vec2(12.98, 78.23))) * 43758.5);
        c += uNight * step(0.9975, tw) * smoothstep(0.05, 0.4, d.y) * vec3(0.8, 0.9, 1.0) * (tw - 0.9975) * 300.0;
        if (d.y > 0.012) {
          vec2 p = d.xz / (d.y + 0.09) * 0.085 + uTime * 0.00045;
          float a = layer(p), b = layer(p + uSun.xz * 0.018);
          float k = smoothstep(1.0 - uCover, 1.22 - uCover, a) * smoothstep(0.012, 0.16, d.y);
          float lit = clamp(0.55 + (a - b) * 3.2, 0.0, 1.0);
          vec3 cloud = mix(uTop * 0.55 + uHorizon * 0.28, uHorizon * 0.75 + uSunColor * (0.3 + 0.5 * pow(s, 3.0)), lit);
          c = mix(c, cloud, k * 0.88);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Dwargon's gate: twin bronze doors sixty metres high between carved pylons, cut into the rock face. */
export function gateMesh(): THREE.Mesh {
  const k = new Kit(), stone = '#7f7a72', dark = '#4d4a46', bronze = '#8a6a3c', gold = '#d2a24a';
  k.box(210, 150, 60, stone, { at: [0, 60, 26] });
  for (const s of [-1, 1]) {
    k.box(34, 138, 34, '#8d877d', { at: [s * 58, 66, -14] }).box(40, 10, 40, dark, { at: [s * 58, 138, -14] }).box(42, 14, 42, dark, { at: [s * 58, 5, -14] });
    k.cone(17, 36, '#6b665e', { at: [s * 58, 160, -14] }, 4);
    for (let i = 0; i < 5; i += 1) k.box(3, 90, 3, dark, { at: [s * 58 + (i - 2) * 6.5, 68, -32] });
    k.box(27, 62, 5, bronze, { at: [s * 14, 31, -6] });
    for (let r = 0; r < 4; r += 1) for (let c = 0; c < 2; c += 1) k.box(10, 12, 1.4, '#6f532d', { at: [s * (7.5 + c * 12.5), 9 + r * 14.5, -9] });
    k.add(new THREE.TorusGeometry(3.4, 0.6, 6, 18), gold, { at: [s * 4.5, 27, -10] });
    k.cyl(9, 11, 60, stone, { at: [s * 118, 26, -8] }, 10).cyl(12, 10, 10, dark, { at: [s * 118, 60, -8] }, 10).cone(12, 22, '#4a5f86', { at: [s * 118, 76, -8] }, 10);
    k.box(1.2, 44, 16, '#2f5a94', { at: [s * 37, 66, -10], rot: [0, Math.PI / 2, 0] });
  }
  k.box(78, 12, 30, dark, { at: [0, 70, -10] }).box(92, 8, 38, stone, { at: [0, 80, -12] });
  k.add(new THREE.TorusGeometry(15, 2.4, 8, 32), gold, { at: [0, 104, -8] }).add(new THREE.OctahedronGeometry(9), '#7fb4ff', { at: [0, 104, -8], scale: [1, 1, 0.4] });
  for (let i = 0; i < 6; i += 1) k.box(96 + i * 8, 1.4, 7, '#8d877d', { at: [0, 6 - i * 1.4, -36 - i * 7] });
  const m = new THREE.Mesh(k.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.1 }));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** The labyrinth's entrance: a ring of standing stones around a violet door. */
export function portalMesh(): THREE.Group {
  const k = new Kit(), stone = '#6f6a78';
  for (let i = 0; i < 11; i += 1) { const a = (i / 11) * Math.PI * 2 + 0.3; if (Math.abs(Math.sin(a / 2)) > 0.99) continue; k.box(4, 13 + (i % 3) * 3, 3, stone, { at: [Math.sin(a) * 26, 6, Math.cos(a) * 26], rot: [0, a, (i % 2 ? 0.05 : -0.04)] }); }
  for (const s of [-1, 1]) k.box(4.5, 22, 5, stone, { at: [s * 9, 10, 0] });
  k.box(26, 5, 6, stone, { at: [0, 23, 0] }).cyl(20, 23, 3, '#565262', { at: [0, 0, 0] }, 24);
  const g = new THREE.Group();
  const body = new THREE.Mesh(k.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  body.castShadow = true;
  const door = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 19.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.35, 2.6), transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  door.position.y = 11;
  g.add(body, door);
  return g;
}

/** A walled town: houses in rings, towers on the wall, a keep in the middle. */
export function townMeshes(radius: number, stand: (x: number, z: number) => number, x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const house = new Kit().box(9, 7, 12, '#cfc2a6', { at: [0, 3.2, 0] }).add(new THREE.ConeGeometry(9.6, 6, 4), '#8a4a35', { at: [0, 9.6, 0], rot: [0, Math.PI / 4, 0], scale: [0.78, 1, 1.02] }).build();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const spots: THREE.Matrix4[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let r = 90; r < radius; r += 26) {
    const n = Math.floor((r * Math.PI * 2) / 19);
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2, q = Math.sin(i * 91.7 + r) * 43758.5, j = q - Math.floor(q);
      if (j < 0.22 || Math.abs(Math.sin(a * 3)) < 9 / r * 1.6) continue;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      spots.push(new THREE.Matrix4().compose(new THREE.Vector3(px, stand(px, pz) - 0.6, pz), new THREE.Quaternion().setFromAxisAngle(up, -a + (j - 0.5) * 0.3), new THREE.Vector3(0.8 + j * 0.5, 0.8 + j * 0.8, 0.8 + j * 0.4)));
    }
  }
  const im = new THREE.InstancedMesh(house, mat, spots.length);
  spots.forEach((s, i) => im.setMatrixAt(i, s));
  im.castShadow = true;
  im.receiveShadow = true;
  im.computeBoundingSphere();
  const k = new Kit();
  const y0 = stand(x, z);
  k.box(60, 46, 60, '#d8cfb8', { at: [0, 20, 0] }).box(36, 40, 36, '#e2dac6', { at: [0, 60, 0] }).cone(28, 34, '#3d5f86', { at: [0, 97, 0] }, 4);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(8, 9, 66, '#cfc5ac', { at: [sx * 32, 30, sz * 32] }, 10).cone(11, 24, '#3d5f86', { at: [sx * 32, 75, sz * 32] }, 10);
  const W = 40;
  for (let i = 0; i < W; i += 1) {
    const a = (i / W) * Math.PI * 2, R = radius + 14, px = Math.cos(a) * R, pz = Math.sin(a) * R, y = stand(x + px, z + pz) - y0;
    k.box((R * Math.PI * 2) / W + 1, 15, 5, '#a59c88', { at: [px, y + 5, pz], rot: [0, -a + Math.PI / 2, 0] });
    if (i % 4 === 0) k.cyl(6.5, 7.5, 25, '#b3aa95', { at: [px, y + 10, pz] }, 9).cone(8.5, 11, '#5c4438', { at: [px, y + 28, pz] }, 9);
  }
  const keep = new THREE.Mesh(k.build(), mat);
  keep.position.set(x, y0, z);
  keep.castShadow = true;
  keep.receiveShadow = true;
  g.add(im, keep);
  return g;
}

/** A fire trench along a line facing `dir` (-1 north, 1 south): traverses, sandbag parapet, duckboards, stakes and wire in front. */
export function trenchMesh(width: number, z: number, dir: number, stand: (x: number, z: number) => number): THREE.Group {
  const bay = new Kit();
  bay.box(7.4, 0.12, 2.1, '#1d1712', { at: [0, 0.1, 1.5] }).box(7.4, 0.05, 1, '#5a4630', { at: [0, 0.19, 1.6] });
  for (let r = 0; r < 3; r += 1) for (let i = 0; i < 8; i += 1) bay.capsule(0.19, 0.55, r % 2 ? '#8f8058' : '#7c6e4a', { at: [-3.2 + i * 0.93 + (r % 2) * 0.4, 0.2 + r * 0.32, 0.1 + r * 0.05], rot: [0, 0, Math.PI / 2] }, 6);
  bay.box(7.4, 0.5, 1.2, '#4a3826', { at: [0, 0.12, -0.75], rot: [0.3, 0, 0] }).box(7.4, 0.45, 0.9, '#4a3826', { at: [0, 0.12, 2.9], rot: [-0.3, 0, 0] });
  for (const s of [-1, 1]) bay.box(0.1, 1.3, 0.1, '#5a4630', { at: [s * 1.8, 0.5, 2.4] });
  const wire = new Kit();
  for (const s of [-1, 1]) wire.cyl(0.05, 0.06, 1.7, '#4a3a28', { at: [s * 0.35, 0.7, 0], rot: [0, 0, s * 0.55] }, 4);
  for (let i = 0; i < 3; i += 1) wire.add(new THREE.TorusGeometry(0.42, 0.018, 3, 12), '#8a8f94', { at: [1 + i * 1.1, 0.5, 0], rot: [0, Math.PI / 2 - 0.4, 0] });
  wire.box(4.6, 0.025, 0.025, '#8a8f94', { at: [2, 1.05, 0] }).box(4.6, 0.025, 0.025, '#8a8f94', { at: [2, 0.6, 0.1] });
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const n = Math.floor(width / 6.6), m = new THREE.Matrix4(), g = new THREE.Group();
  const bays = new THREE.InstancedMesh(bay.build(), mat, n), wires = new THREE.InstancedMesh(wire.build(), mat, n * 3);
  for (let i = 0; i < n; i += 1) {
    const x = (i - (n - 1) / 2) * 6.6, a = i % 2 ? 0.42 : -0.42, zz = z;
    bays.setMatrixAt(i, m.makeRotationY((dir > 0 ? 0 : Math.PI) + a).setPosition(x, stand(x, zz) - 0.05, zz));
    for (let k = 0; k < 3; k += 1) { const wx = x + (k % 2) * 2.4, wz = z - dir * (13 + k * 2.6); wires.setMatrixAt(i * 3 + k, m.makeRotationY((i % 3) * 0.12).setPosition(wx, stand(wx, wz), wz)); }
  }
  for (const o of [bays, wires]) { o.castShadow = true; o.receiveShadow = true; o.computeBoundingSphere(); g.add(o); }
  return g;
}

/** Tents of an army camp behind the lines. */
export function campMesh(spots: [number, number][], stand: (x: number, z: number) => number): THREE.InstancedMesh {
  const k = new Kit().add(new THREE.ConeGeometry(4.6, 4.4, 4), '#b3a27c', { at: [0, 2.1, 0], rot: [0, Math.PI / 4, 0], scale: [1, 1, 1.35] }).cyl(0.08, 0.08, 6.4, '#4a3a28', { at: [0, 3.2, 0] }, 4).box(0.05, 0.9, 1.6, '#a02a24', { at: [0, 5.9, 0.8] });
  const im = new THREE.InstancedMesh(k.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), spots.length);
  const m = new THREE.Matrix4();
  spots.forEach(([x, z], i) => im.setMatrixAt(i, m.makeRotationY((i % 5) * 0.05).setPosition(x, stand(x, z), z)));
  im.castShadow = true;
  im.computeBoundingSphere();
  return im;
}
