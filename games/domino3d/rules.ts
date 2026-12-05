import {
  DominoPip,
  DominoPlayerState,
  DominoSide,
  DominoTile,
  DominoTileHint,
  PlacedDomino,
} from "./types";

export const ALL_PIPS: readonly DominoPip[] = [0, 1, 2, 3, 4, 5, 6] as const;

/** Deterministic Mulberry32 step returning [nextSeed, floatIn0to1). */
export function nextRng(state: number): [number, number] {
  let t = (state + 0x6d2b79f5) | 0;
  const nextState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const val = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [nextState, val];
}

export function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Standard Double-Six 28-tile domino set: [0|0] through [6|6]. */
export function createDoubleSixSet(): DominoTile[] {
  const tiles: DominoTile[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      tiles.push({
        id: `d_${a}_${b}`,
        a: a as DominoPip,
        b: b as DominoPip,
      });
    }
  }
  return tiles;
}

export function isDoubleTile(tile: DominoTile): boolean {
  return tile.a === tile.b;
}

export function getTilePipSum(tile: DominoTile): number {
  return tile.a + tile.b;
}

export function getHandPipSum(hand: DominoTile[]): number {
  let sum = 0;
  for (const tile of hand) {
    sum += tile.a + tile.b;
  }
  return sum;
}

export function getChainEnds(
  chain: PlacedDomino[]
): { leftEnd: DominoPip; rightEnd: DominoPip } | null {
  if (chain.length === 0) return null;
  return {
    leftEnd: chain[0].leftVal,
    rightEnd: chain[chain.length - 1].rightVal,
  };
}

/**
 * Determine legal sides for placing `tile` onto `chain`.
 * - On an empty chain, any tile is playable (reported as ["right"] to signify immediate play).
 * - Otherwise returns all ends ("left", "right") matching tile.a or tile.b.
 */
export function getLegalSidesForTile(
  tile: DominoTile,
  chain: PlacedDomino[]
): DominoSide[] {
  const ends = getChainEnds(chain);
  if (!ends) {
    return ["right"];
  }
  const sides: DominoSide[] = [];
  if (tile.a === ends.leftEnd || tile.b === ends.leftEnd) {
    sides.push("left");
  }
  if (tile.a === ends.rightEnd || tile.b === ends.rightEnd) {
    sides.push("right");
  }
  return sides;
}

/**
 * Orient a tile cleanly so its inner pip matches the chosen chain end.
 * Throws null if the move is illegal.
 */
export function orientTileForChain(
  tile: DominoTile,
  chain: PlacedDomino[],
  requestedSide?: DominoSide
): {
  leftVal: DominoPip;
  rightVal: DominoPip;
  isDouble: boolean;
  resolvedSide: DominoSide | "center";
} | null {
  const isDouble = tile.a === tile.b;
  const ends = getChainEnds(chain);

  if (!ends) {
    return {
      leftVal: tile.a,
      rightVal: tile.b,
      isDouble,
      resolvedSide: "center",
    };
  }

  const legalSides = getLegalSidesForTile(tile, chain);
  if (legalSides.length === 0) return null;

  let side: DominoSide;
  if (requestedSide && legalSides.includes(requestedSide)) {
    side = requestedSide;
  } else if (!requestedSide) {
    // Auto-select the only legal side, or default to "right" if both fit
    side = legalSides.length === 1 ? legalSides[0] : "right";
  } else {
    // Requested side is explicitly illegal
    return null;
  }

  if (side === "left") {
    // Inner face (rightVal) MUST touch ends.leftEnd
    if (tile.b === ends.leftEnd) {
      return {
        leftVal: tile.a,
        rightVal: tile.b,
        isDouble,
        resolvedSide: "left",
      };
    }
    return {
      leftVal: tile.b,
      rightVal: tile.a,
      isDouble,
      resolvedSide: "left",
    };
  }

  // side === "right": Inner face (leftVal) MUST touch ends.rightEnd
  if (tile.a === ends.rightEnd) {
    return {
      leftVal: tile.a,
      rightVal: tile.b,
      isDouble,
      resolvedSide: "right",
    };
  }
  return {
    leftVal: tile.b,
    rightVal: tile.a,
    isDouble,
    resolvedSide: "right",
  };
}

