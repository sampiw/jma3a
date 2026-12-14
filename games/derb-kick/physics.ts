export type Team = 0 | 1;
export type Point = { x: number; y: number };
export type Shot = Point & { piece: number; turbo: boolean };
export interface Match {
  board: Point[];
  score: [number, number];
  turbo: [boolean, boolean];
  turn: Team;
  moves: number;
}
export interface Impact extends Point {
  kind: "rail" | "hit" | "kick" | "post";
  speed: number;
  frame: number;
}
export interface Film {
  frames: Point[][];
  impacts: Impact[];
  goal: Team | null;
  bank: boolean;
  next: Match;
}

// World coordinates are independent of phone size. Index 0 is always the ball.
export const W = 360, H = 536, GOAL = 148, R = 20, BALL = 12, TARGET = 3;
export const FPS = 90;
export const leftPost = (W - GOAL) / 2;
export const CORNER = 36;
export const other = (team: Team): Team => team === 0 ? 1 : 0;
export const teamOf = (piece: number): Team => piece <= 4 ? 0 : 1;
export const winner = (s: Match) => s.score[0] >= TARGET ? 0 : s.score[1] >= TARGET ? 1 : null;

// Let each side try the opening formation, then shift the strikers and
// narrow the defence so the same gesture cannot win the whole match.
export function kickoff(turn: Team = 0, goals = 0): Match {
  const offset = [0, 0, -27, 27, -16][goals] ?? 0;
  const wings = goals >= 2 ? 102 : 73;
  const team = (side: Team) => [
    { x: side === turn ? 180 + offset : offset < 0 ? 119 : 237, y: goals === 4 ? 362 : 347 },
    { x: wings, y: 415 }, { x: W - wings, y: 415 }, { x: 180 - offset / 2, y: 496 },
  ].map(p => side === 0 ? p : { x: W - p.x, y: H - p.y });
  return {
    board: [{ x: W / 2, y: H / 2 }, ...team(0), ...team(1)],
    turn, score: [0, 0], moves: 0, turbo: [true, true],
  };
}

export function legal(s: Match, a: Shot) {
  return winner(s) === null && Number.isInteger(a?.piece) && a.piece >= 1 && a.piece <= 8 &&
    teamOf(a.piece) === s.turn && typeof a.turbo === "boolean" && (!a.turbo || s.turbo[s.turn]) &&
    Number.isFinite(a.x) && Number.isFinite(a.y) &&
    Math.hypot(a.x, a.y) >= .08 && Math.hypot(a.x, a.y) <= 1.00001;
}

const posts = [0, H].flatMap(y => [leftPost, W - leftPost].map(x => ({ x, y })));
const position = ({ x, y }: Point) => ({ x, y });

