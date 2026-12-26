import type * as THREE from 'three';
import { brand } from '../config/brand';
import { canvasTexture } from './materials/textures';
import { seeded } from './build/random';

type C = CanvasRenderingContext2D;
const display = (px: number, w = 600) => `${w} ${px}px "${brand.fonts.display}", serif`;
const text = (px: number, w = 500, style = '') => `${style} ${w} ${px}px "${brand.fonts.text}", serif`;

/** The house mark: a fanlight, lit from behind. */
export function fanlight(c: C, x: number, y: number, r: number, cols: string[]) {
  for (let i = 0; i < 5; i++) {
    c.fillStyle = cols[i % cols.length];
    c.beginPath();
    c.arc(x, y, r, Math.PI + (i * Math.PI) / 5 + 0.05, Math.PI + ((i + 1) * Math.PI) / 5 - 0.05);
    c.arc(x, y, r * 0.38, Math.PI + ((i + 1) * Math.PI) / 5 - 0.1, Math.PI + (i * Math.PI) / 5 + 0.1, true);
    c.fill();
  }
  c.beginPath(); c.arc(x, y, r * 0.28, Math.PI, 0); c.fill();
}

const gold = '#e6bd72';

export const fascia = () => canvasTexture(2048, 256, (c, w, h) => {
  c.fillStyle = '#2c3726'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#a98144'; c.lineWidth = 5; c.strokeRect(20, 20, w - 40, h - 40);
  c.fillStyle = gold; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = display(206); c.fillText(brand.name, w / 2, h / 2 + 4);
  fanlight(c, 260, 176, 92, [gold]); fanlight(c, w - 260, 176, 92, [gold]);
});

export const hangingSign = () => canvasTexture(512, 512, (c, w, h) => {
  c.fillStyle = '#5a2028'; c.fillRect(0, 0, w, h);
  c.strokeStyle = gold; c.lineWidth = 8; c.strokeRect(24, 24, w - 48, h - 48);
  fanlight(c, w / 2, 268, 158, ['#f0a63c', '#a8b35c', '#e8d3a0']);
  c.fillStyle = '#f1e1bd'; c.textAlign = 'center';
  c.font = text(76, 600); c.fillText('Coffee', w / 2, 366);
  c.font = text(54, 500, 'italic'); c.fillText('and shelter', w / 2, 428);
});

