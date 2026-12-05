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
import { decideBotAction, KENZ_BOT_NAMES } from "./ai";
import {
  computeCardPayment,
  emptyGemRecord,
  emptyTokenRecord,
  getTotalTokens,
  isNobleEligible,
  KENZ_NOBLES,
  KENZ_TIER_1_DECK,
  KENZ_TIER_2_DECK,
  KENZ_TIER_3_DECK,
  shuffleWithRng,
} from "./cards";
import {
  ALL_TOKEN_COLORS,
  CardTier,
  GEM_COLORS,
  GEM_META,
  GemColor,
  KENZ_PLAYER_PALETTES,
  KenzAction,
  KenzCard,
  KenzCardPaymentInfo,
  KenzEventFx,
  KenzGameState,
  KenzPlayerState,
  KenzPrivateViewData,
  KenzPublicPlayer,
  KenzPublicViewData,
  KenzSettings,
  KenzStanding,
  TokenColor,
} from "./types";

export const DEFAULT_KENZ_SETTINGS: KenzSettings = {
  targetPoints: 15,
  targetPlayers: 4,
  botFill: true,
  botDifficulty: "SMART",
};

const MAX_TOKENS_IN_HAND = 10;
const MAX_RESERVED_CARDS = 3;
const MARKET_SLOTS_PER_TIER = 4;

export function getInitialGemCountForPlayers(playerCount: number): number {
  if (playerCount <= 2) return 4;
  if (playerCount === 3) return 5;
  return 7;
}

function cloneState(state: KenzGameState): KenzGameState {
  return JSON.parse(JSON.stringify(state)) as KenzGameState;
}

function getActivePlayerId(state: KenzGameState): string {
  return state.turnOrder[state.activePlayerIndex];
}

function ok(state: KenzGameState): TransitionResult<KenzGameState> {
  return {
    success: true,
    newState: state,
    newPhase: state.phase,
    newRound: state.roundNumber,
  };
}

function fail(state: KenzGameState, error: string): TransitionResult<KenzGameState> {
  return {
    success: false,
    newState: state,
    newPhase: state.phase,
    newRound: state.roundNumber,
    error,
  };
}

function formatGemsAr(gems: Partial<Record<TokenColor, number>>): string {
  const parts: string[] = [];
  for (const c of ALL_TOKEN_COLORS) {
    const qty = gems[c] ?? 0;
    if (qty > 0) {
      parts.push(`${qty} ${GEM_META[c].emoji}`);
    }
  }
  return parts.join(" ");
}

function pushEvent(
  state: KenzGameState,
  event: Omit<KenzEventFx, "seq">
): void {
  const seq = state.lastEvent.seq + 1;
  state.lastEvent = { seq, ...event };
  state.eventLog.push({ seq, textAr: event.textAr });
  if (state.eventLog.length > 40) {
    state.eventLog = state.eventLog.slice(state.eventLog.length - 40);
  }
}

function normalizeSettings(raw?: Partial<KenzSettings>): KenzSettings {
  const tp = raw?.targetPoints;
  const targetPoints: 12 | 15 | 18 = tp === 12 || tp === 18 ? tp : 15;
  const pl = raw?.targetPlayers;
  const targetPlayers: 2 | 3 | 4 = pl === 2 || pl === 3 ? pl : 4;
  const botFill = typeof raw?.botFill === "boolean" ? raw.botFill : true;
  const botDifficulty =
    raw?.botDifficulty === "GRANDMASTER" ? "GRANDMASTER" : "SMART";
  const seed = typeof raw?.seed === "number" ? raw.seed : undefined;
  return {
    targetPoints,
    targetPlayers,
    botFill,
    botDifficulty,
    ...(seed !== undefined ? { seed } : {}),
  };
}

