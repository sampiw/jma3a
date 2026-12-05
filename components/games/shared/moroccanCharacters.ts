"use client";

import * as THREE from "three";

export type CafeCharacterArchetypeId =
  | "haj_mokhtar"
  | "bouchaib"
  | "lalla_fatema"
  | "simo_houma"
  | "cheikh_thami"
  | "karim_drift";

export type CafeReactionKind =
  | "IDLE"
  | "THINKING"
  | "SHOCK"
  | "TABLE_SLAM"
  | "SIP_ATAY"
  | "STAREDOWN"
  | "SMUG"
  | "NERVOUS"
  | "CELEBRATE";

export type BanterTrigger =
  | "STAREDOWN"
  | "SHOCK"
  | "TABLE_SLAM"
  | "SIP_ATAY"
  | "SMUG"
  | "NERVOUS"
  | "CELEBRATE"
  | "IDLE";

export interface CafeCharacterArchetype {
  id: CafeCharacterArchetypeId;
  nameAr: string;
  titleAr: string;
  accentHex: string;
  skinColor: string;
  outfitMain: string;
  outfitSecondary: string;
  outfitAccent: string;
  hairColor: string;
  irisColor: string;
  browColor: string;
  hatKind:
    | "TARBOUCHE"
    | "CAFE_CAP_NONE"
    | "KAFTAN_SCARF"
    | "BACKWARDS_CAP"
    | "DJELLABA_HOOD"
    | "STYLED_HAIR";
  glassesKind: "NONE" | "READING_GOLD" | "AVIATOR_DARK" | "SUNSET_SHADES";
  hasMustache: boolean;
  mustacheColor?: string;
  hasBeard: boolean;
  beardColor?: string;
  hasKohlEyes?: boolean;
  hasGoldChain?: boolean;
  hasPendant?: boolean;
  hasApron?: boolean;
  hasTesbih?: boolean;
  leanAggression: number;
}

export const MOROCCAN_CAFE_CAST: readonly CafeCharacterArchetype[] = [
  {
    id: "haj_mokhtar",
    nameAr: "الحاج المختار",
    titleAr: "شيخ القهوة",
    accentHex: "#dc2626",
    skinColor: "#d9a278",
    outfitMain: "#7f1d1d",
    outfitSecondary: "#fafaf9",
    outfitAccent: "#f59e0b",
    hairColor: "#e5e7eb",
    irisColor: "#451a03",
    browColor: "#f3f4f6",
    hatKind: "TARBOUCHE",
    glassesKind: "READING_GOLD",
    hasMustache: true,
    mustacheColor: "#f8fafc",
    hasBeard: false,
    leanAggression: 0.14,
  },
  {
    id: "bouchaib",
    nameAr: "مول القهوة بوشعيب",
    titleAr: "معلم الكارطة",
    accentHex: "#10b981",
    skinColor: "#ce9268",
    outfitMain: "#e2e8f0",
    outfitSecondary: "#1e3a5f",
    outfitAccent: "#065f46",
    hairColor: "#1f2937",
    irisColor: "#29180d",
    browColor: "#18181b",
    hatKind: "CAFE_CAP_NONE",
    glassesKind: "AVIATOR_DARK",
    hasMustache: true,
    mustacheColor: "#1f2937",
    hasBeard: false,
    hasApron: true,
    leanAggression: 0.22,
  },
  {
    id: "lalla_fatema",
    nameAr: "لالة فاطمة",
    titleAr: "سلطانة مراكش",
    accentHex: "#059669",
    skinColor: "#e3b591",
    outfitMain: "#047857",
    outfitSecondary: "#064e3b",
    outfitAccent: "#fbbf24",
    hairColor: "#1c1917",
    irisColor: "#14532d",
    browColor: "#1c1917",
    hatKind: "KAFTAN_SCARF",
    glassesKind: "NONE",
    hasMustache: false,
    hasBeard: false,
    hasKohlEyes: true,
    hasPendant: true,
    leanAggression: 0.16,
  },
  {
    id: "simo_houma",
    nameAr: "سيمو الحومة",
    titleAr: "ولد الدرب",
    accentHex: "#3b82f6",
    skinColor: "#d59a6f",
    outfitMain: "#1e293b",
    outfitSecondary: "#0f766e",
    outfitAccent: "#facc15",
    hairColor: "#18181b",
    irisColor: "#1e293b",
    browColor: "#18181b",
    hatKind: "BACKWARDS_CAP",
    glassesKind: "NONE",
    hasMustache: false,
    hasBeard: true,
    beardColor: "#27272a",
    hasGoldChain: true,
    leanAggression: 0.34,
  },
  {
    id: "cheikh_thami",
    nameAr: "الشيخ التهامي",
    titleAr: "حكيم الأطلس",
    accentHex: "#d97706",
    skinColor: "#c98e64",
    outfitMain: "#e7dbc3",
    outfitSecondary: "#b45309",
    outfitAccent: "#d97706",
    hairColor: "#78716c",
    irisColor: "#3b2314",
    browColor: "#78716c",
    hatKind: "DJELLABA_HOOD",
    glassesKind: "NONE",
    hasMustache: true,
    mustacheColor: "#d6d3d1",
    hasBeard: true,
    beardColor: "#d6d3d1",
    hasTesbih: true,
    leanAggression: 0.1,
  },
  {
    id: "karim_drift",
    nameAr: "كريم الدريفتور",
    titleAr: "مول الصداع",
    accentHex: "#f97316",
    skinColor: "#d89d73",
    outfitMain: "#18181b",
    outfitSecondary: "#991b1b",
    outfitAccent: "#fb923c",
    hairColor: "#0f172a",
    irisColor: "#451a03",
    browColor: "#0f172a",
    hatKind: "STYLED_HAIR",
    glassesKind: "SUNSET_SHADES",
    hasMustache: false,
    hasBeard: true,
    beardColor: "#18181b",
    leanAggression: 0.3,
  },
] as const;

const ARCHETYPE_BY_ID: Record<CafeCharacterArchetypeId, CafeCharacterArchetype> = {
  haj_mokhtar: MOROCCAN_CAFE_CAST[0],
  bouchaib: MOROCCAN_CAFE_CAST[1],
  lalla_fatema: MOROCCAN_CAFE_CAST[2],
  simo_houma: MOROCCAN_CAFE_CAST[3],
  cheikh_thami: MOROCCAN_CAFE_CAST[4],
  karim_drift: MOROCCAN_CAFE_CAST[5],
};

const BANTER_BANK: Record<
  CafeCharacterArchetypeId,
  Record<BanterTrigger, readonly string[]>
