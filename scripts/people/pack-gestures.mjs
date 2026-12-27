import { readFileSync, writeFileSync } from 'node:fs';
const names = { wave: 'wave_01', clap: 'claphands_01', laugh: 'gestic_laugh_low', nod: 'gestic_listen_accept_01', shrug: 'gestic_shrug_01', cheer: 'cheer_01' };
// gestures only move the upper body, so they work sitting down as well
const upper = /Spine[12]|Neck|Head|Clavicle|Arm|Forearm|Hand|Finger|Jaw|Lip|Mouth|Eye|Brow|Cheek/;
for (const g of ['f', 'm']) {
  const chunks = []; let at = 0; const head = { clips: {} };
  const put = (arr) => { const i16 = Int16Array.from(arr, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767)); chunks.push(Buffer.from(i16.buffer)); const o = at; at += i16.length; return o; };
  for (const [id, file] of Object.entries(names)) {
    const b = readFileSync(`clip/${g}_${file}.glb`), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl)), bin = b.subarray(20 + jl + 8);
    const read = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type]; const o = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return new Float32Array(bin.buffer.slice(o, o + a.count * n * 4)); };
    const an = j.animations[0], tracks = {}; let dur = 0, root, keys = 0;
    for (const c of an.channels) {
      const node = j.nodes[c.target.node].name, s = an.samplers[c.sampler], path = c.target.path;
      if (/Footsteps|Helper|Nub/.test(node) || (c.target.path === 'rotation' && !upper.test(node))) continue;
      const t = read(s.input), v = read(s.output);
      if (path === 'rotation') {
        dur = Math.max(dur, t.at(-1) - t[0]);
        for (let i = 4; i < v.length; i += 4) { let d = 0; for (let k = 0; k < 4; k++) d += v[i + k] * v[i - 4 + k]; if (d < 0) for (let k = 0; k < 4; k++) v[i + k] *= -1; }
        let still = true; for (let i = 0; i < v.length && still; i++) if (Math.abs(v[i] - v[i % 4]) > 0.0015) still = false;
        const q = still ? v.slice(0, 4) : v; tracks[node] = [put(q), q.length / 4]; keys = Math.max(keys, v.length / 4);
      } else if (path === 'translation' && node === 'Bip01') root = v;
    }
    const n = root.length / 3, dz = root[(n - 1) * 3 + 2] - root[2];
    if (id === 'walk') for (let i = 0; i < n; i++) root[i * 3 + 2] -= (dz * i) / (n - 1);
    const z0 = root[2], x0 = root[0]; for (let i = 0; i < n; i++) { root[i * 3] -= x0; root[i * 3 + 2] -= z0; }
    head.clips[id] = { duration: +dur.toFixed(4), speed: id === 'walk' ? +(dz / dur).toFixed(3) : 0, keys, root: [put(root.map((v) => v / 2)), n], tracks };
    console.log(g, id, dur.toFixed(2), 'keys', keys, 'tracks', Object.keys(tracks).length, 'moving', Object.values(tracks).filter((t) => t[1] > 1).length, 'pelvis y', root[1].toFixed(3), 'dz', dz.toFixed(3));
  }
  const h = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (h.length + 4) % 4) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(h.length + pad.length);
  writeFileSync(`out/gestures-${g}.bin`, Buffer.concat([len, h, pad, ...chunks]));
}
