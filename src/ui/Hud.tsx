import { useEffect, useState } from 'react';
import { dishById } from '../config/menu';
import { staff } from '../config/people';
import { legalMoves } from '../games/draughts';
import { done } from '../games/pairs';
import { interactionById } from '../systems/interactions';
import { callServer, dismissServer } from '../systems/service';
import { waiterOf } from '../systems/staff';
import { promptAnchor } from '../systems/view';
import { seatById } from '../world/simulation';
import { useCafe } from '../state/useCafe';
import { useGames } from '../state/useGames';
import { atSeat, useTable } from '../state/useTable';
import { Joystick } from './Joystick';

function useNotice() {
  const { bellAt, logAt, catAt, musicOn, soundOn } = useCafe();
  const [text, setText] = useState('');
  useEffect(() => { if (logAt > 0) setText('The log catches and the stove brightens.'); }, [logAt]);
  useEffect(() => { if (catAt > 0) setText('She stretches, purrs, and goes back to sleep.'); }, [catAt]);
  useEffect(() => { if (musicOn) setText(soundOn ? 'Side A: a slow piano waltz.' : 'The record is turning. Turn sound on to hear it.'); else setText(''); }, [musicOn]); // eslint-disable-line
  useEffect(() => { if (!text) return; const t = setTimeout(() => setText(''), 4200); return () => clearTimeout(t); }, [text, bellAt, logAt, catAt]);
  return text;
}

/** The last thing staff said, for a few seconds. */
function Speech() {
  const said = useCafe((s) => s.said);
  const [on, setOn] = useState(false);
  useEffect(() => { if (!said) { setOn(false); return; } setOn(true); const t = setTimeout(() => setOn(false), 5200); return () => clearTimeout(t); }, [said]);
  return <p className="speech" role="status">{on && said && <><b>{said.who}</b> {said.text}</>}</p>;
}

const progress = (waiter: string) => ({ free: '', coming: `${waiter} is on the way over.`, asking: '', making: `${staff.barista.label} is making your order.`, bringing: `${waiter} is bringing your order.` });

function GameBar() {
  const { activity, setActivity, touch } = useCafe();
  const g = useGames();
  let line: string;
  if (activity === 'draughts') {
    const must = g.turn === 'you' && !g.winner && legalMoves(g.board, 'you')[0]?.takes.length;
    line = g.winner === 'you' ? 'You win. The house takes it well.' : g.winner ? 'The house wins this one.' : g.turn === 'house' ? 'The house is thinking.' : must ? 'Your move. You have a capture, so you must take it.' : 'Your move. You are playing the pale pieces.';
  } else line = done(g.deal) ? `All found in ${g.deal.turns} turns${g.best === g.deal.turns ? ', your best yet' : `. Your best is ${g.best}`}.` : g.deal.turns ? `${g.deal.found.filter(Boolean).length / 2} of 8 pairs, ${g.deal.turns} ${g.deal.turns === 1 ? 'turn' : 'turns'}` : 'Turn over two cards at a time and find the pairs.';
  return (
    <>
      <p className="notice game-line" role="status">{line}</p>
      <div className="seat-actions">
        <button className="prompt" onClick={() => g.restart(activity!)}>Start again</button>
        <button className="prompt" onClick={() => setActivity(null)}>{!touch && <kbd>Esc</kbd>}Put it away</button>
      </div>
    </>
  );
}

function SeatBar() {
  const { seatId, gazing, touch, service, close, waiter, openPanel, talk, standUp, toggleGaze } = useCafe();
  const { items, taste } = useTable();
  const mine = atSeat(items, seatId).filter((i) => i.left > 0);
  const key = (k: string) => !touch && <kbd>{k}</kbd>;
  return (
    <div className="seat-actions">
      {!gazing && <>
        {mine.map((i, n) => { const d = dishById.get(i.dish)!; return <button key={i.key} className="prompt" onClick={() => taste(i.key)}>{key(String(n + 1))}{d.kind === 'drink' ? 'Take a sip' : 'Have a bite'}</button>; })}
        {service === 'asking' ? <>
          <button className="prompt is-key" onClick={() => openPanel('menu')}>{key('Q')}Order from {staff[waiter].label}</button>
          <button className="prompt" onClick={dismissServer}>Not just now</button>
        </> : <button className="prompt" onClick={() => openPanel('menu')}>{key('Q')}Menu</button>}
        {service === 'free' && <button className="prompt" onClick={() => callServer()}>Call {staff[waiterOf(seatId!)].label} over</button>}
        {close && <button className="prompt" onClick={talk}>{key('T')}Talk to {staff[close].label}</button>}
        <button className="prompt" onClick={() => openPanel('notes')}>{key('N')}Notebook</button>
        <button className="prompt" onClick={() => openPanel('games')}>{key('G')}Games</button>
      </>}
      {seatById.get(seatId!)?.zone === 'window' && <button className="prompt" onClick={toggleGaze}>{key('F')}{gazing ? 'Look back inside' : 'Look out at the rain'}</button>}
      <button className="prompt" onClick={standUp}>{key('E')}Stand up</button>
    </div>
  );
}

function useMouseHint() {
  const { firstPerson, touch, seatId } = useCafe();
  const [locked, setLocked] = useState(false), [tried, setTried] = useState(false);
  useEffect(() => { const f = () => { const on = !!document.pointerLockElement; setLocked(on); if (on) setTried(true); }; document.addEventListener('pointerlockchange', f); return () => document.removeEventListener('pointerlockchange', f); }, []);
  if (!firstPerson || touch) return '';
  if (locked) return seatId ? 'Press Esc to use the mouse on the buttons.' : '';
  return tried || seatId ? '' : 'Click the room to look around with the mouse. Esc lets go.';
}

export function Hud() {
  const { near, close, waiter, talk, seatId, touch, panel, activity, service, firstPerson, musicOn, soundOn, interact, openPanel, toggleView, leave } = useCafe();
  const it = near ? interactionById.get(near) : null;
  const label = it?.kind === 'record' && musicOn ? 'Lift the needle' : it?.label;
  const notice = useNotice(), hint = useMouseHint();
  return (
    <div className="hud" inert={!!panel}>
      <nav className="hud-menu" aria-label="Café controls">
        <button onClick={toggleView} aria-label={firstPerson ? 'See yourself in the room' : 'See through your own eyes'}>{firstPerson ? 'See yourself' : 'Use your eyes'}{!touch && <kbd>V</kbd>}</button>
        <button onClick={() => openPanel('menu')}>Menu</button>
        <button onClick={() => openPanel('sound')}>{soundOn ? 'Sound' : 'Sound off'}</button>
        <button onClick={() => openPanel('help')}>Help</button>
        <button onClick={leave}>Step outside</button>
      </nav>

      <div className="prompt-anchor" ref={(el) => { promptAnchor.el = el; }}>
        {it && !seatId && !panel && !touch && <button className="prompt" onClick={interact}><kbd>E</kbd>{label}</button>}
      </div>

      <div className={`hud-foot ${seatId ? 'is-seated' : ''}`}>
        <Speech />
        {activity ? <GameBar /> : <>
          <p className="notice" role="status">{notice || progress(staff[waiter].label)[service] || hint}</p>
          {seatId && <SeatBar />}
        </>}
        {close && !seatId && !activity && <button className="prompt prompt-talk" onClick={talk}>{!touch && <kbd>T</kbd>}Talk to {staff[close].label}</button>}
        {touch && it && !seatId && !panel && <button className="prompt prompt-touch" onClick={interact}>{label}</button>}
      </div>
      {touch && !panel && !activity && !seatId && <Joystick />}
    </div>
  );
}
