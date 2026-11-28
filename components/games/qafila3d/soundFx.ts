/**
 * Procedural Web Audio Synthesizer for قافلة الأطلس 3D (Qafila 3D — Atlas Catan 3D).
 * Warm, tactile Moroccan board-game & Atlas caravan audio — wooden dice cup rattles,
 * zellige ceramic taps, stone road paving, timber villages, royal Kasbah fanfare,
 * marimba/oud harvests, desert reed bandit horns, brass souk bells, and coin jingles.
 * Zero external audio assets required; SSR-safe and strictly user-gesture guarded.
 */

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function jitter(base: number, amount = 0.03): number {
  return base * (1 + (Math.random() * 2 - 1) * amount);
}

export class QafilaSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlocked = false;
  private volume = 0.85;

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
   * User-gesture-guarded haptic feedback. Never invokes navigator.vibrate before
   * unlock() and confirmed browser userActivation.
   */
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

    if (!this.noiseBuffer) {
      const sr = this.ctx.sampleRate;
      const len = Math.max(1, Math.floor(sr * 0.75));
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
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

  // ---------------------------------------------------------------------------
  // Low-level procedural synthesis primitives
  // ---------------------------------------------------------------------------

  private playTone(
    startTime: number,
    duration: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    attackSec = 0.006,
    filterFreq?: number
  ): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx || gainPeak <= 0.0005) return;

    const osc = ctx.createOscillator();
    osc.type = type;
    const f0 = Math.max(24, freqStart);
    const f1 = Math.max(24, freqEnd);
    osc.frequency.setValueAtTime(f0, startTime);
    if (Math.abs(f1 - f0) > 0.1) {
      osc.frequency.exponentialRampToValueAtTime(f1, startTime + Math.max(0.01, duration));
    }

    const gain = ctx.createGain();
    const peakTime = startTime + Math.min(attackSec, duration * 0.45);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, peakTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    if (filterFreq && filterFreq > 40) {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(filterFreq, startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(out);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.025);
  }

  private playNoiseBurst(
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    gainPeak: number,
    attackSec = 0.003
  ): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx || !this.noiseBuffer || gainPeak <= 0.0005) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const maxOffset = Math.max(0, this.noiseBuffer.duration - duration - 0.02);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(Math.max(0.1, q), startTime);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, freqEnd),
      startTime + Math.max(0.01, duration)
    );

    const gain = ctx.createGain();
    const peakTime = startTime + Math.min(attackSec, duration * 0.4);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, peakTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    src.start(startTime, offset, duration + 0.02);
    src.stop(startTime + duration + 0.025);
  }

  /**
   * Warm Moroccan oud / plucked wooden string voice:
   * Triangle body + filtered sawtooth pluck transient that decays quickly into warm resonance.
   */
  private playOudPluck(startTime: number, freq: number, duration: number, gainPeak: number): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx || gainPeak <= 0.0005) return;

    const f = Math.max(55, freq);

    // String harmonic layer with dynamic lowpass pluck
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(f * 1.004, startTime);
    osc.frequency.exponentialRampToValueAtTime(f, startTime + 0.022);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.setValueAtTime(1.8, startTime);
    filter.frequency.setValueAtTime(Math.min(7200, f * 6.5), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(240, f * 1.45),
      startTime + Math.min(duration * 0.75, 0.24)
    );

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak * 0.58, startTime + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);

    // Warm hollow cedar body fundamental
    this.playTone(startTime, duration * 0.92, "triangle", f, f, gainPeak * 0.52, 0.005);
  }

  /**
   * Wooden marimba bar: crisp harmonic mallet tap + warm rounded fundamental.
   */
  private playMarimbaNote(
    startTime: number,
    freq: number,
    duration: number,
    gainPeak: number
  ): void {
    const f = Math.max(80, freq);
    this.playTone(startTime, duration, "sine", f, f, gainPeak * 0.78, 0.003);
    this.playTone(startTime, duration * 0.32, "triangle", f * 4, f * 3.96, gainPeak * 0.22, 0.002);
    this.playNoiseBurst(startTime, 0.014, "bandpass", f * 2.4, f * 1.5, 4.0, gainPeak * 0.14, 0.001);
  }

  /**
   * Warm Atlas brass horn / royal trumpet voice: detuned sawtooth pair through blooming lowpass.
   */
  private playBrassNote(
    startTime: number,
    freq: number,
    duration: number,
    gainPeak: number,
    attackSec = 0.032
  ): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx || gainPeak <= 0.0005) return;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.setValueAtTime(1.6, startTime);
    filter.frequency.setValueAtTime(Math.max(260, freq * 1.4), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.min(4800, freq * 5.2),
      startTime + Math.min(attackSec * 1.6, duration * 0.4)
    );
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(320, freq * 2.1),
      startTime + duration
    );

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + attackSec);
    gain.gain.setValueAtTime(gainPeak * 0.85, startTime + Math.max(attackSec, duration * 0.72));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    filter.connect(gain);
    gain.connect(out);

    const detunes = [-6, 6];
    for (const cents of detunes) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, startTime);
      osc.detune.setValueAtTime(cents, startTime);
      osc.connect(filter);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.03);
    }
  }

  /**
   * Moroccan souk brass bell: luminous fundamental with metallic inharmonic overtone partials.
   */
  private playBrassBell(startTime: number, freq: number, duration: number, gainPeak: number): void {
    this.playTone(startTime, duration, "sine", freq, freq, gainPeak * 0.65, 0.002);
    this.playTone(startTime, duration * 0.62, "sine", freq * 2.0, freq * 2.0, gainPeak * 0.24, 0.002);
    this.playTone(
      startTime,
      duration * 0.42,
      "triangle",
      freq * 2.756,
      freq * 2.75,
      gainPeak * 0.16,
      0.001
    );
    this.playTone(startTime, duration * 0.2, "sine", freq * 4.07, freq * 4.06, gainPeak * 0.08, 0.001);
  }

  /**
   * Bendir / hand-drum & heavy stone/wood thud primitive.
   */
  private playDrumHit(
    startTime: number,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number,
    slapGain = 0.14
  ): void {
    this.playTone(startTime, duration, "sine", freqStart, freqEnd, gainPeak, 0.003);
    this.playTone(
      startTime,
      duration * 0.55,
      "triangle",
      freqStart * 1.45,
      freqEnd * 1.15,
      gainPeak * 0.35,
      0.002
    );
    if (slapGain > 0.001) {
      this.playNoiseBurst(
        startTime,
        0.032,
        "bandpass",
        980,
        360,
        1.8,
        gainPeak * slapGain,
        0.001
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Game Sound Effects
  // ---------------------------------------------------------------------------

  /**
   * Crisp wooden dice cup rattle + 2 staggered oak table bounces.
   */
  public playDiceRoll(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;

    // 1. Wooden dice cup rattle (4 brisk internal clacks inside hollow wood cup)
    const rattleOffsets = [0, 0.044, 0.086, 0.132];
    rattleOffsets.forEach((off, idx) => {
      const t = now + off;
      const base = jitter(920 + idx * 140, 0.08);
      this.playNoiseBurst(t, 0.026, "bandpass", base * 1.7, base * 0.9, 5.2, 0.22 - idx * 0.02, 0.001);
      this.playTone(t, 0.03, "triangle", base * 0.65, base * 0.38, 0.12, 0.001);
    });

    // 2. Two staggered oak table bounces + soft final settle
    const bounce1 = now + 0.21;
    this.playDrumHit(bounce1, jitter(260, 0.05), jitter(135, 0.05), 0.095, 0.34, 0.45);
    this.playNoiseBurst(bounce1, 0.024, "bandpass", jitter(1950, 0.07), 1100, 3.6, 0.24, 0.001);
    this.playTone(bounce1, 0.032, "triangle", jitter(1420, 0.05), 760, 0.14, 0.001);

    const bounce2 = now + 0.335;
    this.playDrumHit(bounce2, jitter(235, 0.05), jitter(125, 0.05), 0.082, 0.28, 0.4);
    this.playNoiseBurst(bounce2, 0.022, "bandpass", jitter(2250, 0.07), 1250, 4.2, 0.2, 0.001);
    this.playTone(bounce2, 0.026, "triangle", jitter(1640, 0.05), 920, 0.11, 0.001);

    // Subtle tiny die settle click
    const settle = now + 0.425;
    this.playNoiseBurst(settle, 0.015, "bandpass", jitter(2500, 0.08), 1600, 4.5, 0.11, 0.001);

    this.haptic([12, 32, 14]);
  }

  /**
   * Warm ceramic/zellige tap when selecting a hex, vertex, or edge.
   */
  public playTileTap(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    const fCeramic = jitter(1760, 0.04);
    const fBody = jitter(470, 0.04);

    // Glazed zellige ping + terracotta resonance + tiny fingertip click
    this.playTone(now, 0.068, "sine", fCeramic, fCeramic * 0.84, 0.17, 0.002);
    this.playTone(now, 0.075, "triangle", fBody, fBody * 0.68, 0.2, 0.002);
    this.playNoiseBurst(now, 0.016, "bandpass", 2600, 1400, 3.5, 0.12, 0.001);

    this.haptic(8);
  }

  /**
   * Rhythmic stone-paving double-thud + caravan chime.
   */
  public playBuildRoad(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;

    // Two sandstone paving stones laid into place
    this.playDrumHit(now, 165, 86, 0.11, 0.36, 0.5);
    this.playNoiseBurst(now, 0.042, "bandpass", 1300, 520, 2.0, 0.18, 0.002);

    const t2 = now + 0.115;
    this.playDrumHit(t2, 195, 102, 0.12, 0.4, 0.55);
    this.playNoiseBurst(t2, 0.048, "bandpass", 1600, 620, 2.2, 0.2, 0.002);

    // Warm caravan brass/oud confirmation interval (D5 -> A5)
    this.playOudPluck(now + 0.16, 587.33, 0.28, 0.22);
    this.playBrassBell(now + 0.23, 880.0, 0.42, 0.16);

    this.haptic([18, 35, 22]);
  }

  /**
   * Warm timber + masonry pop + pleasant major triad bloom.
   */
  public playBuildVillage(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;

    // Timber knock + warm masonry thud
    this.playDrumHit(now, 210, 110, 0.11, 0.32, 0.35);
    this.playTone(now + 0.045, 0.075, "triangle", 410, 260, 0.22, 0.002);
    this.playNoiseBurst(now + 0.04, 0.03, "bandpass", 1500, 700, 2.4, 0.14, 0.001);

    // Warm D-major triad bloom (D4 - F#4 - A4 - D5)
    const notes = [293.66, 369.99, 440.0, 587.33];
    notes.forEach((freq, i) => {
      const t = now + 0.085 + i * 0.062;
      this.playOudPluck(t, freq, 0.42, 0.22);
      this.playMarimbaNote(t, freq * 2, 0.28, 0.1);
    });

    this.haptic([16, 26, 24]);
  }

  /**
   * Majestic deep drum thud + shimmering golden Moroccan arpeggio.
   */
  public playBuildKasbah(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;

    // Deep royal bendir/tabl foundation hit + second reinforcing beat
    this.playDrumHit(now, 108, 46, 0.34, 0.52, 0.35);
    this.playDrumHit(now + 0.15, 132, 58, 0.26, 0.36, 0.3);

    // Golden Moroccan royal arpeggio (D4 -> F#4 -> A4 -> C#5 -> D5 -> F#5 -> A5)
    const arp = [293.66, 369.99, 440.0, 554.37, 587.33, 739.99, 880.0];
    arp.forEach((freq, i) => {
      const t = now + 0.09 + i * 0.065;
      this.playOudPluck(t, freq, 0.56, 0.22);
      if (i >= 3) {
        this.playBrassBell(t + 0.01, freq * 2, 0.58, 0.11);
      }
    });

    // Warm resonant golden chord shimmer on peak
    const peak = now + 0.52;
    this.playBrassNote(peak, 587.33, 0.62, 0.16, 0.04);
    this.playBrassBell(peak + 0.03, 1174.66, 0.72, 0.16);

    this.haptic([28, 35, 18, 30, 36]);
  }

  /**
   * Sparkling ascending wooden marimba / oud-like pluck cascade (1-4 quick notes based on count).
   */
  public playHarvest(count = 1): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    const notesCount = clamp(Math.round(Number.isFinite(count) ? count : 1), 1, 4);
    const scale = [587.33, 659.25, 739.99, 880.0]; // D5, E5, F#5, A5

    for (let i = 0; i < notesCount; i++) {
      const t = now + i * 0.068;
      const f = jitter(scale[i], 0.012);
      this.playMarimbaNote(t, f, 0.26, 0.26);
      this.playOudPluck(t + 0.008, f * 0.5, 0.24, 0.14);
    }

    if (notesCount >= 3) {
      this.haptic([10, 24, 12]);
    } else {
      this.haptic(10);
    }
  }

  /**
   * Dramatic low desert reed/horn swell when a 7 is rolled or the Bandit moves.
   */
  public playBanditHorn(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;

    // Deep ominous desert drum pulse
    this.playDrumHit(now, 96, 44, 0.36, 0.42, 0.25);

    // Desert reed / ghaita horn swell with dramatic Hijaz half-step bend (Eb3 -> D3 over D2 drone)
    const droneFreq = 73.42; // D2
    this.playBrassNote(now + 0.02, droneFreq, 0.92, 0.22, 0.12);

    // Main reed voice with subtle vibrato and menacing pitch drop
    const reed1 = ctx.createOscillator();
    const reed2 = ctx.createOscillator();
    reed1.type = "sawtooth";
    reed2.type = "sawtooth";

    const fStart = 155.56; // Eb3
    const fEnd = 146.83; // D3
    reed1.frequency.setValueAtTime(fStart, now + 0.04);
    reed1.frequency.exponentialRampToValueAtTime(fEnd, now + 0.46);
    reed2.frequency.setValueAtTime(fStart * 1.007, now + 0.04);
    reed2.frequency.exponentialRampToValueAtTime(fEnd * 0.996, now + 0.46);

    // Subtle reed vibrato
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(5.4, now);
    lfoGain.gain.setValueAtTime(3.2, now);
    lfo.connect(lfoGain);
    lfoGain.connect(reed1.frequency);
    lfoGain.connect(reed2.frequency);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.Q.setValueAtTime(2.6, now);
    bandpass.frequency.setValueAtTime(420, now + 0.04);
    bandpass.frequency.exponentialRampToValueAtTime(920, now + 0.32);
    bandpass.frequency.exponentialRampToValueAtTime(480, now + 0.88);

    const hornGain = ctx.createGain();
    hornGain.gain.setValueAtTime(0.0001, now + 0.04);
    hornGain.gain.linearRampToValueAtTime(0.28, now + 0.22);
    hornGain.gain.setValueAtTime(0.24, now + 0.56);
    hornGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.92);

    reed1.connect(bandpass);
    reed2.connect(bandpass);
    bandpass.connect(hornGain);
    hornGain.connect(out);

    lfo.start(now + 0.04);
    reed1.start(now + 0.04);
    reed2.start(now + 0.04);
    lfo.stop(now + 0.96);
    reed1.stop(now + 0.96);
    reed2.stop(now + 0.96);

    // Desert wind breath accent
    this.playNoiseBurst(now + 0.05, 0.55, "bandpass", 650, 320, 2.2, 0.09, 0.1);

    this.haptic([40, 30, 52]);
  }

  /**
   * Cheeky quick pluck-swoosh when stealing a resource card.
   */
  public playSteal(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;

    // Silky pouch swipe swoosh
    this.playNoiseBurst(now, 0.14, "bandpass", 2800, 620, 2.4, 0.18, 0.015);
    // Cheeky minor-interval pizzicato snatch (F5 -> D5 -> A5 flick)
    this.playTone(now + 0.01, 0.11, "triangle", 698.46, 523.25, 0.22, 0.004);
    this.playOudPluck(now + 0.095, 880.0, 0.18, 0.22);

    this.haptic([14, 22, 18]);
  }

  /**
   * Inviting double brass bell ping for incoming/outgoing trade offers.
   */
  public playTradeOffer(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    this.playBrassBell(now, 880.0, 0.42, 0.24); // A5
    this.playBrassBell(now + 0.14, 1174.66, 0.54, 0.26); // D6

    this.haptic([10, 38, 12]);
  }

  /**
   * Celebratory gold-coin jingle + warm chord when a trade is accepted.
   */
  public playTradeAccepted(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;

    // Cascading golden dinar coin clinks
    const coinFreqs = [3520, 4186, 3951, 4698, 5274];
    coinFreqs.forEach((f, i) => {
      const t = now + i * 0.038;
      this.playTone(t, 0.13, "sine", jitter(f, 0.02), jitter(f * 0.99, 0.02), 0.12, 0.001);
      this.playTone(t, 0.07, "triangle", jitter(f * 1.48, 0.02), f * 1.45, 0.05, 0.001);
    });

    // Warm D-major 9th trade confirmation chord
    const chordStart = now + 0.14;
    const chord = [293.66, 369.99, 440.0, 587.33, 659.25];
    chord.forEach((f, idx) => {
      this.playOudPluck(chordStart + idx * 0.022, f, 0.56, 0.15);
    });
    this.playBrassBell(chordStart + 0.08, 1174.66, 0.52, 0.14);

    this.haptic([14, 24, 14, 24, 28]);
  }

  /**
   * Crisp parchment rustle + mystical shimmer chime when drawing/playing a Development Card.
   */
  public playDevCard(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;

    // Crisp scroll/parchment unfurl rustle
    this.playNoiseBurst(now, 0.12, "bandpass", 1700, 3400, 2.0, 0.16, 0.015);
    this.playNoiseBurst(now + 0.07, 0.11, "highpass", 2600, 1500, 1.4, 0.11, 0.012);

    // Mystical shimmer cascade (A5 -> C#6 -> E6 -> A6)
    const shimmer = [880.0, 1108.73, 1318.51, 1760.0];
    shimmer.forEach((f, i) => {
      const t = now + 0.1 + i * 0.058;
      this.playTone(t, 0.42, "sine", f, f * 1.003, 0.14 - i * 0.015, 0.008);
      this.playTone(t, 0.28, "triangle", f * 0.5, f * 0.5, 0.08, 0.006);
    });

    this.haptic([12, 28, 16]);
  }

  /**
   * Heroic 3-note brass fanfare for claiming Longest Road or Largest Army.
   */
  public playAwardClaimed(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;

    // Triumphant 3-note horn fanfare: D4 -> A4 -> D5 (held)
    this.playDrumHit(now, 128, 56, 0.2, 0.34, 0.3);
    this.playBrassNote(now, 293.66, 0.22, 0.24, 0.025);

    this.playDrumHit(now + 0.19, 140, 62, 0.2, 0.34, 0.3);
    this.playBrassNote(now + 0.19, 440.0, 0.24, 0.26, 0.025);

    const peak = now + 0.4;
    this.playDrumHit(peak, 116, 48, 0.38, 0.44, 0.35);
    this.playBrassNote(peak, 587.33, 0.72, 0.3, 0.032);
    this.playBrassNote(peak, 440.0, 0.72, 0.16, 0.038);
    this.playBrassBell(peak + 0.02, 1174.66, 0.78, 0.18);

    this.haptic([24, 30, 24, 30, 46]);
  }

  /**
   * Subtle gentle oud/marimba cue when it becomes the local player's turn.
   */
  public playTurnStart(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    this.playMarimbaNote(now, 440.0, 0.28, 0.2); // A4
    this.playOudPluck(now + 0.095, 587.33, 0.44, 0.2); // D5
    this.playMarimbaNote(now + 0.095, 587.33, 0.34, 0.14);

    this.haptic(12);
  }

  /**
   * Festive Moroccan royal fanfare on victory, or dignified desert sunset cadence on defeat.
   */
  public playVictory(won = true): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;

    if (won) {
      // Festive bendir drum groove
      const drumBeats = [0, 0.18, 0.34, 0.54, 0.72];
      drumBeats.forEach((off, i) => {
        this.playDrumHit(now + off, i % 2 === 0 ? 115 : 155, 52, 0.22, i === 4 ? 0.46 : 0.3, 0.35);
      });

      // Royal ascending brass & oud melody (D4 -> F#4 -> A4 -> D5 -> E5 -> F#5 -> A5)
      const fanfare: Array<[number, number, number]> = [
        [0.0, 293.66, 0.18],
        [0.14, 369.99, 0.18],
        [0.28, 440.0, 0.22],
        [0.44, 587.33, 0.28],
        [0.62, 659.25, 0.2],
        [0.74, 739.99, 0.82],
      ];
      for (const [off, freq, dur] of fanfare) {
        this.playBrassNote(now + off, freq, dur, 0.24, 0.025);
        this.playOudPluck(now + off, freq * 2, dur + 0.15, 0.14);
      }

      // Grand royal finish harmony + golden bells
      const finale = now + 0.74;
      this.playBrassNote(finale, 587.33, 0.85, 0.2, 0.03);
      this.playBrassNote(finale, 880.0, 0.85, 0.18, 0.035);
      this.playBrassBell(finale + 0.02, 1174.66, 0.9, 0.18);
      this.playBrassBell(finale + 0.12, 1479.98, 0.88, 0.16);
      this.playBrassBell(finale + 0.22, 1760.0, 0.92, 0.15);

      this.haptic([25, 35, 25, 35, 50, 40, 65]);
    } else {
      // Dignified, warm desert sunset oud cadence (A4 -> G4 -> F4 -> E4 -> D4)
      const cadence: Array<[number, number, number]> = [
        [0.0, 440.0, 0.36],
        [0.22, 392.0, 0.36],
        [0.44, 349.23, 0.38],
        [0.66, 329.63, 0.42],
        [0.9, 293.66, 0.78],
      ];
      for (const [off, freq, dur] of cadence) {
        this.playOudPluck(now + off, freq, dur, 0.22);
      }
      this.playTone(now + 0.9, 0.85, "triangle", 146.83, 146.83, 0.18, 0.04, 520);

      this.haptic([30, 40, 40]);
    }
  }

  /**
   * Soft low wooden knock for invalid placements or unavailable actions.
   */
  public playError(): void {
    const out = this.getOutputNode();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const now = ctx.currentTime;
    this.playTone(now, 0.085, "triangle", 190, 122, 0.26, 0.002, 620);
    this.playNoiseBurst(now, 0.022, "bandpass", 620, 280, 2.4, 0.12, 0.001);

    this.playTone(now + 0.095, 0.095, "triangle", 156, 98, 0.24, 0.002, 520);
    this.playNoiseBurst(now + 0.095, 0.024, "bandpass", 520, 240, 2.4, 0.1, 0.001);

    this.haptic([22, 28, 22]);
  }
}

export const qafilaSound = new QafilaSoundEngine();
