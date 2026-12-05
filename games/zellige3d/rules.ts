import {
  CLASSIC_WALL_PATTERN,
  FLOOR_PENALTIES,
  PatternLineState,
  ZELLIGE_COLORS,
  ZelligeColor,
  ZelligeGameState,
  ZelligeMode,
  ZelligePlayerState,
} from "./types";

/** Deterministic Mulberry32 PRNG step */
export function nextRng(state: number): { value: number; nextState: number } {
  let t = (state + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: (state + 0x6d2b79f5) | 0 };
}

export function shuffleWithRng<T>(
  items: readonly T[],
  rngState: number
): { result: T[]; nextRngState: number } {
  const arr = [...items];
  let cur = rngState;
  for (let i = arr.length - 1; i > 0; i--) {
    const r = nextRng(cur);
    cur = r.nextState;
    const j = Math.floor(r.value * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return { result: arr, nextRngState: cur };
}

export function getFactoryCount(playerCount: number): number {
  if (playerCount <= 2) return 5;
  if (playerCount === 3) return 7;
  return 9;
}

export function createFullTileBag(): ZelligeColor[] {
  const bag: ZelligeColor[] = [];
  for (const color of ZELLIGE_COLORS) {
    for (let i = 0; i < 20; i++) {
      bag.push(color);
    }
  }
  return bag;
}

export function createEmptyPatternLines(): PatternLineState[] {
  return [1, 2, 3, 4, 5].map((capacity) => ({
    color: null,
    count: 0,
    capacity,
  }));
}

export function createEmptyWall(): (ZelligeColor | null)[][] {
  return Array.from({ length: 5 }, () =>
    Array.from({ length: 5 }, () => null as ZelligeColor | null)
  );
}

/** Returns the fixed wall column for a given (row, color) in CLASSIC mode. */
export function getClassicWallCol(row: number, color: ZelligeColor): number {
  return CLASSIC_WALL_PATTERN[row].indexOf(color);
}

/** Checks if `color` already exists in row `row` of the player's wall. */
export function wallRowHasColor(
  wall: (ZelligeColor | null)[][],
  row: number,
  color: ZelligeColor
): boolean {
  for (let c = 0; c < 5; c++) {
    if (wall[row][c] === color) return true;
  }
  return false;
}

/** Checks if `color` already exists in column `col` of the player's wall. */
export function wallColHasColor(
  wall: (ZelligeColor | null)[][],
  col: number,
  color: ZelligeColor
): boolean {
  for (let r = 0; r < 5; r++) {
    if (wall[r][col] === color) return true;
  }
  return false;
}

/**
 * Returns legal columns for placing `color` into `row` on the wall.
 * In CLASSIC mode, returns [col] if empty else [].
 * In MASTER mode, returns all empty columns in `row` that don't already contain `color` in their column.
 */
export function getLegalWallColumns(
  wall: (ZelligeColor | null)[][],
  row: number,
  color: ZelligeColor,
  mode: ZelligeMode
): number[] {
  if (wallRowHasColor(wall, row, color)) return [];
  if (mode === "CLASSIC") {
    const c = getClassicWallCol(row, color);
    return wall[row][c] === null ? [c] : [];
  }
  const cols: number[] = [];
  for (let c = 0; c < 5; c++) {
    if (wall[row][c] === null && !wallColHasColor(wall, c, color)) {
      cols.push(c);
    }
  }
  return cols;
}

/**
 * Checks whether a player can place `color` on pattern line `row` (0..4).
 */
export function canPlaceColorOnPatternLine(
  player: ZelligePlayerState,
  row: number,
  color: ZelligeColor,
  mode: ZelligeMode
): boolean {
  if (row < 0 || row > 4) return false;
  const line = player.patternLines[row];
  if (line.count >= line.capacity) return false;
  if (line.color !== null && line.color !== color) return false;
  if (wallRowHasColor(player.wall, row, color)) return false;
  // In MASTER mode, also verify at least one legal column exists for this color in this row
  if (mode === "MASTER") {
    if (getLegalWallColumns(player.wall, row, color, "MASTER").length === 0) {
      return false;
    }
  }
  return true;
}

/** Returns legal target rows (0..4 plus -1 for floor) for a given color. */
export function getLegalTargetRows(
  player: ZelligePlayerState,
  color: ZelligeColor,
  mode: ZelligeMode
): number[] {
  const rows: number[] = [];
  for (let r = 0; r < 5; r++) {
    if (canPlaceColorOnPatternLine(player, r, color, mode)) {
      rows.push(r);
    }
  }
  rows.push(-1); // Floor is always legal
  return rows;
}

/**
 * Calculates official Azul placement points for putting a tile at (row, col)
 * assuming wall[row][col] is now filled.
 */
export function scoreWallPlacement(
  wall: (ZelligeColor | null)[][],
  row: number,
  col: number
): { points: number; horizontalChain: number; verticalChain: number } {
  let hLeft = 0;
  for (let c = col - 1; c >= 0 && wall[row][c] !== null; c--) hLeft++;
  let hRight = 0;
  for (let c = col + 1; c < 5 && wall[row][c] !== null; c++) hRight++;
  const horizontalChain = 1 + hLeft + hRight;

  let vUp = 0;
  for (let r = row - 1; r >= 0 && wall[r][col] !== null; r--) vUp++;
  let vDown = 0;
  for (let r = row + 1; r < 5 && wall[r][col] !== null; r++) vDown++;
  const verticalChain = 1 + vUp + vDown;

  let points = 1;
  if (horizontalChain > 1 && verticalChain > 1) {
    points = horizontalChain + verticalChain;
  } else if (horizontalChain > 1) {
    points = horizontalChain;
  } else if (verticalChain > 1) {
    points = verticalChain;
  }

  return { points, horizontalChain, verticalChain };
}

/** Computes total negative penalty for `floorCount` items on the floor line. */
export function computeFloorPenalty(floorCount: number): number {
  const clamped = Math.min(FLOOR_PENALTIES.length, Math.max(0, floorCount));
  let sum = 0;
  for (let i = 0; i < clamped; i++) {
    sum += FLOOR_PENALTIES[i];
  }
  return sum;
}

/** Computes completed rows, columns, colors, and end-game bonus breakdown. */
export function computeWallBonuses(wall: (ZelligeColor | null)[][]): {
  completedRows: number;
  completedCols: number;
  completedColors: number;
  rowsBonus: number;
  colsBonus: number;
  colorsBonus: number;
  totalBonus: number;
} {
  let completedRows = 0;
  for (let r = 0; r < 5; r++) {
    if (wall[r].every((cell) => cell !== null)) completedRows++;
  }

  let completedCols = 0;
  for (let c = 0; c < 5; c++) {
    let full = true;
    for (let r = 0; r < 5; r++) {
      if (wall[r][c] === null) {
        full = false;
        break;
      }
    }
    if (full) completedCols++;
  }

  const colorCounts: Record<ZelligeColor, number> = {
    cobalt: 0,
    emerald: 0,
    saffron: 0,
    terracotta: 0,
    obsidian: 0,
  };
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const cell = wall[r][c];
      if (cell) colorCounts[cell]++;
    }
  }
  let completedColors = 0;
  for (const color of ZELLIGE_COLORS) {
    if (colorCounts[color] >= 5) completedColors++;
  }

  const rowsBonus = completedRows * 2;
  const colsBonus = completedCols * 7;
  const colorsBonus = completedColors * 10;

  return {
    completedRows,
    completedCols,
    completedColors,
    rowsBonus,
    colsBonus,
    colorsBonus,
    totalBonus: rowsBonus + colsBonus + colorsBonus,
  };
}

