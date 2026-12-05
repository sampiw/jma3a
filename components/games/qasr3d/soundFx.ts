/**
 * Procedural Web Audio Studio Foley for قصر المتاهة 3D (Qasr 3D — Quoridor Palace Duel).
 * Carved stone pawn steps, airy pawn-jump whoosh, heavy cedar-and-brass wall slam,
 * subtle wooden preview clicks, Moroccan oud/qanun danger tension chime, and victory fanfare.
 * Zero external audio assets; SSR-safe and strictly user-gesture guarded.
 */

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function jitter(base: number, pct = 0.035): number {
  return base * (1 + (Math.random() * 2 - 1) * pct);
}

export class QasrSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlocked = false;
  private volume = 0.85;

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

  public haptic(pattern: number | number[]): void {
    if (this.muted || !this.unlocked) return;
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
      return;
    }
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

  private ensureCtx(allowCreate = true): AudioContext | null {
    if (typeof window === "undefined") return null;

    if (!this.ctx && allowCreate) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        const ctx = new AudioCtx();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -12;
        compressor.knee.value = 18;
        compressor.ratio.value = 5;
        compressor.attack.value = 0.004;
        compressor.release.value = 0.14;

        const master = ctx.createGain();
        master.gain.value = this.muted ? 0 : this.volume;

        master.connect(compressor);
        compressor.connect(ctx.destination);

        this.ctx = ctx;
        this.masterGain = master;
        this.compressor = compressor;
      } catch {
        return null;
      }
    }

    if (!this.ctx) return null;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private ready(): { ctx: AudioContext; out: GainNode; now: number } | null {
    if (this.muted) return null;
    const ctx = this.ensureCtx(this.unlocked);
    if (!ctx || !this.masterGain) return null;
    return { ctx, out: this.masterGain, now: ctx.currentTime };
  }

  /**
   * Carved marble/stone pawn slide + crisp tactile landing thud.
   */
  public playPawnStep(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out, now } = r;

    // 1. Subtle stone slide friction
    const slideSrc = ctx.createBufferSource();
    slideSrc.buffer = this.getNoiseBuffer(ctx);
    const slideFilter = ctx.createBiquadFilter();
    slideFilter.type = "bandpass";
    slideFilter.frequency.setValueAtTime(1400, now);
    slideFilter.frequency.exponentialRampToValueAtTime(680, now + 0.08);
    slideFilter.Q.value = 2.6;

    const slideGain = ctx.createGain();
    slideGain.gain.setValueAtTime(0.001, now);
    slideGain.gain.linearRampToValueAtTime(0.09, now + 0.015);
    slideGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    slideSrc.connect(slideFilter);
    slideFilter.connect(slideGain);
    slideGain.connect(out);
    slideSrc.start(now);
    slideSrc.stop(now + 0.09);

    // 2. Resonant marble piece thud
    const thud = ctx.createOscillator();
    thud.type = "triangle";
    thud.frequency.setValueAtTime(jitter(240), now + 0.035);
    thud.frequency.exponentialRampToValueAtTime(92, now + 0.14);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.001, now + 0.035);
    thudGain.gain.linearRampToValueAtTime(0.28, now + 0.044);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    thud.connect(thudGain);
    thudGain.connect(out);
    thud.start(now + 0.035);
    thud.stop(now + 0.17);

    // 3. Crisp stone click harmonic
    const click = ctx.createOscillator();
    click.type = "sine";
    click.frequency.setValueAtTime(jitter(1180), now + 0.04);
    click.frequency.exponentialRampToValueAtTime(520, now + 0.09);

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.001, now + 0.04);
    clickGain.gain.linearRampToValueAtTime(0.11, now + 0.045);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    click.connect(clickGain);
    clickGain.connect(out);
    click.start(now + 0.04);
    click.stop(now + 0.1);

    this.haptic(14);
  }

  /**
   * Airy royal hop whoosh + resonant double stone landing for jumping over an opponent!
   */
  public playPawnJump(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out, now } = r;

    // 1. Rising/arcing airy whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(480, now);
    bp.frequency.exponentialRampToValueAtTime(1950, now + 0.11);
    bp.frequency.exponentialRampToValueAtTime(620, now + 0.24);
    bp.Q.value = 3.2;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.15, now + 0.09);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.26);

    // 2. Magical crystal shimmer chime
    const notes = [587.33, 880]; // D5 -> A5
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(jitter(freq, 0.015), t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.23);
    });

    // 3. Confident landing thud
    const thud = ctx.createOscillator();
    thud.type = "triangle";
    thud.frequency.setValueAtTime(290, now + 0.16);
    thud.frequency.exponentialRampToValueAtTime(84, now + 0.3);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.001, now + 0.16);
    tg.gain.linearRampToValueAtTime(0.32, now + 0.172);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.31);
    thud.connect(tg);
    tg.connect(out);
    thud.start(now + 0.16);
    thud.stop(now + 0.32);

    this.haptic([16, 28, 22]);
  }

  /**
   * Heavy Moroccan cedarwood-and-brass wall slam impact + dust crack + brass ring!
   */
  public playWallSlam(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out, now } = r;

    // 1. Deep sub-bass cedar slam impact
    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.22);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.46, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    sub.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 0.28);

    // 2. Crisp wooden/stone crunch burst
    const crack = ctx.createBufferSource();
    crack.buffer = this.getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(2600, now);
    lp.frequency.exponentialRampToValueAtTime(340, now + 0.14);

    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.001, now);
    cGain.gain.linearRampToValueAtTime(0.32, now + 0.005);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    crack.connect(lp);
    lp.connect(cGain);
    cGain.connect(out);
    crack.start(now);
    crack.stop(now + 0.16);

    // 3. Antique brass inlay metallic overtone
    const brassFreqs = [740, 1480 * 1.03];
    brassFreqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(jitter(f, 0.02), now + 0.01);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.001, now + 0.01);
      bg.gain.linearRampToValueAtTime(idx === 0 ? 0.11 : 0.06, now + 0.018);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(bg);
      bg.connect(out);
      osc.start(now + 0.01);
      osc.stop(now + 0.35);
    });

    this.haptic(34);
  }

  /**
   * Subtle crisp tactile click for wall preview selection / H-V rotation / tab switch.
   */
  public playWallPreview(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out, now } = r;

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(jitter(640), now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.06);

    this.haptic(8);
  }

  /**
   * Muted low wooden buzz when a previewed wall is illegal (e.g., traps a player).
   */
  public playErrorBlock(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out, now } = r;

    [165, 138].forEach((freq, i) => {
      const t = now + i * 0.08;
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, t);

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 520;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.1);
    });

    this.haptic([20, 35, 20]);
  }

  /**
   * Dramatic Moroccan Hijaz/oud tension chime when any player is <= 2 steps from winning!
   */
  public playDangerChime(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out, now } = r;

    // Hijaz-flavored minor-second suspense chord (D4 - Eb4 - F#4 - A4)
    const freqs = [293.66, 311.13, 369.99, 440.0];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  /**
   * Warm subtle brass bell ping when your turn starts.
   */
  public playTurnStart(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out, now } = r;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(659.25, now); // E5
    osc.frequency.setValueAtTime(880.0, now + 0.07); // A5

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  /**
   * Triumphant Moroccan Royal Palace victory fanfare!
   */
  public playVictory(iWon: boolean): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out, now } = r;

    const melody = iWon
      ? [392.0, 493.88, 587.33, 739.99, 783.99, 1174.66] // G4 B4 D5 F#5 G5 D6
      : [440.0, 392.0, 349.23, 329.63]; // Gentle cadence

    melody.forEach((freq, idx) => {
      const t = now + idx * (iWon ? 0.095 : 0.13);
      const dur = idx === melody.length - 1 ? 0.9 : 0.34;

      const osc1 = ctx.createOscillator();
      osc1.type = "triangle";
      osc1.frequency.setValueAtTime(freq, t);

      const osc2 = ctx.createOscillator();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(freq * 2, t);

      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(0.001, t);
      g1.gain.linearRampToValueAtTime(0.19, t + 0.016);
      g1.gain.exponentialRampToValueAtTime(0.001, t + dur);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.001, t);
      g2.gain.linearRampToValueAtTime(0.07, t + 0.016);
      g2.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.8);

      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(out);
      g2.connect(out);

      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + dur + 0.05);
      osc2.stop(t + dur + 0.05);
    });

    if (iWon) {
      this.haptic([24, 40, 24, 40, 50]);
    }
  }
}

export const qasrSound = new QasrSoundEngine();
