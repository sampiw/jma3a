"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Crown,
  Dices,
  Eye,
  HelpCircle,
  Maximize2,
  Minimize2,
  RotateCcw,
  SkipForward,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { DevicePlayerInfo } from "@/lib/types";
import {
  DominoAction,
  DominoCalloutBanner,
  DominoPrivateViewData,
  DominoPublicPlayer,
  DominoPublicViewData,
  DominoSide,
  DominoTile,
} from "@/games/domino3d/types";
import { getDominoTileDataUrl } from "./dominoArt";
import {
  DominoBoardCanvas,
  type DominoCameraPreset,
} from "./DominoBoardCanvas";
import { dominoSound } from "./soundFx";
import "./dominoHud.css";

export interface Domino3DGameViewProps {
  publicData: any;
  privateData: any;
  isHost: boolean;
  onAction: (
    action: DominoAction,
    targetPlayerId?: string
  ) => void | Promise<boolean>;
  players: any[];
  activePlayerId?: string;
  devicePlayers?: DevicePlayerInfo[];
  onSelectPlayer?: (playerId: string) => void;
  roomCode?: string;
  onRefresh?: () => void;
}

const CAMERA_ORDER: DominoCameraPreset[] = ["3d", "eyes", "top", "cinema"];
const CAMERA_LABELS: Record<DominoCameraPreset, string> = {
  "3d": "طابلة 3D",
  eyes: "شوف فـ الخصوم",
  top: "من الفوق",
  cinema: "سينما",
};

const CAFE_BANTER_LINES = [
  "شكون عندو الدوبل سيس؟ 🤨",
  "رد بالك نسدّها عليك! 😈",
  "بصحة أتاي بالنعناع 🫖",
  "ضربة ديال المعلمين! 🔥",
] as const;

function shortName(name: string, maxLen = 11): string {
  if (!name) return "لاعب";
  return name.length > maxLen ? `${name.slice(0, maxLen - 1)}…` : name;
}

