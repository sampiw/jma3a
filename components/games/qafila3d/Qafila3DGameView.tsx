"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";
import {
  Check,
  Compass,
  Crown,
  Dices,
  Focus,
  Hammer,
  HelpCircle,
  LogOut,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  ScrollText,
  Swords,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { DevicePlayerInfo } from "@/lib/types";
import {
  BUILD_COSTS,
  DEV_CARD_META,
  QafilaAction,
  QafilaDevCardInstance,
  QafilaPrivateViewData,
  QafilaPublicPlayer,
  QafilaPublicViewData,
  QafilaResource,
  RESOURCE_META,
  RESOURCES,
} from "@/games/qafila3d/types";
import { qafilaSound } from "./soundFx";
import {
  QafilaBoardCanvas,
  type QafilaBoardInteractMode,
  type QafilaCameraCommand,
  type QafilaCameraPreset,
} from "./QafilaBoardCanvas";
import "./qafilaHud.css";

export interface Qafila3DGameViewProps {
  publicData: any;
  privateData: any;
  isHost: boolean;
  onAction: (action: QafilaAction, targetPlayerId?: string) => void | Promise<boolean>;
  players: any[];
  activePlayerId?: string;
  devicePlayers?: DevicePlayerInfo[];
  onSelectPlayer?: (playerId: string) => void;
  roomCode?: string;
  onRefresh?: () => void;
}

type ManualBuildMode = "NONE" | "BUILD_ROAD" | "BUILD_VILLAGE" | "BUILD_KASBAH";
type ActiveDrawer = null | "BUILD" | "TRADE" | "DEV";
type TradeTab = "BANK" | "PLAYER";

const EMPTY_BUNDLE: Record<QafilaResource, number> = {
  clay: 0,
  wood: 0,
  wool: 0,
  wheat: 0,
  ore: 0,
};

function renderResourceBadges(bundle: Partial<Record<QafilaResource, number>>) {
  const entries = RESOURCES.filter((r) => (bundle[r] ?? 0) > 0);
  if (entries.length === 0) return <span className="text-slate-400 text-[11px]">—</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {entries.map((r) => (
        <span
          key={r}
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-black text-white border border-white/20"
          style={{ backgroundColor: `${RESOURCE_META[r].color}dd` }}
        >
          <span>{RESOURCE_META[r].emoji}</span>
          <span>{bundle[r]}</span>
        </span>
      ))}
    </span>
  );
}

function shortName(name: string, maxLen = 10): string {
  if (!name) return "قائد";
  return name.length > maxLen ? `${name.slice(0, maxLen - 1)}…` : name;
}

const DIE_UNICODE: Record<number, string> = {
  1: "⚀",
  2: "⚁",
  3: "⚂",
  4: "⚃",
  5: "⚄",
  6: "⚅",
};

interface RollBannerState {
  seq: number;
  rollerName: string;
  rollerColor: string;
  dice: [number, number];
  sum: number;
  blockedByBandit: boolean;
  gainsByPlayer: Array<{
    playerId: string;
    name: string;
    colorHex: string;
    isMe: boolean;
    bundle: Partial<Record<QafilaResource, number>>;
  }>;
}

