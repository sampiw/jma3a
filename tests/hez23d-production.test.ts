import { describe, expect, it } from "vitest";
import { GameContext } from "@/games/registry";
import { Player } from "@/lib/types";
import { Hez23DEngine, DEFAULT_HEZ2_SETTINGS } from "@/games/hez23d/engine";
import {
  canPlayCard,
  createMoroccanDeck,
  evaluateHez2CardHint,
} from "@/games/hez23d/deck";
import {
  CartaCard,
  Hez2Action,
  Hez2GameState,
  Hez2PrivateViewData,
  Hez2PublicViewData,
  Hez2Settings,
} from "@/games/hez23d/types";

function makePlayer(id: string, nickname: string, isHost = false): Player {
  return {
    id,
    roomId: "room-hez2-test",
    nickname,
    normalizedNickname: nickname.toLowerCase(),
    status: "ACTIVE",
    joinedAt: Date.now(),
    avatarSeed: id,
    isHost,
    deviceSessionId: `dev-${id}`,
    isOnline: true,
  };
}

function makeCtx(
  players: Player[],
  state: Hez2GameState,
  settings: Hez2Settings = DEFAULT_HEZ2_SETTINGS,
  stateVersion = 1
): GameContext<Hez2GameState, Hez2Settings> {
  return {
    roomId: "room-hez2-test",
    players,
    state,
    settings,
    round: Math.max(1, state.roundNumber),
    phase: state.phase,
    stateVersion,
  };
}

function countAllCards(state: Hez2GameState): {
  total: number;
  uniqueIds: number;
} {
  const all: CartaCard[] = [...state.deck, ...state.discardPile];
  for (const pid of state.turnOrder) {
    all.push(...state.players[pid].hand);
  }
  const unique = new Set(all.map((c) => c.id));
  return { total: all.length, uniqueIds: unique.size };
}

function assert40CardConservation(state: Hez2GameState) {
  const { total, uniqueIds } = countAllCards(state);
  expect(total).toBe(40);
  expect(uniqueIds).toBe(40);
}

