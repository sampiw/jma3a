import {
  CARTA_RANKS,
  CARTA_SUITS,
  CartaCard,
  CartaRank,
  CartaSuit,
  Hez2CardHint,
  Hez2GameStyle,
} from "./types";

/**
 * Deterministic PRNG step (Mulberry32 style) returning [nextState, float in [0, 1)).
 */
export function nextRng(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const val = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [next, val];
}

/**
 * Fisher-Yates shuffle using a provided RNG function.
 */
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

/**
 * Authentic 40-card Moroccan Carta deck (no 8s or 9s):
 * 4 suits (dheb, syouf, kissan, gourz) x 10 ranks (1-7, 10-12).
 */
export function createMoroccanDeck(): CartaCard[] {
  const deck: CartaCard[] = [];
  for (const suit of CARTA_SUITS) {
    for (const rank of CARTA_RANKS) {
      deck.push({
        id: `${suit}_${rank}`,
        suit,
        rank,
      });
    }
  }
  return deck;
}

export function isSpecialRank(
  rank: CartaRank,
  gameStyle: Hez2GameStyle = "CLASSIC"
): boolean {
  if (rank === 1 || rank === 2 || rank === 7) return true;
  if (gameStyle === "NAR_CHAOS" && (rank === 10 || rank === 12)) return true;
  return false;
}

export function isValidCartaSuit(value: unknown): value is CartaSuit {
  return (
    value === "dheb" ||
    value === "syouf" ||
    value === "kissan" ||
    value === "gourz"
  );
}

/**
 * Pick a clean non-special starting card for the center discard pile.
 * Falls back to index 0 only if no non-special card remains.
 */
export function pickStartingDiscardCard(
  deck: CartaCard[],
  gameStyle: Hez2GameStyle = "CLASSIC"
): {
  startCard: CartaCard;
  remainingDeck: CartaCard[];
} {
  const copy = [...deck];
  const idx = copy.findIndex((c) => !isSpecialRank(c.rank, gameStyle));
  const pickIdx = idx >= 0 ? idx : 0;
  const [startCard] = copy.splice(pickIdx, 1);
  return {
    startCard,
    remainingDeck: copy,
  };
}

/**
 * Authentic Moroccan Hez 2 play legality:
 * - If pendingDraw > 0 (active +2/+4/+6 stack): ONLY another `2` can be played!
 * - Otherwise (pendingDraw === 0): play any `7` (Wild), or match `activeSuit`, or match `topCard.rank`.
 */
export function canPlayCard(
  card: CartaCard,
  topCard: CartaCard,
  activeSuit: CartaSuit,
  pendingDraw: number
): boolean {
  if (pendingDraw > 0) {
    return card.rank === 2;
  }
  if (card.rank === 7) {
    return true;
  }
  return card.suit === activeSuit || card.rank === topCard.rank;
}

export function getPlayableCards(
  hand: readonly CartaCard[],
  topCard: CartaCard,
  activeSuit: CartaSuit,
  pendingDraw: number
): CartaCard[] {
  return hand.filter((c) => canPlayCard(c, topCard, activeSuit, pendingDraw));
}

/**
 * Produce a crystal-clear mobile-first action hint for each card in the player's hand.
 */
export function evaluateHez2CardHint(
  card: CartaCard,
  topCard: CartaCard,
  activeSuit: CartaSuit,
  pendingDraw: number,
  gameStyle: Hez2GameStyle = "CLASSIC"
): Hez2CardHint {
  const special = isSpecialRank(card.rank, gameStyle);

  if (pendingDraw > 0) {
    if (card.rank === 2) {
      return {
        playable: true,
        reason: "CHAIN_TWO",
        requiresSuitPick: false,
        powerTagAr: `🔥 ردّها +${pendingDraw + 2}!`,
        isSpecial: true,
      };
    }
    return {
      playable: false,
      reason: "BLOCKED",
      requiresSuitPick: false,
      powerTagAr: null,
      isSpecial: special,
    };
  }

  if (card.rank === 7) {
    return {
      playable: true,
      reason: "WILD_SEVEN",
      requiresSuitPick: true,
      powerTagAr: "🎨 بدل اللون",
      isSpecial: true,
    };
  }

  const matchesSuit = card.suit === activeSuit;
  const matchesRank = card.rank === topCard.rank;

  if (!matchesSuit && !matchesRank) {
    return {
      playable: false,
      reason: "BLOCKED",
      requiresSuitPick: false,
      powerTagAr: null,
      isSpecial: special,
    };
  }

  let powerTagAr = "✓ لعب";
  if (card.rank === 2) {
    powerTagAr = "+2 هز!";
  } else if (card.rank === 1) {
    powerTagAr = "⛔ سكت!";
  } else if (gameStyle === "NAR_CHAOS" && card.rank === 10) {
    powerTagAr = "🔄 قلب الدور!";
  } else if (gameStyle === "NAR_CHAOS" && card.rank === 12) {
    powerTagAr = "⚡ عاود لعب!";
  }

  return {
    playable: true,
    reason: matchesSuit ? "MATCH_SUIT" : "MATCH_RANK",
    requiresSuitPick: false,
    powerTagAr,
    isSpecial: special,
  };
}

const SUIT_ORDER: Record<CartaSuit, number> = {
  dheb: 0,
  syouf: 1,
  kissan: 2,
  gourz: 3,
};

/**
 * Sort a hand cleanly by Moroccan suit then rank so players scan their options in 0.2 seconds.
 */
export function sortHandForDisplay(hand: readonly CartaCard[]): CartaCard[] {
  return [...hand].sort((a, b) => {
    const suitDiff = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
    if (suitDiff !== 0) return suitDiff;
    return a.rank - b.rank;
  });
}

export function countSuitsInHand(
  hand: readonly CartaCard[],
  excludeCardId?: string
): Record<CartaSuit, number> {
  const counts: Record<CartaSuit, number> = {
    dheb: 0,
    syouf: 0,
    kissan: 0,
    gourz: 0,
  };
  for (const c of hand) {
    if (excludeCardId && c.id === excludeCardId) continue;
    counts[c.suit] += 1;
  }
  return counts;
}
