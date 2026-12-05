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
import { decideZelligeBotAction, ZELLIGE_BOT_NAMES } from "./ai";
import {
  canPlaceColorOnPatternLine,
  computeFloorPenalty,
  computeWallBonuses,
  createEmptyPatternLines,
  createEmptyWall,
  createFullTileBag,
  getAvailableDraftSources,
  getLegalTargetRows,
  getLegalWallColumns,
  isDraftingComplete,
  refillFactoriesFromBag,
  scoreWallPlacement,
  shuffleWithRng,
} from "./rules";
import {
  PLAYER_PALETTES,
  PendingWallChoice,
  ZELLIGE_COLOR_META,
  ZELLIGE_COLORS,
  ZelligeAction,
  ZelligeBotDifficulty,
  ZelligeColor,
  ZelligeEventLog,
  ZelligeFloorPenaltyStep,
  ZelligeGameState,
  ZelligeMode,
  ZelligePlayerState,
  ZelligePrivateViewData,
  ZelligePublicViewData,
  ZelligeRoundResolution,
  ZelligeSettings,
  ZelligeTileScoreStep,
} from "./types";

export const DEFAULT_ZELLIGE_SETTINGS: ZelligeSettings = {
  mode: "CLASSIC",
  botFill: true,
  targetPlayers: 4,
  botDifficulty: "GRANDMASTER",
};

function sanitizeSettings(raw: Partial<ZelligeSettings> | undefined): ZelligeSettings {
  const mode: ZelligeMode = raw?.mode === "MASTER" ? "MASTER" : "CLASSIC";
  const botFill = typeof raw?.botFill === "boolean" ? raw.botFill : true;
  const rawTarget = Number(raw?.targetPlayers);
  const targetPlayers: 2 | 3 | 4 =
    rawTarget === 2 || rawTarget === 3 || rawTarget === 4 ? rawTarget : 4;
  const botDifficulty: ZelligeBotDifficulty =
    raw?.botDifficulty === "SMART" ? "SMART" : "GRANDMASTER";
  return { mode, botFill, targetPlayers, botDifficulty };
}

function pushEvent(
  state: ZelligeGameState,
  kind: ZelligeEventLog["kind"],
  textAr: string,
  actorId?: string
): void {
  state.eventSeq += 1;
  const ev: ZelligeEventLog = {
    seq: state.eventSeq,
    kind,
    actorId,
    textAr,
    timestamp: Date.now(),
  };
  state.lastEvent = ev;
  state.recentEvents = [ev, ...state.recentEvents].slice(0, 14);
}

function buildPlayerRoster(
  humans: Player[],
  settings: ZelligeSettings
): { turnOrder: string[]; players: Record<string, ZelligePlayerState> } {
  const activeHumans = humans.slice(0, 4);
  const desiredCount =
    activeHumans.length <= 1
      ? Math.max(2, settings.targetPlayers)
      : settings.botFill
      ? Math.max(activeHumans.length, settings.targetPlayers)
      : activeHumans.length;

  const finalCount = Math.min(4, Math.max(2, desiredCount));
  const turnOrder: string[] = [];
  const players: Record<string, ZelligePlayerState> = {};

  activeHumans.forEach((p, idx) => {
    const pal = PLAYER_PALETTES[idx % PLAYER_PALETTES.length];
    turnOrder.push(p.id);
    players[p.id] = {
      id: p.id,
      nickname: p.nickname,
      avatarSeed: p.avatarSeed || p.id,
      isBot: false,
      seatIndex: idx,
      colorHex: pal.hex,
      accentHex: pal.accent,
      score: 0,
      patternLines: createEmptyPatternLines(),
      wall: createEmptyWall(),
      floorLine: [],
      completedRows: 0,
      completedCols: 0,
      completedColors: 0,
      endGameBonus: { rows: 0, cols: 0, colors: 0, total: 0 },
      stats: {
        tilesPlaced: 0,
        bestSingleTilePoints: 0,
        floorPenaltiesTaken: 0,
        firstPlayerTokensTaken: 0,
      },
    };
  });

  let botIdx = 0;
  while (turnOrder.length < finalCount) {
    const seatIdx = turnOrder.length;
    const pal = PLAYER_PALETTES[seatIdx % PLAYER_PALETTES.length];
    const botId = `bot_zellige_${botIdx + 1}`;
    const botName = ZELLIGE_BOT_NAMES[botIdx % ZELLIGE_BOT_NAMES.length];
    turnOrder.push(botId);
    players[botId] = {
      id: botId,
      nickname: botName,
      avatarSeed: botId,
      isBot: true,
      seatIndex: seatIdx,
      colorHex: pal.hex,
      accentHex: pal.accent,
      score: 0,
      patternLines: createEmptyPatternLines(),
      wall: createEmptyWall(),
      floorLine: [],
      completedRows: 0,
      completedCols: 0,
      completedColors: 0,
      endGameBonus: { rows: 0, cols: 0, colors: 0, total: 0 },
      stats: {
        tilesPlaced: 0,
        bestSingleTilePoints: 0,
        floorPenaltiesTaken: 0,
        firstPlayerTokensTaken: 0,
      },
    };
    botIdx++;
  }

  return { turnOrder, players };
}

