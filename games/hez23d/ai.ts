import { countSuitsInHand, getPlayableCards, isSpecialRank } from "./deck";
import {
  CARTA_SUITS,
  CartaCard,
  CartaSuit,
  Hez2Action,
  Hez2GameState,
} from "./types";

export const HEZ2_BOT_NAMES = [
  "الحاج كريم",
  "لالة كنزة",
  "سي مهدي",
  "الأستاذة سلمى",
] as const;

/**
 * Pick the strongest suit to switch to after playing a Wild `7`:
 * favors the suit most abundant in the bot's remaining hand (with bonus for holding normal cards & finishers).
 */
export function chooseBestSuitForSeven(
  hand: readonly CartaCard[],
  sevenCardId: string,
  isGrandmaster: boolean
): CartaSuit {
  const remaining = hand.filter((c) => c.id !== sevenCardId);
  const counts = countSuitsInHand(remaining);

  let bestSuit: CartaSuit = "dheb";
  let bestScore = -999;

  for (const suit of CARTA_SUITS) {
    const suitCards = remaining.filter((c) => c.suit === suit);
    const normalCount = suitCards.filter((c) => !isSpecialRank(c.rank)).length;
    const hasSkip = suitCards.some((c) => c.rank === 1);
    const hasTwo = suitCards.some((c) => c.rank === 2);

    let score = counts[suit] * 10 + normalCount * 3;
    if (isGrandmaster) {
      if (hasSkip && remaining.length <= 3) score += 6;
      if (hasTwo && remaining.length <= 2) score += 4;
    }

    if (score > bestScore) {
      bestScore = score;
      bestSuit = suit;
    }
  }

  return bestSuit;
}

/**
 * Smart & Grandmaster AI for Moroccan Hez 2:
 * - Saves `2`s to defend against incoming Hez 2 attacks
 * - Saves `7`s for emergencies or decisive finishes
 * - Drops `1` (Skip) or `2` (+2) aggressively when the next opponent is down to 1-2 cards
 * - In 1v1, uses `1` (Skip) for immediate double-turn tempo chains
 * - Chooses its most abundant suit whenever playing a `7`
 */
