"use client";

import { useEffect, useMemo, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseBrowser } from "@/lib/realtime/supabaseBrowser";
import {
  createInitialPickups,
  getSplatMap,
  isValidSplatMapId,
  pickBestSpawn,
  raycastArena,
  raycastUnits,
} from "@/games/splat3d/arena";
import { createSoloBots, resetBotBrains, tickBots } from "@/games/splat3d/bots";
import { DEFAULT_SPLAT_SETTINGS } from "@/games/splat3d/engine";
import {
  BeaconOwner,
  DEFAULT_SPLAT_MAP_ID,
  PAINT_BOMB_CONFIG,
  PickupNode,
  SplatAction,
  SplatDamageSource,
  SplatGameState,
  SplatKillFeedItem,
  SplatMapId,
  SplatSettings,
  SplatTeam,
  SplatUnit,
  SplatWeaponId,
  WEAPONS,
} from "@/games/splat3d/types";
import type {
  SplatNetBridge,
  SplatRemoteBombEvent,
  SplatRemoteShotEvent,
} from "./SplatArenaCanvas";

export interface UseSplatNetBridge extends SplatNetBridge {
  mapId: SplatMapId;
  switchMap: (mapId: SplatMapId) => void;
}

export interface UseSplatNetOptions {
  mode: "solo" | "room";
  roomCode?: string;
  localPlayerId: string;
  localPlayerName: string;
  isHost: boolean;
  roomPlayers?: Array<{ id: string; name: string }>;
  initialState?: Partial<SplatGameState>;
  settings?: Partial<SplatSettings>;
  onRoomAction?: (action: SplatAction) => void;
  onMapChange?: (mapId: SplatMapId) => void;
}

interface ActivePaintBomb {
  id: string;
  throwerId: string;
  team: SplatTeam;
  ox: number;
  oy: number;
  oz: number;
  initVx: number;
  initVy: number;
  initVz: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuseRemainingMs: number;
}

interface WirePosPacket {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  stance: SplatUnit["stance"];
  weapon: SplatWeaponId;
  hp?: number;
  ammo?: number;
  t: number;
}

interface WireHitClaim {
  shooterId: string;
  targetId: string;
  team: SplatTeam;
  weapon: SplatWeaponId;
  damage: number;
  headshot: boolean;
  ox: number;
  oy: number;
  oz: number;
}

interface WireWorldPacket {
  arbiterId: string;
  seq: number;
  mapId?: SplatMapId;
  matchStatus: "countdown" | "playing" | "ended";
  countdownSec: number;
  timeRemainingSec: number;
  targetScore: number;
  cyanScore: number;
  coralScore: number;
  beaconOwner: BeaconOwner;
  beaconProgress: number;
  beaconContested: boolean;
  paintCoverage: { cyan: number; coral: number };
  units: SplatUnit[];
  pickups: Array<{ id: string; available: boolean; respawnAt: number }>;
}

const COUNTDOWN_DURATION_MS = 3000;
const RESPAWN_DELAY_MS = 3000;
const SPAWN_SHIELD_MS = 2000;
const TAG_TEAM_POINTS = 3;
const BEACON_TICK_POINTS = 1;
const POS_BROADCAST_INTERVAL_MS = 55;
const WORLD_BROADCAST_INTERVAL_MS = 100; // ~10Hz
const CHECKPOINT_INTERVAL_MS = 10_000;

