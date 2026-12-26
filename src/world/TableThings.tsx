import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { paint } from '../config/brand';
import { dishById } from '../config/menu';
import { legalMoves } from '../games/draughts';
import { pictures } from '../games/pairs';
import { useCafe } from '../state/useCafe';
import { useGames } from '../state/useGames';
import { TASTE_SECONDS, useTable, type Served } from '../state/useTable';
import { places, onTable, type Place } from '../systems/places';
import { player } from '../systems/player';
import { carrier } from '../systems/service';
import { ease } from '../systems/view';
import { cafeAudio } from '../audio/engine';
import { cardFace, cardBack } from './art';
import { Batch } from './build/Batch';
import { buildDish, type DishModel } from './dishes';
import { steamMaterial } from './effects/shaders';
import { hand } from './hand';
import { litByLamps } from './lampVolume';
import { spots } from './layout';
import { toGroup, useMaterials } from './MaterialsContext';

const from = new THREE.Vector3(), mouth = new THREE.Vector3(), local = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), quat = new THREE.Quaternion();

function steamQuad() {
  const p = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array([0, 0.05, 0, Math.random()]), 4)); g.instanceCount = 1;
  return g;
}

/** One cup or plate, wherever it is on its journey. */
function Dish({ item, slot }: { item: Served; slot: number }) {
  const mats = useMaterials();
  const model = useMemo<DishModel>(() => buildDish(item.dish, mats), [item.dish, mats]);
  const steam = useMemo(() => new THREE.Mesh(steamQuad(), steamMaterial()), []);
  const morsel = useMemo(() => {
    // a torn-off piece: lumpy, and longer than it is tall
    const geo = new THREE.IcosahedronGeometry(0.017, 3), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) * 290, y = p.getY(i) * 290, z = p.getZ(i) * 290, k = 1 + 0.13 * Math.sin(x * 1.3 + y) + 0.1 * Math.sin(y * 1.9 - z * 1.4); p.setXYZ(i, p.getX(i) * k * 1.25, p.getY(i) * k * 0.8, p.getZ(i) * k); }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, litByLamps(new THREE.MeshStandardMaterial({ color: '#d9a05c', roughness: 0.9 }))); m.visible = false; return m;
  }, []);
  useEffect(() => () => { model.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); steam.geometry.dispose(); morsel.geometry.dispose(); }, [model, steam, morsel]);
  useEffect(() => { model.setLeft(item.left); }, [model, item.left]);
  const drink = dishById.get(item.dish)!.kind === 'drink';

  useFrame(() => {
    const g = model.group;
    if (item.where === 'bar') { g.position.set(spots.pass[0], spots.pass[1], spots.pass[2] + slot * 0.2); g.rotation.y = 0.4; }
    else if (item.where === 'tray') {
      const server = carrier();
      local.set(slot ? 0.085 : -0.085, 1.085, 0.42).applyAxisAngle(up, server.heading);
      g.position.set(server.x + local.x, server.y + local.y, server.z + local.z); g.rotation.y = server.heading;
    } else {
      const p = places.get(item.seatId)!, at = onTable(p, drink ? 0.225 : -0.225, 0.13);
      g.position.set(at.x, p.y, at.z); g.rotation.y = p.rot + Math.PI + (drink ? -0.5 : 0.3);
    }
    steam.visible = drink && item.left > 0; steam.position.set(g.position.x, g.position.y + model.steamAt * 0.7 - 0.05, g.position.z);

    // lift the cup, or a morsel, to the visitor's mouth and back
    const t = useTable.getState().tasting, mine = t?.key === item.key ? (performance.now() - t.at) / 1000 / TASTE_SECONDS : 2;
    const active = mine < 1 && useCafe.getState().seatId === item.seatId;
    model.lifted.position.set(0, 0.01, 0); model.lifted.quaternion.identity(); morsel.visible = false;
    if (!active) { if (hand.weight > 0 && t?.key === item.key) hand.weight = 0; return; }
    const go = mine < 0.42 ? ease(mine / 0.42) : mine < 0.6 ? 1 : 1 - ease((mine - 0.6) / 0.4);
    const h = player.heading, eyes = useCafe.getState().firstPerson, out = eyes ? 0.47 : 0.25;
    // through your own eyes it stops a little short, so it never fills the view
    mouth.set(player.x + Math.sin(h) * out, player.y + (eyes ? 1.06 : 1.13) + (drink ? 0 : 0.075) + (player.seat ? player.seat.h - 0.475 : 0), player.z + Math.cos(h) * out);
    from.copy(g.position); from.y += 0.01;
    const at = from.lerp(mouth, go); at.y += Math.sin(go * Math.PI) * 0.03;
    if (drink) {
      const tilt = Math.max(0, (go - 0.8) / 0.2) * 0.75;
      model.lifted.position.copy(at).sub(g.position).applyAxisAngle(up, -g.rotation.y);
      // tip it towards the face
      quat.setFromAxisAngle(local.set(Math.cos(h - g.rotation.y), 0, -Math.sin(h - g.rotation.y)), -tilt);
      model.lifted.quaternion.copy(quat);
      steam.position.set(at.x, at.y + model.steamAt * 0.7 - 0.05, at.z);
    } else { morsel.visible = mine < 0.5; morsel.position.copy(at); }
    hand.at.copy(at); hand.at.y += drink ? model.steamAt * 0.45 : eyes ? 0.004 : -0.02;
    hand.weight = Math.min(1, mine / 0.18, (1 - mine) / 0.18);
  });
  const tap = (e: ThreeEvent<MouseEvent>) => {
    const s = useCafe.getState();
    if (e.delta > 6 || item.where !== 'table' || s.seatId !== item.seatId || s.activity) return;
    e.stopPropagation(); useTable.getState().taste(item.key);
  };
  return <><primitive object={model.group} onClick={tap} /><primitive object={steam} frustumCulled={false} renderOrder={4} /><primitive object={morsel} /></>;
}