function createFreshState(
  rawPlayers: Player[],
  rawSettings?: Partial<KenzSettings>
): KenzGameState {
  const settings = normalizeSettings(rawSettings);
  const seedBase =
    typeof settings.seed === "number"
      ? settings.seed | 0
      : ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0);

  let rngState = seedBase || 133742;

  const activeHumans = rawPlayers
    .filter((p) => p.status !== "LEFT")
    .slice(0, 4);

  const desiredTotal = settings.botFill
    ? Math.max(activeHumans.length, settings.targetPlayers)
    : Math.max(2, activeHumans.length);
  const totalPlayers = Math.min(4, Math.max(2, desiredTotal));

  const players: Record<string, KenzPlayerState> = {};
  const turnOrder: string[] = [];

  activeHumans.forEach((p, idx) => {
    const pal = KENZ_PLAYER_PALETTES[idx % KENZ_PLAYER_PALETTES.length];
    players[p.id] = {
      id: p.id,
      name: p.nickname || `تاجر ${idx + 1}`,
      isBot: false,
      colorIndex: idx,
      colorHex: pal.hex,
      tokens: emptyTokenRecord(),
      discounts: emptyGemRecord(),
      purchased: [],
      reserved: [],
      nobles: [],
      points: 0,
    };
    turnOrder.push(p.id);
  });

  let botCounter = 0;
  while (turnOrder.length < totalPlayers) {
    const idx = turnOrder.length;
    const pal = KENZ_PLAYER_PALETTES[idx % KENZ_PLAYER_PALETTES.length];
    const botId = `bot_kenz_${botCounter + 1}`;
    const botName = KENZ_BOT_NAMES[botCounter % KENZ_BOT_NAMES.length];
    players[botId] = {
      id: botId,
      name: botName,
      isBot: true,
      colorIndex: idx,
      colorHex: pal.hex,
      tokens: emptyTokenRecord(),
      discounts: emptyGemRecord(),
      purchased: [],
      reserved: [],
      nobles: [],
      points: 0,
    };
    turnOrder.push(botId);
    botCounter += 1;
  }

  // Setup gem bank based on official 2P / 3P / 4P Splendor rules
  const standardCount = getInitialGemCountForPlayers(totalPlayers);
  const bank: Record<TokenColor, number> = {
    diamond: standardCount,
    sapphire: standardCount,
    emerald: standardCount,
    ruby: standardCount,
    onyx: standardCount,
    gold: 5,
  };

  // Shuffle decks and deal 4 face-up cards per tier
  const [deck1, s1] = shuffleWithRng(KENZ_TIER_1_DECK, rngState);
  const [deck2, s2] = shuffleWithRng(KENZ_TIER_2_DECK, s1);
  const [deck3, s3] = shuffleWithRng(KENZ_TIER_3_DECK, s2);
  const [shuffledNobles, s4] = shuffleWithRng(KENZ_NOBLES, s3);
  rngState = s4;

  const market1: Array<KenzCard | null> = deck1.splice(0, MARKET_SLOTS_PER_TIER);
  const market2: Array<KenzCard | null> = deck2.splice(0, MARKET_SLOTS_PER_TIER);
  const market3: Array<KenzCard | null> = deck3.splice(0, MARKET_SLOTS_PER_TIER);

  // Official Splendor: playerCount + 1 Royal Patrons on table
  const nobles = shuffledNobles.slice(0, totalPlayers + 1);

  const firstPlayer = players[turnOrder[0]];
  const startText = `💎 مرحباً في كنز الجوهر! أول واحد يوصل لـ ${settings.targetPoints} نقطة هيبة (👑) كيربح. دور ${firstPlayer.name}!`;

  return {
    settings,
    rngState,
    phase: "PLAYING",
    turnOrder,
    activePlayerIndex: 0,
    roundNumber: 1,
    turnNumber: 1,
    bank,
    decks: {
      1: deck1,
      2: deck2,
      3: deck3,
    },
    market: {
      1: market1,
      2: market2,
      3: market3,
    },
    nobles,
    players,
    mustDiscardCount: 0,
    finalRoundTriggered: false,
    finalRoundTriggerPlayerId: null,
    winnerId: null,
    finalStandings: [],
    lastEvent: {
      seq: 1,
      kind: "START",
      actorId: firstPlayer.id,
      textAr: startText,
    },
    eventLog: [{ seq: 1, textAr: startText }],
  };
}

