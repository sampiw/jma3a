import { enter, type RoomLink } from "../../dar-lghoula/link";
import { idle, type Input } from "../../dar-lghoula/types";
import { ceremony, combat } from "./game";
import { isWedding, type World } from "./state";
import { orchestra } from "./music";
import { stage } from "./view";

const flag = (name: string, write = false) => {
  try {
    if (write) localStorage.setItem(name, "1");
    return localStorage.getItem(name) === "1";
  } catch {
    return write;
  }
};
export const initial = {
  ui: "loading",
  code: "",
  online: false,
  role: 0,
  slot: 0,
  ready: false,
  pair: false,
  partnerReady: false,
  message: "",
  locked: true,
  unlocked: false,
  skip: false,
  voted: false,
  paused: false,
  muted: false,
  music: 0.53,
  world: ceremony().state,
};
export type Frame = typeof initial;
export async function session(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  show: (o: Frame) => void,
) {
  const view = await stage(canvas, signal);
  if (!view || signal.aborted) return;
  const music = orchestra(),
    local = idle(),
    keys = new Set<string>(),
    stick = { x: 0, y: 0 };
  const code =
    new URLSearchParams(location.search).get("room")?.toUpperCase() || "";
  const hud: Frame = {
    ...initial,
    unlocked: flag("night.bride"),
    ui: code ? "join" : "home",
    role: code ? 1 : 0,
  };
  let room: RoomLink<World> | undefined,
    remote = idle(),
    engine = ceremony(),
    game = engine.state;
  let last = 0,
    drawn = 0,
    raf = 0,
    timer = 0,
    downAt = -1,
    pointer = -1,
    xx = 0,
    yy = 0,
    epoch = 0,
    botTime = 0,
    stale = 0,
    prior = "",
    played = 0;
  const report = () => {
    if (!signal.aborted) show({ ...hud, world: game });
  };
  function clear() {
    keys.clear();
    stick.x = stick.y = 0;
    local.x = local.y = 0;
    local.held = hud.voted && hud.skip;
    pointer = -1;
    downAt = -1;
  }
  function change() {
    if (game.phase === prior && game.run === played) return;
    if (game.phase === "guests" || game.phase === "bride")
      flag("night.seen." + game.phase, true);
    if (game.phase === "win") hud.unlocked = flag("night.bride", true);
    hud.skip =
      game.phase === "change"
        ? flag("night.seen.guests")
        : game.phase === "entrance" && flag("night.seen.bride");
    hud.voted = false;
    prior = game.phase;
    played = game.run;
    local.pick = -1;
    clear();
    if (!hud.pair) {
      remote.pick = -1;
      remote.held = false;
    }
    report();
  }
  function start() {
    engine = ceremony(
      [hud.role, hud.pair ? remote.pick : hud.role === 1 ? 0 : 1],
      flag("night.promise"),
      played + 1,
    );
    game = engine.state;
    hud.ui = "game";
    hud.ready = false;
    botTime = 0;
    change();
  }
  async function network(id: number) {
    const link = room;
    if (!link || signal.aborted || id !== epoch) return;
    try {
      const reply = await link.exchange(
        local,
        link.slot === 0 && hud.ui === "game" ? game : null,
        hud.role === 1 ? "driss" : hud.role === 2 ? "hiba" : "noura",
      );
      if (id !== epoch || signal.aborted) return;
      hud.online = reply.online;
      if (hud.online) {
        stale = performance.now();
        remote = reply.input;
        hud.partnerReady = remote.pick >= 0;
        if (link.slot === 1 && reply.world && isWedding(reply.world)) {
          const world = reply.world;
          if (
            hud.ui !== "game" ||
            world.run > game.run ||
            (world.run === game.run && world.time >= game.time)
          ) {
            hud.ui = "game";
            hud.ready = false;
            game = world;
            change();
          }
        }
        if (
          link.slot === 0 &&
          hud.ready &&
          remote.pick >= 0 &&
          remote.pick <= 2 &&
          (hud.ui === "room" || game.phase === "win" || game.phase === "loss")
        )
          start();
      }
    } catch {
      if (id === epoch && performance.now() - stale > 2400) hud.online = false;
    }
    if (id !== epoch || signal.aborted) return;
    if (hud.ui !== "game") report();
    timer = window.setTimeout(
      () => void network(id),
      link.direct() ? 42 : hud.ui === "game" ? 94 : 560,
    );
  }
  async function open(invite: string) {
    if (hud.ui === "busy") return;
    music.start();
    const id = ++epoch;
    hud.ui = "busy";
    hud.message = "";
    report();
    try {
      const link = await enter<World>(
        invite,
        hud.role === 1 ? "driss" : "noura",
        isWedding,
      );
      if (id !== epoch || signal.aborted) {
        link.close();
        return;
      }
      room = link;
      hud.ui = "room";
      hud.pair = true;
      hud.slot = link.slot;
      hud.code = link.code;
      report();
      void network(id);
    } catch (error) {
      if (id !== epoch) return;
      const reason = String(error);
      hud.ui = invite ? "join" : "home";
      hud.message = reason.includes("Both places")
        ? "العرس عامر، صايب عرس جديد."
        : reason.includes("device")
          ? "حلّ الرابط فتليفون صاحبك."
          : reason.includes("expired")
            ? "الكود سالا ولا ماشي صحيح."
            : "تعذّر الاتصال. عاود جرّب.";
      report();
    }
  }
  function move() {
    const axis = (s: string) => Number(keys.has("Key" + s));
    const x = stick.x + axis("D") - axis("A"),
      y = stick.y + axis("S") - axis("W"),
      l = Math.max(1, Math.hypot(x, y));
    const d = view!.axes(x / l, y / l);
    local.x = d.x;
    local.y = d.y;
  }
  function assistant(dt: number) {
    const [a, b] = game.heroes;
    if (game.phase === "change" || game.phase === "entrance") {
      remote.held = true;
      return;
    }
    if (game.phase === "gift") {
      remote.pick = 0;
      return;
    }
    if (!combat(game.phase) && game.phase !== "hall") return;
    const safe = game.enemies.find((e) => e.tell > 0 && e.move === 2);
    const near = game.enemies.reduce<typeof safe>(
      (m, e) =>
        !m ||
        Math.hypot(e.x - b.x, e.y - b.y) < Math.hypot(m.x - b.x, m.y - b.y)
          ? e
          : m,
      undefined,
    );
    const close = near && Math.hypot(near.x - b.x, near.y - b.y) < 4.45;
    const aid = !a.hp,
      chase =
        near &&
        !game.veil &&
        !close &&
        Math.hypot(near.x - a.x, near.y - a.y) < 8;
    const x = aid ? a.x : safe ? safe.tx : chase ? near!.x : a.x + 1.75,
      y = aid ? a.y : safe ? safe.ty : chase ? near!.y : a.y + 0.45;
    const d = Math.hypot(x - b.x, y - b.y);
    remote.x = d > 0.4 ? (x - b.x) / d : 0;
    remote.y = d > 0.4 ? (y - b.y) / d : 0;
    if (!combat(game.phase) || !b.hp) return;
    if ((botTime -= dt) <= 0 && close && a.hp) {
      botTime = 0.91;
      remote.attack++;
      if (!b.skill) remote.skill++;
      if (b.power === 100) remote.special++;
    }
    if (
      game.enemies.some(
        (e) =>
          e.tell > 0 &&
          e.tell < 0.28 &&
          e.move !== 2 &&
          Math.hypot(b.x - e.tx, b.y - e.ty) < e.radius,
      ) &&
      !b.cd
    )
      remote.dash++;
  }
  function frame(t: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min(0.09, (t - last) / 1000));
    last = t;
    if (document.hidden) return;
    const playing = hud.ui === "game";
    if (playing && hud.pair && t - stale > 3950) hud.online = false;
    if (playing && !hud.paused && (!hud.pair || hud.online)) {
      move();
      if (hud.slot === 0) {
        if (!hud.pair) assistant(dt);
        engine.advance(dt, [local, remote]);
        change();
      }
      music.update(game);
    } else if (playing) clear();
    view!.draw(game, hud.slot, dt, playing);
    if (t - drawn > 68 && playing) {
      drawn = t;
      report();
    }
  }
  function action(k: string, v = 0) {
    if (k === "role" && !hud.ready && (v !== 2 || hud.unlocked)) hud.role = v;
    if (k === "join") {
      hud.ui = "join";
      hud.message = "";
      hud.role = 1;
    }
    if (k === "home") {
      ++epoch;
      room?.close();
      room = undefined;
      window.clearTimeout(timer);
      Object.assign(hud, {
        ui: "home",
        pair: false,
        online: false,
        ready: false,
        slot: 0,
        role: 0,
        code: "",
        partnerReady: false,
        message: "",
      });
      local.pick = -1;
      remote = idle();
      history.replaceState(null, "", location.pathname);
    }
    if (k === "solo") {
      music.start();
      start();
    }
    if (k === "ready") {
      music.start();
      hud.ready = true;
      local.pick = hud.role;
    }
    if (k === "retry") {
      if (hud.pair) {
        hud.ready = true;
        local.pick = hud.role;
      } else start();
    }
    if (k === "music") {
      hud.music = v;
      music.setMusic(v);
    }
    if (k === "mute") {
      hud.muted = !hud.muted;
      music.mute(hud.muted);
    }
    if (k === "pause") {
      hud.paused = !hud.paused;
      clear();
      if (!hud.pair) {
        if (hud.paused) music.pause();
        else music.start();
      }
    }
    if (k === "lock") {
      hud.locked = true;
      view!.lock();
    }
    if (hud.ui === "game" && !hud.paused) {
      if (k === "pick" && game.phase === "gift") local.pick = v;
      if (k === "skip" && hud.skip) {
        hud.voted = true;
        local.held = true;
      }
      // Voting uses a held input during the two non-interactive scenes.
      // Never let a queued attack or keyboard repeat count as a vote.
      if (game.phase === "change" || game.phase === "entrance") {
        report();
        return;
      }
      if (k === "dash") local.dash++;
      if (k === "skill") local.skill++;
      if (k === "special") local.special++;
      if (k === "attack" && !local.held) {
        local.held = true;
        downAt = performance.now();
      }
      if (k === "release" && local.held) {
        local.attack++;
        local.charged = performance.now() - downAt >= 650;
        local.held = false;
      }
      if (k === "cancel") local.held = false;
    }
    report();
  }
  function key(e: KeyboardEvent) {
    if (hud.ui !== "game" || e.metaKey || e.ctrlKey || e.altKey) return;
    const map: Record<string, string> = {
      KeyF: "attack",
      KeyE: "skill",
      KeyT: "special",
      Space: "dash",
      KeyQ: "lock",
      Escape: "pause",
    };
    if (!map[e.code] && !/^Key[WASD]$/.test(e.code)) return;
    if (hud.paused && e.code !== "Escape") return;
    e.preventDefault();
    if (e.type === "keyup") {
      keys.delete(e.code);
      if (e.code === "KeyF") action("release");
    } else if (!e.repeat) {
      keys.add(e.code);
      if (map[e.code]) action(map[e.code]);
    }
  }
  function drag(e: PointerEvent) {
    if (hud.ui !== "game" || hud.paused) return;
    if (e.type === "pointerdown" && pointer < 0) {
      pointer = e.pointerId;
      canvas.setPointerCapture(pointer);
      xx = e.clientX;
      yy = e.clientY;
    }
    if (pointer !== e.pointerId) return;
    if (e.type === "pointermove") {
      view!.turn(e.clientX - xx, e.clientY - yy);
      xx = e.clientX;
      yy = e.clientY;
      hud.locked = false;
    }
    if (e.type === "pointerup" || e.type === "pointercancel") pointer = -1;
  }
  for (const k of [
    "pointerdown",
    "pointermove",
    "pointerup",
    "pointercancel",
  ] as const)
    canvas.addEventListener(k, drag, { signal });
  for (const k of ["keydown", "keyup"] as const)
    window.addEventListener(k, key, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) {
        clear();
        music.pause();
        if (hud.ui === "game" && !hud.pair) hud.paused = true;
      } else if (!hud.paused && hud.ui !== "home") music.start();
      report();
    },
    { signal },
  );
  signal.addEventListener(
    "abort",
    () => {
      ++epoch;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      room?.close();
      music.close();
    },
    { once: true },
  );
  report();
  raf = requestAnimationFrame(frame);
  return { stick, action, open };
}
