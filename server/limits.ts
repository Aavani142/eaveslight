/** Token buckets: `burst` at once, then one more every `every` milliseconds. */
export function limiter(burst: number, every: number) {
  const seen = new Map<string | number, { left: number; at: number }>();
  const sweep = setInterval(() => { const now = Date.now(); for (const [k, b] of seen) if (now - b.at > burst * every) seen.delete(k); }, 60_000);
  sweep.unref();
  const level = (key: string | number) => { const now = Date.now(), b = seen.get(key) ?? { left: burst, at: now }; b.left = Math.min(burst, b.left + (now - b.at) / every); b.at = now; seen.set(key, b); return b; };
  return {
    take: (key: string | number) => { const b = level(key); if (b.left < 1) return false; b.left--; return true; },
    empty: (key: string | number) => level(key).left < 1,
    stop: () => clearInterval(sweep),
  };
}
