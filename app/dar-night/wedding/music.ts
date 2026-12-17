import { durations, lines, type Speech } from "./words";
import { combat } from "./game";
import type { World } from "./state";

const backing = ["feast", "chant", "hunt", "murmur"] as const;
type Track = (typeof backing)[number];
const existing = [
  "rush",
  "r-pulse",
  "r-cut",
  "r-volt",
  "r-crown",
  "r-ghost",
  "slam",
  "after",
  "tread",
  "r-knock",
  "r-crumble",
  "bind",
];
export function orchestra() {
  let c: AudioContext | undefined,
    master: GainNode,
    bed: GainNode,
    speech: AudioBufferSourceNode | undefined;
  let theme: HTMLAudioElement | undefined, themeGain: GainNode | undefined;
  const tracks = new Map<Track, GainNode>();
  const files = new Map<string, Promise<AudioBuffer | null>>();
  // Fetch the opening exchange while the player chooses a role. AudioContext
  // creation and playback still wait for a user gesture on mobile.
  const opening = new Map<string, Promise<ArrayBuffer | null>>();
  const download = (url: string) =>
    fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
  for (const line of ["welkom", "hungry", "secret", "past"]) {
    const url = "/dar-night/wedding/" + line + ".mp3";
    opening.set(url, download(url));
  }
  let speechEnd = 0;
  let voice = 0,
    serial = 0,
    run = -1,
    phase = "",
    last = 0,
    muted = false,
    volume = 0.53;
  function load(name: string, shared = false) {
    const context = c!;
    // The wedding caller's "rush" line shares its filename with the dash sound.
    const url = "/dar-night/" + (shared ? "" : "wedding/") + name + ".mp3";
    if (!files.has(url))
      files.set(
        url,
        (opening.get(url) ?? download(url))
          .then((buffer) => (buffer ? context.decodeAudioData(buffer) : null))
          .catch(() => null),
      );
    return files.get(url)!;
  }
  function play(name: string, v = 0.6, rate = 1, delay = 0, dialogue = false) {
    if (!c) return;
    const ctx = c,
      start = ctx.currentTime + delay,
      token = serial;
    void load(name, !dialogue && existing.includes(name)).then((buffer) => {
      if (
        !buffer ||
        ctx.state === "closed" ||
        (dialogue && token !== serial) ||
        (!dialogue && ctx.currentTime - start > 0.5)
      )
        return;
      const src = ctx.createBufferSource(),
        amp = ctx.createGain();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      amp.gain.value = v;
      let t = Math.max(ctx.currentTime, start);
      if (dialogue) {
        // Absorb small network delays without cutting off the greeting.
        if (phase === "hall" && speechEnd > t && speechEnd - t < 1.5)
          t = speechEnd + 0.08;
        else speech?.stop();
        speech = src;
        speechEnd = t + buffer.duration;
        bed.gain.cancelScheduledValues(t);
        bed.gain.setTargetAtTime(0.32, t, 0.044);
        bed.gain.setTargetAtTime(1, t + buffer.duration, 0.19);
      }
      src.connect(amp).connect(dialogue ? master : bed);
      src.start(t);
    });
  }
  function mix() {
    if (!c) return;
    const battle = combat(phase as World["phase"]);
    const targets = {
      murmur: phase === "hall" ? 0.42 : 0,
      feast: phase === "gift" ? 0.75 : 0,
      hunt: battle ? 0.99 : 0,
      chant: battle ? 0.52 : phase === "loss" ? 0.78 : 0,
    };
    themeGain?.gain.setTargetAtTime(
      ["", "hall", "win", "entrance"].includes(phase) ? volume * 1.35 : 0,
      c.currentTime,
      phase === "change" ? 0.026 : 0.41,
    );
    for (const [k, v] of tracks)
      v.gain.setTargetAtTime(
        volume * targets[k],
        c.currentTime,
        phase === "change" ? 0.035 : 0.38,
      );
  }
  function start() {
    if (!window.AudioContext) return;
    if (!c) {
      const ctx = (c = new AudioContext());
      master = ctx.createGain();
      bed = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -9;
      limiter.ratio.value = 8;
      limiter.release.value = 0.2;
      limiter.attack.value = 0.003;
      bed.connect(master);
      master.connect(limiter).connect(ctx.destination);
      master.gain.value = muted ? 0 : 1;
      theme = new Audio("/dar-night/wedding/noura.mp3");
      theme.loop = true;
      themeGain = ctx.createGain();
      ctx.createMediaElementSource(theme).connect(themeGain).connect(bed);
      mix();
      for (const k of backing)
        void load(k).then((b) => {
          if (!b || ctx.state === "closed") return;
          const src = ctx.createBufferSource(),
            gain = ctx.createGain();
          gain.gain.value = 0;
          src.buffer = b;
          src.loop = true;
          src.connect(gain).connect(bed);
          src.start();
          tracks.set(k, gain);
          mix();
        });
      for (const k of Object.keys(durations)) void load(k);
      for (const k of existing) void load(k, true);
    }
    void c.resume().catch(() => {});
    void theme?.play().catch(() => {});
  }
  function update(s: World) {
    if (!c) return;
    if (s.run !== run) {
      run = s.run;
      speechEnd = 0;
      last = 0;
      voice = 0;
      phase = "";
      serial++;
      speech?.stop();
    }
    if (s.phase !== phase) {
      phase = s.phase;
      mix();
      if (theme && (phase === "hall" || phase === "win"))
        theme.currentTime = phase === "win" ? 22.5 : 0;
      if (phase === "hall") play("zag", 0.52);
      if (phase === "change") play("reverse", 0.87);
      if (phase === "release") {
        play("coins", 0.84, 0.92, Math.max(0, 2.17 - s.age));
      }
      if (phase === "entrance") play("veilFX", 0.8);
      if (phase === "win") play("zag", 0.78);
    }
    if (s.voiceId !== voice && s.line) {
      serial++;
      voice = s.voiceId;
      const k = s.line as Speech;
      if (k in lines) play(k, 0.95, 1, 0, true);
    }
    for (const fx of s.fx)
      if (fx.id > last) {
        last = fx.id;
        const k = fx.kind;
        if (k === "echo" || k === "bolt" || k === "echoHit") {
          if (s.fx.some((f) => f.kind === k && f.t === fx.t && f.id < fx.id))
            continue;
        }
        if (k === "hit")
          play(
            fx.id % 2 ? "r-pulse" : "r-cut",
            0.55,
            0.94 + Math.random() * 0.17,
          );
        else if (k === "nova") play("r-crown", 0.73);
        else if (k === "dash") play("rush", 0.47);
        else if (k === "echo") play("bind", 0.6);
        else if (k === "bolt") play("r-volt", 0.4);
        else if (k === "link") play("r-ghost", 0.41);
        else if (k === "echoHit") play("veilFX", 0.62);
        else if (k === "shatter") play("r-crumble", 0.5);
        else if (k === "heal" || k === "revive") play("coins", 0.34);
        else play("slam", 0.41, 0.82);
      }
  }
  return {
    start,
    update,
    play,
    mute: (b: boolean) => {
      muted = b;
      if (c) master.gain.setTargetAtTime(b ? 0 : 1, c.currentTime, 0.012);
    },
    setMusic: (v: number) => {
      volume = v;
      mix();
    },
    pause: () => {
      theme?.pause();
      void c?.suspend();
    },
    close: () => {
      theme?.pause();
      void c?.close();
    },
  };
}
