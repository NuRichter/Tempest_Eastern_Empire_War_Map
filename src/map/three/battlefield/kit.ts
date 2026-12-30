/**
 * A small modelling kit: every figure, vehicle and building of the battlefield
 * is assembled from primitives in code, so nothing is downloaded and nothing
 * is taken from someone else's model.
 *
 * Parts are merged into one geometry with a colour per vertex and an `aPart`
 * attribute (which limb, at what pivot height), which the troop shader uses to
 * walk, fight and fall without a skeleton.
 */
import * as THREE from 'three';

export const PART = { BODY: 0, LEG_L: 1, LEG_R: 2, ARM_L: 3, ARM_R: 4, SPIN: 5, FLAP: 6, CLOTH: 7 } as const;
export type PartId = (typeof PART)[keyof typeof PART];

export interface PlaceOpts {
  at?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number] | number;
  part?: PartId;
  pivot?: number;
}

const m4 = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const eul = new THREE.Euler();
const col = new THREE.Color();

export class Kit {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private part: number[] = [];

  add(geo: THREE.BufferGeometry, color: string | number, o: PlaceOpts = {}): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const s = o.scale ?? 1;
    const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
    m4.compose(new THREE.Vector3(...(o.at ?? [0, 0, 0])), quat.setFromEuler(eul.set(...(o.rot ?? [0, 0, 0]))), new THREE.Vector3(sx, sy, sz));
    g.applyMatrix4(m4);
    const p = g.attributes.position, n = g.attributes.normal;
    col.set(color);
    for (let i = 0; i < p.count; i += 1) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(col.r, col.g, col.b);
      this.part.push(o.part ?? 0, o.pivot ?? 0);
    }
    g.dispose();
    if (g !== geo) geo.dispose();
    return this;
  }

  box(w: number, h: number, d: number, c: string | number, o?: PlaceOpts): this {
    return this.add(new THREE.BoxGeometry(w, h, d), c, o);
  }
  /** Radii at the top and the bottom. */
  cyl(rt: number, rb: number, h: number, c: string | number, o?: PlaceOpts, seg = 8): this {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg, 1), c, o);
  }
  cone(r: number, h: number, c: string | number, o?: PlaceOpts, seg = 8): this {
    return this.add(new THREE.ConeGeometry(r, h, seg, 1), c, o);
  }
  ball(r: number, c: string | number, o?: PlaceOpts, seg = 10): this {
    return this.add(new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.7))), c, o);
  }
  capsule(r: number, len: number, c: string | number, o?: PlaceOpts, seg = 10): this {
    return this.add(new THREE.CapsuleGeometry(r, len, 4, seg), c, o);
  }
  /** A surface of revolution from (radius, height) pairs; `flat` squeezes it front to back. */
  lathe(profile: [number, number][], c: string | number, o: PlaceOpts & { from?: number; sweep?: number; flat?: number } = {}, seg = 20): this {
    const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y)), seg, o.from ?? 0, o.sweep ?? Math.PI * 2);
    if (o.flat) g.scale(1, 1, o.flat);
    if (o.flat) g.computeVertexNormals();
    return this.add(g, c, o);
  }
  /** A tapering tube through points: hair locks, tails, horns, scarves. */
  strand(pts: [number, number, number][], r0: number, r1: number, c: string | number, o: PlaceOpts & { flat?: number } = {}, seg = 7): this {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const n = Math.max(4, pts.length * 3);
    const g = new THREE.TubeGeometry(curve, n, 1, seg, false);
    const p = g.attributes.position as THREE.BufferAttribute;
    const centre = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i <= n; i += 1) {
      const t = i / n;
      curve.getPointAt(t, centre);
      const r = r0 + (r1 - r0) * t;
      for (let k = 0; k <= seg; k += 1) {
        const j = i * (seg + 1) + k;
        v.fromBufferAttribute(p, j).sub(centre).multiplyScalar(r);
        if (o.flat) v.z *= o.flat;
        p.setXYZ(j, centre.x + v.x, centre.y + v.y, centre.z + v.z);
      }
    }
    g.computeVertexNormals();
    return this.add(g, c, o);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 2));
    g.computeBoundingSphere();
    return g;
  }
}
