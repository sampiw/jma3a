import { describe, expect, it } from "vitest";
import { GameContext } from "@/games/registry";
import { Player } from "@/lib/types";
import {
  computeCardPayment,
  getTotalTokens,
  KENZ_NOBLES,
  KENZ_TIER_1_DECK,
  KENZ_TIER_2_DECK,
  KENZ_TIER_3_DECK,
} from "@/games/kenz3d/cards";
import { DEFAULT_KENZ_SETTINGS, Kenz3DEngine } from "@/games/kenz3d/engine";
import {
  ALL_TOKEN_COLORS,
  GEM_COLORS,
  KenzAction,
  KenzGameState,
  KenzSettings,
} from "@/games/kenz3d/types";

function makePlayer(id: string, nickname: string, isHost = false): Player {
  return {
    id,
    roomId: "room_kenz_test",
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

function createCtx(
  players: Player[],
  settingsOverrides: Partial<KenzSettings> = {}
): GameContext<KenzGameState, KenzSettings> {
  const settings: KenzSettings = {
    ...DEFAULT_KENZ_SETTINGS,
    seed: 20260501,
    ...settingsOverrides,
  };
  const state = Kenz3DEngine.createInitialState(players, settings);
  return {
    roomId: "room_kenz_test",
    players,
    state,
    settings,
    round: state.roundNumber,
    phase: state.phase,
    stateVersion: 1,
  };
}

function step(
  ctx: GameContext<KenzGameState, KenzSettings>,
  actorId: string,
  action: KenzAction
) {
  const res = Kenz3DEngine.handleAction(ctx, actorId, action);
  if (res.success) {
    ctx.state = res.newState;
    ctx.phase = res.newPhase;
    ctx.round = res.newRound ?? ctx.round;
    ctx.stateVersion += 1;
  }
  return res;
}

function assertTokenConservation(
  state: KenzGameState,
  expectedStandardPerColor: number
) {
  for (const color of ALL_TOKEN_COLORS) {
    const inBank = state.bank[color];
    const inHands = state.turnOrder.reduce(
      (sum, pid) => sum + state.players[pid].tokens[color],
      0
    );
    const expected = color === "gold" ? 5 : expectedStandardPerColor;
    expect(inBank + inHands).toBe(expected);
    expect(inBank).toBeGreaterThanOrEqual(0);
  }
}

describe("Kenz 3D (Splendor) Production Suite", () => {
  it("contains an authentic balanced 90-card deck (40/30/20) and 10 Royal Patrons", () => {
    expect(KENZ_TIER_1_DECK).toHaveLength(40);
    expect(KENZ_TIER_2_DECK).toHaveLength(30);
    expect(KENZ_TIER_3_DECK).toHaveLength(20);
    expect(KENZ_NOBLES).toHaveLength(10);

    for (const color of GEM_COLORS) {
      expect(KENZ_TIER_1_DECK.filter((c) => c.bonus === color)).toHaveLength(8);
      expect(KENZ_TIER_2_DECK.filter((c) => c.bonus === color)).toHaveLength(6);
      expect(KENZ_TIER_3_DECK.filter((c) => c.bonus === color)).toHaveLength(4);
    }
    for (const noble of KENZ_NOBLES) {
      expect(noble.points).toBe(3);
    }
  });

  it("initializes exact official gem bank & noble counts for 2P, 3P, and 4P", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سلمى");
    const p3 = makePlayer("p3", "كريم");
    const p4 = makePlayer("p4", "نادية");

    // 2 Players -> 4 gems/color, 5 gold, 3 nobles
    const ctx2 = createCtx([p1, p2], { targetPlayers: 2, botFill: false });
    expect(ctx2.state.turnOrder).toHaveLength(2);
    for (const c of GEM_COLORS) expect(ctx2.state.bank[c]).toBe(4);
    expect(ctx2.state.bank.gold).toBe(5);
    expect(ctx2.state.nobles).toHaveLength(3);

    // 3 Players -> 5 gems/color, 5 gold, 4 nobles
    const ctx3 = createCtx([p1, p2, p3], { targetPlayers: 3, botFill: false });
    expect(ctx3.state.turnOrder).toHaveLength(3);
    for (const c of GEM_COLORS) expect(ctx3.state.bank[c]).toBe(5);
    expect(ctx3.state.bank.gold).toBe(5);
    expect(ctx3.state.nobles).toHaveLength(4);

    // 4 Players (1 human + botFill) -> 7 gems/color, 5 gold, 5 nobles
    const ctx4 = createCtx([p1], { targetPlayers: 4, botFill: true });
    expect(ctx4.state.turnOrder).toHaveLength(4);
    for (const c of GEM_COLORS) expect(ctx4.state.bank[c]).toBe(7);
    expect(ctx4.state.bank.gold).toBe(5);
    expect(ctx4.state.nobles).toHaveLength(5);

    // 4 Humans directly
    const ctx4h = createCtx([p1, p2, p3, p4], { targetPlayers: 4, botFill: false });
    expect(ctx4h.state.turnOrder).toHaveLength(4);
    expect(ctx4h.state.market[1]).toHaveLength(4);
    expect(ctx4h.state.market[2]).toHaveLength(4);
    expect(ctx4h.state.market[3]).toHaveLength(4);
  });

  it("enforces 3-different and 2-same (>=4 in bank) gem rules cleanly", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سلمى");
    const ctx = createCtx([p1, p2], { targetPlayers: 2, botFill: false });

    // 2P starts with 4 of each gem -> taking 2 emerald succeeds (leaves 2 in bank)
    const r1 = step(ctx, "p1", { type: "TAKE_GEMS", gems: { emerald: 2 } });
    expect(r1.success).toBe(true);
    expect(ctx.state.players.p1.tokens.emerald).toBe(2);
    expect(ctx.state.bank.emerald).toBe(2);

    // Now emerald has only 2 in bank (< 4) -> p2 trying to take 2 emerald MUST FAIL!
    const r2 = step(ctx, "p2", { type: "TAKE_GEMS", gems: { emerald: 2 } });
    expect(r2.success).toBe(false);

    // Trying to take 4 different gems MUST FAIL
    const r3 = step(ctx, "p2", {
      type: "TAKE_GEMS",
      gems: { diamond: 1, sapphire: 1, ruby: 1, onyx: 1 },
    });
    expect(r3.success).toBe(false);

    // Trying to take gold directly MUST FAIL
    const rGold = step(ctx, "p2", {
      type: "TAKE_GEMS",
      gems: { gold: 1 } as unknown as Partial<Record<"diamond", number>>,
    });
    expect(rGold.success).toBe(false);

    // Valid 3-different take succeeds
    const r4 = step(ctx, "p2", {
      type: "TAKE_GEMS",
      gems: { diamond: 1, sapphire: 1, ruby: 1 },
    });
    expect(r4.success).toBe(true);
    expect(ctx.state.players.p2.tokens.diamond).toBe(1);
    expect(ctx.state.players.p2.tokens.sapphire).toBe(1);
    expect(ctx.state.players.p2.tokens.ruby).toBe(1);
    assertTokenConservation(ctx.state, 4);
  });

  it("enforces the 10-gem hand limit with explicit DISCARD_GEMS phase", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سلمى");
    const ctx = createCtx([p1, p2], { targetPlayers: 2, botFill: false });

    // Give p1 9 tokens directly (adjust bank to conserve total)
    ctx.state.players.p1.tokens = {
      diamond: 2,
      sapphire: 2,
      emerald: 2,
      ruby: 2,
      onyx: 1,
      gold: 0,
    };
    ctx.state.bank = {
      diamond: 2,
      sapphire: 2,
      emerald: 2,
      ruby: 2,
      onyx: 3,
      gold: 5,
    };

    // p1 takes 3 distinct -> now has 12 tokens -> enters DISCARD phase with mustDiscardCount = 2
    const takeRes = step(ctx, "p1", {
      type: "TAKE_GEMS",
      gems: { diamond: 1, sapphire: 1, onyx: 1 },
    });
    expect(takeRes.success).toBe(true);
    expect(ctx.state.phase).toBe("DISCARD");
    expect(ctx.state.mustDiscardCount).toBe(2);
    expect(ctx.state.turnOrder[ctx.state.activePlayerIndex]).toBe("p1");

    // Trying to discard only 1 gem fails
    const badDiscard = step(ctx, "p1", {
      type: "DISCARD_GEMS",
      gems: { diamond: 1 },
    });
    expect(badDiscard.success).toBe(false);

    // Discarding exact 2 gems succeeds, returns them to bank, and advances turn to p2
    const okDiscard = step(ctx, "p1", {
      type: "DISCARD_GEMS",
      gems: { diamond: 1, ruby: 1 },
    });
    expect(okDiscard.success).toBe(true);
    expect(ctx.state.phase).toBe("PLAYING");
    expect(getTotalTokens(ctx.state.players.p1.tokens)).toBe(10);
    expect(ctx.state.turnOrder[ctx.state.activePlayerIndex]).toBe("p2");
    assertTokenConservation(ctx.state, 4);
  });

  it("applies permanent discounts + wild gold jokers accurately on BUY_CARD", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سلمى");
    const ctx = createCtx([p1, p2], { targetPlayers: 2, botFill: false });

    // Place a known test card in market[2][0] costing 3 ruby, 2 sapphire, granting emerald bonus & 2 pts
    ctx.state.market[2][0] = {
      id: "test_card_buy",
      tier: 2,
      bonus: "emerald",
      points: 2,
      cost: { ruby: 3, sapphire: 2 },
      titleAr: "كنز اختباري",
    };

    // Player has 1 ruby permanent discount, 1 ruby token, 1 sapphire token, 2 gold jokers
    // Net cost: ruby = 3-1 = 2 (have 1 -> need 1 gold), sapphire = 2-0 = 2 (have 1 -> need 1 gold) -> total 2 gold!
    ctx.state.players.p1.discounts.ruby = 1;
    ctx.state.players.p1.tokens = {
      diamond: 0,
      sapphire: 1,
      emerald: 0,
      ruby: 1,
      onyx: 0,
      gold: 2,
    };
    ctx.state.bank = {
      diamond: 4,
      sapphire: 3,
      emerald: 4,
      ruby: 3,
      onyx: 4,
      gold: 3,
    };

    const payInfo = computeCardPayment(ctx.state.players.p1, ctx.state.market[2][0]!);
    expect(payInfo.canAfford).toBe(true);
    expect(payInfo.goldNeeded).toBe(2);

    const buyRes = step(ctx, "p1", { type: "BUY_CARD", cardId: "test_card_buy" });
    expect(buyRes.success).toBe(true);
    expect(ctx.state.players.p1.points).toBe(2);
    expect(ctx.state.players.p1.discounts.emerald).toBe(1);
    expect(ctx.state.players.p1.tokens.ruby).toBe(0);
    expect(ctx.state.players.p1.tokens.sapphire).toBe(0);
    expect(ctx.state.players.p1.tokens.gold).toBe(0);
    // Tokens returned to bank + market replenished
    expect(ctx.state.bank.gold).toBe(5);
    expect(ctx.state.market[2][0]?.id).not.toBe("test_card_buy");
    assertTokenConservation(ctx.state, 4);
  });

  it("enforces max 3 reserved cards and awards gold jokers on RESERVE_CARD", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سلمى");
    const ctx = createCtx([p1, p2], { targetPlayers: 2, botFill: false });

    // Reserve 3 cards across 3 turns for p1 (p2 takes 1 gem between turns)
    for (let i = 0; i < 3; i++) {
      const targetId = ctx.state.market[1][0]!.id;
      const r = step(ctx, "p1", { type: "RESERVE_CARD", cardId: targetId });
      expect(r.success).toBe(true);
      const rOpp = step(ctx, "p2", {
        type: "TAKE_GEMS",
        gems: { diamond: 1 },
      });
      expect(rOpp.success).toBe(true);
    }

    expect(ctx.state.players.p1.reserved).toHaveLength(3);
    expect(ctx.state.players.p1.tokens.gold).toBe(3);
    expect(ctx.state.bank.gold).toBe(2);

    // 4th reserve MUST FAIL
    const failRes = step(ctx, "p1", {
      type: "RESERVE_CARD",
      cardId: ctx.state.market[1][0]!.id,
    });
    expect(failRes.success).toBe(false);
    assertTokenConservation(ctx.state, 4);
  });

  it("automatically awards a Royal Patron (+3 pts) when discounts meet requirements", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سلمى");
    const ctx = createCtx([p1, p2], { targetPlayers: 2, botFill: false });

    ctx.state.nobles = [
      {
        id: "noble_test",
        nameAr: "الشريف الاختباري",
        titleAr: "سيد السوق",
        points: 3,
        requirement: { diamond: 4, sapphire: 4 },
        accentHex: "#60a5fa",
      },
    ];
    ctx.state.players.p1.discounts = {
      diamond: 4,
      sapphire: 3,
      emerald: 0,
      ruby: 0,
      onyx: 0,
    };
    ctx.state.market[1][0] = {
      id: "free_sapphire_card",
      tier: 1,
      bonus: "sapphire",
      points: 1,
      cost: { diamond: 2 }, // Covered by p1's 4 diamond discounts!
      titleAr: "بطاقة مجانية بالتخفيض",
    };

    const res = step(ctx, "p1", {
      type: "BUY_CARD",
      cardId: "free_sapphire_card",
    });
    expect(res.success).toBe(true);
    // 1 pt from card + 3 pts from automatic Royal Patron visit = 4 pts!
    expect(ctx.state.players.p1.points).toBe(4);
    expect(ctx.state.players.p1.nobles).toHaveLength(1);
    expect(ctx.state.nobles).toHaveLength(0);
    expect(ctx.state.lastEvent.nobleId).toBe("noble_test");
  });

  it("plays out equal-turns final round and resolves ties by fewest purchased cards", () => {
    const p1 = makePlayer("p1", "أمين", true);
    const p2 = makePlayer("p2", "سلمى");
    const ctx = createCtx([p1, p2], {
      targetPlayers: 2,
      targetPoints: 15,
      botFill: false,
    });

    // p1 has 14 pts with 6 purchased cards; p2 has 13 pts with 4 purchased cards
    ctx.state.players.p1.points = 14;
    ctx.state.players.p1.purchased = KENZ_TIER_1_DECK.slice(0, 6);
    ctx.state.players.p1.discounts.diamond = 5;

    ctx.state.players.p2.points = 13;
    ctx.state.players.p2.purchased = KENZ_TIER_1_DECK.slice(6, 10);
    ctx.state.players.p2.discounts.emerald = 5;

    // Give p1 a 1-pt affordable card (-> 15 pts, 7 cards)
    ctx.state.market[1][0] = {
      id: "p1_trigger",
      tier: 1,
      bonus: "diamond",
      points: 1,
      cost: { diamond: 2 },
      titleAr: "إطلاق النهاية",
    };
    // Give p2 a 2-pt affordable card (-> 15 pts, 5 cards -> WINS TIEBREAKER!)
    ctx.state.market[2][0] = {
      id: "p2_comeback",
      tier: 2,
      bonus: "emerald",
      points: 2,
      cost: { emerald: 3 },
      titleAr: "العودة الملكية",
    };

    // p1 hits 15 pts on turn 1 of round -> finalRoundTriggered=true, NOT finished yet!
    const r1 = step(ctx, "p1", { type: "BUY_CARD", cardId: "p1_trigger" });
    expect(r1.success).toBe(true);
    expect(ctx.state.finalRoundTriggered).toBe(true);
    expect(ctx.state.phase).toBe("PLAYING");
    expect(ctx.state.turnOrder[ctx.state.activePlayerIndex]).toBe("p2");

    // p2 takes their equal final turn, hits 15 pts with ONLY 5 purchased cards vs p1's 7!
    const r2 = step(ctx, "p2", { type: "BUY_CARD", cardId: "p2_comeback" });
    expect(r2.success).toBe(true);
    expect(ctx.state.phase).toBe("FINISHED");
    expect(ctx.state.winnerId).toBe("p2");

    const endResult = Kenz3DEngine.checkFinished(ctx);
    expect(endResult?.isFinished).toBe(true);
    expect(endResult?.winner?.players).toEqual(["p2"]);
  });

  it("completes full 2P SMART and 4P GRANDMASTER bot-vs-bot matches to FINISHED & supports REMATCH", () => {
    // 1. 2P SMART bot match
    const host = makePlayer("host", "بوت 0", true);
    const ctx2 = createCtx([host], {
      targetPlayers: 2,
      targetPoints: 12,
      botFill: true,
      botDifficulty: "SMART",
      seed: 424242,
    });
    // Mark host as bot too for full autonomous simulation
    ctx2.state.players.host.isBot = true;

    let guard = 0;
    while (ctx2.state.phase !== "FINISHED" && guard < 400) {
      const r = step(ctx2, "host", { type: "BOT_STEP" });
      expect(r.success).toBe(true);
      assertTokenConservation(ctx2.state, 4);
      guard += 1;
    }
    expect(ctx2.state.phase).toBe("FINISHED");
    expect(ctx2.state.winnerId).toBeTruthy();
    expect(ctx2.state.finalStandings[0].points).toBeGreaterThanOrEqual(12);

    // 2. 4P GRANDMASTER bot match to 15 pts
    const ctx4 = createCtx([host], {
      targetPlayers: 4,
      targetPoints: 15,
      botFill: true,
      botDifficulty: "GRANDMASTER",
      seed: 987654,
    });
    ctx4.state.players.host.isBot = true;

    let guard4 = 0;
    while (ctx4.state.phase !== "FINISHED" && guard4 < 600) {
      const r = step(ctx4, "host", { type: "BOT_STEP" });
      expect(r.success).toBe(true);
      assertTokenConservation(ctx4.state, 7);
      guard4 += 1;
    }
    expect(ctx4.state.phase).toBe("FINISHED");
    expect(ctx4.state.winnerId).toBeTruthy();
    expect(ctx4.state.finalStandings).toHaveLength(4);
    expect(ctx4.state.finalStandings[0].points).toBeGreaterThanOrEqual(15);

    // 3. Test public & private views shape
    const pubView = Kenz3DEngine.getPublicView(ctx4);
    expect(pubView.gameId).toBe("kenz3d");
    expect(pubView.phase).toBe("FINISHED");
    const privView = Kenz3DEngine.getPlayerView(ctx4, "host");
    expect(privView.allowedActions).toContain("REMATCH");

    // 4. REMATCH resets cleanly
    const rematchRes = step(ctx4, "host", { type: "REMATCH" });
    expect(rematchRes.success).toBe(true);
    expect(ctx4.state.phase).toBe("PLAYING");
    expect(ctx4.state.roundNumber).toBe(1);
    expect(ctx4.state.winnerId).toBeNull();
    expect(ctx4.state.bank.gold).toBe(5);
    assertTokenConservation(ctx4.state, 7);
  });
});
