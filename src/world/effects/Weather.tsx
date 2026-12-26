import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { seeded } from '../build/random';
import { useCafe } from '../../state/useCafe';
import { air, dustMaterial, fireMaterial, glassMaterial, rainMaterial, splashMaterial, steamMaterial } from './shaders';
import { paneGeometry } from '../architecture';
import { world } from '../simulation';
import { layout } from '../layout';

function instancedQuads(count: number, seed: number, yOffset = 0) {
  const base = new THREE.PlaneGeometry(1, 1);
  base.translate(0, yOffset, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.attributes.position);
  g.setAttribute('uv', base.attributes.uv);
  const r = seeded(seed);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, r), 4));
  g.instanceCount = count;
  return g;
}

function Rain({ at, box, count, len, speed, alpha, seed }: { at: [number, number, number]; box: [number, number, number]; count: number; len: number; speed: number; alpha: number; seed: number }) {
  const { geo, mat } = useMemo(() => ({ geo: instancedQuads(count, seed, 0.5), mat: rainMaterial(new THREE.Vector3(...box), len, speed, alpha) }), []); // eslint-disable-line
  return <mesh geometry={geo} material={mat} position={at} frustumCulled={false} renderOrder={1} />;
}

/** Rain, splashes, wet glass, steam, stove fire and dust. All movement happens on the GPU. */
export function Weather() {
  const m = useMemo(() => {
    const steam = instancedQuads(world.steam.length, 3);
    const seeds = steam.attributes.seed as THREE.InstancedBufferAttribute;
    world.steam.forEach(([x, y, z], i) => seeds.setXYZW(i, x, y, z, (i * 0.37) % 1));
    const r = seeded(8), n = 130;
    const dust = new THREE.BufferGeometry();
    dust.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [(r() - 0.5) * 16, 0.6 + r() * 3.4, (r() - 0.5) * 11]).flat(), 3));
    dust.setAttribute('seed', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, r), 4));
    return { steam, steamMat: steamMaterial(), panes: paneGeometry(), glass: glassMaterial(), splash: instancedQuads(90, 21), splashMat: splashMaterial(), fire: fireMaterial(), dust, dustMat: dustMaterial() };
  }, []);

  useFrame(({ clock }, dt) => {
    const s = useCafe.getState();
    air.uTime.value = clock.elapsedTime;
    air.uRain.value = THREE.MathUtils.damp(air.uRain.value, s.raining ? 1 : 0, 0.9, Math.min(dt, 0.05));
    const since = (performance.now() - s.logAt) / 1000;
    air.uFire.value = 1 + (since < 12 ? 1.5 * Math.exp(-since * 0.3) * Math.min(1, since * 3) : 0);
  });

  const stove = layout.find((p) => p.id === 'stove')!;
  return (
    <group>
      <Rain at={[0, -1, -13.2]} box={[34, 11, 12.6]} count={1100} len={0.42} speed={8.5} alpha={0.42} seed={1} />
      <Rain at={[0, 0, 14.6]} box={[26, 9, 14.6]} count={1100} len={0.4} speed={8.5} alpha={0.4} seed={2} />
      {/* water running off the eaves */}
      <Rain at={[0, 0, 7.12]} box={[19, 3.3, 0.06]} count={170} len={0.13} speed={4.6} alpha={0.75} seed={5} />
      <Rain at={[0, 0, -7.12]} box={[19, 3.3, 0.06]} count={150} len={0.13} speed={4.6} alpha={0.6} seed={6} />
      <mesh geometry={m.splash} material={m.splashMat} position={[0, -0.035, 12.4]} scale={[20, 1, 10]} frustumCulled={false} />
      <mesh geometry={m.splash} material={m.splashMat} position={[0, -0.88, -14]} scale={[26, 1, 8]} frustumCulled={false} renderOrder={1} />
      <mesh geometry={m.panes} material={m.glass} renderOrder={3} />
      <mesh geometry={m.steam} material={m.steamMat} frustumCulled={false} renderOrder={4} />
      <points geometry={m.dust} material={m.dustMat} frustumCulled={false} renderOrder={5} />
      <group position={[stove.x, 0, stove.z]} rotation-y={stove.rot}>
        {[0, 0.09, -0.08].map((z, i) => (
          <mesh key={i} material={m.fire} position={[(i - 1) * 0.03, 0.52, 0.16 + z]}><planeGeometry args={[0.34, 0.38]} /></mesh>
        ))}
      </group>
    </group>
  );
}