// Two fixed substeps per animation frame keep even a boosted shot inside the
// contact radius. Clients replay the same input, the server saves only the result.
export function shoot(state: Match, shot: Shot, record = true): Film {
  const bodies = state.board.map(({ x, y }, i) => ({
    x, y, vx: 0, vy: 0, r: i ? R : BALL, invMass: i ? 1 : 2.25,
  }));
  const pace = shot.turbo ? 1510 : 1050;
  bodies[shot.piece].vx = shot.x * pace;
  bodies[shot.piece].vy = shot.y * pace;
  const frames = record ? [state.board] : [];
  const impacts: Impact[] = [];
  let goal: Team | null = null;
  let bank = false;
  const dt = 1 / (FPS * 2);
  function impact(kind: Impact["kind"], p: Point, speed: number) {
    if (record && speed > 70) impacts.push({ kind, x: p.x, y: p.y, speed, frame: frames.length });
  }
  for (let tick = 1; tick <= FPS * 7; tick++) {
    let moving = false;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const v = Math.hypot(b.vx, b.vy);
      if (!v) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const drag = i ? 220 + 1.18 * v : 125 + .87 * v;
      const k = Math.max(0, 1 - dt * drag / v);
      b.vx *= k;
      b.vy *= k;
      moving = true;
    }
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        const dx = b.x - a.x, dy = b.y - a.y, r = a.r + b.r;
        if (dx * dx + dy * dy >= r * r) continue;
        const d = Math.hypot(dx, dy) || .001;
        const nx = dx / d, ny = dy / d;
        const weight = a.invMass + b.invMass;
        const overlap = (r - d) / weight;
        a.x -= nx * overlap * a.invMass;
        a.y -= ny * overlap * a.invMass;
        b.x += nx * overlap * b.invMass;
        b.y += ny * overlap * b.invMass;
        const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (closing <= 0) continue;
        const impulse = closing * (i === 0 ? 1.94 : 1.77) / weight;
        a.vx -= impulse * nx * a.invMass;
        a.vy -= impulse * ny * a.invMass;
        b.vx += impulse * nx * b.invMass;
        b.vy += impulse * ny * b.invMass;
        impact(i ? "hit" : "kick", { x: a.x + nx * a.r, y: a.y + ny * a.r }, closing);
      }

      if (a.x < a.r || a.x > W - a.r) {
        const side = a.x < a.r ? 1 : -1;
        a.x = side === 1 ? a.r : W - a.r;
        if (side * a.vx < 0) {
          impact("rail", a, Math.abs(a.vx));
          if (!i && Math.abs(a.vx) > 70) bank = true;
          a.vx *= -.86;
        }
      }
      // Rounded corners keep the smaller ball from getting wedged beyond a player's reach.
      if ((a.x < CORNER || a.x > W-CORNER) && (a.y < CORNER || a.y > H-CORNER)) {
        const cx = a.x < CORNER ? CORNER : W-CORNER;
        const cy = a.y < CORNER ? CORNER : H-CORNER;
        const dx = a.x-cx, dy = a.y-cy, d = Math.hypot(dx,dy);
        const radius = CORNER-a.r;
        if (d > radius) {
          const nx = dx/d, ny = dy/d, dot = nx*a.vx+ny*a.vy;
          a.x = cx + radius*nx;
          a.y = cy + radius*ny;
          if (dot > 0) {
            impact("rail",a,dot);
            a.vx -= 1.85*nx*dot;
            a.vy -= 1.85*ny*dot;
            if (!i && dot > 70) bank = true;
          }
        }
      }
      if (a.y >= a.r + 4 && a.y <= H - a.r - 4) continue;
      // Round posts deflect grazing shots. Only the ball may enter the net.
      if (i === 0) {
        for (const p of posts) {
          const dx = a.x - p.x, dy = a.y - p.y;
          const dist = Math.hypot(dx, dy) || .001;
          if (dist >= BALL + 3) continue;
          const nx = dx / dist, ny = dy / dist;
          const dot = nx * a.vx + ny * a.vy;
          a.x = p.x + nx * (BALL + 3);
          a.y = p.y + ny * (BALL + 3);
          if (dot < 0) {
            impact("post", p, -dot);
            a.vx -= 1.84 * nx * dot;
            a.vy -= 1.84 * ny * dot;
          }
        }
        if (a.x > leftPost && a.x < W - leftPost) {
          if (a.y <= 0 || a.y >= H) goal = a.y <= 0 ? 0 : 1;
          continue;
        }
      }
      if (a.y < a.r || a.y > H - a.r) {
        const side = a.y < a.r ? 1 : -1;
        a.y = side === 1 ? a.r : H - a.r;
        if (a.vy * side < 0) {
          impact("rail", a, Math.abs(a.vy));
          a.vy *= -.8;
        }
      }
    }
    if (record && (!(tick % 2) || goal !== null || !moving)) frames.push(bodies.map(position));
    if (goal !== null || !moving) break;
  }

  const turn = other(goal ?? state.turn);
  const score: Match["score"] = [...state.score];
  if (goal !== null) score[goal]++;
  const turbo: Match["turbo"] = [...state.turbo];
  if (shot.turbo) turbo[state.turn] = false;
  const next = {
    turn, score, turbo, moves: state.moves + 1,
    board: goal === null ? bodies.map(position) : kickoff(turn, score[0] + score[1]).board,
  };
  return { frames, next, impacts, goal, bank };
}
