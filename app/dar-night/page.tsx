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
  CloudLightning,
  Eclipse,
  Ghost,
  Sparkles,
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
import { rooms, shades, charms } from "./house";
import { empty, prepare } from "./play";
import s from "./night.module.css";

import { bosses, schools, schoolKeys, gifts, type School } from "./ritual";
const sigils = { volt: CloudLightning, ghost: Ghost, ash: Flame };
function Seal({ kind }: { kind: School }) {
  const Icon = sigils[kind];
  return (
    <div className={s.seal}>
      <svg
        viewBox="0 0 120 120"
        fill="none"
        stroke="currentColor"
        strokeWidth=".8"
      >
        <circle cx="60" cy="60" r="56" strokeDasharray="1 3" strokeWidth="2" />
        <circle cx="60" cy="60" r="52" />
        <circle cx="60" cy="60" r="30" />
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i} transform={`rotate(${45 * i} 60 60)`}>
            <path d="M60 8Q61 16 74 18L60 31 46 18Q59 16 60 8ZM60 13L64 20 60 25 56 20Z" />
            <path d="M75 24L79 14 79 25Z" fill="currentColor" />
          </g>
        ))}
      </svg>
      <Icon strokeWidth={1.5} />
    </div>
  );
}
export default function Night() {
  const music = useRef<HTMLAudioElement>(null);
  const [song, setSong] = useState(false);
  const songStopped = useRef(false);
  const lobbyActive = useRef(false);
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
  useEffect(() => {
    const a = music.current;
    if (!a) return;
    // Keep the title theme through the first spell selection. The room
    // and wedding still have their own music.
    if (v.mode === "title") lobbyActive.current = true;
    else if (v.mode !== "choose") lobbyActive.current = false;
    if (!lobbyActive.current) {
      a.pause();
      a.currentTime = 0;
      return;
    }
    a.volume = 0.72;
    a.muted = v.muted;
    function resume() {
      if (!a || songStopped.current || !lobbyActive.current) return;
      if (document.hidden || a.muted) {
        a.pause();
        return;
      }
      if (a.paused) void a.play().catch(() => {});
    }
    // Retry in the actual gesture handler when audible autoplay is blocked.
    function gesture(e: Event) {
      if (
        e.target instanceof Element &&
        e.target.closest("[data-song], [aria-label='Audio'], a")
      )
        return;
      resume();
    }
    resume();
    document.addEventListener("visibilitychange", resume);
    document.addEventListener("click", gesture, true);
    document.addEventListener("keydown", gesture, true);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      document.removeEventListener("click", gesture, true);
      document.removeEventListener("keydown", gesture, true);
    };
  }, [v.mode, v.muted]);
  function listen() {
    const a = music.current;
    if (!a) return;
    if (!a.paused) {
      songStopped.current = true;
      a.pause();
      return;
    }
    songStopped.current = false;
    if (v.muted) game.current?.action("mute");
    a.muted = false;
    void a.play().catch(() => setSong(false));
  }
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
    win = v.mode === "win",
    choosing = v.mode === "choose",
    picking = choosing || v.mode === "upgrade",
    pact = v.mode === "offer",
    fighting = v.mode === "fight";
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
      data-ready={
        (k === "dash" && v.counter) ||
        (k === "attack" && v.exposed) ||
        (k === "ult" && v.mana >= 100) ||
        (k === "spell" && v.bound > 0 && !v.spell)
      }
      className={s[k]}
      style={
        {
          "--ink": schools[v.school].color,
          "--progress":
            (k === "ult"
              ? v.mana / 100
              : k === "attack"
                ? v.charge
                : cd / total) *
              360 +
            "deg",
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
      {k === "ult" && v.mana < 100 ? (
        <b>{v.ascend > 0 ? v.ascend.toFixed(1) : Math.floor(v.mana) + "%"}</b>
      ) : cd > 0.1 && k !== "attack" ? (
        <b>{cd.toFixed(1)}</b>
      ) : (
        <Icon />
      )}
      <span>{k === "dash" && v.counter ? "دابا!" : label}</span>
      <kbd>{shortcut}</kbd>
    </button>
  );
  return (
    <div className={s.root} dir="rtl" onContextMenu={(e) => e.preventDefault()}>
      <audio
        ref={music}
        loop
        preload="none"
        src="/dar-night/lobby.mp3"
        onPlaying={() => {
          setSong(true);
          game.current?.lobbySong(true);
        }}
        onPause={() => {
          setSong(false);
          game.current?.lobbySong(false);
        }}
      />
      {(v.mode === "release" || v.mode === "ending") && (
        <div className={s.farewell}>
          <strong>{v.subtitle}</strong>
        </div>
      )}
      <canvas ref={ref} aria-label="دار الغولة" />
      <div
        className={s.lens}
        style={{ "--blood": v.hurt * 1.65 } as CSSProperties}
      />
      {v.reel && !v.paused && (
        <div className={s.reel} data-scene={v.reel}>
          {v.subtitle && (
            <p>
              <b>{v.speaker}</b> {v.subtitle}
            </p>
          )}
          {!v.guest && (
            <button onClick={() => act("skip")} aria-label="Skip">
              دوز المشهد ⟪
            </button>
          )}
        </div>
      )}
      {v.mode === "loading" && (
        <div className={s.loading}>
          <Eye />
          كيتحلّ الباب…
        </div>
      )}
      {v.mode === "error" && (
        <div className={s.overlay}>
          <p>ما قدرناش نحلّو الدار. جرّب متصفّح فيه WebGL 2.</p>
          <a href="/">رجع للألعاب</a>
        </div>
      )}
      {!v.reel &&
        v.mode !== "loading" &&
        v.mode !== "release" &&
        v.mode !== "ending" && (
          <div className={s.tools}>
            {active && !v.guest ? (
              <button aria-label="Pause" onClick={() => act("pause")}>
                <Pause />
              </button>
            ) : (
              <a aria-label="رجع للألعاب" href="/">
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
          <a href="/dar-night/wedding" className={s.wedding}>
            <span>الليلة الثانية • لعب بجوج</span>
            <strong>عرس الجنون</strong>
          </a>
          <h2>الليلة اللّولة　·　العهد المسكون</h2>
          {v.fail && (
            <p role="alert">تعذّر الاتصال. تأكّد من الرابط وعاود جرّب.</p>
          )}
          {!v.invite && (
            <button className={s.start} onClick={() => act("begin")}>
              <Flame size={18} /> دخل للدار <ArrowLeft size={18} />
            </button>
          )}
          <div className={s.menuRow}>
            <button onClick={() => act("pair")}>
              {v.invite ? "دخل عند صاحبك" : "لعب بجوج"}
            </button>
            <button onClick={() => act(v.invite ? "leave" : "haven")}>
              {v.invite ? "رجوع" : "خيمة يامنة　✦ " + v.memory.souls}
            </button>
          </div>
          <button
            data-song=""
            className={s.listen}
            aria-pressed={song}
            onClick={listen}
          >
            <AudioLines size={15} />
            {song ? "حبس الموسيقى" : "سمع أغنية آ نورة"}
          </button>
        </section>
      )}
      {(v.mode === "wait" || v.offline) && (
        <div className={s.overlay}>
          <h2>
            {v.offline
              ? "تقطّع الاتصال…"
              : v.guest
                ? "كندخلو للدار…"
                : "عيّط لصاحبك"}
          </h2>
          {v.code && !v.guest && (
            <>
              <strong dir="ltr" data-room={v.code}>
                {v.code}
              </strong>
              <p>
                نورة ودريس، بجوج بقلب واحد. نورة كتختار البركات ودريس كيساندها
                بالرعد.
              </p>
              <button
                className={s.start}
                onClick={async (e) => {
                  const url =
                      location.origin + location.pathname + "?room=" + v.code,
                    button = e.currentTarget;
                  try {
                    await navigator.clipboard.writeText(url);
                    button.textContent = "تنسخ الرابط";
                  } catch {
                    window.prompt("نسخ الرابط", url);
                  }
                }}
              >
                نسخ رابط الدعوة
              </button>
            </>
          )}
          <button className={s.listen} onClick={() => act("leave")}>
            رجع للبداية
          </button>
        </div>
      )}
      {v.mode === "haven" && (
        <section className={s.haven}>
          <div>
            <small>
              ملجأ الرّواح　✦ {v.memory.souls}　·　الموتات {v.memory.deaths}
            </small>
            <h2>لالّة يامنة</h2>
            <p>{v.subtitle || "اللي شريتي هنا كيبقى معاك فكلّ ليلة."}</p>
            {!v.guest &&
              charms.map((item, i) => {
                const owned = !!(v.memory.owned & (1 << i));
                return (
                  <button
                    key={item.name}
                    data-charm={i}
                    disabled={owned || v.memory.souls < item.cost}
                    onClick={() => act("buy-" + i)}
                  >
                    <span>
                      {item.name}
                      <em>{item.desc}</em>
                    </span>
                    <strong>{owned ? "عندك" : "✦ " + item.cost}</strong>
                  </button>
                );
              })}
            {!v.guest && (
              <button
                className={s.start}
                onClick={() => act(v.visit ? "continue" : "begin")}
              >
                {v.visit ? "كمّل الرحلة" : "بدا ليلة جديدة"}{" "}
                <ArrowLeft size={16} />
              </button>
            )}
            <button className={s.listen} onClick={() => act("leave")}>
              رجع للبداية
            </button>
          </div>
        </section>
      )}
      {v.guest && (picking || pact) && (
        <div className={s.overlay}>
          <h2>تسنّى نورة تختار…</h2>
          <p>{v.subtitle}</p>
        </div>
      )}
      {!v.guest && (picking || pact) && (
        <section className={s.draft} key={v.mode + v.wave}>
          <div className={s.ornament}>
            {pact
              ? "الغولة"
              : choosing
                ? "الليلة اللّولة"
                : `ربحتي على ${bosses[v.wave].name} · رجعات ليك حتّى ٣٢ صحّة`}
          </div>
          <h2>
            {pact
              ? "العهد المسكون"
              : choosing
                ? "اختار السّحر ديالك"
                : "زيد قوّة للسّحر ديالك"}
          </h2>
          {choosing ? (
            <p>
              {v.unlocked
                ? "خاتم الدّار محلول · غتبدا بنصّ الخاتم عامر"
                : "ثلاثة كيتسنّاوْك فوسط الدّار. شنو غتدّي معاك؟"}
            </p>
          ) : (
            <p>« {v.subtitle} »</p>
          )}
          {picking ? (
            <div className={s.cards}>
              {schoolKeys.map((id, i) => {
                const school = schools[id],
                  card = choosing ? school : gifts[v.options[i]];
                return (
                  <button
                    key={id}
                    data-pick={i}
                    aria-pressed={v.choice === "pick-" + i}
                    style={
                      {
                        "--ink": school.color,
                        "--delay": i * 0.075 + "s",
                      } as CSSProperties
                    }
                    onClick={() => act("pick-" + i)}
                  >
                    <Seal kind={id} />
                    <div>
                      <strong>{card.name}</strong>
                      <span>{card.desc}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className={s.deal}>
              <button
                aria-pressed={v.choice === "accept"}
                onClick={() => act("accept")}
                data-oath="accept"
              >
                <Eclipse />
                <strong>نقبل العهد</strong>
                <span>
                  كتضرب بالضّوبل والخاتم كيعمر. صحّتك والحدّ ديالها كيتقسمو على
                  جوج.
                </span>
              </button>
              <button
                aria-pressed={v.choice === "refuse"}
                onClick={() => act("refuse")}
                data-oath="refuse"
              >
                <Sparkles />
                <strong>ما نبيعش روحي</strong>
                <span>كترجّع ٢٥ ديال الصحّة وكتبقى حرّ.</span>
              </button>
            </div>
          )}
          <div className={s.verse}>
            {v.choice
              ? "منين يسالي الكلام، غتكمل المواجهة…"
              : pact
                ? "الغولة ما كتنسا شكون عطاها الكلمة"
                : choosing
                  ? "كلّ سحر كيتبدّل بالخيوط ولا بالضربة المشحونة"
                  : `دابا غتواجه ${bosses[v.wave + 1].name}`}
          </div>
        </section>
      )}
      {active && !v.reel && (
        <>
          <div className={s.progress} data-area={v.room}>
            {v.rescue ? "باب الريح" : rooms[v.room].name}　
            <bdi dir="ltr">{v.room + 1} / 6</bdi>　✦{" "}
            {v.code ? v.souls : v.memory.souls}
          </div>
          {v.visit && !v.guest && !v.paused && (
            <button className={s.trade} onClick={() => act("trade")}>
              ✦　هضر مع يامنة
            </button>
          )}
          <div className={s.stats}>
            <div>
              <strong>
                {v.code
                  ? v.guest
                    ? "دريس · نورة"
                    : "نورة · دريس"
                  : v.contract
                    ? "نورة · ملعونة"
                    : "نورة"}
              </strong>
              <span>
                {v.hp} / {v.maxHp}
              </span>
            </div>
            <i>
              <em style={{ width: (100 * v.hp) / v.maxHp + "%" }} />
            </i>
            <i>
              <em style={{ width: v.stamina + "%" }} />
            </i>
          </div>
          {v.mode === "fight" ? (
            <div className={s.boss}>
              <b>
                {v.trial
                  ? "الحاجز مسدود"
                  : v.shade >= 0
                    ? shades[v.shade].name
                    : bosses[v.wave].name}{" "}
                <small dir="ltr">
                  {v.shade >= 0
                    ? rooms[v.room].guards > 1
                      ? v.guard + 1 + " / " + rooms[v.room].guards
                      : ""
                    : v.wave + 1 + " / 3"}
                </small>
              </b>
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
              {v.fork ? (
                <bdi dir="ltr">
                  <span style={{ color: "#efbeff" }}>
                    ← {shades[v.west].name}
                  </span>
                  　✦　
                  <span style={{ color: "#ffce70" }}>
                    {shades[v.east].name} →
                  </span>
                </bdi>
              ) : v.rescue ? (
                <>
                  دوز من القنطرة　
                  <span dir="ltr">{Math.floor(v.rescued * 100)}%</span>
                </>
              ) : (
                <>
                  {v.open
                    ? "دوز لـ" + rooms[Math.min(5, v.room + 1)].name
                    : rooms[v.room].name}{" "}
                  <span>{v.approach > 0 ? "ردّ بالك" : v.meters + " م"}</span>
                </>
              )}
            </div>
          )}
          {v.rescue && !v.inside && (
            <b
              className={s.arrow}
              style={{ transform: "rotate(" + -v.bearing + "rad)" }}
            >
              ▲
            </b>
          )}
          {fighting && !v.paused && (
            <>
              <div className={s.streak} aria-label="combo">
                {Array.from({ length: 5 }, (_, i) => (
                  <i key={i} data-on={i < v.combo} />
                ))}
              </div>
              <div className={s.boons}>
                {v.bloodfire && (
                  <span
                    className={s.bloodfire}
                    data-active={v.charge >= 1 && v.hp > 4}
                  >
                    {v.hp > 4
                      ? "عافية العهد • المشحونة −٤ ♥"
                      : "عافية العهد • خامدة"}
                  </span>
                )}
                {v.ascend > 0 && <span>ليلة بلا قمر</span>}
                {v.bound > 0 && <span>الخيوط</span>}
                {v.fire > 0 && <span>فجّر الجمر</span>}
                {v.echo > 0 && <span>خيالي</span>}
              </div>
            </>
          )}
          <div className={s.message} data-dialogue={!!v.subtitle}>
            {v.subtitle ? (
              <p>
                {v.speaker && <strong>{v.speaker}　</strong>}« {v.subtitle} »
              </p>
            ) : v.hint ? (
              <b>{v.hint}</b>
            ) : v.mode === "explore" ? (
              <span>حرّك صبعك باش تشوف　·　دفع العصا للآخر باش تجري</span>
            ) : null}
          </div>
          {fighting && v.hint && v.subtitle && (
            <div className={s.message}>
              <b>{v.hint}</b>
            </div>
          )}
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
              <div
                className={s.pad}
                data-fight={fighting}
                data-sealed={v.trial}
              >
                {fighting &&
                  hot(
                    "spell",
                    v.spell,
                    7,
                    v.guest ? "الرعد" : schools[v.school].short,
                    v.guest ? CloudLightning : sigils[v.school],
                    "R",
                  )}
                {fighting && hot("ult", 0, 1, "الخاتم", Eclipse, "T")}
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
          <h2>{v.paused ? "خود نَفَس" : win ? "تحلّ الباب" : "طفات الشمعة"}</h2>
          <p>
            {v.paused
              ? "بقا ضاغط باش تقوّي الضربة. تفادى فاللحظة اللّخرة، وضرب ملي يضوي القناع. إلا قربات ليك، شدّها بالخيوط."
              : win
                ? "سكتات الغولة… ومن مورا الباب سمعتي ثلاث دقّات."
                : "ملي تحمار الأرض، تسنّى حتّى تقرّب الدواير يتلاقاو وعاد تفادى. إلا بانت الخضرا، دخل ليها."}
          </p>
          {!v.paused && <p>« {v.subtitle} »</p>}
          {win && <strong>تحلّ خاتم الدّار! من دابا غتبدا بطاقة ٥٠٪</strong>}
          {v.paused && fighting && (
            <div className={s.loadout}>
              <strong>
                {schools[v.school].name}　·　
                {v.gifts.map((g) => gifts[g].name).join(" · ") || "الخاتم"}
              </strong>
              <br />
              {schools[v.school].desc} عمّر الخاتم بالضرب والتفادي باش تطلق ليلة
              بلا قمر.
            </div>
          )}
          {v.paused && (
            <label className={s.mix}>
              صوت الغولة · الزمجرة{" "}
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
          {!v.guest && (
            <button
              className={s.start}
              onClick={() =>
                act(v.paused ? "pause" : v.mode === "loss" ? "haven" : "begin")
              }
            >
              {v.paused ? <Play size={18} /> : <RotateCcw size={18} />}
              {v.paused
                ? "كمّل"
                : v.mode === "loss"
                  ? "رجع لملجأ الرّواح"
                  : "عاود الليلة"}
            </button>
          )}
          {v.code && (
            <button className={s.listen} onClick={() => act("leave")}>
              خرج من البيت
            </button>
          )}
          {win && (
            <a href="/dar-night/wedding" className={s.start}>
              كمّل لعرس الجنون <ArrowLeft size={16} />
            </a>
          )}
          <a href="/">رجع للألعاب</a>
        </div>
      )}
    </div>
  );
}
