import {
  ALL_TOKEN_COLORS,
  CardTier,
  GEM_COLORS,
  GemColor,
  KenzCard,
  KenzCardPaymentInfo,
  KenzNoble,
  KenzPlayerState,
  TokenColor,
} from "./types";

interface RawCardSpec {
  bonus: GemColor;
  points: number;
  cost: Partial<Record<GemColor, number>>;
  titleAr: string;
}

/**
 * Authentic balanced Splendor 90-card deck (40 Tier-1, 30 Tier-2, 20 Tier-3)
 * with Moroccan luxury souk & artisan guild theming.
 * Each gem color has exactly 8 Tier-1, 6 Tier-2, and 4 Tier-3 cards with
 * symmetric cost curves matching official tournament Splendor distribution.
 */

const TIER_1_SPECS: RawCardSpec[] = [
  // DIAMOND / PEARL (8)
  { bonus: "diamond", points: 0, cost: { sapphire: 1, emerald: 1, ruby: 1, onyx: 1 }, titleAr: "حرفي اللؤلؤ" },
  { bonus: "diamond", points: 0, cost: { sapphire: 1, emerald: 2, ruby: 1, onyx: 1 }, titleAr: "صائغ الصويرة" },
  { bonus: "diamond", points: 0, cost: { sapphire: 2, emerald: 2, onyx: 1 }, titleAr: "تاجر الصدف" },
  { bonus: "diamond", points: 0, cost: { diamond: 3, sapphire: 1, onyx: 1 }, titleAr: "بازار العاج" },
  { bonus: "diamond", points: 0, cost: { ruby: 2, onyx: 1 }, titleAr: "دكان الفضة" },
  { bonus: "diamond", points: 0, cost: { sapphire: 2, onyx: 2 }, titleAr: "سوق البياض" },
  { bonus: "diamond", points: 0, cost: { sapphire: 3 }, titleAr: "نحّات البلور" },
  { bonus: "diamond", points: 1, cost: { emerald: 4 }, titleAr: "جوهرة المحيط" },

  // SAPPHIRE (8)
  { bonus: "sapphire", points: 0, cost: { diamond: 1, emerald: 1, ruby: 1, onyx: 1 }, titleAr: "حرفي شفشاون" },
  { bonus: "sapphire", points: 0, cost: { diamond: 1, emerald: 1, ruby: 2, onyx: 1 }, titleAr: "صائغ اللازورد" },
  { bonus: "sapphire", points: 0, cost: { diamond: 1, emerald: 2, ruby: 2 }, titleAr: "بازار الزرقة" },
  { bonus: "sapphire", points: 0, cost: { sapphire: 1, emerald: 3, ruby: 1 }, titleAr: "مرسم النيلة" },
  { bonus: "sapphire", points: 0, cost: { diamond: 1, onyx: 2 }, titleAr: "دكان الشاطئ" },
  { bonus: "sapphire", points: 0, cost: { emerald: 2, onyx: 2 }, titleAr: "زليج السماء" },
  { bonus: "sapphire", points: 0, cost: { onyx: 3 }, titleAr: "حجر البوغاز" },
  { bonus: "sapphire", points: 1, cost: { ruby: 4 }, titleAr: "ياقوتة طنجة" },

  // EMERALD (8)
  { bonus: "emerald", points: 0, cost: { diamond: 1, sapphire: 1, ruby: 1, onyx: 1 }, titleAr: "بستان الزمرد" },
  { bonus: "emerald", points: 0, cost: { diamond: 1, sapphire: 1, ruby: 1, onyx: 2 }, titleAr: "صائغ الواحة" },
  { bonus: "emerald", points: 0, cost: { sapphire: 1, ruby: 2, onyx: 2 }, titleAr: "سوق النخيل" },
  { bonus: "emerald", points: 0, cost: { diamond: 1, sapphire: 3, emerald: 1 }, titleAr: "حرفي فاس" },
  { bonus: "emerald", points: 0, cost: { diamond: 2, sapphire: 1 }, titleAr: "دكان الزبرجد" },
  { bonus: "emerald", points: 0, cost: { sapphire: 2, ruby: 2 }, titleAr: "معمل الرخام" },
  { bonus: "emerald", points: 0, cost: { ruby: 3 }, titleAr: "منجم الأطلس" },
  { bonus: "emerald", points: 1, cost: { onyx: 4 }, titleAr: "زمردة الرياض" },

  // RUBY (8)
  { bonus: "ruby", points: 0, cost: { diamond: 1, sapphire: 1, emerald: 1, onyx: 1 }, titleAr: "تاجر المرجان" },
  { bonus: "ruby", points: 0, cost: { diamond: 2, sapphire: 1, emerald: 1, onyx: 1 }, titleAr: "صائغ مراكش" },
  { bonus: "ruby", points: 0, cost: { diamond: 2, emerald: 1, onyx: 2 }, titleAr: "بازار الحناء" },
  { bonus: "ruby", points: 0, cost: { diamond: 1, ruby: 1, onyx: 3 }, titleAr: "سوق العقيق" },
  { bonus: "ruby", points: 0, cost: { sapphire: 2, emerald: 1 }, titleAr: "دكان الورد" },
  { bonus: "ruby", points: 0, cost: { diamond: 2, ruby: 2 }, titleAr: "نار الكوتبية" },
  { bonus: "ruby", points: 0, cost: { diamond: 3 }, titleAr: "مرجان الجنوب" },
  { bonus: "ruby", points: 1, cost: { diamond: 4 }, titleAr: "ياقوتة الحمراء" },

  // ONYX (8)
  { bonus: "onyx", points: 0, cost: { diamond: 1, sapphire: 1, emerald: 1, ruby: 1 }, titleAr: "حرفي الأونيكس" },
  { bonus: "onyx", points: 0, cost: { diamond: 1, sapphire: 2, emerald: 1, ruby: 1 }, titleAr: "صائغ تافيلالت" },
  { bonus: "onyx", points: 0, cost: { diamond: 2, sapphire: 2, ruby: 1 }, titleAr: "بازار الكحل" },
  { bonus: "onyx", points: 0, cost: { emerald: 1, ruby: 3, onyx: 1 }, titleAr: "منجم درعة" },
  { bonus: "onyx", points: 0, cost: { emerald: 2, ruby: 1 }, titleAr: "دكان الساج" },
  { bonus: "onyx", points: 0, cost: { diamond: 2, emerald: 2 }, titleAr: "حجر الليل" },
  { bonus: "onyx", points: 0, cost: { emerald: 3 }, titleAr: "عقيق الصحراء" },
  { bonus: "onyx", points: 1, cost: { sapphire: 4 }, titleAr: "أونيكس القصر" },
];

