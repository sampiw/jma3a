import {
  BOARD_SIZE,
  GoalEdge,
  GridPos,
  LegalMoveOption,
  QasrGameState,
  QasrWall,
  WALL_GRID_SIZE,
  WallOrientation,
} from "./types";

export interface ShortestPathResult {
  distance: number;
  path: GridPos[];
}

export interface WallValidationResult {
  valid: boolean;
  reason?: "NO_WALLS" | "OUT_OF_BOUNDS" | "OVERLAP" | "CROSSING" | "BLOCK_PATH";
  messageAr?: string;
}

/**
 * Deterministic 32-bit xorshift PRNG returning [nextState, float in [0, 1)].
 */
export function nextRng(rngState: number): [number, number] {
  let x = rngState | 0;
  if (x === 0) x = 0x6d2b79f5;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  const normalized = (x >>> 0) / 0x100000000;
  return [x, normalized];
}

export function makeWallId(
  orientation: WallOrientation,
  row: number,
  col: number
): string {
  return `${orientation}:${row}:${col}`;
}

export function isInsideBoard(row: number, col: number): boolean {
  return (
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    row < BOARD_SIZE &&
    col >= 0 &&
    col < BOARD_SIZE
  );
}

export function isInsideWallGrid(row: number, col: number): boolean {
  return (
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    row < WALL_GRID_SIZE &&
    col >= 0 &&
    col < WALL_GRID_SIZE
  );
}

export function hasReachedGoal(pos: GridPos, goalEdge: GoalEdge): boolean {
  switch (goalEdge) {
    case "TOP":
      return pos.row === 0;
    case "BOTTOM":
      return pos.row === BOARD_SIZE - 1;
    case "LEFT":
      return pos.col === 0;
    case "RIGHT":
      return pos.col === BOARD_SIZE - 1;
  }
}

/**
 * Fast bit-grid representation of placed walls for O(1) edge-blocking & BFS.
 * hGrid[r * 8 + c] = 1 if a Horizontal wall starts at (r, c)
 * vGrid[r * 8 + c] = 1 if a Vertical wall starts at (r, c)
 */
export interface WallLookup {
  h: Uint8Array;
  v: Uint8Array;
}

export function buildWallLookup(walls: readonly QasrWall[]): WallLookup {
  const h = new Uint8Array(WALL_GRID_SIZE * WALL_GRID_SIZE);
  const v = new Uint8Array(WALL_GRID_SIZE * WALL_GRID_SIZE);
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.row < 0 || w.row >= WALL_GRID_SIZE || w.col < 0 || w.col >= WALL_GRID_SIZE) {
      continue;
    }
    const idx = w.row * WALL_GRID_SIZE + w.col;
    if (w.orientation === "H") {
      h[idx] = 1;
    } else {
      v[idx] = 1;
    }
  }
  return { h, v };
}

/**
 * Checks whether a single orthogonal step between adjacent cells (r1, c1) and (r2, c2)
 * is blocked by any wall in the lookup table.
 */
export function isStepBlockedFast(
  lookup: WallLookup,
  r1: number,
  c1: number,
  r2: number,
  c2: number
): boolean {
  const dr = r2 - r1;
  const dc = c2 - c1;

  if (dr === 1 && dc === 0) {
    // Moving South: blocked by H wall at (r1, c1) or (r1, c1 - 1)
    if (r1 < 0 || r1 >= WALL_GRID_SIZE) return false;
    if (c1 < WALL_GRID_SIZE && lookup.h[r1 * WALL_GRID_SIZE + c1]) return true;
    if (c1 - 1 >= 0 && lookup.h[r1 * WALL_GRID_SIZE + (c1 - 1)]) return true;
    return false;
  }

  if (dr === -1 && dc === 0) {
    // Moving North: blocked by H wall at (r2, c1) or (r2, c1 - 1)
    if (r2 < 0 || r2 >= WALL_GRID_SIZE) return false;
    if (c1 < WALL_GRID_SIZE && lookup.h[r2 * WALL_GRID_SIZE + c1]) return true;
    if (c1 - 1 >= 0 && lookup.h[r2 * WALL_GRID_SIZE + (c1 - 1)]) return true;
    return false;
  }

  if (dr === 0 && dc === 1) {
    // Moving East: blocked by V wall at (r1, c1) or (r1 - 1, c1)
    if (c1 < 0 || c1 >= WALL_GRID_SIZE) return false;
    if (r1 < WALL_GRID_SIZE && lookup.v[r1 * WALL_GRID_SIZE + c1]) return true;
    if (r1 - 1 >= 0 && lookup.v[(r1 - 1) * WALL_GRID_SIZE + c1]) return true;
    return false;
  }

  if (dr === 0 && dc === -1) {
    // Moving West: blocked by V wall at (r1, c2) or (r1 - 1, c2)
    if (c2 < 0 || c2 >= WALL_GRID_SIZE) return false;
    if (r1 < WALL_GRID_SIZE && lookup.v[r1 * WALL_GRID_SIZE + c2]) return true;
    if (r1 - 1 >= 0 && lookup.v[(r1 - 1) * WALL_GRID_SIZE + c2]) return true;
    return false;
  }

  return true;
}

