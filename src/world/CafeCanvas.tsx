import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { MaterialsProvider } from './MaterialsContext';
import { StaticWorld } from './StaticWorld';
import { ContactShadows } from './ContactShadows';
import { Exterior } from './Exterior';
import { LivingDetails } from './LivingDetails';
import { Signs } from './Signs';
import { Weather } from './effects/Weather';
import { Grade } from './effects/Grade';
import { Lighting } from './Lighting';
import { Markers } from './Markers';
import { Player, Staff } from '../character/Player';
import { Others } from '../character/Others';
import { TableThings } from './TableThings';
import { CameraRig } from '../systems/CameraRig';
import { initialQuality, qualityLocked, tiers, type Quality } from '../systems/quality';
import { useCafe } from '../state/useCafe';
import { exposeDevTools } from '../systems/devtools';

/** Keeps the frame rate steady: gives up ambient occlusion first, then resolution. */
function Governor({ quality, onDrop }: { quality: Quality; onDrop: () => void }) {
  const setDpr = useThree((s) => s.setDpr);
  const tier = tiers[quality], max = Math.min(devicePixelRatio || 1, tier.maxDpr);
  const r = useRef({ sum: 0, n: 0, dpr: Math.min(max, 1), skip: 60 });
  useEffect(() => { r.current.skip = 40; setDpr(r.current.dpr); }, [quality, setDpr]);
  useFrame((_, dt) => {
    const q = r.current;
    if (q.skip-- > 0 || dt > 0.25 || document.hidden) return;
    q.sum += dt; q.n++;
    if (q.sum < 1.4) return;
    const ms = (q.sum / q.n) * 1000; q.sum = q.n = 0;
    if (ms > 21) {
      if (q.dpr > tier.minDpr) q.dpr = Math.max(tier.minDpr, q.dpr - (ms > 30 ? 0.16 : 0.08));
      else if (quality === 'high') { onDrop(); q.dpr = Math.min(max, 1); return; }
      else return;
    } else if (ms < 13.5 && q.dpr < max) q.dpr = Math.min(max, q.dpr + 0.06);
    else return;
    setDpr(q.dpr);
  });
  return null;
}

/** Compiles every shader in the background before the first frame, so loading never freezes the page. */
function Warmup({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let live = true;
    // same kind of target the post-processing renders into, so the programs match
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    gl.setRenderTarget(target);
    const done = gl.compileAsync(scene, camera);
    gl.setRenderTarget(null);
    // some drivers never report back while another café window keeps them busy, so do not wait for ever
    gl.getContext().flush();
    const enough = new Promise((r) => setTimeout(r, 9000));
    void Promise.race([done, enough]).catch(() => undefined).then(() => { target.dispose(); if (live) onReady(); });
    return () => { live = false; };
  }, [gl, scene, camera, onReady]);
  return null;
}

/** Marks the café as ready once a few real frames have been drawn. */
function Ready() {
  const n = useRef(0);
  useFrame(() => { if (++n.current === 6 && useCafe.getState().phase === 'loading') useCafe.getState().setPhase('outside'); });
  return null;
}

function Post({ quality }: { quality: Quality }) {
  return tiers[quality].ao ? (
    <EffectComposer multisampling={0}>
      <N8AO halfRes aoRadius={0.55} distanceFalloff={0.6} intensity={2.4} quality="performance" color="#1a0d06" />
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} intensity={0.55} radius={0.72} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <SMAA />
      <Grade />
    </EffectComposer>
  ) : (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} intensity={0.5} radius={0.65} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <Grade />
      <SMAA />
    </EffectComposer>
  );
}

/** Memoised: re-rendering the canvas would reset the resolution the Governor has settled on. */
export default memo(function CafeCanvas({ onLost }: { onLost: () => void }) {
  const [quality, setQuality] = useState<Quality>(initialQuality);
  const [warm, setWarm] = useState(false);
  const ready = useCallback(() => setWarm(true), []);
  return (
    <Canvas
      frameloop={warm ? 'always' : 'never'}
      shadows={{ type: THREE.PCFShadowMap, autoUpdate: false }}
      dpr={1}
      camera={{ fov: 48, near: 0.08, far: 160, position: [4.3, 1.55, 15.4] }}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      onCreated={(state) => {
        state.gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onLost(); });
        state.gl.debug.checkShaderErrors = import.meta.env.DEV;
        exposeDevTools(state);
      }}
    >
      <MaterialsProvider>
        <StaticWorld />
        <ContactShadows />
        <Exterior />
        <Signs />
        <LivingDetails />
        <Weather />
        <Player />
        <Staff />
        <Others />
        <TableThings />
        <Lighting quality={quality} />
      </MaterialsProvider>
      <CameraRig />
      <Markers />
      {!qualityLocked() && <Governor quality={quality} onDrop={() => setQuality('balanced')} />}
      <Warmup onReady={ready} />
      <Ready />
      <Post quality={quality} />
    </Canvas>
  );
});
