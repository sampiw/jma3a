import {
  CARTA_RANKS,
  CARTA_SUITS,
  CartaCard,
  CartaRank,
  RondaAnnouncementKind,
  RondaCardHint,
  RondaEsteWindow,
  RondaGameStyle,
} from "./types";

/**
 * Mulberry32 deterministic PRNG step.
 * Returns [nextState, floatIn0To1].
 */
export function nextRng(state: number): [number, number] {
  let t = (state + 0x6d2b79f5) | 0;
  const nextState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const val = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [nextState, val];
}

export function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/** Generate the authentic 40-card Moroccan Carta deck. */
export function createMoroccanDeck(): CartaCard[] {
  const cards: CartaCard[] = [];
  for (const suit of CARTA_SUITS) {
    for (const rank of CARTA_RANKS) {
      cards.push({
        id: `${suit}_${rank}`,
        suit,
        rank,
      });
    }
  }
  return cards;
}

export function createEmptySeenCounts(): Record<CartaRank, number> {
  return {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
    7: 0,
    10: 0,
    11: 0,
    12: 0,
  };
}

/**
 * Authentic Moroccan Carta sequence order:
 * 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7 -> 10 -> 11 -> 12
 * (7 chains directly into 10 because 8 & 9 do not exist in Carta!)
 */
export function getNextCartaRank(rank: CartaRank): CartaRank | null {
  const idx = CARTA_RANKS.indexOf(rank);
  if (idx < 0 || idx >= CARTA_RANKS.length - 1) return null;
  return CARTA_RANKS[idx + 1];
}

export function getCartaRankOrder(rank: CartaRank): number {
  return CARTA_RANKS.indexOf(rank);
}

/**
 * Deal 4 distinct-rank face-up cards for the start of a deck round,
 * returning { tableCards, remainingDeck } with exact 40-card conservation.
 */
export function dealInitialDistinctTableCards(
  shuffledDeck: CartaCard[],
  rng: () => number
): { tableCards: CartaCard[]; remainingDeck: CartaCard[] } {
  const tableCards: CartaCard[] = [];
  const usedRanks = new Set<CartaRank>();
  const deferred: CartaCard[] = [];
  const remaining: CartaCard[] = [];

  for (let i = 0; i < shuffledDeck.length; i++) {
    const card = shuffledDeck[i];
    if (tableCards.length < 4) {
      if (!usedRanks.has(card.rank)) {
        usedRanks.add(card.rank);
        tableCards.push(card);
      } else {
        deferred.push(card);
      }
    } else {
      remaining.push(card);
    }
  }

  // Re-shuffle any deferred duplicate-rank cards back into remaining deck
  const combinedRemaining =
    deferred.length > 0 ? shuffleWithRng([...deferred, ...remaining], rng) : remaining;

  return {
    tableCards,
    remainingDeck: combinedRemaining,
  };
}

/**
 * Compute all cards on the table captured by playing `playedRank`.
 * Matches `playedRank` first, then climbs consecutive Carta ranks (e.g. 7 -> 10 -> 11).
 */
export function getTableCaptureChain(
  tableCards: readonly CartaCard[],
  playedRank: CartaRank
): CartaCard[] {
  const firstMatches = tableCards.filter((c) => c.rank === playedRank);
  if (firstMatches.length === 0) return [];

  const captured: CartaCard[] = [...firstMatches];
  let nextRank = getNextCartaRank(playedRank);

  while (nextRank !== null) {
    const chainMatches = tableCards.filter((c) => c.rank === nextRank);
    if (chainMatches.length === 0) break;
    captured.push(...chainMatches);
    nextRank = getNextCartaRank(nextRank);
  }

  return captured;
}

/**
 * Detect Ronda (pair of same rank) or Tringa (3 of same rank) in a 3-card hand.
 */
export function detectHandAnnouncement(
  hand: readonly CartaCard[]
): { kind: RondaAnnouncementKind; rank: CartaRank; basePoints: number } | null {
  if (hand.length < 2) return null;
  const counts = new Map<CartaRank, number>();
  for (const card of hand) {
    counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  }

  let bestRank: CartaRank | null = null;
  let bestCount = 0;

  for (const [rank, count] of counts.entries()) {
    if (count >= 2 && (count > bestCount || (count === bestCount && bestRank !== null && rank > bestRank))) {
      bestCount = count;
      bestRank = rank;
    }
  }

  if (bestRank === null || bestCount < 2) return null;
  if (bestCount >= 3) {
    return { kind: "TRINGA", rank: bestRank, basePoints: 5 };
  }
  return { kind: "RONDA", rank: bestRank, basePoints: 1 };
}

