import * as THREE from 'three';
import type { MatKey } from '../build/Batch';
import { air, clock } from './air';
import { litByLamps } from '../lampVolume';
import {
  brickSurface, canvasTexture, cobbleSurface, fabricSurface, plasterSurface, slateSurface, stoneSurface, woodSurface,
} from './textures';

export type MaterialLibrary = Record<MatKey, THREE.Material>;

const nrm = (n: number) => new THREE.Vector2(n, n);

function rugTexture() {
  return canvasTexture(1024, 700, (c, w, h) => {
    c.fillStyle = '#6d2c33'; c.fillRect(0, 0, w, h);
    const frame = (inset: number, lw: number, col: string) => {
      c.strokeStyle = col; c.lineWidth = lw;
      c.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    };
    frame(26, 20, '#c9a878'); frame(58, 14, '#3f472c'); frame(84, 6, '#d9c39c'); frame(150, 5, '#c08a4a');
    // a border and a field of little fanlights, the house motif
    const fan = (x: number, y: number, r: number, cols: string[]) => {
      for (let i = 0; i < 5; i++) {
        c.fillStyle = cols[i % cols.length];
        c.beginPath(); c.moveTo(x, y);
        c.arc(x, y, r, Math.PI + (i * Math.PI) / 5 + 0.04, Math.PI + ((i + 1) * Math.PI) / 5 - 0.04);
        c.fill();
      }
    };
    for (let x = 118; x < w - 100; x += 56) { fan(x, 130, 22, ['#c9a878', '#a85a3a']); fan(x, h - 98, 22, ['#c9a878', '#a85a3a']); }
    for (let j = 0; j < 5; j++) for (let i = 0; i < 9 - (j % 2); i++) {
      fan(200 + i * 78 + (j % 2) * 39, 246 + j * 70, 32, j % 2 ? ['#b86b43', '#d3b27c', '#7b4a36'] : ['#7d8450', '#d3b27c', '#565f36']);
    }
    for (let i = 0; i < 26000; i++) {
      c.fillStyle = Math.random() > 0.5 ? 'rgba(255,235,200,.05)' : 'rgba(20,5,5,.09)';
      c.fillRect(Math.random() * w, Math.random() * h, 3, 1);
    }
  });
}

/** The town is only ever seen from afar, so it gets sky light, lamp glow and mist instead of real lights. */
const townMaterial = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: air, vertexColors: true,
  vertexShader: `varying vec3 vC, vN, vW; void main(){ vC = color; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform vec3 uSkyTop, uSkyLow, uFog; uniform float uFogDensity, uLamps; varying vec3 vC, vN, vW;
  void main(){ vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
    vec3 sky = mix(uSkyLow * .62, uSkyTop * 1.1 + .03, n.y * .5 + .5) + uSkyLow * max(0., dot(n, normalize(vec3(-.5,.45,.75)))) * .35;
    float low = exp(-max(vW.y, 0.) * .42) * (.55 + .45 * sin(vW.x * .98 + 1.2));
    vec3 c = vC * (sky + vec3(1., .5, .2) * low * .55 * uLamps);
    float d = length(cameraPosition - vW) * uFogDensity; gl_FragColor = vec4(mix(uFog, c, exp(-d * d)), 1.); }`,
});

export function createMaterials(): MaterialLibrary {
  const wood = woodSurface(), plaster = plasterSurface(), brick = brickSurface(), stone = stoneSurface();
  const cobble = cobbleSurface(), slate = slateSurface(), fabric = fabricSurface();
  const std = (p: THREE.MeshStandardMaterialParameters) => litByLamps(new THREE.MeshStandardMaterial({ vertexColors: true, ...p }));

  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
  leaf.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float sway = uv.y;
       float ph = position.x * 1.7 + position.z * 2.3;
       transformed.x += sin(uTime * 0.9 + ph) * 0.022 * sway;
       transformed.z += cos(uTime * 0.7 + ph * 1.3) * 0.018 * sway;
       transformed.y += sin(uTime * 1.3 + ph * 2.0) * 0.010 * sway;`,
    );
  };
  litByLamps(leaf);

  const shade = std({ roughness: 0.9, side: THREE.DoubleSide, emissive: '#ff9d45', emissiveIntensity: 0.75 });
  const bulb = new THREE.MeshBasicMaterial({ color: '#ffd9a0' });
  const farGlow = new THREE.MeshBasicMaterial({ vertexColors: true });

  return {
    wood: std({ ...wood, roughness: 0.56, normalScale: nrm(0.5) }),
    plaster: std({ ...plaster, roughness: 0.95, normalScale: nrm(0.5) }),
    brick: std({ ...brick, roughness: 0.9 }),
    stone: std({ ...stone, roughness: 0.8 }),
    cobble: std({ ...cobble, roughness: 0.17, envMapIntensity: 4, normalScale: nrm(0.9) }),
    slate: std({ ...slate, roughness: 0.42 }),
    glaze: std({ roughness: 0.2, envMapIntensity: 1.4 }),
    fabric: std({ ...fabric, roughness: 1, normalScale: nrm(0.7) }),
    leather: std({ ...plaster, roughness: 0.48, normalScale: nrm(0.35) }),
    brass: std({ roughness: 0.3, metalness: 0.95, envMapIntensity: 1.5 }),
    iron: std({ roughness: 0.5, metalness: 0.6 }),
    ceramic: std({ roughness: 0.3 }),
    paper: std({ roughness: 0.92 }),
    leaf,
    shade,
    bulb,
    clearGlass: std({ roughness: 0.06, transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 2, side: THREE.DoubleSide }),
    stained: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.86, side: THREE.DoubleSide, depthWrite: false }),
    far: townMaterial(),
    farGlow,
    rug: std({ map: rugTexture(), roughness: 1 }),
  };
}
