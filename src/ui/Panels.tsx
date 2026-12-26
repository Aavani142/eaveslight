import { useEffect, useRef, useState, type ReactNode } from 'react';
import { books } from '../config/books';
import { atmospheres, timeOrder } from '../config/timeOfDay';
import { cafeAudio } from '../audio/engine';
import { useCafe, type Channel } from '../state/useCafe';
import { useGames } from '../state/useGames';
import { menu, type Dish } from '../config/menu';
import { staff, type StaffId } from '../config/people';
import { greet, reply, topics, type Moment } from '../config/talk';
import { callServer, placeOrder } from '../systems/service';
import { waiterOf, workers } from '../systems/staff';
import { load, save } from '../state/saved';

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

// what you had your eye on, kept while staff walk over
let pencilled: string[] = [];

function Menu() {
  const { service, seatId, openPanel } = useCafe();
  const who = staff[seatId ? waiterOf(seatId) : 'server'].label;
  const [picks, setPicks] = useState(pencilled);
  const toggle = (d: Dish) => {
    const rest = picks.filter((p) => menu.find((m) => m.id === p)!.kind !== d.kind);
    pencilled = picks.includes(d.id) ? picks.filter((p) => p !== d.id) : d.kind === 'drink' ? [d.id, ...rest] : [...rest, d.id];
    setPicks(pencilled);
  };
  const order = () => { placeOrder(picks); pencilled = []; openPanel(null); };
  const section = (kind: Dish['kind'], title: string) => (
    <fieldset>
      <legend>{title}</legend>
      {menu.filter((d) => d.kind === kind).map((d) => (
        <label key={d.id} className="dish">
          <input type="checkbox" checked={picks.includes(d.id)} onChange={() => toggle(d)} />
          <b>{d.name}</b><span>{d.note}</span>
        </label>
      ))}
    </fieldset>
  );
  return (
    <Sheet label="Menu" className="card">
      <h2>What we have today</h2>
      <div className="card-sides">{section('drink', 'To drink')}{section('food', 'To eat')}</div>
      <div className="card-foot">
        <p>{service === 'asking' ? 'Choose a drink, something to eat, or one of each. It is all on the house.' : !seatId ? `Take any seat. ${staff.barista.label} looks after the bar and ${staff.server.label} the tables.` : service === 'free' ? `Mark what you fancy, then call ${who} over to order.` : service === 'coming' ? `${who} is on the way over.` : 'Your order is in hand. You can order again once it arrives.'}</p>
        {service === 'asking' ? <button className="door-button" disabled={!picks.length} onClick={order}>Order this</button>
          : seatId && service === 'free' && <button className="door-button" onClick={() => callServer()}>Call {who} over</button>}
        <Close>Close the menu</Close>
      </div>
    </Sheet>
  );
}

interface Note { id: number; text: string }
const titleOf = (n: Note) => n.text.trim().split('\n')[0].slice(0, 40) || 'Empty page';

function Notes() {
  const [notes, setNotes] = useState<Note[]>(() => { const n = load<Note[]>('notes', []); return n.length ? n : [{ id: 1, text: '' }]; });
  const [open, setOpen] = useState(notes[0].id);
  const [kept, setKept] = useState(true);
  const page = notes.find((n) => n.id === open) ?? notes[0];
  const update = (next: Note[]) => { setNotes(next); setKept(save('notes', next)); };
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { area.current?.focus(); }, [open]);
  const add = () => { const id = Math.max(0, ...notes.map((n) => n.id)) + 1; update([{ id, text: '' }, ...notes]); setOpen(id); };
  const tear = () => {
    if (page.text.trim() && !window.confirm(`Tear out “${titleOf(page)}”? This cannot be undone.`)) return;
    const rest = notes.filter((n) => n.id !== page.id), next = rest.length ? rest : [{ id: page.id + 1, text: '' }];
    update(next); setOpen(next[0].id);
  };
  return (
    <Sheet label="Notebook" className="book notebook">
      <div className="book-list">
        <h2>Notebook</h2>
        <button className="plain new-page" onClick={add}>Start a new page</button>
        <ul>{notes.map((n) => <li key={n.id}><button className="plain" aria-current={n.id === page.id} onClick={() => setOpen(n.id)}><i aria-hidden="true" />{titleOf(n)}</button></li>)}</ul>
        <Close>Close the notebook</Close>
      </div>
      <div className="note-page">
        <textarea ref={area} aria-label="Your notes" value={page.text} placeholder="Write anything. The first line becomes the title." onChange={(e) => update(notes.map((n) => (n.id === page.id ? { ...n, text: e.target.value } : n)))} />
        <p className="note-foot"><span role="status">{kept ? 'Kept in this browser as you type.' : 'This browser is blocking storage, so notes will be lost when you leave.'}</span><button className="plain" onClick={tear}>Tear out this page</button></p>
      </div>
    </Sheet>
  );
}

