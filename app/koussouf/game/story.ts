/**
 * KOUSSOUF (كُسوف) — Narrative, Moroccan Darija VO Script, Acts, Memory Echoes & Oaths
 *
 * Pure Moroccan Darija VO (Mythic Halqa Dark Folklore) paired with crisp English subtitles
 * and Arabic script. Audio files are generated & mastered into `public/koussouf/audio/*.mp3`.
 */

export type VoSpeaker = 'lalla' | 'tariq' | 'sultan';

export type VoLineId =
  // Lalla Qamar — Spirit Guide / Narrator
  | 'lalla_act1_awaken'
  | 'lalla_act2_arrival'
  | 'lalla_act3_arrival'
  | 'lalla_act4_throne'
  | 'lalla_echo_1'
  | 'lalla_echo_2'
  | 'lalla_echo_3'
  | 'lalla_victory_epilogue'
  // Tariq — Protagonist Combat Barks
  | 'tariq_deflect'
  | 'tariq_blink'
  | 'tariq_ember_arc'
  | 'tariq_eclipse_spears'
  | 'tariq_ultimate'
  | 'tariq_shrine'
  // Sultan Al-Ghamam — Act IV Boss
  | 'sultan_entrance'
  | 'sultan_phase2'
  | 'sultan_phase3'
  | 'sultan_defeat';

export interface VoLine {
  id: VoLineId;
  speaker: VoSpeaker;
  speakerName: string;
  speakerArabic: string;
  /** Authentic Moroccan Darija spoken line (Arabic script) */
  darija: string;
  /** Alias for Arabic subtitle toggle */
  arabic: string;
  /** Crisp English cinema subtitle */
  english: string;
  /** Public URL to normalized MP3 */
  audioUrl: string;
  /** Approximate duration in seconds (used as subtitle timer fallback if audio fails) */
  durationHint: number;
}

