export type TaxiCityMode = "FARE_WARS" | "GOLD_RUSH" | "FREE_ROAM_DERBY";

export type TaxiVehicleId =
  | "PETIT_CASA"
  | "GRAND_240"
  | "PETIT_KECH"
  | "RANGE_ANFA"
  | "SUPER_TURBO"
  | "HONDITA_90"
  | "KHOTTAFA_VAN"
  | "GENDARMERIE_GT";

export type TaxiTauntId =
  | "ZID_CHIFOUR"
  | "KONTOUR_MHERRES"
  | "KHATINI_KLIYAN"
  | "BLASSA_3AFAK"
  | "ATAY_TURBO"
  | "GENDARMERIE"
  | "CHAFAR_FARE"
  | "SALAM_3ALIKOUM";

export interface TaxiVehicleSpec {
  id: TaxiVehicleId;
  nameAr: string;
  subAr: string;
  emoji: string;
  glbPath: string;
  paintHex: number;
  accentCss: string;
  topSpeed: number; // m/s (~28..35)
  accel: number; // m/s^2
  turnRate: number; // rad/s
  driftGrip: number; // 0..1
  mass: number; // 0.9..1.45 for ram & hijack momentum!
  modelSpan: number;
}

export const TAXI_VEHICLES: Record<TaxiVehicleId, TaxiVehicleSpec> = {
  PETIT_CASA: {
    id: "PETIT_CASA",
    nameAr: "طاكسي صغير كازا",
    subAr: "ملك الزناقي والدريفت السريع",
    emoji: "🚕",
    glbPath: "/models/cars/taxi.glb",
    paintHex: 0xef4444,
    accentCss: "#ef4444",
    topSpeed: 31.5,
    accel: 25.5,
    turnRate: 3.35,
    driftGrip: 0.84,
    mass: 1.0,
    modelSpan: 3.35,
  },
  GRAND_240: {
    id: "GRAND_240",
    nameAr: "مرسيدس 240 الكبيرة",
    subAr: "مدرعة الخطوط وخطف الكليان",
    emoji: "🚖",
    glbPath: "/models/cars/sedan.glb",
    paintHex: 0xfef08a,
    accentCss: "#eab308",
    topSpeed: 30.2,
    accel: 22.8,
    turnRate: 2.95,
    driftGrip: 0.78,
    mass: 1.38,
    modelSpan: 3.55,
  },
  PETIT_KECH: {
    id: "PETIT_KECH",
    nameAr: "طاكسي البهجة مراكش",
    subAr: "إقلاع صاروخي وسط السويقة",
    emoji: "🧡",
    glbPath: "/models/cars/hatchback-sports.glb",
    paintHex: 0xf59e0b,
    accentCss: "#f59e0b",
    topSpeed: 31.8,
    accel: 26.8,
    turnRate: 3.45,
    driftGrip: 0.86,
    mass: 0.96,
    modelSpan: 3.25,
  },
  RANGE_ANFA: {
    id: "RANGE_ANFA",
    nameAr: "رانج أنفا VIP",
    subAr: "فخامة الكورنيش والقفز العالي",
    emoji: "🚙",
    glbPath: "/models/cars/suv-luxury.glb",
    paintHex: 0x10b981,
    accentCss: "#10b981",
    topSpeed: 32.2,
    accel: 24.2,
    turnRate: 3.05,
    driftGrip: 0.82,
    mass: 1.28,
    modelSpan: 3.55,
  },
  SUPER_TURBO: {
    id: "SUPER_TURBO",
    nameAr: "توربو الكورنيش GT",
    subAr: "أقصى سرعة فالشوارع الكبار",
    emoji: "🏎️",
    glbPath: "/models/cars/race-future.glb",
    paintHex: 0xa855f7,
    accentCss: "#a855f7",
    topSpeed: 34.2,
    accel: 26.4,
    turnRate: 3.2,
    driftGrip: 0.88,
    mass: 1.02,
    modelSpan: 3.5,
  },
  HONDITA_90: {
    id: "HONDITA_90",
    nameAr: "هونديتا السويقة",
    subAr: "بونيس خيالي فالدريفت والقفز",
    emoji: "🛻",
    glbPath: "/models/cars/delivery-flat.glb",
    paintHex: 0x0ea5e9,
    accentCss: "#0ea5e9",
    topSpeed: 30.6,
    accel: 24.8,
    turnRate: 3.3,
    driftGrip: 0.76,
    mass: 1.18,
    modelSpan: 3.45,
  },
  KHOTTAFA_VAN: {
    id: "KHOTTAFA_VAN",
    nameAr: "فورگون الخطّافة",
    subAr: "بارشوك حديدي لسرقة الزبناء",
    emoji: "🚐",
    glbPath: "/models/cars/van.glb",
    paintHex: 0xf97316,
    accentCss: "#f97316",
    topSpeed: 29.8,
    accel: 22.2,
    turnRate: 2.88,
    driftGrip: 0.77,
    mass: 1.44,
    modelSpan: 3.6,
  },
  GENDARMERIE_GT: {
    id: "GENDARMERIE_GT",
    nameAr: "إعتراض الجدارمية",
    subAr: "سيرين مرعب وسرعة المطاردة",
    emoji: "🚓",
    glbPath: "/models/cars/police.glb",
    paintHex: 0x2563eb,
    accentCss: "#3b82f6",
    topSpeed: 33.0,
    accel: 25.8,
    turnRate: 3.22,
    driftGrip: 0.85,
    mass: 1.22,
    modelSpan: 3.45,
  },
};

