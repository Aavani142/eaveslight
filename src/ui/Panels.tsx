import { useEffect, useRef, useState, type ReactNode } from 'react';
import { books } from '../config/books';
import { atmospheres, timeOrder } from '../config/timeOfDay';
import { cafeAudio } from '../audio/engine';
import { useCafe, type Channel } from '../state/useCafe';

function Sheet({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const close = useCafe((s) => s.openPanel);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className={`sheet ${className}`} aria-label={label}
      onCancel={(e) => { e.preventDefault(); close(null); }}
      onClick={(e) => { if (e.target === ref.current) close(null); }}>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
const Close = ({ children }: { children: ReactNode }) => {
  const close = useCafe((s) => s.openPanel);
  return <button className="plain close" onClick={() => close(null)}>{children}</button>;
};

function Reception() {
  const { time, setTime, raining, setRaining } = useCafe();
  return (
    <Sheet label="Reception" className="enamel">
      <h2>Good to see you. What light would you like?</h2>
      <fieldset className="times">
        <legend className="visually-hidden">Time of day</legend>
        {timeOrder.map((t) => (
          <label key={t} className="time" data-time={t}>
            <input type="radio" name="time" checked={time === t} onChange={() => setTime(t)} />
            <i aria-hidden="true" /><b>{atmospheres[t].label}</b><span>{atmospheres[t].note}</span>
          </label>
        ))}
      </fieldset>
      <label className="switch">
        <input type="checkbox" checked={raining} onChange={(e) => setRaining(e.target.checked)} />
        <span className="switch-track" aria-hidden="true" /><span>Keep it raining</span>
      </label>
      <Close>Thank you</Close>
    </Sheet>
  );
}

function Books() {
  const [i, setI] = useState(0);
  const b = books[i];
  return (
    <Sheet label="Bookshelf" className="book">
      <div className="book-list">
        <h2>On the shelf</h2>
        <ul>{books.map((x, k) => (
          <li key={x.title}><button className="plain" aria-current={k === i} onClick={() => { setI(k); cafeAudio.page(); }}><i style={{ background: x.spine }} aria-hidden="true" />{x.title}</button></li>
        ))}</ul>
        <Close>Put it back</Close>
      </div>
      <article className="book-page" key={i}>
        <h3>{b.title}</h3><p className="book-kind">{b.kind}</p>
        {b.text.map((p) => <p key={p}>{p}</p>)}
      </article>
    </Sheet>
  );
}

const channels: [Channel, string][] = [['master', 'Everything'], ['room', 'Room'], ['rain', 'Rain'], ['music', 'Record player']];

function Sound() {
  const { soundOn, setSound, volume, setVolume } = useCafe();
  return (
    <Sheet label="Sound" className="enamel narrow">
      <h2>Sound</h2>
      <label className="switch">
        <input type="checkbox" checked={soundOn} onChange={(e) => setSound(e.target.checked)} />
        <span className="switch-track" aria-hidden="true" /><span>{soundOn ? 'Sound is on' : 'Sound is off'}</span>
      </label>
      <div className="sliders">
        {channels.map(([c, name]) => (
          <label key={c}><span>{name}</span><input type="range" min={0} max={1} step={0.01} value={volume[c]} disabled={!soundOn} onChange={(e) => setVolume(c, Number(e.target.value))} /></label>
        ))}
      </div>
      <p className="hint">Music plays from the record player beside the sofa.</p>
      <Close>Done</Close>
    </Sheet>
  );
}

function Help() {
  const touch = useCafe((s) => s.touch);
  const rows = touch
    ? [['Walk', 'Left pad'], ['Look around', 'Drag anywhere else'], ['Zoom', 'Pinch'], ['Use something', 'Tap its button when you are close']]
    : [['Walk', 'W A S D or arrow keys'], ['Walk faster', 'Hold Shift'], ['Look around', 'Drag'], ['Zoom', 'Scroll'], ['Use something, or stand up', 'E'], ['Look out from a window seat', 'F'], ['Mute or unmute', 'M']];
  return (
    <Sheet label="Help" className="enamel narrow">
      <h2>Finding your way</h2>
      <dl>{rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
      <p className="hint">Small lights mark things you can use: every chair, the bell at reception, the bookcase, the stove, the record player and the cat.</p>
      <Close>Got it</Close>
    </Sheet>
  );
}

export function Panels() {
  const panel = useCafe((s) => s.panel);
  if (panel === 'reception') return <Reception />;
  if (panel === 'books') return <Books />;
  if (panel === 'sound') return <Sound />;
  if (panel === 'help') return <Help />;
  return null;
}
