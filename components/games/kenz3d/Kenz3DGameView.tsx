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
  Lock,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { DevicePlayerInfo } from "@/lib/types";
import {
  ALL_TOKEN_COLORS,
  CardTier,
  GEM_COLORS,
  GEM_META,
  GemColor,
  KenzAction,
  KenzCard,
  KenzCardPaymentInfo,
  KenzNoble,
  KenzPrivateViewData,
  KenzPublicViewData,
  TokenColor,
} from "@/games/kenz3d/types";
import { kenzSound } from "./soundFx";
import { KenzBoardCanvas, KenzCameraPreset } from "./KenzBoardCanvas";
import "./kenzHud.css";

export interface Kenz3DGameViewProps {
  publicData: any;
  privateData: any;
  isHost: boolean;
  onAction: (action: KenzAction, targetPlayerId?: string) => void | Promise<boolean>;
  players: any[];
  activePlayerId?: string;
  devicePlayers?: DevicePlayerInfo[];
  onSelectPlayer?: (playerId: string) => void;
  roomCode?: string;
  onRefresh?: () => void;
}

type MarketFilter = "ALL" | "AFFORDABLE" | "T1" | "T2" | "T3" | "RESERVED";

const TIER_STYLES: Record<
  CardTier,
  { labelAr: string; badgeBg: string; border: string; headerGrad: string }
> = {
  1: {
    labelAr: "المستوى 1 • بداية",
    badgeBg: "bg-emerald-600/90 text-emerald-50",
    border: "border-emerald-500/45",
    headerGrad: "from-emerald-900/90 via-emerald-950/80 to-slate-950/90",
  },
  2: {
    labelAr: "المستوى 2 • تجارة",
    badgeBg: "bg-amber-600/90 text-amber-50",
    border: "border-amber-500/45",
    headerGrad: "from-amber-900/90 via-amber-950/80 to-slate-950/90",
  },
  3: {
    labelAr: "المستوى 3 • ملكي",
    badgeBg: "bg-blue-600/90 text-blue-50",
    border: "border-blue-500/45",
    headerGrad: "from-blue-900/90 via-indigo-950/80 to-slate-950/90",
  },
};

function shortName(name: string, max = 10): string {
  if (!name) return "تاجر";
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

/** Crisp geometric faceted gemstone SVG icon — unmistakable even for color-blind players */
function GemFacetIcon({
  color,
  size = 18,
}: {
  color: TokenColor;
  size?: number;
}) {
  const m = GEM_META[color];
  if (color === "gold") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="9.5" fill={m.hex} stroke="#fef08a" strokeWidth="2" />
        <polygon points="12,5.5 14.3,10 19,10.5 15.4,13.8 16.4,18.5 12,16 7.6,18.5 8.6,13.8 5,10.5 9.7,10" fill="#fef9c3" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <polygon
        points="12,2.5 21,9.5 17.5,21 6.5,21 3,9.5"
        fill={m.hex}
        stroke={color === "onyx" ? "#94a3b8" : "#ffffff"}
        strokeOpacity="0.85"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <polygon
        points="12,2.5 17,9.5 12,13 7,9.5"
        fill={m.lightHex}
        fillOpacity="0.55"
      />
    </svg>
  );
}

