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
import { decideRondaBotAction, RONDA_BOT_NAMES } from "./ai";
import {
  createEmptySeenCounts,
  createMoroccanDeck,
  dealInitialDistinctTableCards,
  detectHandAnnouncement,
  evaluateCardHint,
  getAnnouncementPoints,
  getEstePoints,
  getEsteStealPoints,
  getMissaPoints,
  getTableCaptureChain,
  nextRng,
  shuffleWithRng,
} from "./deck";
import {
  CartaCard,
  RANK_LABEL_AR,
  RONDA_GAME_STYLE_META,
  RondaAction,
  RondaAnnouncement,
  RondaCalloutBanner,
  RondaCalloutKind,
  RondaCardHint,
  RondaGameState,
  RondaGameStyle,
  RondaPlayerState,
  RondaPrivateViewData,
  RondaPublicPlayer,
  RondaPublicViewData,
  RondaSettings,
  RondaTeamId,
  SEAT_COLORS,
  SUIT_META,
  TEAM_PALETTE,
} from "./types";

export const DEFAULT_RONDA_SETTINGS: RondaSettings = {
  targetPlayers: 2,
  targetScore: 21,
  gameStyle: "CLASSIC",
  botFill: true,
  botDifficulty: "SMART",
};

function cloneState(s: RondaGameState): RondaGameState {
  return JSON.parse(JSON.stringify(s)) as RondaGameState;
}

function drawRngFloat(state: RondaGameState): number {
  const [nextState, val] = nextRng(state.rngState);
  state.rngState = nextState;
  return val;
}

function getActivePlayerId(state: RondaGameState): string {
  return state.turnOrder[state.activePlayerIndex];
}

function getTeamLabel(state: RondaGameState, teamId: RondaTeamId): string {
  if (state.turnOrder.length === 2) {
    const member = state.turnOrder
      .map((id) => state.players[id])
      .find((p) => p.teamId === teamId);
    return member?.name ?? TEAM_PALETTE[teamId].nameAr;
  }
  return TEAM_PALETTE[teamId].nameAr;
}

function pushEvent(
  state: RondaGameState,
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
  state: RondaGameState,
  kind: RondaCalloutKind,
  titleAr: string,
  subtitleAr: string,
  points: number,
  teamId: RondaTeamId,
  playerId?: string
) {
  const nextSeq = (state.lastCallout?.seq ?? 0) + 1;
  state.lastCallout = {
    seq: nextSeq,
    kind,
    titleAr,
    subtitleAr,
    points,
    teamId,
    playerId,
  };
}

function markCardSeen(state: RondaGameState, card: CartaCard) {
  state.seenRankCounts[card.rank] = (state.seenRankCounts[card.rank] ?? 0) + 1;
}

function areAllHandsEmpty(state: RondaGameState): boolean {
  return state.turnOrder.every(
    (pid) => (state.players[pid]?.hand.length ?? 0) === 0
  );
}

function countAllCardsInHands(state: RondaGameState): number {
  let sum = 0;
  for (const pid of state.turnOrder) {
    sum += state.players[pid]?.hand.length ?? 0;
  }
  return sum;
}

function checkImmediateVictory(
  state: RondaGameState,
  priorityTeam: RondaTeamId
): boolean {
  const target = state.settings.targetScore;
  const otherTeam: RondaTeamId = priorityTeam === "A" ? "B" : "A";

  if (state.scores[priorityTeam] >= target && state.scores[priorityTeam] > state.scores[otherTeam]) {
    state.phase = "FINISHED";
    state.winnerTeam = priorityTeam;
    pushEvent(
      state,
      "VICTORY",
      `👑 ${getTeamLabel(state, priorityTeam)} ربح الماتش بـ ${state.scores[priorityTeam]} نقطة!`
    );
    return true;
  }

  if (state.scores[otherTeam] >= target && state.scores[otherTeam] > state.scores[priorityTeam]) {
    state.phase = "FINISHED";
    state.winnerTeam = otherTeam;
    pushEvent(
      state,
      "VICTORY",
      `👑 ${getTeamLabel(state, otherTeam)} ربح الماتش بـ ${state.scores[otherTeam]} نقطة!`
    );
    return true;
  }

  if (
    state.scores[priorityTeam] >= target &&
    state.scores[priorityTeam] === state.scores[otherTeam]
  ) {
    // If reached during mid-round (e.g., equal Ronda tie at targetScore), priorityTeam breaks tie only if ahead;
    // keep playing so there's always a clear winner!
    return false;
  }

  return false;
}

