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
import { decideRamiBotAction, RAMI_BOT_NAMES } from "./ai";
import {
  calculateHandDeadwood,
  canPlayerDrawDiscard,
  createRamiDeck,
  findBestMeldsInHand,
  findLayoffOptionsForHand,
  formatRamiCardShort,
  shuffleWithRng,
  validateLayoff,
  validateMeld,
} from "./rules";
import {
  RAMI_EMOTES,
  RAMI_SEAT_COLORS,
  RamiAction,
  RamiCalloutKind,
  RamiCard,
  RamiEmote,
  RamiGameState,
  RamiMoveKind,
  RamiPlayerState,
  RamiPrivateViewData,
  RamiPublicPlayer,
  RamiPublicViewData,
  RamiRoundPlayerBreakdown,
  RamiRoundSummary,
  RamiSettings,
  RamiTableMeld,
  ValidatedMeld,
} from "./types";

export const DEFAULT_RAMI_SETTINGS: RamiSettings = {
  openingThreshold: 71,
  escalatingThreshold: false,
  targetPlayers: 4,
  targetRounds: 1,
  botFill: true,
  botDifficulty: "SMART",
};

function normalizeSettings(raw?: Partial<RamiSettings>): RamiSettings {
  const threshold = raw?.openingThreshold === 51 ? 51 : 71;
  const tp =
    raw?.targetPlayers === 2 || raw?.targetPlayers === 3 || raw?.targetPlayers === 4
      ? raw.targetPlayers
      : 4;
  const tr = raw?.targetRounds === 3 ? 3 : 1;
  return {
    openingThreshold: threshold,
    escalatingThreshold: Boolean(raw?.escalatingThreshold),
    targetPlayers: tp,
    targetRounds: tr,
    botFill: raw?.botFill ?? true,
    botDifficulty: raw?.botDifficulty === "GRANDMASTER" ? "GRANDMASTER" : "SMART",
  };
}

function cloneState(s: RamiGameState): RamiGameState {
  return JSON.parse(JSON.stringify(s)) as RamiGameState;
}

function getActivePlayerId(state: RamiGameState): string {
  return state.turnOrder[state.activePlayerIndex];
}