export function Kenz3DGameView({
  publicData,
  privateData,
  isHost,
  onAction,
  activePlayerId,
  devicePlayers,
  onSelectPlayer,
}: Kenz3DGameViewProps) {
  const pub = publicData as KenzPublicViewData | undefined;
  const priv = privateData as KenzPrivateViewData | undefined;

  const [mounted, setMounted] = useState(false);
  const [isImmersive, setIsImmersive] = useState(true);
  const [expand3D, setExpand3D] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<KenzCameraPreset>("3d");
  const [isMuted, setIsMuted] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);

  const [marketFilter, setMarketFilter] = useState<MarketFilter>("ALL");
  const [selectedGems, setSelectedGems] = useState<Partial<Record<GemColor, number>>>({});
  const [inspectCard, setInspectCard] = useState<{
    card: KenzCard;
    fromReserved: boolean;
  } | null>(null);
  const [inspectNoble, setInspectNoble] = useState<KenzNoble | null>(null);

  // Discard picker state (when hand > 10)
  const [discardPick, setDiscardPick] = useState<Partial<Record<TokenColor, number>>>({});

  const [actionBusy, setActionBusy] = useState(false);
  const [toast, setToast] = useState<{ seq: number; text: string } | null>(null);

  const lastSeqRef = useRef<number>(0);
  const confettiFiredRef = useRef<boolean>(false);
  const botTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Unlock WebAudio on first user gesture
  useEffect(() => {
    const unlock = () => kenzSound.unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  const myPlayerId = priv?.myPlayerId || activePlayerId || "";
  const isMyTurn = Boolean(
    pub &&
      pub.phase !== "FINISHED" &&
      pub.activePlayerId &&
      pub.activePlayerId === myPlayerId
  );

  // Clear local gem selection & discard picks when turn/phase changes
  useEffect(() => {
    setSelectedGems({});
    setDiscardPick({});
  }, [pub?.turnNumber, pub?.phase, myPlayerId]);

  // Play matching procedural sound + show brief toast on each new game event
  useEffect(() => {
    if (!pub?.lastEvent) return;
    const ev = pub.lastEvent;
    if (ev.seq <= lastSeqRef.current) return;
    lastSeqRef.current = ev.seq;

    if (ev.kind === "TAKE_GEMS") {
      const total = Object.values(ev.gemsMoved ?? {}).reduce((a, b) => a + (b ?? 0), 0);
      kenzSound.playGemCollect(total || 3);
    } else if (ev.kind === "BUY_CARD") {
      kenzSound.playCardBuy(ev.cardPoints ?? 0);
      if (ev.nobleId) {
        setTimeout(() => kenzSound.playNobleVisit(), 360);
      }
    } else if (ev.kind === "RESERVE_CARD") {
      kenzSound.playCardReserve();
    } else if (ev.kind === "DISCARD_GEMS") {
      kenzSound.playGemDiscard();
    } else if (ev.kind === "FINAL_ROUND") {
      kenzSound.playFinalRound();
    } else if (ev.kind === "VICTORY") {
      kenzSound.playVictory();
    }

    if (ev.seq > 1) {
      setToast({ seq: ev.seq, text: ev.textAr });
      const t = setTimeout(() => {
        setToast((cur) => (cur && cur.seq === ev.seq ? null : cur));
      }, 3400);
      return () => clearTimeout(t);
    }
  }, [pub?.lastEvent]);

  // Victory confetti celebration
  useEffect(() => {
    if (pub?.phase === "FINISHED" && !confettiFiredRef.current) {
      confettiFiredRef.current = true;
      try {
        confetti({
          particleCount: 95,
          spread: 80,
          origin: { y: 0.58 },
          colors: ["#fbbf24", "#10b981", "#3b82f6", "#ef4444", "#fef08a"],
        });
      } catch {
        // Ignore non-browser environments
      }
    } else if (pub?.phase !== "FINISHED") {
      confettiFiredRef.current = false;
    }
  }, [pub?.phase]);

  // Host BOT_STEP ticker
  useEffect(() => {
    if (botTimerRef.current) {
      clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    if (!isHost || !pub || pub.phase === "FINISHED") return;
    const activeP = pub.players[pub.activePlayerId];
    if (!activeP?.isBot) return;

    const delay = pub.phase === "DISCARD" ? 520 : 820;
    botTimerRef.current = setTimeout(() => {
      onAction({ type: "BOT_STEP" });
    }, delay);

    return () => {
      if (botTimerRef.current) {
        clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [isHost, pub, onAction]);

  const dispatchAction = useCallback(
    async (action: KenzAction) => {
      if (actionBusy) return;
      kenzSound.unlock();
      setActionBusy(true);
      try {
        await Promise.resolve(onAction(action, myPlayerId || undefined));
      } finally {
        setActionBusy(false);
      }
    },
    [actionBusy, onAction, myPlayerId]
  );

  // Gem bank selection analysis
  const gemSelectionInfo = useMemo(() => {
    const entries = GEM_COLORS.filter((c) => (selectedGems[c] ?? 0) > 0);
    const total = entries.reduce((sum, c) => sum + (selectedGems[c] ?? 0), 0);
    const isDouble = entries.length === 1 && (selectedGems[entries[0]] ?? 0) === 2;
    const availableColorsInBank = pub
      ? GEM_COLORS.filter((c) => (pub.bank[c] ?? 0) > 0).length
      : 0;
    const maxDistinctAllowed = Math.min(3, availableColorsInBank);

    const isReadyToConfirm =
      isDouble ||
      (entries.length > 0 &&
        entries.every((c) => (selectedGems[c] ?? 0) === 1) &&
        (entries.length === maxDistinctAllowed ||
          (priv && priv.totalTokens + entries.length >= 10)));

    let statusLabel = "ختار 3 مختلفة أو 2 من نفس اللون";
    if (isDouble) {
      statusLabel = `2 × ${GEM_META[entries[0]].labelAr} ✓`;
    } else if (entries.length > 0) {
      statusLabel = `${entries.length}/${maxDistinctAllowed} مختارة`;
    }

    return {
      entries,
      total,
      isDouble,
      maxDistinctAllowed,
      isReadyToConfirm,
      statusLabel,
    };
  }, [selectedGems, pub, priv]);

  const handleToggleGem = useCallback(
    (color: GemColor) => {
      if (!pub || !isMyTurn || pub.phase !== "PLAYING") {
        kenzSound.playError();
        return;
      }
      const stock = pub.bank[color] ?? 0;
      if (stock <= 0) {
        kenzSound.playError();
        return;
      }

      kenzSound.unlock();
      kenzSound.playGemTap(GEM_COLORS.indexOf(color));

      setSelectedGems((prev) => {
        const curQty = prev[color] ?? 0;
        const otherSelected = GEM_COLORS.filter(
          (c) => c !== color && (prev[c] ?? 0) > 0
        );

        // If already 2 -> deselect
        if (curQty === 2) {
          const next = { ...prev };
          delete next[color];
          return next;
        }

        // If currently 1:
        if (curQty === 1) {
          // If no other gems picked and bank >= 4, upgrade to 2-of-same!
          if (otherSelected.length === 0 && stock >= 4) {
            return { [color]: 2 };
          }
          // Otherwise deselect
          const next = { ...prev };
          delete next[color];
          return next;
        }

        // Not currently selected (curQty === 0):
        // If another gem is in 2-same mode, reset to this single gem
        if (otherSelected.length === 1 && (prev[otherSelected[0]] ?? 0) === 2) {
          return { [color]: 1 };
        }
        // If already 3 distinct gems picked, ignore tap with subtle error sound
        if (otherSelected.length >= 3) {
          kenzSound.playError();
          return prev;
        }
        return { ...prev, [color]: 1 };
      });
    },
    [pub, isMyTurn]
  );

  const handleConfirmTakeGems = useCallback(() => {
    if (!isMyTurn || !gemSelectionInfo.isReadyToConfirm) return;
    const payload: Partial<Record<GemColor, number>> = {};
    for (const c of GEM_COLORS) {
      if ((selectedGems[c] ?? 0) > 0) payload[c] = selectedGems[c];
    }
    setSelectedGems({});
    dispatchAction({ type: "TAKE_GEMS", gems: payload });
  }, [isMyTurn, gemSelectionInfo.isReadyToConfirm, selectedGems, dispatchAction]);

  const handleTapCardById = useCallback(
    (cardId: string) => {
      if (!pub) return;
      kenzSound.unlock();
      kenzSound.playUiTap();
      for (const tier of [1, 2, 3] as CardTier[]) {
        const found = pub.market[tier].find((c) => c?.id === cardId);
        if (found) {
          setInspectCard({ card: found, fromReserved: false });
          return;
        }
      }
      const resFound = priv?.reserved.find((c) => c.id === cardId);
      if (resFound) {
        setInspectCard({ card: resFound, fromReserved: true });
      }
    },
    [pub, priv]
  );

  const handleToggleDiscardGem = useCallback(
    (color: TokenColor, delta: 1 | -1) => {
      if (!priv || !pub || pub.phase !== "DISCARD") return;
      kenzSound.unlock();
      kenzSound.playGemTap(ALL_TOKEN_COLORS.indexOf(color));

      setDiscardPick((prev) => {
        const current = prev[color] ?? 0;
        const totalPicked = ALL_TOKEN_COLORS.reduce((s, c) => s + (prev[c] ?? 0), 0);
        if (delta === 1) {
          if (current >= (priv.tokens[color] ?? 0)) return prev;
          if (totalPicked >= priv.mustDiscardCount) return prev;
          return { ...prev, [color]: current + 1 };
        } else {
          if (current <= 0) return prev;
          const next = { ...prev, [color]: current - 1 };
          if (next[color] === 0) delete next[color];
          return next;
        }
      });
    },
    [priv, pub]
  );

  const totalDiscardSelected = useMemo(
    () => ALL_TOKEN_COLORS.reduce((s, c) => s + (discardPick[c] ?? 0), 0),
    [discardPick]
  );

  if (!pub) {
    return (
      <div className="flex items-center justify-center p-12 text-amber-200 font-bold">
        جاري فتح سوق كنز الجوهر 3D...
      </div>
    );
  }

  const activePlayer = pub.players[pub.activePlayerId];
  const myPublic = pub.players[myPlayerId];
  const targetPoints = pub.settings.targetPoints;
  const affordableSet = new Set(priv?.affordableCardIds ?? []);
  const affordableCount = priv?.affordableCardIds.length ?? 0;

  // Dynamic 1-line Darija Coach Prompt
  let coachText = "";
  let coachTone = "bg-slate-900/90 border-amber-500/30 text-amber-100";
  if (pub.phase === "FINISHED") {
    const w = pub.winnerId ? pub.players[pub.winnerId] : null;
    coachText = w
      ? `🏆 مبروك! ${w.name} ربح كنز الجوهر بـ ${w.points} نقطة هيبة!`
      : "🏆 انتهت المباراة!";
    coachTone = "bg-amber-950/90 border-amber-400/70 text-amber-100";
  } else if (pub.phase === "DISCARD" && isMyTurn) {
    coachText = `⚠️ يدك فايتة 10 جواهر! اختار ${priv?.mustDiscardCount ?? pub.mustDiscardCount} جواهر ترجعها للبنك.`;
    coachTone = "bg-rose-950/90 border-rose-400/70 text-rose-100";
  } else if (isMyTurn) {
    if (gemSelectionInfo.isReadyToConfirm) {
      coachText = `✨ جاهز! اضغط على [✓ خذ الجواهر] باش تكمل دورك.`;
      coachTone = "bg-emerald-950/90 border-emerald-400/75 text-emerald-100";
    } else if (gemSelectionInfo.total > 0) {
      coachText = `💎 ختار جواهر أخرى مختلفة (${gemSelectionInfo.statusLabel}) أو اضغط نفس اللون مرة ثانية لـ 2x (إلا فيه 4+).`;
      coachTone = "bg-emerald-950/85 border-emerald-400/50 text-emerald-100";
    } else if (affordableCount > 0) {
      coachText = `✨ دورك! عندك ${affordableCount} بطاقات متاحة للشراء (كتشعل بالأخضر ✓) أو خذ جواهر من الأسفل!`;
      coachTone = "bg-emerald-950/90 border-emerald-400/70 text-emerald-100";
    } else {
      coachText = `💎 دورك! خذ 3 جواهر مختلفة من الأسفل (أو 2 من نفس اللون) أو احجز بطاقة (+1 🪙 ذهب).`;
      coachTone = "bg-amber-950/85 border-amber-400/60 text-amber-100";
    }
  } else {
    coachText = pub.finalRoundTriggered
      ? `🔔 الدورة الأخيرة! دور ${activePlayer?.name ?? "..."} دابا.`
      : `⏳ دور ${activePlayer?.name ?? "..."} دابا — راقب السوق وخطط لخطوتك!`;
  }

  const renderCardTile = (card: KenzCard, fromReserved: boolean) => {
    const pay: KenzCardPaymentInfo | undefined = priv?.cardPaymentMap?.[card.id];
    const isAff = Boolean(pay?.canAfford);
    const tierStyle = TIER_STYLES[card.tier];
    const bonusMeta = GEM_META[card.bonus];
    const costColors = GEM_COLORS.filter((c) => (card.cost[c] ?? 0) > 0);

    return (
      <button
        key={card.id}
        type="button"
        onClick={() => {
          kenzSound.unlock();
          kenzSound.playUiTap();
          setInspectCard({ card, fromReserved });
        }}
        className={`relative text-right rounded-xl p-2 border bg-gradient-to-b ${tierStyle.headerGrad} transition-transform active:scale-[0.97] flex flex-col justify-between gap-1.5 min-h-[104px] ${
          isAff
            ? "kenz-card-affordable border-emerald-400"
            : `${tierStyle.border} hover:border-amber-400/70`
        }`}
      >
        {/* Top Row: Points + Permanent Discount Gem */}
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            {card.points > 0 ? (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/60 text-amber-200 font-black text-sm leading-none">
                <span>👑</span>
                <span>{card.points}</span>
              </span>
            ) : (
              <span className="text-[10px] font-bold text-slate-400 px-1">
                تخفيض دائم
              </span>
            )}
          </div>

          {/* Permanent Bonus Gem Badge */}
          <div
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-white/30 shadow-sm"
            style={{ backgroundColor: `${bonusMeta.darkHex}ee` }}
            title={`تخفيض دائم: +1 ${bonusMeta.labelAr}`}
          >
            <GemFacetIcon color={card.bonus} size={15} />
            <span className="text-[10px] font-extrabold text-white">
              +1
            </span>
          </div>
        </div>

        {/* Middle: Title & Affordable Glow Tag */}
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-bold text-slate-200 truncate">
            {card.titleAr}
          </span>
          {isAff && (
            <span className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-black text-[10px] shadow">
              <Check className="w-3 h-3 stroke-[3]" />
              شراء
            </span>
          )}
        </div>

        {/* Bottom: Cost Pills with Green Checkmarks */}
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {costColors.map((c) => {
            const raw = card.cost[c] ?? 0;
            const info = pay?.byColor[c];
            const covered = Boolean(info?.covered);
            const net = info ? info.netCost : raw;
            const cm = GEM_META[c];
            return (
              <span
                key={c}
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[11px] font-black border ${
                  covered
                    ? "ring-1 ring-emerald-300 border-emerald-300"
                    : "border-white/25 opacity-95"
                }`}
                style={{
                  backgroundColor: cm.hex,
                  color: cm.textHex,
                }}
              >
                <span>{net === 0 ? "0" : raw}</span>
                {covered && (
                  <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-emerald-500 text-white text-[9px] font-black">
                    ✓
                  </span>
                )}
              </span>
            );
          })}
          {pay && !pay.canAfford && pay.missingTotal <= 2 && (
            <span className="text-[10px] font-bold text-amber-300/90 ms-auto">
              ناقص {pay.missingTotal}
            </span>
          )}
        </div>
      </button>
    );
  };

  // Filtered market tiers (Tier 1 first for instant beginner readability!)
  const visibleTiers: CardTier[] =
    marketFilter === "T1"
      ? [1]
      : marketFilter === "T2"
        ? [2]
        : marketFilter === "T3"
          ? [3]
          : [1, 2, 3];

  const shellContent = (
    <div
      dir="rtl"
      className={`kenz-shell ${isImmersive ? "" : "kenz-shell-inline"}`}
    >
      {/* 1. COMPACT TOP HEADER WITH PINNED GOAL */}
      <header className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-950/90 border-b border-amber-500/25 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gradient-to-r from-amber-500/25 to-emerald-500/20 border border-amber-400/50 text-amber-200 font-black text-[11px] sm:text-xs truncate">
            <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate">
              الهدف: {targetPoints} نقطة هيبة
            </span>
          </span>
          {pub.finalRoundTriggered && pub.phase !== "FINISHED" && (
            <span className="px-1.5 py-0.5 rounded-md bg-rose-600/90 text-white text-[10px] font-black animate-pulse shrink-0">
              الدورة الأخيرة!
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Camera presets */}
          <div className="hidden sm:flex items-center bg-slate-900/90 rounded-lg p-0.5 border border-white/10">
            {(
              [
                ["3d", "السوق 3D"],
                ["top", "من الفوق"],
                ["cinema", "سينما"],
              ] as Array<[KenzCameraPreset, string]>
            ).map(([p, label]) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  kenzSound.playUiTap();
                  setCameraPreset(p);
                }}
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${
                  cameraPreset === p
                    ? "bg-amber-500 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Mobile 1-tap camera cycle */}
          <button
            type="button"
            onClick={() => {
              kenzSound.playUiTap();
              setCameraPreset((cur) =>
                cur === "3d" ? "top" : cur === "top" ? "cinema" : "3d"
              );
            }}
            className="sm:hidden p-1.5 rounded-lg bg-slate-900 border border-white/15 text-amber-300"
            title="تغيير زاوية الكاميرا"
          >
            <Camera className="w-4 h-4" />
          </button>

          {/* Mobile expand 3D table toggle */}
          <button
            type="button"
            onClick={() => {
              kenzSound.playUiTap();
              setExpand3D((v) => !v);
            }}
            className={`md:hidden p-1.5 rounded-lg border text-xs font-bold ${
              expand3D
                ? "bg-emerald-500 text-slate-950 border-emerald-300"
                : "bg-slate-900 text-slate-200 border-white/15"
            }`}
            title="تكبير الطاولة 3D"
          >
            <Eye className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !isMuted;
              setIsMuted(next);
              kenzSound.setMuted(next);
            }}
            className="p-1.5 rounded-lg bg-slate-900 border border-white/15 text-slate-200"
            title={isMuted ? "تشغيل الصوت" : "كتم الصوت"}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              kenzSound.playUiTap();
              setShowRulesModal(true);
            }}
            className="p-1.5 rounded-lg bg-slate-900 border border-amber-400/35 text-amber-300"
            title="قواعد اللعب"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsImmersive((v) => !v)}
            className="p-1.5 rounded-lg bg-slate-900 border border-white/15 text-slate-300"
            title={isImmersive ? "تصغير" : "ملء الشاشة"}
          >
            {isImmersive ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Optional ONE_PHONE Hot-Seat Switcher */}
      {devicePlayers && devicePlayers.length > 1 && onSelectPlayer && (
        <div className="flex items-center gap-1.5 px-2.5 py-1 bg-indigo-950/75 border-b border-indigo-400/25 overflow-x-auto shrink-0">
          <span className="text-[10px] font-bold text-indigo-200 shrink-0">
            بدّل اللاعب:
          </span>
          {devicePlayers.map((dp) => (
            <button
              key={dp.id}
              type="button"
              onClick={() => onSelectPlayer(dp.id)}
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                dp.id === myPlayerId
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              {dp.nickname}
            </button>
          ))}
        </div>
      )}

      {/* 2. COMPACT TOP SCOREBOARD STRIP */}
      <div className="flex items-stretch gap-1.5 px-2 py-1.5 bg-slate-950/75 border-b border-white/10 overflow-x-auto shrink-0 kenz-scroll">
        {pub.turnOrder.map((pid) => {
          const p = pub.players[pid];
          if (!p) return null;
          const isTurn = pub.activePlayerId === pid && pub.phase !== "FINISHED";
          const isMe = pid === myPlayerId;
          return (
            <div
              key={pid}
              className={`flex-1 min-w-[116px] rounded-xl px-2 py-1 border transition ${
                isTurn
                  ? "bg-amber-500/15 border-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.3)]"
                  : isMe
                    ? "bg-emerald-950/50 border-emerald-500/40"
                    : "bg-slate-900/75 border-white/10"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="flex items-center gap-1 text-[11px] font-extrabold text-white truncate">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: p.colorHex }}
                  />
                  <span className="truncate">
                    {shortName(p.name, 9)}
                    {isMe ? " (نتا)" : ""}
                  </span>
                </span>
                <span className="inline-flex items-center gap-0.5 text-xs font-black text-amber-300 shrink-0">
                  <span>👑</span>
                  <span>
                    {p.points}/{targetPoints}
                  </span>
                </span>
              </div>

              {/* Player Gems + Permanent Discounts mini row */}
              <div className="flex items-center justify-between gap-1 mt-0.5">
                <div className="flex items-center gap-0.5">
                  {GEM_COLORS.map((c) => {
                    const disc = p.discounts[c] ?? 0;
                    const tok = p.tokens[c] ?? 0;
                    if (disc === 0 && tok === 0) return null;
                    return (
                      <span
                        key={c}
                        className="inline-flex items-center px-1 rounded text-[9px] font-black border border-white/20"
                        style={{
                          backgroundColor: GEM_META[c].hex,
                          color: GEM_META[c].textHex,
                        }}
                        title={`${GEM_META[c].labelAr}: ${tok} جواهر + ${disc} تخفيض`}
                      >
                        {tok}
                        {disc > 0 ? `+${disc}` : ""}
                      </span>
                    );
                  })}
                  {(p.tokens.gold ?? 0) > 0 && (
                    <span className="inline-flex items-center px-1 rounded text-[9px] font-black bg-amber-400 text-slate-950">
                      🪙{p.tokens.gold}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[9px] font-bold shrink-0 ${
                    p.totalTokens >= 9 ? "text-rose-300" : "text-slate-400"
                  }`}
                >
                  {p.totalTokens}/10
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. MAIN STAGE: LIVE 3D VELVET BAZAAR TABLE + MOBILE-FIRST MARKET PANE */}
      <div className="kenz-stage-layout">
        {/* Live 3D Bazaar Table */}
        <div
          className={`kenz-viewport-wrap ${
            expand3D ? "kenz-viewport-expanded" : ""
          }`}
        >
          <KenzBoardCanvas
            publicData={pub}
            affordableCardIds={priv?.affordableCardIds ?? []}
            selectedGems={selectedGems}
            cameraPreset={cameraPreset}
            onTapGem3D={handleToggleGem}
            onTapCard3D={handleTapCardById}
          />

          {/* Subtle corner helper pill */}
          <div className="pointer-events-none absolute bottom-1.5 start-2 px-2 py-0.5 rounded-full bg-slate-950/70 border border-amber-400/25 text-[10px] font-bold text-amber-200/90">
            ✨ تقدر تضغط مباشرة على الجواهر أو البطاقات فـ 3D
          </div>

          {/* Floating Event Toast */}
          {toast && (
            <div className="kenz-toast pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 max-w-[92%] px-3 py-1 rounded-full bg-slate-950/90 border border-amber-400/60 text-amber-100 text-xs font-extrabold shadow-lg truncate">
              {toast.text}
            </div>
          )}
        </div>

        {/* Crisp Interactive Bazaar Market Pane */}
        <div className="kenz-market-pane">
          {/* Live 1-Line Darija Coach Banner */}
          <div
            className={`px-2.5 py-1.5 text-[11px] sm:text-xs font-extrabold border-b flex items-center justify-between gap-2 shrink-0 ${coachTone}`}
          >
            <span className="truncate">{coachText}</span>
            {pub.roundNumber > 0 && (
              <span className="text-[10px] font-bold opacity-80 shrink-0">
                دورة {pub.roundNumber}
              </span>
            )}
          </div>

          {/* Royal Patrons Strip + Filter Tabs */}
          <div className="px-2 pt-1.5 pb-1 border-b border-white/10 space-y-1.5 shrink-0 bg-slate-950/50">
            {/* Royal Patrons (شرفاء السوق) */}
            <div className="flex items-center gap-1.5 overflow-x-auto kenz-scroll pb-0.5">
              <span className="text-[10px] font-black text-amber-300 shrink-0 flex items-center gap-0.5">
                <Crown className="w-3 h-3" /> شرفاء (+3):
              </span>
              {pub.nobles.length === 0 ? (
                <span className="text-[10px] text-slate-400">توزّعو كاملين!</span>
              ) : (
                pub.nobles.map((noble) => (
                  <button
                    key={noble.id}
                    type="button"
                    onClick={() => {
                      kenzSound.playUiTap();
                      setInspectNoble(noble);
                    }}
                    className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-950/75 border border-amber-400/45 hover:border-amber-300 text-[10px] font-bold"
                  >
                    <span className="text-amber-300 font-black">👑3</span>
                    <span className="inline-flex items-center gap-0.5">
                      {GEM_COLORS.filter((c) => (noble.requirement[c] ?? 0) > 0).map(
                        (c) => {
                          const req = noble.requirement[c] ?? 0;
                          const have = myPublic?.discounts[c] ?? 0;
                          const met = have >= req;
                          return (
                            <span
                              key={c}
                              className={`inline-flex items-center px-1 rounded text-[9px] font-black ${
                                met ? "ring-1 ring-emerald-300" : ""
                              }`}
                              style={{
                                backgroundColor: GEM_META[c].hex,
                                color: GEM_META[c].textHex,
                              }}
                            >
                              {have}/{req}
                            </span>
                          );
                        }
                      )}
                    </span>
                  </button>
                ))
              )}
            </div>

            {/* Market Quick Filters */}
            <div className="flex items-center gap-1 overflow-x-auto kenz-scroll">
              {(
                [
                  ["ALL", "السوق"],
                  [
                    "AFFORDABLE",
                    affordableCount > 0 ? `متاحة ✓ (${affordableCount})` : "متاحة",
                  ],
                  ["T1", "I بداية"],
                  ["T2", "II تجارة"],
                  ["T3", "III ملكي"],
                  ["RESERVED", `🔒 محجوزة (${priv?.reserved.length ?? 0}/3)`],
                ] as Array<[MarketFilter, string]>
              ).map(([key, label]) => {
                const active = marketFilter === key;
                const highlightAff = key === "AFFORDABLE" && affordableCount > 0 && !active;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      kenzSound.playUiTap();
                      setMarketFilter(key);
                    }}
                    className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition ${
                      active
                        ? "bg-amber-400 text-slate-950 border-amber-300"
                        : highlightAff
                          ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/70"
                          : "bg-slate-900/80 text-slate-300 border-white/10 hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Merchant Cards Grid */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2.5 kenz-scroll">
            {marketFilter === "RESERVED" ? (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-black text-amber-300">
                    🔒 بطاقاتك المحجوزة ({priv?.reserved.length ?? 0}/3)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    غير نتا اللي تقدر تشريهم!
                  </span>
                </div>
                {priv && priv.reserved.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2">
                    {priv.reserved.map((card) => renderCardTile(card, true))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
                    ما حجزتي حتى بطاقة دابا. اضغط على أي بطاقة فالسوق واحجزها باش تاخد 1 🪙 ذهب جوكر!
                  </div>
                )}
              </div>
            ) : marketFilter === "AFFORDABLE" ? (
              <div>
                {affordableCount === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
                    ما كاين حتى بطاقة متاحة للشراء دابا — خذ جواهر من البنك فالأسفل!
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {[1, 2, 3].flatMap((t) =>
                      pub.market[t as CardTier]
                        .filter((c): c is KenzCard => Boolean(c && affordableSet.has(c.id)))
                        .map((c) => renderCardTile(c, false))
                    )}
                    {(priv?.reserved ?? [])
                      .filter((c) => affordableSet.has(c.id))
                      .map((c) => renderCardTile(c, true))}
                  </div>
                )}
              </div>
            ) : (
              visibleTiers.map((tier) => {
                const cards = pub.market[tier].filter((c): c is KenzCard => Boolean(c));
                const ts = TIER_STYLES[tier];
                return (
                  <section key={tier} className="space-y-1.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black ${ts.badgeBg}`}
                      >
                        {ts.labelAr}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400">
                        الكومة: {pub.deckCounts[tier]}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {cards.map((card) => renderCardTile(card, false))}
                    </div>
                  </section>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* 4. STICKY THUMB-FRIENDLY GEM BANK DOCK */}
      <footer className="kenz-velvet-bar px-2 pt-2 pb-2.5 shrink-0">
        {/* 5 Gem Chips + Wild Gold Stock */}
        <div className="grid grid-cols-6 gap-1.5 max-w-2xl mx-auto">
          {GEM_COLORS.map((color) => {
            const stock = pub.bank[color] ?? 0;
            const selQty = selectedGems[color] ?? 0;
            const myTok = priv?.tokens[color] ?? 0;
            const myDisc = priv?.discounts[color] ?? 0;
            const disabled = !isMyTurn || pub.phase !== "PLAYING" || stock <= 0;
            const meta = GEM_META[color];

            return (
              <button
                key={color}
                type="button"
                disabled={disabled}
                onClick={() => handleToggleGem(color)}
                className={`relative rounded-xl py-1.5 px-1 border flex flex-col items-center justify-center gap-0.5 transition active:scale-95 ${
                  selQty > 0
                    ? "kenz-gem-selected bg-emerald-900/90 border-amber-300"
                    : disabled
                      ? "bg-slate-900/50 border-white/10 opacity-45 cursor-not-allowed"
                      : "bg-slate-900/90 border-white/15 hover:border-amber-400/60"
                }`}
              >
                {/* Selection +1 / +2 pill */}
                {selQty > 0 && (
                  <span className="absolute -top-2 -end-1 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] shadow">
                    +{selQty}
                  </span>
                )}

                <div className="flex items-center gap-1">
                  <GemFacetIcon color={color} size={18} />
                  <span className="text-sm font-black text-white leading-none">
                    {stock}
                  </span>
                </div>

                {/* Your tokens & permanent discount */}
                <div className="text-[9px] font-bold text-slate-300 leading-none truncate max-w-full">
                  يدك:{myTok}
                  {myDisc > 0 && (
                    <span className="text-emerald-300 font-black"> -{myDisc}</span>
                  )}
                </div>

                {/* Tiny 2x hint when bank >= 4 */}
                <span className="text-[8px] font-bold text-amber-300/75 leading-none">
                  {meta.shortAr}
                </span>
              </button>
            );
          })}

          {/* Gold Joker Bank Indicator (obtained via Reserve) */}
          <div
            className="rounded-xl py-1.5 px-1 border border-amber-400/35 bg-amber-950/45 flex flex-col items-center justify-center gap-0.5"
            title="الذهب الجوكر كيتاخد ملي كتحجز بطاقة"
          >
            <div className="flex items-center gap-1">
              <GemFacetIcon color="gold" size={18} />
              <span className="text-sm font-black text-amber-300 leading-none">
                {pub.bank.gold}
              </span>
            </div>
            <div className="text-[9px] font-bold text-amber-200 leading-none">
              يدك:{priv?.tokens.gold ?? 0}
            </div>
            <span className="text-[8px] font-bold text-amber-300/80 leading-none">
              جوكر
            </span>
          </div>
        </div>

        {/* Confirm Take Gems Bar */}
        <div className="flex items-center justify-between gap-2 mt-2 max-w-2xl mx-auto">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-extrabold text-amber-200/95 truncate">
              {gemSelectionInfo.statusLabel}
            </span>
            {gemSelectionInfo.total > 0 && (
              <button
                type="button"
                onClick={() => {
                  kenzSound.playUiTap();
                  setSelectedGems({});
                }}
                className="p-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                title="مسح الاختيار"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!isMyTurn || !gemSelectionInfo.isReadyToConfirm || actionBusy}
            onClick={handleConfirmTakeGems}
            className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-black text-xs sm:text-sm transition active:scale-95 ${
              isMyTurn && gemSelectionInfo.isReadyToConfirm
                ? "bg-gradient-to-r from-emerald-400 to-amber-300 text-slate-950 shadow-[0_0_18px_rgba(52,211,153,0.55)]"
                : "bg-slate-800/85 text-slate-500 border border-white/10 cursor-not-allowed"
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>خذ الجواهر</span>
          </button>
        </div>
      </footer>

      {/* 5. 1-TAP CARD ACTION SHEET (BUY OR RESERVE) */}
      {inspectCard && (
        <div
          className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          onClick={() => setInspectCard(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-slate-950 border border-amber-400/50 p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const { card, fromReserved } = inspectCard;
              const pay = priv?.cardPaymentMap?.[card.id];
              const bonusMeta = GEM_META[card.bonus];
              const costColors = GEM_COLORS.filter((c) => (card.cost[c] ?? 0) > 0);
              const canBuyNow = Boolean(
                isMyTurn && pub.phase === "PLAYING" && pay?.canAfford
              );
              const canReserveNow = Boolean(
                isMyTurn &&
                  pub.phase === "PLAYING" &&
                  !fromReserved &&
                  priv?.canReserve
              );

              return (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black ${
                          TIER_STYLES[card.tier].badgeBg
                        }`}
                      >
                        {TIER_STYLES[card.tier].labelAr}
                        {fromReserved ? " • محجوزة" : ""}
                      </span>
                      <h3 className="text-lg font-black text-white mt-1">
                        {card.titleAr}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectCard(null)}
                      className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Reward Row */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-slate-900 border border-white/10 p-2.5 flex items-center gap-2">
                      <span className="text-xl">👑</span>
                      <div>
                        <div className="text-[10px] text-slate-400 font-bold">
                          نقاط الهيبة
                        </div>
                        <div className="text-base font-black text-amber-300">
                          +{card.points} نقطة
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-900 border border-white/10 p-2.5 flex items-center gap-2">
                      <GemFacetIcon color={card.bonus} size={24} />
                      <div>
                        <div className="text-[10px] text-slate-400 font-bold">
                          تخفيض دائم
                        </div>
                        <div className="text-sm font-black text-emerald-300">
                          +1 {bonusMeta.labelAr}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Exact Payment Breakdown (Zero Mental Math!) */}
                  <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 space-y-1.5">
                    <div className="text-xs font-extrabold text-amber-200">
                      التكلفة بالتفصيل:
                    </div>
                    {costColors.map((c) => {
                      const info = pay?.byColor[c];
                      const raw = card.cost[c] ?? 0;
                      const disc = info?.discount ?? 0;
                      const net = info?.netCost ?? raw;
                      const have = info?.haveTokens ?? 0;
                      const covered = Boolean(info?.covered);
                      return (
                        <div
                          key={c}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="flex items-center gap-1.5 font-bold text-slate-200">
                            <GemFacetIcon color={c} size={16} />
                            <span>{GEM_META[c].labelAr}</span>
                          </span>
                          <span className="flex items-center gap-1.5 font-extrabold">
                            <span className="text-slate-400">
                              الثمن {raw}
                              {disc > 0 ? ` (-${disc} تخفيض)` : ""}
                            </span>
                            <span
                              className={
                                covered ? "text-emerald-400" : "text-rose-400"
                              }
                            >
                              • عندك {have}/{net} {covered ? "✓" : ""}
                            </span>
                          </span>
                        </div>
                      );
                    })}
                    {pay && pay.goldNeeded > 0 && (
                      <div className="pt-1 border-t border-white/10 text-xs font-bold text-amber-300">
                        🪙 {pay.canAfford
                          ? `غيتستعمل ${pay.goldNeeded} ذهب جوكر لتعويض الناقص ✓`
                          : `خاصك ${pay.missingTotal} جواهر أخرى (حتى مع الذهب اللي عندك).`}
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-col gap-2 pt-1">
                    {canBuyNow && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => {
                          setInspectCard(null);
                          dispatchAction({
                            type: "BUY_CARD",
                            cardId: card.id,
                            fromReserved,
                          });
                        }}
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-300 text-slate-950 font-black text-sm shadow-lg active:scale-[0.98] flex items-center justify-center gap-2"
                      >
                        <Check className="w-5 h-5 stroke-[3]" />
                        <span>شراء البطاقة الآن</span>
                      </button>
                    )}

                    {canReserveNow && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => {
                          setInspectCard(null);
                          dispatchAction({
                            type: "RESERVE_CARD",
                            cardId: card.id,
                          });
                        }}
                        className="w-full py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/60 text-amber-200 font-extrabold text-sm hover:bg-amber-500/30 active:scale-[0.98] flex items-center justify-center gap-2"
                      >
                        <Lock className="w-4 h-4" />
                        <span>
                          حجز البطاقة ليك{" "}
                          {pub.bank.gold > 0 ? "(+1 🪙 ذهب جوكر)" : ""}
                        </span>
                      </button>
                    )}

                    {!canBuyNow && !canReserveNow && (
                      <div className="text-center text-xs font-bold text-slate-400 py-1">
                        {!isMyTurn
                          ? "تسنّى دورك باش تقدر تشري أو تحجز."
                          : fromReserved
                            ? "جمع الجواهر الناقصة باش تشري هاد البطاقة المحجوزة!"
                            : "عندك 3 بطاقات محجوزة ديجا — جمع الجواهر للشراء."}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* 6. ROYAL PATRON INSPECT POPOVER */}
      {inspectNoble && (
        <div
          className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setInspectNoble(null)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-slate-950 border border-amber-400/60 p-4 space-y-3 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-3xl">👑</div>
            <h3 className="text-lg font-black text-amber-300">
              {inspectNoble.nameAr}
            </h3>
            <p className="text-xs text-slate-300">
              {inspectNoble.titleAr} • كيعطيك{" "}
              <strong className="text-amber-200">+3 نقاط هيبة أوتوماتيكياً</strong>{" "}
              ملي تجمع هاد البطاقات (التخفيضات الدائمة):
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {GEM_COLORS.filter((c) => (inspectNoble.requirement[c] ?? 0) > 0).map(
                (c) => {
                  const req = inspectNoble.requirement[c] ?? 0;
                  const have = myPublic?.discounts[c] ?? 0;
                  return (
                    <div
                      key={c}
                      className="rounded-xl px-3 py-2 border border-white/20 flex flex-col items-center gap-1"
                      style={{ backgroundColor: `${GEM_META[c].darkHex}cc` }}
                    >
                      <GemFacetIcon color={c} size={22} />
                      <span className="text-xs font-black text-white">
                        {have}/{req}
                      </span>
                    </div>
                  );
                }
              )}
            </div>
            <button
              type="button"
              onClick={() => setInspectNoble(null)}
              className="w-full py-2 rounded-xl bg-amber-400 text-slate-950 font-black text-xs"
            >
              فهمت ✓
            </button>
          </div>
        </div>
      )}

      {/* 7. DISCARD GEMS MODAL (> 10 HAND LIMIT) */}
      {pub.phase === "DISCARD" && isMyTurn && priv && priv.mustDiscardCount > 0 && (
        <div className="fixed inset-0 z-[96] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-slate-950 border-2 border-rose-400/70 p-4 space-y-3 shadow-2xl">
            <div className="text-center">
              <div className="text-2xl">⚖️</div>
              <h3 className="text-base font-black text-rose-200">
                الحد الأقصى هو 10 جواهر فالأيد!
              </h3>
              <p className="text-xs text-slate-300 mt-1">
                اختار{" "}
                <strong className="text-amber-300">
                  {priv.mustDiscardCount} جواهر
                </strong>{" "}
                ترجعها للبنك ({totalDiscardSelected}/{priv.mustDiscardCount})
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {ALL_TOKEN_COLORS.filter((c) => (priv.tokens[c] ?? 0) > 0).map(
                (c) => {
                  const have = priv.tokens[c] ?? 0;
                  const picked = discardPick[c] ?? 0;
                  return (
                    <div
                      key={c}
                      className="rounded-xl bg-slate-900 border border-white/15 p-2 flex flex-col items-center gap-1.5"
                    >
                      <div className="flex items-center gap-1">
                        <GemFacetIcon color={c} size={18} />
                        <span className="text-xs font-black text-white">
                          عندك {have}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleDiscardGem(c, -1)}
                          className="w-7 h-7 rounded-lg bg-slate-800 text-white font-black"
                        >
                          -
                        </button>
                        <span className="text-sm font-black text-rose-300 w-4 text-center">
                          {picked}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleDiscardGem(c, 1)}
                          className="w-7 h-7 rounded-lg bg-rose-600 text-white font-black"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                }
              )}
            </div>

            <button
              type="button"
              disabled={totalDiscardSelected !== priv.mustDiscardCount || actionBusy}
              onClick={() => {
                const payload = { ...discardPick };
                setDiscardPick({});
                dispatchAction({ type: "DISCARD_GEMS", gems: payload });
              }}
              className={`w-full py-3 rounded-xl font-black text-sm ${
                totalDiscardSelected === priv.mustDiscardCount
                  ? "bg-gradient-to-r from-rose-500 to-amber-400 text-slate-950"
                  : "bg-slate-800 text-slate-500 cursor-not-allowed"
              }`}
            >
              رجّع {priv.mustDiscardCount} جواهر للبنك ✓
            </button>
          </div>
        </div>
      )}

      {/* 8. ULTRA-SIMPLE 3-LINE RULES MODAL */}
      {showRulesModal && (
        <div
          className="fixed inset-0 z-[98] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowRulesModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-slate-950 border border-amber-400/50 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-amber-300">
                💎 كيفاش تلعب كنز الجوهر 3D؟
              </h3>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs sm:text-sm text-slate-200 leading-relaxed">
              <div className="rounded-xl bg-amber-950/50 border border-amber-400/35 p-2.5">
                <strong className="text-amber-300">👑 الهدف:</strong> أول واحد
                يوصل لـ <strong>{targetPoints} نقطة هيبة</strong> (وكلشي كيكمل
                الدورة الأخيرة) كيربح!
              </div>
              <div className="rounded-xl bg-slate-900 border border-white/10 p-2.5">
                <strong className="text-emerald-300">1. خذ جواهر:</strong>{" "}
                اختار <strong>3 ألوان مختلفة</strong> أو{" "}
                <strong>2 من نفس اللون</strong> (إلا بقاو 4+ فالبنك). الحد
                الأقصى فالأيد هو 10 جواهر.
              </div>
              <div className="rounded-xl bg-slate-900 border border-white/10 p-2.5">
                <strong className="text-emerald-300">2. شري بطاقات:</strong> أي
                بطاقة تقدر تشريها كتشعل <strong>بالأخضر ✓</strong>! كل بطاقة
                كتعطيك <strong>تخفيض دائم للأبد</strong> + نقاط هيبة 👑!
              </div>
              <div className="rounded-xl bg-slate-900 border border-white/10 p-2.5">
                <strong className="text-amber-300">
                  3. احجز (+1 🪙 ذهب) والشرفاء:
                </strong>{" "}
                احجز أي بطاقة (حتى 3) باش تمنعها على خصمك وتاخد ذهب جوكر! وملي
                تجمع بطاقات الشرفاء كيجيك <strong>+3 نقاط مجاناً</strong>!
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowRulesModal(false)}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-300 text-slate-950 font-black text-sm"
            >
              يلا نبداو! 💎
            </button>
          </div>
        </div>
      )}

      {/* 9. VICTORY PODIUM OVERLAY */}
      {pub.phase === "FINISHED" && (
        <div className="fixed inset-0 z-[97] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 border-2 border-amber-400/70 p-5 space-y-4 shadow-2xl">
            <div className="text-center space-y-1">
              <div className="text-4xl">👑🏆💎</div>
              <h2 className="text-2xl font-black text-amber-300">
                سلطان كنز الجوهر!
              </h2>
              {pub.winnerId && pub.players[pub.winnerId] && (
                <p className="text-sm font-extrabold text-emerald-300">
                  {pub.players[pub.winnerId].name} تُوّج بالكنز بـ{" "}
                  {pub.players[pub.winnerId].points} نقطة هيبة!
                </p>
              )}
            </div>

            <div className="space-y-2">
              {pub.finalStandings.map((row) => (
                <div
                  key={row.id}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border ${
                    row.rank === 1
                      ? "bg-amber-500/20 border-amber-400"
                      : "bg-slate-900/90 border-white/10"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base font-black w-6 text-center">
                      {row.rank === 1
                        ? "🥇"
                        : row.rank === 2
                          ? "🥈"
                          : row.rank === 3
                            ? "🥉"
                            : "4"}
                    </span>
                    <div>
                      <div className="text-sm font-black text-white">
                        {row.name}
                      </div>
                      <div className="text-[10px] text-slate-400 font-bold">
                        {row.purchasedCount} بطاقات • {row.nobleCount} شرفاء
                      </div>
                    </div>
                  </div>
                  <div className="text-base font-black text-amber-300">
                    👑 {row.points}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-1">
              {isHost ? (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => dispatchAction({ type: "REMATCH" })}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-300 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>جولة جديدة</span>
                </button>
              ) : (
                <div className="flex-1 text-center text-xs font-bold text-slate-300 py-2">
                  في انتظار المضيف لبدء جولة جديدة...
                </div>
              )}
              <button
                type="button"
                onClick={() => setIsImmersive(false)}
                className="px-4 py-3 rounded-xl bg-slate-800 text-slate-200 font-bold text-xs border border-white/15"
              >
                تصغير
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (mounted && isImmersive && typeof document !== "undefined") {
    return createPortal(shellContent, document.body);
  }
  return shellContent;
}
