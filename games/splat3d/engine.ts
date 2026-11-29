import {
  GameContext,
  GameDefinition,
  GameEndResult,
  TransitionResult,
  ValidationResult,
} from "@/games/registry";
import { Player, PrivatePlayerGameView, PublicGameView } from "@/lib/types";
import { createInitialPickups, isValidSplatMapId, pickBestSpawn } from "./arena";
import { createSoloBots, resetBotBrains } from "./bots";
import {
  DEFAULT_SPLAT_MAP_ID,
  SplatAction,
  SplatGameState,
  SplatKillFeedItem,
  SplatMapId,
  SplatSettings,
  SplatTeam,
  SplatUnit,
  WEAPONS,
} from "./types";

export const DEFAULT_SPLAT_SETTINGS: SplatSettings = {
  targetScore: 60,
  matchDurationSec: 180,
  botCount: 5,
  friendlyFire: false,
  mode: "BEACON_BLITZ",
  mapId: DEFAULT_SPLAT_MAP_ID,
};

function resolveSettingsMapId(settings?: Partial<SplatSettings>): SplatMapId {
  return isValidSplatMapId(settings?.mapId) ? settings.mapId : DEFAULT_SPLAT_MAP_ID;
}

function clampSettings(
  base: SplatSettings,
  patch: Partial<SplatSettings>
): SplatSettings {
  return {
    targetScore:
      typeof patch.targetScore === "number"
        ? Math.max(15, Math.min(200, Math.round(patch.targetScore)))
        : base.targetScore,
    matchDurationSec:
      typeof patch.matchDurationSec === "number"
        ? Math.max(60, Math.min(600, Math.round(patch.matchDurationSec)))
        : base.matchDurationSec,
    botCount:
      typeof patch.botCount === "number"
        ? Math.max(0, Math.min(7, Math.round(patch.botCount)))
        : base.botCount,
    friendlyFire:
      typeof patch.friendlyFire === "boolean"
        ? patch.friendlyFire
        : base.friendlyFire,
    mode:
      patch.mode === "TEAM_SPLAT" || patch.mode === "BEACON_BLITZ"
        ? patch.mode
        : base.mode,
    mapId: isValidSplatMapId(patch.mapId)
      ? patch.mapId
      : resolveSettingsMapId(base),
  };
}

function chooseBalancedTeam(
  existingUnits: Iterable<SplatUnit>,
  preferredTeam?: SplatTeam
): SplatTeam {
  if (preferredTeam) return preferredTeam;
  let cyanHumans = 0;
  let coralHumans = 0;
  for (const u of existingUnits) {
    if (u.isBot) continue;
    if (u.team === "cyan") cyanHumans++;
    else coralHumans++;
  }
  return cyanHumans <= coralHumans ? "cyan" : "coral";
}

export function buildHumanSplatUnit(
  player: Player,
  existingUnits: Iterable<SplatUnit> = [],
  nowMs = Date.now(),
  preferredTeam?: SplatTeam,
  mapId: SplatMapId = DEFAULT_SPLAT_MAP_ID
): SplatUnit {
  const unitList = Array.from(existingUnits);
  const team = chooseBalancedTeam(unitList, preferredTeam);
  const sp = pickBestSpawn(team, unitList, mapId);

  return {
    id: player.id,
    name: player.nickname,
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
    spawnShieldUntil: nowMs + 1800,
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
    lastFiredAt: 0,
    lastDamagedAt: 0,
    lastAttackerId: null,
  };
}

