import {
  computeFloorPenalty,
  getAvailableDraftSources,
  getClassicWallCol,
  getLegalTargetRows,
  getLegalWallColumns,
  scoreWallPlacement,
} from "./rules";
import {
  PendingWallChoice,
  ZelligeAction,
  ZelligeColor,
  ZelligeGameState,
  ZelligePlayerState,
} from "./types";

export const ZELLIGE_BOT_NAMES = [
  "المعلم إدريس 🏛️",
  "لالة كنزة 💎",
  "سي عثمان 🌟",
  "المعلمة أمينة ✨",
] as const;

interface CandidateDraft {
  source: "factory" | "center";
  factoryId: number | null;
  color: ZelligeColor;
  targetRow: number;
  score: number;
}

/**
 * Estimates the strategic value of placing `color` into row `row` on `player`'s wall.
 */
function evaluateWallPotential(
  player: ZelligePlayerState,
  row: number,
  color: ZelligeColor,
  state: ZelligeGameState
): number {
  const legalCols = getLegalWallColumns(
    player.wall,
    row,
    color,
    state.settings.mode
  );
  if (legalCols.length === 0) return -10;

  let best = -999;
  for (const col of legalCols) {
    // Temporarily evaluate adjacency score
    const simWall = player.wall.map((r) => [...r]);
    simWall[row][col] = color;
    const { points } = scoreWallPlacement(simWall, row, col);

    // Count existing tiles in this row, col, and color across wall
    let rowFilled = 0;
    for (let c = 0; c < 5; c++) if (player.wall[row][c] !== null) rowFilled++;
    let colFilled = 0;
    for (let r = 0; r < 5; r++) if (player.wall[r][col] !== null) colFilled++;
    let colorCount = 0;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (player.wall[r][c] === color) colorCount++;
      }
    }

    // Center columns (1, 2, 3) create more future chain intersections
    const centerBias = col === 2 ? 1.15 : col === 1 || col === 3 ? 0.65 : 0.1;

    // Column completion (+7) & Color set completion (+10) & Row completion (+2 + game end trigger)
    const colBonus = colFilled === 4 ? 8.5 : colFilled === 3 ? 3.2 : colFilled * 0.7;
    const colorBonus =
      colorCount === 4 ? 11.5 : colorCount === 3 ? 4.0 : colorCount * 0.6;
    const rowBonus = rowFilled === 4 ? 2.8 : rowFilled * 0.45;

    const val = points * 2.1 + colBonus + colorBonus + rowBonus + centerBias;
    if (val > best) best = val;
  }

  return best;
}

/**
 * Estimates how dangerous it is for opponents if we take this color (hate-draft bonus)
 * OR how much we help the next opponent by spilling leftovers into the center.
 */
function evaluateOpponentImpact(
  state: ZelligeGameState,
  botId: string,
  source: "factory" | "center",
  factoryId: number | null,
  color: ZelligeColor,
  takenCount: number
): number {
  let impact = 0;
  const order = state.turnOrder;
  const myIdx = order.indexOf(botId);
  const nextOppId = order[(myIdx + 1) % order.length];

  // 1. Hate-drafting value: does an opponent actively have an incomplete pattern line of `color`
  // that this exact stack would complete cleanly?
  for (const pid of order) {
    if (pid === botId) continue;
    const opp = state.players[pid];
    for (let r = 0; r < 5; r++) {
      const line = opp.patternLines[r];
      if (line.color === color && line.count < line.capacity) {
        const needed = line.capacity - line.count;
        if (takenCount === needed) {
          impact += pid === nextOppId ? 3.4 : 2.1;
        } else if (takenCount < needed) {
          impact += 1.1;
        }
      }
    }
  }

  // 2. Spill analysis: if drafting from a factory, check if the leftovers spilled to center
  // hand the next opponent an exact clean completion!
  if (source === "factory" && factoryId !== null) {
    const factory = state.factories.find((f) => f.id === factoryId);
    const nextOpp = state.players[nextOppId];
    if (factory && nextOpp) {
      const spilledCounts: Partial<Record<ZelligeColor, number>> = {};
      for (const t of factory.tiles) {
        if (t !== color) {
          spilledCounts[t] = (spilledCounts[t] ?? 0) + 1;
        }
      }
      for (const [spColor, spCount] of Object.entries(spilledCounts) as [
        ZelligeColor,
        number
      ][]) {
        const centerAlready = state.centerPool.filter((c) => c === spColor).length;
        const newCenterStack = centerAlready + spCount;
        for (let r = 0; r < 5; r++) {
          const line = nextOpp.patternLines[r];
          if (line.color === spColor && line.count < line.capacity) {
            const needed = line.capacity - line.count;
            if (newCenterStack === needed) {
              impact -= 2.2;
            }
          }
        }
      }
    }
  }

  return impact;
}

/**
 * Decides the best tactical move for a bot during DRAFTING or WALL_PLACE.
 */
