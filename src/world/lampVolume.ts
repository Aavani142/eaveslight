import * as THREE from 'three';
import { air } from './materials/air';
import { pendants, room } from './plan';

/**
 * Every lamp in and around the café, baked once into a small 3D texture.
 * Surfaces read the light at their position instead of looping over thirty lamps,
 * so adding another lamp costs nothing per frame.
 */
interface Lamp { p: [number, number, number]; power: number; tint?: [number, number, number] }

const WARM: [number, number, number] = [1, 0.56, 0.23], SOFT: [number, number, number] = [1, 0.66, 0.35];

const lamps: Lamp[] = [
  ...pendants.map(([x, z, beam, cord, r]): Lamp => ({ p: [x, beam - cord - 0.34, z], power: r * 13, tint: SOFT })),
  // wall lanterns
  ...[-4.95, -1.65, 1.65, 4.95].map((x): Lamp => ({ p: [x, 2.15, 5.5], power: 1.5 })),
  ...[-1.65, 1.65].map((x): Lamp => ({ p: [x, 2.15, -5.5], power: 1.5 })),
  // desk, reception, reading and shelf lamps
  { p: [5.7, 1.38, -5.4], power: 1.5 }, { p: [6.98, 1.38, -5.4], power: 1.5 },
  { p: [-4.3, 1.4, 2.1], power: 1.8 }, { p: [6.85, 1.8, 0.68], power: 3.4, tint: SOFT },
  { p: [-7.7, 2.45, 0.2], power: 2.6, tint: SOFT }, { p: [-7.7, 2.45, -1.8], power: 2.6, tint: SOFT }, { p: [-7.7, 2.45, -3.8], power: 2.6, tint: SOFT },
  { p: [7.7, 2.7, -3.1], power: 2.6, tint: SOFT }, { p: [7.7, 2.7, -0.8], power: 2.6, tint: SOFT },
  { p: [-4.9, 2.7, 3.9], power: 3, tint: SOFT }, { p: [7.4, 2.4, 4.7], power: 2.2 },
  // the lane: door lanterns, street lamps, and light spilling from the windows
  { p: [-1.12, 2.05, 6.8], power: 4 }, { p: [1.12, 2.05, 6.8], power: 4 },
  { p: [-6.3, 3.0, 9.2], power: 21 }, { p: [7.6, 3.0, 9.2], power: 21 },
  ...[-6.6, -3.3, 3.3, 6.6].map((x): Lamp => ({ p: [x, 1.7, 6.9], power: 2.2, tint: SOFT })),
];
const firePlace: [number, number, number] = [7.72, 0.55, 2.95];

const STEP = 0.25;
const min = new THREE.Vector3(-12, 0, -7), dims = [97, 27, 85] as const;
const outside = (z: number) => z > room.z1 + 0.13;

function bake() {
  const [nx, ny, nz] = dims, n = nx * ny * nz;
  const light = new Uint16Array(n * 4), dir = new Uint8Array(n * 4);
  const half = THREE.DataUtils.toHalfFloat;
  let i = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let q = 0; q < nx; q++, i += 4) {
    const x = min.x + q * STEP, y = min.y + j * STEP, z = min.z + k * STEP, out = outside(z);
    let r = 0, g = 0, b = 0, dx = 0, dy = 0, dz = 0, sum = 1e-5;
    for (const l of lamps) {
      if (outside(l.p[2]) !== out) continue;
      const lx = l.p[0] - x, ly = l.p[1] - y, lz = l.p[2] - z, d2 = lx * lx + ly * ly + lz * lz;
      if (d2 > 110) continue;
      const e = l.power / (d2 + 0.16), inv = e / Math.sqrt(d2 + 0.01), c = l.tint ?? WARM;
      r += e * c[0]; g += e * c[1]; b += e * c[2]; sum += e;
      dx += lx * inv; dy += ly * inv; dz += lz * inv;
    }
    let fire = 0;
    if (!out) {
      const fx = firePlace[0] - x, fy = firePlace[1] - y, fz = firePlace[2] - z, d2 = fx * fx + fy * fy + fz * fz;
      fire = 4.6 / (d2 + 0.2);
      const w = fire * 0.6, inv = w / Math.sqrt(d2 + 0.01);
      dx += fx * inv; dy += fy * inv; dz += fz * inv; sum += w;
    }
    light[i] = half(r); light[i + 1] = half(g); light[i + 2] = half(b); light[i + 3] = half(fire);
    dir[i] = 127.5 + (dx / sum) * 127.5; dir[i + 1] = 127.5 + (dy / sum) * 127.5; dir[i + 2] = 127.5 + (dz / sum) * 127.5; dir[i + 3] = 255;
  }
  const tex = (data: Uint16Array | Uint8Array, type: THREE.TextureDataType) => {
    const t = new THREE.Data3DTexture(data as Uint8Array<ArrayBuffer>, nx, ny, nz);
    t.format = THREE.RGBAFormat; t.type = type;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  };
  return { light: tex(light, THREE.HalfFloatType), dir: tex(dir, THREE.UnsignedByteType) };
}

let volume: ReturnType<typeof bake> | null = null;

/** Teach a standard material to read the lamp volume. Keeps any shader edits it already had. */
export function litByLamps<T extends THREE.MeshStandardMaterial>(m: T): T {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before?.call(m, s, r);
    volume ??= bake();
    s.uniforms.uLampLight = { value: volume.light };
    s.uniforms.uLampDir = { value: volume.dir };
    s.uniforms.uLampOn = air.uLampGlow;
    s.uniforms.uFlame = air.uFlame;
    s.vertexShader = 'varying vec3 vLampPos;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvLampPos = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = 'uniform highp sampler3D uLampLight, uLampDir; uniform float uLampOn, uFlame; varying vec3 vLampPos;\n' + s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        vec3 wn = inverseTransformDirection(normal, viewMatrix);
        vec3 at = (vLampPos + wn * .14 - vec3(${min.toArray().map((v) => v.toFixed(1)).join(',')})) / ${STEP};
        vec3 uvw = (at + .5) / vec3(${dims.map((d) => d.toFixed(1)).join(',')});
        vec4 L = texture(uLampLight, uvw);
        vec3 D = texture(uLampDir, uvw).xyz * 2. - 1.;
        float along = length(D); vec3 dn = D / max(along, .001);
        vec3 light = L.rgb * uLampOn + vec3(1., .33, .09) * L.a * uFlame;
        float facing = dot(wn, dn);
        float shape = mix(.42, max(0., (facing + .22) / 1.22), along);
        reflectedLight.directDiffuse += light * shape * BRDF_Lambert(material.diffuseColor);
        vec3 h = dn + inverseTransformDirection(normalize(vViewPosition), viewMatrix); h /= max(length(h), .001);
        float a2 = pow(max(material.roughness, .12), 4.), nh = max(dot(wn, h), 0.), q = nh * nh * (a2 - 1.) + 1.;
        reflectedLight.directSpecular += light * mix(vec3(.04), diffuseColor.rgb, metalnessFactor) * min(a2 / (12.6 * q * q), 6.) * along * max(facing, 0.);
      }`);
  };
  m.customProgramCacheKey = () => `lamps${before?.toString().length ?? 0}`;
  return m;
}
