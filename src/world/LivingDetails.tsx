import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Batch } from './build/Batch';
import { toGroup, useMaterials } from './MaterialsContext';
import { cat, pendant } from './furniture/details';
import { buildDoor } from './architecture';
import { gate } from './furniture/counter';
import { server } from '../systems/service';
import { spots } from './layout';
import { doorway, pendants, room } from './plan';
import { paint } from '../config/brand';
import { useCafe } from '../state/useCafe';

const age = (at: number) => (performance.now() - at) / 1000;

/** Pieces that move on their own or answer a touch. */
export function LivingDetails() {
  const mats = useMaterials();
  const parts = useMemo(() => {
    const make = (seed: number, fn: (b: Batch) => void) => { const b = new Batch(seed); fn(b); return toGroup(b, mats); };
    return {
      door: make(2, buildDoor),
      cat: make(3, cat),
      gate: make(8, gate),
      bell: make(4, (b) => {
        b.cyl('wood', paint.walnut, [0.055, 0.06, 0.018], [0, 0.009, 0], { seg: 24 });
        b.lathe('brass', paint.brass, [[0.05, 0.02], [0.048, 0.035], [0.034, 0.055], [0.012, 0.064], [0, 0.065]], [0, 0, 0], { seg: 28 });
      }),
      plunger: make(5, (b) => { b.cyl('brass', '#e0bb74', [0.004, 0.004, 0.022], [0, 0.01, 0]); b.ball('brass', '#e0bb74', 0.009, [0, 0.022, 0]); }),
      platter: make(6, (b) => {
        b.cyl('glaze', '#141210', [0.135, 0.135, 0.005], [0, 0, 0], { seg: 40 });
        for (const r of [0.06, 0.085, 0.11]) b.torus('glaze', '#2c2825', r, 0.0012, [0, 0.003, 0], { rot: [Math.PI / 2, 0, 0], seg: 40 });
        b.cyl('paper', paint.terracotta, [0.045, 0.045, 0.007], [0, 0, 0], { seg: 24 });
        b.box('paper', paint.cream, [0.05, 0.0085, 0.008], [0.01, 0, 0.018], { bevel: 0 });
      }),
      arm: make(7, (b) => { b.cyl('brass', paint.brass, [0.014, 0.018, 0.035], [0, 0, 0]); b.box('brass', paint.brass, [0.007, 0.007, 0.2], [0, 0.02, 0.1], { bevel: 0.002 }); b.box('iron', paint.iron, [0.016, 0.012, 0.03], [0, 0.014, 0.2], { bevel: 0.003 }); }),
      lamps: pendants.map(([, , , cord, r], i) => make(30 + i, (b) => pendant(b, cord, r))),
    };
  }, [mats]);

  const doorRef = useRef<THREE.Group>(null), bellRef = useRef<THREE.Group>(null), catRef = useRef<THREE.Group>(null);
  const armAngle = useRef(0), doorOpen = useRef(0), gateOpen = useRef(0);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05), t = clock.elapsedTime, s = useCafe.getState();
    parts.lamps.forEach((l, i) => {
      l.rotation.x = Math.sin(t * 0.8 + i * 1.7) * 0.007;
      l.rotation.z = Math.cos(t * 0.63 + i * 2.3) * 0.009;
    });
    const want = s.phase === 'entering' || s.phase === 'leaving' ? 1 : 0;
    doorOpen.current = THREE.MathUtils.damp(doorOpen.current, want, want ? 2.6 : 1.8, dt);
    if (doorRef.current) doorRef.current.rotation.y = doorOpen.current * 1.75;

    const near = Math.hypot(server.x - spots.gate.x, server.z - 5.3) < 1.15;
    gateOpen.current = THREE.MathUtils.damp(gateOpen.current, near ? 1 : 0, near ? 5 : 2.5, dt);
    parts.gate.rotation.y = gateOpen.current * 1.5;

    const b = age(s.bellAt);
    if (bellRef.current) {
      bellRef.current.rotation.z = b < 1.4 ? Math.sin(b * 46) * 0.05 * Math.exp(-b * 4) : 0;
      parts.plunger.position.y = 0.062 - (b < 0.16 ? Math.sin((b / 0.16) * Math.PI) * 0.008 : 0);
    }
    if (s.musicOn) parts.platter.rotation.y -= dt * 3.49; // 33⅓ rpm
    armAngle.current = THREE.MathUtils.damp(armAngle.current, s.musicOn ? -0.5 : 0.08, 3, dt);
    parts.arm.rotation.y = armAngle.current;

    if (catRef.current) {
      const c = age(s.catAt), purr = c < 5 ? Math.exp(-c * 0.6) : 0;
      const breath = Math.sin(t * 1.7) * 0.022;
      catRef.current.scale.set(1 + purr * Math.sin(t * 38) * 0.006, 1 + breath + purr * 0.09, 1 + breath * 0.4);
    }
  });

  const rc = spots.recordCabinet;
  return (
    <group>
      <group ref={doorRef} position={[-doorway.w / 2 + 0.07, 0.03, room.z1 + 0.18]}><primitive object={parts.door} /></group>
      <primitive object={parts.gate} position={[spots.gate.x, 0, spots.gate.z]} />
      <group ref={bellRef} position={[...spots.bell]}><primitive object={parts.bell} /><primitive object={parts.plunger} /></group>
      <group ref={catRef} position={[...spots.cat]} rotation-y={0.25}><primitive object={parts.cat} /></group>
      <group position={[rc.x, 0, rc.z]} rotation-y={rc.rot}>
        <primitive object={parts.platter} position={[-0.16, 0.726, 0]} />
        <primitive object={parts.arm} position={[0.06, 0.73, -0.11]} />
      </group>
      {parts.lamps.map((l, i) => <primitive key={i} object={l} position={[pendants[i][0], pendants[i][2], pendants[i][1]]} />)}
    </group>
  );
}