function createFreshMatchState(
  humans: Player[],
  settings: ZelligeSettings,
  seed: number
): ZelligeGameState {
  const { turnOrder, players } = buildPlayerRoster(humans, settings);
  const fullBag = createFullTileBag();
  const shuffled = shuffleWithRng(fullBag, seed);

  const state: ZelligeGameState = {
    seed,
    rngState: shuffled.nextRngState,
    settings,
    phase: "DRAFTING",
    round: 1,
    turnNumber: 1,
    turnOrder,
    activePlayerId: turnOrder[0],
    firstPlayerId: turnOrder[0],
    nextRoundFirstPlayerId: null,
    players,
    bag: shuffled.result,
    discardBox: [],
    factories: [],
    centerPool: [],
    centerHasFirstPlayerToken: true,
    pendingWallChoices: [],
    lastDraft: null,
    lastRoundResolution: null,
    winnerId: null,
    eventSeq: 0,
    lastEvent: null,
    recentEvents: [],
  };

  refillFactoriesFromBag(state);
  pushEvent(
    state,
    "GAME_START",
    `بدأت ورشة الزليج الملكي! دور ${players[turnOrder[0]].nickname} لاختيار أول دفعة بلاط 💎`,
    turnOrder[0]
  );

  return state;
}

/**
 * Places a single tile from completed pattern line `row` onto `(row, col)` of `player.wall`,
 * discards the remaining `row` tiles into `state.discardBox`, scores adjacency, and returns the step.
 */
function commitWallTile(
  state: ZelligeGameState,
  player: ZelligePlayerState,
  row: number,
  col: number
): ZelligeTileScoreStep {
  const line = player.patternLines[row];
  const color = line.color as ZelligeColor;

  // Put 1 tile on wall, discard the remaining (capacity - 1) tiles
  player.wall[row][col] = color;
  const extras = Math.max(0, line.count - 1);
  for (let i = 0; i < extras; i++) {
    state.discardBox.push(color);
  }
  line.color = null;
  line.count = 0;

  const { points, horizontalChain, verticalChain } = scoreWallPlacement(
    player.wall,
    row,
    col
  );
  player.score += points;
  player.stats.tilesPlaced += 1;
  if (points > player.stats.bestSingleTilePoints) {
    player.stats.bestSingleTilePoints = points;
  }

  const bonuses = computeWallBonuses(player.wall);
  player.completedRows = bonuses.completedRows;
  player.completedCols = bonuses.completedCols;
  player.completedColors = bonuses.completedColors;

  return {
    playerId: player.id,
    row,
    col,
    color,
    points,
    horizontalChain,
    verticalChain,
    scoreAfter: player.score,
  };
}

/**
 * Resolves floor penalties, checks for end-of-game trigger, awards end-game bonuses if done,
 * or refills factories for the next round.
 */
