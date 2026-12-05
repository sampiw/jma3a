"use client";

import React, { useEffect, useRef, useState, use, useCallback } from "react";
import { useRouter } from "next/navigation";
import { AuthorizedGameState, GameId, DevicePlayerInfo } from "@/lib/types";
import { QRCodeModal } from "@/components/QRCodeModal";
import { PassThePhoneCurtain } from "@/components/PassThePhoneCurtain";
import { DiibCardsGameView } from "@/components/games/DiibCardsGameView";
import { DiibCardsCharacters } from "@/components/games/diib-cards/DiibCardsCharacters";
import { DEFAULT_DIIB_CARD_CHARACTERS, DIIB_CARD_CHARACTERS, parseDiibCardsCharacters, requiredDiibCardsPlayers, type DiibCardsCharacters as Characters } from "@/games/diib-cards/characters";
import { TaxiFare3DGameView } from "@/components/games/TaxiFare3DGameView";
import { Rami3DGameView } from "@/components/games/rami3d/Rami3DGameView";
import { Hez23DGameView } from "@/components/games/hez23d/Hez23DGameView";
import { Domino3DGameView } from "@/components/games/domino3d/Domino3DGameView";
import { Qasr3DGameView } from "@/components/games/qasr3d/Qasr3DGameView";
import { Ronda3DGameView } from "@/components/games/ronda3d/Ronda3DGameView";
import { Qafila3DGameView } from "@/components/games/qafila3d/Qafila3DGameView";
import dynamic from "next/dynamic";
import { Simsar3DGameView } from "@/components/games/Simsar3DGameView";
import { Ksida3DGameView } from "@/components/games/Ksida3DGameView";
import { DibGameView } from "@/components/games/DibGameView";
import { DibNightTimer } from "@/components/games/DibNightTimer";
import { SplatGameView } from "@/components/games/splat3d/SplatGameView";
import { Dib3DGameView } from "@/components/games/Dib3DGameView";
import { GhammadaGameView } from "@/components/games/GhammadaGameView";
import { IntrusGameView } from "@/components/games/IntrusGameView";
import { ChkonFinaGameView } from "@/components/games/ChkonFinaGameView";
import { MettelhaGameView } from "@/components/games/MettelhaGameView";
import { Mamnou3GameView } from "@/components/games/Mamnou3GameView";
import { MissionSirriyaGameView } from "@/components/games/MissionSirriyaGameView";
import { getRecommendedRoleDistribution } from "@/games/dib/engine";
import { sound } from "@/lib/sound";
import {
  QrCode,
  Copy,
  Users,
  Play,
  RotateCcw,
  Sparkles,
  Crown,
  Volume2,
  VolumeX,
  Plus,
  ArrowRightLeft,
  X,
  AlertCircle,
  Settings2,
  Lock,
  Eye,
  Trash2,
  Maximize,
  Minimize,
} from "lucide-react";

const MoulGame = dynamic(() => import("@/components/games/simsar3d/MoulGame"), { ssr: false });

// Active flagship games: RONDA ROYALE 3D, RAMI 71 3D, HEZ 2 3D, DOMINO 3D, QASR 3D, QAFILA 3D, TAXI FARE 3D, SIMSAR ROYALE 3D, KSIDA ROYAL 3D, DIIB CARDS, PROTOCOL CARBON 3D, DIB 3D, Ghammada 3D & Classic DIB
const ACTIVE_GAMES: GameId[] = [
  "ronda3d",
  "rami3d",
  "hez23d",
  "domino3d",
  "qasr3d",
  "qafila3d",
  "taxifare3d",
  "simsar3d",
  "ksida3d",
  "diib-cards",
  "carbon3d",
  "dib3d",
  "ghammada",
  "dib",
];

const GAME_NAMES: Record<GameId, string> = {
  rami3d: "رامي 71 المغربي 3D: تهبيطة القهوة 🃏🔥👑",
  domino3d: "الدومينو المغربي 3D: قهوة الدومينو 🎲🫖👑",
  hez23d: "هز 2 الملكية 3D: كارطة الحومة 🃏🔥👑",
  ronda3d: "روندا رويال 3D: كارطة القهوة 🃏🫖👑",
  qasr3d: "قصر المتاهة 3D: تحدي الجدران 🏰🧱👑",
  qafila3d: "قافلة الأطلس 3D: إمبراطورية القوافل 🐪🏰👑",
  taxifare3d: "طاكسي مهبول 3D: حرب الكليان 🚕🙋‍♂️💸",
  simsar3d: "سمسار رويال 3D: إمبراطورية الهمزة 🎲🏨💸",
  ksida3d: "كسيدة رويال 3D: حرب الطاكسيات 🚕💥🩴",
  "diib-cards": "DIIB CARDS: كوارط الذيب 🃏👑",
  carbon3d: "سبلات 3D: صباغة المدينة 🎨🔥",
  dib3d: "الذيب 3D: الدرب المظلم 🐺🔪",
  ghammada: "غمّيضة 3D (Prop Hunt) 📦🔨",
  dib: "الذيب الكلاسيكي (DIB) 🐺",
  intrus: "الدخيل (L'Intrus)",
  "chkon-fina": "شكون فينا؟",
  mettelha: "مثلها (Mettelha)",
  mamnou3: "ممنوع (Mamnou3)",
  "mission-sirriya": "مهمة سرية",
};

