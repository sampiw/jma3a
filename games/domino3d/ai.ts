import {
  ALL_PIPS,
  getChainEnds,
  getHandPipSum,
  getLegalSidesForTile,
  getTilePipSum,
  isDoubleTile,
  orientTileForChain,
} from "./rules";
import {
  DominoAction,
  DominoGameState,
  DominoPip,
  DominoSide,
  DominoTile,
} from "./types";

export const DOMINO_BOT_NAMES = [
  "المعلم رشيد",
  "سي حسن",
  "الحاج مصطفى",
  "كريم القهوة",
] as const;

interface CandidateMove {
  tile: DominoTile;
  side: DominoSide;
  resultingLeft: DominoPip;
  resultingRight: DominoPip;
}

/**
 * Count how many tiles containing each pip (0..6) are already visible
 * (on the chain OR in the bot's own hand). Each pip appears on 7 distinct tiles total.
 */
function countKnownPipTiles(
  state: DominoGameState,
  botHand: DominoTile[]
): Record<DominoPip, number> {
  const counts: Record<DominoPip, number> = {
    0: 0,
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
  };

  const countTile = (t: DominoTile) => {
    counts[t.a] += 1;
    if (t.b !== t.a) {
      counts[t.b] += 1;
    }
  };

  for (const placed of state.chain) {
    countTile(placed.tile);
  }
  for (const t of botHand) {
    countTile(t);
  }
  return counts;
}

function countPipInHand(hand: DominoTile[], pip: DominoPip): number {
  let n = 0;
  for (const t of hand) {
    if (t.a === pip || t.b === pip) n += 1;
  }
  return n;
}

/**
 * Decide the strongest authentic Moroccan Dominoes move for a bot.
 * - SMART: sheds heavy tiles & doubles early, preserves suit versatility, avoids blocking self.
 * - GRANDMASTER: additionally counts all 7 copies of every pip, exploits opponent missing pips
 *   to force passes/draws, and strategically locks the board when holding a pip advantage.
 */