describe("HEZ 2 3D (hez23d) — Authentic Moroccan 40-Card Carta Engine", () => {
  it("creates an authentic 40-card Moroccan Carta deck with 4 suits x 10 ranks (no 8s or 9s)", () => {
    const deck = createMoroccanDeck();
    expect(deck).toHaveLength(40);
    const ids = new Set(deck.map((c) => c.id));
    expect(ids.size).toBe(40);
    expect(deck.some((c) => (c.rank as number) === 8 || (c.rank as number) === 9)).toBe(
      false
    );
  });

  it("deals 5 cards per player, flips 1 non-special starting card, and conserves all 40 cards in 2P, 3P & 4P", () => {
    for (const targetPlayers of [2, 3, 4] as const) {
      const p1 = makePlayer("p1", "أمين", true);
      const settings: Hez2Settings = {
        ...DEFAULT_HEZ2_SETTINGS,
        targetPlayers,
        botFill: true,
        seed: 100 + targetPlayers,
      };
      const state = Hez23DEngine.createInitialState([p1], settings);
      expect(state.turnOrder).toHaveLength(targetPlayers);
      for (const pid of state.turnOrder) {
        expect(state.players[pid].hand).toHaveLength(5);
      }
      expect(state.discardPile).toHaveLength(1);
      const top = state.discardPile[0];
      expect([1, 2, 7]).not.toContain(top.rank);
      expect(state.activeSuit).toBe(top.suit);
      expect(state.pendingDraw).toBe(0);
      expect(state.deck).toHaveLength(40 - targetPlayers * 5 - 1);
      assert40CardConservation(state);
    }
  });

  it("enforces matching suit/rank legality and rejects illegal cards & out-of-turn plays", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سارة");
    const settings: Hez2Settings = {
      ...DEFAULT_HEZ2_SETTINGS,
      targetPlayers: 2,
      botFill: false,
      seed: 42,
    };
    const state = Hez23DEngine.createInitialState([p1, p2], settings);

    // Craft exact deterministic hands & top card while keeping 40-card conservation
    const allCards = createMoroccanDeck();
    const take = (id: string) => {
      const i = allCards.findIndex((c) => c.id === id);
      return allCards.splice(i, 1)[0];
    };

    const top = take("dheb_5");
    state.discardPile = [top];
    state.activeSuit = "dheb";
    state.pendingDraw = 0;
    state.activePlayerIndex = 0;
    state.players.p1.hand = [
      take("dheb_10"), // legal: matches suit
      take("syouf_5"), // legal: matches rank
      take("kissan_12"), // illegal
    ];
    state.players.p2.hand = [take("gourz_3"), take("kissan_4")];
    state.deck = allCards;
    assert40CardConservation(state);

    // Out-of-turn play rejected
    const outOfTurn = Hez23DEngine.handleAction(
      makeCtx([p1, p2], state, settings),
      "p2",
      { type: "PLAY_CARD", cardId: "gourz_3" }
    );
    expect(outOfTurn.success).toBe(false);

    // Illegal non-matching card rejected
    const illegal = Hez23DEngine.handleAction(
      makeCtx([p1, p2], state, settings),
      "p1",
      { type: "PLAY_CARD", cardId: "kissan_12" }
    );
    expect(illegal.success).toBe(false);

    // Matching rank (syouf_5 on dheb_5) succeeds and switches activeSuit to syouf
    const matchRank = Hez23DEngine.handleAction(
      makeCtx([p1, p2], state, settings),
      "p1",
      { type: "PLAY_CARD", cardId: "syouf_5" }
    );
    expect(matchRank.success).toBe(true);
    expect(matchRank.newState.activeSuit).toBe("syouf");
    expect(matchRank.newState.activePlayerIndex).toBe(1);
    assert40CardConservation(matchRank.newState);
  });

  it("chains 2s (+2 -> +4 -> +6), blocks non-2 cards during pendingDraw, and executes forced draw", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سارة");
    const p3 = makePlayer("p3", "كريم");
    const settings: Hez2Settings = {
      ...DEFAULT_HEZ2_SETTINGS,
      targetPlayers: 3,
      botFill: false,
      seed: 77,
    };
    const state = Hez23DEngine.createInitialState([p1, p2, p3], settings);
    const allCards = createMoroccanDeck();
    const take = (id: string) => {
      const i = allCards.findIndex((c) => c.id === id);
      return allCards.splice(i, 1)[0];
    };

    state.discardPile = [take("dheb_4")];
    state.activeSuit = "dheb";
    state.pendingDraw = 0;
    state.activePlayerIndex = 0;

    state.players.p1.hand = [take("dheb_2"), take("kissan_6")];
    state.players.p2.hand = [take("syouf_2"), take("dheb_12"), take("gourz_7")];
    state.players.p3.hand = [take("kissan_2"), take("syouf_10")];
    state.deck = allCards;
    assert40CardConservation(state);

    // P1 drops 2 Dheb -> pendingDraw = 2
    let res = Hez23DEngine.handleAction(
      makeCtx([p1, p2, p3], state, settings),
      "p1",
      { type: "PLAY_CARD", cardId: "dheb_2" }
    );
    expect(res.success).toBe(true);
    expect(res.newState.pendingDraw).toBe(2);
    expect(res.newState.activePlayerIndex).toBe(1);

    // P2 CANNOT play matching suit (dheb_12) or even a Wild 7 (gourz_7) while pendingDraw > 0!
    const badSuit = Hez23DEngine.handleAction(
      makeCtx([p1, p2, p3], res.newState, settings),
      "p2",
      { type: "PLAY_CARD", cardId: "dheb_12" }
    );
    expect(badSuit.success).toBe(false);

    const badSeven = Hez23DEngine.handleAction(
      makeCtx([p1, p2, p3], res.newState, settings),
      "p2",
      { type: "PLAY_CARD", cardId: "gourz_7", chosenSuit: "gourz" }
    );
    expect(badSeven.success).toBe(false);

    // P2 chains 2 Syouf -> pendingDraw = 4!
    res = Hez23DEngine.handleAction(
      makeCtx([p1, p2, p3], res.newState, settings),
      "p2",
      { type: "PLAY_CARD", cardId: "syouf_2" }
    );
    expect(res.success).toBe(true);
    expect(res.newState.pendingDraw).toBe(4);
    expect(res.newState.activePlayerIndex).toBe(2);

    // P3 chains 2 Kissan -> pendingDraw = 6!
    res = Hez23DEngine.handleAction(
      makeCtx([p1, p2, p3], res.newState, settings),
      "p3",
      { type: "PLAY_CARD", cardId: "kissan_2" }
    );
    expect(res.success).toBe(true);
    expect(res.newState.pendingDraw).toBe(6);
    expect(res.newState.activePlayerIndex).toBe(0);

    // P1 has no 2 -> DRAW_CARD draws all 6 cards and resets pendingDraw to 0!
    const p1Before = res.newState.players.p1.hand.length;
    res = Hez23DEngine.handleAction(
      makeCtx([p1, p2, p3], res.newState, settings),
      "p1",
      { type: "DRAW_CARD" }
    );
    expect(res.success).toBe(true);
    expect(res.newState.pendingDraw).toBe(0);
    expect(res.newState.players.p1.hand).toHaveLength(p1Before + 6);
    expect(res.newState.activePlayerIndex).toBe(1);
    assert40CardConservation(res.newState);
  });

  it("applies 1 (Seket / Skip) correctly in both 2-player (extra turn) and 4-player (skip next seat)", () => {
    // 2P: playing 1 gives immediate extra turn
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سارة");
    const settings2: Hez2Settings = {
      ...DEFAULT_HEZ2_SETTINGS,
      targetPlayers: 2,
      botFill: false,
      seed: 11,
    };
    const state2 = Hez23DEngine.createInitialState([p1, p2], settings2);
    const deck2 = createMoroccanDeck();
    const take2 = (id: string) => deck2.splice(deck2.findIndex((c) => c.id === id), 1)[0];
    state2.discardPile = [take2("gourz_4")];
    state2.activeSuit = "gourz";
    state2.activePlayerIndex = 0;
    state2.players.p1.hand = [take2("gourz_1"), take2("gourz_6")];
    state2.players.p2.hand = [take2("dheb_3"), take2("dheb_5")];
    state2.deck = deck2;

    const res2 = Hez23DEngine.handleAction(
      makeCtx([p1, p2], state2, settings2),
      "p1",
      { type: "PLAY_CARD", cardId: "gourz_1" }
    );
    expect(res2.success).toBe(true);
    expect(res2.newState.activePlayerIndex).toBe(0); // P1 plays again immediately!
    expect(res2.newState.lastPlay?.skippedPlayerId).toBe("p2");
    assert40CardConservation(res2.newState);

    // 4P: seat 0 plays 1 -> skips seat 1 -> turn goes to seat 2!
    const p3 = makePlayer("p3", "كريم");
    const p4 = makePlayer("p4", "سلمى");
    const settings4: Hez2Settings = {
      ...DEFAULT_HEZ2_SETTINGS,
      targetPlayers: 4,
      botFill: false,
      seed: 12,
    };
    const state4 = Hez23DEngine.createInitialState([p1, p2, p3, p4], settings4);
    const deck4 = createMoroccanDeck();
    const take4 = (id: string) => deck4.splice(deck4.findIndex((c) => c.id === id), 1)[0];
    state4.discardPile = [take4("kissan_10")];
    state4.activeSuit = "kissan";
    state4.activePlayerIndex = 0;
    state4.players.p1.hand = [take4("kissan_1"), take4("dheb_12")];
    state4.players.p2.hand = [take4("dheb_3")];
    state4.players.p3.hand = [take4("dheb_4")];
    state4.players.p4.hand = [take4("dheb_5")];
    state4.deck = deck4;

    const res4 = Hez23DEngine.handleAction(
      makeCtx([p1, p2, p3, p4], state4, settings4),
      "p1",
      { type: "PLAY_CARD", cardId: "kissan_1" }
    );
    expect(res4.success).toBe(true);
    expect(res4.newState.activePlayerIndex).toBe(2); // Skipped p2, landed on p3!
    expect(res4.newState.lastPlay?.skippedPlayerId).toBe("p2");
    assert40CardConservation(res4.newState);
  });

  it("allows Wild 7 (Beddel) on any card and switches activeSuit to chosen suit", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سارة");
    const settings: Hez2Settings = {
      ...DEFAULT_HEZ2_SETTINGS,
      targetPlayers: 2,
      botFill: false,
      seed: 33,
    };
    const state = Hez23DEngine.createInitialState([p1, p2], settings);
    const allCards = createMoroccanDeck();
    const take = (id: string) => allCards.splice(allCards.findIndex((c) => c.id === id), 1)[0];

    state.discardPile = [take("kissan_12")];
    state.activeSuit = "kissan";
    state.activePlayerIndex = 0;
    state.players.p1.hand = [take("dheb_7"), take("gourz_10")];
    state.players.p2.hand = [take("gourz_4"), take("kissan_3")];
    state.deck = allCards;

    // Play dheb_7 on kissan_12 and switch activeSuit to gourz!
    const res = Hez23DEngine.handleAction(
      makeCtx([p1, p2], state, settings),
      "p1",
      { type: "PLAY_CARD", cardId: "dheb_7", chosenSuit: "gourz" }
    );
    expect(res.success).toBe(true);
    expect(res.newState.activeSuit).toBe("gourz");
    expect(res.newState.activePlayerIndex).toBe(1);

    // P2 cannot play kissan_3 now (suit changed to gourz!)
    const failOldSuit = Hez23DEngine.handleAction(
      makeCtx([p1, p2], res.newState, settings),
      "p2",
      { type: "PLAY_CARD", cardId: "kissan_3" }
    );
    expect(failOldSuit.success).toBe(false);

    // P2 CAN play gourz_4!
    const okNewSuit = Hez23DEngine.handleAction(
      makeCtx([p1, p2], res.newState, settings),
      "p2",
      { type: "PLAY_CARD", cardId: "gourz_4" }
    );
    expect(okNewSuit.success).toBe(true);
    assert40CardConservation(okNewSuit.newState);
  });

  it("automatically reshuffles discard pile (keeping top card) when draw deck runs dry", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سارة");
    const settings: Hez2Settings = {
      ...DEFAULT_HEZ2_SETTINGS,
      targetPlayers: 2,
      botFill: false,
      seed: 99,
    };
    const state = Hez23DEngine.createInitialState([p1, p2], settings);
    const allCards = createMoroccanDeck();

    // Put 5 cards in p1 hand, 5 in p2 hand, ONLY 1 card in deck, and 29 cards in discardPile!
    state.players.p1.hand = allCards.splice(0, 5);
    state.players.p2.hand = allCards.splice(0, 5);
    state.deck = allCards.splice(0, 1);
    state.discardPile = allCards; // 29 cards
    const topBefore = state.discardPile[state.discardPile.length - 1];
    state.activeSuit = topBefore.suit;
    state.pendingDraw = 4; // Force 4-card draw across empty deck boundary!
    state.activePlayerIndex = 0;
    assert40CardConservation(state);

    const res = Hez23DEngine.handleAction(
      makeCtx([p1, p2], state, settings),
      "p1",
      { type: "DRAW_CARD" }
    );
    expect(res.success).toBe(true);
    expect(res.newState.players.p1.hand).toHaveLength(9); // 5 + 4
    expect(res.newState.discardPile).toHaveLength(1);
    expect(res.newState.discardPile[0].id).toBe(topBefore.id);
    expect(res.newState.deck).toHaveLength(25); // 1 drawn + 28 recycled - 3 drawn = 25
    expect(res.newState.lastPlay?.triggeredReshuffle).toBe(true);
    assert40CardConservation(res.newState);
  });

  it("completes full 2P and 4P bot-vs-bot matches to FINISHED (targetWins 1 & 3, SMART & GRANDMASTER) with 40-card conservation", () => {
    const scenarios: Array<{
      targetPlayers: 2 | 4;
      targetWins: 1 | 3;
      botDifficulty: "SMART" | "GRANDMASTER";
      seed: number;
    }> = [
      { targetPlayers: 2, targetWins: 1, botDifficulty: "SMART", seed: 1001 },
      { targetPlayers: 2, targetWins: 3, botDifficulty: "GRANDMASTER", seed: 2002 },
      { targetPlayers: 4, targetWins: 1, botDifficulty: "SMART", seed: 3003 },
      { targetPlayers: 4, targetWins: 3, botDifficulty: "GRANDMASTER", seed: 4004 },
    ];

    for (const sc of scenarios) {
      const settings: Hez2Settings = {
        targetPlayers: sc.targetPlayers,
        targetWins: sc.targetWins,
        botFill: true,
        botDifficulty: sc.botDifficulty,
        gameStyle: "CLASSIC",
        seed: sc.seed,
      };

      // Start with 1 human, then flip that seat to bot so full autonomous match plays cleanly
      const host = makePlayer("host", "أمين", true);
      let state = Hez23DEngine.createInitialState([host], settings);
      state.players["host"].isBot = true;

      let steps = 0;
      const maxSteps = 2500;
      while (state.phase !== "FINISHED" && steps < maxSteps) {
        const res = Hez23DEngine.handleAction(
          makeCtx([host], state, settings, steps + 1),
          "host",
          { type: "BOT_STEP" }
        );
        expect(res.success).toBe(true);
        state = res.newState;
        assert40CardConservation(state);
        steps += 1;
      }

      expect(state.phase).toBe("FINISHED");
      expect(state.winnerPlayerId).toBeTruthy();
      expect(state.players[state.winnerPlayerId!].wins).toBe(sc.targetWins);

      const endResult = Hez23DEngine.checkFinished(
        makeCtx([host], state, settings, steps + 1)
      );
      expect(endResult?.isFinished).toBe(true);
      expect(endResult?.winner?.players).toContain(state.winnerPlayerId);
      expect(endResult?.scoreboard?.length).toBe(sc.targetPlayers);

      // Test REMATCH resets cleanly!
      const rematchRes = Hez23DEngine.handleAction(
        makeCtx([host], state, settings, steps + 2),
        "host",
        { type: "REMATCH" }
      );
      expect(rematchRes.success).toBe(true);
      expect(rematchRes.newState.phase).toBe("PLAYING");
      expect(rematchRes.newState.roundNumber).toBe(1);
      expect(rematchRes.newState.winnerPlayerId).toBeNull();
      assert40CardConservation(rematchRes.newState);
    }
  });

  it("never leaks hidden hands in getPublicView and provides accurate hints in getPlayerView", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سارة");
    const settings: Hez2Settings = {
      ...DEFAULT_HEZ2_SETTINGS,
      targetPlayers: 2,
      botFill: false,
      seed: 555,
    };
    const state = Hez23DEngine.createInitialState([p1, p2], settings);
    const ctx = makeCtx([p1, p2], state, settings);

    const pubView = Hez23DEngine.getPublicView(ctx);
    const pubData = pubView.publicData as unknown as Hez2PublicViewData;
    expect(pubView.gameId).toBe("hez23d");
    expect((pubData.players.p1 as unknown as Record<string, unknown>).hand).toBeUndefined();
    expect((pubData.players.p2 as unknown as Record<string, unknown>).hand).toBeUndefined();
    expect(pubData.players.p1.handCount).toBe(5);
    expect(pubData.players.p2.handCount).toBe(5);

    const p1View = Hez23DEngine.getPlayerView(ctx, "p1");
    const p1Priv = p1View.privateData as unknown as Hez2PrivateViewData;
    expect(p1Priv.hand).toHaveLength(5);
    expect(p1Priv.isMyTurn).toBe(true);
    for (const card of p1Priv.hand) {
      const expected = canPlayCard(
        card,
        pubData.topCard,
        pubData.activeSuit,
        pubData.pendingDraw
      );
      const hint = evaluateHez2CardHint(
        card,
        pubData.topCard,
        pubData.activeSuit,
        pubData.pendingDraw
      );
      expect(p1Priv.cardHints[card.id].playable).toBe(expected);
      expect(hint.playable).toBe(expected);
    }
  });

  it("supports NAR_CHAOS gamestyle: 10 reverses turn direction & 12 grants immediate extra turn", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سارة");
    const p3 = makePlayer("p3", "كريم");
    const p4 = makePlayer("p4", "سلمى");
    const settings: Hez2Settings = {
      ...DEFAULT_HEZ2_SETTINGS,
      targetPlayers: 4,
      botFill: false,
      gameStyle: "NAR_CHAOS",
      seed: 808,
    };
    const state = Hez23DEngine.createInitialState([p1, p2, p3, p4], settings);
    expect(state.settings.gameStyle).toBe("NAR_CHAOS");
    expect([1, 2, 7, 10, 12]).not.toContain(state.discardPile[0].rank);

    const allCards = createMoroccanDeck();
    const take = (id: string) =>
      allCards.splice(allCards.findIndex((c) => c.id === id), 1)[0];

    state.discardPile = [take("dheb_5")];
    state.activeSuit = "dheb";
    state.activePlayerIndex = 0;
    state.turnDirection = 1;
    state.players.p1.hand = [take("dheb_12"), take("dheb_10"), take("kissan_3")];
    state.players.p2.hand = [take("syouf_4")];
    state.players.p3.hand = [take("syouf_6")];
    state.players.p4.hand = [take("dheb_4"), take("gourz_6")];
    state.deck = allCards;
    assert40CardConservation(state);

    // P1 plays 12 (Rey = Play Again!) -> stays P1's turn!
    let res = Hez23DEngine.handleAction(
      makeCtx([p1, p2, p3, p4], state, settings),
      "p1",
      { type: "PLAY_CARD", cardId: "dheb_12" }
    );
    expect(res.success).toBe(true);
    expect(res.newState.activePlayerIndex).toBe(0);
    expect(res.newState.lastPlay?.extraTurnGranted).toBe(true);

    // P1 immediately plays 10 (Sota = Reverse!) -> flips turnDirection to -1 and passes to P4 (seat 3)!
    res = Hez23DEngine.handleAction(
      makeCtx([p1, p2, p3, p4], res.newState, settings),
      "p1",
      { type: "PLAY_CARD", cardId: "dheb_10" }
    );
    expect(res.success).toBe(true);
    expect(res.newState.turnDirection).toBe(-1);
    expect(res.newState.activePlayerIndex).toBe(3); // P4!
    expect(res.newState.lastPlay?.reversedDirection).toBe(true);
    assert40CardConservation(res.newState);

    // Full autonomous 4P NAR_CHAOS bot match finishes cleanly with 40-card conservation!
    const narSettings: Hez2Settings = {
      targetPlayers: 4,
      targetWins: 1,
      botFill: true,
      botDifficulty: "GRANDMASTER",
      gameStyle: "NAR_CHAOS",
      seed: 9090,
    };
    let botState = Hez23DEngine.createInitialState([p1], narSettings);
    botState.players[p1.id].isBot = true;
    let steps = 0;
    while (botState.phase !== "FINISHED" && steps < 2500) {
      const stepRes = Hez23DEngine.handleAction(
        makeCtx([p1], botState, narSettings, steps + 1),
        p1.id,
        { type: "BOT_STEP" }
      );
      expect(stepRes.success).toBe(true);
      botState = stepRes.newState;
      assert40CardConservation(botState);
      steps += 1;
    }
    expect(botState.phase).toBe("FINISHED");
    expect(botState.winnerPlayerId).toBeTruthy();
  });
});
