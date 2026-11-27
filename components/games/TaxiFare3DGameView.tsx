"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";
import {
  Camera,
  Car,
  Crown,
  DoorOpen,
  Flame,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Settings2,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { exitGameFullscreen, isFullscreenActive } from "@/lib/fullscreen";
import { sound } from "@/lib/sound";
import { ROAD_COORDS, CITY_HALF_BOUND } from "@/games/taxifare3d/cityMap";
import { sortTaxiDriversStandings } from "@/games/taxifare3d/engine";
import {
  createInitialTaxiKinematics,
  TaxiDriveInput,
  TaxiKinematicsState,
} from "@/games/taxifare3d/physics";
import {
  PASSENGER_PERSONAS,
  TAXI_TAUNT_ORDER,
  TAXI_TAUNTS,
  TAXI_VEHICLE_ORDER,
  TAXI_VEHICLES,
  TaxiAwardBadge,
  TaxiCityMode,
  TaxiDriverState,
  TaxiFareAction,
  TaxiFareSettings,
  TaxiFeedEventPacket,
  TaxiVehicleId,
} from "@/games/taxifare3d/types";
import { TaxiCity3DCanvas } from "./taxifare3d/TaxiCity3DCanvas";
import { taxiSfx } from "./taxifare3d/soundFx";
import {
  PassengerArcVisualEvent,
  useTaxiFareNet,
} from "./taxifare3d/useTaxiFareNet";

export interface TaxiFare3DGameViewProps {
  publicData: Record<string, any>;
  privateData?: Record<string, any>;
  isHost?: boolean;
  onAction: (action: TaxiFareAction) => Promise<void> | void;
  players?: any[];
  activePlayerId?: string;
  roomCode?: string;
  onRefresh?: () => void;
}

const MODE_META_AR: Record<
  TaxiCityMode,
  { title: string; badge: string; desc: string }
> = {
  FARE_WARS: {
    title: "حرب الكليان المجنونة 🚕💸",
    badge: "توصيل + دريفت + خطف الزبناء",
    desc: "تبع السهم الثلاثي الأبعاد الفوقاني، هز الكليان، دير الدريفت والقفز باش تزيد البقشيش، وفرشخ صحابك باش تخطف ليهم الكليان!",
  },
  GOLD_RUSH: {
    title: "ساعة الذروة الذهبية 👑🔥",
    badge: "كليان VIP كاملين + 2x نيترو",
    desc: "المدينة عامرة بزبناء VIP وملايرية! ضرب فورگون البانكة باش تطيّح الذهب فـ الشوارع!",
  },
  FREE_ROAM_DERBY: {
    title: "شوارع الفوضى والبرّاج 🚓💥",
    badge: "بونيس مضاعف للخطف + مطاردة الجدارمية",
    desc: "ضاعف أرباح سرقة الكليان وهرب من دوريات الجدارمية عبر زناقي المدينة القديمة والمنصات الطائرة!",
  },
};

function shapeAnalogSteer(rawNorm: number): number {
  const clamped = Math.max(-1, Math.min(1, rawNorm));
  const abs = Math.abs(clamped);
  return Math.sign(clamped) * (0.38 * abs + 0.62 * abs * abs);
}

function formatTimerSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function TaxiFare3DGameView({
  publicData,
  privateData,
  isHost = false,
  onAction,
  activePlayerId,
  roomCode = "",
  onRefresh,
}: TaxiFare3DGameViewProps) {
  const [mounted, setMounted] = useState(false);
  const [isImmersive, setIsImmersive] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMuted, setIsMuted] = useState(sound.isMuted);
  const [cameraPreset, setCameraPreset] = useState<"ACTION" | "HIGH">("ACTION");

  // Mobile-First Ergonomic Defaults: Auto-Gas ON + Analog Wheel / Paddles!
  const [autoGas, setAutoGas] = useState(true);
  const [steerStyle, setSteerStyle] = useState<"WHEEL" | "PADDLES">("WHEEL");
  const [steerVisual, setSteerVisual] = useState(0);

  const [garageOpen, setGarageOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tauntOpen, setTauntOpen] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);

  const [feedBanner, setFeedBanner] = useState<TaxiFeedEventPacket | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const phase: "PLAYING" | "GAME_OVER" =
    publicData?.phase === "GAME_OVER" ? "GAME_OVER" : "PLAYING";
  const mode: TaxiCityMode = (publicData?.mode as TaxiCityMode) || "FARE_WARS";
  const round: number = Number(publicData?.round) || 1;
  const countdownEndsAt: number = Number(publicData?.countdownEndsAt) || 0;
  const endsAt: number = Number(publicData?.endsAt) || Date.now() + 180_000;
  const settings: TaxiFareSettings = useMemo(
    () => ({
      mode,
      botFill: Boolean(publicData?.settings?.botFill),
      matchDurationSec: Number(publicData?.settings?.matchDurationSec) || 180,
    }),
    [mode, publicData?.settings]
  );

  const myId: string =
    privateData?.myDriverId ||
    activePlayerId ||
    Object.keys(publicData?.drivers || {})[0] ||
    "local_driver";

  const localKinRef = useRef<TaxiKinematicsState>(
    createInitialTaxiKinematics(0, 34, Math.PI)
  );
  const driveInputRef = useRef<TaxiDriveInput>({
    throttle: 1,
    steer: 0,
    driftHeld: false,
    hopRequested: false,
    nitroHeld: false,
    brakeReverseHeld: false,
  });
  const arcQueueRef = useRef<PassengerArcVisualEvent[]>([]);
  const keysHeldRef = useRef<Set<string>>(new Set());
  const touchSteerRef = useRef<{ active: boolean; startX: number; val: number }>({
    active: false,
    startX: 0,
    val: 0,
  });
  const paddleSteerRef = useRef<number>(0);

  const handleFeedEvent = useCallback(
    (ev: TaxiFeedEventPacket) => {
      setFeedBanner(ev);
      if (ev.kind === "DROPOFF" && ev.actorId === myId) {
        confetti({
          particleCount: 42,
          spread: 64,
          origin: { y: 0.32 },
        });
      }
    },
    [myId]
  );

  const handlePassengerArc = useCallback((arc: PassengerArcVisualEvent) => {
    arcQueueRef.current.push(arc);
  }, []);

  const handleRespawnLocal = useCallback((x: number, z: number, yaw: number) => {
    localKinRef.current = createInitialTaxiKinematics(x, z, yaw);
  }, []);

  const {
    hudTick,
    driversRef,
    beaconsRef,
    coinsRef,
    cashVanRef,
    policeRef,
    peersRef,
    onLocalPosTick,
    claimPickup,
    claimDropoff,
    claimHijack,
    claimVanHit,
    claimCoinGrab,
    addLocalStuntBonus,
    sendTaunt,
  } = useTaxiFareNet({
    roomCode,
    myId,
    isHost,
    phase,
    mode,
    round,
    countdownEndsAt,
    endsAt,
    initialDrivers: publicData?.drivers || {},
    initialBeacons: publicData?.beacons || [],
    initialCoins: publicData?.coins || [],
    initialCashVan: publicData?.cashVan,
    initialPolice: publicData?.police,
    settings,
    localKinRef,
    onAction,
    onFeedEvent: handleFeedEvent,
    onPassengerArc: handlePassengerArc,
    onRespawnLocal: handleRespawnLocal,
  });

  useEffect(() => {
    setMounted(true);
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      setIsFullscreen(isFullscreenActive());
    }, 200);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-clear feed banner after 3.4s
  useEffect(() => {
    if (!feedBanner) return;
    const t = window.setTimeout(() => {
      setFeedBanner((cur) => (cur?.id === feedBanner.id ? null : cur));
    }, 3400);
    return () => window.clearTimeout(t);
  }, [feedBanner]);

  // Victory confetti on GAME_OVER
  useEffect(() => {
    if (phase === "GAME_OVER") {
      confetti({ particleCount: 75, spread: 80, origin: { y: 0.4 } });
    }
  }, [phase]);

  // Sync Keyboard + Touch + AutoGas into driveInputRef at 60Hz!
  useEffect(() => {
    const syncControls = () => {
      const keys = keysHeldRef.current;
      const kbLeft = keys.has("ArrowLeft") || keys.has("KeyA") ? -1 : 0;
      const kbRight = keys.has("ArrowRight") || keys.has("KeyD") ? 1 : 0;
      const kbSteer = kbLeft + kbRight;

      const combinedSteer =
        kbSteer !== 0
          ? kbSteer
          : touchSteerRef.current.active
          ? touchSteerRef.current.val
          : paddleSteerRef.current;

      const kbFwd = keys.has("ArrowUp") || keys.has("KeyW");
      const kbBack = keys.has("ArrowDown") || keys.has("KeyS");

      driveInputRef.current.steer = combinedSteer;
      driveInputRef.current.throttle = kbBack ? -0.85 : autoGas || kbFwd ? 1.0 : 0;
      if (keys.has("Space")) driveInputRef.current.driftHeld = true;
      if (keys.has("ShiftLeft") || keys.has("ShiftRight")) {
        driveInputRef.current.nitroHeld = true;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === "Space" && !keysHeldRef.current.has("Space")) {
        driveInputRef.current.hopRequested = true;
      }
      keysHeldRef.current.add(e.code);
      syncControls();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
      if (e.code === "Space") driveInputRef.current.driftHeld = false;
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
        driveInputRef.current.nitroHeld = false;
      }
      syncControls();
    };

    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    const poll = window.setInterval(syncControls, 32);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.clearInterval(poll);
    };
  }, [autoGas]);

  // Snapshot current standings & local driver telemetry for HUD
  const allDrivers = useMemo(() => {
    void hudTick;
    void nowMs;
    const list = Object.values(driversRef.current);
    return sortTaxiDriversStandings(
      list.length > 0 ? list : Object.values((publicData?.drivers || {}) as Record<string, TaxiDriverState>)
    );
  }, [hudTick, nowMs, driversRef, publicData?.drivers]);

  const meDriver = driversRef.current[myId] || (publicData?.drivers?.[myId] as TaxiDriverState | undefined);
  const myVehicleSpec = TAXI_VEHICLES[meDriver?.vehicle || "PETIT_CASA"] || TAXI_VEHICLES.PETIT_CASA;
  const myFare = meDriver?.carriedFare || null;
  const myPersona = myFare ? PASSENGER_PERSONAS[myFare.personaIndex] || PASSENGER_PERSONAS[0] : null;

  const countdownSec = Math.max(0, Math.ceil((countdownEndsAt - nowMs) / 1000));
  const remainingSec = Math.max(0, Math.ceil((endsAt - nowMs) / 1000));
  const isFinalRush = phase === "PLAYING" && countdownSec === 0 && remainingSec <= 45;
  const speedKmh = Math.round(localKinRef.current.speed * 3.6);
  const nitroPct = Math.round(localKinRef.current.nitro);

  const awards: TaxiAwardBadge[] = Array.isArray(publicData?.awards) ? publicData.awards : [];

  // Touch Analog Steering Wheel Handlers
  const onWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    touchSteerRef.current = { active: true, startX: e.clientX, val: 0 };
    setSteerVisual(0);
  };
  const onWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!touchSteerRef.current.active) return;
    const dx = e.clientX - touchSteerRef.current.startX;
    const shaped = shapeAnalogSteer(dx / 56);
    touchSteerRef.current.val = shaped;
    driveInputRef.current.steer = shaped;
    setSteerVisual(shaped);
  };
  const onWheelPointerUp = () => {
    touchSteerRef.current = { active: false, startX: 0, val: 0 };
    driveInputRef.current.steer = 0;
    setSteerVisual(0);
  };

  // Convert world [-140..+140] to [0..100] SVG minimap space
  const toMapCoord = (v: number) => 50 + (v / (CITY_HALF_BOUND + 6)) * 46;

  const gameContent = (
    <div
      dir="rtl"
      className={
        isImmersive
          ? "fixed inset-0 z-[120] h-[100dvh] w-screen overflow-hidden bg-slate-950 select-none touch-none flex flex-col justify-between"
          : "relative w-full h-[84dvh] min-h-[580px] rounded-3xl overflow-hidden bg-slate-950 border border-amber-400/30 select-none touch-none flex flex-col justify-between"
      }
    >
      {/* 3D Open-World Moroccan Metropolis Canvas */}
      <TaxiCity3DCanvas
        myId={myId}
        mode={mode}
        phase={phase}
        countdownEndsAt={countdownEndsAt}
        cameraPreset={cameraPreset}
        driversRef={driversRef}
        beaconsRef={beaconsRef}
        coinsRef={coinsRef}
        cashVanRef={cashVanRef}
        policeRef={policeRef}
        peersRef={peersRef}
        localKinRef={localKinRef}
        driveInputRef={driveInputRef}
        arcQueueRef={arcQueueRef}
        onLocalPosTick={onLocalPosTick}
        onClaimPickup={claimPickup}
        onClaimDropoff={claimDropoff}
        onClaimHijack={claimHijack}
        onClaimVanHit={claimVanHit}
        onClaimCoinGrab={claimCoinGrab}
        onStuntBonus={addLocalStuntBonus}
      />

      {/* ================= TOP MOBILE PORTRAIT HUD ================= */}
      <div className="relative z-20 px-2.5 pt-[max(0.5rem,env(safe-area-inset-top))] space-y-1.5 pointer-events-none">
        {/* Row 1: Utility Controls + Countdown Timer Pill */}
        <div className="flex items-center justify-between gap-1.5 pointer-events-auto">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setIsImmersive((v) => !v)}
              title="تبديل العرض"
              className="w-8 h-8 rounded-full bg-slate-950/85 border border-slate-700/80 text-slate-200 flex items-center justify-center active:scale-90"
            >
              <DoorOpen className="w-4 h-4" />
            </button>
            <button
              onClick={async () => {
                if (isFullscreenActive()) {
                  await exitGameFullscreen();
                } else {
                  try {
                    await document.documentElement.requestFullscreen?.();
                  } catch {}
                }
                setTimeout(() => setIsFullscreen(isFullscreenActive()), 150);
              }}
              className="w-8 h-8 rounded-full bg-slate-950/85 border border-slate-700/80 text-slate-200 flex items-center justify-center active:scale-90"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                sound.isMuted = !isMuted;
                setIsMuted(!isMuted);
              }}
              className="w-8 h-8 rounded-full bg-slate-950/85 border border-slate-700/80 text-slate-200 flex items-center justify-center active:scale-90"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
            <button
              onClick={() => setGarageOpen(true)}
              className="h-8 px-2.5 rounded-full bg-slate-950/90 border border-amber-400/60 text-amber-200 text-[11px] font-black flex items-center gap-1 active:scale-95"
            >
              <span>{myVehicleSpec.emoji}</span>
              <span className="hidden xs:inline">الكاراج</span>
            </button>
            <button
              onClick={() => setCameraPreset((c) => (c === "ACTION" ? "HIGH" : "ACTION"))}
              className="h-8 px-2 rounded-full bg-slate-950/85 border border-cyan-400/50 text-cyan-200 text-[11px] font-black flex items-center gap-1 active:scale-95"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{cameraPreset === "ACTION" ? "قريبة" : "عالية"}</span>
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              className="w-8 h-8 rounded-full bg-slate-950/85 border border-slate-700/80 text-slate-200 flex items-center justify-center active:scale-90"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>

          {/* Match Clock + Rush Hour Pill (Single-Line LTR!) */}
          <div
            dir="ltr"
            className={`h-8 px-3 rounded-full border font-black text-xs flex items-center gap-1.5 whitespace-nowrap shadow-lg ${
              isFinalRush
                ? "bg-gradient-to-r from-rose-600 to-amber-500 border-yellow-200 text-white animate-pulse"
                : "bg-slate-950/90 border-amber-400/60 text-amber-200"
            }`}
          >
            <span>{isFinalRush ? "🔥 1.5x" : "⏱️"}</span>
            <span>{formatTimerSec(remainingSec)}</span>
          </div>
        </div>

        {/* Row 2: Top-4 Single-Line Cash Leaderboard Strip (Zero DH Wrapping!) */}
        <div className="grid grid-cols-4 gap-1 pointer-events-auto">
          {allDrivers.slice(0, 4).map((drv, idx) => {
            const isMe = drv.id === myId;
            return (
              <div
                key={drv.id}
                className={`rounded-xl px-2 py-1 border backdrop-blur-md transition-all ${
                  isMe
                    ? "bg-amber-950/85 border-amber-400 shadow-md shadow-amber-500/20"
                    : "bg-slate-950/80 border-slate-700/70"
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-slate-200 truncate">
                  <span className="truncate">
                    {idx === 0 ? "👑 " : ""}
                    {drv.nickname}
                  </span>
                  <span>{drv.carriedFare ? "🙋‍♂️" : TAXI_VEHICLES[drv.vehicle]?.emoji || "🚕"}</span>
                </div>
                <div
                  dir="ltr"
                  className="text-[11px] font-black text-emerald-300 whitespace-nowrap flex items-center justify-between mt-0.5"
                >
                  <span>{drv.cashDh} DH</span>
                  {drv.wantedStars > 0 && (
                    <span className="text-[9px] text-rose-400">🚨{drv.wantedStars}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Row 3: City Radar Minimap (Left) + Active Passenger / GPS Objective Card (Right) */}
        <div className="flex items-start justify-between gap-2 pt-0.5">
          {/* Interactive City Radar Minimap */}
          <button
            type="button"
            onClick={() => setMapExpanded((v) => !v)}
            className={`pointer-events-auto relative rounded-2xl bg-slate-950/88 border border-cyan-400/45 shadow-xl overflow-hidden transition-all shrink-0 ${
              mapExpanded ? "w-36 h-36" : "w-[86px] h-[86px]"
            }`}
          >
            <svg viewBox="0 0 100 100" className="w-full h-full">
              <rect x="0" y="0" width="100" height="100" fill="#09111e" />
              {/* South Atlantic Ocean Strip */}
              <rect x="0" y="93" width="100" height="7" fill="#0284c7" opacity="0.55" />

              {/* 5x5 Avenue Grid */}
              {ROAD_COORDS.map((rc) => {
                const p = toMapCoord(rc);
                return (
                  <g key={rc}>
                    <line x1={p} y1="6" x2={p} y2="94" stroke="#334155" strokeWidth="3.2" />
                    <line x1="6" y1={p} x2="94" y2={p} stroke="#334155" strokeWidth="3.2" />
                  </g>
                );
              })}

              {/* Central Ronda Oasis */}
              <circle cx="50" cy="50" r="3.4" fill="#06b6d4" />

              {/* Waiting Passenger Beacons */}
              {beaconsRef.current.map((b) => (
                <circle
                  key={b.id}
                  cx={toMapCoord(b.pickupX)}
                  cy={toMapCoord(b.pickupZ)}
                  r={b.isVip ? 2.8 : 2.1}
                  fill={b.isVip ? "#facc15" : "#10b981"}
                />
              ))}

              {/* Active Drop-Off GPS Line & Star */}
              {myFare && (
                <>
                  <line
                    x1={toMapCoord(localKinRef.current.x)}
                    y1={toMapCoord(localKinRef.current.z)}
                    x2={toMapCoord(myFare.destX)}
                    y2={toMapCoord(myFare.destZ)}
                    stroke="#facc15"
                    strokeWidth="1.6"
                    strokeDasharray="3 2"
                  />
                  <circle
                    cx={toMapCoord(myFare.destX)}
                    cy={toMapCoord(myFare.destZ)}
                    r="4.2"
                    fill="none"
                    stroke="#fde047"
                    strokeWidth="1.8"
                  />
                </>
              )}

              {/* Armored Cash Van & Police Cruiser */}
              <rect
                x={toMapCoord(cashVanRef.current.x) - 2}
                y={toMapCoord(cashVanRef.current.z) - 2}
                width="4"
                height="4"
                rx="1"
                fill="#eab308"
              />
              <circle
                cx={toMapCoord(policeRef.current.x)}
                cy={toMapCoord(policeRef.current.z)}
                r="2.2"
                fill="#3b82f6"
              />

              {/* Rival Taxis */}
              {Object.values(driversRef.current).map((d) => {
                if (d.id === myId) return null;
                return (
                  <circle
                    key={d.id}
                    cx={toMapCoord(d.x)}
                    cy={toMapCoord(d.z)}
                    r="2.4"
                    fill={d.carriedFare ? "#f97316" : "#94a3b8"}
                  />
                );
              })}

              {/* My Taxi Arrow */}
              <g
                transform={`translate(${toMapCoord(localKinRef.current.x)}, ${toMapCoord(
                  localKinRef.current.z
                )}) rotate(${(-localKinRef.current.yaw * 180) / Math.PI + 180})`}
              >
                <polygon points="0,-4.8 3.6,3.8 0,2.1 -3.6,3.8" fill="#ffffff" stroke="#ef4444" strokeWidth="1" />
              </g>
            </svg>
          </button>

          {/* Active Passenger / Objective Card */}
          <div className="flex-1 min-w-0 flex flex-col items-end gap-1.5">
            {myFare && myPersona ? (
              <div className="w-full max-w-[265px] rounded-2xl bg-gradient-to-l from-amber-950/95 via-slate-950/92 to-emerald-950/90 border border-amber-400/80 px-3 py-2 shadow-xl">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-black text-amber-200 truncate">
                    {myPersona.emoji} {myPersona.nameAr}
                  </span>
                  <span
                    dir="ltr"
                    className="px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/60 text-[11px] font-black text-emerald-200 whitespace-nowrap"
                  >
                    +{myFare.baseFareDh + myFare.tipDh} DH
                  </span>
                </div>
                <div className="text-[11px] font-bold text-cyan-200 truncate mt-0.5">
                  🏁 الوجهة: {myFare.destNameAr}
                </div>
                {myFare.tipDh > 0 && (
                  <div className="text-[10px] font-black text-yellow-300 mt-0.5">
                    🔥 بقشيش الدريفت والقفز: +{myFare.tipDh} DH
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-slate-950/82 border border-emerald-400/50 px-3 py-1.5 shadow-lg max-w-[250px]">
                <div className="text-[11px] font-black text-emerald-300">
                  🧭 تبع السهم الفوقاني باش تهز كليان أو تخطفو!
                </div>
                <div className="text-[10px] text-slate-300 truncate">
                  الأصفر = VIP غالي • الأحمر = خطف كليان صاحبك بالكسيدة!
                </div>
              </div>
            )}

            {/* Live Action Feed Toast */}
            {feedBanner && (
              <div className="w-full max-w-[275px] rounded-xl bg-slate-950/92 border border-amber-300/70 px-2.5 py-1.5 text-[11px] font-black text-amber-100 shadow-lg animate-bounce">
                {feedBanner.bannerAr}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= 3.. 2.. 1.. START COUNTDOWN OVERLAY ================= */}
      {phase === "PLAYING" && countdownSec > 0 && (
        <div className="relative z-20 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
          <div className="px-4 py-1.5 rounded-full bg-slate-950/85 border border-amber-400/60 text-amber-200 text-xs font-black mb-2">
            {MODE_META_AR[mode].title}
          </div>
          <div className="text-7xl font-black text-transparent bg-clip-text bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-600 drop-shadow-[0_6px_24px_rgba(245,158,11,0.65)]">
            {countdownSec}
          </div>
          <p className="mt-2 max-w-xs text-xs font-bold text-slate-200 bg-slate-950/75 px-3 py-1.5 rounded-xl border border-slate-700/70">
            {MODE_META_AR[mode].desc}
          </p>
        </div>
      )}

      {/* ================= BOTTOM MOBILE PORTRAIT DRIVING COCKPIT ================= */}
      {phase === "PLAYING" && (
        <div
          dir="ltr"
          className="relative z-20 px-3 pb-[max(0.7rem,env(safe-area-inset-bottom))] pt-2 flex flex-col gap-2 pointer-events-none"
        >
          {/* Compact Speedometer + Quick Horn Pill Bar */}
          <div className="flex items-center justify-between px-1 pointer-events-auto">
            <div className="flex items-center gap-1.5 bg-slate-950/85 border border-slate-700/80 rounded-full px-2.5 py-1">
              <span className="text-[11px] font-black text-cyan-300 whitespace-nowrap">
                ⚡ {speedKmh} km/h
              </span>
              <span className="text-slate-600">•</span>
              <button
                type="button"
                onClick={() => setAutoGas((v) => !v)}
                className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${
                  autoGas ? "bg-emerald-500/25 text-emerald-300" : "bg-slate-800 text-slate-400"
                }`}
              >
                {autoGas ? "أوتو-كاز ON" : "أوتو-كاز OFF"}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setTauntOpen((v) => !v)}
              className="h-7 px-3 rounded-full bg-slate-950/90 border border-amber-400/60 text-amber-200 text-[11px] font-black flex items-center gap-1 active:scale-95"
            >
              <span>📢</span>
              <span>كلاكسون</span>
            </button>
          </div>

          {/* Quick Taunt Horn Drawer */}
          {tauntOpen && (
            <div
              dir="rtl"
              className="pointer-events-auto grid grid-cols-4 gap-1.5 p-2 rounded-2xl bg-slate-950/94 border border-amber-400/50 shadow-2xl"
            >
              {TAXI_TAUNT_ORDER.map((tid) => {
                const t = TAXI_TAUNTS[tid];
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => {
                      sendTaunt(tid);
                      setTauntOpen(false);
                    }}
                    className="py-1.5 px-1 rounded-xl bg-slate-900 hover:bg-amber-950/70 border border-slate-700/80 text-[10px] font-black text-amber-100 flex flex-col items-center gap-0.5 active:scale-90"
                  >
                    <span className="text-base">{t.emoji}</span>
                    <span className="truncate w-full text-center">{t.shortAr}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Left Steer Zone + Right Action Pedals */}
          <div className="flex items-end justify-between gap-3">
            {/* LEFT THUMB: Analog Touch-Drag Steering Wheel OR Tap Paddles */}
            {steerStyle === "WHEEL" ? (
              <div
                onPointerDown={onWheelPointerDown}
                onPointerMove={onWheelPointerMove}
                onPointerUp={onWheelPointerUp}
                onPointerCancel={onWheelPointerUp}
                className="pointer-events-auto relative w-32 h-32 rounded-full bg-slate-950/78 border-2 border-amber-400/55 shadow-2xl flex items-center justify-center active:border-amber-300"
              >
                <div
                  style={{ transform: `rotate(${steerVisual * 68}deg)` }}
                  className="w-24 h-24 rounded-full border-4 border-slate-300/80 bg-gradient-to-b from-slate-800/90 to-slate-950/90 flex items-center justify-center shadow-inner transition-transform duration-75"
                >
                  <div className="w-16 h-2.5 bg-amber-400/80 rounded-full" />
                  <div className="absolute top-2 w-2.5 h-2.5 rounded-full bg-rose-500" />
                  <span className="absolute text-lg">{myVehicleSpec.emoji}</span>
                </div>
                <span className="absolute -bottom-1 px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-[9px] font-black text-slate-300">
                  اسحب للتوجيه ↔️
                </span>
              </div>
            ) : (
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={() => {
                    paddleSteerRef.current = -1;
                    driveInputRef.current.steer = -1;
                  }}
                  onPointerUp={() => {
                    paddleSteerRef.current = 0;
                    driveInputRef.current.steer = 0;
                  }}
                  onPointerCancel={() => {
                    paddleSteerRef.current = 0;
                    driveInputRef.current.steer = 0;
                  }}
                  className="w-16 h-20 rounded-2xl bg-slate-950/85 border-2 border-amber-400/60 text-2xl font-black text-white active:scale-95"
                >
                  ◀
                </button>
                <button
                  type="button"
                  onPointerDown={() => {
                    paddleSteerRef.current = 1;
                    driveInputRef.current.steer = 1;
                  }}
                  onPointerUp={() => {
                    paddleSteerRef.current = 0;
                    driveInputRef.current.steer = 0;
                  }}
                  onPointerCancel={() => {
                    paddleSteerRef.current = 0;
                    driveInputRef.current.steer = 0;
                  }}
                  className="w-16 h-20 rounded-2xl bg-slate-950/85 border-2 border-amber-400/60 text-2xl font-black text-white active:scale-95"
                >
                  ▶
                </button>
              </div>
            )}

            {/* RIGHT THUMB: Brake/Reverse + Drift/Hop + Giant Atay Nitro Boost! */}
            <div className="pointer-events-auto flex items-end gap-2">
              {/* Brake / Reverse J-Turn */}
              <button
                type="button"
                onPointerDown={() => {
                  driveInputRef.current.brakeReverseHeld = true;
                }}
                onPointerUp={() => {
                  driveInputRef.current.brakeReverseHeld = false;
                }}
                onPointerCancel={() => {
                  driveInputRef.current.brakeReverseHeld = false;
                }}
                className="w-14 h-16 rounded-2xl bg-slate-950/88 border-2 border-rose-500/65 text-rose-200 flex flex-col items-center justify-center gap-0.5 active:scale-90 shadow-lg"
              >
                <span className="text-base">⏪</span>
                <span className="text-[9px] font-black">فراني</span>
              </button>

              {/* Drift + Hop Stunt Button */}
              <button
                type="button"
                onPointerDown={() => {
                  driveInputRef.current.driftHeld = true;
                  driveInputRef.current.hopRequested = true;
                }}
                onPointerUp={() => {
                  driveInputRef.current.driftHeld = false;
                }}
                onPointerCancel={() => {
                  driveInputRef.current.driftHeld = false;
                }}
                className="w-16 h-20 rounded-2xl bg-gradient-to-b from-amber-500/90 to-orange-700/95 border-2 border-yellow-200/80 text-white flex flex-col items-center justify-center gap-0.5 active:scale-90 shadow-xl"
              >
                <span className="text-xl">💨</span>
                <span className="text-[10px] font-black">دريفت</span>
              </button>

              {/* Giant Atay Nitro Turbo Button */}
              <button
                type="button"
                onPointerDown={() => {
                  driveInputRef.current.nitroHeld = true;
                  if (localKinRef.current.nitro > 8) taxiSfx.playTurboBoost();
                }}
                onPointerUp={() => {
                  driveInputRef.current.nitroHeld = false;
                }}
                onPointerCancel={() => {
                  driveInputRef.current.nitroHeld = false;
                }}
                className="relative w-20 h-24 rounded-3xl bg-gradient-to-b from-cyan-500 via-blue-600 to-indigo-800 border-2 border-cyan-200 text-white flex flex-col items-center justify-center gap-0.5 active:scale-95 shadow-2xl overflow-hidden"
              >
                <div
                  style={{ height: `${nitroPct}%` }}
                  className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-emerald-400/45 to-cyan-300/35 pointer-events-none transition-all duration-100"
                />
                <Flame className="relative z-10 w-7 h-7 text-yellow-200 fill-yellow-300" />
                <span className="relative z-10 text-[11px] font-black">نيترو</span>
                <span className="relative z-10 text-[10px] font-black text-cyan-100 whitespace-nowrap">
                  {nitroPct}%
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= LIVE 8-VEHICLE 3D GARAGE MODAL ================= */}
      {garageOpen && (
        <div className="fixed inset-0 z-[150] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 pointer-events-auto">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-amber-400/50 p-4 shadow-2xl max-h-[86dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-black text-amber-200 flex items-center gap-1.5">
                <Car className="w-5 h-5 text-amber-400" />
                <span>كاراج طاكسي مهبول 3D</span>
              </h3>
              <button
                onClick={() => setGarageOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {TAXI_VEHICLE_ORDER.map((vid) => {
                const v = TAXI_VEHICLES[vid];
                const selected = meDriver?.vehicle === vid;
                return (
                  <button
                    key={vid}
                    onClick={() => {
                      onAction({ type: "SELECT_VEHICLE", vehicle: vid });
                      if (driversRef.current[myId]) {
                        driversRef.current[myId].vehicle = vid;
                      }
                      setGarageOpen(false);
                    }}
                    className={`p-3 rounded-2xl border text-right transition-all ${
                      selected
                        ? "bg-amber-950/80 border-amber-400 shadow-lg"
                        : "bg-slate-950/80 border-slate-700/80 hover:border-slate-500"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-2xl">{v.emoji}</span>
                      {selected && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950">
                          مختار
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-black text-white">{v.nameAr}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{v.subAr}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= QUICK CONTROLS & HOST MATCH SETTINGS MODAL ================= */}
      {settingsOpen && (
        <div className="fixed inset-0 z-[150] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 pointer-events-auto">
          <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-700 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">إعدادات السياقة والمدينة ⚙️</h3>
              <button
                onClick={() => setSettingsOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-300 block">أسلوب التوجيه فالهاتف:</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setSteerStyle("WHEEL")}
                  className={`py-2 rounded-xl text-xs font-black border ${
                    steerStyle === "WHEEL"
                      ? "bg-amber-500/25 border-amber-400 text-amber-200"
                      : "bg-slate-950 border-slate-700 text-slate-400"
                  }`}
                >
                  🎡 مقود سلس (Recommended)
                </button>
                <button
                  onClick={() => setSteerStyle("PADDLES")}
                  className={`py-2 rounded-xl text-xs font-black border ${
                    steerStyle === "PADDLES"
                      ? "bg-amber-500/25 border-amber-400 text-amber-200"
                      : "bg-slate-950 border-slate-700 text-slate-400"
                  }`}
                >
                  ◀▶ أزرار يمين/يسار
                </button>
              </div>
            </div>

            {isHost && (
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <span className="text-xs font-bold text-amber-300 block">
                  إعدادات الهوست (إعادة الجولة بطور جديد):
                </span>
                <div className="grid grid-cols-1 gap-1.5">
                  {(["FARE_WARS", "GOLD_RUSH", "FREE_ROAM_DERBY"] as TaxiCityMode[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => {
                        onAction({ type: "CONFIGURE_MATCH", mode: m });
                        setSettingsOpen(false);
                      }}
                      className={`py-2 px-3 rounded-xl text-xs font-black border text-right ${
                        mode === m
                          ? "bg-emerald-950 border-emerald-400 text-emerald-200"
                          : "bg-slate-950 border-slate-700 text-slate-300"
                      }`}
                    >
                      {MODE_META_AR[m].title}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    onAction({ type: "CONFIGURE_MATCH", botFill: !settings.botFill });
                    setSettingsOpen(false);
                  }}
                  className="w-full py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-slate-200"
                >
                  بوتات الطاكسي مع الصحاب: {settings.botFill ? "مفعّلة ✅" : "معطّلة ❌"}
                </button>
              </div>
            )}

            {onRefresh && (
              <button
                onClick={() => {
                  onRefresh();
                  setSettingsOpen(false);
                }}
                className="w-full py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>تحديث الإتصال</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* ================= POST-MATCH PODIUM & ROAST AWARDS OVERLAY ================= */}
      {phase === "GAME_OVER" && (
        <div className="fixed inset-0 z-[140] bg-slate-950/88 backdrop-blur-md flex items-center justify-center p-3 pointer-events-auto overflow-y-auto">
          <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-slate-900 to-slate-950 border border-amber-400/60 p-5 space-y-4 shadow-2xl my-auto">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-black">
                <Trophy className="w-4 h-4 text-amber-300" />
                <span>نهاية حرب الكليان فـ كازا!</span>
              </div>
              <h2 className="text-xl font-black text-white">
                {publicData?.winnerSummaryAr || "انتهت الجولة!"}
              </h2>
            </div>

            {/* Standings Table */}
            <div className="space-y-1.5">
              {allDrivers.map((d, idx) => (
                <div
                  key={d.id}
                  className={`flex items-center justify-between px-3 py-2 rounded-2xl border ${
                    idx === 0
                      ? "bg-amber-950/65 border-amber-400 text-amber-100"
                      : "bg-slate-900/90 border-slate-800 text-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-black w-5">
                      {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`}
                    </span>
                    <span className="text-lg">{TAXI_VEHICLES[d.vehicle]?.emoji || "🚕"}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-black truncate">{d.nickname}</div>
                      <div className="text-[10px] text-slate-400">
                        {d.faresDelivered} توصيلة • {d.faresHijacked} خطف كليان
                      </div>
                    </div>
                  </div>
                  <span
                    dir="ltr"
                    className="text-sm font-black text-emerald-300 whitespace-nowrap"
                  >
                    {d.cashDh} DH
                  </span>
                </div>
              ))}
            </div>

            {/* Moroccan Taxi Roast Awards */}
            {awards.length > 0 && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                {awards.map((aw) => (
                  <div
                    key={aw.id}
                    className="p-2.5 rounded-2xl bg-slate-900/95 border border-amber-400/35 space-y-0.5"
                  >
                    <div className="text-xs font-black text-amber-300">
                      {aw.emoji} {aw.titleAr}
                    </div>
                    <div className="text-xs font-bold text-white truncate">{aw.driverName}</div>
                    <div dir="ltr" className="text-[10px] font-bold text-emerald-300">
                      {aw.statLabel}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              {isHost ? (
                <button
                  onClick={() => onAction({ type: "PLAY_AGAIN" })}
                  className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg active:scale-95"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>جولة جديدة فـ المدينة! 🔥</span>
                </button>
              ) : (
                <div className="flex-1 py-3 rounded-2xl bg-slate-800 text-center text-xs font-bold text-slate-300">
                  كنتسنّاو الهوست يطلق جولة جديدة...
                </div>
              )}
              <button
                onClick={() => setIsImmersive(false)}
                className="px-4 py-3.5 rounded-2xl bg-slate-800 text-slate-200 text-xs font-bold"
              >
                الغرفة
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (!mounted) return null;
  if (isImmersive && typeof document !== "undefined") {
    return createPortal(gameContent, document.body);
  }
  return gameContent;
}
