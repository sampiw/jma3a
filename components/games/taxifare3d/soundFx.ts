import { sound } from "@/lib/sound";

class TaxiFareSoundEngine {
  private ctx: AudioContext | null = null;
  private lastPropAt = 0;
  private lastSirenAt = 0;

  private getCtx(): AudioContext | null {
    if (sound.isMuted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        this.ctx = new Ctor();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = "triangle",
    gainPeak = 0.14,
    delay = 0
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gainPeak, t0 + Math.min(0.02, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  playPickup(isVip = false) {
    // Cheerful whistle + meter click!
    this.playTone(580, 920, 0.14, "sine", 0.16, 0);
    this.playTone(760, isVip ? 1320 : 1080, 0.18, "triangle", 0.16, 0.1);
    if (isVip) {
      this.playTone(1046, 1568, 0.22, "sine", 0.15, 0.2);
    }
  }

  playCashDropoff(isVip = false) {
    const notes = isVip ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.16, "triangle", 0.17, idx * 0.065);
    });
  }

  playFareHijack() {
    // Crunch impact + cheeky upward steal slide!
    this.playTone(165, 52, 0.24, "sawtooth", 0.22, 0);
    this.playTone(340, 980, 0.28, "square", 0.13, 0.06);
    this.playTone(880, 1240, 0.18, "triangle", 0.15, 0.22);
  }

  playHornTaunt() {
    // Iconic Moroccan Petit Taxi "Tat-Tat-Tata!" brass horn
    this.playTone(440, 435, 0.09, "sawtooth", 0.12, 0);
    this.playTone(554, 548, 0.09, "sawtooth", 0.1, 0);
    this.playTone(440, 435, 0.09, "sawtooth", 0.12, 0.12);
    this.playTone(554, 548, 0.18, "sawtooth", 0.12, 0.24);
  }

  playTurboBoost() {
    this.playTone(190, 660, 0.32, "sawtooth", 0.13, 0);
    this.playTone(320, 940, 0.28, "triangle", 0.11, 0.05);
  }

  playPropSmash() {
    const now = performance.now();
    if (now - this.lastPropAt < 110) return;
    this.lastPropAt = now;
    this.playTone(260, 95, 0.11, "square", 0.1, 0);
    this.playTone(620, 310, 0.08, "triangle", 0.09, 0.03);
  }

  playCoinGrab() {
    this.playTone(988, 1319, 0.13, "sine", 0.14, 0);
  }

  playPoliceSiren() {
    const now = performance.now();
    if (now - this.lastSirenAt < 850) return;
    this.lastSirenAt = now;
    this.playTone(660, 880, 0.22, "sine", 0.11, 0);
    this.playTone(880, 660, 0.22, "sine", 0.11, 0.23);
  }
}

export const taxiSfx = new TaxiFareSoundEngine();
