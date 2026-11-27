import { Player } from "@/lib/types";
import {
  DEFAULT_SPLAT_SETTINGS,
  Splat3DEngine,
  buildHumanSplatUnit,
  hotJoinSplatPlayer,
} from "@/games/splat3d/engine";
import { ARENA_SPAWN_POINTS } from "./arenaLayout";
import {
  CarbonCombatant,
  CarbonSettings,
  CarbonTeam,
  STRIKER_PALETTE,
} from "./types";

/**
 * Unified Flagship 3D Arena Slot ("carbon3d") now powers
 * Splat 3D: Medina Paintball (سبلات 3D: صباغة المدينة 🎨🔥).
 */
export const Carbon3DEngine = Splat3DEngine;
export { DEFAULT_SPLAT_SETTINGS, Splat3DEngine, buildHumanSplatUnit, hotJoinSplatPlayer };

/**
 * Legacy helper exports retained so `lib/rooms/store.ts` and existing imports stay type-safe.
 */
export const DEFAULT_CARBON_SETTINGS: CarbonSettings = {
  mode: "FFA",
  botFill: false,
  botDifficulty: "HARD",
  targetKillsFFA: 25,
  targetScoreSquad: 250,
  matchDurationSec: 420,
};

export function buildHumanCombatant(
  p: Player,
  idx: number,
  settings: CarbonSettings
): CarbonCombatant {
  const team: CarbonTeam =
    settings.mode === "SURVIVAL"
      ? "CYAN"
      : settings.mode === "SQUAD"
      ? idx % 2 === 0
        ? "CYAN"
        : "CRIMSON"
      : "SOLO";

  const spawnPool =
    settings.mode === "FFA"
      ? ARENA_SPAWN_POINTS
      : ARENA_SPAWN_POINTS.filter((s) => s.team === team);
  const sp = spawnPool[idx % spawnPool.length];
  const accentHex =
    settings.mode === "SQUAD"
      ? team === "CYAN"
        ? 0x38bdf8
        : 0xf43f5e
      : STRIKER_PALETTE[idx % STRIKER_PALETTE.length];

  return {
    id: p.id,
    nickname: p.nickname,
    isBot: false,
    archetype: "STRIKER",
    team,
    accentHex,
    x: sp.x,
    y: sp.y,
    z: sp.z,
    yaw: sp.yaw,
    pitch: 0,
    hp: 100,
    maxHp: 100,
    shield: 50,
    maxShield: 50,
    isAlive: true,
    respawnAt: 0,
    weapon: "CARBINE",
    secondaryWeapon: "SHOTGUN",
    kills: 0,
    deaths: 0,
    assists: 0,
    gems: 0,
    score: 0,
    streak: 0,
    overdriveUntil: 0,
    lastDamagedAt: 0,
    lastFiredAt: 0,
  };
}