export function evaluateTileHint(
  tile: DominoTile,
  chain: PlacedDomino[]
): DominoTileHint {
  const ends = getChainEnds(chain);
  if (!ends) {
    return {
      tileId: tile.id,
      playable: true,
      canPlayLeft: true,
      canPlayRight: true,
      isDouble: isDoubleTile(tile),
      pipSum: getTilePipSum(tile),
    };
  }

  const canPlayLeft = tile.a === ends.leftEnd || tile.b === ends.leftEnd;
  const canPlayRight = tile.a === ends.rightEnd || tile.b === ends.rightEnd;

  return {
    tileId: tile.id,
    playable: canPlayLeft || canPlayRight,
    canPlayLeft,
    canPlayRight,
    isDouble: isDoubleTile(tile),
    pipSum: getTilePipSum(tile),
  };
}

export function hasAnyPlayableTile(
  hand: DominoTile[],
  chain: PlacedDomino[]
): boolean {
  if (chain.length === 0) return hand.length > 0;
  const ends = getChainEnds(chain)!;
  return hand.some(
    (t) =>
      t.a === ends.leftEnd ||
      t.b === ends.leftEnd ||
      t.a === ends.rightEnd ||
      t.b === ends.rightEnd
  );
}

/**
 * Authentic Moroccan Dominoes first-round starter:
 * Player holding the highest double ([6|6], [5|5], ..., [0|0]).
 * If no player holds a double (rare in 2P/3P), player holding the highest-pip tile starts.
 */
export function findFirstRoundStarterIndex(
  turnOrder: string[],
  players: Record<string, DominoPlayerState>
): { starterIndex: number; highestTile: DominoTile | null; wasDouble: boolean } {
  let bestDoubleIndex = -1;
  let bestDoublePip = -1;
  let bestDoubleTile: DominoTile | null = null;

  let bestNonDoubleIndex = 0;
  let bestNonDoubleScore = -1;
  let bestNonDoubleTile: DominoTile | null = null;

  for (let i = 0; i < turnOrder.length; i++) {
    const p = players[turnOrder[i]];
    if (!p) continue;
    for (const tile of p.hand) {
      if (tile.a === tile.b) {
        if (tile.a > bestDoublePip) {
          bestDoublePip = tile.a;
          bestDoubleIndex = i;
          bestDoubleTile = tile;
        }
      } else {
        const score = (tile.a + tile.b) * 10 + Math.max(tile.a, tile.b);
        if (score > bestNonDoubleScore) {
          bestNonDoubleScore = score;
          bestNonDoubleIndex = i;
          bestNonDoubleTile = tile;
        }
      }
    }
  }

  if (bestDoubleIndex >= 0) {
    return {
      starterIndex: bestDoubleIndex,
      highestTile: bestDoubleTile,
      wasDouble: true,
    };
  }

  return {
    starterIndex: bestNonDoubleIndex,
    highestTile: bestNonDoubleTile,
    wasDouble: false,
  };
}

/**
 * Authentic Moroccan Blocked-Round ("مسدودة") resolution:
 * - Player with strictly lowest remaining pip sum wins the sum of ALL other players' remaining pips.
 * - If two or more players tie for lowest pip sum -> tie (0 points awarded, replay!).
 */
export function resolveBlockedRound(
  turnOrder: string[],
  players: Record<string, DominoPlayerState>
): {
  winnerId: string | null;
  pointsAwarded: number;
  remainingPipsByPlayer: Record<string, number>;
  isTie: boolean;
} {
  const remainingPipsByPlayer: Record<string, number> = {};
  let minPips = Infinity;

  for (const pid of turnOrder) {
    const p = players[pid];
    const pips = getHandPipSum(p?.hand ?? []);
    remainingPipsByPlayer[pid] = pips;
    if (pips < minPips) {
      minPips = pips;
    }
  }

  const lowestPlayers = turnOrder.filter(
    (pid) => remainingPipsByPlayer[pid] === minPips
  );

  if (lowestPlayers.length !== 1) {
    return {
      winnerId: null,
      pointsAwarded: 0,
      remainingPipsByPlayer,
      isTie: true,
    };
  }

  const winnerId = lowestPlayers[0];
  let pointsAwarded = 0;
  for (const pid of turnOrder) {
    if (pid !== winnerId) {
      pointsAwarded += remainingPipsByPlayer[pid];
    }
  }

  return {
    winnerId,
    pointsAwarded,
    remainingPipsByPlayer,
    isTie: false,
  };
}
