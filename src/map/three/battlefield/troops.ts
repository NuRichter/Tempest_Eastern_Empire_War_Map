/**
 * An army drawn one figure per soldier.
 *
 * 700,000 men as objects would be 700,000 matrices. Here a formation is a list
 * of blocks (1,000 soldiers each), and a block is eight numbers held in
 * instanced attributes that advance once per block (divisor = figures per
 * block). The vertex shader finds each man's file, rank, stride and fate from
 * gl_InstanceID, stands him on the ground texture and moves his limbs. One
 * draw call per arm of service and level of detail, whatever the numbers.
 */
import * as THREE from 'three';

import { type Block } from './layout';
import type { Ground } from './terrain';
import { UNITS, unitGeometry, type UnitKind } from './units';

const POSE = /* glsl */ `
attribute vec4 aB0;   // x, z, cos, sin of the block
attribute vec4 aB1;   // fallen, mode, seed, figures
attribute vec2 aPart; // limb, pivot height
uniform int uPer; uniform int uCols; uniform int uStride;
uniform vec2 uStep; uniform float uJit; uniform float uAlt; uniform float uTime; uniform float uFall; uniform float uFly; uniform float uTall;
uniform highp sampler2D uHeight; uniform float uHalf;
float th(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float groundAt(vec2 p) {
  ivec2 sz = textureSize(uHeight, 0);
  vec2 g = clamp((p / uHalf * 0.5 + 0.5) * vec2(sz) - 0.5, vec2(0.0), vec2(sz) - 1.001);
  ivec2 i = ivec2(g); vec2 f = g - vec2(i);
  return mix(mix(texelFetch(uHeight, i, 0).r, texelFetch(uHeight, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHeight, i + ivec2(0, 1), 0).r, texelFetch(uHeight, i + ivec2(1, 1), 0).r, f.x), f.y);
}
vec3 rx(vec3 p, float a, float y) { float c = cos(a), s = sin(a); p.y -= y; p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); p.y += y; return p; }
vec3 ry(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
float gShade;
void soldier(inout vec3 p, inout vec3 n) {
  int id = (gl_InstanceID % uPer) * uStride;
  gShade = 1.0;
  if (float(id) >= aB1.w) { p = vec3(0.0, -1.0e5, 0.0); return; }
  float key = float(id) + aB1.z * 977.0;
  float r1 = th(key + 0.5), r2 = th(key + 71.3), r3 = th(key + 19.7);
  float col = float(id % uCols), row = float(id / uCols);
  float rows = ceil(float(uPer * uStride) / float(uCols));
  vec2 off = vec2(col - float(uCols - 1) * 0.5, row - (rows - 1.0) * 0.5) * uStep + (vec2(r1, r2) - 0.5) * 2.0 * uJit;
  float mode = aB1.y;
  float t = uTime * (0.9 + r3 * 0.25) + r1 * 6.2832;
  vec2 c = aB0.xy + vec2(aB0.z * off.x + aB0.w * off.y, -aB0.w * off.x + aB0.z * off.y);
  // The fallen: a wave outward from the middle of the field.
  float fall = aB1.x * smoothstep(0.0, 0.06, uFall * 1.25 - length(c) / 3200.0 - r2 * 0.05);
  float live = 1.0 - fall;
  float yaw = (r2 - 0.5) * 0.25;
  if (uFly < 0.5) {
    float stride = mode > 0.5 && mode < 1.5 ? 1.0 : mode > 1.5 ? 0.45 * step(0.4, r3) : 0.0;
    float sw = sin(t * 5.2) * 0.6 * stride * live;
    int part = int(aPart.x + 0.5);
    float a = 0.0;
    if (part == 1) a = sw; else if (part == 2) a = -sw;
    else if (part == 3) a = -sw * 0.6;
    else if (part == 4) a = sw * 0.6 + (mode > 1.5 ? (0.35 + 0.55 * sin(t * 3.1)) * step(0.35, r1) * live : 0.0);
    else if (part == 7) a = -(0.12 + 0.1 * sin(t * 2.0)) - abs(sw) * 0.3;
    if (a != 0.0) { p = rx(p, a, aPart.y); n = rx(n, a, 0.0); }
    p.y += abs(sin(t * 5.2)) * 0.05 * stride * live + (mode < 0.5 ? sin(t * 1.3) * 0.006 : 0.0);
    p *= 0.94 + r3 * 0.12;
    if (fall > 0.0) {
      float tip = fall * (r1 > 0.5 ? 1.5 : -1.5);
      if (uTall > 3.0) tip *= 0.12;
      p = rx(p, tip, 0.0); n = rx(n, tip, 0.0);
      p.y += fall * 0.16;
      yaw += (r2 - 0.5) * 5.0 * fall;
    }
    if (mode > 1.5) c += vec2(aB0.w, aB0.z) * -sin(t * 0.7) * 0.5 * live;
  } else {
    if (aPart.x > 5.5 && aPart.x < 6.5) { float f = sin(t * 4.2) * 0.55 * live; p.y += abs(p.x) * f; n.x -= sign(aPart.y) * f * 0.6; }
    yaw += sin(t * 0.21) * 0.12;
    if (uTall < 20.0) { c += vec2(sin(t * 0.33), cos(t * 0.27)) * 14.0 * live; }
  }
  p = ry(p, yaw); n = ry(n, yaw);
  p = vec3(aB0.z * p.x + aB0.w * p.z, p.y, -aB0.w * p.x + aB0.z * p.z);
  n = vec3(aB0.z * n.x + aB0.w * n.z, n.y, -aB0.w * n.x + aB0.z * n.z);
  float y = groundAt(c);
  if (uFly > 0.5) y += (uAlt * (0.8 + 0.5 * r1) + sin(t * 0.5) * uAlt * 0.02) * live + fall * 2.0;
  p += vec3(c.x, y, c.y);
  gShade = (0.82 + 0.36 * r3) * mix(1.0, 0.42, fall);
}
`;