function finalizeRoundAfterWallTiling(
  state: ZelligeGameState,
  placements: ZelligeTileScoreStep[]
): void {
  const penalties: ZelligeFloorPenaltyStep[] = [];

  for (const pid of state.turnOrder) {
    const p = state.players[pid];
    const tileCount = p.floorLine.length;
    const hadFirstPlayer = p.floorLine.includes("first_player");
    const penalty = computeFloorPenalty(tileCount);

    if (tileCount > 0) {
      p.score = Math.max(0, p.score + penalty);
      p.stats.floorPenaltiesTaken += Math.abs(penalty);

      // Discard colored tiles from floor; first_player token returns to center next round
      for (const tok of p.floorLine) {
        if (tok !== "first_player") {
          state.discardBox.push(tok);
        }
      }
      p.floorLine = [];
    }

    penalties.push({
      playerId: pid,
      penalty,
      tileCount,
      hadFirstPlayer,
      scoreAfter: p.score,
    });
  }

  // Check end-game trigger: any player completed >= 1 horizontal row
  let anyRowCompleted = false;
  for (const pid of state.turnOrder) {
    const bonuses = computeWallBonuses(state.players[pid].wall);
    state.players[pid].completedRows = bonuses.completedRows;
    state.players[pid].completedCols = bonuses.completedCols;
    state.players[pid].completedColors = bonuses.completedColors;
    if (bonuses.completedRows >= 1) {
      anyRowCompleted = true;
    }
  }

  // Also safety-check if zero tiles remain anywhere in bag + discardBox
  const noTilesLeft = state.bag.length === 0 && state.discardBox.length === 0;
  const shouldEnd = anyRowCompleted || noTilesLeft;

  state.eventSeq += 1;
  const resolution: ZelligeRoundResolution = {
    seq: state.eventSeq,
    roundNumber: state.round,
    placements,
    penalties,
    triggeredGameEnd: shouldEnd,
  };
  state.lastRoundResolution = resolution;

  if (shouldEnd) {
    // Award end-game bonuses
    for (const pid of state.turnOrder) {
      const p = state.players[pid];
      const b = computeWallBonuses(p.wall);
      p.completedRows = b.completedRows;
      p.completedCols = b.completedCols;
      p.completedColors = b.completedColors;
      p.endGameBonus = {
        rows: b.rowsBonus,
        cols: b.colsBonus,
        colors: b.colorsBonus,
        total: b.totalBonus,
      };
      p.score += b.totalBonus;
    }

    // Determine winner (Score -> Completed Rows -> Tiles Placed)
    const ranked = [...state.turnOrder].sort((a, b) => {
      const pa = state.players[a];
      const pb = state.players[b];
      if (pb.score !== pa.score) return pb.score - pa.score;
      if (pb.completedRows !== pa.completedRows) {
        return pb.completedRows - pa.completedRows;
      }
      return pb.stats.tilesPlaced - pa.stats.tilesPlaced;
    });

    state.winnerId = ranked[0];
    state.phase = "FINISHED";
    const champ = state.players[state.winnerId];
    pushEvent(
      state,
      "GAME_END",
      `انتهت الورشة! 🏆 ${champ.nickname} يتوّج معلم الزليج الملكي بـ ${champ.score} نقطة! 👑`,
      champ.id
    );
    return;
  }

  // Prepare next round
  const nextFirst = state.nextRoundFirstPlayerId || state.firstPlayerId;
  state.round += 1;
  state.firstPlayerId = nextFirst;
  state.activePlayerId = nextFirst;
  state.nextRoundFirstPlayerId = null;
  state.phase = "DRAFTING";
  state.pendingWallChoices = [];
  refillFactoriesFromBag(state);

  // Double-check if factories couldn't get any tiles at all (extreme edge case)
  if (isDraftingComplete(state)) {
    finalizeRoundAfterWallTiling(state, []);
    return;
  }

  const bestStep = placements.reduce<ZelligeTileScoreStep | null>(
    (best, step) => (!best || step.points > best.points ? step : best),
    null
  );
  const highlight = bestStep
    ? ` (أقوى ضربة: +${bestStep.points} لـ ${state.players[bestStep.playerId].nickname}!)`
    : "";
  pushEvent(
    state,
    "ROUND_SCORE",
    `✨ نهاية الجولة ${state.round - 1} وترصيع الجدران${highlight} — الجولة ${state.round} تبدأ مع ${state.players[nextFirst].nickname}!`,
    nextFirst
  );
}

/**
 * Starts Wall Tiling resolution at the end of drafting.
 * Resolves all deterministic placements immediately; in MASTER mode, pauses in WALL_PLACE
 * whenever a player has >= 2 legal wall columns for a completed pattern line.
 */