function pushEvent(
  state: RamiGameState,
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

function pushMove(
  state: RamiGameState,
  actorId: string,
  kind: RamiMoveKind,
  cards: RamiCard[],
  textAr: string,
  opts?: { meldId?: string; points?: number }
) {
  const seq = (state.lastMove?.seq ?? 0) + 1;
  state.lastMove = {
    seq,
    actorId,
    kind,
    cards: cards.map((c) => ({ ...c })),
    meldId: opts?.meldId,
    points: opts?.points,
    textAr,
  };
}

function pushCallout(
  state: RamiGameState,
  kind: RamiCalloutKind,
  titleAr: string,
  subtitleAr: string,
  actorId: string,
  points?: number
) {
  const seq = (state.lastCallout?.seq ?? 0) + 1;
  state.lastCallout = {
    seq,
    kind,
    titleAr,
    subtitleAr,
    actorId,
    points,
  };
}

function dealNewRound(state: RamiGameState) {
  const fullDeck = createRamiDeck(); // 108 cards
  const [shuffled, nextRngState] = shuffleWithRng(fullDeck, state.rngState);
  state.rngState = nextRngState;

  let cursor = 0;
  for (const pid of state.turnOrder) {
    const p = state.players[pid];
    p.hand = shuffled.slice(cursor, cursor + 14);
    cursor += 14;
    p.hasOpened = false;
    p.openedThisTurn = false;
    p.openingScore = 0;
  }

  // Flip 1 card face-up to start the Discard Pile (الطابلة)
  const firstDiscard = shuffled[cursor++];
  state.discardPile = [firstDiscard];
  // Remaining cards form the Stock Pile (المكدس)
  state.stock = shuffled.slice(cursor);
  state.tableMelds = [];
  state.currentThreshold = state.settings.openingThreshold;
  state.highestOpeningScore = 0;
  state.activePlayerIndex = (state.dealerIndex + 1) % state.turnOrder.length;
  state.turnStep = "DRAW";
  state.turnNumber = 1;
  state.phase = "PLAYING";

  const activeName = state.players[getActivePlayerId(state)]?.name ?? "اللاعب";
  pushEvent(
    state,
    "DEAL",
    `🃏 الجولة ${state.roundNumber}: توزعو 14 ورقة لكل لاعب — دور ${activeName} باش يسحب!`,
    getActivePlayerId(state)
  );
}

/**
 * Finishes the current round (either by a player emptying their hand -> RAMI / RAMI SEC,
 * or rare stalemate when both stock and discard are exhausted).
 */
function finalizeRound(
  state: RamiGameState,
  winnerId: string,
  isRamiSec: boolean,
  isStalemate: boolean
) {
  const winner = state.players[winnerId];
  if (winner) {
    winner.roundsWon += 1;
    if (isRamiSec) winner.ramiSecCount += 1;
  }

  const breakdown: RamiRoundPlayerBreakdown[] = [];
  for (const pid of state.turnOrder) {
    const p = state.players[pid];
    const isWinner = pid === winnerId;
    const rawDeadwood = isWinner && !isStalemate ? 0 : calculateHandDeadwood(p.hand);
    const roundPenalty =
      isWinner && !isStalemate ? 0 : isRamiSec ? rawDeadwood * 2 : rawDeadwood;

    p.totalPenalty += roundPenalty;
    breakdown.push({
      playerId: pid,
      name: p.name,
      roundPenalty,
      totalPenalty: p.totalPenalty,
      hasOpened: p.hasOpened,
      remainingCards: p.hand.map((c) => ({ ...c })),
      isWinner,
    });
  }

  breakdown.sort((a, b) => a.roundPenalty - b.roundPenalty);

  const summary: RamiRoundSummary = {
    roundNumber: state.roundNumber,
    winnerId,
    winnerName: winner?.name ?? "اللاعب",
    isRamiSec,
    isStalemate,
    breakdown,
  };

  state.lastRoundSummary = summary;
  state.roundHistory.push(summary);

  if (isRamiSec) {
    pushCallout(
      state,
      "RAMI_SEC",
      "🔥 رامي سيك! ×2",
      `${winner?.name ?? "اللاعب"} سالا أوراقو فـ ضربة وحدة! الكخطية مضاعفة ×2!`,
      winnerId
    );
    pushEvent(
      state,
      "RAMI_SEC",
      `🔥 رامي سيك! ${winner?.name ?? "اللاعب"} ربح الجولة بضربة وحدة (×2 كخطية على الخصوم)!`,
      winnerId
    );
  } else if (isStalemate) {
    pushCallout(
      state,
      "RAMI",
      "🃏 سالا المكدس!",
      `${winner?.name ?? "اللاعب"} عندو أقل نقط فـ يدو و ربح الجولة!`,
      winnerId
    );
    pushEvent(
      state,
      "STALEMATE",
      `🃏 المكدس سالا! ${winner?.name ?? "اللاعب"} ربح الجولة بأقل نقط.`,
      winnerId
    );
  } else {
    pushCallout(
      state,
      "RAMI",
      "👑 رامي! RAMI!",
      `${winner?.name ?? "اللاعب"} مسح يدو و ربح الجولة ${state.roundNumber}!`,
      winnerId
    );
    pushEvent(
      state,
      "RAMI",
      `👑 رامي! ${winner?.name ?? "اللاعب"} ربح الجولة ${state.roundNumber}!`,
      winnerId
    );
  }

  // Check if match is finished
  if (state.roundNumber >= state.settings.targetRounds) {
    state.phase = "FINISHED";
    // Lowest total penalty wins; tie-breaker: most rounds won, then round winner
    const sorted = [...state.turnOrder].sort((a, b) => {
      const pa = state.players[a];
      const pb = state.players[b];
      if (pa.totalPenalty !== pb.totalPenalty) {
        return pa.totalPenalty - pb.totalPenalty;
      }
      if (pa.roundsWon !== pb.roundsWon) {
        return pb.roundsWon - pa.roundsWon;
      }
      return a === winnerId ? -1 : b === winnerId ? 1 : 0;
    });
    state.winnerId = sorted[0];
    const champ = state.players[state.winnerId];
    pushEvent(
      state,
      "VICTORY",
      `🏆 ${champ.name} بطل رامي 71 المغربي (${champ.totalPenalty} ن كخطية)!`,
      champ.id
    );
  } else {
    state.phase = "ROUND_END";
  }
}

function advanceTurn(state: RamiGameState) {
  const prevId = getActivePlayerId(state);
  if (state.players[prevId]) {
    state.players[prevId].openedThisTurn = false;
  }
  state.activePlayerIndex = (state.activePlayerIndex + 1) % state.turnOrder.length;
  state.turnStep = "DRAW";
  state.turnNumber += 1;
}

function handleEmptyHandCheck(state: RamiGameState, actorId: string): boolean {
  const player = state.players[actorId];
  if (!player || player.hand.length > 0) return false;
  const isRamiSec = player.openedThisTurn;
  pushMove(
    state,
    actorId,
    isRamiSec ? "RAMI_SEC" : "RAMI",
    [],
    isRamiSec
      ? `🔥 ${player.name} دار رامي سيك!`
      : `👑 ${player.name} قال رامي!`
  );
  finalizeRound(state, actorId, isRamiSec, false);
  return true;
}

function createFreshMatchState(
  players: Player[],
  settings: RamiSettings,
  seed: number
): RamiGameState {
  const activeHumans = players.filter((p) => p.status !== "LEFT").slice(0, 4);
  const desiredCount = Math.max(
    2,
    Math.min(4, Math.max(settings.targetPlayers, activeHumans.length))
  );

  const ramiPlayers: Record<string, RamiPlayerState> = {};
  const turnOrder: string[] = [];

  for (let i = 0; i < activeHumans.length; i++) {
    const h = activeHumans[i];
    turnOrder.push(h.id);
    ramiPlayers[h.id] = {
      id: h.id,
      name: h.nickname,
      isBot: false,
      seatIndex: i,
      colorHex: RAMI_SEAT_COLORS[i % RAMI_SEAT_COLORS.length],
      hand: [],
      hasOpened: false,
      openedThisTurn: false,
      openingScore: 0,
      totalPenalty: 0,
      roundsWon: 0,
      meldsLaidCount: 0,
      layoffsCount: 0,
      ramiSecCount: 0,
    };
  }

  let botIdx = 0;
  while (turnOrder.length < desiredCount && settings.botFill) {
    const seatIndex = turnOrder.length;
    const botId = `bot-rami-${seatIndex + 1}`;
    const botName = RAMI_BOT_NAMES[botIdx % RAMI_BOT_NAMES.length];
    botIdx++;
    turnOrder.push(botId);
    ramiPlayers[botId] = {
      id: botId,
      name: botName,
      isBot: true,
      seatIndex,
      colorHex: RAMI_SEAT_COLORS[seatIndex % RAMI_SEAT_COLORS.length],
      hand: [],
      hasOpened: false,
      openedThisTurn: false,
      openingScore: 0,
      totalPenalty: 0,
      roundsWon: 0,
      meldsLaidCount: 0,
      layoffsCount: 0,
      ramiSecCount: 0,
    };
  }

  const state: RamiGameState = {
    settings: { ...settings, targetPlayers: turnOrder.length as 2 | 3 | 4 },
    phase: "PLAYING",
    roundNumber: 1,
    turnNumber: 1,
    turnOrder,
    dealerIndex: 0,
    activePlayerIndex: 1 % turnOrder.length,
    turnStep: "DRAW",
    currentThreshold: settings.openingThreshold,
    highestOpeningScore: 0,
    players: ramiPlayers,
    stock: [],
    discardPile: [],
    tableMelds: [],
    nextMeldSeq: 1,
    rngState: seed >>> 0,
    lastMove: null,
    lastCallout: null,
    lastEmote: null,
    lastRoundSummary: null,
    roundHistory: [],
    winnerId: null,
    lastEvent: {
      seq: 0,
      kind: "INIT",
      textAr: "🃏 مرحباً بكم فـ رامي 71 المغربي!",
    },
    eventLog: [],
  };

  dealNewRound(state);
  return state;
}

function executeActionOnState(
  state: RamiGameState,
  actorId: string,
  action: RamiAction
): { ok: true } | { ok: false; error: string } {
  // Emotes can be sent anytime by any seated player
  if (action.type === "SEND_EMOTE") {
    const sender = state.players[actorId];
    if (!sender) return { ok: false, error: "اللاعب غير موجود" };
    if (!RAMI_EMOTES.includes(action.emote)) {
      return { ok: false, error: "تفاعل غير صالح" };
    }
    const seq = (state.lastEmote?.seq ?? 0) + 1;
    state.lastEmote = {
      seq,
      actorId,
      actorName: sender.name,
      emote: action.emote,
    };
    return { ok: true };
  }

  if (action.type === "NEXT_ROUND") {
    if (state.phase !== "ROUND_END") {
      return { ok: false, error: "الجولة مازال ما سالاتش!" };
    }
    state.roundNumber += 1;
    state.dealerIndex = (state.dealerIndex + 1) % state.turnOrder.length;
    dealNewRound(state);
    return { ok: true };
  }

  if (state.phase !== "PLAYING") {
    return { ok: false, error: "الماتش سالا!" };
  }

  const activeId = getActivePlayerId(state);
  if (actorId !== activeId) {
    return { ok: false, error: "ماشي دورك دابا!" };
  }

  const player = state.players[actorId];
  if (!player) {
    return { ok: false, error: "اللاعب غير موجود!" };
  }

  switch (action.type) {
    case "DRAW_STOCK": {
      if (state.turnStep !== "DRAW") {
        return { ok: false, error: "راك ديجا سحبتي ورقة فـ هاد الدور!" };
      }

      // Auto-reshuffle discard pile (keeping top card) if stock is empty
      if (state.stock.length === 0) {
        if (state.discardPile.length <= 1) {
          // True stalemate: lowest deadwood wins round
          let bestId = state.turnOrder[0];
          let lowestDw = Infinity;
          for (const pid of state.turnOrder) {
            const dw = calculateHandDeadwood(state.players[pid].hand);
            if (dw < lowestDw) {
              lowestDw = dw;
              bestId = pid;
            }
          }
          finalizeRound(state, bestId, false, true);
          return { ok: true };
        }
        const topKeep = state.discardPile[state.discardPile.length - 1];
        const toShuffle = state.discardPile.slice(0, state.discardPile.length - 1);
        const [reshuffled, nextRng] = shuffleWithRng(toShuffle, state.rngState);
        state.rngState = nextRng;
        state.stock = reshuffled;
        state.discardPile = [topKeep];
        pushCallout(
          state,
          "RESHUFFLE",
          "🔄 تخلّط المكدس!",
          `تعاود تخلّط ${reshuffled.length} ورقة من الطابلة`,
          actorId
        );
        pushEvent(
          state,
          "RESHUFFLE",
          `🔄 المكدس خوا و تعاود تخلّط من الطابلة (${reshuffled.length} ورقة)!`,
          actorId
        );
      }

      const drawn = state.stock.pop()!;
      player.hand.push(drawn);
      state.turnStep = "PLAY";

      pushMove(
        state,
        actorId,
        "DRAW_STOCK",
        [drawn],
        `🃏 ${player.name} سحب ورقة من المكدس.`
      );
      pushEvent(state, "DRAW_STOCK", `🃏 ${player.name} سحب من المكدس.`, actorId);
      return { ok: true };
    }

    case "DRAW_DISCARD": {
      if (state.turnStep !== "DRAW") {
        return { ok: false, error: "راك ديجا سحبتي ورقة فـ هاد الدور!" };
      }
      const topDiscard =
        state.discardPile.length > 0
          ? state.discardPile[state.discardPile.length - 1]
          : null;

      const check = canPlayerDrawDiscard(
        player.hand,
        topDiscard,
        player.hasOpened,
        state.currentThreshold,
        state.settings.openingThreshold
      );
      if (!check.allowed || !topDiscard) {
        return {
          ok: false,
          error: check.reasonAr ?? "ما يمكنش تاخذ من الطابلة دابا!",
        };
      }

      const taken = state.discardPile.pop()!;
      player.hand.push(taken);
      state.turnStep = "PLAY";

      pushMove(
        state,
        actorId,
        "DRAW_DISCARD",
        [taken],
        `⬆️ ${player.name} خذا ${formatRamiCardShort(taken)} من الطابلة!`
      );
      pushEvent(
        state,
        "DRAW_DISCARD",
        `⬆️ ${player.name} خذا ${formatRamiCardShort(taken)} من الطابلة.`,
        actorId
      );
      return { ok: true };
    }

    case "OPEN_MELDS": {
      if (state.turnStep !== "PLAY") {
        return { ok: false, error: "اسحب ورقة أولاً قبل ما تهبّط!" };
      }
      if (player.hasOpened) {
        return { ok: false, error: "راك ديجا هابّط فـ هاد الجولة! استعمل حط المجموعة." };
      }
      if (!Array.isArray(action.melds) || action.melds.length === 0) {
        return { ok: false, error: "خاص تحط مجموعة واحدة على الأقل!" };
      }

      const handById = new Map(player.hand.map((c) => [c.id, c]));
      const usedIds = new Set<string>();
      const validatedMelds: ValidatedMeld[] = [];
      let totalPts = 0;

      for (const meldCardIds of action.melds) {
        if (!Array.isArray(meldCardIds) || meldCardIds.length < 3) {
          return { ok: false, error: "كل مجموعة خاص يكون فيها 3 أوراق على الأقل!" };
        }
        const cards: RamiCard[] = [];
        for (const cid of meldCardIds) {
          if (usedIds.has(cid)) {
            return { ok: false, error: "ما يمكنش تستعمل نفس الورقة فـ جوج مجموعات!" };
          }
          const card = handById.get(cid);
          if (!card) {
            return { ok: false, error: "ورقة ما كايناش فـ يدك!" };
          }
          usedIds.add(cid);
          cards.push(card);
        }
        const validated = validateMeld(cards);
        if (!validated) {
          return { ok: false, error: "وحدة من المجموعات ماشي صالحة (سويت أو بريلاند)!" };
        }
        validatedMelds.push(validated);
        totalPts += validated.points;
      }

      if (totalPts < state.currentThreshold) {
        return {
          ok: false,
          error: `التهبيطة فيها غير ${totalPts} نقطة — خاص على الأقل ${state.currentThreshold} نقطة!`,
        };
      }

      // Apply opening melds!
      player.hand = player.hand.filter((c) => !usedIds.has(c.id));
      player.hasOpened = true;
      player.openedThisTurn = true;
      player.openingScore = totalPts;
      player.meldsLaidCount += validatedMelds.length;

      const allLaidCards: RamiCard[] = [];
      for (const vm of validatedMelds) {
        const meldId = `meld-${state.nextMeldSeq++}`;
        const tableMeld: RamiTableMeld = {
          id: meldId,
          ownerId: actorId,
          type: vm.type,
          slots: vm.slots,
          points: vm.points,
          createdTurn: state.turnNumber,
          isAceHigh: vm.isAceHigh,
        };
        state.tableMelds.push(tableMeld);
        for (const s of vm.slots) allLaidCards.push(s.card);
      }

      if (totalPts > state.highestOpeningScore) {
        state.highestOpeningScore = totalPts;
      }
      if (state.settings.escalatingThreshold) {
        state.currentThreshold = Math.max(state.currentThreshold, totalPts + 1);
      }

      pushMove(
        state,
        actorId,
        "OPEN_MELDS",
        allLaidCards,
        `🔥 ${player.name} دار التهبيطة بـ ${totalPts} نقطة!`,
        { points: totalPts }
      );
      pushCallout(
        state,
        "TAHBITA",
        `🔥 تهبيطة ${totalPts} نقطة!`,
        state.settings.escalatingThreshold
          ? `${player.name} فتح الطابلة! التهبيطة الجاية: ${state.currentThreshold} ن`
          : `${player.name} فتح الطابلة بـ ${validatedMelds.length} مجموعات!`,
        actorId,
        totalPts
      );
      pushEvent(
        state,
        "OPEN_MELDS",
        `🔥 ${player.name} هبّط بـ ${totalPts} نقطة (${validatedMelds.length} مجموعات)!`,
        actorId
      );

      handleEmptyHandCheck(state, actorId);
      return { ok: true };
    }

    case "LAY_MELD": {
      if (state.turnStep !== "PLAY") {
        return { ok: false, error: "اسحب ورقة أولاً!" };
      }
      if (!player.hasOpened) {
        return {
          ok: false,
          error: `خاصك دير التهبيطة (${state.currentThreshold} ن) أولاً!`,
        };
      }
      if (!Array.isArray(action.cardIds) || action.cardIds.length < 3) {
        return { ok: false, error: "المجموعة خاص يكون فيها 3 أوراق على الأقل!" };
      }

      const handById = new Map(player.hand.map((c) => [c.id, c]));
      const seen = new Set<string>();
      const cards: RamiCard[] = [];
      for (const cid of action.cardIds) {
        if (seen.has(cid)) return { ok: false, error: "ورقة مكررة!" };
        const card = handById.get(cid);
        if (!card) return { ok: false, error: "ورقة ما كايناش فـ يدك!" };
        seen.add(cid);
        cards.push(card);
      }

      const validated = validateMeld(cards);
      if (!validated) {
        return { ok: false, error: "هاد المجموعة ماشي سويت ولا بريلاند صالح!" };
      }

      player.hand = player.hand.filter((c) => !seen.has(c.id));
      player.meldsLaidCount += 1;

      const meldId = `meld-${state.nextMeldSeq++}`;
      state.tableMelds.push({
        id: meldId,
        ownerId: actorId,
        type: validated.type,
        slots: validated.slots,
        points: validated.points,
        createdTurn: state.turnNumber,
        isAceHigh: validated.isAceHigh,
      });

      const typeAr = validated.type === "RUN" ? "سويت" : "بريلاند";
      pushMove(
        state,
        actorId,
        "LAY_MELD",
        cards,
        `✨ ${player.name} حط ${typeAr} (${validated.points} ن)!`,
        { meldId, points: validated.points }
      );
      pushCallout(
        state,
        "LAY_MELD",
        `✨ ${typeAr} (${validated.points} ن)`,
        `${player.name} زاد مجموعة فوق الطابلة!`,
        actorId,
        validated.points
      );
      pushEvent(
        state,
        "LAY_MELD",
        `✨ ${player.name} حط ${typeAr} (${validated.points} ن).`,
        actorId
      );

      handleEmptyHandCheck(state, actorId);
      return { ok: true };
    }

    case "LAY_OFF": {
      if (state.turnStep !== "PLAY") {
        return { ok: false, error: "اسحب ورقة أولاً!" };
      }
      if (!player.hasOpened) {
        return {
          ok: false,
          error: `خاصك دير التهبيطة (${state.currentThreshold} ن) قبل ما تدير التلاج!`,
        };
      }
      const cardIdx = player.hand.findIndex((c) => c.id === action.cardId);
      if (cardIdx === -1) {
        return { ok: false, error: "الورقة ما كايناش فـ يدك!" };
      }
      const meld = state.tableMelds.find((m) => m.id === action.meldId);
      if (!meld) {
        return { ok: false, error: "المجموعة ما كايناش فوق الطابلة!" };
      }

      const card = player.hand[cardIdx];
      const check = validateLayoff(card, meld, action.position ?? "AUTO");
      if (!check.valid || !check.updatedSlots) {
        return {
          ok: false,
          error: check.reasonAr ?? "ما يمكنش تدير تلاج بهاد الورقة هنا!",
        };
      }

      // Remove played card from hand
      player.hand.splice(cardIdx, 1);
      // Update table meld
      meld.slots = check.updatedSlots;
      meld.points = check.updatedPoints ?? meld.points;
      if (check.updatedIsAceHigh !== undefined) {
        meld.isAceHigh = check.updatedIsAceHigh;
      }
      player.layoffsCount += 1;

      if (check.isJokerSwap && check.swappedJoker) {
        // Return the freed Joker to player's hand!
        player.hand.push(check.swappedJoker);
        pushMove(
          state,
          actorId,
          "JOKER_SWAP",
          [card, check.swappedJoker],
          `🃏 ${player.name} بدّل الجوكر بـ ${formatRamiCardShort(card)} و دا الجوكر!`,
          { meldId: meld.id }
        );
        pushCallout(
          state,
          "JOKER_SWAP",
          "🃏 خطف الجوكر!",
          `${player.name} حط ${formatRamiCardShort(card)} و رجّع الجوكر لـ يدو!`,
          actorId
        );
        pushEvent(
          state,
          "JOKER_SWAP",
          `🃏 ${player.name} بدّل الجوكر بـ ${formatRamiCardShort(card)}!`,
          actorId
        );
      } else {
        pushMove(
          state,
          actorId,
          "LAY_OFF",
          [card],
          `✨ ${player.name} دار تلاج بـ ${formatRamiCardShort(card)}!`,
          { meldId: meld.id }
        );
        pushCallout(
          state,
          "TALAJ",
          `✨ تلاج! (${formatRamiCardShort(card)})`,
          `${player.name} زاد ورقة فوق الطابلة`,
          actorId
        );
        pushEvent(
          state,
          "LAY_OFF",
          `✨ ${player.name} دار تلاج بـ ${formatRamiCardShort(card)}.`,
          actorId
        );
      }

      handleEmptyHandCheck(state, actorId);
      return { ok: true };
    }

    case "DISCARD_CARD": {
      if (state.turnStep !== "PLAY") {
        return { ok: false, error: "خاصك تسحب ورقة قبل ما ترمي!" };
      }
      const cardIdx = player.hand.findIndex((c) => c.id === action.cardId);
      if (cardIdx === -1) {
        return { ok: false, error: "الورقة ما كايناش فـ يدك!" };
      }

      const [discarded] = player.hand.splice(cardIdx, 1);
      state.discardPile.push(discarded);

      pushMove(
        state,
        actorId,
        "DISCARD",
        [discarded],
        `⬇️ ${player.name} رما ${formatRamiCardShort(discarded)}.`
      );
      pushEvent(
        state,
        "DISCARD",
        `⬇️ ${player.name} رما ${formatRamiCardShort(discarded)}.`,
        actorId
      );

      // Did the discard empty the player's hand -> RAMI / RAMI SEC!
      if (!handleEmptyHandCheck(state, actorId)) {
        advanceTurn(state);
      }
      return { ok: true };
    }

    default:
      return { ok: false, error: "أمر غير معروف!" };
  }
}

export const Rami3DEngine: GameDefinition<
  RamiGameState,
  RamiAction,
  RamiSettings
> = {
  id: "rami3d" as GameId,
  slug: "rami3d",
  version: 1,
  displayNameKey: "games.rami3d.name",
  shortDescriptionKey: "games.rami3d.desc",
  minPlayers: 1,
  maxPlayers: 4,
  capabilities: ["MULTI_PHONE", "ONE_PHONE", "HYBRID", "REALTIME", "SCORES"],
  defaultSettings: DEFAULT_RAMI_SETTINGS,

  validateSetup(players: Player[], rawSettings: RamiSettings): ValidationResult {
    const settings = normalizeSettings(rawSettings);
    const active = players.filter((p) => p.status !== "LEFT");
    if (active.length < 1) {
      return { isValid: false, errors: ["خاص لاعب واحد على الأقل باش تبدا رامي 71!"] };
    }
    if (!settings.botFill && active.length < 2) {
      return {
        isValid: false,
        errors: ["فعّل البوتات أو زيد لاعب ثاني باش تبدا رامي 71!"],
      };
    }
    return { isValid: true };
  },

  createInitialState(players: Player[], rawSettings: RamiSettings): RamiGameState {
    const settings = normalizeSettings(rawSettings);
    const seed =
      (Date.now() ^ (players.length * 2654435761)) >>> 0 || 71717171;
    return createFreshMatchState(players, settings, seed);
  },

  start(
    ctx: GameContext<RamiGameState, RamiSettings>
  ): TransitionResult<RamiGameState> {
    const next = cloneState(ctx.state);
    return {
      success: true,
      newState: next,
      newPhase: next.phase,
      newRound: next.roundNumber,
    };
  },

  handleAction(
    ctx: GameContext<RamiGameState, RamiSettings>,
    actorPlayerId: string,
    action: RamiAction
  ): TransitionResult<RamiGameState> {
    const next = cloneState(ctx.state);

    if (action.type === "REMATCH") {
      const fresh = createFreshMatchState(
        ctx.players,
        next.settings,
        (next.rngState + 7109) >>> 0
      );
      return {
        success: true,
        newState: fresh,
        newPhase: fresh.phase,
        newRound: fresh.roundNumber,
      };
    }

    if (action.type === "BOT_STEP") {
      if (next.phase === "ROUND_END") {
        // Host/bot step can advance round automatically if needed, or let human click NEXT_ROUND
        return {
          success: false,
          newState: ctx.state,
          newPhase: ctx.state.phase,
          error: "بانتظار بداية الجولة الجاية",
        };
      }
      if (next.phase !== "PLAYING") {
        return {
          success: false,
          newState: ctx.state,
          newPhase: ctx.state.phase,
          error: "الماتش سالا",
        };
      }
      const activeId = getActivePlayerId(next);
      const activePlayer = next.players[activeId];
      if (!activePlayer || !activePlayer.isBot) {
        return {
          success: false,
          newState: ctx.state,
          newPhase: ctx.state.phase,
          error: "الدور ماشي ديال بوت",
        };
      }

      const botDecision = decideRamiBotAction(next, activeId);
      const res = executeActionOnState(next, activeId, botDecision);
      if (!res.ok) {
        // Ultra-safe fallback so a bot NEVER stalls
        const fallback: RamiAction =
          next.turnStep === "DRAW"
            ? { type: "DRAW_STOCK" }
            : { type: "DISCARD_CARD", cardId: activePlayer.hand[0]?.id ?? "" };
        const fbRes = executeActionOnState(next, activeId, fallback);
        if (!fbRes.ok) {
          return {
            success: false,
            newState: ctx.state,
            newPhase: ctx.state.phase,
            error: fbRes.error,
          };
        }
      }

      return {
        success: true,
        newState: next,
        newPhase: next.phase,
        newRound: next.roundNumber,
      };
    }

    const res = executeActionOnState(next, actorPlayerId, action);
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
      newState: next,
      newPhase: next.phase,
      newRound: next.roundNumber,
    };
  },

  getPublicView(ctx: GameContext<RamiGameState, RamiSettings>): PublicGameView {
    const s = ctx.state;
    const publicPlayers: Record<string, RamiPublicPlayer> = {};
    for (const pid of s.turnOrder) {
      const p = s.players[pid];
      publicPlayers[pid] = {
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        seatIndex: p.seatIndex,
        colorHex: p.colorHex,
        handCount: p.hand.length,
        hasOpened: p.hasOpened,
        openingScore: p.openingScore,
        totalPenalty: p.totalPenalty,
        roundsWon: p.roundsWon,
        meldsLaidCount: p.meldsLaidCount,
        layoffsCount: p.layoffsCount,
        ramiSecCount: p.ramiSecCount,
      };
    }

    const topDiscard =
      s.discardPile.length > 0 ? s.discardPile[s.discardPile.length - 1] : null;

    const publicData: RamiPublicViewData = {
      settings: s.settings,
      phase: s.phase,
      roundNumber: s.roundNumber,
      turnNumber: s.turnNumber,
      turnOrder: s.turnOrder,
      dealerIndex: s.dealerIndex,
      activePlayerIndex: s.activePlayerIndex,
      activePlayerId: getActivePlayerId(s),
      turnStep: s.turnStep,
      currentThreshold: s.currentThreshold,
      highestOpeningScore: s.highestOpeningScore,
      players: publicPlayers,
      stockCount: s.stock.length,
      discardCount: s.discardPile.length,
      topDiscard,
      tableMelds: s.tableMelds,
      lastMove: s.lastMove,
      lastCallout: s.lastCallout,
      lastEmote: s.lastEmote,
      lastRoundSummary: s.lastRoundSummary,
      winnerId: s.winnerId,
      lastEvent: s.lastEvent,
      eventLog: s.eventLog,
    };

    return {
      gameId: "rami3d" as GameId,
      phase: s.phase,
      round: Math.max(1, s.roundNumber),
      stateVersion: ctx.stateVersion,
      publicData: publicData as unknown as Record<string, unknown>,
    };
  },

  getPlayerView(
    ctx: GameContext<RamiGameState, RamiSettings>,
    playerId: string
  ): PrivatePlayerGameView {
    const s = ctx.state;
    const pObj = ctx.players.find((p) => p.id === playerId);
    const player = s.players[playerId];
    const isMyTurn = s.phase === "PLAYING" && getActivePlayerId(s) === playerId;

    if (!player) {
      const emptyPriv: RamiPrivateViewData = {
        myPlayerId: playerId,
        mySeatIndex: 0,
        isMyTurn: false,
        turnStep: s.turnStep,
        hasOpened: false,
        hand: [],
        canDrawDiscard: false,
        bestMelds: { melds: [], totalPoints: 0, cardIdsUsed: [], leftoverCount: 0 },
        layoffHints: {},
        canAutoOpen: false,
        canAutoMeld: false,
      };
      return {
        playerId,
        isHost: Boolean(pObj?.isHost),
        privateData: emptyPriv as unknown as Record<string, unknown>,
        allowedActions:
          s.phase === "FINISHED"
            ? ["REMATCH"]
            : s.phase === "ROUND_END"
              ? ["NEXT_ROUND"]
              : [],
      };
    }

    const topDiscard =
      s.discardPile.length > 0 ? s.discardPile[s.discardPile.length - 1] : null;
    const discardCheck = canPlayerDrawDiscard(
      player.hand,
      topDiscard,
      player.hasOpened,
      s.currentThreshold,
      s.settings.openingThreshold
    );

    const bestMelds = findBestMeldsInHand(player.hand);
    const layoffHints = player.hasOpened
      ? findLayoffOptionsForHand(player.hand, s.tableMelds)
      : {};

    const canAutoOpen =
      isMyTurn &&
      s.turnStep === "PLAY" &&
      !player.hasOpened &&
      bestMelds.totalPoints >= s.currentThreshold &&
      bestMelds.melds.length > 0;

    const canAutoMeld =
      isMyTurn &&
      s.turnStep === "PLAY" &&
      player.hasOpened &&
      bestMelds.melds.length > 0;

    const allowedActions: string[] = ["SEND_EMOTE"];
    if (s.phase === "FINISHED") {
      allowedActions.push("REMATCH");
    } else if (s.phase === "ROUND_END") {
      allowedActions.push("NEXT_ROUND");
    } else if (isMyTurn) {
      if (s.turnStep === "DRAW") {
        allowedActions.push("DRAW_STOCK");
        if (discardCheck.allowed) allowedActions.push("DRAW_DISCARD");
      } else {
        allowedActions.push("DISCARD_CARD");
        if (!player.hasOpened) {
          allowedActions.push("OPEN_MELDS");
        } else {
          allowedActions.push("LAY_MELD");
          if (Object.keys(layoffHints).length > 0) {
            allowedActions.push("LAY_OFF");
          }
        }
      }
    }

    const privateData: RamiPrivateViewData = {
      myPlayerId: playerId,
      mySeatIndex: player.seatIndex,
      isMyTurn,
      turnStep: s.turnStep,
      hasOpened: player.hasOpened,
      hand: player.hand.map((c) => ({ ...c })),
      canDrawDiscard: discardCheck.allowed,
      drawDiscardReasonAr: discardCheck.reasonAr,
      bestMelds,
      layoffHints,
      canAutoOpen,
      canAutoMeld,
    };

    return {
      playerId,
      isHost: Boolean(pObj?.isHost),
      privateData: privateData as unknown as Record<string, unknown>,
      allowedActions,
    };
  },

  checkFinished(
    ctx: GameContext<RamiGameState, RamiSettings>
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
          score: p.totalPenalty,
        };
      })
      .sort((a, b) => a.score - b.score);

    return {
      isFinished: true,
      winner: {
        players: [s.winnerId],
        summary: `🏆 ${winner?.name ?? "اللاعب"} ربح رامي 71 المغربي (${winner?.totalPenalty ?? 0} ن كخطية)!`,
      },
      scoreboard,
    };
  },
};
