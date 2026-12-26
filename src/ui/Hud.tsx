import { useEffect, useState } from 'react';
import { interactionById } from '../systems/interactions';
import { promptAnchor } from '../systems/view';
import { seatById } from '../world/simulation';
import { useCafe } from '../state/useCafe';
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

export function Hud() {
  const { near, seatId, gazing, touch, panel, musicOn, soundOn, interact, standUp, toggleGaze, openPanel, leave } = useCafe();
  const it = near ? interactionById.get(near) : null;
  const label = it?.kind === 'record' && musicOn ? 'Lift the needle' : it?.label;
  const atWindow = seatId ? seatById.get(seatId)?.zone === 'window' : false;
  const notice = useNotice();
  return (
    <div className="hud" inert={!!panel}>
      <nav className="hud-menu" aria-label="Café menu">
        <button onClick={() => openPanel('sound')}>{soundOn ? 'Sound' : 'Sound off'}</button>
        <button onClick={() => openPanel('help')}>Help</button>
        <button onClick={leave}>Step outside</button>
      </nav>

      <div className="prompt-anchor" ref={(el) => { promptAnchor.el = el; }}>
        {it && !seatId && !panel && !touch && <button className="prompt" onClick={interact}><kbd>E</kbd>{label}</button>}
      </div>

      <div className="hud-foot">
        <p className="notice" role="status">{notice}</p>
        {seatId && (
          <div className="seat-actions">
            {atWindow && <button className="prompt" onClick={toggleGaze}>{!touch && <kbd>F</kbd>}{gazing ? 'Look back inside' : 'Look out at the rain'}</button>}
            <button className="prompt" onClick={standUp}>{!touch && <kbd>E</kbd>}Stand up</button>
          </div>
        )}
        {touch && it && !seatId && !panel && <button className="prompt prompt-touch" onClick={interact}>{label}</button>}
      </div>
      {touch && !panel && <Joystick />}
    </div>
  );
}
