import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { atmospheres, type Atmosphere } from '../config/timeOfDay';
import { useCafe } from '../state/useCafe';
import { useMaterials } from './MaterialsContext';
import { air } from './effects/shaders';
import { player } from '../systems/player';
import { tiers, type Quality } from '../systems/quality';

const colourKeys = ['skyTop', 'skyLow', 'fog', 'sunColor', 'hemiSky', 'hemiGround'] as const;
const numberKeys = ['fogDensity', 'sunIntensity', 'hemiIntensity', 'lamps', 'townWindows', 'fanlight', 'exposure'] as const;

type Live = Record<(typeof colourKeys)[number], THREE.Color> & Record<(typeof numberKeys)[number], number>;
const toLive = (a: Atmosphere) => Object.fromEntries([...colourKeys.map((k) => [k, new THREE.Color(a[k])]), ...numberKeys.map((k) => [k, a[k]])]) as Live;

const AMBER = '#ffb066', WARM = '#ffc68a';

/** Stone and slate mirror the street; everything else mirrors the room. */
const streetSide = ['cobble', 'slate', 'brick'] as const;

export function Lighting({ quality }: { quality: Quality }) {
  const { gl, scene } = useThree();
  const mats = useMaterials();
  const live = useRef(toLive(atmospheres.dusk));
  const targets = useMemo(() => Object.fromEntries(Object.entries(atmospheres).map(([k, a]) => [k, toLive(a)])) as Record<string, Live>, []);
  const sun = useRef<THREE.DirectionalLight>(null), hemi = useRef<THREE.HemisphereLight>(null);
  const table = useRef<THREE.SpotLight>(null), stoveLight = useRef<THREE.SpotLight>(null);
  const fog = useMemo(() => new THREE.FogExp2('#56687a', 0.02), []);
  const probe = useRef({ pmrem: null as THREE.PMREMGenerator | null, rt: null as THREE.WebGLRenderTarget | null, street: null as THREE.WebGLRenderTarget | null, due: 0.4, time: '' });
  const last = useRef({ x: 0, z: 0, h: 0, sit: 0, frame: 0 });
  const sunTarget = useMemo(() => { const o = new THREE.Object3D(); o.position.set(1.5, 0, 0); return o; }, []);
  const tableTarget = useMemo(() => { const o = new THREE.Object3D(); o.position.set(0, 0, -0.9); return o; }, []);
  const stoveTarget = useMemo(() => { const o = new THREE.Object3D(); o.position.set(6.2, 0, 3.4); return o; }, []);

  // A plain stand-in environment, so shaders are compiled once in their final form.
  useLayoutEffect(() => {
    const P = probe.current, box = new THREE.Scene();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(5, 8, 6), new THREE.MeshBasicMaterial({ color: '#5a4636', side: THREE.BackSide }));
    box.add(ball);
    P.pmrem = new THREE.PMREMGenerator(gl);
    P.rt = P.pmrem.fromScene(box, 0, 0.1, 20, { size: 128 });
    scene.environment = P.rt.texture; scene.environmentIntensity = 0.7;
    for (const key of streetSide) (mats[key] as THREE.MeshStandardMaterial).envMap = P.rt.texture;
    ball.geometry.dispose(); ball.material.dispose();
  }, [gl, scene, mats]);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05), t = clock.elapsedTime, s = useCafe.getState();
    const L = live.current, T = targets[s.time], k = 1 - Math.exp(-dt * 1.6);
    for (const c of colourKeys) L[c].lerp(T[c], k);
    for (const n of numberKeys) L[n] += (T[n] - L[n]) * k;

    // mains flicker is barely there; the fire is livelier
    const breathe = 1 + Math.sin(t * 1.1) * 0.012 + Math.sin(t * 7.3) * 0.006;
    const flame = air.uFire.value * (0.86 + Math.sin(t * 9.1) * 0.06 + Math.sin(t * 14.7 + 1) * 0.05 + Math.sin(t * 3.3) * 0.07);
    air.uLampGlow.value = L.lamps * breathe * 0.66;
    air.uFlame.value = flame;
    if (table.current) table.current.intensity = 30 * L.lamps * breathe;
    if (stoveLight.current) stoveLight.current.intensity = 17 * L.lamps * breathe;
    if (sun.current) { sun.current.color.copy(L.sunColor); sun.current.intensity = L.sunIntensity * (1 - air.uRain.value * 0.3); }
    if (hemi.current) { hemi.current.color.copy(L.hemiSky); hemi.current.groundColor.copy(L.hemiGround); hemi.current.intensity = L.hemiIntensity; }

    fog.color.copy(L.fog); fog.density = L.fogDensity * (0.8 + air.uRain.value * 0.35); air.uFogDensity.value = fog.density;
    air.uSkyTop.value.copy(L.skyTop); air.uSkyLow.value.copy(L.skyLow); air.uFog.value.copy(L.fog); air.uLamps.value = L.lamps;
    (mats.shade as THREE.MeshStandardMaterial).emissiveIntensity = 0.85 * L.lamps * breathe;
    (mats.bulb as THREE.MeshBasicMaterial).color.set('#ffcf90').multiplyScalar(0.6 + 3.4 * L.lamps);
    (mats.stained as THREE.MeshBasicMaterial).color.setScalar(L.fanlight);
    (mats.farGlow as THREE.MeshBasicMaterial).color.setScalar(L.townWindows);
    gl.toneMappingExposure = L.exposure;

    // shadows only need redrawing while something moves
    const q = last.current; q.frame++;
    const moved = Math.abs(player.x - q.x) + Math.abs(player.z - q.z) + Math.abs(player.heading - q.h) + Math.abs(player.sit - q.sit) > 0.002;
    if (q.frame < 4 || (moved && q.frame % 2 === 0) || q.frame % 40 === 0 || (s.phase !== 'inside' && q.frame % 6 === 0)) {
      gl.shadowMap.needsUpdate = true;
      if (moved) { q.x = player.x; q.z = player.z; q.h = player.heading; q.sit = player.sit; }
    }

    // light the room with itself: photograph it once, then use that as ambient light and reflections
    const P = probe.current;
    const first = P.time === '';
    if (P.time !== s.time) { P.time = s.time; P.due = first ? 0.05 : 2.2; }
    if (P.due > 0 && (P.due -= dt) <= 0) {
      const next = P.pmrem!.fromScene(scene, 0.03, 0.1, 60, { size: 128, position: new THREE.Vector3(0.3, 1.9, 0.4) });
      scene.environment = next.texture; scene.environmentIntensity = 0.7;
      const old = P.rt; P.rt = next;
      // wet stone and slate should mirror the sky, not the room
      const street = P.pmrem!.fromScene(scene, 0.02, 0.1, 120, { size: 128, position: new THREE.Vector3(1, 2.4, 13) });
      for (const key of streetSide) (mats[key] as THREE.MeshStandardMaterial).envMap = street.texture;
      P.street?.dispose(); P.street = street; old?.dispose();
    }
  });

  const map = tiers[quality].shadowMap;
  return (
    <>
      <primitive object={fog} attach="fog" />
      <primitive object={sunTarget} /><primitive object={tableTarget} /><primitive object={stoveTarget} />
      <hemisphereLight ref={hemi} />
      <directionalLight ref={sun} position={[-6, 9.5, -15]} target={sunTarget} castShadow shadow-mapSize={[map * 2, map * 2]} shadow-bias={-0.0006} shadow-normalBias={0.03}
        shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={9} shadow-camera-bottom={-9} shadow-camera-near={2} shadow-camera-far={36} />
      <spotLight ref={table} position={[0, 2.75, -0.9]} target={tableTarget} angle={1.22} penumbra={0.75} distance={9} decay={1.7} color={WARM} castShadow
        shadow-mapSize={[map, map]} shadow-bias={-0.0012} shadow-normalBias={0.02} shadow-radius={5} shadow-camera-near={0.3} />
      <spotLight ref={stoveLight} position={[5.9, 3.1, 3.5]} target={stoveTarget} angle={1.15} penumbra={0.85} distance={8} decay={1.7} color={AMBER} castShadow={quality !== 'low'}
        shadow-mapSize={[map, map]} shadow-bias={-0.0012} shadow-normalBias={0.02} shadow-radius={5} shadow-camera-near={0.3} />
    </>
  );
}