export function Domino3DGameView({
  publicData,
  privateData,
  isHost,
  onAction,
  activePlayerId,
  devicePlayers,
  onSelectPlayer,
}: Domino3DGameViewProps) {
  const pub = publicData as DominoPublicViewData | undefined;
  const priv = privateData as DominoPrivateViewData | undefined;

  const [mounted, setMounted] = useState(false);
  const [isImmersive, setIsImmersive] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<DominoCameraPreset>("3d");
  const [isMuted, setIsMuted] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [activeCallout, setActiveCallout] =
    useState<DominoCalloutBanner | null>(null);
  const [emoteTriggerSeq, setEmoteTriggerSeq] = useState(0);
  const [banterBubble, setBanterBubble] = useState<string | null>(null);

  const lastPlaySeqRef = useRef<number>(0);
  const lastEventSeqRef = useRef<number>(0);
  const lastCalloutSeqRef = useRef<number>(0);
  const botInFlightRef = useRef(false);
  const victoryCelebratedRef = useRef<string | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  useEffect(() => {
    setMounted(true);
    setIsMuted(dominoSound.isMuted());
  }, []);

  const isHydratedPub = Boolean(
    pub &&
      pub.players &&
      Array.isArray(pub.chain) &&
      Array.isArray(pub.turnOrder) &&
      pub.settings
  );

  const localPlayerId = priv?.myPlayerId || activePlayerId || "";
  const localPlayerIdRef = useRef(localPlayerId);
  localPlayerIdRef.current = localPlayerId;
  const localSeatIndex = priv?.mySeatIndex ?? 0;

  const isMyTurn = Boolean(
    isHydratedPub &&
      pub &&
      pub.phase === "PLAYING" &&
      localPlayerId &&
      pub.activePlayerId === localPlayerId
  );

  const activePlayer: DominoPublicPlayer | undefined =
    isHydratedPub && pub ? pub.players[pub.activePlayerId] : undefined;

  const hand = useMemo(() => priv?.hand ?? [], [priv?.hand]);
  const tileHints = useMemo(() => priv?.tileHints ?? {}, [priv?.tileHints]);
  const canDraw = Boolean(isMyTurn && priv?.canDraw);
  const canPass = Boolean(isMyTurn && priv?.canPass);

  // Clear pending dual-end selection when turn changes or selected tile leaves hand
  useEffect(() => {
    if (!isMyTurn) {
      setSelectedTileId(null);
      return;
    }
    if (selectedTileId && !hand.some((t) => t.id === selectedTileId)) {
      setSelectedTileId(null);
    }
  }, [isMyTurn, hand, selectedTileId]);

  const selectedTile: DominoTile | null = useMemo(
    () => hand.find((t) => t.id === selectedTileId) ?? null,
    [hand, selectedTileId]
  );

  const selectedTileFitsBothDistinctEnds = Boolean(
    selectedTile &&
      pub &&
      pub.chain.length > 0 &&
      pub.leftEnd !== null &&
      pub.rightEnd !== null &&
      pub.leftEnd !== pub.rightEnd &&
      tileHints[selectedTile.id]?.canPlayLeft &&
      tileHints[selectedTile.id]?.canPlayRight
  );

  // Highlight clickable 3D left/right end pads when choosing side
  const highlightLeftEnd = Boolean(
    isMyTurn && selectedTileFitsBothDistinctEnds
  );
  const highlightRightEnd = Boolean(
    isMyTurn && selectedTileFitsBothDistinctEnds
  );

  // Sound FX on domino slams
  useEffect(() => {
    if (!pub?.lastPlay) return;
    if (pub.lastPlay.seq <= lastPlaySeqRef.current) return;
    lastPlaySeqRef.current = pub.lastPlay.seq;
    dominoSound.playDominoSlam(
      pub.lastPlay.isDouble ? 1.25 : 1.0,
      pub.lastPlay.isDouble
    );
  }, [pub?.lastPlay]);

  // Sound FX on draw / pass events
  useEffect(() => {
    if (!pub?.lastEvent) return;
    if (pub.lastEvent.seq <= lastEventSeqRef.current) return;
    lastEventSeqRef.current = pub.lastEvent.seq;
    if (pub.lastEvent.kind === "DRAW_TILE") {
      dominoSound.playBoneyardDraw();
    } else if (pub.lastEvent.kind === "PASS_TURN") {
      dominoSound.playPassKnock();
    }
  }, [pub?.lastEvent]);

  // Dramatic Callout Banner + Sound FX
  useEffect(() => {
    if (!pub?.lastCallout) return;
    if (pub.lastCallout.seq <= lastCalloutSeqRef.current) return;
    lastCalloutSeqRef.current = pub.lastCallout.seq;

    setActiveCallout(pub.lastCallout);
    dominoSound.playCallout(pub.lastCallout.kind);

    const timer = window.setTimeout(() => {
      setActiveCallout((prev) =>
        prev && prev.seq === pub.lastCallout?.seq ? null : prev
      );
    }, 2450);
    return () => window.clearTimeout(timer);
  }, [pub?.lastCallout]);

  // Victory Celebration Confetti + Fanfare
  useEffect(() => {
    if (!pub || pub.phase !== "FINISHED" || !pub.winnerId) return;
    const key = `${pub.roundNumber}-${pub.winnerId}-${pub.turnNumber}`;
    if (victoryCelebratedRef.current === key) return;
    victoryCelebratedRef.current = key;

    dominoSound.playVictory();
    try {
      confetti({
        particleCount: 95,
        spread: 80,
        origin: { y: 0.6 },
        colors: ["#10b981", "#fbbf24", "#ffffff", "#f43f5e"],
      });
    } catch {
      // ignore headless environments
    }
  }, [pub]);

  // Automatic Host / Solo BOT_STEP ticker
  const humanCount = useMemo(() => {
    if (!isHydratedPub || !pub) return 0;
    return pub.turnOrder.filter((pid) => !pub.players[pid]?.isBot).length;
  }, [isHydratedPub, pub]);

  const canTickBots = isHost || humanCount <= 1;

  useEffect(() => {
    if (!canTickBots || !isHydratedPub || !pub || pub.phase !== "PLAYING") {
      return;
    }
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
        // transient network hiccup; next state update retries cleanly
      } finally {
        botInFlightRef.current = false;
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [canTickBots, isHydratedPub, pub, activeCallout]);

  const executePlayTile = useCallback(
    async (tileId: string, side?: DominoSide) => {
      if (!isMyTurn || actionBusy) return;
      setActionBusy(true);
      setSelectedTileId(null);
      try {
        await onActionRef.current(
          { type: "PLAY_TILE", tileId, side },
          localPlayerId
        );
      } finally {
        setActionBusy(false);
      }
    },
    [isMyTurn, actionBusy, localPlayerId]
  );

  // Smart 1-Tap Play Handler
  const handleTileTap = useCallback(
    (tile: DominoTile) => {
      if (!isMyTurn || actionBusy || !pub) return;
      const hint = tileHints[tile.id];
      if (!hint?.playable) return;

      // Empty chain -> play immediately in 1 tap!
      if (pub.chain.length === 0) {
        executePlayTile(tile.id, "right");
        return;
      }

      const fitsLeft = hint.canPlayLeft;
      const fitsRight = hint.canPlayRight;

      // Only one side fits -> instant 1-tap play!
      if (fitsLeft && !fitsRight) {
        executePlayTile(tile.id, "left");
        return;
      }
      if (fitsRight && !fitsLeft) {
        executePlayTile(tile.id, "right");
        return;
      }

      // Fits both ends: if both open ends are identical (e.g. after [6|6]), play right in 1 tap!
      if (pub.leftEnd === pub.rightEnd) {
        executePlayTile(tile.id, "right");
        return;
      }

      // Fits two DIFFERENT open ends -> highlight crisp Left/Right buttons + 3D end pads!
      dominoSound.playTileSelect();
      setSelectedTileId((prev) => (prev === tile.id ? null : tile.id));
    },
    [isMyTurn, actionBusy, pub, tileHints, executePlayTile]
  );

  const handleSelectEnd = useCallback(
    (side: DominoSide) => {
      if (!selectedTileId) return;
      executePlayTile(selectedTileId, side);
    },
    [selectedTileId, executePlayTile]
  );

  const handleDrawTile = useCallback(async () => {
    if (!canDraw || actionBusy) return;
    setActionBusy(true);
    setSelectedTileId(null);
    try {
      await onActionRef.current({ type: "DRAW_TILE" }, localPlayerId);
    } finally {
      setActionBusy(false);
    }
  }, [canDraw, actionBusy, localPlayerId]);

  const handlePassTurn = useCallback(async () => {
    if (!canPass || actionBusy) return;
    setActionBusy(true);
    setSelectedTileId(null);
    try {
      await onActionRef.current({ type: "PASS_TURN" }, localPlayerId);
    } finally {
      setActionBusy(false);
    }
  }, [canPass, actionBusy, localPlayerId]);

  const handleRematch = useCallback(async () => {
    if (actionBusy) return;
    setActionBusy(true);
    setSelectedTileId(null);
    try {
      await onActionRef.current({ type: "REMATCH" }, localPlayerId);
    } finally {
      setActionBusy(false);
    }
  }, [actionBusy, localPlayerId]);

  const cycleCamera = () => {
    setCameraPreset((prev) => {
      const idx = CAMERA_ORDER.indexOf(prev);
      return CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    });
  };

  const toggleEyesStaredown = () => {
    dominoSound.playTileSelect();
    setCameraPreset((prev) => {
      const next: DominoCameraPreset = prev === "eyes" ? "3d" : "eyes";
      if (next === "eyes") {
        setEmoteTriggerSeq((n) => n + 1);
        const line =
          CAFE_BANTER_LINES[
            Math.floor(Math.random() * CAFE_BANTER_LINES.length)
          ];
        setBanterBubble(line);
        window.setTimeout(() => {
          setBanterBubble((cur) => (cur === line ? null : cur));
        }, 2600);
      } else {
        setBanterBubble(null);
      }
      return next;
    });
  };

  const toggleMute = () => {
    const next = dominoSound.toggleMute();
    setIsMuted(next);
  };

  // Live 1-line Darija Coach Banner text
  const coachText = useMemo(() => {
    if (!isHydratedPub || !pub) return "";
    if (pub.phase === "FINISHED") {
      const w = pub.winnerId ? pub.players[pub.winnerId] : null;
      return `👑 ${w?.name ?? "الفائز"} ربح الماتش!`;
    }
    if (!isMyTurn) {
      return `⏳ دور ${activePlayer?.name ?? "الخصم"}...`;
    }
    if (pub.chain.length === 0) {
      return "🎲 الطابلة خاوية! ضغط على أي ورقة باش تبدا السلسلة!";
    }
    if (selectedTileFitsBothDistinctEnds && selectedTile) {
      return `✨ الورقة [${selectedTile.a}|${selectedTile.b}] كتصلح للجوج جهات — اختار اليسار [${pub.leftEnd}] ولا اليمين [${pub.rightEnd}]!`;
    }
    if (canDraw) {
      return `الأطراف المفتوحة: [${pub.leftEnd}] و [${pub.rightEnd}] — ما عندكش، هز من السوق!`;
    }
    if (canPass) {
      return `الأطراف المفتوحة: [${pub.leftEnd}] و [${pub.rightEnd}] — السوق خاوي، ضغط باس!`;
    }
    return `الأطراف المفتوحة: [${pub.leftEnd}] و [${pub.rightEnd}] — ضغط على ورقة مضيئة!`;
  }, [
    isHydratedPub,
    pub,
    isMyTurn,
    activePlayer,
    selectedTileFitsBothDistinctEnds,
    selectedTile,
    canDraw,
    canPass,
  ]);

  if (!isHydratedPub || !pub) {
    return (
      <div className="domino-hud-root flex items-center justify-center rounded-2xl">
        <div className="text-center p-6">
          <div className="text-4xl mb-2 animate-bounce">🁣</div>
          <div className="text-amber-100 font-bold text-sm">
            جاري تجهيز طابلة الدومينو المغربي 3D...
          </div>
        </div>
      </div>
    );
  }

  const orderedPlayers = pub.turnOrder
    .map((pid) => pub.players[pid])
    .filter(Boolean);

  const sortedStandings = [...orderedPlayers].sort((a, b) => b.score - a.score);
  const winnerPlayer = pub.winnerId ? pub.players[pub.winnerId] : null;

  const content = (
    <div
      className={`domino-hud-root ${isImmersive ? "is-immersive" : "rounded-2xl border border-amber-500/30"}`}
      dir="rtl"
    >
      {/* 3D Moroccan Café WebGL Canvas (mounts only after hydration) */}
      {mounted && (
        <DominoBoardCanvas
          publicData={pub}
          localSeatIndex={localSeatIndex}
          cameraPreset={cameraPreset}
          isMyTurn={isMyTurn}
          highlightLeftEnd={highlightLeftEnd}
          highlightRightEnd={highlightRightEnd}
          emoteTriggerSeq={emoteTriggerSeq}
          onSelectEnd={handleSelectEnd}
        />
      )}

      {/* TOP COMPACT HUD BAR */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 z-20 p-2 sm:p-3 flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          {/* Player Scoreboard Pills */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 max-w-[70%]">
            {orderedPlayers.map((p) => {
              const isActive =
                pub.phase === "PLAYING" && pub.activePlayerId === p.id;
              const isMe = p.id === localPlayerId;
              return (
                <div
                  key={p.id}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl backdrop-blur-md border text-[11px] sm:text-xs transition-all ${
                    isActive
                      ? "bg-emerald-950/90 border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.45)] scale-[1.03]"
                      : "bg-stone-950/75 border-amber-500/25"
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: p.colorHex }}
                  />
                  <span className="font-bold text-amber-50 truncate max-w-[72px] sm:max-w-[96px]">
                    {isMe ? "أنت" : shortName(p.name, 9)}
                  </span>
                  <span className="font-black text-amber-300 tabular-nums">
                    {p.score}
                    <span className="text-[9px] text-amber-200/60">
                      /{pub.settings.targetScore}
                    </span>
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded-md bg-white/10 text-[10px] font-bold text-emerald-200 tabular-nums"
                    title="عدد الأوراق المتبقية"
                  >
                    🁣{p.handCount}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Right Quick Utility Controls */}
          <div className="pointer-events-auto flex items-center gap-1 shrink-0">
            {/* Boneyard Counter Pill */}
            <div
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-stone-950/80 border border-amber-500/30 text-amber-200 text-xs font-bold backdrop-blur-md"
              title="السوق (الأوراق الاحتياطية)"
            >
              <Dices className="w-3.5 h-3.5 text-amber-400" />
              <span>السوق: {pub.boneyardCount}</span>
            </div>

            <button
              type="button"
              onClick={toggleEyesStaredown}
              className={`flex items-center gap-1 px-2 py-1.5 rounded-xl border text-[11px] font-bold backdrop-blur-md transition-all ${
                cameraPreset === "eyes"
                  ? "bg-amber-400 text-stone-950 border-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.65)]"
                  : "bg-stone-950/80 hover:bg-stone-900 border-amber-500/35 text-amber-100"
              }`}
              title="👀 شوف فـ الخصوم"
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {cameraPreset === "eyes" ? "رجع للطابلة" : "شوف فـ الخصوم"}
              </span>
            </button>

            <button
              type="button"
              onClick={cycleCamera}
              className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-stone-950/80 hover:bg-stone-900 border border-amber-500/30 text-amber-100 text-[11px] font-bold backdrop-blur-md"
              title="تبديل زاوية الكاميرا"
            >
              <Camera className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden md:inline">
                {CAMERA_LABELS[cameraPreset]}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className="p-1.5 rounded-xl bg-stone-950/80 hover:bg-stone-900 border border-amber-500/30 text-amber-100 backdrop-blur-md"
              aria-label={isMuted ? "تشغيل الصوت" : "كتم الصوت"}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              className="p-1.5 rounded-xl bg-stone-950/80 hover:bg-stone-900 border border-amber-500/30 text-amber-300 backdrop-blur-md"
              aria-label="قواعد الدومينو"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsImmersive((v) => !v)}
              className="p-1.5 rounded-xl bg-stone-950/80 hover:bg-stone-900 border border-amber-500/30 text-amber-100 backdrop-blur-md"
              aria-label={isImmersive ? "تصغير الشاشة" : "ملء الشاشة"}
            >
              {isImmersive ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Secondary Info Strip (Round + Open Ends + Boneyard) */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-stone-950/70 border border-amber-500/25 text-[11px] font-bold text-amber-100 backdrop-blur-md">
            <span>جولة #{pub.roundNumber}</span>
            <span className="text-amber-500/60">•</span>
            {pub.leftEnd !== null ? (
              <span className="text-emerald-300">
                الأطراف: [{pub.leftEnd}] — [{pub.rightEnd}]
              </span>
            ) : (
              <span className="text-amber-300">بداية الجولة</span>
            )}
          </div>

          <div className="sm:hidden inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-stone-950/75 border border-amber-500/30 text-[11px] font-bold text-amber-200 backdrop-blur-md">
            <span>🎲 السوق: {pub.boneyardCount}</span>
          </div>
        </div>

        {/* Pass-the-Phone Device Player Switcher (if multiple local humans) */}
        {devicePlayers && devicePlayers.length > 1 && onSelectPlayer && (
          <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto py-0.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-200/80 bg-stone-950/75 px-2 py-1 rounded-lg border border-amber-500/20">
              <Users className="w-3 h-3" /> تبديل اللاعب:
            </span>
            {devicePlayers.map((dp) => {
              const selected = dp.id === localPlayerId;
              const isTurn = pub.activePlayerId === dp.id;
              return (
                <button
                  key={dp.id}
                  type="button"
                  onClick={() => onSelectPlayer(dp.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                    selected
                      ? "bg-amber-500 text-stone-950 border-amber-300"
                      : isTurn
                        ? "bg-emerald-900/85 text-emerald-100 border-emerald-400"
                        : "bg-stone-950/75 text-amber-100/80 border-white/15"
                  }`}
                >
                  {shortName(dp.nickname, 10)} {isTurn ? "●" : ""}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* CAFÉ STAREDOWN BANTER BUBBLE */}
      {banterBubble && !activeCallout && (
        <div className="pointer-events-none absolute top-[17%] left-1/2 -translate-x-1/2 z-30">
          <div className="px-4 py-2 rounded-2xl bg-stone-950/90 border border-amber-400/70 text-amber-200 font-black text-xs sm:text-sm shadow-xl backdrop-blur-md">
            👀 {banterBubble}
          </div>
        </div>
      )}

      {/* DRAMATIC CALLOUT BANNER (دومينو! / مسدودة! / دوبل!) */}
      {activeCallout && (
        <div
          key={activeCallout.seq}
          className="domino-callout-banner pointer-events-none absolute top-[19%] left-1/2 z-30 w-[90%] max-w-sm"
        >
          <div className="rounded-2xl bg-gradient-to-br from-emerald-950/95 via-stone-950/95 to-amber-950/95 border-2 border-amber-400/90 px-4 py-3 text-center shadow-[0_14px_45px_rgba(0,0,0,0.75)] backdrop-blur-md">
            <div className="text-xl sm:text-2xl font-black text-amber-300 drop-shadow">
              {activeCallout.titleAr}
            </div>
            <div className="text-xs sm:text-sm font-semibold text-amber-50/95 mt-0.5">
              {activeCallout.subtitleAr}
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM 1-HANDED MOBILE-FIRST TRAY & CONTROLS */}
      {pub.phase === "PLAYING" && (
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 flex flex-col items-center pb-2 sm:pb-3 px-2 gap-1.5 bg-gradient-to-t from-stone-950/92 via-stone-950/55 to-transparent pt-6">
          {/* Dual-End Big Thumb Buttons when selected tile matches BOTH leftEnd & rightEnd */}
          {selectedTileFitsBothDistinctEnds && selectedTile && (
            <div className="pointer-events-auto flex items-center justify-center gap-2 w-full max-w-md px-1">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => handleSelectEnd("left")}
                className="domino-cta-pulse flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-black text-xs sm:text-sm border-2 border-emerald-200 shadow-lg"
              >
                <ArrowRight className="w-4 h-4" />
                <span>الجهة اليسرى ({pub.leftEnd})</span>
              </button>

              <button
                type="button"
                disabled={actionBusy}
                onClick={() => handleSelectEnd("right")}
                className="domino-cta-pulse flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-stone-950 font-black text-xs sm:text-sm border-2 border-amber-200 shadow-lg"
              >
                <span>الجهة اليمنى ({pub.rightEnd})</span>
                <ArrowLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setSelectedTileId(null)}
                className="p-2.5 rounded-2xl bg-stone-900/90 border border-white/20 text-amber-200"
                aria-label="إلغاء"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Big Glowing 1-Tap Draw from Boneyard OR Pass CTA when blocked */}
          {canDraw && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleDrawTile}
              className="domino-cta-pulse pointer-events-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-500 text-stone-950 font-black text-sm sm:text-base border-2 border-amber-200 shadow-xl"
            >
              <Dices className="w-5 h-5" />
              <span>هز من السوق ({pub.boneyardCount})</span>
            </button>
          )}

          {canPass && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={handlePassTurn}
              className="domino-cta-pulse pointer-events-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-500 text-white font-black text-sm sm:text-base border-2 border-amber-200 shadow-xl"
            >
              <SkipForward className="w-5 h-5" />
              <span>باس (Pass)</span>
            </button>
          )}

          {/* Live 1-Line Darija Coach Pill */}
          <div
            className={`px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-bold backdrop-blur-md border text-center max-w-[95%] truncate ${
              isMyTurn
                ? "bg-emerald-950/90 border-emerald-400/70 text-emerald-100 shadow-md"
                : "bg-stone-950/80 border-amber-500/25 text-amber-200/90"
            }`}
          >
            {coachText}
          </div>

          {/* Tactile Domino Hand Tray */}
          <div className="pointer-events-auto domino-tray-scroll w-full flex items-end justify-center overflow-x-auto pt-4 pb-1 px-2">
            <div className="flex items-end gap-1.5 sm:gap-2.5 mx-auto">
              {hand.map((tile) => {
                const hint = tileHints[tile.id];
                const isPlayable = Boolean(isMyTurn && hint?.playable);
                const isSelected = selectedTileId === tile.id;
                const imgUrl = mounted
                  ? getDominoTileDataUrl(tile.a, tile.b)
                  : "";

                return (
                  <button
                    key={tile.id}
                    type="button"
                    disabled={!isPlayable || actionBusy}
                    onClick={() => handleTileTap(tile)}
                    aria-label={`ورقة دومينو ${tile.a} و ${tile.b}`}
                    className={`domino-hand-tile relative shrink-0 rounded-xl overflow-hidden focus:outline-none ${
                      isSelected
                        ? "domino-tile-selected -translate-y-4 scale-105 z-20"
                        : isPlayable
                          ? "domino-tile-playable is-playable -translate-y-2.5 cursor-pointer"
                          : isMyTurn
                            ? "opacity-45 grayscale-[30%] translate-y-1 cursor-not-allowed"
                            : "opacity-85 translate-y-0.5 cursor-default"
                    }`}
                    style={{
                      width: hand.length > 8 ? 44 : 52,
                      height: hand.length > 8 ? 84 : 100,
                    }}
                  >
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={`${tile.a}|${tile.b}`}
                        draggable={false}
                        className="w-full h-full object-contain block pointer-events-none"
                      />
                    ) : (
                      <div className="w-full h-full bg-amber-50 text-stone-900 font-black flex flex-col items-center justify-around text-sm border-2 border-amber-600 rounded-xl">
                        <span>{tile.a}</span>
                        <span className="w-8 h-0.5 bg-amber-600" />
                        <span>{tile.b}</span>
                      </div>
                    )}

                    {/* Mini badge when playable */}
                    {isPlayable && (
                      <span className="absolute -top-0.5 inset-x-0 flex justify-center pointer-events-none">
                        <span className="px-1.5 py-0.2 rounded-b-md bg-emerald-500 text-stone-950 font-black text-[9px] leading-tight shadow">
                          {isSelected ? "اختار" : hint?.isDouble ? "دوبل" : "لعب"}
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}

              {hand.length === 0 && (
                <div className="px-4 py-3 rounded-xl bg-stone-950/75 border border-amber-500/25 text-xs text-amber-200/80">
                  مشاهدة الطابلة...
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VICTORY CELEBRATION OVERLAY */}
      {pub.phase === "FINISHED" && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-stone-950/80 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-emerald-950 via-stone-950 to-stone-950 border-2 border-amber-400/80 p-5 sm:p-6 text-center shadow-[0_20px_60px_rgba(0,0,0,0.85)]">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-400/20 border border-amber-400/60 mb-3">
              <Crown className="w-8 h-8 text-amber-300" />
            </div>
            <h2 className="text-2xl font-black text-amber-300">
              {winnerPlayer?.id === localPlayerId
                ? "👑 ربحتي الدومينو!"
                : `👑 ${winnerPlayer?.name ?? "الفائز"} ربح الماتش!`}
            </h2>
            <p className="text-xs sm:text-sm text-amber-100/85 mt-1 mb-4">
              {pub.lastRoundSummary?.endReason === "BLOCKED"
                ? "الماتش سالا بـ مسدودة — أقل نقط فـ اليد!"
                : "دومينو صافية فوق الرخامة المغربية!"}
            </p>

            {/* Full Standings Table */}
            <div className="space-y-1.5 mb-5 text-right">
              {sortedStandings.map((p, idx) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl border ${
                    idx === 0
                      ? "bg-amber-500/20 border-amber-400/70"
                      : "bg-white/5 border-white/10"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-black text-amber-300 w-5 text-center">
                      {idx === 0 ? "🥇" : idx === 1 ? "🥈" : `${idx + 1}.`}
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: p.colorHex }}
                    />
                    <span className="font-bold text-sm text-amber-50">
                      {p.id === localPlayerId ? `${p.name} (أنت)` : p.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-emerald-300/80">
                      {p.roundsWon} جولات
                    </span>
                    <span className="font-black text-base text-amber-300 tabular-nums">
                      {p.score} ن
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={actionBusy}
              onClick={handleRematch}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-500 hover:brightness-110 text-stone-950 font-black text-base shadow-lg transition-all"
            >
              <RotateCcw className="w-5 h-5" />
              <span>ماتش جديد (Rematch)</span>
            </button>
          </div>
        </div>
      )}

      {/* CRYSTAL-CLEAR DARIJA RULES MODAL */}
      {showRulesModal && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowRulesModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-stone-950 border-2 border-amber-500/60 p-5 text-right shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                <h3 className="font-black text-lg text-amber-300">
                  قواعد الدومينو المغربي فـ 10 ثواني
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="p-1.5 rounded-xl bg-white/10 text-amber-100 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs sm:text-sm text-amber-50/95 leading-relaxed">
              <div className="p-3 rounded-2xl bg-emerald-950/60 border border-emerald-500/35">
                <div className="font-black text-emerald-300 mb-0.5">
                  1️⃣ طابق الأطراف المفتوحة
                </div>
                كل لاعب كياخد 7 أوراق. ضغط على أي ورقة مضيئة بالأخضر كطابق الرقم
                اللي فاليسار ولا اليمين — كتلعب بضغطة وحدة!
              </div>

              <div className="p-3 rounded-2xl bg-amber-950/50 border border-amber-500/35">
                <div className="font-black text-amber-300 mb-0.5">
                  2️⃣ السوق (Boneyard) و باس
                </div>
                إلا ما عندكش ورقة صالحة، هز من <strong>السوق</strong> حتى تلقى
                ورقة كتلعب. إلا خوى السوق، كدق الطابلة و كدير{" "}
                <strong>باس</strong>!
              </div>

              <div className="p-3 rounded-2xl bg-stone-900/90 border border-amber-500/30">
                <div className="font-black text-amber-200 mb-0.5">
                  3️⃣ دومينو! و مسدودة (Blocked)
                </div>
                أول واحد يخوي يدو (<strong>دومينو!</strong>) كيربح مجموع النقط
                اللي بقاو عند الخصوم. إلا تسدّات الطابلة (
                <strong>مسدودة</strong>)، اللي عندو أقل نقط كيربح نقط الآخرين.
                أول واحد يوصل <strong>{pub.settings.targetScore} نقطة</strong>{" "}
                كيربح الماتش!
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowRulesModal(false)}
              className="mt-4 w-full py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-black text-sm"
            >
              فهمت، يالاه نلعبو! 🎲
            </button>
          </div>
        </div>
      )}
    </div>
  );

  if (mounted && isImmersive && typeof document !== "undefined") {
    return createPortal(content, document.body);
  }

  return content;
}
