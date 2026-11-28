import { describe, expect, it } from "vitest";
import { GameContext } from "@/games/registry";
import { Player } from "@/lib/types";
import {
  BOT_NAMES,
  decideBotAction,
  evaluateBotTradeResponse,
} from "@/games/qafila3d/ai";
import {
  areHexCoordsAdjacent,
  calculatePlayerVp,
  computeLongestRoadLength,
  generateQafilaBoard,
  getLegalBuildRoads,
  getLegalBuildVillages,
  getLegalSetupRoads,
  getLegalSetupVillages,
  getPlayerTradeRatios,
  getTotalResources,
} from "@/games/qafila3d/boardGen";
import {
  DEFAULT_QAFILA_SETTINGS,
  Qafila3DEngine,
} from "@/games/qafila3d/engine";
import {
  QafilaAction,
  QafilaGameState,
  QafilaPrivateViewData,
  QafilaPublicViewData,
  QafilaResource,
  QafilaSettings,
  RESOURCES,
} from "@/games/qafila3d/types";

function makePlayer(id: string, nickname: string, isHost = false): Player {
  return {
    id,
    roomId: "room-qafila",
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
  state: QafilaGameState,
  players: Player[],
  settings: QafilaSettings = state.settings
): GameContext<QafilaGameState, QafilaSettings> {
  return {
    roomId: "room-qafila",
    players,
    state,
    settings,
    round: Math.max(1, state.turnNumber),
    phase: state.phase,
    stateVersion: state.lastEvent.seq,
  };
}

function dispatch(
  state: QafilaGameState,
  players: Player[],
  actorId: string,
  action: QafilaAction
) {
  return Qafila3DEngine.handleAction(makeCtx(state, players), actorId, action);
}

function runCompleteSetup(
  initialState: QafilaGameState,
  players: Player[]
): QafilaGameState {
  let s = initialState;
  const n = s.turnOrder.length;
  for (let step = 0; step < 2 * n; step++) {
    expect(s.phase).toBe("SETUP_VILLAGE");
    const activeId = s.turnOrder[s.activePlayerIndex];
    const vAction = decideBotAction(s, activeId)!;
    expect(vAction.type).toBe("PLACE_SETUP_VILLAGE");
    const res1 = dispatch(s, players, activeId, vAction);
    expect(res1.success).toBe(true);
    s = res1.newState;

    expect(s.phase).toBe("SETUP_ROAD");
    const rAction = decideBotAction(s, activeId)!;
    expect(rAction.type).toBe("PLACE_SETUP_ROAD");
    const res2 = dispatch(s, players, activeId, rAction);
    expect(res2.success).toBe(true);
    s = res2.newState;
  }
  expect(s.phase).toBe("ROLL");
  expect(s.turnNumber).toBe(1);
  expect(s.activePlayerIndex).toBe(0);
  return s;
}

describe("Qafila 3D — Board Geometry & Graph Integrity", () => {
  it("generates exact 19 hexes, 54 vertices, 72 edges, and 6 disjoint coastal harbors", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const board = generateQafilaBoard(seed * 997);

      expect(board.hexes).toHaveLength(19);
      expect(board.vertices).toHaveLength(54);
      expect(board.edges).toHaveLength(72);
      expect(board.ports).toHaveLength(6);

      // Terrain counts: 4 wood, 4 wool, 4 wheat, 3 clay, 3 ore, 1 desert
      const counts: Record<string, number> = {};
      for (const h of board.hexes) {
        counts[h.terrain] = (counts[h.terrain] ?? 0) + 1;
        expect(h.vertexIds).toHaveLength(6);
        expect(h.edgeIds).toHaveLength(6);
      }
      expect(counts).toEqual({
        wood: 4,
        wool: 4,
        wheat: 4,
        clay: 3,
        ore: 3,
        desert: 1,
      });

      // Desert & bandit
      const desert = board.hexes[board.banditHexId];
      expect(desert.terrain).toBe("desert");
      expect(desert.numberToken).toBeNull();

      // Official number tokens
      const tokens = board.hexes
        .filter((h) => h.terrain !== "desert")
        .map((h) => h.numberToken)
        .sort((a, b) => (a ?? 0) - (b ?? 0));
      expect(tokens).toEqual([
        2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12,
      ]);

      // NO two red tokens (6 or 8) ever adjacent!
      const redHexes = board.hexes.filter(
        (h) => h.numberToken === 6 || h.numberToken === 8
      );
      expect(redHexes).toHaveLength(4);
      for (let i = 0; i < redHexes.length; i++) {
        for (let j = i + 1; j < redHexes.length; j++) {
          expect(areHexCoordsAdjacent(redHexes[i], redHexes[j])).toBe(false);
        }
      }

      // 6 Coastal harbors: 1× ANY_3_1 + 5× 2:1 specialized, all on coastal edges, disjoint vertices
      const portKinds = board.ports.map((p) => p.kind).sort();
      expect(portKinds).toEqual([
        "ANY_3_1",
        "clay",
        "ore",
        "wheat",
        "wood",
        "wool",
      ]);

      const portVertices = new Set<number>();
      for (const p of board.ports) {
        const edge = board.edges[p.edgeId];
        expect(edge.hexIds).toHaveLength(1);
        expect(p.ratio).toBe(p.kind === "ANY_3_1" ? 3 : 2);
        expect(Math.hypot(p.outX, p.outZ)).toBeCloseTo(1, 2);
        expect(portVertices.has(p.vertexIds[0])).toBe(false);
        expect(portVertices.has(p.vertexIds[1])).toBe(false);
        portVertices.add(p.vertexIds[0]);
        portVertices.add(p.vertexIds[1]);
        expect(board.vertices[p.vertexIds[0]].portId).toBe(p.id);
        expect(board.vertices[p.vertexIds[1]].portId).toBe(p.id);
      }
    }
  });

  it("produces deterministic boards for the same seed", () => {
    const a = generateQafilaBoard(424242);
    const b = generateQafilaBoard(424242);
    expect(a).toEqual(b);
  });
});

