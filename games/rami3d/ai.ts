import {
  canPlayerDrawDiscard,
  findBestMeldsInHand,
  findLayoffOptionsForHand,
  getDeadwoodValue,
  validateLayoff,
} from "./rules";
import { RamiAction, RamiCard, RamiGameState } from "./types";

export const RAMI_BOT_NAMES = [
  "السي عبد الله",
  "لالة نعيمة",
  "حميد المراكشي",
  "طارق الكازاوي",
  "فاطمة الفاسية",
  "سعيد الطنجاوي",
];

/**
 * Scores how valuable it is to KEEP a card in hand (higher = keep, lower = discard candidate).
 */
function scoreKeepCard(
  card: RamiCard,
  hand: RamiCard[],
  state: RamiGameState,
  isGrandmaster: boolean
): number {
  if (card.isJoker) return 1000;

  let keepScore = 0;

  // Check synergy with other cards in hand
  for (const other of hand) {
    if (other.id === card.id || other.isJoker) continue;

    // Pair / potential Set synergy
    if (other.rank === card.rank) {
      if (other.suit !== card.suit) {
        keepScore += 28; // distinct suit pair = strong Set potential!
      } else {
        keepScore -= 14; // exact duplicate card in double deck is redundant!
      }
    }

    // Same-suit Run synergy
    if (other.suit === card.suit) {
      const diff = Math.abs(other.rank - card.rank);
      if (diff === 1) keepScore += 32;
      else if (diff === 2) keepScore += 14;

      // High Ace synergy (A with K or Q)
      if (
        (card.rank === 1 && (other.rank === 13 || other.rank === 12)) ||
        (other.rank === 1 && (card.rank === 13 || card.rank === 12))
      ) {
        keepScore += other.rank === 13 || card.rank === 13 ? 30 : 12;
      }
    }
  }

  // Deadwood risk: higher deadwood cards are slightly riskier to hold when isolated
  const dw = getDeadwoodValue(card);
  const player = state.players[state.turnOrder[state.activePlayerIndex]];

  if (player && !player.hasOpened) {
    // Before opening 71, high cards with synergy are gold; isolated medium/low cards are discardable
    keepScore += dw * 0.6;
  } else {
    // After opening, shed high deadwood aggressively!
    keepScore -= dw * 1.8;
  }

  // Grandmaster defense: avoid discarding a card that can immediately lay off onto a table meld
  // (so the next opponent can't pick it up off the discard pile!)
  if (isGrandmaster && state.tableMelds.length > 0) {
    for (const meld of state.tableMelds) {
      if (validateLayoff(card, meld, "AUTO").valid) {
        keepScore += 18;
        break;
      }
    }
  }

  return keepScore;
}

/**
 * Decides the next single atomic Rami 71 action for a bot player.
 */