export function decideDominoBotAction(
  state: DominoGameState,
  botPlayerId: string
): DominoAction | null {
  if (state.phase !== "PLAYING") return null;
  const bot = state.players[botPlayerId];
  if (!bot || bot.hand.length === 0) return null;

  const currentEnds = getChainEnds(state.chain);
  const candidates: CandidateMove[] = [];

  for (const tile of bot.hand) {
    const sides = getLegalSidesForTile(tile, state.chain);
    for (const side of sides) {
      const oriented = orientTileForChain(tile, state.chain, side);
      if (!oriented) continue;

      let resultingLeft: DominoPip;
      let resultingRight: DominoPip;
      if (!currentEnds) {
        resultingLeft = oriented.leftVal;
        resultingRight = oriented.rightVal;
      } else if (oriented.resolvedSide === "left") {
        resultingLeft = oriented.leftVal;
        resultingRight = currentEnds.rightEnd;
      } else {
        resultingLeft = currentEnds.leftEnd;
        resultingRight = oriented.rightVal;
      }

      candidates.push({
        tile,
        side,
        resultingLeft,
        resultingRight,
      });
    }
  }

  // No playable tile: draw from boneyard if available, otherwise pass
  if (candidates.length === 0) {
    if (state.boneyard.length > 0) {
      return { type: "DRAW_TILE" };
    }
    return { type: "PASS_TURN" };
  }

  // Instant win if this is the bot's last tile!
  if (bot.hand.length === 1) {
    return {
      type: "PLAY_TILE",
      tileId: candidates[0].tile.id,
      side: candidates[0].side,
    };
  }

  const isGrandmaster = state.settings.botDifficulty === "GRANDMASTER";
  const knownPipCounts = countKnownPipTiles(state, bot.hand);
  const opponentIds = state.turnOrder.filter((id) => id !== botPlayerId);
  const nextOpponentId =
    state.turnOrder[(state.activePlayerIndex + 1) % state.turnOrder.length];

  const myHandPipSum = getHandPipSum(bot.hand);
  const minOpponentHandCount = Math.min(
    ...opponentIds.map((id) => state.players[id]?.hand.length ?? 7)
  );

  let bestMove = candidates[0];
  let bestScore = -Infinity;

  for (const move of candidates) {
    const remainingHand = bot.hand.filter((t) => t.id !== move.tile.id);
    const pipSum = getTilePipSum(move.tile);
    const doubleTile = isDoubleTile(move.tile);

    let score = 0;

    // 1. Shed heavy pips early (especially if an opponent is low on tiles!)
    const urgency = minOpponentHandCount <= 2 ? 2.4 : 1.35;
    score += pipSum * urgency;

    // 2. Shed doubles proactively so they don't get stuck in hand
    if (doubleTile) {
      score += 7.5 + move.tile.a * 0.9;
    }

    // 3. Hand versatility & self-coverage of resulting open ends
    const coverLeft = countPipInHand(remainingHand, move.resultingLeft);
    const coverRight = countPipInHand(remainingHand, move.resultingRight);
    const totalEndCoverage =
      move.resultingLeft === move.resultingRight
        ? coverLeft
        : coverLeft + coverRight;

    if (totalEndCoverage === 0) {
      // Risky: bot would have no immediate reply on either end!
      score -= 10;
    } else {
      score += Math.min(4, totalEndCoverage) * 3.8;
    }

    // Keep distinct pips in hand to stay flexible
    const distinctRemainingPips = new Set<DominoPip>();
    for (const t of remainingHand) {
      distinctRemainingPips.add(t.a);
      distinctRemainingPips.add(t.b);
    }
    score += distinctRemainingPips.size * 1.4;

    // 4. Grandmaster tactical blocking & pip counting
    if (isGrandmaster) {
      // Reward leaving numbers that the next opponent (or other opponents) are known to miss!
      const nextMissing = state.missingPipsByPlayer[nextOpponentId] ?? [];
      if (nextMissing.includes(move.resultingLeft)) score += 9;
      if (nextMissing.includes(move.resultingRight)) score += 9;
      if (
        nextMissing.includes(move.resultingLeft) &&
        nextMissing.includes(move.resultingRight)
      ) {
        // Forces next opponent to draw/pass!
        score += 18;
      }

      for (const oppId of opponentIds) {
        if (oppId === nextOpponentId) continue;
        const oppMissing = state.missingPipsByPlayer[oppId] ?? [];
        if (oppMissing.includes(move.resultingLeft)) score += 3.5;
        if (oppMissing.includes(move.resultingRight)) score += 3.5;
      }

      // Check how many unseen tiles remain for the resulting open ends (max 7 tiles per pip)
      const unseenLeft = Math.max(0, 7 - knownPipCounts[move.resultingLeft]);
      const unseenRight = Math.max(0, 7 - knownPipCounts[move.resultingRight]);

      // Does this move completely lock the board (both ends dead for everyone)?
      const remainingAfterPlayCoversLeft = coverLeft > 0;
      const remainingAfterPlayCoversRight = coverRight > 0;
      const boardLocks =
        unseenLeft === 0 &&
        unseenRight === 0 &&
        !remainingAfterPlayCoversLeft &&
        !remainingAfterPlayCoversRight;

      if (boardLocks) {
        const myRemainingPips = myHandPipSum - pipSum;
        // Estimate average opponent pip sum (~5.5 pips per tile)
        const minOppEstimatedPips = Math.min(
          ...opponentIds.map((id) => (state.players[id]?.hand.length ?? 4) * 5.2)
        );
        if (myRemainingPips < minOppEstimatedPips) {
          // Profitable Moroccan "سد اللعب" (strategic lock!)
          score += 28;
        } else {
          score -= 22;
        }
      } else {
        // Prefer setting ends to numbers where bot holds the last remaining copies!
        if (unseenLeft <= 1 && coverLeft > 0) score += 8.5;
        if (unseenRight <= 1 && coverRight > 0) score += 8.5;
        // Slight preference for creating matching double-ends when bot holds that pip
        if (move.resultingLeft === move.resultingRight && coverLeft >= 1) {
          score += 5.5;
        }
      }

      // Avoid stranding an orphan double in hand
      for (const pip of ALL_PIPS) {
        const hasDoubleOfPip = remainingHand.some(
          (t) => t.a === pip && t.b === pip
        );
        if (hasDoubleOfPip && countPipInHand(remainingHand, pip) === 1) {
          const unseenOfPip = Math.max(0, 7 - knownPipCounts[pip]);
          if (unseenOfPip <= 1) {
            score -= 4;
          }
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return {
    type: "PLAY_TILE",
    tileId: bestMove.tile.id,
    side: bestMove.side,
  };
}
