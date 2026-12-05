"use client";

class RamiSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean) {
    this.muted = val;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = "triangle",
    gainPeak = 0.12,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(duration: number, gainPeak = 0.08, delay = 0, highpassHz = 1400) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.4));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(highpassHz, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public playCardSelect() {
    this.playTone(620, 0.055, "sine", 0.06, 0, 780);
  }

  public playCardDraw() {
    this.playNoiseBurst(0.075, 0.07, 0, 1800);
    this.playTone(340, 0.08, "triangle", 0.06, 0.01, 520);
  }

  public playCardDiscard() {
    this.playNoiseBurst(0.06, 0.09, 0, 900);
    this.playTone(230, 0.09, "sine", 0.09, 0, 130);
  }

  public playMeldLay() {
    this.playNoiseBurst(0.06, 0.08, 0, 1200);
    this.playTone(440, 0.14, "triangle", 0.09, 0.01);
    this.playTone(554.37, 0.16, "triangle", 0.09, 0.07);
    this.playTone(659.25, 0.22, "triangle", 0.1, 0.13);
  }

  public playTahbita71() {
    // Dramatic Moroccan brass chord + table slam thump for 71-point Tahbita!
    this.playTableSlam();
    const notes = [392, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.36, "triangle", 0.12, idx * 0.065);
      this.playTone(n * 2, 0.24, "sine", 0.045, idx * 0.065 + 0.02);
    });
  }

  public playTalaj() {
    this.playTone(587.33, 0.12, "sine", 0.09, 0);
    this.playTone(880, 0.18, "triangle", 0.09, 0.065);
  }

  public playJokerSwap() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.16, "sine", 0.1, idx * 0.045);
    });
  }

  public playRamiWin(isSec = false) {
    const scale = isSec
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
      : [440, 554.37, 659.25, 880, 1108.73];
    scale.forEach((n, idx) => {
      this.playTone(n, 0.42, "triangle", 0.13, idx * 0.08);
      this.playTone(n * 0.5, 0.35, "sine", 0.07, idx * 0.08);
    });
  }

  public playTableSlam() {
    // Deep café wood thud + brass Siniya & glass rattle clinks!
    this.playTone(135, 0.19, "sine", 0.22, 0, 44);
    this.playNoiseBurst(0.14, 0.14, 0, 520);
    this.playTone(1480, 0.09, "sine", 0.055, 0.05, 1620);
    this.playTone(1920, 0.1, "sine", 0.045, 0.1, 1740);
    this.playTone(1640, 0.08, "sine", 0.035, 0.16, 1510);
  }

  public playSipAtay() {
    // Warm Moroccan mint tea glass clink + gentle approving chime
    this.playTone(1380, 0.12, "sine", 0.065, 0, 1520);
    this.playTone(1860, 0.15, "sine", 0.045, 0.06, 1940);
    this.playTone(698.46, 0.18, "triangle", 0.04, 0.14, 783.99);
  }

  public playStaredownSting() {
    // Playful Moroccan café staredown eyebrow-raise sting!
    this.playTone(220, 0.22, "sawtooth", 0.05, 0, 207);
    this.playTone(329.63, 0.26, "triangle", 0.075, 0.05, 311.13);
    this.playTone(466.16, 0.3, "sine", 0.05, 0.1, 440);
  }

  public playHatPopBoing() {
    // Crisp comedy spring boing when Tarbouche/glasses pop into the air!
    this.playTone(260, 0.18, "sine", 0.085, 0, 680);
    this.playTone(540, 0.14, "triangle", 0.06, 0.08, 390);
  }

  public playEmoteClink() {
    this.playTone(1320, 0.12, "sine", 0.07, 0, 1480);
    this.playTone(1760, 0.14, "sine", 0.05, 0.055);
  }

  public playError() {
    this.playTone(190, 0.14, "sawtooth", 0.07, 0, 140);
  }
}

export const ramiSound = new RamiSoundEngine();
