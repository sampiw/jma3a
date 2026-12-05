import {
  computeCardPayment,
  getTotalTokens,
  isNobleEligible,
} from "./cards";
import {
  ALL_TOKEN_COLORS,
  CardTier,
  GEM_COLORS,
  GemColor,
  KenzAction,
  KenzCard,
  KenzGameState,
  KenzPlayerState,
  TokenColor,
} from "./types";

export const KENZ_BOT_NAMES: readonly string[] = [
  "سيدي عمر",
  "للا مريم",
  "المعلم أمين",
  "الشريفة نادية",
];

interface CandidateCard {
  card: KenzCard;
  fromReserved: boolean;
}

function getAllVisibleMarketCards(state: KenzGameState): KenzCard[] {
  const out: KenzCard[] = [];
  for (const tier of [3, 2, 1] as CardTier[]) {
    for (const c of state.market[tier]) {
      if (c) out.push(c);
    }
  }
  return out;
}

function computeNobleDemand(
  state: KenzGameState,
  player: KenzPlayerState
): Record<GemColor, number> {
  const demand: Record<GemColor, number> = {
    diamond: 0,
    sapphire: 0,
    emerald: 0,
    ruby: 0,
    onyx: 0,
  };

  for (const noble of state.nobles) {
    let totalGap = 0;
    for (const c of GEM_COLORS) {
      const req = noble.requirement[c] ?? 0;
      const gap = Math.max(0, req - (player.discounts[c] ?? 0));
      totalGap += gap;
    }
    if (totalGap === 0) continue;
    // Nobles closer to completion weigh much more heavily
    const closenessWeight = totalGap <= 2 ? 3.2 : totalGap <= 4 ? 1.8 : 0.8;
    for (const c of GEM_COLORS) {
      const req = noble.requirement[c] ?? 0;
      const gap = Math.max(0, req - (player.discounts[c] ?? 0));
      if (gap > 0) {
        demand[c] += closenessWeight * (1 + (req - gap) * 0.25);
      }
    }
  }
  return demand;
}

function wouldTriggerNobleAfterBuying(
  state: KenzGameState,
  player: KenzPlayerState,
  bonus: GemColor
): boolean {
  const nextDiscounts: Record<GemColor, number> = {
    ...player.discounts,
    [bonus]: (player.discounts[bonus] ?? 0) + 1,
  };
  return state.nobles.some((n) => isNobleEligible(nextDiscounts, n));
}

function scoreCardDesirability(
  state: KenzGameState,
  player: KenzPlayerState,
  card: KenzCard,
  fromReserved: boolean,
  nobleDemand: Record<GemColor, number>,
  isGrandmaster: boolean
): number {
  const payment = computeCardPayment(player, card);
  const totalDiscounts = GEM_COLORS.reduce(
    (acc, c) => acc + (player.discounts[c] ?? 0),
    0
  );
  const lateGame = player.points >= state.settings.targetPoints - 6 || totalDiscounts >= 8;
  const nobleNow = wouldTriggerNobleAfterBuying(state, player, card.bonus);

  let score = 0;
  // Prestige value
  score += card.points * (lateGame ? 16 : 11);
  if (nobleNow) score += 36;

  // Immediate win check
  const projectedPts = player.points + card.points + (nobleNow ? 3 : 0);
  if (projectedPts >= state.settings.targetPoints) {
    score += 200 + projectedPts * 5;
  }

  // Discount engine building value (stronger early game)
  const engineWeight = lateGame ? 3.5 : 8.5;
  score += engineWeight + (nobleDemand[card.bonus] ?? 0) * (isGrandmaster ? 2.6 : 1.7);

  // Market synergy: how many visible Tier 2/3 cards want this bonus color?
  if (isGrandmaster) {
    let marketSynergy = 0;
    for (const tier of [2, 3] as CardTier[]) {
      for (const m of state.market[tier]) {
        if (!m) continue;
        const need = Math.max(0, (m.cost[card.bonus] ?? 0) - player.discounts[card.bonus]);
        if (need >= 3) marketSynergy += 1.2 + m.points * 0.25;
      }
    }
    score += marketSynergy;
  }

  // Reserved card payoff
  if (fromReserved) score += 4.5;

  // Cost efficiency & closeness
  let totalNetCost = 0;
  for (const c of GEM_COLORS) {
    totalNetCost += payment.byColor[c].netCost;
  }
  score -= totalNetCost * (lateGame ? 0.5 : 0.9);
  score -= payment.missingTotal * (isGrandmaster ? 5.5 : 4.5);

  // Prefer not burning gold jokers on zero-point Tier 1 cards if avoidable
  if (card.points === 0 && payment.goldNeeded > 0) {
    score -= payment.goldNeeded * 2.5;
  }

  return score;
}

