"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowUpFromLine,
  ChevronUp,
  FlipHorizontal2,
  RotateCcw,
  Settings2,
  Footprints,
  X,
  ArrowLeft,
  ChevronsUp,
  LoaderCircle,
} from "lucide-react";
import "@fontsource/anton/latin.css";
import { controls } from "./movement";
import { start, type Hud, type Settings } from "./scene";
import css from "./casa.module.css";
const defaults = { high: true, muted: false, sensitivity: 1, steady: false };
export default function Captain() {
  const canvas = useRef<HTMLCanvasElement>(null),
    keys = useRef(controls()),
    knob = useRef<HTMLSpanElement>(null);
  const [state, hud] = useState<Hud>(),
    [error, fail] = useState(""),
    [menu, open] = useState(false),
    [opts, setOpts] = useState(defaults),
    [hint, note] = useState(""),
    [left, flip] = useState(false);
  const settings = useRef<Settings>({ ...defaults }),
    stick = useRef(-1),
    aim = useRef({ id: -1, x: 0, y: 0 }),
    timer = useRef(0);
  function tip(s: string) {
    note(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => note(""), 3000);
  }
  function save(next: Settings) {
    setOpts(next);
    Object.assign(settings.current, next);
    try {
      localStorage.setItem("casa-captain", JSON.stringify(next));
    } catch {}
  }
  function cancel() {
    stick.current = aim.current.id = -1;
    Object.assign(keys.current, controls());
    if (knob.current) knob.current.style.transform = "";
  }
  useEffect(() => {
    const ac = new AbortController();
    try {
      save({
        ...defaults,
        ...JSON.parse(localStorage.getItem("casa-captain") || "{}"),
      });
    } catch {}
    void start(
      canvas.current!,
      keys.current,
      settings.current,
      ac.signal,
      hud,
      fail,
    ).catch((e) => {
      if (!ac.signal.aborted) {
        console.error(e);
        fail(
          "The street could not load. Check your connection and WebGL settings.",
        );
      }
    });
    return () => {
      ac.abort();
      clearTimeout(timer.current);
    };
  }, []);
  const ready = !!state;
  useEffect(() => {
    if (ready) tip("Push to run  ·  Drag to look");
  }, [ready]);
  function action() {
    if (state?.cue === "slide" && !state.running) tip("Sprint, then tap Slide");
    keys.current.act = true;
  }
  useEffect(() => {
    cancel();
    if (!ready || menu) return;
    const held = new Set<string>();
    function move() {
      const speed = held.has("ShiftLeft") ? 0.51 : 1;
      keys.current.forward = (+held.has("KeyW") - +held.has("KeyS")) * speed;
      keys.current.side = (+held.has("KeyD") - +held.has("KeyA")) * speed;
    }
    function down(e: KeyboardEvent) {
      if (e.repeat) return;
      held.add(e.code);
      if (e.code === "Space") {
        e.preventDefault();
        keys.current.act = true;
      }
      if (e.code === "KeyM") keys.current.mirror = true;
      if (e.code === "KeyR") keys.current.reset = true;
      if (e.code === "Escape") open(true);
      if (e.code === "ArrowLeft") keys.current.dx -= 0.3;
      if (e.code === "ArrowRight") keys.current.dx += 0.3;
      move();
    }
    function up(e: KeyboardEvent) {
      held.delete(e.code);
      move();
    }
    function blur() {
      held.clear();
      cancel();
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [menu, ready]);
  function steer(e: PointerEvent) {
    if (e.type === "pointerdown") {
      if (stick.current !== -1) return;
      stick.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (stick.current !== e.pointerId) return;
    const b = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - b.left - b.width / 2,
      y = e.clientY - b.top - b.height / 2,
      r = b.width * 0.36,
      m = Math.max(r, Math.hypot(x, y));
    keys.current.forward = -y / m;
    keys.current.side = x / m;
    knob.current!.style.transform =
      "translate(" + (x / m) * r + "px," + (y / m) * r + "px)";
  }
  function look(e: PointerEvent) {
    if (e.type === "pointerdown") {
      if (aim.current.id !== -1) return;
      aim.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const a = aim.current;
    if (a.id !== e.pointerId) return;
    keys.current.dx += (e.clientX - a.x) * 0.0058 * opts.sensitivity;
    keys.current.dy += (e.clientY - a.y) * 0.0037 * opts.sensitivity;
    a.x = e.clientX;
    a.y = e.clientY;
  }
  function release(e: PointerEvent) {
    if (stick.current === e.pointerId) {
      knob.current!.style.transform = "";
      stick.current = -1;
      keys.current.side = keys.current.forward = 0;
    }
    if (aim.current.id === e.pointerId) aim.current.id = -1;
  }
  const mirror = state?.cue === "back" || state?.cue === "mirror",
    vault = state?.cue === "vault";
  return (
    <div
      className={css.stage + " " + (left ? css.left : "")}
      dir="ltr"
      onPointerCancel={release}
      onPointerUp={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas ref={canvas} />
      {!state || error ? (
        <div className={css.loading}>
          <div>
            <small>JMA3A　 /　 PLAYTEST 01</small>
            <h1>
              SPLAT <em>3D</em>
            </h1>
            <b>CASA TAKEOVER</b>
            {error ? (
              <>
                <p>{error}</p>
                <button onClick={() => location.reload()}>Retry</button>
              </>
            ) : (
              <p>
                <LoaderCircle /> Loading the street…
              </p>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className={css.look} onPointerDown={look} onPointerMove={look} />
          <div className={css.badge}>
            <b>
              SPLAT <em>3D</em>
            </b>
            <span>{state.location}</span>
          </div>
          <div className={css.tools}>
            <button
              aria-label="Reset"
              onClick={() => (keys.current.reset = true)}
            >
              <RotateCcw />
            </button>
            <button
              aria-label="Mirror"
              onClick={() => {
                keys.current.mirror = true;
                note("");
              }}
            >
              <FlipHorizontal2 />
              <span>Mirror</span>
            </button>
            <button aria-label="Settings" onClick={() => open(true)}>
              <Settings2 />
            </button>
          </div>
          <div
            className={css.pad}
            data-run={state.running}
            aria-label="Move"
            onPointerDown={steer}
            onPointerMove={steer}
          >
            <ChevronUp />
            <span ref={knob} />
          </div>
          <button
            className={css.action}
            onClick={action}
            data-hot={vault || mirror || state.running}
          >
            {vault ? (
              <ArrowUpFromLine />
            ) : mirror ? (
              state.cue === "back" ? (
                <ArrowLeft />
              ) : (
                <FlipHorizontal2 />
              )
            ) : (
              <ChevronsUp />
            )}
            {state.cue}
          </button>
          {hint && <div className={css.tip}>{hint}</div>}
          {menu && (
            <div className={css.shade}>
              <div className={css.menu}>
                <button
                  className={css.close}
                  aria-label="Close"
                  onClick={() => open(false)}
                >
                  <X />
                </button>
                <h2>Street test</h2>
                <p>
                  Walk up to the barber mirror or use Mirror to visit it. Drag
                  to turn. Run toward the blue tile wall and tap Vault when it
                  lights up.
                </p>
                <p>
                  WASD move · Shift walk · Space slide / vault · M mirror · R
                  reset
                </p>
                <label>
                  Graphics
                  <button onClick={() => save({ ...opts, high: !opts.high })}>
                    {opts.high ? "High" : "Light"}
                  </button>
                </label>
                <label>
                  Left handed
                  <input
                    type="checkbox"
                    checked={left}
                    onChange={() => flip(!left)}
                  />
                </label>
                <label>
                  Steady camera
                  <input
                    type="checkbox"
                    checked={opts.steady}
                    onChange={() => save({ ...opts, steady: !opts.steady })}
                  />
                </label>
                <label>
                  Sound
                  <input
                    type="checkbox"
                    checked={!opts.muted}
                    onChange={() => save({ ...opts, muted: !opts.muted })}
                  />
                </label>
                <label>
                  Sensitivity
                  <input
                    type="range"
                    min=".45"
                    max="2"
                    step=".05"
                    value={opts.sensitivity}
                    onChange={(e) =>
                      save({ ...opts, sensitivity: +e.target.value })
                    }
                  />
                </label>
                <a href="/paintball">
                  <Footprints size={18} /> Back to Splat
                </a>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