export function isStepBlocked(
  walls: readonly QasrWall[],
  r1: number,
  c1: number,
  r2: number,
  c2: number
): boolean {
  return isStepBlockedFast(buildWallLookup(walls), r1, c1, r2, c2);
}

/**
 * Checks whether a wall at (row, col, orientation) fits geometrically without
 * overlapping or crossing any existing wall.
 */
export function checkWallGeometryFast(
  lookup: WallLookup,
  row: number,
  col: number,
  orientation: WallOrientation
): { ok: boolean; reason?: "OUT_OF_BOUNDS" | "OVERLAP" | "CROSSING" } {
  if (!isInsideWallGrid(row, col)) {
    return { ok: false, reason: "OUT_OF_BOUNDS" };
  }
  const idx = row * WALL_GRID_SIZE + col;

  if (orientation === "H") {
    if (lookup.h[idx]) return { ok: false, reason: "OVERLAP" };
    if (lookup.v[idx]) return { ok: false, reason: "CROSSING" };
    if (col > 0 && lookup.h[idx - 1]) return { ok: false, reason: "OVERLAP" };
    if (col < WALL_GRID_SIZE - 1 && lookup.h[idx + 1]) {
      return { ok: false, reason: "OVERLAP" };
    }
    return { ok: true };
  } else {
    if (lookup.v[idx]) return { ok: false, reason: "OVERLAP" };
    if (lookup.h[idx]) return { ok: false, reason: "CROSSING" };
    if (row > 0 && lookup.v[idx - WALL_GRID_SIZE]) {
      return { ok: false, reason: "OVERLAP" };
    }
    if (row < WALL_GRID_SIZE - 1 && lookup.v[idx + WALL_GRID_SIZE]) {
      return { ok: false, reason: "OVERLAP" };
    }
    return { ok: true };
  }
}

const DIRS: readonly [number, number][] = [
  [-1, 0], // North
  [1, 0],  // South
  [0, -1], // West
  [0, 1],  // East
];

// Reusable scratch buffers for ultra-fast BFS distance queries (safe in single-threaded JS)
const bfsDist = new Int16Array(BOARD_SIZE * BOARD_SIZE);
const bfsQueue = new Uint8Array(BOARD_SIZE * BOARD_SIZE);
const bfsParent = new Int16Array(BOARD_SIZE * BOARD_SIZE);

function goalMatchesCell(r: number, c: number, goalEdge: GoalEdge): boolean {
  if (goalEdge === "TOP") return r === 0;
  if (goalEdge === "BOTTOM") return r === BOARD_SIZE - 1;
  if (goalEdge === "LEFT") return c === 0;
  return c === BOARD_SIZE - 1;
}

/**
 * Ultra-fast BFS returning the shortest number of steps from `start` to `goalEdge`
 * (ignoring other pawns, per official Quoridor path-open rules).
 * Returns Infinity if no path exists.
 */
export function shortestDistanceFast(
  lookup: WallLookup,
  start: GridPos,
  goalEdge: GoalEdge
): number {
  if (goalMatchesCell(start.row, start.col, goalEdge)) return 0;

  bfsDist.fill(-1);
  const startIdx = start.row * BOARD_SIZE + start.col;
  bfsDist[startIdx] = 0;

  let head = 0;
  let tail = 0;
  bfsQueue[tail++] = startIdx;

  while (head < tail) {
    const curr = bfsQueue[head++];
    const r = Math.floor(curr / BOARD_SIZE);
    const c = curr - r * BOARD_SIZE;
    const nextD = bfsDist[curr] + 1;

    // North (r - 1, c)
    if (r > 0) {
      const ni = curr - BOARD_SIZE;
      if (bfsDist[ni] === -1 && !isStepBlockedFast(lookup, r, c, r - 1, c)) {
        if (goalEdge === "TOP" && r - 1 === 0) return nextD;
        bfsDist[ni] = nextD;
        bfsQueue[tail++] = ni;
      }
    }
    // South (r + 1, c)
    if (r < BOARD_SIZE - 1) {
      const ni = curr + BOARD_SIZE;
      if (bfsDist[ni] === -1 && !isStepBlockedFast(lookup, r, c, r + 1, c)) {
        if (goalEdge === "BOTTOM" && r + 1 === BOARD_SIZE - 1) return nextD;
        bfsDist[ni] = nextD;
        bfsQueue[tail++] = ni;
      }
    }
    // West (r, c - 1)
    if (c > 0) {
      const ni = curr - 1;
      if (bfsDist[ni] === -1 && !isStepBlockedFast(lookup, r, c, r, c - 1)) {
        if (goalEdge === "LEFT" && c - 1 === 0) return nextD;
        bfsDist[ni] = nextD;
        bfsQueue[tail++] = ni;
      }
    }
    // East (r, c + 1)
    if (c < BOARD_SIZE - 1) {
      const ni = curr + 1;
      if (bfsDist[ni] === -1 && !isStepBlockedFast(lookup, r, c, r, c + 1)) {
        if (goalEdge === "RIGHT" && c + 1 === BOARD_SIZE - 1) return nextD;
        bfsDist[ni] = nextD;
        bfsQueue[tail++] = ni;
      }
    }
  }

  return Infinity;
}

