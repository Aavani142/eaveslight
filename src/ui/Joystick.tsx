import { useRef, useState, type PointerEvent } from 'react';
import { input } from '../systems/input';

const R = 46;

/** Walk with the left thumb. The pad rests in the corner and follows the thumb. */
export function Joystick() {
  const id = useRef<number | null>(null), origin = useRef({ x: 0, y: 0 });
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const set = (e: PointerEvent) => {
    let x = e.clientX - origin.current.x, y = e.clientY - origin.current.y;
    const m = Math.hypot(x, y); if (m > R) { x = (x / m) * R; y = (y / m) * R; }
    setKnob({ x, y });
    const dead = Math.hypot(x, y) < 6;
    input.stick.x = dead ? 0 : x / R; input.stick.y = dead ? 0 : -y / R;
  };
  const end = (e: PointerEvent) => { if (e.pointerId !== id.current) return; id.current = null; input.stick.x = input.stick.y = 0; setKnob({ x: 0, y: 0 }); };
  return (
    <div className="stick" role="application" aria-label="Walk"
      onPointerDown={(e) => {
        if (id.current !== null) return;
        id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId);
        const b = e.currentTarget.getBoundingClientRect(); origin.current = { x: b.left + b.width / 2, y: b.top + b.height / 2 }; set(e);
      }}
      onPointerMove={(e) => { if (e.pointerId === id.current) set(e); }} onPointerUp={end} onPointerCancel={end}>
      <span style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
