/** Small things kept on this device between visits. Storage can be blocked, so every call is allowed to fail. */
const KEY = 'eaveslight.';
export function load<T>(name: string, fallback: T): T {
  try { const v = localStorage.getItem(KEY + name); return v === null ? fallback : (JSON.parse(v) as T); } catch { return fallback; }
}
/** Returns false if it could not be kept. */
export function save(name: string, value: unknown): boolean {
  try { localStorage.setItem(KEY + name, JSON.stringify(value)); return true; } catch { return false; }
}
