/** high adds ambient occlusion; low also trims shadow detail for phones. */
export type Quality = 'high' | 'balanced' | 'low';

export const tiers = {
  high: { ao: true, shadowMap: 1024, minDpr: 0.85, maxDpr: 1.5 },
  balanced: { ao: false, shadowMap: 1024, minDpr: 0.7, maxDpr: 1.5 },
  low: { ao: false, shadowMap: 512, minDpr: 0.55, maxDpr: 1.25 },
} as const;

/** A quality named in the address is kept as is; otherwise it adapts to the machine. */
export const qualityLocked = () => new URLSearchParams(location.search).has('quality');

/** `?quality=high|balanced|low` overrides the guess. */
export function initialQuality(): Quality {
  const forced = new URLSearchParams(location.search).get('quality');
  if (forced && forced in tiers) return forced as Quality;
  const small = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
  return small || (navigator.hardwareConcurrency ?? 8) <= 4 ? 'low' : 'high';
}