/**
 * Compute Este points for a given Este level and Moroccan Carta gameStyle.
 */
export function getEstePoints(
  level: 0 | 1 | 2 | 3,
  gameStyle: RondaGameStyle = "CLASSIC"
): number {
  if (level === 0) return 0;
  if (gameStyle === "ROYAL_STAKES") {
    if (level === 1) return 2;
    if (level === 2) return 10;
    return 20;
  }
  if (gameStyle === "ESTE_KNOCKOUT") {
    if (level === 1) return 2;
    if (level === 2) return 6;
    return 12;
  }
  if (level === 1) return 1;
  if (level === 2) return 5;
  return 10;
}

/** Points stolen from opponent team on Este (1 pt in ESTE_KNOCKOUT, 0 otherwise). */
export function getEsteStealPoints(
  level: 0 | 1 | 2 | 3,
  gameStyle: RondaGameStyle = "CLASSIC"
): number {
  return level > 0 && gameStyle === "ESTE_KNOCKOUT" ? 1 : 0;
}

/** Points awarded for Missa (table sweep) per gameStyle. */
export function getMissaPoints(gameStyle: RondaGameStyle = "CLASSIC"): number {
  return gameStyle === "ROYAL_STAKES" || gameStyle === "ESTE_KNOCKOUT" ? 2 : 1;
}

/** Points awarded for Ronda / Tringa per gameStyle. */
export function getAnnouncementPoints(
  kind: RondaAnnouncementKind,
  gameStyle: RondaGameStyle = "CLASSIC"
): number {
  const base = kind === "TRINGA" ? 5 : 1;
  return gameStyle === "ROYAL_STAKES" ? base * 2 : base;
}

/**
 * Evaluate instant 1-tap UI hint for a single card in hand.
 */
export function evaluateCardHint(
  card: CartaCard,
  tableCards: readonly CartaCard[],
  esteWindow: RondaEsteWindow | null,
  isVeryLastCardOfDeck: boolean,
  gameStyle: RondaGameStyle = "CLASSIC"
): RondaCardHint {
  const captured = getTableCaptureChain(tableCards, card.rank);
  const canCapture = captured.length > 0;

  let esteLevel: 0 | 1 | 2 | 3 = 0;
  if (esteWindow && esteWindow.rank === card.rank) {
    if (esteWindow.nextLevel === 1 && canCapture) {
      esteLevel = 1;
    } else if (esteWindow.nextLevel === 2) {
      esteLevel = 2;
    } else if (esteWindow.nextLevel === 3) {
      esteLevel = 3;
    }
  }

  const estePoints = getEstePoints(esteLevel, gameStyle);
  const stealPts = getEsteStealPoints(esteLevel, gameStyle);
  const missaPts = getMissaPoints(gameStyle);
  const isMissa =
    canCapture &&
    captured.length === tableCards.length &&
    !isVeryLastCardOfDeck;

  const captureTotal = canCapture ? captured.length + 1 : 0;

  let badgeText: string | null = null;
  if (esteLevel === 3) {
    badgeText = `💥 تريبل إيستي +${estePoints}!`;
  } else if (esteLevel === 2) {
    badgeText = `🔥 دوبل إيستي +${estePoints}!`;
  } else if (esteLevel === 1 && isMissa) {
    badgeText = `🔥 إيستي + ميسا (+${estePoints + missaPts})!`;
  } else if (esteLevel === 1) {
    badgeText =
      stealPts > 0
        ? `🔥 إيستي +${estePoints} (سرقة -${stealPts})!`
        : `🔥 إيستي +${estePoints}!`;
  } else if (isMissa) {
    badgeText = `✨ ميسا +${missaPts}!`;
  } else if (canCapture) {
    badgeText =
      captureTotal >= 3
        ? `✨ ياكل +${captureTotal} أوراق!`
        : `✨ ياكل ${captureTotal} أوراق`;
  }

  return {
    cardId: card.id,
    canCapture,
    captureTotal,
    capturedTableCardIds: captured.map((c) => c.id),
    isEste: esteLevel > 0,
    esteLevel,
    estePoints,
    isMissa,
    badgeText,
  };
}
