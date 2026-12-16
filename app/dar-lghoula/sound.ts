const notes: Record<string, number[]> = {
  select: [587, 880],
  dash: [330, 118],
  strike: [660],
  bolt: [392, 784],
  surge: [196, 294, 587],
  vortex: [330, 494, 660, 988],
  meteor: [82, 123, 164],
  ward: [440, 550, 660, 880],
  impact: [96, 58],
  burst: [220, 330, 440, 660],
  bell: [277, 550, 823],
  hurt: [94, 61],
  kill: [147, 73],
  howl: [130, 97],
  down: [146, 110, 73],
  heal: [440, 660],
  echo: [494, 740],
  win: [294, 349, 440, 587, 880],
  loss: [220, 174, 146, 73],
};
export class NightSound {
  private ctx?: AudioContext;
  private master?: GainNode;
  private muted = false;
  private theme = "lobby";
  private beat = 0;
  private timer?: number;
  private last = new Map<string, number>();
  wake() {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.mute(this.muted);
      this.timer = window.setInterval(this.pulse, 270);
    }
    void this.ctx.resume().catch(() => {});
  }
  mute(value: boolean) {
    this.muted = value;
    if (this.ctx && this.master)
      this.master.gain.setTargetAtTime(
        value ? 0 : 0.48,
        this.ctx.currentTime,
        0.025,
      );
  }
  mode(phase: string) {
    this.theme = phase;
    this.beat = 0;
  }
  private pulse = () => {
    if (
      !this.ctx ||
      this.muted ||
      this.theme === "lobby" ||
      this.theme === "win" ||
      this.theme === "loss"
    )
      return;
    const i = this.beat++ % 16;
    if (i % 8 === 0)
      this.tone(i === 0 ? 73.42 : 55, 2.6, 0.145, 0, 0, 1, "sine");
    if (i % 4 === 0 || (this.theme === "boss" && i % 2 === 0))
      this.tone(139, 0.22, 0.21, 0, 0, 0.37, "sine");
    const note = [
      293.66, 0, 311, 440, 0, 392, 0, 0, 330, 0, 277, 0, 220, 233, 0, 0,
    ][i];
    if (note) this.tone(note, 0.75, 0.048, 0, Math.sin(i) * 0.6, 1, "triangle");
  };
  private tone(
    hz: number,
    len: number,
    amp: number,
    delay: number,
    pan: number,
    end: number,
    type: OscillatorType,
  ) {
    const c = this.ctx;
    if (!c || !this.master || this.muted || c.state !== "running") return;
    const t = c.currentTime + delay,
      o = c.createOscillator(),
      g = c.createGain(),
      p = c.createStereoPanner();
    o.type = type;
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(hz * end, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    p.pan.value = Math.max(-1, Math.min(1, pan));
    o.connect(g).connect(p).connect(this.master);
    o.start(t);
    o.stop(t + len + 0.01);
  }
  cue(kind: string, pan = 0) {
    const now = performance.now();
    if (now - (this.last.get(kind) ?? -1000) < 88) return;
    this.last.set(kind, now);
    const rush = ["dash", "hurt", "howl", "strike", "kill"].includes(kind);
    notes[kind]?.forEach((n, i) =>
      this.tone(
        n,
        rush ? 0.19 : 0.86,
        kind === "strike" ? 0.055 : 0.14,
        i * (rush ? 0.025 : 0.072),
        pan,
        rush ? 0.36 : 1,
        rush ? "triangle" : "sine",
      ),
    );
    if (kind === "burst" || kind === "hurt")
      this.tone(172, 0.36, 0.33, 0, pan, 0.2, "sine");
  }
  dispose() {
    clearInterval(this.timer);
    void this.ctx?.close();
  }
}
