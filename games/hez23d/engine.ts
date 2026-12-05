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
import { decideHez2BotAction, HEZ2_BOT_NAMES } from "./ai";
import {
  canPlayCard,
  countSuitsInHand,
  createMoroccanDeck,
  evaluateHez2CardHint,
  isValidCartaSuit,
  nextRng,
  pickStartingDiscardCard,
  shuffleWithRng,
  sortHandForDisplay,
} from "./deck";
import {
  CartaCard,
  CartaSuit,
  Hez2Action,
  Hez2CalloutKind,
  Hez2CardHint,
  Hez2GameState,
  Hez2PlayerState,
  Hez2PrivateViewData,
  Hez2PublicPlayer,
  Hez2PublicViewData,
  Hez2Settings,
  SEAT_COLORS,
  SUIT_META,
} from "./types";

export const DEFAULT_HEZ2_SETTINGS: Hez2Settings = {
  targetPlayers: 2,
  targetWins: 1,
  botFill: true,
  botDifficulty: "SMART",
  gameStyle: "CLASSIC",
};

const INITIAL_HAND_SIZE = 5;

function stepSeat(index: number, delta: number, totalSeats: number): number {
  return (((index + delta) % totalSeats) + totalSeats) % totalSeats;
}

function cloneState(s: Hez2GameState): Hez2GameState {
  return JSON.parse(JSON.stringify(s)) as Hez2GameState;
}

function drawRngFloat(state: Hez2GameState): number {
  const [nextState, val] = nextRng(state.rngState);
  state.rngState = nextState;
  return val;
}

function getActivePlayerId(state: Hez2GameState): string {
  return state.turnOrder[state.activePlayerIndex];
}

function getTopCard(state: Hez2GameState): CartaCard {
  return state.discardPile[state.discardPile.length - 1];
}

function pushEvent(
  state: Hez2GameState,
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
  state: Hez2GameState,
  kind: Hez2CalloutKind,
  titleAr: string,
  subtitleAr: string,
  accentHex: string,
  extra?: {
    playerId?: string;
    stackCount?: number;
    suit?: CartaSuit;
  }
) {
  const nextSeq = (state.lastCallout?.seq ?? 0) + 1;
  state.lastCallout = {
    seq: nextSeq,
    kind,
    titleAr,
    subtitleAr,
    accentHex,
    playerId: extra?.playerId,
    stackCount: extra?.stackCount,
    suit: extra?.suit,
  };
}

/**
 * Draw up to `count` cards from `state.deck`, automatically reshuffling the discard pile
 * (keeping the top card) whenever the draw deck runs dry.
 * Guarantees exact 40-card conservation at every step!
 */
function drawCardsWithReshuffle(
  state: Hez2GameState,
  count: number
): { drawn: CartaCard[]; reshuffled: boolean } {
  const drawn: CartaCard[] = [];
  let reshuffled = false;

  for (let i = 0; i < count; i++) {
    if (state.deck.length === 0) {
      if (state.discardPile.length > 1) {
        const top = state.discardPile[state.discardPile.length - 1];
        const recycled = state.discardPile.slice(0, -1);
        const rng = () => drawRngFloat(state);
        state.deck = shuffleWithRng(recycled, rng);
        state.discardPile = [top];
        reshuffled = true;
      } else {
        // Every other card is currently in players' hands — stop gracefully!
        break;
      }
    }

    const card = state.deck.shift();
    if (!card) break;
    drawn.push(card);
  }

  return { drawn, reshuffled };
}

