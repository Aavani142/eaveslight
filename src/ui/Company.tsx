import { useEffect, useRef, useState, type FormEvent } from 'react';
import { gestureNames, gestures } from '../character/gestures';
import { LIMITS, presences, reasons, type Card, type Line, type Presence, type Reason } from '../net/protocol';
import { answerAsk, askToTalk, api, block, endTalk, lookAt, makeGesture, notify, openChat, readLetters, sayAloud, sayNearby, setPresence, useNet, writeLetter, type Tab } from '../net/useNet';
import { useCafe } from '../state/useCafe';
import { tags } from './tags';

export const Dot = ({ is }: { is: Presence | 'gone' }) => <i className={`dot is-${is}`} role="img" aria-label={is === 'gone' ? 'Reconnecting' : presences[is]} />;
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const names = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

/** A name above every head, with what they last said. */
export function Tags() {
  const people = useNet((s) => s.people), talk = useNet((s) => s.talk);
  return (
    <div className="tags">
      {Object.values(people).map((p) => (
        <div key={p.id} className="tag" ref={(el) => { if (el) tags.set(p.id, el); else tags.delete(p.id); }}>
          <p className="bubble" aria-hidden="true" />
          <button className={talk?.members.some((m) => m.id === p.id) ? 'is-with-you' : ''} onClick={() => useNet.setState({ card: p.id })}><Dot is={p.here ? p.presence : 'gone'} />{p.name}</button>
          {p.status && <span>{p.status}</span>}
        </div>
      ))}
    </div>
  );
}

const emoji = ['🙂', '😄', '😂', '🥰', '😮', '🥲', '👋', '👍', '🙏', '❤️', '🎉', '☕', '🍰', '🌧️', '🎵', '📚'];

