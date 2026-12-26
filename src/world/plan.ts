/** Fixed dimensions of the building, in metres. North (-z) is the canal, south (+z) the lane. */
export const room = { x0: -9, x1: 9, z0: -6, z1: 6, eave: 3.8, ridge: 6.4 } as const;
export const roofSlope = (room.ridge - room.eave) / room.z1;

/** The raised library corner and the step up to it. */
export const dais = { x0: 5.2, x1: room.x1, z0: room.z0, z1: 1, h: 0.32, stepX: 4.85, stepH: 0.16 } as const;
export const daisOpening = { z0: -3.4, z1: -0.7 } as const;

export interface Opening { x: number; w: number; h: number; sill: number; rise: number }
export const northWindows: Opening[] = [-6.6, -3.3, 0, 3.3, 6.6].map((x) => ({ x, w: 2.6, h: 2.55, sill: 0.78, rise: 0.72 }));
export const southWindows: Opening[] = [-6.6, -3.3, 3.3, 6.6].map((x) => ({ x, w: 2.3, h: 2.3, sill: 0.85, rise: 0.62 }));
export const doorway: Opening = { x: 0, w: 1.4, h: 2.85, sill: 0, rise: 0.6 };
export const trussX = [-4.95, -1.65, 1.65, 4.95];

export function floorHeight(x: number, z: number) {
  if (z > dais.z1 || x < dais.stepX) return 0;
  if (x < dais.x0) return dais.stepH;
  return dais.h;
}

/** Where each lamp hangs: x, z, height of the beam, cord length, shade radius. */
export const pendants: [number, number, number, number, number][] = [
  [-1.15, -0.9, 5.95, 3.7, 0.3], [0, -0.9, 5.95, 3.55, 0.34], [1.15, -0.9, 5.95, 3.7, 0.3],
  [-5.75, -3.7, 4.3, 2.1, 0.22], [-5.75, -1.9, 4.3, 2.1, 0.22], [-5.75, -0.1, 4.3, 2.1, 0.22],
  [-2.0, 2.15, 5.35, 3.15, 0.27], [2.5, 2.1, 5.35, 3.15, 0.27],
  [-3.2, -4.75, 4.2, 2.0, 0.22], [0, -4.75, 4.2, 2.0, 0.22], [3.0, -4.75, 4.2, 2.0, 0.22],
];