function startNewRound(state: Hez2GameState, isInitial: boolean) {
  const rng = () => drawRngFloat(state);
  const shuffled = shuffleWithRng(createMoroccanDeck(), rng);

  state.roundNumber += 1;
  state.pendingDraw = 0;
  state.turnDirection = 1;

  // Deal 5 cards to each player in turn order starting from starterIndex
  const n = state.turnOrder.length;
  for (let offset = 0; offset < n; offset++) {
    const pid = state.turnOrder[(state.starterIndex + offset) % n];
    const dealt = shuffled.splice(0, INITIAL_HAND_SIZE);
    state.players[pid].hand = sortHandForDisplay(dealt);
  }

  // Flip 1 clean non-special starting card onto the discard pile
  const { startCard, remainingDeck } = pickStartingDiscardCard(
    shuffled,
    state.settings.gameStyle
  );
  state.discardPile = [startCard];
  state.deck = remainingDeck;
  state.activeSuit = startCard.suit;
  state.activePlayerIndex = state.starterIndex;

  const firstPlayer = state.players[getActivePlayerId(state)];
  const suitMeta = SUIT_META[startCard.suit];

  if (isInitial) {
    state.lastEvent = {
      seq: 1,
      kind: "GAME_START",
      textAr: `🃏 بدات هز 2 الملكية! البداية بـ ${startCard.rank} ${suitMeta.emoji} — دور ${firstPlayer.name}.`,
      actorId: firstPlayer.id,
    };
    state.eventLog = [{ seq: 1, textAr: state.lastEvent.textAr }];
  } else {
    pushEvent(
      state,
      "NEW_ROUND",
      `🔄 جولة #${state.roundNumber} بدات بـ ${startCard.rank} ${suitMeta.emoji} — دور ${firstPlayer.name}.`,
      firstPlayer.id
    );
  }
}

function normalizeSettings(raw?: Partial<Hez2Settings>): Hez2Settings {
  const tp =
    raw?.targetPlayers === 3 || raw?.targetPlayers === 4
      ? raw.targetPlayers
      : 2;
  const tw = raw?.targetWins === 3 ? 3 : 1;
  return {
    targetPlayers: tp,
    targetWins: tw,
    botFill:
      typeof raw?.botFill === "boolean"
        ? raw.botFill
        : DEFAULT_HEZ2_SETTINGS.botFill,
    botDifficulty:
      raw?.botDifficulty === "GRANDMASTER" ? "GRANDMASTER" : "SMART",
    gameStyle: raw?.gameStyle === "NAR_CHAOS" ? "NAR_CHAOS" : "CLASSIC",
    seed:
      typeof raw?.seed === "number" && Number.isFinite(raw.seed)
        ? raw.seed | 0
        : undefined,
  };
}

function createFreshState(
  players: Player[],
  rawSettings?: Partial<Hez2Settings>
): Hez2GameState {
  const settings = normalizeSettings(rawSettings);
  const seed =
    typeof settings.seed === "number"
      ? settings.seed | 0
      : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;

  const humans = players.filter((p) => p.status !== "LEFT").slice(0, 4);

  let seatCount: 2 | 3 | 4 = settings.targetPlayers;
  if (humans.length >= 2 && !settings.botFill) {
    seatCount = Math.min(4, Math.max(2, humans.length)) as 2 | 3 | 4;
  } else {
    seatCount = Math.min(4, Math.max(2, humans.length, settings.targetPlayers)) as
      | 2
      | 3
      | 4;
  }

  const playersMap: Record<string, Hez2PlayerState> = {};
  const turnOrder: string[] = [];

  humans.forEach((p, idx) => {
    playersMap[p.id] = {
      id: p.id,
      name: p.nickname,
      isBot: false,
      seatIndex: idx,
      colorHex: SEAT_COLORS[idx % SEAT_COLORS.length],
      hand: [],
      wins: 0,
      cardsPlayed: 0,
      twosDropped: 0,
      skipsLanded: 0,
      sevensPlayed: 0,
      cardsDrawn: 0,
    };
    turnOrder.push(p.id);
  });

  let botIdx = 0;
  while (turnOrder.length < seatCount) {
    const seatIndex = turnOrder.length;
    const botId = `bot_hez2_${botIdx + 1}`;
    const botName = HEZ2_BOT_NAMES[botIdx % HEZ2_BOT_NAMES.length];
    botIdx += 1;

    playersMap[botId] = {
      id: botId,
      name: botName,
      isBot: true,
      seatIndex,
      colorHex: SEAT_COLORS[seatIndex % SEAT_COLORS.length],
      hand: [],
      wins: 0,
      cardsPlayed: 0,
      twosDropped: 0,
      skipsLanded: 0,
      sevensPlayed: 0,
      cardsDrawn: 0,
    };
    turnOrder.push(botId);
  }

  const effectiveSettings: Hez2Settings = {
    ...settings,
    targetPlayers: seatCount,
  };

  const state: Hez2GameState = {
    settings: effectiveSettings,
    rngState: (seed ^ 0x9e3779b9) | 0,
    phase: "PLAYING",
    roundNumber: 0,
    turnNumber: 0,
    turnOrder,
    turnDirection: 1,
    starterIndex: 0,
    activePlayerIndex: 0,
    players: playersMap,
    deck: [],
    discardPile: [],
    activeSuit: "dheb",
    pendingDraw: 0,
    lastPlay: null,
    lastCallout: null,
    winnerPlayerId: null,
    lastEvent: { seq: 0, kind: "INIT", textAr: "" },
    eventLog: [],
  };

  startNewRound(state, true);
  return state;
}

