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
  game.advance(7.25, pair);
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
          if (n % 4 === 0) a.attack++;
          if (n % 69 === 0) a.skill++;
          if (s.heroes[i].power === 100) a.special++;
          if (n % 23 === 1) a.dash++;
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
    pair[0].skill++;
    game.advance(0.02, pair);
    expect(game.state.enemies.every((e) => e.markedBy === 0)).toBe(true);
    pair[1].attack++;
    game.advance(0.04, pair);
    expect(game.state.combos).toBe(1);
    const hp = game.state.enemies.map((e) => e.hp);
    game.advance(0.75, pair);
    expect(game.state.enemies.map((e) => e.hp)).toEqual(hp);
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
