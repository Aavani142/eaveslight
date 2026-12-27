import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { brand } from './config/brand';
import { useCafe } from './state/useCafe';
import { useGames } from './state/useGames';
import { atSeat, useTable } from './state/useTable';
import { listenToKeyboard } from './systems/input';
import { blink } from './systems/view';
import { useCafeAudio } from './audio/useCafeAudio';
import { answerAsk, askToTalk, openChat, putAway, useNet } from './net/useNet';
import { Welcome } from './ui/Welcome';
import { Hud } from './ui/Hud';
import { Panels } from './ui/Panels';

/** Signs are painted onto canvases, so their fonts must be ready before the world is built. */
const CafeCanvas = lazy(async () => {
  await Promise.allSettled([document.fonts.load(`600 48px "${brand.fonts.display}"`), document.fonts.load(`500 48px "${brand.fonts.text}"`), document.fonts.load(`italic 500 48px "${brand.fonts.text}"`)]);
  const [world, cast] = await Promise.all([import('./world/CafeCanvas'), import('./character/useCast')]);
  await cast.gatherCast();
  return world;
});

const hasWebGL = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

function Closed({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="closed" role="alert">
      <h1>{title}</h1><p>{children}</p>
      <button className="door-button" onClick={() => location.reload()}>Reload the café</button>
    </main>
  );
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error('The café failed to load', e); }
  render() {
    return this.state.failed
      ? <Closed title="The café could not open">Something stopped it from loading. Check your connection, then reload the page.</Closed>
      : this.props.children;
  }
}

function Cafe({ onLost }: { onLost: () => void }) {
  const phase = useCafe((s) => s.phase);
  useCafeAudio();
  useEffect(() => { document.title = brand.name; }, []);
  useEffect(() => {
    if (phase !== 'leaving') return;
    const t = setTimeout(() => useCafe.getState().setPhase('outside'), 750);
    return () => clearTimeout(t);
  }, [phase]);
  useEffect(() => listenToKeyboard((code, e) => {
    const s = useCafe.getState();
    if (s.phase !== 'inside') return;
    if (code === 'KeyM') s.setSound(!s.soundOn);
    if (s.panel) return;
    if (s.activity) {
      const g = useGames.getState(), step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[code];
      if (step) g.moveCursor(s.activity, ...step);
      if ((code === 'Enter' || code === 'Space') && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); g.press(s.activity); }
      if (code === 'Escape') s.setActivity(null);
      return;
    }
    // stop the letter that opens the notebook from being written in it
    if ((['KeyQ', 'KeyN', 'KeyG'].includes(code) && s.seatId) || code === 'KeyT') e.preventDefault();
    if (code === 'KeyT') s.talk();
    if (code === 'KeyV') s.toggleView();
    if (s.seatId) {
      if (code === 'KeyQ') s.openPanel('menu');
      if (code === 'KeyN') s.openPanel('notes');
      if (code === 'KeyG') s.openPanel('games');
      const t = useTable.getState(), n = code === 'Digit1' ? 0 : code === 'Digit2' ? 1 : -1;
      if (n >= 0) { const it = atSeat(t.items, s.seatId).filter((i) => i.left > 0)[n]; if (it) t.taste(it.key); }
    }
    const n = useNet.getState();
    if (n.room) {
      if (code === 'KeyR' && n.close !== null) void askToTalk(n.close);
      if (code === 'KeyC') { e.preventDefault(); openChat(n.chat ? null : n.talk ? 'near' : 'room'); }
      if (code === 'KeyB') useNet.setState({ gestures: !n.gestures });
      if (n.asks[0] && (code === 'KeyY' || code === 'KeyX')) { e.preventDefault(); void answerAsk(n.asks[0].from, code === 'KeyY'); }
      if (code === 'Escape' && putAway()) return;
    }
    if (code === 'KeyE') { e.preventDefault(); s.interact(); }
    if (code === 'KeyF') s.toggleGaze();
    if (code === 'Escape' && s.gazing) s.toggleGaze();
  }), []);
  return (
    <>
      <div className="world"><Suspense fallback={null}><CafeCanvas onLost={onLost} /></Suspense></div>
      <div className="blink" aria-hidden="true" ref={(el) => { blink.el = el; }} />
      <div className={`veil ${phase === 'loading' || phase === 'leaving' ? 'is-down' : ''}`} aria-hidden="true" />
      {phase === 'inside' ? <Hud /> : phase !== 'leaving' && <Welcome />}
      <Panels />
    </>
  );
}

export function App() {
  const [lost, setLost] = useState(false);
  const onLost = useCallback(() => setLost(true), []);
  const [webgl] = useState(hasWebGL);
  if (!webgl) return <Closed title="The café needs WebGL 2">Your browser cannot draw the room. Turn on hardware acceleration in its settings, or open this page in a current version of Chrome, Edge, Firefox or Safari.</Closed>;
  if (lost) return <Closed title="The lights went out">Your graphics driver reset. Reloading brings the café back.</Closed>;
  return <Boundary><Cafe onLost={onLost} /></Boundary>;
}