> = {
  haj_mokhtar: {
    STAREDOWN: [
      "مالك كتشوف فيا أولدي؟ الكارطة عند الله!",
      "نزل عينيك على وراقي قبل ما نعيّط للمقدم!",
      "هاد الشوفة ما كترهبنيش أ الشاب!",
    ],
    SHOCK: [
      "وا الطربوش طار!! شنو درتي أ ولدي؟!",
      "أعوذ بالله! هاد الورقة منين جبدتيها؟!",
      "ناري! النضاضر طاحو ليا من الصدمة!",
    ],
    TABLE_SLAM: [
      "طراااخ!! هكا كنلعبو فـ القهوة القديمة!",
      "باسم الله! هاد الضربة ديال المعلمين!",
      "شدّ الصينية أ بوشعيب، الحاج سخون!",
    ],
    SIP_ATAY: [
      "بسم الله... أتاي بالنعناع كيردّ الروح!",
      "شوف و تعلّم و أنا كنشرب كاسي على خاطري!",
      "هادا هو الكاس اللي كيصفّي الدماغ!",
    ],
    SMUG: [
      "التجربة كتغلب الزربة أولدي!",
      "قلتها ليك من الأول، الحاج ما كيتغلبش!",
      "هيهيهي... غير جمع وراقك و سكت!",
    ],
    NERVOUS: [
      "يا لطيف... هاد القضية فيها إنّ و أخواتها!",
      "ستّر يا ستّار، غير دوز هاد الدورة على خير!",
      "العرق سال ليا و باقي ما ساليناش!",
    ],
    CELEBRATE: [
      "الحمد لله! الطابلة ديال الحاج المختار!",
      "زيدو كاس أتاي للجميع على حسابي!",
      "المعلم كيبقى ديما معلم!",
    ],
    IDLE: [
      "العب على مهلك، الليلة باقية طويلة...",
      "شكون اللي خلّص أتاي هاد المرة؟",
    ],
  },
  bouchaib: {
    STAREDOWN: [
      "أنا كنشوف كلشي من مورا هاد النضاضر!",
      "زيدك نص-نص ولا باغي تركّز فـ اللعب؟",
      "ما تبقاش تشوف فيا، شوف فـ وراقك!",
    ],
    SHOCK: [
      "وآاايلي!! طيّرتي ليا الصينية من يدي!",
      "شنو هاد الكارثة؟! الحساب زاد دابا!",
      "واخا عليك، الكاس كان غادي يتهرّس!",
    ],
    TABLE_SLAM: [
      "بوووم!! بوشعيب دخل للماتش!",
      "هاك أ سيدي! الخدمة النقية ديال كازا!",
      "شوف الصينية كيفاش نقزات!!",
    ],
    SIP_ATAY: [
      "أحسن أتاي فـ الدار البيضاء، من يدي!",
      "واحد الرشفة باش نحسب ليكم مزيان...",
      "الله يعطيني الصحة على هاد البرّاد!",
    ],
    SMUG: [
      "المول القهوة كيعرف كلشي قبل ما يوقع!",
      "سجّل عندك هاد النقطة أ صاحبي!",
      "القهوة ديالي و الطابلة ديالي!",
    ],
    NERVOUS: [
      "أويلي... هاد السيد ناوي ليا على خزيت!",
      "غير بشوية، راه الكيسان غاليين!",
      "ما عجبنيش هاد الصمت ديالك...",
    ],
    CELEBRATE: [
      "ربحتكم و القهوة كاملة شاهدة!",
      "اليوم الفطور و أتاي عليا أنا!",
      "بوشعيب رقم واحد بلا منازع!",
    ],
    IDLE: [
      "شكون باغي قهوة كحلة ولا أتاي مشحر؟",
      "الطابلة سخونة هاد الليلة!",
    ],
  },
  lalla_fatema: {
    STAREDOWN: [
      "أش هاد الشوفة أ سيدي؟ حشم شوية!",
      "كتحاول تقرا وراقي؟ هيهات أ ولدي!",
      "واش عمرك شفتي سلطانة الكارطة؟",
    ],
    SHOCK: [
      "وا ناااري!! علاش هاد الظلم كامل؟!",
      "حشومة عليك! ما بقاش الاحترام فـ هاد القهوة!",
      "يا ربي السلامة! منين خرجات هاد المصيبة؟!",
    ],
    TABLE_SLAM: [
      "هاك!! باش تعرف مع من كتلعب!",
      "ضربة مراكشية على حقها و طريقها!",
      "السلطانة كتهضر بالكارطة ماشي بالهضرة!",
    ],
    SIP_ATAY: [
      "يا سلام على نعناع مراكش و شيبة!",
      "كنلعب بـ أناقة و كاس أتاي فـ يدي!",
      "رشفة وحدة و نكمّل عليكم كاملين!",
    ],
    SMUG: [
      "طبيعي نربح، القفطان كيجيب الزهر!",
      "شوفو و تعلّمو أ دراري!",
      "هادي غير التسخينة، باقي الكبير جاي!",
    ],
    NERVOUS: [
      "أويلي على هاد الورقة... يا ربي تخرج بخير!",
      "قلبي كيضرب... غير ما يضربنيش دابا!",
      "شنو مخبّي فـ يديك أ مسخوط؟",
    ],
    CELEBRATE: [
      "يووويووي!! الربح ديال لالة فاطمة!",
      "سفقو على السلطانة ديال الطابلة!",
      "خليتكم كاملين كتشوفو فـ بعضياتكم!",
    ],
    IDLE: [
      "العب بالخاطر، مراكش ما فيهاش الزربة...",
      "الزليج كيلمع و الكارطة واجدة!",
    ],
  },
  simo_houma: {
    STAREDOWN: [
      "مالك أ عشيري؟ باغي تحفظ وجهي؟",
      "مكيعطيش معايا هاد البلوف أ صاحبي!",
      "شوف فـ عينيا... عارفك ما عندك والو!",
    ],
    SHOCK: [
      "واااش بصح؟! الكاسكيطة طارت فـ السما!",
      "آاح!! قتلتيني أ خويا، ماشي رجولة هادي!",
      "ناري ناري! هادشي ما كانش فـ الحساب!",
    ],
    TABLE_SLAM: [
      "طراااخ!! هادا هو اللعب ديال الدرب!",
      "بوووم أ عشيري!! هزّ و سكت!",
      "شدّ الطابلة لا تطير!! سيمو هنا!",
    ],
    SIP_ATAY: [
      "واحد الكاس سخون قبل ما نكراشيهم!",
      "أتاي ديال الحومة كيعطي الطاقة!",
      "برّد أعصابك أ عشيري، شرب معانا!",
    ],
    SMUG: [
      "إيزي أ صاحبي... اللعب ساهل!",
      "ولد الدرب ديما سابقكم بـ خطوة!",
      "صافي غير حطّ السوارت و سير!",
    ],
    NERVOUS: [
      "أخويا غير بلاتي، ما ديرش ليا هاد الفعلة!",
      "العرق بارد... واقيلا طحت فـ الفخ!",
      "والله ما عندك رحمة أ صاحبي!",
    ],
    CELEBRATE: [
      "تااااه!! الحومة كاملة كتغوّت!",
      "سيمو الملك!! شكون اللي جاي من بعد؟!",
      "جيبو الكاس الثاني، الربح مضمون!",
    ],
    IDLE: [
      "يلاه أ خويا، سرّع اللعب شوية!",
      "هاد الماتش غادي يدخل للتاريخ!",
    ],
  },
  cheikh_thami: {
    STAREDOWN: [
      "العين مرآة الورق... و أنا قرأتك!",
      "الصمت أبلغ من الكلام أ بني...",
      "نظرتك تكشف كل ما تخفيه يدك!",
    ],
    SHOCK: [
      "سبحان الله! لم أرَ هذه الضربة قادمة!",
      "انقلب السحر على الساحر في رمشة عين!",
      "حتى الحكيم يُفاجأ أحياناً... يا لطيف!",
    ],
    TABLE_SLAM: [
      "نزل الحكم! لا مفرّ من هذه الورقة!",
      "قوة الأطلس تنزل على الطاولة!",
      "هكذا يُحسم الأمر بضربة واحدة!",
    ],
    SIP_ATAY: [
      "أتاي الأطلس يعيد التوازن للروح...",
      "في كل رشفة حكمة و صبر...",
      "الهدوء قبل العاصفة أ بني...",
    ],
    SMUG: [
      "كما توقعت تماماً قبل ثلاث دورات...",
      "الحكمة تنتصر دائماً على التسرّع!",
      "اقرأ الطاولة جيداً في المرة القادمة...",
    ],
    NERVOUS: [
      "هممم... الغيوم تتجمع فوق رأسي!",
      "يبدو أن القدر يختبر صبري اليوم...",
      "حذارِ... هذه اللحظة دقيقة جداً!",
    ],
    CELEBRATE: [
      "النصر للحكمة و الهدوء!",
      "البركة في هذه الطاولة المباركة!",
      "درسٌ مجاني في فن الكارطة!",
    ],
    IDLE: [
      "تأمّل أوراقك جيداً...",
      "لكل ورقة وقتها المناسب...",
    ],
  },
  karim_drift: {
    STAREDOWN: [
      "نزّلت النضاضر باش نشوفك مزيان!!",
      "ما تبلوفيش معايا، أنا كنقرا الطريق!",
      "شوف مزيان... راه الفيتاس غادي يطلع!",
    ],
    SHOCK: [
      "فرانيييت!! شنو هاد الفيرانج القاصح؟!",
      "وااااو!! ضربتيني فـ البارشوك!",
      "الموطور سكت ليا من هاد الورقة!!",
    ],
    TABLE_SLAM: [
      "تيربووو!! طراااخ على الطابلة!",
      "أكسيليري!! هاد الضربة بـ 200 فـ الساعة!",
      "دريفت على الكارطة!! شوف الغبرة!",
    ],
    SIP_ATAY: [
      "أتاي هو البنزين ديالنا فـ الليل!",
      "بيت-ستوب سريع مع كاس مشحر!",
      "كاس واحد و نرجع للسرعة القصوى!",
    ],
    SMUG: [
      "دوبليتكم كاملين فـ المنعرج!!",
      "خليتكم غير كتشوفو فـ الدخان!",
      "كريم الدريفتور ما كيتشدش!",
    ],
    NERVOUS: [
      "أووه... الرادار شدّني هاد المرة!",
      "الفران ما بغاش يشدّ!! عاونوني!",
      "واخا غير بشوية، ما تقلبش الطوموبيل!",
    ],
    CELEBRATE: [
      "بوووديوم!! المركز الأول ديالي!",
      "تيماااكس!! شكون باقي باغي يتسابق؟!",
      "دريفت عالمي و ربح أسطوري!",
    ],
    IDLE: [
      "يلاه نديرو شوية ديال الأكشن!",
      "الليلة فيها الصداع و الضحك!",
    ],
  },
};

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getArchetypeById(
  id: CafeCharacterArchetypeId
): CafeCharacterArchetype {
  return ARCHETYPE_BY_ID[id] ?? MOROCCAN_CAFE_CAST[0];
}

export function assignCafeCharacterArchetype(
  playerId: string,
  seatIndex: number,
  usedIds?: Set<CafeCharacterArchetypeId>,
  preferredId?: CafeCharacterArchetypeId
): CafeCharacterArchetype {
  if (preferredId && ARCHETYPE_BY_ID[preferredId]) {
    usedIds?.add(preferredId);
    return ARCHETYPE_BY_ID[preferredId];
  }
  const startIdx = (hashString(playerId || `seat-${seatIndex}`) + seatIndex * 5) % MOROCCAN_CAFE_CAST.length;
  for (let offset = 0; offset < MOROCCAN_CAFE_CAST.length; offset++) {
    const candidate = MOROCCAN_CAFE_CAST[(startIdx + offset) % MOROCCAN_CAFE_CAST.length];
    if (!usedIds || !usedIds.has(candidate.id)) {
      usedIds?.add(candidate.id);
      return candidate;
    }
  }
  return MOROCCAN_CAFE_CAST[startIdx];
}

const banterCursorMap = new Map<string, number>();

export function getBanterLine(
  archetypeId: CafeCharacterArchetypeId,
  trigger: BanterTrigger
): string {
  const bank = BANTER_BANK[archetypeId] ?? BANTER_BANK.haj_mokhtar;
  const lines = bank[trigger] ?? bank.STAREDOWN;
  const key = `${archetypeId}:${trigger}`;
  const cursor = banterCursorMap.get(key) ?? 0;
  banterCursorMap.set(key, (cursor + 1) % lines.length);
  return lines[cursor % lines.length];
}