export const TAXI_VEHICLE_ORDER: TaxiVehicleId[] = [
  "PETIT_CASA",
  "GRAND_240",
  "PETIT_KECH",
  "RANGE_ANFA",
  "SUPER_TURBO",
  "HONDITA_90",
  "KHOTTAFA_VAN",
  "GENDARMERIE_GT",
];

export const DRIVER_ACCENT_PALETTE = [
  "#ef4444",
  "#f59e0b",
  "#10b981",
  "#06b6d4",
  "#a855f7",
  "#ec4899",
  "#84cc16",
  "#f97316",
];

export interface TaxiPassengerPersona {
  id: string;
  nameAr: string;
  quoteAr: string;
  emoji: string;
  isVip: boolean;
  baseFareDh: number;
  outfitHex: number;
}

export const PASSENGER_PERSONAS: TaxiPassengerPersona[] = [
  {
    id: "vip_groom",
    nameAr: "العريس معطل على العرس!",
    quoteAr: "وا طير أ الشيفور العروسة غادي تمشي! 💍🔥",
    emoji: "🤵",
    isVip: true,
    baseFareDh: 420,
    outfitHex: 0xfacc15,
  },
  {
    id: "vip_hajja",
    nameAr: "الحاجة زربانة للسوق!",
    quoteAr: "عنداك تكبّ ليا اللبن فـ الروندا! 👵🛒",
    emoji: "👵",
    isVip: true,
    baseFareDh: 350,
    outfitHex: 0xec4899,
  },
  {
    id: "vip_businessman",
    nameAr: "مول الشكارة معطل على الطيارة!",
    quoteAr: "وصّلني دابا ونعطيك الصرف كامل! 💼💸",
    emoji: "💼",
    isVip: true,
    baseFareDh: 460,
    outfitHex: 0xa855f7,
  },
  {
    id: "vip_yacht",
    nameAr: "سائح VIP باغي المارينا!",
    quoteAr: "اليخت غادي يقلع بلا بيا زرب! 🛥️✨",
    emoji: "🧳",
    isVip: true,
    baseFareDh: 380,
    outfitHex: 0x06b6d4,
  },
  {
    id: "vip_rapper",
    nameAr: "نجم الراب عندو سهرة فالكورنيش!",
    quoteAr: "شعل النيترو ودير ليا الدريفت! 🎤🔥",
    emoji: "🕶️",
    isVip: true,
    baseFareDh: 400,
    outfitHex: 0xf97316,
  },
  {
    id: "vip_khattaba",
    nameAr: "الخطّابة جايبة الدفوع!",
    quoteAr: "زغرتي ألالة وطير بينا للفيلا! 🎁💃",
    emoji: "💃",
    isVip: true,
    baseFareDh: 360,
    outfitHex: 0xef4444,
  },
  {
    id: "std_student",
    nameAr: "طالب معطل على الإمتحان",
    quoteAr: "عفاك أخويا بقات ليا دقيقة للباب! 📚",
    emoji: "🎒",
    isVip: false,
    baseFareDh: 165,
    outfitHex: 0x38bdf8,
  },
  {
    id: "std_chef",
    nameAr: "شيف هاز طاجين سخون",
    quoteAr: "بلا ما تفراني الطاجين كيتشحر! 🍲",
    emoji: "👨‍🍳",
    isVip: false,
    baseFareDh: 185,
    outfitHex: 0x22c55e,
  },
  {
    id: "std_ultra",
    nameAr: "مشجع ماشي للتيران",
    quoteAr: "الماتش بدا وا الشيفور كسيري! ⚽🎺",
    emoji: "⚽",
    isVip: false,
    baseFareDh: 175,
    outfitHex: 0x10b981,
  },
  {
    id: "std_simsar",
    nameAr: "سمسار غادي يوقّع همزة",
    quoteAr: "الزبون كيتسنى حدا باب الفيلا! 🔑",
    emoji: "🔑",
    isVip: false,
    baseFareDh: 205,
    outfitHex: 0xeab308,
  },
  {
    id: "std_beach",
    nameAr: "مصيّف هابط لبحر عين الذئاب",
    quoteAr: "الشميسة طالعة دوزنا من الكورنيش! 🏖️",
    emoji: "🏖️",
    isVip: false,
    baseFareDh: 160,
    outfitHex: 0x0ea5e9,
  },
  {
    id: "std_m3allem",
    nameAr: "معلم زربان للورش",
    quoteAr: "السلعة سبقاتني لتوين سنتر! 🔧",
    emoji: "🛠️",
    isVip: false,
    baseFareDh: 190,
    outfitHex: 0xf59e0b,
  },
];