/**
 * Full BFS returning both shortest distance and the reconstructed path array
 * (used for the glowing holographic 3D shortest-path ribbon and AI candidate discovery).
 */
export function findShortestPath(
  walls: readonly QasrWall[],
  start: GridPos,
  goalEdge: GoalEdge,
  existingLookup?: WallLookup
): ShortestPathResult | null {
  const lookup = existingLookup ?? buildWallLookup(walls);
  if (goalMatchesCell(start.row, start.col, goalEdge)) {
    return { distance: 0, path: [{ row: start.row, col: start.col }] };
  }

  bfsDist.fill(-1);
  bfsParent.fill(-1);

  const startIdx = start.row * BOARD_SIZE + start.col;
  bfsDist[startIdx] = 0;

  let head = 0;
  let tail = 0;
  bfsQueue[tail++] = startIdx;

  // Order neighbor exploration to prefer moving toward the player's goal edge first
  // so the holographic path looks straight, natural, and clean!
  const orderedDirs: readonly [number, number][] =
    goalEdge === "TOP"
      ? [[-1, 0], [0, -1], [0, 1], [1, 0]]
      : goalEdge === "BOTTOM"
      ? [[1, 0], [0, 1], [0, -1], [-1, 0]]
      : goalEdge === "RIGHT"
      ? [[0, 1], [-1, 0], [1, 0], [0, -1]]
      : [[0, -1], [1, 0], [-1, 0], [0, 1]];

  let foundIdx = -1;

  while (head < tail) {
    const curr = bfsQueue[head++];
    const r = Math.floor(curr / BOARD_SIZE);
    const c = curr - r * BOARD_SIZE;
    const nextD = bfsDist[curr] + 1;

    for (let d = 0; d < 4; d++) {
      const nr = r + orderedDirs[d][0];
      const nc = c + orderedDirs[d][1];
      if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
      const ni = nr * BOARD_SIZE + nc;
      if (bfsDist[ni] !== -1) continue;
      if (isStepBlockedFast(lookup, r, c, nr, nc)) continue;

      bfsDist[ni] = nextD;
      bfsParent[ni] = curr;
      if (goalMatchesCell(nr, nc, goalEdge)) {
        foundIdx = ni;
        head = tail; // Break outer loop cleanly
        break;
      }
      bfsQueue[tail++] = ni;
    }
  }

  if (foundIdx === -1) return null;

  const path: GridPos[] = [];
  let cur = foundIdx;
  while (cur !== -1) {
    const r = Math.floor(cur / BOARD_SIZE);
    const c = cur - r * BOARD_SIZE;
    path.push({ row: r, col: c });
    cur = bfsParent[cur];
  }
  path.reverse();

  return {
    distance: path.length - 1,
    path,
  };
}

/**
 * Computes all legal pawn destination squares for `playerId` under exact Quoridor rules:
 * - 1 orthogonal step if unblocked by wall and unoccupied.
 * - If adjacent unblocked cell has an opponent pawn:
 *   - Straight jump over opponent if unblocked behind them and unoccupied.
 *   - Otherwise (blocked behind opponent by wall, board edge, or a 3rd pawn),
 *     diagonal jump left/right around the opponent if unblocked and unoccupied.
 */
