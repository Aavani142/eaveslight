import * as THREE from 'three';
import { seeded } from '../build/random';

/** Surfaces are painted in code: no downloads, no licences, and every texture tiles. */

const wrap = (n: number, p: number) => ((n % p) + p) % p;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number) => Math.min(1, Math.max(0, v));

function makeNoise(seed: number) {
  const r = seeded(seed);
  const table = Float32Array.from({ length: 4096 }, r);
  const at = (x: number, y: number, px: number, py: number) => table[(wrap(x, px) * 57 + wrap(y, py) * 131) & 4095];
  const noise = (x: number, y: number, px: number, py: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const u = smooth(x - xi), v = smooth(y - yi);
    const a = at(xi, yi, px, py), b = at(xi + 1, yi, px, py);
    const c = at(xi, yi + 1, px, py), d = at(xi + 1, yi + 1, px, py);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  /** fractal noise over the unit square, tiling, with integer frequencies */
  return (u: number, v: number, fx: number, fy: number, oct = 4) => {
    let s = 0, amp = 0.5;
    for (let i = 0; i < oct; i++) {
      const k = 1 << i;
      s += amp * noise(u * fx * k, v * fy * k, fx * k, fy * k);
      amp *= 0.5;
    }
    return s / (1 - Math.pow(0.5, oct));
  };
}

export interface Surface { map: THREE.Texture; normalMap: THREE.Texture }
type Sample = { l: number; h: number; tint?: [number, number, number] };

function paintSurface(size: number, metres: number, depth: number, fn: (u: number, v: number) => Sample): Surface {
  const colour = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const s = fn(x / size, y / size);
    height[i] = s.h;
    const t = s.tint ?? [1, 1, 1];
    for (let c = 0; c < 3; c++) colour[i * 4 + c] = 255 * clamp(s.l * t[c]);
    colour[i * 4 + 3] = 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const dx = (height[y * size + wrap(x + 1, size)] - height[y * size + wrap(x - 1, size)]) * depth;
    const dy = (height[wrap(y + 1, size) * size + x] - height[wrap(y - 1, size) * size + x]) * depth;
    const k = 1 / Math.hypot(dx, dy, 1);
    normal[i * 4] = 255 * (0.5 - 0.5 * dx * k);
    normal[i * 4 + 1] = 255 * (0.5 - 0.5 * dy * k);
    normal[i * 4 + 2] = 255 * (0.5 + 0.5 * k);
    normal[i * 4 + 3] = 255;
  }
  const finish = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(1 / metres);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: finish(colour, true), normalMap: finish(normal, false) };
}

export function woodSurface() {
  const n = makeNoise(11);
  return paintSurface(512, 1.1, 3, (u, v) => {
    const warp = n(u, v, 2, 5, 3) * 0.12;
    const bands = 0.5 + 0.5 * Math.sin((v + warp) * Math.PI * 2 * 9);
    const fibre = n(u, v, 5, 120, 3);
    const pore = Math.pow(n(u, v, 16, 200, 2), 5);
    const l = 0.74 + bands * 0.12 + fibre * 0.2 - pore * 0.55;
    return { l, h: fibre * 0.5 + bands * 0.25 - pore };
  });
}

export function plasterSurface() {
  const n = makeNoise(23);
  return paintSurface(512, 2.2, 7, (u, v) => {
    const big = n(u, v, 3, 3, 4), fine = n(u, v, 40, 40, 3);
    return { l: 0.84 + big * 0.17 + fine * 0.05, h: big * 0.6 + fine * 0.24 };
  });
}

export function brickSurface() {
  const n = makeNoise(31);
  const rows = 14, cols = 5;
  const r = seeded(5);
  const tones = Array.from({ length: rows * cols }, () => r());
  return paintSurface(512, 1.1, 8, (u, v) => {
    const wob = (n(u, v, 24, 24, 2) - 0.5) * 0.05;
    const row = Math.floor(v * rows), fy = v * rows - row;
    const x = u * cols + (row % 2) * 0.5, col = Math.floor(x), fx = x - col;
    const edge = Math.min(Math.min(fx, 1 - fx) * 3.1, Math.min(fy, 1 - fy)) + wob;
    const face = smooth(clamp((edge - 0.06) / 0.08));
    const tone = tones[row * cols + wrap(col, cols)];
    const grit = n(u, v, 60, 60, 3);
    const l = face * (0.62 + tone * 0.34 + grit * 0.1) + (1 - face) * (0.78 + grit * 0.15);
    const g = 0.93 + (1 - face) * 0.14;
    return { l, h: face * 0.8 + grit * 0.2, tint: [1, g, g * 0.98] };
  });
}

export function stoneSurface() {
  const n = makeNoise(43);
  return paintSurface(256, 1, 5, (u, v) => {
    const a = n(u, v, 4, 4, 5), b = n(u, v, 50, 50, 2);
    return { l: 0.7 + a * 0.28 + b * 0.12, h: a * 0.5 + b * 0.3 };
  });
}

export function cobbleSurface() {
  const n = makeNoise(47);
  const G = 9;
  const r = seeded(12);
  const cells = Array.from({ length: G * G }, () => [r(), r(), r()]);
  return paintSurface(512, 1.7, 10, (u, v) => {
    const x = u * G, y = v * G;
    let d1 = 9, d2 = 9, tone = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = Math.floor(x) + i, cy = Math.floor(y) + j;
      const c = cells[wrap(cy, G) * G + wrap(cx, G)];
      const d = Math.hypot(cx + 0.25 + c[0] * 0.5 - x, cy + 0.25 + c[1] * 0.5 - y);
      if (d < d1) { d2 = d1; d1 = d; tone = c[2]; } else if (d < d2) d2 = d;
    }
    const face = smooth(clamp((d2 - d1) * 3.4));
    const grit = n(u, v, 60, 60, 3);
    return { l: face * (0.55 + tone * 0.35) + 0.12 + grit * 0.12, h: face * 0.9 + grit * 0.12 };
  });
}

export function slateSurface() {
  const n = makeNoise(53);
  const rows = 8, cols = 8;
  const r = seeded(9);
  const tones = Array.from({ length: rows * cols }, () => r());
  return paintSurface(512, 1.9, 8, (u, v) => {
    const row = Math.floor(v * rows), fy = v * rows - row;
    const x = u * cols + (row % 2) * 0.5, col = Math.floor(x), fx = x - col;
    const gap = clamp(Math.min(fx, 1 - fx) * 16);
    const tone = tones[row * cols + wrap(col, cols)];
    const grit = n(u, v, 30, 50, 3);
    return { l: (0.5 + tone * 0.32 + grit * 0.18) * (0.55 + 0.45 * gap) * (0.6 + 0.4 * clamp(fy * 8)), h: fy * 0.8 * gap + grit * 0.15 + tone * 0.12 };
  });
}

export function fabricSurface() {
  const n = makeNoise(61);
  return paintSurface(256, 0.24, 2.4, (u, v) => {
    const a = Math.sin(u * Math.PI * 2 * 32), b = Math.sin(v * Math.PI * 2 * 32);
    const over = Math.sign(Math.sin(u * Math.PI * 2 * 16) * Math.sin(v * Math.PI * 2 * 16));
    const w = over > 0 ? Math.abs(a) : Math.abs(b);
    const fuzz = n(u, v, 24, 24, 3);
    return { l: 0.76 + w * 0.16 + fuzz * 0.16, h: w * 0.5 + fuzz * 0.5 };
  });
}

/** Free-form painted canvases: signs, art, the menu and the rug. */
export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  draw(el.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
