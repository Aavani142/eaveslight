import { useEffect, useState } from 'react';
import { brand } from '../config/brand';
import { comeIn, logOut, useNet, whoAmI } from '../net/useNet';
import { useCafe } from '../state/useCafe';
import { Fanlight } from './Fanlight';

export function Welcome() {
  const { phase, enter, touch, setSound, soundOn, openPanel, panel } = useCafe();
  const { me, alone, inside, invited, status, problem } = useNet();
  const [wantSound, setWantSound] = useState(soundOn);
  useEffect(() => { void whoAmI(); }, []);
  const loading = phase === 'loading' || me === undefined;
  const door = (go: () => void) => () => { setSound(wantSound); go(); };
  const account = (accountTab: 'new' | 'login') => { useCafe.setState({ accountTab }); openPanel('account'); };
  return (
    <main className={`welcome ${phase === 'entering' || panel === 'look' ? 'is-leaving' : ''}`} aria-hidden={phase === 'entering'}>
      <div className="welcome-words">
        <h1>{brand.name}</h1>
        <p className="welcome-line">{brand.line}</p>
        {loading ? (
          <p className="welcome-wait" role="status"><Fanlight busy />Lighting the lamps</p>
        ) : (
          <>
            {!alone && <p className="welcome-company">{invited ? `You have been invited to room ${invited}. ` : ''}{me ? `Welcome back, ${me.name}. ` : ''}{inside > 0 ? `${inside === 1 ? 'One person is' : `${inside} people are`} in the front room.` : 'Nobody is in the front room yet.'}</p>}
            <div className="welcome-actions">
              {me || alone
                ? <button className="door-button" autoFocus disabled={status === 'joining'} onClick={door(alone ? enter : () => void comeIn())}>{status === 'joining' ? 'Opening the door' : 'Enter the café'}</button>
                : <><button className="door-button" onClick={() => account('new')}>Create an account</button><button className="prompt" onClick={() => account('login')}>Log in</button></>}
              <label className="switch">
                <input type="checkbox" checked={wantSound} onChange={(e) => setWantSound(e.target.checked)} />
                <span className="switch-track" aria-hidden="true" />
                <span>Play rain and room sound</span>
              </label>
            </div>
            {problem && <p className="error" role="alert">{problem}</p>}
            <p className="welcome-more">
              {me && <><button className="plain link" onClick={() => openPanel('look')}>Change your look</button><button className="plain link" onClick={() => openPanel('you')}>Profile and account</button><button className="plain link" onClick={() => openPanel('rooms')}>Rooms</button><button className="plain link" onClick={() => void logOut()}>Log out</button></>}
              {!me && !alone && <button className="plain link" onClick={door(enter)}>Look around alone first</button>}
              {alone && <button className="plain link" onClick={() => openPanel('look')}>Change your look</button>}
            </p>
            <p className="welcome-keys">
              {touch
                ? 'Left thumb walks, right thumb looks.'
                : <><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows to walk. Move the mouse to look, <kbd>E</kbd> to use things.</>}
            </p>
          </>
        )}
      </div>
    </main>
  );
}
