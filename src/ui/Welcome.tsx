import { useState } from 'react';
import { brand } from '../config/brand';
import { visitors } from '../config/people';
import { useCafe } from '../state/useCafe';
import { Fanlight } from './Fanlight';

export function Welcome() {
  const { phase, enter, touch, setSound, soundOn, visitorId, setVisitor } = useCafe();
  const [wantSound, setWantSound] = useState(soundOn);
  const loading = phase === 'loading';
  return (
    <main className={`welcome ${phase === 'entering' ? 'is-leaving' : ''}`} aria-hidden={phase === 'entering'}>
      <div className="welcome-words">
        <h1>{brand.name}</h1>
        <p className="welcome-line">{brand.line}</p>
        {loading ? (
          <p className="welcome-wait" role="status"><Fanlight busy />Lighting the lamps</p>
        ) : (
          <>
            <fieldset className="who">
              <legend>Come in as</legend>
              {visitors.map((v) => (
                <label key={v.id} title={v.label}>
                  <input type="radio" name="who" checked={v.id === visitorId} onChange={() => setVisitor(v.id)} />
                  <img src={`${import.meta.env.BASE_URL}people/${v.id}.webp`} alt="" width="72" height="72" /><span className="visually-hidden">{v.label}</span>
                </label>
              ))}
            </fieldset>
            <div className="welcome-actions">
              <button className="door-button" autoFocus onClick={() => { setSound(wantSound); enter(); }}>Enter the café</button>
              <label className="switch">
                <input type="checkbox" checked={wantSound} onChange={(e) => setWantSound(e.target.checked)} />
                <span className="switch-track" aria-hidden="true" />
                <span>Play rain and room sound</span>
              </label>
            </div>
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
