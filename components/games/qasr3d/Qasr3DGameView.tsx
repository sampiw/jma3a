"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  Compass,
  Crown,
  HelpCircle,
  LogOut,
  Maximize2,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { DevicePlayerInfo } from "@/lib/types";
import {
  GoalEdge,
  LegalMoveOption,
  QasrAction,
  QasrPrivateViewData,
  QasrPublicPlayer,
  QasrPublicViewData,
  WALL_GRID_SIZE,
  WallOrientation,
} from "@/games/qasr3d/types";
import {
  buildWallLookup,
  shortestDistanceFast,
  validateWallPlacement,
} from "@/games/qasr3d/rules";
import { qasrSound } from "./soundFx";
import {
  QasrBoardCanvas,
  QasrCameraPreset,
  QasrInteractMode,
  WallPreviewSelection,
} from "./QasrBoardCanvas";
import "./qasrHud.css";

export interface Qasr3DGameViewProps {
  publicData: any;
  privateData: any;
  isHost: boolean;
  onAction: (action: QasrAction, targetPlayerId?: string) => void | Promise<boolean>;
  players: any[];
  activePlayerId?: string;
  devicePlayers?: DevicePlayerInfo[];
  onSelectPlayer?: (playerId: string) => void;
  roomCode?: string;
  onRefresh?: () => void;
}

const CAMERA_PRESETS: readonly { id: QasrCameraPreset; label: string }[] = [
  { id: "tactical", label: "3D" },
  { id: "top", label: "علوي" },
  { id: "cinema", label: "سينما" },
];

function shortName(name: string, maxLen = 10): string {
  if (!name) return "لاعب";
  return name.length > maxLen ? `${name.slice(0, maxLen - 1)}…` : name;
}

/**
 * Projects a board delta (dr, dc) into screen-relative coordinates (sUp, sRight)
 * where UP always points toward the local player's glowing Goal Gate.
 */
function projectDeltaToScreen(
  dr: number,
  dc: number,
  goalEdge: GoalEdge
): { sUp: number; sRight: number } {
  switch (goalEdge) {
    case "TOP":
      return { sUp: -dr, sRight: dc };
    case "BOTTOM":
      return { sUp: dr, sRight: -dc };
    case "RIGHT":
      return { sUp: dc, sRight: dr };
    case "LEFT":
      return { sUp: -dc, sRight: -dr };
  }
}

/**
 * Converts a screen-relative micro-nudge (sUp, sRight) back into board (dr, dc)
 * so wall nudge arrows ALWAYS slide the 3D wall in the exact screen direction!
 */
function screenNudgeToBoardDelta(
  sUp: number,
  sRight: number,
  goalEdge: GoalEdge
): { dr: number; dc: number } {
  switch (goalEdge) {
    case "TOP":
      return { dr: -sUp, dc: sRight };
    case "BOTTOM":
      return { dr: sUp, dc: -sRight };
    case "RIGHT":
      return { dr: sRight, dc: sUp };
    case "LEFT":
      return { dr: -sRight, dc: -sUp };
  }
}

