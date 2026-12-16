const files = [
  "night",
  "noura",
  "door",
  "spirit",
  "tread",
  "grit",
  "rush",
  "swish",
  "slam",
  "after",
  "counter",
  "bind",
  "duel",
  "courtyard",
] as const;
type Cue = (typeof files)[number];
const weights: Record<Cue, number> = {
  night: 0.23,
  noura: 1,
  door: 0.95,
  spirit: 1,
  tread: 0.15,
  grit: 0.15,
  rush: 0.29,
  swish: 0.125,
  slam: 0.44,
  after: 0.41,
  counter: 0.14,
  bind: 0.47,
  duel: 0.25,
  courtyard: 1.38,
};
export function sound() {
  let ctx: AudioContext | undefined,
    master: GainNode | undefined,
    monster: GainNode | undefined;
  let voice: AudioBufferSourceNode | undefined,
    mute = false,
    level = 35,
    serial = 0,
    fighting = false;
  let lastRoar = -10;
  const buffers = new Map<Cue, Promise<AudioBuffer | null>>();
  const loops = new Map<Cue, GainNode>();
  const tracks = files.map((name) =>
    fetch("/dar-night/" + name + ".mp3")
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null),
  );
  function mix() {
    if (!ctx) return;
    for (const [name, vol] of loops) {
      const target =
        name === "duel"
          ? fighting
            ? weights.duel
            : 0
          : weights[name] * (fighting ? 0.5 : 1);
      vol.gain.setTargetAtTime(target, ctx.currentTime, 0.37);
    }
  }
  function start() {
    if (!window.AudioContext) return;
    if (!ctx) {
      const c = (ctx = new AudioContext());
      const out = (master = c.createGain()),
        limiter = c.createDynamicsCompressor();
      out.gain.value = mute ? 0 : 1;
      limiter.threshold.value = -9;
      limiter.knee.value = 6;
      limiter.ratio.value = 9;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.19;
      out.connect(limiter).connect(c.destination);
      monster = c.createGain();
      monster.gain.value = level / 100;
      monster.connect(out);
      files.forEach((name, i) =>
        buffers.set(
          name,
          tracks[i].then((b) =>
            b ? c.decodeAudioData(b).catch(() => null) : null,
          ),
        ),
      );
      for (const name of ["night", "courtyard", "duel"] as const) {
        void buffers.get(name)?.then((buffer) => {
          if (!buffer || c.state === "closed") return;
          const loop = c.createBufferSource(),
            volume = c.createGain();
          loop.buffer = buffer;
          loop.loop = true;
          volume.gain.value = 0;
          loop.connect(volume).connect(out);
          loops.set(name, volume);
          mix();
          loop.start();
        });
      }
    }
    void ctx.resume().catch(() => {});
  }
  function cue(name: Cue, gain = 1, rate = 1, delay = 0) {
    const c = ctx,
      stamp = serial;
    if (!c || !master) return;
    const speech = name === "door" || name === "noura";
    if (name === "spirit") {
      if (c.currentTime - lastRoar < 3.7) return;
      lastRoar = c.currentTime;
    }
    const when = c.currentTime + delay;
    void buffers.get(name)?.then((buffer) => {
      if (
        !buffer ||
        !master ||
        !monster ||
        c.state === "closed" ||
        stamp !== serial ||
        (!speech && c.currentTime > when + 0.23)
      )
        return;
      const src = c.createBufferSource(),
        amp = c.createGain();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      amp.gain.value = gain * weights[name];
      src.connect(amp).connect(name === "spirit" ? monster : master);
      if (speech) {
        voice?.stop();
        voice = src;
      }
      src.start(Math.max(c.currentTime, when));
    });
  }
  function tone(
    f: number,
    to: number,
    seconds: number,
    amp = 0.12,
    delay = 0,
    kind: OscillatorType = "sine",
  ) {
    const c = ctx;
    if (!c || !master || mute) return;
    const t = c.currentTime + delay,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = kind;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(to, t + seconds);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp * 0.66, t + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + seconds + 0.01);
  }
  return {
    start,
    cue,
    tone,
    fight: (b: boolean) => {
      fighting = b;
      mix();
    },
    reset: () => {
      serial++;
      voice?.stop();
      lastRoar = -10;
      fighting = false;
      mix();
    },
    say: (n: number) => cue(n === 1 ? "noura" : n === 2 ? "door" : "spirit"),
    mute: (b: boolean) => {
      mute = b;
      if (master && ctx)
        master.gain.setTargetAtTime(b ? 0 : 1, ctx.currentTime, 0.012);
    },
    growl: (v: number) => {
      level = v;
      if (ctx && monster)
        monster.gain.setTargetAtTime(level / 100, ctx.currentTime, 0.02);
    },
    pause: () => void ctx?.suspend(),
    stop: () => {
      serial++;
      void ctx?.close();
    },
  };
}
