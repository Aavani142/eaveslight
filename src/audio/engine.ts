import type { Channel } from '../state/useCafe';

/**
 * Every sound here is synthesised while you listen: filtered noise for rain and murmur,
 * struck tones for cups and the bell, and a small original piano piece for the record.
 * No audio files, so nothing to license. Nothing plays until the visitor turns sound on.
 */
class CafeAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private bus!: Record<Exclude<Channel, 'master'>, GainNode>;
  private rainBody!: GainNode; private rainTone!: BiquadFilterNode;
  private roomTone!: BiquadFilterNode; private musicGate!: GainNode;
  private reverb!: ConvolverNode;
  private noise!: AudioBuffer;
  private timer = 0; private nextClink = 0; private nextHiss = 0; private nextDrop = 0;
  private music = { on: false, step: 0, next: 0 };
  private state = { on: false, inside: false, raining: true };

  /** Must be called from a click or key press. */
  private boot() {
    if (this.ctx) return;
    const c = (this.ctx = new AudioContext());
    const g = (v: number, to: AudioNode) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.master = g(0, c.destination);
    this.bus = { room: g(0.6, this.master), rain: g(0.6, this.master), music: g(0.5, this.master) };

    this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const ir = c.createBuffer(2, c.sampleRate * 1.8, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2); }
    this.reverb = c.createConvolver(); this.reverb.buffer = ir;

    // rain: a dark wash with a brighter patter on top
    this.rainTone = c.createBiquadFilter(); this.rainTone.type = 'lowpass'; this.rainTone.frequency.value = 5200;
    this.rainBody = g(1, this.bus.rain); this.rainTone.connect(this.rainBody);
    this.loop(this.rainTone, 'lowpass', 620, 0.4, 0.34);
    this.loop(this.rainTone, 'highpass', 2600, 0.3, 0.05);
    this.loop(this.rainTone, 'bandpass', 1200, 0.5, 0.075);

    // murmur: noise shaped into vowels that rise and fall like distant talk
    this.roomTone = c.createBiquadFilter(); this.roomTone.type = 'lowpass'; this.roomTone.frequency.value = 2600;
    this.roomTone.connect(this.bus.room); const send = g(0.35, this.reverb); this.roomTone.connect(send); this.reverb.connect(this.bus.room);
    for (let v = 0; v < 6; v++) {
      const voice = g(0, this.roomTone), f = 230 + v * 74;
      this.loop(voice, 'bandpass', f, 5, 1.5); this.loop(voice, 'bandpass', f * 2.6, 7, 0.7);
      this.speak(voice);
    }
    this.loop(this.roomTone, 'lowpass', 160, 0.3, 0.2);

    this.musicGate = g(0, this.bus.music);
    const wet = g(0.4, this.reverb); this.musicGate.connect(wet);
    this.timer = window.setInterval(() => this.tick(), 120);
  }

  private loop(to: AudioNode, type: BiquadFilterType, freq: number, q: number, gain: number) {
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = gain;
    s.connect(f).connect(g).connect(to); s.start(0, Math.random() * 3);
  }

  private speak(voice: GainNode) {
    const c = this.ctx!; let t = c.currentTime + Math.random() * 3;
    const phrase = () => {
      if (!this.ctx) return;
      t = Math.max(t, c.currentTime);
      const n = 4 + Math.floor(Math.random() * 11), loud = 0.05 + Math.random() * 0.09;
      for (let i = 0; i < n; i++) { const L = 0.1 + Math.random() * 0.14; voice.gain.setTargetAtTime(loud * (0.4 + Math.random() * 0.6), t, 0.03); voice.gain.setTargetAtTime(0.004, t + L * 0.6, 0.045); t += L; }
      t += 0.7 + Math.random() * 3.6;
      window.setTimeout(phrase, Math.max(50, (t - c.currentTime) * 1000 - 200));
    };
    phrase();
  }

  private tone(freq: number, len: number, vol: number, to: AudioNode, at = this.ctx!.currentTime, type: OscillatorType = 'sine') {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(to); o.start(at); o.stop(at + len + 0.05);
  }

  private puff(freq: number, q: number, len: number, vol: number, to: AudioNode, type: BiquadFilterType = 'bandpass', attack = 0.005) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(to); s.start(t, Math.random() * 3); s.stop(t + len + 0.05);
  }

  private get live() { return !!this.ctx && this.state.on; }

  private tick() {
    if (!this.live) return;
    const t = this.ctx!.currentTime;
    if (this.state.inside) {
      if (t > this.nextClink) { // cup meets saucer
        this.nextClink = t + 2.5 + Math.random() * 7;
        const f = 2300 + Math.random() * 1500, v = 0.012 + Math.random() * 0.02;
        for (const k of [1, 2.32, 4.1]) this.tone(f * k, 0.16 + Math.random() * 0.14, v / k, this.roomTone);
      }
      if (t > this.nextHiss) { if (this.nextHiss) this.puff(4200, 0.6, 1.8 + Math.random() * 1.6, 0.04, this.roomTone, 'highpass', 0.4); this.nextHiss = t + 18 + Math.random() * 24; }
    }
    if (this.state.raining && t > this.nextDrop) { this.nextDrop = t + 0.08 + Math.random() * 0.5; this.tone(900 + Math.random() * 1700, 0.05, 0.012 * Math.random(), this.rainTone); }
    if (this.music.on) this.playMusic(t);
  }

  /** An original slow waltz: rolled left-hand chords, a wandering right hand. */
  private playMusic(now: number) {
    const m = this.music, beat = 60 / 76;
    if (m.next < now) m.next = now + 0.1;
    const hz = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
    const chords = [[38, 53, 57, 64], [43, 53, 59, 64], [36, 52, 59, 62], [45, 55, 60, 64], [41, 52, 57, 60], [40, 50, 55, 59], [38, 53, 57, 60], [43, 50, 53, 59]];
    const scale = [62, 64, 65, 67, 69, 71, 72, 74, 76, 77];
    while (m.next < now + 0.5) {
      const bar = Math.floor(m.step / 3) % chords.length, b = m.step % 3, ch = chords[bar];
      const key = (n: number, v: number, at: number, len: number) => { this.tone(hz(n), len, v, this.musicGate, at, 'triangle'); this.tone(hz(n) * 2, len * 0.5, v * 0.16, this.musicGate, at); };
      if (b === 0) key(ch[0], 0.15, m.next, 2.8);
      else ch.slice(1).forEach((n, i) => key(n, 0.052, m.next + i * 0.022, 1.5));
      const drift = Math.sin(m.step * 1.7) + Math.sin(m.step * 0.61) * 1.4;
      if (Math.sin(m.step * 2.39) > -0.25) key(scale[Math.max(0, Math.min(9, Math.round(4.5 + drift * 1.8)))], 0.085, m.next + (b === 2 ? beat * 0.5 : 0.01), 1.9);
      m.next += beat; m.step++;
    }
    if (Math.random() < 0.3) this.tone(1500 + Math.random() * 3000, 0.012, 0.01, this.musicGate); // surface crackle
  }

  configure(o: { on: boolean; inside: boolean; raining: boolean; music: boolean; volume: Record<Channel, number> }) {
    this.state = { on: o.on, inside: o.inside, raining: o.raining };
    if (o.on) { this.boot(); void this.ctx!.resume(); }
    if (!this.ctx) return;
    const t = this.ctx.currentTime, to = (p: AudioParam, v: number, k = 0.4) => p.setTargetAtTime(v, t, k);
    to(this.master.gain, o.on ? o.volume.master : 0, 0.15);
    to(this.bus.room.gain, o.volume.room * (o.inside ? 2.6 : 0.4));
    to(this.roomTone.frequency, o.inside ? 2600 : 420);
    to(this.bus.rain.gain, o.volume.rain * (o.inside ? 1.6 : 2.4));
    to(this.rainTone.frequency, o.inside ? 1500 : 6500, 0.7);
    to(this.rainBody.gain, o.raining ? 1 : 0, 1.2);
    to(this.bus.music.gain, o.volume.music * (o.inside ? 1.5 : 0.3));
    to(this.musicGate.gain, o.music ? 0.9 : 0, 0.25);
    this.music.on = o.music;
    if (!o.on) window.setTimeout(() => { if (!this.state.on) void this.ctx?.suspend(); }, 700);
  }

  footstep(hollow: boolean, outside: boolean) {
    if (!this.live) return;
    if (outside) this.puff(1900, 0.8, 0.09, 0.05, this.bus.rain);
    else { this.puff(hollow ? 150 : 210, 1.6, 0.13, 0.3, this.bus.room); this.puff(1300, 1, 0.035, 0.025, this.bus.room); }
  }
  bell() { if (this.live) [1, 2.01, 2.96, 4.2].forEach((k, i) => this.tone(1870 * k, 1.8 / (i + 1), 0.09 / (i + 1), this.bus.room)); }
  page() { if (this.live) this.puff(3200, 0.7, 0.22, 0.07, this.bus.room, 'bandpass', 0.07); }
  chair() { if (this.live) this.puff(330, 3, 0.2, 0.22, this.bus.room, 'bandpass', 0.03); }
  log() { if (!this.live) return; this.puff(170, 1.4, 0.2, 0.5, this.bus.room); for (let i = 0; i < 16; i++) window.setTimeout(() => { if (this.live) this.puff(1800 + Math.random() * 3000, 2, 0.03, 0.06 * Math.random() + 0.02, this.bus.room); }, 200 + Math.random() * 3400); }
  clink() { if (this.live) [2350, 3820, 5100].forEach((f, i) => this.tone(f, 0.22 / (i + 1), 0.035 / (i + 1), this.bus.room)); }
  tap(strength: number) { if (this.live) { this.puff(900, 2.4, 0.05, 0.3 * strength, this.bus.room, 'bandpass', 0.002); this.tone(420, 0.06, 0.05 * strength, this.bus.room); } }
  sip() { if (this.live) this.puff(2600, 1.6, 0.35, 0.03, this.bus.room, 'bandpass', 0.12); }
  crunch() { if (this.live) for (let i = 0; i < 6; i++) window.setTimeout(() => { if (this.live) this.puff(1500 + Math.random() * 1800, 1.5, 0.04, 0.07, this.bus.room); }, i * 55 + Math.random() * 30); }
  /** The machine: a knock, then a long hiss. */
  brew(seconds: number) { if (!this.live) return; this.puff(260, 2, 0.08, 0.35, this.bus.room); window.setTimeout(() => { if (this.live) this.puff(3400, 0.8, seconds * 0.75, 0.055, this.bus.room, 'bandpass', 0.3); }, 500); }
  purr() {
    if (!this.live) return;
    const c = this.ctx!, t = c.currentTime, o = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = 52; f.type = 'lowpass'; f.frequency.value = 260;
    lfo.frequency.value = 23; depth.gain.value = 0.06; g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.4); g.gain.setValueAtTime(0.09, t + 2.8); g.gain.linearRampToValueAtTime(0, t + 4);
    const am = c.createGain(); am.gain.value = 0.7; lfo.connect(depth).connect(am.gain);
    o.connect(f).connect(am).connect(g).connect(this.bus.room); o.start(t); lfo.start(t); o.stop(t + 4.1); lfo.stop(t + 4.1);
  }

  /** Loudness right now, 0 to 1. Used by the automated checks. */
  async level() {
    if (!this.ctx) return 0;
    const a = this.ctx.createAnalyser(); a.fftSize = 8192; this.master.connect(a);
    await new Promise((r) => setTimeout(r, 400));
    const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); this.master.disconnect(a);
    return Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length);
  }
  /** Seconds of sound actually played; lags behind `running` while the device wakes up. */
  get played() { return this.ctx?.currentTime ?? 0; }
  get running() { return this.ctx?.state === 'running'; }
  dispose() { window.clearInterval(this.timer); void this.ctx?.close(); this.ctx = null; }
}

export const cafeAudio = new CafeAudio();