/**
 * Deal 3 cards to each player starting left of dealer, then evaluate Ronda & Tringa announcements.
 */
function dealThreeCardsAndScoreAnnouncements(state: RondaGameState): boolean {
  const n = state.turnOrder.length;
  state.dealNumber += 1;

  for (let offset = 1; offset <= n; offset++) {
    const pid = state.turnOrder[(state.dealerIndex + offset) % n];
    const player = state.players[pid];
    const dealt = state.deck.splice(0, 3);
    player.hand = dealt;
  }

  // Evaluate Ronda / Tringa across all players
  type RawAnn = {
    player: RondaPlayerState;
    kind: "RONDA" | "TRINGA";
    rank: CartaCard["rank"];
    basePoints: number;
    strength: number;
  };

  const rawAnns: RawAnn[] = [];
  const style = state.settings.gameStyle;
  for (let offset = 1; offset <= n; offset++) {
    const pid = state.turnOrder[(state.dealerIndex + offset) % n];
    const player = state.players[pid];
    const detected = detectHandAnnouncement(player.hand);
    if (detected) {
      rawAnns.push({
        player,
        kind: detected.kind,
        rank: detected.rank,
        basePoints: getAnnouncementPoints(detected.kind, style),
        strength: (detected.kind === "TRINGA" ? 100 : 0) + detected.rank,
      });
    }
  }

  if (rawAnns.length === 0) {
    state.lastAnnouncements = [];
    return false;
  }

  const teamAAnns = rawAnns.filter((a) => a.player.teamId === "A");
  const teamBAnns = rawAnns.filter((a) => a.player.teamId === "B");

  const bestA = teamAAnns.reduce((m, a) => Math.max(m, a.strength), -1);
  const bestB = teamBAnns.reduce((m, a) => Math.max(m, a.strength), -1);

  const announcements: RondaAnnouncement[] = [];
  let topWinnerAnn: RondaAnnouncement | null = null;

  for (const raw of rawAnns) {
    const isTeamA = raw.player.teamId === "A";
    const teamWins =
      (isTeamA && bestA >= bestB) || (!isTeamA && bestB >= bestA);
    const pts = teamWins ? raw.basePoints : 0;

    if (pts > 0) {
      state.scores[raw.player.teamId] += pts;
      if (raw.kind === "TRINGA") {
        raw.player.tringasCount += 1;
      } else {
        raw.player.rondasCount += 1;
      }
    }

    const ann: RondaAnnouncement = {
      playerId: raw.player.id,
      playerName: raw.player.name,
      teamId: raw.player.teamId,
      kind: raw.kind,
      rank: raw.rank,
      pointsAwarded: pts,
      wonComparison: teamWins,
    };
    announcements.push(ann);

    if (
      pts > 0 &&
      (!topWinnerAnn ||
        (ann.kind === "TRINGA" ? 100 : 0) + ann.rank >
          (topWinnerAnn.kind === "TRINGA" ? 100 : 0) + topWinnerAnn.rank)
    ) {
      topWinnerAnn = ann;
    }
  }

  state.lastAnnouncements = announcements;

  if (topWinnerAnn) {
    const rankName = RANK_LABEL_AR[topWinnerAnn.rank];
    const isTringa = topWinnerAnn.kind === "TRINGA";
    const totalPtsForWinner = announcements
      .filter((a) => a.teamId === topWinnerAnn!.teamId)
      .reduce((s, a) => s + a.pointsAwarded, 0);

    const titleAr = isTringa
      ? `👑 ترينكا (+${totalPtsForWinner})!`
      : `🔥 روندا (+${totalPtsForWinner})!`;
    const subtitleAr =
      bestA > 0 && bestB > 0 && bestA === bestB
        ? `تعادل في الروندا (${topWinnerAnn.rank}) — كل فريق ربح نقطة!`
        : bestA > 0 && bestB > 0
          ? `${topWinnerAnn.playerName} غلب بـ ${isTringa ? "ترينكا" : "روندا"} ${rankName} (${topWinnerAnn.rank})!`
          : `${topWinnerAnn.playerName} عندو ${isTringa ? "ترينكا" : "روندا"} ${rankName} (${topWinnerAnn.rank})!`;

    pushCallout(
      state,
      isTringa ? "TRINGA" : "RONDA",
      titleAr,
      subtitleAr,
      totalPtsForWinner,
      topWinnerAnn.teamId,
      topWinnerAnn.playerId
    );
    pushEvent(state, isTringa ? "TRINGA" : "RONDA", `${titleAr} ${subtitleAr}`, topWinnerAnn.playerId);

    return checkImmediateVictory(state, topWinnerAnn.teamId);
  }

  return false;
}