interface SweatParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  active: boolean;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  dir: THREE.Vector3;
  baseRotZ: number;
  age: number;
  life: number;
  active: boolean;
}

interface ConfettiParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  life: number;
  active: boolean;
}

export interface CafeCharacterHandle {
  playerId: string;
  seatIndex: number;
  archetype: CafeCharacterArchetype;
  root: THREE.Group;
  chairGroup: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  hatGroup: THREE.Group;
  tasselPivot: THREE.Group | null;
  glassesGroup: THREE.Group | null;
  leftEyeSocket: THREE.Group;
  rightEyeSocket: THREE.Group;
  leftPupil: THREE.Group;
  rightPupil: THREE.Group;
  leftUpperLid: THREE.Mesh;
  rightUpperLid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouthGroup: THREE.Group;
  mouthInner: THREE.Mesh;
  leftArmGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  handsGroup: THREE.Group;
  sipCupGroup: THREE.Group;
  sipSteamWisps: THREE.Mesh[];
  cardSlots: THREE.Mesh[];
  turnHaloMat: THREE.MeshBasicMaterial;
  faceHitbox: THREE.Mesh;
  baseYaw: number;
  isActiveTurn: boolean;
  cardCount: number;
  reaction: CafeReactionKind;
  reactionAge: number;
  reactionDuration: number;
  slamImpactFired: boolean;
  hatOffsetY: number;
  hatVelY: number;
  hatTiltZ: number;
  glassesSlide: number;
  blinkTimer: number;
  blinkProgress: number;
  currentHeadYaw: number;
  currentHeadPitch: number;
  nervousSweatCooldown: number;
  sweatPool: SweatParticle[];
  sparkPool: SparkParticle[];
  confettiPool: ConfettiParticle[];
  setCardCount: (count: number) => void;
  setActiveTurn: (active: boolean) => void;
  triggerReaction: (reaction: CafeReactionKind, durationOverride?: number) => void;
}

function createStripedShirtTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#1e3a5f";
    for (let x = 0; x < 128; x += 16) {
      ctx.fillRect(x, 0, 6, 128);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFallbackCardBackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 180;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#7f1d1d";
    ctx.fillRect(0, 0, 128, 180);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 112, 164);
    ctx.fillStyle = "#065f46";
    ctx.fillRect(16, 16, 96, 148);
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 34);
    ctx.lineTo(98, 90);
    ctx.lineTo(64, 146);
    ctx.lineTo(30, 90);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(64, 90, 14, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMoroccanCharacter(params: {
  playerId: string;
  seatIndex: number;
  archetype: CafeCharacterArchetype;
  teamColorHex?: string;
  cardBackTexture?: THREE.Texture;
}): CafeCharacterHandle {
  const { playerId, seatIndex, archetype, teamColorHex, cardBackTexture } = params;
  const root = new THREE.Group();
  root.name = `CafeChar_${archetype.id}_${playerId}`;

  const skinMat = new THREE.MeshStandardMaterial({
    color: archetype.skinColor,
    roughness: 0.56,
    metalness: 0.04,
  });
  const outfitMat = new THREE.MeshStandardMaterial({
    color: archetype.outfitMain,
    roughness: archetype.id === "karim_drift" ? 0.34 : 0.72,
    metalness: archetype.id === "karim_drift" ? 0.24 : 0.08,
    map: archetype.id === "bouchaib" ? createStripedShirtTexture() : null,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: archetype.outfitSecondary,
    roughness: 0.74,
    metalness: 0.06,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: archetype.outfitAccent,
    roughness: 0.28,
    metalness: 0.78,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: archetype.hairColor,
    roughness: 0.78,
    metalness: 0.05,
  });
  const browMat = new THREE.MeshStandardMaterial({
    color: archetype.browColor,
    roughness: 0.76,
  });

  // =========================================================================
  // 1. Active Turn Floor Halo & Carved Moroccan Cedar Chair
  // =========================================================================
  const turnHaloMat = new THREE.MeshBasicMaterial({
    color: teamColorHex || archetype.accentHex,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const turnHalo = new THREE.Mesh(
    new THREE.RingGeometry(1.18, 1.44, 32),
    turnHaloMat
  );
  turnHalo.rotation.x = -Math.PI / 2;
  turnHalo.position.y = 0.04;
  root.add(turnHalo);

  const chairGroup = new THREE.Group();
  root.add(chairGroup);

  const cedarMat = new THREE.MeshStandardMaterial({
    color: "#3d1e0d",
    roughness: 0.44,
    metalness: 0.12,
  });
  const velvetSeatMat = new THREE.MeshStandardMaterial({
    color: "#7c2d12",
    roughness: 0.85,
  });

  // Seat cushion & carved café chair backrest with Moorish arch
  const seatBase = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 0.28, 1.75),
    velvetSeatMat
  );
  seatBase.position.set(0, 0.26, -0.18);
  chairGroup.add(seatBase);

  const leftPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.1, 2.75, 10),
    cedarMat
  );
  leftPost.position.set(-1.02, 1.45, -0.98);
  chairGroup.add(leftPost);

  const rightPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.1, 2.75, 10),
    cedarMat
  );
  rightPost.position.set(1.02, 1.45, -0.98);
  chairGroup.add(rightPost);

  const backPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.96, 1.95, 0.14),
    cedarMat
  );
  backPanel.position.set(0, 1.62, -0.98);
  chairGroup.add(backPanel);

  const backInlay = new THREE.Mesh(
    new THREE.TorusGeometry(0.88, 0.085, 8, 22, Math.PI),
    accentMat
  );
  backInlay.position.set(0, 2.55, -0.96);
  chairGroup.add(backInlay);

  // =========================================================================
  // 2. Articulated Torso (Breathing, Leaning, Recoil, Outfit Craftsmanship)
  // =========================================================================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.42, 0);
  root.add(torsoGroup);

  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 1.14, 1.88, 18),
    outfitMat
  );
  chest.position.set(0, 0.94, 0);
  chest.scale.set(1.12, 1, 0.72);
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Inner shirt / collar
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.56, 0.3, 16),
    secondaryMat
  );
  collar.position.set(0, 1.86, 0.03);
  torsoGroup.add(collar);

  // Outfit-specific signature Moroccan details!
  if (archetype.id === "haj_mokhtar") {
    // Embroidered burgundy Jabador Sfifa gold braid + 4 brass buttons
    const sfifa = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 1.48, 0.12),
      accentMat
    );
    sfifa.position.set(0, 1.05, 0.67);
    torsoGroup.add(sfifa);
    for (let i = 0; i < 4; i++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), accentMat);
      btn.position.set(0, 1.56 - i * 0.28, 0.75);
      torsoGroup.add(btn);
    }
  } else if (archetype.hasApron) {
    // Bouchaib's signature emerald café apron + chest pocket + folded white towel
    const apronMat = new THREE.MeshStandardMaterial({
      color: "#065f46",
      roughness: 0.78,
    });
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 1.32, 0.14),
      apronMat
    );
    apron.position.set(0, 0.74, 0.68);
    torsoGroup.add(apron);

    const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.08), apronMat);
    strapL.position.set(-0.36, 1.56, 0.62);
    torsoGroup.add(strapL);
    const strapR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.08), apronMat);
    strapR.position.set(0.36, 1.56, 0.62);
    torsoGroup.add(strapR);

    const towel = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.42, 0.16),
      new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.9 })
    );
    towel.position.set(0.55, 0.56, 0.72);
    towel.rotation.z = -0.18;
    torsoGroup.add(towel);
  } else if (archetype.hasPendant) {
    // Lalla Fatema's Marrakech embroidered Kaftan Sfifa + ornate hammered gold pendant
    const sfifa = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 1.62, 0.12),
      accentMat
    );
    sfifa.position.set(0, 0.98, 0.67);
    torsoGroup.add(sfifa);

    const chainRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.032, 8, 20, Math.PI),
      accentMat
    );
    chainRing.position.set(0, 1.82, 0.46);
    chainRing.rotation.z = Math.PI;
    chainRing.rotation.x = 0.45;
    torsoGroup.add(chainRing);

    const medallion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.04, 16),
      accentMat
    );
    medallion.rotation.x = Math.PI / 2;
    medallion.position.set(0, 1.46, 0.74);
    torsoGroup.add(medallion);
  } else if (archetype.hasGoldChain) {
    // Simo's hoodie lapels + gleaming chunky gold chain
    const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.45, 0.14), secondaryMat);
    lapelL.position.set(-0.24, 1.05, 0.66);
    torsoGroup.add(lapelL);
    const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.45, 0.14), secondaryMat);
    lapelR.position.set(0.24, 1.05, 0.66);
    torsoGroup.add(lapelR);

    const chain = new THREE.Mesh(
      new THREE.TorusGeometry(0.38, 0.052, 10, 22, Math.PI),
      accentMat
    );
    chain.position.set(0, 1.76, 0.46);
    chain.rotation.z = Math.PI;
    chain.rotation.x = 0.42;
    torsoGroup.add(chain);
  } else if (archetype.hasTesbih) {
    // Cheikh Thami's cream woven Djellaba placket + amber Tesbih prayer beads
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 0.1), secondaryMat);
    placket.position.set(0, 1.04, 0.68);
    torsoGroup.add(placket);

    const amberMat = new THREE.MeshStandardMaterial({
      color: "#f59e0b",
      roughness: 0.18,
      metalness: 0.15,
      emissive: "#78350f",
      emissiveIntensity: 0.35,
    });
    for (let b = 0; b < 9; b++) {
      const t = (b / 8) * Math.PI;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), amberMat);
      bead.position.set(Math.cos(t) * 0.34, 1.56 - Math.sin(t) * 0.34, 0.72);
      torsoGroup.add(bead);
    }
  } else {
    // Karim Drift's leather jacket V-collar & crimson tee + metallic zipper
    const tee = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.25, 0.12), secondaryMat);
    tee.position.set(0, 1.12, 0.65);
    torsoGroup.add(tee);
    const zipL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.32, 0.14), accentMat);
    zipL.position.set(-0.24, 1.08, 0.68);
    torsoGroup.add(zipL);
    const zipR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.32, 0.14), accentMat);
    zipR.position.set(0.24, 1.08, 0.68);
    torsoGroup.add(zipR);
  }

  // Shoulders
  const shoulderGeo = new THREE.SphereGeometry(0.45, 14, 12);
  const leftShoulder = new THREE.Mesh(shoulderGeo, outfitMat);
  leftShoulder.position.set(-1.02, 1.58, 0.04);
  torsoGroup.add(leftShoulder);
  const rightShoulder = new THREE.Mesh(shoulderGeo, outfitMat);
  rightShoulder.position.set(1.02, 1.58, 0.04);
  torsoGroup.add(rightShoulder);

  // Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.35, 0.44, 14),
    skinMat
  );
  neck.position.set(0, 2.08, 0.04);
  torsoGroup.add(neck);

  // =========================================================================
  // 3. Articulated Expressive Head (Live Eyes, Brows, Jaw-Drop, Hats, Glasses!)
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.7, 0.08);
  torsoGroup.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.69, 24, 20), skinMat);
  cranium.scale.set(0.95, 1.09, 0.96);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.15, 10, 8);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.65, -0.02, -0.02);
  headGroup.add(leftEar);
  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.position.set(0.65, -0.02, -0.02);
  headGroup.add(rightEar);

  // Warm sculpted nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.3, 12), skinMat);
  nose.position.set(0, -0.04, 0.69);
  nose.rotation.x = Math.PI * 0.42;
  headGroup.add(nose);

  // Subtle warm cheeks
  const cheekMat = new THREE.MeshStandardMaterial({
    color: "#d97757",
    roughness: 0.75,
    transparent: true,
    opacity: 0.26,
  });
  const cheekGeo = new THREE.SphereGeometry(0.16, 10, 8);
  const cheekL = new THREE.Mesh(cheekGeo, cheekMat);
  cheekL.position.set(-0.34, -0.14, 0.54);
  cheekL.scale.set(1.1, 0.75, 0.5);
  headGroup.add(cheekL);
  const cheekR = new THREE.Mesh(cheekGeo, cheekMat);
  cheekR.position.set(0.34, -0.14, 0.54);
  cheekR.scale.set(1.1, 0.75, 0.5);
  headGroup.add(cheekR);

  // Glossy Expressive Eyes
  const scleraMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.12,
    metalness: 0.02,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: archetype.irisColor,
    roughness: 0.1,
    metalness: 0.18,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: "#09090b" });
  const glintMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const lidMat = new THREE.MeshStandardMaterial({
    color: archetype.skinColor,
    roughness: 0.62,
  });
  const kohlMat = new THREE.MeshBasicMaterial({ color: "#111827" });

  const buildEye = (side: -1 | 1) => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.255, 0.12, 0.565);
    headGroup.add(eyeSocket);

    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 16, 14),
      scleraMat
    );
    sclera.scale.set(1.08, 0.96, 0.68);
    eyeSocket.add(sclera);

    if (archetype.hasKohlEyes) {
      const kohlRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.148, 0.022, 8, 18),
        kohlMat
      );
      kohlRing.position.z = 0.052;
      kohlRing.scale.set(1.12, 0.9, 1);
      eyeSocket.add(kohlRing);
    }

    const pupilGroup = new THREE.Group();
    pupilGroup.position.set(0, 0, 0.095);
    eyeSocket.add(pupilGroup);

    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.086, 16), irisMat);
    pupilGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.048, 14), pupilMat);
    pupil.position.z = 0.004;
    pupilGroup.add(pupil);

    const glint = new THREE.Mesh(new THREE.CircleGeometry(0.022, 10), glintMat);
    glint.position.set(0.026, 0.029, 0.008);
    pupilGroup.add(glint);

    const upperLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
      lidMat
    );
    upperLid.scale.set(1.1, 1.0, 0.75);
    upperLid.rotation.x = -0.78;
    eyeSocket.add(upperLid);

    return { eyeSocket, pupilGroup, upperLid };
  };

  const leftEye = buildEye(-1);
  const rightEye = buildEye(1);

  // Expressive Independent Eyebrows (thick for Bouchaib/Haj, arched for Lalla Fatema)
  const browThick = archetype.id === "bouchaib" || archetype.id === "haj_mokhtar" ? 0.068 : 0.05;
  const browGeo = new THREE.BoxGeometry(0.28, browThick, 0.08);
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-0.255, 0.31, 0.625);
  headGroup.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(0.255, 0.31, 0.625);
  headGroup.add(rightBrow);

  // Animated Mouth + Jaw-Drop Dark Cavity!
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.26, 0.615);
  headGroup.add(mouthGroup);

  const lipMat = new THREE.MeshStandardMaterial({
    color: archetype.hasKohlEyes ? "#9f1239" : "#7c2d12",
    roughness: 0.45,
  });
  const mouthLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.05, 0.06),
    lipMat
  );
  mouthGroup.add(mouthLine);

  const mouthInnerMat = new THREE.MeshBasicMaterial({ color: "#1c0a0a" });
  const mouthInner = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 12, 10),
    mouthInnerMat
  );
  mouthInner.scale.set(1.0, 0.01, 0.55);
  mouthInner.position.set(0, -0.02, 0.01);
  mouthGroup.add(mouthInner);

  // Mustache & Beard Craftsmanship
  if (archetype.hasMustache) {
    const stacheMat = new THREE.MeshStandardMaterial({
      color: archetype.mustacheColor || archetype.hairColor,
      roughness: 0.78,
    });
    const isBigStache = archetype.id === "haj_mokhtar";
    const stacheGeo = new THREE.CapsuleGeometry(
      isBigStache ? 0.075 : 0.052,
      isBigStache ? 0.19 : 0.14,
      6,
      10
    );
    const stacheL = new THREE.Mesh(stacheGeo, stacheMat);
    stacheL.position.set(-0.125, -0.155, 0.645);
    stacheL.rotation.z = Math.PI * 0.43;
    headGroup.add(stacheL);
    const stacheR = new THREE.Mesh(stacheGeo, stacheMat);
    stacheR.position.set(0.125, -0.155, 0.645);
    stacheR.rotation.z = -Math.PI * 0.43;
    headGroup.add(stacheR);
  }

  if (archetype.hasBeard) {
    const beardMat = new THREE.MeshStandardMaterial({
      color: archetype.beardColor || archetype.hairColor,
      roughness: 0.84,
    });
    const isFullBeard = archetype.id === "cheikh_thami";
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(isFullBeard ? 0.54 : 0.46, 16, 12),
      beardMat
    );
    beard.scale.set(0.92, isFullBeard ? 0.85 : 0.58, 0.72);
    beard.position.set(0, isFullBeard ? -0.44 : -0.36, 0.32);
    headGroup.add(beard);
  }

  // =========================================================================
  // 4. Glasses / Sunglasses Group (Slides/Tilts down nose on Shock/Staredown!)
  // =========================================================================
  let glassesGroup: THREE.Group | null = null;
  if (archetype.glassesKind !== "NONE") {
    glassesGroup = new THREE.Group();
    glassesGroup.position.set(0, 0.11, 0.72);
    headGroup.add(glassesGroup);

    const frameGoldMat = new THREE.MeshStandardMaterial({
      color: archetype.glassesKind === "SUNSET_SHADES" ? "#18181b" : "#fbbf24",
      roughness: 0.22,
      metalness: 0.88,
    });

    const isReading = archetype.glassesKind === "READING_GOLD";
    const lensMat = new THREE.MeshPhysicalMaterial({
      color:
        archetype.glassesKind === "AVIATOR_DARK"
          ? "#090d16"
          : archetype.glassesKind === "SUNSET_SHADES"
            ? "#f97316"
            : "#e0f2fe",
      roughness: 0.08,
      metalness: archetype.glassesKind === "AVIATOR_DARK" ? 0.65 : 0.2,
      transparent: true,
      opacity: isReading ? 0.34 : 0.86,
      clearcoat: 1.0,
    });

    const lensRadius = isReading ? 0.175 : 0.205;
    for (const side of [-1, 1] as const) {
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(lensRadius, 0.022, 8, 22),
        frameGoldMat
      );
      rim.position.set(side * 0.255, 0, 0);
      if (!isReading) rim.scale.set(1.12, 0.84, 1);
      glassesGroup.add(rim);

      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(lensRadius - 0.012, 18),
        lensMat
      );
      lens.position.set(side * 0.255, 0, -0.005);
      if (!isReading) lens.scale.set(1.12, 0.84, 1);
      glassesGroup.add(lens);

      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.032, 0.68),
        frameGoldMat
      );
      arm.position.set(side * (0.255 + lensRadius), 0.02, -0.34);
      glassesGroup.add(arm);
    }

    const bridge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8),
      frameGoldMat
    );
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.03, 0);
    glassesGroup.add(bridge);
  }

  // =========================================================================
  // 5. Poppable Headwear / Hair Group (Pops into the air on SHOCK!)
  // =========================================================================
  const hatGroup = new THREE.Group();
  headGroup.add(hatGroup);
  let tasselPivot: THREE.Group | null = null;

  if (archetype.hatKind === "TARBOUCHE") {
    // Classic Moroccan Crimson Fez Tarbouche with swinging black silk tassel!
    const fezMat = new THREE.MeshStandardMaterial({
      color: "#b91c1c",
      roughness: 0.74,
    });
    const fez = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.56, 0.66, 22),
      fezMat
    );
    fez.position.set(0, 0.78, -0.02);
    fez.castShadow = true;
    hatGroup.add(fez);

    const fezBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.565, 0.575, 0.1, 22),
      accentMat
    );
    fezBand.position.set(0, 0.48, -0.02);
    hatGroup.add(fezBand);

    tasselPivot = new THREE.Group();
    tasselPivot.position.set(0.06, 1.12, -0.02);
    hatGroup.add(tasselPivot);

    const tasselMat = new THREE.MeshStandardMaterial({
      color: "#111827",
      roughness: 0.8,
    });
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.032, 0.46, 8),
      tasselMat
    );
    cord.position.set(0.26, -0.16, 0.08);
    cord.rotation.z = -0.62;
    tasselPivot.add(cord);

    const puff = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.24, 10),
      tasselMat
    );
    puff.position.set(0.43, -0.34, 0.12);
    tasselPivot.add(puff);
  } else if (archetype.hatKind === "KAFTAN_SCARF") {
    // Draped Marrakech Silk Headscarf + Golden Forehead Brooch
    const scarfMat = new THREE.MeshStandardMaterial({
      color: "#059669",
      roughness: 0.52,
      metalness: 0.18,
    });
    const wrap = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
      scarfMat
    );
    wrap.position.set(0, 0.06, -0.04);
    hatGroup.add(wrap);

    const drapeGeo = new THREE.CylinderGeometry(0.22, 0.34, 0.92, 12);
    const drapeL = new THREE.Mesh(drapeGeo, scarfMat);
    drapeL.position.set(-0.56, -0.36, -0.1);
    drapeL.rotation.z = 0.16;
    hatGroup.add(drapeL);
    const drapeR = new THREE.Mesh(drapeGeo, scarfMat);
    drapeR.position.set(0.56, -0.36, -0.1);
    drapeR.rotation.z = -0.16;
    hatGroup.add(drapeR);

    const goldBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.045, 8, 24, Math.PI),
      accentMat
    );
    goldBand.position.set(0, 0.36, 0.18);
    goldBand.rotation.x = 0.28;
    hatGroup.add(goldBand);

    const brooch = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), accentMat);
    brooch.position.set(0, 0.55, 0.62);
    hatGroup.add(brooch);
  } else if (archetype.hatKind === "BACKWARDS_CAP") {
    // Simo's trendy backwards snapback cap (pops right off on Shock!)
    const capMat = new THREE.MeshStandardMaterial({
      color: "#0f766e",
      roughness: 0.65,
    });
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.69, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      capMat
    );
    crown.position.set(0, 0.2, -0.01);
    hatGroup.add(crown);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.075, 0.54),
      new THREE.MeshStandardMaterial({ color: "#18181b", roughness: 0.55 })
    );
    visor.position.set(0, 0.23, -0.68);
    visor.rotation.x = 0.14;
    hatGroup.add(visor);

    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.05), accentMat);
    emblem.position.set(0, 0.46, 0.64);
    hatGroup.add(emblem);
  } else if (archetype.hatKind === "DJELLABA_HOOD") {
    // Atlas Sage pointed Moroccan Djellaba Qob hood
    const hoodMat = new THREE.MeshStandardMaterial({
      color: archetype.outfitMain,
      roughness: 0.84,
    });
    const hoodShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.81, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.68),
      hoodMat
    );
    hoodShell.position.set(0, 0.06, -0.14);
    hoodShell.rotation.x = -0.22;
    hatGroup.add(hoodShell);

    const qobPoint = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.72, 12), hoodMat);
    qobPoint.position.set(0, 0.84, -0.58);
    qobPoint.rotation.x = -0.64;
    hatGroup.add(qobPoint);
  } else if (archetype.hatKind === "STYLED_HAIR") {
    // Karim's sleek swept pompadour hair + spikes
    const hairBase = new THREE.Mesh(
      new THREE.SphereGeometry(0.69, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.48),
      hairMat
    );
    hairBase.position.set(0, 0.2, -0.04);
    hatGroup.add(hairBase);

    for (let i = -2; i <= 2; i++) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 8), hairMat);
      tuft.position.set(i * 0.18, 0.74, 0.16 - Math.abs(i) * 0.08);
      tuft.rotation.x = -0.35;
      tuft.rotation.z = -i * 0.14;
      hatGroup.add(tuft);
    }
  } else {
    // Bouchaib's classic Casablanca neat crop + side temples
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.46),
      hairMat
    );
    hairCap.position.set(0, 0.22, -0.05);
    hatGroup.add(hairCap);
  }

  // =========================================================================
  // 6. Articulated Arms, Hands, Dynamic 3D Card Fan & Atay Sip Cup!
  // =========================================================================
  const handsGroup = new THREE.Group();
  handsGroup.position.set(0, 1.04, 0.98);
  torsoGroup.add(handsGroup);

  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.92, 1.48, 0.12);
  torsoGroup.add(leftArmGroup);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.92, 1.48, 0.12);
  torsoGroup.add(rightArmGroup);

  const sleeveGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.92, 10);
  const handGeo = new THREE.SphereGeometry(0.22, 12, 10);

  const leftSleeve = new THREE.Mesh(sleeveGeo, outfitMat);
  leftSleeve.position.set(0.18, -0.34, 0.44);
  leftSleeve.rotation.x = Math.PI * 0.34;
  leftSleeve.rotation.z = 0.24;
  leftArmGroup.add(leftSleeve);

  const leftHand = new THREE.Mesh(handGeo, skinMat);
  leftHand.position.set(0.32, -0.5, 0.86);
  leftArmGroup.add(leftHand);

  const rightSleeve = new THREE.Mesh(sleeveGeo, outfitMat);
  rightSleeve.position.set(-0.18, -0.34, 0.44);
  rightSleeve.rotation.x = Math.PI * 0.34;
  rightSleeve.rotation.z = -0.24;
  rightArmGroup.add(rightSleeve);

  const rightHand = new THREE.Mesh(handGeo, skinMat);
  rightHand.position.set(-0.32, -0.5, 0.86);
  rightArmGroup.add(rightHand);

  // Miniature Moroccan Kass d'Atay (Mint Tea Glass) for SIP_ATAY emote!
  const sipCupGroup = new THREE.Group();
  sipCupGroup.position.set(0.54, 1.15, 0.95);
  sipCupGroup.visible = false;
  torsoGroup.add(sipCupGroup);

  const sipGlassMat = new THREE.MeshPhysicalMaterial({
    color: "#fef3c7",
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.65,
    clearcoat: 1.0,
  });
  const sipCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.12, 0.38, 14),
    sipGlassMat
  );
  sipCupGroup.add(sipCup);

  const sipTea = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.105, 0.27, 14),
    new THREE.MeshStandardMaterial({
      color: "#d97706",
      emissive: "#92400e",
      emissiveIntensity: 0.5,
      roughness: 0.15,
    })
  );
  sipTea.position.y = -0.02;
  sipCupGroup.add(sipTea);

  const sipBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165, 0.152, 0.09, 14, 1, true),
    accentMat
  );
  sipBand.position.y = 0.08;
  sipCupGroup.add(sipBand);

  const sipSteamWisps: THREE.Mesh[] = [];
  const sipSteamGeo = new THREE.SphereGeometry(0.06, 8, 8);
  for (let s = 0; s < 3; s++) {
    const smat = new THREE.MeshBasicMaterial({
      color: "#fffbeb",
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const wisp = new THREE.Mesh(sipSteamGeo, smat);
    wisp.position.set(0, 0.25 + s * 0.16, 0);
    sipCupGroup.add(wisp);
    sipSteamWisps.push(wisp);
  }

  // Dynamic 3D Card Fan (supports up to 14 visible cards cleanly for Ronda, Rami 71, and Hez 2!)
  const MAX_FAN_CARDS = 14;
  const fanBackTex = cardBackTexture || createFallbackCardBackTexture();
  const cardGeo = new THREE.BoxGeometry(0.56, 0.84, 0.022);
  const cardEdgeMat = new THREE.MeshStandardMaterial({
    color: "#f8fafc",
    roughness: 0.5,
  });
  const cardBackMat = new THREE.MeshStandardMaterial({
    map: fanBackTex,
    roughness: 0.36,
    metalness: 0.08,
  });
  const cardInnerMat = new THREE.MeshStandardMaterial({
    color: "#fffbeb",
    roughness: 0.45,
  });
  const cardMats = [
    cardEdgeMat,
    cardEdgeMat,
    cardEdgeMat,
    cardEdgeMat,
    cardBackMat,
    cardInnerMat,
  ];

  const cardSlots: THREE.Mesh[] = [];
  for (let i = 0; i < MAX_FAN_CARDS; i++) {
    const c = new THREE.Mesh(cardGeo, cardMats);
    c.visible = false;
    c.castShadow = true;
    handsGroup.add(c);
    cardSlots.push(c);
  }

  // =========================================================================
  // 7. 3D Comedy FX Pools (Sweat Drops, Electric Sparks, Confetti!)
  // =========================================================================
  const fxGroup = new THREE.Group();
  headGroup.add(fxGroup);

  // Comic blue sweat drops
  const sweatGeo = new THREE.ConeGeometry(0.075, 0.22, 10);
  sweatGeo.rotateX(Math.PI);
  const sweatMat = new THREE.MeshStandardMaterial({
    color: "#38bdf8",
    emissive: "#0284c7",
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.1,
  });
  const sweatPool: SweatParticle[] = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(sweatGeo, sweatMat);
    m.visible = false;
    fxGroup.add(m);
    sweatPool.push({
      mesh: m,
      vel: new THREE.Vector3(),
      age: 0,
      life: 0.9,
      active: false,
    });
  }

  // Comic electric / shock sparks
  const sparkGeo = new THREE.BoxGeometry(0.06, 0.32, 0.06);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: "#fde047",
    transparent: true,
    opacity: 0.95,
  });
  const sparkPool: SparkParticle[] = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(sparkGeo, sparkMat.clone());
    m.visible = false;
    fxGroup.add(m);
    sparkPool.push({
      mesh: m,
      dir: new THREE.Vector3(),
      baseRotZ: 0,
      age: 0,
      life: 0.65,
      active: false,
    });
  }

  // Victory confetti shards
  const confettiColors = ["#fbbf24", "#10b981", "#f43f5e", "#38bdf8", "#f97316"];
  const confettiGeo = new THREE.BoxGeometry(0.14, 0.08, 0.02);
  const confettiPool: ConfettiParticle[] = [];
  for (let i = 0; i < 14; i++) {
    const cMat = new THREE.MeshBasicMaterial({
      color: confettiColors[i % confettiColors.length],
    });
    const m = new THREE.Mesh(confettiGeo, cMat);
    m.visible = false;
    fxGroup.add(m);
    confettiPool.push({
      mesh: m,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      age: 0,
      life: 1.5,
      active: false,
    });
  }

  // =========================================================================
  // 8. Oversized Invisible Raycast Hitbox for Instant Tap-to-Staredown!
  // =========================================================================
  const hitboxMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    colorWrite: false,
    depthWrite: false,
  });
  const faceHitbox = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 10, 8),
    hitboxMat
  );
  faceHitbox.position.set(0, 2.35, 0.25);
  faceHitbox.userData = {
    cafeInteract: "OPPONENT_FACE",
    playerId,
    seatIndex,
    archetypeId: archetype.id,
  };
  torsoGroup.add(faceHitbox);

  const handle: CafeCharacterHandle = {
    playerId,
    seatIndex,
    archetype,
    root,
    chairGroup,
    torsoGroup,
    headGroup,
    hatGroup,
    tasselPivot,
    glassesGroup,
    leftEyeSocket: leftEye.eyeSocket,
    rightEyeSocket: rightEye.eyeSocket,
    leftPupil: leftEye.pupilGroup,
    rightPupil: rightEye.pupilGroup,
    leftUpperLid: leftEye.upperLid,
    rightUpperLid: rightEye.upperLid,
    leftBrow,
    rightBrow,
    mouthGroup,
    mouthInner,
    leftArmGroup,
    rightArmGroup,
    handsGroup,
    sipCupGroup,
    sipSteamWisps,
    cardSlots,
    turnHaloMat,
    faceHitbox,
    baseYaw: 0,
    isActiveTurn: false,
    cardCount: 0,
    reaction: "IDLE",
    reactionAge: 0,
    reactionDuration: 0,
    slamImpactFired: false,
    hatOffsetY: 0,
    hatVelY: 0,
    hatTiltZ: 0,
    glassesSlide: 0,
    blinkTimer: 1.8 + (seatIndex % 4) * 0.9,
    blinkProgress: 0,
    currentHeadYaw: 0,
    currentHeadPitch: 0,
    nervousSweatCooldown: 0.4,
    sweatPool,
    sparkPool,
    confettiPool,
    setCardCount(count: number) {
      this.cardCount = Math.max(0, count);
      const visibleCount = Math.min(MAX_FAN_CARDS, this.cardCount);
      const spreadAngle = Math.min(1.12, 0.22 + visibleCount * 0.085);
      for (let i = 0; i < MAX_FAN_CARDS; i++) {
        const slot = this.cardSlots[i];
        if (i < visibleCount) {
          slot.visible = true;
          const t = visibleCount === 1 ? 0 : i / (visibleCount - 1) - 0.5;
          const angle = t * spreadAngle;
          slot.position.set(
            Math.sin(angle) * 0.88,
            Math.cos(angle) * 0.24 - 0.16,
            i * 0.015
          );
          slot.rotation.set(-0.22, 0, -angle * 0.85);
        } else {
          slot.visible = false;
        }
      }
    },
    setActiveTurn(active: boolean) {
      this.isActiveTurn = active;
    },
    triggerReaction(reaction: CafeReactionKind, durationOverride?: number) {
      this.reaction = reaction;
      this.reactionAge = 0;
      this.slamImpactFired = false;

      const defaultDurations: Record<CafeReactionKind, number> = {
        IDLE: 0,
        THINKING: 2.0,
        SHOCK: 2.3,
        TABLE_SLAM: 1.45,
        SIP_ATAY: 2.6,
        STAREDOWN: 2.8,
        SMUG: 2.2,
        NERVOUS: 3.4,
        CELEBRATE: 3.2,
      };
      this.reactionDuration = durationOverride ?? defaultDurations[reaction];

      if (reaction === "SHOCK") {
        // Launch hat / tarbouche / cap straight up with lively spring velocity!
        this.hatVelY = 4.6;
        this.hatTiltZ = (Math.random() > 0.5 ? 1 : -1) * 0.38;
        spawnSweatBurst(this, 4);
        spawnSparkBurst(this, 7);
      } else if (reaction === "TABLE_SLAM") {
        spawnSparkBurst(this, 6);
      } else if (reaction === "NERVOUS") {
        spawnSweatBurst(this, 2);
      } else if (reaction === "CELEBRATE") {
        spawnConfettiBurst(this);
      }
    },
  };

  return handle;
}