export const STORY_VO_LINES: Record<VoLineId, VoLine> = {
  // ── Lalla Qamar (Narrator / Spirit Guide) ─────────────────────────────────
  lalla_act1_awaken: {
    id: 'lalla_act1_awaken',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    darija: 'فيق أ طارق... الشمس تطفات فوق القصبة، والرماد غطّى باب الملح. هز سيفك، الضو باقي كيتسناك فالقمة.',
    arabic: 'فيق أ طارق... الشمس تطفات فوق القصبة، والرماد غطّى باب الملح. هز سيفك، الضو باقي كيتسناك فالقمة.',
    english: 'Wake up, Tariq... The sun died above the citadel, and ash has buried Bab L-Mleh. Raise your blade — the light still waits at the summit.',
    audioUrl: '/koussouf/audio/lalla_act1_awaken.mp3',
    durationHint: 10.2,
  },
  lalla_act2_arrival: {
    id: 'lalla_act2_arrival',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    darija: 'هادا رياض الكسوف... الزليج تشقّق بالنار، والعيون فالسواري ما كينعسوش. ردّ بالك، كل خطوة هنا عندها ثمن.',
    arabic: 'هادا رياض الكسوف... الزليج تشقّق بالنار، والعيون فالسواري ما كينعسوش. ردّ بالك، كل خطوة هنا عندها ثمن.',
    english: 'This is Riad L-Koussouf... The zellij cracked with fire, and the eyes in these arches never sleep. Stay sharp — every step here demands a price.',
    audioUrl: '/koussouf/audio/lalla_act2_arrival.mp3',
    durationHint: 10.3,
  },
  lalla_act3_arrival: {
    id: 'lalla_act3_arrival',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    darija: 'وصلتي لبرج الأسطرلاب... حلقات النحاس باقي كيدورو فالظلام. ختار عهدك عند المذبح، قبل ما تطلع عند السلطان.',
    arabic: 'وصلتي لبرج الأسطرلاب... حلقات النحاس باقي كيدورو فالظلام. ختار عهدك عند المذبح، قبل ما تطلع عند السلطان.',
    english: 'You have reached the Astral Forge... The brass rings still turn in the dark. Swear your Oath at the altar before you climb to the Sultan.',
    audioUrl: '/koussouf/audio/lalla_act3_arrival.mp3',
    durationHint: 10.0,
  },
  lalla_act4_throne: {
    id: 'lalla_act4_throne',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    darija: 'هادي قبة السلطان... الشمس الكحلة فوق راسك دبا. لا ترحم، لا تتراجع... كسّر العهد اللي حبس الليل.',
    arabic: 'هادي قبة السلطان... الشمس الكحلة فوق راسك دبا. لا ترحم، لا تتراجع... كسّر العهد اللي حبس الليل.',
    english: "The Sultan's Dome... The Black Sun hangs right above you now. Show no mercy, take no step back — shatter the pact that trapped the night.",
    audioUrl: '/koussouf/audio/lalla_act4_throne.mp3',
    durationHint: 8.6,
  },
  lalla_echo_1: {
    id: 'lalla_echo_1',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    darija: 'فداك العام، القحط كلّى البلاد، والسلطان خاف من الفجر اللي ما جاش... مشى للظلام، ووقف قدام الشمس الكحلة.',
    arabic: 'فداك العام، القحط كلّى البلاد، والسلطان خاف من الفجر اللي ما جاش... مشى للظلام، ووقف قدام الشمس الكحلة.',
    english: 'In that year, drought devoured the realm, and the Sultan feared a dawn that never came... He walked into the dark and stood before the Black Sun.',
    audioUrl: '/koussouf/audio/lalla_echo_1.mp3',
    durationHint: 10.0,
  },
  lalla_echo_2: {
    id: 'lalla_echo_2',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    darija: 'عطاها تاج القصبة وروح حرّاسها، باش يبقى سلطان للأبد... بصح الكسوف ما كيعطيش بلا ما ياخد كلشي.',
    arabic: 'عطاها تاج القصبة وروح حرّاسها، باش يبقى سلطان للأبد... بصح الكسوف ما كيعطيش بلا ما ياخد كلشي.',
    english: "He offered the citadel's crown and the souls of its wardens to reign forever... Yet the Eclipse never grants without claiming everything.",
    audioUrl: '/koussouf/audio/lalla_echo_2.mp3',
    durationHint: 8.6,
  },
  lalla_echo_3: {
    id: 'lalla_echo_3',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    darija: 'خبّيت آخر شرارة فالفانوس ديالك أ طارق... إلا طاح السلطان، النور غادي يرجع يشرق فوق الجبال.',
    arabic: 'خبّيت آخر شرارة فالفانوس ديالك أ طارق... إلا طاح السلطان، النور غادي يرجع يشرق فوق الجبال.',
    english: 'I hid the final ember inside your lantern, Tariq... When the Sultan falls, dawn will rise over the mountains once more.',
    audioUrl: '/koussouf/audio/lalla_echo_3.mp3',
    durationHint: 7.9,
  },
  lalla_victory_epilogue: {
    id: 'lalla_victory_epilogue',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    darija: 'الكسوف تكسّر... والرماد طار مع الريح. القصبة تنفّسات أخيراً، وبقات سميتك مكتوبة بالضو فهاد السما.',
    arabic: 'الكسوف تكسّر... والرماد طار مع الريح. القصبة تنفّسات أخيراً، وبقات سميتك مكتوبة بالضو فهاد السما.',
    english: 'The Eclipse is broken... and the ash scatters to the wind. The citadel breathes at last, and your name is written in gold across this sky.',
    audioUrl: '/koussouf/audio/lalla_victory_epilogue.mp3',
    durationHint: 10.0,
  },

  // ── Tariq (Protagonist Combat Barks) ──────────────────────────────────────
  tariq_deflect: {
    id: 'tariq_deflect',
    speaker: 'tariq',
    speakerName: 'Tariq',
    speakerArabic: 'طارق',
    darija: 'ما دزتيش! هاك الحديد!',
    arabic: 'ما دزتيش! هاك الحديد!',
    english: "You won't pass! Taste steel!",
    audioUrl: '/koussouf/audio/tariq_deflect.mp3',
    durationHint: 2.0,
  },
  tariq_blink: {
    id: 'tariq_blink',
    speaker: 'tariq',
    speakerName: 'Tariq',
    speakerArabic: 'طارق',
    darija: 'بحال الريح!',
    arabic: 'بحال الريح!',
    english: 'Like the wind!',
    audioUrl: '/koussouf/audio/tariq_blink.mp3',
    durationHint: 1.4,
  },
  tariq_ember_arc: {
    id: 'tariq_ember_arc',
    speaker: 'tariq',
    speakerName: 'Tariq',
    speakerArabic: 'طارق',
    darija: 'قوس النار! تفرقّع!',
    arabic: 'قوس النار! تفرقّع!',
    english: 'Ember Arc! Shatter!',
    audioUrl: '/koussouf/audio/tariq_ember_arc.mp3',
    durationHint: 2.1,
  },
  tariq_eclipse_spears: {
    id: 'tariq_eclipse_spears',
    speaker: 'tariq',
    speakerName: 'Tariq',
    speakerArabic: 'طارق',
    darija: 'رماح الكسوف... طيحو عليهم!',
    arabic: 'رماح الكسوف... طيحو عليهم!',
    english: 'Eclipse Spears — rain upon them!',
    audioUrl: '/koussouf/audio/tariq_eclipse_spears.mp3',
    durationHint: 2.2,
  },
  tariq_ultimate: {
    id: 'tariq_ultimate',
    speaker: 'tariq',
    speakerName: 'Tariq',
    speakerArabic: 'طارق',
    darija: 'ليلة الكسوف... كلشي كيتحرق دبا!',
    arabic: 'ليلة الكسوف... كلشي كيتحرق دبا!',
    english: 'Night of the Eclipse — everything burns now!',
    audioUrl: '/koussouf/audio/tariq_ultimate.mp3',
    durationHint: 2.6,
  },
  tariq_shrine: {
    id: 'tariq_shrine',
    speaker: 'tariq',
    speakerName: 'Tariq',
    speakerArabic: 'طارق',
    darija: 'شعل يا فانوس... الضو ما كيموتش.',
    arabic: 'شعل يا فانوس... الضو ما كيموتش.',
    english: 'Burn, lantern... The light does not die.',
    audioUrl: '/koussouf/audio/tariq_shrine.mp3',
    durationHint: 3.7,
  },

  // ── Sultan Al-Ghamam (Act IV Boss — The Eclipse Sovereign) ────────────────
  sultan_entrance: {
    id: 'sultan_entrance',
    speaker: 'sultan',
    speakerName: 'Sultan Al-Ghamam',
    speakerArabic: 'سلطان الغمام',
    darija: 'واش جيتي تسرق الليل ديالي أ ولد الرماد؟ أنا اللي حبست الشمس فالسما... ركع قدام سلطان الغمام!',
    arabic: 'واش جيتي تسرق الليل ديالي أ ولد الرماد؟ أنا اللي حبست الشمس فالسما... ركع قدام سلطان الغمام!',
    english: 'You come to steal my night, child of ash? I am the one who chained the sun in the sky... Kneel before Sultan Al-Ghamam!',
    audioUrl: '/koussouf/audio/sultan_entrance.mp3',
    durationHint: 6.6,
  },
  sultan_phase2: {
    id: 'sultan_phase2',
    speaker: 'sultan',
    speakerName: 'Sultan Al-Ghamam',
    speakerArabic: 'سلطان الغمام',
    darija: 'كفاية! يا شمس الكسوف، نزّلي غضبك! السما والرماد كيعرفو غير أمر واحد!',
    arabic: 'كفاية! يا شمس الكسوف، نزّلي غضبك! السما والرماد كيعرفو غير أمر واحد!',
    english: 'Enough! Black Sun, unleash your wrath! Sky and ash obey only one decree!',
    audioUrl: '/koussouf/audio/sultan_phase2.mp3',
    durationHint: 7.2,
  },
  sultan_phase3: {
    id: 'sultan_phase3',
    speaker: 'sultan',
    speakerName: 'Sultan Al-Ghamam',
    speakerArabic: 'سلطان الغمام',
    darija: 'التاج تشقّق... بصح القوة ديالي ما كتساليش! تعال، غادي ندفنك تحت هاد القبة!',
    arabic: 'التاج تشقّق... بصح القوة ديالي ما كتساليش! تعال، غادي ندفنك تحت هاد القبة!',
    english: 'The crown fractures... yet my power has no end! Come — I will bury you beneath this dome!',
    audioUrl: '/koussouf/audio/sultan_phase3.mp3',
    durationHint: 5.5,
  },
  sultan_defeat: {
    id: 'sultan_defeat',
    speaker: 'sultan',
    speakerName: 'Sultan Al-Ghamam',
    speakerArabic: 'سلطان الغمام',
    darija: 'الضو... رجع حارّ عليّ... خفت من الليل، ووليت أنا هو الليل... كمل طريقك... أ طارق.',
    arabic: 'الضو... رجع حارّ عليّ... خفت من الليل، ووليت أنا هو الليل... كمل طريقك... أ طارق.',
    english: 'The light... burns too fierce... I feared the dark, and became the dark itself... Walk on... Tariq.',
    audioUrl: '/koussouf/audio/sultan_defeat.mp3',
    durationHint: 8.2,
  },
};