export const TAXI_TAUNTS: Record<
  TaxiTauntId,
  { id: TaxiTauntId; emoji: string; shortAr: string; bubbleAr: string }
> = {
  ZID_CHIFOUR: {
    id: "ZID_CHIFOUR",
    emoji: "🚕",
    shortAr: "غير زيد!",
    bubbleAr: "غير زيد أ الشيفور! 🚕💨",
  },
  KONTOUR_MHERRES: {
    id: "KONTOUR_MHERRES",
    emoji: "📟",
    shortAr: "الكونتور!",
    bubbleAr: "الكونتور خاسر غالي عليك! 📟😂",
  },
  KHATINI_KLIYAN: {
    id: "KHATINI_KLIYAN",
    emoji: "🙋‍♂️",
    shortAr: "ديالي الكليان!",
    bubbleAr: "ديالي هاد الكليان بعد منو! 🙋‍♂️🔥",
  },
  BLASSA_3AFAK: {
    id: "BLASSA_3AFAK",
    emoji: "📢",
    shortAr: "خوّي الطريق!",
    bubbleAr: "طاط-طاط! خوّي الطريق! 📢💥",
  },
  ATAY_TURBO: {
    id: "ATAY_TURBO",
    emoji: "🫖",
    shortAr: "أتاي مشحر!",
    bubbleAr: "أتاي مشحر فالموطور! 🫖🚀",
  },
  GENDARMERIE: {
    id: "GENDARMERIE",
    emoji: "🚓",
    shortAr: "البرّاج!",
    bubbleAr: "البرّاج قدامك حضي راسك! 🚓🚨",
  },
  CHAFAR_FARE: {
    id: "CHAFAR_FARE",
    emoji: "🥷",
    shortAr: "خطفتو ليك!",
    bubbleAr: "خطفت ليك الكليان بصحتي! 🥷💸",
  },
  SALAM_3ALIKOUM: {
    id: "SALAM_3ALIKOUM",
    emoji: "👋",
    shortAr: "السلام!",
    bubbleAr: "السلام عليكم أ الحباب! 👋🎺",
  },
};

export const TAXI_TAUNT_ORDER: TaxiTauntId[] = [
  "ZID_CHIFOUR",
  "KONTOUR_MHERRES",
  "KHATINI_KLIYAN",
  "BLASSA_3AFAK",
  "CHAFAR_FARE",
  "ATAY_TURBO",
  "GENDARMERIE",
  "SALAM_3ALIKOUM",
];

export interface TaxiFareBeacon {
  id: string;
  personaIndex: number;
  isVip: boolean;
  pickupLandmarkId: string;
  pickupNameAr: string;
  pickupX: number;
  pickupZ: number;
  destLandmarkId: string;
  destNameAr: string;
  destX: number;
  destZ: number;
  baseFareDh: number;
  spawnedAt: number;
}

export interface CarriedFareState {
  beaconId: string;
  personaIndex: number;
  isVip: boolean;
  destLandmarkId: string;
  destNameAr: string;
  destX: number;
  destZ: number;
  baseFareDh: number;
  tipDh: number;
  pickedUpAt: number;
  hijackCount: number;
}

export interface CashCoinDrop {
  id: string;
  x: number;
  z: number;
  valueDh: number;
  spawnedAt: number;
}

export interface CashVanState {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  routeIndex: number;
  lastHitAt: number;
}

export interface PoliceCruiserState {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  chasingId: string | null;
  activeUntil: number;
}

