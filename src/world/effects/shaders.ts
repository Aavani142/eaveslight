import * as THREE from 'three';
import { air } from '../materials/air';

export { air };

const noise = /* glsl */ `
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+7.1; a*=.5; } return s; }
`;

export const skyMaterial = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: air,
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `uniform vec3 uSkyTop, uSkyLow, uFog; uniform float uTime; varying vec3 vD; ${noise}
  void main(){
    vec3 d = normalize(vD); float h = clamp(d.y, 0., 1.);
    vec3 c = mix(uSkyLow, uSkyTop, smoothstep(0., .42, h));
    vec2 q = d.xz / (h + .22);
    float n = fbm(q * 1.5 + uTime * .006);
    c = mix(c, mix(uSkyTop * .72, uSkyLow, n * .8), smoothstep(.38, .78, n) * .65);
    c = mix(uFog, c, smoothstep(-.02, .16, d.y));
    gl_FragColor = vec4(c, 1.);
  }`,
});

/** Falling streaks. Instances are recycled inside a box by the vertex shader. */
export const rainMaterial = (box: THREE.Vector3, len: number, speed: number, alpha: number) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { ...air, uBox: { value: box }, uLen: { value: len }, uSpeed: { value: speed }, uAlpha: { value: alpha } },
  vertexShader: `attribute vec4 seed; uniform float uTime, uLen, uSpeed; uniform vec3 uBox; varying float vA; varying float vY;
  void main(){
    float sp = uSpeed * (.8 + .4 * seed.w);
    vec3 p = vec3((seed.x-.5)*uBox.x, mod(seed.y*uBox.y - uTime*sp, uBox.y), (seed.z-.5)*uBox.z);
    vec3 fall = normalize(vec3(.05, -1., .02));
    vec4 wp = modelMatrix * vec4(p, 1.);
    vec3 side = normalize(cross(fall, cameraPosition - wp.xyz));
    float dist = distance(cameraPosition, wp.xyz);
    wp.xyz += side * position.x * (.0035 + dist * .0006) + fall * position.y * uLen;
    vA = (.35 + .65*seed.w) * smoothstep(1.2, 4.5, dist); vY = position.y;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`,
  fragmentShader: `uniform vec3 uSkyLow, uSkyTop; uniform float uRain, uAlpha; varying float vA, vY;
  void main(){ float a = vA * uRain * uAlpha * smoothstep(0., .5, vY) * smoothstep(1., .7, vY);
    gl_FragColor = vec4(mix(uSkyTop, uSkyLow, .55) * 1.25 + .22, a); }`,
});

/** Rings where drops land on the lane, the quay and the canal. */
export const splashMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: air,
  vertexShader: `attribute vec4 seed; uniform float uTime; varying vec2 vP; varying float vT;
  void main(){ float t = uTime * (1.1 + seed.w) + seed.z * 9.; float cyc = floor(t); vT = fract(t);
    vec2 j = fract(sin(vec2(cyc * 12.98 + seed.x * 78.2, cyc * 39.4 + seed.y * 11.1)) * 43758.5);
    vP = position.xy * 2.;
    vec4 wp = modelMatrix * vec4(j.x - .5, 0., j.y - .5, 1.);
    wp.xz += position.xy * (.03 + vT * .15);
    gl_Position = projectionMatrix * viewMatrix * wp; }`,
  fragmentShader: `uniform vec3 uSkyLow; uniform float uRain; varying vec2 vP; varying float vT;
  void main(){ float r = length(vP); float ring = smoothstep(.55, .8, r) * smoothstep(1., .85, r);
    gl_FragColor = vec4(uSkyLow + .25, ring * (1. - vT) * .5 * uRain); }`,
});

/**
 * Window glass: beads that gather and fade, plus drops that run and leave trails.
 * Each drop shows the sky upside down, as a real one does.
 */