function Tray() {
  const mats = useMaterials(), ref = useRef<THREE.Group>(null);
  const tray = useMemo(() => { const b = new Batch(9); b.lathe('wood', paint.walnut, [[0, 0], [0.19, 0], [0.2, 0.004], [0.205, 0.022], [0.198, 0.022], [0.194, 0.008], [0, 0.008]], [0, 0, 0], { seg: 40, grain: 0 }); return toGroup(b, mats); }, [mats]);
  useFrame(() => {
    const g = ref.current!, server = carrier(); g.visible = server.carrying; if (!g.visible) return;
    local.set(0, 1.075, 0.42).applyAxisAngle(up, server.heading); g.position.set(server.x + local.x, server.y + local.y, server.z + local.z); g.rotation.y = server.heading;
  });
  return <group ref={ref} visible={false}><primitive object={tray} /></group>;
}

const HALF = 0.145, SQ = (HALF * 2) / 8, CARD = (HALF * 2) / 4;
/** Row 0 is the far side, column 0 the sitter's left. Board space: +x right, +z towards the sitter. */
const centre = (i: number, n: number, size: number): [number, number] => [((i % n) + 0.5 - n / 2) * size, (Math.floor(i / n) + 0.5 - n / 2) * size];

function useTap(n: number, size: number, act: (i: number) => void) {
  return (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 8) return;
    e.stopPropagation();
    const p = e.eventObject.worldToLocal(e.point.clone()), c = Math.floor(p.x / size + n / 2), r = Math.floor(p.z / size + n / 2);
    if (c >= 0 && r >= 0 && c < n && r < n) act(r * n + c);
  };
}
const glow = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

