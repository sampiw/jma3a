import {
  BOARD_SIZE,
  GridPos,
  QasrAction,
  QasrBotDifficulty,
  QasrGameState,
  WALL_GRID_SIZE,
  WallOrientation,
} from "./types";
import {
  buildWallLookup,
  checkWallGeometryFast,
  findShortestPath,
  getLegalPawnMoves,
  hasReachedGoal,
  nextRng,
  shortestDistanceFast,
  WallLookup,
} from "./rules";

interface CandidateWall {
  row: number;
  col: number;
  orientation: WallOrientation;
}

interface EvaluatedAction {
  action: QasrAction;
  score: number;
}

/**
 * Evaluate board state from `botId`'s perspective using shortest-path differential,
 * wall economy, center control, and threat urgency.
 */
function evaluatePosition(
  state: QasrGameState,
  lookup: WallLookup,
  botId: string,
  overridePos?: { playerId: string; pos: GridPos },
  wallSpentByBot = 0
): number {
  const me = state.players[botId];
  const myPos =
    overridePos && overridePos.playerId === botId ? overridePos.pos : me.pos;

  if (hasReachedGoal(myPos, me.goalEdge)) {
    return 100000;
  }

  const myDist = shortestDistanceFast(lookup, myPos, me.goalEdge);
  if (!Number.isFinite(myDist)) return -100000;

  let minOppDist = Infinity;
  let sumOppDist = 0;
  let oppCount = 0;
  let maxOppWalls = 0;

  for (const pid of state.turnOrder) {
    if (pid === botId) continue;
    const opp = state.players[pid];
    const oppPos =
      overridePos && overridePos.playerId === pid ? overridePos.pos : opp.pos;
    if (hasReachedGoal(oppPos, opp.goalEdge)) {
      return -90000;
    }
    const d = shortestDistanceFast(lookup, oppPos, opp.goalEdge);
    if (!Number.isFinite(d)) return -100000;
    if (d < minOppDist) minOppDist = d;
    sumOppDist += d;
    oppCount += 1;
    if (opp.wallsRemaining > maxOppWalls) maxOppWalls = opp.wallsRemaining;
  }

  const avgOppDist = oppCount > 0 ? sumOppDist / oppCount : minOppDist;
  const myWalls = Math.max(0, me.wallsRemaining - wallSpentByBot);

  // Core Quoridor heuristic:
  // Leading opponent distance dominates (race differential), plus avg opp dist in 4P
  let score = (minOppDist - myDist) * 14.5 + (avgOppDist - myDist) * 2.2;

  // Urgency penalty when an opponent is dangerously close to their finish gate
  if (minOppDist <= 1) score -= 26;
  else if (minOppDist <= 2) score -= 11;
  else if (minOppDist <= 3) score -= 4;

  // Bonus for being very close to winning
  if (myDist <= 1) score += 22;
  else if (myDist <= 2) score += 9;

  // Wall economy: preserve walls for impactful +2/+3 detours rather than burning early
  const wallValue = myDist <= 4 || minOppDist <= 4 ? 1.8 : 3.2;
  score += (myWalls - maxOppWalls * 0.5) * wallValue;

  // Gentle preference for keeping central flexibility (avoid hugging corners unnecessarily)
  const centerBias =
    4 - (Math.abs(myPos.col - 4) + Math.abs(myPos.row - 4)) * 0.14;
  score += centerBias;

  return score;
}

/**
 * Gather high-leverage wall candidates near opponents' shortest paths, around
 * opponent pawns, and near existing walls to extend barriers.
 */
