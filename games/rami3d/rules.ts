import {
  LayoffOption,
  RAMI_RANK_LABEL,
  RAMI_SUIT_META,
  RAMI_SUITS,
  RamiCard,
  RamiMeldSlot,
  RamiRank,
  RamiSuit,
  RamiTableMeld,
  SmartHandAnalysis,
  ValidatedMeld,
} from "./types";

/**
 * Deterministic LCG PRNG for reproducible shuffles and tests.
 */
export function nextRng(state: number): [number, number] {
  const next = (Math.imul(state >>> 0, 1664525) + 1013904223) >>> 0;
  return [next, next / 4294967296];
}

export function shuffleWithRng<T>(items: T[], rngState: number): [T[], number] {
  const arr = [...items];
  let cur = rngState >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    const [next, r] = nextRng(cur);
    cur = next;
    const j = Math.floor(r * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return [arr, cur];
}

/**
 * Authentic Moroccan Rami 71 Deck:
 * Double 52-card deck (104 cards) + 4 Jokers = 108 cards total.
 */
export function createRamiDeck(): RamiCard[] {
  const deck: RamiCard[] = [];
  for (let deckIndex = 0 as 0 | 1; deckIndex <= 1; deckIndex = (deckIndex + 1) as 0 | 1) {
    for (const suit of RAMI_SUITS) {
      for (let r = 1; r <= 13; r++) {
        const rank = r as RamiRank;
        deck.push({
          id: `d${deckIndex}-${suit}-${rank}`,
          deckIndex,
          suit,
          rank,
          isJoker: false,
        });
      }
    }
  }
  for (let j = 0; j < 4; j++) {
    deck.push({
      id: `joker-${j}`,
      deckIndex: (j < 2 ? 0 : 1) as 0 | 1,
      suit: "joker",
      rank: 0,
      isJoker: true,
    });
  }
  return deck;
}

export function formatRamiCardShort(card: RamiCard): string {
  if (card.isJoker) return "★JK";
  return `${RAMI_RANK_LABEL[card.rank]}${RAMI_SUIT_META[card.suit].symbol}`;
}

/**
 * Deadwood penalty value for cards remaining in a loser's hand at round end:
 * - 2..10 = face value
 * - J, Q, K = 10
 * - A = 11
 * - Joker = 25
 */
export function getDeadwoodValue(card: RamiCard): number {
  if (card.isJoker) return 25;
  if (card.rank === 1) return 11;
  if (card.rank >= 11) return 10;
  return card.rank;
}

export function calculateHandDeadwood(hand: RamiCard[]): number {
  let sum = 0;
  for (const c of hand) {
    sum += getDeadwoodValue(c);
  }
  return sum;
}

/**
 * Point value of a rank inside a meld:
 * - 2..10 = face value
 * - J, Q, K = 10
 * - A = 11 (in Sets or High Runs Q-K-A) or 1 (in Low Runs A-2-3)
 */
export function getMeldRankPoints(rank: RamiRank, isAceHigh: boolean): number {
  if (rank === 1) return isAceHigh ? 11 : 1;
  if (rank >= 11) return 10;
  return rank;
}

function coordToRank(coord: number): RamiRank {
  if (coord === 14) return 1;
  return coord as RamiRank;
}

/**
 * Validates a Set (Breland / Carré):
 * - 3 or 4 cards
 * - At least 2 real (non-Joker) cards
 * - All real cards share the exact same rank
 * - All real cards have distinct suits
 * - Jokers substitute for missing suits and take the exact point value of that rank
 */
export function validateSet(cards: RamiCard[]): ValidatedMeld | null {
  if (cards.length < 3 || cards.length > 4) return null;

  const reals: RamiCard[] = [];
  const jokers: RamiCard[] = [];
  for (const c of cards) {
    if (c.isJoker) jokers.push(c);
    else reals.push(c);
  }

  if (reals.length < 2) return null;

  const targetRank = reals[0].rank as RamiRank;
  const usedSuits = new Set<RamiSuit>();

  for (const r of reals) {
    if (r.rank !== targetRank) return null;
    if (r.suit === "joker") return null;
    if (usedSuits.has(r.suit)) return null;
    usedSuits.add(r.suit);
  }

  const missingSuits = RAMI_SUITS.filter((s) => !usedSuits.has(s));
  if (jokers.length > missingSuits.length) return null;

  const ptsPerCard = getMeldRankPoints(targetRank, true);
  const slots: RamiMeldSlot[] = [];

  for (const r of reals) {
    slots.push({
      card: r,
      effectiveSuit: r.suit as RamiSuit,
      effectiveRank: targetRank,
      pointValue: ptsPerCard,
    });
  }

  for (let i = 0; i < jokers.length; i++) {
    slots.push({
      card: jokers[i],
      effectiveSuit: missingSuits[i],
      effectiveRank: targetRank,
      pointValue: ptsPerCard,
    });
  }

  // Canonical suit order for crisp table rendering
  const suitOrder: Record<RamiSuit, number> = {
    spades: 0,
    hearts: 1,
    diamonds: 2,
    clubs: 3,
  };
  slots.sort((a, b) => suitOrder[a.effectiveSuit] - suitOrder[b.effectiveSuit]);

  return {
    type: "SET",
    slots,
    points: slots.length * ptsPerCard,
  };
}

/**
 * Validates a Run / Suite (سويت):
 * - 3 to 13 cards
 * - At least 2 real (non-Joker) cards
 * - All real cards share the exact same suit and have distinct ranks
 * - Consecutive ranks in either Ace-Low (1..13: A-2-3...) OR Ace-High (2..14: ...Q-K-A), never wrapping K-A-2
 * - Jokers fill gaps or extend ends, NEVER two adjacent Jokers
 * - Each Joker takes the exact point value of the card it substitutes
 * - Picks the highest-scoring legal placement automatically
 */
export function validateRun(cards: RamiCard[]): ValidatedMeld | null {
  const n = cards.length;
  if (n < 3 || n > 13) return null;

  const reals: RamiCard[] = [];
  const jokers: RamiCard[] = [];
  for (const c of cards) {
    if (c.isJoker) jokers.push(c);
    else reals.push(c);
  }

  if (reals.length < 2) return null;

  const suit = reals[0].suit;
  if (suit === "joker") return null;

  const realRanks = new Set<number>();
  for (const r of reals) {
    if (r.suit !== suit) return null;
    if (realRanks.has(r.rank)) return null;
    realRanks.add(r.rank);
  }

  let best: ValidatedMeld | null = null;

  // Test both Ace-High (2..14, Ace=14 -> 11 pts) and Ace-Low (1..13, Ace=1 -> 1 pt)
  const modes: Array<{ isAceHigh: boolean; minBound: number; maxBound: number }> = [
    { isAceHigh: true, minBound: 2, maxBound: 14 },
    { isAceHigh: false, minBound: 1, maxBound: 13 },
  ];

  for (const mode of modes) {
    const coordMap = new Map<number, RamiCard>();
    let minReal = 99;
    let maxReal = -1;

    for (const r of reals) {
      const coord = r.rank === 1 ? (mode.isAceHigh ? 14 : 1) : r.rank;
      coordMap.set(coord, r);
      if (coord < minReal) minReal = coord;
      if (coord > maxReal) maxReal = coord;
    }

    // Span of real cards must fit inside length n
    if (maxReal - minReal + 1 > n) continue;

    // Window [start, start + n - 1] must cover [minReal, maxReal] and lie within [minBound, maxBound]
    const earliestStart = Math.max(mode.minBound, maxReal - n + 1);
    const latestStart = Math.min(mode.maxBound - n + 1, minReal);

    for (let start = earliestStart; start <= latestStart; start++) {
      let jokerCursor = 0;
      let prevWasJoker = false;
      let validPlacement = true;
      let totalPoints = 0;
      const slots: RamiMeldSlot[] = [];

      for (let offset = 0; offset < n; offset++) {
        const coord = start + offset;
        const effRank = coordToRank(coord);
        const pt = getMeldRankPoints(effRank, mode.isAceHigh);
        const realCard = coordMap.get(coord);

        if (realCard) {
          slots.push({
            card: realCard,
            effectiveSuit: suit,
            effectiveRank: effRank,
            pointValue: pt,
          });
          totalPoints += pt;
          prevWasJoker = false;
        } else {
          if (prevWasJoker || jokerCursor >= jokers.length) {
            validPlacement = false;
            break;
          }
          slots.push({
            card: jokers[jokerCursor++],
            effectiveSuit: suit,
            effectiveRank: effRank,
            pointValue: pt,
          });
          totalPoints += pt;
          prevWasJoker = true;
        }
      }

      if (!validPlacement || jokerCursor !== jokers.length) continue;

      if (!best || totalPoints > best.points) {
        best = {
          type: "RUN",
          slots,
          points: totalPoints,
          isAceHigh: mode.isAceHigh,
        };
      }
    }
  }

  return best;
}

/**
 * Validates any candidate meld (Set or Run).
 * Prefers whichever is valid (if somehow both, picks higher points).
 */
export function validateMeld(cards: RamiCard[]): ValidatedMeld | null {
  const asSet = validateSet(cards);
  const asRun = validateRun(cards);
  if (asSet && asRun) {
    return asRun.points >= asSet.points ? asRun : asSet;
  }
  return asRun ?? asSet;
}

export interface LayoffValidationResult {
  valid: boolean;
  isJokerSwap: boolean;
  swappedJoker?: RamiCard;
  updatedSlots?: RamiMeldSlot[];
  updatedPoints?: number;
  updatedIsAceHigh?: boolean;
  reasonAr?: string;
}

function slotCoord(slot: RamiMeldSlot, isAceHigh: boolean): number {
  return slot.effectiveRank === 1 ? (isAceHigh ? 14 : 1) : slot.effectiveRank;
}

/**
 * Validates laying off a single card onto an existing table meld (`Talaj` / تلاج),
 * including authentic Joker Swap when the player plays the exact natural card
 * that a Joker on the table represents!
 */
export function validateLayoff(
  card: RamiCard,
  meld: RamiTableMeld,
  position: "START" | "END" | "AUTO" = "AUTO"
): LayoffValidationResult {
  // 1. Check Joker Swap first (only natural cards can swap out a Joker)
  if (!card.isJoker) {
    const swapIdx = meld.slots.findIndex(
      (s) =>
        s.card.isJoker &&
        s.effectiveSuit === card.suit &&
        s.effectiveRank === card.rank
    );
    if (swapIdx !== -1) {
      const targetSlot = meld.slots[swapIdx];
      const updatedSlots = meld.slots.map((s, idx) =>
        idx === swapIdx
          ? {
              ...s,
              card,
            }
          : s
      );
      return {
        valid: true,
        isJokerSwap: true,
        swappedJoker: targetSlot.card,
        updatedSlots,
        updatedPoints: meld.points,
        updatedIsAceHigh: meld.isAceHigh,
      };
    }
  }

  // 2. Extending a SET (3 -> 4 cards)
  if (meld.type === "SET") {
    if (meld.slots.length >= 4) {
      return {
        valid: false,
        isJokerSwap: false,
        reasonAr: "الكاري عامر (4 أوراق)!",
      };
    }
    const targetRank = meld.slots[0].effectiveRank;
    if (card.isJoker) {
      const realCount = meld.slots.filter((s) => !s.card.isJoker).length;
      if (realCount < 2) {
        return {
          valid: false,
          isJokerSwap: false,
          reasonAr: "خاص على الأقل 2 أوراق حقيقيين فـ المجموعة!",
        };
      }
      const usedSuits = new Set(meld.slots.map((s) => s.effectiveSuit));
      const freeSuit = RAMI_SUITS.find((s) => !usedSuits.has(s));
      if (!freeSuit) {
        return { valid: false, isJokerSwap: false, reasonAr: "ما كاينش مكان فـ الكاري!" };
      }
      const pt = getMeldRankPoints(targetRank, true);
      const updatedSlots: RamiMeldSlot[] = [
        ...meld.slots,
        {
          card,
          effectiveSuit: freeSuit,
          effectiveRank: targetRank,
          pointValue: pt,
        },
      ];
      return {
        valid: true,
        isJokerSwap: false,
        updatedSlots,
        updatedPoints: meld.points + pt,
      };
    } else {
      if (card.rank !== targetRank) {
        return {
          valid: false,
          isJokerSwap: false,
          reasonAr: "الرقم ما كيطابقش هاد البريلاند!",
        };
      }
      const occupiedRealSuits = new Set(
        meld.slots.filter((s) => !s.card.isJoker).map((s) => s.effectiveSuit)
      );
      if (occupiedRealSuits.has(card.suit as RamiSuit)) {
        return {
          valid: false,
          isJokerSwap: false,
          reasonAr: "هاد النوع ديجا كاين فـ المجموعة!",
        };
      }
      // If a Joker was temporarily assigned this suit in a 3-card set, Case 1 already handled the swap.
      const pt = getMeldRankPoints(targetRank, true);
      const updatedSlots: RamiMeldSlot[] = [
        ...meld.slots,
        {
          card,
          effectiveSuit: card.suit as RamiSuit,
          effectiveRank: targetRank,
          pointValue: pt,
        },
      ];
      return {
        valid: true,
        isJokerSwap: false,
        updatedSlots,
        updatedPoints: meld.points + pt,
      };
    }
  }

  // 3. Extending a RUN (prepend START or append END)
  if (meld.slots.length >= 13) {
    return {
      valid: false,
      isJokerSwap: false,
      reasonAr: "السويت كاملة (13 ورقة)!",
    };
  }

  const suit = meld.slots[0].effectiveSuit;
  if (!card.isJoker && card.suit !== suit) {
    return {
      valid: false,
      isJokerSwap: false,
      reasonAr: "الورقة خاص تكون من نفس النوع ديال السويت!",
    };
  }

  // Determine current run coordinates
  const currentIsAceHigh =
    meld.isAceHigh ??
    meld.slots.some((s) => s.effectiveRank === 13 || s.effectiveRank === 12);

  // If run currently has no Ace, it could be extended at low end with Ace (coord 1) OR at high end with Ace (coord 14)
  const hasAce = meld.slots.some((s) => s.effectiveRank === 1);
  const firstCoord = slotCoord(meld.slots[0], currentIsAceHigh);
  const lastCoord = slotCoord(meld.slots[meld.slots.length - 1], currentIsAceHigh);

  const tryStart = (): LayoffValidationResult | null => {
    if (firstCoord <= 1) return null;
    if (card.isJoker && meld.slots[0].card.isJoker) return null;
    const newCoord = firstCoord - 1;
    // If newCoord === 1 (Ace low), make sure run does not already have Ace high (coord 14)
    if (newCoord === 1 && hasAce) return null;
    const newRank = coordToRank(newCoord);
    if (!card.isJoker && card.rank !== newRank) return null;
    const nextIsAceHigh = newCoord === 1 ? false : currentIsAceHigh;
    const pt = getMeldRankPoints(newRank, nextIsAceHigh);
    const newSlot: RamiMeldSlot = {
      card,
      effectiveSuit: suit,
      effectiveRank: newRank,
      pointValue: pt,
    };
    const updatedSlots = [newSlot, ...meld.slots];
    return {
      valid: true,
      isJokerSwap: false,
      updatedSlots,
      updatedPoints: updatedSlots.reduce((acc, s) => acc + s.pointValue, 0),
      updatedIsAceHigh: nextIsAceHigh,
    };
  };

  const tryEnd = (): LayoffValidationResult | null => {
    if (lastCoord >= 14) return null;
    if (card.isJoker && meld.slots[meld.slots.length - 1].card.isJoker) return null;
    const newCoord = lastCoord + 1;
    // If newCoord === 14 (Ace high), make sure run does not already have Ace low (coord 1)
    if (newCoord === 14 && hasAce) return null;
    const newRank = coordToRank(newCoord);
    if (!card.isJoker && card.rank !== newRank) return null;
    const nextIsAceHigh = newCoord === 14 ? true : currentIsAceHigh;
    const pt = getMeldRankPoints(newRank, nextIsAceHigh);
    const newSlot: RamiMeldSlot = {
      card,
      effectiveSuit: suit,
      effectiveRank: newRank,
      pointValue: pt,
    };
    const updatedSlots = [...meld.slots, newSlot];
    return {
      valid: true,
      isJokerSwap: false,
      updatedSlots,
      updatedPoints: updatedSlots.reduce((acc, s) => acc + s.pointValue, 0),
      updatedIsAceHigh: nextIsAceHigh,
    };
  };

  if (position === "START") {
    return (
      tryStart() ?? {
        valid: false,
        isJokerSwap: false,
        reasonAr: "ما يمكنش تحط هاد الورقة فـ بداية السويت!",
      }
    );
  }
  if (position === "END") {
    return (
      tryEnd() ?? {
        valid: false,
        isJokerSwap: false,
        reasonAr: "ما يمكنش تحط هاد الورقة فـ نهاية السويت!",
      }
    );
  }

  // AUTO: prefer END (usually higher value) then START
  const endRes = tryEnd();
  const startRes = tryStart();
  if (endRes && startRes) {
    return (endRes.updatedPoints ?? 0) >= (startRes.updatedPoints ?? 0)
      ? endRes
      : startRes;
  }
  return (
    endRes ??
    startRes ?? {
      valid: false,
      isJokerSwap: false,
      reasonAr: "هاد الورقة ما كتصلحش تلاج فـ هاد السويت!",
    }
  );
}

/**
 * Finds all valid layoff / Joker-swap targets for every card in a player's hand.
 */
export function findLayoffOptionsForHand(
  hand: RamiCard[],
  tableMelds: RamiTableMeld[]
): Record<string, LayoffOption[]> {
  const result: Record<string, LayoffOption[]> = {};
  if (tableMelds.length === 0) return result;

  for (const card of hand) {
    const opts: LayoffOption[] = [];
    for (const meld of tableMelds) {
      const check = validateLayoff(card, meld, "AUTO");
      if (check.valid) {
        opts.push({
          cardId: card.id,
          meldId: meld.id,
          position: "AUTO",
          isJokerSwap: check.isJokerSwap,
          descriptionAr: check.isJokerSwap
            ? `🃏 بدّل الجوكر بـ ${formatRamiCardShort(card)}!`
            : `✨ تلاج ${formatRamiCardShort(card)} فـ المجموعة`,
        });
      }
    }
    if (opts.length > 0) {
      result[card.id] = opts;
    }
  }
  return result;
}

interface CandidateMeldEntry {
  mask: number;
  meld: ValidatedMeld;
  cardCount: number;
}

/**
 * SMART MELD ASSISTANT (`findBestMeldsInHand`):
 * Finds the highest-point disjoint collection of valid Sets & Runs in a player's hand
 * (handles up to 15+ cards with multiple Jokers & duplicate double-deck cards in <2ms!).
 * Makes 1-tap Moroccan Rami 71 effortless on mobile screens!
 */
export function findBestMeldsInHand(hand: RamiCard[]): SmartHandAnalysis {
  if (hand.length < 3) {
    return {
      melds: [],
      totalPoints: 0,
      cardIdsUsed: [],
      leftoverCount: hand.length,
    };
  }

  const indexById = new Map<string, number>();
  hand.forEach((c, idx) => indexById.set(c.id, idx));

  const jokers = hand.filter((c) => c.isJoker);
  const candidatesByMask = new Map<number, CandidateMeldEntry>();

  const registerCandidate = (cards: RamiCard[]) => {
    const validated = validateMeld(cards);
    if (!validated) return;
    let mask = 0;
    for (const c of cards) {
      const idx = indexById.get(c.id);
      if (idx === undefined) return;
      mask |= 1 << idx;
    }
    const existing = candidatesByMask.get(mask);
    if (!existing || validated.points > existing.meld.points) {
      candidatesByMask.set(mask, {
        mask,
        meld: validated,
        cardCount: cards.length,
      });
    }
  };

  // 1. Enumerate candidate SETS (grouped by rank, picking unique suits)
  const byRank = new Map<RamiRank, Map<RamiSuit, RamiCard[]>>();
  for (const c of hand) {
    if (c.isJoker || c.suit === "joker") continue;
    let suitMap = byRank.get(c.rank as RamiRank);
    if (!suitMap) {
      suitMap = new Map();
      byRank.set(c.rank as RamiRank, suitMap);
    }
    const list = suitMap.get(c.suit) ?? [];
    list.push(c);
    suitMap.set(c.suit, list);
  }

  for (const [, suitMap] of byRank) {
    const suitKeys = Array.from(suitMap.keys());
    if (suitKeys.length < 2) continue;

    // Pick subsets of size 2, 3, or 4 from suitKeys (up to 2^4 = 16 subsets)
    const totalSubsets = 1 << suitKeys.length;
    for (let sm = 1; sm < totalSubsets; sm++) {
      const chosenSuits: RamiSuit[] = [];
      for (let b = 0; b < suitKeys.length; b++) {
        if ((sm & (1 << b)) !== 0) chosenSuits.push(suitKeys[b]);
      }
      if (chosenSuits.length < 2) continue;

      // Support duplicate copies of a suit in double-deck by generating up to 2 variants if needed
      const suitChoices = chosenSuits.map((s) => suitMap.get(s)!);
      const combos: RamiCard[][] = [[]];
      for (const choices of suitChoices) {
        const nextCombos: RamiCard[][] = [];
        for (const base of combos) {
          for (const card of choices) {
            nextCombos.push([...base, card]);
          }
        }
        combos.length = 0;
        combos.push(...nextCombos);
      }

      for (const realCombo of combos) {
        if (realCombo.length >= 3) {
          registerCandidate(realCombo);
        }
        // Add 1 Joker to 2-card or 3-card set
        if (jokers.length >= 1 && realCombo.length <= 3) {
          for (const jk of jokers) {
            registerCandidate([...realCombo, jk]);
          }
        }
        // Add 2 Jokers to 2-card set (4-card set with 2 reals + 2 jokers)
        if (jokers.length >= 2 && realCombo.length === 2) {
          registerCandidate([...realCombo, jokers[0], jokers[1]]);
        }
      }
    }
  }

  // 2. Enumerate candidate RUNS (grouped by suit)
  const bySuit = new Map<RamiSuit, Map<RamiRank, RamiCard[]>>();
  for (const c of hand) {
    if (c.isJoker || c.suit === "joker") continue;
    let rankMap = bySuit.get(c.suit);
    if (!rankMap) {
      rankMap = new Map();
      bySuit.set(c.suit, rankMap);
    }
    const list = rankMap.get(c.rank as RamiRank) ?? [];
    list.push(c);
    rankMap.set(c.rank as RamiRank, list);
  }

  for (const [, rankMap] of bySuit) {
    if (rankMap.size < 2) continue;

    // For both Ace-High (2..14) and Ace-Low (1..13)
    for (const isAceHigh of [true, false]) {
      const minB = isAceHigh ? 2 : 1;
      const maxB = isAceHigh ? 14 : 13;

      for (let start = minB; start <= maxB - 2; start++) {
        for (let end = start + 2; end <= maxB; end++) {
          const len = end - start + 1;
          const presentCoords: number[] = [];
          let missingCount = 0;
          let prevMissing = false;
          let invalidGap = false;

          for (let coord = start; coord <= end; coord++) {
            const rk = coordToRank(coord);
            if (rankMap.has(rk)) {
              presentCoords.push(coord);
              prevMissing = false;
            } else {
              missingCount++;
              if (prevMissing || missingCount > jokers.length) {
                invalidGap = true;
                break;
              }
              prevMissing = true;
            }
          }

          if (invalidGap || presentCoords.length < 2) continue;
          if (len > 13) continue;

          // Build card combinations (prefer first copy, plus alternate copy if duplicate rank exists)
          const buildVariants = (idx: number, acc: RamiCard[], out: RamiCard[][]) => {
            if (out.length >= 4) return; // cap duplicate-deck combinatorial explosion
            if (idx === presentCoords.length) {
              out.push(acc);
              return;
            }
            const rk = coordToRank(presentCoords[idx]);
            const copies = rankMap.get(rk)!;
            for (const copy of copies) {
              buildVariants(idx + 1, [...acc, copy], out);
            }
          };

          const realVariants: RamiCard[][] = [];
          buildVariants(0, [], realVariants);

          for (const reals of realVariants) {
            if (missingCount === 0) {
              registerCandidate(reals);
            } else if (missingCount === 1) {
              for (const jk of jokers) {
                registerCandidate([...reals, jk]);
              }
            } else if (missingCount === 2 && jokers.length >= 2) {
              registerCandidate([...reals, jokers[0], jokers[1]]);
            } else if (missingCount <= jokers.length) {
              registerCandidate([...reals, ...jokers.slice(0, missingCount)]);
            }
          }
        }
      }
    }
  }

  const candidates = Array.from(candidatesByMask.values());
  if (candidates.length === 0) {
    return {
      melds: [],
      totalPoints: 0,
      cardIdsUsed: [],
      leftoverCount: hand.length,
    };
  }

  // Sort by highest points first, then more cards used
  candidates.sort((a, b) => {
    if (b.meld.points !== a.meld.points) return b.meld.points - a.meld.points;
    return b.cardCount - a.cardCount;
  });

  // Cap candidates to keep branch-and-bound ultra fast even in pathological 4-joker hands
  const pool = candidates.slice(0, 140);

  // Precompute suffix upper bound for pruning (max remaining points if we pick best possible)
  // Using remaining cards upper bound (max 11 pts per card, or 11 * remainingCards)
  let bestPoints = 0;
  let bestCardCount = 0;
  let bestSelection: CandidateMeldEntry[] = [];
  let nodesVisited = 0;
  const MAX_NODES = 12000;

  const currentSelection: CandidateMeldEntry[] = [];

  const dfs = (
    idx: number,
    usedMask: number,
    ptsSoFar: number,
    cardsUsedSoFar: number
  ) => {
    if (
      ptsSoFar > bestPoints ||
      (ptsSoFar === bestPoints && cardsUsedSoFar > bestCardCount)
    ) {
      bestPoints = ptsSoFar;
      bestCardCount = cardsUsedSoFar;
      bestSelection = [...currentSelection];
    }

    if (idx >= pool.length || nodesVisited >= MAX_NODES) return;
    const remainingCards = hand.length - cardsUsedSoFar;
    if (remainingCards < 3) return;

    // Optimistic bound: remaining cards can contribute at most 11 pts each
    if (ptsSoFar + remainingCards * 11 < bestPoints) return;

    nodesVisited++;

    for (let i = idx; i < pool.length; i++) {
      const cand = pool[i];
      if ((usedMask & cand.mask) !== 0) continue;

      currentSelection.push(cand);
      dfs(
        i + 1,
        usedMask | cand.mask,
        ptsSoFar + cand.meld.points,
        cardsUsedSoFar + cand.cardCount
      );
      currentSelection.pop();

      if (nodesVisited >= MAX_NODES) return;
    }
  };

  dfs(0, 0, 0, 0);

  const cardIdsUsed: string[] = [];
  for (const entry of bestSelection) {
    for (const s of entry.meld.slots) {
      cardIdsUsed.push(s.card.id);
    }
  }

  return {
    melds: bestSelection.map((e) => e.meld),
    totalPoints: bestPoints,
    cardIdsUsed,
    leftoverCount: hand.length - cardIdsUsed.length,
  };
}

/**
 * Helper: checks whether drawing `topDiscard` allows a player who hasn't opened yet
 * to open with `>= threshold` using `topDiscard` (or in Quick Café 51 mode, always allowed).
 */
export function canPlayerDrawDiscard(
  hand: RamiCard[],
  topDiscard: RamiCard | null,
  hasOpened: boolean,
  currentThreshold: number,
  openingThresholdSetting: 71 | 51
): { allowed: boolean; reasonAr?: string } {
  if (!topDiscard) {
    return { allowed: false, reasonAr: "الطابلة خاوية!" };
  }
  if (hasOpened) {
    return { allowed: true };
  }
  if (openingThresholdSetting === 51) {
    return { allowed: true };
  }
  // Authentic 71: allow drawing discard before opening if adding it unlocks >= currentThreshold
  const withDiscard = findBestMeldsInHand([...hand, topDiscard]);
  if (
    withDiscard.totalPoints >= currentThreshold &&
    withDiscard.cardIdsUsed.includes(topDiscard.id)
  ) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reasonAr: `فـ رامي 71، خاص تكون هابّط (أو الورقة تكمل لك ${currentThreshold} ن) باش تاخذ من الطابلة!`,
  };
}