function computeStandings(state: KenzGameState): KenzStanding[] {
  const rows = state.turnOrder.map((pid) => {
    const p = state.players[pid];
    return {
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      colorHex: p.colorHex,
      points: p.points,
      purchasedCount: p.purchased.length,
      nobleCount: p.nobles.length,
      totalTokens: getTotalTokens(p.tokens),
    };
  });

  rows.sort((a, b) => {
    // 1. Highest prestige points wins
    if (b.points !== a.points) return b.points - a.points;
    // 2. Official Splendor tiebreaker: fewest purchased development cards!
    if (a.purchasedCount !== b.purchasedCount) {
      return a.purchasedCount - b.purchasedCount;
    }
    // 3. Fallback tiebreakers
    if (b.nobleCount !== a.nobleCount) return b.nobleCount - a.nobleCount;
    return b.totalTokens - a.totalTokens;
  });

  return rows.map((r, idx) => ({
    id: r.id,
    name: r.name,
    isBot: r.isBot,
    colorHex: r.colorHex,
    points: r.points,
    purchasedCount: r.purchasedCount,
    nobleCount: r.nobleCount,
    rank: idx + 1,
  }));
}

function finishTurnCheckNoblesAndEnd(
  state: KenzGameState,
  actorId: string
): void {
  const actor = state.players[actorId];
  if (!actor) return;

  // 1. Check automatic Royal Patron (Noble) visit (at most 1 per turn per official rules)
  const nobleIdx = state.nobles.findIndex((n) =>
    isNobleEligible(actor.discounts, n)
  );
  if (nobleIdx !== -1) {
    const [noble] = state.nobles.splice(nobleIdx, 1);
    actor.nobles.push(noble);
    actor.points += noble.points;

    // Enrich current event & log the noble visit
    const nobleMsg = `👑 شرفاء السوق! ${noble.nameAr} زار متجر ${actor.name} (+${noble.points} هيبة)!`;
    state.lastEvent = {
      ...state.lastEvent,
      nobleId: noble.id,
      nobleNameAr: noble.nameAr,
      isBigPlay: true,
      textAr: `${state.lastEvent.textAr} • ${nobleMsg}`,
    };
    state.eventLog.push({ seq: state.lastEvent.seq, textAr: nobleMsg });
  }

  // 2. Check Final Round trigger (>= targetPoints)
  if (!state.finalRoundTriggered && actor.points >= state.settings.targetPoints) {
    state.finalRoundTriggered = true;
    state.finalRoundTriggerPlayerId = actorId;
    const isLastPlayerOfRound =
      state.activePlayerIndex === state.turnOrder.length - 1;
    if (!isLastPlayerOfRound) {
      const finalMsg = `🔔 ${actor.name} وصل لـ ${actor.points} نقطة! الدورة الأخيرة بدأت باش كلشي يلعب نفس عدد الأدوار!`;
      state.lastEvent = {
        ...state.lastEvent,
        isBigPlay: true,
      };
      state.eventLog.push({ seq: state.lastEvent.seq, textAr: finalMsg });
    }
  }

  // 3. Advance turn or finalize at the end of the equal-turns final round
  const isEndOfRound = state.activePlayerIndex === state.turnOrder.length - 1;
  if (isEndOfRound && state.finalRoundTriggered) {
    const standings = computeStandings(state);
    state.finalStandings = standings;
    state.winnerId = standings[0]?.id ?? actorId;
    state.phase = "FINISHED";
    const winner = state.players[state.winnerId];
    pushEvent(state, {
      kind: "VICTORY",
      actorId: state.winnerId,
      isBigPlay: true,
      textAr: `🏆 ${winner.name} تُوّج سلطان كنز الجوهر بـ ${winner.points} نقطة هيبة (${winner.purchased.length} بطاقات)!`,
    });
    return;
  }

  if (isEndOfRound) {
    state.activePlayerIndex = 0;
    state.roundNumber += 1;
  } else {
    state.activePlayerIndex += 1;
  }
  state.turnNumber += 1;
}

