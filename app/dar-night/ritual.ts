export const bosses = [
  { name: "حارس الباب", life: 2580, damage: 21, tempo: 1.05 },
  { name: "مولات القناع", life: 4650, damage: 25, tempo: 0.89 },
  { name: "الغولة", life: 7700, damage: 29, tempo: 0.78 },
];
export const schools = {
  volt: {
    name: "رعد السّما",
    short: "الرعد",
    desc: "هبّط البرق عليها. شدّها بالخيوط قبل الرعد باش تضرب ثلاث مرّات.",
    color: "#8bcfff",
  },
  ghost: {
    name: "خيالي",
    short: "خيالي",
    desc: "عيّط لخيالك يعاود ضرباتك ٦ ثواني. شدّها بالخيوط باش يضرب بقوّتك كاملة.",
    color: "#dcb2ff",
  },
  ash: {
    name: "نار العفاريت",
    short: "العافية",
    desc: "شعل فيها العافية ٥ ثواني. ضرب ضربة مشحونة باش تفجّر الجمر.",
    color: "#8affb2",
  },
};
export type School = keyof typeof schools;
export const gifts = {
  bolt: {
    school: "volt",
    name: "خطوة الرعد",
    desc: "كلّ تفادي فالوقت كيهبّط البرق وكيزيد فالخاتم.",
  },
  mirror: {
    school: "ghost",
    name: "المراية",
    desc: "خيالك كيعاود الضربة المشحونة. إلا كان معاك، كيعاودها مرّتين.",
  },
  coal: {
    school: "ash",
    name: "جمر حيّ",
    desc: "الضربة الخامسة كتشعل العافية. التفجيرة كترجّع السّحر ديالك.",
  },
  web: {
    school: "volt",
    name: "شبكة الرعد",
    desc: "أي ضربة قوية فالخيوط كتعيّط للبرق، حتّى ضربة خيالك.",
  },
  twin: {
    school: "ghost",
    name: "ظلّ ثاني",
    desc: "ملي كتشدّها بالخيوط، كيخرج خيالك يعاونك ٤ ثواني.",
  },
  heart: {
    school: "ash",
    name: "قلب العافية",
    desc: "آخر ضربة فالسلسلة كترجّع ليك ٧ ديال الصحّة وكتشعل الجمر.",
  },
} as const;
export type Gift = keyof typeof gifts;
export const schoolKeys = Object.keys(schools) as School[];
export function draw(owned: Gift[], random = Math.random) {
  return schoolKeys.map((s) => {
    const pool = (Object.keys(gifts) as Gift[]).filter(
      (k) => gifts[k].school === s && !owned.includes(k),
    );
    return pool[Math.floor(random() * pool.length)];
  });
}
export function newRun() {
  return {
    wave: 0,
    school: "volt" as School,
    gifts: [] as Gift[],
    options: [] as Gift[],
    mana: 25,
    spell: 0,
    echo: 0,
    fire: 0,
    bound: 0,
    ascend: 0,
    contract: false,
    maxHp: 100,
    asked: false,
    combo: 0,
    hot: false,
  };
}
export type Ritual = ReturnType<typeof newRun>;
export function contract(r: Ritual, hp: number, accept: boolean) {
  r.asked = true;
  r.contract = accept;
  r.maxHp = accept ? 50 : 100;
  if (accept) r.mana = 100;
  return accept ? Math.ceil(hp / 2) : Math.min(100, hp + 25);
}
export function damageFor(
  r: Ritual,
  damage: number,
  open: boolean,
  magic = false,
) {
  return Math.round(
    damage *
      (r.contract ? 2 : 1) *
      (r.ascend > 0 ? 1.32 : 1) *
      (open ? 1 : magic ? 0.62 : 0.2),
  );
}
export function resolveHit(
  r: Ritual,
  big: boolean,
  charged: boolean,
  finish: boolean,
  copy: boolean,
) {
  const web = big && r.bound > 0 && r.gifts.includes("web");
  const lightning = web || (big && r.ascend > 0 && !copy);
  const echo =
    !copy &&
    (r.echo > 0 || (charged && r.gifts.includes("mirror")) || r.ascend > 0);
  const doubleEcho =
    echo &&
    charged &&
    r.gifts.includes("mirror") &&
    (r.echo > 0 || r.ascend > 0);
  const ignite =
    finish && !copy && (r.gifts.includes("coal") || r.gifts.includes("heart"));
  const explode = charged && !copy && r.fire > 0;
  return {
    lightning,
    echo,
    ignite,
    doubleEcho,
    explode,
    heal: finish && !copy && r.gifts.includes("heart") ? 7 : 0,
  };
}