function fail(
  state: Hez2GameState,
  error: string
): TransitionResult<Hez2GameState> {
  return {
    success: false,
    newState: state,
    newPhase: state.phase,
    error,
  };
}

function ok(state: Hez2GameState): TransitionResult<Hez2GameState> {
  return {
    success: true,
    newState: state,
    newPhase: state.phase,
    newRound: Math.max(1, state.roundNumber),
  };
}

function applyPlayCard(
  originalState: Hez2GameState,
  actorPlayerId: string,
  cardId: string,
  chosenSuit?: CartaSuit
): TransitionResult<Hez2GameState> {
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

  const card = actor.hand[cardIdx];
  const topCard = getTopCard(state);
  if (!topCard) {
    return fail(state, "الطابلة خاوية بشكل غير متوقع.");
  }

  if (!canPlayCard(card, topCard, state.activeSuit, state.pendingDraw)) {
    if (state.pendingDraw > 0) {
      return fail(
        state,
        `كاينة سلسلة هز +${state.pendingDraw}! تقدر تلعب غير ورقة 2 أو تهز ${state.pendingDraw} أوراق.`
      );
    }
    return fail(
      state,
      "خاصك تلعب نفس اللون أو نفس الرقم أو ورقة 7 (بدل اللون)!"
    );
  }

  if (
    card.rank === 7 &&
    chosenSuit !== undefined &&
    !isValidCartaSuit(chosenSuit)
  ) {
    return fail(state, "اللون المختار غير صالح.");
  }

  // Remove card from hand and place on top of discard pile
  const [playedCard] = actor.hand.splice(cardIdx, 1);
  state.discardPile.push(playedCard);
  actor.cardsPlayed += 1;
  state.turnNumber += 1;

  const n = state.turnOrder.length;
  const playSeq = (state.lastPlay?.seq ?? 0) + 1;
  const effectiveSuit: CartaSuit =
    playedCard.rank === 7
      ? chosenSuit && isValidCartaSuit(chosenSuit)
        ? chosenSuit
        : playedCard.suit
      : playedCard.suit;

  // Immediate Round Win when actor empties their hand!
  if (actor.hand.length === 0) {
    if (playedCard.rank === 2) actor.twosDropped += 1;
    if (playedCard.rank === 1) actor.skipsLanded += 1;
    if (playedCard.rank === 7) actor.sevensPlayed += 1;

    state.activeSuit = effectiveSuit;
    state.pendingDraw = 0;
    actor.wins += 1;

    state.lastPlay = {
      seq: playSeq,
      kind: "PLAY",
      playerId: actor.id,
      playerName: actor.name,
      seatIndex: actor.seatIndex,
      card: playedCard,
      chosenSuit: playedCard.rank === 7 ? effectiveSuit : undefined,
      pendingDrawAfter: 0,
    };

    if (actor.wins >= state.settings.targetWins) {
      state.phase = "FINISHED";
      state.winnerPlayerId = actor.id;
      pushCallout(
        state,
        "ROUND_WIN",
        `👑 ${actor.name} ربح هز 2!`,
        `خوّى يدو كاملين و ربح الماتش (${actor.wins}/${state.settings.targetWins})!`,
        "#fbbf24",
        { playerId: actor.id }
      );
      pushEvent(
        state,
        "VICTORY",
        `👑 ${actor.name} خوّى يدو و ربح هز 2 الملكية!`,
        actor.id
      );
      return ok(state);
    }

    // Multi-round match: award round win and deal next round!
    pushCallout(
      state,
      "ROUND_WIN",
      `🏆 ${actor.name} ربح الجولة #${state.roundNumber}!`,
      `النتيجة: ${actor.wins}/${state.settings.targetWins} — جولة جديدة جاية!`,
      "#10b981",
      { playerId: actor.id }
    );
    pushEvent(
      state,
      "ROUND_WIN",
      `🏆 ${actor.name} ربح الجولة #${state.roundNumber} (${actor.wins}/${state.settings.targetWins})!`,
      actor.id
    );

    state.starterIndex = (state.starterIndex + 1) % n;
    startNewRound(state, false);
    return ok(state);
  }

  // Round continues — apply authentic Moroccan Carta special powers!
  let skippedPlayerId: string | undefined;
  let skippedPlayerName: string | undefined;
  let reversedDirection = false;
  let extraTurnGranted = false;
  const isNarChaos = state.settings.gameStyle === "NAR_CHAOS";

  if (playedCard.rank === 2) {
    // 2 = HEZ 2 (+2 stackable -> +4 -> +6 -> +8!)
    state.pendingDraw += 2;
    state.activeSuit = playedCard.suit;
    actor.twosDropped += 1;
    state.activePlayerIndex = stepSeat(
      state.activePlayerIndex,
      state.turnDirection,
      n
    );

    const isChain = state.pendingDraw > 2;
    const titleAr = isChain
      ? `🔥🔥 سلسلة هز +${state.pendingDraw}!`
      : `💥 هز 2 (+2)!`;
    const nextName = state.players[getActivePlayerId(state)]?.name ?? "الخصم";
    const subtitleAr = isChain
      ? `${actor.name} ردّها بـ 2! دابا ${nextName} يا يردّ بـ 2 يا يهز ${state.pendingDraw} أوراق!`
      : `${actor.name} ضرب 2! دابا ${nextName} يا يردّ بـ 2 يا يهز 2 أوراق!`;

    pushCallout(
      state,
      isChain ? "HEZ_CHAIN" : "HEZ_TWO",
      titleAr,
      subtitleAr,
      isChain ? "#ef4444" : "#f97316",
      { playerId: actor.id, stackCount: state.pendingDraw }
    );
    pushEvent(state, isChain ? "HEZ_CHAIN" : "HEZ_TWO", `${titleAr} ${subtitleAr}`, actor.id);
  } else if (playedCard.rank === 1) {
    // 1 = SEKET / SKIP next player! (In 2P 1v1, gives actor immediate extra turn!)
    state.activeSuit = playedCard.suit;
    actor.skipsLanded += 1;

    const skippedIdx = stepSeat(state.activePlayerIndex, state.turnDirection, n);
    const skippedPlayer = state.players[state.turnOrder[skippedIdx]];
    skippedPlayerId = skippedPlayer?.id;
    skippedPlayerName = skippedPlayer?.name;

    state.activePlayerIndex = stepSeat(
      state.activePlayerIndex,
      state.turnDirection * 2,
      n
    );

    const subtitleAr =
      n === 2
        ? `${actor.name} سكّت ${skippedPlayerName ?? "الخصم"} و كيعاود يلعب مباشرة!`
        : `${actor.name} سكّت ${skippedPlayerName ?? "اللاعب الجاي"}!`;
    pushCallout(state, "SKIP_ONE", "⛔ سكت!", subtitleAr, "#38bdf8", {
      playerId: actor.id,
    });
    pushEvent(state, "SKIP_ONE", `⛔ ${subtitleAr}`, actor.id);
  } else if (playedCard.rank === 7) {
    // 7 = BEDDEL / WILD SUIT CHANGER!
    state.activeSuit = effectiveSuit;
    actor.sevensPlayed += 1;
    state.activePlayerIndex = stepSeat(
      state.activePlayerIndex,
      state.turnDirection,
      n
    );

    const meta = SUIT_META[effectiveSuit];
    const titleAr = `🎨 بدل اللون ← ${meta.emoji} ${meta.nameAr}!`;
    const subtitleAr = `${actor.name} حطّ 7 و بدّل اللون لـ ${meta.nameAr}!`;
    pushCallout(state, "SUIT_CHANGE", titleAr, subtitleAr, meta.glowHex, {
      playerId: actor.id,
      suit: effectiveSuit,
    });
    pushEvent(state, "SUIT_CHANGE", `${titleAr}`, actor.id);
  } else if (isNarChaos && playedCard.rank === 10) {
    // NAR_CHAOS 10 = QALB DOUR (Reverse Direction! In 2P acts as an instant turn bounce!)
    state.activeSuit = playedCard.suit;
    state.turnDirection = state.turnDirection === 1 ? -1 : 1;
    reversedDirection = true;

    if (n === 2) {
      extraTurnGranted = true;
      // Same player keeps turn in 2P 1v1 Reverse!
    } else {
      state.activePlayerIndex = stepSeat(
        state.activePlayerIndex,
        state.turnDirection,
        n
      );
    }

    const subtitleAr =
      n === 2
        ? `${actor.name} قلب الدور بالصوطا (10) و كيعاود يلعب!`
        : `${actor.name} قلب اتجاه اللعب بالصوطا (10)!`;
    pushCallout(state, "REVERSE_TEN", "🔄 قلب الدور!", subtitleAr, "#c084fc", {
      playerId: actor.id,
    });
    pushEvent(state, "REVERSE_TEN", `🔄 ${subtitleAr}`, actor.id);
  } else if (isNarChaos && playedCard.rank === 12) {
    // NAR_CHAOS 12 = REY EXTRA TURN (Play Again immediately!)
    state.activeSuit = playedCard.suit;
    extraTurnGranted = true;
    // activePlayerIndex remains unchanged!

    const subtitleAr = `${actor.name} ضرب الراي (12) و ربح رمية إضافية مباشرة!`;
    pushCallout(
      state,
      "DOUBLE_TWELVE",
      "⚡ الراي — عاود لعب!",
      subtitleAr,
      "#fbbf24",
      { playerId: actor.id }
    );
    pushEvent(state, "DOUBLE_TWELVE", `⚡ ${subtitleAr}`, actor.id);
  } else {
    // Normal card
    state.activeSuit = playedCard.suit;
    state.activePlayerIndex = stepSeat(
      state.activePlayerIndex,
      state.turnDirection,
      n
    );

    const meta = SUIT_META[playedCard.suit];
    pushEvent(
      state,
      "PLAY_CARD",
      `🃏 ${actor.name} لعب ${playedCard.rank} ${meta.emoji} ${meta.nameAr}.`,
      actor.id
    );
  }

  // Last Card alert when actor drops down to 1 card left (don't overwrite dramatic power callout)
  const hadPowerCallout =
    playedCard.rank === 2 ||
    playedCard.rank === 1 ||
    playedCard.rank === 7 ||
    (isNarChaos && (playedCard.rank === 10 || playedCard.rank === 12));
  if (actor.hand.length === 1 && !hadPowerCallout) {
    pushCallout(
      state,
      "LAST_CARD",
      `🔥 ${actor.name}: باقية ورقة وحدة!`,
      `انتبهو! ${actor.name} قريب يربح الجولة!`,
      "#f59e0b",
      { playerId: actor.id }
    );
  }

  state.lastPlay = {
    seq: playSeq,
    kind: "PLAY",
    playerId: actor.id,
    playerName: actor.name,
    seatIndex: actor.seatIndex,
    card: playedCard,
    chosenSuit: playedCard.rank === 7 ? effectiveSuit : undefined,
    pendingDrawAfter: state.pendingDraw,
    skippedPlayerId,
    skippedPlayerName,
    reversedDirection,
    extraTurnGranted,
  };

  return ok(state);
}

