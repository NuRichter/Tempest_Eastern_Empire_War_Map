/** Smoke, fire, shell bursts and tracers over a field in battle, and the light above each named fighter. All on the GPU. */
import * as THREE from 'three';

export interface Emitter { x: number; y: number; z: number; kind: 0 | 1 | 2; size: number } // 0 smoke, 1 fire, 2 burst

export class Effects {
  readonly group = new THREE.Group();
  private uniforms = { uTime: { value: 0 }, uNoise: { value: null as THREE.Texture | null }, uLight: { value: new THREE.Color(1, 1, 1) } };
  private puffs: THREE.Mesh | null = null;
  private tracers: THREE.LineSegments | null = null;

  constructor(noise: THREE.Texture) {
    this.uniforms.uNoise.value = noise;
  }

  set(emitters: Emitter[], shots: { from: [number, number, number]; to: [number, number, number]; seed: number; color: THREE.Color }[]): void {
    this.clear();
    if (emitters.length) {
      const per = 7;
      const geo = new THREE.InstancedBufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      const a = new Float32Array(emitters.length * per * 4), b = new Float32Array(emitters.length * per * 3);
      emitters.forEach((e, i) => { for (let k = 0; k < per; k += 1) { const o = i * per + k; a.set([e.x, e.y, e.z, e.kind], o * 4); b.set([(k + ((i * 0.618) % 1)) / per, e.size, (o * 0.7548) % 1], o * 3); } });
      geo.setAttribute('aE', new THREE.InstancedBufferAttribute(a, 4));
      geo.setAttribute('aS', new THREE.InstancedBufferAttribute(b, 3));
      geo.instanceCount = emitters.length * per;
      const mat = new THREE.ShaderMaterial({
        uniforms: { ...this.uniforms, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, fogNear: { value: 1 }, fogFar: { value: 1 } }, fog: true,
        transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: `
          attribute vec4 aE; attribute vec3 aS; uniform float uTime; varying vec2 vQ; varying vec4 vI; varying float vDepth;
          void main() {
            float period = aE.w < 0.5 ? 26.0 : aE.w < 1.5 ? 1.7 : 5.5;
            float c = uTime / period + aS.x, life = fract(c), turn = floor(c);
            float r = fract(sin((turn + aS.z * 91.0) * 12.9898) * 43758.5453);
            vec3 p = aE.xyz; float s;
            if (aE.w < 0.5) { s = aS.y * (0.35 + life * 2.6); p += vec3(life * 90.0 + r * 8.0, life * 75.0 + s * 0.5, life * 26.0 - r * 9.0); }
            else if (aE.w < 1.5) { s = aS.y * (1.0 - life * 0.55); p += vec3((r - 0.5) * aS.y, life * aS.y * 2.6, (aS.z - 0.5) * aS.y); }
            else { life = clamp(life * 3.2, 0.0, 1.0); s = aS.y * (0.4 + pow(life, 0.4) * 1.5); p += vec3((r - 0.5) * 260.0, s * 0.55, (fract(r * 17.3) - 0.5) * 160.0); }
            vQ = position.xy; vI = vec4(life, r, aE.w, aS.z);
            vec4 mv = viewMatrix * vec4(p, 1.0);
            float a = r * 6.28 + life * (r - 0.5); mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a));
            mv.xy += (aE.w > 0.5 && aE.w < 1.5 ? position.xy : m * position.xy) * s;
            vDepth = -mv.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform sampler2D uNoise; uniform vec3 uLight; uniform vec3 fogColor; uniform float fogDensity; varying vec2 vQ; varying vec4 vI; varying float vDepth;
          void main() {
            float n = texture2D(uNoise, vQ * 0.17 + vI.yw * 3.0 + vI.x * 0.05).r;
            float d = 1.0 - length(vQ);
            float body = smoothstep(0.0, 0.55, d + (n - 0.52) * 1.5);
            vec4 c;
            if (vI.z < 0.5) { float a = body * 0.5 * smoothstep(0.0, 0.08, vI.x) * pow(1.0 - vI.x, 1.3); vec3 k = mix(vec3(0.055, 0.05, 0.048), vec3(0.32, 0.30, 0.28), vI.x) * uLight * (0.75 + 0.5 * vQ.y); c = vec4(k * a, a); }
            else if (vI.z < 1.5) { float a = body * (1.0 - vI.x); c = vec4(mix(vec3(5.0, 1.0, 0.12), vec3(7.0, 3.2, 0.7), d) * a * 0.55, a * 0.12); }
            else { float hot = smoothstep(0.35, 0.0, vI.x), a = body * (1.0 - vI.x) * step(vI.x, 0.999); vec3 k = mix(vec3(0.13, 0.10, 0.08) * uLight, vec3(9.0, 3.6, 0.9), hot); c = vec4(k * a, a * mix(0.75, 0.2, hot)); }
            float f = exp(-fogDensity * fogDensity * vDepth * vDepth) * smoothstep(1.0, 9.0, vDepth);
            gl_FragColor = c * f;
          }`,
      });
      this.puffs = new THREE.Mesh(geo, mat);
      this.puffs.frustumCulled = false;
      this.puffs.renderOrder = 6;
      this.group.add(this.puffs);
    }
    if (shots.length) {
      const pos: number[] = [], to: number[] = [], seed: number[] = [], col: number[] = [];
      for (const s of shots) for (const e of [0, 1]) { pos.push(...s.from); to.push(...s.to); seed.push(s.seed, e); col.push(s.color.r, s.color.g, s.color.b); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aTo', new THREE.Float32BufferAttribute(to, 3));
      g.setAttribute('aS', new THREE.Float32BufferAttribute(seed, 2));
      g.setAttribute('aC', new THREE.Float32BufferAttribute(col, 3));
      const mat = new THREE.ShaderMaterial({
        uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec3 aTo; attribute vec2 aS; attribute vec3 aC; uniform float uTime; varying vec3 vC;
          void main() { float c = uTime * (0.55 + aS.x * 0.5) + aS.x * 13.0; float l = fract(c) * 2.6; float t = clamp(l - aS.y * 0.07, 0.0, 1.0);
            float r = fract(sin(floor(c) * 7.13 + aS.x * 91.7) * 43758.5);
            vec3 p = mix(position, aTo + vec3(r - 0.5, 0.0, fract(r * 9.0) - 0.5) * 60.0, t); p.y += sin(t * 3.14159) * 9.0;
            vC = aC * (l < 1.05 ? 1.0 : 0.0) * (1.0 - aS.y * 0.9); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
        fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }',
      });
      this.tracers = new THREE.LineSegments(g, mat);
      this.tracers.frustumCulled = false;
      this.group.add(this.tracers);
    }
  }

  update(t: number, light: THREE.Color): void {
    this.uniforms.uTime.value = t;
    this.uniforms.uLight.value.copy(light);
  }

  clear(): void {
    for (const o of [this.puffs, this.tracers]) if (o) { this.group.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    this.puffs = null;
    this.tracers = null;
  }
}