function gatherStrategicWallCandidates(
  state: QasrGameState,
  lookup: WallLookup,
  botId: string,
  difficulty: QasrBotDifficulty
): CandidateWall[] {
  const seen = new Set<number>();
  const out: CandidateWall[] = [];

  const addCandidate = (r: number, c: number, orientation: WallOrientation) => {
    if (r < 0 || r >= WALL_GRID_SIZE || c < 0 || c >= WALL_GRID_SIZE) return;
    const key = (orientation === "H" ? 0 : 64) + r * WALL_GRID_SIZE + c;
    if (seen.has(key)) return;
    seen.add(key);
    if (checkWallGeometryFast(lookup, r, c, orientation).ok) {
      out.push({ row: r, col: c, orientation });
    }
  };

  // 1. Add walls directly cutting the shortest paths of all opponents (especially leader)
  for (const pid of state.turnOrder) {
    if (pid === botId) continue;
    const opp = state.players[pid];
    const sp = findShortestPath(state.walls, opp.pos, opp.goalEdge, lookup);
    if (!sp) continue;

    const maxSteps = difficulty === "GRANDMASTER" ? Math.min(sp.path.length - 1, 7) : Math.min(sp.path.length - 1, 5);
    for (let i = 0; i < maxSteps; i++) {
      const a = sp.path[i];
      const b = sp.path[i + 1];
      if (a.row !== b.row) {
        // Vertical step -> cut with Horizontal wall at minRow, col or col-1
        const wr = Math.min(a.row, b.row);
        addCandidate(wr, a.col, "H");
        addCandidate(wr, a.col - 1, "H");
        if (difficulty === "GRANDMASTER" && i < 3) {
          addCandidate(wr, a.col, "V");
          addCandidate(wr, a.col - 1, "V");
        }
      } else {
        // Horizontal step -> cut with Vertical wall at row or row-1, minCol
        const wc = Math.min(a.col, b.col);
        addCandidate(a.row, wc, "V");
        addCandidate(a.row - 1, wc, "V");
        if (difficulty === "GRANDMASTER" && i < 3) {
          addCandidate(a.row, wc, "H");
          addCandidate(a.row - 1, wc, "H");
        }
      }
    }

    // Immediate perimeter around the opponent pawn
    for (let dr = -1; dr <= 0; dr++) {
      for (let dc = -1; dc <= 0; dc++) {
        addCandidate(opp.pos.row + dr, opp.pos.col + dc, "H");
        addCandidate(opp.pos.row + dr, opp.pos.col + dc, "V");
      }
    }
  }

  // 2. For Grandmaster, also consider extending existing walls for deep maze traps
  if (difficulty === "GRANDMASTER") {
    for (const w of state.walls) {
      if (w.orientation === "H") {
        addCandidate(w.row, w.col - 2, "H");
        addCandidate(w.row, w.col + 2, "H");
        addCandidate(w.row - 1, w.col, "V");
        addCandidate(w.row + 1, w.col, "V");
        addCandidate(w.row - 1, w.col + 1, "V");
        addCandidate(w.row + 1, w.col + 1, "V");
      } else {
        addCandidate(w.row - 2, w.col, "V");
        addCandidate(w.row + 2, w.col, "V");
        addCandidate(w.row, w.col - 1, "H");
        addCandidate(w.row, w.col + 1, "H");
        addCandidate(w.row + 1, w.col - 1, "H");
        addCandidate(w.row + 1, w.col + 1, "H");
      }
    }
  }

  return out;
}

/**
 * Checks if a wall leaves EVERY player with a finite shortest path.
 */
function allPlayersHavePathFast(
  state: QasrGameState,
  lookup: WallLookup
): boolean {
  for (let i = 0; i < state.turnOrder.length; i++) {
    const p = state.players[state.turnOrder[i]];
    if (!Number.isFinite(shortestDistanceFast(lookup, p.pos, p.goalEdge))) {
      return false;
    }
  }
  return true;
}

/**
 * Estimates the next player's strongest pawn reply (1-ply counter-move)
 * for Grandmaster 2-ply lookahead.
 */
