import { describe, expect, it } from "vitest";
import { GameContext } from "@/games/registry";
import { Player } from "@/lib/types";
import {
  DEFAULT_QASR_SETTINGS,
  Qasr3DEngine,
} from "@/games/qasr3d/engine";
import {
  findShortestPath,
  getLegalPawnMoves,
  isStepBlocked,
  makeWallId,
  validateWallPlacement,
} from "@/games/qasr3d/rules";
import { decideQasrBotAction } from "@/games/qasr3d/ai";
import {
  QasrAction,
  QasrGameState,
  QasrPrivateViewData,
  QasrPublicViewData,
  QasrSettings,
} from "@/games/qasr3d/types";

function makePlayer(id: string, nickname: string, isHost = false): Player {
  return {
    id,
    roomId: "room-qasr",
    nickname,
    normalizedNickname: nickname.toLowerCase(),
    status: "ACTIVE",
    joinedAt: 1000,
    avatarSeed: id,
    isHost,
    deviceSessionId: `dev-${id}`,
    isOnline: true,
  };
}

function makeCtx(
  state: QasrGameState,
  players: Player[],
  settings: QasrSettings = state.settings
): GameContext<QasrGameState, QasrSettings> {
  return {
    roomId: "room-qasr",
    players,
    state,
    settings,
    round: Math.max(1, state.turnNumber),
    phase: state.phase,
    stateVersion: state.lastEvent.seq,
  };
}

function dispatch(
  state: QasrGameState,
  players: Player[],
  actorId: string,
  action: QasrAction
) {
  return Qasr3DEngine.handleAction(makeCtx(state, players), actorId, action);
}

describe("Qasr 3D — Setup & 2P / 4P Configuration", () => {
  it("initializes 2P solo mode with 1 human + 1 bot and 10 walls each on opposite edges", () => {
    const p1 = makePlayer("p1", "يوسف", true);
    const settings: QasrSettings = {
      ...DEFAULT_QASR_SETTINGS,
      targetPlayers: 2,
      botFill: true,
      seed: 101,
    };
    const state = Qasr3DEngine.createInitialState([p1], settings);

    expect(state.turnOrder).toHaveLength(2);
    expect(state.phase).toBe("PLAYING");
    expect(state.walls).toHaveLength(0);

    const s1 = state.players["p1"];
    const s2 = state.players[state.turnOrder[1]];
    expect(s1.isBot).toBe(false);
    expect(s2.isBot).toBe(true);
    expect(s1.pos).toEqual({ row: 8, col: 4 });
    expect(s1.goalEdge).toBe("TOP");
    expect(s1.wallsRemaining).toBe(10);

    expect(s2.pos).toEqual({ row: 0, col: 4 });
    expect(s2.goalEdge).toBe("BOTTOM");
    expect(s2.wallsRemaining).toBe(10);
  });

  it("initializes 4P mode with 5 walls each on all 4 cardinal edges", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سلمى");
    const settings: QasrSettings = {
      targetPlayers: 4,
      botFill: true,
      botDifficulty: "GRANDMASTER",
      seed: 202,
    };
    const state = Qasr3DEngine.createInitialState([p1, p2], settings);

    expect(state.turnOrder).toHaveLength(4);
    const goalEdges = state.turnOrder.map((id) => state.players[id].goalEdge);
    expect(goalEdges).toEqual(["TOP", "RIGHT", "BOTTOM", "LEFT"]);

    for (const id of state.turnOrder) {
      expect(state.players[id].wallsRemaining).toBe(5);
    }

    expect(state.players[state.turnOrder[0]].pos).toEqual({ row: 8, col: 4 });
    expect(state.players[state.turnOrder[1]].pos).toEqual({ row: 4, col: 0 });
    expect(state.players[state.turnOrder[2]].pos).toEqual({ row: 0, col: 4 });
    expect(state.players[state.turnOrder[3]].pos).toEqual({ row: 4, col: 8 });
  });
});

