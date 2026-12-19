/**
 * KOUSSOUF (كُسوف) V2 — Narrative, Cinematic English VO (with authentic Moroccan terms),
 * Pre-Game Intro Cinematic Subtitles, 4-Act Citadel Progression, Memory Echoes & Oaths
 *
 * Audio assets are generated & mastered into `public/koussouf/audio/*.mp3` via ElevenLabs + ffmpeg.
 */

export type VoSpeaker = 'lalla' | 'tariq' | 'sultan';

export type VoLineId =
  // Lalla Qamar — Spirit Guide / Narrator
  | 'lalla_intro_cinematic'
  | 'lalla_act1_awaken'
  | 'lalla_act2_arrival'
  | 'lalla_act3_arrival'
  | 'lalla_act4_throne'
  | 'lalla_echo_1'
  | 'lalla_echo_2'
  | 'lalla_echo_3'
  | 'lalla_victory_epilogue'
  // Tariq — Cursed Jinn-Blade Protagonist Combat Barks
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
  /** Spoken Cinematic English script (kept in `english` and echoed cleanly for legacy callers) */
  english: string;
  /** Optional Moroccan Arabic companion subtitle */
  darija: string;
  /** Alias for optional Arabic subtitle toggle */
  arabic: string;
  /** Public URL to normalized MP3 */
  audioUrl: string;
  /** Exact/approximate duration in seconds (used as subtitle timer fallback if audio fails) */
  durationHint: number;
}

export interface IntroCinematicSubtitle {
  start: number;
  end: number;
  speaker: string;
  text: string;
}

/**
 * Timed cinema subtitles synchronized to `lalla_intro_cinematic.mp3` & `intro-cinematic.mp4`.
 */
export const INTRO_CINEMATIC_SUBTITLES: IntroCinematicSubtitle[] = [
  {
    start: 0.1,
    end: 8.5,
    speaker: 'Lalla Qamar',
    text: "When drought consumed the Atlas peaks, Sultan Al-Ghamam climbed to Qal'at L-Koussouf and bound himself to the Black Sun.",
  },
  {
    start: 8.7,
    end: 14.4,
    speaker: 'Lalla Qamar',
    text: "He sealed the citadel in gilded ash, trading his wardens' souls for an eternal eclipse.",
  },
  {
    start: 14.7,
    end: 22.8,
    speaker: 'Lalla Qamar',
    text: 'Yet beneath Bab L-Mleh, Tariq awakens — one arm cursed with Jinn-fire, twin molten sabers blazing.',
  },
  {
    start: 23.0,
    end: 27.6,
    speaker: 'Lalla Qamar',
    text: 'Ascend the citadel. Shatter the throne... and break the Koussouf.',
  },
];