export function decideZelligeBotAction(
  state: ZelligeGameState,
  botId: string
): ZelligeAction | null {
  if (state.phase === "FINISHED") return null;

  // Handle MASTER mode wall column choice
  if (state.phase === "WALL_PLACE") {
    const choice: PendingWallChoice | undefined = state.pendingWallChoices[0];
    if (!choice || choice.playerId !== botId) return null;
    const bot = state.players[botId];
    let bestCol = choice.legalCols[0];
    let bestScore = -999;

    for (const col of choice.legalCols) {
      const simWall = bot.wall.map((r) => [...r]);
      simWall[choice.row][col] = choice.color;
      const { points } = scoreWallPlacement(simWall, choice.row, col);

      let colFilled = 0;
      for (let r = 0; r < 5; r++) if (bot.wall[r][col] !== null) colFilled++;
      const centerBias = col === 2 ? 0.9 : col === 1 || col === 3 ? 0.5 : 0;
      const val = points * 2.5 + colFilled * 1.4 + centerBias;
      if (val > bestScore) {
        bestScore = val;
        bestCol = col;
      }
    }

    return {
      type: "CHOOSE_WALL_COLUMN",
      row: choice.row,
      col: bestCol,
    };
  }

  if (state.phase !== "DRAFTING" || state.activePlayerId !== botId) return null;

  const bot = state.players[botId];
  const sources = getAvailableDraftSources(state);
  if (sources.length === 0) return null;

  const isGrandmaster = state.settings.botDifficulty === "GRANDMASTER";
  const candidates: CandidateDraft[] = [];

  // Count how many total tiles remain in the round (late-round awareness)
  const remainingTiles =
    state.centerPool.length +
    state.factories.reduce((sum, f) => sum + f.tiles.length, 0);

  for (const src of sources) {
    const pool =
      src.source === "center"
        ? state.centerPool
        : state.factories.find((f) => f.id === src.factoryId)?.tiles ?? [];

    for (const color of src.colors) {
      const takenCount = pool.filter((t) => t === color).length;
      if (takenCount <= 0) continue;

      const tookFirstPlayer =
        src.source === "center" && state.centerHasFirstPlayerToken;
      const legalRows = getLegalTargetRows(bot, color, state.settings.mode);

      for (const targetRow of legalRows) {
        let score = 0;

        const prevFloorPenalty = computeFloorPenalty(bot.floorLine.length);
        const firstPlayerExtraSlot = tookFirstPlayer ? 1 : 0;

        if (targetRow === -1) {
          // Dumping straight onto the floor
          const newFloorCount =
            bot.floorLine.length + takenCount + firstPlayerExtraSlot;
          const deltaPenalty =
            computeFloorPenalty(newFloorCount) - prevFloorPenalty;
          score += deltaPenalty * 3.1 - 4.0;
        } else {
          const line = bot.patternLines[targetRow];
          const spaceLeft = line.capacity - line.count;
          const placed = Math.min(spaceLeft, takenCount);
          const overflow = Math.max(0, takenCount - spaceLeft);
          const willComplete = line.count + placed === line.capacity;

          const newFloorCount =
            bot.floorLine.length + overflow + firstPlayerExtraSlot;
          const deltaPenalty =
            computeFloorPenalty(newFloorCount) - prevFloorPenalty;

          // Floor penalty hurts strongly
          score += deltaPenalty * 2.85;

          // Reward efficient filling
          score += placed * 2.15;

          const wallVal = evaluateWallPotential(bot, targetRow, color, state);

          if (willComplete) {
            // Huge reward for completing a row cleanly this round!
            score += 5.5 + wallVal * 1.15;
            if (overflow === 0) score += 2.2; // Perfect exact fit!
          } else {
            // Partial fill: good on rows 2..4 early in the round, risky if nearly empty late in round
            const fillRatio = (line.count + placed) / line.capacity;
            score += wallVal * 0.45 * fillRatio;
            if (remainingTiles <= 8 && line.capacity - (line.count + placed) >= 2) {
              // Leaving an incomplete big line near end of round locks that row next round
              score -= 1.8;
            }
          }

          // Prefer continuing an already-started line over opening a fresh partial line
          if (line.color === color && line.count > 0) {
            score += 2.4;
          }

          // Slightly avoid putting just 1 tile into row 4 (capacity 5) unless completing
          if (targetRow >= 3 && line.count === 0 && placed === 1) {
            score -= 2.2;
          }
        }

        // First-player token tempo value (worth ~1.4 pts early/mid game despite -1 floor hit)
        if (tookFirstPlayer) {
          score += state.round <= 4 ? 1.65 : 0.7;
        }

        // Grandmaster hate-drafting & spill awareness
        if (isGrandmaster) {
          score +=
            evaluateOpponentImpact(
              state,
              botId,
              src.source,
              src.factoryId,
              color,
              takenCount
            ) * 1.1;
        } else {
          // Smart mode: lighter opponent awareness + subtle variety
          score +=
            evaluateOpponentImpact(
              state,
              botId,
              src.source,
              src.factoryId,
              color,
              takenCount
            ) * 0.4;
        }

        // Classic mode tiebreaker: slight preference for rows whose classic column builds adjacency
        if (state.settings.mode === "CLASSIC" && targetRow >= 0) {
          const col = getClassicWallCol(targetRow, color);
          if (col >= 1 && col <= 3) score += 0.2;
        }

        candidates.push({
          source: src.source,
          factoryId: src.factoryId,
          color,
          targetRow,
          score,
        });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);

  const chosen = candidates[0];
  return {
    type: "DRAFT_TILES",
    source: chosen.source,
    factoryId: chosen.factoryId ?? undefined,
    color: chosen.color,
    targetRow: chosen.targetRow,
  };
}
