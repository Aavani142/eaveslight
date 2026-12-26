import { useState } from 'react';
import { brand } from '../config/brand';
import { useCafe } from '../state/useCafe';
import { Fanlight } from './Fanlight';

export function Welcome() {
  const { phase, enter, touch, setSound, soundOn } = useCafe();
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
                ? 'Left thumb walks, right thumb looks. Pinch to zoom.'
                : <><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows to walk. Drag to look, scroll to zoom, <kbd>E</kbd> to use things.</>}
            </p>
          </>
        )}
      </div>
    </main>
  );
}
