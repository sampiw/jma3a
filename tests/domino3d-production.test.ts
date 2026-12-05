import { describe, expect, it } from "vitest";
import { GameContext } from "@/games/registry";
import { Player } from "@/lib/types";
import { decideDominoBotAction } from "@/games/domino3d/ai";
import {
  DEFAULT_DOMINO_SETTINGS,
  Domino3DEngine,
} from "@/games/domino3d/engine";
import {
  createDoubleSixSet,
  findFirstRoundStarterIndex,
  getChainEnds,
  getHandPipSum,
  getLegalSidesForTile,
  orientTileForChain,
  resolveBlockedRound,
} from "@/games/domino3d/rules";
import {
  DominoGameState,
  DominoPrivateViewData,
  DominoPublicViewData,
  DominoSettings,
  DominoTile,
} from "@/games/domino3d/types";

function makePlayer(id: string, nickname: string, isHost = false): Player {
  return {
    id,
    roomId: "room_domino_test",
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

function makeCtx(
  players: Player[],
  state: DominoGameState,
  settings: DominoSettings
): GameContext<DominoGameState, DominoSettings> {
  return {
    roomId: "room_domino_test",
    players,
    state,
    settings,
    round: Math.max(1, state.roundNumber),
    phase: state.phase,
    stateVersion: 1,
  };
}

function assert28TileConservation(state: DominoGameState) {
  const allTiles: DominoTile[] = [
    ...state.boneyard,
    ...state.chain.map((p) => p.tile),
  ];
  for (const pid of state.turnOrder) {
    allTiles.push(...state.players[pid].hand);
  }
  expect(allTiles.length).toBe(28);
  const uniqueIds = new Set(allTiles.map((t) => t.id));
  expect(uniqueIds.size).toBe(28);

  // Verify every adjacent pair in the chain matches face-to-face!
  for (let i = 0; i < state.chain.length - 1; i++) {
    expect(state.chain[i].rightVal).toBe(state.chain[i + 1].leftVal);
  }
}

describe("Domino 3D — Authentic Moroccan Café Dominoes Engine", () => {
  it("generates exact 28-tile Double-Six set and deals accurately for 2P, 3P, and 4P", () => {
    const set = createDoubleSixSet();
    expect(set.length).toBe(28);
    expect(new Set(set.map((t) => t.id)).size).toBe(28);
    expect(set.some((t) => t.a === 0 && t.b === 0)).toBe(true);
    expect(set.some((t) => t.a === 6 && t.b === 6)).toBe(true);

    const p1 = makePlayer("p1", "أمين", true);

    // 2P: 7 each + 14 in boneyard
    const st2 = Domino3DEngine.createInitialState([p1], {
      ...DEFAULT_DOMINO_SETTINGS,
      targetPlayers: 2,
      seed: 101,
    });
    expect(st2.turnOrder.length).toBe(2);
    expect(st2.boneyard.length).toBe(14);
    for (const pid of st2.turnOrder) {
      expect(st2.players[pid].hand.length).toBe(7);
    }
    assert28TileConservation(st2);

    // 3P: 7 each + 7 in boneyard
    const st3 = Domino3DEngine.createInitialState([p1], {
      ...DEFAULT_DOMINO_SETTINGS,
      targetPlayers: 3,
      seed: 202,
    });
    expect(st3.turnOrder.length).toBe(3);
    expect(st3.boneyard.length).toBe(7);
    for (const pid of st3.turnOrder) {
      expect(st3.players[pid].hand.length).toBe(7);
    }
    assert28TileConservation(st3);

    // 4P: 7 each + 0 in boneyard (all 28 dealt!)
    const st4 = Domino3DEngine.createInitialState([p1], {
      ...DEFAULT_DOMINO_SETTINGS,
      targetPlayers: 4,
      seed: 303,
    });
    expect(st4.turnOrder.length).toBe(4);
    expect(st4.boneyard.length).toBe(0);
    for (const pid of st4.turnOrder) {
      expect(st4.players[pid].hand.length).toBe(7);
    }
    assert28TileConservation(st4);

    // First-round starter holds highest double (in 4P, [6|6] is always dealt!)
    const starterCheck = findFirstRoundStarterIndex(st4.turnOrder, st4.players);
    expect(starterCheck.wasDouble).toBe(true);
    expect(starterCheck.highestTile?.id).toBe("d_6_6");
    expect(st4.activePlayerIndex).toBe(starterCheck.starterIndex);
  });

  it("matches chain ends and auto-orients pips cleanly on both left and right ends", () => {
    const p1 = makePlayer("p1", "سارة", true);
    const p2 = makePlayer("p2", "يوسف", false);
    const settings: DominoSettings = {
      ...DEFAULT_DOMINO_SETTINGS,
      targetPlayers: 2,
      botFill: false,
      seed: 42,
    };
    const state = Domino3DEngine.createInitialState([p1, p2], settings);

    // Force deterministic hands to test exact orientation on left & right ends
    state.activePlayerIndex = 0;
    state.turnOrder = ["p1", "p2"];
    state.players.p1.hand = [
      { id: "d_3_5", a: 3, b: 5 },
      { id: "d_1_3", a: 1, b: 3 },
      { id: "d_2_4", a: 2, b: 4 },
    ];
    state.players.p2.hand = [
      { id: "d_5_6", a: 5, b: 6 },
      { id: "d_1_6", a: 1, b: 6 },
    ];
    state.chain = [];

    // 1. p1 opens with [3|5] -> leftEnd=3, rightEnd=5
    let res = Domino3DEngine.handleAction(makeCtx([p1, p2], state, settings), "p1", {
      type: "PLAY_TILE",
      tileId: "d_3_5",
    });
    expect(res.success).toBe(true);
    expect(getChainEnds(res.newState.chain)).toEqual({ leftEnd: 3, rightEnd: 5 });

    // 2. p2 plays [5|6] on right -> rightVal=6, leftEnd=3, rightEnd=6
    res = Domino3DEngine.handleAction(
      makeCtx([p1, p2], res.newState, settings),
      "p2",
      { type: "PLAY_TILE", tileId: "d_5_6", side: "right" }
    );
    expect(res.success).toBe(true);
    expect(getChainEnds(res.newState.chain)).toEqual({ leftEnd: 3, rightEnd: 6 });

    // 3. p1 plays [1|3] on left -> MUST orient as leftVal=1, rightVal=3 touching leftEnd=3!
    res = Domino3DEngine.handleAction(
      makeCtx([p1, p2], res.newState, settings),
      "p1",
      { type: "PLAY_TILE", tileId: "d_1_3", side: "left" }
    );
    expect(res.success).toBe(true);
    expect(res.newState.chain[0].leftVal).toBe(1);
    expect(res.newState.chain[0].rightVal).toBe(3);
    expect(getChainEnds(res.newState.chain)).toEqual({ leftEnd: 1, rightEnd: 6 });

    // 4. Verify [1|6] fits BOTH left and right ends!
    const bothTile: DominoTile = { id: "d_1_6", a: 1, b: 6 };
    expect(getLegalSidesForTile(bothTile, res.newState.chain)).toEqual([
      "left",
      "right",
    ]);
    const orientedLeft = orientTileForChain(bothTile, res.newState.chain, "left");
    expect(orientedLeft).toMatchObject({ leftVal: 6, rightVal: 1, resolvedSide: "left" });
    const orientedRight = orientTileForChain(bothTile, res.newState.chain, "right");
    expect(orientedRight).toMatchObject({ leftVal: 6, rightVal: 1, resolvedSide: "right" });

    // 5. Reject illegal tile play ([2|4] doesn't match 1 or 6)
    res.newState.activePlayerIndex = 0;
    const illegal = Domino3DEngine.handleAction(
      makeCtx([p1, p2], res.newState, settings),
      "p1",
      { type: "PLAY_TILE", tileId: "d_2_4" }
    );
    expect(illegal.success).toBe(false);
  });

  it("handles boneyard draw (السوق), forbidden premature pass, and blocked round (مسدودة) scoring + tie replay", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "كريم", false);
    const settings: DominoSettings = {
      ...DEFAULT_DOMINO_SETTINGS,
      targetPlayers: 2,
      targetScore: 50,
      botFill: false,
      seed: 77,
    };
    const state = Domino3DEngine.createInitialState([p1, p2], settings);

    // Craft a blocked board where chain ends are [0] and [0], p1 holds [2|3] (5 pips), p2 holds [4|5] (9 pips),
    // and boneyard has 1 unplayable tile [1|2] (3 pips -> p1 total becomes 8 pips, still < p2's 9 pips!).
    state.turnOrder = ["p1", "p2"];
    state.activePlayerIndex = 0;
    state.consecutivePasses = 0;
    state.chain = [
      {
        id: "d_0_0",
        tile: { id: "d_0_0", a: 0, b: 0 },
        leftVal: 0,
        rightVal: 0,
        isDouble: true,
        playedBy: "p1",
        seq: 1,
        side: "center",
      },
    ];
    state.players.p1.hand = [{ id: "d_2_3", a: 2, b: 3 }];
    state.players.p2.hand = [{ id: "d_4_5", a: 4, b: 5 }];
    state.boneyard = [{ id: "d_1_2", a: 1, b: 2 }];

    // Passing while boneyard still has tiles MUST fail!
    const badPass = Domino3DEngine.handleAction(
      makeCtx([p1, p2], state, settings),
      "p1",
      { type: "PASS_TURN" }
    );
    expect(badPass.success).toBe(false);

    // Drawing from boneyard succeeds and keeps turn on p1
    const drawRes = Domino3DEngine.handleAction(
      makeCtx([p1, p2], state, settings),
      "p1",
      { type: "DRAW_TILE" }
    );
    expect(drawRes.success).toBe(true);
    expect(drawRes.newState.boneyard.length).toBe(0);
    expect(drawRes.newState.players.p1.hand.length).toBe(2);
    expect(drawRes.newState.activePlayerIndex).toBe(0);

    // Now boneyard is empty -> p1 passes
    const pass1 = Domino3DEngine.handleAction(
      makeCtx([p1, p2], drawRes.newState, settings),
      "p1",
      { type: "PASS_TURN" }
    );
    expect(pass1.success).toBe(true);
    expect(pass1.newState.consecutivePasses).toBe(1);
    expect(pass1.newState.activePlayerIndex).toBe(1);

    // p2 passes -> BOTH passed -> BLOCKED ROUND ("مسدودة!")
    // p1 has 2+3+1+2 = 8 pips; p2 has 4+5 = 9 pips -> p1 wins p2's 9 pips!
    const pass2 = Domino3DEngine.handleAction(
      makeCtx([p1, p2], pass1.newState, settings),
      "p2",
      { type: "PASS_TURN" }
    );
    expect(pass2.success).toBe(true);
    expect(pass2.newState.players.p1.score).toBe(9);
    expect(pass2.newState.players.p2.score).toBe(0);
    expect(pass2.newState.lastRoundSummary?.endReason).toBe("BLOCKED");
    expect(pass2.newState.lastRoundSummary?.winnerId).toBe("p1");
    expect(pass2.newState.roundNumber).toBe(2);
    assert28TileConservation(pass2.newState);

    // Verify blocked TIE rule (equal lowest pips -> 0 pts, replay!)
    const tieState = Domino3DEngine.createInitialState([p1, p2], settings);
    tieState.players.p1.hand = [{ id: "d_2_4", a: 2, b: 4 }]; // 6 pips
    tieState.players.p2.hand = [{ id: "d_1_5", a: 1, b: 5 }]; // 6 pips
    const tieOutcome = resolveBlockedRound(tieState.turnOrder, tieState.players);
    expect(tieOutcome.isTie).toBe(true);
    expect(tieOutcome.winnerId).toBeNull();
    expect(tieOutcome.pointsAwarded).toBe(0);
  });

  it("awards DOMINO win points equal to opponents' remaining pips and transitions to FINISHED at targetScore", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "ندى", false);
    const settings: DominoSettings = {
      ...DEFAULT_DOMINO_SETTINGS,
      targetPlayers: 2,
      targetScore: 50,
      botFill: false,
      seed: 99,
    };
    const state = Domino3DEngine.createInitialState([p1, p2], settings);
    state.turnOrder = ["p1", "p2"];
    state.activePlayerIndex = 0;
    state.players.p1.score = 40;
    state.players.p1.hand = [{ id: "d_4_6", a: 4, b: 6 }];
    state.players.p2.hand = [
      { id: "d_5_6", a: 5, b: 6 }, // 11
      { id: "d_3_3", a: 3, b: 3 }, // 6 -> total 17 pips!
    ];
    state.chain = [
      {
        id: "d_2_4",
        tile: { id: "d_2_4", a: 2, b: 4 },
        leftVal: 2,
        rightVal: 4,
        isDouble: false,
        playedBy: "p2",
        seq: 1,
        side: "center",
      },
    ];

    expect(getHandPipSum(state.players.p2.hand)).toBe(17);

    const res = Domino3DEngine.handleAction(
      makeCtx([p1, p2], state, settings),
      "p1",
      { type: "PLAY_TILE", tileId: "d_4_6", side: "right" }
    );
    expect(res.success).toBe(true);
    expect(res.newState.players.p1.score).toBe(57);
    expect(res.newState.phase).toBe("FINISHED");
    expect(res.newState.winnerId).toBe("p1");

    const endResult = Domino3DEngine.checkFinished(
      makeCtx([p1, p2], res.newState, settings)
    );
    expect(endResult?.isFinished).toBe(true);
    expect(endResult?.winner?.players).toEqual(["p1"]);
  });

  it("completes full 2P and 4P bot-vs-bot matches to FINISHED with 28-tile conservation and supports REMATCH", () => {
    for (const targetPlayers of [2, 4] as const) {
      const host = makePlayer("host_1", "أمين", true);
      const settings: DominoSettings = {
        targetPlayers,
        targetScore: 50,
        botFill: true,
        botDifficulty: targetPlayers === 4 ? "GRANDMASTER" : "SMART",
        seed: targetPlayers === 4 ? 8844 : 2211,
      };

      let state = Domino3DEngine.createInitialState([host], settings);
      // Let all seats play via bot AI to simulate a complete autonomous match!
      for (const pid of state.turnOrder) {
        state.players[pid].isBot = true;
      }

      let steps = 0;
      const MAX_STEPS = 1200;
      while (state.phase !== "FINISHED" && steps < MAX_STEPS) {
        steps += 1;
        const activeId = state.turnOrder[state.activePlayerIndex];
        const aiAction = decideDominoBotAction(state, activeId);
        expect(aiAction).not.toBeNull();

        const res = Domino3DEngine.handleAction(
          makeCtx([host], state, settings),
          host.id,
          { type: "BOT_STEP" }
        );
        expect(res.success).toBe(true);
        state = res.newState;
        assert28TileConservation(state);
      }

      expect(state.phase).toBe("FINISHED");
      expect(state.winnerId).not.toBeNull();
      expect(state.players[state.winnerId!].score).toBeGreaterThanOrEqual(50);

      // Verify Public & Private views serialize cleanly
      const pubView = Domino3DEngine.getPublicView(
        makeCtx([host], state, settings)
      );
      const pubData = pubView.publicData as unknown as DominoPublicViewData;
      expect(pubData.phase).toBe("FINISHED");
      expect(pubData.winnerId).toBe(state.winnerId);

      const privView = Domino3DEngine.getPlayerView(
        makeCtx([host], state, settings),
        host.id
      );
      const privData = privView.privateData as unknown as DominoPrivateViewData;
      expect(privData.myPlayerId).toBe(host.id);
      expect(privView.allowedActions).toContain("REMATCH");

      // Verify REMATCH resets scores cleanly and preserves 28-tile conservation
      const rematch = Domino3DEngine.handleAction(
        makeCtx([host], state, settings),
        host.id,
        { type: "REMATCH" }
      );
      expect(rematch.success).toBe(true);
      expect(rematch.newState.phase).toBe("PLAYING");
      expect(rematch.newState.roundNumber).toBe(1);
      expect(rematch.newState.winnerId).toBeNull();
      for (const pid of rematch.newState.turnOrder) {
        expect(rematch.newState.players[pid].score).toBe(0);
      }
      assert28TileConservation(rematch.newState);
    }
  });
});
