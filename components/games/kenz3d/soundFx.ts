/**
 * Procedural Web Audio Synthesizer for كنز الجوهر 3D (Kenz 3D — Splendor Moroccan Bazaar).
 * Heavy porcelain/gemstone poker-chip clinks, velvet card snaps, golden chimes on purchase,
 * regal Moroccan Hijaz oud/brass fanfare on Royal Patron visit & victory.
 * Zero external assets, SSR-safe, strictly user-gesture guarded.
 */

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function jitter(base: number, pct = 0.03): number {
  return base * (1 + (Math.random() * 2 - 1) * pct);
}

export class KenzSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlocked = false;
  private volume = 0.82;

  public unlock(): void {
    this.unlocked = true;
    const ctx = this.ensureCtx(true);
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.syncMasterGain();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = clamp(vol, 0, 1);
    this.syncMasterGain();
  }

  public haptic(pattern: number | number[]): void {
    if (this.muted || !this.unlocked) return;
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    const activation = (
      navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }
    ).userActivation;
    if (activation && !activation.hasBeenActive) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore blocked vibration
    }
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : this.volume;
    try {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    } catch {
      this.masterGain.gain.value = target;
    }
  }

  private ensureCtx(fromGesture = false): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.unlocked && !fromGesture) return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -14;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 5;
        this.compressor.attack.value = 0.004;
        this.compressor.release.value = 0.14;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.compressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended" && fromGesture) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private playCeramicClink(ctx: AudioContext, startTime: number, pitchMult = 1, gainAmp = 0.28): void {
    if (!this.compressor) return;
    // Heavy gemstone/porcelain chip fundamental + crystalline overtones
    const freqs = [1480, 2940, 4420];
    const gains = [1.0, 0.55, 0.25];
    const decays = [0.065, 0.048, 0.032];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? "triangle" : "sine";
      const freq = jitter(f * pitchMult, 0.025);
      osc.frequency.setValueAtTime(freq, startTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, startTime + decays[idx]);

      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(gainAmp * gains[idx], startTime + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + decays[idx]);

      osc.connect(g);
      g.connect(this.compressor!);
      osc.start(startTime);
      osc.stop(startTime + decays[idx] + 0.01);
    });

    // Crisp transient click
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 3400 * pitchMult;
    bp.Q.value = 3.2;

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(gainAmp * 0.45, startTime);
    ng.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.016);

    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.compressor);
    noise.start(startTime);
    noise.stop(startTime + 0.022);
  }

  public playGemTap(slotIndex = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const pitch = 0.88 + slotIndex * 0.08;
    this.playCeramicClink(ctx, now, pitch, 0.26);
    this.haptic(10);
  }

  public playGemCollect(count = 3): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const n = clamp(count, 1, 3);
    for (let i = 0; i < n; i++) {
      this.playCeramicClink(ctx, now + i * 0.068, 0.95 + i * 0.14, 0.28);
    }
    this.haptic([12, 35, 16]);
  }

  public playGemDiscard(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    this.playCeramicClink(ctx, now, 0.78, 0.22);
    this.playCeramicClink(ctx, now + 0.055, 0.68, 0.18);
    this.haptic(12);
  }

  public playCardReserve(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.compressor || this.muted) return;
    const now = ctx.currentTime;

    // Velvet card slide whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.09);
    filter.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.compressor);
    noise.start(now);
    noise.stop(now + 0.12);

    // Metallic gold joker coin clink right after
    this.playCeramicClink(ctx, now + 0.075, 1.38, 0.24);
    this.haptic([10, 28, 18]);
  }

  public playCardBuy(points = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.compressor || this.muted) return;
    const now = ctx.currentTime;

    // Velvet snap + golden bazaar chime arpeggio
    this.playCeramicClink(ctx, now, 1.05, 0.2);

    const chord =
      points >= 3
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5] // C5 major 9 brilliance
        : points >= 1
          ? [523.25, 659.25, 783.99, 1046.5]
          : [440, 554.37, 659.25];

    chord.forEach((freq, i) => {
      const t = now + 0.04 + i * 0.055;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc2.type = "sine";
      osc.frequency.setValueAtTime(jitter(freq, 0.006), t);
      osc2.frequency.setValueAtTime(jitter(freq * 2, 0.006), t);

      const dur = points >= 2 ? 0.52 : 0.34;
      const amp = points >= 2 ? 0.18 : 0.14;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(amp, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(this.compressor!);
      osc.start(t);
      osc2.start(t);
      osc.stop(t + dur + 0.02);
      osc2.stop(t + dur + 0.02);
    });

    this.haptic(points >= 2 ? [18, 30, 28] : 18);
  }

  public playNobleVisit(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.compressor || this.muted) return;
    const now = ctx.currentTime;

    // Regal Moroccan Hijaz oud + brass shimmer chord
    const notes = [293.66, 369.99, 440, 587.33, 739.99, 880]; // D major/Hijaz regal flourish
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.072;
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = "sawtooth";
      sub.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      sub.frequency.setValueAtTime(freq * 0.5, t);

      lp.type = "lowpass";
      lp.frequency.setValueAtTime(2400, t);
      lp.frequency.exponentialRampToValueAtTime(750, t + 0.65);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);

      osc.connect(lp);
      sub.connect(lp);
      lp.connect(g);
      g.connect(this.compressor!);

      osc.start(t);
      sub.start(t);
      osc.stop(t + 0.76);
      sub.stop(t + 0.76);
    });

    this.haptic([24, 40, 32, 40, 40]);
  }

  public playFinalRound(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.compressor || this.muted) return;
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      const t = now + i * 0.14;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(g);
      g.connect(this.compressor!);
      osc.start(t);
      osc.stop(t + 0.58);
    });
    this.haptic([20, 60, 30]);
  }

  public playVictory(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.compressor || this.muted) return;
    const now = ctx.currentTime;
    const melody = [
      { f: 523.25, t: 0.0, d: 0.25 },
      { f: 659.25, t: 0.14, d: 0.25 },
      { f: 783.99, t: 0.28, d: 0.28 },
      { f: 1046.5, t: 0.44, d: 0.75 },
      { f: 783.99, t: 0.44, d: 0.72 },
      { f: 1318.5, t: 0.58, d: 0.85 },
    ];
    melody.forEach((n) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(n.f, now + n.t);
      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.linearRampToValueAtTime(0.18, now + n.t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
      osc.connect(g);
      g.connect(this.compressor!);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
    this.haptic([30, 50, 40, 50, 70]);
  }

  public playUiTap(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.compressor || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.032);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playError(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.compressor || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.14);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.17);
    this.haptic([18, 28, 18]);
  }
}

export const kenzSound = new KenzSoundEngine();
