import { words, type Line } from "./lines";
const scores = {
  nightwind: 0.61,
  lastbreath: 0.72,
  unravel: 0.79,
  falseclaw: 0.9,
  kindle: 0.68,
  splitwax: 0.82,
  douse: 0.84,
  bloodburst: 0.62,
  snuff: 0.86,
  claws: 0.7,
  prowl: 0.77,
  maul: 0.79,
  rekindle: 0.76,
  veil: 0.7,
  fracture: 0.81,
  razor: 0.76,
  crawl: 0.46,
  pounce: 0.41,
  chip: 0.56,
  drag: 0.74,
  castiron: 0.82,
  snap: 0.86,
  falliron: 0.8,
  hinge: 0.59,
  murmurs: 0.41,
  mirror: 0.52,
  volt: 0.42,
  shell: 0.29,
  pulse: 0.69,
  cut: 0.48,
  crumble: 0.61,
  ash: 0.65,
  ghost: 0.5,
  crown: 0.75,
  pact: 0.55,
  knock: 0.8,
};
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
type Sound = (typeof files)[number];
type Cue = Sound | `r-${Line | keyof typeof scores}`;
function weight(name: Cue) {
  if (name.startsWith("r-"))
    return scores[name.slice(2) as keyof typeof scores] ?? 1;
  return weights[name as Sound];
}
function isSpeech(name: Cue) {
  return name === "door" || name === "noura" || name.slice(2) in words;
}
const weights: Record<Sound, number> = {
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
    bed: GainNode | undefined,
    monster: GainNode | undefined;
  let voice: AudioBufferSourceNode | undefined,
    mute = false,
    level = 35,
    serial = 0,
    fighting = false,
    hushed = false;
  let lastRoar = -10,
    sequence = 0;
  function cancelSpeech() {
    sequence++;
    voice?.stop();
    voice = undefined;
    if (bed && ctx) {
      bed.gain.cancelScheduledValues(ctx.currentTime);
      bed.gain.setTargetAtTime(1, ctx.currentTime, 0.09);
    }
  }
  const buffers = new Map<Cue, Promise<AudioBuffer | null>>();
  const loops = new Map<Sound, GainNode>();
  const names: Cue[] = [
    ...files,
    ...[...Object.keys(words), ...Object.keys(scores)].map(
      (k) => `r-${k}` as Cue,
    ),
  ];
  const tracks = names.map((name) =>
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
      vol.gain.setTargetAtTime(
        hushed ? 0 : target,
        ctx.currentTime,
        hushed ? 0.16 : 0.37,
      );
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
      bed = c.createGain();
      bed.connect(out);
      monster = c.createGain();
      monster.gain.value = level / 100;
      monster.connect(bed);
      names.forEach((name, i) =>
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
          loop.connect(volume).connect(bed!);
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
    const speech = isSpeech(name);
    const token = speech ? ++sequence : sequence;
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
        !bed ||
        (speech && token !== sequence) ||
        c.state === "closed" ||
        stamp !== serial ||
        (!speech && c.currentTime > when + 0.23)
      )
        return;
      const src = c.createBufferSource(),
        amp = c.createGain();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      amp.gain.value = gain * weight(name);
      src
        .connect(amp)
        .connect(
          name === "spirit" || name === "r-prowl"
            ? monster
            : speech
              ? master
              : bed,
        );
      if (speech) {
        voice?.stop();
        voice = src;
        const now = c.currentTime;
        bed.gain.cancelScheduledValues(now);
        bed.gain.setTargetAtTime(0.44, now, 0.035);
        bed.gain.setTargetAtTime(1, now + buffer.duration / rate, 0.19);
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
    o.connect(g).connect(bed!);
    o.start(t);
    o.stop(t + seconds + 0.01);
  }
  return {
    start,
    cancelSpeech,
    cue,
    tone,
    hush: (b: boolean) => {
      if (hushed !== b) {
        hushed = b;
        mix();
      }
    },
    fight: (b: boolean) => {
      fighting = b;
      mix();
    },
    reset: () => {
      serial++;
      cancelSpeech();
      lastRoar = -10;
      fighting = false;
      hushed = false;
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