const TIER_2_SPECS: RawCardSpec[] = [
  // DIAMOND / PEARL (6)
  { bonus: "diamond", points: 1, cost: { emerald: 3, ruby: 2, onyx: 2 }, titleAr: "قيسارية اللؤلؤ" },
  { bonus: "diamond", points: 1, cost: { diamond: 2, sapphire: 3, ruby: 3 }, titleAr: "قافلة البياض" },
  { bonus: "diamond", points: 2, cost: { emerald: 1, ruby: 4, onyx: 2 }, titleAr: "دار الصياغة" },
  { bonus: "diamond", points: 2, cost: { ruby: 5, onyx: 3 }, titleAr: "برج البلور" },
  { bonus: "diamond", points: 2, cost: { ruby: 5 }, titleAr: "كنز الميناء" },
  { bonus: "diamond", points: 3, cost: { diamond: 6 }, titleAr: "تاج اللؤلؤ" },

  // SAPPHIRE (6)
  { bonus: "sapphire", points: 1, cost: { sapphire: 2, emerald: 2, ruby: 3 }, titleAr: "قيسارية الزرقة" },
  { bonus: "sapphire", points: 1, cost: { sapphire: 2, emerald: 3, onyx: 3 }, titleAr: "قافلة المحيط" },
  { bonus: "sapphire", points: 2, cost: { diamond: 5, sapphire: 3 }, titleAr: "دار الياقوت" },
  { bonus: "sapphire", points: 2, cost: { diamond: 2, ruby: 1, onyx: 4 }, titleAr: "قبة السماء" },
  { bonus: "sapphire", points: 2, cost: { sapphire: 5 }, titleAr: "بحر اللازورد" },
  { bonus: "sapphire", points: 3, cost: { sapphire: 6 }, titleAr: "تاج الياقوت" },

  // EMERALD (6)
  { bonus: "emerald", points: 1, cost: { diamond: 3, emerald: 2, ruby: 3 }, titleAr: "قيسارية الزمرد" },
  { bonus: "emerald", points: 1, cost: { diamond: 2, sapphire: 3, onyx: 2 }, titleAr: "قافلة الواحة" },
  { bonus: "emerald", points: 2, cost: { diamond: 4, sapphire: 2, onyx: 1 }, titleAr: "حدائق المنارة" },
  { bonus: "emerald", points: 2, cost: { sapphire: 5, emerald: 3 }, titleAr: "خزينة فاس" },
  { bonus: "emerald", points: 2, cost: { emerald: 5 }, titleAr: "كنز الأطلس" },
  { bonus: "emerald", points: 3, cost: { emerald: 6 }, titleAr: "تاج الزمرد" },

  // RUBY (6)
  { bonus: "ruby", points: 1, cost: { diamond: 2, ruby: 2, onyx: 3 }, titleAr: "قيسارية المرجان" },
  { bonus: "ruby", points: 1, cost: { sapphire: 3, ruby: 2, onyx: 3 }, titleAr: "قافلة الحمراء" },
  { bonus: "ruby", points: 2, cost: { diamond: 1, sapphire: 4, emerald: 2 }, titleAr: "دار العقيق" },
  { bonus: "ruby", points: 2, cost: { diamond: 3, onyx: 5 }, titleAr: "بوابة مراكش" },
  { bonus: "ruby", points: 2, cost: { onyx: 5 }, titleAr: "كنز الجنوب" },
  { bonus: "ruby", points: 3, cost: { ruby: 6 }, titleAr: "تاج الياقوت الأحمر" },

  // ONYX (6)
  { bonus: "onyx", points: 1, cost: { diamond: 3, sapphire: 2, emerald: 2 }, titleAr: "قيسارية الأونيكس" },
  { bonus: "onyx", points: 1, cost: { diamond: 3, emerald: 3, onyx: 2 }, titleAr: "قافلة الصحراء" },
  { bonus: "onyx", points: 2, cost: { sapphire: 1, emerald: 4, ruby: 2 }, titleAr: "قصر تافيلالت" },
  { bonus: "onyx", points: 2, cost: { emerald: 5, ruby: 3 }, titleAr: "خزينة درعة" },
  { bonus: "onyx", points: 2, cost: { diamond: 5 }, titleAr: "كنز النجوم" },
  { bonus: "onyx", points: 3, cost: { onyx: 6 }, titleAr: "تاج الأونيكس" },
];