function spawnSweatBurst(handle: CafeCharacterHandle, count: number) {
  let spawned = 0;
  for (const p of handle.sweatPool) {
    if (!p.active && spawned < count) {
      p.active = true;
      p.age = 0;
      p.life = 0.72 + Math.random() * 0.32;
      const side = spawned % 2 === 0 ? 1 : -1;
      p.mesh.position.set(
        side * (0.44 + Math.random() * 0.14),
        0.38 + Math.random() * 0.16,
        0.48
      );
      p.vel.set(side * (0.85 + Math.random() * 0.65), 1.45 + Math.random() * 0.6, 0.35);
      p.mesh.visible = true;
      p.mesh.scale.setScalar(1);
      spawned++;
    }
  }
}

function spawnSparkBurst(handle: CafeCharacterHandle, count: number) {
  let spawned = 0;
  for (let i = 0; i < handle.sparkPool.length && spawned < count; i++) {
    const p = handle.sparkPool[i];
    p.active = true;
    p.age = 0;
    p.life = 0.52 + Math.random() * 0.25;
    const angle = (spawned / Math.max(1, count)) * Math.PI * 1.4 - Math.PI * 0.2;
    p.dir.set(Math.cos(angle), Math.sin(angle) * 0.8 + 0.35, 0.2);
    p.baseRotZ = angle - Math.PI / 2;
    p.mesh.position.set(p.dir.x * 0.55, p.dir.y * 0.55 + 0.25, 0.45);
    p.mesh.rotation.set(0, 0, p.baseRotZ);
    p.mesh.visible = true;
    spawned++;
  }
}