describe("Qasr 3D — Exact Quoridor Pawn Movement & Jumps", () => {
  it("allows straight face-to-face pawn jump over an adjacent opponent", () => {
    const p1 = makePlayer("p1", "P1", true);
    const p2 = makePlayer("p2", "P2");
    const state = Qasr3DEngine.createInitialState([p1, p2], {
      targetPlayers: 2,
      botFill: false,
      botDifficulty: "SMART",
      seed: 303,
    });

    // Place pawns face-to-face at (4,4) and (3,4)
    state.players["p1"].pos = { row: 4, col: 4 };
    state.players["p2"].pos = { row: 3, col: 4 };

    const moves = getLegalPawnMoves(state, "p1");
    const jump = moves.find((m) => m.row === 2 && m.col === 4);
    expect(jump).toBeDefined();
    expect(jump?.isJump).toBe(true);
    // Cannot land directly on opponent square
    expect(moves.find((m) => m.row === 3 && m.col === 4)).toBeUndefined();
    // Side/diagonal squares should NOT be available when straight jump is open
    expect(moves.find((m) => m.row === 3 && m.col === 3)).toBeUndefined();
    expect(moves.find((m) => m.row === 3 && m.col === 5)).toBeUndefined();

    const res = dispatch(state, [p1, p2], "p1", {
      type: "MOVE_PAWN",
      row: 2,
      col: 4,
    });
    expect(res.success).toBe(true);
    expect(res.newState.players["p1"].pos).toEqual({ row: 2, col: 4 });
    expect(res.newState.lastEvent.kind).toBe("JUMP_PAWN");
  });

  it("allows diagonal jumps when a wall blocks directly behind the opponent", () => {
    const p1 = makePlayer("p1", "P1", true);
    const p2 = makePlayer("p2", "P2");
    const state = Qasr3DEngine.createInitialState([p1, p2], {
      targetPlayers: 2,
      botFill: false,
      botDifficulty: "SMART",
      seed: 404,
    });

    state.players["p1"].pos = { row: 4, col: 4 };
    state.players["p2"].pos = { row: 3, col: 4 };
    // Horizontal wall behind p2 between row 2 and row 3 covering col 4
    state.walls.push({
      id: makeWallId("H", 2, 4),
      row: 2,
      col: 4,
      orientation: "H",
      ownerId: "p2",
      placedTurn: 1,
    });

    const moves = getLegalPawnMoves(state, "p1");
    expect(moves.find((m) => m.row === 2 && m.col === 4)).toBeUndefined();
    const diagLeft = moves.find((m) => m.row === 3 && m.col === 3);
    const diagRight = moves.find((m) => m.row === 3 && m.col === 5);
    expect(diagLeft?.isJump).toBe(true);
    expect(diagRight?.isJump).toBe(true);
  });

  it("allows diagonal jump when opponent is at the board edge and respects side blocking wall", () => {
    const p1 = makePlayer("p1", "P1", true);
    const p2 = makePlayer("p2", "P2");
    const state = Qasr3DEngine.createInitialState([p1, p2], {
      targetPlayers: 2,
      botFill: false,
      botDifficulty: "SMART",
      seed: 405,
    });

    state.players["p1"].pos = { row: 1, col: 4 };
    state.players["p2"].pos = { row: 0, col: 4 };
    // Block diagonal right (0,4) -> (0,5) with a vertical wall at (0,4)
    state.walls.push({
      id: makeWallId("V", 0, 4),
      row: 0,
      col: 4,
      orientation: "V",
      ownerId: "p2",
      placedTurn: 1,
    });

    const moves = getLegalPawnMoves(state, "p1");
    expect(moves.find((m) => m.row === 0 && m.col === 3)?.isJump).toBe(true);
    expect(moves.find((m) => m.row === 0 && m.col === 5)).toBeUndefined();
  });

  it("allows diagonal deflection in 4P when a 3rd pawn stands directly behind the opponent", () => {
    const players = [
      makePlayer("p1", "P1", true),
      makePlayer("p2", "P2"),
      makePlayer("p3", "P3"),
      makePlayer("p4", "P4"),
    ];
    const state = Qasr3DEngine.createInitialState(players, {
      targetPlayers: 4,
      botFill: false,
      botDifficulty: "SMART",
      seed: 406,
    });

    state.players["p1"].pos = { row: 5, col: 4 };
    state.players["p2"].pos = { row: 4, col: 4 };
    state.players["p3"].pos = { row: 3, col: 4 };

    const moves = getLegalPawnMoves(state, "p1");
    // Straight jump to (3,4) is occupied by p3 -> must deflect diagonally to (4,3) and (4,5)
    expect(moves.find((m) => m.row === 3 && m.col === 4)).toBeUndefined();
    expect(moves.find((m) => m.row === 4 && m.col === 3)?.isJump).toBe(true);
    expect(moves.find((m) => m.row === 4 && m.col === 5)?.isJump).toBe(true);
  });
});