const TIER_3_SPECS: RawCardSpec[] = [
  // DIAMOND / PEARL (4)
  { bonus: "diamond", points: 3, cost: { sapphire: 3, emerald: 3, ruby: 5, onyx: 3 }, titleAr: "قصر اللؤلؤ" },
  { bonus: "diamond", points: 4, cost: { onyx: 7 }, titleAr: "خزينة البياض" },
  { bonus: "diamond", points: 4, cost: { diamond: 3, ruby: 3, onyx: 6 }, titleAr: "ديوان الجوهر" },
  { bonus: "diamond", points: 5, cost: { diamond: 3, onyx: 7 }, titleAr: "عرش اللؤلؤ الملكي" },

  // SAPPHIRE (4)
  { bonus: "sapphire", points: 3, cost: { diamond: 3, emerald: 3, ruby: 3, onyx: 5 }, titleAr: "قصر السماء" },
  { bonus: "sapphire", points: 4, cost: { diamond: 7 }, titleAr: "خزينة اللازورد" },
  { bonus: "sapphire", points: 4, cost: { diamond: 6, sapphire: 3, onyx: 3 }, titleAr: "ديوان المحيط" },
  { bonus: "sapphire", points: 5, cost: { diamond: 7, sapphire: 3 }, titleAr: "عرش الياقوت الأزرق" },

  // EMERALD (4)
  { bonus: "emerald", points: 3, cost: { diamond: 5, sapphire: 3, ruby: 3, onyx: 3 }, titleAr: "قصر الزمرد" },
  { bonus: "emerald", points: 4, cost: { sapphire: 7 }, titleAr: "خزينة الرياض" },
  { bonus: "emerald", points: 4, cost: { diamond: 3, sapphire: 6, emerald: 3 }, titleAr: "ديوان الأطلس" },
  { bonus: "emerald", points: 5, cost: { sapphire: 7, emerald: 3 }, titleAr: "عرش الزمرد الملكي" },

  // RUBY (4)
  { bonus: "ruby", points: 3, cost: { diamond: 3, sapphire: 5, emerald: 3, onyx: 3 }, titleAr: "قصر الحمراء" },
  { bonus: "ruby", points: 4, cost: { emerald: 7 }, titleAr: "خزينة المرجان" },
  { bonus: "ruby", points: 4, cost: { sapphire: 3, emerald: 6, ruby: 3 }, titleAr: "ديوان مراكش" },
  { bonus: "ruby", points: 5, cost: { emerald: 7, ruby: 3 }, titleAr: "عرش الياقوت الأحمر" },

  // ONYX (4)
  { bonus: "onyx", points: 3, cost: { diamond: 3, sapphire: 3, emerald: 5, ruby: 3 }, titleAr: "قصر الليل" },
  { bonus: "onyx", points: 4, cost: { ruby: 7 }, titleAr: "خزينة الصحراء" },
  { bonus: "onyx", points: 4, cost: { emerald: 3, ruby: 6, onyx: 3 }, titleAr: "ديوان السلاطين" },
  { bonus: "onyx", points: 5, cost: { ruby: 7, onyx: 3 }, titleAr: "عرش الأونيكس الملكي" },
];

