import { describe, expect, it } from "vitest";
import { GameContext } from "@/games/registry";
import { Player } from "@/lib/types";
import { DEFAULT_RAMI_SETTINGS, Rami3DEngine } from "@/games/rami3d/engine";
import {
  calculateHandDeadwood,
  createRamiDeck,
  findBestMeldsInHand,
  validateLayoff,
  validateMeld,
  validateRun,
  validateSet,
} from "@/games/rami3d/rules";
import {
  RamiCard,
  RamiGameState,
  RamiRank,
  RamiSettings,
  RamiSuit,
  RamiTableMeld,
} from "@/games/rami3d/types";

function makePlayer(id: string, nickname: string, isHost = false): Player {
  return {
    id,
    roomId: "room-rami-test",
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

function makeCard(
  suit: RamiSuit | "joker",
  rank: RamiRank | 0,
  deckIndex: 0 | 1 = 0,
  customId?: string
): RamiCard {
  if (suit === "joker") {
    return {
      id: customId ?? `joker-${deckIndex}`,
      deckIndex,
      suit: "joker",
      rank: 0,
      isJoker: true,
    };
  }
  return {
    id: customId ?? `d${deckIndex}-${suit}-${rank}`,
    deckIndex,
    suit,
    rank,
    isJoker: false,
  };
}

function makeCtx(
  state: RamiGameState,
  players: Player[],
  settings: RamiSettings = state.settings
): GameContext<RamiGameState, RamiSettings> {
  return {
    roomId: "room-rami-test",
    players,
    state,
    settings,
    round: state.roundNumber,
    phase: state.phase,
    stateVersion: 1,
  };
}

function countAllCardsInState(state: RamiGameState): number {
  let total = state.stock.length + state.discardPile.length;
  for (const pid of state.turnOrder) {
    total += state.players[pid].hand.length;
  }
  for (const meld of state.tableMelds) {
    total += meld.slots.length;
  }
  return total;
}

function assertUnique108Conservation(state: RamiGameState) {
  expect(countAllCardsInState(state)).toBe(108);
  const seen = new Set<string>();
  const add = (c: RamiCard) => {
    expect(seen.has(c.id)).toBe(false);
    seen.add(c.id);
  };
  state.stock.forEach(add);
  state.discardPile.forEach(add);
  state.turnOrder.forEach((pid) => state.players[pid].hand.forEach(add));
  state.tableMelds.forEach((m) => m.slots.forEach((s) => add(s.card)));
  expect(seen.size).toBe(108);
}

describe("Moroccan Rami 71 3D (rami3d) — Authentic Rules & Production Engine", () => {
  it("creates an exact 108-card double deck + 4 Jokers and deals 14 cards per player with full conservation", () => {
    const deck = createRamiDeck();
    expect(deck).toHaveLength(108);
    expect(deck.filter((c) => c.isJoker)).toHaveLength(4);
    expect(new Set(deck.map((c) => c.id)).size).toBe(108);

    const host = makePlayer("p1", "أمين", true);
    const settings: RamiSettings = {
      ...DEFAULT_RAMI_SETTINGS,
      targetPlayers: 4,
      botFill: true,
    };
    const state = Rami3DEngine.createInitialState([host], settings);

    expect(state.turnOrder).toHaveLength(4);
    for (const pid of state.turnOrder) {
      expect(state.players[pid].hand).toHaveLength(14);
    }
    expect(state.discardPile).toHaveLength(1);
    expect(state.stock).toHaveLength(108 - 14 * 4 - 1); // 51 cards
    assertUnique108Conservation(state);
  });

  it("validates Sets (Breland / Carré) accurately including Jokers, Ace=11, and rejecting duplicate suits or <2 real cards", () => {
    // Valid 3-card Set of Kings = 30 pts
    const setK = validateSet([
      makeCard("spades", 13),
      makeCard("hearts", 13),
      makeCard("diamonds", 13),
    ]);
    expect(setK).not.toBeNull();
    expect(setK?.type).toBe("SET");
    expect(setK?.points).toBe(30);

    // Valid 4-card Set of Aces with 1 Joker = 44 pts (A=11, Joker takes 11!)
    const setA = validateSet([
      makeCard("spades", 1),
      makeCard("hearts", 1),
      makeCard("clubs", 1),
      makeCard("joker", 0, 0, "joker-0"),
    ]);
    expect(setA).not.toBeNull();
    expect(setA?.points).toBe(44);

    // Valid 4-card Set with 2 real cards + 2 Jokers = 28 pts (7×4)
    const set7TwoJokers = validateSet([
      makeCard("spades", 7),
      makeCard("hearts", 7),
      makeCard("joker", 0, 0, "joker-0"),
      makeCard("joker", 0, 1, "joker-1"),
    ]);
    expect(set7TwoJokers).not.toBeNull();
    expect(set7TwoJokers?.points).toBe(28);

    // Invalid: duplicate suit (two 9♥ from double deck)
    expect(
      validateSet([
        makeCard("hearts", 9, 0),
        makeCard("hearts", 9, 1),
        makeCard("spades", 9, 0),
      ])
    ).toBeNull();

    // Invalid: only 1 real card + 2 Jokers
    expect(
      validateSet([
        makeCard("spades", 10),
        makeCard("joker", 0, 0, "joker-0"),
        makeCard("joker", 0, 1, "joker-1"),
      ])
    ).toBeNull();
  });

  it("validates Runs (Suite) accurately with Ace-Low (1 pt), Ace-High (11 pts), Joker point substitution, no wrap K-A-2, and no adjacent Jokers", () => {
    // Low Run A-2-3 = 1 + 2 + 3 = 6 pts
    const lowRun = validateRun([
      makeCard("hearts", 1),
      makeCard("hearts", 2),
      makeCard("hearts", 3),
    ]);
    expect(lowRun).not.toBeNull();
    expect(lowRun?.points).toBe(6);
    expect(lowRun?.isAceHigh).toBe(false);

    // High Run Q-K-A = 10 + 10 + 11 = 31 pts
    const highRun = validateRun([
      makeCard("spades", 12),
      makeCard("spades", 13),
      makeCard("spades", 1),
    ]);
    expect(highRun).not.toBeNull();
    expect(highRun?.points).toBe(31);
    expect(highRun?.isAceHigh).toBe(true);

    // Gap Run with Joker: 9♦, Joker(10♦), J♦ = 9 + 10 + 10 = 29 pts
    const gapRun = validateRun([
      makeCard("diamonds", 9),
      makeCard("diamonds", 11),
      makeCard("joker", 0, 0, "joker-0"),
    ]);
    expect(gapRun).not.toBeNull();
    expect(gapRun?.points).toBe(29);
    const jokerSlot = gapRun?.slots.find((s) => s.card.isJoker);
    expect(jokerSlot?.effectiveRank).toBe(10);
    expect(jokerSlot?.pointValue).toBe(10);

    // End extension maximizes points: Q♣, K♣, Joker -> places Joker at Ace-high (11 pts) => 31 pts!
    const endRun = validateRun([
      makeCard("clubs", 12),
      makeCard("clubs", 13),
      makeCard("joker", 0, 0, "joker-0"),
    ]);
    expect(endRun).not.toBeNull();
    expect(endRun?.points).toBe(31);

    // Invalid wrap K-A-2
    expect(
      validateRun([
        makeCard("hearts", 13),
        makeCard("hearts", 1),
        makeCard("hearts", 2),
      ])
    ).toBeNull();

    // Invalid adjacent Jokers: 5♠, Joker, Joker, 8♠
    expect(
      validateRun([
        makeCard("spades", 5),
        makeCard("joker", 0, 0, "joker-0"),
        makeCard("joker", 0, 1, "joker-1"),
        makeCard("spades", 8),
      ])
    ).toBeNull();
  });

  it("Smart Meld Assistant (findBestMeldsInHand) detects optimal disjoint melds reaching >= 71 pts", () => {
    const hand: RamiCard[] = [
      // Run Q-K-A spades = 31 pts
      makeCard("spades", 12),
      makeCard("spades", 13),
      makeCard("spades", 1),
      // Set of 3 Jacks = 30 pts
      makeCard("hearts", 11),
      makeCard("diamonds", 11),
      makeCard("clubs", 11),
      // Run 4-5-6 hearts = 15 pts
      makeCard("hearts", 4),
      makeCard("hearts", 5),
      makeCard("hearts", 6),
      // Extra junk
      makeCard("clubs", 2),
      makeCard("diamonds", 8),
    ];

    const analysis = findBestMeldsInHand(hand);
    expect(analysis.totalPoints).toBe(76); // 31 + 30 + 15
    expect(analysis.melds).toHaveLength(3);
    expect(analysis.cardIdsUsed).toHaveLength(9);
    expect(analysis.leftoverCount).toBe(2);
  });

  it("enforces 71-point opening threshold (rejects < 71, accepts >= 71) and supports escalating threshold house rule", () => {
    const p1 = makePlayer("p1", "يوسف", true);
    const p2 = makePlayer("p2", "كريم", false);
    const settings: RamiSettings = {
      openingThreshold: 71,
      escalatingThreshold: true,
      targetPlayers: 2,
      targetRounds: 1,
      botFill: false,
      botDifficulty: "SMART",
    };

    const state = Rami3DEngine.createInitialState([p1, p2], settings);
    // Force active player to p1 on PLAY step with controlled hand
    state.activePlayerIndex = 0;
    state.turnStep = "PLAY";

    const m1 = [makeCard("spades", 10), makeCard("hearts", 10), makeCard("diamonds", 10)]; // 30
    const m2 = [makeCard("clubs", 12), makeCard("clubs", 13), makeCard("clubs", 1)]; // 31
    const m3 = [makeCard("hearts", 4), makeCard("hearts", 5), makeCard("hearts", 6)]; // 15
    const extra = [makeCard("diamonds", 2), makeCard("spades", 3)];
    state.players.p1.hand = [...m1, ...m2, ...m3, ...extra];

    // Try opening with only 61 points (30 + 31) -> MUST BE REJECTED!
    const failRes = Rami3DEngine.handleAction(makeCtx(state, [p1, p2]), "p1", {
      type: "OPEN_MELDS",
      melds: [m1.map((c) => c.id), m2.map((c) => c.id)],
    });
    expect(failRes.success).toBe(false);
    expect(state.players.p1.hasOpened).toBe(false);

    // Open with 76 points (30 + 31 + 15) -> ACCEPTED!
    const okRes = Rami3DEngine.handleAction(makeCtx(state, [p1, p2]), "p1", {
      type: "OPEN_MELDS",
      melds: [m1.map((c) => c.id), m2.map((c) => c.id), m3.map((c) => c.id)],
    });
    expect(okRes.success).toBe(true);
    expect(okRes.newState.players.p1.hasOpened).toBe(true);
    expect(okRes.newState.players.p1.openingScore).toBe(76);
    // Escalating threshold enabled -> next player must beat 76 (>= 77)!
    expect(okRes.newState.currentThreshold).toBe(77);

    // Discard to pass turn to p2
    const afterDiscard = Rami3DEngine.handleAction(
      makeCtx(okRes.newState, [p1, p2]),
      "p1",
      { type: "DISCARD_CARD", cardId: extra[0].id }
    );
    expect(afterDiscard.success).toBe(true);

    // Give p2 a 76-point opening (should fail because escalated threshold is 77!)
    const s2 = afterDiscard.newState;
    s2.turnStep = "PLAY";
    const p2m1 = [makeCard("spades", 11, 1), makeCard("hearts", 11, 1), makeCard("diamonds", 11, 1)]; // 30
    const p2m2 = [makeCard("hearts", 12, 1), makeCard("hearts", 13, 1), makeCard("hearts", 1, 1)]; // 31
    const p2m3 = [makeCard("diamonds", 4, 1), makeCard("diamonds", 5, 1), makeCard("diamonds", 6, 1)]; // 15
    const p2extra = makeCard("clubs", 3, 1);
    s2.players.p2.hand = [...p2m1, ...p2m2, ...p2m3, p2extra];

    const p2Fail = Rami3DEngine.handleAction(makeCtx(s2, [p1, p2]), "p2", {
      type: "OPEN_MELDS",
      melds: [p2m1.map((c) => c.id), p2m2.map((c) => c.id), p2m3.map((c) => c.id)],
    });
    expect(p2Fail.success).toBe(false);
  });

  it("supports Talaj (LAY_OFF) on Run & Set AND authentic Joker Swap returning the Joker to hand", () => {
    const p1 = makePlayer("p1", "سلمى", true);
    const p2 = makePlayer("p2", "عمر", false);
    const state = Rami3DEngine.createInitialState([p1, p2], {
      ...DEFAULT_RAMI_SETTINGS,
      targetPlayers: 2,
      botFill: false,
    });

    state.activePlayerIndex = 0;
    state.turnStep = "PLAY";
    state.players.p1.hasOpened = true;

    const runWithJoker = validateMeld([
      makeCard("hearts", 9),
      makeCard("joker", 0, 0, "joker-0"),
      makeCard("hearts", 11),
    ])!;
    const tableMeld: RamiTableMeld = {
      id: "meld-1",
      ownerId: "p2",
      type: "RUN",
      slots: runWithJoker.slots,
      points: runWithJoker.points,
      createdTurn: 1,
      isAceHigh: runWithJoker.isAceHigh,
    };
    state.tableMelds = [tableMeld];

    const tenHearts = makeCard("hearts", 10, 1);
    const queenHearts = makeCard("hearts", 12, 1);
    const spareCard = makeCard("clubs", 5, 1);
    state.players.p1.hand = [tenHearts, queenHearts, spareCard];

    // 1. Joker Swap: play 10♥ onto [9♥, Joker(10♥), J♥] -> retrieves joker-0 into p1's hand!
    const swapRes = Rami3DEngine.handleAction(makeCtx(state, [p1, p2]), "p1", {
      type: "LAY_OFF",
      cardId: tenHearts.id,
      meldId: "meld-1",
    });
    expect(swapRes.success).toBe(true);
    expect(swapRes.newState.players.p1.hand.some((c) => c.id === "joker-0")).toBe(true);
    expect(swapRes.newState.tableMelds[0].slots.every((s) => !s.card.isJoker)).toBe(true);

    // 2. Normal Talaj layoff: extend [9♥, 10♥, J♥] with Q♥!
    const extendRes = Rami3DEngine.handleAction(
      makeCtx(swapRes.newState, [p1, p2]),
      "p1",
      {
        type: "LAY_OFF",
        cardId: queenHearts.id,
        meldId: "meld-1",
      }
    );
    expect(extendRes.success).toBe(true);
    expect(extendRes.newState.tableMelds[0].slots).toHaveLength(4);
    expect(extendRes.newState.tableMelds[0].slots[3].card.id).toBe(queenHearts.id);

    // Direct validateLayoff check on a 3-card Set -> 4-card Carré
    const setMeld = validateMeld([
      makeCard("spades", 8),
      makeCard("hearts", 8),
      makeCard("diamonds", 8),
    ])!;
    const setCheck = validateLayoff(makeCard("clubs", 8), {
      id: "meld-2",
      ownerId: "p1",
      type: "SET",
      slots: setMeld.slots,
      points: setMeld.points,
      createdTurn: 1,
    });
    expect(setCheck.valid).toBe(true);
    expect(setCheck.isJokerSwap).toBe(false);
    expect(setCheck.updatedSlots).toHaveLength(4);
  });

  it("awards RAMI SEC (×2 penalty) when a player empties their entire hand in one turn without having opened earlier", () => {
    const p1 = makePlayer("p1", "المعلم", true);
    const p2 = makePlayer("p2", "الخصم", false);
    const state = Rami3DEngine.createInitialState([p1, p2], {
      ...DEFAULT_RAMI_SETTINGS,
      targetPlayers: 2,
      targetRounds: 1,
      botFill: false,
    });

    state.activePlayerIndex = 0;
    state.turnStep = "PLAY";
    state.players.p1.hasOpened = false;

    const m1 = [makeCard("spades", 12), makeCard("spades", 13), makeCard("spades", 1)]; // 31
    const m2 = [makeCard("hearts", 11), makeCard("diamonds", 11), makeCard("clubs", 11)]; // 30
    const m3 = [makeCard("diamonds", 5), makeCard("diamonds", 6), makeCard("diamonds", 7)]; // 18
    const finalDiscard = makeCard("clubs", 2);
    state.players.p1.hand = [...m1, ...m2, ...m3, finalDiscard];

    // Opponent holds King (10) + Ace (11) + Joker (25) = 46 raw deadwood -> ×2 = 92!
    state.players.p2.hand = [
      makeCard("hearts", 13, 1),
      makeCard("hearts", 1, 1),
      makeCard("joker", 0, 1, "joker-2"),
    ];
    expect(calculateHandDeadwood(state.players.p2.hand)).toBe(46);

    // Open all 3 melds (79 pts), leaving 1 card
    const openRes = Rami3DEngine.handleAction(makeCtx(state, [p1, p2]), "p1", {
      type: "OPEN_MELDS",
      melds: [m1.map((c) => c.id), m2.map((c) => c.id), m3.map((c) => c.id)],
    });
    expect(openRes.success).toBe(true);
    expect(openRes.newState.phase).toBe("PLAYING");

    // Discard last card on the SAME turn -> RAMI SEC!
    const winRes = Rami3DEngine.handleAction(
      makeCtx(openRes.newState, [p1, p2]),
      "p1",
      { type: "DISCARD_CARD", cardId: finalDiscard.id }
    );
    expect(winRes.success).toBe(true);
    expect(winRes.newState.phase).toBe("FINISHED");
    expect(winRes.newState.lastRoundSummary?.isRamiSec).toBe(true);
    expect(winRes.newState.winnerId).toBe("p1");
    expect(winRes.newState.players.p1.totalPenalty).toBe(0);
    expect(winRes.newState.players.p2.totalPenalty).toBe(92); // 46 × 2!
  });

  it("auto-reshuffles discard pile into stock when stock runs empty while preserving 108-card conservation", () => {
    const host = makePlayer("p1", "أمين", true);
    const state = Rami3DEngine.createInitialState([host], {
      ...DEFAULT_RAMI_SETTINGS,
      targetPlayers: 2,
      botFill: true,
    });

    state.activePlayerIndex = 0;
    state.turnStep = "DRAW";
    // Move all stock cards into discardPile so stock is empty
    state.discardPile.push(...state.stock);
    state.stock = [];
    assertUnique108Conservation(state);

    const drawRes = Rami3DEngine.handleAction(makeCtx(state, [host]), "p1", {
      type: "DRAW_STOCK",
    });
    expect(drawRes.success).toBe(true);
    expect(drawRes.newState.discardPile).toHaveLength(1);
    expect(drawRes.newState.stock.length).toBeGreaterThan(0);
    expect(drawRes.newState.players.p1.hand).toHaveLength(15);
    assertUnique108Conservation(drawRes.newState);
  });

  it("runs complete 2P and 4P bot-vs-bot matches cleanly to FINISHED (including 3-round café match & REMATCH)", () => {
    // 1. Complete 2P Quick 51-pt 1-Round Match (all bots)
    const runBotMatch = (settings: RamiSettings) => {
      const dummy = makePlayer("p1", "أمين", true);
      let state = Rami3DEngine.createInitialState([dummy], settings);
      // Convert p1 to bot for full automated simulation
      state.players.p1.isBot = true;

      let steps = 0;
      const MAX_STEPS = 2500;
      while (state.phase !== "FINISHED" && steps < MAX_STEPS) {
        steps++;
        if (state.phase === "ROUND_END") {
          const nextR = Rami3DEngine.handleAction(
            makeCtx(state, [dummy], settings),
            "p1",
            { type: "NEXT_ROUND" }
          );
          expect(nextR.success).toBe(true);
          state = nextR.newState;
          assertUnique108Conservation(state);
          continue;
        }
        const res = Rami3DEngine.handleAction(
          makeCtx(state, [dummy], settings),
          "p1",
          { type: "BOT_STEP" }
        );
        expect(res.success).toBe(true);
        state = res.newState;
        assertUnique108Conservation(state);
      }

      expect(state.phase).toBe("FINISHED");
      expect(state.winnerId).toBeTruthy();

      const endCheck = Rami3DEngine.checkFinished(makeCtx(state, [dummy], settings));
      expect(endCheck?.isFinished).toBe(true);
      expect(endCheck?.scoreboard).toHaveLength(settings.targetPlayers);

      // Test REMATCH
      const rematchRes = Rami3DEngine.handleAction(
        makeCtx(state, [dummy], settings),
        "p1",
        { type: "REMATCH" }
      );
      expect(rematchRes.success).toBe(true);
      expect(rematchRes.newState.phase).toBe("PLAYING");
      expect(rematchRes.newState.roundNumber).toBe(1);
      assertUnique108Conservation(rematchRes.newState);
    };

    // 2P Quick Café 51 match (1 round)
    runBotMatch({
      openingThreshold: 51,
      escalatingThreshold: false,
      targetPlayers: 2,
      targetRounds: 1,
      botFill: true,
      botDifficulty: "GRANDMASTER",
    });

    // 4P Authentic Moroccan Rami 71 match (3 rounds!)
    runBotMatch({
      openingThreshold: 71,
      escalatingThreshold: false,
      targetPlayers: 4,
      targetRounds: 3,
      botFill: true,
      botDifficulty: "SMART",
    });
  });
});