export function getLegalPawnMoves(
  state: Pick<QasrGameState, "players" | "turnOrder" | "walls">,
  playerId: string,
  existingLookup?: WallLookup
): LegalMoveOption[] {
  const me = state.players[playerId];
  if (!me) return [];

  const lookup = existingLookup ?? buildWallLookup(state.walls);
  const occupied = new Set<number>();
  for (const pid of state.turnOrder) {
    if (pid === playerId) continue;
    const p = state.players[pid];
    if (p) {
      occupied.add(p.pos.row * BOARD_SIZE + p.pos.col);
    }
  }

  const seen = new Set<number>();
  const moves: LegalMoveOption[] = [];
  const { row: r, col: c } = me.pos;

  const addMove = (tr: number, tc: number, isJump: boolean) => {
    const key = tr * BOARD_SIZE + tc;
    if (seen.has(key)) return;
    seen.add(key);
    moves.push({
      row: tr,
      col: tc,
      isJump,
      dr: tr - r,
      dc: tc - c,
    });
  };

  for (const [dr, dc] of DIRS) {
    const nr = r + dr;
    const nc = c + dc;
    if (!isInsideBoard(nr, nc)) continue;
    if (isStepBlockedFast(lookup, r, c, nr, nc)) continue;

    const adjKey = nr * BOARD_SIZE + nc;
    if (!occupied.has(adjKey)) {
      addMove(nr, nc, false);
      continue;
    }

    // Adjacent cell is occupied by another pawn -> attempt straight jump first
    const jr = nr + dr;
    const jc = nc + dc;
    const canStraightJump =
      isInsideBoard(jr, jc) &&
      !isStepBlockedFast(lookup, nr, nc, jr, jc) &&
      !occupied.has(jr * BOARD_SIZE + jc);

    if (canStraightJump) {
      addMove(jr, jc, true);
    } else {
      // Blocked behind the opponent pawn -> check perpendicular diagonal deflections
      const sideDirs: readonly [number, number][] = [
        [dc, dr],
        [-dc, -dr],
      ];
      for (const [sdr, sdc] of sideDirs) {
        const sr = nr + sdr;
        const sc = nc + sdc;
        if (!isInsideBoard(sr, sc)) continue;
        if (isStepBlockedFast(lookup, nr, nc, sr, sc)) continue;
        if (occupied.has(sr * BOARD_SIZE + sc)) continue;
        addMove(sr, sc, true);
      }
    }
  }

  return moves;
}

/**
 * Full wall placement validator:
 * 1. Player has walls remaining (unless `ignoreWallCount` is true for preview inspection)
 * 2. Inside 8x8 wall intersection grid
 * 3. No overlap or crossing with existing walls
 * 4. BFS path-open guarantee: EVERY player still has a valid path to their Goal Edge!
 */
export function validateWallPlacement(
  state: Pick<QasrGameState, "players" | "turnOrder" | "walls">,
  playerId: string,
  row: number,
  col: number,
  orientation: WallOrientation,
  options?: { ignoreWallCount?: boolean; existingLookup?: WallLookup }
): WallValidationResult {
  const player = state.players[playerId];
  if (!options?.ignoreWallCount) {
    if (!player || player.wallsRemaining <= 0) {
      return {
        valid: false,
        reason: "NO_WALLS",
        messageAr: "ما بقاوش عندك حيطان!",
      };
    }
  }

  const lookup = options?.existingLookup ?? buildWallLookup(state.walls);
  const geom = checkWallGeometryFast(lookup, row, col, orientation);
  if (!geom.ok) {
    if (geom.reason === "OUT_OF_BOUNDS") {
      return {
        valid: false,
        reason: "OUT_OF_BOUNDS",
        messageAr: "موقع الحائط خارج حدود القصر.",
      };
    }
    if (geom.reason === "CROSSING") {
      return {
        valid: false,
        reason: "CROSSING",
        messageAr: "لا يمكن تقاطع حائطين في نفس النقطة!",
      };
    }
    return {
      valid: false,
      reason: "OVERLAP",
      messageAr: "هاد المكان فيه حائط أصلاً!",
    };
  }

  // Temporarily add wall to lookup and run BFS for EVERY player
  const idx = row * WALL_GRID_SIZE + col;
  const targetArr = orientation === "H" ? lookup.h : lookup.v;
  targetArr[idx] = 1;

  let allOpen = true;
  for (let i = 0; i < state.turnOrder.length; i++) {
    const pid = state.turnOrder[i];
    const p = state.players[pid];
    if (!p) continue;
    const dist = shortestDistanceFast(lookup, p.pos, p.goalEdge);
    if (!Number.isFinite(dist)) {
      allOpen = false;
      break;
    }
  }

  // Restore lookup cleanly
  targetArr[idx] = 0;

  if (!allOpen) {
    return {
      valid: false,
      reason: "BLOCK_PATH",
      messageAr: "ممنوع تسد الطريق كلياً على أي لاعب!",
    };
  }

  return { valid: true };
}
