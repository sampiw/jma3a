#!/usr/bin/env node
/**
 * KOUSSOUF (كُسوف) V2 — Cinematic English VO (with authentic Moroccan terms),
 * Ultra-Heavy BDO/Sekiro Combat SFX & Dark Moroccan Music Forge
 *
 * Uses ElevenLabs API (`elevenlabs_api` in `.env.local`):
 *  1. Queries `/v1/voices` to select 3 distinct native English dramatic voices:
 *     - Lalla Qamar (Mythic Female Narrator -> Lily - Velvety Actress)
 *     - Tariq (Fierce Cursed Jinn-Blade Warrior -> Harry - Fierce Warrior)
 *     - Sultan Al-Ghamam (Deep Booming Imperial Villain -> George - Captivating Storyteller + imperial bass/dome master)
 *  2. Generates all 19 VO lines (including 22-26s `lalla_intro_cinematic`) via `eleven_multilingual_v2`.
 *  3. Generates ultra-heavy BDO/Sekiro Combat & World SFX + 2 Dark Moroccan loopable music beds via `/v1/sound-generation`.
 *  4. Normalizes, masters, and compresses all outputs with local `ffmpeg` into `public/koussouf/audio/*.mp3`
 *     (64k mono VO/SFX, 96k music beds — lean mobile payload for instant iPhone 13 Safari loading).
 *
 * Flags:
 *   --force       Regenerate all VO, SFX, and music beds
 *   --force-vo    Regenerate all 19 VO MP3s
 *   --force-sfx   Regenerate flagship combat SFX MP3s
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const ENV_PATH = path.join(REPO_ROOT, '.env.local');
const OUT_DIR = path.join(REPO_ROOT, 'public', 'koussouf', 'audio');

const FORCE_ALL = process.argv.includes('--force');
const FORCE_VO = FORCE_ALL || process.argv.includes('--force-vo');
const FORCE_SFX = FORCE_ALL || process.argv.includes('--force-sfx');

const HEAVY_SFX_IDS = new Set([
  'sfx_slash',
  'sfx_deflect',
  'sfx_shatter',
  'sfx_blink',
  'sfx_nova',
  'sfx_ultimate',
]);

function loadApiKey() {
  if (process.env.elevenlabs_api) {
    return process.env.elevenlabs_api.trim();
  }
  if (!fs.existsSync(ENV_PATH)) {
    throw new Error(`Missing .env.local at ${ENV_PATH}`);
  }
  const content = fs.readFileSync(ENV_PATH, 'utf8');
  const match = content.match(/^elevenlabs_api=(.+)$/m);
  if (!match) {
    throw new Error('elevenlabs_api not found in .env.local');
  }
  return match[1].trim().replace(/^['"]|['"]$/g, '');
}

const VO_LINES = [
  // ── Lalla Qamar — Mythic Spirit Guide / Narrator ──────────────────────────
  {
    id: 'lalla_intro_cinematic',
    speaker: 'lalla',
    text: "When drought consumed the Atlas peaks, Sultan Al-Ghamam climbed to Qal'at L-Koussouf and bound himself to the Black Sun. He sealed the citadel in gilded ash, trading his wardens' souls for an eternal eclipse. Yet beneath Bab L-Mleh, Tariq awakens — one arm cursed with Jinn-fire, twin molten sabers blazing. Ascend the citadel. Shatter the throne... and break the Koussouf.",
  },
  {
    id: 'lalla_act1_awaken',
    speaker: 'lalla',
    text: "Awaken, Tariq... The sun died above Qal'at L-Koussouf, and ash has buried Bab L-Mleh. Raise your twin Jinn-blades — the last dawn still waits at the summit.",
  },
  {
    id: 'lalla_act2_arrival',
    speaker: 'lalla',
    text: 'You stand within Riad L-Koussouf... The star zellij cracked with eclipse fire, and the gilded wardens never sleep. Hold your ground — every step here demands blood.',
  },
  {
    id: 'lalla_act3_arrival',
    speaker: 'lalla',
    text: 'Burj L-Astrolabe... The colossal brass rings still turn beneath the dark. Swear your Oath at the Astrolabe Altar before you ascend to the Sovereign.',
  },
  {
    id: 'lalla_act4_throne',
    speaker: 'lalla',
    text: 'Qubbat Al-Sultan... The Black Sun hangs right above your blade now. Show no mercy, yield no ground — shatter the pact that chained the night.',
  },
  {
    id: 'lalla_echo_1',
    speaker: 'lalla',
    text: 'In the seventh year of famine, Sultan Al-Ghamam feared a dawn that would never return... So he walked into the shadow, and knelt before the Black Sun.',
  },
  {
    id: 'lalla_echo_2',
    speaker: 'lalla',
    text: "He offered the citadel's crown and the living souls of his guard to reign forever... Yet the Koussouf never grants power without devouring all.",
  },
  {
    id: 'lalla_echo_3',
    speaker: 'lalla',
    text: 'I sealed the final spark of dawn inside your brass Fanous, Tariq... When the Sultan falls, golden light will break across the mountains once more.',
  },
  {
    id: 'lalla_victory_epilogue',
    speaker: 'lalla',
    text: 'The Koussouf is shattered... and the ash scatters to the Atlas wind. The citadel breathes at last, and your name burns in gold across the rising sky.',
  },

  // ── Tariq — Cursed Jinn-Blade Protagonist (Fierce Gritty Barks) ───────────
  {
    id: 'tariq_deflect',
    speaker: 'tariq',
    text: 'Not past me! Taste steel!',
  },
  {
    id: 'tariq_blink',
    speaker: 'tariq',
    text: 'Like the desert wind!',
  },
  {
    id: 'tariq_ember_arc',
    speaker: 'tariq',
    text: 'Qaws Al-Nar! Burn to ash!',
  },
  {
    id: 'tariq_eclipse_spears',
    speaker: 'tariq',
    text: 'Eclipse spears — rain upon them!',
  },
  {
    id: 'tariq_ultimate',
    speaker: 'tariq',
    text: 'Night of the Koussouf! Everything burns now!',
  },
  {
    id: 'tariq_shrine',
    speaker: 'tariq',
    text: 'Ignite, Fanous... The light will not die.',
  },

  // ── Sultan Al-Ghamam — Act IV Boss (Deep Imperial Eclipse Sovereign) ──────
  {
    id: 'sultan_entrance',
    speaker: 'sultan',
    text: "You dare trespass upon my endless night, cursed child of Jinn-fire? I chained the sun above Qal'at L-Koussouf... Kneel before Sultan Al-Ghamam!",
  },
  {
    id: 'sultan_phase2',
    speaker: 'sultan',
    text: "Enough! Black Sun, unleash your wrath! Sky and ash obey only the Sovereign's decree!",
  },
  {
    id: 'sultan_phase3',
    speaker: 'sultan',
    text: 'My crown fractures... yet my dominion is eternal! Come, Tariq — I shall bury you beneath this dome!',
  },
  {
    id: 'sultan_defeat',
    speaker: 'sultan',
    text: 'The dawn... burns too fierce... I feared the dark, and became the dark itself... Walk on... Tariq.',
  },
];

const SFX_ITEMS = [
  {
    id: 'sfx_slash',
    duration_seconds: 0.75,
    prompt_influence: 0.65,
    prompt:
      'Ultra-heavy Black Desert Online dark fantasy twin flaming steel saber slash, vicious razor blade slicing air with deep bass fire whoosh and fierce metallic ring',
  },
  {
    id: 'sfx_deflect',
    duration_seconds: 1.4,
    prompt_influence: 0.72,
    prompt:
      'Massive Sekiro perfect steel sword parry deflect impact, explosive ringing resonant katana clang with blinding metallic sparks, thunderous sub-bass punch and golden harmonic chime',
  },
  {
    id: 'sfx_shatter',
    duration_seconds: 1.3,
    prompt_influence: 0.68,
    prompt:
      'Brutal heavy armor and brass shield posture break shatter detonation, crunching steel fracture with thunderous cinematic sub-bass shockwave impact',
  },
  {
    id: 'sfx_blink',
    duration_seconds: 0.9,
    prompt_influence: 0.62,
    prompt:
      'High-impact Black Desert Online shadow-flame teleport dash whoosh, snapping sonic wind tear with crackling dark fire embers and deep bass whip',
  },
  {
    id: 'sfx_nova',
    duration_seconds: 1.9,
    prompt_influence: 0.68,
    prompt:
      'Colossal Black Desert Online molten fire shockwave ground slam eruption, shattering stone impact with roaring magma wave explosion and heavy brass rumble',
  },
  {
    id: 'sfx_spears',
    duration_seconds: 1.4,
    prompt_influence: 0.6,
    prompt:
      'Three luminous astral golden spears launching rapidly in sequence with sharp whistling wind and arcane brass resonance',
  },
  {
    id: 'sfx_ultimate',
    duration_seconds: 2.9,
    prompt_influence: 0.72,
    prompt:
      'Cataclysmic Black Desert Online dark solar eclipse ultimate skill, violent gravitational vacuum bass drop followed by earth-shattering lightning pillars and apocalyptic fiery shockwave detonation',
  },
  {
    id: 'sfx_shrine',
    duration_seconds: 2.0,
    prompt_influence: 0.55,
    prompt:
      'Ancient Moroccan brass lantern igniting with warm sacred flame surge and mystical shimmering bell resonance in dark stone sanctum',
  },
  {
    id: 'sfx_boss_roar',
    duration_seconds: 2.4,
    prompt_influence: 0.6,
    prompt:
      'Supernatural dark fantasy god-king war roar with deep cavernous stone dome echo and ominous vibrating brass war horn undertone',
  },
  {
    id: 'sfx_guard',
    duration_seconds: 0.8,
    prompt_influence: 0.55,
    prompt:
      'Heavy iron sword blocking a brutal strike on dark obsidian steel, solid muted metallic thud and brief steel scrape',
  },
];

const MUSIC_BEDS = [
  {
    id: 'music_exploration',
    duration_seconds: 11.0,
    prompt_influence: 0.55,
    prompt:
      'Dark atmospheric Moroccan fantasy ambient music loop, deep haunting low drone with slow sparse melancholic oud notes in minor Hijaz scale and distant soft bendir frame drum heartbeat, nocturnal obsidian citadel mood, seamless moody instrumental',
  },
  {
    id: 'music_boss',
    duration_seconds: 11.0,
    prompt_influence: 0.55,
    prompt:
      'Epic dark Moroccan fantasy boss battle music loop, intense driving tribal bendir and iron qraqeb percussion rhythm, ominous low bowed strings and deep dark brass drone in Arabic Hijaz scale, high tension cinematic instrumental',
  },
];

const VOICE_SETTINGS = {
  lalla: {
    stability: 0.52,
    similarity_boost: 0.82,
    style: 0.38,
    use_speaker_boost: true,
  },
  tariq: {
    stability: 0.36,
    similarity_boost: 0.82,
    style: 0.62,
    use_speaker_boost: true,
  },
  sultan: {
    stability: 0.48,
    similarity_boost: 0.85,
    style: 0.52,
    use_speaker_boost: true,
  },
};

async function selectVoices(apiKey) {
  const res = await fetch('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': apiKey },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ElevenLabs voices: ${res.status} ${await res.text()}`);
  }
  const { voices = [] } = await res.json();

  const isNativeEnglish = (v) =>
    ['british', 'american', 'australian'].includes((v.labels?.accent || '').toLowerCase());
  const findBy = (pred) => voices.find(pred);

  // 1. Lalla Qamar: Warm haunting mythic British female narrator (Lily - Velvety Actress preferred)
  const lalla =
    findBy((v) => /^lily\b/i.test(v.name) && isNativeEnglish(v)) ||
    findBy((v) => v.labels?.gender === 'female' && v.labels?.accent === 'british') ||
    findBy((v) => v.labels?.gender === 'female' && isNativeEnglish(v));

  // 2. Tariq: Intense low gritty warrior male (Harry - Fierce Warrior preferred, Callum fallback)
  const tariq =
    findBy((v) => /^harry\b/i.test(v.name) && isNativeEnglish(v)) ||
    findBy((v) => /^callum\b/i.test(v.name) && isNativeEnglish(v)) ||
    findBy(
      (v) =>
        v.labels?.gender === 'male' &&
        isNativeEnglish(v) &&
        /warrior|raspy|husky|fierce/i.test(`${v.name} ${v.description ?? ''}`)
    );

  // 3. Sultan Al-Ghamam: Deep booming imperial villain male (George British Storyteller preferred, Brian/Adam fallback)
  const sultan =
    findBy((v) => /^george\b/i.test(v.name) && isNativeEnglish(v) && v.voice_id !== tariq?.voice_id) ||
    findBy((v) => /^brian\b/i.test(v.name) && isNativeEnglish(v) && v.voice_id !== tariq?.voice_id) ||
    findBy((v) => /^adam\b/i.test(v.name) && isNativeEnglish(v) && v.voice_id !== tariq?.voice_id) ||
    findBy(
      (v) =>
        v.labels?.gender === 'male' &&
        isNativeEnglish(v) &&
        v.voice_id !== tariq?.voice_id &&
        v.voice_id !== lalla?.voice_id
    );

  if (!lalla || !tariq || !sultan) {
    throw new Error('Could not resolve 3 distinct native English voices from ElevenLabs /v1/voices');
  }

  console.log('Selected Native English Dramatic Voices:');
  console.log(`  Lalla Qamar      -> ${lalla.name} (${lalla.voice_id})`);
  console.log(`  Tariq            -> ${tariq.name} (${tariq.voice_id})`);
  console.log(`  Sultan Al-Ghamam -> ${sultan.name} (${sultan.voice_id})`);

  return { lalla, tariq, sultan };
}

function isReady(filePath, forceFlag) {
  return !forceFlag && fs.existsSync(filePath) && fs.statSync(filePath).size > 1500;
}

function runFfmpeg(args) {
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], {
    stdio: 'inherit',
  });
}

function masterVo(rawPath, outPath, speaker) {
  let filter;
  if (speaker === 'lalla') {
    // Haunting velvety mythic spirit narrator: crisp airy sheen + delicate sanctuary echo
    filter =
      'highpass=f=75,equalizer=f=3400:t=q:w=1.2:g=1.8,aecho=0.88:0.82:52:0.15,loudnorm=I=-15:TP=-1.5:LRA=9';
  } else if (speaker === 'sultan') {
    // Deep booming imperial Eclipse Sovereign: -7% baritone pitch weight + sub-bass warmth + cavernous dome echo
    filter =
      'asetrate=44100*0.93,aresample=44100,atempo=1.06,highpass=f=55,bass=g=4.5:f=110,equalizer=f=2400:t=q:w=1.1:g=2.0,aecho=0.84:0.75:74:0.21,loudnorm=I=-14:TP=-1.5:LRA=8';
  } else {
    // Tariq: intense gritty low warrior cut-through with chest bass punch & tight dynamics
    filter =
      'highpass=f=75,bass=g=2.5:f=140,equalizer=f=2800:t=q:w=1.2:g=2.8,acompressor=threshold=-16dB:ratio=3.2:attack=4:release=55,loudnorm=I=-13:TP=-1.2:LRA=7';
  }
  runFfmpeg([
    '-i',
    rawPath,
    '-af',
    filter,
    '-ac',
    '1',
    '-ar',
    '44100',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '64k',
    outPath,
  ]);
}

function masterSfx(rawPath, outPath, heavy) {
  const filter = heavy
    ? // Ultra-heavy BDO/Sekiro punch: low-end slam + crisp metallic bite + tight peak limiting
      'highpass=f=28,bass=g=4.0:f=95,equalizer=f=3600:t=q:w=1.1:g=2.4,acompressor=threshold=-14dB:ratio=3.5:attack=3:release=45,loudnorm=I=-11:TP=-0.8:LRA=9'
    : 'highpass=f=35,loudnorm=I=-13:TP=-1.0:LRA=10';

  runFfmpeg([
    '-i',
    rawPath,
    '-af',
    filter,
    '-ac',
    '1',
    '-ar',
    '44100',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '64k',
    outPath,
  ]);
}

function masterMusicBed(rawPath, outPath) {
  const filterComplex =
    '[0:a]atrim=0:9.5,asetpts=PTS-STARTPTS[main];' +
    '[0:a]atrim=9.5:11.0,asetpts=PTS-STARTPTS,afade=t=out:st=0:d=1.5[tail];' +
    '[main]afade=t=in:st=0:d=1.5[head];' +
    '[head][tail]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-20:TP=-2.0:LRA=8[out]';
  runFfmpeg([
    '-i',
    rawPath,
    '-filter_complex',
    filterComplex,
    '-map',
    '[out]',
    '-ac',
    '2',
    '-ar',
    '44100',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '96k',
    outPath,
  ]);
}

async function generateVo(apiKey, voiceId, item, tmpDir) {
  const outPath = path.join(OUT_DIR, `${item.id}.mp3`);
  if (isReady(outPath, FORCE_VO)) {
    console.log(`  [skip] ${item.id}.mp3 (already exists)`);
    return;
  }

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: item.text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: VOICE_SETTINGS[item.speaker],
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`TTS failed for ${item.id}: ${res.status} ${await res.text()}`);
  }

  const rawPath = path.join(tmpDir, `${item.id}_raw.mp3`);
  fs.writeFileSync(rawPath, Buffer.from(await res.arrayBuffer()));
  masterVo(rawPath, outPath, item.speaker);
  const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`  [vo]   ${item.id}.mp3 (${kb} KB)`);
}

async function generateSound(apiKey, item, isMusic, tmpDir) {
  const outPath = path.join(OUT_DIR, `${item.id}.mp3`);
  const shouldForce = isMusic ? FORCE_ALL : FORCE_ALL || (FORCE_SFX && HEAVY_SFX_IDS.has(item.id));
  if (isReady(outPath, shouldForce)) {
    console.log(`  [skip] ${item.id}.mp3 (already exists)`);
    return;
  }

  const res = await fetch('https://api.elevenlabs.io/v1/sound-generation', {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text: item.prompt,
      duration_seconds: item.duration_seconds,
      prompt_influence: item.prompt_influence,
    }),
  });

  if (!res.ok) {
    throw new Error(`SFX failed for ${item.id}: ${res.status} ${await res.text()}`);
  }

  const rawPath = path.join(tmpDir, `${item.id}_raw.mp3`);
  fs.writeFileSync(rawPath, Buffer.from(await res.arrayBuffer()));
  if (isMusic) {
    masterMusicBed(rawPath, outPath);
  } else {
    masterSfx(rawPath, outPath, HEAVY_SFX_IDS.has(item.id));
  }
  const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`  [${isMusic ? 'mus' : 'sfx'}]  ${item.id}.mp3 (${kb} KB)`);
}

async function runPool(items, concurrency, worker) {
  let idx = 0;
  const runners = Array.from({ length: concurrency }, async () => {
    while (idx < items.length) {
      const current = items[idx++];
      await worker(current);
    }
  });
  await Promise.all(runners);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const apiKey = loadApiKey();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'koussouf-audio-v2-'));

  try {
    const voices = await selectVoices(apiKey);

    console.log('\nGenerating V2 Cinematic English VO lines (eleven_multilingual_v2)...');
    await runPool(VO_LINES, 3, (item) =>
      generateVo(apiKey, voices[item.speaker].voice_id, item, tmpDir)
    );

    console.log('\nGenerating Ultra-Heavy BDO/Sekiro Combat SFX (/v1/sound-generation)...');
    await runPool(SFX_ITEMS, 2, (item) => generateSound(apiKey, item, false, tmpDir));

    console.log('\nChecking Dark Moroccan Music Loops (/v1/sound-generation)...');
    for (const bed of MUSIC_BEDS) {
      try {
        await generateSound(apiKey, bed, true, tmpDir);
      } catch (err) {
        console.warn(`  [warn] Music bed ${bed.id} skipped (procedural synth fallback active):`, err.message);
      }
    }

    const files = fs
      .readdirSync(OUT_DIR)
      .filter((f) => f.endsWith('.mp3'))
      .sort();
    let totalBytes = 0;
    for (const f of files) {
      totalBytes += fs.statSync(path.join(OUT_DIR, f)).size;
    }
    console.log(`\nDone! ${files.length} MP3 assets ready in public/koussouf/audio/`);
    console.log(
      `Total payload: ${(totalBytes / 1024).toFixed(1)} KB (${(totalBytes / (1024 * 1024)).toFixed(2)} MB)`
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Audio generation failed:', err);
  process.exit(1);
});