interface Batch { mesh: THREE.Mesh; b0: THREE.InstancedBufferAttribute; b1: THREE.InstancedBufferAttribute; geo: THREE.InstancedBufferGeometry; n: number; depth: THREE.Material }

export class Troops {
  readonly group = new THREE.Group();
  private uniforms = { uTime: { value: 0 }, uFall: { value: 1 }, uHeight: { value: null as THREE.Texture | null }, uHalf: { value: 1 } };
  private batches = new Map<UnitKind, Batch[]>();
  private blocks: Block[] = [];
  private y: number[] = [];
  private sphere = new THREE.Sphere();
  private frustum = new THREE.Frustum();
  private m = new THREE.Matrix4();
  /** Soldiers one figure stands for: 1 on a capable machine, more on lower settings. */
  ratio = 1;
  drawn = 0;

  setGround(g: Ground): void {
    this.uniforms.uHeight.value?.dispose();
    const t = new THREE.DataTexture(g.height, g.size, g.size, THREE.RedFormat, THREE.FloatType);
    t.needsUpdate = true;
    this.uniforms.uHeight.value = t;
    this.uniforms.uHalf.value = g.half;
  }

  setBlocks(blocks: Block[], stand: (x: number, z: number) => number, ratio: number): void {
    this.clear();
    this.blocks = blocks;
    this.ratio = ratio;
    this.y = blocks.map((b) => stand(b.x, b.z));
    const kinds = new Map<UnitKind, number>();
    for (const b of blocks) kinds.set(b.kind, (kinds.get(b.kind) ?? 0) + 1);
    for (const [kind, n] of kinds) this.batches.set(kind, ([0, 1, 2] as const).map((lod) => this.batch(kind, lod, n)));
  }

