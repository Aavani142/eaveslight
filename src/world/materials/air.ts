import * as THREE from 'three';

/** Shared by every animated shader; advanced once per frame. */
export const clock = { value: 0 };

/** Uniforms shared between shaders and blended by the lighting system. */
export const air = {
  uTime: clock,
  uRain: { value: 1 },
  uSkyTop: { value: new THREE.Color('#28405a') },
  uSkyLow: { value: new THREE.Color('#c08a6a') },
  uFog: { value: new THREE.Color('#56687a') },
  uFogDensity: { value: 0.02 },
  uFire: { value: 1 },
  uLamps: { value: 1 },
  /** lamp and stove brightness including flicker, read by the baked light volume */
  uLampGlow: { value: 1 },
  uFlame: { value: 1 },
};
