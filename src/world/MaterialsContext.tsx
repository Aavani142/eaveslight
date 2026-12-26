import { createContext, useContext, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import type { Batch, MatKey } from './build/Batch';
import { createMaterials, type MaterialLibrary } from './materials/library';

const Ctx = createContext<MaterialLibrary | null>(null);

export function MaterialsProvider({ children }: { children: ReactNode }) {
  const lib = useMemo(createMaterials, []);
  return <Ctx.Provider value={lib}>{children}</Ctx.Provider>;
}

export function useMaterials() {
  const m = useContext(Ctx);
  if (!m) throw new Error('useMaterials must be used inside MaterialsProvider');
  return m;
}

const noShadow: MatKey[] = ['clearGlass', 'stained', 'bulb', 'shade', 'far', 'farGlow', 'cobble', 'rug'];

/** Turn a finished batch into meshes, one per material. */
export function toGroup(batch: Batch, mats: MaterialLibrary, shadows = true) {
  const g = new THREE.Group();
  for (const [key, geo] of batch.build()) {
    const mesh = new THREE.Mesh(geo, mats[key]);
    mesh.name = key;
    mesh.castShadow = shadows && !noShadow.includes(key);
    mesh.receiveShadow = key !== 'far' && key !== 'farGlow';
    if (key === 'clearGlass') mesh.renderOrder = 2;
    if (key === 'stained') mesh.renderOrder = 1;
    g.add(mesh);
  }
  return g;
}
