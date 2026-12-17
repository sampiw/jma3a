import { describe, it, expect } from "vitest";
import { idle } from "../app/dar-lghoula/types";
import { ceremony, combat } from "../app/dar-night/wedding/game";
import { weddingState } from "../app/dar-night/wedding/state";
import { lines, durations } from "../app/dar-night/wedding/words";
import { existsSync } from "node:fs";
function arrive() {
  const game = ceremony(),
    pair = [idle(), idle()];
  pair[0].y = -1;
  pair[1].y = -1;
  game.advance(2.84, pair);
  pair[0].y = pair[1].y = 0;
  game.advance(15.6, pair);
  expect(game.state.phase).toBe("change");
  game.advance(4.45 + durations.turn, pair);
  expect(game.state.phase).toBe("guests");
  return { game, pair };
}
describe("Wedding co-op", () => {
  it("keeps the first chapter pact and each player's gifts in a shared full run", () => {
    const game = ceremony([0, 1], true),
      pair = [idle(), idle()];
    const s = game.state,
      seen = new Set<string>(),
      voices = new Set<string>();
    for (let n = 0; n < 2400 && s.phase !== "win" && s.phase !== "loss"; n++) {
      seen.add(s.phase);
      voices.add(s.line);
      pair.forEach((a, i) => {
        a.y = n < 27 ? -1 : 0;
        if (s.phase === "gift") a.pick = i;
        if (combat(s.phase)) {
          const h = s.heroes[i],
            b = s.heroes[1 - i];
          const distance = (e: { x: number; y: number }) =>
            Math.hypot(e.x - h.x, e.y - h.y);
          const nearest = [...s.enemies].sort(
            (l, r) => distance(l) - distance(r),
          )[0];
          const shelter = s.enemies.find((e) => e.tell > 0 && e.move === 2);
          const dest = !b.hp ? b : shelter || nearest,
            d = distance(dest);
          a.x = 0;
          if (d > (dest === nearest ? 3.3 : 1.3)) {
            a.x = (dest.x - h.x) / d;
            a.y = (dest.y - h.y) / d;
          }
          if (
            s.enemies.some(
              (e) =>
                e.tell > 0 &&
                e.tell < 0.32 &&
                e.move !== 2 &&
                Math.hypot(e.tx - h.x, e.ty - h.y) < e.radius,
            ) ||
            s.trail.some((p) => p.delay < 0.32 && distance(p) < 1.6)
          ) {
            a.x = h.x > 0 ? -1 : 1;
            a.y = h.y > 0 ? -0.55 : 0.55;
            if (!h.cd) a.dash++;
          }
          if (n % 4 === 0) a.attack++;
          if (n % 10 === 0) a.skill++;
          if (h.power === 100) a.special++;
        }
      });
      game.advance(0.1, pair);
      if (n % 15 === 0) {
        const data = JSON.stringify(s);
        expect(data.length).toBeLessThan(17500);
        expect(weddingState.safeParse(JSON.parse(data)).success).toBe(true);
      }
    }
    expect([...seen]).toEqual([
      "hall",
      "change",
      "guests",
      "wave",
      "release",
      "gift",
      "entrance",
      "bride",
    ]);
    expect(s.heroes.map((p) => p.artifact)).toEqual([0, 1]);
    expect(voices.has("memory")).toBe(true);
    expect(s.rage).toBe(true);
    expect(s.phase).toBe("win");
    expect(s.line).toBe("saved");
    game.advance(durations.saved + 1.9, pair);
    expect(s.line).toBe("next");
  });
  it("repeated packets never repeat an attack, and a different player can detonate a mark", () => {
    const { game, pair } = arrive();
    const a = game.state.heroes[0],
      b = game.state.heroes[1];
    a.y = 1.2;
    b.x = a.x + 0.1;
    b.y = a.y;
    pair[0].skill++;
    game.advance(0.02, pair);
    expect(
      game.state.enemies.filter((e) => e.markedBy === 0).map((e) => e.id),
    ).toEqual([1, 3]);
    pair[1].attack++;
    game.advance(0.04, pair);
    expect(game.state.combos).toBe(0);
    game.advance(0.15, pair);
    expect(game.state.combos).toBe(1);
    const hp = game.state.enemies.map((e) => e.hp);
    game.advance(0.75, pair);
    expect(game.state.enemies.map((e) => e.hp)).toEqual(hp);
  });
  it.each([2, 3, 4, 5, 7])(
    "standing still and spamming at %i ticks cannot win",
    (rate) => {
      const { game, pair } = arrive();
      for (
        let n = 0;
        n < 1600 && game.state.phase !== "loss" && game.state.phase !== "win";
        n++
      ) {
        for (const a of pair) {
          if (n % rate === 0) {
            a.attack++;
            a.skill++;
            a.special++;
          }
          if (game.state.phase === "gift") a.pick = 2;
        }
        game.advance(0.1, pair);
      }
      expect(game.state.phase).toBe("loss");
    },
  );
  it("prevents attacks across the full hall and delays the upgrade sheet", () => {
    const { game, pair } = arrive(),
      s = game.state;
    s.enemies = s.enemies.slice(0, 1);
    const far = s.enemies[0];
    far.y = -8;
    pair[0].attack++;
    pair[0].skill++;
    game.advance(0.4, pair);
    expect(far.hp).toBe(far.life);
    s.phase = "wave";
    far.hp = 0;
    game.advance(0.1, pair);
    expect(s.phase).toBe("release");
    game.advance(3.4, pair);
    expect(s.phase).toBe("release");
    game.advance(0.2, pair);
    expect(s.phase).toBe("gift");
  });
  it("requires both replay votes, then starts the first fight once", () => {
    const game = ceremony(),
      pair = [idle(), idle()];
    pair[0].y = -1;
    game.advance(2.85, pair);
    pair[0].y = 0;
    game.advance(15.55, pair);
    pair[0].held = true;
    game.advance(0.6, pair);
    expect(game.state.phase).toBe("change");
    pair[1].held = true;
    game.advance(0.05, pair);
    expect(game.state.phase).toBe("guests");
    expect(game.state.enemies).toHaveLength(4);
  });
  it("makes crossing the golden circle break the bride's shield", () => {
    const { game, pair } = arrive();
    const s = game.state;
    s.phase = "entrance";
    s.age = 10;
    game.advance(0.03, pair);
    const boss = s.enemies[0];
    boss.hp = 5000;
    game.advance(0.05, pair);
    expect(s.veil).toBe(true);
    const h = s.heroes[0];
    const dist = Math.hypot(h.x - boss.x, h.y - boss.y);
    expect(dist).toBeGreaterThan(3.15);
    s.enemies = [boss];
    h.x = boss.x;
    h.y = boss.y + 4;
    pair[0].attack++;
    game.advance(0.25, pair);
    expect(boss.hp).toBe(5000);
    pair[0].y = -1;
    game.advance(0.48, pair);
    expect(s.veil).toBe(false);
    expect(boss.stun).toBeGreaterThan(0);
  });
  it("revives a nearby partner and ends the run if both fall", () => {
    const { game, pair } = arrive();
    const [a, b] = game.state.heroes;
    a.hp = 0;
    b.x = a.x;
    b.y = a.y;
    game.advance(2.25, pair);
    expect(a.hp).toBe(53);
    expect(a.shield).toBeGreaterThan(1);
    a.hp = b.hp = 0;
    game.advance(0.1, pair);
    expect(game.state.phase).toBe("loss");
  });
  it("rejects unsupported role IDs and invalid dialogue in network data", () => {
    const { state: s } = ceremony();
    expect(weddingState.safeParse({ ...s, line: "unknown" }).success).toBe(
      false,
    );
    s.heroes[1].role = 4;
    expect(weddingState.safeParse(s).success).toBe(false);
  });
  it("includes local Darija recordings and timing for each line", () => {
    for (const k of Object.keys(lines) as (keyof typeof lines)[]) {
      expect(existsSync("public/dar-night/wedding/" + k + ".mp3")).toBe(true);
      expect(durations[k]).toBeGreaterThan(1);
    }
  });
});
