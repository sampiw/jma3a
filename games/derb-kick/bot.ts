import { BALL, H, R, W, shoot, teamOf, type Match, type Shot } from "./physics";

export type Level = 0 | 1 | 2;

// Aim at the contact point that would send the ball toward each target.
// Simulate the follow-through too, so deflections and own goals count.
export function chooseShot(s: Match, level: Level, random = Math.random): Shot {
  const ball = s.board[0];
  const end = s.turn ? H : 0;
  const targets = [W / 2, W / 2 - 48, W / 2 + 48];
  if (level === 2) targets.push(-W / 2, W * 1.5, W / 2 - 31, W / 2 + 31);
  let best = -Infinity;
  let answer: Shot | undefined;
  for (let piece = 1; piece <= 8; piece++) {
    if (teamOf(piece) !== s.turn) continue;
    const origin = s.board[piece];
    const candidates = targets.map(x => {
      const angle = Math.atan2(end - ball.y, x - ball.x);
      return { x: ball.x - (BALL + R) * Math.cos(angle), y: ball.y - (BALL + R) * Math.sin(angle) };
    });
    candidates.push(ball, { x: ball.x + 22, y: ball.y }, { x: ball.x - 22, y: ball.y });
    if (level) candidates.push({ x: R * 2 - ball.x, y: ball.y }, { x: 2 * (W - R) - ball.x, y: ball.y });
    for (const aim of candidates) {
      const angle = Math.atan2(aim.y - origin.y, aim.x - origin.x);
      const turbo = s.turbo[s.turn] && s.moves >= 3 && random() < .22;
      const power = .74 + random() * .26;
      const shot = { piece, x: Math.cos(angle) * power, y: Math.sin(angle) * power, turbo };
      const { goal, next } = shoot(s, shot, false);
      const after = next.board[0];
      const distance = Math.hypot(after.x - W / 2, after.y - end);
      const support = Math.min(...next.board.slice(1).map((p, i) =>
        teamOf(i + 1) === s.turn ? Math.hypot(p.x - after.x, p.y - after.y) : Infinity));
      const keeper = next.board[s.turn ? 8 : 4];
      const open = Math.hypot(keeper.x - W / 2, keeper.y - (H - end));
      const value = goal === null ? -distance - support * .32 - open * .2 :
        goal === s.turn ? 1000 : -1000;
      const rank = value + random() * [210, 85, 20][level];
      if (rank > best) {
        best = rank;
        answer = shot;
      }
    }
  }
  const chosen = answer!;
  const angle = Math.atan2(chosen.y, chosen.x) + (random() - .5) * [.28, .087, .012][level];
  const power = Math.hypot(chosen.x, chosen.y);
  return { ...chosen, x: Math.cos(angle) * power, y: Math.sin(angle) * power };
}
