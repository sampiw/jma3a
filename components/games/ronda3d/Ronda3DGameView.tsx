"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";
import {
  Camera,
  Crown,
  Flame,
  HelpCircle,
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
  CartaCard,
  RONDA_GAME_STYLE_META,
  RondaAction,
  RondaCalloutBanner,
  RondaGameStyle,
  RondaPrivateViewData,
  RondaPublicPlayer,
  RondaPublicViewData,
  RondaTeamId,
  TEAM_PALETTE,
} from "@/games/ronda3d/types";
import { type CafeEmoteKind } from "./cafeCharacters";
import { getCartaCardDataUrl } from "./cartaArt";
import { rondaSound } from "./soundFx";
import {
  RondaBoardCanvas,
  type RondaCameraPreset,
} from "./RondaBoardCanvas";
import "./rondaHud.css";

export interface Ronda3DGameViewProps {
  publicData: any;
  privateData: any;
  isHost: boolean;
  onAction: (action: RondaAction, targetPlayerId?: string) => void | Promise<boolean>;
  players: any[];
  activePlayerId?: string;
  devicePlayers?: DevicePlayerInfo[];
  onSelectPlayer?: (playerId: string) => void;
  roomCode?: string;
  onRefresh?: () => void;
}

const CAMERA_LABELS: Record<RondaCameraPreset, string> = {
  table: "الطابلة 3D",
  eyes: "👀 شوف فـ الخصوم",
  overhead: "🔝 من الفوق",
};

const CAMERA_ORDER: RondaCameraPreset[] = ["table", "eyes", "overhead"];

const CAFE_EMOTES: ReadonlyArray<{
  kind: CafeEmoteKind;
  emoji: string;
  banterAr: string;
  replyAr: string;
}> = [
  {
    kind: "STARE",
    emoji: "🤨",
    banterAr: "شكون عندو الروندا؟ 🤨",
    replyAr: "عيني فـ عينيك... ما غتغلبنيش! 🤨",
  },
  {
    kind: "SMIRK",
    emoji: "😈",
    banterAr: "رد بالك من الإيستي! 😈",
    replyAr: "يا لطيف! شنو مخبي فيدك؟ 👀",
  },
  {
    kind: "TEA",
    emoji: "🫖",
    banterAr: "بصحة أتاي مشحر 🫖",
    replyAr: "بالصحة والراحة يا المعلم! 🫖✨",
  },
  {
    kind: "FIRE",
    emoji: "🔥",
    banterAr: "الطابلة شاعلة اليوم! 🔥",
    replyAr: "واخا عليك، جايك الدوبل إيستي! 🔥",
  },
];

function shortName(name: string, maxLen = 11): string {
  if (!name) return "لاعب";
  return name.length > maxLen ? `${name.slice(0, maxLen - 1)}…` : name;
}

