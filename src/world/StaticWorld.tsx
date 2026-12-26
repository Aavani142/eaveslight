import { useMemo } from 'react';
import * as THREE from 'three';
import { Batch } from './build/Batch';
import { toGroup, useMaterials } from './MaterialsContext';
import { buildArchitecture } from './architecture';
import { furnish } from './assemble';
import { spots } from './layout';
import { dais, southWindows } from './plan';
import { hangingBasket, pot, trailing } from './furniture/plants';
import { recordCabinet } from './furniture/hearth';
import { deskLamp } from './furniture/library';
import { rug, wallLantern } from './furniture/details';
import { paint } from '../config/brand';

/** Everything in the building that never moves, merged by material. */
export function StaticWorld() {
  const mats = useMaterials();
  const group = useMemo(() => {
    const b = new Batch(20);
    buildArchitecture(b);
    furnish(b);

    b.at([6.5, 0, 3.35], 0, () => rug(b, 3.5, 2.4));
    b.at([7.2, dais.h, -2.4], Math.PI / 2, () => rug(b, 2.9, 1.9));
    b.at([spots.recordCabinet.x, 0, spots.recordCabinet.z], spots.recordCabinet.rot, () => recordCabinet(b));
    for (const x of [6.12, 7.4]) deskLamp(b, [x - 0.42, dais.h + 0.757, -5.58]);
    deskLamp(b, [-4.3, 1.088, 1.98]);
    for (const x of [-4.95, -1.65, 1.65, 4.95]) wallLantern(b, [x, 2.15, 5.83], Math.PI);
    for (const x of [-1.65, 1.65]) wallLantern(b, [x, 2.15, -5.83], 0);
    hangingBasket(b, [-4.95, 2.35, -3.9], 1.3);
    hangingBasket(b, [4.95, 2.35, -4.2], 1.3);
    hangingBasket(b, [1.65, 2.4, 3.9], 1.25);
    hangingBasket(b, [4.95, 2.4, 1.4], 1.25);
    // small pots along the sills
    southWindows.forEach((o, i) => {
      for (const s of i === 0 ? [0.4] : [-0.75, 0.55]) b.at([o.x + s, o.sill + 0.015, 5.86], 0, () => {
        pot(b, 0.075, 0.11, i % 2 ? paint.terracotta : '#8c9a6a');
        b.at([0, 0.1, 0], 0, () => trailing(b, 7, 0.26, 0.11));
      });
    });
    const g = toGroup(b, mats);
    // The room is dense with overlapping timber, so lay down depth first and shade each pixel once.
    const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
    for (const m of [...g.children] as THREE.Mesh[]) if (['wood', 'plaster', 'fabric', 'glaze', 'leather', 'stone'].includes(m.name)) {
      const pre = new THREE.Mesh(m.geometry, depthOnly);
      pre.renderOrder = -20; pre.name = 'depth';
      g.add(pre);
    }
    return g;
  }, [mats]);
  return <primitive object={group} />;
}