function findCardInMarket(
  state: KenzGameState,
  cardId: string
): { tier: CardTier; slotIndex: number; card: KenzCard } | null {
  for (const tier of [1, 2, 3] as CardTier[]) {
    const row = state.market[tier];
    for (let i = 0; i < row.length; i++) {
      const c = row[i];
      if (c && c.id === cardId) {
        return { tier, slotIndex: i, card: c };
      }
    }
  }
  return null;
}

function applySingleAction(
  prevState: KenzGameState,
  actorPlayerId: string,
  action: KenzAction
): TransitionResult<KenzGameState> {
  const state = cloneState(prevState);

  if (state.phase === "FINISHED") {
    return fail(state, "المباراة انتهت بالفعل.");
  }

  const activePlayerId = getActivePlayerId(state);
  if (actorPlayerId !== activePlayerId) {
    return fail(state, "ماشي دورك دابا!");
  }

  const actor = state.players[actorPlayerId];
  if (!actor) {
    return fail(state, "اللاعب غير موجود.");
  }

  switch (action.type) {
    case "TAKE_GEMS": {
      if (state.phase !== "PLAYING") {
        return fail(state, "خاصك ترجع الجواهر الزائدة أولاً.");
      }

      const rawGems = action.gems ?? {};
      // Guard against taking gold directly
      if ((rawGems as Record<string, number>).gold && (rawGems as Record<string, number>).gold > 0) {
        return fail(state, "ما تقدرش تاخد الذهب مباشرة — غير ملي كتحجز بطاقة!");
      }

      const pickedColors: GemColor[] = [];
      let totalTaken = 0;
      const cleanMoved: Partial<Record<TokenColor, number>> = {};

      for (const c of GEM_COLORS) {
        const qty = rawGems[c] ?? 0;
        if (!Number.isInteger(qty) || qty < 0) {
          return fail(state, "كمية الجواهر غير صالحة.");
        }
        if (qty > 0) {
          pickedColors.push(c);
          totalTaken += qty;
          cleanMoved[c] = qty;
        }
      }

      if (totalTaken === 0) {
        return fail(state, "اختار جواهر من البنك أولاً.");
      }

      if (pickedColors.length === 1) {
        const c = pickedColors[0];
        const qty = rawGems[c] ?? 0;
        if (qty === 2) {
          if (state.bank[c] < 4) {
            return fail(
              state,
              `باش تاخد 2 من ${GEM_META[c].labelAr} خاص يكون على الأقل 4 فالبنك!`
            );
          }
        } else if (qty === 1) {
          if (state.bank[c] < 1) {
            return fail(state, `ما بقاش ${GEM_META[c].labelAr} فالبنك.`);
          }
        } else {
          return fail(state, "ما تقدرش تاخد أكثر من 2 من نفس اللون.");
        }
      } else if (pickedColors.length <= 3) {
        for (const c of pickedColors) {
          if ((rawGems[c] ?? 0) !== 1) {
            return fail(state, "ملي كتختار ألوان مختلفة، خد جوهرة وحدة من كل لون.");
          }
          if (state.bank[c] < 1) {
            return fail(state, `ما بقاش ${GEM_META[c].labelAr} فالبنك.`);
          }
        }
      } else {
        return fail(state, "تقدر تاخد على الأكثر 3 جواهر مختلفة أو 2 من نفس اللون.");
      }

      // Apply token transfer
      for (const c of pickedColors) {
        const qty = rawGems[c] ?? 0;
        state.bank[c] -= qty;
        actor.tokens[c] += qty;
      }

      pushEvent(state, {
        kind: "TAKE_GEMS",
        actorId: actorPlayerId,
        gemsMoved: cleanMoved,
        gemsDirection: "TO_PLAYER",
        textAr: `💎 ${actor.name} خذا ${formatGemsAr(cleanMoved)} من البنك.`,
      });

      const totalAfter = getTotalTokens(actor.tokens);
      if (totalAfter > MAX_TOKENS_IN_HAND) {
        state.phase = "DISCARD";
        state.mustDiscardCount = totalAfter - MAX_TOKENS_IN_HAND;
        return ok(state);
      }

      finishTurnCheckNoblesAndEnd(state, actorPlayerId);
      return ok(state);
    }

    case "BUY_CARD": {
      if (state.phase !== "PLAYING") {
        return fail(state, "خاصك ترجع الجواهر الزائدة أولاً.");
      }

      let card: KenzCard | null = null;
      let boughtFromReserved = false;
      let marketTier: CardTier | undefined;
      let marketSlotIndex: number | undefined;

      if (action.fromReserved === true) {
        const rIdx = actor.reserved.findIndex((c) => c.id === action.cardId);
        if (rIdx !== -1) {
          card = actor.reserved[rIdx];
          boughtFromReserved = true;
        }
      } else if (action.fromReserved === false) {
        const found = findCardInMarket(state, action.cardId);
        if (found) {
          card = found.card;
          marketTier = found.tier;
          marketSlotIndex = found.slotIndex;
        }
      } else {
        // Auto-locate in market or player's reserved hand
        const found = findCardInMarket(state, action.cardId);
        if (found) {
          card = found.card;
          marketTier = found.tier;
          marketSlotIndex = found.slotIndex;
        } else {
          const rIdx = actor.reserved.findIndex((c) => c.id === action.cardId);
          if (rIdx !== -1) {
            card = actor.reserved[rIdx];
            boughtFromReserved = true;
          }
        }
      }

      if (!card) {
        return fail(state, "هاد البطاقة ما بقاتش متاحة.");
      }

      const payment = computeCardPayment(actor, card);
      if (!payment.canAfford) {
        return fail(state, "ما عندكش جواهر كافية باش تشري هاد البطاقة.");
      }

      // Deduct exact colored tokens + gold jokers and return to bank
      const paidTokens: Partial<Record<TokenColor, number>> = {};
      for (const c of GEM_COLORS) {
        const net = payment.byColor[c].netCost;
        const paidColor = Math.min(actor.tokens[c], net);
        if (paidColor > 0) {
          actor.tokens[c] -= paidColor;
          state.bank[c] += paidColor;
          paidTokens[c] = paidColor;
        }
      }
      if (payment.goldNeeded > 0) {
        actor.tokens.gold -= payment.goldNeeded;
        state.bank.gold += payment.goldNeeded;
        paidTokens.gold = payment.goldNeeded;
      }

      // Remove from source & replenish market
      if (boughtFromReserved) {
        actor.reserved = actor.reserved.filter((c) => c.id !== card!.id);
      } else if (marketTier !== undefined && marketSlotIndex !== undefined) {
        const nextCard = state.decks[marketTier].shift() ?? null;
        state.market[marketTier][marketSlotIndex] = nextCard;
      }

      // Grant permanent discount & prestige points
      actor.purchased.push(card);
      actor.discounts[card.bonus] += 1;
      actor.points += card.points;

      const ptsBadge = card.points > 0 ? ` (+${card.points} 👑)` : "";
      pushEvent(state, {
        kind: "BUY_CARD",
        actorId: actorPlayerId,
        gemsMoved: paidTokens,
        gemsDirection: "TO_BANK",
        cardId: card.id,
        cardTier: card.tier,
        cardSlotIndex: marketSlotIndex,
        cardBonus: card.bonus,
        cardPoints: card.points,
        isBigPlay: card.points >= 2,
        textAr: `✨ ${actor.name} شرى «${card.titleAr}» (${GEM_META[card.bonus].emoji}${ptsBadge})!`,
      });

      finishTurnCheckNoblesAndEnd(state, actorPlayerId);
      return ok(state);
    }

    case "RESERVE_CARD": {
      if (state.phase !== "PLAYING") {
        return fail(state, "خاصك ترجع الجواهر الزائدة أولاً.");
      }
      if (actor.reserved.length >= MAX_RESERVED_CARDS) {
        return fail(state, "عندك 3 بطاقات محجوزة ديجا (الحد الأقصى 3)!");
      }

      let reservedCard: KenzCard | null = null;
      let marketTier: CardTier | undefined;
      let marketSlotIndex: number | undefined;

      if (action.cardId) {
        const found = findCardInMarket(state, action.cardId);
        if (!found) {
          return fail(state, "هاد البطاقة ما بقاتش فالسوق.");
        }
        reservedCard = found.card;
        marketTier = found.tier;
        marketSlotIndex = found.slotIndex;
        const nextCard = state.decks[found.tier].shift() ?? null;
        state.market[found.tier][found.slotIndex] = nextCard;
      } else if (action.tier && (action.tier === 1 || action.tier === 2 || action.tier === 3)) {
        const top = state.decks[action.tier].shift() ?? null;
        if (!top) {
          return fail(state, "هاد الكومة خوات ما بقاش فيها بطاقات.");
        }
        reservedCard = top;
        marketTier = action.tier;
      } else {
        return fail(state, "اختار بطاقة باش تحجزها.");
      }

      actor.reserved.push(reservedCard);

      const gotGold = state.bank.gold > 0;
      const moved: Partial<Record<TokenColor, number>> = {};
      if (gotGold) {
        state.bank.gold -= 1;
        actor.tokens.gold += 1;
        moved.gold = 1;
      }

      pushEvent(state, {
        kind: "RESERVE_CARD",
        actorId: actorPlayerId,
        gemsMoved: gotGold ? moved : undefined,
        gemsDirection: gotGold ? "TO_PLAYER" : undefined,
        cardId: reservedCard.id,
        cardTier: marketTier,
        cardSlotIndex: marketSlotIndex,
        cardBonus: reservedCard.bonus,
        cardPoints: reservedCard.points,
        textAr: gotGold
          ? `🔒 ${actor.name} حجز «${reservedCard.titleAr}» وخذا 1 🪙 ذهب جوكر!`
          : `🔒 ${actor.name} حجز «${reservedCard.titleAr}» (البنك ما فيهش ذهب).`,
      });

      const totalAfter = getTotalTokens(actor.tokens);
      if (totalAfter > MAX_TOKENS_IN_HAND) {
        state.phase = "DISCARD";
        state.mustDiscardCount = totalAfter - MAX_TOKENS_IN_HAND;
        return ok(state);
      }

      finishTurnCheckNoblesAndEnd(state, actorPlayerId);
      return ok(state);
    }

    case "DISCARD_GEMS": {
      if (state.phase !== "DISCARD") {
        return fail(state, "ما خاصكش ترجع جواهر دابا.");
      }

      const rawGems = action.gems ?? {};
      let totalDiscard = 0;
      const cleanDiscard: Partial<Record<TokenColor, number>> = {};

      for (const c of ALL_TOKEN_COLORS) {
        const qty = rawGems[c] ?? 0;
        if (!Number.isInteger(qty) || qty < 0) {
          return fail(state, "كمية الإرجاع غير صالحة.");
        }
        if (qty > actor.tokens[c]) {
          return fail(state, `ما عندكش ${qty} من ${GEM_META[c].labelAr}.`);
        }
        if (qty > 0) {
          totalDiscard += qty;
          cleanDiscard[c] = qty;
        }
      }

      if (totalDiscard !== state.mustDiscardCount) {
        return fail(
          state,
          `خاصك ترجع بالضبط ${state.mustDiscardCount} جواهر (الحد الأقصى 10 فالأيد).`
        );
      }

      for (const c of ALL_TOKEN_COLORS) {
        const qty = cleanDiscard[c] ?? 0;
        if (qty > 0) {
          actor.tokens[c] -= qty;
          state.bank[c] += qty;
        }
      }

      state.mustDiscardCount = 0;
      state.phase = "PLAYING";

      pushEvent(state, {
        kind: "DISCARD_GEMS",
        actorId: actorPlayerId,
        gemsMoved: cleanDiscard,
        gemsDirection: "TO_BANK",
        textAr: `↩️ ${actor.name} رجّع ${formatGemsAr(cleanDiscard)} للبنك (الحد 10).`,
      });

      finishTurnCheckNoblesAndEnd(state, actorPlayerId);
      return ok(state);
    }

    default:
      return fail(state, "إجراء غير مدعوم.");
  }
}

