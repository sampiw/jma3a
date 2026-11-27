/**
 * Spatial Procedural Web Audio Synthesizer for Splat 3D: Medina Paintball
 * Tactile pneumatic CO2 markers, wet paint splats, paint bombs, stone courtyard footsteps,
 * hitmarkers, elimination chimes, and arena audio — zero external audio downloads.
 */

export type SplatSoundWeapon = "MARKER" | "SPLATTER" | "LONGSHOT";

const MAX_AUDIBLE_DIST = 55;
const FULL_GAIN_DIST = 2.2;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function jitter(base: number, amount = 0.05): number {
  return base * (1 + (Math.random() * 2 - 1) * amount);
}

export class SplatSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlocked = false;
  private volume = 0.85;
  private lastFootstepAt = 0;

  /**
   * Unlock and warm up the Web Audio context. Safe to call from any user gesture or SSR.
   */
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

  public getVolume(): number {
    return this.volume;
  }

  /**
   * Smooth distance rolloff from 0..55m (returns 1.0 for local player / dist <= 0).
   */
  public computeGain(dist: number): number {
    if (!Number.isFinite(dist) || dist <= FULL_GAIN_DIST) return 1.0;
    if (dist >= MAX_AUDIBLE_DIST) return 0.0;
    const t = (dist - FULL_GAIN_DIST) / (MAX_AUDIBLE_DIST - FULL_GAIN_DIST);
    // Smooth perceptual rolloff with a natural courtyard tail
    const linear = 1 - t;
    return linear * linear * (0.35 + 0.65 * linear);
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
      // Ignore unsupported / blocked vibration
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
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        const ctx = new AudioCtx();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -10;
        compressor.knee.value = 18;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.12;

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

    if (!this.noiseBuffer) {
      const sr = this.ctx.sampleRate;
      const len = Math.max(1, Math.floor(sr * 0.65));
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      // Slightly shaped white noise for crisp pneumatic & liquid synthesis
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    return this.ctx;
  }

  private getOutputNode(): AudioNode | null {
    if (this.muted || this.volume <= 0.001) return null;
    const ctx = this.ensureCtx(true);
    if (!ctx || !this.masterGain) return null;
    return this.masterGain;
  }

  private playNoiseBurst(
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    gainPeak: number,
    attackSec = 0.002
  ): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx || !this.noiseBuffer || gainPeak <= 0.001) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    // Random offset into buffer avoids repetitive phase artifacts on rapid fire
    const maxOffset = Math.max(0, this.noiseBuffer.duration - duration - 0.02);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(attackSec, duration * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    src.start(startTime, offset, duration + 0.015);
    src.stop(startTime + duration + 0.015);
  }

  private playTone(
    startTime: number,
    duration: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    attackSec = 0.002,
    lowpassHz?: number
  ): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx || gainPeak <= 0.001) return;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(attackSec, duration * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    if (lowpassHz) {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(lowpassHz, startTime);
      osc.connect(lp);
      lp.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(out);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  /**
   * Punchy, tactile pneumatic CO2 paintball marker shots.
   */
  public playMarkerShot(weapon: SplatSoundWeapon, dist = 0): void {
    const atten = this.computeGain(dist);
    if (atten <= 0.01) return;
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    const isLocal = dist <= 0.5;

    if (weapon === "MARKER") {
      if (isLocal) this.haptic(6);
      // Crisp pneumatic CO2 thwip-pop: short bandpass air puff + 190->85Hz solenoid pop
      this.playNoiseBurst(
        now,
        0.052,
        "bandpass",
        jitter(2650, 0.06),
        jitter(1050, 0.06),
        2.3,
        0.34 * atten,
        0.0015
      );
      this.playTone(
        now,
        0.058,
        "triangle",
        jitter(190, 0.04),
        jitter(85, 0.04),
        0.32 * atten,
        0.0015,
        700
      );
      // Subtle bolt-click mechanical transient
      this.playTone(
        now,
        0.016,
        "sine",
        jitter(960, 0.05),
        jitter(380, 0.05),
        0.11 * atten,
        0.001
      );
    } else if (weapon === "SPLATTER") {
      if (isLocal) this.haptic(16);
      // Chunky multi-pop air burst + heavy pneumatic canister thump
      this.playTone(
        now,
        0.145,
        "triangle",
        jitter(165, 0.04),
        jitter(48, 0.04),
        0.48 * atten,
        0.002,
        480
      );
      this.playNoiseBurst(
        now,
        0.13,
        "bandpass",
        jitter(1750, 0.06),
        jitter(390, 0.06),
        1.4,
        0.42 * atten,
        0.002
      );
      // 3 staggered multi-pellet air pops
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.016;
        this.playTone(
          t,
          0.04,
          "sine",
          jitter(260 - i * 28, 0.06),
          jitter(92, 0.05),
          0.18 * atten,
          0.0015
        );
      }
      this.playNoiseBurst(now + 0.01, 0.065, "highpass", 1900, 750, 1.0, 0.18 * atten, 0.002);
    } else {
      // LONGSHOT: high-pressure pressurized crack-whip
      if (isLocal) this.haptic(18);
      // High-pressure supersonic air crack
      this.playNoiseBurst(
        now,
        0.088,
        "highpass",
        jitter(4100, 0.05),
        jitter(1150, 0.05),
        1.1,
        0.38 * atten,
        0.001
      );
      // Pressurized whip snap
      this.playTone(
        now,
        0.068,
        "triangle",
        jitter(1420, 0.04),
        jitter(210, 0.05),
        0.26 * atten,
        0.001
      );
      // Deep barrel pressure chamber kick
      this.playTone(
        now,
        0.14,
        "sine",
        jitter(235, 0.04),
        jitter(58, 0.04),
        0.42 * atten,
        0.002
      );
      // Pneumatic valve vent tail
      this.playNoiseBurst(now + 0.045, 0.11, "bandpass", 2400, 820, 2.8, 0.14 * atten, 0.008);
    }
  }

  /**
   * Wet bubbly paintball splat impact.
   */
  public playPaintSplat(dist = 0, big = false): void {
    const atten = this.computeGain(dist);
    if (atten <= 0.01) return;
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    const scale = big ? 1.35 : 1.0;

    // Wet burst noise
    this.playNoiseBurst(
      now,
      big ? 0.14 : 0.085,
      "bandpass",
      jitter(big ? 1500 : 2100, 0.12),
      jitter(420, 0.1),
      2.6,
      0.28 * atten * scale,
      0.002
    );

    // Low wet slap
    this.playTone(
      now,
      big ? 0.11 : 0.065,
      "sine",
      jitter(big ? 145 : 185, 0.08),
      jitter(54, 0.08),
      0.22 * atten * scale,
      0.002
    );

    // Bubbly liquid squelch upward chirp
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const f0 = jitter(big ? 240 : 320, 0.12);
    const fPeak = jitter(big ? 680 : 880, 0.12);
    const dur = big ? 0.095 : 0.06;
    osc.frequency.setValueAtTime(f0, now + 0.008);
    osc.frequency.exponentialRampToValueAtTime(fPeak, now + 0.008 + dur * 0.55);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.72, now + 0.008 + dur);

    gain.gain.setValueAtTime(0.0001, now + 0.008);
    gain.gain.linearRampToValueAtTime(0.16 * atten * scale, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.008 + dur);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now + 0.008);
    osc.stop(now + 0.02 + dur);

    if (big) {
      // Secondary droplet pop
      this.playTone(
        now + 0.042,
        0.055,
        "sine",
        jitter(420, 0.12),
        jitter(1040, 0.12),
        0.13 * atten,
        0.004
      );
    }
  }

  /**
   * Paint bomb throw swoosh + whistling arc.
   */
  public playPaintBombThrow(dist = 0): void {
    const atten = this.computeGain(dist);
    if (atten <= 0.01) return;
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    if (dist <= 0.5) this.haptic(10);

    // Arm whoosh
    this.playNoiseBurst(now, 0.19, "bandpass", 480, 1450, 1.8, 0.24 * atten, 0.03);
    // Canister air whistle
    this.playTone(now + 0.02, 0.24, "sine", 740, 440, 0.11 * atten, 0.035);
  }

  /**
   * Paint bomb detonation — juicy bass splash boom + cascading splatter droplets!
   */
  public playPaintBombExplode(dist = 0): void {
    const atten = this.computeGain(dist);
    if (atten <= 0.01) return;
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    if (dist < 14) this.haptic([24, 18, 32]);

    // Deep pressurized bass boom
    this.playTone(now, 0.34, "sine", 148, 34, 0.54 * atten, 0.003);
    this.playTone(now, 0.24, "triangle", 220, 52, 0.28 * atten, 0.002, 650);

    // Wide liquid splash wave
    this.playNoiseBurst(now, 0.36, "lowpass", 2900, 240, 1.1, 0.44 * atten, 0.004);
    this.playNoiseBurst(now + 0.02, 0.28, "bandpass", 1600, 480, 2.2, 0.26 * atten, 0.008);

    // Cascading bubbly droplets
    const dropTimes = [0.045, 0.09, 0.14, 0.195];
    for (let i = 0; i < dropTimes.length; i++) {
      const t = now + dropTimes[i];
      const baseF = jitter(290 + i * 75, 0.14);
      this.playTone(t, 0.055, "sine", baseF, baseF * 2.15, (0.14 - i * 0.02) * atten, 0.003);
    }
  }

  /**
   * Ultra-crisp tactile hitmarker tick (distinct harmonic dink on headshots).
   */
  public playHitmarker(headshot = false): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    if (headshot) {
      this.haptic(14);
      // Crisp bright dual-bell headshot dink
      this.playTone(now, 0.055, "triangle", 1840, 2320, 0.28, 0.001);
      this.playTone(now + 0.012, 0.085, "sine", 2680, 2120, 0.22, 0.001);
      this.playNoiseBurst(now, 0.018, "highpass", 4200, 2800, 1.0, 0.14, 0.001);
    } else {
      this.haptic(5);
      // Super snappy tactile tick
      this.playTone(now, 0.032, "triangle", 1360, 740, 0.2, 0.001);
      this.playNoiseBurst(now, 0.014, "bandpass", 3400, 2100, 2.0, 0.11, 0.001);
    }
  }

  /**
   * Ascending harmonic chime on tagging/eliminating an opponent (escalates with streak).
   */
  public playElimination(streak = 1): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    this.haptic([14, 24, 22]);

    // Shift root upward by semitones for multi-tag streaks (1..6)
    const clampedStreak = clamp(Math.floor(streak), 1, 6);
    const semis = (clampedStreak - 1) * 2;
    const root = 523.25 * Math.pow(2, semis / 12); // C5 upward
    const intervals = clampedStreak >= 3 ? [1, 1.25, 1.5, 2.0] : [1, 1.25, 1.5];

    for (let i = 0; i < intervals.length; i++) {
      const t = now + i * 0.052;
      const freq = root * intervals[i];
      this.playTone(t, 0.2, "sine", freq, freq * 1.005, 0.22, 0.004);
      this.playTone(t, 0.13, "triangle", freq * 2, freq * 2, 0.06, 0.003, 4500);
    }
  }

  /**
   * Muted muffled thud + wet paint visor slap when local player takes damage.
   */
  public playDamageTaken(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    this.haptic(18);
    this.playTone(now, 0.11, "sine", 118, 44, 0.34, 0.002, 260);
    this.playNoiseBurst(now, 0.09, "bandpass", 1150, 320, 2.2, 0.24, 0.002);
  }

  /**
   * Mechanical paintball hopper rattle + CO2 chamber lock click.
   */
  public playReload(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    // Hopper paintball rattle clacks
    const clacks = [0.0, 0.065, 0.13, 0.205, 0.27];
    for (let i = 0; i < clacks.length; i++) {
      const t = now + clacks[i];
      this.playNoiseBurst(
        t,
        0.026,
        "bandpass",
        jitter(1900 + i * 140, 0.1),
        jitter(900, 0.1),
        4.0,
        0.13,
        0.002
      );
      this.playTone(t, 0.022, "triangle", jitter(540 + i * 35, 0.1), 280, 0.08, 0.001);
    }

    // Latch click + tiny CO2 repressurization hiss
    this.playTone(now + 0.38, 0.03, "square", 1450, 620, 0.11, 0.001, 2400);
    this.playNoiseBurst(now + 0.42, 0.1, "highpass", 3600, 1800, 1.2, 0.1, 0.008);
  }

  /**
   * Dry mechanical trigger click when hopper is empty.
   */
  public playEmptyClick(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    this.playTone(now, 0.018, "triangle", 2150, 880, 0.15, 0.001);
    this.playNoiseBurst(now, 0.015, "bandpass", 3100, 1400, 3.2, 0.1, 0.001);
  }

  /**
   * Subtle Moroccan stone-courtyard footsteps.
   */
  public playFootstep(sprint = false): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const nowMs = performance.now();
    const minInterval = sprint ? 210 : 320;
    if (nowMs - this.lastFootstepAt < minInterval) return;
    this.lastFootstepAt = nowMs;

    const now = ctx.currentTime;
    const gain = sprint ? 0.11 : 0.07;
    this.playNoiseBurst(
      now,
      sprint ? 0.036 : 0.028,
      "bandpass",
      jitter(sprint ? 780 : 620, 0.14),
      jitter(240, 0.12),
      1.9,
      gain,
      0.002
    );
    this.playTone(now, 0.028, "sine", jitter(135, 0.1), 58, gain * 0.85, 0.002);
  }

  public playJump(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    this.playNoiseBurst(now, 0.055, "bandpass", 420, 1280, 1.6, 0.11, 0.005);
    this.playTone(now, 0.07, "sine", 165, 320, 0.09, 0.004);
  }

  public playLand(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    this.playTone(now, 0.072, "sine", 122, 46, 0.2, 0.002, 260);
    this.playNoiseBurst(now, 0.05, "lowpass", 920, 220, 1.2, 0.13, 0.002);
  }

  /**
   * Central Neon Beacon capture tick.
   */
  public playBeaconTick(friendly = true): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    if (friendly) {
      this.playTone(now, 0.12, "sine", 587.33, 587.33, 0.14, 0.004);
      this.playTone(now + 0.055, 0.14, "sine", 880, 880, 0.12, 0.004);
    } else {
      this.playTone(now, 0.13, "triangle", 311.13, 261.63, 0.14, 0.004, 1200);
    }
  }

  /**
   * Pickup pad chime (paint refill / health / speed boost).
   */
  public playPickup(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    this.haptic(10);
    const notes = [587.33, 880, 1174.66];
    for (let i = 0; i < notes.length; i++) {
      this.playTone(now + i * 0.045, 0.13, "triangle", notes[i], notes[i], 0.16, 0.003);
    }
  }

  /**
   * Match start countdown tick / GO! fanfare.
   */
  public playCountdown(go = false): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    if (!go) {
      this.playTone(now, 0.14, "triangle", 440, 440, 0.2, 0.004, 1800);
      this.playTone(now, 0.12, "sine", 880, 880, 0.08, 0.004);
    } else {
      this.haptic([16, 20, 28]);
      const chord = [587.33, 880, 1174.66];
      for (const f of chord) {
        this.playTone(now, 0.36, "triangle", f, f * 1.01, 0.18, 0.006, 3600);
      }
    }
  }

  /**
   * End-of-match victory fanfare or defeat cadence.
   */
  public playVictory(won = true): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    if (won) {
      this.haptic([18, 30, 18, 30, 40]);
      const notes = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < notes.length; i++) {
        const t = now + i * 0.095;
        const dur = i === notes.length - 1 ? 0.52 : 0.22;
        this.playTone(t, dur, "triangle", notes[i], notes[i], 0.2, 0.006, 3800);
        this.playTone(t, dur, "sine", notes[i] * 0.5, notes[i] * 0.5, 0.12, 0.006);
      }
    } else {
      const notes = [440, 392, 349.23, 293.66];
      for (let i = 0; i < notes.length; i++) {
        const t = now + i * 0.12;
        const dur = i === notes.length - 1 ? 0.45 : 0.2;
        this.playTone(t, dur, "sine", notes[i], notes[i] * 0.99, 0.17, 0.008);
      }
    }
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.noiseBuffer = null;
    }
  }
}

export const splatSound = new SplatSoundEngine();
