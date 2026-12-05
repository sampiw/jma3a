"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";
import {
  ArrowDownUp,
  Camera,
  Crown,
  Eye,
  Flame,
  HelpCircle,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { DevicePlayerInfo } from "@/lib/types";
import {
  formatRamiCardShort,
  validateMeld,
} from "@/games/rami3d/rules";
import {
  RAMI_RANK_LABEL,
  RAMI_SUIT_META,
  RamiAction,
  RamiCalloutBanner,
  RamiCard,
  RamiEmote,
  RamiEmoteEvent,
  RamiPrivateViewData,
  RamiPublicViewData,
} from "@/games/rami3d/types";
import {
  RamiBoardCanvas,
  type RamiCameraPreset,
} from "./RamiBoardCanvas";
import { ramiSound } from "./soundFx";
import "./ramiHud.css";

export interface Rami3DGameViewProps {
  publicData: any;
  privateData: any;
  isHost: boolean;
  onAction: (action: RamiAction, targetPlayerId?: string) => void | Promise<boolean>;
  players: any[];
  activePlayerId?: string;
  devicePlayers?: DevicePlayerInfo[];
  onSelectPlayer?: (playerId: string) => void;
  roomCode?: string;
  onRefresh?: () => void;
}

type HandSortMode = "rank" | "suit";

const CAMERA_ORDER: RamiCameraPreset[] = ["pov", "staredown", "table"];
const CAMERA_LABELS: Record<RamiCameraPreset, string> = {
  pov: "🪑 منظورك 3D",
  staredown: "👀 شوف فـ عينيه",
  table: "🃏 الطابلة",
};

const CAFE_EMOTE_BUTTONS: Array<{ emote: RamiEmote; icon: string; label: string }> = [
  { emote: "🤨", icon: "🤨", label: "شوف فيه" },
  { emote: "🫖", icon: "🫖", label: "أتاي" },
  { emote: "🔥", icon: "💥", label: "ضرب الطابلة" },
  { emote: "😈", icon: "😈", label: "ناري!" },
];

const SUIT_SORT_INDEX: Record<string, number> = {
  spades: 0,
  hearts: 1,
  clubs: 2,
  diamonds: 3,
  joker: 4,
};

function shortName(name: string, maxLen = 10): string {
  if (!name) return "لاعب";
  return name.length > maxLen ? `${name.slice(0, maxLen - 1)}…` : name;
}

export function Rami3DGameView({
  publicData,
  privateData,
  isHost,
  onAction,
  activePlayerId,
  devicePlayers,
  onSelectPlayer,
}: Rami3DGameViewProps) {
  const pub = publicData as RamiPublicViewData | undefined;
  const priv = privateData as RamiPrivateViewData | undefined;

  const [mounted, setMounted] = useState(false);
  const [isImmersive, setIsImmersive] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<RamiCameraPreset>("pov");
  const [faceTapHintVisible, setFaceTapHintVisible] = useState(true);
  const [sortMode, setSortMode] = useState<HandSortMode>("rank");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [stagedMelds, setStagedMelds] = useState<string[][]>([]);
  const [isMuted, setIsMuted] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showMeldsTray, setShowMeldsTray] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [activeCallout, setActiveCallout] = useState<RamiCalloutBanner | null>(null);
  const [activeEmoteToast, setActiveEmoteToast] = useState<RamiEmoteEvent | null>(null);

  const lastMoveSeqRef = useRef(0);
  const lastCalloutSeqRef = useRef(0);
  const lastEmoteSeqRef = useRef(0);
  const botInFlightRef = useRef(false);
  const victoryCelebratedRef = useRef<string | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  useEffect(() => {
    setMounted(true);
    setIsMuted(ramiSound.isMuted());
  }, []);

  const localPlayerId = priv?.myPlayerId || activePlayerId || "";
  const localSeatIndex = priv?.mySeatIndex ?? 0;

  const isHydratedPub = Boolean(
    pub &&
      pub.players &&
      Array.isArray(pub.turnOrder) &&
      Array.isArray(pub.tableMelds)
  );

  const isMyTurn = Boolean(
    isHydratedPub &&
      pub &&
      pub.phase === "PLAYING" &&
      localPlayerId &&
      pub.activePlayerId === localPlayerId
  );

  const hand = useMemo(() => priv?.hand ?? [], [priv?.hand]);
  const handById = useMemo(() => new Map(hand.map((c) => [c.id, c])), [hand]);

  // Clear stale selections/staged melds whenever hand changes
  useEffect(() => {
    setSelectedIds((prev) => prev.filter((id) => handById.has(id)));
    setStagedMelds((prev) =>
      prev.filter((group) => group.every((id) => handById.has(id)))
    );
  }, [handById]);

  // Also clear staged melds once player opens or turn ends
  useEffect(() => {
    if (priv?.hasOpened || !isMyTurn) {
      setStagedMelds([]);
    }
  }, [priv?.hasOpened, isMyTurn]);

  const stagedIdSet = useMemo(() => {
    const s = new Set<string>();
    for (const g of stagedMelds) g.forEach((id) => s.add(id));
    return s;
  }, [stagedMelds]);

  // Sorted hand for effortless mobile scanning
  const sortedHand = useMemo(() => {
    const arr = [...hand];
    if (sortMode === "rank") {
      arr.sort((a, b) => {
        if (a.isJoker !== b.isJoker) return a.isJoker ? 1 : -1;
        const ra = a.rank === 1 ? 14 : a.rank;
        const rb = b.rank === 1 ? 14 : b.rank;
        if (ra !== rb) return ra - rb;
        return SUIT_SORT_INDEX[a.suit] - SUIT_SORT_INDEX[b.suit];
      });
    } else {
      arr.sort((a, b) => {
        if (a.isJoker !== b.isJoker) return a.isJoker ? 1 : -1;
        const sa = SUIT_SORT_INDEX[a.suit];
        const sb = SUIT_SORT_INDEX[b.suit];
        if (sa !== sb) return sa - sb;
        const ra = a.rank === 1 ? 14 : a.rank;
        const rb = b.rank === 1 ? 14 : b.rank;
        return ra - rb;
      });
    }
    return arr;
  }, [hand, sortMode]);

  const bestMeldCardSet = useMemo(
    () => new Set(priv?.bestMelds?.cardIdsUsed ?? []),
    [priv?.bestMelds?.cardIdsUsed]
  );

  const layoffHints = useMemo(() => priv?.layoffHints ?? {}, [priv?.layoffHints]);

  // Live validation of currently selected cards
  const selectedCards = useMemo(
    () =>
      selectedIds
        .map((id) => handById.get(id))
        .filter((c): c is RamiCard => Boolean(c)),
    [selectedIds, handById]
  );

  const selectedMeldValidation = useMemo(() => {
    if (selectedCards.length < 3) return null;
    return validateMeld(selectedCards);
  }, [selectedCards]);

  // Combined staged melds point total (for manual multi-meld 71 opening!)
  const stagedTotalPoints = useMemo(() => {
    let sum = 0;
    for (const group of stagedMelds) {
      const cards = group
        .map((id) => handById.get(id))
        .filter((c): c is RamiCard => Boolean(c));
      const v = validateMeld(cards);
      if (v) sum += v.points;
    }
    return sum;
  }, [stagedMelds, handById]);

  // Single selected card's layoff options
  const singleSelectedCard = selectedCards.length === 1 ? selectedCards[0] : null;
  const singleCardLayoffs = useMemo(() => {
    if (!singleSelectedCard || !isMyTurn || pub?.turnStep !== "PLAY" || !priv?.hasOpened) {
      return [];
    }
    return layoffHints[singleSelectedCard.id] ?? [];
  }, [singleSelectedCard, isMyTurn, pub?.turnStep, priv?.hasOpened, layoffHints]);

  // Highlighted table meld IDs on 3D table
  const highlightedMeldIds = useMemo(() => {
    if (singleCardLayoffs.length > 0) {
      return singleCardLayoffs.map((o) => o.meldId);
    }
    return [];
  }, [singleCardLayoffs]);

  const canDrawStock = Boolean(isMyTurn && pub?.turnStep === "DRAW");
  const canDrawDiscard = Boolean(
    isMyTurn && pub?.turnStep === "DRAW" && priv?.canDrawDiscard && pub?.topDiscard
  );

  // Sound & callout triggers on state transitions
  useEffect(() => {
    if (!pub) return;

    if (pub.lastMove && pub.lastMove.seq > lastMoveSeqRef.current) {
      lastMoveSeqRef.current = pub.lastMove.seq;
      const k = pub.lastMove.kind;
      if (k === "DRAW_STOCK" || k === "DRAW_DISCARD") ramiSound.playCardDraw();
      else if (k === "DISCARD") ramiSound.playCardDiscard();
      else if (k === "OPEN_MELDS") ramiSound.playTahbita71();
      else if (k === "LAY_MELD") ramiSound.playMeldLay();
      else if (k === "LAY_OFF") ramiSound.playTalaj();
      else if (k === "JOKER_SWAP") ramiSound.playJokerSwap();
      else if (k === "RAMI") ramiSound.playRamiWin(false);
      else if (k === "RAMI_SEC") ramiSound.playRamiWin(true);
    }

    if (pub.lastCallout && pub.lastCallout.seq > lastCalloutSeqRef.current) {
      lastCalloutSeqRef.current = pub.lastCallout.seq;
      setActiveCallout(pub.lastCallout);
      const t = window.setTimeout(() => setActiveCallout(null), 2550);
      return () => window.clearTimeout(t);
    }
  }, [pub?.lastMove, pub?.lastCallout, pub]);

  useEffect(() => {
    if (!pub?.lastEmote) return;
    if (pub.lastEmote.seq > lastEmoteSeqRef.current) {
      lastEmoteSeqRef.current = pub.lastEmote.seq;
      ramiSound.playEmoteClink();
      setActiveEmoteToast(pub.lastEmote);
      const t = window.setTimeout(() => setActiveEmoteToast(null), 2100);
      return () => window.clearTimeout(t);
    }
  }, [pub?.lastEmote]);

  // Victory confetti celebration
  useEffect(() => {
    if (!pub || pub.phase !== "FINISHED" || !pub.winnerId) return;
    const key = `${pub.roundNumber}-${pub.winnerId}`;
    if (victoryCelebratedRef.current === key) return;
    victoryCelebratedRef.current = key;
    confetti({
      particleCount: 90,
      spread: 78,
      origin: { y: 0.55 },
      colors: ["#fbbf24", "#10b981", "#dc2626", "#fef08a"],
    });
  }, [pub]);

  // Host Bot Auto-Driver
  useEffect(() => {
    if (!isHost || !isHydratedPub || !pub) return;
    if (pub.phase !== "PLAYING") return;
    const activeP = pub.players[pub.activePlayerId];
    if (!activeP || !activeP.isBot) return;

    const delayMs = pub.turnStep === "DRAW" ? 560 : 680;
    const timer = window.setTimeout(async () => {
      if (botInFlightRef.current) return;
      botInFlightRef.current = true;
      try {
        await onActionRef.current({ type: "BOT_STEP" });
      } finally {
        botInFlightRef.current = false;
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    isHost,
    isHydratedPub,
    pub?.phase,
    pub?.activePlayerId,
    pub?.turnNumber,
    pub?.turnStep,
    pub?.lastMove?.seq,
    pub,
  ]);

  const dispatchAction = useCallback(
    async (action: RamiAction, targetPid?: string) => {
      if (actionBusy) return;
      setActionBusy(true);
      setFeedbackError(null);
      try {
        const ok = await onActionRef.current(action, targetPid ?? localPlayerId);
        if (ok === false) {
          ramiSound.playError();
        }
      } catch {
        ramiSound.playError();
      } finally {
        setActionBusy(false);
      }
    },
    [actionBusy, localPlayerId]
  );

  const showTempError = useCallback((msg: string) => {
    setFeedbackError(msg);
    ramiSound.playError();
    window.setTimeout(() => setFeedbackError(null), 2600);
  }, []);

  const handleToggleCard = useCallback(
    (cardId: string) => {
      if (stagedIdSet.has(cardId)) return;
      ramiSound.playCardSelect();
      setSelectedIds((prev) =>
        prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
      );
    },
    [stagedIdSet]
  );

  const handleDrawStock = useCallback(() => {
    if (!canDrawStock) return;
    dispatchAction({ type: "DRAW_STOCK" });
  }, [canDrawStock, dispatchAction]);

  const handleDrawDiscard = useCallback(() => {
    if (!isMyTurn || pub?.turnStep !== "DRAW") return;
    if (!priv?.canDrawDiscard) {
      showTempError(
        priv?.drawDiscardReasonAr ||
          `خاصك تهبّط ${pub?.currentThreshold ?? 71} ن باش تاخذ من الطابلة!`
      );
      return;
    }
    dispatchAction({ type: "DRAW_DISCARD" });
  }, [isMyTurn, pub?.turnStep, pub?.currentThreshold, priv?.canDrawDiscard, priv?.drawDiscardReasonAr, dispatchAction, showTempError]);

  const handleAutoOpen = useCallback(() => {
    if (!priv?.canAutoOpen || !priv.bestMelds.melds.length) return;
    const melds = priv.bestMelds.melds.map((m) => m.slots.map((s) => s.card.id));
    setSelectedIds([]);
    setStagedMelds([]);
    dispatchAction({ type: "OPEN_MELDS", melds });
  }, [priv, dispatchAction]);

  const handleAutoMeld = useCallback(() => {
    if (!priv?.canAutoMeld || !priv.bestMelds.melds.length) return;
    const cardIds = priv.bestMelds.melds[0].slots.map((s) => s.card.id);
    setSelectedIds([]);
    dispatchAction({ type: "LAY_MELD", cardIds });
  }, [priv, dispatchAction]);

  const handleStageOrSubmitSelected = useCallback(() => {
    if (!isMyTurn || pub?.turnStep !== "PLAY") return;
    if (!selectedMeldValidation) {
      showTempError("المجموعة المختارة ماشي سويت ولا بريلاند صالح!");
      return;
    }
    if (priv?.hasOpened) {
      const ids = [...selectedIds];
      setSelectedIds([]);
      dispatchAction({ type: "LAY_MELD", cardIds: ids });
      return;
    }

    // Before opening: if this single meld + staged melds >= threshold, submit immediately OR stage!
    const combinedMelds = [...stagedMelds, [...selectedIds]];
    const combinedPoints = stagedTotalPoints + selectedMeldValidation.points;
    if (combinedPoints >= (pub?.currentThreshold ?? 71)) {
      setSelectedIds([]);
      setStagedMelds([]);
      dispatchAction({ type: "OPEN_MELDS", melds: combinedMelds });
    } else {
      setStagedMelds(combinedMelds);
      setSelectedIds([]);
      ramiSound.playCardSelect();
    }
  }, [
    isMyTurn,
    pub?.turnStep,
    pub?.currentThreshold,
    selectedMeldValidation,
    selectedIds,
    priv?.hasOpened,
    stagedMelds,
    stagedTotalPoints,
    dispatchAction,
    showTempError,
  ]);

  const handleSubmitStagedMelds = useCallback(() => {
    if (stagedMelds.length === 0) return;
    if (stagedTotalPoints < (pub?.currentThreshold ?? 71)) {
      showTempError(
        `مجموع التهبيطة ${stagedTotalPoints} ن — خاص ${pub?.currentThreshold ?? 71} ن على الأقل!`
      );
      return;
    }
    const melds = [...stagedMelds];
    setStagedMelds([]);
    setSelectedIds([]);
    dispatchAction({ type: "OPEN_MELDS", melds });
  }, [stagedMelds, stagedTotalPoints, pub?.currentThreshold, dispatchAction, showTempError]);

  const handleDiscardSelected = useCallback(() => {
    if (!isMyTurn || pub?.turnStep !== "PLAY" || !singleSelectedCard) return;
    const cid = singleSelectedCard.id;
    setSelectedIds([]);
    setStagedMelds([]);
    dispatchAction({ type: "DISCARD_CARD", cardId: cid });
  }, [isMyTurn, pub?.turnStep, singleSelectedCard, dispatchAction]);

  const handleLayoffOnMeld = useCallback(
    (meldId: string) => {
      if (!isMyTurn || pub?.turnStep !== "PLAY" || !priv?.hasOpened) return;
      // If a single card is selected and matches this meld, lay it off
      if (singleSelectedCard) {
        const opt = (layoffHints[singleSelectedCard.id] ?? []).find(
          (o) => o.meldId === meldId
        );
        if (opt) {
          setSelectedIds([]);
          dispatchAction({
            type: "LAY_OFF",
            cardId: singleSelectedCard.id,
            meldId,
            position: opt.position,
          });
          return;
        }
      }
      // Or if any single card in hand can lay off on this clicked meld, auto-pick it!
      for (const c of hand) {
        const opt = (layoffHints[c.id] ?? []).find((o) => o.meldId === meldId);
        if (opt) {
          setSelectedIds([]);
          dispatchAction({
            type: "LAY_OFF",
            cardId: c.id,
            meldId,
            position: opt.position,
          });
          return;
        }
      }
    },
    [isMyTurn, pub?.turnStep, priv?.hasOpened, singleSelectedCard, layoffHints, hand, dispatchAction]
  );

  const handleQuickLayoffSelected = useCallback(() => {
    if (!singleSelectedCard || singleCardLayoffs.length === 0) return;
    const first = singleCardLayoffs[0];
    setSelectedIds([]);
    dispatchAction({
      type: "LAY_OFF",
      cardId: singleSelectedCard.id,
      meldId: first.meldId,
      position: first.position,
    });
  }, [singleSelectedCard, singleCardLayoffs, dispatchAction]);

  const handleSendEmote = useCallback(
    (emote: RamiEmote) => {
      dispatchAction({ type: "SEND_EMOTE", emote });
    },
    [dispatchAction]
  );

  const cycleCamera = useCallback(() => {
    setCameraPreset((prev) => {
      const idx = CAMERA_ORDER.indexOf(prev);
      return CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    });
  }, []);

  if (!isHydratedPub || !pub) {
    return (
      <div className="w-full h-96 rounded-2xl bg-emerald-950/90 border border-amber-400/30 flex flex-col items-center justify-center gap-3 text-amber-100">
        <div className="w-10 h-10 rounded-full border-4 border-amber-400 border-t-transparent animate-spin" />
        <p className="text-sm font-bold">كنوجدو طابلة رامي 71 المغربي 3D…</p>
      </div>
    );
  }

  const activePlayer = pub.players[pub.activePlayerId];
  const threshold = pub.currentThreshold;
  const bestPts = priv?.bestMelds?.totalPoints ?? 0;
  const progressPct = Math.min(100, Math.round((bestPts / Math.max(1, threshold)) * 100));

  // Clear 1-line Darija Coach Banner
  let coachText = "";
  if (pub.phase === "PLAYING") {
    if (!isMyTurn) {
      coachText = `⏳ دور ${activePlayer?.name ?? "الخصم"} (${
        pub.turnStep === "DRAW" ? "كيسحب ورقة…" : "كيحسب التهبيطة…"
      })`;
    } else if (pub.turnStep === "DRAW") {
      coachText =
        "🃏 دورك! اسحب ورقة من المكدس أو خذ الورقة اللي فوق الطابلة";
    } else if (!priv?.hasOpened) {
      coachText = `✨ اختار أوراق للتهبيطة (${threshold} ن) أو اضغط على ورقة و [ارمي] باش تسالي دورك`;
    } else {
      coachText =
        "👑 راك هابّط! حط مجموعات، دير تلاج (+طابلة)، أو اضغط على ورقة و [ارمي]";
    }
  }

  const content = (
    <div
      dir="rtl"
      className={`rami-hud-root ${isImmersive ? "is-immersive" : "rounded-2xl border border-amber-500/35"}`}
    >
      {/* 1. 3D MOROCCAN CAFÉ STAGE (ROYAL BLUE ZELLIGE) & FIRST-PERSON POV CANVAS (mounted-only!) */}
      {mounted && (
        <RamiBoardCanvas
          publicData={pub}
          localSeatIndex={localSeatIndex}
          localPlayerId={localPlayerId}
          cameraPreset={cameraPreset}
          canDrawStock={canDrawStock}
          canDrawDiscard={canDrawDiscard}
          highlightedMeldIds={highlightedMeldIds}
          onStockClick={handleDrawStock}
          onDiscardClick={handleDrawDiscard}
          onTableMeldClick={handleLayoffOnMeld}
          onOpponentFaceTap={() => setFaceTapHintVisible(false)}
        />
      )}

      {/* 2. TOP HUD BAR (Compact Mobile-First Glassy Strip) */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-20 p-2 sm:p-3 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          {/* Left/Right Title + Threshold Pill */}
          <div className="pointer-events-auto flex items-center gap-1.5 bg-black/60 backdrop-blur-md border border-amber-400/35 rounded-full px-2.5 py-1 shadow-lg">
            <span className="text-xs sm:text-sm font-black text-amber-300">
              🃏 رامي {pub.settings.openingThreshold}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 font-bold">
              جولة {pub.roundNumber}/{pub.settings.targetRounds}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 font-bold">
              تهبيطة: {threshold} ن
            </span>
          </div>

          {/* Right Utility Controls: Staredown Eye POV + Camera + Mute + Rules + Immersive */}
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                setCameraPreset((p) => (p === "staredown" ? "pov" : "staredown"))
              }
              className={`flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold border transition-all shadow ${
                cameraPreset === "staredown"
                  ? "bg-amber-400 text-amber-950 border-amber-200 scale-105"
                  : "bg-black/60 text-amber-100 border-amber-400/35 hover:bg-black/75"
              }`}
              title="شوف فـ عينيه مباشرة!"
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">شوف فـ عينيه</span>
            </button>

            <button
              type="button"
              onClick={cycleCamera}
              className="flex items-center gap-1 px-2 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-[11px] font-bold text-white/90 hover:bg-black/75"
              title="بدّل الكاميرا"
            >
              <Camera className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden md:inline">{CAMERA_LABELS[cameraPreset]}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMuted(ramiSound.toggleMute())}
              className="p-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-white/90 hover:bg-black/75"
              aria-label="الصوت"
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              className="p-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-amber-200 hover:bg-black/75"
              aria-label="القواعد"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setIsImmersive((v) => !v)}
              className="p-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-white/90 hover:bg-black/75"
              aria-label="ملء الشاشة"
            >
              {isImmersive ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Players Scoreboard & Emotes Strip */}
        <div className="flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto rami-scrollbar-hide max-w-[74%]">
            {pub.turnOrder.map((pid) => {
              const p = pub.players[pid];
              if (!p) return null;
              const isAct = pub.phase === "PLAYING" && pub.activePlayerId === pid;
              const isMe = pid === localPlayerId;
              return (
                <div
                  key={pid}
                  className={`shrink-0 flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] border backdrop-blur-md transition-all ${
                    isAct
                      ? "bg-amber-500/30 border-amber-300 text-amber-50 font-black shadow-md"
                      : "bg-black/50 border-white/15 text-white/85 font-semibold"
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: p.colorHex }}
                  />
                  <span>{isMe ? "أنت" : shortName(p.name, 9)}</span>
                  <span className="text-[10px] text-amber-200/90">
                    🃏{p.handCount}
                  </span>
                  {p.hasOpened && (
                    <span className="text-[9px] px-1 rounded bg-emerald-500/30 text-emerald-200">
                      ✓
                    </span>
                  )}
                  <span className="text-[10px] text-rose-200/90 font-bold">
                    {p.totalPenalty}ن
                  </span>
                </div>
              );
            })}
          </div>

          {/* Moroccan Café Interactive Emote Bar (Triggers Staredown / Sip Atay / Table-Slam / Nari!) */}
          <div className="pointer-events-auto flex items-center gap-1 bg-black/60 backdrop-blur-md border border-amber-400/30 rounded-full px-1.5 py-0.5 shadow-lg">
            {CAFE_EMOTE_BUTTONS.map((btn) => (
              <button
                key={btn.emote}
                type="button"
                onClick={() => handleSendEmote(btn.emote)}
                className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full hover:bg-white/15 active:scale-90 text-[11px] font-bold text-amber-100 transition-transform"
                title={btn.label}
              >
                <span className="text-sm leading-none">{btn.icon}</span>
                <span className="hidden lg:inline text-[10px]">{btn.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Subtle Interactive Face-Tap Discovery Hint (dismisses on tap or click!) */}
        {faceTapHintVisible && pub.phase === "PLAYING" && cameraPreset === "pov" && (
          <div className="pointer-events-auto self-center mt-0.5">
            <button
              type="button"
              onClick={() => setFaceTapHintVisible(false)}
              className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-md border border-amber-300/35 text-[10px] font-bold text-amber-100/95 hover:bg-black/70 shadow"
            >
              <span>👆 ضغط على وجه أي خصم باش تشوف فـ عينيه!</span>
              <X className="w-3 h-3 opacity-70" />
            </button>
          </div>
        )}

        {/* Optional Pass-the-Phone Device Player Switcher */}
        {devicePlayers && devicePlayers.length > 1 && onSelectPlayer && (
          <div className="pointer-events-auto flex items-center gap-1 bg-black/60 backdrop-blur-md rounded-full px-2 py-0.5 w-fit border border-amber-400/30">
            <Users className="w-3 h-3 text-amber-300" />
            {devicePlayers.map((dp) => (
              <button
                key={dp.id}
                type="button"
                onClick={() => onSelectPlayer(dp.id)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  dp.id === localPlayerId
                    ? "bg-amber-400 text-amber-950"
                    : "text-white/80 hover:bg-white/10"
                }`}
              >
                {shortName(dp.nickname, 8)}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3. DRAMATIC CALLOUT BANNER (Tahbita 71 / Rami / Rami Sec / Joker Swap) */}
      {activeCallout && (
        <div
          key={activeCallout.seq}
          className="rami-callout-banner pointer-events-none fixed top-24 left-1/2 z-40 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-600/95 via-amber-500/95 to-emerald-600/95 border-2 border-amber-200 shadow-2xl text-center min-w-[230px]"
        >
          <div className="text-base sm:text-xl font-black text-white drop-shadow">
            {activeCallout.titleAr}
          </div>
          <div className="text-xs font-bold text-amber-50/95">
            {activeCallout.subtitleAr}
          </div>
        </div>
      )}

      {/* Emote Toast */}
      {activeEmoteToast && (
        <div
          key={activeEmoteToast.seq}
          className="rami-emote-toast pointer-events-none fixed top-36 left-1/2 z-30 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/75 border border-amber-300/60 shadow-xl"
        >
          <span className="text-xl">{activeEmoteToast.emote}</span>
          <span className="text-xs font-bold text-amber-100">
            {activeEmoteToast.actorName}
          </span>
        </div>
      )}

      {/* Feedback Error Pill */}
      {feedbackError && (
        <div className="pointer-events-none fixed top-28 left-1/2 -translate-x-1/2 z-40 px-4 py-1.5 rounded-full bg-rose-700/95 border border-rose-300 text-xs font-bold text-white shadow-xl">
          ⚠️ {feedbackError}
        </div>
      )}

      {/* 4. BOTTOM MOBILE-FIRST CONTROL DOCK & 14-CARD FAN */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 z-20 flex flex-col items-center gap-1.5 px-2 pb-2 sm:pb-3">
        {/* Compact Interactive Table Melds Strip (tap to Talaj directly on phones!) */}
        {pub.tableMelds.length > 0 && (
          <div className="pointer-events-auto w-full max-w-3xl flex flex-col items-center">
            <button
              type="button"
              onClick={() => setShowMeldsTray((v) => !v)}
              className="mb-1 px-2.5 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-emerald-400/35 text-[10px] font-bold text-emerald-200 hover:bg-black/75"
            >
              {showMeldsTray
                ? `إخفاء مجموعات الطابلة (${pub.tableMelds.length}) ▾`
                : `مجموعات الطابلة (${pub.tableMelds.length}) — اضغط للتلاج ▴`}
            </button>

            {showMeldsTray && (
              <div className="w-full flex items-center gap-1.5 overflow-x-auto rami-scrollbar-hide px-2 py-1.5 rounded-xl bg-black/65 backdrop-blur-md border border-amber-400/30 mb-1">
                {pub.tableMelds.map((meld) => {
                  const canDropHere =
                    isMyTurn &&
                    pub.turnStep === "PLAY" &&
                    priv?.hasOpened &&
                    (highlightedMeldIds.includes(meld.id) ||
                      Object.values(layoffHints).some((opts) =>
                        opts.some((o) => o.meldId === meld.id)
                      ));
                  return (
                    <button
                      key={meld.id}
                      type="button"
                      onClick={() => handleLayoffOnMeld(meld.id)}
                      className={`shrink-0 flex items-center gap-0.5 px-1.5 py-1 rounded-lg border text-[10px] font-black transition-all ${
                        canDropHere
                          ? "bg-emerald-900/80 border-emerald-300 ring-1 ring-emerald-400 cursor-pointer"
                          : "bg-white/10 border-white/15"
                      }`}
                    >
                      {meld.slots.map((s, idx) => {
                        const meta =
                          RAMI_SUIT_META[s.card.isJoker ? "joker" : s.card.suit];
                        return (
                          <span
                            key={`${meld.id}-${idx}`}
                            className="px-1 py-0.5 rounded bg-amber-50 border border-amber-300/60 leading-none"
                            style={{ color: meta.color }}
                          >
                            {s.card.isJoker
                              ? `★${RAMI_RANK_LABEL[s.effectiveRank]}`
                              : `${RAMI_RANK_LABEL[s.card.rank]}${meta.symbol}`}
                          </span>
                        );
                      })}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 1-Line Darija Coach Banner */}
        {coachText && (
          <div className="pointer-events-auto max-w-2xl w-full px-3 py-1 rounded-full bg-black/65 backdrop-blur-md border border-amber-400/35 text-center text-[11px] sm:text-xs font-bold text-amber-100 shadow-lg truncate">
            {coachText}
          </div>
        )}

        {/* BIG THUMB DRAW BUTTONS (Only on your DRAW step!) */}
        {isMyTurn && pub.turnStep === "DRAW" && (
          <div className="pointer-events-auto flex items-center justify-center gap-2 w-full max-w-md">
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleDrawStock}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 text-amber-950 font-black text-xs sm:text-sm shadow-xl border border-amber-200 active:scale-95 transition-transform"
            >
              <span>🃏 اسحب من المكدس</span>
              <span className="px-1.5 py-0.5 rounded-full bg-amber-950/20 text-[10px]">
                {pub.stockCount}
              </span>
            </button>

            {pub.topDiscard && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleDrawDiscard}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl font-black text-xs sm:text-sm shadow-xl border active:scale-95 transition-transform ${
                  priv?.canDrawDiscard
                    ? "bg-gradient-to-b from-emerald-400 to-emerald-600 text-emerald-950 border-emerald-200"
                    : "bg-slate-800/85 text-slate-300 border-slate-600/70"
                }`}
              >
                <span>
                  ⬆️ خذ ({formatRamiCardShort(pub.topDiscard)})
                </span>
                {!priv?.canDrawDiscard && (
                  <span className="text-[9px] px-1 rounded bg-black/40 text-amber-300">
                    {threshold} ن
                  </span>
                )}
              </button>
            )}
          </div>
        )}

        {/* SMART MELD ASSISTANT & ACTION BAR (Sort Pills + Live Tahbita Meter + 1-Tap Auto-Open + Custom Actions) */}
        <div className="pointer-events-auto w-full max-w-3xl flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-2xl bg-black/65 backdrop-blur-md border border-amber-400/30 shadow-xl">
          {/* Sort Pills */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSortMode("rank")}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] sm:text-xs font-bold border transition-colors ${
                sortMode === "rank"
                  ? "bg-amber-400 text-amber-950 border-amber-200"
                  : "bg-white/10 text-amber-100 border-white/15 hover:bg-white/20"
              }`}
            >
              <ArrowDownUp className="w-3 h-3" />
              <span>ترتيب 1-K</span>
            </button>
            <button
              type="button"
              onClick={() => setSortMode("suit")}
              className={`px-2 py-1 rounded-lg text-[10px] sm:text-xs font-bold border transition-colors ${
                sortMode === "suit"
                  ? "bg-amber-400 text-amber-950 border-amber-200"
                  : "bg-white/10 text-amber-100 border-white/15 hover:bg-white/20"
              }`}
            >
              ترتيب ♠♥♦♣
            </button>
          </div>

          {/* Live Tahbita Progress Meter (Before Opening) */}
          {!priv?.hasOpened && (
            <div className="flex items-center gap-2 text-[11px] font-bold">
              <div className="flex flex-col gap-0.5">
                <span className={bestPts >= threshold ? "text-amber-300" : "text-emerald-100/90"}>
                  مجموع أوراقك الجاهزة: {bestPts} / {threshold} ن {bestPts >= threshold ? "✨" : ""}
                </span>
                <div className="w-28 sm:w-36 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      bestPts >= threshold
                        ? "bg-gradient-to-r from-amber-400 to-emerald-400"
                        : "bg-amber-500/80"
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Contextual Play Buttons (1-Tap Auto-Open, Auto-Meld, Manual Meld, Talaj, Discard!) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* 1-TAP AUTO-OPEN (TAHBITA 71!) */}
            {priv?.canAutoOpen && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleAutoOpen}
                className="rami-btn-auto-open flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-amber-950 font-black text-xs shadow-lg active:scale-95 transition-transform"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>⚡ هبّط تلقائياً ({bestPts} ن)!</span>
              </button>
            )}

            {/* 1-TAP AUTO-MELD (Once Opened) */}
            {priv?.canAutoMeld && selectedIds.length === 0 && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleAutoMeld}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500 text-emerald-950 font-black text-xs shadow active:scale-95"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  حط مجموعة (+{priv.bestMelds.melds[0]?.points ?? 0} ن)
                </span>
              </button>
            )}

            {/* Staged Manual Melds Submit Pill */}
            {stagedMelds.length > 0 && !priv?.hasOpened && isMyTurn && pub.turnStep === "PLAY" && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleSubmitStagedMelds}
                  className="px-2.5 py-1.5 rounded-xl bg-sky-400 text-sky-950 font-black text-xs shadow"
                >
                  تهبيطة ({stagedTotalPoints}/{threshold} ن)
                </button>
                <button
                  type="button"
                  onClick={() => setStagedMelds([])}
                  className="p-1.5 rounded-lg bg-white/10 text-white/80 hover:bg-white/20"
                  title="إلغاء التجهيز"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Custom 3+ Card Selection Meld Action */}
            {isMyTurn && pub.turnStep === "PLAY" && selectedCards.length >= 3 && (
              <button
                type="button"
                disabled={actionBusy || !selectedMeldValidation}
                onClick={handleStageOrSubmitSelected}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-black text-xs shadow transition-all ${
                  selectedMeldValidation
                    ? "bg-emerald-400 text-emerald-950 active:scale-95"
                    : "bg-slate-700/80 text-slate-300 cursor-not-allowed"
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                {selectedMeldValidation ? (
                  <span>
                    {priv?.hasOpened
                      ? `حط ${selectedMeldValidation.type === "RUN" ? "سويت" : "بريلاند"} (${selectedMeldValidation.points} ن)`
                      : stagedTotalPoints + selectedMeldValidation.points >= threshold
                        ? `هبّط (${stagedTotalPoints + selectedMeldValidation.points} ن)!`
                        : `+ زيد للتهبيطة (${selectedMeldValidation.points} ن)`}
                  </span>
                ) : (
                  <span>مجموعة غير صالحة</span>
                )}
              </button>
            )}

            {/* Single Selected Card: Talaj / Joker Swap + Discard */}
            {isMyTurn && pub.turnStep === "PLAY" && singleSelectedCard && (
              <>
                {singleCardLayoffs.length > 0 && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleQuickLayoffSelected}
                    className="rami-card-layoff flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-400 text-emerald-950 font-black text-xs shadow active:scale-95"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {singleCardLayoffs[0].isJokerSwap
                        ? "🃏 بدّل الجوكر!"
                        : "✨ تلاج (+طابلة)"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleDiscardSelected}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-b from-rose-500 to-rose-700 text-white font-black text-xs shadow-lg border border-rose-300/60 active:scale-95"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ارمي ({formatRamiCardShort(singleSelectedCard)})</span>
                </button>
              </>
            )}

            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="p-1.5 rounded-lg bg-white/10 text-white/80 hover:bg-white/20"
                title="مسح الاختيار"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* 14-CARD MOBILE-FIRST RESPONSIVE HAND FAN */}
        <div
          dir="ltr"
          className="pointer-events-auto w-full max-w-4xl flex items-end justify-center pt-5 pb-1 px-1 overflow-x-auto rami-scrollbar-hide"
        >
          <div className="flex items-end justify-center">
            {sortedHand.map((card, idx) => {
              const isSelected = selectedIds.includes(card.id);
              const isStaged = stagedIdSet.has(card.id);
              const isPartOfBest = bestMeldCardSet.has(card.id);
              const canLayoff = Boolean(
                isMyTurn &&
                  pub.turnStep === "PLAY" &&
                  priv?.hasOpened &&
                  layoffHints[card.id]?.length
              );
              const meta = RAMI_SUIT_META[card.isJoker ? "joker" : card.suit];
              const rankText = card.isJoker ? "JK" : RAMI_RANK_LABEL[card.rank];

              // Smart dynamic overlap so 14-15 cards fit comfortably on 360px phones AND look spacious on desktop!
              const count = sortedHand.length;
              const overlapClass =
                count >= 13
                  ? "-ml-[24px] sm:-ml-[18px] md:-ml-[12px]"
                  : count >= 9
                    ? "-ml-[16px] sm:-ml-[10px]"
                    : "-ml-[6px]";

              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => handleToggleCard(card.id)}
                  style={{ zIndex: idx + 1 }}
                  className={`rami-hand-card relative shrink-0 w-[50px] h-[78px] sm:w-[60px] sm:h-[92px] md:w-[68px] md:h-[104px] rounded-xl border text-left flex flex-col justify-between p-1 sm:p-1.5 shadow-xl cursor-pointer ${
                    idx > 0 ? overlapClass : ""
                  } ${
                    card.isJoker
                      ? "bg-gradient-to-b from-purple-50 to-purple-200 border-purple-500"
                      : "bg-gradient-to-b from-[#fffef8] to-[#f6e8c8] border-amber-700/50"
                  } ${isSelected ? "is-selected" : ""} ${
                    isStaged ? "is-staged" : ""
                  } ${canLayoff && !isSelected ? "rami-card-layoff" : ""}`}
                >
                  {/* Top-left Crisp Corner Rank & Suit (ALWAYS visible in fan!) */}
                  <div
                    className="flex flex-col items-center leading-none w-fit"
                    style={{ color: meta.color }}
                  >
                    <span className="text-[13px] sm:text-[16px] font-black tracking-tighter">
                      {rankText}
                    </span>
                    <span className="text-[12px] sm:text-[15px] -mt-0.5">
                      {meta.symbol}
                    </span>
                  </div>

                  {/* Center Watermark Emblem */}
                  <div
                    className="self-center text-lg sm:text-2xl leading-none opacity-85 -mt-2"
                    style={{ color: meta.color }}
                  >
                    {card.isJoker ? "👑" : meta.symbol}
                  </div>

                  {/* Subtle Smart Assistant Badges */}
                  {isPartOfBest && !isStaged && (
                    <span
                      className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400 ring-1 ring-amber-800/50"
                      title="ضمن أفضل تهبيطة"
                    />
                  )}
                  {canLayoff && (
                    <span className="absolute -top-2 right-0.5 px-1 rounded-full bg-emerald-500 text-[8px] font-black text-emerald-950 shadow">
                      +تلاج
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 5. ROUND END / VICTORY MODAL */}
      {(pub.phase === "ROUND_END" || pub.phase === "FINISHED") &&
        pub.lastRoundSummary && (
          <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3">
            <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-[#173d2f] via-[#0e261d] to-[#1a110a] border-2 border-amber-400/70 shadow-2xl p-5 text-amber-50 max-h-[90dvh] overflow-y-auto">
              <div className="flex flex-col items-center text-center gap-1.5 mb-4">
                <div className="w-14 h-14 rounded-2xl bg-amber-400/20 border border-amber-300/60 flex items-center justify-center text-3xl shadow-inner">
                  {pub.phase === "FINISHED" ? (
                    <Crown className="w-8 h-8 text-amber-300" />
                  ) : pub.lastRoundSummary.isRamiSec ? (
                    <Flame className="w-8 h-8 text-orange-400" />
                  ) : (
                    "🃏"
                  )}
                </div>

                <h2 className="text-xl font-black text-amber-300">
                  {pub.phase === "FINISHED"
                    ? `🏆 ${pub.players[pub.winnerId ?? ""]?.name ?? "البطل"} ربح رامي 71!`
                    : pub.lastRoundSummary.isRamiSec
                      ? "🔥 رامي سيك! ×2 كخطية"
                      : `👑 ${pub.lastRoundSummary.winnerName} قال رامي!`}
                </h2>
                <p className="text-xs text-emerald-200/85">
                  {pub.phase === "FINISHED"
                    ? "أقل مجموع نقط كخطية كيربح الماتش!"
                    : `نتائج الجولة ${pub.lastRoundSummary.roundNumber} من ${pub.settings.targetRounds}`}
                </p>
              </div>

              {/* Per-Player Penalty Breakdown */}
              <div className="space-y-2 mb-5">
                {pub.lastRoundSummary.breakdown.map((row) => (
                  <div
                    key={row.playerId}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border ${
                      row.isWinner
                        ? "bg-emerald-500/20 border-emerald-300/60"
                        : "bg-black/35 border-white/10"
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="text-xs sm:text-sm font-black flex items-center gap-1.5">
                        {row.isWinner && <span>👑</span>}
                        <span>{row.name}</span>
                        {!row.hasOpened && !row.isWinner && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200">
                            ما هبّطش
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] text-amber-200/75">
                        {row.remainingCards.length === 0
                          ? "يد خاوية (رامي!)"
                          : `بقاو ${row.remainingCards.length} أوراق`}
                      </span>
                    </div>

                    <div className="text-left">
                      <div
                        className={`text-sm font-black ${
                          row.roundPenalty === 0 ? "text-emerald-300" : "text-rose-300"
                        }`}
                      >
                        {row.roundPenalty === 0 ? "0 ن" : `+${row.roundPenalty} ن`}
                      </div>
                      <div className="text-[10px] text-white/70">
                        المجموع: {row.totalPenalty} ن
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2">
                {pub.phase === "ROUND_END" ? (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => dispatchAction({ type: "NEXT_ROUND" })}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-amber-950 font-black text-sm shadow-lg active:scale-95"
                  >
                    🃏 الجولة الجاية ({pub.roundNumber + 1}/{pub.settings.targetRounds})
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => dispatchAction({ type: "REMATCH" })}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 text-emerald-950 font-black text-sm shadow-lg active:scale-95"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>ماتش جديد ⚡</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

      {/* 6. RULES MODAL (Authentic Moroccan Rami 71 Guide in Darija) */}
      {showRulesModal && (
        <div
          className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3"
          onClick={() => setShowRulesModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#162b22] border border-amber-400/60 p-5 text-amber-50 shadow-2xl max-h-[85dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-black text-amber-300">
                🃏 قواعد رامي 71 المغربي
              </h3>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="p-1 rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ul className="space-y-2 text-xs leading-relaxed text-amber-50/90">
              <li>
                <strong className="text-amber-300">• الكارطة:</strong> 108 ورقة (2 بكيات + 4 جوكر). كل لاعب كياخذ 14 ورقة.
              </li>
              <li>
                <strong className="text-amber-300">• المجموعات الصالحة:</strong>
                <br />— <b>سويت (Run):</b> 3 أوراق أو أكثر متتابعين من نفس النوع (مثلاً A-2-3 أو Q-K-A).
                <br />— <b>بريلاند / كاري (Set):</b> 3 أو 4 أوراق بنفس الرقم و أنواع مختلفة (♠ ♥ ♦ ♣).
              </li>
              <li>
                <strong className="text-amber-300">• التهبيطة ({pub.settings.openingThreshold} نقطة):</strong> باش تفتح أول مرة، خاص مجموع المجموعات اللي تحط يوصل <b>{pub.settings.openingThreshold} نقطة</b> (الصور J/Q/K = 10، الآص A = 11 أو 1، والجوكر كياخذ قيمة الورقة اللي كيعوّضها!).
              </li>
              <li>
                <strong className="text-amber-300">• التلاج و خطف الجوكر:</strong> منين تهبّط، تقدر تزيد أوراقك على أي مجموعة فوق الطابلة، وإلا عندك الورقة الحقيقية ديال الجوكر كتاخذ الجوكر لـ يدك!
              </li>
              <li>
                <strong className="text-amber-300">• رامي و رامي سيك 🔥:</strong> أوّل واحد كيسالي أوراقو كيربح الجولة (0 كخطية). إلا ساليتي يدك فـ ضربة وحدة بلا ما تهبّط من قبل = <b>رامي سيك (×2 كخطية على الخصوم!)</b>.
              </li>
            </ul>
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
