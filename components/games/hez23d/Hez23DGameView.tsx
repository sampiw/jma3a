"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";
import {
  Camera,
  Crown,
  Eye,
  Flame,
  HelpCircle,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { DevicePlayerInfo } from "@/lib/types";
import {
  CARTA_SUITS,
  CartaCard,
  CartaSuit,
  Hez2Action,
  Hez2CalloutBanner,
  Hez2PrivateViewData,
  Hez2PublicPlayer,
  Hez2PublicViewData,
  SUIT_META,
} from "@/games/hez23d/types";
import { getCartaCardDataUrl } from "./hez2Art";
import { hez2Sound } from "./soundFx";
import {
  Hez2BoardCanvas,
  type Hez2CameraPreset,
  type Hez2EmoteSignal,
} from "./Hez2BoardCanvas";
import "./hez2Hud.css";

export interface Hez23DGameViewProps {
  publicData: any;
  privateData: any;
  isHost: boolean;
  onAction: (action: Hez2Action, targetPlayerId?: string) => void | Promise<boolean>;
  players: any[];
  activePlayerId?: string;
  devicePlayers?: DevicePlayerInfo[];
  onSelectPlayer?: (playerId: string) => void;
  roomCode?: string;
  onRefresh?: () => void;
}

const CAMERA_LABELS: Record<Hez2CameraPreset, string> = {
  table: "الطابلة 3D",
  eyes: "👀 شوف فـ الخصوم",
  top: "من الفوق",
};

const CAMERA_ORDER: Hez2CameraPreset[] = ["table", "eyes", "top"];

const CAFE_EMOTES: Array<{ emoji: string; banterAr: string }> = [
  { emoji: "🤨", banterAr: "شكون مخبّي الجوج؟ 🤨" },
  { emoji: "😈", banterAr: "ردّ بالك من الهز! 😈" },
  { emoji: "🫖", banterAr: "بصحة أتاي منعنع 🫖" },
  { emoji: "🔥", banterAr: "والله ما تفوتني! 🔥" },
];

function shortName(name: string, maxLen = 10): string {
  if (!name) return "لاعب";
  return name.length > maxLen ? `${name.slice(0, maxLen - 1)}…` : name;
}

export function Hez23DGameView({
  publicData,
  privateData,
  isHost,
  onAction,
  activePlayerId,
  devicePlayers,
  onSelectPlayer,
}: Hez23DGameViewProps) {
  const pub = publicData as Hez2PublicViewData | undefined;
  const priv = privateData as Hez2PrivateViewData | undefined;

  const [mounted, setMounted] = useState(false);
  const [isImmersive, setIsImmersive] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<Hez2CameraPreset>("table");
  const [isMuted, setIsMuted] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [pendingSevenCard, setPendingSevenCard] = useState<CartaCard | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [activeCallout, setActiveCallout] = useState<Hez2CalloutBanner | null>(null);
  const [emoteSignal, setEmoteSignal] = useState<Hez2EmoteSignal | null>(null);
  const [banterBubble, setBanterBubble] = useState<{ seq: number; textAr: string } | null>(null);

  const lastPlaySeqRef = useRef<number>(0);
  const lastCalloutSeqRef = useRef<number>(0);
  const botInFlightRef = useRef(false);
  const victoryCelebratedRef = useRef<string | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  useEffect(() => {
    setMounted(true);
    setIsMuted(hez2Sound.isMuted());
  }, []);

  const localPlayerId = priv?.myPlayerId || activePlayerId || "";
  const localPlayerIdRef = useRef(localPlayerId);
  localPlayerIdRef.current = localPlayerId;
  const localSeatIndex = priv?.mySeatIndex ?? 0;

  const isHydratedPub = Boolean(
    pub &&
      pub.players &&
      pub.topCard &&
      Array.isArray(pub.turnOrder) &&
      Array.isArray(pub.discardPreview)
  );

  const isMyTurn = Boolean(
    isHydratedPub &&
      pub &&
      pub.phase === "PLAYING" &&
      localPlayerId &&
      pub.activePlayerId === localPlayerId
  );

  const activePlayer: Hez2PublicPlayer | undefined =
    isHydratedPub && pub ? pub.players[pub.activePlayerId] : undefined;

  const hand = useMemo(() => priv?.hand ?? [], [priv?.hand]);
  const cardHints = useMemo(() => priv?.cardHints ?? {}, [priv?.cardHints]);
  const hasPlayableCard = Boolean(priv?.hasPlayableCard);
  const drawCount = priv?.drawCount ?? (pub && pub.pendingDraw > 0 ? pub.pendingDraw : 1);
  const suitCounts = priv?.suitCounts ?? { dheb: 0, syouf: 0, kissan: 0, gourz: 0 };

  const hasChainTwo = useMemo(
    () =>
      Boolean(
        pub &&
          pub.pendingDraw > 0 &&
          hand.some((c) => c.rank === 2 && cardHints[c.id]?.playable)
      ),
    [pub, hand, cardHints]
  );

  // Close Suit Picker if turn ends or phase changes
  useEffect(() => {
    if (!isMyTurn) {
      setPendingSevenCard(null);
    }
  }, [isMyTurn]);

  // Sound FX on plays & draws
  useEffect(() => {
    if (!pub?.lastPlay) return;
    if (pub.lastPlay.seq <= lastPlaySeqRef.current) return;
    lastPlaySeqRef.current = pub.lastPlay.seq;

    const lp = pub.lastPlay;
    if (lp.kind === "PLAY" && lp.card) {
      const intense = lp.card.rank === 2 || lp.card.rank === 1 || lp.card.rank === 7;
      hez2Sound.playCardSlam(intense ? 1.35 : 0.88);
    } else if (lp.kind === "DRAW") {
      hez2Sound.playDrawCards(lp.drawnCount ?? 1);
    }
  }, [pub?.lastPlay]);

  // Dramatic Callout Banner + Sound FX
  useEffect(() => {
    if (!pub?.lastCallout) return;
    if (pub.lastCallout.seq <= lastCalloutSeqRef.current) return;
    lastCalloutSeqRef.current = pub.lastCallout.seq;

    setActiveCallout(pub.lastCallout);
    hez2Sound.playCallout(
      pub.lastCallout.kind,
      pub.lastCallout.stackCount ?? 2
    );

    const timer = window.setTimeout(() => {
      setActiveCallout((prev) =>
        prev && prev.seq === pub.lastCallout?.seq ? null : prev
      );
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [pub?.lastCallout]);

  // Victory Confetti + Fanfare
  useEffect(() => {
    if (!pub || pub.phase !== "FINISHED" || !pub.winnerPlayerId) return;
    const key = `${pub.roundNumber}-${pub.turnNumber}-${pub.winnerPlayerId}`;
    if (victoryCelebratedRef.current === key) return;
    victoryCelebratedRef.current = key;

    hez2Sound.playVictory();
    try {
      confetti({
        particleCount: 95,
        spread: 80,
        origin: { y: 0.62 },
        colors: ["#fbbf24", "#10b981", "#ef4444", "#38bdf8", "#ffffff"],
      });
    } catch {
      // ignore headless environments
    }
  }, [pub]);

  // Host / Solo BOT_STEP ticker with crisp natural café pacing
  const humanCount = useMemo(() => {
    if (!isHydratedPub || !pub) return 0;
    return pub.turnOrder.filter((pid) => !pub.players[pid]?.isBot).length;
  }, [isHydratedPub, pub]);

  const canTickBots = isHost || humanCount <= 1;

  useEffect(() => {
    if (!canTickBots || !isHydratedPub || !pub || pub.phase !== "PLAYING") return;
    const current = pub.players[pub.activePlayerId];
    if (!current?.isBot) return;

    const delayMs = activeCallout ? 1150 : 760;
    const timer = window.setTimeout(async () => {
      if (botInFlightRef.current) return;
      botInFlightRef.current = true;
      try {
        await onActionRef.current(
          { type: "BOT_STEP" },
          localPlayerIdRef.current || undefined
        );
      } catch {
        // transient network error; next poll/render retries cleanly
      } finally {
        botInFlightRef.current = false;
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [canTickBots, isHydratedPub, pub, activeCallout]);

  const submitPlayCard = useCallback(
    async (cardId: string, chosenSuit?: CartaSuit) => {
      if (!isMyTurn || actionBusy) return;
      setActionBusy(true);
      setPendingSevenCard(null);
      hez2Sound.playCardFlick();
      try {
        await onActionRef.current(
          { type: "PLAY_CARD", cardId, chosenSuit },
          localPlayerId
        );
      } finally {
        setActionBusy(false);
      }
    },
    [isMyTurn, actionBusy, localPlayerId]
  );

  const handleCardTap = useCallback(
    (card: CartaCard) => {
      if (!isMyTurn || actionBusy) return;
      const hint = cardHints[card.id];
      if (!hint?.playable) return;

      // If it's a Wild 7 (and not the very last card in hand!), pop up the 4-button Suit Picker right in thumb zone!
      if (card.rank === 7 && hand.length > 1) {
        hez2Sound.playCardFlick();
        setPendingSevenCard(card);
        return;
      }

      void submitPlayCard(card.id, card.rank === 7 ? card.suit : undefined);
    },
    [isMyTurn, actionBusy, cardHints, hand.length, submitPlayCard]
  );

  const handleDrawCard = useCallback(async () => {
    if (!isMyTurn || actionBusy) return;
    setActionBusy(true);
    setPendingSevenCard(null);
    try {
      await onActionRef.current({ type: "DRAW_CARD" }, localPlayerId);
    } finally {
      setActionBusy(false);
    }
  }, [isMyTurn, actionBusy, localPlayerId]);

  const handleRematch = useCallback(async () => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      await onActionRef.current({ type: "REMATCH" }, localPlayerId);
    } finally {
      setActionBusy(false);
    }
  }, [actionBusy, localPlayerId]);

  const cycleCameraPreset = useCallback(() => {
    setCameraPreset((prev) => {
      const idx = CAMERA_ORDER.indexOf(prev);
      return CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    });
  }, []);

  const toggleStaredown = useCallback(() => {
    setCameraPreset((prev) => {
      const next = prev === "eyes" ? "table" : "eyes";
      if (next === "eyes") {
        hez2Sound.playCardFlick();
        const seq = Date.now();
        setEmoteSignal({ seq, emoji: "🤨" });
        setBanterBubble({ seq, textAr: "👀 كتشوف فـ عينين الخصوم... شكون عندو 2؟" });
      }
      return next;
    });
  }, []);

  const triggerCafeEmote = useCallback((emoji: string, banterAr: string) => {
    hez2Sound.playCardFlick();
    const seq = Date.now();
    setEmoteSignal({ seq, emoji });
    setBanterBubble({ seq, textAr: banterAr });
  }, []);

  useEffect(() => {
    if (!banterBubble) return;
    const t = window.setTimeout(() => {
      setBanterBubble((prev) => (prev && prev.seq === banterBubble.seq ? null : prev));
    }, 2300);
    return () => window.clearTimeout(t);
  }, [banterBubble]);

  const toggleMute = useCallback(() => {
    setIsMuted(hez2Sound.toggleMute());
  }, []);

  if (!isHydratedPub || !pub) {
    return (
      <div
        dir="rtl"
        className="w-full h-96 flex flex-col items-center justify-center gap-3 rounded-2xl border border-amber-500/30 text-amber-200 font-bold"
        style={{
          background:
            "radial-gradient(circle at 50% 40%, #14533f 0%, #0b2e23 55%, #1c120b 100%)",
        }}
      >
        <Sparkles className="w-8 h-8 animate-spin text-amber-400" />
        <span>كنحطّو الطابلة و الكارطة المغربية...</span>
      </div>
    );
  }

  const activeSuitMeta = SUIT_META[pub.activeSuit];
  const opponents = pub.turnOrder
    .map((pid) => pub.players[pid])
    .filter((p): p is Hez2PublicPlayer => Boolean(p && p.id !== localPlayerId));
  const mePublic = pub.players[localPlayerId];
  const winnerPlayer = pub.winnerPlayerId ? pub.players[pub.winnerPlayerId] : null;
  const didIWin = Boolean(pub.winnerPlayerId && pub.winnerPlayerId === localPlayerId);
  const mustDraw = isMyTurn && (pub.pendingDraw > 0 ? !hasChainTwo : !hasPlayableCard);

  // Live 1-line smart Darija turn coach pill
  const coachText = (() => {
    if (pub.phase === "FINISHED") {
      return `👑 ${winnerPlayer?.name ?? "البطل"} ربح هز 2!`;
    }
    if (!isMyTurn) {
      return `⏳ دور ${activePlayer?.name ?? "الخصم"}...`;
    }
    if (pub.pendingDraw > 0) {
      if (hasChainTwo) {
        return `🔥 عندك 2! ضغط عليها باش تردّها (+${pub.pendingDraw + 2}) أو هز ${pub.pendingDraw} أوراق!`;
      }
      return `😬 ما عندكش 2 — ضغط على [هز ${pub.pendingDraw} أوراق]!`;
    }
    if (hasPlayableCard) {
      return `✨ دورك! ضغط على أي ورقة مضيئة باش تلعبها`;
    }
    return `🃏 ما كايناش ورقة مطابقة — ضغط على [هز ورقة]`;
  })();

  const rootClassName = isImmersive
    ? "hez2-hud-root is-immersive"
    : "hez2-hud-root rounded-2xl border border-amber-500/35 shadow-2xl";

  const hudTree = (
    <div dir="rtl" className={rootClassName}>
      {/* 3D WebGL Café Canvas Layer (mounts cleanly ONLY after hydration) */}
      <div className="hez2-canvas-layer">
        {mounted && (
          <Hez2BoardCanvas
            publicData={pub}
            localSeatIndex={localSeatIndex}
            cameraPreset={cameraPreset}
            isMyTurn={isMyTurn}
            mustDrawHighlight={mustDraw}
            emoteSignal={emoteSignal}
            onDeckClick={handleDrawCard}
          />
        )}
      </div>

      {/* TOP COMPACT HEADER BAR */}
      <div className="absolute top-0 inset-x-0 z-20 pointer-events-none px-2.5 pt-2.5 sm:px-4 sm:pt-3 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-1.5">
          {/* Brand + Round / Wins Pill */}
          <div className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-stone-950/75 backdrop-blur-md border border-amber-400/35 shadow-lg">
            <span className="text-base sm:text-lg leading-none">🃏</span>
            <div className="flex flex-col leading-tight">
              <span className="text-[11px] sm:text-xs font-black text-amber-200 tracking-tight">
                {pub.settings.gameStyle === "NAR_CHAOS" ? "هز 2 ناري 🔥" : "هز 2 الملكية"}
              </span>
              <span className="text-[10px] font-bold text-emerald-300/90">
                {pub.settings.targetWins > 1
                  ? `جولة ${pub.roundNumber} • الهدف ${pub.settings.targetWins}`
                  : `المكدس: ${pub.deckCount} ورقة`}
              </span>
            </div>
          </div>

          {/* Compact Opponent Pills */}
          <div className="pointer-events-auto flex items-center gap-1 overflow-x-auto max-w-[52vw] sm:max-w-none">
            {opponents.map((opp) => {
              const isTurn = pub.activePlayerId === opp.id && pub.phase === "PLAYING";
              const isLastCard = opp.handCount === 1 && pub.phase === "PLAYING";
              return (
                <div
                  key={opp.id}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-xl border text-[11px] font-bold backdrop-blur-md shrink-0 transition-all ${
                    isTurn
                      ? "bg-amber-500/25 border-amber-300 text-amber-100 shadow-md scale-[1.03]"
                      : isLastCard
                        ? "bg-red-600/30 border-red-400 text-red-100 animate-pulse"
                        : "bg-stone-950/70 border-white/15 text-stone-200"
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: opp.colorHex }}
                  />
                  <span className="truncate max-w-[58px] sm:max-w-[82px]">
                    {shortName(opp.name, 9)}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                      isLastCard
                        ? "bg-red-500 text-white"
                        : "bg-black/45 text-amber-300"
                    }`}
                  >
                    {opp.handCount}
                  </span>
                  {pub.settings.targetWins > 1 && (
                    <span className="text-[10px] text-emerald-300 font-black">
                      ★{opp.wins}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Utility Icon Controls */}
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              onClick={toggleStaredown}
              title="شوف فـ عينين الخصوم"
              aria-label="شوف فـ الخصوم"
              className={`flex items-center gap-1 px-2 py-1.5 rounded-xl border text-[11px] font-black active:scale-95 transition ${
                cameraPreset === "eyes"
                  ? "bg-amber-400 text-stone-950 border-amber-100 shadow-lg"
                  : "bg-stone-950/75 hover:bg-stone-900 border-amber-400/40 text-amber-200"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">شوف فـ الخصوم</span>
            </button>
            <button
              type="button"
              onClick={cycleCameraPreset}
              title={CAMERA_LABELS[cameraPreset]}
              aria-label="تغيير الكاميرا"
              className="p-2 rounded-xl bg-stone-950/75 hover:bg-stone-900 border border-amber-400/30 text-amber-200 active:scale-95 transition"
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              title="قواعد هز 2"
              aria-label="قواعد اللعبة"
              className="p-2 rounded-xl bg-stone-950/75 hover:bg-stone-900 border border-emerald-400/40 text-emerald-300 active:scale-95 transition"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleMute}
              title={isMuted ? "تشغيل الصوت" : "كتم الصوت"}
              aria-label="الصوت"
              className="p-2 rounded-xl bg-stone-950/75 hover:bg-stone-900 border border-white/20 text-stone-200 active:scale-95 transition"
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-amber-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsImmersive((v) => !v)}
              title={isImmersive ? "تصغير" : "ملء الشاشة"}
              aria-label="ملء الشاشة"
              className="p-2 rounded-xl bg-stone-950/75 hover:bg-stone-900 border border-white/20 text-stone-200 active:scale-95 transition"
            >
              {isImmersive ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* FLOATING ACTIVE SUIT BEACON / PENDING HEZ STACK ALERT */}
        <div className="flex items-center justify-center gap-2">
          {pub.pendingDraw > 0 ? (
            <div className="hez2-danger-pulse flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-red-600 via-orange-600 to-red-600 border-2 border-yellow-300 text-white shadow-2xl">
              <Flame className="w-4 h-4 text-yellow-200 shrink-0" />
              <span className="text-xs sm:text-sm font-black tracking-wide">
                🔥 سلسلة هز +{pub.pendingDraw} أوراق!
              </span>
            </div>
          ) : (
            <div
              className="flex items-center gap-2 px-3.5 py-1 rounded-full backdrop-blur-md border shadow-lg text-xs sm:text-sm font-black"
              style={{
                background: "rgba(18, 14, 10, 0.78)",
                borderColor: activeSuitMeta.glowHex,
                color: "#fffbeb",
              }}
            >
              <span className="text-stone-300 font-bold text-[11px]">اللون:</span>
              <span className="text-base leading-none">{activeSuitMeta.emoji}</span>
              <span style={{ color: activeSuitMeta.glowHex }}>
                {activeSuitMeta.nameAr}
              </span>
              <span className="text-white/30">•</span>
              <span className="text-amber-200">
                الورقة: {pub.topCard.rank}
              </span>
            </div>
          )}

          {/* Device Player Switcher (Pass-the-Phone Hybrid Mode) */}
          {devicePlayers && devicePlayers.length > 1 && onSelectPlayer && (
            <div className="pointer-events-auto flex items-center gap-1 px-2 py-1 rounded-full bg-stone-950/80 border border-amber-400/35">
              <Users className="w-3.5 h-3.5 text-amber-300" />
              {devicePlayers.map((dp) => (
                <button
                  key={dp.id}
                  type="button"
                  onClick={() => onSelectPlayer(dp.id)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black transition ${
                    dp.id === localPlayerId
                      ? "bg-amber-400 text-stone-950"
                      : "text-stone-300 hover:text-white"
                  }`}
                >
                  {shortName(dp.nickname, 7)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* MOROCCAN CAFÉ BANTER BUBBLE + QUICK EMOTE BAR (Right edge, compact & unobtrusive) */}
      {pub.phase === "PLAYING" && (
        <div className="absolute left-2.5 top-28 sm:top-32 z-20 flex flex-col gap-1.5">
          {CAFE_EMOTES.map((em) => (
            <button
              key={em.emoji}
              type="button"
              onClick={() => triggerCafeEmote(em.emoji, em.banterAr)}
              title={em.banterAr}
              className="w-9 h-9 rounded-full bg-stone-950/70 hover:bg-stone-900 border border-amber-400/30 shadow-md flex items-center justify-center text-base active:scale-90 transition"
            >
              {em.emoji}
            </button>
          ))}
        </div>
      )}

      {banterBubble && !activeCallout && (
        <div
          key={banterBubble.seq}
          className="hez2-callout-banner absolute top-24 sm:top-28 left-1/2 z-30 pointer-events-none"
        >
          <div className="px-4 py-1.5 rounded-full bg-stone-950/88 border border-amber-400/75 text-amber-100 text-xs sm:text-sm font-black shadow-xl whitespace-nowrap">
            {banterBubble.textAr}
          </div>
        </div>
      )}

      {/* DRAMATIC FLOATING CALLOUT BANNER (+2/+4/+6, SKIP, SUIT CHANGE!) */}
      {activeCallout && (
        <div
          key={activeCallout.seq}
          className="hez2-callout-banner absolute top-24 sm:top-28 left-1/2 z-30 pointer-events-none w-[90vw] max-w-sm"
        >
          <div
            className="rounded-2xl px-4 py-2.5 text-center backdrop-blur-md border-2 shadow-2xl"
            style={{
              background:
                "linear-gradient(135deg, rgba(20, 14, 10, 0.94), rgba(12, 42, 31, 0.92))",
              borderColor: activeCallout.accentHex,
              boxShadow: `0 0 28px ${activeCallout.accentHex}66`,
            }}
          >
            <div
              className="text-lg sm:text-xl font-black leading-tight"
              style={{ color: activeCallout.accentHex }}
            >
              {activeCallout.titleAr}
            </div>
            <div className="text-xs font-bold text-amber-50/95 mt-0.5">
              {activeCallout.subtitleAr}
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM 1-HANDED THUMB ZONE: COACH PILL + BIG DRAW CTA + TACTILE CARD FAN */}
      {pub.phase === "PLAYING" && (
        <div className="absolute bottom-0 inset-x-0 z-20 pointer-events-none flex flex-col items-center pb-2.5 sm:pb-3.5 px-2">
          {/* Smart 1-Line Live Darija Coach + 1-Tap Draw CTA */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 mb-1.5 max-w-full">
            <div
              className={`px-3 py-1 rounded-full text-[11px] sm:text-xs font-extrabold backdrop-blur-md border shadow-md text-center ${
                isMyTurn
                  ? pub.pendingDraw > 0
                    ? "bg-red-950/85 border-orange-400 text-orange-100"
                    : "bg-emerald-950/85 border-emerald-400/70 text-emerald-100"
                  : "bg-stone-950/75 border-white/15 text-stone-300"
              }`}
            >
              {coachText}
            </div>

            {isMyTurn && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleDrawCard}
                className={`flex items-center gap-1.5 rounded-full font-black transition active:scale-95 disabled:opacity-50 ${
                  pub.pendingDraw > 0
                    ? "hez2-danger-pulse px-4 py-2 text-xs sm:text-sm bg-gradient-to-r from-red-600 to-orange-500 text-white border-2 border-yellow-300 shadow-xl"
                    : !hasPlayableCard
                      ? "px-4 py-2 text-xs sm:text-sm bg-gradient-to-r from-emerald-500 to-amber-400 text-stone-950 border-2 border-amber-100 shadow-xl animate-pulse"
                      : "px-3 py-1.5 text-[11px] bg-stone-900/85 hover:bg-stone-800 text-amber-200 border border-amber-400/45 shadow-md"
                }`}
              >
                <Layers className="w-4 h-4 shrink-0" />
                <span>
                  {pub.pendingDraw > 0
                    ? `🃏 هز ${pub.pendingDraw} أوراق`
                    : !hasPlayableCard
                      ? "🃏 هز ورقة من المكدس"
                      : "هز ورقة"}
                </span>
              </button>
            )}
          </div>

          {/* Local Player Tactile Card Fan (Scrollable on big hands, crisp & huge on phone!) */}
          <div className="pointer-events-auto w-full max-w-2xl">
            <div className="hez2-hand-scroll flex items-end justify-start sm:justify-center overflow-x-auto px-4 pt-8 pb-1.5">
              <div className="flex items-end mx-auto">
                {hand.map((card, idx) => {
                  const hint = cardHints[card.id];
                  const playable = Boolean(isMyTurn && hint?.playable);
                  const imgUrl = getCartaCardDataUrl(card.suit, card.rank);
                  const total = hand.length;
                  const overlapClass =
                    idx === 0
                      ? ""
                      : total <= 5
                        ? "-mr-2 sm:-mr-1.5"
                        : total <= 8
                          ? "-mr-5 sm:-mr-3.5"
                          : "-mr-7 sm:-mr-5";

                  const glowClass = !playable
                    ? ""
                    : hint.reason === "CHAIN_TWO" || card.rank === 2
                      ? "hez2-card-fire"
                      : hint.reason === "WILD_SEVEN" ||
                          (pub.settings.gameStyle === "NAR_CHAOS" && card.rank === 10)
                        ? "hez2-card-wild"
                        : "hez2-card-playable";

                  const badgeBg =
                    hint?.reason === "CHAIN_TWO" || card.rank === 2
                      ? "bg-gradient-to-r from-red-600 to-orange-500 text-white border-yellow-300"
                      : hint?.reason === "WILD_SEVEN" ||
                          (pub.settings.gameStyle === "NAR_CHAOS" && card.rank === 10)
                        ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white border-yellow-300"
                        : pub.settings.gameStyle === "NAR_CHAOS" && card.rank === 12
                          ? "bg-amber-400 text-stone-950 border-yellow-100"
                          : card.rank === 1
                            ? "bg-sky-500 text-stone-950 border-sky-100"
                            : "bg-emerald-500 text-stone-950 border-emerald-100";

                  const fanAngle =
                    total <= 7 ? (idx - (total - 1) / 2) * 2.4 : 0;

                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={!playable || actionBusy}
                      onClick={() => handleCardTap(card)}
                      style={{
                        zIndex: playable ? 20 + idx : 5 + idx,
                        transform: playable
                          ? `translateY(-14px) rotate(${fanAngle}deg)`
                          : `translateY(2px) rotate(${fanAngle}deg)`,
                      }}
                      className={`hez2-hand-card relative shrink-0 w-[74px] h-[111px] sm:w-[88px] sm:h-[132px] rounded-xl overflow-visible focus:outline-none ${overlapClass} ${
                        playable
                          ? `is-playable cursor-pointer ${glowClass}`
                          : "opacity-50 saturate-50 cursor-not-allowed"
                      }`}
                    >
                      {/* Floating Action Tag on Every Playable Card! */}
                      {playable && hint?.powerTagAr && (
                        <span
                          className={`hez2-badge-bob absolute -top-6 left-1/2 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-black border shadow-lg z-30 ${badgeBg}`}
                        >
                          {hint.powerTagAr}
                        </span>
                      )}

                      <img
                        src={imgUrl}
                        alt={`${card.rank} ${SUIT_META[card.suit].nameAr}`}
                        draggable={false}
                        className="w-full h-full object-cover rounded-xl pointer-events-none select-none"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subtle local player footer badge */}
            {mePublic && (
              <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-amber-200/80 mt-0.5">
                <span>
                  يدك: <strong className="text-amber-300">{hand.length}</strong> أوراق
                </span>
                {pub.settings.targetWins > 1 && (
                  <>
                    <span>•</span>
                    <span className="text-emerald-300">
                      انتصاراتك: ★{mePublic.wins}/{pub.settings.targetWins}
                    </span>
                  </>
                )}
                <span>•</span>
                <span className="text-stone-300/80">
                  المكدس: {pub.deckCount}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* BIG 4-BUTTON MOROCCAN SUIT PICKER (Pops up at thumb height when playing a 7!) */}
      {pendingSevenCard && (
        <div className="absolute inset-0 z-40 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-3 pb-6">
          <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-stone-900 to-stone-950 border-2 border-amber-400/80 p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-black text-amber-200">
                  🎨 اختار اللون الجديد!
                </h3>
                <p className="text-[11px] font-bold text-stone-300">
                  لعبتي ورقة 7 — اختار اللون اللي بغيتي يمشي عليه اللعب
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingSevenCard(null)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-stone-200"
                aria-label="إلغاء"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {CARTA_SUITS.map((suit) => {
                const meta = SUIT_META[suit];
                // Count how many OTHER cards of this suit we hold
                const countInHand =
                  suitCounts[suit] - (pendingSevenCard.suit === suit ? 1 : 0);
                return (
                  <button
                    key={suit}
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void submitPlayCard(pendingSevenCard.id, suit)}
                    style={{
                      borderColor: meta.glowHex,
                      background: `linear-gradient(135deg, ${meta.darkHex}, rgba(15, 12, 10, 0.92))`,
                    }}
                    className="flex flex-col items-center justify-center gap-1 py-3.5 px-3 rounded-2xl border-2 shadow-lg active:scale-95 transition hover:brightness-110"
                  >
                    <span className="text-3xl leading-none">{meta.emoji}</span>
                    <span className="text-sm font-black text-white">
                      {meta.nameAr}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-black/45 text-amber-200">
                      عندك {Math.max(0, countInHand)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* CRYSTAL-CLEAR 3-LINE VISUAL MOROCCAN DARIJA RULES MODAL */}
      {showRulesModal && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-emerald-950 via-stone-950 to-stone-950 border-2 border-amber-400/70 p-5 shadow-2xl text-right">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-2xl">🃏</span>
                <h3 className="text-lg font-black text-amber-200">
                  قواعد هز 2 فـ 10 ثواني
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-stone-200"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs sm:text-sm font-bold text-amber-50/95">
              <div className="flex items-start gap-3 p-3 rounded-2xl bg-red-950/55 border border-red-400/40">
                <span className="shrink-0 w-9 h-9 rounded-xl bg-red-600 text-white font-black flex items-center justify-center text-base shadow">
                  2
                </span>
                <div>
                  <div className="font-black text-orange-300">
                    2 = هز 2 (+2 / +4 / +6)!
                  </div>
                  <p className="text-xs text-stone-200 mt-0.5">
                    اللاعب الجاي كيهز 2 أوراق — ويلا عندو 2 يقدر يردّها وتكبر السلسلة!
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-2xl bg-sky-950/55 border border-sky-400/40">
                <span className="shrink-0 w-9 h-9 rounded-xl bg-sky-500 text-stone-950 font-black flex items-center justify-center text-base shadow">
                  1
                </span>
                <div>
                  <div className="font-black text-sky-300">
                    1 (آس) = سكت اللاعب الجاي!
                  </div>
                  <p className="text-xs text-stone-200 mt-0.5">
                    كتفوّت الدور على اللاعب اللي موراك (وفـ 1 ضد 1 كتعاود تلعب مباشرة!).
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-2xl bg-violet-950/55 border border-violet-400/40">
                <span className="shrink-0 w-9 h-9 rounded-xl bg-violet-600 text-white font-black flex items-center justify-center text-base shadow">
                  7
                </span>
                <div>
                  <div className="font-black text-violet-300">
                    7 = بدل اللون (Wild)!
                  </div>
                  <p className="text-xs text-stone-200 mt-0.5">
                    كتتحط فوق أي ورقة وكتختار اللون الجديد: 🪙 الفلوس • ⚔️ السيوف • 🏆 الكيسان • 🪵 الزرواطة!
                  </p>
                </div>
              </div>

              {pub.settings.gameStyle === "NAR_CHAOS" && (
                <div className="flex items-start gap-3 p-3 rounded-2xl bg-amber-950/60 border border-amber-400/50">
                  <span className="shrink-0 w-9 h-9 rounded-xl bg-amber-400 text-stone-950 font-black flex items-center justify-center text-sm shadow">
                    🔥
                  </span>
                  <div>
                    <div className="font-black text-amber-300">
                      مود هز 2 ناري (10 &amp; 12)!
                    </div>
                    <p className="text-xs text-stone-200 mt-0.5">
                      <strong>10 (صوطا)</strong> = قلب اتجاه الدور 🔄 • <strong>12 (الراي)</strong> = رمية إضافية مباشرة ⚡!
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-emerald-950/60 border border-emerald-400/40">
                <Crown className="w-5 h-5 text-amber-300 shrink-0" />
                <span className="text-xs text-emerald-100">
                  <strong>الربح:</strong> لعب نفس اللون أو نفس الرقم — وأول واحد يخوي يدو كاملين كيربح!
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowRulesModal(false)}
              className="mt-4 w-full py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-emerald-400 text-stone-950 font-black text-sm shadow-lg active:scale-95 transition"
            >
              فهمت، يالاه نلعبو! 🔥
            </button>
          </div>
        </div>
      )}

      {/* VICTORY OVERLAY WITH 1-TAP REMATCH */}
      {pub.phase === "FINISHED" && winnerPlayer && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/72 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-amber-950/95 via-stone-950 to-emerald-950/95 border-2 border-amber-400 p-6 text-center shadow-2xl">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-amber-400/20 border-2 border-amber-300 mb-3 shadow-lg">
              <Crown className="w-9 h-9 text-amber-300" />
            </div>
            <h2 className="text-2xl font-black text-amber-200">
              {didIWin ? "🏆 مبروك عليك الربح!" : `👑 ${winnerPlayer.name} ربح!`}
            </h2>
            <p className="text-xs sm:text-sm font-bold text-emerald-200/90 mt-1">
              {winnerPlayer.name} خوّى يدو كاملين و ربح هز 2 الملكية!
            </p>

            {/* Compact Scoreboard */}
            <div className="mt-4 space-y-1.5 text-right">
              {pub.turnOrder
                .map((pid) => pub.players[pid])
                .sort((a, b) => b.wins - a.wins || a.handCount - b.handCount)
                .map((p, idx) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-bold ${
                      p.id === pub.winnerPlayerId
                        ? "bg-amber-500/20 border-amber-300 text-amber-100"
                        : "bg-white/5 border-white/10 text-stone-200"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-black text-amber-300">
                        #{idx + 1}
                      </span>
                      <span>{p.name}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="text-orange-300">🔥 {p.twosDropped}×2</span>
                      <span className="text-sky-300">⛔ {p.skipsLanded}×1</span>
                      <span className="px-2 py-0.5 rounded-full bg-black/45 text-emerald-300 font-black">
                        {p.handCount === 0 ? "خوّى يدو!" : `${p.handCount} أوراق`}
                      </span>
                    </div>
                  </div>
                ))}
            </div>

            <button
              type="button"
              disabled={actionBusy}
              onClick={handleRematch}
              className="mt-5 w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 text-stone-950 font-black text-base shadow-xl active:scale-95 transition disabled:opacity-50"
            >
              <RotateCcw className="w-5 h-5" />
              <span>العب مرة أخرى</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  if (mounted && isImmersive && typeof document !== "undefined") {
    return createPortal(hudTree, document.body);
  }

  return hudTree;
}