function beginWallTiling(
  state: ZelligeGameState,
  accumulatedPlacements: ZelligeTileScoreStep[] = []
): void {
  const pending: PendingWallChoice[] = [];

  for (const pid of state.turnOrder) {
    const player = state.players[pid];
    for (let row = 0; row < 5; row++) {
      const line = player.patternLines[row];
      if (line.color !== null && line.count === line.capacity) {
        const legalCols = getLegalWallColumns(
          player.wall,
          row,
          line.color,
          state.settings.mode
        );

        if (legalCols.length === 1) {
          const step = commitWallTile(state, player, row, legalCols[0]);
          accumulatedPlacements.push(step);
        } else if (legalCols.length === 0) {
          // Rare MASTER-mode case: color became blocked by earlier row placement; discard line
          for (let i = 0; i < line.count; i++) {
            state.discardBox.push(line.color);
          }
          line.color = null;
          line.count = 0;
        } else {
          // Player must choose which column to place this tile in (MASTER mode)
          pending.push({
            playerId: pid,
            row,
            color: line.color,
            legalCols,
          });
          // Stop scanning further rows for this player until this choice is made,
          // because placing it might affect legalCols of lower rows!
          break;
        }
      }
    }
    if (pending.length > 0) break;
  }

  if (pending.length > 0) {
    state.pendingWallChoices = pending;
    state.phase = "WALL_PLACE";
    state.activePlayerId = pending[0].playerId;
    // Save partial placements into lastRoundResolution? Keep them on state via pending resolution or fresh step
    // Wait: let's store partial placements cleanly in lastRoundResolution while WALL_PLACE is active
    state.eventSeq += 1;
    state.lastRoundResolution = {
      seq: state.eventSeq,
      roundNumber: state.round,
      placements: accumulatedPlacements,
      penalties: [],
      triggeredGameEnd: false,
    };
    const p = state.players[pending[0].playerId];
    const meta = ZELLIGE_COLOR_META[pending[0].color];
    pushEvent(
      state,
      "WALL_PLACE",
      `🎨 ${p.nickname} يختار عمود الجدار لبلاط ${meta.nameAr} (الصف ${pending[0].row + 1})`,
      p.id
    );
    return;
  }

  finalizeRoundAfterWallTiling(state, accumulatedPlacements);
}

function advanceDraftTurn(state: ZelligeGameState): void {
  if (isDraftingComplete(state)) {
    beginWallTiling(state, []);
    return;
  }
  const idx = state.turnOrder.indexOf(state.activePlayerId);
  const nextIdx = (idx + 1) % state.turnOrder.length;
  state.activePlayerId = state.turnOrder[nextIdx];
  state.turnNumber += 1;
}