/**
 * Start a fresh 40-card deck round: shuffle 40 cards, deal 4 distinct-rank cards to table,
 * deal 3 cards to each player, and score Ronda/Tringa announcements.
 */
function startNewDeckRound(state: RondaGameState, isInitial: boolean) {
  const rng = () => drawRngFloat(state);
  const shuffled = shuffleWithRng(createMoroccanDeck(), rng);
  const { tableCards, remainingDeck } = dealInitialDistinctTableCards(shuffled, rng);

  state.deckRound += 1;
  state.dealNumber = 0;
  state.deck = remainingDeck;
  state.tableCards = tableCards;
  state.capturedCards = { A: [], B: [] };
  state.lastCaptureTeam = null;
  state.lastCapturePlayerId = null;
  state.esteWindow = null;
  state.seenRankCounts = createEmptySeenCounts();
  for (const c of tableCards) {
    markCardSeen(state, c);
  }

  // Active player starts left of dealer
  state.activePlayerIndex = (state.dealerIndex + 1) % state.turnOrder.length;

  const firstPlayer = state.players[getActivePlayerId(state)];
  if (isInitial) {
    state.lastEvent = {
      seq: 1,
      kind: "GAME_START",
      textAr: `🃏 بدات روندا رويال! دور ${firstPlayer.name}.`,
      actorId: firstPlayer.id,
    };
    state.eventLog = [{ seq: 1, textAr: state.lastEvent.textAr }];
  } else {
    pushEvent(
      state,
      "NEW_DECK_ROUND",
      `🔄 جولة جديدة #${state.deckRound} (40 ورقة) — دور ${firstPlayer.name}.`,
      firstPlayer.id
    );
  }

  dealThreeCardsAndScoreAnnouncements(state);
}

function normalizeSettings(raw?: Partial<RondaSettings>): RondaSettings {
  const gameStyle: RondaGameStyle =
    raw?.gameStyle === "ROYAL_STAKES" || raw?.gameStyle === "ESTE_KNOCKOUT"
      ? raw.gameStyle
      : "CLASSIC";

  const defaultScore = RONDA_GAME_STYLE_META[gameStyle].defaultTargetScore;
  const targetScore: 11 | 21 | 41 =
    raw?.targetScore === 11 || raw?.targetScore === 21 || raw?.targetScore === 41
      ? raw.targetScore
      : defaultScore;

  return {
    targetPlayers: raw?.targetPlayers === 4 ? 4 : 2,
    targetScore,
    gameStyle,
    botFill: typeof raw?.botFill === "boolean" ? raw.botFill : DEFAULT_RONDA_SETTINGS.botFill,
    botDifficulty:
      raw?.botDifficulty === "GRANDMASTER" ? "GRANDMASTER" : "SMART",
    seed:
      typeof raw?.seed === "number" && Number.isFinite(raw.seed)
        ? raw.seed | 0
        : undefined,
  };
}