export function decideRamiBotAction(
  state: RamiGameState,
  botId: string
): RamiAction {
  const player = state.players[botId];
  if (!player) return { type: "DRAW_STOCK" };

  const isGrandmaster = state.settings.botDifficulty === "GRANDMASTER";
  const topDiscard =
    state.discardPile.length > 0
      ? state.discardPile[state.discardPile.length - 1]
      : null;

  // --- STEP 1: DRAW PHASE ---
  if (state.turnStep === "DRAW") {
    const canTakeDiscard = canPlayerDrawDiscard(
      player.hand,
      topDiscard,
      player.hasOpened,
      state.currentThreshold,
      state.settings.openingThreshold
    );

    if (canTakeDiscard.allowed && topDiscard) {
      // Always take a Joker from discard if legal!
      if (topDiscard.isJoker) {
        return { type: "DRAW_DISCARD" };
      }

      const bestBefore = findBestMeldsInHand(player.hand);
      const bestWith = findBestMeldsInHand([...player.hand, topDiscard]);

      if (!player.hasOpened) {
        // Take discard if it unlocks opening (>= currentThreshold) or dramatically boosts points in 51 mode
        if (
          bestWith.totalPoints >= state.currentThreshold &&
          bestWith.cardIdsUsed.includes(topDiscard.id)
        ) {
          return { type: "DRAW_DISCARD" };
        }
        if (
          state.settings.openingThreshold === 51 &&
          bestWith.totalPoints >= bestBefore.totalPoints + (isGrandmaster ? 12 : 18) &&
          bestWith.cardIdsUsed.includes(topDiscard.id)
        ) {
          return { type: "DRAW_DISCARD" };
        }
      } else {
        // Already opened: take discard if it can lay off / swap Joker immediately, OR forms a new meld!
        for (const meld of state.tableMelds) {
          const check = validateLayoff(topDiscard, meld, "AUTO");
          if (check.valid) {
            return { type: "DRAW_DISCARD" };
          }
        }
        if (
          bestWith.totalPoints > bestBefore.totalPoints &&
          bestWith.cardIdsUsed.includes(topDiscard.id)
        ) {
          return { type: "DRAW_DISCARD" };
        }
      }
    }

    return { type: "DRAW_STOCK" };
  }

  // --- STEP 2: PLAY / MELD / LAYOFF / DISCARD PHASE ---
  const best = findBestMeldsInHand(player.hand);

  if (!player.hasOpened) {
    // Open as soon as we hit >= currentThreshold!
    if (best.totalPoints >= state.currentThreshold && best.melds.length > 0) {
      return {
        type: "OPEN_MELDS",
        melds: best.melds.map((m) => m.slots.map((s) => s.card.id)),
      };
    }
  } else {
    // Already opened:
    // 1. Check for Joker Swaps first (always grab free Jokers!)
    const layoffMap = findLayoffOptionsForHand(player.hand, state.tableMelds);
    for (const card of player.hand) {
      const opts = layoffMap[card.id];
      if (!opts) continue;
      const swapOpt = opts.find((o) => o.isJokerSwap);
      if (swapOpt) {
        return {
          type: "LAY_OFF",
          cardId: card.id,
          meldId: swapOpt.meldId,
          position: swapOpt.position,
        };
      }
    }

    // 2. Lay down any complete meld in hand
    if (best.melds.length > 0) {
      const topMeld = best.melds[0];
      return {
        type: "LAY_MELD",
        cardIds: topMeld.slots.map((s) => s.card.id),
      };
    }

    // 3. Lay off individual cards onto table melds (prefer non-jokers first, or joker if it empties hand!)
    for (const card of player.hand) {
      if (card.isJoker && player.hand.length > 2) continue;
      const opts = layoffMap[card.id];
      if (opts && opts.length > 0) {
        return {
          type: "LAY_OFF",
          cardId: card.id,
          meldId: opts[0].meldId,
          position: opts[0].position,
        };
      }
    }

    // If holding a Joker and only 1-2 cards left, lay off the Joker too to win!
    if (player.hand.length <= 2) {
      for (const card of player.hand) {
        const opts = layoffMap[card.id];
        if (opts && opts.length > 0) {
          return {
            type: "LAY_OFF",
            cardId: card.id,
            meldId: opts[0].meldId,
            position: opts[0].position,
          };
        }
      }
    }
  }

  // 4. Discard the lowest-utility card (preferring cards NOT in best melds)
  const usedInBest = new Set(best.cardIdsUsed);
  const discardCandidates =
    player.hand.length > usedInBest.size
      ? player.hand.filter((c) => !usedInBest.has(c.id))
      : player.hand;

  let worstCard = discardCandidates[0] ?? player.hand[0];
  let worstScore = Infinity;

  for (const card of discardCandidates) {
    const s = scoreKeepCard(card, player.hand, state, isGrandmaster);
    if (s < worstScore) {
      worstScore = s;
      worstCard = card;
    }
  }

  return {
    type: "DISCARD_CARD",
    cardId: worstCard.id,
  };
}
