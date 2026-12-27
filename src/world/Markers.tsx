import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { interactions, interactionById } from '../systems/interactions';
import { occupied } from '../net/link';
import { player } from '../systems/player';
import { promptAnchor } from '../systems/view';
import { useCafe } from '../state/useCafe';

const material = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: false,
  uniforms: { uOn: { value: 0 }, uAlpha: { value: 0 }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vP; void main(){ vP = position.xy * 2.; vec4 mv = modelViewMatrix * vec4(0.,0.,0.,1.); mv.xy += position.xy * .15 * clamp(-mv.z / 3., .55, 1.8); gl_Position = projectionMatrix * mv; }`,
  // a tiny fanlight, lit when you can use the thing
  fragmentShader: `uniform float uOn, uAlpha, uTime; varying vec2 vP; void main(){
    vec2 p = vP + vec2(0., .3); float r = length(p), a = atan(p.y, p.x);
    float dotM = smoothstep(.24, .16, length(vP));
    float wedge = step(.0, p.y) * smoothstep(.96,.9,r) * smoothstep(.36,.42,r) * smoothstep(.02,.09, abs(fract(a / 3.14159 * 5.) - .5) < .42 ? .1 : 0.);
    float moon = step(0., p.y) * smoothstep(.28,.22,r);
    float m = mix(dotM * .55, max(wedge, moon), uOn);
    vec3 c = mix(vec3(1.,.85,.6), vec3(1.5,1.,.5), uOn) * (1. + .15 * sin(uTime * 3.) * uOn);
    float halo = smoothstep(1., 0., length(vP)) * .22 * uOn;
    gl_FragColor = vec4(c, max(m, halo) * uAlpha); }`,
});

const POOL = 9;
const v = new THREE.Vector3();

/** Small lights over things you can use, and a label pinned to the one in reach. */
export function Markers() {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const mats = useMemo(() => Array.from({ length: POOL }, material), []);
  const slots = useRef<string[]>(Array(POOL).fill(''));

  useFrame(({ camera, size, clock }, dt) => {
    const s = useCafe.getState();
    const show = s.phase === 'inside' && !s.seatId && !s.panel && player.mode === 'walking';
    const near = show ? interactions.filter((i) => !occupied.has(i.id))
      .map((i) => ({ i, d: Math.hypot(i.x - player.x, i.z - player.z) }))
      .filter((q) => (s.firstPerson ? q.d > 0.3 && q.d < 3.2 : q.d < 2.6) || q.i.id === s.near)
      .sort((a, b) => a.d - b.d).slice(0, POOL).map((q) => q.i.id) : [];
    const S = slots.current;
    for (let k = 0; k < POOL; k++) if (S[k] && !near.includes(S[k])) { const u = mats[k].uniforms; u.uAlpha.value = THREE.MathUtils.damp(u.uAlpha.value, 0, 9, dt); if (u.uAlpha.value < 0.02) S[k] = ''; }
    for (const id of near) if (!S.includes(id)) { const k = S.indexOf(''); if (k >= 0) { S[k] = id; mats[k].uniforms.uAlpha.value = 0; mats[k].uniforms.uOn.value = 0; } }
    for (let k = 0; k < POOL; k++) {
      const m = refs.current[k]; if (!m) continue;
      m.visible = !!S[k]; if (!S[k]) continue;
      const it = interactionById.get(S[k])!, u = mats[k].uniforms, active = S[k] === s.near;
      m.position.set(it.at[0], it.at[1] + Math.sin(clock.elapsedTime * 1.6 + k) * 0.015, it.at[2]);
      u.uTime.value = clock.elapsedTime;
      u.uOn.value = THREE.MathUtils.damp(u.uOn.value, active ? 1 : 0, 10, dt);
      if (near.includes(S[k])) u.uAlpha.value = THREE.MathUtils.damp(u.uAlpha.value, active ? 1 : 0.5, 7, dt);
    }
    const el = promptAnchor.el, it = show && s.near ? interactionById.get(s.near) : null;
    if (el && it) {
      v.set(...it.at).project(camera);
      const behind = v.z > 1, pad = 90;
      const x = behind ? size.width / 2 : THREE.MathUtils.clamp((v.x * 0.5 + 0.5) * size.width, pad, size.width - pad);
      const y = behind ? size.height * 0.7 : THREE.MathUtils.clamp((-v.y * 0.5 + 0.5) * size.height, 90, size.height - 120);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  });
  return <>{mats.map((m, k) => <mesh key={k} ref={(r) => { refs.current[k] = r; }} material={m} visible={false} renderOrder={20} frustumCulled={false}><planeGeometry args={[1, 1]} /></mesh>)}</>;
}
