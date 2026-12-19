/**
 * Procedural Web Audio synthesizer for crisp, playful 3D platformer SFX.
 */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicMuted = false;
  private musicPlaying = false;
  private musicStep = 0;
  private musicTimer: number | null = null;
  private musicMaster: GainNode | null = null;
  private coinCombo = 0;
  private lastCoinAt = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.musicMaster = this.ctx.createGain();
        this.musicMaster.gain.value = this.musicMuted || this.muted ? 0 : 0.16;
        this.musicMaster.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.musicPlaying && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  private updateMusicGain(): void {
    if (!this.musicMaster || !this.ctx) return;
    const target = this.muted || this.musicMuted ? 0 : 0.16;
    this.musicMaster.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    this.updateMusicGain();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.updateMusicGain();
    return this.muted;
  }

  public toggleMusic(): boolean {
    this.musicMuted = !this.musicMuted;
    this.updateMusicGain();
    return this.musicMuted;
  }

  /**
   * Starts an original, 100% copyright-free upbeat sky-adventure soundtrack
   * synthesized live via Web Audio API (128 BPM, melody + bass + chords + beat).
   */
  public startMusic(): void {
    this.musicPlaying = true;
    this.updateMusicGain();
    if (this.musicTimer === null && this.ctx) {
      this.startMusicLoop();
    }
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    // 16th-note interval for 126 BPM (~119ms)
    const stepMs = 119;
    this.musicTimer = window.setInterval(() => {
      if (!this.musicPlaying || !this.ctx || !this.musicMaster || this.ctx.state !== 'running') return;
      if (this.muted || this.musicMuted) {
        this.musicStep = (this.musicStep + 1) % 64;
        return;
      }
      this.playMusicStep(this.musicStep);
      this.musicStep = (this.musicStep + 1) % 64;
    }, stepMs);
  }

  private playMusicStep(step: number): void {
    const ctx = this.ctx!;
    const out = this.musicMaster!;
    const now = ctx.currentTime;

    // 4-bar chord loop: C -> G -> Am -> F (16 steps per bar, 64 total)
    const bar = Math.floor(step / 16);
    const beatInBar = step % 16;

    const chordRoots = [130.81, 196.0, 220.0, 174.61]; // C3, G3, A3, F3
    const bassFreq = chordRoots[bar];
    const padNotes: number[][] = [
      [261.63, 329.63, 392.0], // C major
      [246.94, 293.66, 392.0], // G major
      [220.0, 261.63, 329.63], // A minor
      [220.0, 261.63, 349.23], // F major
    ];

    // Bright catchy melody (MIDI notes -> Hz; 0 = rest)
    const melody: number[] = [
      // Bar 0 (C)
      72, 0, 76, 0, 79, 0, 76, 74, 72, 0, 67, 0, 72, 74, 76, 0,
      // Bar 1 (G)
      74, 0, 79, 0, 83, 0, 79, 76, 74, 0, 71, 0, 74, 76, 79, 0,
      // Bar 2 (Am)
      81, 0, 76, 0, 72, 0, 76, 79, 81, 0, 79, 0, 76, 74, 72, 0,
      // Bar 3 (F -> turn)
      77, 0, 72, 0, 69, 0, 72, 77, 79, 0, 76, 0, 74, 0, 71, 0,
    ];
    const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

    // 1. Soft sunny chord pad at bar start & beat 8
    if (beatInBar === 0 || beatInBar === 8) {
      for (const freq of padNotes[bar]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.08, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.95);
      }
    }

    // 2. Bouncy bassline on 8th beats
    if (beatInBar % 4 === 0 || beatInBar === 10 || beatInBar === 14) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const octaveBoost = beatInBar === 10 ? 2 : 1;
      osc.frequency.setValueAtTime(bassFreq * 0.5 * octaveBoost, now);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    // 3. Cheerful lead melody
    const note = melody[step];
    if (note > 0) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(midiToHz(note), now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.22);
    }

    // 4. Crisp arcade kick drum on 0, 4, 8, 12
    if (beatInBar % 4 === 0) {
      const kick = ctx.createOscillator();
      const g = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(145, now);
      kick.frequency.exponentialRampToValueAtTime(42, now + 0.1);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      kick.connect(g);
      g.connect(out);
      kick.start(now);
      kick.stop(now + 0.13);
    }

    // 5. Light crisp hi-hat on off-beats
    if (beatInBar % 2 === 1) {
      const bufLen = Math.floor(ctx.sampleRate * 0.035);
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6500;
      const g = ctx.createGain();
      g.gain.value = 0.07;
      src.connect(hp);
      hp.connect(g);
      g.connect(out);
      src.start(now);
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  public playJump(isDouble = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isDouble ? 'triangle' : 'sine';
    const startFreq = isDouble ? 360 : 210;
    const endFreq = isDouble ? 740 : 490;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.14);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playLand(intensity = 0.5): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
    gain.gain.setValueAtTime(Math.min(0.12, 0.04 + intensity * 0.08), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playBounce(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.28);
    gain.gain.setValueAtTime(0.19, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playBoost(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.24);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playDash(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.18);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.15);
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playCoin(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastCoinAt < 1.2) {
      this.coinCombo = Math.min(8, this.coinCombo + 1);
    } else {
      this.coinCombo = 0;
    }
    this.lastCoinAt = now;
    const semi = [0, 2, 4, 5, 7, 9, 11, 12, 14][this.coinCombo];
    const base = 784 * Math.pow(2, semi / 12);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.setValueAtTime(base * 1.25, now + 0.055);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playCrumble(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.2);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playCheckpoint(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playOof(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.22);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playVictory(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
    const times = [0, 0.09, 0.18, 0.27, 0.42, 0.52, 0.65];
    melody.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + times[i];
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (i === melody.length - 1 ? 0.75 : 0.25));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + (i === melody.length - 1 ? 0.8 : 0.28));
    });
  }

  public playFirework(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.18);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }
}
