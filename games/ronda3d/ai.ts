import {
  evaluateCardHint,
  getNextCartaRank,
} from "./deck";
import {
  CartaCard,
  CartaRank,
  RondaAction,
  RondaGameState,
} from "./types";

export const RONDA_BOT_NAMES = [
  "المعلّم رشيد",
  "لالة خديجة",
  "سي مصطفى",
  "بطل القهوة",
] as const;

function countAllRemainingCardsInHands(state: RondaGameState): number {
  let total = 0;
  for (const pid of state.turnOrder) {
    total += state.players[pid]?.hand.length ?? 0;
  }
  return total;
}

/**
 * Smart & Grandmaster Moroccan café card-counting AI.
 * - Maximizes Este (+1 / +5 / +10), Missa (+1), and multi-card sequence capture chains!
 * - Tracks already-seen/played ranks (`state.seenRankCounts` + own hand) to drop
 *   "dead / safe" cards (all 4 copies accounted for, or 3+ seen) that opponents cannot Este!
 * - Avoids dropping cards that set up an opponent's ascending capture chain on the table.
 * - In GRANDMASTER mode, also preserves high-chain potential cards when no capture exists
 *   and prioritizes breaking opponent Missa threats.
 */
export function decideRondaBotAction(
  state: RondaGameState,
  botPlayerId: string
): RondaAction | null {
  if (state.phase !== "PLAYING") return null;
  const bot = state.players[botPlayerId];
  if (!bot || bot.hand.length === 0) return null;

  const isGrandmaster = state.settings.botDifficulty === "GRANDMASTER";
  const totalInHands = countAllRemainingCardsInHands(state);
  const isVeryLastCardOfDeck = state.deck.length === 0 && totalInHands === 1;

  // Count copies of each rank in bot's own hand for exact card counting
  const handRankCounts = new Map<CartaRank, number>();
  for (const c of bot.hand) {
    handRankCounts.set(c.rank, (handRankCounts.get(c.rank) ?? 0) + 1);
  }

  // Table ranks set for chain-exposure checks
  const tableRanks = new Set<CartaRank>(state.tableCards.map((c) => c.rank));

  let bestCard: CartaCard = bot.hand[0];
  let bestScore = -Infinity;

  for (const card of bot.hand) {
    const hint = evaluateCardHint(
      card,
      state.tableCards,
      state.esteWindow,
      isVeryLastCardOfDeck,
      state.settings.gameStyle
    );

    let score = 0;

    // 1. Immediate scoring points (Este / Double Este / Triple Este / Missa)
    if (hint.estePoints > 0) {
      // Massive priority for Este (+1/+2/+5/+10/+20) — even higher in ESTE_KNOCKOUT where it steals 1 pt!
      const koBoost = state.settings.gameStyle === "ESTE_KNOCKOUT" ? 28 : 0;
      score += hint.estePoints * 35 + koBoost;
    }

    if (hint.isMissa) {
      score += state.settings.gameStyle === "CLASSIC" ? 42 : 68;
    }

    // 2. Capture chain value (each card towards the >20 Cards Bonus is hugely valuable!)
    if (hint.canCapture) {
      score += 18 + hint.captureTotal * 9;

      // Extra bonus if we are close to or pushing past 20 captured cards
      const myCaptured = state.capturedCards[bot.teamId].length;
      if (myCaptured >= 16 && myCaptured <= 26) {
        score += hint.captureTotal * 3;
      }

      // Leaving only 1 card on the table risks handing opponent a Missa next turn
      const cardsLeftOnTable =
        state.tableCards.length - hint.capturedTableCardIds.length;
      if (isGrandmaster && cardsLeftOnTable === 1 && !isVeryLastCardOfDeck) {
        score -= 7;
      }
    } else {
      // 3. Dropping a card onto the table: CARD COUNTING & SAFE DROP LOGIC!
      const seenAlready = state.seenRankCounts[card.rank] ?? 0;
      const inMyHand = handRankCounts.get(card.rank) ?? 0;
      // Number of unseen copies of this rank still out in deck or opponents' hands
      const unseenCopies = Math.max(0, 4 - seenAlready - inMyHand);

      if (unseenCopies === 0) {
        // 100% SAFE DEAD CARD! Impossible for opponent to Este!
        score += isGrandmaster ? 24 : 16;
      } else if (unseenCopies === 1) {
        // Very safe drop (only 1 copy left anywhere)
        score += isGrandmaster ? 10 : 7;
      } else {
        // Risky drop: opponent might Este us!
        score -= unseenCopies * (isGrandmaster ? 6.5 : 4);
      }

      // If we hold a duplicate pair in hand (not matching table), dropping one might bait an Este
      // that we can immediately counter for DOUBLE ESTE (+5) in GRANDMASTER mode!
      if (isGrandmaster && inMyHand >= 2 && unseenCopies >= 1 && state.tableCards.length > 0) {
        score += 11;
      }

      // Avoid dropping a card that extends an ascending chain on the table
      // (e.g., if 5 is on table and we drop 6, opponent playing 5 sweeps 5+6!)
      if (isGrandmaster) {
        const nextR = getNextCartaRank(card.rank);
        if (nextR && tableRanks.has(nextR)) {
          // Dropping rank just below a table card creates a juicy 2-card chain for opponent
          score -= 8;
        }
        // Check if table has the rank immediately below `card.rank`
        for (const tr of tableRanks) {
          if (getNextCartaRank(tr) === card.rank) {
            score -= 6;
          }
        }
      }

      // If table is currently empty, dropping any card risks opponent getting BOTH Este + Missa (+2)!
      // Strongly prefer dropping the safest (lowest unseenCopies) card.
      if (state.tableCards.length === 0) {
        score -= unseenCopies * 8;
      }

      // Slight tie-breaker: prefer keeping middle chain-connector ranks (4,5,6,7)
      // and shedding isolated edge ranks (1, 12) when otherwise equal
      if (card.rank === 1 || card.rank === 12) {
        score += 1.5;
      }
    }

    // Deterministic micro tie-breaker by card id so AI never wobbles arbitrarily
    score += (card.rank * 0.01);

    if (score > bestScore) {
      bestScore = score;
      bestCard = card;
    }
  }

  return {
    type: "PLAY_CARD",
    cardId: bestCard.id,
  };
}
