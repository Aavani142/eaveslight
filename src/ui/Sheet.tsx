import { useEffect, useRef, type ReactNode } from 'react';
import { useCafe } from '../state/useCafe';

/** Something picked up and held in front of the room. */
export function Sheet({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const close = useCafe((s) => s.openPanel);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className={`sheet ${className}`} aria-label={label}
      onCancel={(e) => { e.preventDefault(); close(null); }}
      onMouseDown={(e) => { if (e.target === ref.current) close(null); }}>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
export const Close = ({ children }: { children: ReactNode }) => {
  const close = useCafe((s) => s.openPanel);
  return <button type="button" className="plain close" onClick={() => close(null)}>{children}</button>;
};