export function Ronda3DGameView({
  publicData,
  privateData,
  isHost,
  onAction,
  activePlayerId,
  devicePlayers,
  onSelectPlayer,
}: Ronda3DGameViewProps) {
  const pub = publicData as RondaPublicViewData | undefined;
  const priv = privateData as RondaPrivateViewData | undefined;

  const [mounted, setMounted] = useState(false);
  const [isImmersive, setIsImmersive] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<RondaCameraPreset>("table");
  const [isMuted, setIsMuted] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [guideChipDismissed, setGuideChipDismissed] = useState(false);
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [activeCallout, setActiveCallout] = useState<RondaCalloutBanner | null>(null);
  const [emoteEvent, setEmoteEvent] = useState<{
    seq: number;
    kind: CafeEmoteKind;
  } | null>(null);
  const [banterBubble, setBanterBubble] = useState<{
    seq: number;
    speaker: string;
    text: string;
  } | null>(null);

  const lastPlaySeqRef = useRef<number>(0);
  const lastCalloutSeqRef = useRef<number>(0);
  const botInFlightRef = useRef(false);
  const victoryCelebratedRef = useRef<string | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  useEffect(() => {
    setMounted(true);
    setIsMuted(rondaSound.isMuted());
  }, []);

  const localPlayerId = priv?.myPlayerId || activePlayerId || "";
  const localPlayerIdRef = useRef(localPlayerId);
  localPlayerIdRef.current = localPlayerId;
  const localSeatIndex = priv?.mySeatIndex ?? 0;
  const localTeamId: RondaTeamId = priv?.myTeamId ?? "A";
  const isHydratedPub = Boolean(
    pub &&
      pub.players &&
      pub.scores &&
      pub.capturedCounts &&
      Array.isArray(pub.tableCards) &&
      Array.isArray(pub.turnOrder)
  );
  const isMyTurn = Boolean(
    isHydratedPub &&
      pub &&
      pub.phase === "PLAYING" &&
      localPlayerId &&
      pub.activePlayerId === localPlayerId
  );

  const activePlayer: RondaPublicPlayer | undefined = isHydratedPub && pub
    ? pub.players[pub.activePlayerId]
    : undefined;

  const hand = useMemo(() => priv?.hand ?? [], [priv?.hand]);
  const cardHints = useMemo(() => priv?.cardHints ?? {}, [priv?.cardHints]);

  // All table cards capturable by any card currently in our hand
  const capturableTableCardIds = useMemo(() => {
    if (!isMyTurn) return [];
    const set = new Set<string>();
    for (const c of hand) {
      const hint = cardHints[c.id];
      if (hint?.canCapture) {
        hint.capturedTableCardIds.forEach((id) => set.add(id));
      }
    }
    return Array.from(set);
  }, [isMyTurn, hand, cardHints]);

  // Specific table cards highlighted when hovering/pressing a hand card
  const highlightedTableCardIds = useMemo(() => {
    if (!isMyTurn || !hoveredCardId) return [];
    return cardHints[hoveredCardId]?.capturedTableCardIds ?? [];
  }, [isMyTurn, hoveredCardId, cardHints]);

  const bestCoachHint = useMemo(() => {
    let best: { card: CartaCard; score: number; text: string; isHot: boolean } | null = null;
    for (const c of hand) {
      const h = cardHints[c.id];
      if (!h) continue;
      if (h.estePoints > 0) {
        const sc = 100 + h.estePoints * 10;
        const text = `🔥 عندك [${c.rank}] فـ يدك — ضغط عليها باش تضرب إيستي (+${h.estePoints})!`;
        if (!best || sc > best.score) best = { card: c, score: sc, text, isHot: true };
      } else if (h.isMissa) {
        const sc = 80 + h.captureTotal;
        const text = `✨ عندك [${c.rank}] فـ يدك — ضغط عليها باش تمسح الطابلة (ميسا +1)!`;
        if (!best || sc > best.score) best = { card: c, score: sc, text, isHot: true };
      } else if (h.canCapture) {
        const sc = 20 + h.captureTotal;
        const text = `✨ عندك [${c.rank}] فـ يدك و [${c.rank}] فالطابلة — ضغط عليها باش تاكل (+${h.captureTotal} أوراق)!`;
        if (!best || sc > best.score) best = { card: c, score: sc, text, isHot: false };
      }
    }
    return best;
  }, [hand, cardHints]);

  const hasAnyCaptureInHand = Boolean(bestCoachHint);

  // Sound FX on new plays
  useEffect(() => {
    if (!pub?.lastPlay) return;
    if (pub.lastPlay.seq <= lastPlaySeqRef.current) return;
    lastPlaySeqRef.current = pub.lastPlay.seq;

    const lp = pub.lastPlay;
    if (lp.isCapture) {
      rondaSound.playCardSlam(lp.esteLevel > 0 || lp.isMissa ? 1.35 : 1.0);
      setTimeout(() => {
        rondaSound.playChainSweep(lp.capturedCards.length + 1);
      }, 170);
    } else {
      rondaSound.playCardSlam(lp.esteLevel >= 2 ? 1.45 : 0.72);
    }
  }, [pub?.lastPlay]);

  // Dramatic Callout Banner + Sound FX on Ronda / Tringa / Este / Missa / Cards Bonus
  useEffect(() => {
    if (!pub?.lastCallout) return;
    if (pub.lastCallout.seq <= lastCalloutSeqRef.current) return;
    lastCalloutSeqRef.current = pub.lastCallout.seq;

    setActiveCallout(pub.lastCallout);
    rondaSound.playCallout(pub.lastCallout.kind);

    const timer = window.setTimeout(() => {
      setActiveCallout((prev) =>
        prev && prev.seq === pub.lastCallout?.seq ? null : prev
      );
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [pub?.lastCallout]);

  // Victory Confetti + Fanfare
  useEffect(() => {
    if (!pub || pub.phase !== "FINISHED" || !pub.winnerTeam) return;
    const key = `${pub.deckRound}-${pub.scores.A}-${pub.scores.B}-${pub.winnerTeam}`;
    if (victoryCelebratedRef.current === key) return;
    victoryCelebratedRef.current = key;

    rondaSound.playVictory();
    try {
      confetti({
        particleCount: 95,
        spread: 78,
        origin: { y: 0.62 },
        colors: ["#10b981", "#fbbf24", "#ef4444", "#ffffff"],
      });
    } catch {
      // ignore headless environments
    }
  }, [pub]);

  // Host / Solo BOT_STEP ticker (plays bot turns cleanly with human-like pacing)
  const humanCount = useMemo(() => {
    if (!isHydratedPub || !pub) return 0;
    return pub.turnOrder.filter((pid) => !pub.players[pid]?.isBot).length;
  }, [isHydratedPub, pub]);

  const canTickBots = isHost || humanCount <= 1;

  useEffect(() => {
    if (!canTickBots || !isHydratedPub || !pub || pub.phase !== "PLAYING") return;
    const current = pub.players[pub.activePlayerId];
    if (!current?.isBot) return;

    const delayMs = activeCallout ? 1250 : 820;
    const timer = window.setTimeout(async () => {
      if (botInFlightRef.current) return;
      botInFlightRef.current = true;
      try {
        await onActionRef.current(
          { type: "BOT_STEP" },
          localPlayerIdRef.current || undefined
        );
      } catch {
        // Ignore transient network hiccup; next render/poll retries cleanly
      } finally {
        botInFlightRef.current = false;
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [canTickBots, isHydratedPub, pub, activeCallout]);

  const handlePlayCard = useCallback(
    async (cardId: string) => {
      if (!isMyTurn || actionBusy) return;
      setActionBusy(true);
      setHoveredCardId(null);
      rondaSound.playCardFlick();
      try {
        await onActionRef.current({ type: "PLAY_CARD", cardId }, localPlayerId);
      } finally {
        setActionBusy(false);
      }
    },
    [isMyTurn, actionBusy, localPlayerId]
  );

  // Bonus UX: tapping a glowing capturable card directly on the 3D table plays the matching card in hand!
  const handleTableCardClick = useCallback(
    (tableCard: CartaCard) => {
      if (!isMyTurn || actionBusy) return;
      const matchingHandCard = hand.find((c) => {
        const hint = cardHints[c.id];
        return (
          c.rank === tableCard.rank ||
          (hint?.capturedTableCardIds.includes(tableCard.id) ?? false)
        );
      });
      if (matchingHandCard) {
        void handlePlayCard(matchingHandCard.id);
      }
    },
    [isMyTurn, actionBusy, hand, cardHints, handlePlayCard]
  );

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

  const toggleStaredownView = useCallback(() => {
    rondaSound.playCardFlick();
    setCameraPreset((prev) => {
      const next: RondaCameraPreset = prev === "eyes" ? "table" : "eyes";
      if (next === "eyes") {
        const seq = Date.now();
        setEmoteEvent({ seq, kind: "STARE" });
        setBanterBubble({
          seq,
          speaker: "خصمك",
          text: "شكون عندو الروندا؟ عيني فـ عينيك! 🤨",
        });
      }
      return next;
    });
  }, []);

  const triggerCafeEmote = useCallback(
    (kind: CafeEmoteKind) => {
      rondaSound.playCardFlick();
      const spec = CAFE_EMOTES.find((e) => e.kind === kind) ?? CAFE_EMOTES[0];
      const seq = Date.now();
      setEmoteEvent({ seq, kind });
      const rival = pub
        ? pub.turnOrder
            .map((id) => pub.players[id])
            .find((p) => p && p.id !== localPlayerId)
        : undefined;
      setBanterBubble({
        seq,
        speaker: rival?.name ?? "المعلّم",
        text: spec.replyAr,
      });
    },
    [pub, localPlayerId]
  );

  // Auto-hide Darija café banter bubble after 2.6s
  useEffect(() => {
    if (!banterBubble) return;
    const t = window.setTimeout(() => {
      setBanterBubble((prev) => (prev?.seq === banterBubble.seq ? null : prev));
    }, 2600);
    return () => window.clearTimeout(t);
  }, [banterBubble]);

  const toggleMute = useCallback(() => {
    const nextMuted = rondaSound.toggleMute();
    setIsMuted(nextMuted);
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
        <div className="text-3xl animate-bounce">🃏</div>
        <div>جاري تحضير طاولة روندا رويال 3D...</div>
      </div>
    );
  }

  const is2v2 = pub.turnOrder.length === 4;
  const teamAMembers = pub.turnOrder
    .map((id) => pub.players[id])
    .filter((p) => p && p.teamId === "A");
  const teamBMembers = pub.turnOrder
    .map((id) => pub.players[id])
    .filter((p) => p && p.teamId === "B");

  const teamALabel = is2v2
    ? teamAMembers.map((p) => shortName(p.name, 7)).join(" & ")
    : shortName(teamAMembers[0]?.name ?? "الفريق A", 12);
  const teamBLabel = is2v2
    ? teamBMembers.map((p) => shortName(p.name, 7)).join(" & ")
    : shortName(teamBMembers[0]?.name ?? "الفريق B", 12);

  const activeTeam: RondaTeamId | null = activePlayer?.teamId ?? null;
  const activeStyleKey: RondaGameStyle = pub.gameStyle ?? pub.settings?.gameStyle ?? "CLASSIC";
  const styleMeta = RONDA_GAME_STYLE_META[activeStyleKey] ?? RONDA_GAME_STYLE_META.CLASSIC;

  const content = (
    <div
      dir="rtl"
      className={`ronda-hud-root ${
        isImmersive
          ? "is-immersive"
          : "rounded-3xl border border-amber-500/30 shadow-2xl"
      }`}
    >
      {/* Fullscreen 3D Moroccan Café Table Canvas (mount only once client portal is ready so WebGL never double-initializes!) */}
      <div className="ronda-canvas-layer">
        {mounted && (
          <RondaBoardCanvas
            publicData={pub}
            localSeatIndex={localSeatIndex}
            cameraPreset={cameraPreset}
            highlightedTableCardIds={highlightedTableCardIds}
            capturableTableCardIds={capturableTableCardIds}
            emoteEvent={emoteEvent}
            onTableCardClick={handleTableCardClick}
          />
        )}
      </div>

      {/* Subtle Cinema Vignette during First-Person Staredown POV ("👀 شوف فـ الخصوم") */}
      {cameraPreset === "eyes" && (
        <div
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
          style={{
            background:
              "radial-gradient(circle at 50% 42%, transparent 45%, rgba(12, 6, 3, 0.72) 100%)",
          }}
        />
      )}

      {/* TOP HUD: Compact 2-Row Mobile-Friendly Score Strip + Utility Controls */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-20 px-2.5 pt-2 sm:px-4 sm:pt-3 flex flex-col gap-1.5">
        {/* Row 1: Spacious Team A + Compact Deck Pill + Spacious Team B (zero cramping on 360px portrait!) */}
        <div className="pointer-events-auto mx-auto w-full max-w-3xl flex items-center justify-between gap-1.5 sm:gap-2.5">
          {/* Team A Score Pill */}
          <div
            className={`flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl backdrop-blur-md border transition-all ${
              activeTeam === "A" && pub.phase === "PLAYING"
                ? "bg-emerald-950/85 border-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.55)]"
                : "bg-stone-950/75 border-emerald-500/35"
            }`}
          >
            <div className="min-w-0 flex flex-col">
              <div className="flex items-center gap-1">
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span className="text-[11px] sm:text-xs font-extrabold text-emerald-100 truncate">
                  {teamALabel}
                </span>
                {localTeamId === "A" && (
                  <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-500/30 text-emerald-200 font-bold shrink-0">
                    أنت
                  </span>
                )}
              </div>
              <span className="text-[10px] text-emerald-300/85 font-semibold">
                🃏 {pub.capturedCounts.A} ورقة
              </span>
            </div>
            <div className="text-left shrink-0">
              <div className="text-lg sm:text-2xl font-black leading-none text-emerald-300">
                {pub.scores.A}
              </div>
              <div className="text-[9px] text-stone-400 font-bold">
                /{pub.settings.targetScore}
              </div>
            </div>
          </div>

          {/* Ultra-Compact Center Deck Remaining Pill */}
          <div className="shrink-0 flex items-center gap-1 bg-stone-950/85 backdrop-blur-md border border-amber-400/40 rounded-full px-2.5 py-1.5 shadow-lg">
            <span className="text-[11px] sm:text-xs font-black text-amber-200">
              🎴 {pub.deckCount}
            </span>
            <span className="text-stone-600 text-[10px]">|</span>
            <span className="text-[10px] sm:text-[11px] font-bold text-stone-300">
              ج{pub.deckRound}
            </span>
          </div>

          {/* Team B Score Pill */}
          <div
            className={`flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl backdrop-blur-md border transition-all ${
              activeTeam === "B" && pub.phase === "PLAYING"
                ? "bg-amber-950/85 border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.55)]"
                : "bg-stone-950/75 border-amber-500/35"
            }`}
          >
            <div className="min-w-0 flex flex-col">
              <div className="flex items-center gap-1">
                <span className="inline-block w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                <span className="text-[11px] sm:text-xs font-extrabold text-amber-100 truncate">
                  {teamBLabel}
                </span>
                {localTeamId === "B" && (
                  <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/30 text-amber-200 font-bold shrink-0">
                    أنت
                  </span>
                )}
              </div>
              <span className="text-[10px] text-amber-300/85 font-semibold">
                🃏 {pub.capturedCounts.B} ورقة
              </span>
            </div>
            <div className="text-left shrink-0">
              <div className="text-lg sm:text-2xl font-black leading-none text-amber-300">
                {pub.scores.B}
              </div>
              <div className="text-[9px] text-stone-400 font-bold">
                /{pub.settings.targetScore}
              </div>
            </div>
          </div>
        </div>

        {/* Row 2: Compact Centered Utility Bar (Staredown 👀, Camera, GameStyle Badge, Mute, Rules, Fullscreen) */}
        <div className="pointer-events-auto mx-auto flex flex-wrap items-center justify-center gap-1 bg-stone-950/75 backdrop-blur-md border border-amber-500/25 rounded-full px-2 py-1 shadow-md">
          <button
            type="button"
            onClick={toggleStaredownView}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-black active:scale-95 transition ${
              cameraPreset === "eyes"
                ? "bg-amber-400 text-stone-950 border-yellow-200 shadow-[0_0_14px_rgba(251,191,36,0.7)]"
                : "bg-stone-900/90 hover:bg-stone-800 border-amber-500/40 text-amber-200"
            }`}
            title="شوف فـ عينين الخصم"
          >
            <span>👀</span>
            <span>{cameraPreset === "eyes" ? "رجع للطابلة" : "شوف فـ عينيه"}</span>
          </button>
          <button
            type="button"
            onClick={cycleCameraPreset}
            className="flex items-center gap-1 px-2 py-1 rounded-full bg-stone-900/90 hover:bg-stone-800 border border-amber-500/30 text-[10px] font-bold text-amber-200 active:scale-95 transition"
            title="تغيير زاوية الكاميرا"
          >
            <Camera className="w-3 h-3 text-amber-400" />
            <span>{CAMERA_LABELS[cameraPreset]}</span>
          </button>
          <span
            className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border border-white/15"
            style={{ backgroundColor: `${styleMeta.badgeColor}33`, color: "#fef3c7" }}
          >
            <span>{styleMeta.emoji}</span>
            <span>{styleMeta.shortAr}</span>
          </span>
          <button
            type="button"
            onClick={toggleMute}
            className="p-1.5 rounded-full bg-stone-900/90 hover:bg-stone-800 border border-amber-500/30 text-amber-200 active:scale-95 transition"
            aria-label={isMuted ? "تشغيل الصوت" : "كتم الصوت"}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setShowRulesModal(true)}
            className="p-1.5 rounded-full bg-stone-900/90 hover:bg-stone-800 border border-amber-500/30 text-amber-200 active:scale-95 transition"
            aria-label="قواعد روندا"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsImmersive((v) => !v)}
            className="p-1.5 rounded-full bg-stone-900/90 hover:bg-stone-800 border border-amber-500/30 text-amber-200 active:scale-95 transition"
            aria-label={isImmersive ? "تصغير الشاشة" : "ملء الشاشة"}
          >
            {isImmersive ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {/* Live Darija Café Banter Speech Bubble (triggered on Staredown 👀 or Emotes!) */}
        {banterBubble && (
          <div
            key={banterBubble.seq}
            className="pointer-events-none mx-auto max-w-xs px-3.5 py-1.5 rounded-2xl bg-stone-950/90 border border-amber-400/70 shadow-xl text-center animate-bounce"
          >
            <span className="text-[10px] font-black text-amber-400 ml-1.5">
              {banterBubble.speaker}:
            </span>
            <span className="text-xs font-extrabold text-amber-50">
              &ldquo;{banterBubble.text}&rdquo;
            </span>
          </div>
        )}

        {/* Round 1 Quick 10-Second Visual Rules Chip (1-time dismissible) */}
        {!guideChipDismissed && pub.deckRound === 1 && pub.turnNumber < 6 && pub.phase === "PLAYING" && (
          <div className="pointer-events-auto mx-auto flex items-center gap-1 bg-gradient-to-r from-amber-500/95 to-yellow-400/95 text-stone-950 rounded-full pl-2 pr-3 py-1 shadow-[0_6px_22px_rgba(245,158,11,0.45)] border border-yellow-100 animate-pulse">
            <button
              type="button"
              onClick={() => {
                setShowRulesModal(true);
                setGuideChipDismissed(true);
              }}
              className="text-[11px] sm:text-xs font-black flex items-center gap-1"
            >
              <span>📖 كيفاش تلعب روندا فـ 10 ثواني؟</span>
            </button>
            <button
              type="button"
              onClick={() => setGuideChipDismissed(true)}
              className="p-0.5 rounded-full hover:bg-black/15"
              aria-label="إخفاء"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* One-phone / Hybrid local player switcher (only if multiple humans share one phone) */}
        {devicePlayers && devicePlayers.length > 1 && onSelectPlayer && (
          <div className="pointer-events-auto mx-auto flex items-center gap-1.5 bg-stone-950/85 border border-amber-400/30 rounded-full px-2 py-1">
            <Users className="w-3.5 h-3.5 text-amber-400" />
            {devicePlayers.map((dp) => {
              const selected = dp.id === localPlayerId;
              const isTurn = pub.activePlayerId === dp.id;
              return (
                <button
                  key={dp.id}
                  type="button"
                  onClick={() => onSelectPlayer(dp.id)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold transition ${
                    selected
                      ? "bg-amber-500 text-stone-950"
                      : isTurn
                        ? "bg-emerald-500/30 text-emerald-200 border border-emerald-400/60"
                        : "bg-stone-800 text-stone-300"
                  }`}
                >
                  {shortName(dp.nickname, 8)} {isTurn ? "•" : ""}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* DRAMATIC ANIMATED DARIJA CALLOUT OVERLAY (Ronda / Tringa / Este / Missa / Cards Bonus) */}
      {activeCallout && (
        <div
          key={activeCallout.seq}
          className="ronda-callout-banner pointer-events-none absolute top-[19%] left-1/2 z-30 w-[90%] max-w-md"
        >
          <div
            className="rounded-3xl px-5 py-3.5 text-center border-2 shadow-[0_12px_45px_rgba(0,0,0,0.75)] backdrop-blur-md"
            style={{
              background:
                activeCallout.kind === "TRINGA" ||
                activeCallout.kind === "TRIPLE_ESTE" ||
                activeCallout.kind === "DOUBLE_ESTE"
                  ? "linear-gradient(135deg, rgba(180, 35, 24, 0.94), rgba(217, 119, 6, 0.94))"
                  : activeCallout.kind === "MISSA"
                    ? "linear-gradient(135deg, rgba(6, 95, 70, 0.95), rgba(202, 138, 4, 0.93))"
                    : "linear-gradient(135deg, rgba(15, 118, 110, 0.94), rgba(180, 83, 9, 0.92))",
              borderColor: "#fde047",
            }}
          >
            <div className="text-2xl sm:text-3xl font-black tracking-tight text-yellow-100 drop-shadow">
              {activeCallout.titleAr}
            </div>
            <div className="mt-1 text-xs sm:text-sm font-bold text-amber-50/95">
              {activeCallout.subtitleAr}
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM THUMB ZONE: Emote Pills + Smart Darija Coach + HUGE Curved Interactive Carta Hand Fan */}
      {pub.phase === "PLAYING" && (
        <div className="pointer-events-none absolute bottom-0 inset-x-0 z-20 flex flex-col items-center pb-[max(0.75rem,env(safe-area-inset-bottom))] px-2">
          {/* 1-Tap Moroccan Café Reaction Emotes + Active GameStyle Pill */}
          <div className="pointer-events-auto mb-1.5 flex items-center gap-1 bg-stone-950/75 backdrop-blur-md border border-amber-500/25 rounded-full px-2 py-0.5 shadow-md">
            <span
              className="sm:hidden inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-black text-amber-100"
              style={{ backgroundColor: `${styleMeta.badgeColor}40` }}
            >
              {styleMeta.emoji} {styleMeta.shortAr}
            </span>
            {CAFE_EMOTES.map((em) => (
              <button
                key={em.kind}
                type="button"
                onClick={() => triggerCafeEmote(em.kind)}
                className="w-7 h-7 rounded-full bg-stone-900/80 hover:bg-amber-500/30 active:scale-125 transition flex items-center justify-center text-sm"
                title={em.banterAr}
              >
                {em.emoji}
              </button>
            ))}
          </div>

          {/* Smart Live 1-Line Darija Coach Pill */}
          <div
            className="mb-2 sm:mb-3 max-w-[94vw] flex items-center gap-2 px-3.5 py-1.5 rounded-full backdrop-blur-md border shadow-lg text-[11px] sm:text-sm font-extrabold transition-all text-center"
            style={{
              background: isMyTurn
                ? bestCoachHint?.isHot
                  ? "rgba(154, 52, 18, 0.92)"
                  : hasAnyCaptureInHand
                    ? "rgba(6, 78, 59, 0.92)"
                    : "rgba(41, 37, 36, 0.88)"
                : "rgba(28, 25, 23, 0.82)",
              borderColor: isMyTurn
                ? bestCoachHint?.isHot
                  ? "#fb923c"
                  : hasAnyCaptureInHand
                    ? "#34d399"
                    : "#fbbf24"
                : "rgba(255,255,255,0.16)",
            }}
          >
            {isMyTurn ? (
              bestCoachHint ? (
                <>
                  {bestCoachHint.isHot ? (
                    <Flame className="w-4 h-4 text-yellow-300 shrink-0" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" />
                  )}
                  <span className="text-amber-50 leading-snug">
                    {bestCoachHint.text}
                  </span>
                </>
              ) : (
                <>
                  <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-amber-100 leading-snug">
                    🃏 ما كاينش رقم مطابق — ضغط على أي ورقة باش تحطها فالطابلة
                  </span>
                </>
              )
            ) : (
              <span className="text-stone-300">
                ⏳ دور {activePlayer?.name ?? "الخصم"}...
              </span>
            )}
          </div>

          {/* Curved Tactile Carta Hand Fan (Big Thumb-Zone Cards — 1-Tap Play!) */}
          <div
            className="pointer-events-auto relative flex items-end justify-center pt-7 pb-1 min-h-[164px] sm:min-h-[205px]"
            aria-label="أوراقك في اليد"
          >
            {hand.length === 0 ? (
              <div className="px-4 py-2 rounded-xl bg-stone-950/75 border border-amber-500/25 text-xs text-amber-200/80 font-bold">
                جاري توزيع الأوراق الجديدة...
              </div>
            ) : (
              hand.map((card, idx) => {
                const hint = cardHints[card.id];
                const isEste = Boolean(isMyTurn && hint?.isEste);
                const isCapture = Boolean(isMyTurn && hint?.canCapture);
                const centerOffset = idx - (hand.length - 1) / 2;
                const rotateDeg = centerOffset * (hand.length === 3 ? 9 : 6);
                const dropY = Math.abs(centerOffset) * 10;
                const imgUrl = mounted ? getCartaCardDataUrl(card.suit, card.rank) : "";

                return (
                  <button
                    key={card.id}
                    type="button"
                    disabled={!isMyTurn || actionBusy}
                    onClick={() => void handlePlayCard(card.id)}
                    onPointerEnter={() => setHoveredCardId(card.id)}
                    onPointerLeave={() =>
                      setHoveredCardId((curr) => (curr === card.id ? null : curr))
                    }
                    onPointerDown={() => setHoveredCardId(card.id)}
                    style={{
                      transform: `translateY(${dropY}px) rotate(${rotateDeg}deg)`,
                      marginLeft: idx === 0 ? 0 : "-12px",
                      zIndex: 10 + idx,
                    }}
                    className={`ronda-hand-card relative w-[104px] h-[156px] sm:w-[126px] sm:h-[189px] rounded-2xl focus:outline-none ${
                      isMyTurn
                        ? "ronda-playable cursor-pointer"
                        : "opacity-80 brightness-90 cursor-default"
                    } ${
                      isEste
                        ? "ronda-card-este"
                        : isCapture
                          ? "ronda-card-capturable"
                          : "shadow-[0_10px_24px_rgba(0,0,0,0.62)] ring-2 ring-amber-200/35"
                    }`}
                  >
                    {/* Instant Floating Action Badge (Este / Missa / Capture Count!) */}
                    {isMyTurn && hint?.badgeText && (
                      <span
                        className={`ronda-badge-float pointer-events-none absolute -top-7 left-1/2 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-black shadow-lg border ${
                          isEste
                            ? "bg-gradient-to-r from-red-600 to-amber-500 text-white border-yellow-200"
                            : "bg-gradient-to-r from-emerald-600 to-teal-500 text-white border-emerald-200"
                        }`}
                      >
                        {hint.badgeText}
                      </span>
                    )}

                    {/* High-Res Procedural Carta Card Face */}
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={`${card.rank} ${card.suit}`}
                        draggable={false}
                        className="w-full h-full object-cover rounded-2xl block pointer-events-none"
                      />
                    ) : (
                      <div className="w-full h-full rounded-2xl bg-amber-50 text-stone-900 flex items-center justify-center font-black text-2xl">
                        {card.rank}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* VICTORY PODIUM OVERLAY */}
      {pub.phase === "FINISHED" && pub.winnerTeam && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-stone-950/75 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-stone-900 to-stone-950 border-2 border-amber-400/80 shadow-[0_20px_60px_rgba(0,0,0,0.85)] p-5 sm:p-6 text-center">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-300 to-amber-600 flex items-center justify-center shadow-lg mb-3">
              <Crown className="w-9 h-9 text-stone-950" />
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-amber-200">
              {pub.winnerTeam === localTeamId
                ? "مبروك! ربحتي الروندا! 🏆"
                : "انتهى الماتش! 🃏"}
            </h2>
            <p className="mt-1 text-sm font-bold text-emerald-300">
              {pub.winnerTeam === "A" ? teamALabel : teamBLabel} بطل الطابلة!
            </p>

            {/* Final Score Cards */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              {(["A", "B"] as RondaTeamId[]).map((tid) => {
                const isWinner = pub.winnerTeam === tid;
                return (
                  <div
                    key={tid}
                    className={`rounded-2xl p-3 border ${
                      isWinner
                        ? "bg-emerald-950/60 border-amber-400 shadow-lg"
                        : "bg-stone-900/70 border-stone-700"
                    }`}
                  >
                    <div className="text-xs font-extrabold text-stone-300 truncate">
                      {tid === "A" ? teamALabel : teamBLabel}
                    </div>
                    <div
                      className="text-3xl font-black mt-1"
                      style={{ color: TEAM_PALETTE[tid].lightHex }}
                    >
                      {pub.scores[tid]}
                    </div>
                    <div className="text-[11px] text-stone-400 font-semibold">
                      نقطة
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Player Highlights */}
            <div className="mt-4 space-y-1.5 text-right max-h-40 overflow-y-auto">
              {pub.turnOrder.map((pid) => {
                const p = pub.players[pid];
                if (!p) return null;
                return (
                  <div
                    key={pid}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-stone-900/80 border border-stone-800 text-xs"
                  >
                    <span className="font-extrabold text-amber-100">
                      {p.name}
                    </span>
                    <span className="text-stone-300 font-semibold">
                      🔥 {p.estesCount} إيستي • ✨ {p.missasCount} ميسا • 🃏 {p.rondasCount} روندا
                    </span>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void handleRematch()}
              disabled={actionBusy}
              className="mt-5 w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-amber-500 hover:from-emerald-400 hover:to-amber-400 text-stone-950 font-black text-base shadow-xl active:scale-95 transition flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-5 h-5" />
              <span>ماتش جديد (Rematch)</span>
            </button>
          </div>
        </div>
      )}

      {/* VISUAL 10-SECOND MOROCCAN RONDA RULES MODAL */}
      {showRulesModal && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3.5"
          onClick={() => setShowRulesModal(false)}
        >
          <div
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-3xl bg-gradient-to-b from-stone-900 to-stone-950 border-2 border-amber-400/60 p-4 sm:p-5 shadow-2xl text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base sm:text-lg font-black text-amber-300">
                  🃏 كيفاش تلعب روندا فـ 10 ثواني؟
                </h3>
                <p className="text-[11px] text-emerald-300/90 font-bold">
                  كارطة مغربية (40 ورقة) — الأوراق المضيئة كتورّيك شنو تاكل أوتوماتيكياً!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="p-1.5 rounded-full bg-stone-800 text-stone-300 hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs sm:text-[13px] text-stone-200 leading-relaxed">
              {/* Rule 1: Capture & 7->10 Sequence Chain */}
              <div className="p-3 rounded-2xl bg-emerald-950/45 border border-emerald-500/35">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <strong className="text-emerald-300">1️⃣ الأكل والسلسلة (الماكلة)</strong>
                  <div className="flex items-center gap-1 shrink-0" dir="ltr">
                    {["4", "5", "6"].map((n) => (
                      <span
                        key={n}
                        className="w-6 h-8 rounded-md bg-amber-50 text-emerald-900 border border-amber-500 font-black text-xs flex items-center justify-center shadow"
                      >
                        {n}
                      </span>
                    ))}
                    <span className="text-amber-300 font-black px-0.5">•</span>
                    {["7", "10"].map((n) => (
                      <span
                        key={n}
                        className="w-6 h-8 rounded-md bg-amber-50 text-amber-800 border border-amber-500 font-black text-xs flex items-center justify-center shadow"
                      >
                        {n}
                      </span>
                    ))}
                  </div>
                </div>
                <p>
                  ضغط على نفس الرقم اللي فالطابلة باش تاكلو <strong>هو والأرقام اللي موراه مباشرة</strong>!
                  مثلاً <strong>4 كيجرّ 5 و 6</strong>، و<strong>7 كيجرّ 10</strong> حيت 8 و 9 ما كاينينش في الكارطة!
                </p>
              </div>

              {/* Rule 2: Ronda & Tringa */}
              <div className="p-3 rounded-2xl bg-amber-950/40 border border-amber-500/35">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <strong className="text-amber-300">2️⃣ روندا (+1) وترينكا (+5)</strong>
                  <div className="flex items-center gap-1 shrink-0" dir="ltr">
                    {["12", "12"].map((n, i) => (
                      <span
                        key={i}
                        className="w-6 h-8 rounded-md bg-amber-50 text-red-700 border border-amber-400 font-black text-[11px] flex items-center justify-center shadow"
                      >
                        {n}
                      </span>
                    ))}
                    <span className="text-[10px] font-black text-amber-300 px-1">+1</span>
                    {["7", "7", "7"].map((n, i) => (
                      <span
                        key={i}
                        className="w-6 h-8 rounded-md bg-yellow-100 text-amber-900 border-2 border-yellow-400 font-black text-[11px] flex items-center justify-center shadow"
                      >
                        {n}
                      </span>
                    ))}
                    <span className="text-[10px] font-black text-yellow-300 px-0.5">+5</span>
                  </div>
                </div>
                <p>
                  فـ كل توزيع ديال 3 أوراق: <strong>جوج بحال بحال = روندا (+1)</strong>، و<strong>ثلاثة بحال بحال = ترينكا (+5)</strong> كيتحسبو أوتوماتيكياً!
                </p>
              </div>

              {/* Rule 3: Este & Missa */}
              <div className="p-3 rounded-2xl bg-orange-950/40 border border-orange-500/35">
                <strong className="text-orange-300 block mb-1">
                  3️⃣ إيستي (+1 / +5 / +10) 🔥 وميسا (+1) ✨
                </strong>
                <p>
                  إلى كليتي نفس الرقم اللي عاد طيّحو الخصم قبلك مباشرة = <strong>إيستي (+1)</strong> (وإلى ردّها عليك فالحين <strong>دوبل إيستي +5</strong>!).
                  وإلى خويتي الطابلة كاملة = <strong>ميسا (+1)</strong>!
                </p>
              </div>

              {/* Rule 4: Cards Bonus & Winning */}
              <div className="p-3 rounded-2xl bg-teal-950/40 border border-teal-500/35">
                <strong className="text-teal-300 block mb-1">
                  4️⃣ الربح وبونوس الكارطة (أكثر من 20 ورقة) 🏆
                </strong>
                <p>
                  فاش كيساليو 40 ورقة، اللي جمع <strong>أكثر من 20 ورقة</strong> كيربح الباقي نقط (مثلاً 25 ورقة = <strong>+5 نقط</strong>!).
                  وأول فريق يوصل <strong>{pub.settings.targetScore} نقطة</strong> كيربح الماتش!
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowRulesModal(false)}
              className="mt-4 w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-amber-500 text-stone-950 font-black text-sm shadow-lg active:scale-95 transition"
            >
              فهمت! يالاه نلعبو الروندا 🃏🫖
            </button>
          </div>
        </div>
      )}
    </div>
  );

  if (isImmersive && mounted && typeof document !== "undefined") {
    return createPortal(content, document.body);
  }
  return content;
}
