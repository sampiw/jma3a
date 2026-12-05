"use client";

import { Hez2CalloutKind } from "@/games/hez23d/types";

const MUTE_KEY = "jma3a_hez23d_muted";

class Hez2SoundEngine {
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

  /** Crisp snapping card flick when tapping a card */
  public playCardFlick() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.06);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2500, now);
    filter.frequency.exponentialRampToValueAtTime(980, now + 0.055);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.058);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.062);

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(170, now + 0.042);
    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.11, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.048);
  }

  /** Tactile Moroccan café card slam onto velvet/cedar table */
  public playCardSlam(intensity = 1) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const power = Math.min(1.65, Math.max(0.65, intensity));

    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.setValueAtTime(150 * power, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.32 * power, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.17);

    const slap = ctx.createBufferSource();
    slap.buffer = this.createNoiseBuffer(ctx, 0.08);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1800, now);
    bp.Q.value = 1.1;

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.28 * power, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    slap.connect(bp);
    bp.connect(sGain);
    sGain.connect(ctx.destination);
    slap.start(now);
    slap.stop(now + 0.082);
  }

  /** Multi-card rapid draw riffle (dramatic when drawing +2 / +4 / +6!) */
  public playDrawCards(count: number) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const steps = Math.min(8, Math.max(1, count));

    for (let i = 0; i < steps; i++) {
      const t = now + i * 0.065;
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.065);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1400 + i * 160, t);
      bp.frequency.exponentialRampToValueAtTime(2600, t + 0.06);
      bp.Q.value = 1.9;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.062);

      noise.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      noise.start(t);
      noise.stop(t + 0.066);
    }
  }

  /** Escalating fiery Hez 2 (+2 / +4 / +6 / +8) darbuka + brass shockwave */
  public playHezTwoBurst(stackCount: number) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const tier = Math.min(4, Math.max(1, Math.round(stackCount / 2)));
    const pitchBoost = 1 + (tier - 1) * 0.14;

    // Heavy darbuka double-hit
    const hits = [0, 0.085, 0.17];
    hits.forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      const base = (idx % 2 === 0 ? 155 : 440) * pitchBoost;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 0.36, t + 0.13);
      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.38 : 0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });

    // Dramatic brass sting
    const chord = [330, 415.3, 493.88, 659.25].map((f) => f * pitchBoost);
    chord.forEach((freq, i) => {
      const t = now + 0.02 + i * 0.035;
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, t);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1900, t);
      lp.frequency.exponentialRampToValueAtTime(520, t + 0.34);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** Punchy Moroccan "Seket / Stop!" block hit for Ace (1) */
  public playSkipGong() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    [520, 310].forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.62, t + 0.14);

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1400, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  /** Sparkling Moroccan qanun / oud arpeggio for Wild 7 suit change */
  public playSuitChangeChime() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880, 1108.73];

    notes.forEach((freq, i) => {
      const t = now + i * 0.045;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  public playCallout(kind: Hez2CalloutKind, stackCount = 2) {
    if (kind === "HEZ_TWO" || kind === "HEZ_CHAIN") {
      this.playHezTwoBurst(stackCount);
    } else if (kind === "SKIP_ONE") {
      this.playSkipGong();
    } else if (kind === "SUIT_CHANGE" || kind === "REVERSE_TEN" || kind === "DOUBLE_TWELVE") {
      this.playSuitChangeChime();
    } else if (kind === "HEZ_FORCED_DRAW") {
      this.playDrawCards(stackCount);
    } else if (kind === "ROUND_WIN") {
      this.playVictory();
    } else {
      this.playCardFlick();
    }
  }

  /** Crisp metallic brass Siniya & Atay glass clink when slamming the table! */
  public playTeaClink(intensity = 1) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.24, 0.14 * intensity);
    const freqs = [2480, 3310, 4180];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.032;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, t + 0.24);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol / (idx + 1), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  /** Celebratory Moroccan victory fanfare */
  public playVictory() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];

    fanfare.forEach((freq, i) => {
      const t = now + i * 0.09;
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? "triangle" : "sawtooth";
      osc.frequency.setValueAtTime(freq, t);

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(2400, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);

      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }
}

export const hez2Sound = new Hez2SoundEngine();
