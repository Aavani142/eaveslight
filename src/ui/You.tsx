import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { bodies, changeBody, cloths, fits, glasses, hairs, hats, heads, necks, randomLook, skins, type Look, type Shade, type Style } from '../config/avatar';
import { HALL, LIMITS, passwordProblem, presences, roomCode, usernameProblem, type Presence, type RoomInfo } from '../net/protocol';
import { api, block, closeAccount, goTo, logIn, logOut, notify, refreshRooms, saveLook, saveMe, signUp, useNet } from '../net/useNet';
import { useCafe } from '../state/useCafe';
import { mirror } from '../systems/view';
import { Dot } from './Company';
import { Close, Sheet } from './Sheet';

const why = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');
/** Runs one thing at a time and keeps what went wrong. */
function useTry() {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setError(''); try { await f(); return true; } catch (e) { setError(why(e)); return false; } finally { setBusy(false); } };
  return { error, setError, busy, run };
}
const Field = ({ label, note, children }: { label: string; note?: string; children: ReactNode }) => <label className="field">{label}{children}{note && <span className="hint">{note}</span>}</label>;

export function Account() {
  const [joining, setJoining] = useState(useCafe.getState().accountTab !== 'login');
  const [username, setUsername] = useState(''), [name, setName] = useState(''), [password, setPassword] = useState('');
  const { error, setError, busy, run } = useTry();
  const go = async (e: FormEvent) => {
    e.preventDefault();
    const bad = joining && (usernameProblem(username.trim()) ?? passwordProblem(password)); if (bad) { setError(bad); return; }
    if (await run(() => (joining ? signUp(username.trim(), password, name.trim() || username.trim()) : logIn(username.trim(), password)))) useCafe.getState().openPanel(joining ? 'look' : null);
  };
  return (
    <Sheet label={joining ? 'Create an account' : 'Log in'} className="enamel narrow">
      <h2>{joining ? 'Your first visit' : 'Good to see you again'}</h2>
      <form className="form" onSubmit={go}>
        {joining && <Field label="What should people call you?"><input type="text" autoFocus required maxLength={LIMITS.name} value={name} autoComplete="nickname" onChange={(e) => setName(e.target.value)} /></Field>}
        <Field label="Username" note={joining ? 'Letters, numbers and underscores. Others can see it, and it cannot be changed later.' : undefined}><input type="text" autoFocus={!joining} required maxLength={20} value={username} autoComplete="username" autoCapitalize="none" spellCheck={false} onChange={(e) => setUsername(e.target.value)} /></Field>
        <Field label="Password" note={joining ? 'At least 8 characters. There is no way to recover it yet, so keep it somewhere safe.' : undefined}><input type="password" required maxLength={LIMITS.password} value={password} autoComplete={joining ? 'new-password' : 'current-password'} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="door-button" disabled={busy}>{busy ? 'One moment' : joining ? 'Create account' : 'Log in'}</button>
      </form>
      <button className="plain link" onClick={() => { setJoining(!joining); setError(''); }}>{joining ? 'I already have an account' : 'I am new here'}</button>
      <Close>Not now</Close>
    </Sheet>
  );
}

function Swatches({ label, list, value, set }: { label: string; list: Shade[]; value: number; set: (n: number) => void }) {
  return <fieldset className="swatches"><legend>{label}<span>{list[value].label}</span></legend>{list.map((s, i) => <label key={s.label} title={s.label}><input type="radio" name={label} aria-label={s.label} checked={i === value} onChange={() => set(i)} /><i style={s.hex ? { background: s.hex } : undefined} className={s.hex ? '' : 'as-made'} /></label>)}</fieldset>;
}
function Choices({ label, list, value, set }: { label: string; list: Style[]; value: string; set: (id: string) => void }) {
  return <fieldset className="choices"><legend>{label}</legend>{list.map((s) => <label key={s.id}><input type="radio" name={label} checked={s.id === value} onChange={() => set(s.id)} /><span>{s.label}</span></label>)}</fieldset>;
}
const parts = [['face', 'Face and hair'], ['clothes', 'Clothes'], ['extras', 'Extras']] as const;

