import { useMemo } from 'react';
import * as THREE from 'three';
import { chalkboard, fascia, hangingSign, paintingCanal, paintingMoon, paintingPears, type Sign } from './art';
import { paint } from '../config/brand';
import { Batch } from './build/Batch';
import { toGroup, useMaterials } from './MaterialsContext';
import { dais } from './plan';
import { litByLamps } from './lampVolume';

const W = -Math.PI / 2, E = Math.PI / 2;

/** Lettered boards and framed pictures. */
export function Signs() {
  const mats = useMaterials();
  const { signs, materials, frames } = useMemo(() => {
    const board = hangingSign();
    const signs: Sign[] = [
      { tex: fascia(), size: [4.4, 0.52], pos: [0, 3.17, 6.47], rot: 0, frame: paint.timber },
      { tex: board, size: [0.62, 0.62], pos: [2.05 + 0.026, 2.55, 7.18], rot: E },
      { tex: board, size: [0.62, 0.62], pos: [2.05 - 0.026, 2.55, 7.18], rot: W },
      { tex: chalkboard('To drink', ['Long coffee, dark roast', 'Flat white', 'Cardamom latte', 'Smoked tea with honey', 'Hot milk and nutmeg']), size: [1.75, 1.2], pos: [-8.94, 2.95, -0.55], rot: E, frame: paint.walnut },
      { tex: chalkboard('To eat', ['Butter croissant', 'Cherry tart', 'Iced cinnamon bun', 'Treacle loaf', 'Toast, any hour']), size: [1.75, 1.2], pos: [-8.94, 2.95, -2.65], rot: E, frame: paint.walnut },
      { tex: paintingCanal(), size: [1.7, 1.06], pos: [8.94, dais.h + 3.45, -1.95], rot: W, frame: paint.brass },
      { tex: paintingPears(), size: [0.52, 0.65], pos: [8.94, 1.95, 4.45], rot: W, frame: paint.walnut },
      { tex: paintingMoon(), size: [0.52, 0.65], pos: [8.94, 1.95, 5.25], rot: W, frame: paint.walnut },
      { tex: paintingMoon(), size: [0.42, 0.52], pos: [-1.0 - 0.02, 2.0, 5.98], rot: Math.PI, frame: paint.walnut },
    ];
    const b = new Batch(5);
    for (const s of signs) if (s.frame) b.at(s.pos, s.rot, () => {
      const [w, h] = s.size, t = 0.05, mat = s.frame === paint.brass ? 'brass' : 'wood';
      for (const k of [-1, 1]) {
        b.box(mat, s.frame!, [w + t * 2, t, 0.045], [0, (k * (h + t)) / 2, 0.005], { bevel: 0.012, seg: 2 });
        b.box(mat, s.frame!, [t, h, 0.045], [(k * (w + t)) / 2, 0, 0.005], { bevel: 0.012, seg: 2 });
      }
      b.box('wood', paint.timber, [w, h, 0.02], [0, 0, -0.015], { bevel: 0 });
    });
    b.box('wood', paint.timber, [0.045, 0.68, 0.68], [2.05, 2.55, 7.18], { bevel: 0.01 });
    for (const z of [6.98, 7.38]) b.cyl('iron', paint.iron, [0.006, 0.006, 0.12], [2.05, 2.94, z], { seg: 5 });
    const materials = signs.map((s) => litByLamps(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 })));
    return { signs, materials, frames: toGroup(b, mats) };
  }, [mats]);
  return (
    <group>
      <primitive object={frames} />
      {signs.map((s, i) => (
        <mesh key={i} position={s.pos} rotation-y={s.rot} receiveShadow>
          <planeGeometry args={s.size} />
          <primitive object={materials[i]} attach="material" />
        </mesh>
      ))}
    </group>
  );
}
