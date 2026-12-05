import {
  GameContext,
  GameDefinition,
  GameEndResult,
  TransitionResult,
  ValidationResult,
} from "@/games/registry";
import {
  GameId,
  Player,
  PrivatePlayerGameView,
  PublicGameView,
} from "@/lib/types";
import { decideQasrBotAction } from "./ai";
import {
  buildWallLookup,
  findShortestPath,
  getLegalPawnMoves,
  hasReachedGoal,
  makeWallId,
  nextRng,
  shortestDistanceFast,
  validateWallPlacement,
} from "./rules";
import {
  BOARD_SIZE,
  GoalEdge,
  GridPos,
  QASR_BOT_NAMES,
  QASR_PLAYER_PALETTES,
  QasrAction,
  QasrBotDifficulty,
  QasrEventKind,
  QasrGameState,
  QasrPlayerState,
  QasrPrivateViewData,
  QasrPublicPlayer,
  QasrPublicViewData,
  QasrSettings,
  QasrWall,
} from "./types";

export const DEFAULT_QASR_SETTINGS: QasrSettings = {
  targetPlayers: 2,
  botFill: true,
  botDifficulty: "SMART",
};

interface SeatSpawn {
  pos: GridPos;
  goalEdge: GoalEdge;
}

const SPAWNS_2P: readonly SeatSpawn[] = [
  { pos: { row: BOARD_SIZE - 1, col: 4 }, goalEdge: "TOP" }, // South -> North
  { pos: { row: 0, col: 4 }, goalEdge: "BOTTOM" }, // North -> South
];

const SPAWNS_4P: readonly SeatSpawn[] = [
  { pos: { row: BOARD_SIZE - 1, col: 4 }, goalEdge: "TOP" }, // South -> North
  { pos: { row: 4, col: 0 }, goalEdge: "RIGHT" }, // West -> East
  { pos: { row: 0, col: 4 }, goalEdge: "BOTTOM" }, // North -> South
  { pos: { row: 4, col: BOARD_SIZE - 1 }, goalEdge: "LEFT" }, // East -> West
];

function cloneState(state: QasrGameState): QasrGameState {
  return JSON.parse(JSON.stringify(state)) as QasrGameState;
}

function getActivePlayerId(state: QasrGameState): string {
  return state.turnOrder[state.activePlayerIndex];
}

function normalizeSettings(raw?: Partial<QasrSettings>): QasrSettings {
  const targetPlayers: 2 | 4 = raw?.targetPlayers === 4 ? 4 : 2;
  const botFill =
    typeof raw?.botFill === "boolean"
      ? raw.botFill
      : DEFAULT_QASR_SETTINGS.botFill;
  const botDifficulty: QasrBotDifficulty =
    raw?.botDifficulty === "GRANDMASTER" ? "GRANDMASTER" : "SMART";
  const seed =
    typeof raw?.seed === "number" && Number.isFinite(raw.seed)
      ? raw.seed | 0
      : undefined;

  return {
    targetPlayers,
    botFill,
    botDifficulty,
    ...(seed !== undefined ? { seed } : {}),
  };
}

function pushEvent(
  state: QasrGameState,
  kind: QasrEventKind,
  textAr: string,
  meta?: {
    actorId?: string;
    from?: GridPos;
    to?: GridPos;
    isJump?: boolean;
    wall?: QasrWall;
  }
) {
  const seq = state.lastEvent.seq + 1;
  state.lastEvent = {
    seq,
    kind,
    textAr,
    ...meta,
  };
  state.eventLog.push({ seq, textAr });
  if (state.eventLog.length > 40) {
    state.eventLog = state.eventLog.slice(state.eventLog.length - 40);
  }
}

