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
import { decideDominoBotAction, DOMINO_BOT_NAMES } from "./ai";
import {
  createDoubleSixSet,
  evaluateTileHint,
  findFirstRoundStarterIndex,
  getChainEnds,
  getHandPipSum,
  hasAnyPlayableTile,
  nextRng,
  orientTileForChain,
  resolveBlockedRound,
  shuffleWithRng,
} from "./rules";
import {
  DOMINO_SEAT_COLORS,
  DominoAction,
  DominoCalloutKind,
  DominoGameState,
  DominoPip,
  DominoPlayerState,
  DominoPrivateViewData,
  DominoPublicPlayer,
  DominoPublicViewData,
  DominoSettings,
  DominoSide,
  DominoTileHint,
  PlacedDomino,
} from "./types";

export const DEFAULT_DOMINO_SETTINGS: DominoSettings = {
  targetPlayers: 2,
  targetScore: 50,
  botFill: true,
  botDifficulty: "SMART",
};

function cloneState(state: DominoGameState): DominoGameState {
  return JSON.parse(JSON.stringify(state)) as DominoGameState;
}

function drawRngFloat(state: DominoGameState): number {
  const [nextState, val] = nextRng(state.rngState);
  state.rngState = nextState;
  return val;
}

function getActivePlayerId(state: DominoGameState): string {
  return state.turnOrder[state.activePlayerIndex];
}

function pushEvent(
  state: DominoGameState,
  kind: string,
  textAr: string,
  actorId?: string
): number {
  const seq = state.lastEvent.seq + 1;
  state.lastEvent = { seq, kind, textAr, actorId };
  state.eventLog.push({ seq, textAr });
  if (state.eventLog.length > 40) {
    state.eventLog = state.eventLog.slice(state.eventLog.length - 40);
  }
  return seq;
}

function pushCallout(
  state: DominoGameState,
  kind: DominoCalloutKind,
  titleAr: string,
  subtitleAr: string,
  points: number,
  playerId?: string
) {
  const seq = (state.lastCallout?.seq ?? 0) + 1;
  const colorHex = playerId ? state.players[playerId]?.colorHex : "#fbbf24";
  state.lastCallout = {
    seq,
    kind,
    titleAr,
    subtitleAr,
    points,
    playerId,
    colorHex,
  };
}

function recordMissingPips(
  state: DominoGameState,
  playerId: string,
  leftEnd: DominoPip,
  rightEnd: DominoPip
) {
  const list = state.missingPipsByPlayer[playerId] ?? [];
  if (!list.includes(leftEnd)) list.push(leftEnd);
  if (!list.includes(rightEnd)) list.push(rightEnd);
  state.missingPipsByPlayer[playerId] = list;
}

function normalizeSettings(raw?: Partial<DominoSettings>): DominoSettings {
  const rawPlayers = raw?.targetPlayers;
  const targetPlayers: 2 | 3 | 4 =
    rawPlayers === 3 ? 3 : rawPlayers === 4 ? 4 : 2;
  const targetScore: 50 | 100 = raw?.targetScore === 100 ? 100 : 50;

  return {
    targetPlayers,
    targetScore,
    botFill:
      typeof raw?.botFill === "boolean"
        ? raw.botFill
        : DEFAULT_DOMINO_SETTINGS.botFill,
    botDifficulty:
      raw?.botDifficulty === "GRANDMASTER" ? "GRANDMASTER" : "SMART",
    seed:
      typeof raw?.seed === "number" && Number.isFinite(raw.seed)
        ? raw.seed | 0
        : undefined,
  };
}

/**
 * Deal 7 tiles to each player from a freshly shuffled 28-tile Double-Six set.
 * - 2P: 14 tiles in boneyard (السوق)
 * - 3P: 7 tiles in boneyard
 * - 4P: 0 tiles in boneyard (all 28 dealt!)
 */
