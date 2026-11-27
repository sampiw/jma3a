import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as livePost } from "@/app/api/rooms/[code]/live/route";
import { createSurvivalWaveBots } from "@/games/carbon3d/ai";
import {
  ARENA_HALF,
  ARENA_JUMP_PADS,
  CORE_PLATFORM_HEIGHT,
  createInitialBarrels,
  HARDPOINT_ZONES,
  raycastArenaWorld,
  resolveArenaMovement,
  sampleArenaGroundHeight,
} from "@/games/carbon3d/arenaLayout";
import { Carbon3DEngine, hotJoinSplatPlayer } from "@/games/carbon3d/engine";
import { SplatGameState, SplatSettings } from "@/games/splat3d/types";
import { GameContext } from "@/games/registry";
import { roomStore } from "@/lib/rooms/store";
import { Player } from "@/lib/types";

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    roomId: "JM-SPLAT",
    nickname: `Player_${i + 1}`,
    normalizedNickname: `player_${i + 1}`,
    status: "ACTIVE",
    joinedAt: Date.now(),
    avatarSeed: `avatar_${(i % 8) + 1}`,
    isHost: i === 0,
    deviceSessionId: `sess_${i + 1}`,
    isOnline: true,
  }));
}

function makeCtx(
  players: Player[],
  state: SplatGameState,
  settings: SplatSettings = Carbon3DEngine.defaultSettings
): GameContext<SplatGameState, SplatSettings> {
  return {
    roomId: "JM-SPLAT",
    players,
    state,
    settings,
    round: state.round,
    phase: state.phase,
    stateVersion: 1,
  };
}