/** Chalk lettering that belongs to the room. Ordering arrives in a later milestone. */
export const chalkboard = (title: string, rows: string[]) => canvasTexture(1024, 720, (c, w, h) => {
  c.fillStyle = '#26302a'; c.fillRect(0, 0, w, h);
  const r = seeded(rows.length * 7 + title.length);
  for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(235,230,210,${r() * 0.025})`; c.beginPath(); c.ellipse(r() * w, r() * h, 60 + r() * 170, 14 + r() * 40, r() * 3, 0, 7); c.fill(); }
  c.fillStyle = '#eee2c4'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.font = display(122, 500); c.fillText(title, 74, 146);
  c.strokeStyle = '#c98a5e'; c.lineWidth = 5; c.beginPath(); c.moveTo(76, 180); c.quadraticCurveTo(w / 2, 168, w - 80, 182); c.stroke();
  c.font = text(62, 500);
  rows.forEach((row, i) => { c.fillStyle = i % 2 ? '#e6cfa0' : '#eee2c4'; c.fillText(row, 78, 268 + i * 82); });
});

function grain(c: C, w: number, h: number, seed: number) {
  const r = seeded(seed);
  for (let i = 0; i < 9000; i++) { c.fillStyle = r() > 0.5 ? 'rgba(255,240,210,.045)' : 'rgba(30,15,5,.05)'; c.fillRect(r() * w, r() * h, 4 + r() * 22, 1.5); }
}

/** Boats under low roofs, in the house colours. */
export const paintingCanal = () => canvasTexture(1024, 640, (c, w, h) => {
  const r = seeded(4);
  const band = (y: number, H: number, cols: string[]) => { for (let i = 0; i < 260; i++) { c.fillStyle = cols[Math.floor(r() * cols.length)]; c.globalAlpha = 0.5; c.beginPath(); c.ellipse(r() * w, y + r() * H, 40 + r() * 130, 5 + r() * 15, (r() - 0.5) * 0.12, 0, 7); c.fill(); } c.globalAlpha = 1; };
  c.fillStyle = '#d8b98a'; c.fillRect(0, 0, w, h);
  band(0, 330, ['#d9b483', '#e4c79a', '#c99a6c', '#b98a72', '#e8d3ac']);
  c.fillStyle = '#f0d59c'; c.beginPath(); c.arc(716, 172, 50, 0, 7); c.fill();
  let x = -20;
  while (x < w) { const W = 60 + r() * 95, H = 90 + r() * 135; c.fillStyle = ['#7a4236', '#5b4a36', '#8a5a3c', '#4f5636', '#6a3038'][Math.floor(r() * 5)]; c.beginPath(); c.moveTo(x, 380); c.lineTo(x, 380 - H); c.lineTo(x + W / 2, 380 - H - 48); c.lineTo(x + W, 380 - H); c.lineTo(x + W, 380); c.fill(); c.fillStyle = '#f0c878'; for (let k = 0; k < 3; k++) if (r() > 0.35) c.fillRect(x + 14 + r() * (W - 38), 380 - H + 22 + r() * (H - 52), 11, 17); x += W + 2; }
  band(384, 250, ['#54644f', '#3f4f48', '#7b7a56', '#a07c54', '#48584a']);
  for (let i = 0; i < 80; i++) { c.fillStyle = 'rgba(240,200,120,.33)'; c.fillRect(r() * w, 392 + r() * 220, 18 + r() * 44, 3); }
  for (const [bx, by, s] of [[270, 500, 1.2], [600, 440, 0.7]]) { c.fillStyle = '#3a211b'; c.beginPath(); c.moveTo(bx - 95 * s, by); c.quadraticCurveTo(bx, by + 56 * s, bx + 95 * s, by); c.fill(); c.strokeStyle = '#3a211b'; c.lineWidth = 5; c.beginPath(); c.moveTo(bx, by); c.lineTo(bx, by - 150 * s); c.stroke(); c.fillStyle = '#b0603c'; c.beginPath(); c.moveTo(bx + 6, by - 142 * s); c.quadraticCurveTo(bx + 82 * s, by - 60 * s, bx + 6, by - 18 * s); c.fill(); }
  grain(c, w, h, 8);
});

export const paintingPears = () => canvasTexture(512, 640, (c, w, h) => {
  c.fillStyle = '#4a5333'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#a4623f'; c.fillRect(0, 420, w, 220);
  c.fillStyle = 'rgba(40,20,10,.35)'; c.beginPath(); c.ellipse(280, 484, 180, 24, 0, 0, 7); c.fill();
  const pear = (x: number, y: number, s: number, col: string, hi: string) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, 62 * s, 60 * s, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(x + 6 * s, y - 66 * s, 34 * s, 50 * s, 0.1, 0, 7); c.fill(); c.fillStyle = hi; c.beginPath(); c.ellipse(x - 22 * s, y - 14 * s, 15 * s, 30 * s, 0.4, 0, 7); c.fill(); c.strokeStyle = '#33200f'; c.lineWidth = 6; c.beginPath(); c.moveTo(x + 8 * s, y - 108 * s); c.lineTo(x + 20 * s, y - 142 * s); c.stroke(); };
  pear(200, 424, 1.1, '#c0913f', '#e2c077'); pear(334, 436, 0.94, '#8d9140', '#bcbd6c');
  grain(c, w, h, 3);
});

export const paintingMoon = () => canvasTexture(512, 640, (c, w, h) => {
  c.fillStyle = '#28343c'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#ead2a0'; c.beginPath(); c.arc(330, 190, 76, 0, 7); c.fill();
  c.fillStyle = '#74303a'; c.beginPath(); c.moveTo(-10, 470); c.lineTo(256, 268); c.lineTo(530, 470); c.fill();
  c.fillStyle = '#b78a5a'; c.fillRect(40, 468, 432, 180);
  fanlight(c, 256, 604, 104, ['#f0a63c', '#8f9f45', '#e8d3a0']);
  c.strokeStyle = 'rgba(220,225,220,.4)'; c.lineWidth = 2; const r = seeded(6);
  for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * 440; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 3, y + 26); c.stroke(); }
  grain(c, w, h, 5);
});

export type Sign = { tex: THREE.Texture; size: [number, number]; pos: [number, number, number]; rot: number; frame?: string };