/** Checks if all factories and the center pool are empty (end of drafting phase). */
export function isDraftingComplete(state: ZelligeGameState): boolean {
  if (state.centerPool.length > 0) return false;
  for (const f of state.factories) {
    if (f.tiles.length > 0) return false;
  }
  return true;
}

/** Lists all currently available draft sources and distinct colors present in each. */
export function getAvailableDraftSources(state: ZelligeGameState): Array<{
  source: "factory" | "center";
  factoryId: number | null;
  colors: ZelligeColor[];
}> {
  const out: Array<{
    source: "factory" | "center";
    factoryId: number | null;
    colors: ZelligeColor[];
  }> = [];

  for (const f of state.factories) {
    if (f.tiles.length === 0) continue;
    const distinct = ZELLIGE_COLORS.filter((c) => f.tiles.includes(c));
    if (distinct.length > 0) {
      out.push({ source: "factory", factoryId: f.id, colors: distinct });
    }
  }

  if (state.centerPool.length > 0) {
    const distinct = ZELLIGE_COLORS.filter((c) => state.centerPool.includes(c));
    if (distinct.length > 0) {
      out.push({ source: "center", factoryId: null, colors: distinct });
    }
  }

  return out;
}

/** Refills all factories from bag (reshuffling discardBox if bag runs dry). */
export function refillFactoriesFromBag(state: ZelligeGameState): void {
  const numFactories = getFactoryCount(state.turnOrder.length);
  const factories = Array.from({ length: numFactories }, (_, id) => ({
    id,
    tiles: [] as ZelligeColor[],
  }));

  for (const f of factories) {
    for (let slot = 0; slot < 4; slot++) {
      if (state.bag.length === 0) {
        if (state.discardBox.length === 0) break;
        const shuffled = shuffleWithRng(state.discardBox, state.rngState);
        state.bag = shuffled.result;
        state.rngState = shuffled.nextRngState;
        state.discardBox = [];
      }
      const popped = state.bag.pop();
      if (popped) f.tiles.push(popped);
    }
  }

  state.factories = factories;
  state.centerPool = [];
  state.centerHasFirstPlayerToken = true;
}