function buildTierCards(tier: CardTier, specs: RawCardSpec[]): KenzCard[] {
  return specs.map((spec, idx) => ({
    id: `t${tier}_${String(idx + 1).padStart(2, "0")}`,
    tier,
    bonus: spec.bonus,
    points: spec.points,
    cost: { ...spec.cost },
    titleAr: spec.titleAr,
  }));
}

export const KENZ_TIER_1_DECK: readonly KenzCard[] = buildTierCards(1, TIER_1_SPECS);
export const KENZ_TIER_2_DECK: readonly KenzCard[] = buildTierCards(2, TIER_2_SPECS);
export const KENZ_TIER_3_DECK: readonly KenzCard[] = buildTierCards(3, TIER_3_SPECS);

/**
 * 10 Royal Patrons (شرفاء السوق / Nobles) — authentic Splendor requirements (5 of 4+4, 5 of 3+3+3),
 * each granting +3 Prestige Points automatically once a player's permanent gem discounts match.
 */
export const KENZ_NOBLES: readonly KenzNoble[] = [
  {
    id: "noble_01",
    nameAr: "مولاي إدريس",
    titleAr: "شريف فاس",
    points: 3,
    requirement: { diamond: 4, sapphire: 4 },
    accentHex: "#60a5fa",
  },
  {
    id: "noble_02",
    nameAr: "للا فاطمة",
    titleAr: "سيدة الصياغة",
    points: 3,
    requirement: { sapphire: 4, emerald: 4 },
    accentHex: "#34d399",
  },
  {
    id: "noble_03",
    nameAr: "الأمير المنصور",
    titleAr: "حامي القوافل",
    points: 3,
    requirement: { emerald: 4, ruby: 4 },
    accentHex: "#f87171",
  },
  {
    id: "noble_04",
    nameAr: "الشريفة كنزة",
    titleAr: "أميرة مراكش",
    points: 3,
    requirement: { ruby: 4, onyx: 4 },
    accentHex: "#fb7185",
  },
  {
    id: "noble_05",
    nameAr: "السلطان يعقوب",
    titleAr: "حارس الخزينة",
    points: 3,
    requirement: { diamond: 4, onyx: 4 },
    accentHex: "#cbd5e1",
  },
  {
    id: "noble_06",
    nameAr: "للا زينب",
    titleAr: "سيدة الرياض",
    points: 3,
    requirement: { diamond: 3, sapphire: 3, emerald: 3 },
    accentHex: "#2dd4bf",
  },
  {
    id: "noble_07",
    nameAr: "القائد طارق",
    titleAr: "سيد البوغاز",
    points: 3,
    requirement: { sapphire: 3, emerald: 3, ruby: 3 },
    accentHex: "#818cf8",
  },
  {
    id: "noble_08",
    nameAr: "الوزير بن بطوطة",
    titleAr: "رحالة الجواهر",
    points: 3,
    requirement: { emerald: 3, ruby: 3, onyx: 3 },
    accentHex: "#fbbf24",
  },
  {
    id: "noble_09",
    nameAr: "للا سلمى",
    titleAr: "تاجرة القصر",
    points: 3,
    requirement: { diamond: 3, ruby: 3, onyx: 3 },
    accentHex: "#f472b6",
  },
  {
    id: "noble_10",
    nameAr: "الشيخ المهدي",
    titleAr: "عميد السوق",
    points: 3,
    requirement: { diamond: 3, sapphire: 3, onyx: 3 },
    accentHex: "#38bdf8",
  },
];