function dealNewRound(
  state: DominoGameState,
  isFirstRound: boolean,
  explicitStarterIndex?: number
) {
  const rng = () => drawRngFloat(state);
  const shuffled = shuffleWithRng(createDoubleSixSet(), rng);

  state.roundNumber += 1;
  state.chain = [];
  state.consecutivePasses = 0;
  state.missingPipsByPlayer = {};

  for (const pid of state.turnOrder) {
    state.players[pid].hand = shuffled.splice(0, 7);
    state.missingPipsByPlayer[pid] = [];
  }
  state.boneyard = shuffled;

  if (isFirstRound) {
    const starter = findFirstRoundStarterIndex(state.turnOrder, state.players);
    state.roundStarterIndex = starter.starterIndex;
    state.activePlayerIndex = starter.starterIndex;
    const starterPlayer = state.players[getActivePlayerId(state)];
    const reasonText =
      starter.wasDouble && starter.highestTile
        ? `عندو أعلى دوبل [${starter.highestTile.a}|${starter.highestTile.b}]`
        : "عندو أعلى ورقة";
    state.lastEvent = {
      seq: 1,
      kind: "GAME_START",
      textAr: `🎲 بدا الدومينو المغربي! ${starterPlayer.name} كيبدا (${reasonText}).`,
      actorId: starterPlayer.id,
    };
    state.eventLog = [{ seq: 1, textAr: state.lastEvent.textAr }];
  } else {
    const starterIdx =
      typeof explicitStarterIndex === "number"
        ? ((explicitStarterIndex % state.turnOrder.length) +
            state.turnOrder.length) %
          state.turnOrder.length
        : (state.roundStarterIndex + 1) % state.turnOrder.length;
    state.roundStarterIndex = starterIdx;
    state.activePlayerIndex = starterIdx;
    const starterPlayer = state.players[getActivePlayerId(state)];
    pushEvent(
      state,
      "NEW_ROUND",
      `🔄 جولة جديدة #${state.roundNumber} — ${starterPlayer.name} كيبدا الطابلة!`,
      starterPlayer.id
    );
  }
}

function createFreshState(
  players: Player[],
  rawSettings?: Partial<DominoSettings>
): DominoGameState {
  const settings = normalizeSettings(rawSettings);
  const seed =
    typeof settings.seed === "number"
      ? settings.seed | 0
      : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;

  const humans = players.filter((p) => p.status !== "LEFT").slice(0, 4);

  let seatCount: 2 | 3 | 4 = settings.targetPlayers;
  if (humans.length >= 2) {
    if (settings.botFill) {
      seatCount = Math.min(4, Math.max(humans.length, settings.targetPlayers)) as
        | 2
        | 3
        | 4;
    } else {
      seatCount = Math.min(4, humans.length) as 2 | 3 | 4;
    }
  } else {
    // Solo play: fill with bots up to targetPlayers (2, 3, or 4)
    seatCount = settings.targetPlayers;
  }

  const playersMap: Record<string, DominoPlayerState> = {};
  const turnOrder: string[] = [];

  humans.forEach((p, idx) => {
    playersMap[p.id] = {
      id: p.id,
      name: p.nickname,
      isBot: false,
      seatIndex: idx,
      colorHex: DOMINO_SEAT_COLORS[idx % DOMINO_SEAT_COLORS.length],
      hand: [],
      score: 0,
      roundsWon: 0,
      dominosCount: 0,
      tilesPlayed: 0,
      passesCount: 0,
    };
    turnOrder.push(p.id);
  });

  let botIdx = 0;
  while (turnOrder.length < seatCount) {
    const seatIndex = turnOrder.length;
    const botId = `bot_domino_${botIdx + 1}`;
    const botName = DOMINO_BOT_NAMES[botIdx % DOMINO_BOT_NAMES.length];
    botIdx += 1;

    playersMap[botId] = {
      id: botId,
      name: botName,
      isBot: true,
      seatIndex,
      colorHex: DOMINO_SEAT_COLORS[seatIndex % DOMINO_SEAT_COLORS.length],
      hand: [],
      score: 0,
      roundsWon: 0,
      dominosCount: 0,
      tilesPlayed: 0,
      passesCount: 0,
    };
    turnOrder.push(botId);
  }

  const effectiveSettings: DominoSettings = {
    ...settings,
    targetPlayers: seatCount,
  };

  const state: DominoGameState = {
    settings: effectiveSettings,
    rngState: (seed ^ 0x9e3779b9) | 0,
    phase: "PLAYING",
    roundNumber: 0,
    turnNumber: 0,
    turnOrder,
    activePlayerIndex: 0,
    roundStarterIndex: 0,
    players: playersMap,
    chain: [],
    boneyard: [],
    consecutivePasses: 0,
    missingPipsByPlayer: {},
    lastPlay: null,
    lastCallout: null,
    lastRoundSummary: null,
    winnerId: null,
    lastEvent: { seq: 0, kind: "INIT", textAr: "" },
    eventLog: [],
  };

  dealNewRound(state, true);
  return state;
}

