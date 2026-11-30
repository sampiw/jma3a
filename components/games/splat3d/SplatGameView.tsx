"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  Crosshair,
  Flame,
  LogOut,
  MapPin,
  Maximize2,
  Minimize2,
  RotateCcw,
  Settings2,
  Shield,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  getSplatMap,
  getZoneAtPosition,
  isValidSplatMapId,
  SPLAT_MAPS,
} from "@/games/splat3d/arena";
import {
  ArenaZoneKind,
  CameraPerspective,
  DEFAULT_SPLAT_MAP_ID,
  SPLAT_MAP_ORDER,
  SplatAction,
  SplatGameState,
  SplatHudSnapshot,
  SplatHudZoneSummary,
  SplatKillFeedItem,
  SplatMapId,
  SplatSettings,
  SplatTeam,
  SplatWeaponId,
  TEAM_COLORS,
  WEAPON_ORDER,
  WEAPONS,
} from "@/games/splat3d/types";
import { splatSound } from "./soundFx";
import {
  SplatArenaCanvas,
  type SplatArenaCallbacks,
  type SplatArenaHandle,
  type SplatClientSettings,
  type SplatMobileInputRef,
} from "./SplatArenaCanvas";
import { useSplatNet } from "./useSplatNet";
import "./splatHud.css";

const SETTINGS_STORAGE_KEY = "jma3a_splat3d_settings_v1";

const DEFAULT_CLIENT_SETTINGS: SplatClientSettings = {
  mouseSensitivity: 1.0,
  touchSensitivity: 1.1,
  aimAssist: true,
  adsMultiplier: 0.55,
  quality: "auto",
  volume: 0.85,
  muted: false,
  fov: 68,
  azerty: false,
};

const TOUCH_SENS_PRESETS = [
  { label: "بطيء", tag: "0.7x", value: 0.7 },
  { label: "متوازن", tag: "1.1x", value: 1.1 },
  { label: "سريع", tag: "1.6x", value: 1.6 },
  { label: "تيربو", tag: "2.3x", value: 2.3 },
] as const;

const WEAPON_SHORT_LABELS: Record<SplatWeaponId, { ar: string; en: string; key: string }> = {
  MARKER: { ar: "رشاش", en: "Marker", key: "1" },
  SPLATTER: { ar: "مزدوج", en: "Splatter", key: "2" },
  LONGSHOT: { ar: "قناص", en: "Longshot", key: "3" },
};

const ZONE_KIND_LABELS: Record<ArenaZoneKind, string> = {
  sniper_nest: "عش قناصة",
  hiding_spot: "مخبأ سري",
  rooftop: "سطح",
  building: "داخل مبنى",
  plaza: "ساحة",
  alley: "زقاق",
  spawn: "قاعدة",
};

const MAP_ICONS: Record<SplatMapId, string> = {
  casablanca_streets: "🏙️",
  grand_souk_district: "🍲",
  medina_courtyard: "🕌",
};

export interface SplatGameViewProps {
  mode: "solo" | "room";
  // Room mode props (wired from /room/[code])
  publicData?: Record<string, any>;
  privateData?: Record<string, any>;
  isHost?: boolean;
  onAction?: (action: SplatAction) => Promise<void> | void;
  players?: Array<{ id: string; nickname?: string; name?: string }>;
  activePlayerId?: string;
  roomCode?: string;
  onRefresh?: () => void;
  // Standalone solo / custom props
  localPlayerId?: string;
  localPlayerName?: string;
  settings?: Partial<SplatSettings>;
  onExit?: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

function detectTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.matchMedia?.("(pointer: coarse)").matches ||
      "ontouchstart" in window ||
      (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0)
  );
}

function loadSavedSettings(): SplatClientSettings {
  if (typeof window === "undefined") return DEFAULT_CLIENT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_CLIENT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SplatClientSettings>;
    return {
      mouseSensitivity:
        typeof parsed.mouseSensitivity === "number"
          ? Math.max(0.3, Math.min(2.5, parsed.mouseSensitivity))
          : DEFAULT_CLIENT_SETTINGS.mouseSensitivity,
      touchSensitivity:
        typeof parsed.touchSensitivity === "number"
          ? Math.max(0.3, Math.min(3.0, parsed.touchSensitivity))
          : DEFAULT_CLIENT_SETTINGS.touchSensitivity,
      aimAssist:
        typeof parsed.aimAssist === "boolean"
          ? parsed.aimAssist
          : DEFAULT_CLIENT_SETTINGS.aimAssist,
      adsMultiplier:
        typeof parsed.adsMultiplier === "number"
          ? Math.max(0.2, Math.min(1.0, parsed.adsMultiplier))
          : DEFAULT_CLIENT_SETTINGS.adsMultiplier,
      quality:
        parsed.quality === "high" || parsed.quality === "low" || parsed.quality === "auto"
          ? parsed.quality
          : "auto",
      volume:
        typeof parsed.volume === "number"
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_CLIENT_SETTINGS.volume,
      muted: Boolean(parsed.muted),
      fov:
        typeof parsed.fov === "number"
          ? Math.max(58, Math.min(85, parsed.fov))
          : DEFAULT_CLIENT_SETTINGS.fov,
      azerty: Boolean(parsed.azerty),
    };
  } catch {
    return DEFAULT_CLIENT_SETTINGS;
  }
}

