import { useMemo } from 'react';
import { canvasTexture } from './materials/textures';
import { dais, room } from './plan';
import { world } from './simulation';

const PX = 72;

/** Soft darkening where furniture meets the floor, painted once from the colliders. */
function paintShadows(x0: number, z0: number, x1: number, z1: number, raised: boolean) {
  const W = (x1 - x0) * PX, H = (z1 - z0) * PX;
  return canvasTexture(W, H, (c) => {
    // shapes are drawn off-canvas so only their blurred shadow lands on it
    const OFF = 4000;
    c.shadowOffsetX = OFF; c.fillStyle = '#000';
    const onDais = (x: number, z: number) => x > dais.x0 + 0.1 && z < dais.z1 - 0.1;
    for (const f of world.colliders) {
      if (f.h > 5 || f.h < 0.2 || onDais(f.x, f.z) !== raised) continue;
      for (const [grow, blur, alpha] of [[0.02, 0.1, 0.5], [0.1, 0.42, 0.34]]) {
        c.shadowBlur = blur * PX * 1.6; c.shadowColor = `rgba(18,8,3,${alpha})`;
        c.save(); c.translate((f.x - x0) * PX - OFF, (f.z - z0) * PX);
        c.beginPath();
        if (f.type === 'circle') c.arc(0, 0, (f.r + grow) * PX, 0, 7);
        else { c.rotate(-f.rot); c.rect(-(f.hw + grow) * PX, -(f.hd + grow) * PX, (f.hw + grow) * 2 * PX, (f.hd + grow) * 2 * PX); }
        c.fill(); c.restore();
      }
    }
    c.shadowColor = 'transparent';
    const edge = 0.55 * PX;
    for (const [gx0, gy0, gx1, gy1] of [[0, 0, edge, 0], [W, 0, W - edge, 0], [0, 0, 0, edge], [0, H, 0, H - edge]]) {
      const g = c.createLinearGradient(gx0, gy0, gx1, gy1);
      g.addColorStop(0, 'rgba(18,8,3,.5)'); g.addColorStop(1, 'rgba(18,8,3,0)');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
  });
}

export function ContactShadows() {
  const layers = useMemo(() => [
    { y: 0.012, x0: room.x0, z0: room.z0, x1: room.x1, z1: room.z1, raised: false },
    { y: dais.h + 0.012, x0: dais.x0, z0: dais.z0, x1: dais.x1, z1: dais.z1, raised: true },
  ].map((l) => ({ ...l, map: paintShadows(l.x0, l.z0, l.x1, l.z1, l.raised) })), []);
  return <>{layers.map((l) => (
    <mesh key={l.y} position={[(l.x0 + l.x1) / 2, l.y, (l.z0 + l.z1) / 2]} rotation-x={-Math.PI / 2} renderOrder={0}>
      <planeGeometry args={[l.x1 - l.x0, l.z1 - l.z0]} />
      <meshBasicMaterial map={l.map} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  ))}</>;
}
