import { describe, expect, it, vi } from "vitest";
import { chooseShot } from "@/games/derb-kick/bot";
import { H, W, kickoff, legal, shoot, winner, type Shot } from "@/games/derb-kick/physics";
import { RoomStore } from "@/lib/rooms/store";
import type { Duel } from "@/games/derb-kick/engine";

// Keep an isolated, in-memory room even in a checkout with production KV settings.
vi.mock("@upstash/redis", () => ({
  Redis: class {
    private data = new Map<string,unknown>();
    set(key:string,value:unknown) { this.data.set(key, structuredClone(value)); }
    get(key:string) { return structuredClone(this.data.get(key)); }
    eval(_:string, [key,version]:string[], [value,prev,next]:string[]) {
      if (String(this.get(version)) !== prev) return 0;
      this.set(key,JSON.parse(value)); this.set(version,next); return 1;
    }
  },
}));

const strike = { piece:1, turbo:false, x:.1, y:-Math.sqrt(.99) };
describe("Derb Kick", () => {
  it("shares deterministic rebounds and scoring between playback and the server", () => {
    const start = kickoff();
    const film = shoot(start,strike);
    expect(film.impacts[0].kind).toBe("kick");
    expect(film.goal).toBe(0);
    expect(film.next.score).toEqual([1,0]);
    expect(film.next.turn).toBe(1);
    expect(film.next.board).toEqual(kickoff(1).board);
    const reply = shoot(film.next,{...strike, piece:5, x:-strike.x, y:-strike.y});
    expect(reply.next.board).not.toEqual(start.board);
    expect(shoot(reply.next,strike).goal).not.toBe(0);
    expect(start).toEqual(kickoff());
    expect(shoot(start,strike,false).next).toEqual(film.next);
    const rebound = shoot(start,{piece:2,turbo:false,x:-1,y:0});
    expect(rebound.impacts[0].kind).toBe("rail");
    expect(rebound.goal).toBeNull();
    expect(rebound.next.turn).toBe(1);
  });

  it("scores own goals for the opponent and ends at three", () => {
    const state = kickoff();
    state.board[1] = {x:130,y:380};
    state.board[0] = {x:130,y:451};
    state.score[1] = 2;
    const f = shoot(state,{...strike,x:0,y:1});
    expect(f.goal).toBe(1);
    expect(f.next.turn).toBe(0);
    expect(winner(f.next)).toBe(1);
    expect(legal(f.next,strike)).toBe(false);
  });

  it("enforces one turbo per side and rejects illegal gestures", () => {
    const turbo = {...strike,turbo:true};
    const next = shoot(kickoff(),turbo).next;
    expect(next.turbo).toEqual([false,true]);
    expect(legal({...next,turn:0},turbo)).toBe(false);
    for (const edit of [{piece:0},{piece:9},{piece:5},{x:NaN},{x:"1"},{y:-2},{x:0,y:0},{piece:2.5},{turbo:1}])
      expect(legal(kickoff(),{...strike,...edit} as Shot)).toBe(false);
  });

  it("keeps the ball and pieces in bounds across all three AI levels", () => {
    let seed = 214;
    const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (const level of [0,1,2] as const) {
      let state = kickoff();
      while (winner(state) === null && state.moves < 90) {
        const shot = chooseShot(state,level,rng);
        expect(legal(state,shot)).toBe(true);
        const f = shoot(state,shot);
        expect(f.next).toEqual(shoot(state,shot,false).next);
        state = f.next;
        for (const b of state.board) expect(b.x >= 0 && b.x <= W && b.y >= 0 && b.y <= H).toBe(true);
      }
      expect(winner(state)).not.toBeNull();
    }
  });

  it("allows two devices, resyncs a guest and rejects host impersonation and stale moves", async () => {
    const store = new RoomStore();
    const {room} = await store.createRoom("Red","derb-kick","MULTI_PHONE","darija","a");
    const code = room.code;
    expect((await store.startGame(code,"a")).success).toBe(false);
    expect((await store.addLocalPlayer(code,"a","Extra")).success).toBe(false);
    const guest = await store.joinRoom(code,"Blue","b");
    expect(guest.success).toBe(true);
    expect((await store.joinRoom(code,"Third","c")).success).toBe(false);
    expect((await store.startGame(code,"a")).success).toBe(true);
    expect((await store.startGame(code,"a")).success).toBe(false);
    const view = async () => (await store.getAuthorizedState(code,"b"))!.room.gameView!.publicData.duel as Duel;
    const action = {type:"KICK",match:(await view()).id,move:0,shot:strike};
    expect((await store.dispatchAction(code,"b",action)).success).toBe(false);
    expect((await store.dispatchAction(code,"a",action)).success).toBe(true);
    const reply = {...action,move:1,shot:{piece:5,turbo:false,x:-strike.x,y:-strike.y}};
    expect((await store.dispatchAction(code,"a",reply,guest.player!.id)).success).toBe(false);
    expect((await store.joinRoom(code,"Blue","b")).success).toBe(true);
    expect((await view()).state.score).toEqual([1,0]);
    expect((await store.dispatchAction(code,"b",reply)).success).toBe(true);
    expect((await store.dispatchAction(code,"a",action)).success).toBe(false);
    expect((await view()).state.score).toEqual([1,1]);
  });
});
