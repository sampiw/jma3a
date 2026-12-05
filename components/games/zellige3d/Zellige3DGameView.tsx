"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";
import {
  Camera,
  Check,
  Crown,
  Eye,
  HelpCircle,
  Layers,
  Minimize2,
  Maximize2,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { DevicePlayerInfo } from "@/lib/types";
import {
  FLOOR_PENALTIES,
  ZELLIGE_COLOR_META,
  ZELLIGE_COLORS,
  ZelligeAction,
  ZelligeColor,
  ZelligePlayerState,
  ZelligePrivateViewData,
  ZelligePublicViewData,
} from "@/games/zellige3d/types";
import { zelligeSound } from "./soundFx";
import {
  SelectedDraftSource,
  ZelligeBoardCanvas,
  ZelligeCameraPreset,
} from "./ZelligeBoardCanvas";
import "./zelligeHud.css";

export interface Zellige3DGameViewProps {
  publicData: unknown;
  privateData: unknown;
  isHost: boolean;
  onAction: (action: ZelligeAction, targetPlayerId?: string) => void | Promise<boolean>;
  players: unknown[];
  activePlayerId?: string;
  devicePlayers?: DevicePlayerInfo[];
  onSelectPlayer?: (playerId: string) => void;
  roomCode?: string;
  onRefresh?: () => void;
}

const CAMERA_PRESETS: Array<{ id: ZelligeCameraPreset; label: string }> = [
  { id: "workshop", label: "الورشة 3D" },
  { id: "overhead", label: "من الفوق" },
  { id: "my_board", label: "لوحتي" },
  { id: "cinematic", label: "سينما" },
];

function shortName(name: string, maxLen = 11): string {
  if (!name) return "معلم";
  return name.length > maxLen ? `${name.slice(0, maxLen - 1)}…` : name;
}

export function Zellige3DGameView({
  publicData,
  privateData,
  isHost,
  onAction,
  activePlayerId,
  devicePlayers,
  onSelectPlayer,
}: Zellige3DGameViewProps) {
  const pub = publicData as ZelligePublicViewData | undefined;
  const priv = privateData as ZelligePrivateViewData | undefined;

  const [mounted, setMounted] = useState(false);
  const [isImmersive, setIsImmersive] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<ZelligeCameraPreset>("workshop");
  const [isMuted, setIsMuted] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [selectedDraft, setSelectedDraft] = useState<SelectedDraftSource | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [eventToast, setEventToast] = useState<{ seq: number; text: string } | null>(null);
  const [comboBanner, setComboBanner] = useState<{ seq: number; title: string; sub: string } | null>(
    null
  );

  const lastEventSeqRef = useRef(0);
  const lastDraftSeqRef = useRef(0);
  const lastRoundSeqRef = useRef(0);
  const prevActiveRef = useRef<string | null>(null);
  const botInFlightRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const localPlayerId = useMemo(() => {
    if (priv?.myPlayerId && pub?.players[priv.myPlayerId]) return priv.myPlayerId;
    if (activePlayerId && pub?.players[activePlayerId]) return activePlayerId;
    return pub?.turnOrder[0] ?? "";
  }, [priv?.myPlayerId, activePlayerId, pub?.players, pub?.turnOrder]);

  const myPlayer: ZelligePlayerState | undefined = pub?.players[localPlayerId];
  const activePlayer: ZelligePlayerState | undefined = pub
    ? pub.players[pub.activePlayerId]
    : undefined;

  const isMyTurn = Boolean(
    pub &&
      pub.phase !== "FINISHED" &&
      pub.activePlayerId === localPlayerId &&
      !myPlayer?.isBot
  );

  // Clear draft selection whenever turn, phase, or round changes
  useEffect(() => {
    setSelectedDraft(null);
  }, [pub?.activePlayerId, pub?.phase, pub?.round, pub?.turnNumber]);

  // Safe action dispatcher
  const dispatch = useCallback(
    async (action: ZelligeAction) => {
      zelligeSound.unlock();
      if (actionBusy) return;
      setActionBusy(true);
      try {
        await onAction(action, localPlayerId || undefined);
      } finally {
        setActionBusy(false);
      }
    },
    [actionBusy, onAction, localPlayerId]
  );

  // Compute selected tile count & legal rows
  const selectedTileCount = useMemo(() => {
    if (!selectedDraft || !pub) return 0;
    const pool =
      selectedDraft.source === "center"
        ? pub.centerPool
        : pub.factories.find((f) => f.id === selectedDraft.factoryId)?.tiles ?? [];
    return pool.filter((c) => c === selectedDraft.color).length;
  }, [selectedDraft, pub]);

  const legalRowsForSelected = useMemo(() => {
    if (!selectedDraft || !priv?.legalRowsByColor) return [];
    return priv.legalRowsByColor[selectedDraft.color] ?? [-1];
  }, [selectedDraft, priv?.legalRowsByColor]);

  // Center pool grouped color counts for quick mobile 1-tap access
  const centerColorGroups = useMemo(() => {
    if (!pub) return [];
    return ZELLIGE_COLORS.map((color) => ({
      color,
      count: pub.centerPool.filter((c) => c === color).length,
    })).filter((g) => g.count > 0);
  }, [pub]);

  // Audio, Toast, Combo Banner & Victory Confetti triggers
  useEffect(() => {
    if (!pub) return;

    // Draft sound
    if (pub.lastDraft && pub.lastDraft.seq > lastDraftSeqRef.current) {
      if (lastDraftSeqRef.current > 0) {
        zelligeSound.playTileDraft(
          pub.lastDraft.takenCount,
          pub.lastDraft.tookFirstPlayer
        );
        if (pub.lastDraft.overflowCount > 0) {
          window.setTimeout(
            () => zelligeSound.playFloorShatter(pub.lastDraft!.overflowCount),
            340
          );
        }
      }
      lastDraftSeqRef.current = pub.lastDraft.seq;
    }

    // Round scoring combo banner
    if (
      pub.lastRoundResolution &&
      pub.lastRoundResolution.seq > lastRoundSeqRef.current
    ) {
      if (lastRoundSeqRef.current > 0 && pub.lastRoundResolution.placements.length > 0) {
        const mySteps = pub.lastRoundResolution.placements.filter(
          (s) => s.playerId === localPlayerId
        );
        const myGained = mySteps.reduce((sum, s) => sum + s.points, 0);
        const topStep = pub.lastRoundResolution.placements.reduce((best, cur) =>
          cur.points > best.points ? cur : best
        );
        const topName = pub.players[topStep.playerId]?.nickname ?? "المعلم";
        setComboBanner({
          seq: pub.lastRoundResolution.seq,
          title:
            myGained > 0
              ? `✨ ترصيع الجدار: +${myGained} نقطة ليك!`
              : `✨ نهاية الجولة ${pub.lastRoundResolution.roundNumber}`,
          sub:
            topStep.points >= 3
              ? `🔥 أقوى سلسلة: +${topStep.points} نقط لـ ${shortName(topName)}`
              : `تم ترصيع ${pub.lastRoundResolution.placements.length} بلاطات ملكية`,
        });
      }
      lastRoundSeqRef.current = pub.lastRoundResolution.seq;
    }

    // Event toast + turn-start cue + victory confetti
    if (pub.lastEvent && pub.lastEvent.seq > lastEventSeqRef.current) {
      const wasInit = lastEventSeqRef.current === 0;
      lastEventSeqRef.current = pub.lastEvent.seq;
      if (!wasInit) {
        setEventToast({ seq: pub.lastEvent.seq, text: pub.lastEvent.textAr });
        if (pub.lastEvent.kind === "GAME_END") {
          zelligeSound.playVictoryFanfare();
          try {
            confetti({
              particleCount: 110,
              spread: 85,
              origin: { y: 0.58 },
              colors: ["#f59e0b", "#fde047", "#1d4ed8", "#10b981", "#dc2626"],
            });
          } catch {}
        }
      }
    }

    if (
      prevActiveRef.current &&
      prevActiveRef.current !== pub.activePlayerId &&
      pub.activePlayerId === localPlayerId &&
      pub.phase !== "FINISHED"
    ) {
      window.setTimeout(() => zelligeSound.playTurnStart(), 200);
    }
    prevActiveRef.current = pub.activePlayerId;
  }, [pub, localPlayerId]);

  useEffect(() => {
    if (!eventToast) return;
    const t = window.setTimeout(() => {
      setEventToast((cur) => (cur?.seq === eventToast.seq ? null : cur));
    }, 3600);
    return () => window.clearTimeout(t);
  }, [eventToast]);

  useEffect(() => {
    if (!comboBanner) return;
    const t = window.setTimeout(() => {
      setComboBanner((cur) => (cur?.seq === comboBanner.seq ? null : cur));
    }, 3200);
    return () => window.clearTimeout(t);
  }, [comboBanner]);

  // Host / Solo AI Bot Ticker
  const needsBotStep = Boolean(
    pub &&
      pub.phase !== "FINISHED" &&
      pub.players[pub.activePlayerId]?.isBot
  );

  useEffect(() => {
    if (!isHost || !needsBotStep) return;
    const delay = pub?.phase === "WALL_PLACE" ? 650 : 880;
    const timer = window.setTimeout(async () => {
      if (botInFlightRef.current) return;
      botInFlightRef.current = true;
      try {
        await onAction({ type: "BOT_STEP" }, localPlayerId || undefined);
      } finally {
        botInFlightRef.current = false;
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isHost, needsBotStep, pub?.turnNumber, pub?.phase, pub?.round, pub?.activePlayerId, onAction, localPlayerId]);

  // Interaction callbacks wired to BOTH 3D Canvas and HUD Buttons
  const handleSelectSourceColor = useCallback(
    (source: "factory" | "center", factoryId: number | null, color: ZelligeColor) => {
      if (!isMyTurn || pub?.phase !== "DRAFTING") return;
      setSelectedDraft((prev) => {
        if (
          prev &&
          prev.source === source &&
          prev.factoryId === factoryId &&
          prev.color === color
        ) {
          return null;
        }
        return { source, factoryId, color };
      });
    },
    [isMyTurn, pub?.phase]
  );

  const handleSelectTargetRow = useCallback(
    (targetRow: number) => {
      if (!selectedDraft || !isMyTurn || pub?.phase !== "DRAFTING") return;
      if (!legalRowsForSelected.includes(targetRow)) return;
      const draftToCommit = selectedDraft;
      setSelectedDraft(null);
      dispatch({
        type: "DRAFT_TILES",
        source: draftToCommit.source,
        factoryId: draftToCommit.factoryId ?? undefined,
        color: draftToCommit.color,
        targetRow,
      });
    },
    [selectedDraft, isMyTurn, pub?.phase, legalRowsForSelected, dispatch]
  );

  const handleSelectWallCell = useCallback(
    (row: number, col: number) => {
      if (!isMyTurn || pub?.phase !== "WALL_PLACE") return;
      if (
        !pub.pendingWallChoice ||
        pub.pendingWallChoice.row !== row ||
        !pub.pendingWallChoice.legalCols.includes(col)
      ) {
        return;
      }
      dispatch({ type: "CHOOSE_WALL_COLUMN", row, col });
    },
    [isMyTurn, pub?.phase, pub?.pendingWallChoice, dispatch]
  );

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    zelligeSound.setMuted(next);
  };

  if (!pub) {
    return (
      <div className="w-full h-[70vh] flex items-center justify-center text-amber-200 font-bold">
        جاري تحضير ورشة الزليج الملكي 3D...
      </div>
    );
  }

  const rankedPlayers = [...pub.turnOrder]
    .map((pid) => pub.players[pid])
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);

  const content = (
    <div
      className={`zellige-root ${
        isImmersive
          ? "fixed inset-0 z-50 w-screen h-[100dvh]"
          : "relative w-full h-[78vh] rounded-3xl overflow-hidden border border-amber-400/30"
      } bg-[#130c18] text-white overflow-hidden`}
    >
      {/* Full-Bleed Interactive 3D Three.js Riad Studio Canvas */}
      <ZelligeBoardCanvas
        publicData={pub}
        localPlayerId={localPlayerId}
        isMyTurn={isMyTurn}
        selectedDraft={selectedDraft}
        legalRowsForSelected={legalRowsForSelected}
        cameraPreset={cameraPreset}
        onSelectSourceColor={handleSelectSourceColor}
        onSelectTargetRow={handleSelectTargetRow}
        onSelectWallCell={handleSelectWallCell}
      />

      {/* TOP HUD BAR: Players Scoreboard Strip + Round/Bag Info + Controls */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-20 p-2.5 sm:p-3.5 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          {/* Player Score Pills */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2 max-w-[74%]">
            {pub.turnOrder.map((pid) => {
              const p = pub.players[pid];
              if (!p) return null;
              const isActive = pid === pub.activePlayerId && pub.phase !== "FINISHED";
              const isMe = pid === localPlayerId;
              const isNextFirst = pid === pub.nextRoundFirstPlayerId;
              return (
                <div
                  key={pid}
                  className={`zellige-glass rounded-2xl px-2.5 py-1.5 flex items-center gap-2 transition-all ${
                    isActive ? "zellige-pill-active scale-[1.03]" : "opacity-85"
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white/30"
                    style={{ backgroundColor: p.colorHex }}
                  />
                  <div className="leading-tight">
                    <div className="flex items-center gap-1 text-[11px] sm:text-xs font-black">
                      <span>{shortName(p.nickname, 10)}</span>
                      {isMe && (
                        <span className="text-[9px] px-1 py-0.2 rounded bg-amber-400/20 text-amber-200 border border-amber-300/30">
                          أنت
                        </span>
                      )}
                      {isNextFirst && <span title="أول لاعب فالجولة الجاية">🥇</span>}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-amber-200/90 font-bold">
                      <span>{p.score} ن</span>
                      <span className="opacity-50">•</span>
                      <span title="بلاط الجدار">🧱 {p.stats.tilesPlaced}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Utility Controls */}
          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            <div className="zellige-glass hidden sm:flex items-center gap-2 rounded-2xl px-3 py-1.5 text-xs font-black text-amber-100">
              <span>الجولة {pub.round}</span>
              <span className="opacity-40">|</span>
              <span title="البلاط المتبقي فالكيس">🎒 {pub.bagCount}</span>
              <span className="opacity-40">|</span>
              <span className="text-amber-300">
                {pub.mode === "MASTER" ? "معلم حر" : "كلاسيك"}
              </span>
            </div>

            <button
              onClick={() => setShowRules(true)}
              className="zellige-glass w-9 h-9 rounded-xl flex items-center justify-center text-amber-200 hover:text-white active:scale-95 transition"
              title="قواعد الزليج الملكي"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              onClick={toggleMute}
              className="zellige-glass w-9 h-9 rounded-xl flex items-center justify-center text-amber-200 hover:text-white active:scale-95 transition"
              title={isMuted ? "تشغيل الصوت" : "كتم الصوت"}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setIsImmersive((v) => !v)}
              className="zellige-glass w-9 h-9 rounded-xl flex items-center justify-center text-amber-200 hover:text-white active:scale-95 transition"
              title={isImmersive ? "تصغير" : "ملء الشاشة"}
            >
              {isImmersive ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Camera Preset Strip + Pass-the-Phone Switcher */}
        <div className="flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-1 zellige-glass rounded-xl p-1">
            <Camera className="w-3.5 h-3.5 text-amber-300 mx-1 hidden sm:block" />
            {CAMERA_PRESETS.map((cp) => (
              <button
                key={cp.id}
                onClick={() => {
                  zelligeSound.playHoverChime();
                  setCameraPreset(cp.id);
                }}
                className={`px-2 py-1 rounded-lg text-[10px] sm:text-[11px] font-black transition ${
                  cameraPreset === cp.id
                    ? "bg-amber-500 text-slate-950 shadow"
                    : "text-amber-100/75 hover:text-white"
                }`}
              >
                {cp.label}
              </button>
            ))}
          </div>

          {devicePlayers && devicePlayers.length > 1 && onSelectPlayer && (
            <div className="pointer-events-auto flex items-center gap-1 zellige-glass rounded-xl p-1">
              <Eye className="w-3.5 h-3.5 text-cyan-300 mx-1" />
              {devicePlayers.map((dp) => (
                <button
                  key={dp.id}
                  onClick={() => onSelectPlayer(dp.id)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-black transition ${
                    dp.id === localPlayerId
                      ? "bg-cyan-400 text-slate-950"
                      : "text-slate-200 hover:bg-white/10"
                  }`}
                >
                  {shortName(dp.nickname, 8)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* FLOATING COMBO BANNER & EVENT TOAST */}
      {comboBanner && (
        <div
          key={comboBanner.seq}
          className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-30 zellige-pop"
        >
          <div className="zellige-glass px-5 py-2.5 rounded-2xl border-amber-300/70 text-center shadow-2xl">
            <div className="text-sm sm:text-base font-black text-amber-300 flex items-center justify-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              <span>{comboBanner.title}</span>
            </div>
            <div className="text-[11px] font-bold text-amber-100/90 mt-0.5">
              {comboBanner.sub}
            </div>
          </div>
        </div>
      )}

      {eventToast && !comboBanner && (
        <div
          key={eventToast.seq}
          className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-20 zellige-pop max-w-[90vw]"
        >
          <div className="zellige-glass px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-bold text-amber-100 text-center truncate">
            {eventToast.text}
          </div>
        </div>
      )}

      {/* BOTTOM TACTILE COMMAND DOCK */}
      {pub.phase !== "FINISHED" && (
        <div className="pointer-events-none absolute bottom-0 inset-x-0 z-20 p-2.5 sm:p-4 flex justify-center">
          <div className="pointer-events-auto zellige-glass rounded-3xl px-3.5 py-3 w-full max-w-2xl">
            {/* Case A: MASTER mode WALL_PLACE Column Selector */}
            {pub.phase === "WALL_PLACE" && pub.pendingWallChoice ? (
              pub.pendingWallChoice.playerId === localPlayerId ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs font-black text-amber-200">
                    <span>
                      🎨 اختار عمود الجدار لبلاط{" "}
                      {ZELLIGE_COLOR_META[pub.pendingWallChoice.color].nameAr} (الصف{" "}
                      {pub.pendingWallChoice.row + 1})
                    </span>
                    <span className="text-[10px] text-amber-300/80">
                      أو اضغط مباشرة على الجدار 3D
                    </span>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    {pub.pendingWallChoice.legalCols.map((col) => (
                      <button
                        key={col}
                        disabled={actionBusy}
                        onClick={() =>
                          handleSelectWallCell(pub.pendingWallChoice!.row, col)
                        }
                        className="flex-1 py-2.5 rounded-2xl bg-gradient-to-b from-amber-400 to-amber-600 text-slate-950 font-black text-xs shadow-lg hover:brightness-110 active:scale-95 transition"
                      >
                        عمود {col + 1}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-center text-xs sm:text-sm font-black text-amber-200 py-1">
                  🎨 {pub.players[pub.pendingWallChoice.playerId]?.nickname} كيختار موقع البلاط على الجدار...
                </div>
              )
            ) : !isMyTurn ? (
              /* Case B: Waiting on Opponent or Bot */
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-3.5 h-3.5 rounded-full animate-pulse"
                    style={{ backgroundColor: activePlayer?.colorHex ?? "#f59e0b" }}
                  />
                  <span className="text-xs sm:text-sm font-black text-amber-100">
                    دور {activePlayer?.nickname ?? "المعلم"}{" "}
                    {activePlayer?.isBot ? "🤖 كيحسب أفضل حركة..." : "كيختار البلاط..."}
                  </span>
                </div>
                <div className="text-[10px] sm:text-xs font-bold text-amber-300/80">
                  اسحب بالكاميرا باش تراقب لوحات الخصوم
                </div>
              </div>
            ) : selectedDraft && myPlayer ? (
              /* Case C: My Turn & Source+Color Selected -> Pick Pattern Row or Floor! */
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="zellige-tile-chip w-6 h-6 rounded-lg inline-flex items-center justify-center text-xs font-black text-white border border-amber-200/70"
                      style={{
                        backgroundColor: ZELLIGE_COLOR_META[selectedDraft.color].hex,
                      }}
                    >
                      {selectedTileCount}
                    </span>
                    <div className="leading-tight">
                      <div className="text-xs sm:text-sm font-black text-amber-100">
                        سحب {selectedTileCount}×{" "}
                        {ZELLIGE_COLOR_META[selectedDraft.color].nameAr}
                        {selectedDraft.source === "center" &&
                          pub.centerHasFirstPlayerToken && (
                            <span className="mr-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-300/40">
                              + 🥇 أول لاعب (-1)
                            </span>
                          )}
                      </div>
                      <div className="text-[10px] text-amber-200/75 font-bold">
                        اختار الصف المناسب على لوحتك 3D أو من الأزرار تحت 👇
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedDraft(null)}
                    className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-200 active:scale-95 transition"
                    title="إلغاء الاختيار"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* 1-Tap Pattern Rows (1..5) + Floor Button */}
                <div className="grid grid-cols-6 gap-1.5">
                  {[0, 1, 2, 3, 4].map((r) => {
                    const legal = legalRowsForSelected.includes(r);
                    const line = myPlayer.patternLines[r];
                    const free = line.capacity - line.count;
                    const placed = Math.min(free, selectedTileCount);
                    const overflow = Math.max(0, selectedTileCount - free);
                    const completes = legal && line.count + placed === line.capacity;

                    return (
                      <button
                        key={r}
                        disabled={!legal || actionBusy}
                        onClick={() => handleSelectTargetRow(r)}
                        className={`rounded-2xl py-2 px-1 flex flex-col items-center justify-center border transition-all ${
                          legal
                            ? completes
                              ? "bg-gradient-to-b from-emerald-500/90 to-emerald-700/95 border-emerald-200 text-white shadow-lg hover:brightness-110 active:scale-95"
                              : "bg-gradient-to-b from-amber-500/85 to-amber-700/90 border-amber-200/80 text-white hover:brightness-110 active:scale-95"
                            : "bg-slate-900/55 border-white/10 text-slate-500 cursor-not-allowed opacity-55"
                        }`}
                      >
                        <span className="text-[11px] font-black">صف {r + 1}</span>
                        <span className="text-[9px] font-bold opacity-90">
                          {line.count}/{line.capacity}
                        </span>
                        {legal && (
                          <span className="text-[9px] font-black mt-0.5">
                            {overflow > 0
                              ? `فائض ${overflow}!`
                              : completes
                              ? "✓ يكتمل"
                              : `+${placed}`}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {/* Floor Line Dump Button */}
                  <button
                    disabled={actionBusy}
                    onClick={() => handleSelectTargetRow(-1)}
                    className="rounded-2xl py-2 px-1 flex flex-col items-center justify-center border bg-rose-950/80 border-rose-400/55 text-rose-200 hover:bg-rose-900/80 active:scale-95 transition-all"
                  >
                    <span className="text-[11px] font-black">الأرضية</span>
                    <span className="text-[9px] font-bold">
                      {myPlayer.floorLine.length}/7
                    </span>
                    <span className="text-[9px] font-black text-rose-300 mt-0.5">
                      عقوبة
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              /* Case D: My Turn, Waiting to Pick a Source Tile */
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-amber-400/20 border border-amber-300/50 flex items-center justify-center text-amber-300 shrink-0">
                    <Layers className="w-4 h-4" />
                  </span>
                  <div className="leading-tight">
                    <div className="text-xs sm:text-sm font-black text-amber-200">
                      دورك يا {shortName(myPlayer?.nickname ?? "معلم", 12)}!
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-amber-100/80 font-bold">
                      اضغط على أي بلاط في الصحون النحاسية أو النافورة الوسطى باش تسحب كل لونه
                    </div>
                  </div>
                </div>

                {/* Quick Center Pool Tap Chips (handy when center pool gets crowded!) */}
                {centerColorGroups.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-black text-cyan-300">
                      النافورة:
                    </span>
                    {centerColorGroups.map((g) => (
                      <button
                        key={g.color}
                        onClick={() => {
                          zelligeSound.unlock();
                          zelligeSound.playTileSelect();
                          handleSelectSourceColor("center", null, g.color);
                        }}
                        className="zellige-tile-chip px-2 py-1 rounded-xl text-[11px] font-black text-white border border-white/30 hover:scale-105 active:scale-95 transition flex items-center gap-1"
                        style={{ backgroundColor: ZELLIGE_COLOR_META[g.color].hex }}
                      >
                        <span>{g.count}×</span>
                        <span className="hidden sm:inline">
                          {ZELLIGE_COLOR_META[g.color].nameAr}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VICTORY PODIUM MODAL */}
      {pub.phase === "FINISHED" && (
        <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="zellige-glass zellige-pop w-full max-w-lg rounded-3xl p-5 sm:p-6 border-amber-300/70 shadow-2xl">
            <div className="text-center mb-4">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-300 to-amber-600 text-slate-950 shadow-xl mb-2">
                <Crown className="w-8 h-8" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-amber-200">
                تتويج معلم الزليج الملكي 👑
              </h2>
              <p className="text-xs sm:text-sm text-amber-100/80 font-bold mt-1">
                {pub.winnerId
                  ? `${pub.players[pub.winnerId]?.nickname} أبدع أجمل فسيفساء في ${pub.round} جولات!`
                  : "انتهت الورشة!"}
              </p>
            </div>

            <div className="space-y-2 mb-5">
              {rankedPlayers.map((p, idx) => (
                <div
                  key={p.id}
                  className={`rounded-2xl p-3 border flex items-center justify-between gap-2 ${
                    idx === 0
                      ? "bg-amber-500/20 border-amber-300/80"
                      : "bg-white/5 border-white/10"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-lg font-black w-6 text-center">
                      {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : "4"}
                    </span>
                    <div>
                      <div className="text-sm font-black text-white flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: p.colorHex }}
                        />
                        <span>{p.nickname}</span>
                      </div>
                      <div className="text-[10px] text-amber-200/80 font-bold flex flex-wrap gap-2 mt-0.5">
                        <span>صفوف: +{p.endGameBonus.rows}</span>
                        <span>أعمدة: +{p.endGameBonus.cols}</span>
                        <span>ألوان كاملة: +{p.endGameBonus.colors}</span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-black text-amber-300">{p.score}</div>
                    <div className="text-[9px] font-bold text-amber-100/70">نقطة</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {isHost && (
                <button
                  disabled={actionBusy}
                  onClick={() => dispatch({ type: "REMATCH" })}
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 text-slate-950 font-black text-sm shadow-lg hover:brightness-110 active:scale-95 transition flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>جولة جديدة فورية 💎</span>
                </button>
              )}
              <button
                onClick={() => setIsImmersive(false)}
                className="px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-amber-100 font-bold text-xs transition"
              >
                رجوع للغرفة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RULES MODAL */}
      {showRules && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowRules(false)}
        >
          <div
            className="zellige-glass zellige-pop w-full max-w-md rounded-3xl p-5 border-amber-300/60"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-black text-amber-300">
                💎 كيفاش تلعب الزليج الملكي 3D
              </h3>
              <button
                onClick={() => setShowRules(false)}
                className="p-1.5 rounded-xl bg-white/10 text-amber-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-amber-50/90 leading-relaxed font-medium">
              <p>
                <strong className="text-amber-300">1. سحب البلاط (الذكاء والحساب):</strong>{" "}
                في دورك، اختار <strong>لون واحد</strong> من أي صحن نحاسي وخذ{" "}
                <strong>كاع البلاطات</strong> ديال داك اللون — والباقي كيطيح للنافورة الوسطى!
                أو اسحب لون من النافورة الوسطى (أول واحد كيسحب منها كياخذ وسام البداية 🥇 للجولة الجاية).
              </p>
              <p>
                <strong className="text-amber-300">2. صفوف التحضير (1 إلى 5):</strong>{" "}
                حط البلاطات فصف واحد من نفس اللون. أي بلاط زائد كيطيح{" "}
                <strong>للأرضية</strong> وكيخصم نقط ({FLOOR_PENALTIES.join("، ")}).
              </p>
              <p>
                <strong className="text-amber-300">3. ترصيع الجدار والتنقيط:</strong>{" "}
                ملي كيسالي البلاط، كل صف عامر كيطرّز بلاطة وحدة فالجدار 5×5! كتاخذ نقط على
                قد <strong>السلسلة الأفقية + العمودية</strong> الملاصقة للبلاطة (حتى +10 نقط فضربة وحدة!).
              </p>
              <p>
                <strong className="text-amber-300">4. النهاية والبونص:</strong>{" "}
                أول ما يكمل شي لاعب <strong>صف أفقي كامل (5 بلاطات)</strong> كتسالي اللعبة:
                <br />• <strong>+2 نقط</strong> لكل صف أفقي كامل
                <br />• <strong>+7 نقط</strong> لكل عمود عمودي كامل
                <br />• <strong>+10 نقط</strong> لكل لون كامل (5 بلاطات من نفس اللون)
              </p>
            </div>

            <button
              onClick={() => setShowRules(false)}
              className="mt-4 w-full py-2.5 rounded-2xl bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>فهمت، يالله نبدعو!</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  if (isImmersive && mounted) {
    return createPortal(content, document.body);
  }
  return content;
}