function fail(
  state: DominoGameState,
  error: string
): TransitionResult<DominoGameState> {
  return {
    success: false,
    newState: state,
    newPhase: state.phase,
    error,
  };
}

function ok(state: DominoGameState): TransitionResult<DominoGameState> {
  return {
    success: true,
    newState: state,
    newPhase: state.phase,
    newRound: Math.max(1, state.roundNumber),
  };
}

function finishRoundAndAdvance(
  state: DominoGameState,
  endReason: "DOMINO" | "BLOCKED" | "TIE",
  winnerId: string | null,
  pointsAwarded: number,
  remainingPipsByPlayer: Record<string, number>
) {
  const scoresSnapshot: Record<string, number> = {};
  for (const pid of state.turnOrder) {
    scoresSnapshot[pid] = state.players[pid].score;
  }

  state.lastRoundSummary = {
    roundNumber: state.roundNumber,
    endReason,
    winnerId,
    winnerName: winnerId ? state.players[winnerId]?.name ?? null : null,
    pointsAwarded,
    remainingPipsByPlayer,
    scores: scoresSnapshot,
  };

  if (winnerId) {
    const winner = state.players[winnerId];
    if (winner.score >= state.settings.targetScore) {
      state.phase = "FINISHED";
      state.winnerId = winnerId;
      pushEvent(
        state,
        "VICTORY",
        `👑 ${winner.name} ربح ماتش الدومينو بـ ${winner.score} نقطة!`,
        winnerId
      );
      return;
    }

    // Winner of the round starts the next round!
    const winnerIdx = state.turnOrder.indexOf(winnerId);
    dealNewRound(state, false, winnerIdx >= 0 ? winnerIdx : 0);
    return;
  }

  // Blocked tie: 0 points awarded, rotate starter & replay!
  dealNewRound(state, false, state.roundStarterIndex + 1);
}