export default function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const resolvedParams = use(params);
  const roomCode = resolvedParams.code.toUpperCase();
  const router = useRouter();

  const [gameState, setGameState] = useState<AuthorizedGameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [qrOpen, setQrOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  // Modals state
  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  const [addLocalModalOpen, setAddLocalModalOpen] = useState(false);
  const [rolesModalOpen, setRolesModalOpen] = useState(false);
  const [savingRoles, setSavingRoles] = useState(false);
  const [diibCharactersDraft, setDiibCharactersDraft] = useState<Characters | null>(null);
  const [diibSaving, setDiibSaving] = useState(false);
  const [savingSimsarMode, setSavingSimsarMode] = useState(false);
  const [diibStarting, setDiibStarting] = useState(false);
  const [diibCharactersError, setDiibCharactersError] = useState("");
  const [rolesError, setRolesError] = useState("");
  const [localPlayerNick, setLocalPlayerNick] = useState("");
  const [actionError, setActionError] = useState("");

  // Multi-player per device local switching state
  const [activeLocalPlayerId, setActiveLocalPlayerId] = useState<string>("");
  const [isLocalPrivacyLocked, setIsLocalPrivacyLocked] = useState(false);

  // Custom roles setup state for DIB
  const [customRoles, setCustomRoles] = useState<{
    wolf: number;
    seer: number;
    witch: number;
    hunter: number;
  }>({
    wolf: 1,
    seer: 1,
    witch: 0,
    hunter: 0,
  });

  // Fullscreen Mode for mobile & web
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    sound.playCardFlip();
    try {
      if (!document.fullscreenElement) {
        const docEl = document.documentElement as any;
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen();
        } else if (docEl.webkitRequestFullscreen) {
          await docEl.webkitRequestFullscreen();
        }
      } else {
        const doc = document as any;
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      }
    } catch (err) {
      console.warn("Fullscreen toggle failed:", err);
    }
  };

  const stateRequests = useRef({ sent: 0, applied: 0 });
  const fetchState = useCallback(async () => {
    const requestId = ++stateRequests.current.sent;
    try {
      const res = await fetch(`/api/rooms/${roomCode}/state`, { cache: "no-store" });
      const data = await res.json();
      if (data.success && data.state && requestId > stateRequests.current.applied) {
        stateRequests.current.applied = requestId;
        setGameState(data.state);
      }
      setLoading(false);
    } catch {
      setLoading(false);
    }
  }, [roomCode]);

  useEffect(() => {
    fetchState();

    // SSE Realtime Subscription
    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource(`/api/rooms/${roomCode}/stream`);
      eventSource.onmessage = () => {
        fetchState();
      };
      eventSource.addEventListener("ROOM_UPDATED", () => fetchState());
      eventSource.addEventListener("PLAYER_JOINED", () => fetchState());
      eventSource.addEventListener("PLAYER_LEFT", () => fetchState());
      eventSource.addEventListener("GAME_STARTED", () => fetchState());
      eventSource.addEventListener("STATE_CHANGED", () => fetchState());
      eventSource.addEventListener("PASS_THE_PHONE_STEP", () => fetchState());
      eventSource.addEventListener("GAME_SWITCHED", () => fetchState());
      eventSource.addEventListener("SETTINGS_UPDATED", () => fetchState());
    } catch {}

    // Fast polling fallback every 1s for smooth 3D & realtime sync
    const pollInterval = setInterval(fetchState, 1000);

    return () => {
      clearInterval(pollInterval);
      if (eventSource) eventSource.close();
    };
  }, [roomCode, fetchState]);

  // Auto-sync active local player ID when passing phone (Relay turn or Pass-The-Phone curtain)
  useEffect(() => {
    const devPlayers = gameState?.devicePlayers || (gameState?.player ? [gameState.player] : []);

    const gameData = gameState?.room?.gameView?.publicData;
    const shooterId = gameData?.phase === "REACTION_QUEUE" ? gameData.currentShooterId : undefined;
    if (typeof shooterId === "string" && devPlayers.some((p) => p.id === shooterId)) {
      if (activeLocalPlayerId !== shooterId) setActiveLocalPlayerId(shooterId);
      return;
    }

    // 1. Check DIB One-Phone relay turn or Diib Cards dealRelay turn
    const relayTurnId =
      (gameState?.room?.gameView?.publicData as any)?.relay?.currentTurnPlayerId ||
      (gameState?.room?.gameView?.publicData as any)?.dealRelay?.currentPlayerId;
    if (relayTurnId && devPlayers.some((p) => p.id === relayTurnId)) {
      if (activeLocalPlayerId !== relayTurnId) {
        setActiveLocalPlayerId(relayTurnId);
      }
      return;
    }

    // 2. Check passThePhone turn (e.g. ROLE_REVEAL)
    const passPlayerId = gameState?.passThePhone?.currentPlayerId;
    if (passPlayerId && devPlayers.some((p) => p.id === passPlayerId)) {
      if (activeLocalPlayerId !== passPlayerId) {
        setActiveLocalPlayerId(passPlayerId);
      }
      return;
    }

    // 3. Fallback: ensure activeLocalPlayerId is valid
    if (devPlayers.length > 0) {
      if (!activeLocalPlayerId || !devPlayers.some((p) => p.id === activeLocalPlayerId)) {
        setActiveLocalPlayerId(devPlayers[0].id);
      }
    } else if (gameState?.player && !activeLocalPlayerId) {
      setActiveLocalPlayerId(gameState.player.id);
    }
  }, [
    gameState?.room?.selectedGameId,
    gameState?.room?.gameView?.publicData.phase,
    gameState?.room?.gameView?.publicData.currentShooterId,
    (gameState?.room?.gameView?.publicData as any)?.relay?.currentTurnPlayerId,
    gameState?.passThePhone?.currentPlayerId,
    gameState?.devicePlayers,
    gameState?.player,
    activeLocalPlayerId,
  ]);

  // Take a snapshot when opening: polling must never overwrite an in-progress draft.
  const handleOpenCustomRoles = () => {
    if (gameState?.room) {
      const currentSettings = (gameState.room.settings.gameSettings as any)?.customRoles;
      if (currentSettings) {
        setCustomRoles({
          wolf: currentSettings.wolf ?? 1,
          seer: currentSettings.seer ?? 1,
          witch: currentSettings.witch ?? 0,
          hunter: currentSettings.hunter ?? 0,
        });
      } else {
        const count = gameState.room.players.length;
        const dist = getRecommendedRoleDistribution(count);
        setCustomRoles({
          wolf: dist.wolf,
          seer: dist.seer,
          witch: dist.witch,
          hunter: dist.hunter,
        });
      }
    }
    setRolesError("");
    setRolesModalOpen(true);
  };

  const toggleSound = () => {
    sound.isMuted = !isMuted;
    setIsMuted(!isMuted);
    if (isMuted) sound.playCardFlip();
  };

  const handleCopyLink = async () => {
    sound.playCardFlip();
    const url = `${window.location.origin}/join/${roomCode}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleStartGame = async () => {
    const isDiibCards = gameState?.room.selectedGameId === "diib-cards";
    if (savingSimsarMode) return;
    if (isDiibCards && (diibSaving || diibStarting || diibCharactersDraft)) return;
    if (isDiibCards) setDiibStarting(true);
    sound.playCardFlip();
    setActionError("");
    try {
      const res = await fetch(`/api/rooms/${roomCode}/start`, { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setActionError(data.error || "تعذر بدء اللعبة");
      } else {
        fetchState();
      }
    } catch {
      setActionError("خطأ فالشبكة");
    } finally {
      if (isDiibCards) setDiibStarting(false);
    }
  };

  const handleSwitchGame = async (newGameId: GameId) => {
    setDiibCharactersDraft(null);
    setDiibCharactersError("");
    sound.playCardFlip();
    setSwitchModalOpen(false);
    try {
      await fetch(`/api/rooms/${roomCode}/switch-game`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newGameId }),
      });
      fetchState();
    } catch {}
  };

  const handleAddLocalPlayer = async () => {
    if (!localPlayerNick.trim()) return;
    sound.playCardFlip();
    setAddLocalModalOpen(false);
    try {
      const res = await fetch(`/api/rooms/${roomCode}/local-player`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: localPlayerNick.trim(),
          avatarSeed: "avatar_" + Math.floor(Math.random() * 8 + 1),
        }),
      });
      const data = await res.json();
      if (data.success && data.player) {
        setActiveLocalPlayerId(data.player.id);
      }
      setLocalPlayerNick("");
      fetchState();
    } catch {}
  };

  const handleRemovePlayer = async (playerIdToRemove: string) => {
    sound.playCardFlip();
    try {
      const res = await fetch(`/api/rooms/${roomCode}/remove-player`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId: playerIdToRemove }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setActionError(data.error || "تعذر إزالة اللاعب");
      } else {
        fetchState();
      }
    } catch {
      setActionError("خطأ فالشبكة");
    }
  };

  const handleSaveCustomRoles = async () => {
    if (savingRoles) return;
    sound.playCardFlip();
    setSavingRoles(true);
    setRolesError("");
    try {
      const res = await fetch(`/api/rooms/${roomCode}/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameSettings: {
            customRoles,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setRolesError(data.error || "تعذر حفظ التشكيلة");
        return;
      }
      await fetchState();
      setRolesModalOpen(false);
    } catch {
      setRolesError("خطأ فالشبكة. حاول تحفظ مرة أخرى.");
    } finally {
      setSavingRoles(false);
    }
  };

  const handleGameAction = async (action: any, targetPlayerId?: string) => {
    const isSilentAutoTick =
      action.type === "NIGHT_TIMER_EXPIRED" ||
      action.type === "BOT_STEP" ||
      action.type === "FINALIZE_AUCTION" ||
      action.type === "FINALIZE_MINIGAME" ||
      action.type === "SYNC_CHECKPOINT";
    if (
      !isSilentAutoTick &&
      gameState?.room.selectedGameId !== "qafila3d" &&
      gameState?.room.selectedGameId !== "qasr3d" &&
      gameState?.room.selectedGameId !== "ronda3d" &&
      gameState?.room.selectedGameId !== "rami3d" &&
      gameState?.room.selectedGameId !== "hez23d" &&
      gameState?.room.selectedGameId !== "domino3d"
    )
      sound.playCardFlip();
    const actorId = targetPlayerId || activeLocalPlayerId || gameState?.player?.id;
    try {
      const res = await fetch(`/api/rooms/${roomCode}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, targetPlayerId: actorId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (!isSilentAutoTick) {
          setActionError(data.error || "تعذر تنفيذ الحركة");
        }
        await fetchState();
        return false;
      }
      setActionError("");
      await fetchState();
      return true;
    } catch {
      if (!isSilentAutoTick) setActionError("خطأ فالشبكة. حاول مرة أخرى.");
      return false;
    }
  };

  const handlePassStep = async () => {
    try {
      await fetch(`/api/rooms/${roomCode}/pass-step`, { method: "POST" });
      fetchState();
    } catch {}
  };

  if (loading || !gameState) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-jma3a-gold border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-jma3a-muted">جاري تحميل حالة الغرفة...</p>
        </div>
      </div>
    );
  }

  const { room, player, passThePhone } = gameState;
  const isHost = Boolean(player?.isHost);
  const isOnePhone = room.settings.interactionMode === "ONE_PHONE";
  const isLobby = room.status === "LOBBY";
  const isDiibCards = room.selectedGameId === "diib-cards";
  const savedDiibCharacters = parseDiibCardsCharacters(room.settings.gameSettings?.customRoles) ?? DEFAULT_DIIB_CARD_CHARACTERS;
  const shownDiibCharacters = diibCharactersDraft ?? savedDiibCharacters;
  const diibMinimum = requiredDiibCardsPlayers(savedDiibCharacters);
  const canStartDiib = !diibSaving && !diibStarting && !diibCharactersDraft && room.players.length >= diibMinimum;

  const editDiibCharacters = (next: Characters | null) => {
    setDiibCharactersError("");
    setDiibCharactersDraft(next && DIIB_CARD_CHARACTERS.some(role => next[role] !== savedDiibCharacters[role]) ? next : null);
  };

  const saveDiibCharacters = async () => {
    if (!diibCharactersDraft || diibSaving || diibStarting) return;
    setDiibSaving(true);
    setDiibCharactersError("");
    try {
      const res = await fetch(`/api/rooms/${roomCode}/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameSettings: { customRoles: diibCharactersDraft } }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setDiibCharactersError(data.error || "ما تحفظوش الشخصيات. عاود جرّب.");
        return;
      }
      await fetchState();
      setDiibCharactersDraft(null);
    } catch {
      setDiibCharactersError("ما تحفظوش الشخصيات. عاود جرّب.");
    } finally {
      setDiibSaving(false);
    }
  };

  // Device-scoped players
  const myDevicePlayers: DevicePlayerInfo[] =
    gameState.devicePlayers ||
    (player ? [{ ...player, privateView: gameState.privateView }] : []);

  // In One-Phone mode (relay or passThePhone), automatically focus the player whose turn it is
  const relayTurnPlayerId =
    (gameState.room?.gameView?.publicData as any)?.relay?.currentTurnPlayerId ||
    (gameState.room?.gameView?.publicData as any)?.dealRelay?.currentPlayerId;
  const diibCardsManagerId =
    room.selectedGameId === "diib-cards"
      ? ((gameState.room?.gameView?.publicData as any)?.managerId as string | undefined)
      : undefined;
  const passCurtainPlayerId = gameState.passThePhone?.currentPlayerId;
  const hunterTurnPlayerId = room.gameView?.phase === "REACTION_QUEUE"
    ? room.gameView.publicData.currentShooterId : undefined;
  const activeTurnPlayerId =
    (typeof hunterTurnPlayerId === "string" && myDevicePlayers.some((p) => p.id === hunterTurnPlayerId))
      ? hunterTurnPlayerId
      : (relayTurnPlayerId && myDevicePlayers.some((p) => p.id === relayTurnPlayerId))
      ? relayTurnPlayerId
      : (passCurtainPlayerId && myDevicePlayers.some((p) => p.id === passCurtainPlayerId))
      ? passCurtainPlayerId
      : (isOnePhone && diibCardsManagerId && myDevicePlayers.some((p) => p.id === diibCardsManagerId))
      ? diibCardsManagerId
      : null;

  const currentActivePlayerId =
    (isOnePhone && activeTurnPlayerId)
      ? activeTurnPlayerId
      : (activeLocalPlayerId && myDevicePlayers.some((p) => p.id === activeLocalPlayerId)
          ? activeLocalPlayerId
          : myDevicePlayers[0]?.id);

  const activeLocalPlayer =
    myDevicePlayers.find((p) => p.id === currentActivePlayerId) || myDevicePlayers[0];
  const activePlayerView = activeLocalPlayer?.privateView || gameState.privateView;

  return (
    <div className="flex flex-col min-h-screen">
      {/* Room Header */}
      <header className="w-full border-b border-jma3a-border/40 bg-jma3a-dark/90 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => router.push("/")}
              className="font-black text-jma3a-gold text-base sm:text-lg tracking-wider px-2.5 py-1 rounded-xl bg-jma3a-surface border border-jma3a-border hover:border-jma3a-gold whitespace-nowrap shrink-0"
            >
              JMA3A
            </button>

            {/* Room Code Badge */}
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-jma3a-card border border-jma3a-border whitespace-nowrap shrink-0">
              <span className="text-[11px] text-jma3a-muted">كود:</span>
              <span
                dir="ltr"
                className="font-mono font-black text-jma3a-gold text-xs sm:text-sm tracking-wider whitespace-nowrap"
              >
                {room.code}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={handleCopyLink}
              className="p-2 rounded-xl bg-jma3a-surface hover:bg-jma3a-border text-jma3a-sand text-xs font-semibold flex items-center gap-1.5 border border-jma3a-border"
              title="نسخ الرابط"
            >
              <Copy className="w-4 h-4 text-jma3a-gold" />
              <span className="hidden sm:inline">{copied ? "تم النسخ!" : "نسخ الرابط"}</span>
            </button>

            <button
              onClick={() => setQrOpen(true)}
              className="p-2 rounded-xl bg-jma3a-surface hover:bg-jma3a-border text-jma3a-sand border border-jma3a-border"
              title="عرض QR Code"
            >
              <QrCode className="w-4 h-4 text-jma3a-gold" />
            </button>

            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-xl bg-jma3a-surface hover:bg-jma3a-border text-jma3a-sand border border-jma3a-border transition-colors"
              title={isFullscreen ? "الخروج من ملء الشاشة" : "ملء الشاشة 📱⚡"}
            >
              {isFullscreen ? (
                <Minimize className="w-4 h-4 text-jma3a-gold" />
              ) : (
                <Maximize className="w-4 h-4 text-jma3a-gold" />
              )}
            </button>

            <button
              onClick={toggleSound}
              className="p-2 rounded-xl bg-jma3a-surface hover:bg-jma3a-border text-jma3a-sand border border-jma3a-border"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-jma3a-gold" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Body */}
      <main className="flex-1 max-w-4xl mx-auto w-full p-3 sm:p-4 flex flex-col justify-between">
        {/* Device-Local Multi-Player Switcher Header (When 2+ players share this phone) */}
        {myDevicePlayers.length > 1 && (
          <div className="mb-3 sm:mb-4 p-3 rounded-2xl bg-gradient-to-r from-jma3a-surface to-jma3a-card border border-jma3a-gold/30 flex flex-col sm:flex-row items-center justify-between gap-2 shadow-lg animate-fade-in">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-jma3a-gold shrink-0" />
              <span className="text-xs text-jma3a-sand font-bold">
                هاد التليفون كيقسموه {myDevicePlayers.length} لاعبين:
              </span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5">
              {myDevicePlayers.map((dp) => {
                const isActive = dp.id === currentActivePlayerId;
                const isDiibCards = room.selectedGameId === "diib-cards";
                const isDiibManager = Boolean(
                  isDiibCards && diibCardsManagerId && dp.id === diibCardsManagerId
                );
                const isPreDealPhase = Boolean(
                  isDiibCards && room.gameView?.phase === "MANAGER_SELECT"
                );
                const pubAlive = (room.gameView?.publicData as any)?.alivePlayerIds as string[] | undefined;
                const isAlive =
                  isLobby ||
                  isDiibManager ||
                  isPreDealPhase ||
                  (dp.privateView?.privateData?.isAlive !== false &&
                    (!pubAlive || pubAlive.includes(dp.id)));

                return (
                  <button
                    key={dp.id}
                    onClick={() => {
                      if (activeLocalPlayerId !== dp.id) {
                        sound.playCardFlip();
                        setActiveLocalPlayerId(dp.id);
                        if (!isLobby) {
                          setIsLocalPrivacyLocked(true);
                        }
                      }
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      isDiibManager
                        ? isActive
                          ? "bg-amber-400 text-jma3a-dark shadow-md"
                          : "bg-amber-950/55 text-amber-200 hover:bg-amber-900/60 border border-amber-400/50"
                        : !isAlive
                        ? isActive
                          ? "bg-rose-950/80 text-rose-300 border border-rose-500/50 shadow-md"
                          : "bg-rose-950/30 text-rose-300/60 hover:bg-rose-950/50 border border-rose-900/30 line-through"
                        : isActive
                        ? "bg-jma3a-gold text-jma3a-dark shadow-md"
                        : "bg-jma3a-surface/80 text-jma3a-sand hover:bg-jma3a-border border border-jma3a-border"
                    }`}
                  >
                    {isDiibManager ? <span>👑</span> : !isAlive ? <span>💀</span> : null}
                    <span className={!isAlive ? "line-through" : ""}>{dp.nickname}</span>
                    {isActive && (
                      <span className="text-[10px]">
                        {isDiibManager
                          ? "👈 المانيجر"
                          : isAlive
                          ? "👈 نوبتك دابا"
                          : "(مقصى 💀)"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* VIEW 1: LOBBY */}
        {isLobby && (
          <div className="max-w-md mx-auto w-full py-4 text-right animate-fadeIn">
            {/* Game Badge Banner */}
            <div className="p-5 rounded-3xl bg-gradient-to-br from-jma3a-surface to-jma3a-card border border-jma3a-border mb-6 text-center shadow-2xl relative overflow-hidden">
              <span className="text-[11px] text-jma3a-muted block mb-1">اللعبة المختارة دابا</span>
              <h2 className="text-2xl font-black text-jma3a-gold mb-3">{GAME_NAMES[room.selectedGameId]}</h2>

              <div className="flex flex-wrap justify-center gap-2">
                {isHost && ACTIVE_GAMES.length > 1 && (
                  <button
                    onClick={() => setSwitchModalOpen(true)}
                    className="px-3.5 py-2 rounded-xl bg-jma3a-surface hover:bg-jma3a-border border border-jma3a-border text-xs font-bold text-jma3a-sand flex items-center gap-1.5 transition-all"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5 text-jma3a-gold" />
                    <span>بدلو اللعبة</span>
                  </button>
                )}

                {/* DIB Custom Characters Button */}
                {isHost && room.selectedGameId === "dib" && (
                  <button
                    onClick={handleOpenCustomRoles}
                    className="px-3.5 py-2 rounded-xl bg-jma3a-surface hover:bg-jma3a-border border border-jma3a-border text-xs font-bold text-jma3a-sand flex items-center gap-1.5 transition-all"
                  >
                    <Settings2 className="w-3.5 h-3.5 text-jma3a-gold" />
                    <span>تعديل الشخصيات 🐺🔮</span>
                  </button>
                )}

                <button
                  onClick={() => setQrOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-jma3a-surface hover:bg-jma3a-border border border-jma3a-border text-xs font-bold text-jma3a-sand flex items-center gap-1.5"
                >
                  <QrCode className="w-3.5 h-3.5 text-jma3a-gold" />
                  <span>عرض QR</span>
                </button>
              </div>

              {/* Ronda Royale 3D Quick Settings in Lobby */}
              {room.selectedGameId === "ronda3d" && (
                <div className="mt-4 pt-3.5 border-t border-jma3a-border/50 space-y-2.5">
                  <span className="text-[11px] text-amber-300 font-bold block">
                    إعدادات روندا رويال 3D (3 أنماط لعب × خصوم 3D كيشوفو فـ عينيك 🃏):
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { gameStyle: "CLASSIC", defaultScore: 21, label: "🫖 القهوة الأصيلة" },
                        { gameStyle: "ROYAL_STAKES", defaultScore: 41, label: "👑 السلاطين ×2" },
                        { gameStyle: "ESTE_KNOCKOUT", defaultScore: 11, label: "🔥 تحدي الإيستي" },
                      ] as const
                    ).map((opt) => {
                      const curStyle =
                        ((room.settings.gameSettings as any)?.gameStyle as string) || "CLASSIC";
                      const active = curStyle === opt.gameStyle;
                      return (
                        <button
                          key={opt.gameStyle}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  gameStyle: opt.gameStyle,
                                  targetScore: opt.defaultScore,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-2 px-1.5 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-amber-950/90 border-amber-400 text-amber-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { targetPlayers: 2, label: "⚔️ فردي 1 ضد 1 (2P)" },
                        { targetPlayers: 4, label: "🤝 فرق 2 ضد 2 (4P)" },
                      ] as const
                    ).map((opt) => {
                      const curTarget =
                        Number((room.settings.gameSettings as any)?.targetPlayers) || 2;
                      const active = curTarget === opt.targetPlayers;
                      return (
                        <button
                          key={opt.targetPlayers}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  targetPlayers: opt.targetPlayers,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all ${
                            active
                              ? "bg-emerald-950/90 border-emerald-400 text-emerald-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { targetScore: 11, label: "⚡ خاطفة (11 ن)" },
                        { targetScore: 21, label: "🫖 سريعة (21 ن)" },
                        { targetScore: 41, label: "👑 ملكية (41 ن)" },
                      ] as const
                    ).map((opt) => {
                      const curScore =
                        Number((room.settings.gameSettings as any)?.targetScore) || 21;
                      const active = curScore === opt.targetScore;
                      return (
                        <button
                          key={opt.targetScore}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  targetScore: opt.targetScore,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-1.5 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-amber-950/90 border-amber-400 text-amber-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { botDifficulty: "SMART", label: "🧠 بوت ذكي" },
                        { botDifficulty: "GRANDMASTER", label: "🔥 بوت معلم الكارطة" },
                      ] as const
                    ).map((opt) => {
                      const curDiff =
                        ((room.settings.gameSettings as any)?.botDifficulty as string) || "SMART";
                      const active = curDiff === opt.botDifficulty;
                      return (
                        <button
                          key={opt.botDifficulty}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  botDifficulty: opt.botDifficulty,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-rose-950/90 border-rose-400 text-rose-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { botFill: true, label: "🤖 تعبئة المقاعد بالبوتات الذكية" },
                        { botFill: false, label: "👥 اللاعبين البشر فقط (2–4)" },
                      ] as const
                    ).map((opt) => {
                      const curBotFill =
                        typeof (room.settings.gameSettings as any)?.botFill === "boolean"
                          ? Boolean((room.settings.gameSettings as any).botFill)
                          : true;
                      const active = curBotFill === opt.botFill;
                      return (
                        <button
                          key={String(opt.botFill)}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  botFill: opt.botFill,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-emerald-950/90 border-emerald-400 text-emerald-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Rami 71 3D Quick Settings in Lobby */}
              {room.selectedGameId === "rami3d" && (
                <div className="mt-4 pt-3.5 border-t border-jma3a-border/50 space-y-2.5">
                  <span className="text-[11px] text-amber-300 font-bold block">
                    إعدادات رامي 71 المغربي 3D (108 أوراق + 4 جوكر × تهبيطة القهوة 🃏):
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { openingThreshold: 71, label: "🔥 تهبيطة 71 الأصيلة" },
                        { openingThreshold: 51, label: "⚡ تهبيطة 51 سريعة" },
                      ] as const
                    ).map((opt) => {
                      const curThreshold =
                        Number((room.settings.gameSettings as any)?.openingThreshold) || 71;
                      const active = curThreshold === opt.openingThreshold;
                      return (
                        <button
                          key={opt.openingThreshold}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  openingThreshold: opt.openingThreshold,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all ${
                            active
                              ? "bg-rose-950/90 border-rose-400 text-rose-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { escalatingThreshold: false, label: "🔒 عتبة التهبيطة ثابتة" },
                        { escalatingThreshold: true, label: "📈 تصاعدية (كتطلع مع كل لاعب)" },
                      ] as const
                    ).map((opt) => {
                      const curEsc = Boolean(
                        (room.settings.gameSettings as any)?.escalatingThreshold
                      );
                      const active = curEsc === opt.escalatingThreshold;
                      return (
                        <button
                          key={String(opt.escalatingThreshold)}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  escalatingThreshold: opt.escalatingThreshold,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-amber-950/90 border-amber-400 text-amber-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { targetPlayers: 2, label: "⚔️ ثنائي (2)" },
                        { targetPlayers: 3, label: "🔱 ثلاثي (3)" },
                        { targetPlayers: 4, label: "👑 رباعي (4)" },
                      ] as const
                    ).map((opt) => {
                      const curTarget =
                        Number((room.settings.gameSettings as any)?.targetPlayers) || 2;
                      const active = curTarget === opt.targetPlayers;
                      return (
                        <button
                          key={opt.targetPlayers}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  targetPlayers: opt.targetPlayers,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-emerald-950/90 border-emerald-400 text-emerald-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { targetRounds: 1, label: "⚡ جولة وحدة سريعة" },
                        { targetRounds: 3, label: "👑 سهرة 3 جولات" },
                      ] as const
                    ).map((opt) => {
                      const curRounds =
                        Number((room.settings.gameSettings as any)?.targetRounds) || 1;
                      const active = curRounds === opt.targetRounds;
                      return (
                        <button
                          key={opt.targetRounds}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  targetRounds: opt.targetRounds,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-indigo-950/90 border-indigo-400 text-indigo-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { botDifficulty: "SMART", label: "🧠 بوت ذكي" },
                        { botDifficulty: "GRANDMASTER", label: "🔥 بوت معلم رامي" },
                      ] as const
                    ).map((opt) => {
                      const curDiff =
                        ((room.settings.gameSettings as any)?.botDifficulty as string) || "SMART";
                      const active = curDiff === opt.botDifficulty;
                      return (
                        <button
                          key={opt.botDifficulty}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  botDifficulty: opt.botDifficulty,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-rose-950/90 border-rose-400 text-rose-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { botFill: true, label: "🤖 تعبئة المقاعد بالبوتات الذكية" },
                        { botFill: false, label: "👥 اللاعبين البشر فقط (2–4)" },
                      ] as const
                    ).map((opt) => {
                      const curBotFill =
                        typeof (room.settings.gameSettings as any)?.botFill === "boolean"
                          ? Boolean((room.settings.gameSettings as any).botFill)
                          : true;
                      const active = curBotFill === opt.botFill;
                      return (
                        <button
                          key={String(opt.botFill)}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  botFill: opt.botFill,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-emerald-950/90 border-emerald-400 text-emerald-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Hez 2 3D Quick Settings in Lobby */}
              {room.selectedGameId === "hez23d" && (
                <div className="mt-4 pt-3.5 border-t border-jma3a-border/50 space-y-2.5">
                  <span className="text-[11px] text-amber-300 font-bold block">
                    إعدادات هز 2 الملكية 3D (2–4 لاعبين — كلاسيك أو هز 2 ناري 🔥):
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { gameStyle: "CLASSIC", label: "🃏 هز 2 الأصيلة (2/1/7)" },
                        { gameStyle: "NAR_CHAOS", label: "🔥 هز 2 ناري (+10/+12)" },
                      ] as const
                    ).map((opt) => {
                      const curStyle =
                        ((room.settings.gameSettings as any)?.gameStyle as string) || "CLASSIC";
                      const active = curStyle === opt.gameStyle;
                      return (
                        <button
                          key={opt.gameStyle}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  gameStyle: opt.gameStyle,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all ${
                            active
                              ? "bg-amber-950/90 border-amber-400 text-amber-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { targetPlayers: 2, label: "⚔️ ثنائي (2)" },
                        { targetPlayers: 3, label: "🔱 ثلاثي (3)" },
                        { targetPlayers: 4, label: "👑 رباعي (4)" },
                      ] as const
                    ).map((opt) => {
                      const curTarget =
                        Number((room.settings.gameSettings as any)?.targetPlayers) || 2;
                      const active = curTarget === opt.targetPlayers;
                      return (
                        <button
                          key={opt.targetPlayers}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  targetPlayers: opt.targetPlayers,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-emerald-950/90 border-emerald-400 text-emerald-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { targetWins: 1, label: "⚡ جولة وحدة سريعة" },
                        { targetWins: 3, label: "👑 الأفضل من 3 جولات" },
                      ] as const
                    ).map((opt) => {
                      const curWins =
                        Number((room.settings.gameSettings as any)?.targetWins) || 1;
                      const active = curWins === opt.targetWins;
                      return (
                        <button
                          key={opt.targetWins}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  targetWins: opt.targetWins,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-rose-950/90 border-rose-400 text-rose-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { botDifficulty: "SMART", label: "🧠 بوت ذكي" },
                        { botDifficulty: "GRANDMASTER", label: "🔥 بوت معلم هز 2" },
                      ] as const
                    ).map((opt) => {
                      const curDiff =
                        ((room.settings.gameSettings as any)?.botDifficulty as string) || "SMART";
                      const active = curDiff === opt.botDifficulty;
                      return (
                        <button
                          key={opt.botDifficulty}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  botDifficulty: opt.botDifficulty,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-amber-950/90 border-amber-400 text-amber-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { botFill: true, label: "🤖 تعبئة المقاعد بالبوتات الذكية" },
                        { botFill: false, label: "👥 اللاعبين البشر فقط (2–4)" },
                      ] as const
                    ).map((opt) => {
                      const curBotFill =
                        typeof (room.settings.gameSettings as any)?.botFill === "boolean"
                          ? Boolean((room.settings.gameSettings as any).botFill)
                          : true;
                      const active = curBotFill === opt.botFill;
                      return (
                        <button
                          key={String(opt.botFill)}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  botFill: opt.botFill,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-emerald-950/90 border-emerald-400 text-emerald-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Domino 3D Quick Settings in Lobby */}
              {room.selectedGameId === "domino3d" && (
                <div className="mt-4 pt-3.5 border-t border-jma3a-border/50 space-y-2.5">
                  <span className="text-[11px] text-amber-300 font-bold block">
                    إعدادات الدومينو المغربي 3D (2–4 معلمين — 28 حجر فوق الرخام 🎲):
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { targetPlayers: 2, label: "⚔️ ثنائي (2)" },
                        { targetPlayers: 3, label: "🔱 ثلاثي (3)" },
                        { targetPlayers: 4, label: "👑 رباعي (4)" },
                      ] as const
                    ).map((opt) => {
                      const curTarget =
                        Number((room.settings.gameSettings as any)?.targetPlayers) || 2;
                      const active = curTarget === opt.targetPlayers;
                      return (
                        <button
                          key={opt.targetPlayers}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  targetPlayers: opt.targetPlayers,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-2 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-teal-950/90 border-teal-400 text-teal-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { targetScore: 50, label: "⚡ سريعة (50 نقطة)" },
                        { targetScore: 100, label: "👑 القهوة الكلاسيك (100 ن)" },
                      ] as const
                    ).map((opt) => {
                      const curScore =
                        Number((room.settings.gameSettings as any)?.targetScore) || 50;
                      const active = curScore === opt.targetScore;
                      return (
                        <button
                          key={opt.targetScore}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  targetScore: opt.targetScore,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-amber-950/90 border-amber-400 text-amber-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { botDifficulty: "SMART", label: "🧠 بوت ذكي" },
                        { botDifficulty: "GRANDMASTER", label: "🔥 بوت معلم الدومينو" },
                      ] as const
                    ).map((opt) => {
                      const curDiff =
                        ((room.settings.gameSettings as any)?.botDifficulty as string) || "SMART";
                      const active = curDiff === opt.botDifficulty;
                      return (
                        <button
                          key={opt.botDifficulty}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  botDifficulty: opt.botDifficulty,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-rose-950/90 border-rose-400 text-rose-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { botFill: true, label: "🤖 تعبئة المقاعد بالبوتات الذكية" },
                        { botFill: false, label: "👥 اللاعبين البشر فقط (2–4)" },
                      ] as const
                    ).map((opt) => {
                      const curBotFill =
                        typeof (room.settings.gameSettings as any)?.botFill === "boolean"
                          ? Boolean((room.settings.gameSettings as any).botFill)
                          : true;
                      const active = curBotFill === opt.botFill;
                      return (
                        <button
                          key={String(opt.botFill)}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  botFill: opt.botFill,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-emerald-950/90 border-emerald-400 text-emerald-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Qasr 3D (Quoridor Maze & Wall-Blocking Strategy) Quick Settings in Lobby */}
              {room.selectedGameId === "qasr3d" && (
                <div className="mt-4 pt-3.5 border-t border-jma3a-border/50 space-y-2.5">
                  <span className="text-[11px] text-amber-300 font-bold block">
                    إعدادات قصر المتاهة 3D (ثنائي 1v1 أو رباعي — تحدي الجدران 🏰):
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { targetPlayers: 2, label: "⚔️ ثنائي 1v1 (10 حيطان)" },
                        { targetPlayers: 4, label: "👑 رباعي 4P (5 حيطان)" },
                      ] as const
                    ).map((opt) => {
                      const curTarget =
                        Number((room.settings.gameSettings as any)?.targetPlayers) || 2;
                      const active = curTarget === opt.targetPlayers;
                      return (
                        <button
                          key={opt.targetPlayers}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  targetPlayers: opt.targetPlayers,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all ${
                            active
                              ? "bg-indigo-950/90 border-indigo-400 text-indigo-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { botDifficulty: "SMART", label: "🧠 بوت تكتيكي" },
                        { botDifficulty: "GRANDMASTER", label: "🔥 بوت معلم كبير" },
                      ] as const
                    ).map((opt) => {
                      const curDiff =
                        ((room.settings.gameSettings as any)?.botDifficulty as string) || "SMART";
                      const active = curDiff === opt.botDifficulty;
                      return (
                        <button
                          key={opt.botDifficulty}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  botDifficulty: opt.botDifficulty,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-amber-950/90 border-amber-400 text-amber-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { botFill: true, label: "🤖 تعبئة المقاعد بالبوتات الذكية" },
                        { botFill: false, label: "👥 اللاعبين البشر فقط (2–4)" },
                      ] as const
                    ).map((opt) => {
                      const curBotFill =
                        typeof (room.settings.gameSettings as any)?.botFill === "boolean"
                          ? Boolean((room.settings.gameSettings as any).botFill)
                          : true;
                      const active = curBotFill === opt.botFill;
                      return (
                        <button
                          key={String(opt.botFill)}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  botFill: opt.botFill,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-emerald-950/90 border-emerald-400 text-emerald-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Qafila 3D (Atlas Catan 3D) Quick Settings in Lobby */}
              {room.selectedGameId === "qafila3d" && (
                <div className="mt-4 pt-3.5 border-t border-jma3a-border/50 space-y-2.5">
                  <span className="text-[11px] text-amber-300 font-bold block">
                    إعدادات قافلة الأطلس 3D (1 حتى 4 قادة — كاطان المغرب 3D):
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { vp: 8, label: "⚡ سريعة (8 ن)" },
                        { vp: 10, label: "👑 كلاسيكية (10 ن)" },
                        { vp: 12, label: "🏰 ملحمية (12 ن)" },
                      ] as const
                    ).map((opt) => {
                      const curVp =
                        Number((room.settings.gameSettings as any)?.targetVp) || 10;
                      const active = curVp === opt.vp;
                      return (
                        <button
                          key={opt.vp}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  targetVp: opt.vp,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all ${
                            active
                              ? "bg-amber-950/90 border-amber-400 text-amber-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { botFill: true, label: "🤖 تعبئة حتى 4 بالبوتات الذكية" },
                        { botFill: false, label: "👥 اللاعبين البشر فقط (2–4)" },
                      ] as const
                    ).map((opt) => {
                      const curBotFill =
                        typeof (room.settings.gameSettings as any)?.botFill === "boolean"
                          ? Boolean((room.settings.gameSettings as any).botFill)
                          : true;
                      const active = curBotFill === opt.botFill;
                      return (
                        <button
                          key={String(opt.botFill)}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  botFill: opt.botFill,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-emerald-950/90 border-emerald-400 text-emerald-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Splat 3D: Medina Paintball Quick Mode Selector in Lobby */}
              {room.selectedGameId === "carbon3d" && (
                <div className="mt-4 pt-3.5 border-t border-jma3a-border/50">
                  <span className="text-[11px] text-cyan-300 font-bold block mb-2">
                    طور سبلات 3D (1 حتى 8 لاعبين بالويفي مع تعويض تلقائي بالبوتات الذكية 3v3):
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: "BEACON_BLITZ", label: "السيطرة على البرج ⚡" },
                        { id: "TEAM_SPLAT", label: "معركة الصباغة 3v3 🎨" },
                      ] as const
                    ).map((m) => {
                      const curMode =
                        ((room.settings.gameSettings as any)?.mode as string) || "BEACON_BLITZ";
                      const active = curMode === m.id;
                      return (
                        <button
                          key={m.id}
                          disabled={!isHost || savingSimsarMode}
                          onClick={async () => {
                            setSavingSimsarMode(true);
                            try {
                              sound.playCardFlip();
                              const res = await fetch(`/api/rooms/${roomCode}/settings`, {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  gameSettings: { mode: m.id },
                                }),
                              });
                              if (!res.ok) throw Error();
                              await fetchState();
                              setActionError("");
                            } catch { setActionError("تعذّر تسجيل المود"); }
                            finally { setSavingSimsarMode(false); }
                          }}
                          className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all ${
                            active
                              ? "bg-cyan-950/90 border-cyan-400 text-cyan-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Taxi Fare 3D Open-City Quick Mode & Duration Selector in Lobby */}
              {room.selectedGameId === "taxifare3d" && (
                <div className="mt-4 pt-3.5 border-t border-jma3a-border/50 space-y-2.5">
                  <span className="text-[11px] text-amber-300 font-bold block">
                    طور مدينة طاكسي مهبول 3D (1 حتى 8 شيفورات بعالم مفتوح أو سولو):
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "FARE_WARS", label: "حرب الكليان 🚕" },
                        { id: "GOLD_RUSH", label: "ساعة الذروة 👑" },
                        { id: "FREE_ROAM_DERBY", label: "شوارع الفوضى 🚓" },
                      ] as const
                    ).map((m) => {
                      const curMode =
                        ((room.settings.gameSettings as any)?.mode as string) || "FARE_WARS";
                      const active = curMode === m.id;
                      return (
                        <button
                          key={m.id}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  mode: m.id,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all ${
                            active
                              ? "bg-amber-950/90 border-amber-400 text-amber-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { sec: 120, label: "⚡ دقيقتين (2:00)" },
                        { sec: 180, label: "🔥 3 دقائق (3:00)" },
                        { sec: 270, label: "👑 4:30 دقائق" },
                      ] as const
                    ).map((d) => {
                      const curSec =
                        Number((room.settings.gameSettings as any)?.matchDurationSec) || 180;
                      const active = curSec === d.sec;
                      return (
                        <button
                          key={d.sec}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: {
                                  ...(room.settings.gameSettings || {}),
                                  matchDurationSec: d.sec,
                                },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-black border transition-all ${
                            active
                              ? "bg-emerald-950/90 border-emerald-400 text-emerald-200"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Simsar Royale 3D Quick Mode Selector in Lobby */}
              {room.selectedGameId === "simsar3d" && (
                <div className="mt-4 pt-3.5 border-t border-jma3a-border/50">
                  <span className="text-[11px] text-emerald-300 font-bold block mb-2">
                    مود سمسار رويال · مول البلاد حتى لـ 7 لاعبين
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: "BLITZ", label: "⚡ سمسار سريع (10 دورات)" },
                        { id: "EMPIRE", label: "👑 إمبراطور العقار (15 دورة)" },
                        { id: "MOUL", label: "🏘️ مول البلاد · سوق الحومة" },
                      ] as const
                    ).map((m) => {
                      const curMode =
                        ((room.settings.gameSettings as any)?.mode as string) || "BLITZ";
                      const active = curMode === m.id;
                      return (
                        <button
                          key={m.id}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: { mode: m.id },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all ${
                            active
                              ? "bg-emerald-950/90 border-emerald-400 text-emerald-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Ksida Royal 3D Quick Mode Selector in Lobby */}
              {room.selectedGameId === "ksida3d" && (
                <div className="mt-4 pt-3.5 border-t border-jma3a-border/50">
                  <span className="text-[11px] text-amber-300 font-bold block mb-2">
                    طور كسيدة رويال 3D (1 حتى 8 شيفورات بالويفي أو سولو مع البوتات):
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "RACE", label: "سباق الكسيدة 🏁" },
                        { id: "DERBY", label: "حرب الروندا 👑" },
                        { id: "HOT_BOMB", label: "قنبلة البوطا 💣" },
                      ] as const
                    ).map((m) => {
                      const curMode =
                        ((room.settings.gameSettings as any)?.mode as string) || "RACE";
                      const active = curMode === m.id;
                      return (
                        <button
                          key={m.id}
                          disabled={!isHost}
                          onClick={async () => {
                            sound.playCardFlip();
                            await fetch(`/api/rooms/${roomCode}/settings`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                gameSettings: { mode: m.id },
                              }),
                            });
                            fetchState();
                          }}
                          className={`py-2 px-2 rounded-xl text-[11px] font-black border transition-all ${
                            active
                              ? "bg-amber-950/90 border-amber-400 text-amber-200 shadow-md"
                              : "bg-jma3a-dark/80 border-jma3a-border text-jma3a-muted hover:text-white"
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Players Roster */}
            <div className="p-5 rounded-3xl bg-jma3a-card border border-jma3a-border mb-6 shadow-xl">
              <div className="flex justify-between items-center mb-4">
                <span className="text-xs text-jma3a-gold font-bold">
                  {room.players.length} لاعبين مجموعين
                </span>
                <h3 className="text-base font-black text-jma3a-sand flex items-center gap-2">
                  <Users className="w-4 h-4 text-jma3a-gold" />
                  <span>اللاعبين فالمجموعة:</span>
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
                {room.players.map((p) => {
                  const isMyDevice = myDevicePlayers.some((dp) => dp.id === p.id);
                  const canRemove = (isHost && !p.isHost) || (isMyDevice && room.players.length > 1);

                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-2xl bg-jma3a-surface/80 border border-jma3a-border flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                        <span className="text-sm font-bold text-jma3a-sand truncate">{p.nickname}</span>
                        {isMyDevice && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-jma3a-gold/20 text-jma3a-gold border border-jma3a-gold/30 shrink-0">
                            معك
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {p.isHost && (
                          <span title="مول الغرفة">
                            <Crown className="w-4 h-4 text-jma3a-gold" />
                          </span>
                        )}
                        {canRemove && (
                          <button
                            onClick={() => handleRemovePlayer(p.id)}
                            className="p-1 rounded-lg hover:bg-rose-950/60 text-jma3a-muted hover:text-rose-400 transition-colors"
                            title="حذف اللاعب من الغرفة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add local player button for ANY device (Host or Guest!) */}
              <button
                onClick={() => setAddLocalModalOpen(true)}
                className="w-full py-3 rounded-xl bg-jma3a-surface hover:bg-jma3a-border border border-jma3a-border text-xs font-bold text-jma3a-sand flex items-center justify-center gap-2 transition-all active:scale-95"
              >
                <Plus className="w-4 h-4 text-jma3a-gold" />
                <span>زيد صاحبك كيقسم معك هاد التليفون</span>
              </button>
            </div>

            {isDiibCards && (
              <DiibCardsCharacters
                roles={shownDiibCharacters}
                playerCount={room.players.length}
                onEdit={isHost && !diibStarting ? editDiibCharacters : undefined}
                onSave={saveDiibCharacters}
                dirty={Boolean(diibCharactersDraft)}
                saving={diibSaving}
                error={diibCharactersError}
              />
            )}

            {actionError && (
              <div className="p-3.5 rounded-2xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs font-semibold mb-5 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            {/* Start Game CTA */}
            {isHost && isDiibCards && !canStartDiib && (
              <p className="mb-2 text-sm text-amber-200" role="status">
                {diibSaving ? "كنحفظو الشخصيات…" : diibStarting ? "كنبداو اللعبة…" : diibCharactersDraft
                  ? "حفظ الشخصيات أو لغِ التعديلات قبل ما تبدا."
                  : `خاصّ ${diibMinimum} لاعبين مع المسيّر بهاد التوزيع.`}
              </p>
            )}
            {isHost ? (
              <button
                onClick={handleStartGame}
                disabled={savingSimsarMode || (isDiibCards && !canStartDiib)}
                className="disabled:opacity-50 w-full py-4 rounded-2xl bg-gradient-to-r from-jma3a-terracotta to-jma3a-accent text-white font-black text-lg shadow-xl shadow-jma3a-terracotta/40 hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-white" />
                <span>الكل مجموع؟ يلا نبداو! 🚀</span>
              </button>
            ) : (
              <div className="w-full py-4 rounded-2xl bg-jma3a-surface border border-jma3a-border text-center text-sm font-bold text-jma3a-muted animate-pulse">
                كنتسناو مول الغرفة يبدا اللعبة...
              </div>
            )}
          </div>
        )}

        {/* VIEW 2: ACTIVE GAME */}
        {!isLobby && room.gameView && (
          <div className="w-full py-2 flex-1">
            {actionError && (
              <div role="alert" className="mx-auto mb-3 max-w-md rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-sm text-rose-300">
                {actionError}
              </div>
            )}
            {room.selectedGameId === "dib" && (
              <DibNightTimer
                phase={room.gameView.phase}
                timer={room.gameView.timer}
                isHost={isHost}
                onElapsed={handleGameAction}
              />
            )}
            {/* If ONE_PHONE mode and private step is active: Wrap in curtain! */}
            {isOnePhone && passThePhone && (
              <PassThePhoneCurtain
                currentPlayerNickname={passThePhone.currentPlayerNickname}
                currentPlayerId={passThePhone.currentPlayerId}
                isRevealed={passThePhone.isRevealed}
                onStep={handlePassStep}
                onSelectPlayer={setActiveLocalPlayerId}
                isHost={isHost}
                onStartNight={room.selectedGameId === "dib" ? () => handleGameAction({ type: "NEXT_PHASE" }) : undefined}
              >
                {renderActiveGameView(
                  room.selectedGameId,
                  room.gameView.publicData,
                  activePlayerView?.privateData,
                  activePlayerView?.mySecret,
                  activePlayerView?.myRole,
                  isHost,
                  handleGameAction,
                  room.players,
                  activeLocalPlayer?.id,
                  myDevicePlayers,
                  setActiveLocalPlayerId,
                  true,
                  room.code,
                  fetchState
                )}
              </PassThePhoneCurtain>
            )}

            {/* MULTI_PHONE / Normal mode */}
            {(!isOnePhone || !passThePhone) &&
              renderActiveGameView(
                room.selectedGameId,
                room.gameView.publicData,
                activePlayerView?.privateData,
                activePlayerView?.mySecret,
                activePlayerView?.myRole,
                isHost,
                handleGameAction,
                room.players,
                activeLocalPlayer?.id,
                myDevicePlayers,
                setActiveLocalPlayerId,
                false,
                room.code,
                fetchState
              )}
          </div>
        )}

        {/* Floating Post-Game Controls (Preserves room & players!) */}
        {!isLobby && (
          <div className="py-4 border-t border-jma3a-border/40 mt-6 flex gap-3 justify-center">
            {isHost && (
              <>
                <button
                  onClick={() => setSwitchModalOpen(true)}
                  className="py-3 px-5 rounded-2xl bg-jma3a-surface hover:bg-jma3a-border text-jma3a-sand font-bold text-xs border border-jma3a-border flex items-center gap-2"
                >
                  <ArrowRightLeft className="w-4 h-4 text-jma3a-gold" />
                  <span>بدلو اللعبة</span>
                </button>

                <button
                  onClick={() => handleSwitchGame(room.selectedGameId)}
                  className="py-3 px-5 rounded-2xl bg-gradient-to-r from-jma3a-terracotta to-jma3a-accent text-white font-bold text-xs shadow-md flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>
                    {isDiibCards ? "الرجوع للّوبي" : "نعاودو نلعبو"}
                  </span>
                </button>
              </>
            )}
          </div>
        )}
      </main>

      {/* Room Footer with Creator Credits */}
      <footer
        dir="ltr"
        className="w-full border-t border-jma3a-border/40 py-4 px-4 text-center text-[11px] font-bold text-jma3a-muted flex flex-wrap items-center justify-center gap-2.5"
      >
        <span>Created by sampiw:</span>
        <a
          href="https://github.com/sampiw"
          target="_blank"
          rel="noopener noreferrer"
          className="px-2.5 py-0.5 rounded-full bg-jma3a-surface/90 border border-slate-500/40 text-slate-200 hover:border-white/60 hover:text-white transition-all"
        >
          💻 GitHub @sampiw
        </a>
      </footer>

      {/* QR Code Modal */}
      <QRCodeModal isOpen={qrOpen} onClose={() => setQrOpen(false)} roomCode={room.code} />

      {/* Switch Game Modal */}
      {switchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-md rounded-3xl border border-jma3a-border bg-jma3a-card p-6 shadow-2xl text-right">
            <button
              onClick={() => setSwitchModalOpen(false)}
              className="absolute top-4 left-4 p-2 rounded-full text-jma3a-muted hover:text-white bg-jma3a-surface"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-black text-jma3a-sand mb-1">بدلو اللعبة وحافظو على الغرفة</h3>
            <p className="text-xs text-jma3a-muted mb-4">
              ما كاين لاش تعاودو تسكانيو QR، الكل كيبقى مجموع فالغرفة!
            </p>

            <div className="space-y-2">
              {ACTIVE_GAMES.map((gId) => (
                <button
                  key={gId}
                  onClick={() => handleSwitchGame(gId)}
                  className={`w-full p-3.5 rounded-2xl border text-right font-bold text-sm transition-all flex items-center justify-between ${
                    room.selectedGameId === gId
                      ? "bg-jma3a-surface border-jma3a-gold text-jma3a-gold"
                      : "bg-jma3a-dark border-jma3a-border text-jma3a-sand hover:border-white/20"
                  }`}
                >
                  <span>{GAME_NAMES[gId]}</span>
                  <Sparkles className="w-4 h-4 text-jma3a-gold opacity-60" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Local Player Modal */}
      {addLocalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-sm rounded-3xl border border-jma3a-border bg-jma3a-card p-6 shadow-2xl text-right">
            <button
              onClick={() => setAddLocalModalOpen(false)}
              className="absolute top-4 left-4 p-2 rounded-full text-jma3a-muted hover:text-white bg-jma3a-surface"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-black text-jma3a-sand mb-1">زيد لاعب كيقسم معك هاد التليفون</h3>
            <p className="text-xs text-jma3a-muted mb-4">
              مثالي يلا شي صاحبكم ما عندوش تليفون ولا تسالا ليه الشارج!
            </p>

            <input
              type="text"
              value={localPlayerNick}
              onChange={(e) => setLocalPlayerNick(e.target.value)}
              placeholder="اكتب سميتو (مثلا: مهدي)..."
              className="w-full px-4 py-3 rounded-xl bg-jma3a-surface border border-jma3a-border text-jma3a-sand text-sm font-semibold mb-4 focus:outline-none focus:border-jma3a-gold text-right"
              autoFocus
            />

            <button
              onClick={handleAddLocalPlayer}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-jma3a-terracotta to-jma3a-accent text-white font-bold text-sm shadow-md active:scale-95 transition-all"
            >
              إضافة اللاعب
            </button>
          </div>
        </div>
      )}

      {/* DIB Custom Roles Modal */}
      {rolesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-sm rounded-3xl border border-jma3a-border bg-jma3a-card p-6 shadow-2xl text-right">
            <button
              onClick={() => setRolesModalOpen(false)}
              disabled={savingRoles}
              className="absolute top-4 left-4 p-2 rounded-full text-jma3a-muted hover:text-white bg-jma3a-surface"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-black text-jma3a-sand mb-1">تخصيص أدوار لعبة الذيب</h3>
            <p className="text-xs text-jma3a-muted mb-4">
              حدد عدد الذيابة والشخصيات الخاصة لي باغين تلعبو بيهم:
            </p>

            <div className="space-y-3 mb-5">
              {/* Wolves Stepper */}
              <div className="p-3 rounded-2xl bg-jma3a-surface border border-rose-500/30 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCustomRoles((r) => ({ ...r, wolf: Math.max(1, r.wolf - 1) }))}
                    className="w-8 h-8 rounded-lg bg-black/40 border border-white/10 text-white font-bold text-sm flex items-center justify-center"
                  >
                    -
                  </button>
                  <span className="w-6 text-center font-black text-rose-400">{customRoles.wolf}</span>
                  <button
                    onClick={() =>
                      setCustomRoles((r) => ({
                        ...r,
                        wolf: Math.min(Math.floor(room.players.length / 2) || 1, r.wolf + 1),
                      }))
                    }
                    className="w-8 h-8 rounded-lg bg-black/40 border border-white/10 text-white font-bold text-sm flex items-center justify-center"
                  >
                    +
                  </button>
                </div>
                <div className="text-right">
                  <span className="text-sm font-bold text-rose-400 block">الذيابة 🐺</span>
                  <span className="text-[10px] text-jma3a-muted">أعداء القرية</span>
                </div>
              </div>

              {/* Seer Stepper */}
              <div className="p-3 rounded-2xl bg-jma3a-surface border border-indigo-500/30 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCustomRoles((r) => ({ ...r, seer: Math.max(0, r.seer - 1) }))}
                    className="w-8 h-8 rounded-lg bg-black/40 border border-white/10 text-white font-bold text-sm flex items-center justify-center"
                  >
                    -
                  </button>
                  <span className="w-6 text-center font-black text-indigo-300">{customRoles.seer}</span>
                  <button
                    onClick={() => setCustomRoles((r) => ({ ...r, seer: Math.min(1, r.seer + 1) }))}
                    className="w-8 h-8 rounded-lg bg-black/40 border border-white/10 text-white font-bold text-sm flex items-center justify-center"
                  >
                    +
                  </button>
                </div>
                <div className="text-right">
                  <span className="text-sm font-bold text-indigo-300 block">الشوافة 🔮</span>
                  <span className="text-[10px] text-jma3a-muted">تكشف سر لاعب كل ليلة</span>
                </div>
              </div>

              {/* Witch Stepper */}
              <div className="p-3 rounded-2xl bg-jma3a-surface border border-emerald-500/30 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCustomRoles((r) => ({ ...r, witch: Math.max(0, r.witch - 1) }))}
                    className="w-8 h-8 rounded-lg bg-black/40 border border-white/10 text-white font-bold text-sm flex items-center justify-center"
                  >
                    -
                  </button>
                  <span className="w-6 text-center font-black text-emerald-300">{customRoles.witch}</span>
                  <button
                    onClick={() => setCustomRoles((r) => ({ ...r, witch: Math.min(1, r.witch + 1) }))}
                    className="w-8 h-8 rounded-lg bg-black/40 border border-white/10 text-white font-bold text-sm flex items-center justify-center"
                  >
                    +
                  </button>
                </div>
                <div className="text-right">
                  <span className="text-sm font-bold text-emerald-300 block">السحارة 🧪</span>
                  <span className="text-[10px] text-jma3a-muted">جرعة حياة وجرعة سم</span>
                </div>
              </div>

              {/* Hunter Stepper */}
              <div className="p-3 rounded-2xl bg-jma3a-surface border border-orange-500/30 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCustomRoles((r) => ({ ...r, hunter: Math.max(0, r.hunter - 1) }))}
                    className="w-8 h-8 rounded-lg bg-black/40 border border-white/10 text-white font-bold text-sm flex items-center justify-center"
                  >
                    -
                  </button>
                  <span className="w-6 text-center font-black text-orange-300">{customRoles.hunter}</span>
                  <button
                    onClick={() => setCustomRoles((r) => ({ ...r, hunter: Math.min(1, r.hunter + 1) }))}
                    className="w-8 h-8 rounded-lg bg-black/40 border border-white/10 text-white font-bold text-sm flex items-center justify-center"
                  >
                    +
                  </button>
                </div>
                <div className="text-right">
                  <span className="text-sm font-bold text-orange-300 block">الصياد 🎯</span>
                  <span className="text-[10px] text-jma3a-muted">رصاصة أخيرة عند الموت</span>
                </div>
              </div>

              {/* Remaining Villagers Count Display */}
              <div className="p-2.5 rounded-xl bg-black/40 text-center text-xs text-jma3a-sand/80">
                <span>القرويون المتبقون 👨‍🌾: </span>
                <strong className="text-jma3a-gold">
                  {Math.max(
                    0,
                    room.players.length -
                      (customRoles.wolf + customRoles.seer + customRoles.witch + customRoles.hunter)
                  )}
                </strong>
              </div>
            </div>

            {rolesError && (
              <p role="alert" className="mb-3 text-sm text-rose-300">{rolesError}</p>
            )}
            <button
              onClick={handleSaveCustomRoles}
              disabled={savingRoles}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-jma3a-terracotta to-jma3a-accent text-white font-bold text-sm shadow-md active:scale-95 transition-all disabled:opacity-50"
            >
              {savingRoles ? "جاري الحفظ..." : "حفظ التشكيلة"}
            </button>
          </div>
        </div>
      )}

      {/* Device Privacy Handoff Lock Overlay (Safe Pass-The-Phone between friends sharing 1 device) */}
      {isLocalPrivacyLocked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-fadeIn text-center">
          <div className="max-w-xs w-full p-6 rounded-3xl bg-jma3a-card border border-jma3a-gold/40 shadow-2xl">
            <div className="w-14 h-14 rounded-full bg-jma3a-surface border border-jma3a-gold/50 flex items-center justify-center mx-auto mb-3 shadow-inner">
              <Lock className="w-7 h-7 text-jma3a-gold" />
            </div>
            <h3 className="text-xl font-black text-jma3a-gold mb-1">
              أعطي التليفون لـ {activeLocalPlayer?.nickname} 📱
            </h3>
            <p className="text-xs text-jma3a-muted mb-5 leading-relaxed">
              الشاشة محمية باش حتى حد ما يشوف بطاقتك وسرك!
            </p>
            <button
              onClick={() => {
                sound.playCardFlip();
                setIsLocalPrivacyLocked(false);
              }}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-jma3a-terracotta to-jma3a-accent text-white font-black text-sm shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <Eye className="w-4 h-4" />
              <span>أنا {activeLocalPlayer?.nickname}، وريني كرتي 👀</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function renderActiveGameView(
  gameId: GameId,
  publicData: any,
  privateData: any,
  mySecret: string | undefined,
  myRole: string | undefined,
  isHost: boolean,
  onAction: (action: any, targetPlayerId?: string) => void,
  players: any[],
  activePlayerId?: string,
  devicePlayers?: DevicePlayerInfo[],
  onSelectPlayer?: (playerId: string) => void,
  isPassThePhoneActive?: boolean,
  roomCode?: string,
  onRefresh?: () => void
) {
  switch (gameId) {
    case "ronda3d":
      return (
        <Ronda3DGameView
          publicData={publicData}
          privateData={privateData}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          devicePlayers={devicePlayers}
          onSelectPlayer={onSelectPlayer}
          roomCode={roomCode}
          onRefresh={onRefresh}
        />
      );
    case "rami3d":
      return (
        <Rami3DGameView
          publicData={publicData}
          privateData={privateData}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          devicePlayers={devicePlayers}
          onSelectPlayer={onSelectPlayer}
          roomCode={roomCode}
          onRefresh={onRefresh}
        />
      );
    case "hez23d":
      return (
        <Hez23DGameView
          publicData={publicData}
          privateData={privateData}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          devicePlayers={devicePlayers}
          onSelectPlayer={onSelectPlayer}
          roomCode={roomCode}
          onRefresh={onRefresh}
        />
      );
    case "domino3d":
      return (
        <Domino3DGameView
          publicData={publicData}
          privateData={privateData}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          devicePlayers={devicePlayers}
          onSelectPlayer={onSelectPlayer}
          roomCode={roomCode}
          onRefresh={onRefresh}
        />
      );
    case "qasr3d":
      return (
        <Qasr3DGameView
          publicData={publicData}
          privateData={privateData}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          devicePlayers={devicePlayers}
          onSelectPlayer={onSelectPlayer}
          roomCode={roomCode}
          onRefresh={onRefresh}
        />
      );
    case "qafila3d":
      return (
        <Qafila3DGameView
          publicData={publicData}
          privateData={privateData}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          devicePlayers={devicePlayers}
          onSelectPlayer={onSelectPlayer}
          roomCode={roomCode}
          onRefresh={onRefresh}
        />
      );
    case "taxifare3d":
      return (
        <TaxiFare3DGameView
          publicData={publicData}
          privateData={privateData}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          roomCode={roomCode}
          onRefresh={onRefresh}
        />
      );
    case "simsar3d":
      if (publicData?.mode === "MOUL") return <MoulGame {...{publicData, privateData, isHost, onAction, players, activePlayerId, devicePlayers, roomCode}} />;
      return (
        <Simsar3DGameView
          publicData={publicData}
          privateData={privateData}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          devicePlayers={devicePlayers}
          onSelectPlayer={onSelectPlayer}
          roomCode={roomCode}
          onRefresh={onRefresh}
        />
      );
    case "ksida3d":
      return (
        <Ksida3DGameView
          publicData={publicData}
          privateData={privateData}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          roomCode={roomCode}
          onRefresh={onRefresh}
        />
      );
    case "diib-cards":
      return (
        <DiibCardsGameView
          publicData={publicData}
          privateData={privateData}
          myRole={myRole}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          devicePlayers={devicePlayers}
          onSelectPlayer={onSelectPlayer}
        />
      );
    case "carbon3d":
      return (
        <SplatGameView
          mode="room"
          publicData={publicData}
          privateData={privateData}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          roomCode={roomCode}
          onRefresh={onRefresh}
        />
      );
    case "dib3d":
      return (
        <Dib3DGameView
          publicData={publicData}
          privateData={privateData}
          myRole={myRole}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          roomCode={roomCode}
          onRefresh={onRefresh}
        />
      );
    case "ghammada":
      return (
        <GhammadaGameView
          publicData={publicData}
          privateData={privateData}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          roomCode={roomCode}
          onRefresh={onRefresh}
        />
      );
    case "dib":
      return (
        <DibGameView
          publicData={publicData}
          privateData={privateData}
          myRole={myRole}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
          devicePlayers={devicePlayers}
          onSelectPlayer={onSelectPlayer}
          isPassThePhoneActive={isPassThePhoneActive}
        />
      );
    case "intrus":
      return (
        <IntrusGameView
          publicData={publicData}
          privateData={privateData}
          mySecret={mySecret}
          isHost={isHost}
          onAction={onAction}
          players={players}
        />
      );
    case "chkon-fina":
      return (
        <ChkonFinaGameView
          publicData={publicData}
          privateData={privateData}
          isHost={isHost}
          onAction={onAction}
          players={players}
        />
      );
    case "mettelha":
      return (
        <MettelhaGameView
          publicData={publicData}
          privateData={privateData}
          mySecret={mySecret}
          isHost={isHost}
          onAction={onAction}
          players={players}
        />
      );
    case "mamnou3":
      return (
        <Mamnou3GameView
          publicData={publicData}
          privateData={privateData}
          mySecret={mySecret}
          isHost={isHost}
          onAction={onAction}
          players={players}
        />
      );
    case "mission-sirriya":
      return (
        <MissionSirriyaGameView
          publicData={publicData}
          privateData={privateData}
          mySecret={mySecret}
          isHost={isHost}
          onAction={onAction}
          players={players}
          activePlayerId={activePlayerId}
        />
      );
    default:
      return <div className="text-center text-sm text-jma3a-muted">اللعبة قيد التحميل...</div>;
  }
}