function buildInitialUnits(
  players: Player[],
  settings: SplatSettings,
  nowMs: number
): Record<string, SplatUnit> {
  const mapId = resolveSettingsMapId(settings);
  const units: Record<string, SplatUnit> = {};
  const activeHumans = players.filter((p) => p.status !== "LEFT").slice(0, 8);

  for (const p of activeHumans) {
    const unit = buildHumanSplatUnit(p, Object.values(units), nowMs, undefined, mapId);
    units[unit.id] = unit;
  }

  // Solo (1 human) spawns balanced 3v3 bots (default botCount = 5: 2 friendly + 3 enemy).
  // When more humans start together, auto-prune bots so total units stay balanced up to (1 + botCount).
  const humanCount = activeHumans.length;
  const targetTotal =
    settings.botCount > 0 ? Math.min(8, Math.max(humanCount, 1 + settings.botCount)) : humanCount;
  const botsNeeded = Math.max(0, targetTotal - humanCount);

  if (botsNeeded > 0) {
    if (humanCount === 1) {
      const humanTeam = Object.values(units)[0]?.team ?? "cyan";
      for (const bot of createSoloBots(humanTeam, botsNeeded, nowMs, mapId)) {
        units[bot.id] = bot;
      }
    } else {
      // Balance bot teams around existing humans
      let cyanCount = Object.values(units).filter((u) => u.team === "cyan").length;
      let coralCount = Object.values(units).filter((u) => u.team === "coral").length;
      const pool = createSoloBots("cyan", botsNeeded, nowMs, mapId);
      for (const bot of pool) {
        const assignTeam: SplatTeam = cyanCount <= coralCount ? "cyan" : "coral";
        bot.team = assignTeam;
        const sp = pickBestSpawn(assignTeam, Object.values(units), mapId);
        bot.x = sp.x;
        bot.y = sp.y;
        bot.z = sp.z;
        bot.yaw = sp.yaw;
        units[bot.id] = bot;
        if (assignTeam === "cyan") cyanCount++;
        else coralCount++;
      }
    }
  }

  return units;
}

/**
 * Hot-joins a late-arriving human player directly into an active Splat 3D match,
 * assigning them to the team with fewer humans and auto-pruning bots cleanly.
 */
export function hotJoinSplatPlayer(
  state: SplatGameState,
  player: Player,
  nowMs = Date.now()
): SplatGameState {
  if (state.units[player.id]) return state;

  const mapId = isValidSplatMapId(state.mapId)
    ? state.mapId
    : resolveSettingsMapId(state.settings);
  const nextUnits: Record<string, SplatUnit> = { ...state.units };
  const humanUnit = buildHumanSplatUnit(
    player,
    Object.values(nextUnits),
    nowMs,
    undefined,
    mapId
  );
  nextUnits[humanUnit.id] = humanUnit;

  // Auto-prune a bot (preferring a bot on the joining human's team) so teams stay balanced
  const allList = Object.values(nextUnits);
  const humanCount = allList.filter((u) => !u.isBot).length;
  const targetTotal =
    state.settings.botCount > 0
      ? Math.min(8, Math.max(humanCount, 1 + state.settings.botCount))
      : humanCount;

  while (Object.keys(nextUnits).length > targetTotal) {
    const bots = Object.values(nextUnits).filter((u) => u.isBot);
    if (bots.length === 0) break;
    const sameTeamBot = bots.find((b) => b.team === humanUnit.team);
    const victim = sameTeamBot ?? bots[bots.length - 1];
    delete nextUnits[victim.id];
  }

  return {
    ...state,
    units: nextUnits,
    leaderId: computeLeaderId(nextUnits),
  };
}

function computeLeaderId(units: Record<string, SplatUnit>): string | null {
  let leader: SplatUnit | null = null;
  for (const u of Object.values(units)) {
    if (
      !leader ||
      u.score > leader.score ||
      (u.score === leader.score && u.tags > leader.tags) ||
      (u.score === leader.score && u.tags === leader.tags && u.paintScore > leader.paintScore)
    ) {
      leader = u;
    }
  }
  return leader ? leader.id : null;
}

function resolveWinner(
  teamScores: { cyan: number; coral: number },
  units: Record<string, SplatUnit>,
  explicitTeam?: SplatTeam | "draw" | null,
  explicitSummaryAr?: string
): {
  winnerTeam: SplatTeam | "draw";
  winnerId: string | null;
  winnerSummaryAr: string;
} {
  const winnerTeam: SplatTeam | "draw" =
    explicitTeam ??
    (teamScores.cyan > teamScores.coral
      ? "cyan"
      : teamScores.coral > teamScores.cyan
      ? "coral"
      : "draw");

  const candidates = Object.values(units)
    .filter((u) => winnerTeam === "draw" || u.team === winnerTeam)
    .sort((a, b) => b.score - a.score || b.tags - a.tags || b.paintScore - a.paintScore);

  const winnerId = candidates[0]?.id ?? computeLeaderId(units);
  const winnerSummaryAr =
    explicitSummaryAr ??
    (winnerTeam === "cyan"
      ? `فاز الفريق السماوي! (${teamScores.cyan} - ${teamScores.coral}) 🎨⚡`
      : winnerTeam === "coral"
      ? `فاز الفريق المرجاني! (${teamScores.coral} - ${teamScores.cyan}) 🎨🔥`
      : `تعادل ناري فـ المدينة! (${teamScores.cyan} - ${teamScores.coral}) 🎨✨`);

  return { winnerTeam, winnerId, winnerSummaryAr };
}