function Draughts() {
  const mats = useMaterials();
  const { board, picked, turn, cursor, last, winner, tapSquare } = useGames();
  const tap = useTap(8, SQ, tapSquare);
  const wood = useMemo(() => {
    const b = new Batch(12);
    b.box('wood', paint.walnut, [HALF * 2 + 0.022, 0.012, HALF * 2 + 0.022], [0, 0.006, 0], { bevel: 0.004, seg: 2 });
    for (let s = 0; s < 64; s++) { const [x, z] = centre(s, 8, SQ); b.box('wood', ((s >> 3) + s) % 2 ? '#5a3320' : '#d9b07a', [SQ - 0.0006, 0.002, SQ - 0.0006], [x, 0.0125, z], { bevel: 0, vary: 0.08 }); }
    return toGroup(b, mats);
  }, [mats]);
  const kit = useMemo(() => {
    const make = (col: string, king: boolean) => { const b = new Batch(13); for (const y of king ? [0, 0.007] : [0]) b.lathe('ceramic', col, [[0, 0.0065], [0.006, 0.0065], [0.008, 0.0054], [0.0105, 0.0054], [0.0125, 0.0066], [0.0142, 0.006], [0.0147, 0.003], [0.0142, 0], [0, 0]], [0, y, 0], { seg: 28 }); if (king) b.torus('brass', '#e8bd68', 0.0065, 0.0012, [0, 0.0142, 0], { rot: [Math.PI / 2, 0, 0], seg: 18 }); return b.build(); };
    return { you: [make('#efe0c2', false), make('#efe0c2', true)], house: [make('#7a2430', false), make('#7a2430', true)] };
  }, []);
  const marks = useMemo(() => ({ can: glow('#ffd27a', 0.34), go: glow('#ffd27a', 0.75), was: glow('#c9705a', 0.32), cursor: glow('#ffffff', 0.4) }), []);
  const ids = useRef(new Map<number, string>()), refs = useRef(new Map<string, THREE.Group>()), counter = useRef(0);

  // follow each man from square to square so it can slide rather than jump
  const men = useMemo(() => {
    const old = ids.current, now = new Map<number, string>();
    if (last && old.size && old.has(last.from) && board[last.to] && !board[last.from]) { old.set(last.to, old.get(last.from)!); old.delete(last.from); }
    board.forEach((m, s) => { if (m) now.set(s, old.get(s) ?? `m${counter.current++}`); });
    ids.current = now;
    return board.flatMap((m, s) => (m ? [{ s, id: now.get(s)!, m }] : []));
  }, [board, last]);
  useFrame((_, dt) => {
    for (const { s, id } of men) {
      const g = refs.current.get(id); if (!g) continue;
      const [x, z] = centre(s, 8, SQ), k = 1 - Math.exp(-dt * 9), far = Math.hypot(x - g.position.x, z - g.position.z);
      g.position.x += (x - g.position.x) * k; g.position.z += (z - g.position.z) * k;
      g.position.y = 0.0136 + Math.min(0.02, far * 0.3) + (picked === s ? 0.008 : 0);
    }
  });
  const moves = turn === 'you' && !winner ? legalMoves(board, 'you') : [];
  const lit: [number, THREE.Material][] = [
    ...(last && turn === 'you' ? [last.from, last.to].map((s): [number, THREE.Material] => [s, marks.was]) : []),
    ...(picked === null ? [...new Set(moves.map((m) => m.from))].map((s): [number, THREE.Material] => [s, marks.can]) : [[picked, marks.go] as [number, THREE.Material], ...moves.filter((m) => m.from === picked).map((m): [number, THREE.Material] => [m.to, marks.go])]),
    ...(cursor !== null ? [[cursor, marks.cursor] as [number, THREE.Material]] : []),
  ];
  return (
    <group onClick={tap}>
      <primitive object={wood} />
      {lit.map(([s, m], i) => { const [x, z] = centre(s, 8, SQ); return <mesh key={i} material={m} position={[x, 0.0139 + i * 0.00002, z]} rotation-x={-Math.PI / 2} renderOrder={3}><planeGeometry args={[SQ, SQ]} /></mesh>; })}
      {men.map(({ s, id, m }) => (
        <group key={id} ref={(g) => { if (g) { if (!refs.current.has(id)) { const [x, z] = centre(s, 8, SQ); g.position.set(x, 0.0136, z); } refs.current.set(id, g); } else refs.current.delete(id); }}>
          {[...kit[m.side][m.king ? 1 : 0]].map(([key, geo]) => <mesh key={key} geometry={geo} material={mats[key]} castShadow receiveShadow />)}
        </group>
      ))}
    </group>
  );
}