function spawnConfettiBurst(handle: CafeCharacterHandle) {
  for (const p of handle.confettiPool) {
    p.active = true;
    p.age = 0;
    p.life = 1.2 + Math.random() * 0.8;
    p.mesh.position.set(
      (Math.random() - 0.5) * 0.9,
      0.55 + Math.random() * 0.3,
      0.25 + Math.random() * 0.3
    );
    p.vel.set(
      (Math.random() - 0.5) * 2.6,
      2.2 + Math.random() * 1.8,
      (Math.random() - 0.5) * 1.6
    );
    p.rotVel.set(
      (Math.random() - 0.5) * 9,
      (Math.random() - 0.5) * 9,
      (Math.random() - 0.5) * 9
    );
    p.mesh.visible = true;
  }
}

const _tmpWorldHead = new THREE.Vector3();
const _tmpTargetLocal = new THREE.Vector3();
const _invQuat = new THREE.Quaternion();

export function updateMoroccanCharacter(
  handle: CafeCharacterHandle,
  dt: number,
  elapsed: number,
  gazeWorldTarget: THREE.Vector3,
  onTableSlamImpact?: (playerId: string, intensity: number) => void
): void {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));

  // Advance active reaction timer
  if (handle.reaction !== "IDLE") {
    handle.reactionAge += safeDt;
    if (
      handle.reactionDuration > 0 &&
      handle.reactionAge >= handle.reactionDuration
    ) {
      handle.reaction = "IDLE";
      handle.reactionAge = 0;
      handle.reactionDuration = 0;
    }
  }

  const r = handle.reaction;
  const age = handle.reactionAge;
  const phase = elapsed * 1.7 + handle.seatIndex * 1.45;

  // 1. Active Turn Floor Aura Pulse
  const targetHaloOpacity = handle.isActiveTurn
    ? 0.6 + Math.sin(elapsed * 5.2) * 0.24
    : r === "STAREDOWN" || r === "CELEBRATE"
      ? 0.52
      : 0.14;
  handle.turnHaloMat.opacity = THREE.MathUtils.lerp(
    handle.turnHaloMat.opacity,
    targetHaloOpacity,
    safeDt * 8
  );

  // 2. Torso Breathing, Leaning & Reactions
  const breath = Math.sin(phase) * 0.032;
  let targetTorsoZ = 0;
  let targetTorsoX = 0;
  let targetTorsoPitch = 0;
  let targetTorsoY = 0.42 + breath;

  if (r === "STAREDOWN") {
    targetTorsoZ = 0.46 + handle.archetype.leanAggression * 0.45;
    targetTorsoPitch = 0.22;
  } else if (r === "SHOCK") {
    const recoil = Math.exp(-age * 2.2);
    targetTorsoZ = -0.38 * recoil;
    targetTorsoPitch = -0.2 * recoil;
  } else if (r === "TABLE_SLAM") {
    if (age < 0.2) {
      targetTorsoZ = -0.18;
      targetTorsoPitch = -0.14;
    } else if (age < 0.55) {
      targetTorsoZ = 0.52;
      targetTorsoPitch = 0.3;
    } else {
      targetTorsoZ = 0.18;
      targetTorsoPitch = 0.08;
    }
  } else if (r === "NERVOUS") {
    targetTorsoZ = -0.12;
    targetTorsoX = Math.sin(elapsed * 32) * 0.035;
    targetTorsoPitch = 0.1;
  } else if (r === "SMUG") {
    targetTorsoZ = -0.08;
    targetTorsoY += Math.abs(Math.sin(elapsed * 4.2)) * 0.07;
  } else if (r === "CELEBRATE") {
    targetTorsoY += Math.abs(Math.sin(elapsed * 7.8)) * 0.22;
    targetTorsoPitch = -0.06;
  } else if (handle.isActiveTurn || r === "THINKING") {
    targetTorsoZ = 0.2 + handle.archetype.leanAggression * 0.35;
    targetTorsoPitch = 0.1;
  }

  handle.torsoGroup.position.x = THREE.MathUtils.lerp(
    handle.torsoGroup.position.x,
    targetTorsoX,
    safeDt * 12
  );
  handle.torsoGroup.position.y = THREE.MathUtils.lerp(
    handle.torsoGroup.position.y,
    targetTorsoY,
    safeDt * 10
  );
  handle.torsoGroup.position.z = THREE.MathUtils.lerp(
    handle.torsoGroup.position.z,
    targetTorsoZ,
    safeDt * 9
  );
  handle.torsoGroup.rotation.x = THREE.MathUtils.lerp(
    handle.torsoGroup.rotation.x,
    targetTorsoPitch,
    safeDt * 9
  );

  // 3. Live Eye-Tracking & Head Rotation toward Camera / Table Target
  handle.headGroup.getWorldPosition(_tmpWorldHead);
  _tmpTargetLocal.copy(gazeWorldTarget).sub(_tmpWorldHead);
  handle.root.getWorldQuaternion(_invQuat).invert();
  _tmpTargetLocal.applyQuaternion(_invQuat);

  let desiredHeadYaw = THREE.MathUtils.clamp(
    Math.atan2(_tmpTargetLocal.x, Math.max(0.5, _tmpTargetLocal.z)),
    -0.58,
    0.58
  );
  let desiredHeadPitch = THREE.MathUtils.clamp(
    -Math.atan2(
      _tmpTargetLocal.y,
      Math.hypot(_tmpTargetLocal.x, _tmpTargetLocal.z)
    ),
    -0.3,
    0.34
  );

  if (r === "SIP_ATAY") {
    const sipT = THREE.MathUtils.clamp((age - 0.35) / 1.15, 0, 1);
    const tiltBack = Math.sin(sipT * Math.PI);
    desiredHeadPitch = -0.34 * tiltBack;
    desiredHeadYaw *= 0.25;
  } else if (r === "SMUG") {
    desiredHeadPitch += Math.sin(elapsed * 5.2) * 0.12;
    desiredHeadYaw += Math.sin(elapsed * 2.4) * 0.1;
  } else if (r === "SHOCK") {
    desiredHeadPitch = -0.18;
  } else if (r === "NERVOUS") {
    desiredHeadYaw += Math.sin(elapsed * 8.5) * 0.22;
  } else if (r === "CELEBRATE") {
    desiredHeadPitch = -0.12 + Math.sin(elapsed * 9) * 0.08;
  }

  handle.currentHeadYaw = THREE.MathUtils.lerp(
    handle.currentHeadYaw,
    desiredHeadYaw,
    safeDt * (r === "STAREDOWN" || r === "SHOCK" ? 13 : 6.5)
  );
  handle.currentHeadPitch = THREE.MathUtils.lerp(
    handle.currentHeadPitch,
    desiredHeadPitch,
    safeDt * (r === "STAREDOWN" || r === "SHOCK" ? 13 : 6.5)
  );

  handle.headGroup.rotation.y = handle.currentHeadYaw;
  handle.headGroup.rotation.x = handle.currentHeadPitch;
  handle.headGroup.rotation.z =
    r === "STAREDOWN"
      ? 0.08
      : r === "SMUG"
        ? -0.09
        : Math.sin(phase * 0.7) * 0.03;

  // 4. Pupils & Darting Saccades
  let pupilX = THREE.MathUtils.clamp(desiredHeadYaw * 0.085, -0.048, 0.048);
  let pupilY = THREE.MathUtils.clamp(-desiredHeadPitch * 0.065, -0.036, 0.036);
  if (r === "NERVOUS") {
    pupilX = Math.sin(elapsed * 14.5) * 0.052;
    pupilY = Math.cos(elapsed * 9.0) * 0.022;
  } else if (r === "STAREDOWN") {
    pupilX *= 0.45;
    pupilY *= 0.45;
  }
  handle.leftPupil.position.x = pupilX;
  handle.leftPupil.position.y = pupilY;
  handle.rightPupil.position.x = pupilX;
  handle.rightPupil.position.y = pupilY;

  // 5. Blinking, Eyelids, Eye Bulge, Eyebrows & Jaw-Drop Mouth!
  handle.blinkTimer -= safeDt;
  if (handle.blinkTimer <= 0 && handle.blinkProgress <= 0) {
    handle.blinkProgress = 1;
    handle.blinkTimer = 2.4 + ((handle.seatIndex * 1.13 + elapsed) % 3.2);
  }
  let blinkClosed = 0;
  if (handle.blinkProgress > 0) {
    handle.blinkProgress = Math.max(0, handle.blinkProgress - safeDt * 6.5);
    blinkClosed = Math.sin(handle.blinkProgress * Math.PI);
  }

  let lidOpenAngle = -0.82;
  let eyeScale = 1.0;
  let leftBrowY = 0.31;
  let rightBrowY = 0.31;
  let leftBrowRotZ = 0;
  let rightBrowRotZ = 0;
  let mouthOpenY = 0.01;
  let mouthScaleX = 1.0;
  let mouthRotZ = 0;

  if (r === "SHOCK") {
    lidOpenAngle = -1.26;
    eyeScale = 1.24;
    leftBrowY = 0.43;
    rightBrowY = 0.43;
    leftBrowRotZ = 0.24;
    rightBrowRotZ = -0.24;
    mouthOpenY = 1.35;
    mouthScaleX = 1.2;
  } else if (r === "STAREDOWN") {
    // Classic intense squint + "The Rock" single eyebrow raise!
    lidOpenAngle = -0.28;
    const twitch = 0.06 + Math.sin(elapsed * 8.5) * 0.025;
    leftBrowY = 0.25;
    leftBrowRotZ = -0.24;
    rightBrowY = 0.4 + twitch;
    rightBrowRotZ = 0.2;
    mouthScaleX = 0.85;
    mouthRotZ = 0.1;
  } else if (r === "TABLE_SLAM") {
    lidOpenAngle = -0.5;
    leftBrowY = 0.24;
    rightBrowY = 0.24;
    leftBrowRotZ = -0.32;
    rightBrowRotZ = 0.32;
    mouthOpenY = age > 0.16 && age < 0.7 ? 1.05 : 0.25;
  } else if (r === "SIP_ATAY") {
    lidOpenAngle = -0.18; // Blissful satisfied eyes
    leftBrowY = 0.35;
    rightBrowY = 0.35;
    mouthScaleX = 0.72;
  } else if (r === "SMUG") {
    lidOpenAngle = -0.45;
    leftBrowY = 0.36;
    leftBrowRotZ = 0.15;
    rightBrowY = 0.29;
    mouthRotZ = 0.18;
    mouthScaleX = 1.15;
  } else if (r === "NERVOUS") {
    lidOpenAngle = -1.05;
    eyeScale = 1.1;
    leftBrowY = 0.37;
    rightBrowY = 0.37;
    leftBrowRotZ = 0.26;
    rightBrowRotZ = -0.26;
    mouthScaleX = 0.75;
    mouthOpenY = 0.24;
  } else if (r === "CELEBRATE") {
    lidOpenAngle = -0.95;
    leftBrowY = 0.39;
    rightBrowY = 0.39;
    mouthOpenY = 0.85;
    mouthScaleX = 1.25;
  }

  const finalLidRot = THREE.MathUtils.lerp(lidOpenAngle, 0.24, blinkClosed);
  handle.leftUpperLid.rotation.x = THREE.MathUtils.lerp(
    handle.leftUpperLid.rotation.x,
    finalLidRot,
    safeDt * 18
  );
  handle.rightUpperLid.rotation.x = THREE.MathUtils.lerp(
    handle.rightUpperLid.rotation.x,
    finalLidRot,
    safeDt * 18
  );
  handle.leftEyeSocket.scale.setScalar(
    THREE.MathUtils.lerp(handle.leftEyeSocket.scale.x, eyeScale, safeDt * 14)
  );
  handle.rightEyeSocket.scale.setScalar(
    THREE.MathUtils.lerp(handle.rightEyeSocket.scale.x, eyeScale, safeDt * 14)
  );

  handle.leftBrow.position.y = THREE.MathUtils.lerp(handle.leftBrow.position.y, leftBrowY, safeDt * 14);
  handle.rightBrow.position.y = THREE.MathUtils.lerp(handle.rightBrow.position.y, rightBrowY, safeDt * 14);
  handle.leftBrow.rotation.z = THREE.MathUtils.lerp(handle.leftBrow.rotation.z, leftBrowRotZ, safeDt * 14);
  handle.rightBrow.rotation.z = THREE.MathUtils.lerp(handle.rightBrow.rotation.z, rightBrowRotZ, safeDt * 14);

  handle.mouthInner.scale.y = THREE.MathUtils.lerp(handle.mouthInner.scale.y, mouthOpenY, safeDt * 16);
  handle.mouthGroup.scale.x = THREE.MathUtils.lerp(handle.mouthGroup.scale.x, mouthScaleX, safeDt * 14);
  handle.mouthGroup.rotation.z = THREE.MathUtils.lerp(handle.mouthGroup.rotation.z, mouthRotZ, safeDt * 14);

  // 6. Hat / Tarbouche / Cap Spring-Bounce Pop Physics + Tassel Swing!
  if (handle.hatOffsetY > 0.001 || Math.abs(handle.hatVelY) > 0.01) {
    handle.hatVelY -= 16.5 * safeDt; // Gravity
    handle.hatOffsetY += handle.hatVelY * safeDt;
    if (handle.hatOffsetY <= 0) {
      handle.hatOffsetY = 0;
      if (Math.abs(handle.hatVelY) > 0.8) {
        handle.hatVelY = -handle.hatVelY * 0.42; // Elastic bounce back onto head!
      } else {
        handle.hatVelY = 0;
      }
    }
  }
  handle.hatTiltZ = THREE.MathUtils.lerp(handle.hatTiltZ, 0, safeDt * 4.2);
  handle.hatGroup.position.y = handle.hatOffsetY;
  handle.hatGroup.rotation.z = handle.hatTiltZ;

  if (handle.tasselPivot) {
    handle.tasselPivot.rotation.z =
      Math.sin(elapsed * 3.2 + handle.seatIndex) * 0.14 +
      handle.hatVelY * 0.08 +
      handle.currentHeadYaw * 0.3;
  }

  // 7. Glasses / Aviator Sunglasses Physical Slide & Tilt on Shock / Staredown!
  if (handle.glassesGroup) {
    const targetSlide =
      r === "STAREDOWN" ? 1.0 : r === "SHOCK" ? 0.88 : 0.0;
    handle.glassesSlide = THREE.MathUtils.lerp(
      handle.glassesSlide,
      targetSlide,
      safeDt * 10
    );
    handle.glassesGroup.position.y = 0.11 - handle.glassesSlide * 0.16;
    handle.glassesGroup.position.z = 0.72 + handle.glassesSlide * 0.09;
    handle.glassesGroup.rotation.x = handle.glassesSlide * 0.36;
  }

  // 8. Arms, Hands, Card Fan Tremble, Table Slam Impact & Sip Atay Animation!
  let leftArmRotX = 0;
  let rightArmRotX = 0;
  let rightArmRotZ = 0;
  let leftArmRotZ = 0;
  let fanShakeX = 0;
  let fanShakeY = Math.sin(phase) * 0.025;

  if (r === "TABLE_SLAM") {
    if (age < 0.2) {
      // Wind-up arms high!
      const t = age / 0.2;
      leftArmRotX = -1.25 * t;
      rightArmRotX = -1.25 * t;
    } else if (age < 0.32) {
      // Violent downward slam onto table!
      const t = (age - 0.2) / 0.12;
      leftArmRotX = THREE.MathUtils.lerp(-1.25, 0.58, t);
      rightArmRotX = THREE.MathUtils.lerp(-1.25, 0.58, t);
      if (t >= 0.75 && !handle.slamImpactFired) {
        handle.slamImpactFired = true;
        onTableSlamImpact?.(handle.playerId, 1.0);
      }
    } else {
      const relax = THREE.MathUtils.clamp((age - 0.32) / 0.75, 0, 1);
      leftArmRotX = THREE.MathUtils.lerp(0.58, 0, relax);
      rightArmRotX = THREE.MathUtils.lerp(0.58, 0, relax);
    }
  } else if (r === "CELEBRATE") {
    const pump = Math.sin(elapsed * 11.5);
    leftArmRotX = -1.1 + pump * 0.38;
    rightArmRotX = -1.1 - pump * 0.38;
    leftArmRotZ = -0.35;
    rightArmRotZ = 0.35;
  } else if (r === "NERVOUS") {
    fanShakeX = Math.sin(elapsed * 42) * 0.045;
    fanShakeY = Math.cos(elapsed * 36) * 0.028;
    handle.nervousSweatCooldown -= safeDt;
    if (handle.nervousSweatCooldown <= 0) {
      spawnSweatBurst(handle, 1);
      handle.nervousSweatCooldown = 0.58;
    }
  }

  // SIP_ATAY animated tea glass raising smoothly to mouth!
  if (r === "SIP_ATAY") {
    handle.sipCupGroup.visible = true;
    const raise = THREE.MathUtils.clamp(age / 0.45, 0, 1);
    const lower = THREE.MathUtils.clamp((handle.reactionDuration - age) / 0.45, 0, 1);
    const lift = Math.min(raise, lower);
    const smoothLift = lift * lift * (3 - 2 * lift);

    handle.sipCupGroup.position.set(
      THREE.MathUtils.lerp(0.68, 0.14, smoothLift),
      THREE.MathUtils.lerp(1.05, 2.38, smoothLift),
      THREE.MathUtils.lerp(1.02, 0.92, smoothLift)
    );
    handle.sipCupGroup.rotation.x = -0.58 * smoothLift;
    handle.sipCupGroup.rotation.z = 0.24 * smoothLift;
    rightArmRotX = -0.82 * smoothLift;
    rightArmRotZ = 0.22 * smoothLift;

    handle.sipSteamWisps.forEach((wisp, idx) => {
      const wt = (elapsed * 1.15 + idx * 0.33) % 1;
      wisp.position.set(Math.sin(elapsed * 3 + idx) * 0.06, 0.22 + wt * 0.55, 0);
      wisp.scale.setScalar(0.6 + wt * 1.2);
      const mat = wisp.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.sin(wt * Math.PI) * 0.35;
    });
  } else {
    handle.sipCupGroup.visible = false;
  }

  handle.leftArmGroup.rotation.x = THREE.MathUtils.lerp(handle.leftArmGroup.rotation.x, leftArmRotX, safeDt * 16);
  handle.rightArmGroup.rotation.x = THREE.MathUtils.lerp(handle.rightArmGroup.rotation.x, rightArmRotX, safeDt * 16);
  handle.leftArmGroup.rotation.z = THREE.MathUtils.lerp(handle.leftArmGroup.rotation.z, leftArmRotZ, safeDt * 14);
  handle.rightArmGroup.rotation.z = THREE.MathUtils.lerp(handle.rightArmGroup.rotation.z, rightArmRotZ, safeDt * 14);

  handle.handsGroup.position.x = fanShakeX;
  handle.handsGroup.position.y = 1.04 + fanShakeY;

  // 9. Update 3D Comic FX Pools (Sweat Drops, Sparks, Confetti!)
  for (const p of handle.sweatPool) {
    if (!p.active) continue;
    p.age += safeDt;
    if (p.age >= p.life) {
      p.active = false;
      p.mesh.visible = false;
      continue;
    }
    p.vel.y -= 5.6 * safeDt;
    p.mesh.position.addScaledVector(p.vel, safeDt);
    const fade = 1 - p.age / p.life;
    p.mesh.scale.setScalar(0.65 + fade * 0.55);
  }

  for (const p of handle.sparkPool) {
    if (!p.active) continue;
    p.age += safeDt;
    if (p.age >= p.life) {
      p.active = false;
      p.mesh.visible = false;
      continue;
    }
    const t = p.age / p.life;
    p.mesh.position.addScaledVector(p.dir, safeDt * 1.65);
    p.mesh.scale.set(1, 0.6 + Math.sin(t * Math.PI) * 0.9, 1);
    (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
  }

  for (const p of handle.confettiPool) {
    if (!p.active) continue;
    p.age += safeDt;
    if (p.age >= p.life) {
      p.active = false;
      p.mesh.visible = false;
      continue;
    }
    p.vel.y -= 3.8 * safeDt;
    p.mesh.position.addScaledVector(p.vel, safeDt);
    p.mesh.rotation.x += p.rotVel.x * safeDt;
    p.mesh.rotation.y += p.rotVel.y * safeDt;
    p.mesh.rotation.z += p.rotVel.z * safeDt;
  }
}