function createMatchState(
  players: Player[],
  rawSettings: Partial<SplatSettings>,
  round = 1,
  phase: SplatGameState["phase"] = "PLAYING"
): SplatGameState {
  resetBotBrains();
  const settings = clampSettings(DEFAULT_SPLAT_SETTINGS, rawSettings);
  const mapId = resolveSettingsMapId(settings);
  const now = Date.now();
  const units = buildInitialUnits(players, settings, now);

  return {
    phase,
    mode: settings.mode,
    mapId,
    round,
    startedAt: now,
    endsAt: now + settings.matchDurationSec * 1000,
    elapsedSec: 0,
    teamScores: {
      cyan: 0,
      coral: 0,
    },
    paintCoverage: {
      cyan: 0,
      coral: 0,
    },
    beaconOwner: "neutral",
    beaconProgress: 0,
    units,
    pickups: createInitialPickups(mapId),
    killFeed: [],
    leaderId: computeLeaderId(units),
    winnerId: null,
    winnerTeam: null,
    winnerSummaryAr: null,
    settings,
  };
}

export const Splat3DEngine: GameDefinition<SplatGameState, SplatAction, SplatSettings> = {
  id: "carbon3d",
  slug: "carbon-3d",
  version: 4,
  displayNameKey: "سبلات 3D: صباغة المدينة 🎨🔥",
  shortDescriptionKey:
    "معركة صباغة ثلاثية الأبعاد فـ المدينة المغربية وقت الغروب! منظور الكتف (TPS) والمنظور الأول (FPS)، 3 أسلحة صباغة، قنابل ألوان، وبوتات ذكية!",
  minPlayers: 1,
  maxPlayers: 8,
  capabilities: ["MULTI_PHONE", "REALTIME", "SCORES", "TIMERS", "TEAM_MODE"],
  defaultSettings: DEFAULT_SPLAT_SETTINGS,

  validateSetup(players: Player[], _settings: SplatSettings): ValidationResult {
    const active = players.filter((p) => p.status !== "LEFT");
    if (active.length < 1) {
      return {
        isValid: false,
        errors: ["خاص على الأقل لاعب واحد باش تبدا معركة الصباغة!"],
      };
    }
    if (active.length > 8) {
      return {
        isValid: false,
        errors: ["سبلات 3D مصممة لـ 1 حتى 8 لاعبين كحد أقصى باش تبقى سريعة 60FPS!"],
      };
    }
    return { isValid: true };
  },

  createInitialState(players: Player[], settings: SplatSettings): SplatGameState {
    return createMatchState(players, settings, 1, "PLAYING");
  },

  start(ctx: GameContext<SplatGameState, SplatSettings>): TransitionResult<SplatGameState> {
    const mergedSettings = clampSettings(DEFAULT_SPLAT_SETTINGS, {
      ...(ctx.state?.settings || {}),
      ...(ctx.settings || {}),
    });
    const fresh = createMatchState(ctx.players, mergedSettings, 1, "PLAYING");
    return {
      success: true,
      newState: fresh,
      newPhase: "PLAYING",
      newRound: 1,
    };
  },

  handleAction(
    ctx: GameContext<SplatGameState, SplatSettings>,
    actorPlayerId: string,
    action: SplatAction
  ): TransitionResult<SplatGameState> {
    const state = ctx.state;
    const actor = ctx.players.find((p) => p.id === actorPlayerId);

    switch (action.type) {
      case "UPDATE_SETTINGS": {
        if (!actor?.isHost && ctx.players.length > 1) {
          return {
            success: false,
            newState: state,
            newPhase: state.phase,
            error: "غير قائد الغرفة يقدر يبدل إعدادات المباراة",
          };
        }
        const nextSettings = clampSettings(state.settings, action.settings || {});

        // Only rebuild units / reset match when still in LOBBY!
        // Never hard-reset an active match when settings are tweaked mid-game.
        if (state.phase === "LOBBY") {
          const rebuilt = createMatchState(ctx.players, nextSettings, state.round, "LOBBY");
          return {
            success: true,
            newState: rebuilt,
            newPhase: "LOBBY",
          };
        }

        const nextEndsAt = state.startedAt + nextSettings.matchDurationSec * 1000;
        const updated: SplatGameState = {
          ...state,
          mode: nextSettings.mode,
          mapId: resolveSettingsMapId(nextSettings),
          endsAt: nextEndsAt,
          settings: nextSettings,
        };
        return {
          success: true,
          newState: updated,
          newPhase: updated.phase,
        };
      }

      case "SYNC_CHECKPOINT": {
        if (state.phase === "GAME_OVER") {
          return { success: true, newState: state, newPhase: state.phase };
        }

        const mergedUnits: Record<string, SplatUnit> = {
          ...(action.units || state.units),
        };

        // Preserve any late hot-joined humans so checkpoints never wipe them out
        for (const [id, unit] of Object.entries(state.units || {})) {
          if (!unit.isBot && !mergedUnits[id]) {
            mergedUnits[id] = unit;
          }
        }

        const nextScores = action.teamScores
          ? { cyan: action.teamScores.cyan, coral: action.teamScores.coral }
          : state.teamScores;
        const nextCoverage = action.paintCoverage
          ? { cyan: action.paintCoverage.cyan, coral: action.paintCoverage.coral }
          : state.paintCoverage;
        const elapsedSec =
          typeof action.elapsedSec === "number"
            ? Math.max(0, action.elapsedSec)
            : Math.max(0, Math.floor((Date.now() - state.startedAt) / 1000));

        const nextState: SplatGameState = {
          ...state,
          units: mergedUnits,
          teamScores: nextScores,
          paintCoverage: nextCoverage,
          beaconOwner: action.beaconOwner ?? state.beaconOwner,
          beaconProgress:
            typeof action.beaconProgress === "number"
              ? Math.max(-100, Math.min(100, action.beaconProgress))
              : state.beaconProgress,
          pickups: action.pickups ?? state.pickups,
          killFeed: action.killFeed ? action.killFeed.slice(0, 10) : state.killFeed,
          elapsedSec,
          leaderId:
            action.leaderId !== undefined ? action.leaderId : computeLeaderId(mergedUnits),
        };

        return {
          success: true,
          newState: nextState,
          newPhase: nextState.phase,
        };
      }

      case "RECORD_SCORE": {
        if (state.phase !== "PLAYING") {
          return { success: true, newState: state, newPhase: state.phase };
        }
        const points = Math.max(0, Math.round(action.points || 0));
        const paintPoints = Math.max(0, Math.round(action.paintPoints || 0));
        const nextScores = {
          ...state.teamScores,
          [action.team]: state.teamScores[action.team] + points,
        };

        const nextUnits: Record<string, SplatUnit> = { ...state.units };
        let nextKillFeed: SplatKillFeedItem[] = state.killFeed;

        const scorerId = action.playerId || actorPlayerId;
        const scorer = nextUnits[scorerId];
        if (scorer) {
          const nextStreak = action.isTag ? scorer.streak + 1 : scorer.streak;
          const updatedScorer: SplatUnit = {
            ...scorer,
            score: scorer.score + points,
            paintScore: scorer.paintScore + paintPoints,
            tags: action.isTag ? scorer.tags + 1 : scorer.tags,
            streak: nextStreak,
            bestStreak: Math.max(scorer.bestStreak, nextStreak),
          };
          nextUnits[scorerId] = updatedScorer;

          if (action.isTag && action.victimId && nextUnits[action.victimId]) {
            const victim = nextUnits[action.victimId];
            nextUnits[action.victimId] = {
              ...victim,
              deaths: victim.deaths + 1,
              streak: 0,
            };
            const feedItem: SplatKillFeedItem = {
              id: `kf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              killerId: updatedScorer.id,
              killerName: updatedScorer.name,
              killerTeam: updatedScorer.team,
              victimId: victim.id,
              victimName: victim.name,
              victimTeam: victim.team,
              weapon: action.weapon ?? updatedScorer.weapon,
              isHeadshot: Boolean(action.isHeadshot),
              streak: nextStreak,
              at: Date.now(),
            };
            nextKillFeed = [feedItem, ...state.killFeed].slice(0, 10);
          }
        }

        const reachedTarget = nextScores[action.team] >= state.settings.targetScore;
        if (reachedTarget) {
          const resolved = resolveWinner(nextScores, nextUnits, action.team);
          const finished: SplatGameState = {
            ...state,
            phase: "GAME_OVER",
            teamScores: nextScores,
            units: nextUnits,
            killFeed: nextKillFeed,
            leaderId: computeLeaderId(nextUnits),
            winnerTeam: resolved.winnerTeam,
            winnerId: resolved.winnerId,
            winnerSummaryAr: resolved.winnerSummaryAr,
          };
          return {
            success: true,
            newState: finished,
            newPhase: "GAME_OVER",
          };
        }

        const nextState: SplatGameState = {
          ...state,
          teamScores: nextScores,
          units: nextUnits,
          killFeed: nextKillFeed,
          leaderId: computeLeaderId(nextUnits),
        };
        return {
          success: true,
          newState: nextState,
          newPhase: nextState.phase,
        };
      }

      case "END_MATCH": {
        const finalUnits = action.units || state.units;
        const finalScores = action.teamScores || state.teamScores;
        const finalCoverage = action.paintCoverage || state.paintCoverage;
        const resolved = resolveWinner(
          finalScores,
          finalUnits,
          action.winnerTeam,
          action.winnerSummaryAr
        );

        const finishedState: SplatGameState = {
          ...state,
          phase: "GAME_OVER",
          units: finalUnits,
          teamScores: finalScores,
          paintCoverage: finalCoverage,
          leaderId: computeLeaderId(finalUnits),
          winnerId: action.winnerId !== undefined ? action.winnerId : resolved.winnerId,
          winnerTeam: resolved.winnerTeam,
          winnerSummaryAr: resolved.winnerSummaryAr,
        };
        return {
          success: true,
          newState: finishedState,
          newPhase: "GAME_OVER",
        };
      }

      case "REMATCH": {
        const nextSettings = clampSettings(state.settings, {
          ...(action.mode ? { mode: action.mode } : {}),
          ...(action.mapId ? { mapId: action.mapId } : {}),
        });
        const fresh = createMatchState(
          ctx.players,
          nextSettings,
          state.round + 1,
          "PLAYING"
        );
        return {
          success: true,
          newState: fresh,
          newPhase: "PLAYING",
          newRound: fresh.round,
        };
      }

      default:
        return {
          success: false,
          newState: state,
          newPhase: state.phase,
          error: "حركة غير معروفة",
        };
    }
  },

  getPublicView(ctx: GameContext<SplatGameState, SplatSettings>): PublicGameView {
    const s = ctx.state;
    return {
      gameId: "carbon3d",
      phase: s.phase,
      round: s.round,
      stateVersion: ctx.stateVersion,
      publicData: {
        phase: s.phase,
        mode: s.mode,
        mapId: s.mapId,
        round: s.round,
        startedAt: s.startedAt,
        endsAt: s.endsAt,
        elapsedSec: s.elapsedSec,
        teamScores: s.teamScores,
        paintCoverage: s.paintCoverage,
        beaconOwner: s.beaconOwner,
        beaconProgress: s.beaconProgress,
        units: s.units,
        pickups: s.pickups,
        killFeed: s.killFeed,
        leaderId: s.leaderId,
        winnerId: s.winnerId,
        winnerTeam: s.winnerTeam,
        winnerSummaryAr: s.winnerSummaryAr,
        settings: s.settings,
      },
    };
  },

  getPlayerView(
    ctx: GameContext<SplatGameState, SplatSettings>,
    playerId: string
  ): PrivatePlayerGameView {
    const me = ctx.state.units[playerId];
    const p = ctx.players.find((pl) => pl.id === playerId);
    return {
      playerId,
      isHost: Boolean(p?.isHost),
      myRole: me?.team ?? "cyan",
      myTeam: me?.team ?? "cyan",
      privateData: {
        myUnitId: playerId,
        alive: me ? me.alive : true,
        weapon: me?.weapon ?? "MARKER",
      },
      allowedActions: [
        "SYNC_CHECKPOINT",
        "RECORD_SCORE",
        "UPDATE_SETTINGS",
        "END_MATCH",
        "REMATCH",
      ],
    };
  },

  checkFinished(ctx: GameContext<SplatGameState, SplatSettings>): GameEndResult | null {
    const s = ctx.state;
    if (s.phase !== "GAME_OVER") return null;

    const sorted = Object.values(s.units).sort(
      (a, b) => b.score - a.score || b.tags - a.tags || b.paintScore - a.paintScore
    );

    return {
      isFinished: true,
      winner: {
        team: s.winnerTeam || undefined,
        players: s.winnerId ? [s.winnerId] : undefined,
        summary: s.winnerSummaryAr || "انتهت معركة سبلات 3D: صباغة المدينة!",
      },
      scoreboard: sorted.map((u) => ({
        id: u.id,
        label: u.name,
        score: u.score,
      })),
    };
  },
};
