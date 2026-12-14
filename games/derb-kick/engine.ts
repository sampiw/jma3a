import type { GameDefinition } from "../registry";
import { kickoff, legal, shoot, winner, type Match, type Shot } from "./physics";

export type KickAction = { type: "KICK"; match: string; move: number; shot: Shot };
export type Duel = {
  id: string;
  state: Match;
  seats: string[];
  last?: Shot;
};

export const DerbKick: GameDefinition<Duel, KickAction> = {
  id: "derb-kick",
  slug: "derb-kick",
  version: 1,
  displayNameKey: "derb-kick",
  shortDescriptionKey: "derb-kick",
  minPlayers: 2,
  maxPlayers: 2,
  capabilities: ["MULTI_PHONE", "SCORES"],
  defaultSettings: {},
  validateSetup(players) {
    if (players.length !== 2 || players[0].deviceSessionId === players[1].deviceSessionId)
      return { isValid: false, errors: ["خاص جوج لاعبين، كل واحد بتليفونو."] };
    return { isValid: true };
  },
  createInitialState(players) {
    return { id: crypto.randomUUID(), state: kickoff(), seats: players.map(p => p.id) };
  },
  start(ctx) {
    return { success: true, newState: ctx.state, newPhase: "PLAY" };
  },
  handleAction(ctx, actor, action) {
    const { state, seats, id } = ctx.state;
    if (action.type !== "KICK" || action.match !== id || action.move !== state.moves ||
        seats[state.turn] !== actor || !legal(state, action.shot)) {
      return { success: false, newState: ctx.state, newPhase: ctx.phase, error: "تبدل الدور، عاود شوف التيران." };
    }
    const { piece, x, y, turbo } = action.shot;
    const last = { piece, x, y, turbo };
    const { next } = shoot(state, last, false);
    return {
      success: true, newState: { id, seats, state: next, last },
      newPhase: winner(next) === null ? "PLAY" : "FINISHED",
    };
  },
  getPublicView(ctx) {
    return { gameId: this.id, phase: ctx.phase, round: ctx.round, stateVersion: ctx.stateVersion,
      publicData: { duel: ctx.state } };
  },
  getPlayerView(ctx, playerId) {
    const { seats, state } = ctx.state;
    return { playerId, isHost: playerId === seats[0], privateData: {},
      allowedActions: seats[state.turn] === playerId && winner(state) === null ? ["KICK"] : [] };
  },
  checkFinished(ctx) {
    const team = winner(ctx.state.state);
    if (team === null) return null;
    return { isFinished: true, winner: { players: [ctx.state.seats[team]], summary: "ربح الماتش!" } };
  },
};