describe("Qafila 3D — Setup Snake Draft, Distance Rule & Harvest", () => {
  it("enforces snake turn order, distance rule, and 2nd-village starting harvest", () => {
    const humans = [makePlayer("p1", "أمين", true)];
    const settings: QafilaSettings = {
      ...DEFAULT_QAFILA_SETTINGS,
      seed: 1337,
    };
    let state = Qafila3DEngine.createInitialState(humans, settings);

    // Solo auto-fills with 3 Moroccan bots -> 4 total players
    expect(state.turnOrder).toHaveLength(4);
    expect(state.players[state.turnOrder[1]].name).toBe(BOT_NAMES[0]);
    expect(state.players[state.turnOrder[2]].name).toBe(BOT_NAMES[1]);
    expect(state.players[state.turnOrder[3]].name).toBe(BOT_NAMES[2]);

    const expectedOrder = [0, 1, 2, 3, 3, 2, 1, 0];
    for (let step = 0; step < 8; step++) {
      expect(state.activePlayerIndex).toBe(expectedOrder[step]);
      const pid = state.turnOrder[state.activePlayerIndex];

      // On step 1, verify distance rule rejects placing adjacent to step 0's village
      if (step === 1) {
        const occupied = state.vertices.find((v) => v.building !== null)!;
        const adjacentId = occupied.adjacentVertexIds[0];
        const illegal = dispatch(state, humans, pid, {
          type: "PLACE_SETUP_VILLAGE",
          vertexId: adjacentId,
        });
        expect(illegal.success).toBe(false);
      }

      const legalV = getLegalSetupVillages(state);
      const chosenV = legalV[0];
      const beforeRes = getTotalResources(state.players[pid].resources);
      const vRes = dispatch(state, humans, pid, {
        type: "PLACE_SETUP_VILLAGE",
        vertexId: chosenV,
      });
      expect(vRes.success).toBe(true);
      state = vRes.newState;

      // Verify 2nd village grants starting resources equal to adjacent non-desert hexes
      const nonDesertAdj = state.vertices[chosenV].hexIds.filter(
        (hid) => state.hexes[hid].terrain !== "desert"
      ).length;
      const afterRes = getTotalResources(state.players[pid].resources);
      if (step < 4) {
        expect(afterRes).toBe(beforeRes);
      } else {
        expect(afterRes - beforeRes).toBe(nonDesertAdj);
      }

      // Reject road not touching the just-placed village
      const legalR = getLegalSetupRoads(state, chosenV);
      const illegalEdge = state.edges.find((e) => !legalR.includes(e.id))!;
      const badRoad = dispatch(state, humans, pid, {
        type: "PLACE_SETUP_ROAD",
        edgeId: illegalEdge.id,
      });
      expect(badRoad.success).toBe(false);

      const rRes = dispatch(state, humans, pid, {
        type: "PLACE_SETUP_ROAD",
        edgeId: legalR[0],
      });
      expect(rRes.success).toBe(true);
      state = rRes.newState;
    }

    expect(state.phase).toBe("ROLL");
    expect(state.turnNumber).toBe(1);
    expect(state.activePlayerIndex).toBe(0);
  });
});

