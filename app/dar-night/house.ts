// Rooms share the original courtyard's combat bounds. Travel along -Z.
export const rooms = [
  { name: "مدخل الدار", line: null, guards: 2, boss: -1, color: 0xffb860 },
  {
    name: "ممرّ الشموع",
    line: "candles",
    guards: 3,
    boss: -1,
    color: 0xff8834,
  },
  { name: "الرياض المسكون", line: null, guards: 0, boss: 0, color: 0xffc568 },
  {
    name: "بيت الأسرار",
    line: "library",
    guards: 4,
    boss: -1,
    color: 0x51eec8,
  },
  { name: "بيت المرايات", line: "glass", guards: 3, boss: 1, color: 0xbcbaff },
  { name: "باب العهد", line: "oath", guards: 3, boss: 2, color: 0xff4064 },
] as const;
export const shades = [
  {
    name: "سارق الضوّ",
    skin: 0,
    hp: 1880,
    color: 0x568877,
    damage: 12,
    tempo: 1.03,
  },
  {
    name: "خيال الشمعة",
    skin: 1,
    hp: 1650,
    color: 0xd27026,
    damage: 14,
    tempo: 0.88,
  },
  {
    name: "مول السّلاسل",
    skin: 2,
    hp: 2220,
    color: 0x5f3999,
    damage: 16,
    tempo: 1.17,
  },
  {
    name: "سارقة الوجوه",
    skin: 1,
    hp: 2040,
    color: 0x9daaca,
    damage: 15,
    tempo: 0.84,
  },
  {
    name: "سرّاق الوقت",
    skin: 0,
    hp: 2430,
    color: 0x1c989e,
    damage: 16,
    tempo: 0.94,
  },
];
export const origin = (room: number) => -40 * room;
export const size = (room: number) => [7.6, 5.8, 8.56, 8.1, 7.9, 8.56][room];

export function plan(seed: number) {
  const rng = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const map = rooms.map((r, i) => {
    const order = i >= 3 ? [0, 1, 2, 3, 4] : [0, 1, 2, 3];
    for (let j = order.length - 1; j > 0; j--) {
      const k = Math.floor(rng() * (j + 1));
      [order[k], order[j]] = [order[j], order[k]];
    }
    // A time thief always defends one of the last two rooms.
    if (i === 4 && !order.slice(0, r.guards).includes(4)) {
      const k = order.indexOf(4);
      [order[1], order[k]] = [order[k], order[1]];
    }
    return {
      guards: order.slice(0, r.guards),
      side: rng() < 0.5 ? -1 : 1,
      z: 2 + rng() * 4,
      loot: Math.floor(rng() * 3),
    };
  });
  // Every run gets a chance at the pact by the end of the candle corridor.
  if (!map[0].guards.includes(1) && !map[1].guards.includes(1))
    map[1].guards[1] = 1;
  return map;
}
export const charms = [
  { name: "خرزة الحماية", desc: "كتنقص ضرر كل ضربة بجوج", cost: 8 },
  { name: "سرّ الخاتم", desc: "كتبدا كل ليلة بزيادة ٢٥ فالخاتم", cost: 12 },
  {
    name: "نَفَس جدّاتي",
    desc: "كتفيق مرّة فالليلة بـ٣٥ ديال الصحّة",
    cost: 19,
  },
];
export const blank = () => ({ souls: 0, deaths: 0, owned: 0 });
export type Memory = ReturnType<typeof blank>;
const key = "night.yamna.v1";
export function recall(): Memory {
  try {
    const m = JSON.parse(localStorage.getItem(key) || "null");
    if (
      m &&
      ["souls", "deaths", "owned"].every(
        (k) => Number.isSafeInteger(m[k]) && m[k] >= 0,
      ) &&
      m.owned <= 7
    )
      return m;
  } catch {}
  return blank();
}
export function save(m: Memory) {
  try {
    localStorage.setItem(key, JSON.stringify(m));
  } catch {}
}
export function buy(m: Memory, i: number) {
  const item = charms[i];
  if (
    !item ||
    !Number.isInteger(i) ||
    m.owned & (1 << i) ||
    m.souls < item.cost
  )
    return false;
  m.souls -= item.cost;
  m.owned |= 1 << i;
  return true;
}

export const memories = [
  "guide",
  "wick",
  null,
  "ink",
  "twinlight",
  "lastlight",
] as const;
// Each path stays inside its chamber. Its speed is independent of frame rate.
export function guidingLight(room: number, t: number) {
  const a = t * 0.34,
    side = size(room) - 2;
  switch (room) {
    case 0:
      return { x: Math.sin(a) * 3, z: 5 * Math.sin(0.65 * a) };
    case 1:
      return { x: Math.sin(1.2 * a) * side, z: 6 * Math.sin(a) };
    case 3:
      return { x: Math.sin(a) * side, z: 4 * Math.sin(a * 1.7) };
    case 4:
      return { x: Math.sin(a * 1.12) * side, z: Math.sin(a * 2.24) * 2.7 };
    default:
      return { x: Math.sin(a) * side, z: Math.sin(0.72 * a) * 6.6 };
  }
}
export function passage(
  p: { x: number; z: number },
  previousZ: number,
  room: number,
  open: boolean,
) {
  const z = origin(room);
  if (!open) {
    p.z = Math.max(z - 10.64, Math.min(z + 10.6, p.z));
  } else {
    if (p.z < z - 10.64 && Math.abs(p.x) > 1.62 && previousZ >= z - 10.64)
      p.z = z - 10.64;
    p.z = Math.max(z - 30, Math.min(z + 10.6, p.z));
  }
  const edge = p.z < z - 10.64 ? 1.62 : size(room);
  p.x = Math.max(-edge, Math.min(edge, p.x));
}
