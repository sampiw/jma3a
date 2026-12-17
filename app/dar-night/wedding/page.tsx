"use client";
import {
  useState,
  useEffect,
  useRef,
  type PointerEvent,
  type CSSProperties,
} from "react";
import {
  ArrowLeft,
  AudioLines,
  VolumeX,
  Users,
  Wind,
  Zap,
  Eclipse,
  Orbit,
  Pause,
  Play,
  Copy,
  Share2,
  Focus,
  ChevronLeft,
  Check,
  Crown,
  Gem,
  HeartPulse,
  RotateCcw,
  UserRound,
} from "lucide-react";
import s from "../night.module.css";
import w from "./party.module.css";
import { initial, session } from "./session";
import { combat, palette } from "./game";
import { gifts, jobs, names, skills, titles } from "./state";
import { lines, type Speech } from "./words";
export default function Party() {
  const canvas = useRef<HTMLCanvasElement>(null),
    game = useRef<Awaited<ReturnType<typeof session>>>(undefined),
    finger = useRef(-1);
  const [v, show] = useState(initial),
    [code, type] = useState(""),
    [copied, copy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    type(new URLSearchParams(location.search).get("room")?.toUpperCase() || "");
    session(canvas.current!, controller.signal, show)
      .then((g) => {
        game.current = g;
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          console.error(err);
          show({ ...initial, ui: "error" });
        }
      });
    return () => controller.abort();
  }, []);
  const act = (k: string, n = 0) => game.current?.action(k, n);
  const g = v.world,
    phase = g.phase,
    i = v.slot,
    h = g.heroes[i],
    other = g.heroes[1 - i],
    battle = combat(phase),
    inGame = v.ui === "game",
    over = phase === "loss" || phase === "win",
    boss = g.enemies.find((e) => e.id === 6);
  const speech = g.line ? lines[g.line as Speech] : null;
  const link = () => location.origin + location.pathname + "?room=" + v.code;
  async function invite(share: boolean) {
    try {
      if (share && navigator.share) {
        await navigator.share({ url: link(), title: "عرس الجنون" });
        return;
      }
      await navigator.clipboard.writeText(link());
      copy(true);
      setTimeout(() => copy(false), 2100);
    } catch {}
  }
  function joystick(e: PointerEvent<HTMLDivElement>) {
    if (!game.current) return;
    const el = e.currentTarget,
      a = game.current.stick;
    if (e.type === "pointerdown") {
      if (finger.current >= 0 && el.hasPointerCapture(finger.current)) return;
      finger.current = e.pointerId;
      el.setPointerCapture(e.pointerId);
    }
    if (finger.current !== e.pointerId) return;
    const r = el.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2,
      d = Math.max(r.width * 0.3, Math.hypot(x, y));
    if (e.type === "pointermove" || e.type === "pointerdown") {
      a.x = x / d;
      a.y = y / d;
    } else {
      finger.current = -1;
      a.x = a.y = 0;
    }
    el.style.setProperty("--x", a.x * 30 + "%");
    el.style.setProperty("--y", a.y * 30 + "%");
  }
  const btn = (
    key: string,
    cls: string,
    Icon: typeof Zap,
    label: string,
    shortcut: string,
    cd = 0,
  ) => (
    <button
      className={cls}
      aria-label={key}
      style={
        {
          "--progress":
            (key === "attack"
              ? h.charge
              : key === "special"
                ? h.power / 100
                : cd / 7) *
              360 +
            "deg",
        } as CSSProperties
      }
      data-ready={
        key === "special"
          ? h.power === 100
          : key === "dash" &&
            g.enemies.some(
              (e) =>
                e.tell > 0 &&
                e.tell < 0.3 &&
                e.move !== 2 &&
                Math.hypot(h.x - e.tx, h.y - e.ty) < e.radius,
            )
      }
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        act(key);
      }}
      onPointerUp={() => key === "attack" && act("release")}
      onPointerCancel={() => key === "attack" && act("cancel")}
      onLostPointerCapture={() => key === "attack" && act("cancel")}
      onClick={(e) => {
        if (!e.detail) {
          act(key);
          if (key === "attack") act("release");
        }
      }}
    >
      {key === "special" && h.power < 100 ? (
        <b>{h.power}%</b>
      ) : cd > 0.05 ? (
        <b>{cd.toFixed(1)}</b>
      ) : (
        <Icon />
      )}
      <span>{label}</span>
      <kbd>{shortcut}</kbd>
    </button>
  );
  const back = (
    <a href="/dar-night" aria-label="رجع للدار">
      <ArrowLeft />
    </a>
  );
  const people = (
    <>
      <div className={w.roles}>
        {names.map((name, j) => (
          <button
            key={name}
            disabled={v.ready || (j === 2 && !v.unlocked)}
            aria-pressed={v.role === j}
            onClick={() => act("role", j)}
          >
            {name}
            {j === 2 && !v.unlocked ? " 🔒" : ""}
          </button>
        ))}
      </div>
      <p>{jobs[v.role]}</p>
    </>
  );
  return (
    <div
      className={s.root + " " + w.wrap}
      dir="rtl"
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas ref={canvas} aria-label="عرس الجنون" />
      <div
        className={s.lens}
        style={{ "--blood": h.damage * 2 } as CSSProperties}
      />
      {v.ui === "loading" ? (
        <div className={s.loading}>
          <Crown />
          كيحضّرو العرس…
        </div>
      ) : (
        <div
          className={s.tools}
          style={
            inGame && (phase === "release" || (phase === "win" && g.age < 3.1))
              ? { display: "none" }
              : undefined
          }
        >
          {inGame && !over ? (
            <button aria-label="Pause" onClick={() => act("pause")}>
              <Pause />
            </button>
          ) : (
            back
          )}
          <button aria-label="Audio" onClick={() => act("mute")}>
            {v.muted ? <VolumeX /> : <AudioLines />}
          </button>
          {inGame && battle && (
            <button
              aria-label="lock"
              onClick={() => act("lock")}
              aria-pressed={v.locked}
            >
              <Focus />
            </button>
          )}
        </div>
      )}
      {!inGame && v.ui !== "loading" && (
        <section className={w.lobby} data-ui={v.ui}>
          <div className={w.sheet}>
            <small>دار الغولة　✦　الليلة الثانية</small>
            <h1>عرس الجنون</h1>
            {v.ui === "error" ? (
              <>
                <p>ما تحلّاتش القاعة. جرّب متصفّح فيه WebGL 2.</p>
                <a href="/dar-night">رجع للدار</a>
              </>
            ) : v.ui === "home" ? (
              <>
                {people}
                <button
                  className={s.start}
                  onClick={() => void game.current?.open("")}
                >
                  <Users size={18} />
                  صايب عرس بجوج
                  <ChevronLeft size={18} />
                </button>
                <div className={w.row}>
                  <button onClick={() => act("join")}>عندي كود</button>
                  <button onClick={() => act("solo")}>
                    <UserRound size={15} />
                    لعب مع مرافق
                  </button>
                </div>
              </>
            ) : v.ui === "busy" ? (
              <p>كنتّاصلو بالدار…</p>
            ) : v.ui === "join" ? (
              <form
                className={w.form}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (/^[A-F0-9]{8}$/.test(code)) void game.current?.open(code);
                }}
              >
                <input
                  aria-label="كود العرس"
                  dir="ltr"
                  placeholder="كود العرس"
                  value={code}
                  maxLength={8}
                  onChange={(e) =>
                    type(e.target.value.toUpperCase().replace(/[^A-F0-9]/g, ""))
                  }
                />
                <button disabled={code.length !== 8} className={s.start}>
                  <Users size={18} />
                  دخل للعرس
                  <ChevronLeft size={16} />
                </button>
              </form>
            ) : (
              <>
                <div className={w.invite}>
                  <button aria-label="نسخ الرابط" onClick={() => invite(false)}>
                    {copied ? <Check /> : <Copy />}
                    <b dir="ltr">{v.code}</b>
                  </button>
                  <button onClick={() => invite(true)}>
                    <Share2 size={15} />
                    {copied ? "تنسخ الرابط" : "عزم صاحبك"}
                  </button>
                </div>
                {people}
                <button
                  disabled={v.ready}
                  className={s.start}
                  onClick={() => act("ready")}
                >
                  <Play size={16} />
                  {v.ready ? "كنتسنّاو صاحبك…" : "أنا واجد"}
                  <ChevronLeft size={16} />
                </button>
                <p>
                  {v.online
                    ? v.partnerReady
                      ? "صاحبك واجد!"
                      : "صاحبك وصل للعرس"
                    : "صيفط الرابط ولا الكود لصاحبك"}
                </p>
              </>
            )}
            {v.message && <p role="alert">{v.message}</p>}
            {(v.ui === "room" || v.ui === "join") && (
              <button className={w.return} onClick={() => act("home")}>
                رجع
              </button>
            )}
          </div>
        </section>
      )}
      {inGame && (
        <>
          {(phase === "release" ||
            phase === "change" ||
            phase === "entrance") && <div className={w.cinema} />}
          {v.skip && !v.paused && (
            <button className={w.skip} onClick={() => act("skip")}>
              {v.voted ? "كنتسنّاو صاحبك…" : "دوز المشهد ‹"}
            </button>
          )}
          {!over && (
            <>
              {(battle || phase === "hall") && (
                <>
                  <div className={s.stats + " " + w.hp}>
                    {[h, other].map((p, j) => (
                      <section key={j}>
                        <div>
                          <strong style={{ color: palette[p.role] }}>
                            {names[p.role]}
                            {j === 1 ? (v.pair ? " · صاحبك" : " · مرافق") : ""}
                          </strong>
                          <span>{p.hp}</span>
                        </div>
                        <i>
                          <em
                            style={{
                              width: p.hp + "%",
                              background: palette[p.role],
                            }}
                          />
                        </i>
                      </section>
                    ))}
                  </div>
                  <div className={w.task}>
                    <b>{titles[phase]}</b>
                    {battle && !boss && <span>　{g.enemies.length}</span>}
                    {boss && (
                      <div className={w.bar}>
                        <i
                          style={{ width: (boss.hp / boss.life) * 100 + "%" }}
                        />
                      </div>
                    )}
                    {phase === "hall" && (
                      <div>
                        {Math.hypot(h.x, h.y + 7) < 3.55
                          ? "سمع آش كيقولوا…"
                          : Math.ceil(Math.hypot(h.x, h.y + 7)) + " م"}
                      </div>
                    )}
                  </div>
                </>
              )}
              {speech && phase !== "gift" && (
                <div
                  className={w.line}
                  data-scene={phase === "change" || phase === "entrance"}
                >
                  <strong>{speech[0]}　</strong>
                  {speech[1]}
                </div>
              )}
              {phase === "hall" && (
                <div className={w.hint}>
                  {Math.hypot(h.x, h.y + 7) < 3.55
                    ? "هادي هي الكوشة…"
                    : "مشي للعروسة اللي فآخر القاعة"}
                </div>
              )}
              {battle && (
                <div className={w.hint}>
                  {!h.hp
                    ? "صاحبك يقدر يفيّقك　" + Math.floor(100 * h.revive) + "٪"
                    : !other.hp
                      ? "قرّب لصاحبك وبقا حداه"
                      : g.veil
                        ? "دخل للدائرة الذهبية باش تحيّد السحر"
                        : g.trail.length
                          ? "بعد على خطاويك! جرّ العروسة ليهم"
                          : g.enemies.every(
                                (e) => Math.hypot(e.x - h.x, e.y - h.y) > 4.65,
                              ) &&
                              !g.enemies.some((e) => e.move === 2 && e.tell)
                            ? "قرّب ولا بقا ضاغط باش تضرب من بعيد"
                            : g.enemies.some((e) => e.move === 2 && e.tell > 0)
                              ? "دخل للدّائرة الخضرا!"
                              : other.ultimate > 0 && h.power === 100
                                ? "طلق الخاتم دابا!"
                                : g.enemies.some(
                                      (e) => e.mark > 0 && e.markedBy !== i,
                                    )
                                  ? "ضرب باش تفجّر السّحر!"
                                  : g.combos
                                    ? "ضربات بجوج × " + g.combos
                                    : "شدّ الضربة باش تشحنها"}
                </div>
              )}
              {!v.paused && (battle || phase === "hall") && h.hp > 0 && (
                <>
                  <div
                    aria-label="move"
                    className={s.stick}
                    onPointerDown={joystick}
                    onPointerMove={joystick}
                    onPointerUp={joystick}
                    onPointerCancel={joystick}
                    onLostPointerCapture={joystick}
                  >
                    <span />
                  </div>
                  <div className={s.pad} data-fight="true">
                    {btn("dash", s.dash, Wind, "تفادى", "Space", h.cd)}
                    {battle && (
                      <>
                        {btn(
                          "skill",
                          s.skill,
                          Orbit,
                          skills[h.role],
                          "E",
                          h.skill,
                        )}
                        {btn("special", s.ult, Eclipse, "الخاتم", "T")}
                        {btn(
                          "attack",
                          s.attack,
                          Zap,
                          h.charge >= 0.95 ? "سيّب" : "ضرب",
                          "F",
                        )}
                      </>
                    )}
                  </div>
                  <div className={s.keyboard} dir="ltr">
                    WASD　·　Drag　·　Q
                  </div>
                </>
              )}
            </>
          )}
          {phase === "gift" && (
            <section className={s.draft}>
              <h2>صندوق جدّاتي</h2>
              <p>
                {h.artifact >= 0
                  ? "تختارت الحليّة، تسنّى صاحبك…"
                  : "اختار الحليّة اللي غتلبس"}
              </p>
              <div className={s.cards}>
                {gifts.map(([name, description], j) => {
                  const Icon = [Gem, HeartPulse, Crown][j];
                  return (
                    <button
                      key={name}
                      style={{ "--ink": palette[j] } as CSSProperties}
                      aria-pressed={h.artifact === j}
                      onClick={() => act("pick", j)}
                    >
                      <Icon size={35} color={palette[j]} />
                      <div>
                        <strong>{name}</strong>
                        <span>{description}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
              {speech && <p>{speech[1]}</p>}
            </section>
          )}
          {phase === "win" && g.age < 3.1 && (
            <div className={s.farewell}>
              <strong>{speech?.[1]}</strong>
            </div>
          )}
          {(phase === "loss" ||
            (phase === "win" && g.age >= 3.1) ||
            v.paused) && (
            <div className={s.overlay}>
              <small>عرس الجنون　·　{v.pair ? "بجوج" : "مع مرافق"}</small>
              <h2>{over ? titles[phase] : "خود نَفَس"}</h2>
              <p>
                {over
                  ? speech?.[1] || "دوز الليلة من جديد"
                  : v.pair
                    ? "اللعبة باقية خدامة. إلا طاح صاحبك، بقا حداه باش يفيق."
                    : "الوقت واقف. ضرب من بعد سحر صاحبك باش تضاعف الضربة."}
              </p>
              {phase === "win" && (
                <strong>تحلّات العروسة! تقدر تلعب بيها من دابا.</strong>
              )}
              {v.paused && (
                <label className={s.mix}>
                  الموسيقى
                  <input
                    type="range"
                    value={v.music}
                    onChange={(e) =>
                      act("music", e.currentTarget.valueAsNumber)
                    }
                    min={0}
                    max={1}
                    step={0.01}
                  />
                </label>
              )}
              <button
                className={s.start}
                disabled={over && v.ready}
                onClick={() => act(over ? "retry" : "pause")}
              >
                {over ? <RotateCcw /> : <Play />}
                {over ? (v.ready ? "كنتسنّاو صاحبك…" : "عاود العرس") : "كمّل"}
              </button>
              <a href="/dar-night/wedding">اختار شخصية أخرى</a>
              <a href="/">رجع للألعاب</a>
            </div>
          )}
          {v.pair && !v.online && !over && (
            <div className={w.disconnected}>
              تقطع الاتصال… كنتسنّاو صاحبك
              <a href="/dar-night/wedding">خرج من العرس</a>
            </div>
          )}
        </>
      )}
    </div>
  );
}