function createFreshState(
  players: Player[],
  rawSettings?: Partial<RondaSettings>
): RondaGameState {
  const settings = normalizeSettings(rawSettings);

  const seed =
    typeof settings.seed === "number"
      ? settings.seed | 0
      : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;

  const humans = players.filter((p) => p.status !== "LEFT").slice(0, 4);

  // Determine seat count:
  // - If 3 or 4 humans, always 4 seats (2v2 partnership)
  // - If 1 human, fill with bots to targetPlayers (2 or 4) for instant solo play
  // - If 2 humans, use 4 seats if targetPlayers===4 && botFill!==false, else 2 seats (1v1)
  let seatCount: 2 | 4 = settings.targetPlayers;
  if (humans.length >= 3) {
    seatCount = 4;
  } else if (humans.length === 2 && settings.targetPlayers === 4 && !settings.botFill) {
    seatCount = 2;
  }

  const playersMap: Record<string, RondaPlayerState> = {};
  const turnOrder: string[] = [];

  humans.forEach((p, idx) => {
    const seatIndex = idx;
    const teamId: RondaTeamId = seatIndex % 2 === 0 ? "A" : "B";
    playersMap[p.id] = {
      id: p.id,
      name: p.nickname,
      isBot: false,
      seatIndex,
      teamId,
      colorHex: SEAT_COLORS[seatIndex % SEAT_COLORS.length],
      hand: [],
      cardsCaptured: 0,
      rondasCount: 0,
      tringasCount: 0,
      estesCount: 0,
      missasCount: 0,
    };
    turnOrder.push(p.id);
  });

  let botIdx = 0;
  while (turnOrder.length < seatCount) {
    const seatIndex = turnOrder.length;
    const teamId: RondaTeamId = seatIndex % 2 === 0 ? "A" : "B";
    const botId = `bot_ronda_${botIdx + 1}`;
    const botName = RONDA_BOT_NAMES[botIdx % RONDA_BOT_NAMES.length];
    botIdx += 1;

    playersMap[botId] = {
      id: botId,
      name: botName,
      isBot: true,
      seatIndex,
      teamId,
      colorHex: SEAT_COLORS[seatIndex % SEAT_COLORS.length],
      hand: [],
      cardsCaptured: 0,
      rondasCount: 0,
      tringasCount: 0,
      estesCount: 0,
      missasCount: 0,
    };
    turnOrder.push(botId);
  }

  const effectiveSettings: RondaSettings = {
    ...settings,
    targetPlayers: seatCount,
  };

  const state: RondaGameState = {
    settings: effectiveSettings,
    rngState: (seed ^ 0x9e3779b9) | 0,
    phase: "PLAYING",
    deckRound: 0,
    dealNumber: 0,
    turnNumber: 0,
    turnOrder,
    // Dealer starts as the last seat so seat 0 (first human) plays first!
    dealerIndex: seatCount - 1,
    activePlayerIndex: 0,
    players: playersMap,
    deck: [],
    tableCards: [],
    capturedCards: { A: [], B: [] },
    scores: { A: 0, B: 0 },
    lastCaptureTeam: null,
    lastCapturePlayerId: null,
    esteWindow: null,
    seenRankCounts: createEmptySeenCounts(),
    lastPlay: null,
    lastAnnouncements: [],
    lastCallout: null,
    lastRoundSummary: null,
    winnerTeam: null,
    lastEvent: { seq: 0, kind: "INIT", textAr: "" },
    eventLog: [],
  };

  startNewDeckRound(state, true);
  return state;
}

function fail(
  state: RondaGameState,
  error: string
): TransitionResult<RondaGameState> {
  return {
    success: false,
    newState: state,
    newPhase: state.phase,
    error,
  };
}

function ok(state: RondaGameState): TransitionResult<RondaGameState> {
  return {
    success: true,
    newState: state,
    newPhase: state.phase,
    newRound: Math.max(1, state.deckRound),
  };
}