// ── 4-Act Citadel Progression ────────────────────────────────────────────────

export type StoryActId = 0 | 1 | 2 | 3;

export interface ActInfo {
  id: StoryActId;
  roman: 'I' | 'II' | 'III' | 'IV';
  name: string;
  arabicName: string;
  subtitle: string;
  objective: string;
  voId: VoLineId;
  zStart: number;
  zEnd: number;
}

export const ACT_DATA: readonly ActInfo[] = [
  {
    id: 0,
    roman: 'I',
    name: 'Bab L-Mleh',
    arabicName: 'باب الملح',
    subtitle: 'Gate of Salt & Ash',
    objective: 'Cross the obsidian causeway, break the Ramad Stalkers, and ignite the first Fanous Shrine.',
    voId: 'lalla_act1_awaken',
    zStart: 14,
    zEnd: -56,
  },
  {
    id: 1,
    roman: 'II',
    name: 'Riad L-Koussouf',
    arabicName: 'رياض الكسوف',
    subtitle: 'Shattered Star Courtyard',
    objective: 'Uncover the Memory Echoes of the Eclipse Pact and defeat the Brass Sentinels.',
    voId: 'lalla_act2_arrival',
    zStart: -56,
    zEnd: -124,
  },
  {
    id: 2,
    roman: 'III',
    name: 'Burj L-Astrolabe',
    arabicName: 'برج الأسطرلاب',
    subtitle: 'The Celestial Brass Forge',
    objective: 'Survive the Forge Trial and swear your Oath at the Astrolabe Altar.',
    voId: 'lalla_act3_arrival',
    zStart: -124,
    zEnd: -178,
  },
  {
    id: 3,
    roman: 'IV',
    name: 'Qubbat Al-Sultan',
    arabicName: 'قبة السلطان',
    subtitle: 'Dome of the Black Sun',
    objective: 'Defeat Sultan Al-Ghamam and shatter the Eclipse Pact.',
    voId: 'lalla_act4_throne',
    zStart: -178,
    zEnd: -238,
  },
] as const;

