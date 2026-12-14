"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, CircleHelp, Volume2, VolumeX, X, Hand, Trophy, Zap } from "lucide-react";
import { sound } from "@/lib/sound";
import "@fontsource-variable/cairo";
import "@fontsource/anton/latin.css";
import * as fx from "./audio";
import s from "./game.module.css";

export function read(key: string) {
  try { return localStorage.getItem("derb-" + key); } catch { return null; }
}
export function save(key: string, value: string) {
  try { localStorage.setItem("derb-" + key, value); } catch { /* Private browsing */ }
}
export function usePreferences() {
  const [en,setEn] = useState(false);
  const [muted,setMuted] = useState(false);
  useEffect(() => {
    setEn(read("lang") === "en");
    setMuted(read("mute") === "1" || sound.isMuted);
  },[]);
  function toggleLanguage() {
    save("lang", en ? "ar" : "en"); setEn(!en);
  }
  function toggleAudio() {
    save("mute", muted ? "0" : "1"); setMuted(!muted);
    if (muted) { fx.unlock(); fx.tap(); }
  }
  function press() {
    fx.unlock();
    if (!muted) fx.tap();
  }
  return { en, muted, toggleLanguage, toggleAudio, press, t: (ar: string, english: string) => en ? english : ar };
}
export type Preferences = ReturnType<typeof usePreferences>;

export function Stage({ prefs, children }: { prefs: Preferences; children: ReactNode }) {
  return <div className={s.stage} dir={prefs.en ? "ltr" : "rtl"} lang={prefs.en ? "en" : "ar"}>
    <div className={s.shell}>{children}</div>
  </div>;
}

export function Logo() {
  return <span className={s.logo} dir="ltr" aria-label="Derb Kick">DERB <b>KICK</b></span>;
}

export function AudioButton({ prefs }: { prefs: Preferences }) {
  return <button type="button" className={s.icon} onClick={prefs.toggleAudio}
    aria-label={prefs.muted ? prefs.t("شعل الصوت","Sound on") : prefs.t("كتم الصوت","Mute")}>
    {prefs.muted ? <VolumeX/> : <Volume2/>}
  </button>;
}

export function Top({ prefs, back, help }: { prefs: Preferences; back: string; help?: () => void }) {
  return <div className={s.top} dir="ltr">
    <a href={back} className={s.icon} aria-label={prefs.t("رجوع","Back")}><ArrowLeft/></a>
    <button className={s.icon} onClick={prefs.toggleLanguage} aria-label="Language">{prefs.en ? "ع" : "EN"}</button>
    {help && <button className={s.icon} onClick={help} aria-label={prefs.t("كيفاش نلعب؟","How to play")}><CircleHelp/></button>}
    <AudioButton prefs={prefs}/>
  </div>;
}

export function Sheet({ children, close, title }: { children: ReactNode; close?: () => void; title: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close?.(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);
  return <div className={s.shade} role="dialog" aria-modal="true" aria-label={title}>
    <div className={s.sheet}>
      {close && <button type="button" aria-label="Close" onClick={close} className={s.close}><X/></button>}
      <h2>{title}</h2>
      {children}
    </div>
  </div>;
}

export function Rules({ prefs }: { prefs: Preferences }) {
  const { t } = prefs;
  return <ul className={s.rules}>
    <li><Hand/>{t("شدّ شي لاعب من لونك وجرّو اللّور. صوب بالسهم وطلق باش تشوط.", "Pull back one of your players. Aim with the dotted line and release to shoot.")}</li>
    <li><Zap/>{t("لعب مع الحيط وردّ الكرة. التوربو كيقوّي الشوطة مرة وحدة فالماتش.", "Bank the ball off the walls. Turbo gives you one extra-powerful shot per match.")}</li>
    <li><Trophy/>{t("كل واحد بشوطتو. دخل الكرة فمرمى الخصم 3 مرات باش تربح.", "Take turns. First to score 3 goals in the opposing net wins.")}</li>
  </ul>;
}