function applyPlayCard(
  originalState: RondaGameState,
  actorPlayerId: string,
  cardId: string
): TransitionResult<RondaGameState> {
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

  const cardIdx = actor.hand.findIndex((c) => c.id === cardId);
  if (cardIdx < 0) {
    return fail(state, "هاد الورقة ما كايناش فيديك!");
  }

  const [playedCard] = actor.hand.splice(cardIdx, 1);
  markCardSeen(state, playedCard);
  state.turnNumber += 1;

  const isVeryLastCardOfDeck =
    state.deck.length === 0 && areAllHandsEmpty(state);

  const capturedFromTable = getTableCaptureChain(
    state.tableCards,
    playedCard.rank
  );
  const isCapture = capturedFromTable.length > 0;

  let esteLevel: 0 | 1 | 2 | 3 = 0;
  let estePoints = 0;
  let esteSteal = 0;
  let isMissa = false;
  let missaPoints = 0;
  const gameStyle = state.settings.gameStyle;
  const opponentTeam: RondaTeamId = actor.teamId === "A" ? "B" : "A";

  if (isCapture) {
    // Check Este level 1 (capturing immediately previous player's drop) or level 3 (capturing 3rd card after Double Este!)
    if (
      state.esteWindow &&
      state.esteWindow.rank === playedCard.rank &&
      (state.esteWindow.nextLevel === 1 || state.esteWindow.nextLevel === 3)
    ) {
      esteLevel = state.esteWindow.nextLevel;
      estePoints = getEstePoints(esteLevel, gameStyle);
      esteSteal = getEsteStealPoints(esteLevel, gameStyle);
      state.scores[actor.teamId] += estePoints;
      if (esteSteal > 0) {
        state.scores[opponentTeam] = Math.max(0, state.scores[opponentTeam] - esteSteal);
      }
      actor.estesCount += 1;
    }

    // Remove captured cards from table and add played + captured to team pile
    const capturedIds = new Set(capturedFromTable.map((c) => c.id));
    state.tableCards = state.tableCards.filter((c) => !capturedIds.has(c.id));
    const totalCapturedBatch = [playedCard, ...capturedFromTable];
    state.capturedCards[actor.teamId].push(...totalCapturedBatch);
    actor.cardsCaptured += totalCapturedBatch.length;
    state.lastCaptureTeam = actor.teamId;
    state.lastCapturePlayerId = actor.id;

    // Check Missa (swept every card off the table, except very last card of deck)
    if (state.tableCards.length === 0 && !isVeryLastCardOfDeck) {
      isMissa = true;
      missaPoints = getMissaPoints(gameStyle);
      state.scores[actor.teamId] += missaPoints;
      actor.missasCount += 1;
    }

    // Update Este window for next turn:
    // If this was Este level 1, next player can immediately counter-este with the 3rd copy for Double Este!
    if (esteLevel === 1) {
      state.esteWindow = {
        rank: playedCard.rank,
        nextLevel: 2,
        byPlayerId: actor.id,
      };
    } else {
      state.esteWindow = null;
    }
  } else {
    // No match on table — check if this is an immediate Double Este counter!
    if (
      state.esteWindow &&
      state.esteWindow.rank === playedCard.rank &&
      state.esteWindow.nextLevel === 2
    ) {
      esteLevel = 2;
      estePoints = getEstePoints(2, gameStyle);
      esteSteal = getEsteStealPoints(2, gameStyle);
      state.scores[actor.teamId] += estePoints;
      if (esteSteal > 0) {
        state.scores[opponentTeam] = Math.max(0, state.scores[opponentTeam] - esteSteal);
      }
      actor.estesCount += 1;
      state.tableCards.push(playedCard);
      // Next player holding the 4th copy can capture this card for Triple Este!
      state.esteWindow = {
        rank: playedCard.rank,
        nextLevel: 3,
        byPlayerId: actor.id,
      };
    } else {
      // Normal drop onto the table — opens Este window for the immediately next player
      state.tableCards.push(playedCard);
      state.esteWindow = {
        rank: playedCard.rank,
        nextLevel: 1,
        byPlayerId: actor.id,
      };
    }
  }

  const playSeq = (state.lastPlay?.seq ?? 0) + 1;
  state.lastPlay = {
    seq: playSeq,
    playerId: actor.id,
    playerName: actor.name,
    teamId: actor.teamId,
    seatIndex: actor.seatIndex,
    card: playedCard,
    capturedCards: capturedFromTable,
    isCapture,
    esteLevel,
    estePoints,
    isMissa,
    missaPoints,
  };

  // Dramatic callout banners & event log
  const suitEmoji = SUIT_META[playedCard.suit].emoji;
  const rankLabel = `${playedCard.rank} ${suitEmoji}`;
  const stealText = esteSteal > 0 ? ` و سرق -${esteSteal} من الخصم` : "";

  if (esteLevel === 3) {
    const titleAr = `💥 تريبل إيستي (+${estePoints})!`;
    const subtitleAr = `${actor.name} فجّر الطابلة بتريبل إيستي على ${rankLabel}${stealText}!`;
    pushCallout(state, "TRIPLE_ESTE", titleAr, subtitleAr, estePoints + missaPoints, actor.teamId, actor.id);
    pushEvent(state, "TRIPLE_ESTE", `${titleAr} ${subtitleAr}`, actor.id);
  } else if (esteLevel === 2) {
    const titleAr = `🔥 دوبل إيستي (+${estePoints})!`;
    const subtitleAr = `${actor.name} ردّها فالحين بدوبل إيستي على ${rankLabel}${stealText}!`;
    pushCallout(state, "DOUBLE_ESTE", titleAr, subtitleAr, estePoints, actor.teamId, actor.id);
    pushEvent(state, "DOUBLE_ESTE", `${titleAr} ${subtitleAr}`, actor.id);
  } else if (esteLevel === 1 && isMissa) {
    const totalCombo = estePoints + missaPoints;
    const titleAr = `🔥 إيستي + ميسا (+${totalCombo})!`;
    const subtitleAr = `${actor.name} ضرب إيستي و مسح الطابلة كاملة بـ ${rankLabel}${stealText}!`;
    pushCallout(state, "ESTE", titleAr, subtitleAr, totalCombo, actor.teamId, actor.id);
    pushEvent(state, "ESTE_MISSA", `${titleAr} ${subtitleAr}`, actor.id);
  } else if (esteLevel === 1) {
    const titleAr = `🔥 إيستي (+${estePoints})!`;
    const subtitleAr = `${actor.name} كلاه فالحين بـ ${rankLabel}${stealText}!`;
    pushCallout(state, "ESTE", titleAr, subtitleAr, estePoints, actor.teamId, actor.id);
    pushEvent(state, "ESTE", `${titleAr} ${subtitleAr}`, actor.id);
  } else if (isMissa) {
    const titleAr = `✨ ميسا (+${missaPoints})!`;
    const subtitleAr = `${actor.name} مسح الطابلة كاملة بـ ${rankLabel}!`;
    pushCallout(state, "MISSA", titleAr, subtitleAr, missaPoints, actor.teamId, actor.id);
    pushEvent(state, "MISSA", `${titleAr} ${subtitleAr}`, actor.id);
  } else if (isCapture) {
    const totalWon = capturedFromTable.length + 1;
    pushEvent(
      state,
      "CAPTURE",
      `🃏 ${actor.name} لعب ${rankLabel} و كلا ${totalWon} أوراق!`,
      actor.id
    );
  } else {
    pushEvent(
      state,
      "DROP",
      `🃏 ${actor.name} حطّ ${rankLabel} فوق الطابلة.`,
      actor.id
    );
  }

  // Immediate victory check (e.g. Este or Missa reached targetScore!)
  if (checkImmediateVictory(state, actor.teamId)) {
    return ok(state);
  }

  // Advance turn
  state.activePlayerIndex = (state.activePlayerIndex + 1) % state.turnOrder.length;

  // Check if all players have emptied their 3-card hands
  if (areAllHandsEmpty(state)) {
    if (state.deck.length > 0) {
      // Deal next 3 cards to each player & score Ronda/Tringa
      state.esteWindow = null;
      dealThreeCardsAndScoreAnnouncements(state);
      return ok(state);
    }

    // END OF 40-CARD DECK!
    // Remaining table cards go to the last team that made a capture
    const sweepTeam: RondaTeamId = state.lastCaptureTeam ?? actor.teamId;
    if (state.tableCards.length > 0) {
      const leftoverCount = state.tableCards.length;
      state.capturedCards[sweepTeam].push(...state.tableCards);
      if (state.lastCapturePlayerId && state.players[state.lastCapturePlayerId]) {
        state.players[state.lastCapturePlayerId].cardsCaptured += leftoverCount;
      }
      state.tableCards = [];
    }

    // Cards Bonus (الكارطة): any side with > 20 captured cards earns +(cards - 20)
    const cardsA = state.capturedCards.A.length;
    const cardsB = state.capturedCards.B.length;
    let bonusTeam: RondaTeamId | null = null;
    let bonusPoints = 0;

    if (cardsA > 20) {
      bonusTeam = "A";
      bonusPoints = cardsA - 20;
      state.scores.A += bonusPoints;
    } else if (cardsB > 20) {
      bonusTeam = "B";
      bonusPoints = cardsB - 20;
      state.scores.B += bonusPoints;
    }

    state.lastRoundSummary = {
      deckRound: state.deckRound,
      cardsA,
      cardsB,
      bonusTeam,
      bonusPoints,
      scoreA: state.scores.A,
      scoreB: state.scores.B,
    };

    if (bonusTeam && bonusPoints > 0) {
      const winnerLabel = getTeamLabel(state, bonusTeam);
      const titleAr = `🃏 الكارطة (+${bonusPoints})!`;
      const subtitleAr = `${winnerLabel} جمع ${bonusTeam === "A" ? cardsA : cardsB} ورقة و ربح +${bonusPoints} نقطة!`;
      pushCallout(state, "CARDS_BONUS", titleAr, subtitleAr, bonusPoints, bonusTeam);
      pushEvent(state, "CARDS_BONUS", `${titleAr} ${subtitleAr}`);
    } else {
      pushEvent(
        state,
        "CARDS_TIE",
        `⚖️ تعادل في الأوراق (20 مقابل 20) — لا بونوس فهاد الجولة!`
      );
    }

    // Check targetScore after end-of-deck bonus
    const target = state.settings.targetScore;
    if (
      (state.scores.A >= target || state.scores.B >= target) &&
      state.scores.A !== state.scores.B
    ) {
      const winnerTeam: RondaTeamId = state.scores.A > state.scores.B ? "A" : "B";
      state.phase = "FINISHED";
      state.winnerTeam = winnerTeam;
      pushEvent(
        state,
        "VICTORY",
        `👑 ${getTeamLabel(state, winnerTeam)} ربح روندا رويال (${state.scores.A} - ${state.scores.B})!`
      );
      return ok(state);
    }

    // Nobody won yet (or tied at target) -> rotate dealer and deal fresh 40-card deck!
    state.dealerIndex = (state.dealerIndex + 1) % state.turnOrder.length;
    startNewDeckRound(state, false);
  }

  return ok(state);
}