function resolveMapId(
  ...candidates: Array<unknown>
): SplatMapId {
  for (const c of candidates) {
    if (isValidSplatMapId(c)) return c;
  }
  return DEFAULT_SPLAT_MAP_ID;
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function makeHumanUnit(
  id: string,
  name: string,
  team: SplatTeam,
  existing: SplatUnit[],
  nowMs: number,
  mapId: SplatMapId
): SplatUnit {
  const sp = pickBestSpawn(team, existing, mapId);
  return {
    id,
    name,
    team,
    isBot: false,
    x: sp.x,
    y: sp.y,
    z: sp.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: sp.yaw,
    pitch: 0,
    stance: "stand",
    hp: 100,
    maxHp: 100,
    weapon: "MARKER",
    ammo: WEAPONS.MARKER.mag,
    reloadingUntil: 0,
    bombReadyAt: nowMs,
    spawnShieldUntil: nowMs + SPAWN_SHIELD_MS,
    alive: true,
    respawnAt: 0,
    tags: 0,
    deaths: 0,
    assists: 0,
    streak: 0,
    bestStreak: 0,
    score: 0,
    paintScore: 0,
    hitTint: 0,
    speedBoostUntil: 0,
    lastFiredAt: 0,
    lastDamagedAt: 0,
    lastAttackerId: null,
  };
}

function buildBalancedRoster(
  mode: "solo" | "room",
  localPlayerId: string,
  localPlayerName: string,
  roomPlayers: Array<{ id: string; name: string }> | undefined,
  initialUnits: Record<string, SplatUnit> | undefined,
  settings: SplatSettings,
  nowMs: number,
  mapId: SplatMapId
): SplatUnit[] {
  resetBotBrains();
  const units: SplatUnit[] = [];

  if (mode === "solo") {
    const me = makeHumanUnit(localPlayerId, localPlayerName || "البطل", "cyan", [], nowMs, mapId);
    units.push(me);
    const botCount = settings.botCount ?? 5;
    const bots = createSoloBots("cyan", botCount, nowMs, mapId);
    for (const b of bots) {
      b.spawnShieldUntil = nowMs + SPAWN_SHIELD_MS;
      units.push(b);
    }
    return units;
  }

  // Room mode: build human roster first (prefer initialUnits team assignment if present)
  const humansList =
    roomPlayers && roomPlayers.length > 0
      ? roomPlayers.slice(0, 8)
      : [{ id: localPlayerId, name: localPlayerName || "لاعب" }];

  if (!humansList.some((p) => p.id === localPlayerId)) {
    humansList.unshift({ id: localPlayerId, name: localPlayerName || "لاعب" });
  }

  let cyanHumans = 0;
  let coralHumans = 0;

  for (const hp of humansList) {
    const existing = initialUnits?.[hp.id];
    let team: SplatTeam;
    if (existing && (existing.team === "cyan" || existing.team === "coral")) {
      team = existing.team;
    } else {
      team = cyanHumans <= coralHumans ? "cyan" : "coral";
    }
    if (team === "cyan") cyanHumans++;
    else coralHumans++;

    const u = makeHumanUnit(hp.id, hp.name || existing?.name || "لاعب", team, units, nowMs, mapId);
    if (existing && !existing.isBot) {
      u.tags = existing.tags ?? 0;
      u.deaths = existing.deaths ?? 0;
      u.score = existing.score ?? 0;
      u.paintScore = existing.paintScore ?? 0;
      u.bestStreak = existing.bestStreak ?? 0;
    }
    units.push(u);
  }

  // Auto-fill bots up to 6 total (3v3) so every room feels lively right away
  const desiredTotal = settings.botCount > 0 ? Math.min(6, Math.max(units.length, 6)) : units.length;
  const botsNeeded = Math.max(0, desiredTotal - units.length);

  if (botsNeeded > 0) {
    let cyanTotal = units.filter((u) => u.team === "cyan").length;
    let coralTotal = units.filter((u) => u.team === "coral").length;
    const pool = createSoloBots("cyan", botsNeeded, nowMs, mapId);

    for (const bot of pool) {
      const team: SplatTeam = cyanTotal <= coralTotal ? "cyan" : "coral";
      bot.team = team;
      const sp = pickBestSpawn(team, units, mapId);
      bot.x = sp.x;
      bot.y = sp.y;
      bot.z = sp.z;
      bot.yaw = sp.yaw;
      bot.spawnShieldUntil = nowMs + SPAWN_SHIELD_MS;
      units.push(bot);
      if (team === "cyan") cyanTotal++;
      else coralTotal++;
    }
  }

  return units;
}

function spreadDirection(
  dx: number,
  dy: number,
  dz: number,
  spread: number
): { dx: number; dy: number; dz: number } {
  if (spread <= 0) return { dx, dy, dz };
  const rx = (Math.random() * 2 - 1) * spread;
  const ry = (Math.random() * 2 - 1) * spread;
  const rz = (Math.random() * 2 - 1) * spread;
  const nx = dx + rx;
  const ny = dy + ry;
  const nz = dz + rz;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { dx: nx / len, dy: ny / len, dz: nz / len };
}

export function useSplatNet(options: UseSplatNetOptions): UseSplatNetBridge {
  const {
    mode,
    roomCode,
    localPlayerId,
    localPlayerName,
    isHost,
    roomPlayers,
    initialState,
    settings: settingsOverride,
    onRoomAction,
    onMapChange,
  } = options;

  const resolvedInitialMapId = useMemo<SplatMapId>(
    () =>
      resolveMapId(
        settingsOverride?.mapId,
        initialState?.mapId,
        initialState?.settings?.mapId,
        DEFAULT_SPLAT_SETTINGS.mapId,
        DEFAULT_SPLAT_MAP_ID
      ),
    [settingsOverride?.mapId, initialState?.mapId, initialState?.settings?.mapId]
  );

  const mergedSettings = useMemo<SplatSettings>(
    () => ({
      ...DEFAULT_SPLAT_SETTINGS,
      ...(initialState?.settings || {}),
      ...(settingsOverride || {}),
      mapId: resolvedInitialMapId,
    }),
    [initialState?.settings, settingsOverride, resolvedInitialMapId]
  );

  // Refs for all high-frequency simulation state (ZERO per-frame React re-renders!)
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const isHostRef = useRef(mode === "solo" ? true : isHost);
  isHostRef.current = mode === "solo" ? true : isHost;
  const localIdRef = useRef(localPlayerId);
  localIdRef.current = localPlayerId;
  const localNameRef = useRef(localPlayerName);
  localNameRef.current = localPlayerName;
  const activeMapIdRef = useRef<SplatMapId>(resolvedInitialMapId);
  const settingsRef = useRef<SplatSettings>({
    ...mergedSettings,
    mapId: activeMapIdRef.current,
  });
  settingsRef.current = {
    ...mergedSettings,
    mapId: activeMapIdRef.current,
  };
  const onRoomActionRef = useRef(onRoomAction);
  onRoomActionRef.current = onRoomAction;
  const onMapChangeRef = useRef(onMapChange);
  onMapChangeRef.current = onMapChange;
  const roomPlayersRef = useRef(roomPlayers);
  roomPlayersRef.current = roomPlayers;

  const initNow = Date.now();
  const unitsRef = useRef<SplatUnit[]>(
    buildBalancedRoster(
      mode,
      localPlayerId,
      localPlayerName,
      roomPlayers,
      initialState?.units,
      mergedSettings,
      initNow,
      activeMapIdRef.current
    )
  );
  const pickupsRef = useRef<PickupNode[]>(
    initialState?.pickups && initialState.pickups.length > 0
      ? initialState.pickups.map((p) => ({ ...p }))
      : createInitialPickups(activeMapIdRef.current)
  );

  const matchStatusRef = useRef<"countdown" | "playing" | "ended">(
    initialState?.phase === "GAME_OVER" ? "ended" : "countdown"
  );
  const countdownEndsAtRef = useRef<number>(initNow + COUNTDOWN_DURATION_MS);
  const countdownSecRef = useRef<number>(3);
  const timeRemainingSecRef = useRef<number>(mergedSettings.matchDurationSec);
  const matchStartedAtRef = useRef<number>(initNow + COUNTDOWN_DURATION_MS);
  const cyanScoreRef = useRef<number>(initialState?.teamScores?.cyan ?? 0);
  const coralScoreRef = useRef<number>(initialState?.teamScores?.coral ?? 0);
  const paintCoverageRef = useRef<{ cyan: number; coral: number }>({
    cyan: initialState?.paintCoverage?.cyan ?? 0,
    coral: initialState?.paintCoverage?.coral ?? 0,
  });
  const beaconOwnerRef = useRef<BeaconOwner>(initialState?.beaconOwner ?? "neutral");
  const beaconProgressRef = useRef<number>(initialState?.beaconProgress ?? 0);
  const beaconContestedRef = useRef<boolean>(false);
  const beaconTickAccMsRef = useRef<number>(0);

  // Discrete event queues drained by SplatArenaCanvas each frame
  const shotEventsRef = useRef<SplatRemoteShotEvent[]>([]);
  const bombEventsRef = useRef<SplatRemoteBombEvent[]>([]);
  const localDamageEventsRef = useRef<
    Array<{ fromX: number; fromZ: number; team: SplatTeam; amount: number; fatal: boolean }>
  >([]);
  const hitConfirmEventsRef = useRef<
    Array<{ kind: "hit" | "headshot" | "elim"; victimName?: string }>
  >([]);
  const killFeedEventsRef = useRef<SplatKillFeedItem[]>([]);
  const recentKillFeedHistoryRef = useRef<SplatKillFeedItem[]>(
    initialState?.killFeed ? [...initialState.killFeed] : []
  );

  // Active in-flight Paint Bombs simulated by host/solo
  const activeBombsRef = useRef<ActivePaintBomb[]>([]);

  // Networking refs (Room Mode)
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastPosSentAtRef = useRef<number>(0);
  const lastWorldSentAtRef = useRef<number>(0);
  const lastCheckpointAtRef = useRef<number>(Date.now());
  const worldSeqRef = useRef<number>(0);
  const lastArbiterHeardAtRef = useRef<number>(Date.now());
  const endMatchSentRef = useRef<boolean>(false);

  const isActingAuthority = (nowMs: number): boolean => {
    if (modeRef.current === "solo") return true;
    if (isHostRef.current) return true;
    // Failover if host goes silent for > 3.8s
    return nowMs - lastArbiterHeardAtRef.current > 3800;
  };

  // Authoritative damage + kill/score resolution
  const applyAuthoritativeDamage = useRef(
    (
      shooter: SplatUnit,
      victim: SplatUnit,
      rawDamage: number,
      weapon: SplatDamageSource,
      isHeadshot: boolean,
      nowMs: number
    ) => {
      if (matchStatusRef.current !== "playing") return;
      if (!victim.alive) return;
      if (victim.spawnShieldUntil > nowMs) return; // Visible Fresnel spawn shield blocks damage!
      if (shooter.id !== victim.id && shooter.team === victim.team && !settingsRef.current.friendlyFire) {
        return;
      }

      const dmg = Math.max(1, Math.round(rawDamage));
      victim.hp = Math.max(0, victim.hp - dmg);
      victim.hitTint = 1;
      victim.lastDamagedAt = nowMs;
      victim.lastAttackerId = shooter.id;

      const fatal = victim.hp <= 0;

      // Notify victim (directional arc + paint splatter vignette)
      if (victim.id === localIdRef.current) {
        localDamageEventsRef.current.push({
          fromX: shooter.x,
          fromZ: shooter.z,
          team: shooter.team,
          amount: dmg,
          fatal,
        });
      } else if (modeRef.current === "room" && !victim.isBot) {
        channelRef.current?.send({
          type: "broadcast",
          event: "dmg_fx",
          payload: {
            targetId: victim.id,
            fromX: shooter.x,
            fromZ: shooter.z,
            team: shooter.team,
            amount: dmg,
            fatal,
          },
        });
      }

      if (fatal) {
        victim.alive = false;
        victim.deaths += 1;
        victim.streak = 0;
        victim.respawnAt = nowMs + RESPAWN_DELAY_MS;
        victim.vx = 0;
        victim.vy = 0;
        victim.vz = 0;

        if (shooter.id !== victim.id) {
          shooter.tags += 1;
          shooter.streak += 1;
          shooter.bestStreak = Math.max(shooter.bestStreak, shooter.streak);
          shooter.score += TAG_TEAM_POINTS + (isHeadshot ? 1 : 0);

          if (shooter.team === "cyan") {
            cyanScoreRef.current += TAG_TEAM_POINTS;
          } else {
            coralScoreRef.current += TAG_TEAM_POINTS;
          }

          const kf: SplatKillFeedItem = {
            id: uid("kf"),
            killerId: shooter.id,
            killerName: shooter.name,
            killerTeam: shooter.team,
            victimId: victim.id,
            victimName: victim.name,
            victimTeam: victim.team,
            weapon,
            isHeadshot,
            streak: shooter.streak,
            at: nowMs,
          };
          killFeedEventsRef.current.push(kf);
          recentKillFeedHistoryRef.current = [kf, ...recentKillFeedHistoryRef.current].slice(0, 10);

          if (modeRef.current === "room") {
            channelRef.current?.send({
              type: "broadcast",
              event: "kill",
              payload: kf,
            });
          }

          // Hit confirmation for elimination
          if (shooter.id === localIdRef.current) {
            hitConfirmEventsRef.current.push({ kind: "elim", victimName: victim.name });
          } else if (modeRef.current === "room" && !shooter.isBot) {
            channelRef.current?.send({
              type: "broadcast",
              event: "hit_confirm",
              payload: { shooterId: shooter.id, kind: "elim", victimName: victim.name },
            });
          }
        }
      } else if (shooter.id !== victim.id) {
        const kind = isHeadshot ? "headshot" : "hit";
        if (shooter.id === localIdRef.current) {
          hitConfirmEventsRef.current.push({ kind, victimName: victim.name });
        } else if (modeRef.current === "room" && !shooter.isBot) {
          channelRef.current?.send({
            type: "broadcast",
            event: "hit_confirm",
            payload: { shooterId: shooter.id, kind, victimName: victim.name },
          });
        }
      }
    }
  );

  // Reset match for instant rematch or map switch
  const resetMatchLocal = useRef((nowMs: number, nextMapId?: SplatMapId) => {
    const mapId = nextMapId && isValidSplatMapId(nextMapId) ? nextMapId : activeMapIdRef.current;
    const mapChanged = mapId !== activeMapIdRef.current;
    activeMapIdRef.current = mapId;
    settingsRef.current = { ...settingsRef.current, mapId };

    const freshUnits = buildBalancedRoster(
      modeRef.current,
      localIdRef.current,
      localNameRef.current,
      roomPlayersRef.current,
      undefined,
      settingsRef.current,
      nowMs,
      mapId
    );
    unitsRef.current = freshUnits;
    pickupsRef.current = createInitialPickups(mapId);
    activeBombsRef.current = [];
    shotEventsRef.current = [];
    bombEventsRef.current = [];
    localDamageEventsRef.current = [];
    hitConfirmEventsRef.current = [];
    killFeedEventsRef.current = [];
    recentKillFeedHistoryRef.current = [];

    matchStatusRef.current = "countdown";
    countdownEndsAtRef.current = nowMs + COUNTDOWN_DURATION_MS;
    countdownSecRef.current = 3;
    matchStartedAtRef.current = nowMs + COUNTDOWN_DURATION_MS;
    timeRemainingSecRef.current = settingsRef.current.matchDurationSec;
    cyanScoreRef.current = 0;
    coralScoreRef.current = 0;
    paintCoverageRef.current = { cyan: 0, coral: 0 };
    beaconOwnerRef.current = "neutral";
    beaconProgressRef.current = 0;
    beaconContestedRef.current = false;
    beaconTickAccMsRef.current = 0;
    endMatchSentRef.current = false;

    if (mapChanged) {
      onMapChangeRef.current?.(mapId);
    }
  });

  // Sync external mapId changes from server/parent props (e.g. room settings or solo override)
  useEffect(() => {
    if (resolvedInitialMapId !== activeMapIdRef.current) {
      resetMatchLocal.current(Date.now(), resolvedInitialMapId);
    }
  }, [resolvedInitialMapId]);

  // Dynamic hot-join & bot auto-pruning when `roomPlayers` updates in Room Mode
  useEffect(() => {
    if (mode !== "room" || !roomPlayers || roomPlayers.length === 0) return;
    const now = Date.now();
    const list = unitsRef.current;
    const mapId = activeMapIdRef.current;

    // 1. Add any newly joined human players onto the lighter team
    let changed = false;
    for (const p of roomPlayers.slice(0, 8)) {
      if (list.some((u) => u.id === p.id)) continue;
      const cyanHumans = list.filter((u) => !u.isBot && u.team === "cyan").length;
      const coralHumans = list.filter((u) => !u.isBot && u.team === "coral").length;
      const team: SplatTeam = cyanHumans <= coralHumans ? "cyan" : "coral";
      const unit = makeHumanUnit(p.id, p.name || "لاعب", team, list, now, mapId);
      list.push(unit);
      changed = true;
    }

    // 2. Remove humans who left the room (except local player)
    const activeIds = new Set(roomPlayers.map((p) => p.id));
    activeIds.add(localPlayerId);
    for (let i = list.length - 1; i >= 0; i--) {
      if (!list[i].isBot && !activeIds.has(list[i].id)) {
        list.splice(i, 1);
        changed = true;
      }
    }

    // 3. Auto-prune bots cleanly so total stays at max(humans, 6)
    const humanCount = list.filter((u) => !u.isBot).length;
    const targetTotal =
      settingsRef.current.botCount > 0 ? Math.min(6, Math.max(humanCount, 6)) : humanCount;
    while (list.length > targetTotal) {
      const cyanTotal = list.filter((u) => u.team === "cyan").length;
      const coralTotal = list.filter((u) => u.team === "coral").length;
      const heavyTeam: SplatTeam = cyanTotal >= coralTotal ? "cyan" : "coral";
      let pruneIdx = list.findIndex((u) => u.isBot && u.team === heavyTeam);
      if (pruneIdx === -1) pruneIdx = list.findIndex((u) => u.isBot);
      if (pruneIdx === -1) break;
      list.splice(pruneIdx, 1);
      changed = true;
    }

    // 4. Re-balance if bots dropped below 6 in room mode
    if (changed && settingsRef.current.botCount > 0 && list.length < targetTotal) {
      const needed = targetTotal - list.length;
      const freshBots = createSoloBots("cyan", needed, now, mapId);
      for (const b of freshBots) {
        if (list.some((u) => u.id === b.id)) {
          b.id = uid("bot");
        }
        const cCount = list.filter((u) => u.team === "cyan").length;
        const rCount = list.filter((u) => u.team === "coral").length;
        b.team = cCount <= rCount ? "cyan" : "coral";
        const sp = pickBestSpawn(b.team, list, mapId);
        b.x = sp.x;
        b.y = sp.y;
        b.z = sp.z;
        b.yaw = sp.yaw;
        b.spawnShieldUntil = now + SPAWN_SHIELD_MS;
        list.push(b);
      }
    }
  }, [mode, roomPlayers, localPlayerId]);

  // Room Mode Realtime Relay Channel (`/api/rooms/[code]/live` via getSupabaseBrowser)
  useEffect(() => {
    if (mode !== "room" || !roomCode) return;
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    const ch = supabase.channel(`splat3d:${roomCode.toUpperCase()}`, {
      config: { broadcast: { self: false, ack: false } },
    });

    ch.on("broadcast", { event: "pos" }, ({ payload }) => {
      const p = payload as WirePosPacket;
      if (!p || p.id === localIdRef.current) return;
      const unit = unitsRef.current.find((u) => u.id === p.id);
      if (unit && unit.alive) {
        unit.x = p.x;
        unit.y = p.y;
        unit.z = p.z;
        unit.vx = p.vx;
        unit.vy = p.vy;
        unit.vz = p.vz;
        unit.yaw = p.yaw;
        unit.pitch = p.pitch;
        unit.stance = p.stance;
        unit.weapon = p.weapon;
      }
    })
      .on("broadcast", { event: "shot" }, ({ payload }) => {
        const s = payload as SplatRemoteShotEvent;
        if (!s || s.shooterId === localIdRef.current) return;
        const unit = unitsRef.current.find((u) => u.id === s.shooterId);
        if (unit) unit.lastFiredAt = Date.now();
        shotEventsRef.current.push(s);
      })
      .on("broadcast", { event: "hit" }, ({ payload }) => {
        const claim = payload as WireHitClaim;
        if (!claim) return;
        const now = Date.now();
        if (!isActingAuthority(now)) return;
        const shooter = unitsRef.current.find((u) => u.id === claim.shooterId);
        const victim = unitsRef.current.find((u) => u.id === claim.targetId);
        if (shooter && victim) {
          applyAuthoritativeDamage.current(
            shooter,
            victim,
            claim.damage,
            claim.weapon,
            claim.headshot,
            now
          );
        }
      })
      .on("broadcast", { event: "bomb" }, ({ payload }) => {
        const b = payload as {
          id: string;
          throwerId: string;
          team: SplatTeam;
          ox: number;
          oy: number;
          oz: number;
          vx: number;
          vy: number;
          vz: number;
        };
        if (!b) return;
        const now = Date.now();
        // Queue immediate flying canister visual for non-thrower clients
        if (b.throwerId !== localIdRef.current) {
          bombEventsRef.current.push({
            id: b.id || uid("bomb"),
            throwerId: b.throwerId,
            team: b.team,
            ox: b.ox,
            oy: b.oy,
            oz: b.oz,
            vx: b.vx,
            vy: b.vy,
            vz: b.vz,
            detonateX: b.ox,
            detonateY: b.oy,
            detonateZ: b.oz,
          });
        }
        if (!isActingAuthority(now)) return;
        activeBombsRef.current.push({
          id: b.id || uid("bomb"),
          throwerId: b.throwerId,
          team: b.team,
          ox: b.ox,
          oy: b.oy,
          oz: b.oz,
          initVx: b.vx,
          initVy: b.vy,
          initVz: b.vz,
          x: b.ox,
          y: b.oy,
          z: b.oz,
          vx: b.vx,
          vy: b.vy,
          vz: b.vz,
          fuseRemainingMs: PAINT_BOMB_CONFIG.fuseMs,
        });
      })
      .on("broadcast", { event: "bomb_throw" }, ({ payload }) => {
        const ev = payload as SplatRemoteBombEvent;
        if (!ev || ev.throwerId === localIdRef.current) return;
        bombEventsRef.current.push(ev);
      })
      .on("broadcast", { event: "dmg_fx" }, ({ payload }) => {
        if (!payload || payload.targetId !== localIdRef.current) return;
        localDamageEventsRef.current.push({
          fromX: Number(payload.fromX || 0),
          fromZ: Number(payload.fromZ || 0),
          team: payload.team === "coral" ? "coral" : "cyan",
          amount: Number(payload.amount || 20),
          fatal: Boolean(payload.fatal),
        });
      })
      .on("broadcast", { event: "hit_confirm" }, ({ payload }) => {
        if (!payload || payload.shooterId !== localIdRef.current) return;
        hitConfirmEventsRef.current.push({
          kind: payload.kind === "elim" ? "elim" : payload.kind === "headshot" ? "headshot" : "hit",
          victimName: payload.victimName,
        });
      })
      .on("broadcast", { event: "kill" }, ({ payload }) => {
        const kf = payload as SplatKillFeedItem;
        if (!kf) return;
        killFeedEventsRef.current.push(kf);
        recentKillFeedHistoryRef.current = [kf, ...recentKillFeedHistoryRef.current].slice(0, 10);
      })
      .on("broadcast", { event: "map_change" }, ({ payload }) => {
        const nextMap = payload?.mapId;
        if (isValidSplatMapId(nextMap)) {
          resetMatchLocal.current(Date.now(), nextMap);
        }
      })
      .on("broadcast", { event: "rematch" }, ({ payload }) => {
        const nextMap = isValidSplatMapId(payload?.mapId) ? payload.mapId : undefined;
        resetMatchLocal.current(Date.now(), nextMap);
      })
      .on("broadcast", { event: "world" }, ({ payload }) => {
        const w = payload as WireWorldPacket;
        if (!w || w.arbiterId === localIdRef.current) return;
        if (isHostRef.current) return;

        lastArbiterHeardAtRef.current = Date.now();
        worldSeqRef.current = w.seq;

        let mapChanged = false;
        if (isValidSplatMapId(w.mapId) && w.mapId !== activeMapIdRef.current) {
          activeMapIdRef.current = w.mapId;
          settingsRef.current = { ...settingsRef.current, mapId: w.mapId };
          pickupsRef.current = createInitialPickups(w.mapId);
          mapChanged = true;
          onMapChangeRef.current?.(w.mapId);
        }

        matchStatusRef.current = w.matchStatus;
        countdownSecRef.current = w.countdownSec;
        timeRemainingSecRef.current = w.timeRemainingSec;
        cyanScoreRef.current = w.cyanScore;
        coralScoreRef.current = w.coralScore;
        beaconOwnerRef.current = w.beaconOwner;
        beaconProgressRef.current = w.beaconProgress;
        beaconContestedRef.current = w.beaconContested;
        if (w.paintCoverage) {
          paintCoverageRef.current = w.paintCoverage;
        }

        if (Array.isArray(w.pickups)) {
          for (const ps of w.pickups) {
            const p = pickupsRef.current.find((item) => item.id === ps.id);
            if (p) {
              p.available = ps.available;
              p.respawnAt = ps.respawnAt;
            }
          }
        }

        if (Array.isArray(w.units)) {
          const prevMap = new Map(unitsRef.current.map((u) => [u.id, u]));
          const nextUnits: SplatUnit[] = [];
          for (const incoming of w.units) {
            const prev = prevMap.get(incoming.id);
            const isMe = incoming.id === localIdRef.current;
            if (isMe && prev && !mapChanged) {
              const justRespawned = !prev.alive && incoming.alive;
              nextUnits.push({
                ...incoming,
                // Keep client-predicted local movement unless just respawned or map switched
                x: justRespawned ? incoming.x : prev.x,
                y: justRespawned ? incoming.y : prev.y,
                z: justRespawned ? incoming.z : prev.z,
                vx: justRespawned ? 0 : prev.vx,
                vy: justRespawned ? 0 : prev.vy,
                vz: justRespawned ? 0 : prev.vz,
                yaw: justRespawned ? incoming.yaw : prev.yaw,
                pitch: justRespawned ? 0 : prev.pitch,
                stance: justRespawned ? "stand" : prev.stance,
                weapon: justRespawned ? prev.weapon : prev.weapon,
                ammo: justRespawned ? WEAPONS[prev.weapon].mag : prev.ammo,
                reloadingUntil: justRespawned ? 0 : prev.reloadingUntil,
                bombReadyAt: prev.bombReadyAt,
              });
            } else {
              nextUnits.push({ ...incoming });
            }
          }
          unitsRef.current = nextUnits;
        }
      })
      .subscribe();

    channelRef.current = ch;
    return () => {
      channelRef.current = null;
      supabase.removeChannel(ch);
    };
  }, [mode, roomCode]);

  // Stable bridge object with live ref-backed getters (zero WebGL teardown or 20Hz re-renders!)
  const bridge = useMemo<UseSplatNetBridge>(() => {
    const obj: UseSplatNetBridge = {
      get mode() {
        return modeRef.current;
      },
      get mapId() {
        return activeMapIdRef.current;
      },
      get isHost() {
        return isHostRef.current;
      },
      get matchStatus() {
        return matchStatusRef.current;
      },
      get countdownSec() {
        return countdownSecRef.current;
      },
      get timeRemainingSec() {
        return timeRemainingSecRef.current;
      },
      get targetScore() {
        return settingsRef.current.targetScore;
      },
      get cyanScore() {
        return cyanScoreRef.current;
      },
      get coralScore() {
        return coralScoreRef.current;
      },
      get beaconOwner() {
        return beaconOwnerRef.current;
      },
      get beaconProgress() {
        return beaconProgressRef.current;
      },
      get beaconContested() {
        return beaconContestedRef.current;
      },
      get gameMode() {
        return settingsRef.current.mode;
      },
      get winnerTeam() {
        if (matchStatusRef.current !== "ended") return null;
        return cyanScoreRef.current > coralScoreRef.current
          ? "cyan"
          : coralScoreRef.current > cyanScoreRef.current
          ? "coral"
          : "draw";
      },
      get winnerSummaryAr() {
        if (matchStatusRef.current !== "ended") return null;
        if (cyanScoreRef.current > coralScoreRef.current) {
          return `فاز الفريق السماوي! (${cyanScoreRef.current} - ${coralScoreRef.current}) 🎨⚡`;
        }
        if (coralScoreRef.current > cyanScoreRef.current) {
          return `فاز الفريق المرجاني! (${coralScoreRef.current} - ${cyanScoreRef.current}) 🎨🔥`;
        }
        return `تعادل ناري فـ المدينة! (${cyanScoreRef.current} - ${coralScoreRef.current}) 🎨✨`;
      },
      unitsRef,
      pickupsRef,

      publishLocalState(unit: SplatUnit) {
        const list = unitsRef.current;
        const idx = list.findIndex((u) => u.id === unit.id);
        if (idx >= 0) {
          const cur = list[idx];
          cur.x = unit.x;
          cur.y = unit.y;
          cur.z = unit.z;
          cur.vx = unit.vx;
          cur.vy = unit.vy;
          cur.vz = unit.vz;
          cur.yaw = unit.yaw;
          cur.pitch = unit.pitch;
          cur.stance = unit.stance;
          cur.weapon = unit.weapon;
          cur.ammo = unit.ammo;
          cur.reloadingUntil = unit.reloadingUntil;
          cur.bombReadyAt = unit.bombReadyAt;
          cur.lastFiredAt = unit.lastFiredAt;
        }

        if (modeRef.current === "room" && channelRef.current) {
          const now = Date.now();
          if (now - lastPosSentAtRef.current >= POS_BROADCAST_INTERVAL_MS) {
            lastPosSentAtRef.current = now;
            const pkt: WirePosPacket = {
              id: unit.id,
              x: Math.round(unit.x * 100) / 100,
              y: Math.round(unit.y * 100) / 100,
              z: Math.round(unit.z * 100) / 100,
              vx: Math.round(unit.vx * 100) / 100,
              vy: Math.round(unit.vy * 100) / 100,
              vz: Math.round(unit.vz * 100) / 100,
              yaw: Math.round(unit.yaw * 1000) / 1000,
              pitch: Math.round(unit.pitch * 1000) / 1000,
              stance: unit.stance,
              weapon: unit.weapon,
              t: now,
            };
            channelRef.current.send({
              type: "broadcast",
              event: "pos",
              payload: pkt,
            });
          }
        }
      },

      submitShot(shot) {
        const now = Date.now();
        const shotEvent: SplatRemoteShotEvent = {
          id: uid("sh"),
          shooterId: shot.shooterId,
          team: shot.team,
          weapon: shot.weapon,
          ox: shot.ox,
          oy: shot.oy,
          oz: shot.oz,
          dx: shot.dx,
          dy: shot.dy,
          dz: shot.dz,
          endX: shot.endX,
          endY: shot.endY,
          endZ: shot.endZ,
          nx: shot.nx,
          ny: shot.ny,
          nz: shot.nz,
          hitSurface: shot.hitSurface,
          hitUnitId: shot.hitUnitId,
          headshot: shot.headshot,
        };

        const shooter = unitsRef.current.find((u) => u.id === shot.shooterId);
        if (shooter) {
          shooter.lastFiredAt = now;
          if (shot.hitSurface) {
            shooter.paintScore += 1;
          }
        }

        if (modeRef.current === "room" && channelRef.current) {
          channelRef.current.send({
            type: "broadcast",
            event: "shot",
            payload: shotEvent,
          });
        }

        if (shot.hitUnitId && shot.damage > 0) {
          if (isActingAuthority(now)) {
            const victim = unitsRef.current.find((u) => u.id === shot.hitUnitId);
            if (shooter && victim) {
              applyAuthoritativeDamage.current(
                shooter,
                victim,
                shot.damage,
                shot.weapon,
                Boolean(shot.headshot),
                now
              );
            }
          } else if (modeRef.current === "room" && channelRef.current) {
            const claim: WireHitClaim = {
              shooterId: shot.shooterId,
              targetId: shot.hitUnitId,
              team: shot.team,
              weapon: shot.weapon,
              damage: shot.damage,
              headshot: Boolean(shot.headshot),
              ox: shot.ox,
              oy: shot.oy,
              oz: shot.oz,
            };
            channelRef.current.send({
              type: "broadcast",
              event: "hit",
              payload: claim,
            });
          }
        }
      },

      submitBomb(bomb) {
        const now = Date.now();
        const id = uid("bomb");
        const throwEv: SplatRemoteBombEvent = {
          id,
          throwerId: bomb.throwerId,
          team: bomb.team,
          ox: bomb.ox,
          oy: bomb.oy,
          oz: bomb.oz,
          vx: bomb.vx,
          vy: bomb.vy,
          vz: bomb.vz,
          detonateX: bomb.ox,
          detonateY: bomb.oy,
          detonateZ: bomb.oz,
        };
        if (isActingAuthority(now)) {
          activeBombsRef.current.push({
            id,
            throwerId: bomb.throwerId,
            team: bomb.team,
            ox: bomb.ox,
            oy: bomb.oy,
            oz: bomb.oz,
            initVx: bomb.vx,
            initVy: bomb.vy,
            initVz: bomb.vz,
            x: bomb.ox,
            y: bomb.oy,
            z: bomb.oz,
            vx: bomb.vx,
            vy: bomb.vy,
            vz: bomb.vz,
            fuseRemainingMs: PAINT_BOMB_CONFIG.fuseMs,
          });
          if (modeRef.current === "room" && channelRef.current) {
            channelRef.current.send({
              type: "broadcast",
              event: "bomb_throw",
              payload: throwEv,
            });
          }
        } else if (modeRef.current === "room" && channelRef.current) {
          channelRef.current.send({
            type: "broadcast",
            event: "bomb",
            payload: { id, ...bomb },
          });
        }
      },

      drainShotEvents() {
        if (shotEventsRef.current.length === 0) return [];
        const out = shotEventsRef.current;
        shotEventsRef.current = [];
        return out;
      },

      drainBombEvents() {
        if (bombEventsRef.current.length === 0) return [];
        const out = bombEventsRef.current;
        bombEventsRef.current = [];
        return out;
      },

      drainLocalDamageEvents() {
        if (localDamageEventsRef.current.length === 0) return [];
        const out = localDamageEventsRef.current;
        localDamageEventsRef.current = [];
        return out;
      },

      drainHitConfirmEvents() {
        if (hitConfirmEventsRef.current.length === 0) return [];
        const out = hitConfirmEventsRef.current;
        hitConfirmEventsRef.current = [];
        return out;
      },

      drainKillFeedEvents() {
        if (killFeedEventsRef.current.length === 0) return [];
        const out = killFeedEventsRef.current;
        killFeedEventsRef.current = [];
        return out;
      },

      tickSimulation(dt: number, nowMs: number, paintCoverage: { cyan: number; coral: number }) {
        const safeDt = Math.max(0, Math.min(0.05, dt));
        // Normalize timestamp to epoch ms even if caller passed performance.now()
        const epochNow = nowMs > 1e12 ? nowMs : Date.now();
        paintCoverageRef.current = paintCoverage;

        if (!isActingAuthority(epochNow)) return;
        if (matchStatusRef.current === "ended") return;

        // 1. Pre-match 3-2-1 countdown (still broadcast world + mapId in Room Mode so guests sync immediately)
        if (matchStatusRef.current === "countdown") {
          const remMs = countdownEndsAtRef.current - epochNow;
          if (remMs <= 0) {
            matchStatusRef.current = "playing";
            countdownSecRef.current = 0;
            matchStartedAtRef.current = epochNow;
          } else {
            countdownSecRef.current = Math.max(1, Math.ceil(remMs / 1000));
            if (
              modeRef.current === "room" &&
              channelRef.current &&
              epochNow - lastWorldSentAtRef.current >= WORLD_BROADCAST_INTERVAL_MS
            ) {
              lastWorldSentAtRef.current = epochNow;
              worldSeqRef.current += 1;
              const pkt: WireWorldPacket = {
                arbiterId: localIdRef.current,
                seq: worldSeqRef.current,
                mapId: activeMapIdRef.current,
                matchStatus: "countdown",
                countdownSec: countdownSecRef.current,
                timeRemainingSec: Math.round(timeRemainingSecRef.current * 10) / 10,
                targetScore: settingsRef.current.targetScore,
                cyanScore: cyanScoreRef.current,
                coralScore: coralScoreRef.current,
                beaconOwner: beaconOwnerRef.current,
                beaconProgress: Math.round(beaconProgressRef.current * 10) / 10,
                beaconContested: beaconContestedRef.current,
                paintCoverage: paintCoverageRef.current,
                units: unitsRef.current.map((u) => ({ ...u })),
                pickups: pickupsRef.current.map((p) => ({
                  id: p.id,
                  available: p.available,
                  respawnAt: p.respawnAt,
                })),
              };
              channelRef.current.send({
                type: "broadcast",
                event: "world",
                payload: pkt,
              });
            }
            return;
          }
        }

        // 2. Match timer countdown
        timeRemainingSecRef.current = Math.max(0, timeRemainingSecRef.current - safeDt);

        const units = unitsRef.current;
        const settings = settingsRef.current;
        const activeMapId = activeMapIdRef.current;
        const activeMap = getSplatMap(activeMapId);

        // 3. Respawn eliminated units (humans + bots) with 2.0s Fresnel spawn shield + decay hitTint
        for (const u of units) {
          if (!u.isBot && u.hitTint > 0) {
            u.hitTint = Math.max(0, u.hitTint - safeDt * 1.4);
          }
          if (!u.alive && u.respawnAt > 0 && epochNow >= u.respawnAt) {
            const sp = pickBestSpawn(u.team, units, activeMap);
            u.x = sp.x;
            u.y = sp.y;
            u.z = sp.z;
            u.vx = 0;
            u.vy = 0;
            u.vz = 0;
            u.yaw = sp.yaw;
            u.pitch = 0;
            u.stance = "stand";
            u.hp = u.maxHp;
            u.ammo = WEAPONS[u.weapon].mag;
            u.reloadingUntil = 0;
            u.alive = true;
            u.respawnAt = 0;
            u.spawnShieldUntil = epochNow + SPAWN_SHIELD_MS;
            u.hitTint = 0;
          }
        }

        // 4. Step Active Paint Bombs along gravity arc + AoE splash detonation
        for (let i = activeBombsRef.current.length - 1; i >= 0; i--) {
          const b = activeBombsRef.current[i];
          b.fuseRemainingMs -= safeDt * 1000;
          b.vy -= PAINT_BOMB_CONFIG.gravity * safeDt;
          const nextX = b.x + b.vx * safeDt;
          const nextY = b.y + b.vy * safeDt;
          const nextZ = b.z + b.vz * safeDt;

          const stepDx = nextX - b.x;
          const stepDy = nextY - b.y;
          const stepDz = nextZ - b.z;
          const stepDist = Math.hypot(stepDx, stepDy, stepDz);

          const hit =
            stepDist > 1e-4
              ? raycastArena(b.x, b.y, b.z, stepDx, stepDy, stepDz, stepDist, activeMap)
              : null;

          if (hit || nextY <= 0.12 || b.fuseRemainingMs <= 0) {
            const detX = hit ? hit.x : nextX;
            const detY = hit ? Math.max(0.08, hit.y) : Math.max(0.08, nextY);
            const detZ = hit ? hit.z : nextZ;

            const thrower = units.find((u) => u.id === b.throwerId);
            if (thrower) {
              thrower.paintScore += 8;
              for (const u of units) {
                if (!u.alive) continue;
                if (u.team === b.team && !settings.friendlyFire) continue;
                const d = Math.hypot(u.x - detX, u.y + 0.85 - detY, u.z - detZ);
                if (d <= PAINT_BOMB_CONFIG.radius) {
                  const t = Math.max(0, Math.min(1, d / PAINT_BOMB_CONFIG.radius));
                  const splashDmg = Math.round(
                    PAINT_BOMB_CONFIG.maxDamage +
                      (PAINT_BOMB_CONFIG.minDamage - PAINT_BOMB_CONFIG.maxDamage) * t
                  );
                  applyAuthoritativeDamage.current(
                    thrower,
                    u,
                    splashDmg,
                    "PAINT_BOMB",
                    false,
                    epochNow
                  );
                }
              }
            }

            activeBombsRef.current.splice(i, 1);
          } else {
            b.x = nextX;
            b.y = nextY;
            b.z = nextZ;
          }
        }

        // 5. Tick Smart Bots & resolve EVERY BotShotIntent with REAL damage!
        const botResult = tickBots(
          units,
          safeDt,
          epochNow,
          beaconOwnerRef.current,
          settings,
          activeMap
        );

        for (const botShot of botResult.shots) {
          const shooter = units.find((u) => u.id === botShot.shooterId);
          if (!shooter || !shooter.alive) continue;
          const spec = WEAPONS[botShot.weapon];
          const pelletCount = Math.max(1, spec.pellets);

          for (let pIdx = 0; pIdx < pelletCount; pIdx++) {
            const dir =
              pelletCount > 1
                ? spreadDirection(botShot.dx, botShot.dy, botShot.dz, spec.spread)
                : { dx: botShot.dx, dy: botShot.dy, dz: botShot.dz };

            const wallHit = raycastArena(
              botShot.ox,
              botShot.oy,
              botShot.oz,
              dir.dx,
              dir.dy,
              dir.dz,
              spec.range,
              activeMap
            );
            const maxUnitDist = wallHit ? wallHit.dist : spec.range;
            const unitHit = raycastUnits(
              botShot.ox,
              botShot.oy,
              botShot.oz,
              dir.dx,
              dir.dy,
              dir.dz,
              maxUnitDist,
              units,
              shooter.id,
              settings.friendlyFire ? undefined : shooter.team
            );

            let shotEv: SplatRemoteShotEvent;
            if (unitHit) {
              const dmg = Math.round(
                spec.damage * (unitHit.isHeadshot ? spec.headshotMult : 1)
              );
              applyAuthoritativeDamage.current(
                shooter,
                unitHit.unit,
                dmg,
                botShot.weapon,
                unitHit.isHeadshot,
                epochNow
              );
              shotEv = {
                id: uid("bs"),
                shooterId: shooter.id,
                team: shooter.team,
                weapon: botShot.weapon,
                ox: botShot.ox,
                oy: botShot.oy,
                oz: botShot.oz,
                dx: dir.dx,
                dy: dir.dy,
                dz: dir.dz,
                endX: unitHit.x,
                endY: unitHit.y,
                endZ: unitHit.z,
                nx: unitHit.nx,
                ny: unitHit.ny,
                nz: unitHit.nz,
                hitSurface: false,
                hitUnitId: unitHit.unit.id,
                headshot: unitHit.isHeadshot,
              };
            } else if (wallHit) {
              shooter.paintScore += 1;
              shotEv = {
                id: uid("bs"),
                shooterId: shooter.id,
                team: shooter.team,
                weapon: botShot.weapon,
                ox: botShot.ox,
                oy: botShot.oy,
                oz: botShot.oz,
                dx: dir.dx,
                dy: dir.dy,
                dz: dir.dz,
                endX: wallHit.x,
                endY: wallHit.y,
                endZ: wallHit.z,
                nx: wallHit.nx,
                ny: wallHit.ny,
                nz: wallHit.nz,
                hitSurface: true,
              };
            } else {
              shotEv = {
                id: uid("bs"),
                shooterId: shooter.id,
                team: shooter.team,
                weapon: botShot.weapon,
                ox: botShot.ox,
                oy: botShot.oy,
                oz: botShot.oz,
                dx: dir.dx,
                dy: dir.dy,
                dz: dir.dz,
                endX: botShot.ox + dir.dx * spec.range,
                endY: botShot.oy + dir.dy * spec.range,
                endZ: botShot.oz + dir.dz * spec.range,
                nx: 0,
                ny: 1,
                nz: 0,
                hitSurface: false,
              };
            }

            // For SPLATTER multi-pellet, queue visuals for every 2nd pellet to keep FX crisp & lean
            if (pelletCount === 1 || pIdx % 2 === 0 || unitHit) {
              shotEventsRef.current.push(shotEv);
              if (modeRef.current === "room" && channelRef.current) {
                channelRef.current.send({
                  type: "broadcast",
                  event: "shot",
                  payload: shotEv,
                });
              }
            }
          }
        }

        for (const botBomb of botResult.bombs) {
          const bId = uid("bb");
          activeBombsRef.current.push({
            id: bId,
            throwerId: botBomb.throwerId,
            team: botBomb.team,
            ox: botBomb.ox,
            oy: botBomb.oy,
            oz: botBomb.oz,
            initVx: botBomb.vx,
            initVy: botBomb.vy,
            initVz: botBomb.vz,
            x: botBomb.ox,
            y: botBomb.oy,
            z: botBomb.oz,
            vx: botBomb.vx,
            vy: botBomb.vy,
            vz: botBomb.vz,
            fuseRemainingMs: PAINT_BOMB_CONFIG.fuseMs,
          });
          const throwEv: SplatRemoteBombEvent = {
            id: bId,
            throwerId: botBomb.throwerId,
            team: botBomb.team,
            ox: botBomb.ox,
            oy: botBomb.oy,
            oz: botBomb.oz,
            vx: botBomb.vx,
            vy: botBomb.vy,
            vz: botBomb.vz,
            detonateX: botBomb.ox,
            detonateY: botBomb.oy,
            detonateZ: botBomb.oz,
          };
          bombEventsRef.current.push(throwEv);
          if (modeRef.current === "room" && channelRef.current) {
            channelRef.current.send({
              type: "broadcast",
              event: "bomb_throw",
              payload: throwEv,
            });
          }
        }

        // 6. Central Beacon Control (activeMap.beacon, -100..+100 progress, +1 pt / tickIntervalMs)
        const beacon = activeMap.beacon;
        let cyanInBeacon = 0;
        let coralInBeacon = 0;
        for (const u of units) {
          if (!u.alive) continue;
          const dXZ = Math.hypot(u.x - beacon.x, u.z - beacon.z);
          if (dXZ <= beacon.radius && Math.abs(u.y - beacon.y) < 2.2) {
            if (u.team === "cyan") cyanInBeacon++;
            else coralInBeacon++;
          }
        }

        if (cyanInBeacon > 0 && coralInBeacon > 0) {
          beaconContestedRef.current = true;
        } else {
          beaconContestedRef.current = false;
          if (cyanInBeacon > 0) {
            const mult = 1 + Math.min(2, cyanInBeacon - 1) * 0.25;
            beaconProgressRef.current = Math.min(
              100,
              beaconProgressRef.current + beacon.captureRatePerSec * mult * safeDt
            );
            if (beaconProgressRef.current >= 100) {
              beaconOwnerRef.current = "cyan";
            } else if (beaconOwnerRef.current === "coral" && beaconProgressRef.current >= 0) {
              beaconOwnerRef.current = "neutral";
            }
          } else if (coralInBeacon > 0) {
            const mult = 1 + Math.min(2, coralInBeacon - 1) * 0.25;
            beaconProgressRef.current = Math.max(
              -100,
              beaconProgressRef.current - beacon.captureRatePerSec * mult * safeDt
            );
            if (beaconProgressRef.current <= -100) {
              beaconOwnerRef.current = "coral";
            } else if (beaconOwnerRef.current === "cyan" && beaconProgressRef.current <= 0) {
              beaconOwnerRef.current = "neutral";
            }
          }
        }

        if (
          !beaconContestedRef.current &&
          (beaconOwnerRef.current === "cyan" || beaconOwnerRef.current === "coral")
        ) {
          beaconTickAccMsRef.current += safeDt * 1000;
          if (beaconTickAccMsRef.current >= beacon.tickIntervalMs) {
            beaconTickAccMsRef.current -= beacon.tickIntervalMs;
            if (beaconOwnerRef.current === "cyan") {
              cyanScoreRef.current += BEACON_TICK_POINTS;
            } else {
              coralScoreRef.current += BEACON_TICK_POINTS;
            }
          }
        }

        // 7. Tick Pickup Pads (Health Pack +45 HP, Rapid Overcharge, Paint Bomb Refill)
        for (const pad of pickupsRef.current) {
          if (!pad.available) {
            if (epochNow >= pad.respawnAt) {
              pad.available = true;
              pad.respawnAt = 0;
            }
            continue;
          }
          for (const u of units) {
            if (!u.alive) continue;
            if (pad.kind === "HEALTH" && u.hp >= u.maxHp) continue;
            const dXZ = Math.hypot(u.x - pad.x, u.z - pad.z);
            if (dXZ < 1.55 && Math.abs(u.y - pad.y) < 1.4) {
              pad.available = false;
              pad.respawnAt = epochNow + pad.respawnMs;
              if (pad.kind === "HEALTH") {
                u.hp = Math.min(u.maxHp, u.hp + 45);
              } else if (pad.kind === "SPEED_BOOST") {
                u.speedBoostUntil = epochNow + 8000;
                u.ammo = WEAPONS[u.weapon].mag;
                u.reloadingUntil = 0;
                u.bombReadyAt = Math.max(epochNow, u.bombReadyAt - 3500);
              } else if (pad.kind === "PAINT_REFILL") {
                u.ammo = WEAPONS[u.weapon].mag;
                u.reloadingUntil = 0;
                u.bombReadyAt = epochNow;
              }
              break;
            }
          }
        }

        // 8. Check Win Condition (targetScore reached OR match timer expired)
        const reachedTarget =
          cyanScoreRef.current >= settings.targetScore ||
          coralScoreRef.current >= settings.targetScore;
        const timedOut = timeRemainingSecRef.current <= 0;

        if (reachedTarget || timedOut) {
          matchStatusRef.current = "ended";
          if (modeRef.current === "room" && !endMatchSentRef.current) {
            endMatchSentRef.current = true;
            const unitsRecord: Record<string, SplatUnit> = {};
            for (const u of units) unitsRecord[u.id] = { ...u };
            const winnerTeam: SplatTeam | "draw" =
              cyanScoreRef.current > coralScoreRef.current
                ? "cyan"
                : coralScoreRef.current > cyanScoreRef.current
                ? "coral"
                : "draw";
            onRoomActionRef.current?.({
              type: "END_MATCH",
              units: unitsRecord,
              teamScores: { cyan: cyanScoreRef.current, coral: coralScoreRef.current },
              paintCoverage: { ...paintCoverageRef.current },
              winnerTeam,
            });
          }
        }

        // 9. Room Mode: Broadcast ~10Hz compact world snapshot & 10s silent SYNC_CHECKPOINT
        if (modeRef.current === "room") {
          if (
            channelRef.current &&
            epochNow - lastWorldSentAtRef.current >= WORLD_BROADCAST_INTERVAL_MS
          ) {
            lastWorldSentAtRef.current = epochNow;
            worldSeqRef.current += 1;
            const pkt: WireWorldPacket = {
              arbiterId: localIdRef.current,
              seq: worldSeqRef.current,
              mapId: activeMapIdRef.current,
              matchStatus: matchStatusRef.current,
              countdownSec: countdownSecRef.current,
              timeRemainingSec: Math.round(timeRemainingSecRef.current * 10) / 10,
              targetScore: settings.targetScore,
              cyanScore: cyanScoreRef.current,
              coralScore: coralScoreRef.current,
              beaconOwner: beaconOwnerRef.current,
              beaconProgress: Math.round(beaconProgressRef.current * 10) / 10,
              beaconContested: beaconContestedRef.current,
              paintCoverage: paintCoverageRef.current,
              units: units.map((u) => ({ ...u })),
              pickups: pickupsRef.current.map((p) => ({
                id: p.id,
                available: p.available,
                respawnAt: p.respawnAt,
              })),
            };
            channelRef.current.send({
              type: "broadcast",
              event: "world",
              payload: pkt,
            });
          }

          if (
            matchStatusRef.current === "playing" &&
            epochNow - lastCheckpointAtRef.current >= CHECKPOINT_INTERVAL_MS
          ) {
            lastCheckpointAtRef.current = epochNow;
            const unitsRecord: Record<string, SplatUnit> = {};
            for (const u of units) unitsRecord[u.id] = { ...u };
            onRoomActionRef.current?.({
              type: "SYNC_CHECKPOINT",
              units: unitsRecord,
              teamScores: { cyan: cyanScoreRef.current, coral: coralScoreRef.current },
              paintCoverage: { ...paintCoverageRef.current },
              beaconOwner: beaconOwnerRef.current,
              beaconProgress: Math.round(beaconProgressRef.current),
              pickups: pickupsRef.current.map((p) => ({ ...p })),
              killFeed: recentKillFeedHistoryRef.current,
              elapsedSec: Math.max(
                0,
                Math.floor((epochNow - matchStartedAtRef.current) / 1000)
              ),
            });
          }
        }
      },

      switchMap(nextMapId: SplatMapId) {
        if (!isValidSplatMapId(nextMapId)) return;
        const now = Date.now();
        resetMatchLocal.current(now, nextMapId);
        if (modeRef.current === "room") {
          channelRef.current?.send({
            type: "broadcast",
            event: "map_change",
            payload: { mapId: nextMapId, at: now },
          });
          onRoomActionRef.current?.({
            type: "UPDATE_SETTINGS",
            settings: { mapId: nextMapId },
          });
          onRoomActionRef.current?.({
            type: "REMATCH",
            mapId: nextMapId,
          });
        }
      },

      requestRematch() {
        const now = Date.now();
        const mapId = activeMapIdRef.current;
        resetMatchLocal.current(now, mapId);
        if (modeRef.current === "room") {
          channelRef.current?.send({
            type: "broadcast",
            event: "rematch",
            payload: { at: now, mapId },
          });
          onRoomActionRef.current?.({ type: "REMATCH", mapId });
        }
      },
    };

    return obj;
  }, []);

  return bridge;
}