describe("Qafila 3D — Core Rules: Longest Road Split, Ports, Bandit, Dev Cards & Trading", () => {
  it("computes Longest Road DFS accurately and breaks road when opponent builds a village in the middle", () => {
    const humans = [
      makePlayer("p1", "أمين", true),
      makePlayer("p2", "سارة"),
    ];
    const settings: QafilaSettings = {
      ...DEFAULT_QAFILA_SETTINGS,
      botFill: false,
      seed: 777,
    };
    let state = Qafila3DEngine.createInitialState(humans, settings);
    state = runCompleteSetup(state, humans);

    // Move to MAIN for p1
    state.phase = "MAIN";
    state.activePlayerIndex = 0;

    // Clear existing roads/buildings to construct a clean 6-edge chain along a hex loop
    for (const v of state.vertices) v.building = null;
    for (const e of state.edges) e.ownerId = null;
    state.players.p1.roadsRemaining = 15;
    state.players.p1.villagesRemaining = 5;
    state.players.p2.villagesRemaining = 5;

    const centerHex = state.hexes.find((h) => h.q === 0 && h.r === 0)!;
    // Place p1 village at corner 0 and build 5 consecutive edges around centerHex
    const v0 = centerHex.vertexIds[0];
    state.vertices[v0].building = { ownerId: "p1", kind: "VILLAGE" };
    state.players.p1.resources = { clay: 10, wood: 10, wool: 5, wheat: 5, ore: 5 };

    for (let i = 0; i < 5; i++) {
      const eid = centerHex.edgeIds[i];
      const res = dispatch(state, humans, "p1", {
        type: "BUILD_ROAD",
        edgeId: eid,
      });
      expect(res.success).toBe(true);
      state = res.newState;
    }

    expect(computeLongestRoadLength(state, "p1")).toBe(5);
    expect(state.longestRoadHolderId).toBe("p1");
    expect(state.longestRoadLength).toBe(5);
    expect(calculatePlayerVp(state, "p1")).toBe(3); // 1 village + 2 Longest Road

    // Now p2 builds a village at corner 3 (middle of p1's 5-road chain: splits into 3 + 2!)
    const midVertexId = centerHex.vertexIds[3];
    // Connect a p2 road to midVertexId from outside
    const outsideEdge = state.vertices[midVertexId].edgeIds.find(
      (eid) => state.edges[eid].ownerId === null
    )!;
    state.edges[outsideEdge].ownerId = "p2";
    state.activePlayerIndex = 1;
    state.players.p2.resources = { clay: 2, wood: 2, wool: 2, wheat: 2, ore: 2 };

    const splitRes = dispatch(state, humans, "p2", {
      type: "BUILD_VILLAGE",
      vertexId: midVertexId,
    });
    expect(splitRes.success).toBe(true);
    state = splitRes.newState;

    // p1's 5-road chain is now broken into lengths 3 and 2 -> max = 3, loses Longest Road!
    expect(computeLongestRoadLength(state, "p1")).toBe(3);
    expect(state.longestRoadHolderId).toBeNull();
    expect(state.longestRoadLength).toBe(0);

    // Also verify p1 cannot extend a new road THROUGH p2's blocking village at midVertexId
    const p1LegalRoads = getLegalBuildRoads(state, "p1");
    for (const eid of state.vertices[midVertexId].edgeIds) {
      if (state.edges[eid].ownerId === null) {
        expect(p1LegalRoads).not.toContain(eid);
      }
    }
  });

  it("enforces harbor trade ratios (4:1 default, 3:1 general, 2:1 specialized) and Kasbah village-return", () => {
    const humans = [
      makePlayer("p1", "أمين", true),
      makePlayer("p2", "سارة"),
    ];
    let state = Qafila3DEngine.createInitialState(humans, {
      ...DEFAULT_QAFILA_SETTINGS,
      botFill: false,
      seed: 2025,
    });
    state = runCompleteSetup(state, humans);
    state.phase = "MAIN";
    state.activePlayerIndex = 0;

    // Clear buildings to test pure port ratios
    for (const v of state.vertices) v.building = null;
    expect(getPlayerTradeRatios(state, "p1")).toEqual({
      clay: 4,
      wood: 4,
      wool: 4,
      wheat: 4,
      ore: 4,
    });

    const generalPort = state.ports.find((p) => p.kind === "ANY_3_1")!;
    state.vertices[generalPort.vertexIds[0]].building = {
      ownerId: "p1",
      kind: "VILLAGE",
    };
    expect(getPlayerTradeRatios(state, "p1")).toEqual({
      clay: 3,
      wood: 3,
      wool: 3,
      wheat: 3,
      ore: 3,
    });

    const clayPort = state.ports.find((p) => p.kind === "clay")!;
    state.vertices[clayPort.vertexIds[0]].building = {
      ownerId: "p1",
      kind: "VILLAGE",
    };
    expect(getPlayerTradeRatios(state, "p1").clay).toBe(2);
    expect(getPlayerTradeRatios(state, "p1").wood).toBe(3);

    // Execute 2:1 clay -> ore port trade
    state.players.p1.resources = { clay: 2, wood: 0, wool: 0, wheat: 2, ore: 2 };
    const tradeRes = dispatch(state, humans, "p1", {
      type: "BANK_TRADE",
      give: "clay",
      want: "ore",
    });
    expect(tradeRes.success).toBe(true);
    state = tradeRes.newState;
    expect(state.players.p1.resources.clay).toBe(0);
    expect(state.players.p1.resources.ore).toBe(3);

    // Upgrade village to Kasbah -> villagesRemaining increases by +1, kasbahsRemaining decreases by 1
    const prevVillages = state.players.p1.villagesRemaining;
    const prevKasbahs = state.players.p1.kasbahsRemaining;
    const kasbahRes = dispatch(state, humans, "p1", {
      type: "BUILD_KASBAH",
      vertexId: clayPort.vertexIds[0],
    });
    expect(kasbahRes.success).toBe(true);
    state = kasbahRes.newState;
    expect(state.vertices[clayPort.vertexIds[0]].building?.kind).toBe("KASBAH");
    expect(state.players.p1.villagesRemaining).toBe(prevVillages + 1);
    expect(state.players.p1.kasbahsRemaining).toBe(prevKasbahs - 1);
  });

  it("handles 7-roll discard, bandit movement, steal, and pre-roll Knight returning to ROLL", () => {
    const humans = [
      makePlayer("p1", "أمين", true),
      makePlayer("p2", "سارة"),
    ];
    let state = Qafila3DEngine.createInitialState(humans, {
      ...DEFAULT_QAFILA_SETTINGS,
      botFill: false,
      seed: 888,
    });
    state = runCompleteSetup(state, humans);

    // Give p1 a playable Knight from an earlier turn, stay in ROLL phase
    state.phase = "ROLL";
    state.turnNumber = 3;
    state.activePlayerIndex = 0;
    state.players.p1.devCards = [
      { id: "k1", type: "KNIGHT", boughtTurn: 1 },
      { id: "k2", type: "KNIGHT", boughtTurn: 1 },
      { id: "k3", type: "KNIGHT", boughtTurn: 1 },
    ];
    state.players.p1.playedKnights = 2; // Next knight = 3rd -> Largest Army!

    // Give p2 resources so steal triggers when moving bandit to p2's hex
    state.players.p2.resources = { clay: 2, wood: 2, wool: 0, wheat: 0, ore: 0 };
    const p2Vertex = state.vertices.find((v) => v.building?.ownerId === "p2")!;
    const targetHexId = p2Vertex.hexIds.find(
      (hid) =>
        hid !== state.banditHexId &&
        !state.hexes[hid].vertexIds.some(
          (vid) => state.vertices[vid].building?.ownerId === "p1"
        )
    ) ?? p2Vertex.hexIds.find((hid) => hid !== state.banditHexId)!;

    const knightRes = dispatch(state, humans, "p1", {
      type: "PLAY_DEV_CARD",
      cardId: "k1",
    });
    expect(knightRes.success).toBe(true);
    state = knightRes.newState;
    expect(state.phase).toBe("MOVE_BANDIT");
    expect(state.largestArmyHolderId).toBe("p1");
    expect(state.largestArmyCount).toBe(3);

    // Cannot move bandit to same hex
    const sameHexRes = dispatch(state, humans, "p1", {
      type: "MOVE_BANDIT",
      hexId: state.banditHexId,
    });
    expect(sameHexRes.success).toBe(false);

    // Move bandit to p2's hex -> enters STEAL
    const moveRes = dispatch(state, humans, "p1", {
      type: "MOVE_BANDIT",
      hexId: targetHexId,
    });
    expect(moveRes.success).toBe(true);
    state = moveRes.newState;
    expect(state.phase).toBe("STEAL");
    expect(state.pendingStealTargets).toContain("p2");

    const p1CardsBefore = getTotalResources(state.players.p1.resources);
    const p2CardsBefore = getTotalResources(state.players.p2.resources);
    const stealRes = dispatch(state, humans, "p1", {
      type: "STEAL_FROM",
      targetPlayerId: "p2",
    });
    expect(stealRes.success).toBe(true);
    state = stealRes.newState;
    expect(getTotalResources(state.players.p1.resources)).toBe(p1CardsBefore + 1);
    expect(getTotalResources(state.players.p2.resources)).toBe(p2CardsBefore - 1);

    // CRITICAL: Since Knight was played BEFORE rolling, phase returns to ROLL!
    expect(state.phase).toBe("ROLL");

    // Now test DISCARD validation directly
    state.phase = "DISCARD";
    state.pendingDiscardPlayerIds = ["p2"];
    state.returnPhaseAfterBandit = "MAIN";
    state.players.p2.resources = { clay: 3, wood: 3, wool: 2, wheat: 1, ore: 0 }; // 9 cards -> must discard 4

    const wrongDiscard = dispatch(state, humans, "p2", {
      type: "SUBMIT_DISCARD",
      cards: { clay: 2 },
    });
    expect(wrongDiscard.success).toBe(false);

    const goodDiscard = dispatch(state, humans, "p2", {
      type: "SUBMIT_DISCARD",
      cards: { clay: 2, wood: 2 },
    });
    expect(goodDiscard.success).toBe(true);
    state = goodDiscard.newState;
    expect(getTotalResources(state.players.p2.resources)).toBe(5);
    expect(state.phase).toBe("MOVE_BANDIT");
  });

  it("handles Year of Plenty, Monopoly, Road Building, Secret VP privacy & Player/Bot trading", () => {
    const humans = [makePlayer("p1", "أمين", true)];
    let state = Qafila3DEngine.createInitialState(humans, {
      ...DEFAULT_QAFILA_SETTINGS,
      seed: 31415,
    });
    state = runCompleteSetup(state, humans);
    state.phase = "MAIN";
    state.turnNumber = 5;
    state.activePlayerIndex = 0;

    // Secret VP hidden in public view, visible in player view
    state.players.p1.devCards = [
      { id: "vp1", type: "VICTORY_POINT", boughtTurn: 2 },
      { id: "yop1", type: "YEAR_OF_PLENTY", boughtTurn: 2 },
      { id: "mono1", type: "MONOPOLY", boughtTurn: 2 },
      { id: "rb1", type: "ROAD_BUILDING", boughtTurn: 2 },
      { id: "fresh1", type: "KNIGHT", boughtTurn: 5 }, // bought this turn -> cannot play
    ];

    const pub = Qafila3DEngine.getPublicView(makeCtx(state, humans))
      .publicData as unknown as QafilaPublicViewData;
    const priv = Qafila3DEngine.getPlayerView(makeCtx(state, humans), "p1")
      .privateData as unknown as QafilaPrivateViewData;

    expect((pub.players.p1 as unknown as Record<string, unknown>).resources).toBeUndefined();
    expect((pub.players.p1 as unknown as Record<string, unknown>).devCards).toBeUndefined();
    expect(priv.secretVp).toBe(pub.players.p1.publicVp + 1);
    expect(priv.playableDevCardIds).not.toContain("fresh1");
    expect(priv.playableDevCardIds).not.toContain("vp1");

    // Cannot play card bought on same turn
    const sameTurnFail = dispatch(state, humans, "p1", {
      type: "PLAY_DEV_CARD",
      cardId: "fresh1",
    });
    expect(sameTurnFail.success).toBe(false);

    // Play Year of Plenty
    const beforeOre = state.players.p1.resources.ore;
    const beforeWheat = state.players.p1.resources.wheat;
    const yopRes = dispatch(state, humans, "p1", {
      type: "PLAY_DEV_CARD",
      cardId: "yop1",
      resources: ["ore", "wheat"],
    });
    expect(yopRes.success).toBe(true);
    state = yopRes.newState;
    expect(state.players.p1.resources.ore).toBe(beforeOre + 1);
    expect(state.players.p1.resources.wheat).toBe(beforeWheat + 1);

    // Cannot play a 2nd dev card on same turn
    const secondDevFail = dispatch(state, humans, "p1", {
      type: "PLAY_DEV_CARD",
      cardId: "mono1",
      resource: "wood",
    });
    expect(secondDevFail.success).toBe(false);

    // Next turn: test Monopoly
    state.playedDevCardThisTurn = false;
    state.players[state.turnOrder[1]].resources.wheat = 3;
    state.players[state.turnOrder[2]].resources.wheat = 2;
    const p1WheatBefore = state.players.p1.resources.wheat;
    const monoRes = dispatch(state, humans, "p1", {
      type: "PLAY_DEV_CARD",
      cardId: "mono1",
      resource: "wheat",
    });
    expect(monoRes.success).toBe(true);
    state = monoRes.newState;
    expect(state.players.p1.resources.wheat).toBe(p1WheatBefore + 5);
    expect(state.players[state.turnOrder[1]].resources.wheat).toBe(0);
    expect(state.players[state.turnOrder[2]].resources.wheat).toBe(0);

    // Test Road Building free roads
    state.playedDevCardThisTurn = false;
    const rbRes = dispatch(state, humans, "p1", {
      type: "PLAY_DEV_CARD",
      cardId: "rb1",
    });
    expect(rbRes.success).toBe(true);
    state = rbRes.newState;
    expect(state.phase).toBe("ROAD_BUILDING_FREE");
    expect(state.freeRoadsRemaining).toBe(2);

    const legalR1 = getLegalBuildRoads(state, "p1")[0];
    state = dispatch(state, humans, "p1", {
      type: "BUILD_ROAD",
      edgeId: legalR1,
    }).newState;
    expect(state.phase).toBe("ROAD_BUILDING_FREE");
    expect(state.freeRoadsRemaining).toBe(1);

    const legalR2 = getLegalBuildRoads(state, "p1")[0];
    state = dispatch(state, humans, "p1", {
      type: "BUILD_ROAD",
      edgeId: legalR2,
    }).newState;
    expect(state.phase).toBe("MAIN");
    expect(state.freeRoadsRemaining).toBe(0);

    // Test Trade Offer -> Bot accepts generous offer via BOT_STEP!
    const botId = state.turnOrder[1];
    state.players.p1.resources = { clay: 0, wood: 0, wool: 0, wheat: 3, ore: 3 };
    state.players[botId].resources = { clay: 4, wood: 0, wool: 0, wheat: 1, ore: 2 };

    const offerRes = dispatch(state, humans, "p1", {
      type: "OFFER_TRADE",
      give: { ore: 1, wheat: 1 },
      want: { clay: 1 },
      toPlayerId: botId,
    });
    expect(offerRes.success).toBe(true);
    state = offerRes.newState;
    expect(state.activeTradeOffer).not.toBeNull();
    expect(
      evaluateBotTradeResponse(state, botId, state.activeTradeOffer!)
    ).toBe(true);

    // BOT_STEP resolves the bot's trade acceptance!
    const stepRes = dispatch(state, humans, "p1", { type: "BOT_STEP" });
    expect(stepRes.success).toBe(true);
    state = stepRes.newState;
    expect(state.activeTradeOffer).toBeNull();
    expect(state.players.p1.resources.clay).toBe(1);
    expect(state.players[botId].resources.ore).toBe(3);

    // Idempotent BOT_STEP when human is active and no bots need to act
    const noop = dispatch(state, humans, "p1", { type: "BOT_STEP" });
    expect(noop.success).toBe(true);
    expect(noop.newState.lastEvent.seq).toBe(state.lastEvent.seq);

    // REMATCH resets cleanly
    const rematchRes = dispatch(state, humans, "p1", { type: "REMATCH" });
    expect(rematchRes.success).toBe(true);
    expect(rematchRes.newState.phase).toBe("SETUP_VILLAGE");
    expect(rematchRes.newState.winnerId).toBeNull();
  });
});