function Compose({ label, send }: { label: string; send: (t: string) => Promise<{ ok: boolean; error?: string }> }) {
  const [text, setText] = useState(''), [error, setError] = useState(''), [faces, setFaces] = useState(false), [busy, setBusy] = useState(false);
  const box = useRef<HTMLInputElement>(null), touch = useCafe((s) => s.touch), left = LIMITS.message - [...text].length;
  useEffect(() => { if (!touch) box.current?.focus(); }, [touch]);
  const go = async (e: FormEvent) => {
    e.preventDefault(); if (!text.trim() || busy) return;
    setBusy(true); const a = await send(text); setBusy(false);
    if (a.ok) { setText(''); setError(''); setFaces(false); } else setError(a.error ?? '');
    box.current?.focus();
  };
  return (
    <form className="compose" onSubmit={go}>
      {error && <p className="error" role="alert">{error}</p>}
      {faces && <div className="faces">{emoji.map((f) => <button type="button" key={f} onClick={() => { setText(text + f); box.current?.focus(); }}>{f}</button>)}</div>}
      <div>
        <input ref={box} type="text" value={text} autoComplete="off" aria-label={label} placeholder={label} onChange={(e) => { setText([...e.target.value].slice(0, LIMITS.message).join('')); setError(''); }} />
        <button type="button" className="face" aria-label="Add an emoji" aria-expanded={faces} onClick={() => setFaces(!faces)}>🙂</button>
        <button className="prompt is-key" disabled={!text.trim() || busy}>Send</button>
      </div>
      {left < 60 && <p className="hint">{left} characters left</p>}
    </form>
  );
}
function Log({ lines, empty }: { lines: Line[]; empty: string }) {
  const ref = useRef<HTMLOListElement>(null), me = useNet((s) => s.me?.id), pinned = useRef(true);
  useEffect(() => { const el = ref.current; if (el && pinned.current) el.scrollTop = el.scrollHeight; });
  return (
    <ol ref={ref} className="log" role="log" onScroll={(e) => { const el = e.currentTarget; pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}>
      {!lines.length && <li className="hint">{empty}</li>}
      {lines.map((l) => <li key={l.id} className={l.from === me ? 'is-you' : ''}><b>{l.from === me ? 'You' : l.name}</b> {l.text}<time dateTime={new Date(l.at).toISOString()}>{clock(l.at)}</time></li>)}
    </ol>
  );
}
function Letters() {
  const { threads, reading, letters, me } = useNet(), t = threads?.find((q) => q.with.id === reading);
  if (reading === null) return (
    <ul className="threads">
      {threads === null && <li className="hint">Fetching your letters.</li>}
      {threads?.length === 0 && <li className="hint">Nothing yet. Once you have talked with someone here, you can write to each other privately.</li>}
      {threads?.map((q) => <li key={q.with.id}><button className="plain" onClick={() => void readLetters(q.with.id)}><b>{q.with.name}</b>{q.unread > 0 && <em>{q.unread} new</em>}<span>{q.last || 'No letters yet.'}</span></button></li>)}
    </ul>
  );
  const lines = (letters ?? []).map((l): Line => ({ id: l.id, at: l.at, text: l.text, from: l.mine ? me!.id : reading, name: t?.with.name ?? '' }));
  return (
    <>
      <p className="chat-who">{t?.with.name}<button className="plain" onClick={() => void readLetters(null)}>All letters</button></p>
      <Log lines={lines} empty={letters ? 'Write the first one.' : 'Opening.'} />
      {t && !t.open ? <p className="hint">You can no longer write to each other.</p> : <Compose key={reading} label={`Write to ${t?.with.name ?? ''}`} send={(x) => writeLetter(reading, x)} />}
    </>
  );
}

/** Talking to the room, to people beside you, and in private. It stays in a corner. */
export function Chat() {
  const { chat, lines, heard, talk, threads, unread, me, room } = useNet(), touch = useCafe((s) => s.touch);
  const mail = threads?.reduce((n, t) => n + t.unread, 0) ?? 0, total = unread.room + unread.near + mail;
  const [recent, setRecent] = useState<Line[]>([]), last = lines[lines.length - 1];
  useEffect(() => { if (!last || Date.now() - last.at > 9000) return; setRecent((r) => [...r.filter((l) => l.id !== last.id), last].slice(-3)); const t = setTimeout(() => setRecent((r) => r.filter((l) => l.id !== last.id)), 9000); return () => clearTimeout(t); }, [last]);
  useEffect(() => { if (!room) return; const t = document.title.replace(/^\(\d+\) /, ''); document.title = total ? `(${total}) ${t}` : t; return () => { document.title = t; }; }, [total, room]);
  if (!chat) return (
    <div className="chat-strip">
      {recent.map((l) => <p key={l.id}><b>{l.from === me?.id ? 'You' : l.name}</b> {l.text}</p>)}
      <button className="prompt" onClick={() => openChat(talk ? 'near' : unread.room || !mail ? 'room' : 'letters')}>{!touch && <kbd>C</kbd>}Chat{total > 0 && <em className="count" aria-label={`${total} unread`}>{total}</em>}</button>
    </div>
  );
  const tab = (id: Tab, label: string, n: number) => <button role="tab" aria-selected={chat === id} onClick={() => openChat(id)}>{label}{n > 0 && chat !== id && <em className="count" aria-label={`${n} unread`}>{n}</em>}</button>;
  return (
    <section className="chat" aria-label="Chat" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); openChat(null); } }}>
      <header><div role="tablist">{tab('room', 'Room', unread.room)}{tab('near', 'Nearby', unread.near)}{tab('letters', 'Letters', mail)}</div><button className="plain" onClick={() => openChat(null)}>Close</button></header>
      {chat === 'room' && <><Log lines={lines} empty="Nobody has said anything yet. Everyone in this room will see what you write." /><Compose key="room" label="Say something to the room" send={sayAloud} /></>}
      {chat === 'near' && (talk
        ? <><p className="chat-who"><span>You, {names(talk.members.filter((m) => m.id !== me?.id).map((m) => m.name))}</span><button className="plain" onClick={endTalk}>Leave</button></p><Log lines={heard} empty="Only the people named above can hear this. It is not kept." /><Compose key="near" label="Say something" send={sayNearby} /></>
        : <p className="hint chat-empty">Walk up to somebody and ask to talk. Only the two of you will hear it, and it ends when either of you walks away.</p>)}
      {chat === 'letters' && <Letters />}
    </section>
  );
}

/** Somebody would like to talk. */
export function Asks() {
  const asks = useNet((s) => s.asks), touch = useCafe((s) => s.touch), a = asks[0];
  if (!a) return null;
  return (
    <div className="ask" role="alertdialog" aria-label={`${a.name} would like to talk`}>
      <p>{a.name} would like to talk with you.</p>
      <button className="prompt is-key" onClick={() => void answerAsk(a.from, true)}>{!touch && <kbd>Y</kbd>}Talk</button>
      <button className="prompt" onClick={() => void answerAsk(a.from, false)}>{!touch && <kbd>X</kbd>}Not now</button>
    </div>
  );
}

