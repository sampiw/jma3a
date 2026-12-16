export type Leader = "noura" | "driss" | "hiba";
export type Phase = "play" | "draft" | "win" | "loss";
export type Input = {
  x: number;
  y: number;
  dash: number;
  skill: number;
  pick: number;
};
export type Point = { x: number; y: number };
export type Hero = Point & {
  leader: Leader;
  hp: number;
  maxHp: number;
  face: number;
  moving: boolean;
  dashCd: number;
  skillCd: number;
  shield: number;
  down: boolean;
};
export type Enemy = Point & {
  id: number;
  boss: boolean;
  hp: number;
  maxHp: number;
  face: number;
  flash: number;
  tell: number;
  tx: number;
  ty: number;
  radius: number;
};
export type Shade = Point & { id: number; owner: number; life: number };
export type Effect = Point & {
  id: number;
  kind:
    | "dash"
    | "strike"
    | "howl"
    | "burst"
    | "heal"
    | "hurt"
    | "down"
    | "bell"
    | "echo"
    | "kill";
  life: number;
  duration: number;
  r: number;
  owner: number;
  tx?: number;
  ty?: number;
};
export type World = {
  t: number;
  seed: number;
  phase: Phase;
  wave: number;
  heroes: [Hero, Hero];
  enemies: Enemy[];
  shades: Shade[];
  fx: Effect[];
  kills: number;
  combos: number;
  relic: number;
  gift: number;
  choices: number[];
  draftLeft: number;
  bellIn?: number;
};
export const idle = (): Input => ({ x: 0, y: 0, dash: 0, skill: 0, pick: -1 });