export function decideHez2BotAction(
  state: Hez2GameState,
  botId: string
): Hez2Action {
  const bot = state.players[botId];
  if (!bot || bot.hand.length === 0) {
    return { type: "DRAW_CARD" };
  }

  const topCard = state.discardPile[state.discardPile.length - 1];
  if (!topCard) {
    return { type: "DRAW_CARD" };
  }

  const playable = getPlayableCards(
    bot.hand,
    topCard,
    state.activeSuit,
    state.pendingDraw
  );

  if (playable.length === 0) {
    return { type: "DRAW_CARD" };
  }

  const isGrandmaster = state.settings.botDifficulty === "GRANDMASTER";
  const isNarChaos = state.settings.gameStyle === "NAR_CHAOS";
  const totalSeats = state.turnOrder.length;
  const botIdx = state.turnOrder.indexOf(botId);
  const dir = state.turnDirection ?? 1;
  const nextIdx = ((botIdx + dir) % totalSeats + totalSeats) % totalSeats;
  const nextPlayerId = state.turnOrder[nextIdx];
  const nextPlayer = state.players[nextPlayerId];
  const nextHandCount = nextPlayer?.hand.length ?? 5;
  const minOpponentHand = Math.min(
    ...state.turnOrder
      .filter((pid) => pid !== botId)
      .map((pid) => state.players[pid]?.hand.length ?? 5)
  );

  // Instant victory move: if bot has 1 card left and can play it, play it immediately!
  if (bot.hand.length === 1) {
    const lastCard = playable[0];
    if (lastCard.rank === 7) {
      return {
        type: "PLAY_CARD",
        cardId: lastCard.id,
        chosenSuit: lastCard.suit,
      };
    }
    return { type: "PLAY_CARD", cardId: lastCard.id };
  }

  // If defending against an active +2/+4/+6 Hez stack, every playable card is a `2`
  if (state.pendingDraw > 0) {
    const suitCounts = countSuitsInHand(bot.hand);
    let bestTwo = playable[0];
    let bestScore = -999;

    for (const c of playable) {
      // Prefer switching activeSuit to a suit we have more remaining cards in
      const remInSuit = Math.max(0, suitCounts[c.suit] - 1);
      const score = remInSuit * 5;
      if (score > bestScore) {
        bestScore = score;
        bestTwo = c;
      }
    }
    return { type: "PLAY_CARD", cardId: bestTwo.id };
  }

  // Normal play scoring (pendingDraw === 0)
  const suitCounts = countSuitsInHand(bot.hand);
  const twosInHand = bot.hand.filter((c) => c.rank === 2).length;
  const isTwoPlayer = totalSeats === 2;

  let bestCard: CartaCard = playable[0];
  let bestScore = -9999;

  for (const card of playable) {
    let score = 0;
    const remSuitCount = Math.max(0, suitCounts[card.suit] - 1);

    if (card.rank === 7) {
      // Save 7s for emergencies unless we only have 2 cards left or opponent is about to win!
      if (bot.hand.length === 2) {
        score += 38;
      } else if (nextHandCount === 1 && isGrandmaster) {
        // Only burn 7 if we have no better disruption
        score -= 10;
      } else {
        score -= 48;
      }
    } else if (card.rank === 2) {
      // Save 2s as Hez defense, UNLESS next player is dangerous (1-2 cards) or we hold multiple 2s!
      if (nextHandCount === 1) {
        score += 95;
      } else if (nextHandCount === 2) {
        score += isGrandmaster ? 58 : 42;
      } else if (bot.hand.length === 2) {
        score += 45;
      } else if (twosInHand >= 2) {
        score += 12;
      } else {
        score -= isGrandmaster ? 28 : 18;
      }
      score += remSuitCount * 3;
    } else if (card.rank === 1) {
      // 1 (Skip!) is HUGE when next player has 1 card OR in 1v1 when we can follow up immediately!
      if (nextHandCount === 1) {
        score += 88;
      } else if (isTwoPlayer) {
        // In 1v1, Skip gives us another immediate turn!
        const hasFollowUp = bot.hand.some(
          (other) =>
            other.id !== card.id &&
            (other.suit === card.suit || other.rank === 1 || other.rank === 7)
        );
        score += hasFollowUp ? (isGrandmaster ? 68 : 54) : 14;
      } else if (nextHandCount === 2) {
        score += 46;
      } else {
        score += 8 + remSuitCount * 3;
      }
    } else if (isNarChaos && card.rank === 12) {
      // NAR_CHAOS 12 = Play Again! Massive tempo boost if bot can follow up!
      const hasFollowUp = bot.hand.some(
        (other) =>
          other.id !== card.id &&
          (other.suit === card.suit || other.rank === 12 || other.rank === 7)
      );
      score += hasFollowUp ? (isGrandmaster ? 74 : 58) : 22;
    } else if (isNarChaos && card.rank === 10) {
      // NAR_CHAOS 10 = Reverse! Great for dodging a 1-card next opponent or bouncing turn in 2P
      if (nextHandCount <= 2) {
        score += 66;
      } else if (isTwoPlayer) {
        score += 52;
      } else {
        score += 24 + remSuitCount * 4;
      }
    } else {
      // Normal card — bread-and-butter tempo plays!
      score += 32;
      // Favor playing suits we hold more of so we stay in control of the activeSuit
      score += remSuitCount * 8;
      // If switching suit via matching rank, prefer switching into our strongest suit
      if (card.suit !== state.activeSuit) {
        score += remSuitCount >= 2 ? 12 : -4;
      }
      // In Grandmaster mode, shed duplicate ranks only when helpful, keep flexible bridges
      if (isGrandmaster) {
        const sameRankCount = bot.hand.filter(
          (other) => other.id !== card.id && other.rank === card.rank
        ).length;
        if (sameRankCount > 0 && remSuitCount > 0) {
          score += 5;
        }
        // If any opponent is at 1 card and we can change the suit away from activeSuit, slight bonus!
        if (minOpponentHand === 1 && card.suit !== state.activeSuit) {
          score += 15;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestCard = card;
    }
  }

  if (bestCard.rank === 7) {
    const chosenSuit = chooseBestSuitForSeven(
      bot.hand,
      bestCard.id,
      isGrandmaster
    );
    return {
      type: "PLAY_CARD",
      cardId: bestCard.id,
      chosenSuit,
    };
  }

  return {
    type: "PLAY_CARD",
    cardId: bestCard.id,
  };
}