describe("Unified Carbon3D -> Splat 3D Medina Paintball Engine & Live Relay", () => {
  it("delegates Carbon3DEngine to Splat3DEngine with balanced 3v3 bots and 1-8 player cap", () => {
    const solo = makePlayers(1);
    expect(Carbon3DEngine.id).toBe("carbon3d");
    expect(Carbon3DEngine.validateSetup(solo, Carbon3DEngine.defaultSettings).isValid).toBe(true);

    // 1-player Solo spawns 5 bots (2 friendly + 3 enemy = balanced 3v3)
    const soloState = Carbon3DEngine.createInitialState(solo, Carbon3DEngine.defaultSettings);
    const soloUnits = Object.values(soloState.units);
    expect(soloUnits.some((u) => u.id === "p1" && !u.isBot)).toBe(true);
    expect(soloUnits.filter((u) => u.isBot).length).toBe(5);
    expect(soloUnits.filter((u) => u.team === "cyan").length).toBe(3);
    expect(soloUnits.filter((u) => u.team === "coral").length).toBe(3);

    // 2 humans with botCount=0 yields pure PvP
    const duo = makePlayers(2);
    const pvpState = Carbon3DEngine.createInitialState(duo, {
      ...Carbon3DEngine.defaultSettings,
      botCount: 0,
    });
    const pvpUnits = Object.values(pvpState.units);
    expect(pvpUnits.filter((u) => !u.isBot).length).toBe(2);
    expect(pvpUnits.filter((u) => u.isBot).length).toBe(0);

    expect(Carbon3DEngine.validateSetup(makePlayers(8), Carbon3DEngine.defaultSettings).isValid).toBe(true);
    expect(Carbon3DEngine.validateSetup(makePlayers(9), Carbon3DEngine.defaultSettings).isValid).toBe(false);
  });

  it("handles UPDATE_SETTINGS, SYNC_CHECKPOINT, RECORD_SCORE, END_MATCH, and REMATCH cleanly", () => {
    const players = makePlayers(2);
    let state = Carbon3DEngine.createInitialState(players, Carbon3DEngine.defaultSettings);

    const cfgRes = Carbon3DEngine.handleAction(makeCtx(players, state), "p1", {
      type: "UPDATE_SETTINGS",
      settings: { mode: "TEAM_SPLAT", targetScore: 50, matchDurationSec: 240 },
    });
    expect(cfgRes.success).toBe(true);
    state = cfgRes.newState;
    expect(state.mode).toBe("TEAM_SPLAT");
    expect(state.settings.targetScore).toBe(50);

    const scoreRes = Carbon3DEngine.handleAction(makeCtx(players, state), "p1", {
      type: "RECORD_SCORE",
      playerId: "p1",
      team: state.units["p1"].team,
      points: 3,
      isTag: true,
      victimId: "p2",
      weapon: "MARKER",
    });
    expect(scoreRes.success).toBe(true);
    state = scoreRes.newState;
    expect(state.units["p1"].tags).toBe(1);

    const cpRes = Carbon3DEngine.handleAction(makeCtx(players, state), "p1", {
      type: "SYNC_CHECKPOINT",
      teamScores: { cyan: 24, coral: 18 },
      beaconOwner: "cyan",
      beaconProgress: 100,
    });
    expect(cpRes.success).toBe(true);
    state = cpRes.newState;
    expect(state.teamScores.cyan).toBe(24);
    expect(state.beaconOwner).toBe("cyan");

    const finRes = Carbon3DEngine.handleAction(makeCtx(players, state), "p1", {
      type: "END_MATCH",
      teamScores: { cyan: 60, coral: 42 },
      winnerTeam: "cyan",
    });
    expect(finRes.newPhase).toBe("GAME_OVER");

    const endCheck = Carbon3DEngine.checkFinished(makeCtx(players, finRes.newState));
    expect(endCheck?.isFinished).toBe(true);
    expect(endCheck?.winner?.team).toBe("cyan");

    const rematchRes = Carbon3DEngine.handleAction(makeCtx(players, finRes.newState), "p1", {
      type: "REMATCH",
    });
    expect(rematchRes.newPhase).toBe("PLAYING");
    expect(rematchRes.newState.round).toBeGreaterThan(finRes.newState.round);
  });

  it("supports hot-join balancing and bot pruning via hotJoinSplatPlayer and RoomStore", async () => {
    const { room } = await roomStore.createRoom(
      "PC_Host",
      "carbon3d",
      "MULTI_PHONE",
      "darija",
      "tok_pc_host_1"
    );

    const startRes = await roomStore.startGame(room.code, "tok_pc_host_1");
    expect(startRes.success).toBe(true);

    const activeRoom = await roomStore.getRoom(room.code);
    const session = await roomStore.getSession(activeRoom!.activeSessionId!);
    expect(Object.keys(session!.state.units).length).toBe(6);

    // Late joiner joins active room
    const joinRes = await roomStore.joinRoom(room.code, "Phone_Player", "tok_phone_2");
    expect(joinRes.success).toBe(true);
    expect(joinRes.player?.id).toBeTruthy();

    // Hot-join helper balances team and prunes a bot so total stays 6 (3v3)
    const afterHotJoin = hotJoinSplatPlayer(session!.state, joinRes.player!);
    expect(afterHotJoin.units[joinRes.player!.id]).toBeTruthy();
    expect(Object.keys(afterHotJoin.units).length).toBe(6);
    expect(Object.values(afterHotJoin.units).filter((u) => !u.isBot).length).toBe(2);
  }, 30000);

  it("retains legacy arenaLayout geometry helpers intact", () => {
    expect(ARENA_HALF).toBe(84);
    expect(HARDPOINT_ZONES.length).toBe(5);
    expect(ARENA_JUMP_PADS.length).toBe(4);
    expect(createInitialBarrels().length).toBeGreaterThanOrEqual(14);
    expect(sampleArenaGroundHeight(0, 0, CORE_PLATFORM_HEIGHT)).toBeCloseTo(1.8);
    expect(resolveArenaMovement(96, 0, 0).x).toBeLessThan(84);
    expect(raycastArenaWorld(-40.0, 1.2, -18.0, 0, 0, 1, 10)).not.toBeNull();
    expect(createSurvivalWaveBots(3, 2).some((b) => b.archetype === "BOSS_MECH")).toBe(true);
  });

  it("relays coalesced 3D states & discrete weapon events across peers via /api/rooms/[code]/live", async () => {
    const code = `JMLV${Date.now().toString(36).toUpperCase()}`;
    const topic = `splat3d:${code}`;

    const postRelay = async (body: Record<string, unknown>) => {
      const req = new NextRequest(`http://localhost:3000/api/rooms/${code}/live`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, ...body }),
      });
      const res = await livePost(req, { params: Promise.resolve({ code }) });
      return (await res.json()) as {
        ok: boolean;
        states: Array<{ key: string; senderId: string; event: string; payload: any }>;
        events: Array<{ seq: number; id: string; senderId: string; event: string; payload: any }>;
        maxSeq: number;
      };
    };

    const initPc = await postRelay({ senderId: "peer_pc", sinceSeq: -1 });
    const initPhone = await postRelay({ senderId: "peer_phone", sinceSeq: -1 });
    expect(initPc.ok).toBe(true);
    expect(initPhone.ok).toBe(true);

    const pcSend = await postRelay({
      senderId: "peer_pc",
      sinceSeq: initPc.maxSeq,
      states: {
        "pos:p_pc": {
          event: "pos",
          payload: { id: "p_pc", x: 2.4, y: 1.6, z: -1.5, yaw: 0.8 },
        },
      },
      events: [
        {
          id: "shot_1",
          event: "shot",
          payload: { shooterId: "p_pc", weapon: "MARKER" },
        },
      ],
    });
    expect(pcSend.ok).toBe(true);
    expect(pcSend.states.some((s) => s.senderId === "peer_pc")).toBe(false);
    expect(pcSend.events.some((e) => e.senderId === "peer_pc")).toBe(false);

    const phonePoll = await postRelay({
      senderId: "peer_phone",
      sinceSeq: initPhone.maxSeq,
    });
    expect(phonePoll.ok).toBe(true);
    expect(phonePoll.states.some((s) => s.key === "pos:p_pc" && s.payload.y === 1.6)).toBe(true);
    expect(phonePoll.events.some((e) => e.id === "shot_1" && e.event === "shot")).toBe(true);
  }, 30000);
});