describe("Qafila 3D — Full 4-Bot End-to-End Simulations (Zero Deadlocks!)", () => {
  const testCases: Array<{ seed: number; targetVp: 8 | 10 }> = [
    { seed: 101, targetVp: 10 },
    { seed: 2026, targetVp: 10 },
    { seed: 9001, targetVp: 8 },
  ];

  for (const { seed, targetVp } of testCases) {
    it(`completes a full 4-bot match from setup to FINISHED (seed=${seed}, targetVp=${targetVp})`, () => {
      const settings: QafilaSettings = {
        ...DEFAULT_QAFILA_SETTINGS,
        targetVp,
        botFill: true,
        botDifficulty: "smart",
        seed,
      };
      // 0 humans -> engine creates 4 autonomous Moroccan AI lords
      let state = Qafila3DEngine.createInitialState([], settings);
      expect(state.turnOrder).toHaveLength(4);
      for (const pid of state.turnOrder) {
        expect(state.players[pid].isBot).toBe(true);
      }

      const MAX_STEPS = 4500;
      let steps = 0;

      while (state.phase !== "FINISHED" && steps < MAX_STEPS) {
        const prevSeq = state.lastEvent.seq;
        const res = dispatch(state, [], state.turnOrder[0], {
          type: "BOT_STEP",
        });
        expect(res.success).toBe(true);
        state = res.newState;
        // Every BOT_STEP in an all-bot game MUST advance the game state (zero stalls!)
        expect(state.lastEvent.seq).toBeGreaterThan(prevSeq);
        steps += 1;
      }

      expect(state.phase).toBe("FINISHED");
      expect(state.winnerId).not.toBeNull();

      const winnerVp = calculatePlayerVp(state, state.winnerId!, true);
      expect(winnerVp).toBeGreaterThanOrEqual(targetVp);

      // Verify checkFinished contract
      const endResult = Qafila3DEngine.checkFinished(makeCtx(state, []));
      expect(endResult).not.toBeNull();
      expect(endResult!.isFinished).toBe(true);
      expect(endResult!.winner?.players).toEqual([state.winnerId]);
      expect(endResult!.scoreboard).toHaveLength(4);
      expect(endResult!.scoreboard![0].score).toBe(winnerVp);

      // Verify piece counts never went negative
      for (const pid of state.turnOrder) {
        const p = state.players[pid];
        expect(p.roadsRemaining).toBeGreaterThanOrEqual(0);
        expect(p.villagesRemaining).toBeGreaterThanOrEqual(0);
        expect(p.kasbahsRemaining).toBeGreaterThanOrEqual(0);
        for (const r of RESOURCES) {
          expect(p.resources[r]).toBeGreaterThanOrEqual(0);
        }
      }
    });
  }
});