function applyPlayTile(
  originalState: DominoGameState,
  actorPlayerId: string,
  tileId: string,
  requestedSide?: DominoSide
): TransitionResult<DominoGameState> {
  const state = cloneState(originalState);

  if (state.phase === "FINISHED") {
    return fail(state, "الماتش سالا ديجا!");
  }

  const activeId = getActivePlayerId(state);
  if (actorPlayerId !== activeId) {
    return fail(state, "ماشي دورك دابا!");
  }

  const actor = state.players[actorPlayerId];
  if (!actor) {
    return fail(state, "اللاعب غير موجود.");
  }

  const tileIdx = actor.hand.findIndex((t) => t.id === tileId);
  if (tileIdx < 0) {
    return fail(state, "هاد الورقة ما كايناش فيديك!");
  }

  const tile = actor.hand[tileIdx];
  const oriented = orientTileForChain(tile, state.chain, requestedSide);
  if (!oriented) {
    return fail(state, "هاد الورقة ما كتوافقش الأطراف المفتوحة!");
  }

  // Remove from hand and place on chain
  actor.hand.splice(tileIdx, 1);
  actor.tilesPlayed += 1;
  state.turnNumber += 1;
  state.consecutivePasses = 0;

  const seq = state.chain.length + 1;
  const placed: PlacedDomino = {
    id: tile.id,
    tile,
    leftVal: oriented.leftVal,
    rightVal: oriented.rightVal,
    isDouble: oriented.isDouble,
    playedBy: actor.id,
    seq,
    side: oriented.resolvedSide,
  };

  if (oriented.resolvedSide === "left") {
    state.chain.unshift(placed);
  } else {
    state.chain.push(placed);
  }

  const ends = getChainEnds(state.chain)!;
  const playSeq = (state.lastPlay?.seq ?? 0) + 1;
  state.lastPlay = {
    seq: playSeq,
    playerId: actor.id,
    playerName: actor.name,
    seatIndex: actor.seatIndex,
    tile,
    side: oriented.resolvedSide,
    isDouble: oriented.isDouble,
    newLeftEnd: ends.leftEnd,
    newRightEnd: ends.rightEnd,
    chainLength: state.chain.length,
  };

  // Check if player emptied hand ("دومينو!")
  if (actor.hand.length === 0) {
    const remainingPipsByPlayer: Record<string, number> = {};
    let pointsAwarded = 0;
    for (const pid of state.turnOrder) {
      const pips = getHandPipSum(state.players[pid].hand);
      remainingPipsByPlayer[pid] = pips;
      if (pid !== actor.id) {
        pointsAwarded += pips;
      }
    }

    actor.score += pointsAwarded;
    actor.roundsWon += 1;
    actor.dominosCount += 1;

    const titleAr = `🔥 دومينو! (+${pointsAwarded})`;
    const subtitleAr = `${actor.name} خوى يدو بـ [${tile.a}|${tile.b}] و ربح +${pointsAwarded} نقطة!`;
    pushCallout(state, "DOMINO_WIN", titleAr, subtitleAr, pointsAwarded, actor.id);
    pushEvent(state, "DOMINO_WIN", `${titleAr} ${subtitleAr}`, actor.id);

    finishRoundAndAdvance(
      state,
      "DOMINO",
      actor.id,
      pointsAwarded,
      remainingPipsByPlayer
    );
    return ok(state);
  }

  // Dramatic callout for high doubles
  if (oriented.isDouble && tile.a >= 4) {
    const titleAr = `💥 دوبل [${tile.a}|${tile.b}]!`;
    const subtitleAr = `${actor.name} ضرب دوبل ${tile.a} فوق الرخامة!`;
    pushCallout(state, "DOUBLE_SLAM", titleAr, subtitleAr, 0, actor.id);
    pushEvent(state, "DOUBLE_SLAM", `${titleAr} ${subtitleAr}`, actor.id);
  } else {
    const sideLabel =
      oriented.resolvedSide === "center"
        ? "وسط الطابلة"
        : oriented.resolvedSide === "left"
          ? "الجهة اليسرى"
          : "الجهة اليمنى";
    pushEvent(
      state,
      "PLAY_TILE",
      `🁣 ${actor.name} ضرب [${tile.a}|${tile.b}] فـ ${sideLabel} — الأطراف: [${ends.leftEnd}] و [${ends.rightEnd}].`,
      actor.id
    );
  }

  // Advance turn to next player
  state.activePlayerIndex = (state.activePlayerIndex + 1) % state.turnOrder.length;
  return ok(state);
}