export function SplatGameView({
  mode,
  publicData,
  privateData,
  isHost = true,
  onAction,
  players,
  activePlayerId,
  roomCode,
  localPlayerId: localPlayerIdProp,
  localPlayerName: localPlayerNameProp,
  settings: matchSettingsOverride,
  onExit,
}: SplatGameViewProps) {
  const localPlayerId = useMemo(
    () =>
      localPlayerIdProp ||
      activePlayerId ||
      (privateData?.myUnitId as string | undefined) ||
      "solo_hero",
    [localPlayerIdProp, activePlayerId, privateData?.myUnitId]
  );

  const roomPlayers = useMemo(() => {
    if (!players || players.length === 0) return undefined;
    return players.map((p) => ({
      id: p.id,
      name: p.nickname || p.name || "لاعب",
    }));
  }, [players]);

  const localPlayerName = useMemo(() => {
    if (localPlayerNameProp) return localPlayerNameProp;
    const found = roomPlayers?.find((p) => p.id === localPlayerId);
    if (found?.name) return found.name;
    return "البطل";
  }, [localPlayerNameProp, roomPlayers, localPlayerId]);

  const initialState = useMemo<Partial<SplatGameState> | undefined>(() => {
    if (!publicData) return undefined;
    return publicData as Partial<SplatGameState>;
  }, [publicData]);

  const initialMapId = useMemo<SplatMapId>(() => {
    if (isValidSplatMapId(matchSettingsOverride?.mapId)) return matchSettingsOverride.mapId;
    if (isValidSplatMapId(initialState?.mapId)) return initialState.mapId;
    if (isValidSplatMapId(initialState?.settings?.mapId)) return initialState.settings.mapId;
    return DEFAULT_SPLAT_MAP_ID;
  }, [matchSettingsOverride?.mapId, initialState?.mapId, initialState?.settings?.mapId]);

  const [activeMapId, setActiveMapId] = useState<SplatMapId>(initialMapId);

  useEffect(() => {
    setActiveMapId(initialMapId);
  }, [initialMapId]);

  // Client visual/audio/input settings (persisted in localStorage)
  const [clientSettings, setClientSettings] = useState<SplatClientSettings>(
    DEFAULT_CLIENT_SETTINGS
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [perspective, setPerspective] = useState<CameraPerspective>("tps");
  const [isAdsVisual, setIsAdsVisual] = useState(false);
  const [isCrouchMobile, setIsCrouchMobile] = useState(false);

  // Throttled HUD state driven by SplatArenaCanvas.callbacks.onHudUpdate
  const [hud, setHud] = useState<SplatHudSnapshot | null>(null);
  const [killFeed, setKillFeed] = useState<SplatKillFeedItem[]>([]);
  const [hitmarker, setHitmarker] = useState<{
    id: number;
    kind: "hit" | "headshot" | "elim";
  } | null>(null);
  const [damageArc, setDamageArc] = useState<{
    angleRad: number;
    team: SplatTeam;
    intensity: number;
    at: number;
  } | null>(null);

  const arenaRef = useRef<SplatArenaHandle | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Zero-rerender mobile touch refs (isolated pointerId per control)
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const joyOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const lookPointerIdRef = useRef<number | null>(null);
  const lookLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const fireBtnRef = useRef<HTMLButtonElement | null>(null);
  const firePointerIdRef = useRef<number | null>(null);
  const fireLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const fireDownAtRef = useRef<number>(0);
  const fireReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const jumpPointerIdRef = useRef<number | null>(null);
  const jumpHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jumpHeldLongRef = useRef<boolean>(false);

  const mobileInputRef = useRef<SplatMobileInputRef>({
    moveX: 0,
    moveZ: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    fireHeld: false,
    adsHeld: false,
    sprintHeld: false,
    crouchHeld: false,
    jumpQueued: false,
    reloadQueued: false,
    bombQueued: false,
    swapWeaponQueued: null,
  });

  const resetAllTouchPointers = useCallback((clearToggles = false) => {
    joyPointerIdRef.current = null;
    lookPointerIdRef.current = null;
    firePointerIdRef.current = null;
    jumpPointerIdRef.current = null;
    if (fireReleaseTimerRef.current) {
      clearTimeout(fireReleaseTimerRef.current);
      fireReleaseTimerRef.current = null;
    }
    if (jumpHoldTimerRef.current) {
      clearTimeout(jumpHoldTimerRef.current);
      jumpHoldTimerRef.current = null;
    }
    jumpHeldLongRef.current = false;

    mobileInputRef.current.moveX = 0;
    mobileInputRef.current.moveZ = 0;
    mobileInputRef.current.sprintHeld = false;
    mobileInputRef.current.fireHeld = false;

    if (clearToggles) {
      mobileInputRef.current.adsHeld = false;
      mobileInputRef.current.crouchHeld = false;
      setIsAdsVisual(false);
      setIsCrouchMobile(false);
    }

    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = "translate3d(0px, 0px, 0)";
    }
    if (joyBaseRef.current) {
      joyBaseRef.current.style.transition = "transform 160ms ease-out";
      joyBaseRef.current.style.transform = "translate3d(0px, 0px, 0)";
      joyBaseRef.current.classList.remove("splat-joy-active", "splat-joy-sprinting");
    }
    if (fireBtnRef.current) {
      fireBtnRef.current.classList.remove("splat-tbtn-firing");
    }
  }, []);

  // Load saved settings, detect touch device, and react cleanly to orientation/viewport changes
  useEffect(() => {
    const saved = loadSavedSettings();
    setClientSettings(saved);
    splatSound.setVolume(saved.volume);
    splatSound.setMuted(saved.muted);

    const syncTouch = () => setIsTouchDevice(detectTouchDevice());
    syncTouch();

    const mqCoarse = window.matchMedia?.("(pointer: coarse)");
    const onOrientationOrResize = () => {
      syncTouch();
      resetAllTouchPointers(false);
    };
    const onVisibilityOrBlur = () => resetAllTouchPointers(false);
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));

    mqCoarse?.addEventListener?.("change", syncTouch);
    window.addEventListener("orientationchange", onOrientationOrResize);
    window.addEventListener("resize", onOrientationOrResize);
    window.addEventListener("blur", onVisibilityOrBlur);
    document.addEventListener("visibilitychange", onVisibilityOrBlur);
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);

    return () => {
      mqCoarse?.removeEventListener?.("change", syncTouch);
      window.removeEventListener("orientationchange", onOrientationOrResize);
      window.removeEventListener("resize", onOrientationOrResize);
      window.removeEventListener("blur", onVisibilityOrBlur);
      document.removeEventListener("visibilitychange", onVisibilityOrBlur);
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, [resetAllTouchPointers]);

  // Track right-mouse button ADS visually so crosshair tightens & Longshot scope shows cleanly
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 2 && document.pointerLockElement) setIsAdsVisual(true);
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2) setIsAdsVisual(false);
    };
    const onBlur = () => {
      if (!mobileInputRef.current.adsHeld) setIsAdsVisual(false);
    };
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // Auto-fade damage indicator & hitmarker cleanly
  useEffect(() => {
    if (!damageArc) return;
    const t = setTimeout(() => setDamageArc(null), 650);
    return () => clearTimeout(t);
  }, [damageArc]);

  useEffect(() => {
    if (!hitmarker) return;
    const t = setTimeout(() => setHitmarker(null), 220);
    return () => clearTimeout(t);
  }, [hitmarker]);

  const updateSettings = useCallback((patch: Partial<SplatClientSettings>) => {
    setClientSettings((prev) => {
      const next = { ...prev, ...patch };
      splatSound.setVolume(next.volume);
      splatSound.setMuted(next.muted);
      try {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const handleNetMapChange = useCallback((nextMapId: SplatMapId) => {
    setActiveMapId(nextMapId);
    setKillFeed([]);
    setDamageArc(null);
  }, []);

  const netBridge = useSplatNet({
    mode,
    roomCode,
    localPlayerId,
    localPlayerName,
    isHost: mode === "solo" ? true : isHost,
    roomPlayers,
    initialState,
    settings: matchSettingsOverride,
    onRoomAction: onAction,
    onMapChange: handleNetMapChange,
  });

  const localTeam: SplatTeam = useMemo(() => {
    const fromHud = hud?.localUnit?.team;
    if (fromHud) return fromHud;
    const fromBridge = netBridge.unitsRef.current.find((u) => u.id === localPlayerId)?.team;
    return fromBridge ?? "cyan";
  }, [hud?.localUnit?.team, netBridge.unitsRef, localPlayerId]);

  const lastVictorySoundMatchRef = useRef<boolean>(false);

  const callbacks = useMemo<SplatArenaCallbacks>(
    () => ({
      onHudUpdate(snapshot) {
        setHud(snapshot);
        if (isValidSplatMapId(snapshot.mapId)) {
          setActiveMapId((prev) => (prev === snapshot.mapId ? prev : snapshot.mapId));
        }
        if (snapshot.phase === "GAME_OVER" && !lastVictorySoundMatchRef.current) {
          lastVictorySoundMatchRef.current = true;
          const myTeam = snapshot.localUnit?.team ?? "cyan";
          splatSound.playVictory(snapshot.winnerTeam === myTeam);
        } else if (snapshot.phase !== "GAME_OVER") {
          lastVictorySoundMatchRef.current = false;
        }
      },
      onKillFeed(item) {
        setKillFeed((prev) => [item, ...prev.filter((k) => k.id !== item.id)].slice(0, 4));
      },
      onDamageIndicator(angleRad, team, intensity) {
        setDamageArc({
          angleRad,
          team,
          intensity: Math.min(1, Math.max(0.35, intensity)),
          at: Date.now(),
        });
      },
      onHitmarker(kind) {
        setHitmarker({ id: Date.now() + Math.random(), kind });
      },
      onPointerLockChange(locked) {
        setPointerLocked(locked);
        if (!locked && !mobileInputRef.current.adsHeld) setIsAdsVisual(false);
      },
      onPerspectiveChange(p) {
        setPerspective(p);
      },
    }),
    []
  );

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {}
  };

  const handleTogglePerspective = () => {
    splatSound.unlock();
    const next = arenaRef.current?.togglePerspective();
    if (next) setPerspective(next);
  };

  const handleRematch = () => {
    splatSound.unlock();
    setKillFeed([]);
    setDamageArc(null);
    resetAllTouchPointers(true);
    arenaRef.current?.restartMatch();
    netBridge.requestRematch();
  };

  const handleSwitchMap = (nextMapId: SplatMapId) => {
    if (!isValidSplatMapId(nextMapId)) return;
    splatSound.unlock();
    setActiveMapId(nextMapId);
    setKillFeed([]);
    setDamageArc(null);
    resetAllTouchPointers(true);
    netBridge.switchMap(nextMapId);
    arenaRef.current?.restartMatch();
    setSettingsOpen(false);
  };

  const activeMap = useMemo(() => getSplatMap(activeMapId), [activeMapId]);
  const canChangeMap = mode === "solo" || isHost;

  // Derived HUD values
  const matchStatus = netBridge.matchStatus;
  const countdownSec = netBridge.countdownSec;
  const cyanScore = hud?.teamScores.cyan ?? netBridge.cyanScore;
  const coralScore = hud?.teamScores.coral ?? netBridge.coralScore;
  const targetScore = hud?.targetScore ?? netBridge.targetScore ?? 60;
  const remainingSec = hud?.remainingSec ?? netBridge.timeRemainingSec;
  const rawPaintCyan = hud?.paintCoverage.cyan ?? 0;
  const rawPaintCoral = hud?.paintCoverage.coral ?? 0;
  const paintScale = rawPaintCyan <= 1.01 && rawPaintCoral <= 1.01 ? 100 : 1;
  const paintCyan = Math.round(rawPaintCyan * paintScale);
  const paintCoral = Math.round(rawPaintCoral * paintScale);
  const beaconOwner = hud?.beaconOwner ?? netBridge.beaconOwner;
  const beaconProgress = hud?.beaconProgress ?? netBridge.beaconProgress;
  const beaconContested = netBridge.beaconContested;

  const localUnit = hud?.localUnit ?? null;
  const currentZone = useMemo<SplatHudZoneSummary | null>(() => {
    if (hud?.currentZone) return hud.currentZone;
    if (!localUnit) return null;
    const z = getZoneAtPosition(localUnit.x, localUnit.y, localUnit.z, activeMapId);
    if (!z) return null;
    return { id: z.id, nameAr: z.nameAr, nameEn: z.nameEn, icon: z.icon, kind: z.kind };
  }, [hud?.currentZone, localUnit?.x, localUnit?.y, localUnit?.z, activeMapId]);
  const hp = Math.max(0, Math.round(localUnit?.hp ?? 100));
  const maxHp = localUnit?.maxHp ?? 100;
  const activeWeapon: SplatWeaponId = localUnit?.weapon ?? "MARKER";
  const isSniperEquipped = activeWeapon === "LONGSHOT";
  const activeWeaponSpec = WEAPONS[activeWeapon];
  const ammo = localUnit?.ammo ?? activeWeaponSpec.mag;
  const isReloading = Boolean(hud?.isReloading);
  const reloadProgress = hud?.reloadProgress ?? 0;
  // SplatArenaCanvas reports bombCooldownFrac as 0 when ready and 1 when just thrown
  const bombFrac = 1 - Math.max(0, Math.min(1, hud?.bombCooldownFrac ?? 0));
  const spawnShieldMs = hud?.spawnShieldRemainingMs ?? 0;

  const isAlive = localUnit ? localUnit.alive : true;

  // Release fire pointer cleanly when swapping to/from Sniper as the Shoot button switches sides
  useEffect(() => {
    firePointerIdRef.current = null;
    if (fireReleaseTimerRef.current) {
      clearTimeout(fireReleaseTimerRef.current);
      fireReleaseTimerRef.current = null;
    }
    mobileInputRef.current.fireHeld = false;
    if (fireBtnRef.current) {
      fireBtnRef.current.classList.remove("splat-tbtn-firing");
    }
  }, [isSniperEquipped]);

  // Release all touch controls cleanly when settings open, player dies, or match leaves playing state
  useEffect(() => {
    if (settingsOpen || matchStatus !== "playing" || !isAlive) {
      resetAllTouchPointers(true);
    }
  }, [settingsOpen, matchStatus, isAlive, resetAllTouchPointers]);

  // --- ZERO-RERENDER DYNAMIC FLOATING LEFT JOYSTICK ---
  const updateJoyFromClient = (clientX: number, clientY: number) => {
    const maxRadius = 46;
    const dx = clientX - joyOriginRef.current.x;
    const dy = clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(maxRadius, dist);
    const nx = dist > 1 ? (dx / dist) * (clampedDist / maxRadius) : 0;
    const ny = dist > 1 ? (dy / dist) * (clampedDist / maxRadius) : 0;

    const sprinting = clampedDist > maxRadius * 0.85 && ny < -0.45;
    mobileInputRef.current.moveX = nx;
    mobileInputRef.current.moveZ = -ny; // up on joystick = forward (+1)
    mobileInputRef.current.sprintHeld = sprinting;

    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate3d(${nx * maxRadius}px, ${ny * maxRadius}px, 0)`;
    }
    if (joyBaseRef.current) {
      joyBaseRef.current.classList.toggle("splat-joy-sprinting", sprinting);
    }
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    splatSound.unlock();
    if (joyPointerIdRef.current !== null) return;
    joyPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}

    const zoneRect = e.currentTarget.getBoundingClientRect();
    const baseEl = joyBaseRef.current;
    const halfBase = baseEl ? baseEl.offsetWidth / 2 : 54;
    const pad = halfBase + 4;
    const minX = zoneRect.left + pad;
    const maxX = Math.max(minX, zoneRect.right - pad);
    const minY = zoneRect.top + pad;
    const maxY = Math.max(minY, zoneRect.bottom - pad);
    const cx = Math.max(minX, Math.min(maxX, e.clientX));
    const cy = Math.max(minY, Math.min(maxY, e.clientY));

    joyOriginRef.current = { x: cx, y: cy };

    if (baseEl) {
      const homeCenterX = zoneRect.left + baseEl.offsetLeft + halfBase;
      const homeCenterY = zoneRect.top + baseEl.offsetTop + halfBase;
      baseEl.style.transition = "transform 70ms ease-out";
      baseEl.style.transform = `translate3d(${cx - homeCenterX}px, ${cy - homeCenterY}px, 0)`;
      baseEl.classList.add("splat-joy-active");
    }

    updateJoyFromClient(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    updateJoyFromClient(e.clientX, e.clientY);
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    joyPointerIdRef.current = null;
    mobileInputRef.current.moveX = 0;
    mobileInputRef.current.moveZ = 0;
    mobileInputRef.current.sprintHeld = false;

    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = "translate3d(0px, 0px, 0)";
    }
    if (joyBaseRef.current) {
      joyBaseRef.current.style.transition = "transform 160ms ease-out";
      joyBaseRef.current.style.transform = "translate3d(0px, 0px, 0)";
      joyBaseRef.current.classList.remove("splat-joy-active", "splat-joy-sprinting");
    }
  };

  // --- ZERO-RERENDER MOBILE RIGHT TOUCH-LOOK SURFACE ---
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    splatSound.unlock();
    if (lookPointerIdRef.current !== null) return;
    lookPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    lookLastRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - lookLastRef.current.x;
    const dy = e.clientY - lookLastRef.current.y;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
    mobileInputRef.current.lookDeltaX += dx;
    mobileInputRef.current.lookDeltaY += dy;
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    lookPointerIdRef.current = null;
  };

  // --- PRIMARY FIRE BUTTON (Right side aim-while-firing for Marker/Splatter; LEFT side crisp trigger for Sniper!) ---
  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    splatSound.unlock();
    if (firePointerIdRef.current !== null) return;
    if (fireReleaseTimerRef.current) {
      clearTimeout(fireReleaseTimerRef.current);
      fireReleaseTimerRef.current = null;
    }
    firePointerIdRef.current = e.pointerId;
    fireDownAtRef.current = performance.now();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    fireLastRef.current = { x: e.clientX, y: e.clientY };
    mobileInputRef.current.fireHeld = true;
    e.currentTarget.classList.add("splat-tbtn-firing");
  };

  const handleFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - fireLastRef.current.x;
    const dy = e.clientY - fireLastRef.current.y;
    fireLastRef.current = { x: e.clientX, y: e.clientY };
    // Right-side fire supports drag-to-aim; left-side Sniper fire keeps right-thumb scope aim rock-steady!
    if (!isSniperEquipped) {
      mobileInputRef.current.lookDeltaX += dx;
      mobileInputRef.current.lookDeltaY += dy;
    }
  };

  const handleFireEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    firePointerIdRef.current = null;
    e.currentTarget.classList.remove("splat-tbtn-firing");
    const heldMs = performance.now() - fireDownAtRef.current;
    if (heldMs < 45) {
      // Guarantee ultra-fast quick taps always survive at least 1 animation frame to fire cleanly
      if (fireReleaseTimerRef.current) clearTimeout(fireReleaseTimerRef.current);
      fireReleaseTimerRef.current = setTimeout(() => {
        fireReleaseTimerRef.current = null;
        if (firePointerIdRef.current === null) {
          mobileInputRef.current.fireHeld = false;
        }
      }, 55);
    } else {
      mobileInputRef.current.fireHeld = false;
    }
  };

  // --- ADS / SCOPE TOGGLE BUTTON ---
  const handleToggleMobileAds = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    splatSound.unlock();
    const next = !mobileInputRef.current.adsHeld;
    mobileInputRef.current.adsHeld = next;
    setIsAdsVisual(next);
  };

  // --- JUMP / CROUCH BUTTON (Tap = Jump / Stand, Long-press = Toggle Crouch) ---
  const handleJumpDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    splatSound.unlock();
    if (jumpPointerIdRef.current !== null) return;
    jumpPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    jumpHeldLongRef.current = false;
    if (jumpHoldTimerRef.current) clearTimeout(jumpHoldTimerRef.current);
    jumpHoldTimerRef.current = setTimeout(() => {
      jumpHeldLongRef.current = true;
      const next = !mobileInputRef.current.crouchHeld;
      mobileInputRef.current.crouchHeld = next;
      setIsCrouchMobile(next);
    }, 240);
  };

  const handleJumpEnd = (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    if (jumpPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    jumpPointerIdRef.current = null;
    if (jumpHoldTimerRef.current) {
      clearTimeout(jumpHoldTimerRef.current);
      jumpHoldTimerRef.current = null;
    }
    if (!cancelled && !jumpHeldLongRef.current) {
      if (mobileInputRef.current.crouchHeld) {
        mobileInputRef.current.crouchHeld = false;
        setIsCrouchMobile(false);
      } else {
        mobileInputRef.current.jumpQueued = true;
      }
    }
  };

  const respawnSec =
    !isAlive && localUnit && localUnit.respawnAt > 0
      ? Math.max(1, Math.ceil((localUnit.respawnAt - Date.now()) / 1000))
      : 0;
  const lastAttackerName = useMemo(() => {
    if (!localUnit?.lastAttackerId || !hud?.units) return null;
    return hud.units.find((u) => u.id === localUnit.lastAttackerId)?.name ?? null;
  }, [localUnit?.lastAttackerId, hud?.units]);

  const isLongshotScope =
    isAdsVisual && activeWeapon === "LONGSHOT" && isAlive && matchStatus === "playing";
  const moveSpeed = localUnit ? Math.hypot(localUnit.vx, localUnit.vz) : 0;
  const crosshairGap = isAdsVisual ? 5 : Math.min(18, 9 + moveSpeed * 0.75);

  const beaconNorm = Math.max(
    -1,
    Math.min(1, Math.abs(beaconProgress) > 1.05 ? beaconProgress / 100 : beaconProgress)
  );
  const beaconFillPct = Math.abs(beaconNorm) * 50;
  const beaconColor = beaconContested
    ? "#fbbf24"
    : beaconOwner === "cyan" || beaconNorm > 0.05
    ? "#00f2fe"
    : beaconOwner === "coral" || beaconNorm < -0.05
    ? "#ff4b6e"
    : "#94a3b8";

  const sortedLeaderboard = useMemo(() => {
    const list = hud?.units ?? netBridge.unitsRef.current;
    return [...list].sort(
      (a, b) => b.score - a.score || b.tags - a.tags || b.paintScore - a.paintScore
    );
  }, [hud?.units, netBridge.unitsRef]);

  const winnerTeam =
    hud?.winnerTeam ??
    (cyanScore > coralScore ? "cyan" : coralScore > cyanScore ? "coral" : "draw");
  const mvp = sortedLeaderboard[0] ?? null;

  const visibleKillFeed = killFeed.length > 0 ? killFeed : (hud?.killFeed ?? []).slice(0, 4);
  const lowAmmo = ammo <= Math.max(2, Math.ceil(activeWeaponSpec.mag * 0.25));
  const touchSensVal = clientSettings.touchSensitivity ?? 1.1;
  const aimAssistEnabled = clientSettings.aimAssist ?? true;

  // SVG ring circumferences for mobile Bomb (r=23) & Reload (r=21)
  const bombRingCirc = 144.51;
  const reloadRingCirc = 131.95;

  return (
    <div
      className={`splat-root ${isTouchDevice ? "splat-is-touch" : ""} ${
        isSniperEquipped ? "splat-sniper-left-fire" : ""
      }`}
      dir="rtl"
    >
      {/* 3D WebGL Medina Arena Canvas */}
      <div className="splat-canvas-host">
        <SplatArenaCanvas
          ref={arenaRef}
          localPlayerId={localPlayerId}
          localPlayerName={localPlayerName}
          localTeam={localTeam}
          mapId={activeMapId}
          netBridge={netBridge}
          settings={clientSettings}
          mobileInputRef={mobileInputRef}
          minimapCanvasRef={minimapCanvasRef}
          callbacks={callbacks}
        />
      </div>

      {/* Team-Colored Paint-Splatter Damage Edge Vignette */}
      <div
        className="splat-damage-vignette"
        style={{
          opacity: damageArc ? damageArc.intensity * 0.78 : 0,
          background:
            damageArc?.team === "cyan"
              ? "radial-gradient(circle at center, transparent 48%, rgba(0, 242, 254, 0.55) 86%, rgba(14, 165, 233, 0.85) 100%)"
              : "radial-gradient(circle at center, transparent 48%, rgba(255, 75, 110, 0.58) 86%, rgba(225, 29, 72, 0.88) 100%)",
        }}
      />

      {/* ===================================================================
          TOP HUD: Mobile Single Safe-Area Row vs Desktop 3-Zone Header
         =================================================================== */}
      {isTouchDevice ? (
        <div className="splat-mobile-top-row" dir="ltr">
          {/* Compact Left Controls: Exit + 3P/1P + Settings */}
          <div className="splat-mobile-top-actions">
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="splat-m-icon-btn splat-glass"
                title="خروج / رجوع"
                aria-label="خروج"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-300" />
              </button>
            )}
            <button
              type="button"
              onClick={handleTogglePerspective}
              className={`splat-m-cam-pill ${perspective === "fps" ? "splat-cam-pill-fps" : ""}`}
              title="تبديل المنظور"
            >
              <Camera className="w-3 h-3" />
              <span>{perspective === "tps" ? "3P" : "1P"}</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="splat-m-icon-btn splat-glass"
              title="الإعدادات"
              aria-label="الإعدادات"
            >
              <Settings2 className="w-3.5 h-3.5 text-amber-300" />
            </button>
          </div>

          {/* Ultra-Compact Mobile Scoreboard Pill */}
          <div className="splat-mobile-scoreboard splat-glass">
            <div className="splat-m-score-side">
              <span className="splat-m-score-num splat-score-cyan">{cyanScore}</span>
              {localTeam === "cyan" && <span className="splat-m-star text-cyan-300">★</span>}
            </div>

            <div className="splat-m-score-center">
              <div className="flex items-center gap-1.5">
                <span
                  className="splat-m-beacon-dot"
                  style={{
                    background: beaconColor,
                    boxShadow: `0 0 8px ${beaconColor}`,
                  }}
                />
                <span
                  className={`splat-m-timer ${remainingSec <= 20 ? "splat-timer-urgent" : ""}`}
                >
                  {formatClock(remainingSec)}
                </span>
              </div>
              <div className="splat-m-paint-bar">
                <div style={{ width: `${paintCyan}%`, background: "#00f2fe" }} />
                <div style={{ flex: 1 }} />
                <div style={{ width: `${paintCoral}%`, background: "#ff4b6e" }} />
              </div>
            </div>

            <div className="splat-m-score-side">
              {localTeam === "coral" && <span className="splat-m-star text-rose-300">★</span>}
              <span className="splat-m-score-num splat-score-coral">{coralScore}</span>
            </div>
          </div>

          {/* Right spacer keeps scoreboard optically balanced in landscape where radar sits top-right */}
          <div className="splat-mobile-top-spacer" aria-hidden="true" />
        </div>
      ) : (
        <>
          {/* DESKTOP TOP-LEFT: Mode/Room Badge + Mute + Fullscreen + Settings + Exit */}
          <div className="splat-top-left" dir="ltr">
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="splat-icon-btn splat-glass"
                title="خروج / رجوع"
              >
                <LogOut className="w-4 h-4 text-rose-300" />
              </button>
            )}
            <div className="splat-icon-btn splat-glass splat-mode-badge" style={{ cursor: "default" }}>
              <span className="text-[11px] font-black text-cyan-300">
                {mode === "room" && roomCode ? `ROOM ${roomCode}` : "SOLO 3v3"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => updateSettings({ muted: !clientSettings.muted })}
              className="splat-icon-btn splat-glass"
              title={clientSettings.muted ? "تشغيل الصوت" : "كتم الصوت"}
            >
              {clientSettings.muted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-amber-300" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="splat-icon-btn splat-glass"
              title="ملء الشاشة"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4 text-cyan-300" />
              ) : (
                <Maximize2 className="w-4 h-4 text-cyan-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                if (document.pointerLockElement) document.exitPointerLock?.();
                setSettingsOpen(true);
              }}
              className="splat-icon-btn splat-glass"
              title="الإعدادات"
            >
              <Settings2 className="w-4 h-4 text-amber-300" />
            </button>
          </div>

          {/* DESKTOP TOP CENTER: Full Scoreboard + Timer + Beacon + Paint Coverage */}
          <div className="splat-top-bar splat-glass" dir="ltr">
            {/* Cyan Team */}
            <div className="splat-team-score">
              <div className="splat-team-score-row">
                <span className="splat-score-num splat-score-cyan">{cyanScore}</span>
                <span className="splat-team-label text-cyan-200">
                  {localTeam === "cyan" ? "السماوي ★" : "السماوي"}
                </span>
              </div>
              <div className="splat-progress-track">
                <div
                  className="splat-progress-fill-cyan"
                  style={{
                    width: `${Math.min(100, (cyanScore / Math.max(1, targetScore)) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Center Timer + Beacon + Paint % */}
            <div className="splat-center-meta">
              <div className={`splat-timer ${remainingSec <= 20 ? "splat-timer-urgent" : ""}`}>
                {formatClock(remainingSec)}
              </div>
              <div
                className="splat-beacon-pill"
                style={{ borderColor: `${beaconColor}88`, color: beaconColor }}
              >
                <span>
                  {beaconContested
                    ? "⚔️ صراع البرج"
                    : beaconOwner === "cyan"
                    ? "⚡ برج السماوي"
                    : beaconOwner === "coral"
                    ? "🔥 برج المرجاني"
                    : "◈ البرج محايد"}
                </span>
              </div>
              <div className="splat-beacon-bar">
                <div
                  style={{
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    left: beaconNorm >= 0 ? "50%" : `${50 - beaconFillPct}%`,
                    width: `${beaconFillPct}%`,
                    background: beaconColor,
                    transition: "width 120ms linear, left 120ms linear",
                  }}
                />
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-slate-300">
                <span className="text-cyan-300">{paintCyan}%</span>
                <div className="splat-paint-bar">
                  <div style={{ width: `${paintCyan}%`, background: "#00f2fe" }} />
                  <div style={{ flex: 1 }} />
                  <div style={{ width: `${paintCoral}%`, background: "#ff4b6e" }} />
                </div>
                <span className="text-rose-300">{paintCoral}%</span>
              </div>
            </div>

            {/* Coral Team */}
            <div className="splat-team-score">
              <div className="splat-team-score-row">
                <span className="splat-team-label text-rose-200">
                  {localTeam === "coral" ? "★ المرجاني" : "المرجاني"}
                </span>
                <span className="splat-score-num splat-score-coral">{coralScore}</span>
              </div>
              <div className="splat-progress-track">
                <div
                  className="splat-progress-fill-coral"
                  style={{
                    width: `${Math.min(100, (coralScore / Math.max(1, targetScore)) * 100)}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </>
      )}

      {/* LIVE ZONE / LANDMARK HUD PILL (Updates smoothly as you explore rooms, rooftops & hiding spots!) */}
      {matchStatus !== "ended" && currentZone && (
        <div
          key={currentZone.id}
          className={`splat-zone-pill splat-glass splat-zone-${currentZone.kind}`}
          dir="rtl"
          data-zone-id={currentZone.id}
        >
          <span className="splat-zone-icon" aria-hidden="true">
            {currentZone.icon}
          </span>
          <div className="splat-zone-text">
            <span className="splat-zone-ar">{currentZone.nameAr}</span>
            <span className="splat-zone-en" dir="ltr">
              {currentZone.nameEn}
            </span>
          </div>
          <span className="splat-zone-kind-tag">{ZONE_KIND_LABELS[currentZone.kind]}</span>
        </div>
      )}

      {/* TOP-RIGHT: Single Mounted Live 2D Minimap Canvas + Killfeed (Auto-Compacts on Mobile!) */}
      <div className="splat-top-right">
        <div className="splat-minimap-frame splat-glass">
          <div className="splat-minimap-header" dir="rtl">
            <span className="splat-minimap-map-name" title={activeMap.nameAr}>
              {MAP_ICONS[activeMap.id] ?? "🗺️"} {activeMap.nameAr}
            </span>
            <span className="splat-minimap-size" dir="ltr">
              {activeMap.sizeLabel}
            </span>
          </div>
          <canvas
            ref={minimapCanvasRef}
            width={180}
            height={140}
            className="splat-minimap-canvas"
          />
        </div>

        <div className="splat-killfeed" dir="rtl">
          {visibleKillFeed.slice(0, isTouchDevice ? 2 : 4).map((kf) => (
            <div key={kf.id} className="splat-kill-item splat-glass">
              <span
                className="splat-kill-name"
                style={{
                  color:
                    kf.killerTeam === "cyan"
                      ? TEAM_COLORS.cyan.primaryHex
                      : TEAM_COLORS.coral.primaryHex,
                }}
              >
                {kf.killerName}
              </span>
              <span className="text-[10px] px-1 py-0.5 rounded bg-white/10 text-amber-300 shrink-0">
                {kf.weapon === "PAINT_BOMB"
                  ? "💣"
                  : kf.weapon === "LONGSHOT"
                  ? "🎯"
                  : kf.weapon === "SPLATTER"
                  ? "💥"
                  : "🎨"}
                {kf.isHeadshot ? "★" : ""}
              </span>
              <span
                className="splat-kill-name"
                style={{
                  color:
                    kf.victimTeam === "cyan"
                      ? TEAM_COLORS.cyan.primaryHex
                      : TEAM_COLORS.coral.primaryHex,
                }}
              >
                {kf.victimName}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* CENTER RETICLE, SNIPER SCOPE, HITMARKER & DIRECTIONAL DAMAGE ARC */}
      <div className="splat-reticle-layer">
        {isLongshotScope ? (
          <div className="splat-sniper-scope">
            <div className="splat-sniper-ring">
              <div className="splat-sniper-h" />
              <div className="splat-sniper-v" />
            </div>
          </div>
        ) : (
          isAlive &&
          matchStatus === "playing" && (
            <div className="splat-crosshair">
              <div className="splat-xhair-dot" />
              <div
                className="splat-xhair-arm splat-xhair-top"
                style={{ transform: `translateY(-${crosshairGap}px)` }}
              />
              <div
                className="splat-xhair-arm splat-xhair-bottom"
                style={{ transform: `translateY(${crosshairGap}px)` }}
              />
              <div
                className="splat-xhair-arm splat-xhair-left"
                style={{ transform: `translateX(-${crosshairGap}px)` }}
              />
              <div
                className="splat-xhair-arm splat-xhair-right"
                style={{ transform: `translateX(${crosshairGap}px)` }}
              />
            </div>
          )
        )}

        {/* Crisp Hitmarker */}
        {hitmarker && (
          <div key={hitmarker.id} className="splat-hitmarker">
            {[45, 135, 225, 315].map((deg) => {
              const color =
                hitmarker.kind === "elim"
                  ? "#ff4b6e"
                  : hitmarker.kind === "headshot"
                  ? "#fbbf24"
                  : "#ffffff";
              return (
                <span
                  key={deg}
                  className="splat-hitmarker-line"
                  style={{
                    background: color,
                    boxShadow: `0 0 8px ${color}`,
                    transform: `translate(-50%, -50%) rotate(${deg}deg) translateX(${
                      hitmarker.kind === "headshot" ? 9 : 7
                    }px)`,
                  }}
                />
              );
            })}
          </div>
        )}

        {/* Directional Damage Indicator Arc */}
        {damageArc && (
          <div
            className="splat-dmg-arc-wrap"
            style={{
              opacity: damageArc.intensity,
              transform: `rotate(${damageArc.angleRad}rad)`,
            }}
          >
            <svg viewBox="0 0 120 120" className="w-full h-full">
              <path
                d="M 32 16 A 50 50 0 0 1 88 16"
                fill="none"
                stroke={damageArc.team === "cyan" ? "#00f2fe" : "#ff4b6e"}
                strokeWidth="7"
                strokeLinecap="round"
              />
            </svg>
          </div>
        )}
      </div>

      {/* SPAWN SHIELD ACTIVE BADGE */}
      {isAlive && spawnShieldMs > 0 && matchStatus === "playing" && (
        <div className="splat-shield-badge splat-glass">
          <Shield className="w-3.5 h-3.5 text-cyan-300" />
          <span>🛡️ درع حماية</span>
          <span className="font-mono text-xs text-white">
            {(spawnShieldMs / 1000).toFixed(1)}s
          </span>
        </div>
      )}

      {/* ===================================================================
          COMBAT STATUS & WEAPONS: Sleek Mobile Combat Strip vs Desktop Dock
         =================================================================== */}
      {matchStatus !== "ended" &&
        (isTouchDevice ? (
          <div
            className="splat-mobile-combat-strip splat-glass"
            dir="rtl"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {/* Slim HP Bar + Live Reload Progress */}
            <div className="splat-m-hp-row" dir="ltr">
              <span
                className={`text-[10px] font-black tabular-nums shrink-0 ${
                  hp <= 30 ? "text-rose-400 animate-pulse" : "text-cyan-300"
                }`}
              >
                HP {hp}
              </span>
              <div className="splat-m-hp-track">
                <div
                  className="splat-hp-fill"
                  style={{
                    width: `${Math.min(100, (hp / maxHp) * 100)}%`,
                    background:
                      hp <= 30
                        ? "linear-gradient(90deg, #ff4b6e, #f43f5e)"
                        : "linear-gradient(90deg, #0ea5e9, #00f2fe)",
                  }}
                />
              </div>
              {isReloading ? (
                <span className="text-[10px] font-black text-amber-300 tabular-nums shrink-0">
                  {Math.min(100, Math.round(reloadProgress * 100))}%
                </span>
              ) : (
                <span
                  className={`text-[10px] font-black tabular-nums shrink-0 ${
                    lowAmmo ? "text-rose-300" : "text-slate-200"
                  }`}
                >
                  {ammo}/{activeWeaponSpec.mag}
                </span>
              )}
            </div>

            {/* 3 Directly-Tappable Weapon Pills */}
            <div className="splat-m-weapon-pills">
              {WEAPON_ORDER.map((wId) => {
                const active = activeWeapon === wId;
                const lbl = WEAPON_SHORT_LABELS[wId];
                return (
                  <button
                    key={wId}
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      splatSound.unlock();
                      arenaRef.current?.selectWeapon(wId);
                    }}
                    className={`splat-m-weapon-pill ${
                      active ? "splat-m-weapon-pill-active" : ""
                    }`}
                  >
                    <span>{lbl.ar}</span>
                    {active && (
                      <span
                        className={`splat-m-ammo-chip ${
                          isReloading
                            ? "bg-amber-400/25 text-amber-200"
                            : lowAmmo
                            ? "bg-rose-500/30 text-rose-200"
                            : "bg-cyan-400/20 text-cyan-200"
                        }`}
                        dir="ltr"
                      >
                        {isReloading ? "..." : ammo}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="splat-bottom-dock splat-glass" dir="ltr">
            {/* HP Bar */}
            <div className="splat-hp-block">
              <div className="splat-hp-header">
                <span className="text-slate-300">HP</span>
                <span className={hp <= 30 ? "text-rose-400 animate-pulse" : "text-cyan-300"}>
                  {hp} / {maxHp}
                </span>
              </div>
              <div className="splat-hp-track">
                <div
                  className="splat-hp-fill"
                  style={{
                    width: `${Math.min(100, (hp / maxHp) * 100)}%`,
                    background:
                      hp <= 30
                        ? "linear-gradient(90deg, #ff4b6e, #f43f5e)"
                        : "linear-gradient(90deg, #0ea5e9, #00f2fe)",
                  }}
                />
              </div>
            </div>

            {/* 3 Weapon Slots */}
            <div className="splat-weapons-row">
              {WEAPON_ORDER.map((wId) => {
                const active = activeWeapon === wId;
                const lbl = WEAPON_SHORT_LABELS[wId];
                return (
                  <button
                    key={wId}
                    type="button"
                    onClick={() => arenaRef.current?.selectWeapon(wId)}
                    className={`splat-weapon-slot ${active ? "splat-weapon-slot-active" : ""}`}
                  >
                    <span className="text-[10px] font-black opacity-75">[{lbl.key}]</span>
                    <span className="text-[11px] font-black leading-tight">{lbl.ar}</span>
                  </button>
                );
              })}
            </div>

            {/* Ammo Counter & Visual Reload Bar */}
            <div className="splat-ammo-block">
              {isReloading ? (
                <div className="w-full flex flex-col items-center gap-1">
                  <span className="text-[10px] font-black text-amber-300">تعمير...</span>
                  <div className="splat-progress-track">
                    <div
                      style={{
                        width: `${Math.min(100, Math.round(reloadProgress * 100))}%`,
                        height: "100%",
                        background: "#fbbf24",
                      }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="splat-ammo-num text-white">
                    {ammo}
                    <span className="text-xs font-bold text-slate-400">
                      /{activeWeaponSpec.mag}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400">[R] تعمير</span>
                </>
              )}
            </div>

            {/* Paint Bomb [Q] Cooldown Ring */}
            <button
              type="button"
              onClick={() => arenaRef.current?.triggerBomb()}
              className={`splat-bomb-pill ${bombFrac >= 0.99 ? "splat-bomb-ready" : ""}`}
              title="قنبلة الصباغة [Q]"
            >
              <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 46 46">
                <circle
                  cx="23"
                  cy="23"
                  r="19"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="3"
                />
                <circle
                  cx="23"
                  cy="23"
                  r="19"
                  fill="none"
                  stroke={bombFrac >= 0.99 ? "#fbbf24" : "#00f2fe"}
                  strokeWidth="3"
                  strokeDasharray={119.38}
                  strokeDashoffset={119.38 * (1 - Math.max(0, Math.min(1, bombFrac)))}
                  strokeLinecap="round"
                />
              </svg>
              <div className="relative flex flex-col items-center leading-none">
                <Flame className="w-4 h-4 text-amber-300" />
                <span className="text-[9px] font-black text-amber-100 mt-0.5">Q</span>
              </div>
            </button>

            {/* 1-Tap 3P / 1P Camera Toggle Pill (Desktop) */}
            <button
              type="button"
              onClick={handleTogglePerspective}
              className={`splat-cam-pill ${perspective === "fps" ? "splat-cam-pill-fps" : ""}`}
              title="تبديل المنظور [V]"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{perspective === "tps" ? "3P كتف [V]" : "1P أول [V]"}</span>
            </button>
          </div>
        ))}

      {/* ===================================================================
          CoD-MOBILE / PUBG-MOBILE GRADE TOUCH CONTROLS (Touch Devices Only)
         =================================================================== */}
      {isTouchDevice && matchStatus === "playing" && !settingsOpen && isAlive && (
        <div className="splat-mobile-layer">
          {/* Dynamic Floating Left Joystick Zone (44% × 55% bottom-left, ZERO React setState!) */}
          <div
            className="splat-joy-zone"
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyEnd}
            onPointerCancel={handleJoyEnd}
            onLostPointerCapture={handleJoyEnd}
          >
            <div ref={joyBaseRef} className="splat-joy-base">
              <div className="splat-joy-sprint-arc" aria-hidden="true" />
              <div ref={joyKnobRef} className="splat-joy-knob" />
            </div>
          </div>

          {/* SNIPER LEFT-SIDE FIRE BUTTON (Shown ONLY on LEFT when LONGSHOT is equipped so right thumb aims scope!) */}
          {isSniperEquipped && (
            <button
              ref={fireBtnRef}
              type="button"
              data-fire-side="left"
              className="splat-tbtn splat-tbtn-fire-left"
              onPointerDown={handleFireDown}
              onPointerMove={handleFireMove}
              onPointerUp={handleFireEnd}
              onPointerCancel={handleFireEnd}
              onLostPointerCapture={handleFireEnd}
              aria-label="إطلاق القناص"
            >
              <Crosshair className="w-7 h-7 text-amber-200 drop-shadow" />
              <span className="text-[11px] leading-none mt-0.5">إطلاق</span>
            </button>
          )}

          {/* Right Touch-Look Surface */}
          <div
            className="splat-look-zone"
            onPointerDown={handleLookDown}
            onPointerMove={handleLookMove}
            onPointerUp={handleLookEnd}
            onPointerCancel={handleLookEnd}
            onLostPointerCapture={handleLookEnd}
          />

          {/* Ergonomic Right-Thumb Arc (Zero Overlap! Fire moves to LEFT when Sniper is equipped) */}
          <div
            className={`splat-touch-cluster ${
              isSniperEquipped ? "splat-touch-cluster-sniper" : ""
            }`}
          >
            {/* 1. Primary Fire + Aim-While-Firing Drag Button (78px — Right side for Marker & Splatter only) */}
            {!isSniperEquipped && (
              <button
                ref={fireBtnRef}
                type="button"
                data-fire-side="right"
                className="splat-tbtn splat-tbtn-fire"
                onPointerDown={handleFireDown}
                onPointerMove={handleFireMove}
                onPointerUp={handleFireEnd}
                onPointerCancel={handleFireEnd}
                onLostPointerCapture={handleFireEnd}
                aria-label="إطلاق وتصويب"
              >
                <Crosshair className="w-7 h-7 drop-shadow" />
                <span className="text-[11px] leading-none mt-0.5">إطلاق</span>
              </button>
            )}

            {/* 2. ADS / Scope Toggle Button (52px) */}
            <button
              type="button"
              className={`splat-tbtn splat-tbtn-ads ${isAdsVisual ? "splat-tbtn-ads-active" : ""}`}
              onPointerDown={handleToggleMobileAds}
              aria-label="تصويب / منظار"
            >
              <Target className="w-5 h-5" />
              <span className="text-[9px] leading-none mt-0.5">
                {activeWeapon === "LONGSHOT" ? "منظار" : "تصويب"}
              </span>
            </button>

            {/* 3. Jump / Crouch Button (54px: Tap = Jump, Hold = Toggle Crouch) */}
            <button
              type="button"
              className={`splat-tbtn splat-tbtn-jump ${
                isCrouchMobile ? "splat-tbtn-crouch-active" : ""
              }`}
              onPointerDown={handleJumpDown}
              onPointerUp={(e) => handleJumpEnd(e, false)}
              onPointerCancel={(e) => handleJumpEnd(e, true)}
              onLostPointerCapture={(e) => handleJumpEnd(e, true)}
              aria-label="قفز أو انحناء"
            >
              {isCrouchMobile ? (
                <ChevronDown className="w-5 h-5 text-cyan-200" />
              ) : (
                <ArrowUp className="w-5 h-5 text-cyan-200" />
              )}
              <span className="text-[9px] leading-none">
                {isCrouchMobile ? "انحناء" : "قفز"}
              </span>
            </button>

            {/* 4. Paint Bomb Button (52px) with Live SVG Cooldown Progress Ring */}
            <button
              type="button"
              className={`splat-tbtn splat-tbtn-bomb ${
                bombFrac >= 0.99 ? "splat-tbtn-bomb-ready" : ""
              }`}
              onPointerDown={(e) => {
                e.stopPropagation();
                splatSound.unlock();
                mobileInputRef.current.bombQueued = true;
              }}
              aria-label="قنبلة الصباغة"
            >
              <svg className="splat-tbtn-ring" viewBox="0 0 52 52" aria-hidden="true">
                <circle
                  cx="26"
                  cy="26"
                  r="23"
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="3.2"
                />
                <circle
                  cx="26"
                  cy="26"
                  r="23"
                  fill="none"
                  stroke={bombFrac >= 0.99 ? "#fbbf24" : "#00f2fe"}
                  strokeWidth="3.2"
                  strokeDasharray={bombRingCirc}
                  strokeDashoffset={bombRingCirc * (1 - Math.max(0, Math.min(1, bombFrac)))}
                  strokeLinecap="round"
                />
              </svg>
              <Flame
                className={`w-4 h-4 relative z-10 ${
                  bombFrac >= 0.99 ? "text-amber-300" : "text-slate-400"
                }`}
              />
              <span className="text-[9px] leading-none relative z-10 mt-0.5">
                {bombFrac >= 0.99 ? "قنبلة" : `${Math.round(bombFrac * 100)}%`}
              </span>
            </button>

            {/* 5. Reload Button (48px) with Live Ammo Count & Reload Ring */}
            <button
              type="button"
              className={`splat-tbtn splat-tbtn-reload ${
                isReloading ? "splat-tbtn-reloading" : lowAmmo ? "splat-tbtn-low-ammo" : ""
              }`}
              onPointerDown={(e) => {
                e.stopPropagation();
                splatSound.unlock();
                mobileInputRef.current.reloadQueued = true;
              }}
              aria-label="تعمير الذخيرة"
            >
              {isReloading && (
                <svg className="splat-tbtn-ring" viewBox="0 0 48 48" aria-hidden="true">
                  <circle
                    cx="24"
                    cy="24"
                    r="21"
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="3"
                  />
                  <circle
                    cx="24"
                    cy="24"
                    r="21"
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth="3"
                    strokeDasharray={reloadRingCirc}
                    strokeDashoffset={
                      reloadRingCirc * (1 - Math.max(0, Math.min(1, reloadProgress)))
                    }
                    strokeLinecap="round"
                  />
                </svg>
              )}
              <RotateCcw
                className={`w-3.5 h-3.5 relative z-10 ${
                  isReloading ? "text-amber-300 animate-spin" : "text-cyan-200"
                }`}
              />
              <span
                className={`text-[11px] font-black leading-none tabular-nums relative z-10 mt-0.5 ${
                  lowAmmo ? "text-rose-300" : "text-white"
                }`}
                dir="ltr"
              >
                {ammo}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* 3-2-1 PRE-MATCH COUNTDOWN BANNER */}
      {matchStatus === "countdown" && (
        <div className="splat-countdown-banner">
          <div className="px-4 py-1.5 rounded-full splat-glass text-xs font-black text-amber-300 mb-2 flex items-center gap-2">
            <span>{MAP_ICONS[activeMap.id] ?? "🗺️"}</span>
            <span>{activeMap.nameAr}</span>
            <span className="text-[10px] text-cyan-300 font-mono" dir="ltr">
              {activeMap.sizeLabel}
            </span>
          </div>
          <div key={countdownSec} className="splat-countdown-digit">
            {countdownSec}
          </div>
          <div className="mt-2 px-3.5 py-1 rounded-full splat-glass text-[11px] font-bold text-slate-200 max-w-[85vw] text-center">
            {activeMap.taglineAr}
          </div>
        </div>
      )}

      {/* 3s RESPAWN BANNER */}
      {matchStatus === "playing" && !isAlive && (
        <div className="splat-countdown-banner">
          <div className="splat-glass rounded-3xl px-6 py-4 text-center border border-rose-400/50 max-w-[90vw]">
            <p className="text-sm font-black text-rose-300 mb-1">
              {lastAttackerName ? `تصبغتي من طرف ${lastAttackerName} 🎨💥` : "تم إقصاؤك 🎨💥"}
            </p>
            <p className="text-xl sm:text-2xl font-black text-white">
              جاري الإحياء خلال <span className="text-cyan-300">{respawnSec}</span> ث...
            </p>
          </div>
        </div>
      )}

      {/* DESKTOP CLICK-TO-PLAY OVERLAY (Locks pointer cleanly WITHOUT firing!) */}
      {!isTouchDevice && matchStatus === "playing" && !pointerLocked && !settingsOpen && (
        <div
          className="splat-overlay-backdrop"
          style={{ cursor: "pointer" }}
          onClick={() => {
            splatSound.unlock();
            arenaRef.current?.requestPointerLock();
          }}
        >
          <div className="splat-glass rounded-3xl px-8 py-6 max-w-md w-full text-center border border-cyan-400/45 shadow-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-xs font-black mb-3">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {activeMap.nameAr} • {activeMap.sizeLabel}
              </span>
            </div>
            <h2 className="text-2xl font-black text-white mb-2">انقر للتحكم واللعب</h2>
            <p className="text-xs text-slate-300 leading-relaxed mb-4">
              انقر للتحكم واللعب • <strong className="text-cyan-300">V</strong> للتبديل بين{" "}
              <strong className="text-cyan-300">3P</strong> و{" "}
              <strong className="text-amber-300">1P</strong> •{" "}
              <strong className="text-rose-300">ESC</strong> للإعدادات
            </p>
            <div className="grid grid-cols-3 gap-2 text-[11px] font-bold text-slate-200 mb-4" dir="ltr">
              <div className="rounded-xl bg-white/5 px-2 py-1.5 border border-white/10">
                {clientSettings.azerty ? "ZQSD" : "WASD"} Move
              </div>
              <div className="rounded-xl bg-white/5 px-2 py-1.5 border border-white/10">
                1/2/3 Weapons
              </div>
              <div className="rounded-xl bg-white/5 px-2 py-1.5 border border-white/10">
                Q Paint Bomb
              </div>
            </div>
            <span className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 font-black text-sm shadow-lg">
              دخول للمعركة ⚡
            </span>
          </div>
        </div>
      )}

      {/* VICTORY PODIUM OVERLAY */}
      {matchStatus === "ended" && (
        <div className="splat-overlay-backdrop">
          <div className="splat-glass rounded-3xl p-5 sm:p-6 max-w-lg w-full text-center border border-amber-400/50 shadow-2xl max-h-[88dvh] overflow-y-auto">
            <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto mb-2.5 rounded-2xl bg-amber-400/15 border border-amber-300/60 flex items-center justify-center">
              <Trophy className="w-7 h-7 sm:w-8 sm:h-8 text-amber-300" />
            </div>

            <h2
              className="text-xl sm:text-3xl font-black mb-1"
              style={{
                color:
                  winnerTeam === "cyan"
                    ? "#00f2fe"
                    : winnerTeam === "coral"
                    ? "#ff4b6e"
                    : "#fbbf24",
              }}
            >
              {winnerTeam === "cyan"
                ? "فاز الفريق السماوي! ⚡🎨"
                : winnerTeam === "coral"
                ? "فاز الفريق المرجاني! 🔥🎨"
                : "تعادل ناري فـ المدينة! ✨🎨"}
            </h2>

            <div className="flex items-center justify-center gap-6 my-2.5" dir="ltr">
              <div className="text-center">
                <div className="text-2xl sm:text-3xl font-black splat-score-cyan">{cyanScore}</div>
                <div className="text-[11px] font-bold text-cyan-200">
                  Cyan • {paintCyan}% صباغة
                </div>
              </div>
              <span className="text-slate-500 font-black text-xl">-</span>
              <div className="text-center">
                <div className="text-2xl sm:text-3xl font-black splat-score-coral">{coralScore}</div>
                <div className="text-[11px] font-bold text-rose-200">
                  Coral • {paintCoral}% صباغة
                </div>
              </div>
            </div>

            {mvp && (
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/15 border border-amber-300/45 text-amber-200 text-xs font-black mb-3.5">
                <span>👑 MVP: {mvp.name}</span>
                <span>
                  ({mvp.tags} إقصاء • {mvp.score} نقطة)
                </span>
              </div>
            )}

            {/* Leaderboard */}
            <div className="space-y-1.5 mb-4 text-right">
              {sortedLeaderboard.slice(0, 6).map((u, idx) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-black text-amber-300 w-4">{idx + 1}.</span>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{
                        background:
                          u.team === "cyan"
                            ? TEAM_COLORS.cyan.primaryHex
                            : TEAM_COLORS.coral.primaryHex,
                      }}
                    />
                    <span className="font-bold text-white truncate">
                      {u.name} {u.id === localPlayerId ? "(أنت)" : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 font-mono text-[11px]" dir="ltr">
                    <span className="text-emerald-300">{u.tags}T</span>
                    <span className="text-rose-300">{u.deaths}D</span>
                    <span className="font-black text-amber-300">{u.score} pts</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Quick Map Switcher for Next Round (Solo / Room Host) */}
            {canChangeMap && (
              <div className="mb-3.5 p-2.5 rounded-2xl bg-white/5 border border-white/10 text-right">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-black text-slate-200 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-300" />
                    <span>خريطة الجولة القادمة:</span>
                  </span>
                  <span className="text-[10px] font-mono text-cyan-300" dir="ltr">
                    {activeMap.sizeLabel}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {SPLAT_MAP_ORDER.map((id) => {
                    const m = SPLAT_MAPS[id];
                    const selected = activeMapId === id;
                    const isMega = id === "casablanca_streets";
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleSwitchMap(id)}
                        className={`px-2.5 py-2 rounded-xl border text-right transition-all ${
                          isMega ? "col-span-2" : ""
                        } ${
                          selected
                            ? isMega
                              ? "bg-amber-500/20 border-amber-300 text-white"
                              : "bg-cyan-500/20 border-cyan-400 text-white"
                            : "bg-black/25 border-white/10 text-slate-300 hover:border-white/25"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px] font-black">
                          <span className="truncate">
                            {MAP_ICONS[id] ?? "🗺️"} {m.nameAr}
                          </span>
                          {selected && <Check className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                        </div>
                        <div className="text-[9px] font-mono text-slate-400 mt-0.5" dir="ltr">
                          {m.sizeLabel} • {m.badgeAr ?? ""}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {canChangeMap && (
                <button
                  type="button"
                  onClick={handleRematch}
                  className="flex-1 min-w-[160px] min-h-[48px] py-3 px-5 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-400 to-amber-400 text-slate-950 font-black text-sm shadow-lg hover:brightness-110 active:scale-95 transition-all"
                >
                  لعب جولة جديدة / Rematch 🔥
                </button>
              )}
              {onExit && (
                <button
                  type="button"
                  onClick={onExit}
                  className="min-h-[48px] py-3 px-5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-sm"
                >
                  رجوع للقائمة
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          MOBILE-FIRST SCROLLABLE SETTINGS MODAL / DRAWER
         =================================================================== */}
      {settingsOpen && (
        <div
          className="splat-overlay-backdrop"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="splat-settings-card splat-glass rounded-3xl max-w-md w-full text-right border border-cyan-400/40 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Fixed Header */}
            <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/10 shrink-0">
              <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                <Settings2 className="w-5 h-5 text-amber-300" />
                <span>إعدادات سبلات 3D</span>
              </h3>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-slate-200"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body (Always fits on short 390px landscape phones!) */}
            <div className="splat-settings-body px-5 py-4 space-y-4 text-xs">
              {/* Arena Map Switcher (Solo / Room Host) or Read-Only Map Indicator (Room Guest) */}
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/30 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-white flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-300" />
                    <span>خريطة المعركة (Arena Map)</span>
                  </span>
                  <span className="text-[10px] font-mono text-cyan-300" dir="ltr">
                    {activeMap.sizeLabel}
                  </span>
                </div>
                {canChangeMap ? (
                  <div className="grid grid-cols-2 gap-2">
                    {SPLAT_MAP_ORDER.map((id) => {
                      const m = SPLAT_MAPS[id];
                      const selected = activeMapId === id;
                      const isMega = id === "casablanca_streets";
                      const isBig = id === "grand_souk_district";
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            if (!selected) handleSwitchMap(id);
                          }}
                          className={`p-2.5 rounded-xl border text-right transition-all ${
                            isMega ? "col-span-2" : ""
                          } ${
                            selected
                              ? isMega || isBig
                                ? "bg-amber-400/20 border-amber-300 text-white shadow-[0_0_12px_rgba(251,191,36,0.25)]"
                                : "bg-cyan-400/20 border-cyan-300 text-white shadow-[0_0_12px_rgba(0,242,254,0.25)]"
                              : "bg-black/25 border-white/12 text-slate-300 hover:bg-white/10"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`text-[9px] font-black px-1.5 py-0.5 rounded-full ${
                                isMega
                                  ? "bg-gradient-to-r from-rose-500 via-amber-400 to-yellow-300 text-slate-950"
                                  : isBig
                                  ? "bg-amber-400 text-slate-950"
                                  : "bg-cyan-500/25 text-cyan-200"
                              }`}
                            >
                              {m.badgeAr ?? (isMega ? "الأضخم 🔥" : isBig ? "جديد 🔥" : "كلاسيك")}
                            </span>
                            {selected && <Check className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                          </div>
                          <div className="text-[11px] font-black text-white mt-1 truncate">
                            {MAP_ICONS[id] ?? "🗺️"} {m.nameAr}
                          </div>
                          <div className="text-[9px] font-mono text-slate-400" dir="ltr">
                            {m.sizeLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-black/25 border border-white/10">
                    <span className="font-black text-white">
                      {MAP_ICONS[activeMap.id] ?? "🗺️"} {activeMap.nameAr}
                    </span>
                    <span className="text-[10px] text-slate-400">يختارها القائد</span>
                  </div>
                )}
              </div>

              {/* MOBILE-FIRST TOP CONTROLS: Touch Sensitivity + Aim Assist */}
              {isTouchDevice && (
                <>
                  {/* Touch Sensitivity + 4 Quick 1-Tap Presets */}
                  <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-400/30 space-y-2.5">
                    <div className="flex justify-between font-bold">
                      <span className="text-white">حساسية اللمس (Touch Sensitivity)</span>
                      <span className="text-cyan-300 font-mono" dir="ltr">
                        {touchSensVal.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={3.0}
                      step={0.05}
                      value={touchSensVal}
                      onChange={(e) =>
                        updateSettings({ touchSensitivity: parseFloat(e.target.value) })
                      }
                      className="w-full accent-cyan-400 h-2"
                    />
                    <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                      {TOUCH_SENS_PRESETS.map((preset) => {
                        const active = Math.abs(touchSensVal - preset.value) < 0.03;
                        return (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() => updateSettings({ touchSensitivity: preset.value })}
                            className={`min-h-[36px] px-1.5 py-1 rounded-xl border text-[11px] font-black leading-tight flex flex-col items-center justify-center transition-all active:scale-95 ${
                              active
                                ? "bg-cyan-400/25 border-cyan-300 text-white shadow-[0_0_12px_rgba(0,242,254,0.35)]"
                                : "bg-white/5 border-white/12 text-slate-300 hover:bg-white/10"
                            }`}
                          >
                            <span>{preset.label}</span>
                            <span
                              className={`text-[10px] font-mono ${
                                active ? "text-cyan-200" : "text-slate-400"
                              }`}
                              dir="ltr"
                            >
                              {preset.tag}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mobile Aim Assist Toggle */}
                  <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/5 border border-white/10">
                    <div>
                      <span className="font-bold text-white block">
                        مساعدة التصويب (Mobile Aim Assist)
                      </span>
                      <span className="text-[10px] text-slate-400">
                        تبطيء ذكي للتصويب عند المرور فوق الخصم
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateSettings({ aimAssist: !aimAssistEnabled })}
                      className={`min-h-[36px] px-3.5 py-1.5 rounded-xl font-black text-xs border shrink-0 transition-all ${
                        aimAssistEnabled
                          ? "bg-cyan-500/25 border-cyan-400 text-cyan-200"
                          : "bg-white/5 border-white/15 text-slate-400"
                      }`}
                    >
                      {aimAssistEnabled ? "مفعّل ✓" : "مطفأ"}
                    </button>
                  </div>
                </>
              )}

              {/* Desktop Top: Mouse Sensitivity */}
              {!isTouchDevice && (
                <div>
                  <div className="flex justify-between font-bold mb-1">
                    <span className="text-slate-200">حساسية الماوس (Mouse Sensitivity)</span>
                    <span className="text-cyan-300 font-mono" dir="ltr">
                      {clientSettings.mouseSensitivity.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.05}
                    value={clientSettings.mouseSensitivity}
                    onChange={(e) =>
                      updateSettings({ mouseSensitivity: parseFloat(e.target.value) })
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>
              )}

              {/* ADS Multiplier */}
              <div>
                <div className="flex justify-between font-bold mb-1">
                  <span className="text-slate-200">حساسية التصويب (ADS Multiplier)</span>
                  <span className="text-amber-300 font-mono" dir="ltr">
                    {Math.round(clientSettings.adsMultiplier * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1.0}
                  step={0.05}
                  value={clientSettings.adsMultiplier}
                  onChange={(e) =>
                    updateSettings({ adsMultiplier: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-400 h-2"
                />
              </div>

              {/* Audio Volume + Mute + Mobile Fullscreen Quick Row */}
              <div>
                <div className="flex items-center justify-between font-bold mb-1.5">
                  <span className="text-slate-200">مستوى الصوت (Audio)</span>
                  <button
                    type="button"
                    onClick={() => updateSettings({ muted: !clientSettings.muted })}
                    className={`min-h-[32px] px-3 py-1 rounded-lg font-black ${
                      clientSettings.muted
                        ? "bg-rose-500/25 text-rose-300"
                        : "bg-emerald-500/20 text-emerald-300"
                    }`}
                  >
                    {clientSettings.muted ? "مكتوم 🔇" : `${Math.round(clientSettings.volume * 100)}% 🔊`}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={clientSettings.volume}
                  onChange={(e) =>
                    updateSettings({ volume: parseFloat(e.target.value), muted: false })
                  }
                  className="w-full accent-rose-400 h-2"
                />
              </div>

              {/* Fullscreen Toggle inside Settings (especially handy on mobile portrait!) */}
              {isTouchDevice && (
                <div className="flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div>
                    <span className="font-bold text-white block">وضع ملء الشاشة (Fullscreen)</span>
                    <span className="text-[10px] text-slate-400">
                      إخفاء شريط المتصفح لتجربة أوسع
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/10 border border-white/15 text-cyan-200 font-black text-xs"
                  >
                    {isFullscreen ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>تصغير</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>ملء الشاشة</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Graphics Quality */}
              <div>
                <span className="block font-bold text-slate-200 mb-1.5">
                  جودة الغرافيك (Graphics Quality)
                </span>
                <div className="grid grid-cols-3 gap-2" dir="ltr">
                  {(["auto", "high", "low"] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => updateSettings({ quality: q })}
                      className={`min-h-[38px] py-2 rounded-xl font-black border text-xs uppercase transition-all ${
                        clientSettings.quality === q
                          ? "bg-cyan-500/25 border-cyan-400 text-cyan-200"
                          : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Desktop-only AZERTY right here; on mobile tucked cleanly below */}
              {!isTouchDevice && (
                <div className="flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/10">
                  <div>
                    <span className="font-bold text-white block">
                      لوحة المفاتيح الفرنسية (AZERTY)
                    </span>
                    <span className="text-[10px] text-slate-400">استعمال ZQSD بدل WASD</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateSettings({ azerty: !clientSettings.azerty })}
                    className={`px-3.5 py-1.5 rounded-xl font-black text-xs border transition-all ${
                      clientSettings.azerty
                        ? "bg-amber-500/25 border-amber-400 text-amber-200"
                        : "bg-white/5 border-white/15 text-slate-300"
                    }`}
                  >
                    {clientSettings.azerty ? "ZQSD ✓" : "WASD"}
                  </button>
                </div>
              )}

              {/* Controls Guide (Tailored to Mobile vs Desktop!) */}
              {isTouchDevice ? (
                <div className="p-3 rounded-2xl bg-black/35 border border-white/10 space-y-1.5 text-[11px] text-slate-300">
                  <div className="font-black text-amber-300 mb-1">تحكم الهاتف الاحترافي:</div>
                  <div>• <strong className="text-rose-300">زر الإطلاق:</strong> اضغط واسحب بإبهامك للتصويب أثناء الرمي — وعند اختيار <strong className="text-amber-300">القناص (Longshot)</strong> ينتقل لليسار حتى تصوّب باليمين وتضرب باليسار!</div>
                  <div>• <strong className="text-cyan-300">الجويستيك العائم:</strong> المس أي مكان يسار الشاشة — ادفع للأمام للجري السريع.</div>
                  <div>• <strong className="text-cyan-300">زر التصويب / المنظار:</strong> زووم قناص أو دقة أعلى للرشاش.</div>
                  <div>• <strong className="text-amber-300">القفز / الانحناء:</strong> لمسة = قفز • ضغط مطوّل = انحناء خلف السواتر.</div>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-black/35 border border-white/10 space-y-1 text-[11px] text-slate-300">
                  <div className="font-black text-amber-300 mb-1">أزرار التحكم:</div>
                  <div className="flex justify-between">
                    <span>الحركة / القفز / الانحناء / الجري</span>
                    <span className="font-mono text-cyan-300" dir="ltr">
                      {clientSettings.azerty ? "ZQSD" : "WASD"} • Space • C • Shift
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>إطلاق / تصويب (ADS)</span>
                    <span className="font-mono text-cyan-300" dir="ltr">LMB • RMB</span>
                  </div>
                  <div className="flex justify-between">
                    <span>الأسلحة / التعمير / قنبلة الألوان</span>
                    <span className="font-mono text-cyan-300" dir="ltr">1-2-3 • R • Q</span>
                  </div>
                  <div className="flex justify-between">
                    <span>تبديل منظور الكتف (3P) والأول (1P)</span>
                    <span className="font-mono text-amber-300" dir="ltr">V</span>
                  </div>
                </div>
              )}

              {/* Tucked Desktop Settings on Mobile (Mouse Sensitivity + AZERTY) */}
              {isTouchDevice && (
                <div className="pt-2 border-t border-white/10 space-y-3 opacity-85">
                  <div className="text-[11px] font-black text-slate-400">
                    خيارات الماوس ولوحة المفاتيح (عند التوصيل)
                  </div>
                  <div>
                    <div className="flex justify-between font-bold mb-1">
                      <span className="text-slate-300">حساسية الماوس (Mouse)</span>
                      <span className="text-cyan-300 font-mono" dir="ltr">
                        {clientSettings.mouseSensitivity.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={2.5}
                      step={0.05}
                      value={clientSettings.mouseSensitivity}
                      onChange={(e) =>
                        updateSettings({ mouseSensitivity: parseFloat(e.target.value) })
                      }
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <span className="font-bold text-slate-200">لوحة المفاتيح (AZERTY / ZQSD)</span>
                    <button
                      type="button"
                      onClick={() => updateSettings({ azerty: !clientSettings.azerty })}
                      className={`px-3 py-1 rounded-lg font-black text-xs border ${
                        clientSettings.azerty
                          ? "bg-amber-500/25 border-amber-400 text-amber-200"
                          : "bg-white/5 border-white/15 text-slate-300"
                      }`}
                    >
                      {clientSettings.azerty ? "ZQSD ✓" : "WASD"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Pinned Footer Save/Close Button (Always Reachable in Landscape!) */}
            <div className="px-5 py-3.5 border-t border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  if (!isTouchDevice && matchStatus === "playing") {
                    splatSound.unlock();
                    arenaRef.current?.requestPointerLock();
                  }
                }}
                className="w-full min-h-[46px] py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 font-black text-sm shadow-lg active:scale-[0.98] transition-transform"
              >
                حفظ والعودة للعب ⚡
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default SplatGameView;
