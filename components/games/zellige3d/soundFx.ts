"use client";

/**
 * Procedural Moroccan Ceramic & Brass WebAudio Foley Engine for Zellige 3D.
 * Zero external audio assets needed — crisp porcelain clacks, brass tray chimes,
 * Hijaz scale combo chords, ceramic shatter bursts, and royal victory fanfare.
 */
class ZelligeSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public unlock(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) this.unlock();
    return this.ctx;
  }

  /** Crisp glazed-ceramic tile tap with porcelain body resonance */
  private triggerCeramicClick(
    ctx: AudioContext,
    startTime: number,
    pitchMult = 1.0,
    gainPeak = 0.22
  ): void {
    // 1. Short crisp noise transient (tile impact)
    const bufSize = Math.floor(ctx.sampleRate * 0.032);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.2));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(2400 * pitchMult, startTime);
    bp.Q.setValueAtTime(3.6, startTime);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(gainPeak * 1.15, startTime);
    nGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.03);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(startTime);

    // 2. Porcelain harmonic ping (two tuned resonant sine partials)
    const freqs = [1180 * pitchMult, 2680 * pitchMult];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, startTime);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, startTime + 0.085);

      const g = ctx.createGain();
      const peak = idx === 0 ? gainPeak * 0.45 : gainPeak * 0.22;
      g.gain.setValueAtTime(peak, startTime);
      g.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.085);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + 0.095);
    });
  }

  public playHoverChime(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1568, now); // G6
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playTileSelect(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.triggerCeramicClick(ctx, now, 1.15, 0.2);
  }

  /** Staggered cascade of glazed tiles flying onto the cedarwood pattern tray */
  public playTileDraft(count: number, tookFirstPlayer = false): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const n = Math.min(6, Math.max(1, count));
    for (let i = 0; i < n; i++) {
      this.triggerCeramicClick(
        ctx,
        now + i * 0.062,
        0.92 + i * 0.08,
        0.22
      );
    }
    if (tookFirstPlayer) {
      this.playFirstPlayerToken(0.14);
    }
  }

  /** Resonant Moroccan brass medallion chime */
  public playFirstPlayerToken(delaySec = 0): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delaySec;
    const partials = [880, 1318.5, 2217.5];
    partials.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09 / (idx + 1), t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.48 - idx * 0.08);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }

  /**
   * Ceramic wall placement lock-in + rising Moroccan Hijaz note scaled by points scored!
   */
  public playWallTileSnap(points: number, delaySec = 0): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delaySec;
    this.triggerCeramicClick(ctx, t, 1.0 + Math.min(0.45, points * 0.05), 0.26);

    // D Hijaz scale frequencies (D5, Eb5, F#5, G5, A5, Bb5, C#6, D6, F#6, A6)
    const hijaz = [
      587.33, 622.25, 739.99, 783.99, 880.0, 932.33, 1108.73, 1174.66, 1479.98,
      1760.0,
    ];
    const idx = Math.min(hijaz.length - 1, Math.max(0, points - 1));
    const freq = hijaz[idx];

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t + 0.02);

    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 1.5, t + 0.02);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(points >= 4 ? 0.16 : 0.11, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0008, t + (points >= 4 ? 0.45 : 0.28));

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(points >= 4 ? 0.07 : 0.03, t + 0.02);
    g2.gain.exponentialRampToValueAtTime(0.0008, t + 0.32);

    osc.connect(g);
    osc2.connect(g2);
    g.connect(ctx.destination);
    g2.connect(ctx.destination);
    osc.start(t + 0.015);
    osc2.start(t + 0.015);
    osc.stop(t + 0.5);
    osc2.stop(t + 0.36);
  }

  /** Ceramic shatter/crack crunch when tiles spill onto the broken floor tray */
  public playFloorShatter(count = 1, delaySec = 0): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delaySec;

    // Low dull ceramic thud + high glass/porcelain crackle shards
    const thud = ctx.createOscillator();
    thud.type = "sawtooth";
    thud.frequency.setValueAtTime(175, t);
    thud.frequency.exponentialRampToValueAtTime(58, t + 0.16);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.14, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    thud.connect(tg);
    tg.connect(ctx.destination);
    thud.start(t);
    thud.stop(t + 0.2);

    const shards = Math.min(5, Math.max(2, count + 1));
    for (let i = 0; i < shards; i++) {
      this.triggerCeramicClick(
        ctx,
        t + 0.03 + i * 0.035,
        1.5 + Math.random() * 0.8,
        0.13
      );
    }
  }

  public playTurnStart(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880.0]; // D5 - F#5 - A5
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now + i * 0.065);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.08, now + i * 0.065);
      g.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.065 + 0.26);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.28);
    });
  }

  public playVictoryFanfare(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const melody = [
      { f: 587.33, t: 0.0, d: 0.18 },
      { f: 739.99, t: 0.12, d: 0.18 },
      { f: 880.0, t: 0.24, d: 0.22 },
      { f: 1174.66, t: 0.38, d: 0.65 },
      { f: 1479.98, t: 0.42, d: 0.65 },
    ];
    melody.forEach((n) => {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(n.f, now + n.t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now + n.t);
      g.gain.exponentialRampToValueAtTime(0.0008, now + n.t + n.d);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.05);
    });
  }
}

export const zelligeSound = new ZelligeSoundEngine();
