"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Flame, Globe2, Play, Smartphone, Trophy, Users } from "lucide-react";
import { normalizeRoomCode } from "@/lib/rooms/code";
import type { Level } from "@/games/derb-kick/bot";
import { Stage, Top, Sheet, Rules, Logo, usePreferences, read, save } from "./ui";
import MatchView from "./MatchView";
import s from "./game.module.css";

export default function Menu() {
  const router = useRouter();
  const prefs = usePreferences();
  const { t, press } = prefs;
  const [mode,setMode] = useState<"solo" | "local" | null>(null);
  const [level,setLevel] = useState<Level>(1);
  const [modal,setModal] = useState<"help" | "online" | "join" | null>(null);
  const [name,setName] = useState("");
  const [code,setCode] = useState("");
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState("");
  const [stats,setStats] = useState([0,0]);

  useEffect(() => {
    if (read("level") === "0") setLevel(0);
    if (read("level") === "2") setLevel(2);
    setName(read("name") || "");
  },[]);
  useEffect(() => {
    if (!mode) setStats([Number(read("wins")), Number(read("streak"))]);
  },[mode]);

  async function openRoom(e: FormEvent) {
    e.preventDefault();
    if (loading || !name.trim()) return;
    press(); setError(""); setLoading(true);
    const joining = modal === "join";
    const room = normalizeRoomCode(code);
    try {
      const res = await fetch(joining ? "/api/rooms/" + room + "/join" : "/api/rooms", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(joining ? { nickname: name.trim() } : {
          hostNickname: name.trim(), gameId: "derb-kick", mode: "MULTI_PHONE", locale: prefs.en ? "en" : "darija",
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(t(data.error || "تأكد من الكود.", "Room unavailable. Check the code or try a new room."));
        setLoading(false); return;
      }
      save("name",name.trim());
      router.push("/room/" + (joining ? room : data.roomCode));
    } catch {
      setError(t("مشكل فالاتصال، عاود جرّب.", "Connection failed. Try again.")); setLoading(false);
    }
  }

  return <Stage prefs={prefs}>
    {mode ? <MatchView prefs={prefs} mode={mode} level={level} exit={() => setMode(null)}/> :
    <div className={s.menu}>
      <div className={s.cover}/>
      <Top prefs={prefs} back="/" help={() => setModal("help")}/>
      <div className={s.menuBody}>
        <h1><Logo/></h1>
        <div className={s.subtitle}>{t("كورة الدرب", "CASABLANCA ROOFTOPS")}</div>
        <div className={s.levels}>
          {[t("ساهل","Easy"),t("متوسط","Medium"),t("صعيب","Hard")].map((label,i) =>
            <button key={i} aria-pressed={level === i} onClick={() => { press(); setLevel(i as Level); save("level",String(i)); }}>
              <i aria-hidden>{Array.from({length:i+1},(_,j) => <b key={j} style={{height:5+j*4}}/>)}</i>{label}
            </button>)}
        </div>
        <button className={s.primary} onClick={() => { press(); setMode("solo"); }}>
          <Play fill="currentColor" size={24}/>{t("لعب بوحدك","Play solo")}<ChevronRight className={s.chevron}/>
        </button>
        <div className={s.pair}>
          <button className={s.secondary} onClick={() => { press(); setMode("local"); }}>
            <Smartphone/><span>{t("تليفون واحد","Same phone")}<small>{t("جوج لاعبين","2 players")}</small></span>
          </button>
          <button className={s.secondary} onClick={() => { press(); setModal("online"); setError(""); }}>
            <Globe2/><span>{t("أونلاين","Online")}<small>{t("عيّط لصاحبك","Invite a friend")}</small></span>
          </button>
        </div>
        <div className={s.stats}><Trophy/>{t("الربحات","Solo wins")} <b>{stats[0]}</b><i/><Flame/>{t("ربحات متتالية","Win streak")} <b>{stats[1]}</b></div>
      </div>
      {modal === "help" && <Sheet close={() => setModal(null)} title={t("كيفاش نلعب؟","How to play")}>
        <Rules prefs={prefs}/>
        <button className={s.primary} onClick={() => setModal(null)}>{t("فهمت","Got it")}</button>
      </Sheet>}
      {(modal === "online" || modal === "join") &&
        <Sheet close={loading ? undefined : () => setModal(null)} title={modal === "online" ? t("عيّط لصاحبك","Invite a friend") : t("دخل للغرفة","Join a room")}>
          <form onSubmit={openRoom}>
            <input value={name} dir="auto" onChange={e => setName(e.target.value)} autoComplete="nickname" required maxLength={18} placeholder={t("سميتك","Your name")} aria-label={t("سميتك","Your name")}/>
            {modal === "join" && <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="JM-XXXX" aria-label="Room code" dir="ltr" required minLength={4} maxLength={7}/>}
            {error && <p role="alert">{error}</p>}
            <button className={s.primary} disabled={loading || !name.trim() || (modal === "join" && normalizeRoomCode(code).length !== 7)}>
              <Users/>{loading ? "…" : modal === "join" ? t("دخول","Join") : t("صايب غرفة","Create room")}
            </button>
            <button type="button" className={s.link} disabled={loading} onClick={() => { setError(""); setModal(modal === "join" ? "online" : "join"); }}>
              {modal === "join" ? t("صايب غرفة جديدة","Create a new room") : t("عندي كود الغرفة","I have a room code")}
            </button>
          </form>
        </Sheet>}
    </div>}
  </Stage>;
}