export const STORY_VO_LINES: Record<VoLineId, VoLine> = {
  // ── Lalla Qamar (Narrator / Spirit Guide) ─────────────────────────────────
  lalla_intro_cinematic: {
    id: 'lalla_intro_cinematic',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    english:
      "When drought consumed the Atlas peaks, Sultan Al-Ghamam climbed to Qal'at L-Koussouf and bound himself to the Black Sun. He sealed the citadel in gilded ash, trading his wardens' souls for an eternal eclipse. Yet beneath Bab L-Mleh, Tariq awakens — one arm cursed with Jinn-fire, twin molten sabers blazing. Ascend the citadel. Shatter the throne... and break the Koussouf.",
    darija: 'قديماً، حين التهم الجفاف قمم الأطلس، صعد سلطان الغمام إلى قلعة الكسوف وعقد عهده مع الشمس السوداء... واليوم يستيقظ طارق بنار الجنّ ليكسر الكسوف.',
    arabic: 'قديماً، حين التهم الجفاف قمم الأطلس، صعد سلطان الغمام إلى قلعة الكسوف وعقد عهده مع الشمس السوداء... واليوم يستيقظ طارق بنار الجنّ ليكسر الكسوف.',
    audioUrl: '/koussouf/audio/lalla_intro_cinematic.mp3',
    durationHint: 27.6,
  },
  lalla_act1_awaken: {
    id: 'lalla_act1_awaken',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    english:
      "Awaken, Tariq... The sun died above Qal'at L-Koussouf, and ash has buried Bab L-Mleh. Raise your twin Jinn-blades — the last dawn still waits at the summit.",
    darija: 'فيق أ طارق... الشمس تطفات فوق قلعة الكسوف، والرماد غطّى باب الملح. هز سيوفك، آخر فجر باقي كيتسناك فالقمة.',
    arabic: 'فيق أ طارق... الشمس تطفات فوق قلعة الكسوف، والرماد غطّى باب الملح. هز سيوفك، آخر فجر باقي كيتسناك فالقمة.',
    audioUrl: '/koussouf/audio/lalla_act1_awaken.mp3',
    durationHint: 11.8,
  },
  lalla_act2_arrival: {
    id: 'lalla_act2_arrival',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    english:
      'You stand within Riad L-Koussouf... The star zellij cracked with eclipse fire, and the gilded wardens never sleep. Hold your ground — every step here demands blood.',
    darija: 'راك وسط رياض الكسوف... الزليج تشقّق بنار الكسوف، والحرّاس ما كينعسوش. ثبت راسك، كل خطوة هنا عندها ثمن.',
    arabic: 'راك وسط رياض الكسوف... الزليج تشقّق بنار الكسوف، والحرّاس ما كينعسوش. ثبت راسك، كل خطوة هنا عندها ثمن.',
    audioUrl: '/koussouf/audio/lalla_act2_arrival.mp3',
    durationHint: 11.6,
  },
  lalla_act3_arrival: {
    id: 'lalla_act3_arrival',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    english:
      'Burj L-Astrolabe... The colossal brass rings still turn beneath the dark. Swear your Oath at the Astrolabe Altar before you ascend to the Sovereign.',
    darija: 'برج الأسطرلاب... حلقات النحاس باقي كيدورو فالظلام. ختار عهدك عند المذبح قبل ما تطلع عند السلطان.',
    arabic: 'برج الأسطرلاب... حلقات النحاس باقي كيدورو فالظلام. ختار عهدك عند المذبح قبل ما تطلع عند السلطان.',
    audioUrl: '/koussouf/audio/lalla_act3_arrival.mp3',
    durationHint: 11.2,
  },
  lalla_act4_throne: {
    id: 'lalla_act4_throne',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    english:
      'Qubbat Al-Sultan... The Black Sun hangs right above your blade now. Show no mercy, yield no ground — shatter the pact that chained the night.',
    darija: 'قبة السلطان... الشمس الكحلة فوق سيفك دبا. لا ترحم، لا تتراجع — كسّر العهد اللي حبس الليل.',
    arabic: 'قبة السلطان... الشمس الكحلة فوق سيفك دبا. لا ترحم، لا تتراجع — كسّر العهد اللي حبس الليل.',
    audioUrl: '/koussouf/audio/lalla_act4_throne.mp3',
    durationHint: 9.9,
  },
  lalla_echo_1: {
    id: 'lalla_echo_1',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    english:
      'In the seventh year of famine, Sultan Al-Ghamam feared a dawn that would never return... So he walked into the shadow, and knelt before the Black Sun.',
    darija: 'فالعام السابع ديال القحط، السلطان خاف من الفجر اللي ما رجعش... مشى للظلام، وركع قدام الشمس الكحلة.',
    arabic: 'فالعام السابع ديال القحط، السلطان خاف من الفجر اللي ما رجعش... مشى للظلام، وركع قدام الشمس الكحلة.',
    audioUrl: '/koussouf/audio/lalla_echo_1.mp3',
    durationHint: 10.3,
  },
  lalla_echo_2: {
    id: 'lalla_echo_2',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    english:
      "He offered the citadel's crown and the living souls of his guard to reign forever... Yet the Koussouf never grants power without devouring all.",
    darija: 'عطاها تاج القصبة وروح حرّاسها باش يحكم للأبد... بصح الكسوف ما كيعطيش القوة بلا ما يبلع كلشي.',
    arabic: 'عطاها تاج القصبة وروح حرّاسها باش يحكم للأبد... بصح الكسوف ما كيعطيش القوة بلا ما يبلع كلشي.',
    audioUrl: '/koussouf/audio/lalla_echo_2.mp3',
    durationHint: 9.5,
  },
  lalla_echo_3: {
    id: 'lalla_echo_3',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    english:
      'I sealed the final spark of dawn inside your brass Fanous, Tariq... When the Sultan falls, golden light will break across the mountains once more.',
    darija: 'خبّيت آخر شرارة فالفانوس ديالك أ طارق... إلا طاح السلطان، النور الذهبي غادي يرجع يشرق فوق الجبال.',
    arabic: 'خبّيت آخر شرارة فالفانوس ديالك أ طارق... إلا طاح السلطان، النور الذهبي غادي يرجع يشرق فوق الجبال.',
    audioUrl: '/koussouf/audio/lalla_echo_3.mp3',
    durationHint: 8.6,
  },
  lalla_victory_epilogue: {
    id: 'lalla_victory_epilogue',
    speaker: 'lalla',
    speakerName: 'Lalla Qamar',
    speakerArabic: 'لالة قمر',
    english:
      'The Koussouf is shattered... and the ash scatters to the Atlas wind. The citadel breathes at last, and your name burns in gold across the rising sky.',
    darija: 'الكسوف تكسّر... والرماد طار مع ريح الأطلس. القصبة تنفّسات أخيراً، وسميتك شاعلة بالذهب فالسما.',
    arabic: 'الكسوف تكسّر... والرماد طار مع ريح الأطلس. القصبة تنفّسات أخيراً، وسميتك شاعلة بالذهب فالسما.',
    audioUrl: '/koussouf/audio/lalla_victory_epilogue.mp3',
    durationHint: 11.0,
  },

  // ── Tariq (Cursed Jinn-Blade Protagonist Combat Barks) ────────────────────
  tariq_deflect: {
    id: 'tariq_deflect',
    speaker: 'tariq',
    speakerName: 'Tariq',
    speakerArabic: 'طارق',
    english: 'Not past me! Taste steel!',
    darija: 'ما دزتيش! هاك الحديد!',
    arabic: 'ما دزتيش! هاك الحديد!',
    audioUrl: '/koussouf/audio/tariq_deflect.mp3',
    durationHint: 2.0,
  },
  tariq_blink: {
    id: 'tariq_blink',
    speaker: 'tariq',
    speakerName: 'Tariq',
    speakerArabic: 'طارق',
    english: 'Like the desert wind!',
    darija: 'بحال ريح الصحرا!',
    arabic: 'بحال ريح الصحرا!',
    audioUrl: '/koussouf/audio/tariq_blink.mp3',
    durationHint: 1.5,
  },
  tariq_ember_arc: {
    id: 'tariq_ember_arc',
    speaker: 'tariq',
    speakerName: 'Tariq',
    speakerArabic: 'طارق',
    english: 'Qaws Al-Nar! Burn to ash!',
    darija: 'قوس النار! تحرّقو رماد!',
    arabic: 'قوس النار! تحرّقو رماد!',
    audioUrl: '/koussouf/audio/tariq_ember_arc.mp3',
    durationHint: 2.0,
  },
  tariq_eclipse_spears: {
    id: 'tariq_eclipse_spears',
    speaker: 'tariq',
    speakerName: 'Tariq',
    speakerArabic: 'طارق',
    english: 'Eclipse spears — rain upon them!',
    darija: 'رماح الكسوف — طيحو عليهم!',
    arabic: 'رماح الكسوف — طيحو عليهم!',
    audioUrl: '/koussouf/audio/tariq_eclipse_spears.mp3',
    durationHint: 2.4,
  },
  tariq_ultimate: {
    id: 'tariq_ultimate',
    speaker: 'tariq',
    speakerName: 'Tariq',
    speakerArabic: 'طارق',
    english: 'Night of the Koussouf! Everything burns now!',
    darija: 'ليلة الكسوف! كلشي كيتحرق دبا!',
    arabic: 'ليلة الكسوف! كلشي كيتحرق دبا!',
    audioUrl: '/koussouf/audio/tariq_ultimate.mp3',
    durationHint: 2.7,
  },
  tariq_shrine: {
    id: 'tariq_shrine',
    speaker: 'tariq',
    speakerName: 'Tariq',
    speakerArabic: 'طارق',
    english: 'Ignite, Fanous... The light will not die.',
    darija: 'شعل يا فانوس... الضو ما كيموتش.',
    arabic: 'شعل يا فانوس... الضو ما كيموتش.',
    audioUrl: '/koussouf/audio/tariq_shrine.mp3',
    durationHint: 3.1,
  },

  // ── Sultan Al-Ghamam (Act IV Boss — The Eclipse Sovereign) ────────────────
  sultan_entrance: {
    id: 'sultan_entrance',
    speaker: 'sultan',
    speakerName: 'Sultan Al-Ghamam',
    speakerArabic: 'سلطان الغمام',
    english:
      "You dare trespass upon my endless night, cursed child of Jinn-fire? I chained the sun above Qal'at L-Koussouf... Kneel before Sultan Al-Ghamam!",
    darija: 'تجرّأتي تدخل لليلي أ ولد نار الجنّ؟ أنا اللي حبست الشمس فوق قلعة الكسوف... ركع قدام سلطان الغمام!',
    arabic: 'تجرّأتي تدخل لليلي أ ولد نار الجنّ؟ أنا اللي حبست الشمس فوق قلعة الكسوف... ركع قدام سلطان الغمام!',
    audioUrl: '/koussouf/audio/sultan_entrance.mp3',
    durationHint: 10.5,
  },
  sultan_phase2: {
    id: 'sultan_phase2',
    speaker: 'sultan',
    speakerName: 'Sultan Al-Ghamam',
    speakerArabic: 'سلطان الغمام',
    english: "Enough! Black Sun, unleash your wrath! Sky and ash obey only the Sovereign's decree!",
    darija: 'كفاية! يا شمس الكسوف، نزّلي غضبك! السما والرماد كيعرفو غير أمر السلطان!',
    arabic: 'كفاية! يا شمس الكسوف، نزّلي غضبك! السما والرماد كيعرفو غير أمر السلطان!',
    audioUrl: '/koussouf/audio/sultan_phase2.mp3',
    durationHint: 6.1,
  },
  sultan_phase3: {
    id: 'sultan_phase3',
    speaker: 'sultan',
    speakerName: 'Sultan Al-Ghamam',
    speakerArabic: 'سلطان الغمام',
    english: 'My crown fractures... yet my dominion is eternal! Come, Tariq — I shall bury you beneath this dome!',
    darija: 'التاج تشقّق... بصح القوة ديالي أبدية! تعال أ طارق — غادي ندفنك تحت هاد القبة!',
    arabic: 'التاج تشقّق... بصح القوة ديالي أبدية! تعال أ طارق — غادي ندفنك تحت هاد القبة!',
    audioUrl: '/koussouf/audio/sultan_phase3.mp3',
    durationHint: 7.2,
  },
  sultan_defeat: {
    id: 'sultan_defeat',
    speaker: 'sultan',
    speakerName: 'Sultan Al-Ghamam',
    speakerArabic: 'سلطان الغمام',
    english: 'The dawn... burns too fierce... I feared the dark, and became the dark itself... Walk on... Tariq.',
    darija: 'الفجر... حارّ بزّاف... خفت من الظلام، ووليت أنا هو الظلام... كمل طريقك... أ طارق.',
    arabic: 'الفجر... حارّ بزّاف... خفت من الظلام، ووليت أنا هو الظلام... كمل طريقك... أ طارق.',
    audioUrl: '/koussouf/audio/sultan_defeat.mp3',
    durationHint: 7.7,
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
    loreSummary: "Lalla Qamar hid the final spark of dawn inside Tariq's brass Fanous, waiting for a cursed Jinn-blade fierce enough to break the crown.",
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
    description: 'Bind your twin blades to the desert gale — faster Rih Blinks, swifter footwork, and razor tempo.',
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
