"use client";

import { useState } from "react";
import { Copy, Play, QrCode, Check } from "lucide-react";
import type { AuthorizedGameState } from "@/lib/types";
import type { Duel, KickAction } from "@/games/derb-kick/engine";
import { QRCodeModal } from "@/components/QRCodeModal";
import { Stage, Top, Logo, usePreferences } from "./ui";
import MatchView from "./MatchView";
import s from "./game.module.css";

interface Props {
  game: AuthorizedGameState;
  start: () => Promise<void>;
  send: (a: KickAction) => Promise<boolean>;
  error: string;
}

export default function DerbRoom({game,start,send,error}: Props) {
  const prefs = usePreferences();
  const { t, press } = prefs;
  const [qr,setQr] = useState(false);
  const [copied,setCopied] = useState(false);
  const [busy,setBusy] = useState(false);
  const { player, room } = game;
  const { code,players } = room;
  const duel = room.gameView?.publicData.duel as Duel | undefined;
  const seat = duel?.seats.indexOf(player?.id || "");
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin+"/join/"+code);
      setCopied(true); setTimeout(() => setCopied(false),2500);
    } catch { setQr(true); }
  }
  return <Stage prefs={prefs}>
    {duel && (seat === 0 || seat === 1) ?
      <MatchView key={duel.id} mode="online" prefs={prefs} exit={() => location.assign("/derb-kick")}
        online={{duel,seat,send,start,error,names: players.map(p=>p.nickname)}}/> :
      <div className={s.lobby}>
        <Top prefs={prefs} back="/derb-kick"/>
        <div className={s.sheet}>
          <Logo/>
          {!player ? <a className={s.primary} href={"/join/"+code}>{t("دخل للغرفة","Join room")}</a> :
          <>
            <p>{t("كود الغرفة","Room code")}</p>
            <strong className={s.roomCode} dir="ltr">{code}</strong>
            <div className={s.pair}>
              <button className={s.secondary} onClick={copy}>{copied ? <Check/> : <Copy/>}{copied ? t("تنسخ","Copied") : t("نسخ الرابط","Copy link")}</button>
              <button className={s.secondary} onClick={() => setQr(true)}><QrCode/>QR</button>
            </div>
            <div className={s.lineup}>
              <b>{players[0].nickname}</b><i>VS</i><b>{players[1]?.nickname ?? "…"}</b>
            </div>
            {error && <p role="alert">{error}</p>}
            {player.isHost ? <button className={s.primary} disabled={players.length !== 2 || busy}
              onClick={async () => { press(); setBusy(true); await start(); setBusy(false); }}>
              {players.length === 2 ? <><Play/>{t("بدا الماتش","Kick off")}</> : t("كنتسناو صاحبك…","Waiting for a friend…")}
            </button> : <p>{t("تسنى مول الغرفة يبدا","Waiting for the host")}</p>}
          </>}
        </div>
        <QRCodeModal isOpen={qr} onClose={() => setQr(false)} roomCode={code}/>
      </div>}
  </Stage>;
}