function applyDrawCard(
  originalState: Hez2GameState,
  actorPlayerId: string
): TransitionResult<Hez2GameState> {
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

  const wasHezPenalty = state.pendingDraw > 0;
  const requestedCount = wasHezPenalty ? state.pendingDraw : 1;
  const { drawn, reshuffled } = drawCardsWithReshuffle(state, requestedCount);

  actor.hand = sortHandForDisplay([...actor.hand, ...drawn]);
  actor.cardsDrawn += drawn.length;
  state.pendingDraw = 0;
  state.turnNumber += 1;

  const n = state.turnOrder.length;
  state.activePlayerIndex = stepSeat(
    state.activePlayerIndex,
    state.turnDirection,
    n
  );

  const playSeq = (state.lastPlay?.seq ?? 0) + 1;
  state.lastPlay = {
    seq: playSeq,
    kind: "DRAW",
    playerId: actor.id,
    playerName: actor.name,
    seatIndex: actor.seatIndex,
    drawnCount: drawn.length,
    pendingDrawAfter: 0,
    triggeredReshuffle: reshuffled,
  };

  if (wasHezPenalty) {
    const titleAr = `🃏 هزّ ${drawn.length} أوراق!`;
    const subtitleAr = `${actor.name} ما ردّش بـ 2 و هزّ ${drawn.length} أوراق من المكدس!`;
    pushCallout(state, "HEZ_FORCED_DRAW", titleAr, subtitleAr, "#f43f5e", {
      playerId: actor.id,
      stackCount: drawn.length,
    });
    pushEvent(state, "HEZ_FORCED_DRAW", `${titleAr} ${subtitleAr}`, actor.id);
  } else {
    pushEvent(
      state,
      "DRAW_CARD",
      drawn.length > 0
        ? `🃏 ${actor.name} هزّ ورقة من المكدس.`
        : `🃏 المكدس خاوي — ${actor.name} دوّز الدور.`,
      actor.id
    );
  }

  if (reshuffled && !wasHezPenalty) {
    pushCallout(
      state,
      "RESHUFFLE",
      "🔄 تخلّط المكدس!",
      "أوراق الطابلة ترجّعو و تخلّطو من جديد.",
      "#10b981"
    );
  }

  return ok(state);
}

