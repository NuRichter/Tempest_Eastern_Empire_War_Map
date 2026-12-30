import * as THREE from 'three';

/** A line of text as a sprite with a dark halo; 1.2 world units high unless `screen` pins it to the screen. */
export function textSprite(text: string, color: string, size = 64, weight = 700, screen = 0): THREE.Sprite {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  g.font = `${weight} ${size}px "IBM Plex Sans Condensed", system-ui, sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 24;
  c.width = w;
  c.height = size + 24;
  g.font = `${weight} ${size}px "IBM Plex Sans Condensed", system-ui, sans-serif`;
  g.textBaseline = 'middle';
  g.lineWidth = size * 0.16;
  g.strokeStyle = 'rgba(0,0,0,0.85)';
  g.strokeText(text, 12, c.height / 2);
  g.fillStyle = color;
  g.fillText(text, 12, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true, sizeAttenuation: screen === 0, depthTest: screen === 0, fog: screen === 0 }));
  const h = screen || 1.2;
  sp.scale.set((w / c.height) * h, h, 1);
  sp.renderOrder = 10;
  return sp;
}
