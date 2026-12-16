"use client";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  ChevronRight,
  ChevronsRight,
  Copy,
  Crown,
  Flame,
  Hand,
  HelpCircle,
  LogOut,
  Menu,
  Moon,
  Pause,
  RefreshCw,
  Sparkles,
  Users,
  VolumeX,
  Zap,
  Orbit,
  ShieldPlus,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import { initial, Session } from "./client";
import { DASH_CD, SKILL_CD, SPECIAL_CD } from "./engine";
import { heroes, palette, tint } from "./paint";
import s from "./game.module.css";

const names = ["Noura", "Driss", "Hiba"];
const roles = ["The weaver", "The potter", "Bell keeper"];
const skills = ["Thread", "Kiln", "Chime"];
const specials = ["Vortex", "Meteor", "Ward"];
const info = [
  "Dash through foes · Cast a fan of threads.",
  "Leave a decoy · Cast a shield of fire.",
  "Ring a bell to stun the pack.",
];
const powers = [
  ["Cracked mirror", "Repeat each burst after one heartbeat."],
  ["Thorn crown", "Spread a burst to nearby monsters."],
  ["Glass moon", "Merge shadows into a great burst."],
  ["Return", "Swap places with your partner."],
  ["Afterimage", "Carry the echo of a burst with you."],
  ["Mercy", "Each burst heals both heroes and revives a fallen ally."],
  ["Black star", "Pull nearby monsters into each burst and stun them."],
  ["Second wind", "Each burst resets both spells and speeds up the next dash."],
  ["Fever", "A burst makes you both cast three times faster for 3s."],
  ["Storm glass", "Your burst sends lightning to every distant monster."],
];
const theme = (i: number) =>
  ({ "--hue": palette[i], "--cell": i * 50 + "%" }) as CSSProperties;
const clock = (t: number) =>
  Math.floor(t / 60) + "∶" + String(Math.floor(t % 60)).padStart(2, "0");
