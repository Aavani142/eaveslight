/** Keyboard and touch both write here; the player and camera only ever read this. */
export const input = {
  keys: new Set<string>(),
  stick: { x: 0, y: 0 },
  look: { dx: 0, dy: 0 },
  zoom: 0,
  lastLook: 0,
};

const moveKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

export function moveIntent() {
  const k = input.keys, on = (...c: string[]) => (c.some((q) => k.has(q)) ? 1 : 0);
  let x = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + input.stick.x;
  let y = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') + input.stick.y;
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  return { x, y, brisk: on('ShiftLeft', 'ShiftRight') === 1 };
}

export function clearInput() {
  input.keys.clear();
  input.stick.x = input.stick.y = 0;
}

export function listenToKeyboard(onKey: (code: string, e: KeyboardEvent) => void) {
  const down = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t?.tagName === 'TEXTAREA' || (t instanceof HTMLInputElement && !['checkbox', 'radio', 'range'].includes(t.type))) return; // writing is only writing
    if (t?.tagName === 'INPUT' && moveKeys.has(e.code)) return; // sliders keep their arrow keys
    if (moveKeys.has(e.code)) { input.keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); }
    if (!e.repeat) onKey(e.code, e);
  };
  const up = (e: KeyboardEvent) => input.keys.delete(e.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', clearInput);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', clearInput);
  };
}

/** Called with a click or tap on the room; answers true if it landed on somebody. */
export const tap: { on: ((x: number, y: number) => boolean) | null } = { on: null };
/** Set by the camera: whether a click may capture the mouse, which only makes sense in first person. */
export const mouseLook = { allowed: false };
export const releaseMouse = () => { if (document.pointerLockElement) document.exitPointerLock(); };

/** Drag to look, or click to look with the mouse alone in first person. Wheel or pinch to zoom. */
export function listenToPointer(el: HTMLElement) {
  const active = new Map<number, { x: number; y: number }>();
  let pinch = 0, moved = 0;
  const spread = () => { const [a, b] = [...active.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const down = (e: PointerEvent) => {
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    if (document.pointerLockElement) return;
    try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    if (active.size === 2) pinch = spread();
  };
  const move = (e: PointerEvent) => {
    if (document.pointerLockElement === el) { input.look.dx += e.movementX * 0.55; input.look.dy += e.movementY * 0.55; input.lastLook = performance.now(); return; }
    const p = active.get(e.pointerId);
    if (!p) return;
    moved += Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y);
    if (active.size === 1) {
      const k = e.pointerType === 'touch' ? 1.5 : 1;
      input.look.dx += (e.clientX - p.x) * k; input.look.dy += (e.clientY - p.y) * k;
      input.lastLook = performance.now();
    }
    p.x = e.clientX; p.y = e.clientY;
    if (active.size === 2) { const s = spread(); input.zoom += (pinch - s) * 0.012; pinch = s; }
  };
  const up = (e: PointerEvent) => {
    active.delete(e.pointerId);
    if (e.type === 'pointerup' && e.button === 0 && moved < 5) { const l = !!document.pointerLockElement; if (tap.on?.(l ? innerWidth / 2 : e.clientX, l ? innerHeight / 2 : e.clientY)) return; }
    if (e.type === 'pointerup' && e.pointerType === 'mouse' && e.button === 0 && moved < 5 && mouseLook.allowed && !document.pointerLockElement) void Promise.resolve(el.requestPointerLock()).catch(() => undefined);
  };
  const wheel = (e: WheelEvent) => { e.preventDefault(); input.zoom += Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100) * 0.45; };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', wheel, { passive: false });
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.removeEventListener('wheel', wheel);
  };
}
