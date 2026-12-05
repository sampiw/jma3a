"use client";

import { RondaCalloutKind } from "@/games/ronda3d/types";

const MUTE_KEY = "jma3a_ronda3d_muted";

class RondaSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private initialized = false;

  private ensureInit() {
    if (this.initialized) return;
    this.initialized = true;
    if (typeof window !== "undefined") {
      try {
        this.muted = window.localStorage.getItem(MUTE_KEY) === "1";
      } catch {
        this.muted = false;
      }
    }
  }

  public isMuted(): boolean {
    this.ensureInit();
    return this.muted;
  }

  public setMuted(val: boolean) {
    this.ensureInit();
    this.muted = val;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(MUTE_KEY, val ? "1" : "0");
      } catch {
        // ignore storage restrictions
      }
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.isMuted());
    return this.muted;
  }

  private getCtx(): AudioContext | null {
    this.ensureInit();
    if (this.muted || typeof window === "undefined") return null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Crisp snapping card flick when selecting or throwing a card */
  public playCardFlick() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Paper snap noise
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.065);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(950, now + 0.06);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.062);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.065);

    // Subtle crisp wooden click
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.045);
    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.11, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  /** Heavy Moroccan café card-slam onto marble table */
  public playCardSlam(intensity = 1) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const power = Math.min(1.6, Math.max(0.6, intensity));

    // Low marble table thump
    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.setValueAtTime(145 * power, now);
    sub.frequency.exponentialRampToValueAtTime(44, now + 0.14);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.32 * power, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.17);

    // Crisp card slap transient
    const slap = ctx.createBufferSource();
    slap.buffer = this.createNoiseBuffer(ctx, 0.08);
    const hp = ctx.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.setValueAtTime(1750, now);
    hp.Q.value = 1.1;

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.28 * power, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    slap.connect(hp);
    hp.connect(sGain);
    sGain.connect(ctx.destination);
    slap.start(now);
    slap.stop(now + 0.08);
  }

  /** Rapid ascending card-sweep swoosh on capture / multi-card chain */
  public playChainSweep(cardCount: number) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const steps = Math.min(6, Math.max(2, cardCount));

    for (let i = 0; i < steps; i++) {
      const t = now + i * 0.055;
      // Paper zip
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.07);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1100 + i * 320, t);
      bp.frequency.exponentialRampToValueAtTime(2400 + i * 340, t + 0.065);
      bp.Q.value = 2.0;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);

      noise.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      noise.start(t);
      noise.stop(t + 0.072);

      // Golden chime sparkle per captured card
      const chime = ctx.createOscillator();
      chime.type = "triangle";
      const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      chime.frequency.setValueAtTime(notes[i % notes.length], t);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, t);
      cg.gain.linearRampToValueAtTime(0.09, t + 0.01);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

      chime.connect(cg);
      cg.connect(ctx.destination);
      chime.start(t);
      chime.stop(t + 0.17);
    }
  }

  /** Celebratory Moroccan brass + darbuka percussion hit for Ronda/Tringa/Este/Missa */
  public playCallout(kind: RondaCalloutKind) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Darbuka Dum + Tak rhythm
    const hits: Array<{ offset: number; freq: number; endFreq: number; vol: number }> =
      kind === "TRINGA" || kind === "TRIPLE_ESTE" || kind === "DOUBLE_ESTE"
        ? [
            { offset: 0, freq: 135, endFreq: 52, vol: 0.36 },
            { offset: 0.09, freq: 420, endFreq: 210, vol: 0.22 },
            { offset: 0.18, freq: 145, endFreq: 55, vol: 0.34 },
            { offset: 0.27, freq: 490, endFreq: 260, vol: 0.24 },
          ]
        : [
            { offset: 0, freq: 130, endFreq: 54, vol: 0.3 },
            { offset: 0.1, freq: 410, endFreq: 220, vol: 0.2 },
          ];

    for (const h of hits) {
      const t = now + h.offset;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(h.freq, t);
      osc.frequency.exponentialRampToValueAtTime(h.endFreq, t + 0.11);
      const g = ctx.createGain();
      g.gain.setValueAtTime(h.vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.14);
    }

    // Celebratory Andalusian-Moroccan brass/oud chord
    const chord =
      kind === "TRINGA" || kind === "TRIPLE_ESTE"
        ? [440, 554.37, 659.25, 880, 1108.73]
        : kind === "DOUBLE_ESTE"
          ? [392, 493.88, 587.33, 783.99]
          : kind === "MISSA"
            ? [523.25, 659.25, 783.99, 1046.5]
            : [440, 554.37, 659.25, 880];

    chord.forEach((freq, idx) => {
      const t = now + 0.03 + idx * 0.045;
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? "sawtooth" : "triangle";

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(2200, t);
      lp.frequency.exponentialRampToValueAtTime(900, t + 0.42);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

      osc.frequency.setValueAtTime(freq, t);
      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  /** Victory royal fanfare */
  public playVictory() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const melody = [
      { f: 523.25, t: 0, d: 0.16 },
      { f: 659.25, t: 0.14, d: 0.16 },
      { f: 783.99, t: 0.28, d: 0.16 },
      { f: 1046.5, t: 0.44, d: 0.52 },
      { f: 880.0, t: 0.56, d: 0.4 },
      { f: 1046.5, t: 0.72, d: 0.65 },
    ];

    for (const n of melody) {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(n.f, now + n.t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + n.t);
      g.gain.linearRampToValueAtTime(0.16, now + n.t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    }
  }
}

export const rondaSound = new RondaSoundEngine();