function Invite({ code }: { code: string }) {
  const url = location.origin + "/dar-lghoula?room=" + encodeURIComponent(code);
  const [qr, setQr] = useState(""),
    [copy, setCopy] = useState(false);
  useEffect(() => {
    void QRCode.toDataURL(url, {
      margin: 2,
      width: 200,
      color: { dark: "#10171b", light: "#ffe6af" },
    }).then(setQr);
  }, [url]);
  return (
    <>
      <small>PRIVATE COURTYARD</small>
      <h2>Waiting for a friend</h2>
      {qr && (
        <div
          aria-label="Invitation QR"
          className={s.qr}
          style={{ backgroundImage: "url(" + qr + ")" }}
        />
      )}
      <strong className={s.code}>{code}</strong>
      <p>Share this link. The run starts when they join.</p>
      <input readOnly value={url} onFocus={(e) => e.target.select()} />
      <button
        className={s.gold}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopy(true);
          } catch {
            window.prompt("Copy your invitation", url);
          }
        }}
      >
        {copy ? <Check /> : <Copy />}
        {copy ? "Link copied" : "Copy invite"}
      </button>
    </>
  );
}
export default function DarLghoula() {
  const canvas = useRef<HTMLCanvasElement>(null),
    session = useRef<Session | null>(null);
  const [ready, markReady] = useState(false);
  const [v, set] = useState(initial),
    [index, choose] = useState(0),
    [invite, join] = useState(""),
    [dialog, open] = useState(""),
    [code, write] = useState("");
  const stick = useRef(-1);
  useEffect(() => {
    document.title = "Dar Lghoula · دار الغولة | Jma3a";
    const room = new URLSearchParams(location.search).get("room");
    if (room) {
      join(room);
      choose(1);
    }
    const game = (session.current = new Session(canvas.current!, set));
    markReady(true);
    return () => {
      game.dispose();
      session.current = null;
    };
  }, []);
  const { w, slot } = v,
    me = w?.heroes[slot],
    other = w?.heroes[1 - slot],
    active = w?.phase === "play",
    boss = w?.enemies.find((e) => e.boss);
  const cancel = () => {
    session.current?.leave();
    open("");
    join("");
    write("");
    history.replaceState(null, "", location.pathname);
  };
  const start = (room?: string) => {
    open("");
    void session.current?.start(heroes[index], room);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const a = session.current?.input;
    if (!a || stick.current !== e.pointerId) return;
    const el = e.currentTarget,
      r = el.getBoundingClientRect();
    let x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2;
    if (e.type !== "pointerdown" && e.type !== "pointermove") {
      x = y = 0;
      stick.current = -1;
    }
    const k = Math.max(r.width * 0.28, Math.hypot(x, y));
    a.x = x / k;
    a.y = y / k;
    el.style.setProperty("--dx", a.x * 28 + "%");
    el.style.setProperty("--dy", a.y * 28 + "%");
  };
  const Special = [Orbit, Flame, ShieldPlus][index];
  const controls = (
    kind: "dash" | "skill" | "special",
    cd: number,
    full: number,
  ) => (
    <button
      className={s[kind]}
      aria-label={
        kind === "dash"
          ? "Dash"
          : kind === "special"
            ? specials[index]
            : "Skill"
      }
      style={
        { "--cool": (Math.max(0, cd) / full) * 360 + "deg" } as CSSProperties
      }
      onPointerDown={(e) => {
        e.preventDefault();
        session.current?.action(kind);
      }}
      onClick={(e) => {
        if (e.detail === 0) session.current?.action(kind);
      }}
    >
      {cd > 0.05 ? (
        <b>{cd.toFixed(1)}</b>
      ) : kind === "special" ? (
        <Special />
      ) : kind === "dash" ? (
        <ChevronsRight />
      ) : (
        <Sparkles />
      )}
      <span>
        {kind === "dash"
          ? "Dash"
          : kind === "special"
            ? specials[index]
            : skills[index]}
      </span>
    </button>
  );
  const mute = (
    <button
      className={s.icon}
      aria-label={v.muted ? "Enable sound" : "Mute sound"}
      onClick={() => session.current?.mute()}
    >
      {v.muted ? <VolumeX /> : <AudioLines />}
    </button>
  );
  return (
    <div
      className={s.root}
      dir="ltr"
      lang="en"
      style={theme(index)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className={s.board} style={{ visibility: w ? "visible" : "hidden" }}>
        <canvas ref={canvas} />
      </div>
      {!w && !v.code && (
        <div className={s.lobby}>
          <header>
            <a href="/" aria-label="Back to Jma3a">
              <ArrowLeft /> JMA3A
            </a>
            <div>
              <button
                aria-label="How to play"
                className={s.icon}
                onClick={() => open("help")}
              >
                <HelpCircle />
              </button>
              {mute}
            </div>
          </header>
          <div className={s.panel}>
            <div className={s.title}>
              <div className={s.ar} dir="rtl" lang="ar">
                دار الغولة
              </div>
              <h1>Dar Lghoula</h1>
              <small>
                <i />
                THE COURTYARD
                <i />
              </small>
            </div>
            <div className={s.party}>
              {heroes.map((h, i) => (
                <button
                  key={h}
                  style={theme(i)}
                  className={s.hero}
                  aria-pressed={i === index}
                  onClick={() => {
                    session.current?.select();
                    choose(i);
                  }}
                >
                  <span className={s.figure} />
                  <b>{names[i]}</b>
                  <span>{roles[i]}</span>
                </button>
              ))}
            </div>
            <div className={s.caption}>
              <Sparkles size={16} /> {info[index]}
            </div>
            <div
              className={s.actions}
              style={{ visibility: ready ? "visible" : "hidden" }}
            >
              {invite ? (
                <button
                  disabled={v.busy}
                  className={s.gold}
                  onClick={() => start(invite)}
                >
                  Join {invite}
                  <ChevronRight />
                </button>
              ) : (
                <>
                  <button
                    disabled={v.busy}
                    className={s.gold}
                    onClick={() => start()}
                  >
                    <Moon />
                    Play solo
                  </button>
                  <button
                    disabled={v.busy}
                    className={s.alt}
                    onClick={() => start("")}
                  >
                    <Users />
                    With a friend
                  </button>
                </>
              )}
            </div>
            {v.busy ? (
              <p>Opening the gate…</p>
            ) : invite ? (
              <button className={s.text} onClick={cancel}>
                Leave invitation
              </button>
            ) : (
              <button className={s.text} onClick={() => open("code")}>
                Enter room code <ArrowRight size={15} />
              </button>
            )}
            {v.error && <p role="alert">{v.error}</p>}
          </div>
          {v.wins > 0 && (
            <div className={s.wins}>
              <Crown size={14} /> {v.wins} victories
            </div>
          )}
        </div>
      )}
      {!w && v.code && (
        <div className={s.cover}>
          <div className={s.sheet}>
            {v.online ? (
              <h2>Syncing both players…</h2>
            ) : slot === 0 ? (
              <Invite code={v.code} />
            ) : (
              <h2>Joining the courtyard…</h2>
            )}
            {v.error && <p>{v.error}</p>}
            <button className={s.text} onClick={cancel}>
              Return to selection
            </button>
          </div>
        </div>
      )}
      {w && me && other && (
        <>
          <div className={s.hud}>
            <div className={s.team}>
              {[me, other].map((h, i) => (
                <div key={i} style={{ color: tint(h.leader) }}>
                  <b>
                    {i === 0 ? "YOU" : v.code && v.online ? "ALLY" : "BOT"} ·{" "}
                    {h.leader}
                  </b>
                  <span>{h.down ? "DOWN" : Math.ceil(h.hp)}</span>
                  <div>
                    <i
                      style={{
                        width: Math.max(0, (h.hp / h.maxHp) * 100) + "%",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className={s.wave}>
              <span className={s.chapter}>DAR LGHOULA</span>
              <strong>{boss ? "Lghoula" : "Wave " + w.wave}</strong>
              {boss ? (
                <meter value={Math.max(0, boss.hp)} max={boss.maxHp} />
              ) : (
                <small>
                  {clock(w.t)}　✧ {w.combos}
                </small>
              )}
            </div>
            <div className={s.tools}>
              {mute}
              <button
                className={s.icon}
                aria-label="Menu"
                onClick={() =>
                  v.code ? open("leave") : session.current?.pause()
                }
              >
                {v.code ? <Menu /> : <Pause />}
              </button>
            </div>
          </div>
          {active && !v.paused && (
            <>
              <div className={s.build}>
                {[w.relic, w.gift]
                  .filter((n) => n >= 0)
                  .map((n) => (
                    <span key={n}>✧ {powers[n]?.[0]}</span>
                  ))}
              </div>
              <div className={s.prompt}>
                {v.error ||
                  (v.code && !v.online
                    ? slot
                      ? "Waiting for host…"
                      : "Companion covering for friend"
                    : me.down
                      ? "Stay close to revive"
                      : other.down
                        ? "Reach your partner to revive"
                        : (w.bellIn ?? 10) < 1.6 && w.shades.length
                          ? "Bell incoming · Leave red shadows"
                          : w.t < 6
                            ? "Tap Attack ×3 · Hold and release for a blast"
                            : w.combos === 0 && w.t < 13
                              ? "Dash · Cross your ally’s shadow for a burst"
                              : w.fx.some((f) => f.kind === "burst")
                                ? "✧  Shadow burst  × " + w.combos
                                : "")}
              </div>
              <div
                key={w.wave}
                className={s.stick}
                aria-label="Move"
                onPointerDown={(e) => {
                  if (
                    stick.current !== -1 &&
                    e.currentTarget.hasPointerCapture(stick.current)
                  )
                    return;
                  stick.current = e.pointerId;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  move(e);
                }}
                onPointerMove={move}
                onLostPointerCapture={move}
                onPointerUp={move}
                onPointerCancel={move}
              >
                <span />
              </div>
              <div className={s.spells}>
                {controls("special", me.specialCd, SPECIAL_CD)}
                {controls("skill", me.skillCd, SKILL_CD)}
                {controls("dash", me.dashCd, DASH_CD)}
                <button
                  aria-label="Attack"
                  className={s.attack}
                  style={
                    { "--charge": me.charge * 360 + "deg" } as CSSProperties
                  }
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    session.current?.hold();
                  }}
                  onPointerUp={() => session.current?.release()}
                  onPointerCancel={() => session.current?.release(true)}
                  onLostPointerCapture={() => session.current?.release(true)}
                  onClick={(e) => {
                    if (e.detail === 0) {
                      session.current?.hold();
                      session.current?.release();
                    }
                  }}
                >
                  <Zap fill="currentColor" />
                  <span>
                    {me.charge >= 1
                      ? "Release"
                      : me.charge > 0.06
                        ? "Charge"
                        : "Attack"}
                  </span>
                  <span className={s.chain}>
                    {[1, 2, 3].map((n) => (
                      <i key={n} data-lit={me.chain >= n} />
                    ))}
                  </span>
                </button>
              </div>
              <div className={s.keys}>
                WASD Move　 F Attack　 SPACE Dash　 E {skills[index]}　 Q{" "}
                {specials[index]}
              </div>
            </>
          )}
          {w.phase === "draft" && (
            <div className={s.cover}>
              <div className={s.draft}>
                <small>SHARED UPGRADE　·　{Math.ceil(w.draftLeft)}s</small>
                <h2>Choose your {w.relic < 0 ? "relic" : "gift"}</h2>
                <p>
                  {v.online
                    ? "Agree on a card or fate breaks the tie."
                    : "Choose one power for both heroes."}
                </p>
                <div>
                  {w.choices.map((id, i) => {
                    const [name, text] = powers[id] || powers[0];
                    const Icon =
                      [
                        Moon,
                        Flame,
                        Crown,
                        RefreshCw,
                        Sparkles,
                        Hand,
                        Moon,
                        RefreshCw,
                        Flame,
                        Sparkles,
                      ][id] || Moon;
                    return (
                      <button
                        key={id}
                        aria-pressed={v.pick === i}
                        onClick={() => session.current?.pick(i)}
                      >
                        <Icon />
                        <b>{name}</b>
                        <span>{text}</span>
                        <small>
                          {v.pick === i ? "YOU " : ""}
                          {v.vote === i && v.online ? "ALLY" : ""}
                        </small>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          {(w.phase === "win" || w.phase === "loss") && (
            <div className={s.cover}>
              <div className={s.sheet}>
                <small>
                  {w.phase === "win" ? "VICTORY" : "THE HOUSE KEEPS YOUR NAME"}
                </small>
                <h2>{w.phase === "win" ? "Dawn breaks" : "Night falls"}</h2>
                <p>
                  {clock(w.t)}　·　{w.kills} defeated　·　{w.combos} combos
                </p>
                <p>
                  {[w.relic, w.gift]
                    .filter((i) => i >= 0)
                    .map((i) => powers[i]?.[0])
                    .join("　✧　")}
                </p>
                {slot ? (
                  <p>Waiting for the host to restart…</p>
                ) : (
                  <button
                    className={s.gold}
                    onClick={() => session.current?.rematch()}
                  >
                    <RefreshCw />
                    One more run
                  </button>
                )}
                <button className={s.text} onClick={cancel}>
                  Choose another hero
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {(dialog || v.paused) && (
        <div className={s.cover}>
          <div className={s.sheet}>
            {dialog === "code" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (code.trim()) start(code.trim().toUpperCase());
                }}
              >
                <h2>Join a friend</h2>
                <input
                  aria-label="Room code"
                  placeholder="Room code"
                  required
                  maxLength={12}
                  value={code}
                  onChange={(e) => write(e.target.value.toUpperCase())}
                />
                <button className={s.gold}>Join room</button>
              </form>
            ) : (
              <>
                <small>
                  {dialog === "leave"
                    ? "CO-OP　·　RUN STILL LIVE"
                    : v.paused
                      ? "PAUSED"
                      : "HOW TO PLAY"}
                </small>
                <h2>Cross the shadows</h2>
                <p>
                  The Ghoula stole your names. Survive three waves and defeat
                  her to reclaim them.
                </p>
                <p>
                  Move with the stick or WASD. Tap Attack (F) three times for a
                  finisher or hold for 0.75s and release a charged blast. Basic
                  magic fires automatically when idle.
                </p>
                <p>
                  Q casts {specials[index]}.{" "}
                  {
                    [
                      "Pull monsters into a whirlpool of threads.",
                      "Call down four fiery impacts on the nearest pack.",
                      "Carry a shield that heals nearby allies.",
                    ][index]
                  }
                </p>
                <p>
                  Dash with Space and leave a shadow for three seconds. Cross
                  your partner’s shadow to make it explode. Use E for your
                  hero’s special magic. The bell turns unused shadows against
                  you. Stand near a fallen friend to revive them.
                </p>
                <p dir="rtl">
                  دوز من ظلّ صاحبك باش تفجّر السحر. بْعَد من الدواير الحمر!
                </p>
                {w && (
                  <button className={s.alt} onClick={cancel}>
                    <LogOut />
                    Leave run
                  </button>
                )}
              </>
            )}
            <button
              className={s.text}
              onClick={() => {
                if (v.paused) session.current?.pause();
                open("");
              }}
            >
              <X size={16} />
              {w ? "Resume" : "Close"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