function applyDrawTile(
  originalState: DominoGameState,
  actorPlayerId: string
): TransitionResult<DominoGameState> {
  const state = cloneState(originalState);

  if (state.phase === "FINISHED") {
    return fail(state, "الماتش سالا ديجا!");
  }

  const activeId = getActivePlayerId(state);
  if (actorPlayerId !== activeId) {
    return fail(state, "ماشي دورك دابا!");
  }

  const actor = state.players[actorPlayerId];
  if (!actor) {
    return fail(state, "اللاعب غير موجود.");
  }

  if (hasAnyPlayableTile(actor.hand, state.chain)) {
    return fail(state, "عندك ورقة صالحة للعب — ما تقدرش تهز من السوق!");
  }

  if (state.boneyard.length === 0) {
    return fail(state, "السوق خاوي — خاصك دير باس!");
  }

  const ends = getChainEnds(state.chain);
  if (ends) {
    recordMissingPips(state, actor.id, ends.leftEnd, ends.rightEnd);
  }

  const drawn = state.boneyard.pop()!;
  actor.hand.push(drawn);
  state.turnNumber += 1;

  const isNowPlayable = hasAnyPlayableTile([drawn], state.chain);
  pushEvent(
    state,
    "DRAW_TILE",
    isNowPlayable
      ? `🎲 ${actor.name} هز من السوق و لقى ورقة صالحة! (باقي ${state.boneyard.length})`
      : `🎲 ${actor.name} هز ورقة من السوق (باقي ${state.boneyard.length}).`,
    actor.id
  );

  return ok(state);
}

function applyPassTurn(
  originalState: DominoGameState,
  actorPlayerId: string
): TransitionResult<DominoGameState> {
  const state = cloneState(originalState);

  if (state.phase === "FINISHED") {
    return fail(state, "الماتش سالا ديجا!");
  }

  const activeId = getActivePlayerId(state);
  if (actorPlayerId !== activeId) {
    return fail(state, "ماشي دورك دابا!");
  }

  const actor = state.players[actorPlayerId];
  if (!actor) {
    return fail(state, "اللاعب غير موجود.");
  }

  if (hasAnyPlayableTile(actor.hand, state.chain)) {
    return fail(state, "عندك ورقة صالحة للعب — ما تقدرش دير باس!");
  }

  if (state.boneyard.length > 0) {
    return fail(state, "السوق مازال عامر — هز ورقة من السوق أولا!");
  }

  const ends = getChainEnds(state.chain);
  if (ends) {
    recordMissingPips(state, actor.id, ends.leftEnd, ends.rightEnd);
  }

  actor.passesCount += 1;
  state.consecutivePasses += 1;
  state.turnNumber += 1;

  pushEvent(state, "PASS_TURN", `⏭️ ${actor.name} دقّ الطابلة و دار باس!`, actor.id);

  // Check if ALL players passed consecutively -> BLOCKED ROUND ("مسدودة!")
  if (state.consecutivePasses >= state.turnOrder.length) {
    const blocked = resolveBlockedRound(state.turnOrder, state.players);
    if (blocked.winnerId && !blocked.isTie) {
      const winner = state.players[blocked.winnerId];
      winner.score += blocked.pointsAwarded;
      winner.roundsWon += 1;

      const titleAr = `🔒 مسدودة! (+${blocked.pointsAwarded})`;
      const subtitleAr = `${winner.name} عندو أقل نقط (${blocked.remainingPipsByPlayer[winner.id]}) و ربح +${blocked.pointsAwarded} نقطة!`;
      pushCallout(
        state,
        "BLOCKED_WIN",
        titleAr,
        subtitleAr,
        blocked.pointsAwarded,
        winner.id
      );
      pushEvent(state, "BLOCKED_WIN", `${titleAr} ${subtitleAr}`, winner.id);

      finishRoundAndAdvance(
        state,
        "BLOCKED",
        winner.id,
        blocked.pointsAwarded,
        blocked.remainingPipsByPlayer
      );
      return ok(state);
    }

    // Blocked Tie -> 0 points, replay!
    const titleAr = "⚖️ مسدودة — تعادل!";
    const subtitleAr = "تعادل فأقل النقط (0 نقطة) — جولة جديدة فالحين!";
    pushCallout(state, "BLOCKED_TIE", titleAr, subtitleAr, 0);
    pushEvent(state, "BLOCKED_TIE", `${titleAr} ${subtitleAr}`);

    finishRoundAndAdvance(
      state,
      "TIE",
      null,
      0,
      blocked.remainingPipsByPlayer
    );
    return ok(state);
  }

  state.activePlayerIndex = (state.activePlayerIndex + 1) % state.turnOrder.length;
  return ok(state);
}

