import { useMemo } from 'react';
import { Effect } from 'postprocessing';
import { Uniform } from 'three';

const shader = /* glsl */ `
uniform float contrast, saturation, vignette;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = pow(clamp(inputColor.rgb, 0., 1.), vec3(1. / 2.2));
  c = mix(c, c * c * (3. - 2. * c), contrast);
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = clamp(mix(vec3(l), c, saturation), 0., 1.);
  c += vec3(.012, .007, .0) * (1. - l);
  vec2 q = uv - .5;
  c *= 1. - vignette * smoothstep(.18, .78, dot(q, q) * 1.9);
  outputColor = vec4(pow(c, vec3(2.2)), inputColor.a);
}`;

class GradeEffect extends Effect {
  constructor(contrast: number, saturation: number, vignette: number) {
    super('Grade', shader, { uniforms: new Map([['contrast', new Uniform(contrast)], ['saturation', new Uniform(saturation)], ['vignette', new Uniform(vignette)]]) });
  }
}

/** Final colour grade: gentle S-curve, a little richness, darker corners. */
export function Grade({ contrast = 0.5, saturation = 1.12, vignette = 0.42 }) {
  const effect = useMemo(() => new GradeEffect(contrast, saturation, vignette), [contrast, saturation, vignette]);
  return <primitive object={effect} />;
}