function Games() {
  const setActivity = useCafe((s) => s.setActivity), { best } = useGames();
  return (
    <Sheet label="Games" className="enamel narrow">
      <h2>From the games shelf</h2>
      <div className="games">
        <button onClick={() => setActivity('draughts')}><b>Draughts</b><span>You against the house, on your own table.</span></button>
        <button onClick={() => setActivity('pairs')}><b>Pairs</b><span>Sixteen cards, eight pictures.{best ? ` Your best is ${best} turns.` : ''}</span></button>
      </div>
      <Close>Leave them be</Close>
    </Sheet>
  );
}

interface Said { id: number; who: string; text: string }
// what has been said to each of them since you came in
const chats: Record<StaffId, { said: Said[]; asked: string[] }> = { server: { said: [], asked: [] }, barista: { said: [], asked: [] } };
let said = 0;
useCafe.subscribe((s, before) => { if (s.phase === 'outside' && before.phase !== 'outside') for (const c of Object.values(chats)) { c.said = []; c.asked = []; } });

function Talk() {
  const { seatId, service, time, raining, musicOn, touch, openPanel } = useCafe();
  const [id] = useState(() => useCafe.getState().talkingTo ?? 'server');
  const chat = chats[id], name = staff[id].label;
  const [, redraw] = useState(0), [text, setText] = useState('');
  const log = useRef<HTMLOListElement>(null), box = useRef<HTMLInputElement>(null);
  const moment = (): Moment => ({ time, raining, music: musicOn, name: load('name', ''), seated: !!seatId });
  const add = (who: string, line: string) => { chat.said = [...chat.said, { id: ++said, who, text: line }].slice(-40); if (who === name) workers[id].spoke = performance.now(); redraw(said); };
  useEffect(() => { if (!chat.said.length) add(name, greet(id, moment())); if (!touch) box.current?.focus(); }, []); // eslint-disable-line
  useEffect(() => { log.current?.scrollTo({ top: 1e6 }); });

  const ask = (line: string) => {
    if (!line.trim()) return;
    add('You', line.trim()); setText('');
    const r = reply(id, line.trim(), moment());
    if (r.name) save('name', r.name);
    if (r.topic) chat.asked.push(r.topic);
    if (r.menu) { if (seatId) { openPanel('menu'); return; } add(name, `Take a seat and I will see that you get a menu.`); return; }
    if (r.order) {
      if (!seatId) add(name, 'Of course. Sit down first, so there is somewhere to put it.');
      else if (service === 'asking') { add(name, 'Of course.'); placeOrder(r.order); openPanel(null); }
      else if (service === 'free') { add(name, 'Of course.'); callServer(r.order); }
      else add(name, 'Let us get your first order to you, then I will take another.');
      return;
    }
    add(name, r.text);
  };
  const left = topics.filter((t) => t.ask && !chat.asked.includes(t.id));
  return (
    <Sheet label={`Talking to ${name}`} className="talk">
      <ol ref={log} className="talk-log" role="log" aria-label="Conversation" tabIndex={-1}>
        {chat.said.map((s) => <li key={s.id} className={s.who === 'You' ? 'is-you' : ''}><b>{s.who}</b> {s.text}</li>)}
      </ol>
      <form className="talk-say" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <input ref={box} type="text" value={text} maxLength={160} autoComplete="off" aria-label={`Say something to ${name}`} placeholder={`Say something to ${name}`} onChange={(e) => setText(e.target.value)} />
        <button className="prompt is-key" disabled={!text.trim()}>Say it</button>
      </form>
      <div className="talk-asks">
        {seatId && <button className="prompt" onClick={() => openPanel('menu')}>See the menu</button>}
        {left.slice(0, 3).map((t) => <button key={t.id} className="prompt" onClick={() => ask(t.ask!)}>{t.ask}</button>)}
        <Close>That is all</Close>
      </div>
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
    ? [['Walk', 'Left pad'], ['Look around', 'Drag anywhere else'], ['See yourself, or use your eyes', 'Button at the top'], ['Use something', 'Tap its button when you are close']]
    : [['Walk', 'W A S D or arrow keys'], ['Walk faster', 'Hold Shift'], ['Look around', 'Click the room and move the mouse, or drag'], ['See yourself in the room', 'V, then scroll to zoom'], ['Use something, or stand up', 'E'], ['When seated: menu, notebook, games', 'Q, N, G'], ['Sip or bite', '1 and 2'], ['Talk to staff when they are near', 'T'], ['Look out from a window seat', 'F'], ['Mute or unmute', 'M']];
  return (
    <Sheet label="Help" className="enamel narrow">
      <h2>Finding your way</h2>
      <dl>{rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
      <p className="hint">Small lights mark things you can use: every chair, the bell at reception, the bookcase, the stove, the record player and the cat. {staff.barista.label} serves the bar and {staff.server.label} serves the tables. Talk to either when you are close.</p>
      <Close>Got it</Close>
    </Sheet>
  );
}

export function Panels() {
  const panel = useCafe((s) => s.panel);
  if (panel === 'reception') return <Reception />;
  if (panel === 'books') return <Books />;
  if (panel === 'menu') return <Menu />;
  if (panel === 'notes') return <Notes />;
  if (panel === 'games') return <Games />;
  if (panel === 'talk') return <Talk />;
  if (panel === 'sound') return <Sound />;
  if (panel === 'help') return <Help />;
  return null;
}
