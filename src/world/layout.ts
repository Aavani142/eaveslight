import { paint } from '../config/brand';
import { dais, daisOpening } from './plan';
import type { Piece } from './furniture/types';
import { armchair, chair, sofa, stool, windowBench } from './furniture/seating';
import { coffeeTable, communalTable, roundTable, sideTable, studyDesk } from './furniture/tables';
import { counters } from './furniture/counter';
import { balustrade, bookcase, floorLamp } from './furniture/library';
import { logBasket, tiledStove } from './furniture/hearth';
import { coatStand, umbrellaStand } from './furniture/details';
import { pottedFern, rubberPlant } from './furniture/plants';

export type ZoneId = 'bar' | 'window' | 'communal' | 'small tables' | 'study' | 'hearth';

/** A piece of furniture placed in the room. Move something here and its collider, seats and steam move too. */
export interface Placement { id: string; piece: Piece; x: number; z: number; y?: number; rot?: number; zone?: ZoneId; label?: string }

const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;
export const benchCentreX = -0.1;
const benchSeats = [-3.2, 0, 3];

export const layout: Placement[] = [
  { id: 'counter', piece: counters(), x: 0, z: 0 },
  ...[-4.0, -3.05, -2.1].map((z, i): Placement => ({ id: `stool-${i}`, piece: stool(), x: -5.45, z, rot: W, zone: 'bar', label: 'Sit at the bar' })),

  // under the canal windows
  { id: 'bench', piece: windowBench(9.2, benchSeats.map((x) => x - benchCentreX)), x: benchCentreX, z: -5.68, zone: 'window', label: 'Sit in the window seat' },
  ...benchSeats.flatMap((x, i): Placement[] => [
    { id: `window-table-${i}`, piece: roundTable(0.36, 0, i === 1 ? '#e8d9b0' : '#e2b6a0'), x, z: -4.82 },
    { id: `window-chair-${i}`, piece: chair(paint.ochre), x, z: -4.05, rot: N, zone: 'window', label: 'Sit facing the canal' },
  ]),

  // the long table
  { id: 'communal', piece: communalTable(), x: 0, z: -0.9 },
  ...[-1.1, 0, 1.1].flatMap((x, i): Placement[] => [
    { id: `communal-n-${i}`, piece: chair(paint.olive), x, z: -1.72, rot: S, zone: 'communal', label: 'Join the long table' },
    { id: `communal-s-${i}`, piece: chair(paint.olive), x: x + 0.06, z: -0.08, rot: N, zone: 'communal', label: 'Join the long table' },
  ]),

  // small tables
  { id: 'small-0', piece: roundTable(0.38, -Math.PI / 2), x: -2, z: 2.15 },
  { id: 'small-0-w', piece: chair(), x: -2.68, z: 2.15, rot: E, zone: 'small tables', label: 'Take this seat' },
  { id: 'small-0-e', piece: chair(), x: -1.32, z: 2.2, rot: W, zone: 'small tables', label: 'Take this seat' },
  { id: 'small-1', piece: roundTable(0.38, 0.6, '#e8d9b0'), x: 2.5, z: 2.1 },
  { id: 'small-1-w', piece: chair(), x: 1.82, z: 2.1, rot: E, zone: 'small tables', label: 'Take this seat' },
  { id: 'small-1-n', piece: chair(), x: 2.9, z: 1.52, rot: -0.6, zone: 'small tables', label: 'Take this seat' },
  { id: 'small-2', piece: roundTable(0.38, -Math.PI / 2, '#d8a25a'), x: 2.9, z: 4.85 },
  { id: 'small-2-w', piece: chair(), x: 2.22, z: 4.85, rot: E, zone: 'small tables', label: 'Take this seat' },
  { id: 'small-2-e', piece: chair(), x: 3.58, z: 4.8, rot: W, zone: 'small tables', label: 'Take this seat' },

  // library and study corner, one step up
  { id: 'bookcase', piece: bookcase(), x: 8.8, z: -1.95, y: dais.h, rot: W },
  { id: 'desk', piece: studyDesk(), x: 6.75, z: -5.45, y: dais.h },
  { id: 'desk-chair-0', piece: chair(paint.burgundy), x: 6.08, z: -4.82, y: dais.h, rot: N, zone: 'study', label: 'Sit down to work' },
  { id: 'desk-chair-1', piece: chair(paint.burgundy), x: 7.42, z: -4.82, y: dais.h, rot: N, zone: 'study', label: 'Sit down to work' },
  { id: 'reading-chair', piece: armchair(paint.olive, paint.ochre), x: 5.98, z: 0.25, y: dais.h, rot: 2.3, zone: 'study', label: 'Sink into the reading chair' },
  { id: 'side-table', piece: sideTable(), x: 6.66, z: -0.36, y: dais.h },
  { id: 'reading-lamp', piece: floorLamp(), x: 6.85, z: 0.68, y: dais.h },
  { id: 'rail-s', piece: balustrade(dais.x1 - dais.x0), x: (dais.x0 + dais.x1) / 2, z: dais.z1 - 0.06, y: dais.h },
  { id: 'rail-w0', piece: balustrade(daisOpening.z0 - dais.z0), x: dais.x0 + 0.05, z: (daisOpening.z0 + dais.z0) / 2, y: dais.h, rot: E },
  { id: 'rail-w1', piece: balustrade(dais.z1 - daisOpening.z1), x: dais.x0 + 0.05, z: (dais.z1 + daisOpening.z1) / 2, y: dais.h, rot: E },

  // around the stove
  { id: 'stove', piece: tiledStove(), x: 8.42, z: 2.95, rot: W },
  { id: 'logs', piece: logBasket(), x: 8.5, z: 1.75 },
  { id: 'coffee-table', piece: coffeeTable(), x: 6.55, z: 3.35 },
  { id: 'sofa', piece: sofa(), x: 6.55, z: 5.1, rot: N, zone: 'hearth', label: 'Sink into the sofa' },
  { id: 'hearth-chair-0', piece: armchair('#8a5a3a', paint.olive), x: 5.0, z: 3.3, rot: E, zone: 'hearth', label: 'Sit by the stove' },
  { id: 'hearth-chair-1', piece: armchair(paint.olive, paint.clay), x: 6.6, z: 1.72, rot: S, zone: 'hearth', label: 'Sit by the stove' },

  // greenery and doorway things
  { id: 'coats', piece: coatStand(), x: -1.45, z: 5.6 },
  { id: 'umbrellas', piece: umbrellaStand(), x: 1.05, z: 5.72 },
  { id: 'plant-door', piece: rubberPlant(1.75, paint.terracotta), x: -3.2, z: 5.55 },
  { id: 'plant-bar', piece: rubberPlant(1.9, '#8c9a6a'), x: -5.3, z: -5.5 },
  { id: 'plant-bay', piece: rubberPlant(1.6, paint.cream), x: 4.52, z: 5.55 },
  { id: 'fern-0', piece: pottedFern(1.1), x: 8.62, z: 0.62, y: dais.h },
  { id: 'fern-1', piece: pottedFern(1), x: 4.55, z: 0.75 },
];

/** Things that are drawn or animated on their own but live at fixed spots in the room. */
export const spots = {
  bell: [-4.12, 1.09, 2.62],
  host: { x: -5.0, z: 3.1, rot: E },
  barista: { x: -7.15, z: -2.55, rot: E },
  /** where the barista works the machine, where finished orders wait, and where they are collected */
  machine: { x: -7.02, z: -0.72 },
  pass: [-6.3, 1.088, 1.0],
  collect: { x: -7.15, z: 1.0 },
  gate: { x: -4.2, z: 5.95 },
  recordCabinet: { x: 8.6, z: 5.05, rot: W },
  cat: [-1.6, 0.51, -5.62],
  spawn: { x: 0, z: 2.75, rot: N },
} as const;
