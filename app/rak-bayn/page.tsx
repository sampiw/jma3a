"use client";
import { useState, useRef, useEffect, type PointerEvent } from "react";
import "@fontsource/anton/latin.css";
import "@fontsource-variable/cairo";
import {
  UserPlus,
  Settings2,
  Coffee,
  ArrowUp,
  ChevronUp,
  Droplets,
  Share2,
  Copy,
  X,
  ArrowRight,
  Users,
  RotateCcw,
  LoaderCircle,
} from "lucide-react";
import { duration, type State } from "./play";
import { controls, launch, request } from "./scene";
import s from "./game.module.css";

type Panel = "invite" | "settings" | "";
const defaults = {
  left: false,
  large: false,
  steady: false,
  muted: false,
  sensitivity: 1,
};
export default function RakBayn() {
  const [code, setCode] = useState(""),
    [enter, setEnter] = useState(false),
    [err, error] = useState(""),
    [loading, load] = useState(false),
    [playing, play] = useState(false);
  const [state, setState] = useState<State>(),
    [now, time] = useState(0),
    [panel, setPanel] = useState<Panel>(""),
    [link, url] = useState(""),
    [qr, setQR] = useState(""),
    [copied, copy] = useState(false);
  const [toast, note] = useState(""),
    [opts, settings] = useState(defaults);
  const canvas = useRef<HTMLCanvasElement>(null),
    knob = useRef<HTMLSpanElement>(null),
    input = useRef(controls()),
    offset = useRef(0),
    again = useRef(false),
    abort = useRef<AbortController | null>(null);
  const stick = useRef(-1),
    drag = useRef({ id: -1, x: 0, y: 0, paint: false, moved: 0 }),
    timer = useRef(0);
  const active = !!state?.start,
    remaining = state ? Math.ceil((state.start + duration - now) / 1000) : 0,
    end = active && remaining <= 0;
  const score = state?.score[state.slot] || 0,
    rival = state?.score[1 - state.slot] || 0;
  const notify = (message: string) => {
    note(message);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => note(""), 1950);
  };
  useEffect(() => {
    if (active) setPanel((current) => (current === "invite" ? "" : current));
  }, [active]);
  useEffect(() => {
    const invited = new URLSearchParams(location.search).get("room");
    if (invited) {
      setCode(invited.toUpperCase());
      setEnter(true);
    }
    try {
      settings({
        ...defaults,
        ...JSON.parse(localStorage.getItem("rak-prefs") || "{}"),
      });
    } catch {}
    const id = setInterval(() => time(Date.now() + offset.current), 150);
    return () => {
      clearInterval(id);
      abort.current?.abort();
      clearTimeout(timer.current);
    };
  }, []);
  useEffect(() => {
    input.current.steady = opts.steady;
    input.current.muted = opts.muted;
    try {
      localStorage.setItem("rak-prefs", JSON.stringify(opts));
    } catch {}
  }, [opts]);
  function reset() {
    stick.current = -1;
    drag.current.id = -1;
    input.current.x = input.current.z = 0;
    if (knob.current) knob.current.style.transform = "";
  }
  useEffect(() => {
    reset();
    if (!playing || panel || end) return;
    const keys = new Set<string>();
    const update = () => {
      const speed = keys.has("ShiftLeft") ? 0.42 : 1;
      input.current.x = (+keys.has("KeyD") - +keys.has("KeyA")) * speed;
      input.current.z = (+keys.has("KeyW") - +keys.has("KeyS")) * speed;
    };
    function down(e: KeyboardEvent) {
      if (e.repeat) return;
      keys.add(e.code);
      update();
      if (e.code === "Space") {
        e.preventDefault();
        input.current.jump = true;
      }
      if (e.code === "KeyE") input.current.tea = true;
      if (e.code === "KeyF") input.current.paint = true;
    }
    function up(e: KeyboardEvent) {
      keys.delete(e.code);
      update();
    }
    function blur() {
      keys.clear();
      reset();
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [playing, panel, end]);
  async function start() {
    if (loading) return;
    error("");
    load(true);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const st = await request(
        enter ? { code: code.trim() } : { create: true },
      );
      if (controller.signal.aborted) return;
      const l = location.origin + "/rak-bayn?room=" + st.code;
      url(l);
      history.replaceState(null, "", l);
      setCode(st.code);
      setEnter(true);
      void import("qrcode")
        .then((q) => q.toDataURL(l, { margin: 2, width: 220 }))
        .then(setQR)
        .catch(() => {});
      setState(st);
      offset.current = st.now - Date.now();
      time(st.now);
      await launch(
        canvas.current!,
        st,
        input.current,
        controller.signal,
        (r, o) => {
          setState(r);
          offset.current = o;
          time(Date.now() + o);
        },
        notify,
        () => {
          play(true);
          load(false);
          notify(
            st.slot ? "Find your friend" : "Invite a friend to start Ghost",
          );
        },
        again,
      );
    } catch (e) {
      controller.abort();
      load(false);
      error(e instanceof Error ? e.message : "Could not load the café");
    }
  }
  function steer(e: PointerEvent) {
    if (e.type === "pointerdown") {
      if (stick.current !== -1) return;
      stick.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (stick.current !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect(),
      dx = e.clientX - r.left - r.width / 2,
      dz = r.top + r.height / 2 - e.clientY,
      limit = r.width * 0.35,
      len = Math.max(limit, Math.hypot(dx, dz));
    input.current.x = dx / len;
    input.current.z = dz / len;
    knob.current!.style.transform =
      "translate(" + (dx / len) * limit + "px," + (-dz / len) * limit + "px)";
  }
  function look(e: PointerEvent, paint = false) {
    const a = drag.current;
    if (e.type === "pointerdown") {
      if (a.id !== -1) return;
      drag.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        paint,
        moved: 0,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (a.id !== e.pointerId) return;
    const dx = e.clientX - a.x,
      dy = e.clientY - a.y;
    a.moved += Math.abs(dx) + Math.abs(dy);
    a.x = e.clientX;
    a.y = e.clientY;
    const factor = opts.sensitivity * (a.paint ? 0.003 : 0.0055);
    input.current.dx += dx * factor;
    input.current.dy += dy * factor * 0.64;
  }
  function release(e: PointerEvent) {
    if (e.pointerId === stick.current) {
      stick.current = -1;
      input.current.x = input.current.z = 0;
      knob.current!.style.transform = "";
    }
    const a = drag.current;
    if (e.pointerId === a.id) {
      if (
        e.type === "pointerup" &&
        (a.paint || (e.pointerType === "mouse" && a.moved < 6))
      )
        input.current.paint = true;
      a.id = -1;
    }
  }
  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(link);
      copy(true);
      setTimeout(() => copy(false), 1800);
    } catch {
      window.prompt("Copy this invite", link);
    }
  }
  return (
    <div
      dir="ltr"
      className={[
        s.stage,
        opts.left ? s.left : "",
        opts.large ? s.large : "",
      ].join(" ")}
      onContextMenu={(e) => e.preventDefault()}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <canvas ref={canvas} className={s.scene} />
      {!playing ? (
        <section className={s.cover}>
          <div className={s.title}>
            <div className={s.kicker}>
              <i /> CASA AFTER DARK　 /　 01
            </div>
            <h1>
              RAK <em>BAYN!</em>
            </h1>
            <h2 dir="rtl">شكون صبغني؟</h2>
            <p>Café Lune　·　Ghost　·　2 players</p>
            {enter && (
              <input
                aria-label="Room code"
                placeholder="ROOM CODE"
                maxLength={10}
                autoComplete="off"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
            )}
            {err && <p role="alert">{err}</p>}
            <button disabled={loading} className={s.cta} onClick={start}>
              {loading ? (
                <>
                  <LoaderCircle className={s.spin} /> Opening café…
                </>
              ) : (
                <>
                  {enter ? "Join friend" : "Enter café"}
                  <ArrowRight />
                </>
              )}
            </button>
            <button
              disabled={loading}
              className={s.alt}
              onClick={() => {
                setEnter(!enter);
                error("");
              }}
            >
              <Users size={18} />
              {enter ? "Create my own room" : "Join with a code"}
            </button>
          </div>
        </section>
      ) : (
        state && (
          <>
            <div
              className={s.look}
              onPointerDown={(e) => look(e)}
              onPointerMove={(e) => look(e)}
            />
            <div className={s.reticle} />
            <button
              className={s.invite}
              aria-label="Invite"
              onClick={() => setPanel("invite")}
            >
              <UserPlus size={19} />
              {active ? "Room" : "Invite"}
            </button>
            <button
              className={s.gear}
              aria-label="Settings"
              onClick={() => setPanel("settings")}
            >
              <Settings2 />
            </button>
            <div className={s.hud}>
              {active ? (
                <>
                  <b>{score}</b>
                  <span>
                    {Math.floor(Math.max(0, Math.min(180, remaining)) / 60)}:
                    {String(
                      Math.max(0, Math.min(180, remaining)) % 60,
                    ).padStart(2, "0")}
                  </span>
                  <em>{rival}</em>
                </>
              ) : (
                "WARM UP"
              )}
            </div>
            {active && (
              <div className={s.status}>
                {state.away
                  ? "Friend disconnected"
                  : state.safe[state.slot] > now
                    ? "Grace period"
                    : state.bonus[state.slot] > now
                      ? "REVENGE  ×3  ·  " +
                        Math.ceil((state.bonus[state.slot] - now) / 1000) +
                        "s"
                      : ""}
              </div>
            )}
            {active && now < state.start ? (
              <div className={s.count}>
                {Math.ceil((state.start - now) / 1000)}
              </div>
            ) : (
              toast && <div className={s.toast}>{toast}</div>
            )}
            <div
              className={s.pad}
              aria-label="Move"
              onPointerDown={steer}
              onPointerMove={steer}
            >
              <ChevronUp />
              <span ref={knob} />
            </div>
            <div className={s.actions}>
              <button
                className={s.cup}
                aria-label="Tea"
                onPointerDown={() => (input.current.tea = true)}
              >
                <Coffee />
              </button>
              <button
                className={s.jump}
                aria-label="Jump"
                onPointerDown={() => (input.current.jump = true)}
              >
                <ArrowUp />
              </button>
              <button
                className={s.paint}
                aria-label="Paint"
                onPointerDown={(e) => look(e, true)}
                onPointerMove={(e) => look(e, true)}
              >
                <Droplets size={32} />
              </button>
            </div>
            {!active && !panel && (
              <div className={s.tips}>Drag to look　·　Release to paint</div>
            )}
            {(panel || end) && (
              <section className={s.overlay}>
                <div className={s.card}>
                  {panel && (
                    <button
                      className={s.close}
                      aria-label="Close"
                      onClick={() => setPanel("")}
                    >
                      <X />
                    </button>
                  )}
                  {panel === "invite" ? (
                    <>
                      <h3>Invite a friend</h3>
                      <p>
                        Scan or share to join. Ghost starts when both players
                        are in the café.
                      </p>
                      <div className={s.share}>
                        {qr && (
                          <img
                            src={qr}
                            width={110}
                            height={110}
                            alt="Room QR code"
                          />
                        )}
                        <div>
                          <strong>{state.code}</strong>
                          <button onClick={copyInvite}>
                            <Copy size={16} />
                            {copied ? "Copied!" : "Copy link"}
                          </button>
                          <button
                            onClick={() =>
                              navigator.share
                                ? navigator
                                    .share({ url: link, title: "Rak Bayn!" })
                                    .catch(() => {})
                                : copyInvite()
                            }
                          >
                            <Share2 size={16} />
                            Share
                          </button>
                        </div>
                      </div>
                    </>
                  ) : panel === "settings" ? (
                    <>
                      <h3>Controls</h3>
                      <p>
                        Push the stick past ¾ to run. Drag the pink drop to aim,
                        release to paint. Sip tea to blend in. Spot the stained
                        cuff and tag back on your next try for 3 points.
                      </p>
                      <p>
                        Keyboard · WASD move, Shift walk, drag to look, click or
                        F paint, E tea, Space jump.
                      </p>
                      {(["left", "large", "steady", "muted"] as const).map(
                        (k, i) => (
                          <label key={k}>
                            {
                              [
                                "Left handed",
                                "Larger buttons",
                                "Steady camera",
                                "Mute sounds",
                              ][i]
                            }
                            <input
                              type="checkbox"
                              checked={opts[k]}
                              onChange={() =>
                                settings({ ...opts, [k]: !opts[k] })
                              }
                            />
                          </label>
                        ),
                      )}
                      <label>
                        Sensitivity
                        <input
                          type="range"
                          min=".45"
                          max="1.8"
                          step=".05"
                          value={opts.sensitivity}
                          onChange={(e) =>
                            settings({ ...opts, sensitivity: +e.target.value })
                          }
                        />
                      </label>
                      <a href="/rak-bayn">Leave room</a>
                    </>
                  ) : (
                    <>
                      <h3>
                        {score === rival
                          ? "Draw!"
                          : score > rival
                            ? "You win!"
                            : "They got you!"}
                      </h3>
                      <h2>
                        {score}　–　{rival}
                      </h2>
                      <button
                        className={s.cta}
                        disabled={state.ready}
                        onClick={() => (again.current = true)}
                      >
                        <RotateCcw />
                        {state.ready ? "Waiting for friend" : "Play again"}
                      </button>
                      <a href="/rak-bayn">Leave room</a>
                    </>
                  )}
                </div>
              </section>
            )}
          </>
        )
      )}
    </div>
  );
}