function decideDiscardAction(
  state: KenzGameState,
  player: KenzPlayerState
): KenzAction {
  const countToDiscard = Math.max(1, state.mustDiscardCount);
  const nobleDemand = computeNobleDemand(state, player);
  const isGrandmaster = state.settings.botDifficulty === "GRANDMASTER";

  // Find our primary target card so we keep gems needed for it
  const candidates: CandidateCard[] = [
    ...player.reserved.map((card) => ({ card, fromReserved: true })),
    ...getAllVisibleMarketCards(state).map((card) => ({ card, fromReserved: false })),
  ];
  candidates.sort(
    (a, b) =>
      scoreCardDesirability(state, player, b.card, b.fromReserved, nobleDemand, isGrandmaster) -
      scoreCardDesirability(state, player, a.card, a.fromReserved, nobleDemand, isGrandmaster)
  );
  const target = candidates[0]?.card ?? null;

  // Assign keep-priority to each token color
  const keepScore: Record<TokenColor, number> = {
    diamond: 0,
    sapphire: 0,
    emerald: 0,
    ruby: 0,
    onyx: 0,
    gold: 100, // Never discard wild gold unless no other choice
  };

  for (const c of GEM_COLORS) {
    const needed = target
      ? Math.max(0, (target.cost[c] ?? 0) - player.discounts[c])
      : 0;
    keepScore[c] = needed * 10 + (nobleDemand[c] ?? 0) * 1.5;
  }

  const discard: Partial<Record<TokenColor, number>> = {};
  const workingTokens: Record<TokenColor, number> = { ...player.tokens };
  let remaining = countToDiscard;

  while (remaining > 0) {
    // Pick color with lowest keep priority (and excess over target need)
    let bestColor: TokenColor | null = null;
    let lowestScore = Infinity;

    for (const c of ALL_TOKEN_COLORS) {
      if (workingTokens[c] <= 0) continue;
      let s = keepScore[c];
      if (c !== "gold" && target) {
        const needed = Math.max(0, (target.cost[c] ?? 0) - player.discounts[c]);
        if (workingTokens[c] > needed) {
          s -= 25; // Surplus gem beyond target card requirement
        }
      }
      if (s < lowestScore) {
        lowestScore = s;
        bestColor = c;
      }
    }

    if (!bestColor) break;
    workingTokens[bestColor] -= 1;
    discard[bestColor] = (discard[bestColor] ?? 0) + 1;
    remaining -= 1;
  }

  return { type: "DISCARD_GEMS", gems: discard };
}

function findThreateningOpponentCard(
  state: KenzGameState,
  botId: string,
  isGrandmaster: boolean
): KenzCard | null {
  const targetPts = state.settings.targetPoints;
  const visible = getAllVisibleMarketCards(state);
  let bestThreat: { card: KenzCard; threatScore: number } | null = null;

  for (const pid of state.turnOrder) {
    if (pid === botId) continue;
    const opp = state.players[pid];
    if (!opp) continue;
    // Only bother blocking if opponent is reasonably close to winning
    if (opp.points < targetPts - (isGrandmaster ? 6 : 4)) continue;

    for (const card of visible) {
      if (card.points === 0) continue;
      const oppPayment = computeCardPayment(opp, card);
      const nobleBonus = wouldTriggerNobleAfterBuying(state, opp, card.bonus) ? 3 : 0;
      const oppNextPts = opp.points + card.points + nobleBonus;

      if (oppPayment.canAfford && oppNextPts >= targetPts) {
        const threatScore = 100 + oppNextPts * 5 + card.points * 3;
        if (!bestThreat || threatScore > bestThreat.threatScore) {
          bestThreat = { card, threatScore };
        }
      } else if (
        isGrandmaster &&
        oppPayment.missingTotal <= 1 &&
        oppNextPts >= targetPts &&
        card.points >= 3
      ) {
        const threatScore = 60 + card.points * 4;
        if (!bestThreat || threatScore > bestThreat.threatScore) {
          bestThreat = { card, threatScore };
        }
      }
    }
  }

  return bestThreat?.card ?? null;
}

