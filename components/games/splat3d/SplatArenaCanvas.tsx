"use client";

/**
 * Splat 3D: Medina Paintball — Locked 60 FPS TPS/FPS Arena Renderer & Gameplay Loop
 *
 * Features:
 *  - Over-the-shoulder 3rd-Person Camera (default) with critically damped spring-arm
 *    wall collision + instant `V` 1st-Person Viewmodel toggle + LONGSHOT sniper scope
 *  - True camera-center -> muzzle/eye aim convergence (zero close-range whiffs or waist-cover clips)
 *  - Silky controls: zero stray shot on pointer-lock, zero stuck keys on blur/unlock,
 *    auto-recovering recoil, sensitivity + ADS multiplier, WASD/ZQSD + full mobile input
 *  - Zero-GC per-frame updates, entity interpolation, live 2D tactical minimap, full disposal
 */

import React, { useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import {
  CROUCH_EYE_HEIGHT,
  STAND_EYE_HEIGHT,
  createInitialPickups,
  getGroundHeight,
  getSplatMap,
  getUnitEyeHeight,
  getZoneAtPosition,
  hasLineOfSight,
  raycastArena,
  raycastUnits,
  stepUnitPhysics,
  yawPitchToDir,
} from "@/games/splat3d/arena";
import {
  BeaconOwner,
  CameraPerspective,
  DEFAULT_SPLAT_MAP_ID,
  PAINT_BOMB_CONFIG,
  PickupNode,
  SplatHudSnapshot,
  SplatHudZoneSummary,
  SplatKillFeedItem,
  SplatMapDefinition,
  SplatMapId,
  SplatMatchPhase,
  SplatMode,
  SplatMoveInput,
  SplatTeam,
  SplatUnit,
  SplatWeaponId,
  TEAM_COLORS,
  WEAPONS,
  WEAPON_ORDER,
} from "@/games/splat3d/types";
import { buildSplatArena, MedinaArenaHandle } from "./medinaArt";
import {
  FirstPersonMarkerRig,
  SoldierRig,
  createFirstPersonMarker,
  createSoldierRig,
  disposeSoldierRig,
  getMuzzleWorldPos,
  preloadSoldierAsset,
  triggerSoldierFire,
  updateSoldierRig,
} from "./soldierRig";
import { splatSound } from "./soundFx";
import { SplatFxManager } from "./splatFx";

// ---------------------------------------------------------------------------
// Exported Integration Interfaces (Exact Contract with hud-net-wiring)
// ---------------------------------------------------------------------------

export interface SplatClientSettings {
  mouseSensitivity: number; // default 1.0 (0.3 .. 2.5)
  touchSensitivity?: number; // default 1.1 (0.3 .. 3.0)
  aimAssist?: boolean; // default true on touch devices
  adsMultiplier: number; // default 0.55 (0.2 .. 1.0)
  quality: "auto" | "high" | "low";
  volume: number; // 0 .. 1
  muted: boolean;
  fov: number; // default 68 (58 .. 85)
  azerty: boolean; // optional AZERTY toggle (default false = WASD)
}

export interface SplatMobileInputRef {
  moveX: number;
  moveZ: number;
  lookDeltaX: number;
  lookDeltaY: number;
  fireHeld: boolean;
  adsHeld: boolean;
  sprintHeld: boolean;
  crouchHeld: boolean;
  jumpQueued: boolean;
  reloadQueued: boolean;
  bombQueued: boolean;
  swapWeaponQueued: SplatWeaponId | "NEXT" | null;
}

export interface SplatRemoteShotEvent {
  id: string;
  shooterId: string;
  team: SplatTeam;
  weapon: SplatWeaponId;
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  endX: number;
  endY: number;
  endZ: number;
  nx: number;
  ny: number;
  nz: number;
  hitSurface: boolean;
  hitUnitId?: string;
  headshot?: boolean;
}

export interface SplatRemoteBombEvent {
  id: string;
  throwerId: string;
  team: SplatTeam;
  ox: number;
  oy: number;
  oz: number;
  vx: number;
  vy: number;
  vz: number;
  detonateX: number;
  detonateY: number;
  detonateZ: number;
}

export interface SplatNetBridge {
  mode: "solo" | "room";
  isHost: boolean;
  matchStatus: "countdown" | "playing" | "ended";
  countdownSec: number;
  timeRemainingSec: number;
  targetScore: number;
  cyanScore: number;
  coralScore: number;
  beaconOwner: BeaconOwner;
  beaconProgress: number;
  beaconContested: boolean;
  unitsRef: React.MutableRefObject<SplatUnit[]>;
  publishLocalState: (unit: SplatUnit) => void;
  submitShot: (shot: {
    shooterId: string;
    team: SplatTeam;
    weapon: SplatWeaponId;
    ox: number;
    oy: number;
    oz: number;
    dx: number;
    dy: number;
    dz: number;
    endX: number;
    endY: number;
    endZ: number;
    nx: number;
    ny: number;
    nz: number;
    hitSurface: boolean;
    hitUnitId?: string;
    headshot?: boolean;
    damage: number;
  }) => void;
  submitBomb: (bomb: {
    throwerId: string;
    team: SplatTeam;
    ox: number;
    oy: number;
    oz: number;
    vx: number;
    vy: number;
    vz: number;
  }) => void;
  drainShotEvents: () => SplatRemoteShotEvent[];
  drainBombEvents: () => SplatRemoteBombEvent[];
  drainLocalDamageEvents: () => Array<{
    fromX: number;
    fromZ: number;
    team: SplatTeam;
    amount: number;
    fatal: boolean;
  }>;
  drainHitConfirmEvents: () => Array<{
    kind: "hit" | "headshot" | "elim";
    victimName?: string;
  }>;
  drainKillFeedEvents: () => SplatKillFeedItem[];
  tickSimulation: (
    dt: number,
    nowMs: number,
    paintCoverage: { cyan: number; coral: number }
  ) => void;
  requestRematch: () => void;
  // Optional extensions supported gracefully if provided by host/bridge
  mapId?: SplatMapId;
  pickupsRef?: React.MutableRefObject<PickupNode[]>;
  gameMode?: SplatMode;
  winnerTeam?: SplatTeam | "draw" | null;
  winnerSummaryAr?: string | null;
}

export interface SplatArenaCallbacks {
  onHudUpdate: (hud: SplatHudSnapshot) => void;
  onKillFeed: (item: SplatKillFeedItem) => void;
  onDamageIndicator: (angleRad: number, team: SplatTeam, intensity: number) => void;
  onHitmarker: (kind: "hit" | "headshot" | "elim") => void;
  onPointerLockChange: (locked: boolean) => void;
  onPerspectiveChange: (perspective: CameraPerspective) => void;
}

export interface SplatArenaHandle {
  requestPointerLock: () => void;
  togglePerspective: () => CameraPerspective;
  setPerspective: (p: CameraPerspective) => void;
  selectWeapon: (w: SplatWeaponId) => void;
  triggerReload: () => void;
  triggerBomb: () => void;
  restartMatch: () => void;
}

export interface SplatArenaCanvasProps {
  localPlayerId: string;
  localPlayerName: string;
  localTeam: SplatTeam;
  mapId?: SplatMapId;
  netBridge: SplatNetBridge;
  settings: SplatClientSettings;
  mobileInputRef: React.MutableRefObject<SplatMobileInputRef>;
  minimapCanvasRef?: React.RefObject<HTMLCanvasElement | null>;
  callbacks: SplatArenaCallbacks;
}

// ---------------------------------------------------------------------------
// Math & Utility Helpers (Zero-GC Hot Path)
// ---------------------------------------------------------------------------

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Mobile touch aiming & subtle CoD-Mobile-style aim-assist tuning
const MOBILE_LOOK_MAX_DX_PX = 110;
const MOBILE_LOOK_MAX_DY_PX = 90;
const MOBILE_YAW_RAD_PER_PX = 0.0098;
const MOBILE_PITCH_RAD_PER_PX = 0.0068;
const MOBILE_MICRO_CURVE_MULT = 0.85; // < 5px steady micro-aim
const MOBILE_MID_CURVE_MULT = 1.05; // 14px snappy mid-tracking
const MOBILE_FLICK_MAX_MULT = 1.55; // >= 32px instant 180 flicks
const MOBILE_LONGSHOT_ADS_DAMP = 0.55;
const MOBILE_TOUCH_ACTIVE_WINDOW_MS = 280;
const AIM_ASSIST_FRICTION_ANGLE_RAD = 0.11; // ~6.3 deg
const AIM_ASSIST_FRICTION_MULT = 0.72;
const AIM_ASSIST_TRACK_ANGLE_RAD = 0.085; // ~4.8 deg
const AIM_ASSIST_TRACK_RATE = 3.2;
const AIM_ASSIST_MAX_STEP_RAD = 0.012;
const PORTRAIT_ASPECT_THRESHOLD = 0.85;
const PORTRAIT_FOV_BONUS = 8;
const PORTRAIT_MAX_FOV = 86;
const PORTRAIT_TPS_BACK_BONUS = 0.35;

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function getTargetDpr(quality: SplatClientSettings["quality"]): number {
  const nativeDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  if (quality === "high") return Math.min(nativeDpr, 1.75);
  if (quality === "low") return Math.min(nativeDpr, 1.0);
  return Math.min(nativeDpr, 1.35);
}

interface RemoteRigEntry {
  rig: SoldierRig;
  team: SplatTeam;
  interpX: number;
  interpY: number;
  interpZ: number;
  interpYaw: number;
  interpPitch: number;
  lastSeenMs: number;
}

// Reusable scratch vectors (zero per-frame heap allocations)
const _muzzlePos = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _pivotBase = new THREE.Vector3();
const _pivot = new THREE.Vector3();

// ---------------------------------------------------------------------------
// 2D Tactical Minimap Renderer (~15 Hz)
// ---------------------------------------------------------------------------

function drawTacticalMinimap(
  canvas: HTMLCanvasElement,
  map: SplatMapDefinition,
  units: SplatUnit[],
  localUnit: SplatUnit | null,
  localYaw: number,
  beaconOwner: BeaconOwner,
  beaconContested: boolean,
  epochNow: number
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  if (w <= 0 || h <= 0) return;

  const pad = 8;
  const arenaW = map.halfX * 2;
  const arenaD = map.halfZ * 2;
  const scale = Math.min((w - pad * 2) / arenaW, (h - pad * 2) / arenaD);
  const offX = (w - arenaW * scale) * 0.5;
  const offY = (h - arenaD * scale) * 0.5;

  const toX = (wx: number) => offX + (wx + map.halfX) * scale;
  const toY = (wz: number) => offY + (wz + map.halfZ) * scale;

  ctx.clearRect(0, 0, w, h);

  // Twilight Medina tactical map background
  ctx.fillStyle = "rgba(15, 13, 34, 0.88)";
  ctx.fillRect(0, 0, w, h);

  // Courtyard / City Alleys floor
  const isCasaMap = map.id === "casablanca_streets" || map.halfX >= 70;
  ctx.fillStyle = isCasaMap ? "rgba(56, 46, 68, 0.88)" : "rgba(62, 42, 68, 0.82)";
  ctx.fillRect(offX, offY, arenaW * scale, arenaD * scale);

  // Casablanca Central Asphalt Boulevard + dashed yellow road stripe!
  if (isCasaMap) {
    ctx.fillStyle = "rgba(28, 33, 48, 0.94)";
    ctx.fillRect(offX, toY(-10.5), arenaW * scale, 21.0 * scale);
    ctx.save();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.55)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(offX + 4, toY(0));
    ctx.lineTo(offX + arenaW * scale - 4, toY(0));
    ctx.stroke();
    ctx.restore();
  }

  // Ramps
  ctx.fillStyle = "rgba(180, 136, 94, 0.62)";
  for (let i = 0; i < map.ramps.length; i++) {
    const r = map.ramps[i];
    ctx.fillRect(toX(r.x - r.w / 2), toY(r.z - r.d / 2), r.w * scale, r.d * scale);
  }

  // Solid architectural boxes (roofs softly tinted so rooms, alleys & sniper decks read cleanly!)
  for (let i = 0; i < map.boxes.length; i++) {
    const b = map.boxes[i];
    if (b.surface === "roof") {
      ctx.fillStyle =
        b.teamTint === "cyan"
          ? "rgba(0, 210, 235, 0.22)"
          : b.teamTint === "coral"
            ? "rgba(255, 85, 120, 0.22)"
            : "rgba(230, 196, 148, 0.22)";
    } else if (
      b.id.startsWith("wall_") ||
      b.id.startsWith("gd_wall_") ||
      b.id.startsWith("cs_wall_")
    ) {
      ctx.fillStyle = "rgba(217, 138, 95, 0.72)";
    } else if (b.style === "balcony" || b.style === "casa_balcony_rail") {
      ctx.fillStyle = "rgba(230, 190, 138, 0.52)";
    } else if (b.style === "crate" || b.style === "metal_crate") {
      ctx.fillStyle = "rgba(196, 136, 78, 0.82)";
    } else if (b.style === "sniper_parapet") {
      ctx.fillStyle = "rgba(255, 209, 102, 0.68)";
    } else if (b.isInterior) {
      ctx.fillStyle = "rgba(148, 210, 224, 0.65)";
    } else {
      ctx.fillStyle = isCasaMap
        ? "rgba(242, 218, 178, 0.82)"
        : "rgba(235, 200, 152, 0.78)";
    }
    ctx.fillRect(toX(b.x - b.w / 2), toY(b.z - b.d / 2), b.w * scale, b.d * scale);
  }

  // Highlight Casablanca Red Petit-Taxis & Delivery Vans on radar
  if (isCasaMap && map.props.length > 0) {
    for (let i = 0; i < map.props.length; i++) {
      const pr = map.props[i];
      if (pr.kind === "petit_taxi" || pr.kind === "delivery_van") {
        const pw = (pr.colliderW ?? 3.8) * scale;
        const pd = (pr.colliderD ?? 1.9) * scale;
        ctx.fillStyle = pr.kind === "petit_taxi" ? "rgba(239, 68, 68, 0.85)" : "rgba(226, 232, 240, 0.75)";
        ctx.fillRect(toX(pr.x) - pw / 2, toY(pr.z) - pd / 2, Math.max(2.2, pw), Math.max(1.6, pd));
      }
    }
  }

  // Horseshoe arches
  ctx.fillStyle = "rgba(255, 209, 102, 0.58)";
  for (let i = 0; i < map.arches.length; i++) {
    const a = map.arches[i];
    const rw = a.orientation === "ew" ? a.thickness : a.span;
    const rd = a.orientation === "ew" ? a.span : a.thickness;
    ctx.fillRect(toX(a.x - rw / 2), toY(a.z - rd / 2), rw * scale, rd * scale);
  }

  // Speedball inflatables
  for (let i = 0; i < map.inflatables.length; i++) {
    const inf = map.inflatables[i];
    ctx.fillStyle =
      inf.teamTint === "cyan"
        ? "rgba(0, 242, 254, 0.55)"
        : inf.teamTint === "coral"
          ? "rgba(255, 75, 110, 0.55)"
          : "rgba(255, 209, 102, 0.55)";
    ctx.fillRect(toX(inf.x - inf.w / 2), toY(inf.z - inf.d / 2), inf.w * scale, inf.d * scale);
  }

  // Bounce / Launch Pads (glowing amber/cyan markers!)
  for (let i = 0; i < map.bouncePads.length; i++) {
    const bp = map.bouncePads[i];
    ctx.beginPath();
    ctx.arc(toX(bp.x), toY(bp.z), Math.max(2.6, bp.radius * scale), 0, Math.PI * 2);
    ctx.fillStyle = bp.colorHex ? `${bp.colorHex}aa` : "rgba(251, 191, 36, 0.75)";
    ctx.fill();
  }

  // Central Beacon Ring
  const bx = toX(map.beacon.x);
  const by = toY(map.beacon.z);
  const br = map.beacon.radius * scale;
  const beaconColor =
    beaconContested || beaconOwner === "contested"
      ? (Math.floor(epochNow / 180) % 2 === 0 ? "#ffffff" : "#ffd166")
      : beaconOwner === "cyan"
        ? TEAM_COLORS.cyan.primaryHex
        : beaconOwner === "coral"
          ? TEAM_COLORS.coral.primaryHex
          : "#ffd166";

  ctx.save();
  ctx.beginPath();
  ctx.arc(bx, by, br, 0, Math.PI * 2);
  ctx.fillStyle = `${beaconColor}26`;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = beaconColor;
  ctx.stroke();
  ctx.restore();

  // Local player FOV vision cone
  if (localUnit && localUnit.alive) {
    const lx = toX(localUnit.x);
    const ly = toY(localUnit.z);
    // World fwd = (-sin(yaw), -cos(yaw)) -> canvas angle atan2(dy, dx)
    const dirAngle = Math.atan2(-Math.cos(localYaw), -Math.sin(localYaw));
    const coneHalf = 0.52;
    const coneLen = Math.max(14, map.halfX * 0.44) * scale;

    ctx.save();
    const grad = ctx.createRadialGradient(lx, ly, 2, lx, ly, coneLen);
    grad.addColorStop(0, "rgba(255, 255, 255, 0.34)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0.0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.arc(lx, ly, coneLen, dirAngle - coneHalf, dirAngle + coneHalf);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Teammates & spotted/firing enemies
  const localEyeY = localUnit ? localUnit.y + getUnitEyeHeight(localUnit.stance) : 1.56;
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (!u.alive) continue;
    if (localUnit && u.id === localUnit.id) continue;

    const isFriendly = localUnit ? u.team === localUnit.team : u.team === "cyan";
    if (!isFriendly && localUnit && localUnit.alive) {
      const dist = Math.hypot(u.x - localUnit.x, u.z - localUnit.z);
      const recentlyFired =
        u.lastFiredAt !== undefined &&
        u.lastFiredAt > 0 &&
        epochNow - u.lastFiredAt >= 0 &&
        epochNow - u.lastFiredAt < 3200;
      const inSight =
        dist < 18 ||
        recentlyFired ||
        hasLineOfSight(
          localUnit.x,
          localEyeY,
          localUnit.z,
          u.x,
          u.y + 1.25,
          u.z,
          map
        );
      if (!inSight) continue;
    }

    const ux = toX(u.x);
    const uy = toY(u.z);
    ctx.beginPath();
    ctx.arc(ux, uy, isFriendly ? 3.8 : 4.2, 0, Math.PI * 2);
    ctx.fillStyle = TEAM_COLORS[u.team].primaryHex;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "#0b0f1c";
    ctx.stroke();
  }

  // Local player directional chevron on top
  if (localUnit && localUnit.alive) {
    const lx = toX(localUnit.x);
    const ly = toY(localUnit.z);
    const dirAngle = Math.atan2(-Math.cos(localYaw), -Math.sin(localYaw));
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(dirAngle);
    ctx.beginPath();
    ctx.moveTo(6.5, 0);
    ctx.lineTo(-4.5, -4.2);
    ctx.lineTo(-2.4, 0);
    ctx.lineTo(-4.5, 4.2);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = TEAM_COLORS[localUnit.team].primaryHex;
    ctx.stroke();
    ctx.restore();
  }

  // Crisp subtle border frame
  ctx.strokeStyle = "rgba(255, 209, 102, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(offX, offY, arenaW * scale, arenaD * scale);
}

// ---------------------------------------------------------------------------
// SplatArenaCanvas Component
// ---------------------------------------------------------------------------

export const SplatArenaCanvas = React.forwardRef<SplatArenaHandle, SplatArenaCanvasProps>(
  function SplatArenaCanvas(props, ref) {
    const {
      localPlayerId,
      localPlayerName,
      localTeam,
      mapId: mapIdProp,
      netBridge,
      settings,
      mobileInputRef,
      minimapCanvasRef,
      callbacks,
    } = props;

    const containerRef = useRef<HTMLDivElement | null>(null);
    const scopeOverlayRef = useRef<HTMLDivElement | null>(null);

    // Keep latest props in refs so the 60 FPS RAF loop NEVER tears down WebGL on prop updates
    const netBridgeRef = useRef(netBridge);
    netBridgeRef.current = netBridge;

    const mapIdRef = useRef<SplatMapId>(mapIdProp ?? netBridge.mapId ?? DEFAULT_SPLAT_MAP_ID);
    mapIdRef.current = mapIdProp ?? netBridge.mapId ?? DEFAULT_SPLAT_MAP_ID;

    const settingsRef = useRef(settings);
    settingsRef.current = settings;

    const callbacksRef = useRef(callbacks);
    callbacksRef.current = callbacks;

    const minimapRef = useRef(minimapCanvasRef);
    minimapRef.current = minimapCanvasRef;

    const localMetaRef = useRef({ localPlayerId, localPlayerName, localTeam });
    localMetaRef.current = { localPlayerId, localPlayerName, localTeam };

    // Imperative action bridge into the live WebGL loop
    const apiRef = useRef<SplatArenaHandle>({
      requestPointerLock: () => {},
      togglePerspective: () => "tps",
      setPerspective: () => {},
      selectWeapon: () => {},
      triggerReload: () => {},
      triggerBomb: () => {},
      restartMatch: () => {},
    });

    useImperativeHandle(ref, () => ({
      requestPointerLock: () => apiRef.current.requestPointerLock(),
      togglePerspective: () => apiRef.current.togglePerspective(),
      setPerspective: (p) => apiRef.current.setPerspective(p),
      selectWeapon: (w) => apiRef.current.selectWeapon(w),
      triggerReload: () => apiRef.current.triggerReload(),
      triggerBomb: () => apiRef.current.triggerBomb(),
      restartMatch: () => apiRef.current.restartMatch(),
    }));

    // Live-sync audio volume & mute when settings change
    useEffect(() => {
      splatSound.setVolume(settings.volume);
      splatSound.setMuted(settings.muted);
    }, [settings.volume, settings.muted]);

    // Main Three.js + 60 FPS Gameplay Loop Effect
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      // Kick off Soldier.glb preload immediately
      preloadSoldierAsset().catch(() => {});

      const initSettings = settingsRef.current;
      const initMeta = localMetaRef.current;

      // ---------------------------------------------------------------------
      // 1. WebGLRenderer (Always antialias: true, crisp DPR), Scene & Camera
      // ---------------------------------------------------------------------
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
        alpha: false,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      let activeQuality = initSettings.quality;
      renderer.setPixelRatio(getTargetDpr(activeQuality));

      const rect = container.getBoundingClientRect();
      const initW = Math.max(1, Math.floor(rect.width || window.innerWidth));
      const initH = Math.max(1, Math.floor(rect.height || window.innerHeight));
      const initAspect = initW / initH;
      const initIsPortrait = initAspect < PORTRAIT_ASPECT_THRESHOLD;
      const initFov = clamp(
        clamp(initSettings.fov || 68, 58, 85) + (initIsPortrait ? PORTRAIT_FOV_BONUS : 0),
        58,
        PORTRAIT_MAX_FOV
      );
      renderer.setSize(initW, initH, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      renderer.domElement.style.outline = "none";
      renderer.domElement.style.touchAction = "none";
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x141033);

      let activeMapId: SplatMapId = mapIdRef.current ?? DEFAULT_SPLAT_MAP_ID;
      let activeMap: SplatMapDefinition = getSplatMap(activeMapId);

      const camera = new THREE.PerspectiveCamera(
        initFov,
        initAspect,
        0.08,
        activeMap.halfX >= 70 ? 600 : activeMap.halfX > 40 ? 480 : 360
      );
      camera.rotation.order = "YXZ";
      scene.add(camera);

      // ---------------------------------------------------------------------
      // 2. Dynamic Splat 3D Arena + Zero-GC Pooled VFX + 1P Viewmodel
      // ---------------------------------------------------------------------
      let medina: MedinaArenaHandle = buildSplatArena(
        scene,
        renderer,
        activeMap,
        activeQuality
      );
      const splatFx = new SplatFxManager(
        scene,
        activeQuality === "low" ? 360 : 680
      );
      splatFx.setFloorSampler((fx, fy, fz) => getGroundHeight(fx, fy, fz, activeMap));

      const fpMarker: FirstPersonMarkerRig = createFirstPersonMarker(
        initMeta.localTeam,
        "MARKER"
      );
      fpMarker.setVisible(false); // Default is TPS!
      camera.add(fpMarker.root);

      const rigs = new Map<string, RemoteRigEntry>();
      const unitLastBounceAt = new Map<string, number>();
      let fallbackPickups = createInitialPickups(activeMap);
      const recentKillFeed: SplatKillFeedItem[] = [];
      let lastZoneId: string | null = null;

      // ---------------------------------------------------------------------
      // 3. Local Player Gameplay, Camera & Input State
      // ---------------------------------------------------------------------
      let perspective: CameraPerspective = "tps";
      let localWeapon: SplatWeaponId = "MARKER";
      const weaponAmmo: Record<SplatWeaponId, number> = {
        MARKER: WEAPONS.MARKER.mag,
        SPLATTER: WEAPONS.SPLATTER.mag,
        LONGSHOT: WEAPONS.LONGSHOT.mag,
      };
      let reloadingUntil = 0;
      let reloadDurationMs = WEAPONS.MARKER.reloadMs;
      let bombReadyAt = 0;
      let lastFireAt = 0;
      let localYaw = initMeta.localTeam === "cyan" ? -Math.PI / 2 : Math.PI / 2;
      let localPitch = 0;
      let localSpawnSynced = false;
      let wasLocalAlive = true;
      let wasLocalGrounded = true;

      // Smooth spring-damped camera & auto-recovering recoil state
      let adsBlend = 0;
      let currentFov = initFov;
      let currentEyeHeight = STAND_EYE_HEIGHT;
      let currentArmDist = 3.35 + (initIsPortrait ? PORTRAIT_TPS_BACK_BONUS : 0);
      let currentRightOffset = initIsPortrait ? 0.56 : 0.62;
      let recoilPitchOffset = 0;
      let recoilYawOffset = 0;
      let cameraShake = 0;
      let headBobPhase = 0;
      let strafeRoll = 0;
      let deathOrbitAngle = 0;
      let deathPosX = 0;
      let deathPosY = 0;
      let deathPosZ = 0;
      let camPosInitialized = false;
      let lastTouchLookAt = -1e9;

      // Input states (cleared immediately on blur/pointer-lock exit)
      const keys = new Set<string>();
      let pointerLocked = false;
      let fireHeld = false;
      let semiAutoConsumed = false;
      let adsHeld = false;
      let jumpQueued = false;
      let pendingLookX = 0;
      let pendingLookY = 0;
      let frameLookX = 0;
      let frameLookY = 0;
      let hudDirty = true;
      let lastHudPushAt = 0;
      let lastMinimapAt = 0;
      let elapsedSec = 0;

      let prevMatchStatus = netBridgeRef.current.matchStatus;
      let prevCountdownSec = Math.ceil(netBridgeRef.current.countdownSec);

      const clearAllInputs = () => {
        keys.clear();
        fireHeld = false;
        adsHeld = false;
        semiAutoConsumed = false;
        jumpQueued = false;
        pendingLookX = 0;
        pendingLookY = 0;
        lastTouchLookAt = -1e9;
      };

      const resetAllWeapons = () => {
        weaponAmmo.MARKER = WEAPONS.MARKER.mag;
        weaponAmmo.SPLATTER = WEAPONS.SPLATTER.mag;
        weaponAmmo.LONGSHOT = WEAPONS.LONGSHOT.mag;
        reloadingUntil = 0;
      };

      const setPerspectiveImpl = (next: CameraPerspective) => {
        if (perspective === next) return;
        perspective = next;
        hudDirty = true;
        callbacksRef.current.onPerspectiveChange(next);
      };

      const togglePerspectiveImpl = (): CameraPerspective => {
        const next: CameraPerspective = perspective === "tps" ? "fps" : "tps";
        setPerspectiveImpl(next);
        return next;
      };

      const selectWeaponImpl = (w: SplatWeaponId) => {
        if (localWeapon === w) return;
        localWeapon = w;
        reloadingUntil = 0; // Instant reload cancel on weapon swap
        semiAutoConsumed = false;
        fpMarker.setWeapon(w);
        hudDirty = true;
      };

      const triggerReloadImpl = (epochNow = Date.now()) => {
        const cfg = WEAPONS[localWeapon];
        if (reloadingUntil > epochNow) return;
        if (weaponAmmo[localWeapon] >= cfg.mag) return;
        reloadDurationMs = cfg.reloadMs;
        reloadingUntil = epochNow + cfg.reloadMs;
        splatSound.playReload();
        hudDirty = true;
      };

      const triggerBombImpl = (epochNow = Date.now()) => {
        const bridge = netBridgeRef.current;
        if (bridge.matchStatus !== "playing") return;
        if (epochNow < bombReadyAt) return;
        const { localPlayerId: pid, localTeam: team } = localMetaRef.current;
        const localUnit = bridge.unitsRef.current.find((u) => u.id === pid);
        if (!localUnit || !localUnit.alive) return;

        const eyeY = localUnit.y + getUnitEyeHeight(localUnit.stance);
        const dir = yawPitchToDir(localYaw, clamp(localPitch, -1.25, 1.25));
        const rightX = Math.cos(localYaw);
        const rightZ = -Math.sin(localYaw);

        // Safe throw origin slightly forward/right, clipped against walls
        let ox = localUnit.x + dir.dx * 0.52 + rightX * 0.22;
        let oy = eyeY - 0.14 + dir.dy * 0.42;
        let oz = localUnit.z + dir.dz * 0.52 + rightZ * 0.22;
        const checkHit = raycastArena(
          localUnit.x,
          eyeY,
          localUnit.z,
          ox - localUnit.x,
          oy - eyeY,
          oz - localUnit.z,
          0.65,
          activeMap
        );
        if (checkHit) {
          ox = localUnit.x + dir.dx * Math.max(0.12, checkHit.dist - 0.15);
          oy = eyeY - 0.12;
          oz = localUnit.z + dir.dz * Math.max(0.12, checkHit.dist - 0.15);
        }

        const speed = PAINT_BOMB_CONFIG.throwSpeed;
        const vx = dir.dx * speed + localUnit.vx * 0.25;
        const vy = dir.dy * speed + 4.4;
        const vz = dir.dz * speed + localUnit.vz * 0.25;

        bombReadyAt = epochNow + PAINT_BOMB_CONFIG.cooldownMs;
        localUnit.bombReadyAt = bombReadyAt;

        splatSound.playPaintBombThrow(0);
        splatFx.spawnPaintBomb({
          x: ox,
          y: oy,
          z: oz,
          vx,
          vy,
          vz,
          team,
          gravity: PAINT_BOMB_CONFIG.gravity,
          fuseSec: PAINT_BOMB_CONFIG.fuseMs / 1000,
          blastRadius: PAINT_BOMB_CONFIG.radius,
          onExplode: (ex, ey, ez) => {
            const dist = Math.hypot(ex - _camPos.x, ey - _camPos.y, ez - _camPos.z);
            splatSound.playPaintBombExplode(dist);
            cameraShake = Math.max(cameraShake, clamp(1 - dist / 18, 0, 1) * 0.038);
          },
        });

        bridge.submitBomb({
          throwerId: pid,
          team,
          ox,
          oy,
          oz,
          vx,
          vy,
          vz,
        });
        hudDirty = true;
      };

      const requestPointerLockImpl = () => {
        splatSound.unlock();
        const canvas = renderer.domElement;
        if (document.pointerLockElement !== canvas && typeof canvas.requestPointerLock === "function") {
          try {
            const promise = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
            if (promise && typeof promise.catch === "function") {
              promise.catch(() => {});
            }
          } catch {
            // Ignore browser pointer lock rejection
          }
        }
      };

      const restartMatchImpl = () => {
        splatFx.clearAll();
        recentKillFeed.length = 0;
        resetAllWeapons();
        bombReadyAt = 0;
        recoilPitchOffset = 0;
        recoilYawOffset = 0;
        localSpawnSynced = false;
        netBridgeRef.current.requestRematch();
        hudDirty = true;
      };

      apiRef.current = {
        requestPointerLock: requestPointerLockImpl,
        togglePerspective: togglePerspectiveImpl,
        setPerspective: setPerspectiveImpl,
        selectWeapon: selectWeaponImpl,
        triggerReload: () => triggerReloadImpl(Date.now()),
        triggerBomb: () => triggerBombImpl(Date.now()),
        restartMatch: restartMatchImpl,
      };

      // ---------------------------------------------------------------------
      // 4. Crisp Input Listeners (Zero Stray Gunshot, Zero Stuck Keys!)
      // ---------------------------------------------------------------------
      const canvas = renderer.domElement;

      const onPointerLockChange = () => {
        const locked = document.pointerLockElement === canvas;
        pointerLocked = locked;
        if (!locked) {
          clearAllInputs();
        }
        callbacksRef.current.onPointerLockChange(locked);
      };

      const onWindowBlur = () => {
        clearAllInputs();
      };

      let rafId = 0;
      let lastFrameTime = performance.now();
      let isPageHidden = document.hidden;

      const onVisibilityChange = () => {
        isPageHidden = document.hidden;
        if (isPageHidden) {
          clearAllInputs();
        } else {
          lastFrameTime = performance.now();
        }
      };

      const onMouseDown = (e: MouseEvent) => {
        splatSound.unlock();
        if (e.button === 0) {
          // Clicking canvas when NOT pointer-locked requests lock WITHOUT firing!
          if (document.pointerLockElement !== canvas) {
            requestPointerLockImpl();
            return;
          }
          if (netBridgeRef.current.matchStatus === "playing") {
            fireHeld = true;
            semiAutoConsumed = false;
          }
        } else if (e.button === 2) {
          if (document.pointerLockElement === canvas) {
            adsHeld = true;
          }
        }
      };

      const onMouseUp = (e: MouseEvent) => {
        if (e.button === 0) {
          fireHeld = false;
          semiAutoConsumed = false;
        } else if (e.button === 2) {
          adsHeld = false;
        }
      };

      const onContextMenu = (e: MouseEvent) => {
        e.preventDefault();
      };

      const onMouseMove = (e: MouseEvent) => {
        if (document.pointerLockElement !== canvas) return;
        const s = settingsRef.current;
        const dx = clamp(e.movementX || 0, -220, 220);
        const dy = clamp(e.movementY || 0, -220, 220);
        const isAds = adsHeld || mobileInputRef.current.adsHeld;
        const sens =
          0.0022 *
          clamp(s.mouseSensitivity || 1.0, 0.3, 2.5) *
          (isAds ? clamp(s.adsMultiplier || 0.55, 0.2, 1.0) : 1.0);

        const yawDelta = -dx * sens;
        const pitchDelta = -dy * sens;

        localYaw = wrapAngle(localYaw + yawDelta);

        // Pulling mouse down absorbs active recoil smoothly before pitching aim down
        if (pitchDelta < 0 && recoilPitchOffset > 0) {
          const absorbed = Math.min(recoilPitchOffset, -pitchDelta);
          recoilPitchOffset -= absorbed;
          const rem = pitchDelta + absorbed;
          localPitch = clamp(localPitch + rem, -1.35, 1.35);
        } else {
          localPitch = clamp(localPitch + pitchDelta, -1.35, 1.35);
        }

        pendingLookX += dx * 0.004;
        pendingLookY += dy * 0.004;
      };

      const onWheel = (e: WheelEvent) => {
        if (document.pointerLockElement !== canvas) return;
        if (Math.abs(e.deltaY) < 4) return;
        const idx = WEAPON_ORDER.indexOf(localWeapon);
        const step = e.deltaY > 0 ? 1 : -1;
        const next = WEAPON_ORDER[(idx + step + WEAPON_ORDER.length) % WEAPON_ORDER.length];
        selectWeaponImpl(next);
      };

      const onKeyDown = (e: KeyboardEvent) => {
        // Ignore typing in any input/textarea
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

        const code = e.code;
        if (
          code === "Space" ||
          code === "ArrowUp" ||
          code === "ArrowDown" ||
          code === "ArrowLeft" ||
          code === "ArrowRight"
        ) {
          if (pointerLocked) e.preventDefault();
        }

        if (!keys.has(code)) {
          keys.add(code);
          const azerty = settingsRef.current.azerty;

          if (code === "Space") {
            jumpQueued = true;
          } else if (code === "KeyR") {
            triggerReloadImpl(Date.now());
          } else if (code === "Digit1") {
            selectWeaponImpl("MARKER");
          } else if (code === "Digit2") {
            selectWeaponImpl("SPLATTER");
          } else if (code === "Digit3") {
            selectWeaponImpl("LONGSHOT");
          } else if (code === "KeyV") {
            togglePerspectiveImpl();
          } else if (code === "KeyG" || (!azerty && code === "KeyQ") || (azerty && code === "KeyE")) {
            triggerBombImpl(Date.now());
          }
        }
      };

      const onKeyUp = (e: KeyboardEvent) => {
        keys.delete(e.code);
      };

      document.addEventListener("pointerlockchange", onPointerLockChange);
      document.addEventListener("visibilitychange", onVisibilityChange);
      window.addEventListener("blur", onWindowBlur);
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      window.addEventListener("mouseup", onMouseUp);
      window.addEventListener("mousemove", onMouseMove);
      canvas.addEventListener("mousedown", onMouseDown);
      canvas.addEventListener("contextmenu", onContextMenu);
      canvas.addEventListener("wheel", onWheel, { passive: true });

      // Crisp container ResizeObserver + mobile orientation / visualViewport sync
      let lastViewportW = initW;
      let lastViewportH = initH;
      let orientationTimerId = 0;

      const syncViewportSize = (explicitW?: number, explicitH?: number) => {
        const curRect = container.getBoundingClientRect();
        const w = Math.max(
          1,
          Math.floor(
            explicitW ??
              (curRect.width || window.visualViewport?.width || window.innerWidth)
          )
        );
        const h = Math.max(
          1,
          Math.floor(
            explicitH ??
              (curRect.height || window.visualViewport?.height || window.innerHeight)
          )
        );
        if (w === lastViewportW && h === lastViewportH) return;
        lastViewportW = w;
        lastViewportH = h;
        renderer.setPixelRatio(getTargetDpr(activeQuality));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };

      const onViewportResize = () => {
        syncViewportSize();
      };

      const onOrientationChange = () => {
        syncViewportSize();
        if (orientationTimerId) window.clearTimeout(orientationTimerId);
        orientationTimerId = window.setTimeout(() => {
          orientationTimerId = 0;
          syncViewportSize();
        }, 180);
      };

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        syncViewportSize(entry.contentRect.width, entry.contentRect.height);
      });
      resizeObserver.observe(container);
      window.addEventListener("resize", onViewportResize);
      window.addEventListener("orientationchange", onOrientationChange);
      window.visualViewport?.addEventListener("resize", onViewportResize);

      // ---------------------------------------------------------------------
      // 5. Accurate Aim Convergence Firing Helper
      // ---------------------------------------------------------------------
      const fireLocalWeapon = (
        localUnit: SplatUnit,
        nowMs: number,
        epochNow: number,
        isAds: boolean
      ) => {
        const cfg = WEAPONS[localWeapon];
        const { localPlayerId: pid, localTeam: team } = localMetaRef.current;

        if (reloadingUntil > epochNow) return;
        if (weaponAmmo[localWeapon] <= 0) {
          splatSound.playEmptyClick();
          triggerReloadImpl(epochNow);
          return;
        }

        weaponAmmo[localWeapon] -= 1;
        localUnit.ammo = weaponAmmo[localWeapon];
        localUnit.lastFiredAt = epochNow;
        lastFireAt = nowMs;

        // Trigger weapon/rig recoil visuals + audio
        const kickMult = localWeapon === "LONGSHOT" ? 1.25 : localWeapon === "SPLATTER" ? 1.15 : 0.72;
        const localEntry = rigs.get(pid);
        if (localEntry) triggerSoldierFire(localEntry.rig, kickMult);
        fpMarker.triggerFire(kickMult);
        splatSound.playMarkerShot(localWeapon, 0);

        // Compute exact screen-center aim ray from active camera
        const viewYaw = localYaw + recoilYawOffset;
        const viewPitch = clamp(localPitch + recoilPitchOffset, -1.35, 1.35);
        const camDir = yawPitchToDir(viewYaw, viewPitch);

        const eyeHeight = getUnitEyeHeight(localUnit.stance);
        const shotOriginX = localUnit.x;
        const shotOriginY = localUnit.y + eyeHeight - 0.04;
        const shotOriginZ = localUnit.z;

        // Start screen-center aim ray slightly in front of player's plane (never hit behind back in TPS!)
        const toPlayerDot =
          (shotOriginX - _camPos.x) * camDir.dx +
          (shotOriginY - _camPos.y) * camDir.dy +
          (shotOriginZ - _camPos.z) * camDir.dz;
        const minCamT = perspective === "tps" ? Math.max(0.5, toPlayerDot - 0.35) : 0.08;
        const aimRayOx = _camPos.x + camDir.dx * minCamT;
        const aimRayOy = _camPos.y + camDir.dy * minCamT;
        const aimRayOz = _camPos.z + camDir.dz * minCamT;

        const units = netBridgeRef.current.unitsRef.current;
        const camArenaHit = raycastArena(
          aimRayOx,
          aimRayOy,
          aimRayOz,
          camDir.dx,
          camDir.dy,
          camDir.dz,
          cfg.range,
          activeMap
        );
        const camUnitHit = raycastUnits(
          aimRayOx,
          aimRayOy,
          aimRayOz,
          camDir.dx,
          camDir.dy,
          camDir.dz,
          camArenaHit ? camArenaHit.dist : cfg.range,
          units,
          pid,
          team
        );

        let aimX: number;
        let aimY: number;
        let aimZ: number;
        if (camUnitHit) {
          aimX = camUnitHit.x;
          aimY = camUnitHit.y;
          aimZ = camUnitHit.z;
        } else if (camArenaHit) {
          aimX = camArenaHit.x;
          aimY = camArenaHit.y;
          aimZ = camArenaHit.z;
        } else {
          aimX = aimRayOx + camDir.dx * cfg.range;
          aimY = aimRayOy + camDir.dy * cfg.range;
          aimZ = aimRayOz + camDir.dz * cfg.range;
        }

        // Base converged direction from soldier shooting origin -> exact 3D aimPoint
        let baseDx = aimX - shotOriginX;
        let baseDy = aimY - shotOriginY;
        let baseDz = aimZ - shotOriginZ;
        const baseLen = Math.hypot(baseDx, baseDy, baseDz) || 1;
        baseDx /= baseLen;
        baseDy /= baseLen;
        baseDz /= baseLen;

        // Orthonormal spread basis around baseDir
        let sideX = -baseDz;
        let sideY = 0;
        let sideZ = baseDx;
        const sideLen = Math.hypot(sideX, sideZ);
        if (sideLen > 1e-4) {
          sideX /= sideLen;
          sideZ /= sideLen;
        } else {
          sideX = 1;
          sideZ = 0;
        }
        const upX = baseDy * sideZ - baseDz * sideY;
        const upY = baseDz * sideX - baseDx * sideZ;
        const upZ = baseDx * sideY - baseDy * sideX;

        // Visual muzzle launch world position
        const isScoped = localWeapon === "LONGSHOT" && adsBlend > 0.72;
        if (perspective === "tps" && localEntry && !isScoped) {
          getMuzzleWorldPos(localEntry.rig, _muzzlePos);
        } else if (perspective === "fps" && !isScoped) {
          fpMarker.getMuzzleWorldPos(_muzzlePos);
        } else {
          _muzzlePos.set(
            _camPos.x + camDir.dx * 0.55,
            _camPos.y + camDir.dy * 0.55 - 0.08,
            _camPos.z + camDir.dz * 0.55
          );
        }

        splatFx.spawnMuzzleFlash(
          _muzzlePos.x,
          _muzzlePos.y,
          _muzzlePos.z,
          team,
          baseDx,
          baseDy,
          baseDz
        );

        const spread = isAds ? cfg.adsSpread : cfg.spread;

        for (let p = 0; p < cfg.pellets; p++) {
          let pdx = baseDx;
          let pdy = baseDy;
          let pdz = baseDz;

          if (spread > 0 && !(p === 0 && cfg.pellets === 1 && isAds && localWeapon === "LONGSHOT")) {
            let sx: number;
            let sy: number;
            if (cfg.pellets > 1 && p > 0) {
              // Uniform radial pattern for SPLATTER pellets (consistent juicy shotgun hits!)
              const ringAng = ((p - 1) / (cfg.pellets - 1)) * Math.PI * 2 + Math.random() * 0.35;
              const ringR = spread * (0.45 + Math.random() * 0.55);
              sx = Math.cos(ringAng) * ringR;
              sy = Math.sin(ringAng) * ringR;
            } else {
              const ang = Math.random() * Math.PI * 2;
              const rad = Math.sqrt(Math.random()) * spread;
              sx = Math.cos(ang) * rad;
              sy = Math.sin(ang) * rad;
            }
            pdx += sideX * sx + upX * sy;
            pdy += sideY * sx + upY * sy;
            pdz += sideZ * sx + upZ * sy;
            const plen = Math.hypot(pdx, pdy, pdz) || 1;
            pdx /= plen;
            pdy /= plen;
            pdz /= plen;
          }

          // Primary raycast from soldier eye/muzzle along converged pellet dir
          let originY = shotOriginY;
          let wallHit = raycastArena(shotOriginX, originY, shotOriginZ, pdx, pdy, pdz, cfg.range, activeMap);

          // Waist-cover clearance guard: if screen-center aim clearly cleared cover onto an enemy
          // or target above the cover lip, elevate origin by +0.14m so shots never clip your own cover!
          if (
            wallHit &&
            wallHit.surface === "cover" &&
            wallHit.dist < 2.2 &&
            aimY > wallHit.y - 0.14
          ) {
            const raisedY = localUnit.y + eyeHeight + 0.1;
            const raisedHit = raycastArena(shotOriginX, raisedY, shotOriginZ, pdx, pdy, pdz, cfg.range, activeMap);
            if (!raisedHit || raisedHit.dist > wallHit.dist + 0.5) {
              originY = raisedY;
              wallHit = raisedHit;
            }
          }

          const maxUnitDist = wallHit ? wallHit.dist : cfg.range;
          let enemyHit = raycastUnits(
            shotOriginX,
            originY,
            shotOriginZ,
            pdx,
            pdy,
            pdz,
            maxUnitDist,
            units,
            pid,
            team
          );

          // Point-blank TPS convergence guarantee: if the camera center ray directly hit a close enemy
          // (< 4m) and there is clear line of sight from player eye to that exact point, honor it!
          if (
            !enemyHit &&
            p === 0 &&
            camUnitHit &&
            Math.hypot(camUnitHit.x - shotOriginX, camUnitHit.z - shotOriginZ) < 4.5 &&
            hasLineOfSight(shotOriginX, originY, shotOriginZ, camUnitHit.x, camUnitHit.y, camUnitHit.z, activeMap)
          ) {
            enemyHit = camUnitHit;
          }

          let endX: number;
          let endY: number;
          let endZ: number;
          let nx = 0;
          let ny = 1;
          let nz = 0;
          let hitSurface = false;
          let hitUnitId: string | undefined;
          let headshot = false;
          let damage = 0;

          if (enemyHit) {
            endX = enemyHit.x;
            endY = enemyHit.y;
            endZ = enemyHit.z;
            nx = enemyHit.nx;
            ny = enemyHit.ny;
            nz = enemyHit.nz;
            hitUnitId = enemyHit.unit.id;
            headshot = enemyHit.isHeadshot;
            damage = Math.round(cfg.damage * (headshot ? cfg.headshotMult : 1));
          } else if (wallHit) {
            endX = wallHit.x;
            endY = wallHit.y;
            endZ = wallHit.z;
            nx = wallHit.nx;
            ny = wallHit.ny;
            nz = wallHit.nz;
            hitSurface = true;
          } else {
            endX = shotOriginX + pdx * cfg.range;
            endY = originY + pdy * cfg.range;
            endZ = shotOriginZ + pdz * cfg.range;
          }

          // Launch arcing 3D visual paintball from exact marker muzzle toward hit point
          const toEndX = endX - _muzzlePos.x;
          const toEndY = endY - _muzzlePos.y;
          const toEndZ = endZ - _muzzlePos.z;
          const travelDist = Math.hypot(toEndX, toEndY, toEndZ);
          const flightSec = clamp(travelDist / cfg.speed, 0.025, 0.95);
          const vx = toEndX / flightSec;
          const vy = toEndY / flightSec + 0.5 * cfg.gravity * flightSec;
          const vz = toEndZ / flightSec;

          const capEndX = endX;
          const capEndY = endY;
          const capEndZ = endZ;
          const capNx = nx;
          const capNy = ny;
          const capNz = nz;
          const capHitSurface = hitSurface;
          const capHitUnit = Boolean(hitUnitId);
          const capSplatRadius = cfg.splatRadius * (0.88 + Math.random() * 0.24);
          const capPlayImpactAudio = p === 0;

          splatFx.spawnProjectile({
            x: _muzzlePos.x,
            y: _muzzlePos.y,
            z: _muzzlePos.z,
            vx,
            vy,
            vz,
            team,
            gravity: cfg.gravity,
            radius: localWeapon === "LONGSHOT" ? 1.15 : localWeapon === "SPLATTER" ? 0.85 : 0.96,
            maxLifeSec: flightSec + 0.04,
            targetX: capEndX,
            targetY: capEndY,
            targetZ: capEndZ,
            onExpire: () => {
              if (capHitSurface) {
                splatFx.spawnDecal(
                  capEndX,
                  capEndY,
                  capEndZ,
                  capNx,
                  capNy,
                  capNz,
                  team,
                  capSplatRadius
                );
                splatFx.spawnSplash(
                  capEndX,
                  capEndY,
                  capEndZ,
                  capNx,
                  capNy,
                  capNz,
                  team,
                  localWeapon === "SPLATTER" ? 5 : 10,
                  5.8
                );
                if (capPlayImpactAudio) {
                  const d = Math.hypot(capEndX - _camPos.x, capEndY - _camPos.y, capEndZ - _camPos.z);
                  splatSound.playPaintSplat(d, localWeapon === "LONGSHOT");
                }
              } else if (capHitUnit) {
                splatFx.spawnSplash(
                  capEndX,
                  capEndY,
                  capEndZ,
                  capNx,
                  capNy,
                  capNz,
                  team,
                  localWeapon === "SPLATTER" ? 7 : 15,
                  6.8
                );
              }
            },
          });

          netBridgeRef.current.submitShot({
            shooterId: pid,
            team,
            weapon: localWeapon,
            ox: shotOriginX,
            oy: originY,
            oz: shotOriginZ,
            dx: pdx,
            dy: pdy,
            dz: pdz,
            endX,
            endY,
            endZ,
            nx,
            ny,
            nz,
            hitSurface,
            hitUnitId,
            headshot,
            damage,
          });
        }

        // Apply auto-recovering recoil pitch/yaw kick + subtle punch shake
        const adsRecoilMult = isAds ? 0.68 : 1.0;
        recoilPitchOffset = Math.min(0.18, recoilPitchOffset + cfg.recoilPitch * adsRecoilMult);
        recoilYawOffset = clamp(
          recoilYawOffset + (Math.random() * 2 - 1) * cfg.recoilYaw * adsRecoilMult,
          -0.06,
          0.06
        );
        cameraShake = Math.min(0.032, cameraShake + (localWeapon === "MARKER" ? 0.004 : 0.011));

        // Auto-reload when last paintball in hopper is fired
        if (weaponAmmo[localWeapon] <= 0) {
          triggerReloadImpl(epochNow);
        }
        hudDirty = true;
      };

      // ---------------------------------------------------------------------
      // 6. Locked 60 FPS Animation Loop
      // ---------------------------------------------------------------------
      const tick = (nowMs: number) => {
        rafId = requestAnimationFrame(tick);

        // Clean pause when tab is hidden (zero wasted GPU/CPU!)
        if (isPageHidden || document.hidden) {
          lastFrameTime = nowMs;
          return;
        }

        const dt = clamp((nowMs - lastFrameTime) / 1000, 0.001, 0.05);
        lastFrameTime = nowMs;
        elapsedSec += dt;
        const epochNow = Date.now();

        const bridge = netBridgeRef.current;
        const curSettings = settingsRef.current;
        const { localPlayerId: pid, localTeam: team } = localMetaRef.current;
        const mobile = mobileInputRef.current;

        // Live map switching: cleanly rebuild 3D arena, scale camera/fog/shadows & clear decals
        const desiredMapId = mapIdRef.current ?? bridge.mapId ?? DEFAULT_SPLAT_MAP_ID;
        if (desiredMapId !== activeMapId) {
          medina.dispose();
          splatFx.clearAll();
          unitLastBounceAt.clear();
          activeMapId = desiredMapId;
          activeMap = getSplatMap(activeMapId);
          camera.far = activeMap.halfX >= 70 ? 600 : activeMap.halfX > 40 ? 480 : 360;
          camera.updateProjectionMatrix();
          medina = buildSplatArena(scene, renderer, activeMap, activeQuality);
          fallbackPickups = createInitialPickups(activeMap);
          localSpawnSynced = false;
          lastZoneId = null;
          hudDirty = true;
        }

        // Live DPR update if quality setting changed
        if (curSettings.quality !== activeQuality) {
          activeQuality = curSettings.quality;
          renderer.setPixelRatio(getTargetDpr(activeQuality));
        }

        // Keep 1P viewmodel synced with team
        if (fpMarker.team !== team) {
          fpMarker.setTeam(team);
        }

        // Match countdown & victory/defeat audio cues
        if (bridge.matchStatus === "countdown") {
          const cSec = Math.ceil(bridge.countdownSec);
          if (cSec !== prevCountdownSec && cSec > 0 && cSec <= 3) {
            splatSound.playCountdown(false);
          }
          prevCountdownSec = cSec;
        }
        if (bridge.matchStatus !== prevMatchStatus) {
          if (prevMatchStatus === "countdown" && bridge.matchStatus === "playing") {
            splatSound.playCountdown(true);
          } else if (prevMatchStatus === "playing" && bridge.matchStatus === "ended") {
            const won =
              (team === "cyan" && bridge.cyanScore >= bridge.coralScore) ||
              (team === "coral" && bridge.coralScore >= bridge.cyanScore);
            splatSound.playVictory(won);
          } else if (bridge.matchStatus === "countdown" && prevMatchStatus === "ended") {
            // Fresh rematch started externally
            splatFx.clearAll();
            recentKillFeed.length = 0;
            resetAllWeapons();
            bombReadyAt = 0;
            localSpawnSynced = false;
          }
          prevMatchStatus = bridge.matchStatus;
          hudDirty = true;
        }

        // Consume mobile queued actions
        if (mobile.swapWeaponQueued) {
          if (mobile.swapWeaponQueued === "NEXT") {
            const idx = WEAPON_ORDER.indexOf(localWeapon);
            selectWeaponImpl(WEAPON_ORDER[(idx + 1) % WEAPON_ORDER.length]);
          } else {
            selectWeaponImpl(mobile.swapWeaponQueued);
          }
          mobile.swapWeaponQueued = null;
        }
        if (mobile.reloadQueued) {
          mobile.reloadQueued = false;
          triggerReloadImpl(epochNow);
        }
        if (mobile.bombQueued) {
          mobile.bombQueued = false;
          triggerBombImpl(epochNow);
        }
        if (mobile.jumpQueued) {
          mobile.jumpQueued = false;
          jumpQueued = true;
        }

        // Locate local unit in netBridge.unitsRef before mobile aim & aim-assist evaluation
        const units = bridge.unitsRef.current;
        const localUnit = units.find((u) => u.id === pid) ?? null;

        // Consume mobile touch look deltas with clamped pixel deltas, precision curve & smart aim-assist
        const rawMobDx = clamp(mobile.lookDeltaX, -MOBILE_LOOK_MAX_DX_PX, MOBILE_LOOK_MAX_DX_PX);
        const rawMobDy = clamp(mobile.lookDeltaY, -MOBILE_LOOK_MAX_DY_PX, MOBILE_LOOK_MAX_DY_PX);
        mobile.lookDeltaX = 0;
        mobile.lookDeltaY = 0;

        const hasTouchLook = Math.abs(rawMobDx) > 1e-4 || Math.abs(rawMobDy) > 1e-4;
        if (hasTouchLook) {
          lastTouchLookAt = nowMs;
        }
        const touchLookingRecently = nowMs - lastTouchLookAt <= MOBILE_TOUCH_ACTIVE_WINDOW_MS;

        // Smart Mobile Aim-Assist target evaluation (ONLY when aimAssist enabled + actively using touch look or mobile fire)
        let assistFrictionMult = 1.0;
        let bestAssistAng = Infinity;
        let bestAssistTargetYaw = 0;
        let bestAssistTargetPitch = 0;
        let bestAssistYawErr = 0;
        let bestAssistPitchErr = 0;

        const aimAssistActive =
          (curSettings.aimAssist ?? true) &&
          !pointerLocked &&
          bridge.matchStatus === "playing" &&
          Boolean(localUnit?.alive) &&
          (mobile.fireHeld || touchLookingRecently);

        if (aimAssistActive && localUnit) {
          const localEyeY = localUnit.y + getUnitEyeHeight(localUnit.stance);
          const aimOrigX = camPosInitialized ? _camPos.x : localUnit.x;
          const aimOrigY = camPosInitialized ? _camPos.y : localEyeY;
          const aimOrigZ = camPosInitialized ? _camPos.z : localUnit.z;
          const lookDir = yawPitchToDir(localYaw, localPitch);
          const maxAssistRange = WEAPONS[localWeapon].range * 0.85;

          for (let i = 0; i < units.length; i++) {
            const u = units[i];
            if (!u.alive || u.id === pid || u.team === team) continue;

            const chestY = u.y + (u.stance === "crouch" ? 0.68 : 1.12);
            const distFromPlayer = Math.hypot(
              u.x - localUnit.x,
              chestY - localEyeY,
              u.z - localUnit.z
            );
            if (distFromPlayer < 1.2 || distFromPlayer > maxAssistRange) continue;

            const toX = u.x - aimOrigX;
            const toY = chestY - aimOrigY;
            const toZ = u.z - aimOrigZ;
            const toLen = Math.hypot(toX, toY, toZ);
            if (toLen < 0.5) continue;

            const dot = (toX * lookDir.dx + toY * lookDir.dy + toZ * lookDir.dz) / toLen;
            if (dot < 0.99) continue; // Quick reject outside ~8.1 deg before acos & LOS

            const angErr = Math.acos(clamp(dot, -1, 1));
            if (angErr >= AIM_ASSIST_FRICTION_ANGLE_RAD || angErr >= bestAssistAng) continue;

            if (!hasLineOfSight(localUnit.x, localEyeY, localUnit.z, u.x, chestY, u.z, activeMap)) {
              continue;
            }

            const targetYaw = Math.atan2(-toX, -toZ);
            const targetPitch = Math.atan2(toY, Math.hypot(toX, toZ));
            bestAssistAng = angErr;
            bestAssistTargetYaw = targetYaw;
            bestAssistTargetPitch = targetPitch;
            bestAssistYawErr = wrapAngle(targetYaw - localYaw);
            bestAssistPitchErr = targetPitch - localPitch;
          }

          if (bestAssistAng < AIM_ASSIST_FRICTION_ANGLE_RAD) {
            // Smoothly blend 0.58x slowdown across core target cone, feathering out near 0.11 rad edge
            const edgeBlend = smoothstep(
              AIM_ASSIST_TRACK_ANGLE_RAD,
              AIM_ASSIST_FRICTION_ANGLE_RAD,
              bestAssistAng
            );
            assistFrictionMult =
              AIM_ASSIST_FRICTION_MULT + (1 - AIM_ASSIST_FRICTION_MULT) * edgeBlend;
          }
        }

        let touchYawDelta = 0;
        let touchPitchDelta = 0;
        if (hasTouchLook) {
          const isAdsMob = adsHeld || mobile.adsHeld;
          const absDelta = Math.hypot(rawMobDx, rawMobDy);
          // Smooth precision curve: 0.85x micro-aim (< 5px), 1.05x mid (14px), up to 1.55x fast flicks (>= 32px)
          const microToMid = smoothstep(5, 14, absDelta);
          const midToFlick = smoothstep(14, 32, absDelta);
          const curveMult =
            MOBILE_MICRO_CURVE_MULT +
            (MOBILE_MID_CURVE_MULT - MOBILE_MICRO_CURVE_MULT) * microToMid +
            (MOBILE_FLICK_MAX_MULT - MOBILE_MID_CURVE_MULT) * midToFlick;

          const touchSens = clamp(curSettings.touchSensitivity ?? 1.1, 0.3, 3.0);
          const adsMult = isAdsMob ? clamp(curSettings.adsMultiplier ?? 0.55, 0.2, 1.0) : 1.0;
          const sniperDamp =
            localWeapon === "LONGSHOT" && isAdsMob ? MOBILE_LONGSHOT_ADS_DAMP : 1.0;
          const totalMult = curveMult * touchSens * adsMult * sniperDamp * assistFrictionMult;

          touchYawDelta = -rawMobDx * MOBILE_YAW_RAD_PER_PX * totalMult;
          touchPitchDelta = -rawMobDy * MOBILE_PITCH_RAD_PER_PX * totalMult;

          localYaw = wrapAngle(localYaw + touchYawDelta);

          // Pulling thumb down absorbs active recoil smoothly before pitching aim down
          if (touchPitchDelta < 0 && recoilPitchOffset > 0) {
            const absorbed = Math.min(recoilPitchOffset, -touchPitchDelta);
            recoilPitchOffset -= absorbed;
            const rem = touchPitchDelta + absorbed;
            localPitch = clamp(localPitch + rem, -1.35, 1.35);
          } else {
            localPitch = clamp(localPitch + touchPitchDelta, -1.35, 1.35);
          }

          // Scale 1P viewmodel sway in radians (never raw pixels!) so gun never flies off-screen
          pendingLookX += clamp(-touchYawDelta * 1.4, -0.25, 0.25);
          pendingLookY += clamp(-touchPitchDelta * 1.4, -0.25, 0.25);
        }

        // Subtle Tracking Assist (ONLY while firing or actively swiping toward enemy inside 0.085 rad)
        if (aimAssistActive && bestAssistAng < AIM_ASSIST_TRACK_ANGLE_RAD) {
          const swipingTowardEnemy =
            hasTouchLook &&
            (touchYawDelta * bestAssistYawErr > 0 || touchPitchDelta * bestAssistPitchErr > 0);
          if (mobile.fireHeld || swipingTowardEnemy) {
            const remYawErr = wrapAngle(bestAssistTargetYaw - localYaw);
            const remPitchErr = bestAssistTargetPitch - localPitch;
            if (Math.hypot(remYawErr, remPitchErr) < AIM_ASSIST_TRACK_ANGLE_RAD) {
              const trackAlpha = 1 - Math.exp(-AIM_ASSIST_TRACK_RATE * dt);
              const assistYaw = clamp(
                remYawErr * trackAlpha,
                -AIM_ASSIST_MAX_STEP_RAD,
                AIM_ASSIST_MAX_STEP_RAD
              );
              const assistPitch = clamp(
                remPitchErr * trackAlpha,
                -AIM_ASSIST_MAX_STEP_RAD * 0.75,
                AIM_ASSIST_MAX_STEP_RAD * 0.75
              );
              localYaw = wrapAngle(localYaw + assistYaw);
              localPitch = clamp(localPitch + assistPitch, -1.35, 1.35);
            }
          }
        }

        frameLookX = pendingLookX;
        frameLookY = pendingLookY;
        pendingLookX = 0;
        pendingLookY = 0;

        // Complete reload if timer finished
        if (reloadingUntil > 0 && epochNow >= reloadingUntil) {
          weaponAmmo[localWeapon] = WEAPONS[localWeapon].mag;
          reloadingUntil = 0;
          hudDirty = true;
        }

        // Detect initial spawn or respawn transitions
        if (localUnit) {
          if (!localSpawnSynced) {
            localYaw = localUnit.yaw;
            localPitch = 0;
            recoilPitchOffset = 0;
            recoilYawOffset = 0;
            resetAllWeapons();
            localSpawnSynced = true;
            wasLocalAlive = localUnit.alive;
            hudDirty = true;
          } else if (!wasLocalAlive && localUnit.alive) {
            // Respawned cleanly!
            localYaw = localUnit.yaw;
            localPitch = 0;
            recoilPitchOffset = 0;
            recoilYawOffset = 0;
            resetAllWeapons();
            currentArmDist =
              3.35 + (camera.aspect < PORTRAIT_ASPECT_THRESHOLD ? PORTRAIT_TPS_BACK_BONUS : 0);
            wasLocalAlive = true;
            hudDirty = true;
          } else if (wasLocalAlive && !localUnit.alive) {
            // Just tagged/eliminated
            wasLocalAlive = false;
            deathPosX = localUnit.x;
            deathPosY = localUnit.y;
            deathPosZ = localUnit.z;
            deathOrbitAngle = localYaw;
            fireHeld = false;
            adsHeld = false;
            hudDirty = true;
          }
        }

        // Step Local Unit Kinematic Physics
        const isPlaying = bridge.matchStatus === "playing";
        const isAdsNow = isPlaying && Boolean(localUnit?.alive) && (adsHeld || mobile.adsHeld);
        let strafeInput = 0;
        let isSprintingNow = false;

        if (localUnit && localUnit.alive && isPlaying) {
          const az = curSettings.azerty;
          let fwdIn = 0;
          let rightIn = 0;

          if (keys.has(az ? "KeyZ" : "KeyW") || keys.has("ArrowUp")) fwdIn += 1;
          if (keys.has("KeyS") || keys.has("ArrowDown")) fwdIn -= 1;
          if (keys.has("KeyD") || keys.has("ArrowRight")) rightIn += 1;
          if (keys.has(az ? "KeyQ" : "KeyA") || keys.has("ArrowLeft")) rightIn -= 1;

          // Merge mobile virtual joystick
          fwdIn = clamp(fwdIn + mobile.moveZ, -1, 1);
          rightIn = clamp(rightIn + mobile.moveX, -1, 1);
          strafeInput = rightIn;

          const wantsCrouch =
            keys.has("KeyC") ||
            keys.has("ControlLeft") ||
            keys.has("ControlRight") ||
            mobile.crouchHeld;
          const wantsSprint =
            (keys.has("ShiftLeft") || keys.has("ShiftRight") || mobile.sprintHeld) &&
            !wantsCrouch &&
            !isAdsNow &&
            fwdIn > 0.15;
          isSprintingNow = wantsSprint;

          const moveInput: SplatMoveInput = {
            forward: fwdIn,
            right: rightIn,
            yaw: localYaw,
            pitch: clamp(localPitch + recoilPitchOffset, -1.35, 1.35),
            jump: jumpQueued,
            sprint: wantsSprint,
            crouch: wantsCrouch,
          };
          jumpQueued = false;

          stepUnitPhysics(localUnit, moveInput, dt, epochNow, activeMap);

          // Bounce pad launch sparkle FX + tactile boing feedback!
          if (
            localUnit.lastBounceAt &&
            localUnit.lastBounceAt !== unitLastBounceAt.get(localUnit.id)
          ) {
            unitLastBounceAt.set(localUnit.id, localUnit.lastBounceAt);
            splatSound.playJump();
            splatFx.spawnBounceBurst(
              localUnit.x,
              localUnit.y,
              localUnit.z,
              team === "cyan" ? TEAM_COLORS.cyan.primaryInt : 0xffd166
            );
            cameraShake = Math.max(cameraShake, 0.014);
          }

          // Footsteps, jump & landing tactile sound effects
          const groundedNow = localUnit.stance !== "air";
          if (wasLocalGrounded && !groundedNow && localUnit.vy > 1.2) {
            splatSound.playJump();
          } else if (!wasLocalGrounded && groundedNow) {
            splatSound.playLand();
          }
          wasLocalGrounded = groundedNow;

          const horizSpeed = Math.hypot(localUnit.vx, localUnit.vz);
          if (groundedNow && horizSpeed > 1.4) {
            splatSound.playFootstep(wantsSprint);
          }

          // Honor external ammo / bomb cooldown refills (e.g. pickup pads)
          if (localUnit.weapon === localWeapon && localUnit.ammo > weaponAmmo[localWeapon]) {
            weaponAmmo[localWeapon] = Math.min(WEAPONS[localWeapon].mag, localUnit.ammo);
            reloadingUntil = 0;
            splatSound.playPickup();
            hudDirty = true;
          }
          if (localUnit.bombReadyAt > 0 && localUnit.bombReadyAt < bombReadyAt) {
            bombReadyAt = localUnit.bombReadyAt;
            hudDirty = true;
          }

          // Sync weapon/ammo/timers onto localUnit & publish to network/match state
          localUnit.weapon = localWeapon;
          localUnit.ammo = weaponAmmo[localWeapon];
          localUnit.reloadingUntil = reloadingUntil;
          localUnit.bombReadyAt = bombReadyAt;
          bridge.publishLocalState(localUnit);
        } else {
          jumpQueued = false;
        }

        // Step authoritative/solo simulation (bots, beacon capture, pickups, timers)
        const paintCov = splatFx.getPaintCoverage();
        bridge.tickSimulation(dt, epochNow, paintCov);

        // -------------------------------------------------------------------
        // Auto-Recovering Recoil & Smooth Camera Update (TPS / FPS / Death)
        // -------------------------------------------------------------------
        const activeFiring = isPlaying && Boolean(localUnit?.alive) && (fireHeld || mobile.fireHeld);
        const recoilRecoverRate = activeFiring ? 6.5 : 11.5;
        const recDecay = Math.exp(-recoilRecoverRate * dt);
        recoilPitchOffset *= recDecay;
        recoilYawOffset *= recDecay;
        if (Math.abs(recoilPitchOffset) < 1e-4) recoilPitchOffset = 0;
        if (Math.abs(recoilYawOffset) < 1e-4) recoilYawOffset = 0;

        cameraShake *= Math.exp(-18 * dt);
        if (cameraShake < 1e-4) cameraShake = 0;

        const targetAds = isAdsNow && reloadingUntil <= epochNow ? 1 : 0;
        adsBlend += (targetAds - adsBlend) * (1 - Math.exp(-15 * dt));

        // Smooth FOV transition (hip -> ADS weapon FOV + subtle sprint FOV boost + portrait widening)
        const isPortrait = camera.aspect < PORTRAIT_ASPECT_THRESHOLD;
        const baseFov = clamp(
          clamp(curSettings.fov || 68, 58, 85) + (isPortrait ? PORTRAIT_FOV_BONUS : 0),
          58,
          PORTRAIT_MAX_FOV
        );
        const adsFov = isPortrait
          ? Math.min(
              PORTRAIT_MAX_FOV,
              WEAPONS[localWeapon].adsFov + (localWeapon === "LONGSHOT" ? 0 : 4)
            )
          : WEAPONS[localWeapon].adsFov;
        const sprintFovBonus = isSprintingNow && !isAdsNow ? 4.5 : 0;
        const targetFov = clamp(
          baseFov + (adsFov - baseFov) * adsBlend + sprintFovBonus * (1 - adsBlend),
          28,
          PORTRAIT_MAX_FOV
        );
        if (Math.abs(targetFov - currentFov) > 0.02) {
          currentFov += (targetFov - currentFov) * (1 - Math.exp(-14 * dt));
          camera.fov = currentFov;
          camera.updateProjectionMatrix();
        }

        const viewYaw = localYaw + recoilYawOffset;
        const viewPitch = clamp(localPitch + recoilPitchOffset, -1.35, 1.35);
        const shakePitch = (Math.random() * 2 - 1) * cameraShake;
        const shakeYaw = (Math.random() * 2 - 1) * cameraShake * 0.7;

        // Subtle strafe camera roll
        const targetRoll = -strafeInput * 0.016 * (1 - adsBlend * 0.7);
        strafeRoll += (targetRoll - strafeRoll) * (1 - Math.exp(-12 * dt));

        const isScopedNow =
          Boolean(localUnit?.alive) && localWeapon === "LONGSHOT" && adsBlend > 0.72;

        if (localUnit && localUnit.alive) {
          const targetEye =
            localUnit.stance === "crouch" ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT;
          currentEyeHeight += (targetEye - currentEyeHeight) * (1 - Math.exp(-16 * dt));

          const horizSpd = Math.hypot(localUnit.vx, localUnit.vz);
          if (localUnit.stance !== "air" && horizSpd > 0.5) {
            headBobPhase += dt * (isSprintingNow ? 13.0 : 9.2);
          }

          if (perspective === "tps" && !isScopedNow) {
            // Over-the-Shoulder 3rd-Person Boom with Critically Damped Wall-Collision Spring Arm
            const dir = yawPitchToDir(viewYaw, viewPitch);
            _fwd.set(dir.dx, dir.dy, dir.dz);
            _right.set(Math.cos(viewYaw), 0, -Math.sin(viewYaw));

            const hipRight = isPortrait ? 0.56 : 0.62;
            const adsRight = isPortrait ? 0.44 : 0.48;
            const hipBack = 3.35 + (isPortrait ? PORTRAIT_TPS_BACK_BONUS : 0);
            const adsBack = 2.15 + (isPortrait ? PORTRAIT_TPS_BACK_BONUS * 0.5 : 0);
            const desiredRight = hipRight + (adsRight - hipRight) * adsBlend;
            const desiredBack = hipBack + (adsBack - hipBack) * adsBlend;

            // Indoor ceiling-aware shoulder pivot (prevents camera clipping into roofs or crouch hatches!)
            const headRayY = localUnit.y + currentEyeHeight - 0.14;
            const pivotCeilHit = raycastArena(
              localUnit.x,
              headRayY,
              localUnit.z,
              0,
              1,
              0,
              0.52,
              activeMap
            );
            const safePivotY = pivotCeilHit
              ? Math.min(
                  localUnit.y + currentEyeHeight + 0.08,
                  headRayY + Math.max(0.06, pivotCeilHit.dist - 0.22)
                )
              : localUnit.y + currentEyeHeight + 0.08;
            _pivotBase.set(localUnit.x, safePivotY, localUnit.z);

            // Prevent shoulder pivot from clipping right-hand walls
            const rightHit = raycastArena(
              _pivotBase.x,
              _pivotBase.y,
              _pivotBase.z,
              _right.x,
              0,
              _right.z,
              desiredRight + 0.24,
              activeMap
            );
            const safeRightTarget = rightHit
              ? Math.max(0.06, rightHit.dist - 0.24)
              : desiredRight;
            const rightK =
              safeRightTarget < currentRightOffset
                ? 1 - Math.exp(-22 * dt)
                : 1 - Math.exp(-10 * dt);
            currentRightOffset += (safeRightTarget - currentRightOffset) * rightK;

            _pivot.copy(_pivotBase).addScaledVector(_right, currentRightOffset);

            // Cast spring-arm ray backward along -_fwd against all arena walls, roofs & ceilings
            const armHit = raycastArena(
              _pivot.x,
              _pivot.y,
              _pivot.z,
              -_fwd.x,
              -_fwd.y,
              -_fwd.z,
              desiredBack + 0.28,
              activeMap
            );
            const safeDistTarget = armHit ? Math.max(0.38, armHit.dist - 0.28) : desiredBack;

            // Fast pull-in on wall/ceiling contact, silky ease-out when space clears!
            const armK =
              safeDistTarget < currentArmDist
                ? 1 - Math.exp(-24 * dt)
                : 1 - Math.exp(-8 * dt);
            currentArmDist += (safeDistTarget - currentArmDist) * armK;

            _camPos.copy(_pivot).addScaledVector(_fwd, -currentArmDist);
            const minCamFloorY = Math.max(
              localUnit.y + 0.34,
              getGroundHeight(_camPos.x, _camPos.y + 0.35, _camPos.z, activeMap) + 0.26
            );
            _camPos.y = Math.max(minCamFloorY, _camPos.y);

            // Final indoor ceiling clamp so camera never pops above a roof slab from inside a room
            const camCeilHit = raycastArena(
              _camPos.x,
              Math.min(_pivot.y, _camPos.y - 0.12),
              _camPos.z,
              0,
              1,
              0,
              0.42,
              activeMap
            );
            if (camCeilHit) {
              _camPos.y = Math.min(_camPos.y, camCeilHit.y - 0.22);
            }

            camera.position.copy(_camPos);
            camera.rotation.set(viewPitch + shakePitch, viewYaw + shakeYaw, strafeRoll);
            camPosInitialized = true;
          } else {
            // 1st-Person Eye Camera (also engages seamlessly when LONGSHOT sniper scope zooms in!)
            const bobY =
              localUnit.stance !== "air" && horizSpd > 0.5 && !isScopedNow
                ? Math.abs(Math.sin(headBobPhase)) * 0.036 * Math.min(1, horizSpd / 7.5) * (1 - adsBlend * 0.75)
                : 0;
            _camPos.set(localUnit.x, localUnit.y + currentEyeHeight + bobY, localUnit.z);
            camera.position.copy(_camPos);
            camera.rotation.set(viewPitch + shakePitch, viewYaw + shakeYaw, strafeRoll);
            camPosInitialized = true;
          }
        } else {
          // Smooth elevated spectator orbit while awaiting respawn or before initial spawn
          deathOrbitAngle += dt * 0.45;
          const cx = localUnit ? localUnit.x : deathPosX;
          const cy = localUnit ? localUnit.y : deathPosY;
          const cz = localUnit ? localUnit.z : deathPosZ;
          const orbitDist = 5.2;
          const ox = cx + Math.sin(deathOrbitAngle) * orbitDist;
          const oz = cz + Math.cos(deathOrbitAngle) * orbitDist;
          const oy = cy + 3.4;

          const hit = raycastArena(cx, cy + 1.2, cz, ox - cx, oy - (cy + 1.2), oz - cz, orbitDist + 0.4, activeMap);
          if (hit) {
            _camPos.set(
              hit.x - ((ox - cx) / orbitDist) * 0.35,
              Math.max(1.2, hit.y),
              hit.z - ((oz - cz) / orbitDist) * 0.35
            );
          } else {
            _camPos.set(ox, oy, oz);
          }
          camera.position.copy(_camPos);
          camera.lookAt(cx, cy + 1.1, cz);
        }

        // Update Sniper Scope CSS overlay without React re-renders
        if (scopeOverlayRef.current) {
          scopeOverlayRef.current.style.opacity = isScopedNow ? "1" : "0";
        }

        // -------------------------------------------------------------------
        // Sync Soldier Rigs (Local + Remote with Smooth Interpolation)
        // -------------------------------------------------------------------
        const seenIds = new Set<string>();

        for (let i = 0; i < units.length; i++) {
          const u = units[i];
          seenIds.add(u.id);
          const isLocal = u.id === pid;

          let entry = rigs.get(u.id);
          if (entry && entry.team !== u.team) {
            disposeSoldierRig(entry.rig);
            rigs.delete(u.id);
            entry = undefined;
          }

          if (!entry) {
            const rig = createSoldierRig(u.team, u.weapon, isLocal);
            scene.add(rig.root);
            entry = {
              rig,
              team: u.team,
              interpX: u.x,
              interpY: u.y,
              interpZ: u.z,
              interpYaw: u.yaw,
              interpPitch: u.pitch,
              lastSeenMs: nowMs,
            };
            rigs.set(u.id, entry);
          }
          entry.lastSeenMs = nowMs;

          if (isLocal) {
            entry.interpX = u.x;
            entry.interpY = u.y;
            entry.interpZ = u.z;
            entry.interpYaw = viewYaw;
            entry.interpPitch = viewPitch;
          } else {
            // Snap if teleported (respawn); otherwise silky exp(-16*dt) interpolation
            const jumpDistSq =
              (u.x - entry.interpX) * (u.x - entry.interpX) +
              (u.y - entry.interpY) * (u.y - entry.interpY) +
              (u.z - entry.interpZ) * (u.z - entry.interpZ);
            if (jumpDistSq > 64) {
              entry.interpX = u.x;
              entry.interpY = u.y;
              entry.interpZ = u.z;
              entry.interpYaw = u.yaw;
              entry.interpPitch = u.pitch;
            } else {
              const alpha = 1 - Math.exp(-16 * dt);
              entry.interpX += (u.x - entry.interpX) * alpha;
              entry.interpY += (u.y - entry.interpY) * alpha;
              entry.interpZ += (u.z - entry.interpZ) * alpha;
              entry.interpYaw = wrapAngle(entry.interpYaw + wrapAngle(u.yaw - entry.interpYaw) * alpha);
              entry.interpPitch += (u.pitch - entry.interpPitch) * alpha;
            }
          }

          entry.rig.root.position.set(entry.interpX, entry.interpY, entry.interpZ);
          // SoldierRig faces +Z at rotY=0, whereas arena yaw=0 faces -Z -> offset +PI!
          entry.rig.root.rotation.y = entry.interpYaw + Math.PI;

          // Hide local soldier body in FPS mode, Sniper Scope mode, or tight wall-crush camera
          const hideLocalBody =
            isLocal &&
            u.alive &&
            (perspective === "fps" || isScopedNow || currentArmDist < 0.72);
          if (hideLocalBody) {
            entry.rig.root.visible = false;
          } else if (isLocal && u.alive) {
            entry.rig.root.visible = true;
          }

          const distSqToCam =
            (entry.interpX - _camPos.x) * (entry.interpX - _camPos.x) +
            (entry.interpZ - _camPos.z) * (entry.interpZ - _camPos.z);

          if (!isLocal && u.lastBounceAt && u.lastBounceAt !== unitLastBounceAt.get(u.id)) {
            unitLastBounceAt.set(u.id, u.lastBounceAt);
            splatFx.spawnBounceBurst(u.x, u.y, u.z, 0xffd166);
          }

          const spd = Math.hypot(u.vx, u.vz);
          updateSoldierRig(entry.rig, {
            dt,
            elapsedSec,
            moveSpeed: spd,
            stance: u.stance,
            pitch: entry.interpPitch,
            weapon: u.weapon,
            alive: u.alive,
            hitTint: u.hitTint,
            spawnShieldActive: epochNow < u.spawnShieldUntil,
            reloading: isLocal
              ? reloadingUntil > epochNow
              : u.reloadingUntil > (u.reloadingUntil > 1e12 ? epochNow : nowMs),
            sprinting: isLocal ? isSprintingNow : spd > 7.8,
            skipIK: !isLocal && distSqToCam > 54 * 54,
            name: u.name,
            hp: u.hp,
            maxHp: u.maxHp,
            showHud: !isLocal && u.alive && distSqToCam < 88 * 88,
          });
        }

        // Clean up rigs of disconnected players
        for (const [id, entry] of rigs.entries()) {
          if (!seenIds.has(id)) {
            disposeSoldierRig(entry.rig);
            rigs.delete(id);
          }
        }

        // Update 1st-Person Viewmodel (shown ONLY in FPS mode when alive and not scoped)
        const showFpViewmodel =
          perspective === "fps" && Boolean(localUnit?.alive) && !isScopedNow;
        fpMarker.setVisible(showFpViewmodel);
        if (showFpViewmodel && localUnit) {
          const isRel = reloadingUntil > epochNow;
          const relProg = isRel
            ? clamp(1 - (reloadingUntil - epochNow) / Math.max(1, reloadDurationMs), 0, 1)
            : 0;
          fpMarker.update({
            dt,
            elapsedSec,
            moveSpeed: Math.hypot(localUnit.vx, localUnit.vz),
            strafeInput,
            lookDeltaX: frameLookX,
            lookDeltaY: frameLookY,
            ads: isAdsNow,
            reloading: isRel,
            reloadProgress: relProg,
            sprinting: isSprintingNow,
            grounded: localUnit.stance !== "air",
            weapon: localWeapon,
          });
        }

        // -------------------------------------------------------------------
        // Handle Local Firing AFTER rig/viewmodel world matrices are current!
        // -------------------------------------------------------------------
        if (localUnit && localUnit.alive && isPlaying) {
          const wantsFire = fireHeld || mobile.fireHeld;
          const cfg = WEAPONS[localWeapon];
          if (wantsFire) {
            const canFireMode = cfg.automatic || !semiAutoConsumed;
            if (canFireMode && nowMs - lastFireAt >= cfg.fireIntervalMs) {
              fireLocalWeapon(localUnit, nowMs, epochNow, isAdsNow);
              if (!cfg.automatic) semiAutoConsumed = true;
            }
          } else {
            semiAutoConsumed = false;
          }
        }

        // -------------------------------------------------------------------
        // Drain Network / Simulation Events (Remote Shots, Bombs, Damage, Hits, KillFeed)
        // -------------------------------------------------------------------
        const shotEvents = bridge.drainShotEvents();
        for (let i = 0; i < shotEvents.length; i++) {
          const ev = shotEvents[i];
          if (ev.shooterId === pid) continue; // Local shots rendered immediately with 0 latency

          const shooterEntry = rigs.get(ev.shooterId);
          let launchX = ev.ox;
          let launchY = ev.oy;
          let launchZ = ev.oz;
          if (shooterEntry && shooterEntry.rig.root.visible) {
            triggerSoldierFire(shooterEntry.rig, ev.weapon === "MARKER" ? 0.65 : 1.0);
            getMuzzleWorldPos(shooterEntry.rig, _muzzlePos);
            launchX = _muzzlePos.x;
            launchY = _muzzlePos.y;
            launchZ = _muzzlePos.z;
          }

          const cfg = WEAPONS[ev.weapon] ?? WEAPONS.MARKER;
          const distToCam = Math.hypot(launchX - _camPos.x, launchY - _camPos.y, launchZ - _camPos.z);
          splatSound.playMarkerShot(ev.weapon, distToCam);
          splatFx.spawnMuzzleFlash(launchX, launchY, launchZ, ev.team, ev.dx, ev.dy, ev.dz);

          const tdx = ev.endX - launchX;
          const tdy = ev.endY - launchY;
          const tdz = ev.endZ - launchZ;
          const dist = Math.hypot(tdx, tdy, tdz);
          const flightSec = clamp(dist / cfg.speed, 0.025, 0.95);

          splatFx.spawnProjectile({
            x: launchX,
            y: launchY,
            z: launchZ,
            vx: tdx / flightSec,
            vy: tdy / flightSec + 0.5 * cfg.gravity * flightSec,
            vz: tdz / flightSec,
            team: ev.team,
            gravity: cfg.gravity,
            radius: ev.weapon === "LONGSHOT" ? 1.15 : 0.92,
            maxLifeSec: flightSec + 0.04,
            targetX: ev.endX,
            targetY: ev.endY,
            targetZ: ev.endZ,
            onExpire: () => {
              if (ev.hitSurface) {
                splatFx.spawnDecal(
                  ev.endX,
                  ev.endY,
                  ev.endZ,
                  ev.nx,
                  ev.ny,
                  ev.nz,
                  ev.team,
                  cfg.splatRadius
                );
                splatFx.spawnSplash(ev.endX, ev.endY, ev.endZ, ev.nx, ev.ny, ev.nz, ev.team, 8, 5.5);
                const hitDist = Math.hypot(ev.endX - _camPos.x, ev.endY - _camPos.y, ev.endZ - _camPos.z);
                splatSound.playPaintSplat(hitDist, ev.weapon === "LONGSHOT");
              } else if (ev.hitUnitId) {
                splatFx.spawnSplash(ev.endX, ev.endY, ev.endZ, ev.nx, ev.ny, ev.nz, ev.team, 12, 6.2);
              }
            },
          });
        }

        const bombEvents = bridge.drainBombEvents();
        for (let i = 0; i < bombEvents.length; i++) {
          const b = bombEvents[i];
          if (b.throwerId === pid) continue; // Local bomb already spawned immediately
          const throwDist = Math.hypot(b.ox - _camPos.x, b.oy - _camPos.y, b.oz - _camPos.z);
          splatSound.playPaintBombThrow(throwDist);
          splatFx.spawnPaintBomb({
            x: b.ox,
            y: b.oy,
            z: b.oz,
            vx: b.vx,
            vy: b.vy,
            vz: b.vz,
            team: b.team,
            gravity: PAINT_BOMB_CONFIG.gravity,
            fuseSec: PAINT_BOMB_CONFIG.fuseMs / 1000,
            blastRadius: PAINT_BOMB_CONFIG.radius,
            onExplode: (ex, ey, ez) => {
              const d = Math.hypot(ex - _camPos.x, ey - _camPos.y, ez - _camPos.z);
              splatSound.playPaintBombExplode(d);
              cameraShake = Math.max(cameraShake, clamp(1 - d / 18, 0, 1) * 0.036);
            },
          });
        }

        const dmgEvents = bridge.drainLocalDamageEvents();
        for (let i = 0; i < dmgEvents.length; i++) {
          const ev = dmgEvents[i];
          splatSound.playDamageTaken();
          cameraShake = Math.min(0.045, cameraShake + (ev.fatal ? 0.035 : 0.015));

          // Relative angle around local player's facing direction (0 = front, +PI/2 = right, PI = behind)
          let angleRad = 0;
          if (localUnit) {
            const toAttX = ev.fromX - localUnit.x;
            const toAttZ = ev.fromZ - localUnit.z;
            const fwdX = -Math.sin(localYaw);
            const fwdZ = -Math.cos(localYaw);
            const rightX = Math.cos(localYaw);
            const rightZ = -Math.sin(localYaw);
            const dotFwd = toAttX * fwdX + toAttZ * fwdZ;
            const dotRight = toAttX * rightX + toAttZ * rightZ;
            angleRad = Math.atan2(dotRight, dotFwd);
          }
          const intensity = clamp(ev.amount / 45, 0.35, 1.0);
          callbacksRef.current.onDamageIndicator(angleRad, ev.team, intensity);
          hudDirty = true;
        }

        const hitEvents = bridge.drainHitConfirmEvents();
        for (let i = 0; i < hitEvents.length; i++) {
          const ev = hitEvents[i];
          callbacksRef.current.onHitmarker(ev.kind);
          if (ev.kind === "elim") {
            splatSound.playElimination(localUnit?.streak ?? 1);
            hudDirty = true;
          } else {
            splatSound.playHitmarker(ev.kind === "headshot");
          }
        }

        const kfEvents = bridge.drainKillFeedEvents();
        for (let i = 0; i < kfEvents.length; i++) {
          const item = kfEvents[i];
          recentKillFeed.unshift(item);
          if (recentKillFeed.length > 6) recentKillFeed.pop();
          callbacksRef.current.onKillFeed(item);
          hudDirty = true;
        }

        // -------------------------------------------------------------------
        // Update Medina Arena, Pooled Paint VFX & Render Frame
        // -------------------------------------------------------------------
        const activePickups = bridge.pickupsRef?.current ?? fallbackPickups;
        medina.update(
          dt,
          nowMs,
          _camPos,
          bridge.beaconOwner,
          bridge.beaconProgress,
          bridge.beaconContested,
          activePickups
        );
        splatFx.update(dt, nowMs);

        renderer.render(scene, camera);

        // -------------------------------------------------------------------
        // Throttled 2D Minimap (~15 Hz) & HUD Snapshot (~12 Hz + instant on zone/dirty)
        // -------------------------------------------------------------------
        const miniCanvas = minimapRef.current?.current;
        if (miniCanvas && nowMs - lastMinimapAt >= 66) {
          lastMinimapAt = nowMs;
          drawTacticalMinimap(
            miniCanvas,
            activeMap,
            units,
            localUnit,
            localYaw,
            bridge.beaconOwner,
            bridge.beaconContested,
            epochNow
          );
        }

        const rawZone = localUnit
          ? getZoneAtPosition(localUnit.x, localUnit.y, localUnit.z, activeMap)
          : null;
        const currentZone: SplatHudZoneSummary | null = rawZone
          ? {
              id: rawZone.id,
              nameAr: rawZone.nameAr,
              nameEn: rawZone.nameEn,
              icon: rawZone.icon,
              kind: rawZone.kind,
            }
          : null;
        const nextZoneId = currentZone?.id ?? null;
        if (nextZoneId !== lastZoneId) {
          lastZoneId = nextZoneId;
          hudDirty = true;
        }

        if (hudDirty || nowMs - lastHudPushAt >= 82) {
          hudDirty = false;
          lastHudPushAt = nowMs;

          const phase: SplatMatchPhase =
            bridge.matchStatus === "ended"
              ? "GAME_OVER"
              : "PLAYING";

          const isReloading = reloadingUntil > epochNow;
          const reloadProgress = isReloading
            ? clamp(1 - (reloadingUntil - epochNow) / Math.max(1, reloadDurationMs), 0, 1)
            : 0;
          const bombCooldownFrac =
            bombReadyAt > epochNow
              ? clamp((bombReadyAt - epochNow) / PAINT_BOMB_CONFIG.cooldownMs, 0, 1)
              : 0;
          const spawnShieldRemainingMs = localUnit
            ? Math.max(0, localUnit.spawnShieldUntil - epochNow)
            : 0;

          const derivedWinner: SplatTeam | "draw" | null =
            bridge.winnerTeam !== undefined
              ? bridge.winnerTeam
              : bridge.matchStatus === "ended"
                ? bridge.cyanScore > bridge.coralScore
                  ? "cyan"
                  : bridge.coralScore > bridge.cyanScore
                    ? "coral"
                    : "draw"
                : null;

          callbacksRef.current.onHudUpdate({
            phase,
            mode: bridge.gameMode ?? "BEACON_BLITZ",
            mapId: activeMapId,
            currentZone,
            remainingSec: Math.max(0, bridge.timeRemainingSec),
            targetScore: bridge.targetScore,
            teamScores: {
              cyan: bridge.cyanScore,
              coral: bridge.coralScore,
            },
            paintCoverage: paintCov,
            beaconOwner: bridge.beaconOwner,
            beaconProgress: bridge.beaconProgress,
            perspective,
            localUnit: localUnit ? { ...localUnit } : null,
            units: units.map((u) => ({ ...u })),
            killFeed: recentKillFeed.slice(),
            isReloading,
            reloadProgress,
            bombCooldownFrac,
            spawnShieldRemainingMs,
            winnerTeam: derivedWinner,
            winnerSummaryAr: bridge.winnerSummaryAr ?? null,
          });
        }
      };

      rafId = requestAnimationFrame(tick);

      // ---------------------------------------------------------------------
      // 7. Complete Leak-Free Cleanup on Unmount
      // ---------------------------------------------------------------------
      return () => {
        cancelAnimationFrame(rafId);
        if (orientationTimerId) window.clearTimeout(orientationTimerId);
        resizeObserver.disconnect();
        window.removeEventListener("resize", onViewportResize);
        window.removeEventListener("orientationchange", onOrientationChange);
        window.visualViewport?.removeEventListener("resize", onViewportResize);
        clearAllInputs();

        document.removeEventListener("pointerlockchange", onPointerLockChange);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        window.removeEventListener("blur", onWindowBlur);
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
        window.removeEventListener("mouseup", onMouseUp);
        window.removeEventListener("mousemove", onMouseMove);
        canvas.removeEventListener("mousedown", onMouseDown);
        canvas.removeEventListener("contextmenu", onContextMenu);
        canvas.removeEventListener("wheel", onWheel);

        if (document.pointerLockElement === canvas && typeof document.exitPointerLock === "function") {
          try {
            document.exitPointerLock();
          } catch {
            // Ignore exit errors
          }
        }

        for (const entry of rigs.values()) {
          disposeSoldierRig(entry.rig);
        }
        rigs.clear();

        fpMarker.dispose();
        splatFx.dispose();
        medina.dispose();
        renderer.dispose();

        if (canvas.parentElement === container) {
          container.removeChild(canvas);
        }
      };
    }, [mobileInputRef]);

    const scopeAccent = TEAM_COLORS[localTeam].primaryHex;

    return (
      <div
        ref={containerRef}
        className="relative w-full h-full overflow-hidden select-none bg-[#141033]"
      >
        {/* Zero-React-Rerender LONGSHOT Sniper Scope Overlay (toggled via DOM ref) */}
        <div
          ref={scopeOverlayRef}
          style={{ opacity: 0 }}
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-75"
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at center, transparent 34%, rgba(8, 10, 24, 0.88) 54%, rgba(5, 6, 16, 0.98) 72%)",
            }}
          />
          {/* Horizontal & Vertical Scope Hairlines */}
          <div
            className="absolute left-0 right-0 top-1/2 h-[1px] -translate-y-1/2 opacity-75"
            style={{ backgroundColor: scopeAccent }}
          />
          <div
            className="absolute top-0 bottom-0 left-1/2 w-[1px] -translate-x-1/2 opacity-75"
            style={{ backgroundColor: scopeAccent }}
          />
          {/* Illuminated Center Rangefinder Ring */}
          <div
            className="absolute left-1/2 top-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full border"
            style={{
              borderColor: `${scopeAccent}88`,
              boxShadow: `0 0 24px ${scopeAccent}33`,
            }}
          />
          <div
            className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              backgroundColor: scopeAccent,
              boxShadow: `0 0 10px ${scopeAccent}`,
            }}
          />
        </div>
      </div>
    );
  }
);

export default SplatArenaCanvas;
