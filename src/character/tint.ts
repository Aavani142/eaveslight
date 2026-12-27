import * as THREE from 'three';
import { litByLamps } from '../world/lampVolume';

export interface Dye { colour: THREE.Color; on: number; /** the average colour of that area as painted */ was: THREE.Color }
export const dye = (): Dye => ({ colour: new THREE.Color(), on: 0, was: new THREE.Color(1, 1, 1) });

/** Three areas of a texture can each take a new colour. The painted detail stays: only its average is replaced. */
export function dyed(m: THREE.MeshStandardMaterial, mask: THREE.Texture | null, dyes: [Dye, Dye, Dye]) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uMask = { value: mask }; s.uniforms.uMasked = { value: mask ? 1 : 0 }; s.uniforms.uHead = { value: mask && m.name === 'head' ? 1 : 0 };
    s.uniforms.uDye = { value: dyes.map((d) => d.colour) }; s.uniforms.uWas = { value: dyes.map((d) => d.was) };
    s.uniforms.uOn = { get value() { return new THREE.Vector3(dyes[0].on, dyes[1].on, dyes[2].on); } };
    s.fragmentShader = `uniform sampler2D uMask; uniform float uMasked, uHead; uniform vec3 uDye[3], uWas[3], uOn;
      vec3 redye(vec3 src, vec3 was, vec3 to, float keep) {
        const vec3 W = vec3(.3, .55, .15);
        vec3 own = src / max(was, vec3(.003)); float light = dot(src, W) / max(dot(was, W), .003);
        vec3 d = mix(vec3(light), own, keep);
        return to * min(pow(max(d, vec3(0.)), vec3(.88)), vec3(2.6));
      }
      ` + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 k = (uMasked > .5 ? texture2D(uMask, vMapUv).rgb : vec3(0., 1., 0.)) * uOn, src = diffuseColor.rgb;
        // along the hairline some forehead is painted into the hair; it is far brighter, so treat it as skin
        const vec3 L = vec3(.3, .55, .15); float hairL = dot(uWas[1], L), skinL = dot(uWas[0], L);
        float brow = uHead * k.g * step(hairL * 3., skinL) * smoothstep(.12, .4, (dot(src, L) - hairL) / max(skinL - hairL, .001));
        k.r += brow; k.g -= brow;
        vec3 c = src;
        c = mix(c, redye(src, uWas[0], uDye[0], .55), k.r);
        c = mix(c, redye(src, uWas[1], uDye[1], .12), k.g);
        c = mix(c, redye(src, uWas[2], uDye[2], .12), k.b);
        diffuseColor.rgb = c;
      }`);
  };
  m.userData.mask = mask;
  return litByLamps(m);
}