function createFreshState(
  players: Player[],
  rawSettings?: Partial<QasrSettings>
): QasrGameState {
  const settings = normalizeSettings(rawSettings);
  const seed =
    typeof settings.seed === "number"
      ? settings.seed | 0
      : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;

  const humans = players.filter((p) => p.status !== "LEFT").slice(0, 4);

  // Official Quoridor supports 2 players (10 walls each) OR 4 players (5 walls each)
  const useFourPlayers =
    humans.length >= 3 ||
    (settings.targetPlayers === 4 && (settings.botFill || humans.length >= 4));
  const totalSeats = useFourPlayers ? 4 : 2;
  const initialWalls = totalSeats === 4 ? 5 : 10;
  const spawns = totalSeats === 4 ? SPAWNS_4P : SPAWNS_2P;

  const playersMap: Record<string, QasrPlayerState> = {};
  const turnOrder: string[] = [];

  humans.slice(0, totalSeats).forEach((p, idx) => {
    const pal = QASR_PLAYER_PALETTES[idx % QASR_PLAYER_PALETTES.length];
    const spawn = spawns[idx];
    playersMap[p.id] = {
      id: p.id,
      name: p.nickname,
      isBot: false,
      colorIndex: pal.index,
      colorHex: pal.hex,
      accentHex: pal.accentHex,
      pos: { ...spawn.pos },
      startPos: { ...spawn.pos },
      goalEdge: spawn.goalEdge,
      wallsRemaining: initialWalls,
      movesMade: 0,
      wallsPlaced: 0,
    };
    turnOrder.push(p.id);
  });

  let botIdx = 0;
  while (turnOrder.length < totalSeats) {
    const seatIdx = turnOrder.length;
    const pal = QASR_PLAYER_PALETTES[seatIdx % QASR_PLAYER_PALETTES.length];
    const spawn = spawns[seatIdx];
    const botId = `bot_qasr_${botIdx + 1}`;
    const botName = QASR_BOT_NAMES[botIdx % QASR_BOT_NAMES.length];
    botIdx += 1;

    playersMap[botId] = {
      id: botId,
      name: botName,
      isBot: true,
      colorIndex: pal.index,
      colorHex: pal.hex,
      accentHex: pal.accentHex,
      pos: { ...spawn.pos },
      startPos: { ...spawn.pos },
      goalEdge: spawn.goalEdge,
      wallsRemaining: initialWalls,
      movesMade: 0,
      wallsPlaced: 0,
    };
    turnOrder.push(botId);
  }

  const firstPlayer = playersMap[turnOrder[0]];
  const startText = `🏰 بدأ سباق قصر المتاهة (${totalSeats} لاعبين)! دور ${firstPlayer?.name ?? "اللاعب"} للتحرك نحو البوابة الذهبية.`;

  return {
    settings: {
      ...settings,
      targetPlayers: totalSeats as 2 | 4,
    },
    rngState: (seed ^ 0x9e3779b9) | 0,
    players: playersMap,
    turnOrder,
    activePlayerIndex: 0,
    turnNumber: 1,
    phase: "PLAYING",
    walls: [],
    winnerId: null,
    lastEvent: {
      seq: 1,
      kind: "GAME_START",
      actorId: turnOrder[0],
      textAr: startText,
    },
    eventLog: [{ seq: 1, textAr: startText }],
  };
}

function fail(
  state: QasrGameState,
  error: string
): TransitionResult<QasrGameState> {
  return {
    success: false,
    newState: state,
    newPhase: state.phase,
    error,
  };
}

function ok(state: QasrGameState): TransitionResult<QasrGameState> {
  return {
    success: true,
    newState: state,
    newPhase: state.phase,
    newRound: Math.max(1, state.turnNumber),
  };
}

function advanceTurn(state: QasrGameState) {
  state.activePlayerIndex =
    (state.activePlayerIndex + 1) % state.turnOrder.length;
  state.turnNumber += 1;
  const [nextSeed] = nextRng(state.rngState);
  state.rngState = nextSeed;
}

function applySingleAction(
  originalState: QasrGameState,
  actorPlayerId: string,
  action: QasrAction
): TransitionResult<QasrGameState> {
  const state = cloneState(originalState);

  if (state.phase === "FINISHED") {
    return fail(state, "انتهت المباراة بالفعل!");
  }

  const activeId = getActivePlayerId(state);
  if (actorPlayerId !== activeId) {
    return fail(state, "ليس دورك الآن.");
  }

  const actor = state.players[actorPlayerId];
  if (!actor) {
    return fail(state, "اللاعب غير موجود في هذه المباراة.");
  }

  if (action.type === "MOVE_PAWN") {
    const legalMoves = getLegalPawnMoves(state, actorPlayerId);
    const chosen = legalMoves.find(
      (m) => m.row === action.row && m.col === action.col
    );
    if (!chosen) {
      return fail(state, "حركة غير مسموح بها! اختر خانة مضيئة.");
    }

    const from = { ...actor.pos };
    const to = { row: chosen.row, col: chosen.col };
    actor.pos = to;
    actor.movesMade += 1;

    if (hasReachedGoal(to, actor.goalEdge)) {
      state.phase = "FINISHED";
      state.winnerId = actorPlayerId;
      pushEvent(
        state,
        "VICTORY",
        `👑 ${actor.name} وصل إلى البوابة الذهبية وتُوّج بطل قصر المتاهة!`,
        { actorId: actorPlayerId, from, to, isJump: chosen.isJump }
      );
      return ok(state);
    }

    advanceTurn(state);
    const nextPlayer = state.players[getActivePlayerId(state)];
    pushEvent(
      state,
      chosen.isJump ? "JUMP_PAWN" : "MOVE_PAWN",
      chosen.isJump
        ? `⚡ ${actor.name} قفز فوق المنافس ببراعة! دور ${nextPlayer?.name ?? "التالي"}.`
        : `🚶 ${actor.name} تقدّم نحو البوابة. دور ${nextPlayer?.name ?? "التالي"}.`,
      { actorId: actorPlayerId, from, to, isJump: chosen.isJump }
    );
    return ok(state);
  }

  if (action.type === "PLACE_WALL") {
    const check = validateWallPlacement(
      state,
      actorPlayerId,
      action.row,
      action.col,
      action.orientation
    );
    if (!check.valid) {
      return fail(state, check.messageAr ?? "لا يمكن وضع الحائط في هذا الموقع.");
    }

    const wall: QasrWall = {
      id: makeWallId(action.orientation, action.row, action.col),
      row: action.row,
      col: action.col,
      orientation: action.orientation,
      ownerId: actorPlayerId,
      placedTurn: state.turnNumber,
    };

    state.walls.push(wall);
    actor.wallsRemaining -= 1;
    actor.wallsPlaced += 1;

    advanceTurn(state);
    const nextPlayer = state.players[getActivePlayerId(state)];
    pushEvent(
      state,
      "PLACE_WALL",
      `🧱 ${actor.name} وضع حائطاً تكتيكياً (بقي له ${actor.wallsRemaining})! دور ${nextPlayer?.name ?? "التالي"}.`,
      { actorId: actorPlayerId, wall }
    );
    return ok(state);
  }

  return fail(state, "إجراء غير معروف.");
}