export interface TaxiDriverState {
  id: string;
  nickname: string;
  isBot: boolean;
  vehicle: TaxiVehicleId;
  accentHex: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  speed: number;
  nitro: number; // 0..100
  cashDh: number;
  faresDelivered: number;
  faresHijacked: number;
  faresLost: number;
  stuntTipsDh: number;
  propsSmashed: number;
  cashVanHits: number;
  wantedStars: number; // 0..5
  carriedFare: CarriedFareState | null;
  shieldUntil: number;
  spinUntil: number;
  turboUntil: number;
  lastTauntId: TaxiTauntId | null;
  lastTauntAt: number;
}

export interface TaxiAwardBadge {
  id: string;
  titleAr: string;
  descAr: string;
  emoji: string;
  driverId: string;
  driverName: string;
  statLabel: string;
}

export interface TaxiFareSettings {
  mode: TaxiCityMode;
  botFill: boolean;
  matchDurationSec: number; // 120, 180, or 270
}

export interface TaxiFareState {
  phase: "PLAYING" | "GAME_OVER";
  mode: TaxiCityMode;
  round: number;
  startedAt: number;
  countdownEndsAt: number;
  endsAt: number;
  drivers: Record<string, TaxiDriverState>;
  beacons: TaxiFareBeacon[];
  coins: CashCoinDrop[];
  cashVan: CashVanState;
  police: PoliceCruiserState;
  awards: TaxiAwardBadge[];
  winnerId: string | null;
  winnerSummaryAr: string | null;
  settings: TaxiFareSettings;
}

// Live 18Hz Peer & World Event Packets
export interface TaxiLivePeerPacket {
  id: string;
  vehicle: TaxiVehicleId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  speed: number;
  drifting: boolean;
  nitroActive: boolean;
  carriedFare: CarriedFareState | null;
  cashDh: number;
  shieldUntil: number;
  spinUntil: number;
  wantedStars: number;
  ts: number;
}

export interface TaxiHijackClaimPacket {
  id: string;
  thiefId: string;
  victimId: string;
  impactX: number;
  impactZ: number;
  ts: number;
}

export interface TaxiPickupClaimPacket {
  id: string;
  driverId: string;
  beaconId: string;
  ts: number;
}

export interface TaxiDropoffClaimPacket {
  id: string;
  driverId: string;
  beaconId: string;
  tipDh: number;
  ts: number;
}

export interface TaxiVanHitClaimPacket {
  id: string;
  driverId: string;
  x: number;
  z: number;
  ts: number;
}

export interface TaxiCoinClaimPacket {
  id: string;
  driverId: string;
  coinId: string;
  ts: number;
}

export interface TaxiFeedEventPacket {
  id: string;
  kind: "PICKUP" | "DROPOFF" | "HIJACK" | "CASH_VAN" | "POLICE_BUST";
  actorId: string;
  actorName: string;
  targetName?: string;
  amountDh?: number;
  bannerAr: string;
  x: number;
  z: number;
  ts: number;
}

export interface TaxiTauntPacket {
  id: string;
  driverId: string;
  tauntId: TaxiTauntId;
  ts: number;
}

export interface TaxiWorldSyncPacket {
  authorityId: string;
  beacons: TaxiFareBeacon[];
  coins: CashCoinDrop[];
  cashVan: CashVanState;
  police: PoliceCruiserState;
  drivers: Array<{
    id: string;
    isBot: boolean;
    vehicle: TaxiVehicleId;
    x: number;
    y: number;
    z: number;
    vx: number;
    vz: number;
    yaw: number;
    speed: number;
    cashDh: number;
    faresDelivered: number;
    faresHijacked: number;
    faresLost: number;
    stuntTipsDh: number;
    cashVanHits: number;
    wantedStars: number;
    carriedFare: CarriedFareState | null;
    shieldUntil: number;
    spinUntil: number;
  }>;
  ts: number;
}

export type TaxiFareAction =
  | { type: "SELECT_VEHICLE"; vehicle: TaxiVehicleId }
  | {
      type: "CONFIGURE_MATCH";
      mode?: TaxiCityMode;
      botFill?: boolean;
      matchDurationSec?: number;
    }
  | {
      type: "SYNC_CHECKPOINT";
      drivers?: Array<{
        id: string;
        cashDh: number;
        faresDelivered: number;
        faresHijacked: number;
        faresLost: number;
        stuntTipsDh: number;
        propsSmashed: number;
        cashVanHits: number;
      }>;
    }
  | {
      type: "FINISH_MATCH";
      finalDrivers?: Array<{
        id: string;
        cashDh: number;
        faresDelivered: number;
        faresHijacked: number;
        faresLost: number;
        stuntTipsDh: number;
        propsSmashed: number;
        cashVanHits: number;
      }>;
    }
  | { type: "PLAY_AGAIN" };
