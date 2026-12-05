import { describe, expect, it } from "vitest";
import { getGameDefinition } from "@/games";
import { DEFAULT_ZELLIGE_SETTINGS, Zellige3DEngine } from "@/games/zellige3d/engine";
import {
  computeFloorPenalty,
  computeWallBonuses,
  createEmptyWall,
  getFactoryCount,
  scoreWallPlacement,
} from "@/games/zellige3d/rules";
import {
  ZELLIGE_COLORS,
  ZelligeAction,
  ZelligeGameState,
  ZelligeSettings,
} from "@/games/zellige3d/types";
import { Player } from "@/lib/types";

function makeHuman(id: string, nickname: string, isHost = false): Player {
  return {
    id,
    roomId: "room_zellige_test",
    nickname,
    normalizedNickname: nickname.toLowerCase(),
    status: "ACTIVE",
    joinedAt: Date.now(),
    avatarSeed: id,
    isHost,
    deviceSessionId: `dev_${id}`,
    isOnline: true,
  };
}

/** Counts every colored tile across bag, discardBox, factories, center, patternLines, walls, and floorLines. */
function countTotalColoredTiles(state: ZelligeGameState): number {
  let total = state.bag.length + state.discardBox.length + state.centerPool.length;
  for (const f of state.factories) total += f.tiles.length;
  for (const pid of state.turnOrder) {
    const p = state.players[pid];
    for (const line of p.patternLines) total += line.count;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (p.wall[r][c] !== null) total += 1;
      }
    }
    for (const tok of p.floorLine) {
      if (tok !== "first_player") total += 1;
    }
  }
  return total;
}

