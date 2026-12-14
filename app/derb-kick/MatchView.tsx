"use client";

import { useState, useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { Pause, Play, RotateCcw, Home, Zap, Film as FilmIcon, Trophy } from "lucide-react";
import { FPS, H, W, kickoff, legal, shoot, teamOf, winner, type Film, type Match, type Point, type Shot, type Team } from "@/games/derb-kick/physics";
import { chooseShot, type Level } from "@/games/derb-kick/bot";
import type { Duel, KickAction } from "@/games/derb-kick/engine";
import { width, height, padX, padY, painter, type Aim } from "./court";
import { AudioButton, Logo, Rules, Sheet, read, save, type Preferences } from "./ui";
import * as fx from "./audio";
import s from "./game.module.css";

type Play = { film: Film; shot: Shot; replay: boolean };
type Online = {
  duel: Duel; seat: Team; names: string[]; error: string;
  send: (a: KickAction) => Promise<boolean>; start: () => Promise<void>;
};
type Props = {
  prefs: Preferences;
  mode: "solo" | "local" | "online";
  level?: Level;
  exit: () => void;
  online?: Online;
};

function goalLabel(play: Play, t: Preferences["t"]) {
  return play.film.goal !== teamOf(play.shot.piece) ? t("ضد مرماك!", "Own goal!") :
    play.film.bank ? t("مع الحيط!", "Bank shot!") :
    play.shot.turbo ? t("صاروخ!", "Rocket!") : t("يا سلام!", "What a shot!");
}

export default function MatchView({ prefs, mode, level = 1, exit, online }: Props) {
  const { t, muted, press } = prefs;
  const [match,setMatch] = useState<Match>(() => online?.duel.state ?? kickoff());
  const [play,setPlay] = useState<Play | null>(null);
  const [goal,setGoal] = useState(false);
  const [paused,setPaused] = useState(false);
  const [turbo,setTurbo] = useState(false);
  const [aim,setAim] = useState<Aim>();
  const [selected,select] = useState<number>();
  const [last,setLast] = useState<Play>();
  const [pending,setPending] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ start: Point; piece: number; id: number } | null>(null);
  const progress = useRef({ frame: 0, announced: false });
  const render = useRef<ReturnType<typeof painter> | null>(null);
  const reduced = useRef(false);
  const { turn } = match;
  const won = winner(match);
  const bot = mode === "solo" && turn === 1;
  const flip = online?.seat === 1;
  const local = mode === "local";
  const mine = local || turn === (online?.seat ?? 0);
  const ready = !paused && !play && won === null && !pending;
  const canPlay = ready && mine;
  const teams = online?.names ?? (local ? [t("الحمر","Red"), t("الزرق","Blue")] :
    [t("نتا","You"), [t("حميد","Hamid"), t("بلال","Bilal"), t("المعلّم","Maalem")][level]]);
  const score = goal && play ? play.film.next.score : match.score;
  const power = aim && Math.round(100 * Math.hypot(aim.shot.x,aim.shot.y));
  const target = flip ? 1 : 0;
  const charged = match.turbo[local ? turn : target];

  function cancel() {
    drag.current = null; setAim(undefined); select(undefined);
  }

  function animate(shot: Shot, result?: Match) {
    const film = shoot(match,shot);
    if (result) film.next = result;
    progress.current = { frame:0, announced:false };
    setPlay({ shot, film, replay:false });
    cancel(); setTurbo(false);
    if (!muted) fx.launch(shot.turbo);
  }

  function fire(shot: Shot) {
    if (!canPlay || !legal(match,shot)) return;
    animate(shot);
    if (online) {
      setPending(true);
      void online.send({ type:"KICK", shot, match:online.duel.id, move:match.moves }).then(ok => {
        if (!ok) {
          setPlay(null); setGoal(false); setMatch(online.duel.state);
        }
        setPending(false);
      });
    }
  }

  useEffect(() => {
    const node = canvas.current!;
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const resize = () => { render.current = painter(node,reduced.current); };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => observer.disconnect();
  },[]);

  useEffect(() => {
    const hide = () => {
      if (!document.hidden) return;
      cancel();
      if (!online && won === null) setPaused(true);
    };
    document.addEventListener("visibilitychange",hide);
    return () => document.removeEventListener("visibilitychange",hide);
  },[mode,won]);

  // A newly observed server move is replayed locally. On reconnect, skip any
  // missing moves and resume from the authoritative resting positions.
  const remote = online?.duel;
  useEffect(() => {
    if (!remote || pending || play || remote.state.moves <= match.moves) return;
    if (remote.last && remote.state.moves === match.moves + 1) animate(remote.last,remote.state);
    else { cancel(); setTurbo(false); setMatch(remote.state); }
  },[remote?.state.moves,match.moves,pending,play]);

  useEffect(() => {
    if (!ready || !bot) return;
    const shot = chooseShot(match,level);
    const show = setTimeout(() => setAim({shot, preview:shoot(match,shot)}),350);
    const fireBot = setTimeout(() => animate(shot),940);
    return () => { clearTimeout(show); clearTimeout(fireBot); };
  },[ready,bot,match,level,muted]);

  useEffect(() => {
    let raf = 0;
    let previous = performance.now();
    const draw = (now: number) => {
      const dt = Math.max(0,Math.min(50, now - previous));
      if (!play && !aim && dt < 32) { raf = requestAnimationFrame(draw); return; }
      previous = now;
      const p = progress.current;
      const film = play?.film;
      const end = film ? film.frames.length - 1 : 0;
      if (play && film && !paused) {
        const from = p.frame;
        p.frame += dt * FPS / 1000 * (play.replay ? .68 : 1);
        if (!muted) for (const hit of film.impacts) {
          if (from < hit.frame && p.frame >= hit.frame) fx.contact(hit);
        }
        if (p.frame >= end && film.goal !== null && !p.announced) {
          p.announced = true;
          setGoal(true);
          if (!muted) { fx.cheer(); navigator.vibrate?.([24,40,48]); }
        }
        if (p.frame >= end + (film.goal === null ? 1 : 102)) {
          setGoal(false); setPlay(null);
          if (!play.replay) {
            setMatch(film.next); setLast(play);
            const result = winner(film.next);
            if (result !== null && mode === "solo") {
              if (result === 0) save("wins",String(Number(read("wins"))+1));
              save("streak",result === 0 ? String(Number(read("streak"))+1) : "0");
            }
          }
          return;
        }
      }
      const frame = Math.min(end,p.frame);
      render.current?.({
        board: film?.frames[Math.floor(frame)] ?? match.board,
        active: ready ? turn : null, aim, selected, film, frame,
        boosted: play?.shot.turbo ?? aim?.shot.turbo ?? turbo, now, flip,
        tutorial: match.moves === 0 && canPlay,
      });
      if (!paused && (play || won === null)) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  },[play,aim,match,paused,selected,ready,turn,turbo,muted,mode,flip,won]);

  function coords(e: PointerEvent<HTMLCanvasElement>): Point {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX-rect.left)*width/rect.width-padX;
    const y = (e.clientY-rect.top)*height/rect.height-padY;
    return flip ? { x: W-x, y:H-y } : {x,y};
  }

  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (!canPlay || drag.current || e.button !== 0) return;
    fx.unlock();
    const pos = coords(e);
    let piece = selected ?? 0;
    let nearest = selected ? 30 : Infinity;
    match.board.forEach((b,i) => {
      if (!i || teamOf(i) !== turn) return;
      const d = Math.hypot(b.x-pos.x,b.y-pos.y);
      if (d < nearest) { nearest = d; piece = i; }
    });
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { start:pos, piece, id:e.pointerId };
    select(piece); setAim(undefined);
    if (!muted) fx.tap();
  }
  function pull(e: PointerEvent<HTMLCanvasElement>, release = false) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !canPlay) return;
    const pos = coords(e);
    const x = d.start.x-pos.x, y = d.start.y-pos.y;
    const length = Math.max(105,Math.hypot(x,y));
    const shot = { piece:d.piece, turbo, x:x/length, y:y/length };
    if (release) {
      drag.current = null; setAim(undefined);
      fire(shot);
    } else setAim(legal(match,shot) ? { shot, preview:shoot(match,shot) } : undefined);
  }

  function key(e: KeyboardEvent<HTMLCanvasElement>) {
    if (!canPlay) return;
    const index = Number(e.key);
    if (index >= 1 && index <= 4) {
      cancel(); select(index+4*turn); return;
    }
    if (e.key === "Escape") { cancel(); return; }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault(); fx.unlock();
      if (aim) fire(aim.shot);
      return;
    }
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    const a = aim?.shot;
    const piece = selected ?? 1+4*turn;
    let angle = a ? Math.atan2(a.y,a.x) : turn ? Math.PI/2 : -Math.PI/2;
    let force = a ? Math.hypot(a.x,a.y) : .8;
    if (e.key === "ArrowLeft") angle -= .024;
    if (e.key === "ArrowRight") angle += .024;
    if (e.key === "ArrowUp") force = Math.min(1,force+.05);
    if (e.key === "ArrowDown") force = Math.max(.1,force-.05);
    const shot = { piece, x:Math.cos(angle)*force, y:Math.sin(angle)*force, turbo };
    select(piece); setAim({shot,preview:shoot(match,shot)});
  }

  function replay() {
    if (!last) return;
    progress.current = { frame:0, announced:false };
    setPaused(false); setPlay({...last,replay:true});
  }
  function restart() {
    press();
    if (online) { void online.start(); return; }
    cancel(); setPaused(false); setPlay(null); setLast(undefined);
    setGoal(false); setTurbo(false); setMatch(kickoff());
  }

  const pause = () => { cancel(); setPaused(!paused); };
  const status = play?.replay ? t("الإعادة","Replay") : play ? t("الشوطة","In play") :
    pending ? t("تسنى شوية…","Syncing…") : local ? t("نوبة ","Turn · ") + teams[turn] :
    mine ? t("نوبتك","Your turn") : teams[turn] + t(" كيصوّب…"," is aiming…");
  const hint = play ? (play.shot.turbo ? "TURBO" : t("اللي سبق لـ 3 يربح","First to 3 wins")) :
    mine ? (turbo ? t("توربو • مرة فالماتش","Turbo • once per game") :
      t("جرّ اللاعب للّور وطلق","Pull a player back & release")) : t("تسنى الشوطة","Wait for the shot");
  const team = (i: Team) => <div className={s.team} data-team={i} data-active={turn === i}>
    <span dir="auto">{teams[i]}</span><b>{score[i]}</b>
  </div>;
  const exitButton = <button onClick={exit} className={s.link}><Home size={17}/>{t("القائمة الرئيسية","Main menu")}</button>;
  const replayButton = last && !play && <button className={s.secondary} onClick={replay}><FilmIcon/>{t("عاود الشوطة","Watch replay")}</button>;
  return <div className={s.game}>
    <div className={s.toolbar} dir="ltr">
      <button className={s.icon} aria-label={online ? "Menu" : "Pause"} onClick={pause}><Pause fill="currentColor"/></button>
      <Logo/>
      <AudioButton prefs={prefs}/>
    </div>
    <div className={s.score} dir="ltr">
      {team(target)}<div><Trophy size={13}/><b>3</b></div>{team(flip ? 0 : 1)}
    </div>
    <div className={s.pitch}>
      <canvas width={width} height={height} ref={canvas} tabIndex={0} aria-label={t("تيران كورة الدرب","Football pitch. Pick player 1 to 4, aim with arrows and shoot with Enter.")}
        onPointerDown={down} onPointerMove={e => pull(e)} onPointerUp={e => pull(e,true)}
        onPointerCancel={cancel} onKeyDown={key} onContextMenu={e => e.preventDefault()}
        style={{cursor:canPlay ? aim ? "grabbing" : "grab" : "default"}}/>
      {goal && play && <div className={s.goal} aria-live="polite">
        <strong>GOOOL!</strong>
        <span>{goalLabel(play,t)}</span>
        {Array.from({length:30},(_,i)=><i key={i} style={{left:(i*37%100)+"%",background:["#fff","#ffcf30","#ff5245","#49dbff"][i%4],animationDelay:((i%7)*.044)+"s"}}/>)}
      </div>}
    </div>
    <div className={s.bottom}>
      <div className={s.status} data-team={turn} aria-live="polite">
        <strong>{status}</strong>
        {power && mine ? <div className={s.power} dir="ltr"><span><i style={{width:power+"%"}}/></span>{power}%</div> : <span>{hint}</span>}
      </div>
      <button className={s.turbo} aria-pressed={turbo} disabled={!charged || !canPlay}
        onClick={() => { press(); setTurbo(!turbo); cancel(); }}>
        <Zap fill="currentColor" size={20}/>{charged ? "TURBO" : t("سالـى","USED")}
      </button>
    </div>
    {online?.error && <div className={s.error} role="alert">{online.error}</div>}

    {paused && <Sheet title={online ? t("الماتش","Match") : t("استراحة","Paused")} close={pause}>
      <Rules prefs={prefs}/>
      <button className={s.primary} onClick={pause}><Play fill="currentColor"/>{t("كمّل","Resume")}</button>
      {replayButton}
      {!online && <button className={s.link} onClick={restart}><RotateCcw size={17}/>{t("بدا من جديد","Restart")}</button>}
      {exitButton}
    </Sheet>}
    {won !== null && !play && !paused &&
    <Sheet title={local ? teams[won] + t(" ربحو!"," wins!") : won === target ? t("ربحتي الماتش!","You win!") : t("خسرتي الماتش","You lost")}>
      <div className={s.result} dir="ltr"><Trophy/> {score[target]} – {score[flip ? 0 : 1]}</div>
      <p>{match.moves} {t("شوطات","shots")}</p>
      {(!online || online.seat === 0) ? <button className={s.primary} onClick={restart}><RotateCcw/>{t("ماتش آخر","Rematch")}</button>
        : <p>{t("تسنى مول الغرفة يعاود الماتش","Waiting for the host to restart")}</p>}
      {replayButton}{exitButton}
    </Sheet>}
  </div>;
}
