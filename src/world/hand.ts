import * as THREE from 'three';
/** What the visitor's right hand is holding, and where their head is. Written and read once a frame. */
export const hand = { at: new THREE.Vector3(), weight: 0, head: new THREE.Vector3() };