export function Qasr3DGameView({
  publicData,
  privateData,
  isHost,
  onAction,
  activePlayerId,
  devicePlayers,
  onSelectPlayer,
}: Qasr3DGameViewProps) {
  const pub = publicData as QasrPublicViewData | undefined;
  const priv = privateData as QasrPrivateViewData | undefined;

  const [mounted, setMounted] = useState(false);
  const [isImmersive, setIsImmersive] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<QasrCameraPreset>("tactical");
  const [showPath, setShowPath] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const [interactMode, setInteractMode] = useState<QasrInteractMode>("MOVE");
  const [wallCoord, setWallCoord] = useState<{ row: number; col: number } | null>(
    null
  );
  const [wallOrientation, setWallOrientation] = useState<WallOrientation>("H");

  const [actionBusy, setActionBusy] = useState(false);
  const [toast, setToast] = useState<{ seq: number; text: string } | null>(null);

  const lastEventSeqRef = useRef(0);
  const prevActiveIdRef = useRef<string | null>(null);
  const prevDangerRef = useRef(false);
  const victoryCelebratedRef = useRef<string | null>(null);
  const botInFlightRef = useRef(false);
  const dpadSwipeRef = useRef<{ x: number; y: number } | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  useEffect(() => {
    setMounted(true);
    setIsMuted(qasrSound.isMuted());
  }, []);

  const localPlayerId = priv?.myPlayerId || activePlayerId || "";
  const localPlayerIdRef = useRef(localPlayerId);
  localPlayerIdRef.current = localPlayerId;

  const isMyTurn = Boolean(
    pub &&
      pub.phase === "PLAYING" &&
      localPlayerId &&
      pub.activePlayerId === localPlayerId
  );

  const mePublic: QasrPublicPlayer | undefined = pub
    ? pub.players[localPlayerId]
    : undefined;
  const activePlayer: QasrPublicPlayer | undefined = pub
    ? pub.players[pub.activePlayerId]
    : undefined;

  const myGoalEdge: GoalEdge =
    mePublic?.goalEdge ?? priv?.myGoalEdge ?? "TOP";

  const legalMoves = useMemo<LegalMoveOption[]>(
    () => (isMyTurn ? priv?.legalMoves ?? [] : []),
    [isMyTurn, priv?.legalMoves]
  );

  const myWallsLeft = mePublic?.wallsRemaining ?? 0;

  // Reset to Move mode & clear preview whenever turn changes
  useEffect(() => {
    setInteractMode("MOVE");
    setWallCoord(null);
  }, [pub?.activePlayerId, pub?.turnNumber, pub?.phase]);

  const dispatch = useCallback(
    async (action: QasrAction) => {
      qasrSound.unlock();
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

  // Instant client-side Wall Validation for live emerald/crimson holographic preview
  const wallPreviewState = useMemo<{
    selection: WallPreviewSelection | null;
    errorMessage: string | null;
  }>(() => {
    if (!pub || !wallCoord || !isMyTurn || interactMode !== "WALL") {
      return { selection: null, errorMessage: null };
    }
    const playersMap: Record<
      string,
      { pos: { row: number; col: number }; goalEdge: GoalEdge; wallsRemaining: number }
    > = {};
    for (const pid of pub.turnOrder) {
      const p = pub.players[pid];
      if (!p) continue;
      playersMap[pid] = {
        pos: p.pos,
        goalEdge: p.goalEdge,
        wallsRemaining: p.wallsRemaining,
      };
    }

    const res = validateWallPlacement(
      {
        players: playersMap as any,
        turnOrder: pub.turnOrder,
        walls: pub.walls,
      },
      localPlayerId,
      wallCoord.row,
      wallCoord.col,
      wallOrientation
    );

    return {
      selection: {
        row: wallCoord.row,
        col: wallCoord.col,
        orientation: wallOrientation,
        valid: res.valid,
      },
      errorMessage: res.valid ? null : res.messageAr ?? "موقع غير صالح!",
    };
  }, [pub, wallCoord, isMyTurn, interactMode, localPlayerId, wallOrientation]);

  /**
   * Smart Quick-Snap helper: finds the strongest legal blocking wall right in front of
   * the leading opponent's BFS shortest path (maximizing opponent detour without blocking us!).
   */
  const snapNearLeadingOpponent = useCallback(() => {
    if (!pub) return;
    let leader: QasrPublicPlayer | null = null;
    for (const pid of pub.turnOrder) {
      if (pid === localPlayerId) continue;
      const opp = pub.players[pid];
      if (!opp) continue;
      if (!leader || opp.distanceToGoal < leader.distanceToGoal) {
        leader = opp;
      }
    }

    const playersMap: Record<string, any> = {};
    for (const pid of pub.turnOrder) {
      const p = pub.players[pid];
      if (p) {
        playersMap[pid] = {
          pos: p.pos,
          goalEdge: p.goalEdge,
          wallsRemaining: p.wallsRemaining,
        };
      }
    }

    const candidates: Array<{ row: number; col: number; orientation: WallOrientation }> = [];
    const seen = new Set<string>();
    const addCand = (r: number, c: number, ori: WallOrientation) => {
      if (r < 0 || r >= WALL_GRID_SIZE || c < 0 || c >= WALL_GRID_SIZE) return;
      const key = `${ori}:${r}:${c}`;
      if (seen.has(key)) return;
      seen.add(key);
      candidates.push({ row: r, col: c, orientation: ori });
    };

    // Inspect first 3 steps along the leading opponent's exact BFS shortest path!
    const oppPath = leader ? pub.shortestPaths?.[leader.id] ?? [] : [];
    for (let i = 0; i < Math.min(3, oppPath.length - 1); i++) {
      const a = oppPath[i];
      const b = oppPath[i + 1];
      if (a.row !== b.row) {
        const wr = Math.min(a.row, b.row);
        addCand(wr, a.col, "H");
        addCand(wr, a.col - 1, "H");
      } else {
        const wc = Math.min(a.col, b.col);
        addCand(a.row, wc, "V");
        addCand(a.row - 1, wc, "V");
      }
    }

    // Fallback perimeter around leader
    if (leader) {
      for (const ori of ["H", "V"] as WallOrientation[]) {
        for (const [dr, dc] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
          addCand(leader.pos.row + dr, leader.pos.col + dc, ori);
        }
      }
    }

    const lookup = buildWallLookup(pub.walls);
    const oppDistBefore = leader ? leader.distanceToGoal : 0;
    const myDistBefore = mePublic ? mePublic.distanceToGoal : 0;

    let best: { row: number; col: number; orientation: WallOrientation; score: number } | null =
      null;

    for (const cand of candidates) {
      const check = validateWallPlacement(
        { players: playersMap, turnOrder: pub.turnOrder, walls: pub.walls },
        localPlayerId,
        cand.row,
        cand.col,
        cand.orientation
      );
      if (!check.valid) continue;

      const idx = cand.row * WALL_GRID_SIZE + cand.col;
      const arr = cand.orientation === "H" ? lookup.h : lookup.v;
      arr[idx] = 1;
      const oppAfter = leader
        ? shortestDistanceFast(lookup, leader.pos, leader.goalEdge)
        : oppDistBefore;
      const myAfter = mePublic
        ? shortestDistanceFast(lookup, mePublic.pos, mePublic.goalEdge)
        : myDistBefore;
      arr[idx] = 0;

      const score = (oppAfter - oppDistBefore) * 3 - (myAfter - myDistBefore) * 2;
      if (!best || score > best.score) {
        best = { ...cand, score };
      }
    }

    qasrSound.unlock();
    qasrSound.playWallPreview();
    if (best) {
      setWallOrientation(best.orientation);
      setWallCoord({ row: best.row, col: best.col });
    } else {
      setWallOrientation("H");
      setWallCoord({ row: 3, col: 3 });
    }
  }, [pub, localPlayerId, mePublic]);

  // Sound FX + Toast + Danger Chime + Victory Confetti
  useEffect(() => {
    if (!pub?.lastEvent) return;
    const ev = pub.lastEvent;

    if (lastEventSeqRef.current === 0) {
      lastEventSeqRef.current = ev.seq;
      prevActiveIdRef.current = pub.activePlayerId;
      prevDangerRef.current = pub.inDangerZone;
      return;
    }
    if (ev.seq <= lastEventSeqRef.current) return;
    lastEventSeqRef.current = ev.seq;

    if (ev.textAr) {
      setToast({ seq: ev.seq, text: ev.textAr });
    }

    switch (ev.kind) {
      case "MOVE_PAWN":
        qasrSound.playPawnStep();
        break;
      case "JUMP_PAWN":
        qasrSound.playPawnJump();
        break;
      case "PLACE_WALL":
        qasrSound.playWallSlam();
        break;
      case "VICTORY": {
        const iWon = pub.winnerId === localPlayerId;
        qasrSound.playVictory(iWon);
        const key = `${pub.winnerId}_${ev.seq}`;
        if (victoryCelebratedRef.current !== key) {
          victoryCelebratedRef.current = key;
          try {
            confetti({
              particleCount: iWon ? 115 : 45,
              spread: 82,
              origin: { y: 0.62 },
              colors: ["#f59e0b", "#fde047", "#10b981", "#06b6d4", "#ef4444"],
            });
          } catch {}
        }
        break;
      }
      default:
        break;
    }

    if (pub.inDangerZone && !prevDangerRef.current && pub.phase === "PLAYING") {
      window.setTimeout(() => qasrSound.playDangerChime(), 260);
    }
    prevDangerRef.current = pub.inDangerZone;

    if (
      prevActiveIdRef.current &&
      prevActiveIdRef.current !== pub.activePlayerId &&
      pub.activePlayerId === localPlayerId &&
      pub.phase === "PLAYING"
    ) {
      window.setTimeout(() => qasrSound.playTurnStart(), 200);
    }
    prevActiveIdRef.current = pub.activePlayerId;
  }, [pub, localPlayerId]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => {
      setToast((cur) => (cur?.seq === toast.seq ? null : cur));
    }, 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Host / Solo Bot Ticker (strictly non-overlapping via botInFlightRef)
  const needsBotStep = useMemo(() => {
    if (!pub || pub.phase !== "PLAYING") return false;
    return Boolean(pub.players[pub.activePlayerId]?.isBot);
  }, [pub]);

  const humanCount = useMemo(() => {
    if (!pub) return 0;
    return pub.turnOrder.filter((pid) => !pub.players[pid]?.isBot).length;
  }, [pub]);

  const canTickBots = isHost || humanCount <= 1;

  useEffect(() => {
    if (!canTickBots || !needsBotStep) return;

    let cancelled = false;
    let timerId: number | null = null;

    const tick = async () => {
      if (cancelled) return;
      if (!botInFlightRef.current) {
        botInFlightRef.current = true;
        try {
          await onActionRef.current(
            { type: "BOT_STEP" },
            localPlayerIdRef.current || undefined
          );
        } catch {
          // Ignore transient error; next tick retries cleanly
        } finally {
          botInFlightRef.current = false;
        }
      }
      if (!cancelled) {
        timerId = window.setTimeout(tick, 440);
      }
    };

    timerId = window.setTimeout(tick, 380);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [canTickBots, needsBotStep]);

  // Screen-aligned D-pad (Up/Down/Left/Right) + Diagonal Jump Buttons
  const dpadMoves = useMemo(() => {
    let up: LegalMoveOption | null = null;
    let down: LegalMoveOption | null = null;
    let left: LegalMoveOption | null = null;
    let right: LegalMoveOption | null = null;
    const diagonals: Array<{ move: LegalMoveOption; label: string; emoji: string }> = [];

    for (const m of legalMoves) {
      const { sUp, sRight } = projectDeltaToScreen(m.dr, m.dc, myGoalEdge);
      if (sUp > 0 && sRight === 0) up = m;
      else if (sUp < 0 && sRight === 0) down = m;
      else if (sRight < 0 && sUp === 0) left = m;
      else if (sRight > 0 && sUp === 0) right = m;
      else {
        const emoji =
          sUp > 0 && sRight < 0
            ? "↖️"
            : sUp > 0 && sRight > 0
            ? "↗️"
            : sUp < 0 && sRight < 0
            ? "↙️"
            : "↘️";
        const label =
          sUp > 0 && sRight < 0
            ? "قفز يسار-أمام"
            : sUp > 0 && sRight > 0
            ? "قفز يمين-أمام"
            : sUp < 0 && sRight < 0
            ? "قفز يسار-خلف"
            : "قفز يمين-خلف";
        diagonals.push({ move: m, label, emoji });
      }
    }
    return { up, down, left, right, diagonals };
  }, [legalMoves, myGoalEdge]);

  const handleMovePawn = useCallback(
    (row: number, col: number) => {
      if (!isMyTurn || actionBusy) return;
      dispatch({ type: "MOVE_PAWN", row, col });
    },
    [isMyTurn, actionBusy, dispatch]
  );

  const handleSelectWallCell = useCallback((row: number, col: number) => {
    qasrSound.unlock();
    setWallCoord({ row, col });
    qasrSound.playWallPreview();
  }, []);

  const handleNudgeWall = useCallback(
    (sUp: number, sRight: number) => {
      qasrSound.unlock();
      qasrSound.playWallPreview();
      const { dr, dc } = screenNudgeToBoardDelta(sUp, sRight, myGoalEdge);
      setWallCoord((prev) => {
        const base = prev ?? { row: 3, col: 3 };
        return {
          row: Math.max(0, Math.min(WALL_GRID_SIZE - 1, base.row + dr)),
          col: Math.max(0, Math.min(WALL_GRID_SIZE - 1, base.col + dc)),
        };
      });
    },
    [myGoalEdge]
  );

  const handleToggleWallOrientation = useCallback(() => {
    qasrSound.unlock();
    qasrSound.playWallPreview();
    setWallOrientation((prev) => (prev === "H" ? "V" : "H"));
  }, []);

  const handleConfirmWall = useCallback(() => {
    if (!wallPreviewState.selection) return;
    if (!wallPreviewState.selection.valid) {
      qasrSound.playErrorBlock();
      return;
    }
    const { row, col, orientation } = wallPreviewState.selection;
    dispatch({ type: "PLACE_WALL", row, col, orientation });
  }, [wallPreviewState.selection, dispatch]);

  const handleCycleCamera = useCallback(() => {
    qasrSound.unlock();
    qasrSound.playWallPreview();
    setCameraPreset((prev) => {
      const idx = CAMERA_PRESETS.findIndex((p) => p.id === prev);
      return CAMERA_PRESETS[(idx + 1) % CAMERA_PRESETS.length].id;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = !isMuted;
    qasrSound.setMuted(next);
    setIsMuted(next);
    if (!next) {
      qasrSound.unlock();
      qasrSound.playWallPreview();
    }
  }, [isMuted]);

  const handleSwitchMode = useCallback(
    (mode: QasrInteractMode) => {
      qasrSound.unlock();
      qasrSound.playWallPreview();
      setInteractMode(mode);
      if (mode === "WALL" && !wallCoord) {
        snapNearLeadingOpponent();
      }
    },
    [wallCoord, snapNearLeadingOpponent]
  );

  // Swipe support on the D-pad strip for effortless 1-thumb mobile flicking!
  const handleDpadPointerDown = (e: React.PointerEvent) => {
    dpadSwipeRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleDpadPointerUp = (e: React.PointerEvent) => {
    const start = dpadSwipeRef.current;
    dpadSwipeRef.current = null;
    if (!start || !isMyTurn || actionBusy) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) < 28) return; // Regular button tap handled by onClick
    if (Math.abs(dy) > Math.abs(dx)) {
      const target = dy < 0 ? dpadMoves.up : dpadMoves.down;
      if (target) handleMovePawn(target.row, target.col);
    } else {
      const target = dx > 0 ? dpadMoves.right : dpadMoves.left;
      if (target) handleMovePawn(target.row, target.col);
    }
  };

  // Standings for Victory Podium (kept unconditionally above early return!)
  const standings = useMemo(() => {
    if (!pub) return [];
    return [...pub.turnOrder]
      .map((pid) => pub.players[pid])
      .filter(Boolean)
      .sort((a, b) => {
        if (a.id === pub.winnerId) return -1;
        if (b.id === pub.winnerId) return 1;
        return a.distanceToGoal - b.distanceToGoal;
      });
  }, [pub]);

  if (!pub) {
    return (
      <div className="flex items-center justify-center min-h-[380px] text-amber-200 font-bold">
        جاري تحضير قصر المتاهة 3D…
      </div>
    );
  }

  const currentCameraLabel =
    CAMERA_PRESETS.find((p) => p.id === cameraPreset)?.label ?? "3D";

  const dangerOpp = pub.dangerPlayerIds
    .filter((id) => id !== localPlayerId)
    .map((id) => pub.players[id])
    .find(Boolean);

  let coachText = "";
  let coachDanger = false;
  if (pub.phase === "FINISHED") {
    const winner = pub.winnerId ? pub.players[pub.winnerId] : null;
    coachText = winner
      ? `👑 ${winner.name} وصل للبوابة الذهبية وفاز بالمباراة!`
      : "انتهت المباراة!";
  } else if (isMyTurn) {
    if (dangerOpp) {
      coachDanger = true;
      coachText = `🚨 ${shortName(dangerOpp.name)} باقي ليه ${dangerOpp.distanceToGoal} فقط — تحرّك أو سدّ عليه!`;
    } else if (interactMode === "WALL") {
      coachText = "🧱 لمس أي مكان فالرقعة أو حرّك الجدار بالأسهم ثم ثبّتو";
    } else {
      coachText = `🎯 دورك! لمس خانة مضيئة أو استعمل الأسهم (باقي ${mePublic?.distanceToGoal ?? "?"})`;
    }
  } else {
    coachText = activePlayer?.isBot
      ? `🤖 ${shortName(activePlayer.name)} كيفكر في خطوتو…`
      : `⏳ دور ${shortName(activePlayer?.name ?? "المنافس")} الآن`;
  }

  const content = (
    <div
      dir="rtl"
      className={`qasr-root ${isImmersive ? "is-immersive" : ""}`}
    >
      {/* AAA 3D Moroccan Royal Palace Canvas */}
      <QasrBoardCanvas
        publicData={pub}
        localPlayerId={localPlayerId}
        myGoalEdge={myGoalEdge}
        isMyTurn={isMyTurn}
        interactMode={interactMode}
        legalMoves={legalMoves}
        wallPreview={wallPreviewState.selection}
        showPath={showPath}
        cameraPreset={cameraPreset}
        onMovePawn={handleMovePawn}
        onSelectWallCell={handleSelectWallCell}
      />

      {/* Pointer-pass-through Modern Mobile HUD */}
      <div className="qasr-hud-overlay">
        {/* ULTRA-COMPACT TOP FLOATING BAR (leaves 75%+ unobstructed 3D board!) */}
        <div className="qasr-top-zone">
          <div className="qasr-top-bar">
            <div className="qasr-players-grid">
              {pub.turnOrder.map((pid) => {
                const p = pub.players[pid];
                if (!p) return null;
                const isAct = pub.phase === "PLAYING" && pub.activePlayerId === pid;
                const isMe = pid === localPlayerId;
                const isDanger = pub.phase === "PLAYING" && p.distanceToGoal <= 2;

                return (
                  <div
                    key={pid}
                    className={`qasr-player-pill ${isAct ? "is-active" : ""} ${
                      isDanger ? "is-danger" : ""
                    }`}
                  >
                    <div className="qasr-player-row">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/75"
                        style={{
                          backgroundColor: p.colorHex,
                          boxShadow: `0 0 8px ${p.colorHex}`,
                        }}
                      />
                      <span className="qasr-player-name">
                        {shortName(p.name, pub.turnOrder.length > 2 ? 6 : 10)}
                        {isMe ? " ★" : ""}
                      </span>
                      {pub.winnerId === pid && (
                        <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      )}
                    </div>
                    <div className="qasr-player-badges">
                      <span
                        className={`qasr-dist-badge ${isDanger ? "is-danger" : ""}`}
                        title="الخطوات المتبقية للبوابة"
                      >
                        🚩 {p.distanceToGoal}
                      </span>
                      <span className="qasr-wall-badge" title="الجدران المتبقية">
                        🧱 {p.wallsRemaining}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="qasr-top-icons">
              <button
                type="button"
                onClick={handleToggleMute}
                className="qasr-icon-btn"
                title={isMuted ? "تشغيل الصوت" : "كتم الصوت"}
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-300" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowRules(true)}
                className="qasr-icon-btn"
                title="قواعد اللعب"
              >
                <HelpCircle className="w-3.5 h-3.5 text-amber-200" />
              </button>
              <button
                type="button"
                onClick={() => setIsImmersive((v) => !v)}
                className="qasr-icon-btn"
                title={isImmersive ? "تصغير الشاشة" : "ملء الشاشة"}
              >
                {isImmersive ? (
                  <LogOut className="w-3.5 h-3.5 text-slate-200" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 text-amber-300" />
                )}
              </button>
            </div>
          </div>

          <div className="qasr-coach-row">
            <div
              className={`qasr-coach-pill ${
                coachDanger ? "is-danger" : isMyTurn ? "is-my-turn" : ""
              }`}
            >
              <span>{coachText}</span>
            </div>
          </div>

          {toast && <div className="qasr-toast">{toast.text}</div>}
        </div>

        {/* SLEEK MODERN BOTTOM THUMB ACTION BAR */}
        <div className="qasr-bottom-zone">
          {devicePlayers && devicePlayers.length > 1 && onSelectPlayer && (
            <div className="flex items-center justify-center gap-1.5 qasr-interactive">
              {devicePlayers.map((dp) => {
                const isSel = dp.id === localPlayerId;
                const isTurn = pub.activePlayerId === dp.id;
                return (
                  <button
                    key={dp.id}
                    type="button"
                    onClick={() => onSelectPlayer(dp.id)}
                    className={`px-2.5 py-1 rounded-full text-xs font-black border transition ${
                      isSel
                        ? "bg-amber-500 text-slate-950 border-amber-200"
                        : isTurn
                        ? "bg-emerald-900/80 text-emerald-200 border-emerald-400"
                        : "bg-slate-900/80 text-slate-300 border-white/15"
                    }`}
                  >
                    {dp.nickname} {isTurn ? "●" : ""}
                  </button>
                );
              })}
            </div>
          )}

          {pub.phase === "PLAYING" && (
            <div className="qasr-dock-shell qasr-interactive">
              {/* Row 1: Big [Move | Wall (N)] Pill Toggle + [Path] & [Camera] Quick Thumb Pills */}
              <div className="qasr-bar-top">
                <div className="qasr-mode-pill-group">
                  <button
                    type="button"
                    disabled={!isMyTurn || actionBusy}
                    onClick={() => handleSwitchMode("MOVE")}
                    className={`qasr-mode-tab ${
                      interactMode === "MOVE" ? "is-active-move" : ""
                    }`}
                  >
                    <span>🚶</span>
                    <span>حركة</span>
                  </button>
                  <button
                    type="button"
                    disabled={!isMyTurn || actionBusy || myWallsLeft <= 0}
                    onClick={() => handleSwitchMode("WALL")}
                    className={`qasr-mode-tab ${
                      interactMode === "WALL" ? "is-active-wall" : ""
                    }`}
                  >
                    <span>🧱</span>
                    <span>جدار ({myWallsLeft})</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    qasrSound.unlock();
                    qasrSound.playWallPreview();
                    setShowPath((v) => !v);
                  }}
                  className={`qasr-thumb-tool-btn ${showPath ? "is-on" : ""}`}
                  title="إظهار أو إخفاء أقصر مسار"
                >
                  <Compass className="w-4 h-4" />
                  <span>المسار</span>
                </button>

                <button
                  type="button"
                  onClick={handleCycleCamera}
                  className="qasr-thumb-tool-btn"
                  title="تغيير زاوية الكاميرا"
                >
                  <Camera className="w-4 h-4 text-amber-300" />
                  <span>{currentCameraLabel}</span>
                </button>
              </div>

              {/* MOVE MODE: Compact Floating Thumb D-Pad + Swipe Support + Diagonal Jump Pills */}
              {interactMode === "MOVE" && (
                <div
                  className="qasr-dpad-area"
                  onPointerDown={handleDpadPointerDown}
                  onPointerUp={handleDpadPointerUp}
                >
                  <div className="qasr-dpad-row">
                    <button
                      type="button"
                      disabled={!isMyTurn || actionBusy || !dpadMoves.up}
                      onClick={() =>
                        dpadMoves.up &&
                        handleMovePawn(dpadMoves.up.row, dpadMoves.up.col)
                      }
                      className={`qasr-dir-btn ${
                        dpadMoves.up
                          ? dpadMoves.up.isJump
                            ? "is-jump"
                            : "is-legal"
                          : ""
                      }`}
                    >
                      <ArrowUp className="w-4 h-4" />
                      <span>{dpadMoves.up?.isJump ? "قفز أمام" : "أمام"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!isMyTurn || actionBusy || !dpadMoves.down}
                      onClick={() =>
                        dpadMoves.down &&
                        handleMovePawn(dpadMoves.down.row, dpadMoves.down.col)
                      }
                      className={`qasr-dir-btn ${
                        dpadMoves.down
                          ? dpadMoves.down.isJump
                            ? "is-jump"
                            : "is-legal"
                          : ""
                      }`}
                    >
                      <ArrowDown className="w-4 h-4" />
                      <span>{dpadMoves.down?.isJump ? "قفز خلف" : "خلف"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!isMyTurn || actionBusy || !dpadMoves.right}
                      onClick={() =>
                        dpadMoves.right &&
                        handleMovePawn(dpadMoves.right.row, dpadMoves.right.col)
                      }
                      className={`qasr-dir-btn ${
                        dpadMoves.right
                          ? dpadMoves.right.isJump
                            ? "is-jump"
                            : "is-legal"
                          : ""
                      }`}
                    >
                      <ArrowRight className="w-4 h-4" />
                      <span>{dpadMoves.right?.isJump ? "قفز يمين" : "يمين"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!isMyTurn || actionBusy || !dpadMoves.left}
                      onClick={() =>
                        dpadMoves.left &&
                        handleMovePawn(dpadMoves.left.row, dpadMoves.left.col)
                      }
                      className={`qasr-dir-btn ${
                        dpadMoves.left
                          ? dpadMoves.left.isJump
                            ? "is-jump"
                            : "is-legal"
                          : ""
                      }`}
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>{dpadMoves.left?.isJump ? "قفز يسار" : "يسار"}</span>
                    </button>
                  </div>

                  {dpadMoves.diagonals.length > 0 && (
                    <div className="qasr-jump-strip">
                      {dpadMoves.diagonals.map((d) => (
                        <button
                          key={`${d.move.row}_${d.move.col}`}
                          type="button"
                          disabled={!isMyTurn || actionBusy}
                          onClick={() => handleMovePawn(d.move.row, d.move.col)}
                          className="qasr-diag-btn"
                        >
                          <span>{d.emoji}</span>
                          <span>{d.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* WALL MODE: Quick-Snap Near Opponent + 4-Way Micro-Nudge + Rotate + Big Confirm! */}
              {interactMode === "WALL" && (
                <div className="qasr-wall-controls">
                  <div className="qasr-wall-header">
                    <div
                      className={`qasr-wall-status ${
                        wallPreviewState.selection
                          ? wallPreviewState.selection.valid
                            ? "is-valid"
                            : "is-invalid"
                          : ""
                      }`}
                    >
                      {!wallPreviewState.selection
                        ? "👆 لمس أي مكان فالرقعة"
                        : wallPreviewState.selection.valid
                        ? `✅ صالح (${wallOrientation === "H" ? "أفقي ━" : "عمودي ┃"})`
                        : `🚫 ${wallPreviewState.errorMessage}`}
                    </div>

                    <button
                      type="button"
                      disabled={!isMyTurn || actionBusy}
                      onClick={snapNearLeadingOpponent}
                      className="qasr-snap-opp-btn"
                      title="توجيه تلقائي لأقرب جدار يعطّل الخصم المتصدر"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>أقرب حائط للخصم</span>
                    </button>
                  </div>

                  {/* Screen-Aligned Micro-Nudge Arrows + H/V Rotate */}
                  <div className="qasr-wall-nudge-row">
                    <button
                      type="button"
                      disabled={!isMyTurn || actionBusy}
                      onClick={() => handleNudgeWall(1, 0)}
                      className="qasr-nudge-btn"
                      aria-label="تحريك الجدار للأمام"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!isMyTurn || actionBusy}
                      onClick={() => handleNudgeWall(-1, 0)}
                      className="qasr-nudge-btn"
                      aria-label="تحريك الجدار للخلف"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!isMyTurn || actionBusy}
                      onClick={() => handleNudgeWall(0, 1)}
                      className="qasr-nudge-btn"
                      aria-label="تحريك الجدار لليمين"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!isMyTurn || actionBusy}
                      onClick={() => handleNudgeWall(0, -1)}
                      className="qasr-nudge-btn"
                      aria-label="تحريك الجدار لليسار"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!isMyTurn || actionBusy}
                      onClick={handleToggleWallOrientation}
                      className="qasr-rotate-btn"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>دوّر</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={
                      !isMyTurn ||
                      actionBusy ||
                      !wallPreviewState.selection ||
                      !wallPreviewState.selection.valid
                    }
                    onClick={handleConfirmWall}
                    className="qasr-confirm-wall-btn"
                  >
                    <Check className="w-5 h-5" />
                    <span>ثبّت الحائط</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* CLEAN 3-LINE RULES MODAL */}
      {showRules && (
        <div
          className="qasr-modal-backdrop"
          onClick={() => setShowRules(false)}
        >
          <div
            className="qasr-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-black text-amber-300 flex items-center gap-2">
                <span>🏰</span>
                <span>قواعد قصر المتاهة في 3 ثواني</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-sm text-slate-200 leading-relaxed">
              <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/30">
                <strong className="text-emerald-300 block mb-0.5">
                  1️⃣ الهدف السهل:
                </strong>
                وصّل بيدقك الملكي إلى <strong>البوابة الذهبية المضيئة</strong> في
                الجهة المقابلة قبل خصمك!
              </div>

              <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/30">
                <strong className="text-amber-300 block mb-0.5">
                  2️⃣ في دورك عندك خيار واحد:
                </strong>
                إما <strong>🚶 حركة</strong> (لمس الخانة المضيئة أو الأسهم أو القفز فوق الخصم)،
                أو <strong>🧱 جدار</strong> باش تطوّل الطريق على خصمك!
              </div>

              <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/30">
                <strong className="text-rose-300 block mb-0.5">
                  3️⃣ القاعدة الذهبية للجدران:
                </strong>
                ممنوع تسد الطريق كلياً على أي لاعب — خاص ديما يبقى عند كل واحد
                ممر مفتوح نحو بوابتو!
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowRules(false)}
              className="mt-4 w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-sm shadow-lg"
            >
              فهمت! يالاه نلعبو ⚡
            </button>
          </div>
        </div>
      )}

      {/* VICTORY PODIUM MODAL */}
      {pub.phase === "FINISHED" && (
        <div className="qasr-modal-backdrop">
          <div className="qasr-modal-card text-center">
            <div className="w-14 h-14 mx-auto mb-2 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-600 flex items-center justify-center shadow-lg shadow-amber-500/40">
              <Crown className="w-8 h-8 text-slate-950" />
            </div>

            <h2 className="text-2xl font-black text-amber-300 mb-1">
              {pub.winnerId === localPlayerId
                ? "مبروك! أنت سلطان المتاهة 👑"
                : `${pub.players[pub.winnerId ?? ""]?.name ?? "البطل"} فاز بالمباراة!`}
            </h2>
            <p className="text-xs text-slate-300 mb-4">
              انتهى السباق بعد {pub.turnNumber} دور و {pub.walls.length} حائط تكتيكي
            </p>

            <div className="space-y-2 mb-5 text-right">
              {standings.map((p, idx) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl border ${
                    idx === 0
                      ? "bg-amber-500/20 border-amber-400/70"
                      : "bg-slate-900/70 border-white/10"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-base font-black">
                      {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : "4️⃣"}
                    </span>
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: p.colorHex }}
                    />
                    <span className="font-bold text-sm text-white truncate">
                      {p.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-300 shrink-0">
                    <span>🚶 {p.movesMade}</span>
                    <span>🧱 {p.wallsPlaced}</span>
                    <span className="text-amber-300">
                      {idx === 0 ? "وصل ✓" : `باقي ${p.distanceToGoal}`}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={actionBusy}
              onClick={() => dispatch({ type: "REMATCH" })}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-base flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/30 active:scale-95 transition"
            >
              <RotateCcw className="w-5 h-5" />
              <span>ماتش جديد ⚡</span>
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