export const Ronda3DEngine: GameDefinition<
  RondaGameState,
  RondaAction,
  RondaSettings
> = {
  id: "ronda3d" as GameId,
  slug: "ronda-3d",
  version: 1,
  displayNameKey: "games.ronda3d.name",
  shortDescriptionKey: "games.ronda3d.description",
  minPlayers: 1,
  maxPlayers: 4,
  capabilities: [
    "MULTI_PHONE",
    "ONE_PHONE",
    "HYBRID",
    "SHARED_SCREEN",
    "TEAM_MODE",
    "SCORES",
  ],
  defaultSettings: DEFAULT_RONDA_SETTINGS,

  validateSetup(players: Player[], _settings: RondaSettings): ValidationResult {
    const active = players.filter((p) => p.status !== "LEFT");
    if (active.length < 1) {
      return { isValid: false, errors: ["خاص على الأقل لاعب واحد للبدء!"] };
    }
    if (active.length > 4) {
      return {
        isValid: false,
        errors: ["روندا رويال تستوعب حتى 4 لاعبين كحد أقصى!"],
      };
    }
    return { isValid: true };
  },

  createInitialState(
    players: Player[],
    settings: RondaSettings
  ): RondaGameState {
    return createFreshState(players, settings);
  },

  start(
    ctx: GameContext<RondaGameState, RondaSettings>
  ): TransitionResult<RondaGameState> {
    const fresh = createFreshState(ctx.players, ctx.settings);
    return {
      success: true,
      newState: fresh,
      newPhase: fresh.phase,
      newRound: 1,
    };
  },

  handleAction(
    ctx: GameContext<RondaGameState, RondaSettings>,
    actorPlayerId: string,
    action: RondaAction
  ): TransitionResult<RondaGameState> {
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
        const botAction = decideRondaBotAction(state, activeId);
        if (botAction && botAction.type === "PLAY_CARD") {
          return applyPlayCard(state, activeId, botAction.cardId);
        }
      }
      // Idempotent no-op when a human is active
      return ok(state);
    }

    if (action.type === "PLAY_CARD") {
      return applyPlayCard(state, actorPlayerId, action.cardId);
    }

    return fail(state, "إجراء غير مدعوم.");
  },

  getPublicView(
    ctx: GameContext<RondaGameState, RondaSettings>
  ): PublicGameView {
    const s = ctx.state;
    const publicPlayers: Record<string, RondaPublicPlayer> = {};

    for (const pid of s.turnOrder) {
      const p = s.players[pid];
      if (!p) continue;
      publicPlayers[pid] = {
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        seatIndex: p.seatIndex,
        teamId: p.teamId,
        colorHex: p.colorHex,
        handCount: p.hand.length,
        cardsCaptured: p.cardsCaptured,
        rondasCount: p.rondasCount,
        tringasCount: p.tringasCount,
        estesCount: p.estesCount,
        missasCount: p.missasCount,
      };
    }

    const publicData: RondaPublicViewData = {
      settings: s.settings,
      gameStyle: s.settings.gameStyle,
      phase: s.phase,
      deckRound: s.deckRound,
      dealNumber: s.dealNumber,
      turnNumber: s.turnNumber,
      turnOrder: s.turnOrder,
      dealerIndex: s.dealerIndex,
      activePlayerIndex: s.activePlayerIndex,
      activePlayerId: getActivePlayerId(s),
      players: publicPlayers,
      deckCount: s.deck.length,
      tableCards: s.tableCards,
      capturedCounts: {
        A: s.capturedCards.A.length,
        B: s.capturedCards.B.length,
      },
      scores: { ...s.scores },
      esteWindow: s.esteWindow,
      lastPlay: s.lastPlay,
      lastAnnouncements: s.lastAnnouncements,
      lastCallout: s.lastCallout,
      lastRoundSummary: s.lastRoundSummary,
      winnerTeam: s.winnerTeam,
      lastEvent: s.lastEvent,
      eventLog: s.eventLog,
    };

    return {
      gameId: "ronda3d" as GameId,
      phase: s.phase,
      round: Math.max(1, s.deckRound),
      stateVersion: ctx.stateVersion,
      publicData: publicData as unknown as Record<string, unknown>,
    };
  },

  getPlayerView(
    ctx: GameContext<RondaGameState, RondaSettings>,
    playerId: string
  ): PrivatePlayerGameView {
    const s = ctx.state;
    const pObj = ctx.players.find((p) => p.id === playerId);
    const player = s.players[playerId];
    const isMyTurn = s.phase === "PLAYING" && getActivePlayerId(s) === playerId;

    if (!player) {
      const emptyPriv: RondaPrivateViewData = {
        myPlayerId: playerId,
        myTeamId: null,
        mySeatIndex: 0,
        isMyTurn: false,
        hand: [],
        cardHints: {},
      };
      return {
        playerId,
        isHost: Boolean(pObj?.isHost),
        privateData: emptyPriv as unknown as Record<string, unknown>,
        allowedActions: s.phase === "FINISHED" ? ["REMATCH"] : [],
      };
    }

    const totalInHands = countAllCardsInHands(s);
    const isVeryLastCardOfDeck = s.deck.length === 0 && totalInHands === 1;

    const cardHints: Record<string, RondaCardHint> = {};
    for (const card of player.hand) {
      cardHints[card.id] = evaluateCardHint(
        card,
        s.tableCards,
        s.esteWindow,
        isVeryLastCardOfDeck,
        s.settings.gameStyle
      );
    }

    const allowedActions: string[] = [];
    if (s.phase === "FINISHED") {
      allowedActions.push("REMATCH");
    } else if (isMyTurn) {
      allowedActions.push("PLAY_CARD");
    }

    const privateData: RondaPrivateViewData = {
      myPlayerId: playerId,
      myTeamId: player.teamId,
      mySeatIndex: player.seatIndex,
      isMyTurn,
      hand: player.hand.map((c) => ({ ...c })),
      cardHints,
    };

    return {
      playerId,
      isHost: Boolean(pObj?.isHost),
      myTeam: player.teamId,
      privateData: privateData as unknown as Record<string, unknown>,
      allowedActions,
    };
  },

  checkFinished(
    ctx: GameContext<RondaGameState, RondaSettings>
  ): GameEndResult | null {
    const s = ctx.state;
    if (s.phase !== "FINISHED" || !s.winnerTeam) return null;

    const winningPlayers = s.turnOrder.filter(
      (pid) => s.players[pid].teamId === s.winnerTeam
    );

    const scoreboard = s.turnOrder
      .map((pid) => {
        const p = s.players[pid];
        return {
          id: pid,
          label: p.name,
          score: s.scores[p.teamId],
        };
      })
      .sort((a, b) => b.score - a.score);

    return {
      isFinished: true,
      winner: {
        team: s.winnerTeam,
        players: winningPlayers,
        summary: `👑 ${getTeamLabel(s, s.winnerTeam)} ربح روندا رويال (${s.scores.A} - ${s.scores.B})!`,
      },
      scoreboard,
    };
  },
};
