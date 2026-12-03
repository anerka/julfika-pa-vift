const MELODY: [number, number][] = [
  [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2],
  [64, 1], [67, 1], [60, 1.5], [62, 0.5], [64, 4],
  [65, 1], [65, 1], [65, 1.5], [65, 0.5], [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5],
  [67, 1], [67, 1], [65, 1], [62, 1], [60, 4],
];

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  muted = false;
  private musicOn = false;
  private musicTimer = 0;
  private noteIndex = 0;

  /** Måste anropas efter en användargest (tangent, klick eller knapptryck). */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.08;
      this.musicGain.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.7;
    return this.muted;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0, dest?: AudioNode): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(dest ?? this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  private lastPlayed: Record<string, number> = {};

  /** Hindrar att samma ljud spelas om och om igen (spill kommer i många små portioner). */
  private gate(name: string, minGap: number): boolean {
    if (!this.ctx) return false;
    const now = this.ctx.currentTime;
    if (now - (this.lastPlayed[name] ?? -10) < minGap) return false;
    this.lastPlayed[name] = now;
    return true;
  }

  private noise(dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass', delay = 0, sweepTo?: number, attack = 0.008): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.05);
  }

  /** Röstliknande ljud: sågtand genom två formantfilter (vokalklang). */
  private voiced(f0: number, f1: number, f2: number, dur: number, vol: number, delay = 0, slideTo?: number): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.linearRampToValueAtTime(slideTo ?? f0 * 0.92, t0 + dur);
    const out = this.ctx.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.03, dur * 0.3));
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    for (const [fr, q, gv] of [[f1, 5, 1], [f2, 8, 0.55]] as [number, number, number][]) {
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = fr;
      bp.Q.value = q;
      const gg = this.ctx.createGain();
      gg.gain.value = gv;
      o.connect(bp);
      bp.connect(gg);
      gg.connect(out);
    }
    out.connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  click(): void {
    this.tone(880, 0.07, 'triangle', 0.18);
  }
  move(): void {
    this.tone(520, 0.05, 'triangle', 0.1);
  }
  back(): void {
    this.tone(400, 0.09, 'triangle', 0.15, 280);
  }
  pick(): void {
    this.tone(660, 0.08, 'square', 0.1);
    this.tone(990, 0.1, 'square', 0.1, undefined, 0.07);
  }
  ding(): void {
    this.tone(1318, 0.5, 'sine', 0.25);
    this.tone(1760, 0.6, 'sine', 0.18, undefined, 0.08);
  }
  fanfare(): void {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.2, undefined, i * 0.1));
  }
  bad(): void {
    this.tone(260, 0.22, 'triangle', 0.12, 170);
  }
  /** Mjukt skvalp: filtrerat brus och några bubblor, aldrig ett pip. */
  splash(size = 1): void {
    if (!this.gate('splash', 0.22)) return;
    const s = Math.min(1.4, size);
    this.noise(0.3 * s + 0.1, 0.14 * Math.min(1, s), 1400, 0.5, 'lowpass', 0, 380, 0.03);
    const n = s > 0.8 ? 3 : 2;
    for (let i = 0; i < n; i++) this.tone(220 + Math.random() * 140, 0.08, 'sine', 0.05, 380 + Math.random() * 160, 0.04 + i * 0.07 + Math.random() * 0.03);
  }
  /** Spill av julmust från brickan: skvalp plus ett litet glugg. */
  spill(size = 1): void {
    if (!this.gate('spill', 0.35)) return;
    this.noise(0.4, 0.12, 900, 0.6, 'lowpass', 0, 300, 0.04);
    this.tone(180, 0.16, 'sine', 0.09, 110, 0.02);
    this.tone(260 + Math.random() * 60, 0.09, 'sine', 0.05, 420, 0.1 * Math.min(1, size));
  }
  splat(): void {
    this.noise(0.22, 0.2, 520, 0.7, 'lowpass', 0, 220, 0.015);
    this.tone(130, 0.18, 'sine', 0.18, 62);
  }
  clink(): void {
    if (!this.gate('clink', 0.09)) return;
    this.tone(760 + Math.random() * 420, 0.07, 'sine', 0.06, undefined, 0);
    this.noise(0.04, 0.05, 2600, 1.2, 'highpass');
  }
  /** Saker som ramlar av och skramlar mot golvet. */
  clatter(): void {
    if (!this.gate('clatter', 0.12)) return;
    for (let i = 0; i < 3; i++) {
      const d = i * (0.06 + Math.random() * 0.05);
      this.tone(520 + Math.random() * 520, 0.06, 'triangle', 0.07, undefined, d);
      this.noise(0.05, 0.07, 1800 + Math.random() * 900, 1, 'bandpass', d);
    }
  }
  tick(): void {
    this.tone(1800 + Math.random() * 400, 0.04, 'square', 0.04);
  }
  bump(): void {
    this.tone(120, 0.14, 'square', 0.25, 60);
    this.noise(0.12, 0.2, 300, 0.7);
  }
  boing(): void {
    this.tone(200, 0.4, 'sine', 0.25, 700);
  }
  /** Voff! Hundskall med brusig start och fallande tonhöjd. */
  bark(power = 1): void {
    const base = 300 + Math.random() * 60;
    const n = power > 1.2 ? 3 : Math.random() < 0.5 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const d = i * 0.19;
      this.noise(0.06, 0.1 * power, 1200, 1.5, 'bandpass', d);
      this.voiced(base * 1.3, 700, 1250, 0.14, 0.2 * power, d, base * 0.75);
    }
  }
  /** Tänd stubin: skarpt fräsande tändstickssprak. */
  ignite(): void {
    this.noise(0.35, 0.16, 3500, 0.8, 'highpass', 0, 6000);
    this.tone(900, 0.08, 'triangle', 0.06, 1500);
  }
  /** Fräsande stubin som brinner (spelas om flera gånger per sekund). */
  fuse(): void {
    if (!this.gate('fuse', 0.14)) return;
    this.noise(0.18, 0.07, 4200 + Math.random() * 1500, 0.9, 'highpass');
  }
  /** Nedräkningstick till explosionen. */
  fuseTick(final = false): void {
    this.tone(final ? 1250 : 900, 0.09, 'triangle', 0.14);
  }
  /** Mullrande explosion: tryckvåg, bas och rasslande skräp. */
  explosion(): void {
    this.noise(0.9, 0.55, 1800, 0.5, 'lowpass', 0, 90, 0.004);
    this.noise(0.25, 0.4, 3500, 0.7, 'bandpass', 0, 800, 0.002);
    this.tone(110, 0.8, 'sine', 0.55, 32);
    this.tone(62, 0.9, 'triangle', 0.35, 28);
    for (let i = 0; i < 6; i++) this.noise(0.1, 0.12, 900 + Math.random() * 1400, 1.2, 'bandpass', 0.3 + i * 0.12 + Math.random() * 0.08);
  }
  yelp(): void {
    this.voiced(520, 800, 2100, 0.12, 0.16, 0, 900);
    this.voiced(880, 900, 2300, 0.2, 0.14, 0.12, 420);
  }
  growl(): void {
    this.voiced(78, 420, 1000, 0.6, 0.22, 0, 62);
    this.noise(0.6, 0.06, 300, 0.8, 'lowpass', 0, 160, 0.1);
  }
  chair(): void {
    for (let i = 0; i < 6; i++) this.noise(0.12, 0.12, 2200 + i * 100, 2, 'bandpass', i * 0.11);
  }
  alert(): void {
    this.tone(740, 0.1, 'triangle', 0.12);
    this.tone(560, 0.14, 'triangle', 0.12, undefined, 0.12);
  }
  whoosh(): void {
    this.noise(0.5, 0.3, 700, 0.5, 'bandpass');
    this.tone(300, 0.5, 'sine', 0.1, 900);
  }
  /** Pladder: en rad korta vokal-ljud. 'pitch' styr rösten (lägre = mörkare). */
  talk(pitch = 180, syllables = 4): void {
    const vowels: [number, number][] = [
      [730, 1090],
      [300, 2200],
      [520, 1800],
      [660, 1200],
      [400, 800],
    ];
    let t = 0;
    for (let i = 0; i < syllables; i++) {
      const [f1, f2] = vowels[Math.floor(Math.random() * vowels.length)];
      const f0 = pitch * (0.9 + Math.random() * 0.35);
      const dur = 0.07 + Math.random() * 0.06;
      this.voiced(f0, f1, f2, dur, 0.1, t, f0 * (0.9 + Math.random() * 0.25));
      t += dur + 0.025 + Math.random() * 0.03;
      if (i === syllables - 2) t += 0.04;
    }
  }
  voice(pitch: number, length = 6): void {
    this.talk(pitch * 0.7, Math.max(2, Math.min(7, length)));
  }
  slip(): void {
    this.tone(900, 0.5, 'sine', 0.2, 150);
  }

  startMusic(): void {
    if (this.musicOn || !this.ctx) return;
    this.musicOn = true;
    const play = () => {
      if (!this.musicOn || !this.ctx || !this.musicGain) return;
      const [n, beats] = MELODY[this.noteIndex % MELODY.length];
      const dur = beats * 0.42;
      const f = midi(n);
      this.tone(f, dur * 0.9, 'triangle', 0.5, undefined, 0, this.musicGain);
      this.tone(f * 2, dur * 0.5, 'sine', 0.25, undefined, 0, this.musicGain);
      if (this.noteIndex % 8 === 0) this.tone(midi(n - 24), dur * 2, 'sine', 0.35, undefined, 0, this.musicGain);
      this.noteIndex++;
      this.musicTimer = window.setTimeout(play, dur * 1000);
    };
    play();
  }

  stopMusic(): void {
    this.musicOn = false;
    window.clearTimeout(this.musicTimer);
  }
}