// ── 3 Memory Echoes (The Sultan's Forbidden Eclipse Pact) ───────────────────

export interface MemoryEchoInfo {
  id: 'echo_1' | 'echo_2' | 'echo_3';
  act: StoryActId;
  title: string;
  arabicTitle: string;
  loreSummary: string;
  voId: VoLineId;
  shardReward: number;
}

export const MEMORY_ECHOES: readonly MemoryEchoInfo[] = [
  {
    id: 'echo_1',
    act: 1,
    title: 'Echo I · The Dying Sun',
    arabicTitle: 'صدى الشمس الميتة',
    loreSummary: 'When seven harvests turned to dust, Sultan Al-Ghamam climbed above the clouds to bargain with the Black Sun.',
    voId: 'lalla_echo_1',
    shardReward: 40,
  },
  {
    id: 'echo_2',
    act: 1,
    title: 'Echo II · The Brass Bargain',
    arabicTitle: 'صدى عهد النحاس',
    loreSummary: 'He traded the living souls of his Citadel Wardens for an eternal night — sealing them inside gilded obsidian armor.',
    voId: 'lalla_echo_2',
    shardReward: 50,
  },
  {
    id: 'echo_3',
    act: 2,
    title: 'Echo III · The Last Lantern',
    arabicTitle: 'صدى آخر فانوس',
    loreSummary: "Lalla Qamar hid the final spark of dawn inside Tariq's brass Fanous, waiting for a blade fierce enough to break the crown.",
    voId: 'lalla_echo_3',
    shardReward: 65,
  },
] as const;

