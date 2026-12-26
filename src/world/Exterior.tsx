import { useMemo } from 'react';
import { Batch } from './build/Batch';
import { toGroup, useMaterials } from './MaterialsContext';
import { buildFarBank, buildLane, buildQuay } from './town';
import { skyMaterial, waterMaterial } from './effects/shaders';

const WATER_Y = -0.9;

export function Exterior() {
  const mats = useMaterials();
  const { quay, lane, bank, mirror, sky, water } = useMemo(() => {
    const q = new Batch(41); buildQuay(q);
    const l = new Batch(42); buildLane(l);
    const f = new Batch(77); buildFarBank(f);
    const bank = toGroup(f, mats, false);
    // the canal's reflections are simply the far bank drawn again, upside down
    const mirror = bank.clone();
    mirror.scale.y = -1;
    mirror.position.y = WATER_Y * 2;
    return { quay: toGroup(q, mats), lane: toGroup(l, mats), bank, mirror, sky: skyMaterial(), water: waterMaterial() };
  }, [mats]);
  return (
    <group>
      <mesh material={sky} renderOrder={-10}><sphereGeometry args={[110, 24, 16]} /></mesh>
      <primitive object={quay} />
      <primitive object={lane} />
      <primitive object={bank} />
      <primitive object={mirror} />
      <mesh material={water} position={[0, WATER_Y, -14]} rotation-x={-Math.PI / 2}><planeGeometry args={[74, 8.7]} /></mesh>
    </group>
  );
}