/** The mirror: your avatar on one side, choices on the other. */
export function LookEditor() {
  const [before] = useState(() => useCafe.getState().look), look = useCafe((s) => s.look), setLook = useCafe((s) => s.setLook), openPanel = useCafe((s) => s.openPanel), me = useNet((s) => s.me);
  const [part, setPart] = useState<(typeof parts)[number][0]>('face');
  const { error, busy, run } = useTry();
  const kept = useRef(false);
  const put = (c: Partial<Look>) => setLook({ ...look, ...c });
  useEffect(() => { mirror.near = part !== 'clothes'; }, [part]);
  useEffect(() => { mirror.turn = 0; return () => { mirror.near = true; if (!kept.current) useCafe.getState().setLook(before); }; }, [before]);
  const save = async () => { if (!me || (await run(() => saveLook(useCafe.getState().look)))) { kept.current = true; openPanel(null); } };
  return (
    <Sheet label="How you look" className="mirror">
      <h2>How do you look today?</h2>
      <div className="mirror-tabs" role="tablist">{parts.map(([id, l]) => <button key={id} role="tab" aria-selected={part === id} onClick={() => setPart(id)}>{l}</button>)}</div>
      <div className="mirror-page">
        {part === 'face' && <>
          <Choices label="Build" list={bodies} value={look.body} set={(b) => setLook(changeBody(look, b as Look['body']))} />
          <Choices label="Hair and face" list={heads[look.body]} value={look.head} set={(head) => put({ head })} />
          <Swatches label="Hair colour" list={hairs} value={look.hair} set={(hair) => put({ hair })} />
          <Swatches label="Skin" list={skins} value={look.skin} set={(skin) => put({ skin })} />
        </>}
        {part === 'clothes' && <>
          <Choices label="Outfit" list={fits[look.body]} value={look.fit} set={(fit) => put({ fit })} />
          <Swatches label="Main colour" list={cloths} value={look.top} set={(top) => put({ top })} />
          {fits[look.body].find((f) => f.id === look.fit)?.bottom && <Swatches label="Below the waist" list={cloths} value={look.bottom} set={(bottom) => put({ bottom })} />}
        </>}
        {part === 'extras' && <>
          <Choices label="Glasses" list={glasses} value={look.glasses} set={(g) => put({ glasses: g })} />
          <Choices label="On your head" list={hats} value={look.hat} set={(hat) => put({ hat })} />
          <Choices label="Round your neck" list={necks} value={look.neck} set={(neck) => put({ neck })} />
        </>}
      </div>
      <div className="mirror-turn"><button className="prompt" onClick={() => { mirror.turn -= Math.PI / 4; }}>Turn left</button><button className="prompt" onClick={() => { mirror.turn += Math.PI / 4; }}>Turn right</button><button className="prompt" onClick={() => setLook(randomLook())}>Surprise me</button></div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="mirror-foot"><button className="door-button" disabled={busy} onClick={() => void save()}>Keep this look</button><Close>Leave it as it was</Close></div>
    </Sheet>
  );
}

function Blocked() {
  const [list, setList] = useState<{ id: number; name: string; username: string }[] | null>(null), { error, run } = useTry();
  const load = () => run(async () => setList((await api<{ blocks: NonNullable<typeof list> }>('GET', '/blocks')).blocks));
  useEffect(() => { void load(); }, []); // eslint-disable-line
  return <>{error && <p className="error">{error}</p>}{list?.length === 0 && <p className="hint">You have not blocked anyone.</p>}<ul className="plain-list">{list?.map((b) => <li key={b.id}>{b.name} <span className="hint">@{b.username}</span><button className="plain link" onClick={() => void run(async () => { await block(b.id, false); await load(); })}>Unblock</button></li>)}</ul></>;
}
function Password() {
  const [password, setPassword] = useState(''), [next, setNext] = useState(''), { error, setError, busy, run } = useTry();
  const go = async (e: FormEvent) => { e.preventDefault(); const bad = passwordProblem(next); if (bad) { setError(bad); return; } if (await run(() => api('POST', '/password', { password, next }))) { setPassword(''); setNext(''); notify('Password changed. Other devices have been logged out.'); setError('Password changed. Other devices have been logged out.'); } };
  return <form className="form" onSubmit={go}><Field label="Current password"><input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field><Field label="New password"><input type="password" required autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>{error && <p className="error" role="status">{error}</p>}<button className="prompt" disabled={busy}>Change password</button></form>;
}
function Goodbye() {
  const [password, setPassword] = useState(''), { error, busy, run } = useTry(), openPanel = useCafe((s) => s.openPanel);
  return <form className="form" onSubmit={(e) => { e.preventDefault(); void run(() => closeAccount(password)).then((ok) => ok && openPanel(null)); }}><p className="hint">This removes your profile, your look, your letters and everything you have said. It cannot be undone.</p><Field label="Your password"><input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>{error && <p className="error" role="alert">{error}</p>}<button className="prompt is-key" disabled={busy}>Close my account</button></form>;
}