describe("Qasr 3D — Wall Overlap, Crossing & BFS Anti-Trap Rules", () => {
  it("rejects duplicate, overlapping parallel, and crossing X walls", () => {
    const p1 = makePlayer("p1", "P1", true);
    const p2 = makePlayer("p2", "P2");
    const state = Qasr3DEngine.createInitialState([p1, p2], {
      targetPlayers: 2,
      botFill: false,
      botDifficulty: "SMART",
      seed: 505,
    });

    // Place a valid horizontal wall at (3, 3)
    const r1 = dispatch(state, [p1, p2], "p1", {
      type: "PLACE_WALL",
      row: 3,
      col: 3,
      orientation: "H",
    });
    expect(r1.success).toBe(true);
    const s = r1.newState;
    expect(isStepBlocked(s.walls, 3, 3, 4, 3)).toBe(true);
    expect(isStepBlocked(s.walls, 3, 4, 4, 4)).toBe(true);
    expect(isStepBlocked(s.walls, 3, 5, 4, 5)).toBe(false);

    // Exact duplicate rejected
    expect(validateWallPlacement(s, "p2", 3, 3, "H").reason).toBe("OVERLAP");
    // Parallel partial overlap left (3, 2) and right (3, 4) rejected
    expect(validateWallPlacement(s, "p2", 3, 2, "H").reason).toBe("OVERLAP");
    expect(validateWallPlacement(s, "p2", 3, 4, "H").reason).toBe("OVERLAP");
    // Crossing vertical wall at exact same intersection (3, 3) rejected
    expect(validateWallPlacement(s, "p2", 3, 3, "V").reason).toBe("CROSSING");
    // Adjacent non-overlapping horizontal wall at (3, 5) is valid!
    expect(validateWallPlacement(s, "p2", 3, 5, "H").valid).toBe(true);
    // Vertical wall touching end at (3, 4) is valid!
    expect(validateWallPlacement(s, "p2", 3, 4, "V").valid).toBe(true);
  });

  it("STRICTLY rejects any wall that seals off a player's last BFS path to their goal edge", () => {
    const p1 = makePlayer("p1", "P1", true);
    const p2 = makePlayer("p2", "P2");
    const state = Qasr3DEngine.createInitialState([p1, p2], {
      targetPlayers: 2,
      botFill: false,
      botDifficulty: "SMART",
      seed: 606,
    });

    // Build a horizontal wall barrier across almost the entire board on row 4:
    // H(4,0), H(4,2), H(4,4), H(4,6) -> leaves ONLY column 8 open between row 4 and 5!
    state.walls.push(
      { id: makeWallId("H", 4, 0), row: 4, col: 0, orientation: "H", ownerId: "p1", placedTurn: 1 },
      { id: makeWallId("H", 4, 2), row: 4, col: 2, orientation: "H", ownerId: "p2", placedTurn: 2 },
      { id: makeWallId("H", 4, 4), row: 4, col: 4, orientation: "H", ownerId: "p1", placedTurn: 3 },
      { id: makeWallId("H", 4, 6), row: 4, col: 6, orientation: "H", ownerId: "p2", placedTurn: 4 }
    );

    // Confirm both players still have a valid path going around col 8
    expect(findShortestPath(state.walls, state.players["p1"].pos, "TOP")).not.toBeNull();
    expect(findShortestPath(state.walls, state.players["p2"].pos, "BOTTOM")).not.toBeNull();

    // Place V(4,7) — geometrically valid (does not cross H(4,6)), blocks (4,7)<->(4,8) & (5,7)<->(5,8)
    const vCheck = validateWallPlacement(state, "p1", 4, 7, "V");
    expect(vCheck.valid).toBe(true);
    state.walls.push({
      id: makeWallId("V", 4, 7),
      row: 4,
      col: 7,
      orientation: "V",
      ownerId: "p1",
      placedTurn: 5,
    });

    // Now H(3,7) is geometrically valid (no overlap/crossing with V(4,7) or H(4,6)),
    // but it blocks (3,8)<->(4,8), completely sealing row 5..8 from row 0..3!
    const trapCheck = validateWallPlacement(state, "p2", 3, 7, "H");
    expect(trapCheck.valid).toBe(false);
    expect(trapCheck.reason).toBe("BLOCK_PATH");

    // Engine must also reject the illegal trap move!
    state.activePlayerIndex = 1;
    const res = dispatch(state, [p1, p2], "p2", {
      type: "PLACE_WALL",
      row: 3,
      col: 7,
      orientation: "H",
    });
    expect(res.success).toBe(false);
    expect(res.newState.walls).toHaveLength(5);
  });

  it("prevents boxing a single pawn inside a corner pocket trap", () => {
    const p1 = makePlayer("p1", "P1", true);
    const p2 = makePlayer("p2", "P2");
    const state = Qasr3DEngine.createInitialState([p1, p2], {
      targetPlayers: 2,
      botFill: false,
      botDifficulty: "SMART",
      seed: 607,
    });

    // Put p2 in corner (0,0), block East of (0,0) and (1,0) with V(0,0)
    state.players["p2"].pos = { row: 0, col: 0 };
    state.walls.push({
      id: makeWallId("V", 0, 0),
      row: 0,
      col: 0,
      orientation: "V",
      ownerId: "p1",
      placedTurn: 1,
    });

    // H(1,0) does not cross or overlap V(0,0), but seals South of (1,0),
    // trapping p2 inside {(0,0), (1,0)} with zero escape!
    const check = validateWallPlacement(state, "p1", 1, 0, "H");
    expect(check.valid).toBe(false);
    expect(check.reason).toBe("BLOCK_PATH");
  });
});