// ── 3 Astrolabe Oaths ───────────────────────────────────────────────────────

export type StoryOathId = 'rih' | 'nhas' | 'koussouf';

export interface OathBonuses {
  attackMult: number;
  moveSpeedMult: number;
  blinkCooldownMult: number;
  deflectWindowBonus: number;
  postureDamageMult: number;
  astralGainMult: number;
  abilityDamageMult: number;
  ultimateChargeMult: number;
}

export interface OathInfo {
  id: StoryOathId;
  name: string;
  arabicName: string;
  tagline: string;
  description: string;
  bonusLabels: readonly string[];
  bonuses: OathBonuses;
  accentHex: string;
  accentColor: number;
  iconPath: string;
}

export const OATHS: Record<StoryOathId, OathInfo> = {
  rih: {
    id: 'rih',
    name: 'Oath of Rih',
    arabicName: 'عهد الريح',
    tagline: 'Phantom velocity. Unseen steel.',
    description: 'Bind your blade to the desert gale — faster Rih Blinks, swifter footwork, and razor tempo.',
    bonusLabels: ['+16% Movement Speed', '-35% Rih Blink Cooldown', '+12% Blade Strike Damage'],
    bonuses: {
      attackMult: 1.12,
      moveSpeedMult: 1.16,
      blinkCooldownMult: 0.65,
      deflectWindowBonus: 0.03,
      postureDamageMult: 1.05,
      astralGainMult: 1.1,
      abilityDamageMult: 1.0,
      ultimateChargeMult: 1.05,
    },
    accentHex: '#38e8ff',
    accentColor: 0x38e8ff,
    iconPath: '/koussouf/art/oath-rih.webp',
  },
  nhas: {
    id: 'nhas',
    name: 'Oath of Nhas',
    arabicName: 'عهد النحاس',
    tagline: 'Unbroken brass. Shattering steel.',
    description: 'Temper your stance in molten brass — wider Perfect Deflect timing and crushing posture breaks.',
    bonusLabels: ['+0.09s Perfect Deflect Window', '+38% Posture Break Damage', '+18% Ember Arc & Riposte Power'],
    bonuses: {
      attackMult: 1.18,
      moveSpeedMult: 1.0,
      blinkCooldownMult: 1.0,
      deflectWindowBonus: 0.09,
      postureDamageMult: 1.38,
      astralGainMult: 1.05,
      abilityDamageMult: 1.18,
      ultimateChargeMult: 1.0,
    },
    accentHex: '#f5b041',
    accentColor: 0xf5b041,
    iconPath: '/koussouf/art/oath-nhas.webp',
  },
  koussouf: {
    id: 'koussouf',
    name: 'Oath of Koussouf',
    arabicName: 'عهد الكسوف',
    tagline: 'Drink the Black Sun. Burn the sky.',
    description: 'Channel forbidden eclipse energy — surging Astral generation, lethal abilities, and rapid Total Eclipse.',
    bonusLabels: ['+45% Astral Energy Gain', '+32% Ability & Ultimate Damage', '+35% Ultimate Charge Rate'],
    bonuses: {
      attackMult: 1.06,
      moveSpeedMult: 1.04,
      blinkCooldownMult: 0.9,
      deflectWindowBonus: 0.02,
      postureDamageMult: 1.1,
      astralGainMult: 1.45,
      abilityDamageMult: 1.32,
      ultimateChargeMult: 1.35,
    },
    accentHex: '#c06bff',
    accentColor: 0xc06bff,
    iconPath: '/koussouf/art/oath-koussouf.webp',
  },
};

export const OATH_LIST: readonly OathInfo[] = [OATHS.rih, OATHS.nhas, OATHS.koussouf];