function evaluateAfterNextOpponentBestReply(
  state: QasrGameState,
  lookup: WallLookup,
  botId: string,
  botPosAfter: GridPos,
  wallSpentByBot: number
): number {
  const nextIdx = (state.activePlayerIndex + 1) % state.turnOrder.length;
  const oppId = state.turnOrder[nextIdx];
  if (!oppId || oppId === botId) {
    return evaluatePosition(
      state,
      lookup,
      botId,
      { playerId: botId, pos: botPosAfter },
      wallSpentByBot
    );
  }

  // Temporarily simulate bot's new position for legal move generation of opponent
  const origBotPos = state.players[botId].pos;
  state.players[botId].pos = botPosAfter;
  const oppMoves = getLegalPawnMoves(state, oppId, lookup);

  let worstForBot = Infinity;
  for (const om of oppMoves) {
    const score = evaluatePosition(
      state,
      lookup,
      botId,
      { playerId: oppId, pos: { row: om.row, col: om.col } },
      wallSpentByBot
    );
    if (score < worstForBot) {
      worstForBot = score;
    }
  }

  // Restore bot pos
  state.players[botId].pos = origBotPos;

  if (!Number.isFinite(worstForBot)) {
    return evaluatePosition(
      state,
      lookup,
      botId,
      { playerId: botId, pos: botPosAfter },
      wallSpentByBot
    );
  }
  return worstForBot;
}

/**
 * Decides the best legal move or wall placement for `botId`.
 * Guaranteed to return a legal action whenever the game is in PLAYING phase.
 */