export function decideBotAction(
  state: KenzGameState,
  botId: string
): KenzAction | null {
  const player = state.players[botId];
  if (!player || state.phase === "FINISHED") return null;

  if (state.phase === "DISCARD") {
    return decideDiscardAction(state, player);
  }

  const isGrandmaster = state.settings.botDifficulty === "GRANDMASTER";
  const nobleDemand = computeNobleDemand(state, player);
  const marketCards = getAllVisibleMarketCards(state);

  const allCandidates: CandidateCard[] = [
    ...player.reserved.map((card) => ({ card, fromReserved: true })),
    ...marketCards.map((card) => ({ card, fromReserved: false })),
  ];

  // 1. Check all affordable cards
  const affordable = allCandidates.filter((c) =>
    computeCardPayment(player, c.card).canAfford
  );

  if (affordable.length > 0) {
    affordable.sort(
      (a, b) =>
        scoreCardDesirability(state, player, b.card, b.fromReserved, nobleDemand, isGrandmaster) -
        scoreCardDesirability(state, player, a.card, a.fromReserved, nobleDemand, isGrandmaster)
    );
    const bestBuy = affordable[0];
    const nobleNow = wouldTriggerNobleAfterBuying(state, player, bestBuy.card.bonus);
    const winsNow =
      player.points + bestBuy.card.points + (nobleNow ? 3 : 0) >=
      state.settings.targetPoints;

    if (winsNow) {
      return {
        type: "BUY_CARD",
        cardId: bestBuy.card.id,
        fromReserved: bestBuy.fromReserved,
      };
    }

    // Check if an opponent is about to win on a DIFFERENT market card that we should block-reserve first
    if (player.reserved.length < 3) {
      const threat = findThreateningOpponentCard(state, botId, isGrandmaster);
      if (threat && threat.id !== bestBuy.card.id && bestBuy.card.points < 3) {
        return { type: "RESERVE_CARD", cardId: threat.id };
      }
    }

    // In Grandmaster late-game, don't burn tokens on a 0-pt card if a 3-5pt card is 1 turn away and affordable without it
    const totalDiscounts = GEM_COLORS.reduce(
      (acc, c) => acc + (player.discounts[c] ?? 0),
      0
    );
    const shouldSkipZeroPt =
      isGrandmaster &&
      bestBuy.card.points === 0 &&
      !nobleNow &&
      totalDiscounts >= 9 &&
      allCandidates.some((c) => {
        if (c.card.points < 3) return false;
        const p = computeCardPayment(player, c.card);
        return p.missingTotal <= 2;
      });

    if (!shouldSkipZeroPt) {
      return {
        type: "BUY_CARD",
        cardId: bestBuy.card.id,
        fromReserved: bestBuy.fromReserved,
      };
    }
  }

  // 2. Blocking Reserve when opponent is 1 turn from winning
  if (player.reserved.length < 3) {
    const threat = findThreateningOpponentCard(state, botId, isGrandmaster);
    if (threat) {
      return { type: "RESERVE_CARD", cardId: threat.id };
    }
  }

  // 3. Pick target cards to build toward
  const unaffordable = allCandidates.filter(
    (c) => !computeCardPayment(player, c.card).canAfford
  );
  unaffordable.sort(
    (a, b) =>
      scoreCardDesirability(state, player, b.card, b.fromReserved, nobleDemand, isGrandmaster) -
      scoreCardDesirability(state, player, a.card, a.fromReserved, nobleDemand, isGrandmaster)
  );

  // Grandmaster proactive reserve of a juicy high-prestige card that is nearly affordable + grabs Gold!
  if (
    isGrandmaster &&
    player.reserved.length < 2 &&
    state.bank.gold > 0 &&
    getTotalTokens(player.tokens) <= 9
  ) {
    const primeReserve = unaffordable.find((c) => {
      if (c.fromReserved) return false;
      if (c.card.points < 2) return false;
      const pay = computeCardPayment(player, c.card);
      return pay.missingTotal <= 2;
    });
    if (primeReserve) {
      return { type: "RESERVE_CARD", cardId: primeReserve.card.id };
    }
  }

  // 4. Compute gem color priorities from top 3 target cards
  const colorWeight: Record<GemColor, number> = {
    diamond: 0.1,
    sapphire: 0.1,
    emerald: 0.1,
    ruby: 0.1,
    onyx: 0.1,
  };
  const primaryNeeds: Record<GemColor, number> = {
    diamond: 0,
    sapphire: 0,
    emerald: 0,
    ruby: 0,
    onyx: 0,
  };

  const topTargets = unaffordable.slice(0, 3);
  topTargets.forEach((cand, idx) => {
    const weight = idx === 0 ? 10 : idx === 1 ? 4 : 2;
    const pay = computeCardPayment(player, cand.card);
    for (const c of GEM_COLORS) {
      const short = Math.max(0, pay.byColor[c].netCost - pay.byColor[c].haveTokens);
      if (short > 0) {
        colorWeight[c] += weight * (1 + Math.min(short, 3) * 0.45);
        if (idx === 0) primaryNeeds[c] = short;
      }
    }
  });

  // Evaluate best 2-of-same take (if bank >= 4)
  let bestPairColor: GemColor | null = null;
  let bestPairScore = -1;
  for (const c of GEM_COLORS) {
    if (state.bank[c] >= 4 && primaryNeeds[c] >= 2) {
      const s = colorWeight[c] * 1.45 + (primaryNeeds[c] >= 3 ? 6 : 2);
      if (s > bestPairScore) {
        bestPairScore = s;
        bestPairColor = c;
      }
    }
  }

  // Evaluate best 3-distinct take
  const availableColors = GEM_COLORS.filter((c) => state.bank[c] > 0).sort(
    (a, b) => colorWeight[b] - colorWeight[a]
  );

  const distinctPick = availableColors.slice(0, Math.min(3, availableColors.length));
  const distinctScore = distinctPick.reduce((acc, c) => acc + colorWeight[c], 0);

  // If 2-same beats 3-distinct (e.g. primary target really needs 2+ of one color and fewer than 3 colors needed)
  const neededColorCount = GEM_COLORS.filter((c) => primaryNeeds[c] > 0 && state.bank[c] > 0).length;
  if (
    bestPairColor &&
    (bestPairScore > distinctScore || (neededColorCount === 1 && state.bank[bestPairColor] >= 4))
  ) {
    return {
      type: "TAKE_GEMS",
      gems: { [bestPairColor]: 2 },
    };
  }

  if (distinctPick.length > 0) {
    const gems: Partial<Record<GemColor, number>> = {};
    for (const c of distinctPick) {
      gems[c] = 1;
    }
    return { type: "TAKE_GEMS", gems };
  }

  // 5. Fallback if bank has zero non-gold tokens left
  if (player.reserved.length < 3) {
    if (marketCards.length > 0) {
      return { type: "RESERVE_CARD", cardId: marketCards[0].id };
    }
    for (const tier of [1, 2, 3] as CardTier[]) {
      if (state.decks[tier].length > 0) {
        return { type: "RESERVE_CARD", tier };
      }
    }
  }

  // Absolute fallback: if any affordable card was skipped earlier, buy it
  if (affordable.length > 0) {
    return {
      type: "BUY_CARD",
      cardId: affordable[0].card.id,
      fromReserved: affordable[0].fromReserved,
    };
  }

  return null;
}
