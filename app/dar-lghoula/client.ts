import { CHARGE_TIME, createRun, step } from "./engine";
import { idle, type Leader, type World } from "./types";
import { enter, type RoomLink } from "./link";
import { NightSound } from "./sound";
import { painter } from "./paint";

export type View = {
  w: World | null;
  slot: number;
  code: string;
  busy: boolean;
  online: boolean;
  error: string;
  paused: boolean;
  pick: number;
  vote: number;
  muted: boolean;
  wins: number;
};
export const initial: View = {
  w: null,
  slot: 0,
  code: "",
  busy: false,
  online: false,
  error: "",
  paused: false,
  pick: -1,
  vote: -1,
  muted: false,
  wins: 0,
};
const seed = () => Math.floor(Math.random() * 2147483646) + 1;
export class Session {
  private world: World | null = null;
  private link: RoomLink | null = null;
  private remote = idle();
  private sound = new NightSound();
  private state = { ...initial };
  private raf = 0;
  private interval = 0;
  private lastFrame = 0;
  private lag = 0;
  private lastUi = 0;
  private lastCue = 0;
  private lastMode = "";
  private generation = 0;
  private connectedAt = 0;
  private leader: Leader = "noura";
  private keys = new Set<string>();
  private draw: ReturnType<typeof painter>;
  input = idle();
  constructor(
    canvas: HTMLCanvasElement,
    private change: (v: View) => void,
  ) {
    this.draw = painter(canvas);
    try {
      this.state.wins = Number(localStorage.getItem("dar.wins")) || 0;
      this.state.muted = localStorage.getItem("dar.mute") === "1";
    } catch {}
    this.sound.mute(this.state.muted);
    this.publish();
    window.addEventListener("keydown", this.key);
    window.addEventListener("keyup", this.key);
    window.addEventListener("blur", this.clear);
    document.addEventListener("visibilitychange", this.visibility);
    this.raf = requestAnimationFrame(this.frame);
  }
  private publish = () => {
    const w = this.world;
    this.change({
      ...this.state,
      w: w ? { ...w, heroes: [{ ...w.heroes[0] }, { ...w.heroes[1] }] } : null,
      pick: this.input.pick,
      vote: this.remote.pick,
    });
  };
  wake = () => {
    this.sound.wake();
  };
  mute = () => {
    this.wake();
    this.state.muted = !this.state.muted;
    this.sound.mute(this.state.muted);
    try {
      localStorage.setItem("dar.mute", this.state.muted ? "1" : "0");
    } catch {}
    this.publish();
  };
  select = () => {
    this.wake();
    this.sound.cue("select");
  };
  pause = () => {
    if (!this.world || this.link) return;
    this.clear();
    this.state.paused = !this.state.paused;
    this.lastFrame = 0;
    this.publish();
  };
  private visibility = () => {
    this.clear();
    this.lastFrame = 0;
    if (
      document.hidden &&
      this.world?.phase === "play" &&
      !this.state.paused &&
      !this.link
    )
      this.pause();
    this.sound.mute(this.state.muted || document.hidden);
  };
  private key = (e: KeyboardEvent) => {
    if (!this.world || e.altKey || e.metaKey || e.ctrlKey) return;
    const k = e.code;
    if (
      k === "Escape" &&
      e.type === "keydown" &&
      !e.repeat &&
      this.world.phase === "play"
    ) {
      this.pause();
      return;
    }
    if (
      ![
        "KeyW",
        "KeyA",
        "KeyS",
        "KeyD",
        "ArrowLeft",
        "ArrowRight",
        "ArrowDown",
        "ArrowUp",
        "Space",
        "KeyE",
        "KeyQ",
        "KeyF",
        "ShiftLeft",
      ].includes(k)
    )
      return;
    if (this.world.phase !== "play" || this.state.paused) return;
    e.preventDefault();
    if (e.type === "keyup") {
      this.keys.delete(k);
      if (k === "KeyF") this.release();
    } else if (!e.repeat) {
      this.keys.add(k);
      if (k === "Space" || k === "ShiftLeft") this.action("dash");
      if (k === "KeyE") this.action("skill");
      if (k === "KeyF") this.hold();
      if (k === "KeyQ") this.action("special");
    }
    const has = (a: string, b: string) =>
      Number(this.keys.has(a) || this.keys.has(b));
    this.input.x = has("KeyD", "ArrowRight") - has("KeyA", "ArrowLeft");
    this.input.y = has("KeyS", "ArrowDown") - has("KeyW", "ArrowUp");
  };
  private heldAt = 0;
  hold = () => {
    if (this.input.held || this.state.paused || this.world?.phase !== "play")
      return;
    this.heldAt = performance.now();
    this.input.held = true;
  };
  release = (cancel = false) => {
    if (!this.input.held) return;
    this.input.held = false;
    if (cancel || this.state.paused || this.world?.phase !== "play") return;
    this.input.charged = performance.now() - this.heldAt >= CHARGE_TIME * 1000;
    this.input.attack++;
  };
  action = (kind: "dash" | "skill" | "special") => {
    if (!this.state.paused && this.world?.phase === "play") this.input[kind]++;
  };
  pick = (i: number) => {
    this.input.pick = i;
    this.select();
    this.publish();
  };
  clear = () => {
    this.release(true);
    this.keys.clear();
    this.input.x = this.input.y = 0;
  };
  leave = () => {
    this.generation++;
    this.connectedAt = 0;
    clearTimeout(this.interval);
    this.link?.close();
    this.link = null;
    this.world = null;
    this.clear();
    this.input = idle();
    this.remote = idle();
    this.lastCue = 0;
    this.lag = 0;
    this.lastMode = "lobby";
    this.sound.mode("lobby");
    this.state = { ...initial, muted: this.state.muted, wins: this.state.wins };
    this.publish();
  };
  start = async (leader: Leader, code?: string) => {
    if (this.state.busy) return;
    this.select();
    this.leave();
    this.leader = leader;
    if (code === undefined) {
      this.world = createRun(seed(), [
        leader,
        leader === "driss" ? "noura" : "driss",
      ]);
      this.publish();
      return;
    }
    this.state.busy = true;
    this.publish();
    const n = this.generation;
    try {
      const link = await enter(code, leader);
      if (n !== this.generation) {
        link.close();
        return;
      }
      this.link = link;
      this.state.slot = link.slot;
      this.state.code = link.code;
      this.state.busy = false;
      this.publish();
      void this.poll(link, n);
    } catch (e) {
      if (n !== this.generation) return;
      this.state.error =
        e instanceof Error ? e.message : "Could not open room.";
      this.state.busy = false;
      this.publish();
    }
  };
  rematch = () => {
    if (this.link) {
      if (this.link.slot === 0 && this.world) {
        this.world = createRun(seed(), [
          this.leader,
          this.world.heroes[1].leader,
        ]);
        this.lastCue = 0;
        this.input = idle();
        this.remote = idle();
        this.publish();
      }
    } else void this.start(this.leader);
  };
  private async poll(link: RoomLink, n: number) {
    const start = performance.now();
    try {
      const peer = await link.exchange(
        { ...this.input },
        link.slot === 0 ? this.world : null,
        this.leader,
      );
      if (n !== this.generation) return;
      this.state.online = peer.online;
      this.state.error = "";
      this.remote = peer.input;
      if (link.slot === 0) {
        if (!peer.online) this.connectedAt = 0;
        if (!this.world && peer.online && peer.leader) {
          // Let both players finish the handshake before the first hounds
          // spawn. Networks blocking WebRTC can still play via the relay.
          this.connectedAt ||= performance.now();
          if (link.direct() || performance.now() - this.connectedAt >= 8000)
            this.world = createRun(seed(), [this.leader, peer.leader]);
        }
      } else if (peer.world) {
        if (peer.world.seed !== this.world?.seed) this.lastCue = 0;
        this.world = peer.world;
      }
    } catch {
      if (n !== this.generation) return;
      this.state.error = "Reconnecting…";
      this.state.online = false;
    }
    if (
      !this.world ||
      this.world.phase === "win" ||
      this.world.phase === "loss"
    )
      this.publish();
    this.interval = window.setTimeout(
      () => this.poll(link, n),
      this.state.error
        ? 1200
        : Math.max(
            8,
            (this.world?.phase === "play" || (!this.world && this.state.online)
              ? link.direct()
                ? 42
                : 90
              : 390) -
              (performance.now() - start),
          ),
    );
  }
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = this.lastFrame
      ? Math.min(0.18, (now - this.lastFrame) / 1000)
      : 0;
    this.lastFrame = now;
    const w = this.world;
    if (!w || this.state.paused) return;
    if ((w.phase === "win" || w.phase === "loss") && w.phase === this.lastMode)
      return;
    if (!this.state.slot) {
      this.lag += dt;
      while (this.lag >= 1 / 60) {
        step(w, [this.input, this.remote], 1 / 60, !this.state.online);
        this.lag -= 1 / 60;
      }
    }
    if (w.phase !== "draft") this.input.pick = -1;
    this.draw(w, now / 1000, this.state.slot, !!this.state.slot);
    const mode =
      w.phase === "play" && w.enemies.some((e) => e.boss) ? "boss" : w.phase;
    if (mode !== this.lastMode) {
      this.sound.mode(mode);
      if (mode !== "boss") this.clear();
      this.lastMode = mode;
      if (mode === "win" || mode === "loss") this.sound.cue(mode);
      if (mode === "win") {
        this.state.wins++;
        try {
          localStorage.setItem("dar.wins", String(this.state.wins));
        } catch {}
      }
      this.publish();
    }
    let max = this.lastCue;
    for (const f of w.fx)
      if (f.id > this.lastCue) {
        this.sound.cue(f.kind, f.x / 12);
        max = Math.max(f.id, max);
      }
    this.lastCue = max;
    if (now - this.lastUi > 65) {
      this.publish();
      this.lastUi = now;
    }
  };
  dispose = () => {
    this.generation++;
    clearTimeout(this.interval);
    this.link?.close();
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.key);
    window.removeEventListener("keyup", this.key);
    window.removeEventListener("blur", this.clear);
    document.removeEventListener("visibilitychange", this.visibility);
    this.sound.dispose();
  };
}
