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

  private noise(dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass', delay = 0): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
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
    this.tone(300, 0.25, 'sawtooth', 0.15, 150);
  }
  splash(size = 1): void {
    this.noise(0.35 * size, 0.35, 900, 0.6);
    this.tone(500, 0.18, 'sine', 0.12, 160);
  }
  splat(): void {
    this.noise(0.25, 0.4, 350, 0.8);
    this.tone(180, 0.2, 'sine', 0.25, 70);
  }
  clink(): void {
    this.tone(2400 + Math.random() * 600, 0.12, 'triangle', 0.12);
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
  bark(): void {
    this.tone(420, 0.13, 'sawtooth', 0.22, 300);
    this.tone(400, 0.15, 'sawtooth', 0.22, 260, 0.2);
  }
  chair(): void {
    for (let i = 0; i < 6; i++) this.noise(0.12, 0.12, 2200 + i * 100, 2, 'bandpass', i * 0.11);
  }
  alert(): void {
    this.tone(880, 0.1, 'square', 0.12);
    this.tone(660, 0.14, 'square', 0.12, undefined, 0.12);
  }
  whoosh(): void {
    this.noise(0.5, 0.3, 700, 0.5, 'bandpass');
    this.tone(300, 0.5, 'sine', 0.1, 900);
  }
  voice(pitch: number, length = 6): void {
    for (let i = 0; i < length; i++) {
      const f = pitch * (1 + (Math.random() - 0.4) * 0.5);
      this.tone(f, 0.07, 'triangle', 0.1, f * 1.2, i * 0.075);
    }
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