export const Domino3DEngine: GameDefinition<
  DominoGameState,
  DominoAction,
  DominoSettings
> = {
  id: "domino3d" as GameId,
  slug: "domino-3d",
  version: 1,
  displayNameKey: "games.domino3d.name",
  shortDescriptionKey: "games.domino3d.description",
  minPlayers: 1,
  maxPlayers: 4,
  capabilities: [
    "MULTI_PHONE",
    "ONE_PHONE",
    "HYBRID",
    "SHARED_SCREEN",
    "SCORES",
  ],
  defaultSettings: DEFAULT_DOMINO_SETTINGS,

  validateSetup(players: Player[], _settings: DominoSettings): ValidationResult {
    const active = players.filter((p) => p.status !== "LEFT");
    if (active.length < 1) {
      return { isValid: false, errors: ["خاص على الأقل لاعب واحد للبدء!"] };
    }
    if (active.length > 4) {
      return {
        isValid: false,
        errors: ["الدومينو المغربي 3D تستوعب حتى 4 لاعبين كحد أقصى!"],
      };
    }
    return { isValid: true };
  },

  createInitialState(
    players: Player[],
    settings: DominoSettings
  ): DominoGameState {
    return createFreshState(players, settings);
  },

  start(
    ctx: GameContext<DominoGameState, DominoSettings>
  ): TransitionResult<DominoGameState> {
    const fresh = createFreshState(ctx.players, ctx.settings);
    return {
      success: true,
      newState: fresh,
      newPhase: fresh.phase,
      newRound: 1,
    };
  },

  handleAction(
    ctx: GameContext<DominoGameState, DominoSettings>,
    actorPlayerId: string,
    action: DominoAction
  ): TransitionResult<DominoGameState> {
    const state = ctx.state;

    if (action.type === "REMATCH") {
      const nextSeed =
        typeof state.settings.seed === "number"
          ? (state.settings.seed + 1013904223) | 0
          : undefined;
      const fresh = createFreshState(ctx.players, {
        ...state.settings,
        seed: nextSeed,
      });
      return {
        success: true,
        newState: fresh,
        newPhase: fresh.phase,
        newRound: 1,
      };
    }

    if (action.type === "BOT_STEP") {
      if (state.phase === "FINISHED") {
        return ok(state);
      }
      const activeId = getActivePlayerId(state);
      if (state.players[activeId]?.isBot) {
        const botMove = decideDominoBotAction(state, activeId);
        if (!botMove) return ok(state);
        if (botMove.type === "PLAY_TILE") {
          return applyPlayTile(state, activeId, botMove.tileId, botMove.side);
        }
        if (botMove.type === "DRAW_TILE") {
          return applyDrawTile(state, activeId);
        }
        if (botMove.type === "PASS_TURN") {
          return applyPassTurn(state, activeId);
        }
      }
      // Idempotent no-op when a human is active
      return ok(state);
    }

    if (action.type === "PLAY_TILE") {
      return applyPlayTile(state, actorPlayerId, action.tileId, action.side);
    }

    if (action.type === "DRAW_TILE") {
      return applyDrawTile(state, actorPlayerId);
    }

    if (action.type === "PASS_TURN") {
      return applyPassTurn(state, actorPlayerId);
    }

    return fail(state, "إجراء غير مدعوم.");
  },

  getPublicView(
    ctx: GameContext<DominoGameState, DominoSettings>
  ): PublicGameView {
    const s = ctx.state;
    const publicPlayers: Record<string, DominoPublicPlayer> = {};

    for (const pid of s.turnOrder) {
      const p = s.players[pid];
      if (!p) continue;
      publicPlayers[pid] = {
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        seatIndex: p.seatIndex,
        colorHex: p.colorHex,
        handCount: p.hand.length,
        score: p.score,
        roundsWon: p.roundsWon,
        dominosCount: p.dominosCount,
        tilesPlayed: p.tilesPlayed,
        passesCount: p.passesCount,
      };
    }

    const ends = getChainEnds(s.chain);

    const publicData: DominoPublicViewData = {
      settings: s.settings,
      phase: s.phase,
      roundNumber: s.roundNumber,
      turnNumber: s.turnNumber,
      turnOrder: s.turnOrder,
      activePlayerIndex: s.activePlayerIndex,
      activePlayerId: getActivePlayerId(s),
      players: publicPlayers,
      chain: s.chain,
      leftEnd: ends ? ends.leftEnd : null,
      rightEnd: ends ? ends.rightEnd : null,
      boneyardCount: s.boneyard.length,
      consecutivePasses: s.consecutivePasses,
      lastPlay: s.lastPlay,
      lastCallout: s.lastCallout,
      lastRoundSummary: s.lastRoundSummary,
      winnerId: s.winnerId,
      lastEvent: s.lastEvent,
      eventLog: s.eventLog,
    };

    return {
      gameId: "domino3d" as GameId,
      phase: s.phase,
      round: Math.max(1, s.roundNumber),
      stateVersion: ctx.stateVersion,
      publicData: publicData as unknown as Record<string, unknown>,
    };
  },

  getPlayerView(
    ctx: GameContext<DominoGameState, DominoSettings>,
    playerId: string
  ): PrivatePlayerGameView {
    const s = ctx.state;
    const pObj = ctx.players.find((p) => p.id === playerId);
    const player = s.players[playerId];
    const isMyTurn = s.phase === "PLAYING" && getActivePlayerId(s) === playerId;

    if (!player) {
      const emptyPriv: DominoPrivateViewData = {
        myPlayerId: playerId,
        mySeatIndex: 0,
        isMyTurn: false,
        hand: [],
        tileHints: {},
        canDraw: false,
        canPass: false,
        hasPlayableTile: false,
      };
      return {
        playerId,
        isHost: Boolean(pObj?.isHost),
        privateData: emptyPriv as unknown as Record<string, unknown>,
        allowedActions: s.phase === "FINISHED" ? ["REMATCH"] : [],
      };
    }

    const tileHints: Record<string, DominoTileHint> = {};
    let hasPlayable = false;
    for (const tile of player.hand) {
      const hint = evaluateTileHint(tile, s.chain);
      tileHints[tile.id] = hint;
      if (hint.playable) hasPlayable = true;
    }

    const canDraw = isMyTurn && !hasPlayable && s.boneyard.length > 0;
    const canPass = isMyTurn && !hasPlayable && s.boneyard.length === 0;

    const allowedActions: string[] = [];
    if (s.phase === "FINISHED") {
      allowedActions.push("REMATCH");
    } else if (isMyTurn) {
      if (hasPlayable) allowedActions.push("PLAY_TILE");
      if (canDraw) allowedActions.push("DRAW_TILE");
      if (canPass) allowedActions.push("PASS_TURN");
    }

    const privateData: DominoPrivateViewData = {
      myPlayerId: playerId,
      mySeatIndex: player.seatIndex,
      isMyTurn,
      hand: player.hand.map((t) => ({ ...t })),
      tileHints,
      canDraw,
      canPass,
      hasPlayableTile: hasPlayable,
    };

    return {
      playerId,
      isHost: Boolean(pObj?.isHost),
      privateData: privateData as unknown as Record<string, unknown>,
      allowedActions,
    };
  },

  checkFinished(
    ctx: GameContext<DominoGameState, DominoSettings>
  ): GameEndResult | null {
    const s = ctx.state;
    if (s.phase !== "FINISHED" || !s.winnerId) return null;

    const winner = s.players[s.winnerId];
    const scoreboard = s.turnOrder
      .map((pid) => {
        const p = s.players[pid];
        return {
          id: pid,
          label: p.name,
          score: p.score,
        };
      })
      .sort((a, b) => b.score - a.score);

    return {
      isFinished: true,
      winner: {
        players: [s.winnerId],
        summary: `👑 ${winner?.name ?? "الفائز"} ربح الدومينو المغربي (${winner?.score ?? 0} نقطة)!`,
      },
      scoreboard,
    };
  },
};