export const Qasr3DEngine: GameDefinition<
  QasrGameState,
  QasrAction,
  QasrSettings
> = {
  id: "qasr3d" as GameId,
  slug: "qasr3d",
  version: 1,
  displayNameKey: "قصر المتاهة 3D",
  shortDescriptionKey:
    "سباق تكتيكي 3D للوصول للبوابة الذهبية قبل خصومك وبناء حيطان ذكية لتعطيلهم!",
  minPlayers: 1,
  maxPlayers: 4,
  capabilities: ["MULTI_PHONE", "ONE_PHONE", "HYBRID", "SCORES"],
  defaultSettings: DEFAULT_QASR_SETTINGS,

  validateSetup(players: Player[], settings: QasrSettings): ValidationResult {
    const active = players.filter((p) => p.status !== "LEFT");
    if (active.length < 1) {
      return {
        isValid: false,
        errors: ["يحتاج قصر المتاهة إلى لاعب واحد على الأقل."],
      };
    }
    if (active.length > 4) {
      return {
        isValid: false,
        errors: ["الحد الأقصى لقصر المتاهة هو 4 لاعبين."],
      };
    }
    if (
      settings &&
      settings.targetPlayers !== undefined &&
      settings.targetPlayers !== 2 &&
      settings.targetPlayers !== 4
    ) {
      return {
        isValid: false,
        errors: ["عدد اللاعبين في قصر المتاهة يجب أن يكون 2 أو 4."],
      };
    }
    return { isValid: true };
  },

  createInitialState(players: Player[], settings: QasrSettings): QasrGameState {
    return createFreshState(players, settings);
  },

  start(
    ctx: GameContext<QasrGameState, QasrSettings>
  ): TransitionResult<QasrGameState> {
    const state = ctx.state ?? createFreshState(ctx.players, ctx.settings);
    return ok(state);
  },

  handleAction(
    ctx: GameContext<QasrGameState, QasrSettings>,
    actorPlayerId: string,
    action: QasrAction
  ): TransitionResult<QasrGameState> {
    const state = ctx.state;

    if (action.type === "REMATCH") {
      const nextSeed = (state.rngState ^ 0x5f3759df ^ Date.now()) | 0;
      const fresh = createFreshState(ctx.players, {
        ...state.settings,
        seed: nextSeed,
      });
      fresh.lastEvent = {
        seq: state.lastEvent.seq + 1,
        kind: "REMATCH",
        actorId: fresh.turnOrder[0],
        textAr: `🔄 مباراة جديدة في قصر المتاهة! دور ${fresh.players[fresh.turnOrder[0]]?.name ?? "اللاعب"}.`,
      };
      fresh.eventLog = [
        { seq: fresh.lastEvent.seq, textAr: fresh.lastEvent.textAr },
      ];
      return ok(fresh);
    }

    if (action.type === "BOT_STEP") {
      if (state.phase === "FINISHED") return ok(state);
      const activeId = getActivePlayerId(state);
      const activePlayer = state.players[activeId];
      if (!activePlayer || !activePlayer.isBot) {
        // Idempotent no-op when a human is up next (avoids client timer race errors)
        return ok(state);
      }
      const botAction = decideQasrBotAction(state, activeId);
      if (!botAction) return ok(state);
      return applySingleAction(state, activeId, botAction);
    }

    return applySingleAction(state, actorPlayerId, action);
  },

  getPublicView(
    ctx: GameContext<QasrGameState, QasrSettings>
  ): PublicGameView {
    const s = ctx.state;
    const lookup = buildWallLookup(s.walls);
    const publicPlayers: Record<string, QasrPublicPlayer> = {};
    const shortestPaths: Record<string, GridPos[]> = {};
    const dangerPlayerIds: string[] = [];

    for (const pid of s.turnOrder) {
      const p = s.players[pid];
      if (!p) continue;
      const sp = findShortestPath(s.walls, p.pos, p.goalEdge, lookup);
      const dist = sp ? sp.distance : 0;
      shortestPaths[pid] = sp ? sp.path : [{ ...p.pos }];

      if (s.phase === "PLAYING" && dist > 0 && dist <= 2) {
        dangerPlayerIds.push(pid);
      }

      publicPlayers[pid] = {
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        colorIndex: p.colorIndex,
        colorHex: p.colorHex,
        accentHex: p.accentHex,
        pos: { ...p.pos },
        goalEdge: p.goalEdge,
        wallsRemaining: p.wallsRemaining,
        distanceToGoal: dist,
        movesMade: p.movesMade,
        wallsPlaced: p.wallsPlaced,
      };
    }

    const publicData: QasrPublicViewData = {
      settings: s.settings,
      players: publicPlayers,
      turnOrder: s.turnOrder,
      activePlayerIndex: s.activePlayerIndex,
      activePlayerId: getActivePlayerId(s),
      turnNumber: s.turnNumber,
      phase: s.phase,
      walls: s.walls,
      shortestPaths,
      inDangerZone: dangerPlayerIds.length > 0,
      dangerPlayerIds,
      winnerId: s.winnerId,
      lastEvent: s.lastEvent,
      eventLog: s.eventLog,
    };

    return {
      gameId: "qasr3d" as GameId,
      phase: s.phase,
      round: Math.max(1, s.turnNumber),
      stateVersion: ctx.stateVersion,
      publicData: publicData as unknown as Record<string, unknown>,
    };
  },

  getPlayerView(
    ctx: GameContext<QasrGameState, QasrSettings>,
    playerId: string
  ): PrivatePlayerGameView {
    const s = ctx.state;
    const pObj = ctx.players.find((p) => p.id === playerId);
    const player = s.players[playerId];
    const isActive = getActivePlayerId(s) === playerId;

    if (!player) {
      return {
        playerId,
        isHost: Boolean(pObj?.isHost),
        privateData: {
          myPlayerId: playerId,
          legalMoves: [],
          canPlaceWall: false,
          myGoalEdge: "TOP",
        },
        allowedActions: s.phase === "FINISHED" ? ["REMATCH"] : [],
      };
    }

    const legalMoves =
      isActive && s.phase === "PLAYING"
        ? getLegalPawnMoves(s, playerId)
        : [];
    const canPlaceWall =
      isActive && s.phase === "PLAYING" && player.wallsRemaining > 0;

    const allowedActions: string[] = [];
    if (s.phase === "FINISHED") {
      allowedActions.push("REMATCH");
    } else if (isActive) {
      if (legalMoves.length > 0) allowedActions.push("MOVE_PAWN");
      if (canPlaceWall) allowedActions.push("PLACE_WALL");
    }

    const privateData: QasrPrivateViewData = {
      myPlayerId: playerId,
      legalMoves,
      canPlaceWall,
      myGoalEdge: player.goalEdge,
    };

    return {
      playerId,
      isHost: Boolean(pObj?.isHost),
      privateData: privateData as unknown as Record<string, unknown>,
      allowedActions,
    };
  },

  checkFinished(
    ctx: GameContext<QasrGameState, QasrSettings>
  ): GameEndResult | null {
    const s = ctx.state;
    if (s.phase !== "FINISHED") return null;

    const lookup = buildWallLookup(s.walls);
    const standings = s.turnOrder
      .map((pid) => {
        const p = s.players[pid];
        const dist = shortestDistanceFast(lookup, p.pos, p.goalEdge);
        const progressScore =
          pid === s.winnerId ? 100 : Math.max(0, 90 - Math.min(80, dist * 8));
        return {
          id: pid,
          label: p.name,
          score: progressScore,
          isWinner: pid === s.winnerId,
          dist,
        };
      })
      .sort((a, b) => {
        if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
        return a.dist - b.dist;
      });

    const winnerName = s.winnerId ? s.players[s.winnerId]?.name : "";

    return {
      isFinished: true,
      winner: {
        players: s.winnerId ? [s.winnerId] : [],
        summary: winnerName
          ? `👑 ${winnerName} فاز بقصر المتاهة 3D!`
          : "انتهت المباراة!",
      },
      scoreboard: standings.map(({ id, label, score }) => ({
        id,
        label,
        score,
      })),
    };
  },
};
