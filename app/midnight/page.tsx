"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import "@fontsource/anton/latin.css";
import "@fontsource-variable/cairo";
import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  LoaderCircle,
  PaintBucket,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { Controls, Session, Snapshot } from "./scene";
import s from "./night.module.css";

export default function Midnight() {
  const canvas = useRef<HTMLCanvasElement>(null),
    stick = useRef<HTMLSpanElement>(null);
  const api = useRef<Controls | null>(null),
    thumb = useRef(-1);
  const aim = useRef({ id: -1, x: 0, y: 0, d: 0 });
  const [hud, set] = useState<Snapshot>(),
    [intro, welcome] = useState(true),
    [error, fail] = useState(false);
  const [muted, mute] = useState(false),
    [help, show] = useState(false);
  const snapshot = useRef<Session | undefined>(undefined),
    recoveries = useRef(0),
    silent = useRef(false);
  const [generation, reload] = useState(0),
    [recovering, recover] = useState(false);
  useEffect(() => {
    let stop = false;
    const el = canvas.current!;
    function lost(e: Event) {
      e.preventDefault();
      if (stop) return;
      const last = api.current?.save();
      api.current?.pause(true);
      if (++recoveries.current > 3) {
        fail(true);
        return;
      }
      if (last) {
        last.paused = !last.intro && !last.game.over;
        snapshot.current = last;
        show(last.paused);
      }
      recover(true);
      reload((n) => n + 1);
    }
    el.addEventListener("webglcontextlost", lost);
    import("./scene")
      .then((m) =>
        m.boot(
          el,
          (h) => {
            if (!stop) {
              set(h);
              recover(false);
            }
          },
          () => stop,
          snapshot.current,
        ),
      )
      .then((a) => {
        if (!stop && a) {
          api.current = a;
          if (silent.current) a.mute(true);
        } else a?.destroy();
      })
      .catch((err) => {
        console.error(err);
        if (!stop) fail(true);
      });
    function autoPause() {
      const state = api.current?.save();
      if (document.hidden && state && !state.intro && !state.game.over) {
        api.current?.pause(true);
        show(true);
      }
    }
    document.addEventListener("visibilitychange", autoPause);
    return () => {
      stop = true;
      el.removeEventListener("webglcontextlost", lost);
      document.removeEventListener("visibilitychange", autoPause);
      api.current?.destroy();
      api.current = null;
    };
  }, [generation]);
  const modal = (value: boolean) => {
    api.current?.pause(value);
    show(value);
  };
  function start() {
    api.current?.start();
    welcome(false);
    show(false);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== thumb.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.x - r.width * 0.5,
      y = e.clientY - r.y - r.height * 0.5,
      max = r.width * 0.35;
    const n = Math.max(max, Math.hypot(x, y));
    stick.current!.style.transform =
      "translate(" + (x * max) / n + "px," + (y * max) / n + "px)";
    api.current?.move(x / n, -y / n);
  }
  function track(e: PointerEvent<HTMLElement>) {
    const a = aim.current;
    if (a.id !== e.pointerId) return;
    const x = e.clientX - a.x,
      y = e.clientY - a.y;
    a.d += Math.hypot(x, y);
    if (a.d > 4) api.current?.look(x, y);
    a.x = e.clientX;
    a.y = e.clientY;
  }
  function grab(e: PointerEvent<HTMLElement>) {
    if (intro || hud?.over) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    aim.current = { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0 };
  }
  const left = hud?.cyan ?? 0,
    right = hud?.rose ?? 0;
  const volume = (
    <button
      aria-label="Sound"
      onClick={() => {
        silent.current = !muted;
        api.current?.mute(!muted);
        mute(!muted);
      }}
    >
      {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
    </button>
  );
  return (
    <div dir="ltr" className={s.root} onContextMenu={(e) => e.preventDefault()}>
      <canvas
        key={generation}
        ref={canvas}
        className={s.world}
        onPointerDown={grab}
        onPointerMove={track}
        onPointerUp={(e) => {
          if (aim.current.id === e.pointerId && aim.current.d < 9)
            api.current?.select(e.clientX, e.clientY);
        }}
        onLostPointerCapture={() => {
          aim.current.id = -1;
        }}
      />
      {!hud || error || recovering ? (
        <div className={s.loading}>
          {error ? (
            <>
              <p>تعذّر تحميل المشهد. خاص WebGL 2 يكون خدام</p>
              <button onClick={() => location.reload()}>عاود جرّب</button>
            </>
          ) : (
            <>
              <LoaderCircle className="animate-spin" />
              <b>SPLAT</b>
            </>
          )}
        </div>
      ) : intro ? (
        <div className={s.intro}>
          <div className={s.nav}>
            <a aria-label="Jma3a" href="/">
              <ChevronLeft size={20} />
              JMA3A
            </a>
            {volume}
            <button aria-label="Help" onClick={() => modal(true)}>
              <CircleHelp size={22} />
            </button>
          </div>
          <div className={s.title}>
            <div className={s.logo}>
              SPL<span>AT!</span>
            </div>
            <strong>✦ &nbsp; M I D N I G H T &nbsp; ✦</strong>
            <p dir="rtl">صبغ السطح أكثر من الفريق الوردي فدقيقة!</p>
            <button className={s.start} onClick={start} aria-label="Play">
              <Play size={22} fill="currentColor" />
              يلا نلعبو
            </button>
          </div>
        </div>
      ) : (
        <>
          {hud.danger && <div className={s.hurt} />}
          <div className={s.hud}>
            <button aria-label="Pause" onClick={() => modal(true)}>
              <Pause size={18} fill="currentColor" />
            </button>
            <div className={s.stats}>
              <div>
                <b>{left}%</b>
                <span className={hud.sec <= 10 ? s.last : ""}>
                  0
                  {hud.sec === 60
                    ? "1:00"
                    : "0:" + String(hud.sec).padStart(2, "0")}
                </span>
                <b>{right}%</b>
              </div>
              <section>
                <i style={{ width: left + "%" }} />
                <i style={{ width: right + "%" }} />
              </section>
            </div>
            <button aria-label="Hits" onClick={() => modal(true)}>
              <Sparkles size={16} />
              {hud.hits}
            </button>
          </div>
          {hud.toast && (
            <div className={s.call} key={hud.toast} dir="auto">
              {hud.toast}
            </div>
          )}
          {hud.target !== null && (
            <button
              aria-label="Face rival"
              className={s.seek}
              style={hud.target > 0 ? { right: 14 } : { left: 14 }}
              onClick={() => api.current?.face()}
            >
              {hud.target > 0 ? <ChevronRight /> : <ChevronLeft />}
            </button>
          )}
          <div
            className={s.joy}
            role="application"
            aria-label="Move"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              thumb.current = e.pointerId;
              move(e);
            }}
            onPointerMove={move}
            onLostPointerCapture={(e) => {
              if (e.pointerId === thumb.current) {
                api.current?.move(0, 0);
                thumb.current = -1;
                stick.current!.style.transform = "";
              }
            }}
          >
            <span ref={stick} />
          </div>
          <div className={s.buttons}>
            <button
              className={s.jump}
              aria-label="Jump"
              onPointerDown={() => api.current?.jump()}
            >
              <ArrowUp
                style={{ rotate: hud.air ? "180deg" : "0deg" }}
                strokeWidth={3}
              />
              {hud.air ? "طرطش" : "نقز"}
            </button>
            <button
              className={s.paint}
              aria-label="Paint"
              onPointerDown={(e) => {
                grab(e);
                api.current?.hold(true);
              }}
              onPointerMove={track}
              onLostPointerCapture={() => {
                aim.current.id = -1;
                api.current?.hold(false);
              }}
            >
              <PaintBucket size={30} strokeWidth={2.5} />
              صبغ
            </button>
            <button
              className={s.mega}
              style={{
                background:
                  "conic-gradient(#ffe659 " + hud.charge + "%,#ffffff22 0)",
              }}
              aria-label="Super"
              disabled={hud.charge < 100}
              onPointerDown={() => api.current?.mega()}
            >
              <span>
                <Sparkles size={19} />
                {hud.charge >= 100 ? "SUPER" : hud.charge + "%"}
              </span>
            </button>
          </div>
        </>
      )}
      {!recovering && !error && (help || hud?.over) && (
        <div className={s.overlay}>
          <div className={s.card} dir="rtl">
            {hud?.over ? (
              <>
                <Trophy color="#ffdd57" size={48} />
                <h2>
                  {left === right
                    ? "تعادل!"
                    : left > right
                      ? "ربحتو!"
                      : "الوردي ربح!"}
                </h2>
                <div className={s.final} dir="ltr">
                  <b>{left}%</b> VS <b>{right}%</b>
                </div>
                <p>طرطشتي عليهم {hud.hits} مرة</p>
                <button className={s.start} onClick={start}>
                  <RotateCcw />
                  عاود الجولة
                </button>
              </>
            ) : (
              <>
                <header>
                  <button aria-label="Close" onClick={() => modal(false)}>
                    <X />
                  </button>
                  <h2>كيفاش نلعب؟</h2>
                  {volume}
                </header>
                <p>
                  نتا فالفريق السماوي. تحرك بالدائرة وجرّ الشاشة باش تشوف داير
                  بيك. فوق صباغتك كتزلق بسرعة!
                </p>
                <p>
                  ضغط فين بغيتي تصبغ، ولا شدّ زر الصباغة باش تصبغ بلا توقف. ضرب
                  القراعي الذهبية باش يطرطشو.
                </p>
                <p>
                  نقز وعاود ضغط فالهواء. ملي يعمر السوبر ضغط عليه باش تصبغ مساحة
                  كبيرة. السهم الوردي كيدوّرك للخصم.
                </p>
                <small dir="ltr">
                  WASD · Drag to look · F paint · Space jump · E super
                </small>
                <button className={s.start} onClick={() => modal(false)}>
                  {intro ? "واخا" : "كمّل اللعب"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
