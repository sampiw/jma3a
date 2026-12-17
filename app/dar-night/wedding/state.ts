import { z } from "zod";
import { lines } from "./words";
const n = z.number().finite(),
  p = { x: n, y: n },
  index = z.number().int().min(0).max(2);
export const guest = z.object({
  ...p,
  face: n,
  hp: n,
  damage: n,
  cast: n,
  chain: n,
  charge: n,
  dash: n,
  dx: n,
  dy: n,
  cd: n,
  skill: n,
  power: n,
  revive: n,
  role: index,
  artifact: z.number().int().min(-1).max(2),
  blessing: n,
  shield: n,
  ultimate: n,
});
export const foe = z.object({
  ...p,
  id: z.number().int().min(0).max(6),
  face: n,
  hp: n,
  life: n,
  flash: n,
  stun: n,
  mark: n,
  markedBy: n,
  tell: n,
  wait: n,
  tx: n,
  ty: n,
  radius: n,
  move: index,
  num: n,
});
export const weddingState = z.object({
  time: n,
  age: n,
  phase: z.enum([
    "hall",
    "change",
    "guests",
    "wave",
    "release",
    "gift",
    "entrance",
    "bride",
    "win",
    "loss",
  ]),
  heroes: z.array(guest).length(2),
  enemies: z.array(foe).max(7),
  fx: z
    .array(
      z.object({
        ...p,
        kind: z.enum([
          "bolt",
          "echo",
          "blast",
          "link",
          "tide",
          "dash",
          "heal",
          "revive",
          "shatter",
          "nova",
          "hit",
          "echoHit",
        ]),
        id: n,
        tx: n,
        ty: n,
        t: n,
        who: index,
      }),
    )
    .max(65),
  line: z
    .string()
    .refine((s) => Object.prototype.hasOwnProperty.call(lines, s) || s === ""),
  voiceId: n,
  voiceLeft: n,
  combos: n,
  seed: n,
  omen: z.boolean(),
  veil: z.boolean(),
  rage: z.boolean(),
  trail: z.array(z.object({ ...p, delay: n, slot: index })).max(8),
  fall: z.object({ ...p, id: n }),
  run: n,
});
export type World = z.infer<typeof weddingState>;
export type Hero = z.infer<typeof guest>;
export type Foe = z.infer<typeof foe>;
export type Phase = World["phase"];
export type Place = { x: number; y: number };
export const isWedding = (w: unknown): w is World =>
  weddingState.safeParse(w).success;
export const names = ["نورة", "إدريس", "العروسة"];
export const gifts = [
  ["خلالة البرق", "آخر ضربة فالسلسلة كتضرب حتى اللي حداك."],
  ["عقيق الشفا", "كلّ ضربة مشحونة كترجّع ليك الصحّة نتا وصاحبك."],
  ["تاج العروسة", "السّحر كيرجع دغيا وكيتعمّر الخاتم بالضّوبل."],
];
export const skills = ["خيوط", "الرعد", "اللّثام"];
export const jobs = [
  "شدّهم بالخيوط وخلي صاحبك يفجّر السّحر.",
  "هبّط الرعد على اللي مجموعين وردّ الضّربة.",
  "سرق الصحّة من الضياف وداوي صاحبك.",
];
export const titles: Record<Phase, string> = {
  hall: "قرب للكوشة",
  change: "العرس المسكون",
  guests: "حرّر الضياف",
  wave: "فرقة العيطة",
  release: "",
  gift: "صندوق جدّاتي",
  entrance: "مولات اللّثام",
  bride: "مولات اللّثام",
  win: "تْحيّد السّحر",
  loss: "خداتكم الدّار",
};