function executeDraftAction(
  state: ZelligeGameState,
  actorId: string,
  action: Extract<ZelligeAction, { type: "DRAFT_TILES" }>
): { ok: true } | { ok: false; error: string } {
  if (state.phase !== "DRAFTING") {
    return { ok: false, error: "لا يمكن سحب البلاط في هذه المرحلة" };
  }
  if (state.activePlayerId !== actorId) {
    return { ok: false, error: "ليس دورك الآن" };
  }

  const player = state.players[actorId];
  if (!player) return { ok: false, error: "لاعب غير موجود" };

  if (!ZELLIGE_COLORS.includes(action.color)) {
    return { ok: false, error: "لون بلاط غير صالح" };
  }

  // Validate target row
  if (action.targetRow !== -1) {
    if (
      !canPlaceColorOnPatternLine(
        player,
        action.targetRow,
        action.color,
        state.settings.mode
      )
    ) {
      return { ok: false, error: "هذا الصف لا يقبل هذا اللون" };
    }
  }

  let takenCount = 0;
  const spilledToCenter: ZelligeColor[] = [];
  let tookFirstPlayer = false;
  let factoryId: number | null = null;

  if (action.source === "factory") {
    const fId = action.factoryId;
    if (typeof fId !== "number") {
      return { ok: false, error: "يجب تحديد الصحن النحاسي" };
    }
    const factory = state.factories.find((f) => f.id === fId);
    if (!factory || factory.tiles.length === 0) {
      return { ok: false, error: "هذا الصحن فارغ" };
    }
    const matching = factory.tiles.filter((t) => t === action.color);
    if (matching.length === 0) {
      return { ok: false, error: "هذا اللون غير موجود في هذا الصحن" };
    }
    takenCount = matching.length;
    for (const t of factory.tiles) {
      if (t !== action.color) {
        spilledToCenter.push(t);
        state.centerPool.push(t);
      }
    }
    factory.tiles = [];
    factoryId = fId;
  } else {
    // Draft from center pool
    const matching = state.centerPool.filter((t) => t === action.color);
    if (matching.length === 0) {
      return { ok: false, error: "هذا اللون غير موجود في النافورة الوسطى" };
    }
    takenCount = matching.length;
    state.centerPool = state.centerPool.filter((t) => t !== action.color);

    if (state.centerHasFirstPlayerToken) {
      state.centerHasFirstPlayerToken = false;
      state.nextRoundFirstPlayerId = player.id;
      tookFirstPlayer = true;
      player.stats.firstPlayerTokensTaken += 1;
      if (player.floorLine.length < 7) {
        player.floorLine.push("first_player");
      }
    }
  }

  // Place drafted tiles into target pattern line (or floor)
  let placedCount = 0;
  let overflowCount = 0;

  if (action.targetRow === -1) {
    overflowCount = takenCount;
  } else {
    const line = player.patternLines[action.targetRow];
    const space = line.capacity - line.count;
    placedCount = Math.min(space, takenCount);
    overflowCount = takenCount - placedCount;
    line.color = action.color;
    line.count += placedCount;
  }

  for (let i = 0; i < overflowCount; i++) {
    if (player.floorLine.length < 7) {
      player.floorLine.push(action.color);
    } else {
      state.discardBox.push(action.color);
    }
  }

  state.eventSeq += 1;
  state.lastDraft = {
    seq: state.eventSeq,
    playerId: player.id,
    source: action.source,
    factoryId,
    color: action.color,
    takenCount,
    placedOnRow: action.targetRow,
    placedCount,
    overflowCount,
    tookFirstPlayer,
    spilledToCenter,
  };

  const meta = ZELLIGE_COLOR_META[action.color];
  const srcText =
    action.source === "center"
      ? "النافورة الوسطى"
      : `الصحن ${(factoryId ?? 0) + 1}`;
  const destText =
    action.targetRow === -1
      ? "الأرضية (عقوبة)"
      : `الصف ${action.targetRow + 1}`;
  const overflowNote =
    overflowCount > 0 ? ` (+${overflowCount} فائض للأرضية)` : "";
  const firstNote = tookFirstPlayer ? " + وسام البداية 🥇" : "";

  pushEvent(
    state,
    "DRAFT",
    `${player.nickname} سحب ${takenCount}× ${meta.nameAr} من ${srcText} ← ${destText}${overflowNote}${firstNote}`,
    player.id
  );

  advanceDraftTurn(state);
  return { ok: true };
}

function executeChooseWallColumn(
  state: ZelligeGameState,
  actorId: string,
  action: Extract<ZelligeAction, { type: "CHOOSE_WALL_COLUMN" }>
): { ok: true } | { ok: false; error: string } {
  if (state.phase !== "WALL_PLACE" || state.pendingWallChoices.length === 0) {
    return { ok: false, error: "لا يوجد اختيار عمود جدار حالياً" };
  }
  const choice = state.pendingWallChoices[0];
  if (choice.playerId !== actorId) {
    return { ok: false, error: "ليس دورك لاختيار العمود" };
  }
  if (action.row !== choice.row || !choice.legalCols.includes(action.col)) {
    return { ok: false, error: "عمود غير قانوني لهذا اللون" };
  }

  const player = state.players[actorId];
  const step = commitWallTile(state, player, choice.row, action.col);
  state.pendingWallChoices = [];

  const prevPlacements =
    state.lastRoundResolution &&
    state.lastRoundResolution.roundNumber === state.round
      ? [...state.lastRoundResolution.placements]
      : [];
  prevPlacements.push(step);

  // Continue scanning remaining completed lines across players
  beginWallTiling(state, prevPlacements);
  return { ok: true };
}