export function Qafila3DGameView({
  publicData,
  privateData,
  isHost,
  onAction,
  activePlayerId,
  devicePlayers,
  onSelectPlayer,
}: Qafila3DGameViewProps) {
  const pub = publicData as QafilaPublicViewData | undefined;
  const priv = privateData as QafilaPrivateViewData | undefined;

  const [mounted, setMounted] = useState(false);
  const [isImmersive, setIsImmersive] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<QafilaCameraPreset>("overview");
  const [cameraCommand, setCameraCommand] = useState<QafilaCameraCommand | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);

  const [manualBuildMode, setManualBuildMode] = useState<ManualBuildMode>("NONE");
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>(null);
  const [tradeTab, setTradeTab] = useState<TradeTab>("BANK");

  // Bank/Harbor trade state
  const [bankGive, setBankGive] = useState<QafilaResource>("clay");
  const [bankWant, setBankWant] = useState<QafilaResource>("wood");

  // Live Player/Bot trade offer state
  const [offerGive, setOfferGive] = useState<Record<QafilaResource, number>>({ ...EMPTY_BUNDLE });
  const [offerWant, setOfferWant] = useState<Record<QafilaResource, number>>({ ...EMPTY_BUNDLE });
  const [offerTargetId, setOfferTargetId] = useState<string | null>(null);

  // Dev card inline pickers (Year of Plenty / Monopoly)
  const [yopCardId, setYopCardId] = useState<string | null>(null);
  const [yopPick1, setYopPick1] = useState<QafilaResource>("wheat");
  const [yopPick2, setYopPick2] = useState<QafilaResource>("ore");
  const [monoCardId, setMonoCardId] = useState<string | null>(null);
  const [monoPick, setMonoPick] = useState<QafilaResource>("wheat");

  // Discard picker state
  const [discardCounts, setDiscardCounts] = useState<Record<QafilaResource, number>>({
    ...EMPTY_BUNDLE,
  });

  // Action busy guard + Toast + Roll Harvest Breakdown + Harvest pop animations
  const [actionBusy, setActionBusy] = useState(false);
  const [eventToast, setEventToast] = useState<{ seq: number; text: string } | null>(null);
  const [rollBanner, setRollBanner] = useState<RollBannerState | null>(null);
  const [harvestFlash, setHarvestFlash] = useState<Partial<Record<QafilaResource, boolean>>>({});

  const lastEventSeqRef = useRef<number>(0);
  const lastEventKindRef = useRef<string>("");
  const prevActivePlayerRef = useRef<string | null>(null);
  const prevResourcesRef = useRef<Record<QafilaResource, number> | null>(null);
  const botInFlightRef = useRef(false);
  const victoryCelebratedRef = useRef<string | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  useEffect(() => {
    setMounted(true);
    setIsMuted(qafilaSound.isMuted());
  }, []);

  const localPlayerId = priv?.myPlayerId || activePlayerId || "";
  const localPlayerIdRef = useRef(localPlayerId);
  localPlayerIdRef.current = localPlayerId;
  const isMyTurn = Boolean(pub && localPlayerId && pub.activePlayerId === localPlayerId);
  const activePlayer: QafilaPublicPlayer | undefined = pub
    ? pub.players[pub.activePlayerId]
    : undefined;
  const mePublic: QafilaPublicPlayer | undefined = pub ? pub.players[localPlayerId] : undefined;

  const myResources = useMemo<Record<QafilaResource, number>>(
    () => priv?.resources ?? EMPTY_BUNDLE,
    [priv?.resources]
  );
  const myTradeRatios = useMemo<Record<QafilaResource, number>>(
    () =>
      priv?.tradeRatios ?? {
        clay: 4,
        wood: 4,
        wool: 4,
        wheat: 4,
        ore: 4,
      },
    [priv?.tradeRatios]
  );
  const myDevCards = useMemo<QafilaDevCardInstance[]>(
    () => priv?.devCards ?? [],
    [priv?.devCards]
  );
  const playableDevSet = useMemo(
    () => new Set(priv?.playableDevCardIds ?? []),
    [priv?.playableDevCardIds]
  );
  const playableKnightCard = useMemo(
    () => myDevCards.find((c) => c.type === "KNIGHT" && playableDevSet.has(c.id)),
    [myDevCards, playableDevSet]
  );

  // Safe action dispatcher
  const dispatch = useCallback(
    async (action: QafilaAction) => {
      qafilaSound.unlock();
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

  // Reset manual build mode & pickers when turn/phase changes
  useEffect(() => {
    setManualBuildMode("NONE");
    if (!isMyTurn || pub?.phase !== "MAIN") {
      setActiveDrawer((prev) => (prev === "DEV" ? prev : null));
      setYopCardId(null);
      setMonoCardId(null);
    }
  }, [isMyTurn, pub?.phase, pub?.activePlayerId]);

  // Reset discard picker when entering DISCARD phase
  useEffect(() => {
    if (pub?.phase === "DISCARD" && (priv?.mustDiscardCount ?? 0) > 0) {
      setDiscardCounts({ ...EMPTY_BUNDLE });
    }
  }, [pub?.phase, priv?.mustDiscardCount]);

  // Keep Bank Trade defaults sensible when opening Trade drawer
  useEffect(() => {
    if (activeDrawer === "TRADE" && tradeTab === "BANK") {
      const affordable = RESOURCES.find((r) => myResources[r] >= myTradeRatios[r]);
      if (affordable && myResources[bankGive] < myTradeRatios[bankGive]) {
        setBankGive(affordable);
        if (bankWant === affordable) {
          setBankWant(RESOURCES.find((r) => r !== affordable) || "wood");
        }
      }
    }
  }, [activeDrawer, tradeTab, myResources, myTradeRatios, bankGive, bankWant]);

  // Sound + Toast + Victory Confetti triggers on lastEvent.seq
  useEffect(() => {
    if (!pub?.lastEvent) return;
    const ev = pub.lastEvent;
    if (lastEventSeqRef.current === 0) {
      lastEventSeqRef.current = ev.seq;
      prevActivePlayerRef.current = pub.activePlayerId;
      return;
    }
    if (ev.seq <= lastEventSeqRef.current) return;
    lastEventSeqRef.current = ev.seq;
    lastEventKindRef.current = ev.kind;

    const isRollEv =
      ev.kind === "ROLL_HARVEST" ||
      ev.kind === "ROLL_SEVEN_DISCARD" ||
      ev.kind === "ROLL_SEVEN_BANDIT";

    // Build rich mobile-first Roll & Harvest Breakdown Banner on every dice roll
    if (isRollEv && pub.lastDice) {
      const [d1, d2] = pub.lastDice;
      const sum = d1 + d2;
      const roller = ev.actorId ? pub.players[ev.actorId] : pub.players[pub.activePlayerId];
      const byPlayer = new Map<string, Partial<Record<QafilaResource, number>>>();
      for (const h of pub.lastHarvestEvents) {
        const cur = byPlayer.get(h.playerId) ?? {};
        cur[h.resource] = (cur[h.resource] ?? 0) + h.amount;
        byPlayer.set(h.playerId, cur);
      }

      const gainsByPlayer = pub.turnOrder
        .filter((pid) => byPlayer.has(pid))
        .map((pid) => {
          const p = pub.players[pid];
          return {
            playerId: pid,
            name: p?.name ?? "قائد",
            colorHex: p?.colorHex ?? "#ef4444",
            isMe: pid === localPlayerId,
            bundle: byPlayer.get(pid)!,
          };
        });

      const banditHex = pub.hexes[pub.banditHexId];
      const blockedByBandit = sum !== 7 && Boolean(banditHex && banditHex.numberToken === sum);

      setRollBanner({
        seq: ev.seq,
        rollerName: roller?.name ?? "القائد",
        rollerColor: roller?.colorHex ?? "#fbbf24",
        dice: [d1, d2],
        sum,
        blockedByBandit,
        gainsByPlayer,
      });
      // Suppress redundant text toast for rolls since Roll Banner displays everything cleanly
      setEventToast(null);
    } else if (ev.textAr) {
      setEventToast({ seq: ev.seq, text: ev.textAr });
    }

    // Trigger tactile Moroccan Web Audio SFX
    switch (ev.kind) {
      case "SETUP_VILLAGE":
      case "BUILD_VILLAGE":
        qafilaSound.playBuildVillage();
        break;
      case "SETUP_ROAD":
      case "SETUP_COMPLETE":
      case "BUILD_ROAD":
        qafilaSound.playBuildRoad();
        break;
      case "BUILD_KASBAH":
        qafilaSound.playBuildKasbah();
        break;
      case "ROLL_HARVEST": {
        qafilaSound.playDiceRoll();
        const myGain = pub.lastHarvestEvents
          .filter((h) => h.playerId === localPlayerId)
          .reduce((sum, h) => sum + h.amount, 0);
        const totalGain = pub.lastHarvestEvents.reduce((sum, h) => sum + h.amount, 0);
        if (totalGain > 0) {
          window.setTimeout(() => {
            qafilaSound.playHarvest(Math.min(4, Math.max(1, myGain || totalGain)));
          }, 420);
        }
        break;
      }
      case "ROLL_SEVEN_DISCARD":
      case "ROLL_SEVEN_BANDIT":
        qafilaSound.playDiceRoll();
        window.setTimeout(() => qafilaSound.playBanditHorn(), 360);
        break;
      case "MOVE_BANDIT":
        qafilaSound.playBanditHorn();
        break;
      case "STEAL":
        qafilaSound.playSteal();
        break;
      case "OFFER_TRADE":
        qafilaSound.playTradeOffer();
        break;
      case "TRADE_ACCEPTED":
      case "BANK_TRADE":
        qafilaSound.playTradeAccepted();
        break;
      case "BUY_DEV_CARD":
      case "PLAY_KNIGHT":
      case "PLAY_ROAD_BUILDING":
      case "PLAY_YEAR_OF_PLENTY":
      case "PLAY_MONOPOLY":
        qafilaSound.playDevCard();
        break;
      case "LONGEST_ROAD":
      case "LARGEST_ARMY":
        qafilaSound.playAwardClaimed();
        break;
      case "VICTORY": {
        const iWon = pub.winnerId === localPlayerId;
        qafilaSound.playVictory(iWon);
        if (victoryCelebratedRef.current !== `${pub.winnerId}_${ev.seq}`) {
          victoryCelebratedRef.current = `${pub.winnerId}_${ev.seq}`;
          try {
            confetti({
              particleCount: iWon ? 110 : 45,
              spread: 80,
              origin: { y: 0.62 },
              colors: ["#ef4444", "#2563eb", "#a855f7", "#f8fafc", "#fbbf24"],
            });
          } catch {}
        }
        break;
      }
      case "DISCARD":
      case "DISCARD_DONE":
        qafilaSound.playTileTap();
        break;
      default:
        break;
    }

    // Play turn-start cue when turn shifts to local human player
    if (
      pub.activePlayerId &&
      prevActivePlayerRef.current &&
      prevActivePlayerRef.current !== pub.activePlayerId &&
      pub.activePlayerId === localPlayerId &&
      pub.phase !== "FINISHED"
    ) {
      window.setTimeout(() => qafilaSound.playTurnStart(), 220);
    }
    prevActivePlayerRef.current = pub.activePlayerId;
  }, [pub?.lastEvent, pub?.activePlayerId, pub?.lastHarvestEvents, pub?.lastDice, pub?.banditHexId, pub?.hexes, pub?.players, pub?.turnOrder, pub?.winnerId, pub?.phase, localPlayerId]);

  // Auto-hide toast after 3.4s
  useEffect(() => {
    if (!eventToast) return;
    const t = window.setTimeout(() => {
      setEventToast((cur) => (cur?.seq === eventToast.seq ? null : cur));
    }, 3400);
    return () => window.clearTimeout(t);
  }, [eventToast]);

  // Auto-hide Roll & Harvest Breakdown banner after 4.6s
  useEffect(() => {
    if (!rollBanner) return;
    const t = window.setTimeout(() => {
      setRollBanner((cur) => (cur?.seq === rollBanner.seq ? null : cur));
    }, 4600);
    return () => window.clearTimeout(t);
  }, [rollBanner]);

  // Pop-glow animation on local resource pills when harvest increases count
  useEffect(() => {
    if (!priv?.resources) return;
    const prev = prevResourcesRef.current;
    if (prev) {
      const gained: Partial<Record<QafilaResource, boolean>> = {};
      let any = false;
      for (const r of RESOURCES) {
        if ((priv.resources[r] ?? 0) > (prev[r] ?? 0)) {
          gained[r] = true;
          any = true;
        }
      }
      if (any) {
        setHarvestFlash(gained);
        const timer = window.setTimeout(() => setHarvestFlash({}), 920);
        prevResourcesRef.current = { ...priv.resources };
        return () => window.clearTimeout(timer);
      }
    }
    prevResourcesRef.current = { ...priv.resources };
  }, [priv?.resources]);

  // Host / Solo AI Bot Ticker (~750ms, strictly non-overlapping via inFlightRef)
  const needsBotStep = useMemo(() => {
    if (!pub || pub.phase === "FINISHED") return false;
    const botsPendingDiscard =
      pub.phase === "DISCARD" &&
      pub.pendingDiscardPlayerIds.some((pid) => pub.players[pid]?.isBot);
    if (botsPendingDiscard) return true;

    const offer = pub.activeTradeOffer;
    if (offer) {
      const botsPendingTrade = pub.turnOrder.some(
        (pid) =>
          pid !== offer.fromPlayerId &&
          (offer.toPlayerId === null || offer.toPlayerId === pid) &&
          !offer.declinedBy.includes(pid) &&
          pub.players[pid]?.isBot
      );
      if (botsPendingTrade) return true;
    }

    if (pub.phase !== "DISCARD" && pub.players[pub.activePlayerId]?.isBot) {
      return true;
    }
    return false;
  }, [pub]);

  const humanCount = useMemo(() => {
    if (!pub) return 0;
    return pub.turnOrder.filter((pid) => !pub.players[pid]?.isBot).length;
  }, [pub]);

  const canTickBots = isHost || humanCount <= 1;

  // Host / Solo AI Bot Ticker with smart readable pacing (pauses ~2.1s after dice rolls!)
  useEffect(() => {
    if (!canTickBots || !needsBotStep) return;

    let cancelled = false;
    let timerId: number | null = null;

    const getBotDelayMs = (): number => {
      const k = lastEventKindRef.current;
      if (
        k === "ROLL_HARVEST" ||
        k === "ROLL_SEVEN_DISCARD" ||
        k === "ROLL_SEVEN_BANDIT"
      ) {
        return 2150;
      }
      if (k === "SETUP_VILLAGE" || k === "SETUP_ROAD") {
        return 620;
      }
      return 850;
    };

    const runLoop = async () => {
      if (cancelled) return;
      if (!botInFlightRef.current) {
        botInFlightRef.current = true;
        try {
          await onActionRef.current(
            { type: "BOT_STEP" },
            localPlayerIdRef.current || undefined
          );
        } catch {
          // Ignore transient network errors; next tick retries cleanly
        } finally {
          botInFlightRef.current = false;
        }
      }
      if (!cancelled) {
        timerId = window.setTimeout(runLoop, getBotDelayMs());
      }
    };

    timerId = window.setTimeout(runLoop, getBotDelayMs());
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [canTickBots, needsBotStep, pub?.lastEvent?.seq]);

  // Effective 3D board interactMode & legal targets
  const interactMode: QafilaBoardInteractMode = useMemo(() => {
    if (!pub || !isMyTurn) return "NONE";
    if (pub.phase === "SETUP_VILLAGE") return "SETUP_VILLAGE";
    if (pub.phase === "SETUP_ROAD") return "SETUP_ROAD";
    if (pub.phase === "MOVE_BANDIT") return "MOVE_BANDIT";
    if (pub.phase === "ROAD_BUILDING_FREE") return "BUILD_ROAD";
    if (pub.phase === "MAIN") return manualBuildMode;
    return "NONE";
  }, [pub, isMyTurn, manualBuildMode]);

  const legalVertexIds = useMemo(() => {
    if (!priv) return [];
    if (interactMode === "SETUP_VILLAGE") return priv.legalSetupVillages;
    if (interactMode === "BUILD_VILLAGE") return priv.legalVillages;
    if (interactMode === "BUILD_KASBAH") return priv.legalKasbahs;
    return [];
  }, [priv, interactMode]);

  const legalEdgeIds = useMemo(() => {
    if (!priv) return [];
    if (interactMode === "SETUP_ROAD") return priv.legalSetupRoads;
    if (interactMode === "BUILD_ROAD") return priv.legalRoads;
    return [];
  }, [priv, interactMode]);

  const legalHexIds = useMemo(() => {
    if (!priv) return [];
    if (interactMode === "MOVE_BANDIT") return priv.legalBanditHexes;
    return [];
  }, [priv, interactMode]);

  // 3D Canvas selection callbacks
  const handleSelectVertex = useCallback(
    (vertexId: number) => {
      qafilaSound.unlock();
      qafilaSound.playTileTap();
      if (interactMode === "SETUP_VILLAGE") {
        dispatch({ type: "PLACE_SETUP_VILLAGE", vertexId });
      } else if (interactMode === "BUILD_VILLAGE") {
        setManualBuildMode("NONE");
        dispatch({ type: "BUILD_VILLAGE", vertexId });
      } else if (interactMode === "BUILD_KASBAH") {
        setManualBuildMode("NONE");
        dispatch({ type: "BUILD_KASBAH", vertexId });
      }
    },
    [interactMode, dispatch]
  );

  const handleSelectEdge = useCallback(
    (edgeId: number) => {
      qafilaSound.unlock();
      qafilaSound.playTileTap();
      if (interactMode === "SETUP_ROAD") {
        dispatch({ type: "PLACE_SETUP_ROAD", edgeId });
      } else if (interactMode === "BUILD_ROAD") {
        if (pub?.phase === "MAIN") setManualBuildMode("NONE");
        dispatch({ type: "BUILD_ROAD", edgeId });
      }
    },
    [interactMode, pub?.phase, dispatch]
  );

  const handleSelectHex = useCallback(
    (hexId: number) => {
      qafilaSound.unlock();
      qafilaSound.playTileTap();
      if (interactMode === "MOVE_BANDIT") {
        dispatch({ type: "MOVE_BANDIT", hexId });
      }
    },
    [interactMode, dispatch]
  );

  const toggleMute = () => {
    qafilaSound.unlock();
    const next = !isMuted;
    qafilaSound.setMuted(next);
    setIsMuted(next);
    if (!next) qafilaSound.playTileTap();
  };

  const toggleCamera = () => {
    qafilaSound.unlock();
    qafilaSound.playTileTap();
    setCameraPreset((prev) =>
      prev === "overview" ? "top" : prev === "top" ? "3d" : "overview"
    );
  };

  const triggerCameraCommand = (kind: QafilaCameraCommand["kind"]) => {
    qafilaSound.unlock();
    qafilaSound.playTileTap();
    setCameraCommand((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind }));
  };

  // Context guidance text (crisp Moroccan Darija)
  const guidanceText = useMemo(() => {
    if (!pub) return "جاري تحميل جزيرة الأطلس...";
    if (pub.phase === "FINISHED") {
      const winner = pub.winnerId ? pub.players[pub.winnerId] : null;
      return winner ? `👑 ${winner.name} سلطان القافلة!` : "انتهت المباراة!";
    }
    if (pub.phase === "DISCARD") {
      if ((priv?.mustDiscardCount ?? 0) > 0) {
        return `🏴‍☠️ تخلى عن ${priv!.mustDiscardCount} موارد!`;
      }
      return "⏳ قادة القافلة يتخلون عن نصف مواردهم...";
    }
    if (isMyTurn) {
      if (pub.phase === "SETUP_VILLAGE") {
        const isSecond = pub.setupStepIndex >= pub.turnOrder.length;
        return isSecond
          ? "دورك! أسّس دوارك الثاني (+موارد البداية) 🏘️"
          : "دورك! اختار بلاصة للدوار الأول 🏘️";
      }
      if (pub.phase === "SETUP_ROAD") return "دورك! اختار طريق القافلة 🛣️";
      if (pub.phase === "ROLL") return "دورك! ارمي النرد 🎲";
      if (pub.phase === "MOVE_BANDIT") return "حرّك قاطع الطريق لأرض جديدة 🏜️";
      if (pub.phase === "STEAL") return "اختار منافس تسرق منو مورد 🥷";
      if (pub.phase === "ROAD_BUILDING_FREE")
        return `شق الطريق المجاني (متبقي ${pub.freeRoadsRemaining}) 🛤️`;
      if (manualBuildMode === "BUILD_ROAD") return "اضغط على طريق مضيء لبناء الطريق 🛤️";
      if (manualBuildMode === "BUILD_VILLAGE") return "اضغط على نقطة مضيئة لبناء الدوار 🏘️";
      if (manualBuildMode === "BUILD_KASBAH") return "اضغط على دوارك لتطويره إلى قصبة 🏰";
      return "دورك! ابني، تاجر، أو أنهي الدور ✨";
    }
    return `دور ${activePlayer?.name ?? "القائد"}...`;
  }, [pub, priv?.mustDiscardCount, isMyTurn, activePlayer?.name, manualBuildMode]);

  // Incoming trade offer evaluation
  const activeOffer = pub?.activeTradeOffer ?? null;
  const incomingOffer =
    activeOffer &&
    localPlayerId &&
    activeOffer.fromPlayerId !== localPlayerId &&
    (activeOffer.toPlayerId === null || activeOffer.toPlayerId === localPlayerId) &&
    !activeOffer.declinedBy.includes(localPlayerId)
      ? activeOffer
      : null;
  const myOpenOffer =
    activeOffer && localPlayerId && activeOffer.fromPlayerId === localPlayerId ? activeOffer : null;

  const canAcceptIncomingOffer = useMemo(() => {
    if (!incomingOffer) return false;
    return RESOURCES.every((r) => (myResources[r] ?? 0) >= (incomingOffer.want[r] ?? 0));
  }, [incomingOffer, myResources]);

  // Victory Podium VP breakdown
  const podiumRows = useMemo(() => {
    if (!pub || pub.phase !== "FINISHED") return [];
    return pub.turnOrder
      .map((pid) => {
        const p = pub.players[pid];
        let villages = 0;
        let kasbahs = 0;
        for (const v of pub.vertices) {
          if (v.building?.ownerId === pid) {
            if (v.building.kind === "KASBAH") kasbahs += 1;
            else villages += 1;
          }
        }
        const longestRoadVp = p.hasLongestRoad ? 2 : 0;
        const largestArmyVp = p.hasLargestArmy ? 2 : 0;
        const visibleVp = villages + kasbahs * 2 + longestRoadVp + largestArmyVp;
        const secretVp = Math.max(0, p.publicVp - visibleVp);
        return {
          player: p,
          villages,
          kasbahs,
          longestRoadVp,
          largestArmyVp,
          secretVp,
          totalVp: p.publicVp,
        };
      })
      .sort((a, b) => {
        if (b.totalVp !== a.totalVp) return b.totalVp - a.totalVp;
        return b.player.resourceCount - a.player.resourceCount;
      });
  }, [pub]);

  if (!pub) {
    return (
      <div className="w-full min-h-[420px] rounded-3xl bg-slate-950/90 border border-amber-400/30 flex flex-col items-center justify-center p-8 text-center">
        <div className="w-12 h-12 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm font-bold text-amber-200">جاري تجهيز جزيرة قافلة الأطلس 3D...</p>
      </div>
    );
  }

  // Build availability checks
  const canPlaceRoadNow =
    isMyTurn &&
    pub.phase === "MAIN" &&
    Boolean(priv?.canAffordRoad) &&
    (priv?.legalRoads.length ?? 0) > 0;
  const canPlaceVillageNow =
    isMyTurn &&
    pub.phase === "MAIN" &&
    Boolean(priv?.canAffordVillage) &&
    (priv?.legalVillages.length ?? 0) > 0;
  const canPlaceKasbahNow =
    isMyTurn &&
    pub.phase === "MAIN" &&
    Boolean(priv?.canAffordKasbah) &&
    (priv?.legalKasbahs.length ?? 0) > 0;
  const canBuyDevNow = Boolean(priv?.canBuyDevCard);

  // Discard modal helper values
  const mustDiscard = pub.phase === "DISCARD" && (priv?.mustDiscardCount ?? 0) > 0;
  const discardSelectedTotal = RESOURCES.reduce((sum, r) => sum + (discardCounts[r] ?? 0), 0);

  const handleAutoPickDiscard = () => {
    if (!priv) return;
    qafilaSound.playTileTap();
    const next: Record<QafilaResource, number> = { ...EMPTY_BUNDLE };
    let remaining = priv.mustDiscardCount;
    const sorted = [...RESOURCES].sort((a, b) => myResources[b] - myResources[a]);
    while (remaining > 0) {
      let pickedAny = false;
      for (const r of sorted) {
        if (remaining <= 0) break;
        if (next[r] < myResources[r]) {
          next[r] += 1;
          remaining -= 1;
          pickedAny = true;
        }
      }
      if (!pickedAny) break;
    }
    setDiscardCounts(next);
  };

  // Live trade offer totals
  const offerGiveTotal = RESOURCES.reduce((sum, r) => sum + offerGive[r], 0);
  const offerWantTotal = RESOURCES.reduce((sum, r) => sum + offerWant[r], 0);
  const canSendPlayerOffer = offerGiveTotal > 0 && offerWantTotal > 0 && isMyTurn && pub.phase === "MAIN";

  const handleSendPlayerOffer = async () => {
    if (!canSendPlayerOffer) return;
    const give: Partial<Record<QafilaResource, number>> = {};
    const want: Partial<Record<QafilaResource, number>> = {};
    for (const r of RESOURCES) {
      if (offerGive[r] > 0) give[r] = offerGive[r];
      if (offerWant[r] > 0) want[r] = offerWant[r];
    }
    setOfferGive({ ...EMPTY_BUNDLE });
    setOfferWant({ ...EMPTY_BUNDLE });
    setActiveDrawer(null);
    await dispatch({
      type: "OFFER_TRADE",
      give,
      want,
      toPlayerId: offerTargetId,
    });
  };

  const bankRatio = myTradeRatios[bankGive] ?? 4;
  const canBankTrade =
    isMyTurn &&
    pub.phase === "MAIN" &&
    bankGive !== bankWant &&
    (myResources[bankGive] ?? 0) >= bankRatio;

  const mySecretBonusVp = Math.max(0, (priv?.secretVp ?? 0) - (priv?.publicVp ?? 0));

  const gameScreen = (
    <div
      dir="rtl"
      className={`qafila-root ${isImmersive ? "is-immersive" : "rounded-3xl border border-amber-400/40 h-[72vh] min-h-[540px]"}`}
      onPointerDown={() => qafilaSound.unlock()}
    >
      {/* 3D Interactive Hex Island Canvas */}
      <div className="qafila-canvas-layer">
        <QafilaBoardCanvas
          publicData={pub}
          interactMode={interactMode}
          legalVertexIds={legalVertexIds}
          legalEdgeIds={legalEdgeIds}
          legalHexIds={legalHexIds}
          cameraPreset={cameraPreset}
          cameraCommand={cameraCommand}
          onSelectVertex={handleSelectVertex}
          onSelectEdge={handleSelectEdge}
          onSelectHex={handleSelectHex}
        />
      </div>

      {/* Strategic Mobile-First HUD Overlay */}
      <div className="qafila-hud-overlay">
        {/* ================================================================= */}
        {/* TOP ZONE: Empire Ribbon + Context/Utility Strip + Toast + Trade   */}
        {/* ================================================================= */}
        <div className="qafila-top-zone">
          {/* 1. Compact Empire Ribbon (2-4 players in 1 crisp non-overlapping row) */}
          <div className="qafila-empire-ribbon">
            {pub.turnOrder.map((pid) => {
              const p = pub.players[pid];
              if (!p) return null;
              const isActive = pub.activePlayerId === pid;
              const isMe = pid === localPlayerId;
              const shownVp = isMe && priv ? priv.secretVp : p.publicVp;
              const recentGain = rollBanner?.gainsByPlayer.find((g) => g.playerId === pid);

              return (
                <div
                  key={pid}
                  className={`qafila-player-pill ${isActive ? "is-active" : ""} ${isMe ? "is-me" : ""}`}
                  style={{
                    borderTopColor: p.colorHex,
                    borderTopWidth: "3.5px",
                  }}
                >
                  <div className="qafila-player-head">
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border-2 border-slate-950/90 shadow-[0_0_0_1px_rgba(255,255,255,0.65)]"
                      style={{ backgroundColor: p.colorHex }}
                    />
                    <span className="qafila-player-name" title={p.name}>
                      {p.name}
                    </span>
                    {(p.hasLongestRoad || p.hasLargestArmy) && (
                      <span className="inline-flex items-center gap-0.5 shrink-0">
                        {p.hasLongestRoad && (
                          <span
                            title="أطول قافلة (+2 ن)"
                            className="px-0.5 rounded bg-amber-400/25 border border-amber-300/70 text-[8.5px] leading-tight text-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.65)]"
                          >
                            🛤️
                          </span>
                        )}
                        {p.hasLargestArmy && (
                          <span
                            title="أعظم جيش (+2 ن)"
                            className="px-0.5 rounded bg-rose-500/30 border border-rose-300/75 text-[8.5px] leading-tight text-rose-200 shadow-[0_0_8px_rgba(244,63,94,0.65)]"
                          >
                            ⚔️
                          </span>
                        )}
                      </span>
                    )}
                  </div>

                  <div className="qafila-player-stats">
                    <span className="font-black text-amber-300 whitespace-nowrap" title="نقاط النصر">
                      👑{shownVp}/{pub.settings.targetVp}
                    </span>
                    <span className="whitespace-nowrap text-slate-200" title="الموارد">
                      🃏{p.resourceCount}
                    </span>
                    <span className="whitespace-nowrap text-slate-300" title="الفرسان">
                      ⚔️{p.playedKnights}
                    </span>
                  </div>

                  {recentGain && (
                    <div
                      key={`gain_${rollBanner?.seq}_${pid}`}
                      className="qafila-pill-gain-row"
                    >
                      {RESOURCES.filter((r) => (recentGain.bundle[r] ?? 0) > 0).map((r) => (
                        <span key={r} className="qafila-pill-gain-chip">
                          +{recentGain.bundle[r]}
                          {RESOURCE_META[r].emoji}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 2. Compact Context & Utility Strip */}
          <div className="qafila-context-strip">
            <div className="qafila-util-group">
              <button
                type="button"
                onClick={() => {
                  qafilaSound.playTileTap();
                  setIsImmersive((prev) => !prev);
                }}
                className="qafila-util-btn"
                title={isImmersive ? "خروج للغرفة" : "ملء الشاشة"}
              >
                {isImmersive ? (
                  <LogOut className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 text-amber-300" />
                )}
              </button>

              <button
                type="button"
                onClick={toggleCamera}
                className="qafila-util-btn"
                title="تبديل زاوية الكاميرا (شامل / علوي / 3D)"
              >
                <Compass className="w-3.5 h-3.5 text-cyan-300" />
                <span>
                  {cameraPreset === "overview"
                    ? "شامل"
                    : cameraPreset === "top"
                    ? "علوي"
                    : "3D"}
                </span>
              </button>
            </div>

            <div className={`qafila-guidance-pill ${isMyTurn ? "is-my-turn" : ""}`}>
              <span className="truncate">{guidanceText}</span>
              {pub.lastDice && (
                <span
                  dir="ltr"
                  className={`qafila-dice-badge ${
                    pub.lastDice[0] + pub.lastDice[1] === 7 ? "is-seven" : ""
                  }`}
                >
                  🎲 {pub.lastDice[0]}+{pub.lastDice[1]}={pub.lastDice[0] + pub.lastDice[1]}
                </span>
              )}
            </div>

            <div className="qafila-util-group">
              <button
                type="button"
                onClick={toggleMute}
                className="qafila-util-btn"
                title={isMuted ? "تشغيل الصوت" : "كتم الصوت"}
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-amber-300" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  qafilaSound.playTileTap();
                  setShowRulesModal(true);
                }}
                className="qafila-util-btn"
                title="القواعد وتكاليف البناء"
              >
                <HelpCircle className="w-3.5 h-3.5 text-amber-300" />
              </button>
            </div>
          </div>

          {/* Optional One-Phone Local Player Switcher inside fullscreen */}
          {isImmersive && devicePlayers && devicePlayers.length > 1 && onSelectPlayer && (
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              {devicePlayers.map((dp) => {
                const selected = dp.id === localPlayerId;
                return (
                  <button
                    key={dp.id}
                    type="button"
                    onClick={() => {
                      qafilaSound.playTileTap();
                      onSelectPlayer(dp.id);
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border transition-all ${
                      selected
                        ? "bg-amber-400 text-slate-950 border-amber-200 shadow"
                        : "bg-slate-900/80 text-slate-200 border-white/20"
                    }`}
                  >
                    {dp.nickname} {pub.activePlayerId === dp.id ? "⭐" : ""}
                  </button>
                );
              })}
            </div>
          )}

          {/* 3. Mobile-First Roll & Harvest Breakdown Banner (non-blocking!) */}
          {rollBanner && (
            <div
              key={`roll_${rollBanner.seq}`}
              className={`qafila-roll-banner ${rollBanner.sum === 7 ? "is-seven" : ""}`}
            >
              <div className="qafila-roll-banner-top">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-slate-950/90 shadow-[0_0_0_1px_rgba(255,255,255,0.6)]"
                    style={{ backgroundColor: rollBanner.rollerColor }}
                  />
                  <span className="text-[11px] font-black text-slate-100 truncate">
                    {shortName(rollBanner.rollerName, 11)}
                  </span>
                </div>

                <div dir="ltr" className="flex items-center gap-1 shrink-0">
                  <span className="qafila-die-pip">{DIE_UNICODE[rollBanner.dice[0]] ?? rollBanner.dice[0]}</span>
                  <span className="text-[10px] font-black text-amber-300/80">+</span>
                  <span className="qafila-die-pip">{DIE_UNICODE[rollBanner.dice[1]] ?? rollBanner.dice[1]}</span>
                  <span className="text-[10px] font-black text-amber-300/80">=</span>
                  <span
                    className={`qafila-roll-sum-pill ${
                      rollBanner.sum === 7 ? "is-seven" : rollBanner.sum === 6 || rollBanner.sum === 8 ? "is-hot" : ""
                    }`}
                  >
                    {rollBanner.sum === 7 ? "7 🏴‍☠️" : rollBanner.sum}
                  </span>
                </div>
              </div>

              {rollBanner.sum === 7 ? (
                <div className="text-[10.5px] font-extrabold text-rose-200 text-center">
                  قاطع الطريق ينطلق! حاصر أرضاً واسرق مورداً 🏜️
                </div>
              ) : rollBanner.gainsByPlayer.length > 0 ? (
                <div className="qafila-roll-gains-list">
                  {rollBanner.gainsByPlayer.map((g) => (
                    <div
                      key={g.playerId}
                      className={`qafila-roll-gain-card ${g.isMe ? "is-me" : ""}`}
                      style={{ borderColor: `${g.colorHex}aa` }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-slate-950/80"
                        style={{ backgroundColor: g.colorHex }}
                      />
                      <span className="text-[10.5px] font-black text-white">
                        {g.isMe ? "أنت" : shortName(g.name, 8)}:
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {RESOURCES.filter((r) => (g.bundle[r] ?? 0) > 0).map((r) => (
                          <span key={r} className="text-[11px] font-black text-amber-200">
                            +{g.bundle[r]}
                            {RESOURCE_META[r].emoji}
                          </span>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[10.5px] font-bold text-slate-300 text-center">
                  {rollBanner.blockedByBandit
                    ? "🚫 الأرض المطابقة محاصرة بقاطع الطريق!"
                    : "لا توجد دواوير على الرقم المطلوب هذه الرمية."}
                </div>
              )}
            </div>
          )}

          {/* 3b. Subtle Fading Event Toast */}
          {eventToast && !rollBanner && (
            <div key={eventToast.seq} className="qafila-event-toast">
              {eventToast.text}
            </div>
          )}

          {/* 4. Live Incoming Trade Offer Floating Card */}
          {incomingOffer && (
            <div className="qafila-trade-float qafila-interactive">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full border border-white/70 shrink-0"
                    style={{
                      backgroundColor:
                        pub.players[incomingOffer.fromPlayerId]?.colorHex ?? "#f59e0b",
                    }}
                  />
                  <span className="text-xs font-black text-amber-200 truncate">
                    🤝 عرض تجارة من {pub.players[incomingOffer.fromPlayerId]?.name ?? "قائد"}
                  </span>
                </div>
                <span className="text-[10px] font-bold text-amber-300/80 shrink-0">صفقة حية</span>
              </div>

              <div className="flex items-center justify-between gap-2 bg-black/35 rounded-xl px-2.5 py-1.5 mb-2 text-[11px]">
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-emerald-300 font-bold">يعرض عليك:</span>
                  {renderResourceBadges(incomingOffer.give)}
                </div>
                <span className="text-amber-300 font-black text-sm shrink-0">⇄</span>
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-rose-300 font-bold">مقابل:</span>
                  {renderResourceBadges(incomingOffer.want)}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!canAcceptIncomingOffer || actionBusy}
                  onClick={() =>
                    dispatch({
                      type: "RESPOND_TRADE",
                      offerId: incomingOffer.id,
                      accept: true,
                    })
                  }
                  className="py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-xs shadow disabled:opacity-40 active:scale-95 transition-all"
                >
                  {canAcceptIncomingOffer ? "قبول الصفقة ✅" : "مواردك غير كافية"}
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() =>
                    dispatch({
                      type: "RESPOND_TRADE",
                      offerId: incomingOffer.id,
                      accept: false,
                    })
                  }
                  className="py-2 px-3 rounded-xl bg-rose-950/90 border border-rose-400/50 text-rose-200 font-black text-xs active:scale-95 transition-all"
                >
                  رفض ❌
                </button>
              </div>
            </div>
          )}

          {/* Outgoing Open Trade Pill */}
          {myOpenOffer && (
            <div className="self-center flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-950/90 border border-amber-400/60 shadow-lg text-xs font-bold text-amber-100 qafila-interactive">
              <span className="animate-pulse">🤝 عرضك مفتوح...</span>
              <span className="hidden sm:inline-flex items-center gap-1">
                {renderResourceBadges(myOpenOffer.give)} ⇄ {renderResourceBadges(myOpenOffer.want)}
              </span>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => dispatch({ type: "CANCEL_TRADE" })}
                className="px-2 py-0.5 rounded-full bg-rose-600/90 hover:bg-rose-500 text-white text-[11px] font-black"
              >
                إلغاء
              </button>
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* FLOATING MOBILE-FIRST CAMERA RAIL (Fit Whole Map + Zoom +/-)      */}
        {/* ================================================================= */}
        {pub.phase !== "FINISHED" && (
          <div className="qafila-cam-rail qafila-interactive" aria-label="أدوات الكاميرا">
            <button
              type="button"
              onClick={() => triggerCameraCommand("fit")}
              className="qafila-cam-rail-btn"
              title="إظهار الخريطة كاملة"
              aria-label="إظهار الخريطة كاملة"
            >
              <Focus className="w-4 h-4 text-amber-300" />
            </button>
            <button
              type="button"
              onClick={() => triggerCameraCommand("zoomIn")}
              className="qafila-cam-rail-btn"
              title="تقريب"
              aria-label="تقريب"
            >
              <ZoomIn className="w-4 h-4 text-slate-100" />
            </button>
            <button
              type="button"
              onClick={() => triggerCameraCommand("zoomOut")}
              className="qafila-cam-rail-btn"
              title="تبعيد"
              aria-label="تبعيد"
            >
              <ZoomOut className="w-4 h-4 text-slate-100" />
            </button>
          </div>
        )}

        {/* ================================================================= */}
        {/* BOTTOM ZONE: Slide-Up Drawers + One-Hand Strategic Thumb Dock     */}
        {/* ================================================================= */}
        <div className="qafila-bottom-zone">
          {/* BUILD DRAWER */}
          {activeDrawer === "BUILD" && isMyTurn && pub.phase === "MAIN" && (
            <div className="qafila-drawer qafila-interactive">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <Hammer className="w-3.5 h-3.5" />
                  <span>بناء وتطوير الإمبراطورية</span>
                </h4>
                <button
                  type="button"
                  onClick={() => setActiveDrawer(null)}
                  className="p-1 rounded-lg bg-white/10 text-slate-300 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {/* Road */}
                <button
                  type="button"
                  disabled={!canPlaceRoadNow || actionBusy}
                  onClick={() => {
                    qafilaSound.playTileTap();
                    setManualBuildMode("BUILD_ROAD");
                    setActiveDrawer(null);
                  }}
                  className={`p-2.5 rounded-xl border text-right transition-all active:scale-95 ${
                    canPlaceRoadNow
                      ? "bg-emerald-950/60 border-emerald-400/65 hover:border-emerald-300"
                      : "bg-slate-900/70 border-white/10 opacity-55"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-black text-white">🛤️ طريق</span>
                    <span className="text-[10px] font-bold text-slate-300">
                      متبقي {mePublic?.roadsRemaining ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    {renderResourceBadges(BUILD_COSTS.ROAD)}
                    {canPlaceRoadNow && (
                      <span className="text-[10px] font-black text-emerald-300">جاهز ✓</span>
                    )}
                  </div>
                </button>

                {/* Village */}
                <button
                  type="button"
                  disabled={!canPlaceVillageNow || actionBusy}
                  onClick={() => {
                    qafilaSound.playTileTap();
                    setManualBuildMode("BUILD_VILLAGE");
                    setActiveDrawer(null);
                  }}
                  className={`p-2.5 rounded-xl border text-right transition-all active:scale-95 ${
                    canPlaceVillageNow
                      ? "bg-emerald-950/60 border-emerald-400/65 hover:border-emerald-300"
                      : "bg-slate-900/70 border-white/10 opacity-55"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-black text-white">🏘️ دوار (+1 ن)</span>
                    <span className="text-[10px] font-bold text-slate-300">
                      متبقي {mePublic?.villagesRemaining ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    {renderResourceBadges(BUILD_COSTS.VILLAGE)}
                    {canPlaceVillageNow && (
                      <span className="text-[10px] font-black text-emerald-300">جاهز ✓</span>
                    )}
                  </div>
                </button>

                {/* Kasbah */}
                <button
                  type="button"
                  disabled={!canPlaceKasbahNow || actionBusy}
                  onClick={() => {
                    qafilaSound.playTileTap();
                    setManualBuildMode("BUILD_KASBAH");
                    setActiveDrawer(null);
                  }}
                  className={`p-2.5 rounded-xl border text-right transition-all active:scale-95 ${
                    canPlaceKasbahNow
                      ? "bg-amber-950/65 border-amber-400/75 hover:border-amber-300"
                      : "bg-slate-900/70 border-white/10 opacity-55"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-black text-amber-200">🏰 قصبة (+2 ن)</span>
                    <span className="text-[10px] font-bold text-slate-300">
                      متبقي {mePublic?.kasbahsRemaining ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    {renderResourceBadges(BUILD_COSTS.KASBAH)}
                    {canPlaceKasbahNow && (
                      <span className="text-[10px] font-black text-amber-300">جاهز ✓</span>
                    )}
                  </div>
                </button>

                {/* Dev Card */}
                <button
                  type="button"
                  disabled={!canBuyDevNow || actionBusy}
                  onClick={async () => {
                    setActiveDrawer(null);
                    await dispatch({ type: "BUY_DEV_CARD" });
                  }}
                  className={`p-2.5 rounded-xl border text-right transition-all active:scale-95 ${
                    canBuyDevNow
                      ? "bg-indigo-950/70 border-indigo-400/75 hover:border-indigo-300"
                      : "bg-slate-900/70 border-white/10 opacity-55"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-black text-indigo-200">📜 كارطة تطوير</span>
                    <span className="text-[10px] font-bold text-slate-300">
                      خزينة {pub.devDeckCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    {renderResourceBadges(BUILD_COSTS.DEV_CARD)}
                    {canBuyDevNow && (
                      <span className="text-[10px] font-black text-indigo-300">شراء ✓</span>
                    )}
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* TRADE SHEET DRAWER (2-Tab: Bank/Harbor & Friends/Bots) */}
          {activeDrawer === "TRADE" && isMyTurn && pub.phase === "MAIN" && (
            <div className="qafila-drawer qafila-interactive max-h-[72dvh]">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      qafilaSound.playTileTap();
                      setTradeTab("BANK");
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all ${
                      tradeTab === "BANK"
                        ? "bg-amber-500/25 border-amber-400 text-amber-200"
                        : "bg-slate-900/70 border-white/15 text-slate-300"
                    }`}
                  >
                    ⛵ السوق والميناء
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      qafilaSound.playTileTap();
                      setTradeTab("PLAYER");
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all ${
                      tradeTab === "PLAYER"
                        ? "bg-emerald-500/25 border-emerald-400 text-emerald-200"
                        : "bg-slate-900/70 border-white/15 text-slate-300"
                    }`}
                  >
                    🤝 مع الصحاب والبوتات
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDrawer(null)}
                  className="p-1 rounded-lg bg-white/10 text-slate-300 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {tradeTab === "BANK" ? (
                <div className="space-y-2.5">
                  <div>
                    <div className="text-[11px] font-bold text-slate-300 mb-1">
                      1. اختر ما تعطي للسوق (نسبة الميناء الخاصة بك):
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {RESOURCES.map((r) => {
                        const ratio = myTradeRatios[r] ?? 4;
                        const qty = myResources[r] ?? 0;
                        const affordable = qty >= ratio;
                        const selected = bankGive === r;
                        return (
                          <button
                            key={r}
                            type="button"
                            onClick={() => {
                              qafilaSound.playTileTap();
                              setBankGive(r);
                              if (bankWant === r) {
                                setBankWant(RESOURCES.find((x) => x !== r) || "wood");
                              }
                            }}
                            className={`p-1.5 rounded-xl border flex flex-col items-center gap-0.5 transition-all ${
                              selected
                                ? "bg-amber-500/30 border-amber-300 shadow"
                                : affordable
                                ? "bg-slate-800/80 border-emerald-400/50"
                                : "bg-slate-900/70 border-white/10 opacity-50"
                            }`}
                          >
                            <span className="text-base leading-none">{RESOURCE_META[r].emoji}</span>
                            <span className="text-[10px] font-black text-white">
                              {qty}/{ratio}
                            </span>
                            <span
                              className={`text-[9px] font-black px-1 rounded ${
                                ratio === 2
                                  ? "bg-cyan-500/30 text-cyan-200"
                                  : ratio === 3
                                  ? "bg-amber-500/30 text-amber-200"
                                  : "bg-white/10 text-slate-300"
                              }`}
                            >
                              {ratio < 4 ? `⚓${ratio}:1` : "4:1"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold text-slate-300 mb-1">
                      2. اختر المورد الذي تريد استلامه (+1):
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {RESOURCES.map((r) => {
                        const disabled = r === bankGive;
                        const selected = bankWant === r;
                        return (
                          <button
                            key={r}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              qafilaSound.playTileTap();
                              setBankWant(r);
                            }}
                            className={`p-1.5 rounded-xl border flex flex-col items-center gap-0.5 transition-all ${
                              disabled
                                ? "bg-slate-950/60 border-white/5 opacity-30"
                                : selected
                                ? "bg-emerald-500/30 border-emerald-300 shadow"
                                : "bg-slate-800/80 border-white/15"
                            }`}
                          >
                            <span className="text-base leading-none">{RESOURCE_META[r].emoji}</span>
                            <span className="text-[10px] font-bold text-slate-200">
                              {RESOURCE_META[r].labelAr}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canBankTrade || actionBusy}
                    onClick={() => dispatch({ type: "BANK_TRADE", give: bankGive, want: bankWant })}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-black text-xs shadow-lg disabled:opacity-40 active:scale-95 transition-all"
                  >
                    تبادل فوري ⚡ ({bankRatio} {RESOURCE_META[bankGive].emoji} ← 1{" "}
                    {RESOURCE_META[bankWant].emoji})
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    <span className="text-[10px] font-bold text-slate-400 shrink-0">إلى:</span>
                    <button
                      type="button"
                      onClick={() => setOfferTargetId(null)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${
                        offerTargetId === null
                          ? "bg-amber-400/25 border-amber-300 text-amber-200"
                          : "bg-slate-900 border-white/15 text-slate-300"
                      }`}
                    >
                      الكل
                    </button>
                    {pub.turnOrder
                      .filter((pid) => pid !== localPlayerId)
                      .map((pid) => {
                        const rival = pub.players[pid];
                        if (!rival) return null;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => setOfferTargetId(pid)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 flex items-center gap-1 ${
                              offerTargetId === pid
                                ? "bg-amber-400/25 border-amber-300 text-amber-200"
                                : "bg-slate-900 border-white/15 text-slate-300"
                            }`}
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: rival.colorHex }}
                            />
                            <span>{shortName(rival.name, 9)}</span>
                          </button>
                        );
                      })}
                  </div>

                  {/* Give row */}
                  <div>
                    <div className="text-[11px] font-bold text-amber-300 mb-1">
                      تعطي من يدك ({offerGiveTotal}):
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {RESOURCES.map((r) => {
                        const max = myResources[r] ?? 0;
                        const val = offerGive[r];
                        return (
                          <div
                            key={r}
                            className="p-1.5 rounded-xl bg-slate-900/90 border border-white/12 flex flex-col items-center gap-1"
                          >
                            <span className="text-sm leading-none">{RESOURCE_META[r].emoji}</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={val <= 0}
                                onClick={() => setOfferGive((p) => ({ ...p, [r]: Math.max(0, p[r] - 1) }))}
                                className="w-5 h-5 rounded bg-white/10 text-white flex items-center justify-center disabled:opacity-30"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="text-xs font-black text-amber-200 w-3 text-center">
                                {val}
                              </span>
                              <button
                                type="button"
                                disabled={val >= max}
                                onClick={() => {
                                  setOfferGive((p) => ({ ...p, [r]: Math.min(max, p[r] + 1) }));
                                  setOfferWant((p) => ({ ...p, [r]: 0 }));
                                }}
                                className="w-5 h-5 rounded bg-amber-500/35 text-amber-100 flex items-center justify-center disabled:opacity-30"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Want row */}
                  <div>
                    <div className="text-[11px] font-bold text-emerald-300 mb-1">
                      تطلب مقابلها ({offerWantTotal}):
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {RESOURCES.map((r) => {
                        const val = offerWant[r];
                        return (
                          <div
                            key={r}
                            className="p-1.5 rounded-xl bg-slate-900/90 border border-white/12 flex flex-col items-center gap-1"
                          >
                            <span className="text-sm leading-none">{RESOURCE_META[r].emoji}</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={val <= 0}
                                onClick={() => setOfferWant((p) => ({ ...p, [r]: Math.max(0, p[r] - 1) }))}
                                className="w-5 h-5 rounded bg-white/10 text-white flex items-center justify-center disabled:opacity-30"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="text-xs font-black text-emerald-200 w-3 text-center">
                                {val}
                              </span>
                              <button
                                type="button"
                                disabled={val >= 4}
                                onClick={() => {
                                  setOfferWant((p) => ({ ...p, [r]: Math.min(4, p[r] + 1) }));
                                  setOfferGive((p) => ({ ...p, [r]: 0 }));
                                }}
                                className="w-5 h-5 rounded bg-emerald-500/35 text-emerald-100 flex items-center justify-center disabled:opacity-30"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canSendPlayerOffer || actionBusy}
                    onClick={handleSendPlayerOffer}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-xs shadow-lg disabled:opacity-40 active:scale-95 transition-all"
                  >
                    إرسال العرض 🤝 (البوتات ترد خلال ثانية!)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* DEV CARDS DRAWER */}
          {activeDrawer === "DEV" && (
            <div className="qafila-drawer qafila-interactive">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-black text-indigo-300 flex items-center gap-1.5">
                  <ScrollText className="w-3.5 h-3.5" />
                  <span>كوارط التطوير ({myDevCards.length})</span>
                </h4>
                <div className="flex items-center gap-1.5">
                  {canBuyDevNow && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => dispatch({ type: "BUY_DEV_CARD" })}
                      className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-black"
                    >
                      + شراء (🐑🌾🪨)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDrawer(null);
                      setYopCardId(null);
                      setMonoCardId(null);
                    }}
                    className="p-1 rounded-lg bg-white/10 text-slate-300 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {myDevCards.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-3">
                  ما عندك حتى كارطة تطوير دابا — تقدر تشريها من قائمة البناء (🐑 + 🌾 + 🪨).
                </p>
              ) : (
                <div className="space-y-2">
                  {myDevCards.map((card) => {
                    const meta = DEV_CARD_META[card.type];
                    const canPlay = playableDevSet.has(card.id);
                    const isBoughtThisTurn = card.boughtTurn >= pub.turnNumber;

                    return (
                      <div
                        key={card.id}
                        className="p-2.5 rounded-xl bg-slate-900/90 border border-white/15 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-black text-white flex items-center gap-1">
                              <span>{meta.emoji}</span>
                              <span>{meta.labelAr}</span>
                            </div>
                            <p className="text-[10px] text-slate-300 leading-snug mt-0.5">
                              {meta.descAr}
                            </p>
                          </div>

                          {card.type === "VICTORY_POINT" ? (
                            <span className="px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-black shrink-0">
                              🏆 +1 ن سرية
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canPlay || actionBusy}
                              onClick={async () => {
                                qafilaSound.playTileTap();
                                if (card.type === "YEAR_OF_PLENTY") {
                                  setYopCardId(yopCardId === card.id ? null : card.id);
                                  setMonoCardId(null);
                                  return;
                                }
                                if (card.type === "MONOPOLY") {
                                  setMonoCardId(monoCardId === card.id ? null : card.id);
                                  setYopCardId(null);
                                  return;
                                }
                                setActiveDrawer(null);
                                await dispatch({ type: "PLAY_DEV_CARD", cardId: card.id });
                              }}
                              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-xs font-black shrink-0 disabled:opacity-40 active:scale-95 transition-all"
                            >
                              {canPlay
                                ? "العب ⚡"
                                : isBoughtThisTurn
                                ? "الدور الجاي"
                                : pub.playedDevCardThisTurn
                                ? "لعبتي 1"
                                : "انتظر دورك"}
                            </button>
                          )}
                        </div>

                        {/* Inline Year of Plenty 2-resource picker */}
                        {yopCardId === card.id && (
                          <div className="p-2 rounded-lg bg-black/40 border border-amber-400/40 space-y-2">
                            <div className="text-[10px] font-bold text-amber-200">
                              اختر موردين مجانيين من الخزينة:
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div className="flex flex-wrap gap-1">
                                {RESOURCES.map((r) => (
                                  <button
                                    key={`y1_${r}`}
                                    type="button"
                                    onClick={() => setYopPick1(r)}
                                    className={`px-2 py-1 rounded-lg text-xs border ${
                                      yopPick1 === r
                                        ? "bg-amber-500/35 border-amber-300"
                                        : "bg-slate-800 border-white/10"
                                    }`}
                                  >
                                    {RESOURCE_META[r].emoji}
                                  </button>
                                ))}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {RESOURCES.map((r) => (
                                  <button
                                    key={`y2_${r}`}
                                    type="button"
                                    onClick={() => setYopPick2(r)}
                                    className={`px-2 py-1 rounded-lg text-xs border ${
                                      yopPick2 === r
                                        ? "bg-emerald-500/35 border-emerald-300"
                                        : "bg-slate-800 border-white/10"
                                    }`}
                                  >
                                    {RESOURCE_META[r].emoji}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={async () => {
                                setYopCardId(null);
                                setActiveDrawer(null);
                                await dispatch({
                                  type: "PLAY_DEV_CARD",
                                  cardId: card.id,
                                  resources: [yopPick1, yopPick2],
                                });
                              }}
                              className="w-full py-1.5 rounded-lg bg-amber-500 text-slate-950 font-black text-xs"
                            >
                              تأكيد ({RESOURCE_META[yopPick1].emoji} + {RESOURCE_META[yopPick2].emoji})
                            </button>
                          </div>
                        )}

                        {/* Inline Monopoly 1-resource picker */}
                        {monoCardId === card.id && (
                          <div className="p-2 rounded-lg bg-black/40 border border-purple-400/40 space-y-2">
                            <div className="text-[10px] font-bold text-purple-200">
                              اختر المورد الذي ستستولي عليه من كل المنافسين:
                            </div>
                            <div className="grid grid-cols-5 gap-1">
                              {RESOURCES.map((r) => (
                                <button
                                  key={`m_${r}`}
                                  type="button"
                                  onClick={() => setMonoPick(r)}
                                  className={`py-1.5 rounded-lg text-xs font-bold border flex flex-col items-center ${
                                    monoPick === r
                                      ? "bg-purple-500/40 border-purple-300"
                                      : "bg-slate-800 border-white/10"
                                  }`}
                                >
                                  <span>{RESOURCE_META[r].emoji}</span>
                                  <span className="text-[9px]">{RESOURCE_META[r].labelAr}</span>
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={async () => {
                                setMonoCardId(null);
                                setActiveDrawer(null);
                                await dispatch({
                                  type: "PLAY_DEV_CARD",
                                  cardId: card.id,
                                  resource: monoPick,
                                });
                              }}
                              className="w-full py-1.5 rounded-lg bg-purple-500 text-white font-black text-xs"
                            >
                              احتكار {RESOURCE_META[monoPick].labelAr} {RESOURCE_META[monoPick].emoji}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* MAIN BOTTOM DOCK SHELL */}
          {pub.phase !== "FINISHED" && (
            <div className="qafila-dock-shell qafila-interactive">
              {/* Resource Hand Strip (Always visible) */}
              <div className="qafila-resource-strip">
                {RESOURCES.map((r) => {
                  const meta = RESOURCE_META[r];
                  const qty = myResources[r] ?? 0;
                  const flashing = Boolean(harvestFlash[r]);
                  return (
                    <div
                      key={r}
                      className={`qafila-res-pill ${qty > 0 ? "has-qty" : "opacity-65"} ${
                        flashing ? "is-harvesting" : ""
                      }`}
                      style={{
                        borderColor: qty > 0 ? `${meta.accentColor}88` : undefined,
                      }}
                    >
                      <span className="text-sm sm:text-base leading-none">{meta.emoji}</span>
                      <span className="qafila-res-label text-[10px] font-bold text-slate-300">
                        {meta.labelAr}
                      </span>
                      <span className="text-xs sm:text-sm font-black text-white">{qty}</span>
                    </div>
                  );
                })}
              </div>

              {/* Contextual One-Hand Controls */}
              <div className="qafila-dock-controls">
                {isMyTurn && pub.phase === "SETUP_VILLAGE" ? (
                  <div className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-500/25 via-orange-500/25 to-amber-500/25 border border-amber-300/75 text-center text-xs font-black text-amber-100">
                    ✨ اضغط على نقطة ذهبية فالجزيرة لبناء الدوار 🏘️
                  </div>
                ) : isMyTurn && pub.phase === "SETUP_ROAD" ? (
                  <div className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500/25 to-cyan-500/25 border border-emerald-300/75 text-center text-xs font-black text-emerald-100">
                    ✨ اضغط على خط مضيء متصل بدوارك لبناء الطريق 🛤️
                  </div>
                ) : isMyTurn && pub.phase === "MOVE_BANDIT" ? (
                  <div className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-rose-600/35 to-orange-600/35 border border-rose-400/80 text-center text-xs font-black text-rose-100">
                    🏴‍☠️ اضغط على أرض مضيئة لنقل قاطع الطريق وحصارها!
                  </div>
                ) : isMyTurn && pub.phase === "ROAD_BUILDING_FREE" ? (
                  <div className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-500/25 to-amber-500/25 border border-cyan-300/80 text-center text-xs font-black text-cyan-100">
                    🛤️ شق الطريق: اضغط على طريق مضيء (متبقي: {pub.freeRoadsRemaining})
                  </div>
                ) : isMyTurn && pub.phase === "ROLL" ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => dispatch({ type: "ROLL_DICE" })}
                      className="qafila-roll-btn flex-1"
                    >
                      <Dices className="w-5 h-5" />
                      <span>🎲 ارمي النرد</span>
                    </button>
                    {playableKnightCard && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() =>
                          dispatch({ type: "PLAY_DEV_CARD", cardId: playableKnightCard.id })
                        }
                        className="shrink-0 px-3.5 min-h-[3.15rem] rounded-2xl bg-indigo-600/90 hover:bg-indigo-500 border border-indigo-300/70 text-white font-black text-xs flex items-center gap-1 active:scale-95 transition-all"
                      >
                        <Swords className="w-4 h-4" />
                        <span>⚔️ فارس</span>
                      </button>
                    )}
                  </div>
                ) : isMyTurn && pub.phase === "MAIN" ? (
                  manualBuildMode !== "NONE" ? (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-300/80">
                      <span className="text-xs font-black text-amber-100">
                        ✨ اضغط على البقعة المضيئة فالجزيرة لبناء{" "}
                        {manualBuildMode === "BUILD_ROAD"
                          ? "الطريق 🛤️"
                          : manualBuildMode === "BUILD_VILLAGE"
                          ? "الدوار 🏘️"
                          : "القصبة 🏰"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          qafilaSound.playTileTap();
                          setManualBuildMode("NONE");
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-black shrink-0"
                      >
                        إلغاء ✕
                      </button>
                    </div>
                  ) : (
                    <div className="qafila-action-grid">
                      <button
                        type="button"
                        onClick={() => {
                          qafilaSound.playTileTap();
                          setActiveDrawer((d) => (d === "BUILD" ? null : "BUILD"));
                        }}
                        className={`qafila-action-btn ${activeDrawer === "BUILD" ? "is-open" : ""}`}
                      >
                        <span className="text-base leading-none">🔨</span>
                        <span>بناء</span>
                        {(canPlaceRoadNow || canPlaceVillageNow || canPlaceKasbahNow || canBuyDevNow) && (
                          <span className="absolute top-1 left-1 w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          qafilaSound.playTileTap();
                          setActiveDrawer((d) => (d === "TRADE" ? null : "TRADE"));
                        }}
                        className={`qafila-action-btn ${activeDrawer === "TRADE" ? "is-open" : ""}`}
                      >
                        <span className="text-base leading-none">🤝</span>
                        <span>تجارة</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          qafilaSound.playTileTap();
                          setActiveDrawer((d) => (d === "DEV" ? null : "DEV"));
                        }}
                        className={`qafila-action-btn ${activeDrawer === "DEV" ? "is-open" : ""}`}
                      >
                        <span className="text-base leading-none">📜</span>
                        <span>كوارط</span>
                        {myDevCards.length > 0 && (
                          <span
                            className={`absolute top-1 left-1 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-black flex items-center justify-center ${
                              playableDevSet.size > 0
                                ? "bg-indigo-500 text-white shadow-[0_0_8px_#818cf8]"
                                : "bg-slate-700 text-slate-200"
                            }`}
                          >
                            {myDevCards.length}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => {
                          setActiveDrawer(null);
                          setManualBuildMode("NONE");
                          dispatch({ type: "END_TURN" });
                        }}
                        className="qafila-action-btn is-end-turn"
                      >
                        <Check className="w-4 h-4" />
                        <span>إنهاء</span>
                      </button>
                    </div>
                  )
                ) : (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/80 border border-white/12">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full animate-pulse shrink-0"
                        style={{ backgroundColor: activePlayer?.colorHex ?? "#f59e0b" }}
                      />
                      <span className="text-xs font-bold text-slate-200 truncate">
                        ⏳ نوبة {activePlayer?.name ?? "المنافس"}
                        {activePlayer?.isBot ? " (يفكر...)" : "..."}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {mySecretBonusVp > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-black">
                          🏆 +{mySecretBonusVp} سري
                        </span>
                      )}
                      {myDevCards.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            qafilaSound.playTileTap();
                            setActiveDrawer((d) => (d === "DEV" ? null : "DEV"));
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 border border-white/15 text-[11px] font-bold text-indigo-200"
                        >
                          📜 كوارطي ({myDevCards.length})
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* MODAL 1: DISCARD HALF RESOURCES ON 7                                */}
      {/* =================================================================== */}
      {mustDiscard && priv && (
        <div className="qafila-modal-backdrop">
          <div className="qafila-modal-card space-y-3">
            <div className="text-center">
              <div className="text-2xl mb-1">🏴‍☠️</div>
              <h3 className="text-base font-black text-amber-300">
                قاطع الطريق يهاجم القافلة!
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                عندك أكثر من 7 موارد — اختر بالضبط{" "}
                <strong className="text-amber-200">{priv.mustDiscardCount}</strong> موارد للتخلي
                عنها:
              </p>
            </div>

            <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-black/35 border border-amber-400/35 text-xs font-black">
              <span className="text-amber-200">
                اخترت {discardSelectedTotal} / {priv.mustDiscardCount}
              </span>
              <button
                type="button"
                onClick={handleAutoPickDiscard}
                className="px-2.5 py-1 rounded-lg bg-amber-500/25 border border-amber-400/60 text-amber-100 text-[11px] font-black"
              >
                اختيار سريع ⚡
              </button>
            </div>

            <div className="space-y-1.5">
              {RESOURCES.map((r) => {
                const owned = myResources[r] ?? 0;
                const chosen = discardCounts[r] ?? 0;
                return (
                  <div
                    key={r}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/90 border border-white/12"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{RESOURCE_META[r].emoji}</span>
                      <div>
                        <div className="text-xs font-black text-white">
                          {RESOURCE_META[r].labelAr}
                        </div>
                        <div className="text-[10px] text-slate-400">عندك: {owned}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={chosen <= 0}
                        onClick={() =>
                          setDiscardCounts((p) => ({ ...p, [r]: Math.max(0, p[r] - 1) }))
                        }
                        className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center disabled:opacity-30"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-6 text-center text-sm font-black text-amber-300">
                        {chosen}
                      </span>
                      <button
                        type="button"
                        disabled={chosen >= owned || discardSelectedTotal >= priv.mustDiscardCount}
                        onClick={() =>
                          setDiscardCounts((p) => ({ ...p, [r]: Math.min(owned, p[r] + 1) }))
                        }
                        className="w-8 h-8 rounded-lg bg-amber-500/35 text-amber-100 flex items-center justify-center disabled:opacity-30"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={discardSelectedTotal !== priv.mustDiscardCount || actionBusy}
              onClick={() => dispatch({ type: "SUBMIT_DISCARD", cards: discardCounts })}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 text-white font-black text-sm shadow-lg disabled:opacity-40 active:scale-95 transition-all"
            >
              تأكيد التخلي عن {priv.mustDiscardCount} موارد
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 2: STEAL TARGET PICKER                                        */}
      {/* =================================================================== */}
      {pub.phase === "STEAL" && isMyTurn && pub.pendingStealTargets.length > 0 && (
        <div className="qafila-modal-backdrop">
          <div className="qafila-modal-card space-y-3 text-center">
            <div className="text-3xl">🥷</div>
            <h3 className="text-base font-black text-amber-300">اختر منافساً لسرقة مورد منه!</h3>
            <p className="text-xs text-slate-300">
              قافلتك حاصرت أرض المنافس — اضغط على القائد لسحب مورد عشوائي من يده:
            </p>
            <div className="space-y-2 pt-1">
              {pub.pendingStealTargets.map((tid) => {
                const target = pub.players[tid];
                if (!target) return null;
                return (
                  <button
                    key={tid}
                    type="button"
                    disabled={actionBusy}
                    onClick={() => dispatch({ type: "STEAL_FROM", targetPlayerId: tid })}
                    className="w-full p-3 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-amber-400/45 flex items-center justify-between transition-all active:scale-95"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-4 h-4 rounded-full border border-white/80"
                        style={{ backgroundColor: target.colorHex }}
                      />
                      <span className="text-sm font-black text-white">{target.name}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                      <span>👑 {target.publicVp}</span>
                      <span>🃏 {target.resourceCount}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 3: QUICK RULES & BUILD COSTS CHEAT SHEET                      */}
      {/* =================================================================== */}
      {showRulesModal && (
        <div className="qafila-modal-backdrop" onClick={() => setShowRulesModal(false)}>
          <div className="qafila-modal-card space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-amber-300 flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4" />
                <span>دليل قافلة الأطلس 3D</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="p-1.5 rounded-full bg-white/10 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-black/30 border border-amber-400/30 text-xs text-slate-200 leading-relaxed">
              <strong className="text-amber-300 block mb-1">
                👑 الهدف: أول قائد يوصل لـ {pub.settings.targetVp} نقط نصر كيربح!
              </strong>
              ارمي النرد باش تحصد موارد الأراضي المجاورة لدواويرك (الدوار = 1 مورد، القصبة = 2
              موارد). يلا طاح 7، قاطع الطريق كيتحرك وتقدر تسرق مورد!
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="font-black text-amber-200">🔨 تكاليف البناء:</div>
              <div className="flex items-center justify-between p-2 rounded-xl bg-slate-900/80 border border-white/10">
                <span className="font-bold">🛤️ طريق القافلة</span>
                {renderResourceBadges(BUILD_COSTS.ROAD)}
              </div>
              <div className="flex items-center justify-between p-2 rounded-xl bg-slate-900/80 border border-white/10">
                <span className="font-bold">🏘️ دوار (+1 ن)</span>
                {renderResourceBadges(BUILD_COSTS.VILLAGE)}
              </div>
              <div className="flex items-center justify-between p-2 rounded-xl bg-slate-900/80 border border-white/10">
                <span className="font-bold">🏰 قصبة (+2 ن، إنتاج ×2)</span>
                {renderResourceBadges(BUILD_COSTS.KASBAH)}
              </div>
              <div className="flex items-center justify-between p-2 rounded-xl bg-slate-900/80 border border-white/10">
                <span className="font-bold">📜 كارطة تطوير</span>
                {renderResourceBadges(BUILD_COSTS.DEV_CARD)}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-2.5 rounded-xl bg-amber-950/50 border border-amber-400/35">
                <div className="font-black text-amber-300">🛤️ أطول قافلة (+2 ن)</div>
                <p className="text-slate-300 mt-0.5">5 طرق متصلة أو أكثر.</p>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-400/35">
                <div className="font-black text-rose-300">⚔️ أعظم جيش (+2 ن)</div>
                <p className="text-slate-300 mt-0.5">3 فرسان ملعوبين أو أكثر.</p>
              </div>
            </div>

            <div className="text-[11px] text-cyan-200/90 bg-cyan-950/40 border border-cyan-400/30 rounded-xl p-2.5">
              📱 <strong>التحكم:</strong> اسحب بإصبع واحد لتدوير الجزيرة، قرّص للتقريب، واضغط على
              النقط المضيئة للبناء. الموانئ الساحلية كتخفض التبادل لـ <strong>3:1</strong> أو{" "}
              <strong>2:1</strong>!
            </div>

            <button
              type="button"
              onClick={() => setShowRulesModal(false)}
              className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-black text-xs"
            >
              فهمت، نرجعو للجزيرة 🐪
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 4: ROYAL VICTORY PODIUM                                       */}
      {/* =================================================================== */}
      {pub.phase === "FINISHED" && (
        <div className="qafila-modal-backdrop">
          <div className="qafila-modal-card space-y-4 text-center">
            <div className="space-y-1">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-600 text-slate-950 shadow-xl mx-auto">
                <Crown className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-black text-amber-300">
                👑 {pub.winnerId ? pub.players[pub.winnerId]?.name : "البطل"} سلطان قافلة الأطلس!
              </h2>
              <p className="text-xs text-slate-300">
                {pub.winnerId === localPlayerId
                  ? "برافو! بسطت سيطرتك على طرق وقصبات الأطلس بجدارة! 🎉"
                  : "مباراة ملحمية! جولة جديدة للثأر؟ 🔥"}
              </p>
            </div>

            {/* Full VP Breakdown Table */}
            <div className="overflow-x-auto rounded-2xl border border-amber-400/35 bg-black/35">
              <table className="w-full text-[11px] text-right">
                <thead>
                  <tr className="border-b border-white/10 text-amber-200/90">
                    <th className="py-2 px-2">القائد</th>
                    <th className="py-2 px-1 text-center">🏘️</th>
                    <th className="py-2 px-1 text-center">🏰</th>
                    <th className="py-2 px-1 text-center">🛤️</th>
                    <th className="py-2 px-1 text-center">⚔️</th>
                    <th className="py-2 px-1 text-center">🏆</th>
                    <th className="py-2 px-2 text-center">المجموع</th>
                  </tr>
                </thead>
                <tbody>
                  {podiumRows.map((row, idx) => (
                    <tr
                      key={row.player.id}
                      className={`border-b border-white/5 last:border-b-0 ${
                        idx === 0 ? "bg-amber-500/15 font-black" : ""
                      }`}
                    >
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: row.player.colorHex }}
                          />
                          <span className="truncate max-w-[92px] text-white">
                            {row.player.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-1 text-center text-slate-200">{row.villages}</td>
                      <td className="py-2 px-1 text-center text-slate-200">{row.kasbahs * 2}</td>
                      <td className="py-2 px-1 text-center text-amber-300">
                        {row.longestRoadVp || "—"}
                      </td>
                      <td className="py-2 px-1 text-center text-rose-300">
                        {row.largestArmyVp || "—"}
                      </td>
                      <td className="py-2 px-1 text-center text-indigo-300">
                        {row.secretVp || "—"}
                      </td>
                      <td className="py-2 px-2 text-center font-black text-amber-300 text-xs">
                        {row.totalVp}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => dispatch({ type: "REMATCH" })}
                className="py-3 px-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black text-xs sm:text-sm shadow-lg flex items-center justify-center gap-1.5 active:scale-95 transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                <span>جولة جديدة 🔄</span>
              </button>

              <button
                type="button"
                onClick={() => setIsImmersive(false)}
                className="py-3 px-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-slate-200 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 active:scale-95 transition-all"
              >
                <LogOut className="w-4 h-4 text-amber-400" />
                <span>خروج للغرفة</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (mounted && isImmersive && typeof document !== "undefined") {
    return createPortal(gameScreen, document.body);
  }

  return gameScreen;
}
