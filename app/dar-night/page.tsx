"use client";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type CSSProperties,
} from "react";
import {
  ArrowLeft,
  AudioLines,
  VolumeX,
  Pause,
  Focus,
  Wind,
  Orbit,
  Zap,
  Maximize,
  Minimize,
  RotateCcw,
  Play,
  Eye,
  Flame,
} from "lucide-react";
import { empty, prepare } from "./play";
import s from "./night.module.css";

export default function Night() {
  const [v, show] = useState(empty),
    [full, setFull] = useState(false),
    [monster, setMonster] = useState(35);
  const ref = useRef<HTMLCanvasElement>(null),
    game = useRef<Awaited<ReturnType<typeof prepare>>>(undefined),
    stick = useRef(-1);
  useEffect(() => {
    const controller = new AbortController();
    prepare(ref.current!, show, controller.signal)
      .then((g) => {
        if (g) {
          game.current = g;
          setMonster(g.level);
        }
      })
      .catch((err) => {
        console.error(err);
        if (!controller.signal.aborted) show({ ...empty, mode: "error" });
      });
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => {
      controller.abort();
      document.removeEventListener("fullscreenchange", sync);
    };
  }, []);
  const act = (k: string) => game.current?.action(k);
  function joystick(e: PointerEvent<HTMLDivElement>) {
    if (!game.current) return;
    const obj = e.currentTarget,
      a = game.current.stick;
    if (e.type === "pointerdown") {
      if (stick.current >= 0 && obj.hasPointerCapture(stick.current)) return;
      stick.current = e.pointerId;
      obj.setPointerCapture(stick.current);
    }
    if (e.pointerId !== stick.current) return;
    const r = obj.getBoundingClientRect();
    let x = e.clientX - r.left - r.width * 0.5,
      y = e.clientY - r.top - r.height * 0.5;
    if (!["pointermove", "pointerdown"].includes(e.type)) {
      x = y = 0;
      stick.current = -1;
    }
    const d = Math.max(r.width * 0.3, Math.hypot(x, y));
    a.x = x / d;
    a.y = y / d;
    obj.style.setProperty("--x", a.x * 30 + "%");
    obj.style.setProperty("--y", a.y * 30 + "%");
  }
  const active = v.mode === "fight" || v.mode === "explore",
    win = v.mode === "win";
  const hot = (
    k: string,
    cd: number,
    total: number,
    label: string,
    Icon: typeof Zap,
    shortcut: string,
  ) => (
    <button
      aria-label={k}
      data-ready={(k === "dash" && v.counter) || (k === "attack" && v.exposed)}
      className={s[k]}
      style={
        {
          "--progress": (k === "attack" ? v.charge : cd / total) * 360 + "deg",
        } as CSSProperties
      }
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        act(k);
      }}
      onPointerUp={() => {
        if (k === "attack") act("release");
      }}
      onPointerCancel={() => {
        if (k === "attack") act("cancel");
      }}
      onLostPointerCapture={() => {
        if (k === "attack") act("cancel");
      }}
      onClick={(e) => {
        if (!e.detail) {
          act(k);
          if (k === "attack") act("release");
        }
      }}
    >
      {cd > 0.1 && k !== "attack" ? <b>{cd.toFixed(1)}</b> : <Icon />}
      <span>{k === "dash" && v.counter ? "دابا!" : label}</span>
      <kbd>{shortcut}</kbd>
    </button>
  );
  return (
    <div className={s.root} dir="rtl" onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={ref} aria-label="دار الغولة" />
      <div
        className={s.lens}
        style={{ "--blood": v.hurt * 1.65 } as CSSProperties}
      />
      {v.mode === "loading" && (
        <div className={s.loading}>
          <Eye />
          كيتحلّ الباب…
        </div>
      )}
      {v.mode === "error" && (
        <div className={s.overlay}>
          <p>ما قدرناش نحلّو الدار. جرّب متصفّح فيه WebGL 2.</p>
          <a href="/dar-lghoula">رجع للّعبة</a>
        </div>
      )}
      {v.mode !== "loading" && (
        <div className={s.tools}>
          {active ? (
            <button aria-label="Pause" onClick={() => act("pause")}>
              <Pause />
            </button>
          ) : (
            <a aria-label="Back" href="/dar-lghoula">
              <ArrowLeft />
            </a>
          )}
          <button aria-label="Audio" onClick={() => act("mute")}>
            {v.muted ? <VolumeX /> : <AudioLines />}
          </button>
          {typeof document !== "undefined" && document.fullscreenEnabled && (
            <button
              aria-label="Fullscreen"
              onClick={() => {
                if (full) void document.exitFullscreen();
                else
                  void document.documentElement
                    .requestFullscreen()
                    .catch(() => {});
              }}
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          )}
        </div>
      )}
      {v.mode === "title" && (
        <section className={s.title}>
          <small dir="ltr">DAR LGHOULA　 /　 3D</small>
          <h1>دار الغولة</h1>
          <h2>الليلة اللّولة　·　باب دار جدّاتي</h2>
          <p>
            جدّاتك وصّاتك ما تحلّيش الباب…
            <br />
            ودابا كتنادي عليك من موراه.
          </p>
          <button className={s.start} onClick={() => act("begin")}>
            <Flame size={18} /> دخل للدار <ArrowLeft size={18} />
          </button>
          <div className={s.tip}>دير السماعات وقلب التليفون بالعرض</div>
        </section>
      )}
      {active && (
        <>
          <div className={s.stats}>
            <div>
              <strong>نورة</strong>
              <span>{v.hp} / 100</span>
            </div>
            <i>
              <em style={{ width: v.hp + "%" }} />
            </i>
            <i>
              <em style={{ width: v.stamina + "%" }} />
            </i>
          </div>
          {v.mode === "fight" ? (
            <div className={s.boss}>
              <b>مولات القناع</b>
              <i>
                <em style={{ width: v.boss + "%" }} />
              </i>
              <button
                aria-label="lock"
                aria-pressed={v.locked}
                onClick={() => act("lock")}
              >
                <Focus size={17} />
                {v.locked ? "حرّر الكاميرا" : "ثبّت النظر"}
              </button>
            </div>
          ) : (
            <div className={s.quest}>
              تبع الصوت حتّى توصل للباب <span>{v.meters} م</span>
            </div>
          )}
          <div
            className={s.message}
            data-dialogue={v.mode === "explore" && !!v.subtitle}
          >
            {v.subtitle ? (
              <p>« {v.subtitle} »</p>
            ) : v.hint ? (
              <b>{v.hint}</b>
            ) : v.mode === "explore" ? (
              <span>حرّك صبعك باش تشوف　·　دفع العصا للآخر باش تجري</span>
            ) : null}
          </div>
          {!v.paused && (
            <>
              <div
                className={s.stick}
                aria-label="move"
                onPointerDown={joystick}
                onPointerMove={joystick}
                onPointerUp={joystick}
                onPointerCancel={joystick}
                onLostPointerCapture={joystick}
              >
                <span />
              </div>
              <div className={s.pad}>
                {hot("dash", v.roll, 1.08, "تفادى", Wind, "SPACE")}
                {hot("skill", v.skill, 8, "خيوط", Orbit, "E")}
                {hot(
                  "attack",
                  v.cast,
                  0.7,
                  v.charge >= 1 ? "سيّب" : "ضرب",
                  Zap,
                  "F",
                )}
              </div>
              <div className={s.keyboard} dir="ltr">
                WASD　·　Shift　·　Drag　·　Hold F　·　Q
              </div>
            </>
          )}
        </>
      )}
      {(v.paused || win || v.mode === "loss") && (
        <div className={s.overlay}>
          <small>
            {v.paused
              ? "اللعبة واقفة"
              : win
                ? "سالات الليلة اللّولة"
                : "الغولة خدات سميتك"}
          </small>
          <h2>
            {v.paused ? "خود نَفَس" : win ? "تهرّس القناع" : "طفات الشمعة"}
          </h2>
          <p>
            {v.paused
              ? "بقا ضاغط باش تقوّي الضربة. تفادى فاللحظة اللّخرة، وضرب ملي يضوي القناع. إلا قربات ليك، شدّها بالخيوط."
              : win
                ? "سمعتي صوت ختك من مورا الباب… «نورة، هادي ماشي جدّاتي!»"
                : "ملي تحمار الأرض، تسنّى حتّى تقرّب الدواير يتلاقاو وعاد تفادى. إلا بانت الخضرا، دخل ليها."}
          </p>
          {v.paused && (
            <label className={s.mix}>
              صوت الغولة{" "}
              <input
                dir="ltr"
                type="range"
                min="0"
                max="100"
                value={monster}
                onChange={(e) => {
                  const n = e.target.valueAsNumber;
                  setMonster(n);
                  game.current?.volume(n);
                }}
              />
              <output dir="ltr">{monster}%</output>
            </label>
          )}
          <button
            className={s.start}
            onClick={() => act(v.paused ? "pause" : "begin")}
          >
            {v.paused ? <Play size={18} /> : <RotateCcw size={18} />}
            {v.paused ? "كمّل" : "عاود الليلة"}
          </button>
          <a href="/dar-lghoula">رجع لدار الغولة</a>
        </div>
      )}
    </div>
  );
}
