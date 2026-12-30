/** The finishing pass of both 3D views: a film grade, lens falloff, grain, and the cloud that hides the change of scale. */
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export function createGrade(): ShaderPass {
  return new ShaderPass({
    name: 'AtlasGrade',
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVeil: { value: 0 }, uFilm: { value: 1 }, uAspect: { value: 1.7 }, uNight: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uTime, uVeil, uFilm, uAspect, uNight; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { return n(p) * 0.5 + n(p * 2.1 + 3.0) * 0.27 + n(p * 4.3 + 7.0) * 0.15 + n(p * 8.9) * 0.08; }
      void main() {
        vec2 q = vUv - 0.5; float r2 = dot(q, q);
        vec2 ca = q * r2 * 0.006 * uFilm;
        vec3 c = vec3(texture2D(tDiffuse, vUv + ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - ca).b);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // Cool shadows, warm lights, a soft shoulder.
        vec3 g = c + (mix(vec3(-0.018, 0.004, 0.022), vec3(0.028, 0.008, -0.026), smoothstep(0.12, 0.75, l))) * uFilm;
        g = mix(vec3(l), g, 1.0 + 0.1 * uFilm);
        g = mix(g, g * g * (3.0 - 2.0 * g), 0.22 * uFilm);
        g *= 1.0 - smoothstep(0.16, 0.62, r2) * 0.55 * uFilm;
        g += (h(vUv * 913.0 + fract(uTime) * 7.0) - 0.5) * 0.028 * uFilm;
        if (uVeil > 0.001) {
          vec2 p = q * vec2(uAspect, 1.0) * (2.6 - uVeil * 1.4);
          float a = fbm(p * 2.0 + uTime * 0.12), b = fbm(p * 4.4 - uTime * 0.2 + a);
          float k = smoothstep(1.0 - uVeil * 1.35, 1.35 - uVeil * 1.35, a * 0.6 + b * 0.5);
          vec3 cloud = mix(vec3(0.62, 0.69, 0.77), vec3(0.95, 0.96, 0.97), b) * mix(1.0, 0.24, uNight);
          g = mix(g, cloud, clamp(k, 0.0, 1.0));
        }
        gl_FragColor = vec4(g, 1.0);
      }`,
  });
}