export const Hez23DEngine: GameDefinition<
  Hez2GameState,
  Hez2Action,
  Hez2Settings
> = {
  id: "hez23d" as GameId,
  slug: "hez2-3d",
  version: 1,
  displayNameKey: "games.hez23d.name",
  shortDescriptionKey: "games.hez23d.description",
  minPlayers: 1,
  maxPlayers: 4,
  capabilities: [
    "MULTI_PHONE",
    "ONE_PHONE",
    "HYBRID",
    "SHARED_SCREEN",
    "SCORES",
  ],
  defaultSettings: DEFAULT_HEZ2_SETTINGS,

  validateSetup(players: Player[], _settings: Hez2Settings): ValidationResult {
    const active = players.filter((p) => p.status !== "LEFT");
    if (active.length < 1) {
      return { isValid: false, errors: ["خاص على الأقل لاعب واحد للبدء!"] };
    }
    if (active.length > 4) {
      return {
        isValid: false,
        errors: ["هز 2 الملكية تستوعب حتى 4 لاعبين كحد أقصى!"],
      };
    }
    return { isValid: true };
  },

  createInitialState(
    players: Player[],
    settings: Hez2Settings
  ): Hez2GameState {
    return createFreshState(players, settings);
  },

  start(
    ctx: GameContext<Hez2GameState, Hez2Settings>
  ): TransitionResult<Hez2GameState> {
    const fresh = createFreshState(ctx.players, ctx.settings);
    return {
      success: true,
      newState: fresh,
      newPhase: fresh.phase,
      newRound: 1,
    };
  },

  handleAction(
    ctx: GameContext<Hez2GameState, Hez2Settings>,
    actorPlayerId: string,
    action: Hez2Action
  ): TransitionResult<Hez2GameState> {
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
        const botAction = decideHez2BotAction(state, activeId);
        if (botAction.type === "PLAY_CARD") {
          return applyPlayCard(
            state,
            activeId,
            botAction.cardId,
            botAction.chosenSuit
          );
        }
        return applyDrawCard(state, activeId);
      }
      // Idempotent no-op when a human is active
      return ok(state);
    }

    if (action.type === "PLAY_CARD") {
      return applyPlayCard(
        state,
        actorPlayerId,
        action.cardId,
        action.chosenSuit
      );
    }

    if (action.type === "DRAW_CARD") {
      return applyDrawCard(state, actorPlayerId);
    }

    return fail(state, "إجراء غير مدعوم.");
  },

  getPublicView(
    ctx: GameContext<Hez2GameState, Hez2Settings>
  ): PublicGameView {
    const s = ctx.state;
    const publicPlayers: Record<string, Hez2PublicPlayer> = {};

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
        wins: p.wins,
        cardsPlayed: p.cardsPlayed,
        twosDropped: p.twosDropped,
        skipsLanded: p.skipsLanded,
        sevensPlayed: p.sevensPlayed,
        cardsDrawn: p.cardsDrawn,
      };
    }

    const topCard = getTopCard(s);
    const discardPreview = s.discardPile.slice(-5).map((c) => ({ ...c }));

    const publicData: Hez2PublicViewData = {
      settings: s.settings,
      phase: s.phase,
      roundNumber: s.roundNumber,
      turnNumber: s.turnNumber,
      turnOrder: s.turnOrder,
      turnDirection: s.turnDirection,
      activePlayerIndex: s.activePlayerIndex,
      activePlayerId: getActivePlayerId(s),
      players: publicPlayers,
      deckCount: s.deck.length,
      discardCount: s.discardPile.length,
      topCard: { ...topCard },
      discardPreview,
      activeSuit: s.activeSuit,
      pendingDraw: s.pendingDraw,
      lastPlay: s.lastPlay,
      lastCallout: s.lastCallout,
      winnerPlayerId: s.winnerPlayerId,
      lastEvent: s.lastEvent,
      eventLog: s.eventLog,
    };

    return {
      gameId: "hez23d" as GameId,
      phase: s.phase,
      round: Math.max(1, s.roundNumber),
      stateVersion: ctx.stateVersion,
      publicData: publicData as unknown as Record<string, unknown>,
    };
  },

  getPlayerView(
    ctx: GameContext<Hez2GameState, Hez2Settings>,
    playerId: string
  ): PrivatePlayerGameView {
    const s = ctx.state;
    const pObj = ctx.players.find((p) => p.id === playerId);
    const player = s.players[playerId];
    const isMyTurn = s.phase === "PLAYING" && getActivePlayerId(s) === playerId;
    const drawCount = s.pendingDraw > 0 ? s.pendingDraw : 1;

    if (!player) {
      const emptyPriv: Hez2PrivateViewData = {
        myPlayerId: playerId,
        mySeatIndex: 0,
        isMyTurn: false,
        hand: [],
        cardHints: {},
        hasPlayableCard: false,
        drawCount,
        suitCounts: { dheb: 0, syouf: 0, kissan: 0, gourz: 0 },
      };
      return {
        playerId,
        isHost: Boolean(pObj?.isHost),
        privateData: emptyPriv as unknown as Record<string, unknown>,
        allowedActions: s.phase === "FINISHED" ? ["REMATCH"] : [],
      };
    }

    const topCard = getTopCard(s);
    const cardHints: Record<string, Hez2CardHint> = {};
    let hasPlayableCard = false;

    for (const card of player.hand) {
      const hint = evaluateHez2CardHint(
        card,
        topCard,
        s.activeSuit,
        s.pendingDraw,
        s.settings.gameStyle
      );
      cardHints[card.id] = hint;
      if (hint.playable) {
        hasPlayableCard = true;
      }
    }

    const allowedActions: string[] = [];
    if (s.phase === "FINISHED") {
      allowedActions.push("REMATCH");
    } else if (isMyTurn) {
      if (hasPlayableCard) {
        allowedActions.push("PLAY_CARD");
      }
      allowedActions.push("DRAW_CARD");
    }

    const privateData: Hez2PrivateViewData = {
      myPlayerId: playerId,
      mySeatIndex: player.seatIndex,
      isMyTurn,
      hand: player.hand.map((c) => ({ ...c })),
      cardHints,
      hasPlayableCard,
      drawCount,
      suitCounts: countSuitsInHand(player.hand),
    };

    return {
      playerId,
      isHost: Boolean(pObj?.isHost),
      privateData: privateData as unknown as Record<string, unknown>,
      allowedActions,
    };
  },

  checkFinished(
    ctx: GameContext<Hez2GameState, Hez2Settings>
  ): GameEndResult | null {
    const s = ctx.state;
    if (s.phase !== "FINISHED" || !s.winnerPlayerId) return null;

    const winner = s.players[s.winnerPlayerId];
    const scoreboard = s.turnOrder
      .map((pid) => {
        const p = s.players[pid];
        return {
          id: pid,
          label: p.name,
          score: p.wins,
        };
      })
      .sort((a, b) => b.score - a.score);

    return {
      isFinished: true,
      winner: {
        players: [s.winnerPlayerId],
        summary: `👑 ${winner?.name ?? "البطل"} ربح هز 2 الملكية!`,
      },
      scoreboard,
    };
  },
};