/** Who you are to other people here. */
export function You() {
  const me = useNet((s) => s.me)!, openPanel = useCafe((s) => s.openPanel);
  const [f, setF] = useState({ name: me.name, status: me.status, bio: me.bio, interests: me.interests.join(', '), presence: me.presence, takesRequests: me.takesRequests });
  const { error, setError, busy, run } = useTry();
  const put = (c: Partial<typeof f>) => { setF({ ...f, ...c }); setError(''); };
  const save = (e: FormEvent) => {
    e.preventDefault();
    const interests = f.interests.split(',').map((s) => s.trim()).filter(Boolean);
    if (interests.length > LIMITS.interests) { setError(`Choose up to ${LIMITS.interests} interests.`); return; }
    void run(() => saveMe({ ...f, interests })).then((ok) => ok && openPanel(null));
  };
  return (
    <Sheet label="You" className="enamel">
      <h2>You, as others see you</h2>
      <form className="form" onSubmit={save}>
        <div className="pair"><Field label="Name"><input type="text" required maxLength={LIMITS.name} value={f.name} onChange={(e) => put({ name: e.target.value })} /></Field><Field label="Status"><input type="text" maxLength={LIMITS.status} value={f.status} placeholder="Reading, happy to chat" onChange={(e) => put({ status: e.target.value })} /></Field></div>
        <Field label="A little about you"><textarea rows={2} maxLength={LIMITS.bio} value={f.bio} onChange={(e) => put({ bio: e.target.value })} /></Field>
        <Field label="Interests" note="Up to six, with commas between them."><input type="text" value={f.interests} placeholder="maps, sourdough, old films" onChange={(e) => put({ interests: e.target.value })} /></Field>
        <fieldset className="row"><legend>Right now you are</legend>{(Object.keys(presences) as Presence[]).map((p) => <label key={p}><input type="radio" name="me-presence" checked={f.presence === p} onChange={() => put({ presence: p })} /><Dot is={p} />{presences[p]}</label>)}</fieldset>
        <label className="switch"><input type="checkbox" checked={f.takesRequests} onChange={(e) => put({ takesRequests: e.target.checked })} /><span className="switch-track" aria-hidden="true" /><span>People nearby can ask to talk</span></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-foot"><button className="door-button" disabled={busy}>Save</button><button type="button" className="prompt" onClick={() => openPanel('look')}>Change your look</button><Close>Close</Close></div>
      </form>
      <div className="folds">
        <details><summary>Blocked people</summary><Blocked /></details>
        <details><summary>Change password</summary><Password /></details>
        <details><summary>Close account</summary><Goodbye /></details>
      </div>
      <button className="plain link" onClick={() => { openPanel(null); void logOut(); }}>Log out @{me.username}</button>
    </Sheet>
  );
}

const linkTo = (code: string) => `${location.origin}${location.pathname}?room=${code}`;
function Invite({ room }: { room: RoomInfo }) {
  const [copied, setCopied] = useState(false), box = useRef<HTMLInputElement>(null);
  const copy = async () => { box.current?.select(); try { await navigator.clipboard.writeText(linkTo(room.code)); setCopied(true); } catch { setCopied(document.execCommand('copy')); } };
  return <div className="invite"><input ref={box} type="text" readOnly aria-label={`Invitation link to ${room.name}`} value={linkTo(room.code)} onFocus={(e) => e.target.select()} /><button className="prompt is-key" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy link'}</button></div>;
}
/** Which room you are in, and the ones you can open for yourself. */
export function Rooms() {
  const { room, rooms, problem, me } = useNet(), { error, busy, run } = useTry(), [name, setName] = useState(''), [code, setCode] = useState('');
  useEffect(() => { useNet.setState({ problem: '' }); void refreshRooms().catch(() => undefined); }, []);
  const visit = (c: string) => run(async () => { if (!(await goTo(c))) throw new Error(useNet.getState().problem || 'That room could not be entered.'); });
  const make = (e: FormEvent) => { e.preventDefault(); void run(async () => { await api('POST', '/rooms', { name }); setName(''); await refreshRooms(); }); };
  const enter = (e: FormEvent) => { e.preventDefault(); const c = roomCode(code.trim()); void (c ? visit(c) : run(async () => { throw new Error('Room codes look like K7QM4X.'); })); };
  return (
    <Sheet label="Rooms" className="enamel">
      <h2>{room ? `You are in ${room.name}` : 'Rooms'}</h2>
      {room && <><p>{room.count === 1 ? 'Only you, for now.' : `${room.count} of ${room.capacity} places taken.`} {room.kind === 'private' ? <>Code <b className="code">{room.code}</b></> : 'Anyone can walk in here.'}</p><Invite room={room} /></>}
      {(!room || room.kind === 'private') && <button className="prompt" disabled={busy} onClick={() => void visit(HALL)}>Go to the front room</button>}
      <section className="own-rooms">
        <h3>Your own rooms</h3>
        <p className="hint">The same café with only the people you invite. Up to twelve at once.</p>
        <ul className="plain-list">{rooms.map((r) => <li key={r.code}><b>{r.name}</b> <span className="hint">{r.code}{r.count ? `, ${r.count} inside` : ''}</span>{r.code !== room?.code && <><button className="plain link" disabled={busy} onClick={() => void visit(r.code)}>Go in</button><button className="plain link" disabled={busy} onClick={() => { if (window.confirm(`Close “${r.name}” for good? Its link will stop working.`)) void run(async () => { await api('DELETE', `/rooms/${r.code}`); await refreshRooms(); }); }}>Close it</button></>}</li>)}</ul>
        <form className="inline" onSubmit={make}><input type="text" required maxLength={LIMITS.roomName} aria-label="Name for a new room" placeholder={`${me?.name ?? 'Your'}’s corner`} value={name} onChange={(e) => setName(e.target.value)} /><button className="prompt" disabled={busy}>Open a room</button></form>
      </section>
      <form className="inline" onSubmit={enter}><input type="text" required maxLength={8} aria-label="Room code" placeholder="Code from a friend" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /><button className="prompt" disabled={busy}>Join them</button></form>
      {(error || problem) && <p className="error" role="alert">{error || problem}</p>}
      <Close>Done</Close>
    </Sheet>
  );
}