export function decideQasrBotAction(
  state: QasrGameState,
  botId: string
): QasrAction | null {
  if (state.phase !== "PLAYING") return null;
  const me = state.players[botId];
  if (!me) return null;

  const difficulty: QasrBotDifficulty = state.settings.botDifficulty ?? "SMART";
  const lookup = buildWallLookup(state.walls);
  const legalMoves = getLegalPawnMoves(state, botId, lookup);

  // 1. Instant winning move check
  for (const m of legalMoves) {
    if (hasReachedGoal({ row: m.row, col: m.col }, me.goalEdge)) {
      return { type: "MOVE_PAWN", row: m.row, col: m.col };
    }
  }

  const myCurrentDist = shortestDistanceFast(lookup, me.pos, me.goalEdge);
  let minOppCurrentDist = Infinity;
  let leadingOppId: string | null = null;
  for (const pid of state.turnOrder) {
    if (pid === botId) continue;
    const d = shortestDistanceFast(lookup, state.players[pid].pos, state.players[pid].goalEdge);
    if (d < minOppCurrentDist) {
      minOppCurrentDist = d;
      leadingOppId = pid;
    }
  }

  const candidates: EvaluatedAction[] = [];

  // 2. Score all legal pawn moves
  for (const m of legalMoves) {
    const newPos = { row: m.row, col: m.col };
    const newDist = shortestDistanceFast(lookup, newPos, me.goalEdge);
    let score = evaluatePosition(
      state,
      lookup,
      botId,
      { playerId: botId, pos: newPos },
      0
    );

    // Reward forward progress along shortest path + clean jumps
    if (newDist < myCurrentDist) {
      score += 4.2 + (myCurrentDist - newDist) * 2.5;
    } else if (newDist > myCurrentDist) {
      score -= 8.0;
    }
    if (m.isJump && newDist <= myCurrentDist) {
      score += 1.6;
    }

    candidates.push({
      action: { type: "MOVE_PAWN", row: m.row, col: m.col },
      score,
    });
  }

  // 3. Score strategic wall placements (if bot has walls remaining)
  // Avoid placing pointless walls on turn 1 when everyone is far away (makes early turns snappy)
  const shouldConsiderWalls =
    me.wallsRemaining > 0 &&
    (state.turnNumber >= 2 || minOppCurrentDist <= 6);

  if (shouldConsiderWalls && leadingOppId) {
    const wallCandidates = gatherStrategicWallCandidates(
      state,
      lookup,
      botId,
      difficulty
    );

    const oppBefore = minOppCurrentDist;

    for (const w of wallCandidates) {
      const idx = w.row * WALL_GRID_SIZE + w.col;
      const arr = w.orientation === "H" ? lookup.h : lookup.v;
      arr[idx] = 1;

      if (allPlayersHavePathFast(state, lookup)) {
        const myAfter = shortestDistanceFast(lookup, me.pos, me.goalEdge);
        let minOppAfter = Infinity;
        for (const pid of state.turnOrder) {
          if (pid === botId) continue;
          const d = shortestDistanceFast(
            lookup,
            state.players[pid].pos,
            state.players[pid].goalEdge
          );
          if (d < minOppAfter) minOppAfter = d;
        }

        const oppDelay = minOppAfter - oppBefore;
        const myDelay = myAfter - myCurrentDist;
        const netGain = oppDelay - myDelay;

        // Only seriously consider walls that actually delay the leading opponent more than us
        if (oppDelay >= 1 && netGain >= 1) {
          let score = evaluatePosition(state, lookup, botId, undefined, 1);

          // Strong bonus for high-leverage walls (+2 or more net steps!)
          score += netGain * 6.5;

          // Extra urgency bonus when opponent is close to winning and this wall slows them down!
          if (oppBefore <= 3 && oppDelay >= 2) {
            score += 18;
          } else if (oppBefore <= 2 && oppDelay >= 1) {
            score += 14;
          }

          // Don't waste walls if we are already clearly winning the pure footrace
          if (myCurrentDist + 1 < oppBefore && oppBefore > 3 && netGain < 3) {
            score -= 10;
          }

          candidates.push({
            action: {
              type: "PLACE_WALL",
              row: w.row,
              col: w.col,
              orientation: w.orientation,
            },
            score,
          });
        }
      }

      arr[idx] = 0;
    }
  }

  if (candidates.length === 0) {
    return legalMoves[0]
      ? { type: "MOVE_PAWN", row: legalMoves[0].row, col: legalMoves[0].col }
      : null;
  }

  // Sort descending by 1-ply score
  candidates.sort((a, b) => b.score - a.score);

  // 4. Grandmaster 2-ply refinement on top 6 candidates
  if (difficulty === "GRANDMASTER") {
    const topK = candidates.slice(0, Math.min(6, candidates.length));
    let bestAction = topK[0].action;
    let bestTwoPly = -Infinity;

    for (const cand of topK) {
      let twoPlyScore = cand.score;
      if (cand.action.type === "MOVE_PAWN") {
        twoPlyScore =
          cand.score * 0.35 +
          evaluateAfterNextOpponentBestReply(
            state,
            lookup,
            botId,
            { row: cand.action.row, col: cand.action.col },
            0
          ) *
            0.65;
      } else if (cand.action.type === "PLACE_WALL") {
        const idx = cand.action.row * WALL_GRID_SIZE + cand.action.col;
        const arr = cand.action.orientation === "H" ? lookup.h : lookup.v;
        arr[idx] = 1;
        twoPlyScore =
          cand.score * 0.4 +
          evaluateAfterNextOpponentBestReply(state, lookup, botId, me.pos, 1) *
            0.6;
        arr[idx] = 0;
      }

      if (twoPlyScore > bestTwoPly) {
        bestTwoPly = twoPlyScore;
        bestAction = cand.action;
      }
    }

    return bestAction;
  }

  // SMART difficulty: pick top move with tiny deterministic variety among near-tied choices
  const [, rand] = nextRng(state.rngState ^ (state.turnNumber * 2654435761));
  const topScore = candidates[0].score;
  const nearBest = candidates.filter((c) => topScore - c.score <= 2.2);
  if (nearBest.length > 1 && rand < 0.28) {
    return nearBest[1].action;
  }

  return candidates[0].action;
}