export function emptyGemRecord(): Record<GemColor, number> {
  return { diamond: 0, sapphire: 0, emerald: 0, ruby: 0, onyx: 0 };
}

export function emptyTokenRecord(): Record<TokenColor, number> {
  return { diamond: 0, sapphire: 0, emerald: 0, ruby: 0, onyx: 0, gold: 0 };
}

export function getTotalTokens(tokens: Record<TokenColor, number>): number {
  let sum = 0;
  for (const c of ALL_TOKEN_COLORS) {
    sum += tokens[c] ?? 0;
  }
  return sum;
}

export function computeCardPayment(
  player: Pick<KenzPlayerState, "tokens" | "discounts">,
  card: Pick<KenzCard, "cost">
): KenzCardPaymentInfo {
  let goldNeeded = 0;
  const byColor = {} as KenzCardPaymentInfo["byColor"];

  for (const c of GEM_COLORS) {
    const rawCost = card.cost[c] ?? 0;
    const discount = player.discounts[c] ?? 0;
    const netCost = Math.max(0, rawCost - discount);
    const haveTokens = player.tokens[c] ?? 0;
    const shortfall = Math.max(0, netCost - haveTokens);
    goldNeeded += shortfall;
    byColor[c] = {
      rawCost,
      discount,
      netCost,
      haveTokens,
      covered: shortfall === 0,
    };
  }

  const goldHave = player.tokens.gold ?? 0;
  const missingTotal = Math.max(0, goldNeeded - goldHave);
  return {
    canAfford: goldNeeded <= goldHave,
    goldNeeded,
    missingTotal,
    byColor,
  };
}

export function isNobleEligible(
  discounts: Record<GemColor, number>,
  noble: KenzNoble
): boolean {
  for (const c of GEM_COLORS) {
    const req = noble.requirement[c] ?? 0;
    if ((discounts[c] ?? 0) < req) return false;
  }
  return true;
}

export function nextRng(state: number): [number, number] {
  // Mulberry32 deterministic PRNG step
  const t = (state + 0x6d2b79f5) | 0;
  let x = Math.imul(t ^ (t >>> 15), 1 | t);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  const val = ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  return [t, val];
}

export function shuffleWithRng<T>(items: readonly T[], rngState: number): [T[], number] {
  const arr = [...items];
  let s = rngState;
  for (let i = arr.length - 1; i > 0; i--) {
    const [nextS, r] = nextRng(s);
    s = nextS;
    const j = Math.floor(r * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return [arr, s];
}