export const Kenz3DEngine: GameDefinition<
  KenzGameState,
  KenzAction,
  KenzSettings
> = {
  id: "kenz3d" as GameId,
  slug: "kenz-3d",
  version: 1,
  displayNameKey: "games.kenz3d.name",
  shortDescriptionKey: "games.kenz3d.description",
  minPlayers: 1,
  maxPlayers: 4,
  capabilities: [
    "MULTI_PHONE",
    "ONE_PHONE",
    "HYBRID",
    "SHARED_SCREEN",
    "SCORES",
  ],
  defaultSettings: DEFAULT_KENZ_SETTINGS,

  validateSetup(players: Player[], _settings: KenzSettings): ValidationResult {
    const active = players.filter((p) => p.status !== "LEFT");
    if (active.length < 1) {
      return { isValid: false, errors: ["خاص على الأقل لاعب واحد للبدء!"] };
    }
    if (active.length > 4) {
      return {
        isValid: false,
        errors: ["كنز الجوهر 3D كتستوعب حتى 4 لاعبين كحد أقصى!"],
      };
    }
    return { isValid: true };
  },

  createInitialState(
    players: Player[],
    settings: KenzSettings
  ): KenzGameState {
    return createFreshState(players, settings);
  },

  start(
    ctx: GameContext<KenzGameState, KenzSettings>
  ): TransitionResult<KenzGameState> {
    const fresh = createFreshState(ctx.players, ctx.settings);
    return {
      success: true,
      newState: fresh,
      newPhase: fresh.phase,
      newRound: fresh.roundNumber,
    };
  },

  handleAction(
    ctx: GameContext<KenzGameState, KenzSettings>,
    actorPlayerId: string,
    action: KenzAction
  ): TransitionResult<KenzGameState> {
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
        newRound: fresh.roundNumber,
      };
    }

    if (action.type === "BOT_STEP") {
      if (state.phase === "FINISHED") {
        return ok(state);
      }
      const activeId = getActivePlayerId(state);
      const activePlayer = state.players[activeId];
      if (activePlayer?.isBot) {
        const botAction = decideBotAction(state, activeId);
        if (botAction) {
          return applySingleAction(state, activeId, botAction);
        }
      }
      // Idempotent no-op when a human is active
      return ok(state);
    }

    return applySingleAction(state, actorPlayerId, action);
  },

  getPublicView(
    ctx: GameContext<KenzGameState, KenzSettings>
  ): PublicGameView {
    const s = ctx.state;
    const publicPlayers: Record<string, KenzPublicPlayer> = {};

    for (const pid of s.turnOrder) {
      const p = s.players[pid];
      if (!p) continue;
      publicPlayers[pid] = {
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        colorIndex: p.colorIndex,
        colorHex: p.colorHex,
        tokens: { ...p.tokens },
        totalTokens: getTotalTokens(p.tokens),
        discounts: { ...p.discounts },
        purchasedCount: p.purchased.length,
        reservedCount: p.reserved.length,
        nobles: p.nobles.map((n) => ({ ...n })),
        points: p.points,
      };
    }

    const publicData: KenzPublicViewData = {
      settings: s.settings,
      phase: s.phase,
      turnOrder: s.turnOrder,
      activePlayerIndex: s.activePlayerIndex,
      activePlayerId: getActivePlayerId(s),
      roundNumber: s.roundNumber,
      turnNumber: s.turnNumber,
      bank: { ...s.bank },
      deckCounts: {
        1: s.decks[1].length,
        2: s.decks[2].length,
        3: s.decks[3].length,
      },
      market: {
        1: s.market[1].map((c) => (c ? { ...c } : null)),
        2: s.market[2].map((c) => (c ? { ...c } : null)),
        3: s.market[3].map((c) => (c ? { ...c } : null)),
      },
      nobles: s.nobles.map((n) => ({ ...n })),
      players: publicPlayers,
      mustDiscardCount: s.mustDiscardCount,
      finalRoundTriggered: s.finalRoundTriggered,
      finalRoundTriggerPlayerId: s.finalRoundTriggerPlayerId,
      winnerId: s.winnerId,
      finalStandings: s.finalStandings,
      lastEvent: s.lastEvent,
      eventLog: s.eventLog,
    };

    return {
      gameId: "kenz3d" as GameId,
      phase: s.phase,
      round: s.roundNumber,
      stateVersion: ctx.stateVersion,
      publicData: publicData as unknown as Record<string, unknown>,
    };
  },

  getPlayerView(
    ctx: GameContext<KenzGameState, KenzSettings>,
    playerId: string
  ): PrivatePlayerGameView {
    const s = ctx.state;
    const pObj = ctx.players.find((p) => p.id === playerId);
    const player = s.players[playerId];
    const isMyTurn = getActivePlayerId(s) === playerId;

    if (!player) {
      return {
        playerId,
        isHost: Boolean(pObj?.isHost),
        privateData: { myPlayerId: playerId, isMyTurn: false },
        allowedActions: [],
      };
    }

    const cardPaymentMap: Record<string, KenzCardPaymentInfo> = {};
    const affordableCardIds: string[] = [];

    for (const tier of [1, 2, 3] as CardTier[]) {
      for (const c of s.market[tier]) {
        if (!c) continue;
        const info = computeCardPayment(player, c);
        cardPaymentMap[c.id] = info;
        if (info.canAfford) affordableCardIds.push(c.id);
      }
    }
    for (const c of player.reserved) {
      const info = computeCardPayment(player, c);
      cardPaymentMap[c.id] = info;
      if (info.canAfford) affordableCardIds.push(c.id);
    }

    const canReserve = player.reserved.length < MAX_RESERVED_CARDS;
    const mustDiscardCount =
      isMyTurn && s.phase === "DISCARD" ? s.mustDiscardCount : 0;

    const allowedActions: string[] = [];
    if (s.phase === "FINISHED") {
      allowedActions.push("REMATCH");
    } else if (isMyTurn) {
      if (s.phase === "DISCARD") {
        allowedActions.push("DISCARD_GEMS");
      } else {
        allowedActions.push("TAKE_GEMS");
        if (affordableCardIds.length > 0) allowedActions.push("BUY_CARD");
        if (canReserve) allowedActions.push("RESERVE_CARD");
      }
    }

    const privateData: KenzPrivateViewData = {
      myPlayerId: playerId,
      isMyTurn,
      tokens: { ...player.tokens },
      totalTokens: getTotalTokens(player.tokens),
      discounts: { ...player.discounts },
      reserved: player.reserved.map((c) => ({ ...c })),
      purchasedCount: player.purchased.length,
      nobles: player.nobles.map((n) => ({ ...n })),
      points: player.points,
      mustDiscardCount,
      canReserve,
      affordableCardIds,
      cardPaymentMap,
    };

    return {
      playerId,
      isHost: Boolean(pObj?.isHost),
      privateData: privateData as unknown as Record<string, unknown>,
      allowedActions,
    };
  },

  checkFinished(
    ctx: GameContext<KenzGameState, KenzSettings>
  ): GameEndResult | null {
    const s = ctx.state;
    if (s.phase !== "FINISHED") return null;

    const standings =
      s.finalStandings.length > 0 ? s.finalStandings : computeStandings(s);
    const winnerId = s.winnerId ?? standings[0]?.id;
    const winnerName = winnerId ? s.players[winnerId]?.name : "";

    return {
      isFinished: true,
      winner: {
        players: winnerId ? [winnerId] : [],
        summary: winnerName
          ? `👑 ${winnerName} فاز بكنز الجوهر 3D!`
          : "انتهت المباراة!",
      },
      scoreboard: standings.map((r) => ({
        id: r.id,
        label: r.name,
        score: r.points,
      })),
    };
  },
};