function Pairs() {
  const { deal, cursor, tapCard } = useGames();
  const tap = useTap(4, CARD, tapCard);
  const kit = useMemo(() => {
    const paper = (map: THREE.Texture) => litByLamps(new THREE.MeshStandardMaterial({ map, roughness: 0.75 }));
    const edge = litByLamps(new THREE.MeshStandardMaterial({ color: '#efe3c8', roughness: 0.9 })), back = paper(cardBack());
    const faces = new Map(pictures.map((p) => [p, paper(cardFace(p))]));
    return { box: new THREE.BoxGeometry(CARD - 0.008, 0.0016, CARD - 0.008), mats: new Map(pictures.map((p) => [p, [edge, edge, back, faces.get(p)!, edge, edge]])), cursor: glow('#ffd27a', 0.8) };
  }, []);
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((_, dt) => {
    refs.current.forEach((m, i) => {
      if (!m) return;
      const open = deal.found[i] || deal.up.includes(i);
      m.rotation.x = THREE.MathUtils.damp(m.rotation.x, open ? Math.PI : 0, 9, dt);
      m.position.y = 0.003 + Math.sin(m.rotation.x) * 0.034;
    });
  });
  return (
    <group onClick={tap}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.0005}><planeGeometry args={[HALF * 2, HALF * 2]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
      {deal.cards.map((p, i) => { const [x, z] = centre(i, 4, CARD); return <mesh key={i} ref={(m) => { refs.current[i] = m; }} geometry={kit.box} material={kit.mats.get(p)!} position={[x, 0.003, z]} castShadow receiveShadow />; })}
      {cursor !== null && (() => { const [x, z] = centre(cursor % 16, 4, CARD); return <mesh material={kit.cursor} position={[x, 0.0012, z]} rotation-x={-Math.PI / 2} renderOrder={3}><planeGeometry args={[CARD, CARD]} /></mesh>; })()}
    </group>
  );
}

/** Your open notebook, left where you were writing. */
function Notebook() {
  const mats = useMaterials();
  const book = useMemo(() => {
    const b = new Batch(14);
    b.box('leather', paint.oxblood, [0.236, 0.005, 0.168], [0, 0.0025, 0], { bevel: 0.002 });
    for (const s of [-1, 1]) {
      b.box('paper', '#f1e6cc', [0.112, 0.007, 0.158], [s * 0.057, 0.0085, 0], { bevel: 0.002, rot: [0, 0, -s * 0.05] });
      for (let i = 0; i < (s < 0 ? 9 : 5); i++) b.box('paper', '#5a4a52', [0.086 - ((i * 37) % 5) * 0.007, 0.0004, 0.0016], [s * 0.057 - 0.002, 0.0124 + (s < 0 ? -0.0004 : -0.0004), -0.06 + i * 0.0135], { bevel: 0, rot: [0, 0, -s * 0.05] });
    }
    b.cyl('wood', paint.ochre, [0.0036, 0.0036, 0.15], [0.142, 0.004, 0.01], { rot: [Math.PI / 2, 0, 0.18], seg: 6 });
    return toGroup(b, mats);
  }, [mats]);
  return <primitive object={book} />;
}

const at = (p: Place) => ({ position: [p.x, p.y, p.z] as [number, number, number], 'rotation-y': p.rot + Math.PI });

/** Everything that arrives on a table or is played on it. */
export function TableThings() {
  const items = useTable((s) => s.items), tasting = useTable((s) => s.tasting);
  const seatId = useCafe((s) => s.seatId), activity = useCafe((s) => s.activity), panel = useCafe((s) => s.panel);
  useEffect(() => {
    const it = useTable.getState().items.find((i) => i.key === tasting?.key);
    if (!it) return;
    const t = setTimeout(() => (dishById.get(it.dish)!.kind === 'drink' ? cafeAudio.sip() : cafeAudio.crunch()), TASTE_SECONDS * 450);
    return () => clearTimeout(t);
  }, [tasting]);
  const place = seatId ? places.get(seatId) : null;
  return (
    <group>
      <Tray />
      {items.map((it) => <Dish key={it.key} item={it} slot={dishById.get(it.dish)!.kind === 'drink' ? 0 : 1} />)}
      {place && <group {...at(place)}>{activity === 'draughts' ? <Draughts /> : activity === 'pairs' ? <Pairs /> : panel === 'notes' && <Notebook />}</group>}
    </group>
  );
}