describe("Qasr 3D — Full 2P & 4P Bot Matches, Views & Rematch", () => {
  it("runs a full 2P Grandmaster bot-vs-bot match cleanly to VICTORY and supports REMATCH", () => {
    const p1 = makePlayer("p1", "سلطان", true);
    const settings: QasrSettings = {
      targetPlayers: 2,
      botFill: true,
      botDifficulty: "GRANDMASTER",
      seed: 777,
    };
    let state = Qasr3DEngine.createInitialState([p1], settings);
    // Convert seat 0 to bot so BOT_STEP drives the full match
    state.players["p1"].isBot = true;

    let steps = 0;
    const maxSteps = 220;
    while (state.phase === "PLAYING" && steps < maxSteps) {
      const res = dispatch(state, [p1], "p1", { type: "BOT_STEP" });
      expect(res.success).toBe(true);
      state = res.newState;
      steps += 1;

      // Invariant: EVERY player ALWAYS has a valid shortest path at every single turn!
      for (const pid of state.turnOrder) {
        const sp = findShortestPath(
          state.walls,
          state.players[pid].pos,
          state.players[pid].goalEdge
        );
        expect(sp).not.toBeNull();
      }
    }

    expect(state.phase).toBe("FINISHED");
    expect(state.winnerId).toBeTruthy();
    expect(steps).toBeLessThan(maxSteps);

    const endRes = Qasr3DEngine.checkFinished(makeCtx(state, [p1]));
    expect(endRes?.isFinished).toBe(true);
    expect(endRes?.winner?.players).toEqual([state.winnerId]);
    expect(endRes?.scoreboard).toHaveLength(2);

    // Rematch resets board cleanly
    const rematch = dispatch(state, [p1], "p1", { type: "REMATCH" });
    expect(rematch.success).toBe(true);
    expect(rematch.newState.phase).toBe("PLAYING");
    expect(rematch.newState.winnerId).toBeNull();
    expect(rematch.newState.walls).toHaveLength(0);
    expect(rematch.newState.turnNumber).toBe(1);
    expect(rematch.newState.players["p1"].wallsRemaining).toBe(10);
  });

  it("runs a full 4P SMART bot-vs-bot match cleanly to VICTORY with zero deadlocks", () => {
    const p1 = makePlayer("p1", "قائد", true);
    const settings: QasrSettings = {
      targetPlayers: 4,
      botFill: true,
      botDifficulty: "SMART",
      seed: 888,
    };
    let state = Qasr3DEngine.createInitialState([p1], settings);
    state.players["p1"].isBot = true;

    let steps = 0;
    const maxSteps = 320;
    while (state.phase === "PLAYING" && steps < maxSteps) {
      const activeId = state.turnOrder[state.activePlayerIndex];
      const action = decideQasrBotAction(state, activeId);
      expect(action).not.toBeNull();
      const res = dispatch(state, [p1], activeId, action!);
      expect(res.success).toBe(true);
      state = res.newState;
      steps += 1;
    }

    expect(state.phase).toBe("FINISHED");
    expect(state.winnerId).toBeTruthy();
    expect(steps).toBeLessThan(maxSteps);

    const pubView = Qasr3DEngine.getPublicView(makeCtx(state, [p1]));
    const pubData = pubView.publicData as unknown as QasrPublicViewData;
    expect(pubData.winnerId).toBe(state.winnerId);
    expect(pubData.turnOrder).toHaveLength(4);
  });

  it("exposes accurate shortest paths, danger zone flag, and private legal moves", () => {
    const p1 = makePlayer("p1", "نور", true);
    const p2 = makePlayer("p2", "كريم");
    const state = Qasr3DEngine.createInitialState([p1, p2], {
      targetPlayers: 2,
      botFill: false,
      botDifficulty: "SMART",
      seed: 909,
    });

    // Move p1 to 2 steps away from TOP goal (row 2, col 4)
    state.players["p1"].pos = { row: 2, col: 4 };

    const pubView = Qasr3DEngine.getPublicView(makeCtx(state, [p1, p2]));
    const pub = pubView.publicData as unknown as QasrPublicViewData;
    expect(pub.inDangerZone).toBe(true);
    expect(pub.dangerPlayerIds).toContain("p1");
    expect(pub.players["p1"].distanceToGoal).toBe(2);
    expect(pub.shortestPaths["p1"]).toHaveLength(3); // 2 steps = 3 cells

    const priv1 = Qasr3DEngine.getPlayerView(makeCtx(state, [p1, p2]), "p1");
    const priv1Data = priv1.privateData as unknown as QasrPrivateViewData;
    expect(priv1Data.legalMoves.length).toBe(4);
    expect(priv1Data.canPlaceWall).toBe(true);
    expect(priv1.allowedActions).toContain("MOVE_PAWN");
    expect(priv1.allowedActions).toContain("PLACE_WALL");

    // Non-active player gets empty legalMoves
    const priv2 = Qasr3DEngine.getPlayerView(makeCtx(state, [p1, p2]), "p2");
    const priv2Data = priv2.privateData as unknown as QasrPrivateViewData;
    expect(priv2Data.legalMoves).toHaveLength(0);
    expect(priv2.allowedActions).toHaveLength(0);
  });
});