describe("Zellige 3D Production Engine & Rules", () => {
  it("registers cleanly in the JMA3A game registry", () => {
    const def = getGameDefinition("zellige3d");
    expect(def).toBeDefined();
    expect(def?.id).toBe("zellige3d");
    expect(def?.minPlayers).toBe(1);
    expect(def?.maxPlayers).toBe(4);
  });

  it("allocates exact Azul factory counts (5 for 2P, 7 for 3P, 9 for 4P) and conserves all 100 tiles", () => {
    expect(getFactoryCount(2)).toBe(5);
    expect(getFactoryCount(3)).toBe(7);
    expect(getFactoryCount(4)).toBe(9);

    for (const targetPlayers of [2, 3, 4] as const) {
      const humans = [makeHuman("p1", "معلم 1", true)];
      const settings: ZelligeSettings = {
        ...DEFAULT_ZELLIGE_SETTINGS,
        targetPlayers,
        botFill: true,
      };
      const state = Zellige3DEngine.createInitialState(humans, settings);
      expect(state.turnOrder.length).toBe(targetPlayers);
      expect(state.factories.length).toBe(getFactoryCount(targetPlayers));
      expect(state.factories.every((f) => f.tiles.length === 4)).toBe(true);
      expect(state.centerHasFirstPlayerToken).toBe(true);
      expect(countTotalColoredTiles(state)).toBe(100);
    }
  });

  it("scores horizontal, vertical, and intersection chains exactly per official Azul rules", () => {
    const wall = createEmptyWall();

    // Isolated tile -> +1
    wall[2][2] = "cobalt";
    expect(scoreWallPlacement(wall, 2, 2)).toEqual({
      points: 1,
      horizontalChain: 1,
      verticalChain: 1,
    });

    // Horizontal neighbor -> +2
    wall[2][3] = "saffron";
    expect(scoreWallPlacement(wall, 2, 3)).toEqual({
      points: 2,
      horizontalChain: 2,
      verticalChain: 1,
    });

    // Vertical neighbors above and below -> +3
    wall[1][2] = "emerald";
    wall[3][2] = "terracotta";
    expect(scoreWallPlacement(wall, 3, 2)).toEqual({
      points: 3,
      horizontalChain: 1,
      verticalChain: 3,
    });

    // Intersection tile connecting horizontal chain of 2 and vertical chain of 2 -> 2 + 2 = 4!
    wall[1][3] = "obsidian";
    expect(scoreWallPlacement(wall, 1, 3)).toEqual({
      points: 4,
      horizontalChain: 2,
      verticalChain: 2,
    });
  });

  it("computes exact floor penalties and end-game bonuses (+2 row, +7 col, +10 full color)", () => {
    expect(computeFloorPenalty(0)).toBe(0);
    expect(computeFloorPenalty(1)).toBe(-1);
    expect(computeFloorPenalty(2)).toBe(-2);
    expect(computeFloorPenalty(3)).toBe(-4);
    expect(computeFloorPenalty(7)).toBe(-14);
    expect(computeFloorPenalty(9)).toBe(-14); // capped at 7 floor slots

    const wall = createEmptyWall();
    // Complete row 0 (5 tiles) + complete col 0 (5 tiles) + complete cobalt diagonal (5 tiles)
    for (let c = 0; c < 5; c++) wall[0][c] = ZELLIGE_COLORS[c];
    for (let r = 1; r < 5; r++) wall[r][0] = ZELLIGE_COLORS[r];
    for (let i = 1; i < 5; i++) wall[i][i] = "cobalt";

    const b = computeWallBonuses(wall);
    expect(b.completedRows).toBe(1);
    expect(b.completedCols).toBe(1);
    expect(b.completedColors).toBe(1);
    expect(b.rowsBonus).toBe(2);
    expect(b.colsBonus).toBe(7);
    expect(b.colorsBonus).toBe(10);
    expect(b.totalBonus).toBe(19);
  });

  it("enforces drafting, factory spill to center, first-player token, and illegal move rejection", () => {
    const humans = [makeHuman("p1", "أمين", true), makeHuman("p2", "سارة", false)];
    const settings: ZelligeSettings = {
      mode: "CLASSIC",
      botFill: false,
      targetPlayers: 2,
      botDifficulty: "GRANDMASTER",
    };
    let state = Zellige3DEngine.createInitialState(humans, settings);

    // Wrong player cannot act
    const wrongTurn = Zellige3DEngine.handleAction(
      {
        roomId: "r1",
        players: humans,
        state,
        settings,
        round: state.round,
        phase: state.phase,
        stateVersion: 1,
      },
      "p2",
      {
        type: "DRAFT_TILES",
        source: "factory",
        factoryId: 0,
        color: state.factories[0].tiles[0],
        targetRow: 0,
      }
    );
    expect(wrongTurn.success).toBe(false);

    // Valid factory draft by p1
    const chosenColor = state.factories[0].tiles[0];
    const matchingCount = state.factories[0].tiles.filter((c) => c === chosenColor).length;
    const expectedSpill = 4 - matchingCount;

    const draft1 = Zellige3DEngine.handleAction(
      {
        roomId: "r1",
        players: humans,
        state,
        settings,
        round: state.round,
        phase: state.phase,
        stateVersion: 1,
      },
      "p1",
      {
        type: "DRAFT_TILES",
        source: "factory",
        factoryId: 0,
        color: chosenColor,
        targetRow: 2, // capacity 3
      }
    );
    expect(draft1.success).toBe(true);
    state = draft1.newState;
    expect(state.factories[0].tiles.length).toBe(0);
    expect(state.centerPool.length).toBe(expectedSpill);
    expect(state.activePlayerId).toBe("p2");
    expect(countTotalColoredTiles(state)).toBe(100);

    // If centerPool has tiles, p2 drafting from center receives First-Player Token on floorLine
    if (state.centerPool.length > 0) {
      const centerColor = state.centerPool[0];
      const draft2 = Zellige3DEngine.handleAction(
        {
          roomId: "r1",
          players: humans,
          state,
          settings,
          round: state.round,
          phase: state.phase,
          stateVersion: 2,
        },
        "p2",
        {
          type: "DRAFT_TILES",
          source: "center",
          color: centerColor,
          targetRow: 1,
        }
      );
      expect(draft2.success).toBe(true);
      state = draft2.newState;
      expect(state.centerHasFirstPlayerToken).toBe(false);
      expect(state.nextRoundFirstPlayerId).toBe("p2");
      expect(state.players.p2.floorLine).toContain("first_player");
      expect(countTotalColoredTiles(state)).toBe(100);
    }
  });

  it("plays a full 4-player CLASSIC match to FINISHED conserving 100 tiles on every single step", () => {
    const humans = [makeHuman("p1", "معلم 1", true)];
    const settings: ZelligeSettings = {
      mode: "CLASSIC",
      botFill: true,
      targetPlayers: 4,
      botDifficulty: "GRANDMASTER",
    };
    let state = Zellige3DEngine.createInitialState(humans, settings);
    // Mark p1 as bot for headless full-match simulation
    state.players.p1.isBot = true;

    let steps = 0;
    while (state.phase !== "FINISHED" && steps < 400) {
      const res = Zellige3DEngine.handleAction(
        {
          roomId: "sim_classic",
          players: humans,
          state,
          settings,
          round: state.round,
          phase: state.phase,
          stateVersion: steps + 1,
        },
        "p1",
        { type: "BOT_STEP" }
      );
      expect(res.success).toBe(true);
      state = res.newState;
      expect(countTotalColoredTiles(state)).toBe(100);
      steps++;
    }

    expect(state.phase).toBe("FINISHED");
    expect(state.winnerId).toBeTruthy();
    const endCheck = Zellige3DEngine.checkFinished({
      roomId: "sim_classic",
      players: humans,
      state,
      settings,
      round: state.round,
      phase: state.phase,
      stateVersion: steps + 1,
    });
    expect(endCheck?.isFinished).toBe(true);
    expect(endCheck?.scoreboard?.length).toBe(4);

    // Rematch resets cleanly
    const rematch = Zellige3DEngine.handleAction(
      {
        roomId: "sim_classic",
        players: humans,
        state,
        settings,
        round: state.round,
        phase: state.phase,
        stateVersion: steps + 2,
      },
      "p1",
      { type: "REMATCH" } as ZelligeAction
    );
    expect(rematch.success).toBe(true);
    expect(rematch.newState.phase).toBe("DRAFTING");
    expect(rematch.newState.round).toBe(1);
    expect(countTotalColoredTiles(rematch.newState)).toBe(100);
  });

  it("plays a full 2-player MASTER (Free Mosaic) match to FINISHED obeying Latin-square column rules", () => {
    const humans = [makeHuman("p1", "معلم 1", true)];
    const settings: ZelligeSettings = {
      mode: "MASTER",
      botFill: true,
      targetPlayers: 2,
      botDifficulty: "SMART",
    };
    let state = Zellige3DEngine.createInitialState(humans, settings);
    state.players.p1.isBot = true;

    let sawWallPlacePhase = false;
    let steps = 0;
    while (state.phase !== "FINISHED" && steps < 400) {
      if (state.phase === "WALL_PLACE") sawWallPlacePhase = true;
      const res = Zellige3DEngine.handleAction(
        {
          roomId: "sim_master",
          players: humans,
          state,
          settings,
          round: state.round,
          phase: state.phase,
          stateVersion: steps + 1,
        },
        "p1",
        { type: "BOT_STEP" }
      );
      expect(res.success).toBe(true);
      state = res.newState;
      expect(countTotalColoredTiles(state)).toBe(100);
      steps++;
    }

    expect(state.phase).toBe("FINISHED");
    expect(sawWallPlacePhase).toBe(true);

    // Verify no duplicate color exists in ANY row OR ANY column on any player's wall!
    for (const pid of state.turnOrder) {
      const wall = state.players[pid].wall;
      for (let r = 0; r < 5; r++) {
        const seen = new Set<string>();
        for (let c = 0; c < 5; c++) {
          const v = wall[r][c];
          if (v) {
            expect(seen.has(v)).toBe(false);
            seen.add(v);
          }
        }
      }
      for (let c = 0; c < 5; c++) {
        const seen = new Set<string>();
        for (let r = 0; r < 5; r++) {
          const v = wall[r][c];
          if (v) {
            expect(seen.has(v)).toBe(false);
            seen.add(v);
          }
        }
      }
    }
  });
});