  private batch(kind: UnitKind, lod: 0 | 1 | 2, n: number): Batch {
    const u = UNITS[kind];
    const src = unitGeometry(kind, lod);
    const geo = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'color', 'aPart'] as const) geo.setAttribute(k, src.getAttribute(k));
    const stride = u.per >= 100 ? this.ratio : 1;
    const per = Math.ceil(u.per / stride);
    const b0 = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4, false, per);
    const b1 = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4, false, per);
    b0.setUsage(THREE.DynamicDrawUsage);
    b1.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aB0', b0);
    geo.setAttribute('aB1', b1);
    geo.instanceCount = 0;
    const own = { uPer: { value: per }, uCols: { value: u.cols }, uStride: { value: stride }, uStep: { value: new THREE.Vector2(...u.step) }, uJit: { value: u.jitter }, uAlt: { value: u.alt }, uFly: { value: u.alt > 0 ? 1 : 0 }, uTall: { value: u.height } };
    const patch = (m: THREE.Material, lit: boolean) => {
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, this.uniforms, own);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${POSE}`);
        if (lit) {
          sh.vertexShader = sh.vertexShader
            .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vec3 posed = position; soldier(posed, objectNormal);')
            .replace('#include <begin_vertex>', 'vec3 transformed = posed; vColor.rgb *= gShade;');
        } else sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; vec3 dn = vec3(0.0, 1.0, 0.0); soldier(transformed, dn);');
      };
      m.customProgramCacheKey = () => `troops-${lit}`;
    };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: kind === 'tank' ? 0.35 : 0.08, side: kind === 'dragon' ? THREE.DoubleSide : THREE.FrontSide });
    patch(mat, true);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    patch(depth, false);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.customDepthMaterial = depth;
    mesh.frustumCulled = false;
    mesh.castShadow = lod < 2;
    mesh.receiveShadow = lod < 2;
    this.group.add(mesh);
    return { mesh, b0, b1, geo, n: 0, depth };
  }

  /** Which blocks are in view, and how closely each must be drawn. */
  update(time: number, fall: number, camera: THREE.PerspectiveCamera, detail: number): void {
    this.uniforms.uTime.value = time;
    this.uniforms.uFall.value = fall;
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const zoom = detail * Math.tan((19 * Math.PI) / 180) / Math.tan((camera.fov * Math.PI) / 360);
    for (const l of this.batches.values()) for (const b of l) b.n = 0;
    this.drawn = 0;
    this.blocks.forEach((b, i) => {
      const u = UNITS[b.kind];
      const w = u.cols * u.step[0], d = Math.ceil(u.per / u.cols) * u.step[1];
      this.sphere.center.set(b.x, this.y[i] + u.alt, b.z);
      this.sphere.radius = Math.hypot(w, d) / 2 + u.height * 3 + u.alt * 0.4;
      if (!this.frustum.intersectsSphere(this.sphere)) return;
      const dist = Math.max(0, camera.position.distanceTo(this.sphere.center) - Math.hypot(w, d) * 0.4);
      const lod = dist < u.lod[0] * zoom ? 0 : dist < u.lod[1] * zoom ? 1 : 2;
      const t = this.batches.get(b.kind)![lod];
      t.b0.array.set([b.x, b.z, b.cos, b.sin], t.n * 4);
      t.b1.array.set([b.dead, b.mode, b.seed, b.count], t.n * 4);
      t.n += 1;
      this.drawn += b.count;
    });
    for (const [kind, l] of this.batches) for (const b of l) {
      const stride = UNITS[kind].per >= 100 ? this.ratio : 1;
      b.geo.instanceCount = b.n * Math.ceil(UNITS[kind].per / stride);
      b.mesh.visible = b.n > 0;
      if (b.n) { b.b0.needsUpdate = true; b.b1.needsUpdate = true; }
    }
  }

  private clear(): void {
    for (const l of this.batches.values()) for (const b of l) {
      this.group.remove(b.mesh);
      b.geo.dispose();
      (b.mesh.material as THREE.Material).dispose();
      b.depth.dispose();
    }
    this.batches.clear();
  }

  dispose(): void {
    this.clear();
    this.uniforms.uHeight.value?.dispose();
  }
}
