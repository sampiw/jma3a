import { describe, expect, it } from "vitest";
import { GameContext } from "@/games/registry";
import { Player } from "@/lib/types";
import { decideRondaBotAction } from "@/games/ronda3d/ai";
import {
  createMoroccanDeck,
  detectHandAnnouncement,
  evaluateCardHint,
  getNextCartaRank,
  getTableCaptureChain,
} from "@/games/ronda3d/deck";
import {
  DEFAULT_RONDA_SETTINGS,
  Ronda3DEngine,
} from "@/games/ronda3d/engine";
import {
  CartaCard,
  RondaGameState,
  RondaPrivateViewData,
  RondaPublicViewData,
  RondaSettings,
} from "@/games/ronda3d/types";

function makePlayer(id: string, nickname: string, isHost = false): Player {
  return {
    id,
    roomId: "room_ronda_test",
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
  state: RondaGameState,
  settings: RondaSettings
): GameContext<RondaGameState, RondaSettings> {
  return {
    roomId: "room_ronda_test",
    players,
    state,
    settings,
    round: Math.max(1, state.deckRound),
    phase: state.phase,
    stateVersion: 1,
  };
}

function assert40CardConservation(state: RondaGameState) {
  const allCards: CartaCard[] = [
    ...state.deck,
    ...state.tableCards,
    ...state.capturedCards.A,
    ...state.capturedCards.B,
  ];
  for (const pid of state.turnOrder) {
    allCards.push(...state.players[pid].hand);
  }
  expect(allCards.length).toBe(40);
  const uniqueIds = new Set(allCards.map((c) => c.id));
  expect(uniqueIds.size).toBe(40);
}

describe("Ronda Royale 3D — Authentic Moroccan Carta Engine", () => {
  it("generates authentic 40-card Moroccan Carta deck with 7->10 sequence and distinct initial 4 table cards", () => {
    const deck = createMoroccanDeck();
    expect(deck.length).toBe(40);
    expect(new Set(deck.map((c) => c.id)).size).toBe(40);
    expect(deck.some((c) => (c.rank as number) === 8 || (c.rank as number) === 9)).toBe(false);

    // Authentic 1->2->...->7->10->11->12 progression
    expect(getNextCartaRank(7)).toBe(10);
    expect(getNextCartaRank(10)).toBe(11);
    expect(getNextCartaRank(11)).toBe(12);
    expect(getNextCartaRank(12)).toBeNull();

    // Test multiple seeds to guarantee 4 distinct ranks on initial table
    const p1 = makePlayer("p1", "أمين", true);
    for (let seed = 1; seed <= 12; seed++) {
      const settings: RondaSettings = {
        ...DEFAULT_RONDA_SETTINGS,
        targetPlayers: 2,
        seed,
      };
      const st = Ronda3DEngine.createInitialState([p1], settings);
      assert40CardConservation(st);
      expect(st.tableCards.length).toBe(4);
      expect(new Set(st.tableCards.map((c) => c.rank)).size).toBe(4);
      expect(st.deck.length).toBe(30); // 40 - 4 table - 2*3 hands
    }
  });

  it("captures authentic 7 -> 10 -> 11 ascending sequence chains on table", () => {
    const table: CartaCard[] = [
      { id: "dheb_7", suit: "dheb", rank: 7 },
      { id: "syouf_10", suit: "syouf", rank: 10 },
      { id: "kissan_11", suit: "kissan", rank: 11 },
      { id: "gourz_3", suit: "gourz", rank: 3 },
    ];

    const captured = getTableCaptureChain(table, 7);
    expect(captured.map((c) => c.rank)).toEqual([7, 10, 11]);

    // Playing 6 does NOT match 6 on table, so captures nothing
    expect(getTableCaptureChain(table, 6)).toEqual([]);

    // Verify through engine PLAY_CARD
    const p1 = makePlayer("p1", "سلمى", true);
    const p2 = makePlayer("p2", "كريم");
    const settings: RondaSettings = {
      ...DEFAULT_RONDA_SETTINGS,
      targetPlayers: 2,
      targetScore: 21,
      botFill: false,
      botDifficulty: "SMART",
      seed: 101,
    };
    const st = Ronda3DEngine.createInitialState([p1, p2], settings);

    // Craft exact controlled board while keeping 40 cards intact
    const all40 = createMoroccanDeck();
    const byId = new Map(all40.map((c) => [c.id, c]));
    const take = (id: string) => {
      const card = byId.get(id)!;
      byId.delete(id);
      return card;
    };

    st.tableCards = [take("dheb_7"), take("syouf_10"), take("kissan_11"), take("gourz_3")];
    st.players.p1.hand = [take("syouf_7"), take("dheb_1"), take("gourz_2")];
    st.players.p2.hand = [take("kissan_1"), take("syouf_2"), take("dheb_4")];
    st.capturedCards = { A: [], B: [] };
    st.deck = Array.from(byId.values());
    st.activePlayerIndex = 0;
    st.scores = { A: 0, B: 0 };

    // Verify UI hint previews +4 cards capture!
    const priv = Ronda3DEngine.getPlayerView(makeCtx([p1, p2], st, settings), "p1")
      .privateData as unknown as RondaPrivateViewData;
    expect(priv.cardHints["syouf_7"].canCapture).toBe(true);
    expect(priv.cardHints["syouf_7"].captureTotal).toBe(4);
    expect(priv.cardHints["syouf_7"].capturedTableCardIds).toEqual([
      "dheb_7",
      "syouf_10",
      "kissan_11",
    ]);

    const res = Ronda3DEngine.handleAction(
      makeCtx([p1, p2], st, settings),
      "p1",
      { type: "PLAY_CARD", cardId: "syouf_7" }
    );
    expect(res.success).toBe(true);
    expect(res.newState.capturedCards.A.length).toBe(4);
    expect(res.newState.tableCards.map((c) => c.id)).toEqual(["gourz_3"]);
    assert40CardConservation(res.newState);
  });

  it("detects and auto-scores Ronda (+1) and Tringa (+5) with authentic comparison", () => {
    expect(
      detectHandAnnouncement([
        { id: "dheb_5", suit: "dheb", rank: 5 },
        { id: "syouf_5", suit: "syouf", rank: 5 },
        { id: "kissan_12", suit: "kissan", rank: 12 },
      ])
    ).toEqual({ kind: "RONDA", rank: 5, basePoints: 1 });

    expect(
      detectHandAnnouncement([
        { id: "dheb_12", suit: "dheb", rank: 12 },
        { id: "syouf_12", suit: "syouf", rank: 12 },
        { id: "kissan_12", suit: "kissan", rank: 12 },
      ])
    ).toEqual({ kind: "TRINGA", rank: 12, basePoints: 5 });

    // Trigger a re-deal inside engine where p1 gets Tringa of 10 (+5) and p2 gets Ronda of 12 (loses to Tringa!)
    const p1 = makePlayer("p1", "ياسين", true);
    const p2 = makePlayer("p2", "نادية");
    const settings: RondaSettings = {
      ...DEFAULT_RONDA_SETTINGS,
      targetPlayers: 2,
      targetScore: 21,
      botFill: false,
      botDifficulty: "SMART",
      seed: 202,
    };
    const st = Ronda3DEngine.createInitialState([p1, p2], settings);
    const all40 = createMoroccanDeck();
    const byId = new Map(all40.map((c) => [c.id, c]));
    const take = (id: string) => {
      const c = byId.get(id)!;
      byId.delete(id);
      return c;
    };

    // Last play of current 3-card hand: p1 has 0 cards, p2 plays last card -> triggers re-deal!
    // Dealer is index 1 (p2), so re-deal gives first 3 cards of deck to p1, next 3 to p2
    st.dealerIndex = 1;
    st.activePlayerIndex = 1;
    st.tableCards = [take("dheb_1"), take("syouf_2")];
    st.players.p1.hand = [];
    st.players.p2.hand = [take("kissan_3")];
    const p1Next3 = [take("dheb_10"), take("syouf_10"), take("kissan_10")]; // TRINGA 10!
    const p2Next3 = [take("dheb_12"), take("syouf_12"), take("gourz_4")]; // RONDA 12!
    st.deck = [...p1Next3, ...p2Next3, ...Array.from(byId.values())];
    st.capturedCards = { A: [], B: [] };
    st.scores = { A: 0, B: 0 };

    const res = Ronda3DEngine.handleAction(
      makeCtx([p1, p2], st, settings),
      "p2",
      { type: "PLAY_CARD", cardId: "kissan_3" }
    );
    expect(res.success).toBe(true);
    // Tringa beats Ronda: Team A gets +5, Team B gets 0!
    expect(res.newState.scores.A).toBe(5);
    expect(res.newState.scores.B).toBe(0);
    expect(res.newState.lastCallout?.kind).toBe("TRINGA");
    assert40CardConservation(res.newState);
  });

  it("scores Este (+1), Double Este (+5), and Triple Este (+10) on immediate rank counters", () => {
    const p1 = makePlayer("p1", "عمر", true);
    const p2 = makePlayer("p2", "سارة");
    const settings: RondaSettings = {
      ...DEFAULT_RONDA_SETTINGS,
      targetPlayers: 2,
      targetScore: 41,
      botFill: false,
      botDifficulty: "SMART",
      seed: 303,
    };
    const st = Ronda3DEngine.createInitialState([p1, p2], settings);
    const all40 = createMoroccanDeck();
    const byId = new Map(all40.map((c) => [c.id, c]));
    const take = (id: string) => {
      const c = byId.get(id)!;
      byId.delete(id);
      return c;
    };

    // Setup all four 5s across p1 and p2
    st.tableCards = [take("dheb_1"), take("syouf_2")];
    st.players.p1.hand = [take("dheb_5"), take("kissan_5"), take("dheb_12")];
    st.players.p2.hand = [take("syouf_5"), take("gourz_5"), take("syouf_11")];
    st.capturedCards = { A: [], B: [] };
    st.deck = Array.from(byId.values());
    st.activePlayerIndex = 0;
    st.scores = { A: 0, B: 0 };
    st.esteWindow = null;

    // 1. P1 drops dheb_5 (no match -> opens Este +1 window)
    let r = Ronda3DEngine.handleAction(makeCtx([p1, p2], st, settings), "p1", {
      type: "PLAY_CARD",
      cardId: "dheb_5",
    });
    expect(r.success).toBe(true);
    expect(r.newState.esteWindow?.rank).toBe(5);
    expect(r.newState.esteWindow?.nextLevel).toBe(1);

    // 2. P2 immediately captures with syouf_5 -> ESTE (+1)!
    r = Ronda3DEngine.handleAction(makeCtx([p1, p2], r.newState, settings), "p2", {
      type: "PLAY_CARD",
      cardId: "syouf_5",
    });
    expect(r.success).toBe(true);
    expect(r.newState.scores.B).toBe(1);
    expect(r.newState.lastPlay?.esteLevel).toBe(1);
    expect(r.newState.lastCallout?.kind).toBe("ESTE");
    expect(r.newState.esteWindow?.nextLevel).toBe(2);

    // 3. P1 immediately counters with kissan_5 -> DOUBLE ESTE (+5)!
    r = Ronda3DEngine.handleAction(makeCtx([p1, p2], r.newState, settings), "p1", {
      type: "PLAY_CARD",
      cardId: "kissan_5",
    });
    expect(r.success).toBe(true);
    expect(r.newState.scores.A).toBe(5);
    expect(r.newState.lastPlay?.esteLevel).toBe(2);
    expect(r.newState.lastCallout?.kind).toBe("DOUBLE_ESTE");
    expect(r.newState.esteWindow?.nextLevel).toBe(3);

    // 4. P2 immediately captures with 4th five (gourz_5) -> TRIPLE ESTE (+10)!
    r = Ronda3DEngine.handleAction(makeCtx([p1, p2], r.newState, settings), "p2", {
      type: "PLAY_CARD",
      cardId: "gourz_5",
    });
    expect(r.success).toBe(true);
    expect(r.newState.scores.B).toBe(11); // 1 + 10
    expect(r.newState.lastPlay?.esteLevel).toBe(3);
    expect(r.newState.lastCallout?.kind).toBe("TRIPLE_ESTE");
    assert40CardConservation(r.newState);
  });

  it("scores Missa (+1) on table sweep, but NOT on the very last card of the 40-card deck", () => {
    const p1 = makePlayer("p1", "مهدي", true);
    const p2 = makePlayer("p2", "هند");
    const settings: RondaSettings = {
      ...DEFAULT_RONDA_SETTINGS,
      targetPlayers: 2,
      targetScore: 41,
      botFill: false,
      botDifficulty: "SMART",
      seed: 404,
    };
    const st = Ronda3DEngine.createInitialState([p1, p2], settings);
    const all40 = createMoroccanDeck();
    const byId = new Map(all40.map((c) => [c.id, c]));
    const take = (id: string) => {
      const c = byId.get(id)!;
      byId.delete(id);
      return c;
    };

    // Case A: Mid-deck Missa sweep (deck still has cards) -> +1 pt!
    st.tableCards = [take("dheb_4"), take("syouf_5")];
    st.players.p1.hand = [take("kissan_4"), take("dheb_12")];
    st.players.p2.hand = [take("gourz_1"), take("syouf_11")];
    st.deck = Array.from(byId.values());
    st.capturedCards = { A: [], B: [] };
    st.activePlayerIndex = 0;
    st.scores = { A: 0, B: 0 };
    st.esteWindow = null;

    const hint = evaluateCardHint(st.players.p1.hand[0], st.tableCards, null, false);
    expect(hint.isMissa).toBe(true);

    const resMid = Ronda3DEngine.handleAction(makeCtx([p1, p2], st, settings), "p1", {
      type: "PLAY_CARD",
      cardId: "kissan_4",
    });
    expect(resMid.success).toBe(true);
    expect(resMid.newState.tableCards.length).toBe(0);
    expect(resMid.newState.lastPlay?.isMissa).toBe(true);
    expect(resMid.newState.scores.A).toBe(1);
    assert40CardConservation(resMid.newState);

    // Case B: Very last card of the entire 40-card deck clears table -> NO Missa, plus >20 cards bonus!
    const all40B = createMoroccanDeck();
    const byIdB = new Map(all40B.map((c) => [c.id, c]));
    const takeB = (id: string) => {
      const c = byIdB.get(id)!;
      byIdB.delete(id);
      return c;
    };

    const stEnd = Ronda3DEngine.createInitialState([p1, p2], settings);
    stEnd.tableCards = [takeB("dheb_6")];
    stEnd.players.p1.hand = [takeB("syouf_6")]; // Very last card of deck!
    stEnd.players.p2.hand = [];
    stEnd.deck = [];
    const rest = Array.from(byIdB.values()); // 38 cards
    // Give Team A 22 cards + 2 captured = 24 cards total -> bonus +(24 - 20) = +4!
    stEnd.capturedCards = {
      A: rest.slice(0, 22),
      B: rest.slice(22), // 16 cards
    };
    stEnd.activePlayerIndex = 0;
    stEnd.scores = { A: 0, B: 0 };
    stEnd.esteWindow = null;

    const resEnd = Ronda3DEngine.handleAction(makeCtx([p1, p2], stEnd, settings), "p1", {
      type: "PLAY_CARD",
      cardId: "syouf_6",
    });
    expect(resEnd.success).toBe(true);
    expect(resEnd.newState.lastPlay?.isMissa).toBe(false); // No Missa on final card of deck!
    expect(resEnd.newState.lastRoundSummary?.cardsA).toBe(24);
    expect(resEnd.newState.lastRoundSummary?.cardsB).toBe(16);
    expect(resEnd.newState.lastRoundSummary?.bonusTeam).toBe("A");
    expect(resEnd.newState.lastRoundSummary?.bonusPoints).toBe(4);
    expect(resEnd.newState.scores.A).toBeGreaterThanOrEqual(4); // 4 bonus (+ any new deal Ronda)
    expect(resEnd.newState.deckRound).toBe(2); // Advanced to next deck round!
    assert40CardConservation(resEnd.newState);
  });

  it("plays a full 2P 1v1 match to targetScore 21 with card-counting AI and supports REMATCH", () => {
    const p1 = makePlayer("p1", "أشرف", true);
    const settings: RondaSettings = {
      ...DEFAULT_RONDA_SETTINGS,
      targetPlayers: 2,
      targetScore: 21,
      botFill: true,
      botDifficulty: "GRANDMASTER",
      seed: 777,
    };

    let state = Ronda3DEngine.createInitialState([p1], settings);
    expect(state.turnOrder.length).toBe(2);
    expect(state.players[state.turnOrder[1]].isBot).toBe(true);

    let steps = 0;
    while (state.phase === "PLAYING" && steps < 600) {
      assert40CardConservation(state);
      const activeId = state.turnOrder[state.activePlayerIndex];
      const activePlayer = state.players[activeId];

      let res;
      if (activePlayer.isBot) {
        res = Ronda3DEngine.handleAction(makeCtx([p1], state, settings), "p1", {
          type: "BOT_STEP",
        });
      } else {
        const aiMove = decideRondaBotAction(state, activeId)!;
        res = Ronda3DEngine.handleAction(
          makeCtx([p1], state, settings),
          activeId,
          aiMove
        );
      }

      expect(res.success).toBe(true);
      state = res.newState;
      steps += 1;
    }

    expect(state.phase).toBe("FINISHED");
    expect(state.winnerTeam).not.toBeNull();
    expect(Math.max(state.scores.A, state.scores.B)).toBeGreaterThanOrEqual(21);

    const endResult = Ronda3DEngine.checkFinished(makeCtx([p1], state, settings));
    expect(endResult?.isFinished).toBe(true);
    expect(endResult?.winner?.team).toBe(state.winnerTeam);

    // Public view sanity check
    const pub = Ronda3DEngine.getPublicView(makeCtx([p1], state, settings))
      .publicData as unknown as RondaPublicViewData;
    expect(pub.phase).toBe("FINISHED");
    expect(pub.winnerTeam).toBe(state.winnerTeam);

    // REMATCH cleanly resets match
    const rematchRes = Ronda3DEngine.handleAction(
      makeCtx([p1], state, settings),
      "p1",
      { type: "REMATCH" }
    );
    expect(rematchRes.success).toBe(true);
    expect(rematchRes.newState.phase).toBe("PLAYING");
    expect(rematchRes.newState.deckRound).toBe(1);
    expect(rematchRes.newState.winnerTeam).toBeNull();
    assert40CardConservation(rematchRes.newState);
  });

  it("plays a full 4P 2v2 Partnership match to targetScore 41 with shared team scores", () => {
    const p1 = makePlayer("p1", "وليد", true);
    const p2 = makePlayer("p2", "زينب");
    const settings: RondaSettings = {
      ...DEFAULT_RONDA_SETTINGS,
      targetPlayers: 4,
      targetScore: 41,
      botFill: true,
      botDifficulty: "SMART",
      seed: 999,
    };

    let state = Ronda3DEngine.createInitialState([p1, p2], settings);
    expect(state.turnOrder.length).toBe(4);
    // Seat 0 & 2 are Team A (partners across table); Seat 1 & 3 are Team B
    expect(state.players[state.turnOrder[0]].teamId).toBe("A");
    expect(state.players[state.turnOrder[1]].teamId).toBe("B");
    expect(state.players[state.turnOrder[2]].teamId).toBe("A");
    expect(state.players[state.turnOrder[3]].teamId).toBe("B");

    let steps = 0;
    while (state.phase === "PLAYING" && steps < 1200) {
      assert40CardConservation(state);
      const activeId = state.turnOrder[state.activePlayerIndex];
      const activePlayer = state.players[activeId];

      const res = activePlayer.isBot
        ? Ronda3DEngine.handleAction(makeCtx([p1, p2], state, settings), "p1", {
            type: "BOT_STEP",
          })
        : Ronda3DEngine.handleAction(
            makeCtx([p1, p2], state, settings),
            activeId,
            decideRondaBotAction(state, activeId)!
          );

      expect(res.success).toBe(true);
      state = res.newState;
      steps += 1;
    }

    expect(state.phase).toBe("FINISHED");
    expect(state.winnerTeam).not.toBeNull();
    expect(Math.max(state.scores.A, state.scores.B)).toBeGreaterThanOrEqual(41);

    const endResult = Ronda3DEngine.checkFinished(makeCtx([p1, p2], state, settings));
    expect(endResult?.isFinished).toBe(true);
    expect(endResult?.winner?.players?.length).toBe(2); // Both partners win together!
  });

  it("supports ROYAL_STAKES (×2 high-stakes 41pt) and ESTE_KNOCKOUT (11pt blitz + steal -1 on Este)", () => {
    const p1 = makePlayer("p1", "حمزة", true);
    const p2 = makePlayer("p2", "مريم");

    // 1. ROYAL_STAKES: Este = +2 / +10 / +20, Missa = +2, Tringa = +10, Ronda = +2, default targetScore = 41
    const royalSettings: RondaSettings = {
      targetPlayers: 2,
      targetScore: 41,
      gameStyle: "ROYAL_STAKES",
      botFill: false,
      botDifficulty: "SMART",
      seed: 555,
    };
    const stRoyal = Ronda3DEngine.createInitialState([p1, p2], royalSettings);
    expect(stRoyal.settings.gameStyle).toBe("ROYAL_STAKES");
    expect(stRoyal.settings.targetScore).toBe(41);

    const all40R = createMoroccanDeck();
    const byIdR = new Map(all40R.map((c) => [c.id, c]));
    const takeR = (id: string) => {
      const c = byIdR.get(id)!;
      byIdR.delete(id);
      return c;
    };

    // Single card on table -> P1 drops dheb_3 -> P2 captures with syouf_3 for Este (+2) + Missa (+2)?
    // Here table has 1 extra card (dheb_1) so P2 gets pure Royal Este (+2), then P1 counters for Royal Double Este (+10)!
    stRoyal.tableCards = [takeR("dheb_1")];
    stRoyal.players.p1.hand = [takeR("dheb_3"), takeR("kissan_3"), takeR("dheb_12")];
    stRoyal.players.p2.hand = [takeR("syouf_3"), takeR("gourz_3"), takeR("syouf_11")];
    stRoyal.capturedCards = { A: [], B: [] };
    stRoyal.deck = Array.from(byIdR.values());
    stRoyal.activePlayerIndex = 0;
    stRoyal.scores = { A: 0, B: 0 };
    stRoyal.esteWindow = null;

    let rr = Ronda3DEngine.handleAction(makeCtx([p1, p2], stRoyal, royalSettings), "p1", {
      type: "PLAY_CARD",
      cardId: "dheb_3",
    });
    expect(rr.success).toBe(true);
    rr = Ronda3DEngine.handleAction(makeCtx([p1, p2], rr.newState, royalSettings), "p2", {
      type: "PLAY_CARD",
      cardId: "syouf_3",
    });
    expect(rr.success).toBe(true);
    expect(rr.newState.scores.B).toBe(2); // Royal Este = +2!

    rr = Ronda3DEngine.handleAction(makeCtx([p1, p2], rr.newState, royalSettings), "p1", {
      type: "PLAY_CARD",
      cardId: "kissan_3",
    });
    expect(rr.success).toBe(true);
    expect(rr.newState.scores.A).toBe(10); // Royal Double Este = +10!

    const royalPub = Ronda3DEngine.getPublicView(
      makeCtx([p1, p2], rr.newState, royalSettings)
    ).publicData as unknown as RondaPublicViewData;
    expect(royalPub.gameStyle).toBe("ROYAL_STAKES");

    // 2. ESTE_KNOCKOUT: 11-pt blitz where Este scores +2 AND steals -1 from opponent, Missa = +2!
    const koSettings: RondaSettings = {
      targetPlayers: 2,
      targetScore: 11,
      gameStyle: "ESTE_KNOCKOUT",
      botFill: false,
      botDifficulty: "SMART",
      seed: 666,
    };
    const stKo = Ronda3DEngine.createInitialState([p1, p2], koSettings);
    expect(stKo.settings.gameStyle).toBe("ESTE_KNOCKOUT");
    expect(stKo.settings.targetScore).toBe(11);

    const all40K = createMoroccanDeck();
    const byIdK = new Map(all40K.map((c) => [c.id, c]));
    const takeK = (id: string) => {
      const c = byIdK.get(id)!;
      byIdK.delete(id);
      return c;
    };

    stKo.tableCards = [];
    stKo.players.p1.hand = [takeK("dheb_4"), takeK("dheb_12")];
    stKo.players.p2.hand = [takeK("syouf_4"), takeK("syouf_11")];
    stKo.capturedCards = { A: [], B: [] };
    stKo.deck = Array.from(byIdK.values());
    stKo.activePlayerIndex = 0;
    stKo.scores = { A: 5, B: 3 };
    stKo.esteWindow = null;

    // P1 drops dheb_4 onto empty table -> P2 hits Este (+2, steals -1 from A) + Missa (+2)!
    let rk = Ronda3DEngine.handleAction(makeCtx([p1, p2], stKo, koSettings), "p1", {
      type: "PLAY_CARD",
      cardId: "dheb_4",
    });
    expect(rk.success).toBe(true);
    rk = Ronda3DEngine.handleAction(makeCtx([p1, p2], rk.newState, koSettings), "p2", {
      type: "PLAY_CARD",
      cardId: "syouf_4",
    });
    expect(rk.success).toBe(true);
    expect(rk.newState.scores.A).toBe(4); // 5 - 1 stolen!
    expect(rk.newState.scores.B).toBe(7); // 3 + 2 (Este) + 2 (Missa)!
    assert40CardConservation(rk.newState);

    // Run ESTE_KNOCKOUT full bot match to 11 pts
    const blitzSettings: RondaSettings = {
      targetPlayers: 2,
      targetScore: 11,
      gameStyle: "ESTE_KNOCKOUT",
      botFill: true,
      botDifficulty: "GRANDMASTER",
      seed: 888,
    };
    let blitzState = Ronda3DEngine.createInitialState([p1], blitzSettings);
    let steps = 0;
    while (blitzState.phase === "PLAYING" && steps < 400) {
      assert40CardConservation(blitzState);
      const activeId = blitzState.turnOrder[blitzState.activePlayerIndex];
      const activePlayer = blitzState.players[activeId];
      const res = activePlayer.isBot
        ? Ronda3DEngine.handleAction(makeCtx([p1], blitzState, blitzSettings), "p1", {
            type: "BOT_STEP",
          })
        : Ronda3DEngine.handleAction(
            makeCtx([p1], blitzState, blitzSettings),
            activeId,
            decideRondaBotAction(blitzState, activeId)!
          );
      expect(res.success).toBe(true);
      blitzState = res.newState;
      steps += 1;
    }
    expect(blitzState.phase).toBe("FINISHED");
    expect(Math.max(blitzState.scores.A, blitzState.scores.B)).toBeGreaterThanOrEqual(11);
  });
});