/** What someone has chosen to show about themselves. */
export function ProfileCard() {
  const id = useNet((s) => s.card), who = useNet((s) => (id === null ? undefined : s.people[id])), near = useNet((s) => s.close === id), talk = useNet((s) => s.talk);
  const [card, setCard] = useState<Card | null>(null), [error, setError] = useState(''), [report, setReport] = useState(false), [reason, setReason] = useState<Reason | ''>(''), [detail, setDetail] = useState('');
  const load = () => { if (id !== null) void lookAt(id).then((a) => { if (useNet.getState().card !== id) return; if (a.ok) setCard(a.card); else setError(a.error); }); };
  useEffect(() => { setCard(null); setError(''); setReport(false); setReason(''); setDetail(''); load(); }, [id]); // eslint-disable-line
  if (id === null) return null;
  const close = () => useNet.setState({ card: null }), withYou = talk?.members.some((m) => m.id === id);
  const act = (p: Promise<unknown>, done: string) => p.then(() => { notify(done); load(); }, (e: Error) => setError(e.message));
  const name = card?.name ?? who?.name ?? '', presence = who?.presence ?? card?.presence ?? 'available';
  return (
    <aside className="visitor-card" aria-label={`About ${name}`}>
      <h2>{name}</h2>
      <p className="handle">@{card?.username ?? who?.username}</p>
      <p className="presence"><Dot is={presence} />{presences[presence]}{(who?.status ?? card?.status) && <span>{who?.status ?? card?.status}</span>}</p>
      {!card && !error && <p className="hint">One moment.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {card && !report && <>
        {card.bio && <p className="bio">{card.bio}</p>}
        {card.interests.length > 0 && <ul className="interests">{card.interests.map((i) => <li key={i}>{i}</li>)}</ul>}
        <div className="card-do">
          {card.blocked ? <button className="prompt" onClick={() => void act(block(id, false), `${name} can reach you again.`)}>Unblock</button> : <>
            {withYou ? <button className="prompt is-key" onClick={() => { openChat('near'); close(); }}>Carry on talking</button>
              : <button className="prompt is-key" disabled={!near || presence === 'dnd' || !card.takesRequests} onClick={() => { void askToTalk(id); close(); }}>Ask to talk</button>}
            {card.known && <button className="prompt" onClick={() => { openChat('letters'); void readLetters(id); close(); }}>Write a letter</button>}
          </>}
        </div>
        {!card.blocked && !withYou && (presence === 'dnd' || !card.takesRequests ? <p className="hint">They would rather be left in peace just now.</p> : !near && <p className="hint">Go closer if you would like to talk.</p>)}
        <div className="card-quiet">
          {!card.blocked && <button className="plain" onClick={() => void act(block(id, true), `${name} is blocked. They cannot ask to talk, write to you, or see what you say.`)}>Block</button>}
          <button className="plain" onClick={() => setReport(true)}>Report</button>
          <button className="plain" onClick={close}>Close</button>
        </div>
      </>}
      {card && report && (
        <form onSubmit={(e) => { e.preventDefault(); if (reason) void api('POST', '/reports', { id, reason, detail }).then(() => { notify('Thank you. Your report has been kept for whoever runs this café.'); setReport(false); }, (x: Error) => setError(x.message)); }}>
          <fieldset><legend>What is wrong?</legend>{Object.entries(reasons).map(([k, l]) => <label key={k}><input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k as Reason)} />{l}</label>)}</fieldset>
          <label className="field">Anything to add<textarea rows={2} maxLength={LIMITS.report} value={detail} onChange={(e) => setDetail(e.target.value)} /></label>
          <div className="card-do"><button className="prompt is-key" disabled={!reason}>Send report</button><button type="button" className="prompt" onClick={() => setReport(false)}>Go back</button></div>
        </form>
      )}
    </aside>
  );
}

/** Waving, nodding, and whether you want company. */
export function Manners() {
  const { gestures: open, me } = useNet(), touch = useCafe((s) => s.touch);
  return (
    <div className="manners">
      {open && <div className="manners-list">
        {gestures.map((g) => <button key={g} className="prompt" onClick={() => makeGesture(g)}>{gestureNames[g]}</button>)}
        <fieldset><legend className="visually-hidden">Your presence</legend>{(Object.keys(presences) as Presence[]).map((p) => <label key={p}><input type="radio" name="presence" checked={me?.presence === p} onChange={() => void setPresence(p)} /><Dot is={p} />{presences[p]}</label>)}</fieldset>
      </div>}
      <button className="prompt" aria-expanded={open} onClick={() => useNet.setState({ gestures: !open })}>{!touch && <kbd>B</kbd>}{me && <Dot is={me.presence} />}Gestures</button>
    </div>
  );
}