export const Zellige3DEngine: GameDefinition<
  ZelligeGameState,
  ZelligeAction,
  ZelligeSettings
> = {
  id: "zellige3d" as GameId,
  slug: "zellige3d",
  version: 1,
  displayNameKey: "الزليج الملكي 3D",
  shortDescriptionKey:
    "استراتيجية وذكاء مغربي أصيل! اسحب بلاط الزليج واصنع أجمل فسيفساء بذكاء وحساب دقيق.",
  minPlayers: 1,
  maxPlayers: 4,
  capabilities: [
    "MULTI_PHONE",
    "ONE_PHONE",
    "HYBRID",
    "REALTIME",
    "SCORES",
  ],
  defaultSettings: DEFAULT_ZELLIGE_SETTINGS,

  validateSetup(players: Player[], _settings: ZelligeSettings): ValidationResult {
    if (players.length < 1) {
      return { isValid: false, errors: ["يجب وجود لاعب واحد على الأقل"] };
    }
    if (players.length > 4) {
      return { isValid: false, errors: ["الحد الأقصى هو 4 لاعبين"] };
    }
    return { isValid: true };
  },

  createInitialState(
    players: Player[],
    rawSettings: ZelligeSettings
  ): ZelligeGameState {
    const settings = sanitizeSettings(rawSettings);
    const seed = (Date.now() ^ (players.length * 2654435761)) >>> 0;
    return createFreshMatchState(players, settings, seed);
  },

  start(ctx: GameContext<ZelligeGameState, ZelligeSettings>): TransitionResult<ZelligeGameState> {
    return {
      success: true,
      newState: ctx.state,
      newPhase: ctx.state.phase,
      newRound: ctx.state.round,
    };
  },

  handleAction(
    ctx: GameContext<ZelligeGameState, ZelligeSettings>,
    actorPlayerId: string,
    action: ZelligeAction
  ): TransitionResult<ZelligeGameState> {
    const nextState: ZelligeGameState = structuredClone(ctx.state);

    if (action.type === "REMATCH") {
      const freshSeed = ((nextState.seed + 1013904223) ^ Date.now()) >>> 0;
      const fresh = createFreshMatchState(
        ctx.players,
        nextState.settings,
        freshSeed
      );
      return {
        success: true,
        newState: fresh,
        newPhase: fresh.phase,
        newRound: fresh.round,
      };
    }

    if (action.type === "BOT_STEP") {
      const activePlayer = nextState.players[nextState.activePlayerId];
      if (!activePlayer || !activePlayer.isBot || nextState.phase === "FINISHED") {
        return {
          success: true,
          newState: nextState,
          newPhase: nextState.phase,
          newRound: nextState.round,
        };
      }
      const botAction = decideZelligeBotAction(nextState, activePlayer.id);
      if (!botAction) {
        return {
          success: true,
          newState: nextState,
          newPhase: nextState.phase,
          newRound: nextState.round,
        };
      }
      if (botAction.type === "DRAFT_TILES") {
        const res = executeDraftAction(nextState, activePlayer.id, botAction);
        if (!res.ok) {
          return {
            success: false,
            newState: ctx.state,
            newPhase: ctx.state.phase,
            error: res.error,
          };
        }
      } else if (botAction.type === "CHOOSE_WALL_COLUMN") {
        const res = executeChooseWallColumn(
          nextState,
          activePlayer.id,
          botAction
        );
        if (!res.ok) {
          return {
            success: false,
            newState: ctx.state,
            newPhase: ctx.state.phase,
            error: res.error,
          };
        }
      }
      return {
        success: true,
        newState: nextState,
        newPhase: nextState.phase,
        newRound: nextState.round,
      };
    }

    if (action.type === "DRAFT_TILES") {
      const res = executeDraftAction(nextState, actorPlayerId, action);
      if (!res.ok) {
        return {
          success: false,
          newState: ctx.state,
          newPhase: ctx.state.phase,
          error: res.error,
        };
      }
      return {
        success: true,
        newState: nextState,
        newPhase: nextState.phase,
        newRound: nextState.round,
      };
    }

    if (action.type === "CHOOSE_WALL_COLUMN") {
      const res = executeChooseWallColumn(nextState, actorPlayerId, action);
      if (!res.ok) {
        return {
          success: false,
          newState: ctx.state,
          newPhase: ctx.state.phase,
          error: res.error,
        };
      }
      return {
        success: true,
        newState: nextState,
        newPhase: nextState.phase,
        newRound: nextState.round,
      };
    }

    return {
      success: false,
      newState: ctx.state,
      newPhase: ctx.state.phase,
      error: "حركة غير معروفة",
    };
  },

  getPublicView(ctx: GameContext<ZelligeGameState, ZelligeSettings>): PublicGameView {
    const s = ctx.state;
    const publicData: ZelligePublicViewData = {
      phase: s.phase,
      round: s.round,
      turnNumber: s.turnNumber,
      mode: s.settings.mode,
      turnOrder: s.turnOrder,
      activePlayerId: s.activePlayerId,
      firstPlayerId: s.firstPlayerId,
      nextRoundFirstPlayerId: s.nextRoundFirstPlayerId,
      players: s.players,
      factories: s.factories,
      centerPool: s.centerPool,
      centerHasFirstPlayerToken: s.centerHasFirstPlayerToken,
      bagCount: s.bag.length,
      discardCount: s.discardBox.length,
      pendingWallChoice: s.pendingWallChoices[0] ?? null,
      lastDraft: s.lastDraft,
      lastRoundResolution: s.lastRoundResolution,
      winnerId: s.winnerId,
      lastEvent: s.lastEvent,
      recentEvents: s.recentEvents,
    };

    return {
      gameId: "zellige3d" as GameId,
      phase: s.phase,
      round: s.round,
      stateVersion: ctx.stateVersion,
      publicData: publicData as unknown as Record<string, unknown>,
    };
  },

  getPlayerView(
    ctx: GameContext<ZelligeGameState, ZelligeSettings>,
    playerId: string
  ): PrivatePlayerGameView {
    const s = ctx.state;
    const me = s.players[playerId];
    const isMyTurn = s.phase !== "FINISHED" && s.activePlayerId === playerId;

    const legalSources =
      isMyTurn && s.phase === "DRAFTING" ? getAvailableDraftSources(s) : [];

    const legalRowsByColor: Record<ZelligeColor, number[]> = {
      cobalt: [-1],
      emerald: [-1],
      saffron: [-1],
      terracotta: [-1],
      obsidian: [-1],
    };

    if (me) {
      for (const c of ZELLIGE_COLORS) {
        legalRowsByColor[c] = getLegalTargetRows(me, c, s.settings.mode);
      }
    }

    const pendingWallChoice =
      s.phase === "WALL_PLACE" &&
      s.pendingWallChoices[0]?.playerId === playerId
        ? s.pendingWallChoices[0]
        : null;

    const allowedActions: string[] = [];
    if (isMyTurn && s.phase === "DRAFTING") allowedActions.push("DRAFT_TILES");
    if (pendingWallChoice) allowedActions.push("CHOOSE_WALL_COLUMN");
    if (s.phase === "FINISHED") allowedActions.push("REMATCH");

    const privateData: ZelligePrivateViewData = {
      myPlayerId: playerId,
      isMyTurn,
      legalSources,
      legalRowsByColor,
      pendingWallChoice,
    };

    return {
      playerId,
      isHost: ctx.players.some((p) => p.id === playerId && p.isHost),
      privateData: privateData as unknown as Record<string, unknown>,
      allowedActions,
    };
  },

  checkFinished(
    ctx: GameContext<ZelligeGameState, ZelligeSettings>
  ): GameEndResult | null {
    const s = ctx.state;
    if (s.phase !== "FINISHED" || !s.winnerId) return null;
    const winner = s.players[s.winnerId];
    const scoreboard = [...s.turnOrder]
      .sort((a, b) => s.players[b].score - s.players[a].score)
      .map((pid) => ({
        id: pid,
        label: s.players[pid].nickname,
        score: s.players[pid].score,
      }));
    return {
      isFinished: true,
      winner: {
        players: [s.winnerId],
        summary: `${winner?.nickname ?? "المعلم"} فاز بـ ${winner?.score ?? 0} نقطة!`,
      },
      scoreboard,
    };
  },
};