export const glassMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: air,
  vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uTime, uRain, uLamps; uniform vec3 uSkyTop, uSkyLow; varying vec2 vUv; varying vec3 vW; ${noise}
  vec3 beads(vec2 uv, float scale, float seed){
    vec2 g = uv * scale, id = floor(g), f = fract(g) - .5;
    float r = hash(id + seed); vec2 o = (vec2(hash(id + seed + 3.1), hash(id + seed + 7.7)) - .5) * .55;
    float life = fract(uTime * (.02 + r * .05) + r * 7.);
    float rad = (.07 + .2 * hash(id + seed + 5.)) * smoothstep(0., .15, life) * smoothstep(1., .7, life) * step(.58, r);
    vec2 d = f - o; float q = length(d * vec2(1., .86));
    return vec3(d / max(rad, .001), smoothstep(rad, rad * .72, q));
  }
  vec3 runs(vec2 uv, float seed){
    vec2 s = vec2(7., 1.1); vec2 g = uv * s; float col = floor(g.x); float r = hash(vec2(col, seed));
    float y = g.y + uTime * (.05 + r * .1) + r * 9.; float cell = floor(y); float k = hash(vec2(col, cell + seed));
    float fy = fract(y); float fall = .25 + .1 * sin(uTime * .8 + k * 20.);
    float wob = sin(uv.y * 16. + k * 9.) * .07 + (k - .5) * .4;
    vec2 d = vec2((fract(g.x) - .5 - wob) / s.x, (fy - fall) / s.y);
    float on = step(.45, k);
    float drop = smoothstep(.0125, .008, length(d * vec2(1., .72)));
    float trail = smoothstep(.005, .002, abs(d.x)) * step(0., d.y) * smoothstep(.55, .0, d.y) * .5;
    return vec3(d / .0125, max(drop, trail) * on);
  }
  void main(){
    vec3 a = beads(vUv, 27., 1.), b = beads(vUv + 3.7, 48., 9.), c = runs(vUv, 4.);
    vec3 m = a; if (b.z * .8 > m.z) m = b; if (c.z > m.z) m = c;
    float wet = m.z * uRain;
    vec3 v = normalize(cameraPosition - vW);
    float fres = pow(1. - abs(v.z), 3.);
    vec3 drop = mix(uSkyLow * .85, uSkyTop * .3, smoothstep(-.8, .5, m.y));
    float spark = smoothstep(.42, .1, length(m.xy - vec2(-.32, .38)));
    drop += vec3(1., .78, .5) * spark * (.2 + .4 * uLamps);
    float mist = smoothstep(.55, 0., vUv.y) * fbm(vUv * 5.) * .34 * uRain;
    vec3 base = mix(uSkyLow, uSkyTop, .5) + .06;
    float ba = .05 + fres * .22 + mist;
    gl_FragColor = vec4(mix(base, drop, wet), mix(ba, .6, wet));
  }`,
});

export const waterMaterial = () => new THREE.ShaderMaterial({
  transparent: true, uniforms: air,
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uTime, uRain; uniform vec3 uSkyTop, uSkyLow, uFog; varying vec3 vW; ${noise}
  void main(){
    vec2 p = vW.xz; float n = vnoise(vec2(p.x * 1.3 + uTime * .22, p.y * 5. - uTime * .35)) + .5 * vnoise(vec2(p.x * 3.1 - uTime * .3, p.y * 11. + uTime * .5));
    float glint = smoothstep(.86, 1.22, n);
    vec3 v = normalize(cameraPosition - vW); float f = pow(1. - max(v.y, 0.), 3.);
    vec3 c = mix(uSkyTop * .28, mix(uSkyTop, uSkyLow, .4), f * .55) + uSkyLow * glint * .3;
    gl_FragColor = vec4(c, .4 + n * .2 - glint * .1);
  }`,
});

/** Soft rising vapour on camera-facing quads. */
export const steamMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: air,
  vertexShader: `attribute vec4 seed; varying vec2 vUv; varying float vS;
  void main(){ vUv = uv; vS = seed.w; vec4 o = modelMatrix * vec4(seed.xyz, 1.);
    vec3 to = cameraPosition - o.xyz; vec3 r = normalize(vec3(to.z, 0., -to.x));
    o.xyz += r * position.x * .15 + vec3(0.,1.,0.) * (position.y + .5) * .36;
    gl_Position = projectionMatrix * viewMatrix * o; }`,
  fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vS; ${noise}
  void main(){ vec2 u = vUv; float t = uTime * .32 + vS * 17.;
    float drift = (vnoise(vec2(u.y * 2.6 - t * 1.5, vS * 9.)) - .5) * .75 * u.y;
    float x = (u.x - .5 - drift) * 2.;
    float w = mix(.2, .75, u.y);
    float body = exp(-x*x/(w*w) * 2.6);
    float wisp = smoothstep(.3, .78, fbm(vec2(u.x * 3.4 - drift * 3., u.y * 2.8 - t * 1.7) + vS * 5.));
    float a = body * wisp * smoothstep(0., .1, u.y) * smoothstep(1., .3, u.y);
    gl_FragColor = vec4(vec3(1., .94, .85) * .8, a * .3); }`,
});

export const fireMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: air,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `uniform float uTime, uFire; varying vec2 vUv; ${noise}
  void main(){ vec2 u = vUv; float n = fbm(vec2(u.x * 5., u.y * 3.2 - uTime * 1.9));
    float edge = 1. - pow(abs(u.x - .5) * 2., 2.2);
    float h = (n * .95 + .22) * edge * (.62 + .38 * uFire);
    float f = smoothstep(0., .34, h - u.y * .72);
    vec3 c = mix(vec3(1.4,.22,.03), vec3(2.6,1.35,.38), smoothstep(.1, .55, h - u.y * .8));
    gl_FragColor = vec4(c * f * (.8 + uFire * .35), f); }`,
});

export const dustMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: air,
  vertexShader: `attribute vec4 seed; uniform float uTime; varying float vA;
  void main(){ vec3 p = position; float t = uTime * .12 + seed.w * 30.;
    p += vec3(sin(t + seed.x * 6.), sin(t * .7 + seed.y * 6.) * .6, cos(t * .8 + seed.z * 6.)) * .5;
    vec4 mv = modelViewMatrix * vec4(p,1.); vA = .35 + .65 * abs(sin(t * 2.3 + seed.w * 9.));
    gl_PointSize = clamp((1.2 + seed.w * 1.6) * 9. / -mv.z, 1., 5.); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying float vA; uniform float uLamps; void main(){ float d = length(gl_PointCoord - .5);
    gl_FragColor = vec4(vec3(1.,.78,.5), smoothstep(.5,.1,d) * vA * .22 * (.5 + .5 * uLamps)); }`,
});
