#!/usr/bin/env node
/**
 * KOUSSOUF (كُسوف) — Moroccan Darija VO, Dark Moroccan Music & Combat SFX Forge
 *
 * Uses ElevenLabs API (`elevenlabs_api` in `.env.local`):
 *  1. Queries `/v1/voices` to select 3 distinct Moroccan Darija voices:
 *     - Lalla Qamar (Spirit Guide / Narrator)
 *     - Tariq (Protagonist — fierce low raspy warrior)
 *     - Sultan Al-Ghamam (Act IV Boss — deep baritone Eclipse Sovereign)
 *  2. Generates 18 pure Moroccan Darija VO lines via `eleven_multilingual_v2`.
 *  3. Generates 10 flagship combat/world SFX + 2 dark Moroccan loopable music beds via `/v1/sound-generation`.
 *  4. Normalizes, masters, and compresses all outputs with local `ffmpeg` into `public/koussouf/audio/*.mp3`
 *     (64k mono VO/SFX, 96k music beds — well under 4 MB total for instant iPhone 13 Safari loading).
 *
 * Idempotent by default: existing non-empty `.mp3` files are skipped unless `--force` is passed.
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
const FORCE = process.argv.includes('--force');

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
  // Lalla Qamar — Narrator / Spirit Guide
  {
    id: 'lalla_act1_awaken',
    speaker: 'lalla',
    text: 'فيق أ طارق... الشمس تطفات فوق القصبة، والرماد غطّى باب الملح. هز سيفك، الضو باقي كيتسناك فالقمة.',
  },
  {
    id: 'lalla_act2_arrival',
    speaker: 'lalla',
    text: 'هادا رياض الكسوف... الزليج تشقّق بالنار، والعيون فالسواري ما كينعسوش. ردّ بالك، كل خطوة هنا عندها ثمن.',
  },
  {
    id: 'lalla_act3_arrival',
    speaker: 'lalla',
    text: 'وصلتي لبرج الأسطرلاب... حلقات النحاس باقي كيدورو فالظلام. ختار عهدك عند المذبح، قبل ما تطلع عند السلطان.',
  },
  {
    id: 'lalla_act4_throne',
    speaker: 'lalla',
    text: 'هادي قبة السلطان... الشمس الكحلة فوق راسك دبا. لا ترحم، لا تتراجع... كسّر العهد اللي حبس الليل.',
  },
  {
    id: 'lalla_echo_1',
    speaker: 'lalla',
    text: 'فداك العام، القحط كلّى البلاد، والسلطان خاف من الفجر اللي ما جاش... مشى للظلام، ووقف قدام الشمس الكحلة.',
  },
  {
    id: 'lalla_echo_2',
    speaker: 'lalla',
    text: 'عطاها تاج القصبة وروح حرّاسها، باش يبقى سلطان للأبد... بصح الكسوف ما كيعطيش بلا ما ياخد كلشي.',
  },
  {
    id: 'lalla_echo_3',
    speaker: 'lalla',
    text: 'خبّيت آخر شرارة فالفانوس ديالك أ طارق... إلا طاح السلطان، النور غادي يرجع يشرق فوق الجبال.',
  },
  {
    id: 'lalla_victory_epilogue',
    speaker: 'lalla',
    text: 'الكسوف تكسّر... والرماد طار مع الريح. القصبة تنفّسات أخيراً، وبقات سميتك مكتوبة بالضو فهاد السما.',
  },

  // Tariq — Protagonist Combat Barks
  {
    id: 'tariq_deflect',
    speaker: 'tariq',
    text: 'ما دزتيش! هاك الحديد!',
  },
  {
    id: 'tariq_blink',
    speaker: 'tariq',
    text: 'بحال الريح!',
  },
  {
    id: 'tariq_ember_arc',
    speaker: 'tariq',
    text: 'قوس النار! تفرقّع!',
  },
  {
    id: 'tariq_eclipse_spears',
    speaker: 'tariq',
    text: 'رماح الكسوف... طيحو عليهم!',
  },
  {
    id: 'tariq_ultimate',
    speaker: 'tariq',
    text: 'ليلة الكسوف... كلشي كيتحرق دبا!',
  },
  {
    id: 'tariq_shrine',
    speaker: 'tariq',
    text: 'شعل يا فانوس... الضو ما كيموتش.',
  },

  // Sultan Al-Ghamam — Act IV Boss
  {
    id: 'sultan_entrance',
    speaker: 'sultan',
    text: 'واش جيتي تسرق الليل ديالي أ ولد الرماد؟ أنا اللي حبست الشمس فالسما... ركع قدام سلطان الغمام!',
  },
  {
    id: 'sultan_phase2',
    speaker: 'sultan',
    text: 'كفاية! يا شمس الكسوف، نزّلي غضبك! السما والرماد كيعرفو غير أمر واحد!',
  },
  {
    id: 'sultan_phase3',
    speaker: 'sultan',
    text: 'التاج تشقّق... بصح القوة ديالي ما كتساليش! تعال، غادي ندفنك تحت هاد القبة!',
  },
  {
    id: 'sultan_defeat',
    speaker: 'sultan',
    text: 'الضو... رجع حارّ عليّ... خفت من الليل، ووليت أنا هو الليل... كمل طريقك... أ طارق.',
  },
];

const SFX_ITEMS = [
  {
    id: 'sfx_slash',
    duration_seconds: 0.75,
    prompt_influence: 0.55,
    prompt: 'Sharp dark fantasy curved odachi steel sword slash cutting rapidly through dry ash wind, crisp metallic edge, single clean combat swoosh',
  },
  {
    id: 'sfx_deflect',
    duration_seconds: 1.35,
    prompt_influence: 0.65,
    prompt: 'Resonant Sekiro style heavy katana steel perfect parry clang, bright ringing golden metallic harmonic chime with sparks, dramatic martial impact',
  },
  {
    id: 'sfx_shatter',
    duration_seconds: 1.2,
    prompt_influence: 0.6,
    prompt: 'Heavy ancient brass shield and armor posture break shatter impact, deep resonant metallic crack and crumbling obsidian burst',
  },
  {
    id: 'sfx_blink',
    duration_seconds: 0.9,
    prompt_influence: 0.55,
    prompt: 'Mystical dark shadow dash wind-ash whoosh, swift low desert gust with subtle ethereal chime shimmer, agile dodge sound effect',
  },
  {
    id: 'sfx_nova',
    duration_seconds: 1.8,
    prompt_influence: 0.6,
    prompt: 'Molten golden ember shockwave ground slam detonation, booming fiery metallic brass ring expanding over obsidian stone',
  },
  {
    id: 'sfx_spears',
    duration_seconds: 1.4,
    prompt_influence: 0.6,
    prompt: 'Three luminous astral golden spears launching rapidly in sequence with sharp whistling wind and arcane brass resonance',
  },
  {
    id: 'sfx_ultimate',
    duration_seconds: 2.8,
    prompt_influence: 0.65,
    prompt: 'Colossal dark solar eclipse gravitational implosion silence followed by massive sub-bass cosmic detonation and golden celestial brass roar',
  },
  {
    id: 'sfx_shrine',
    duration_seconds: 2.0,
    prompt_influence: 0.55,
    prompt: 'Ancient Moroccan brass lantern igniting with warm sacred flame surge and mystical shimmering bell resonance in dark stone sanctum',
  },
  {
    id: 'sfx_boss_roar',
    duration_seconds: 2.4,
    prompt_influence: 0.6,
    prompt: 'Supernatural dark fantasy god-king war roar with deep cavernous stone dome echo and ominous vibrating brass war horn undertone',
  },
  {
    id: 'sfx_guard',
    duration_seconds: 0.8,
    prompt_influence: 0.55,
    prompt: 'Heavy iron sword blocking a brutal strike on dark obsidian steel, solid muted metallic thud and brief steel scrape',
  },
];

const MUSIC_BEDS = [
  {
    id: 'music_exploration',
    duration_seconds: 11.0,
    prompt_influence: 0.55,
    prompt: 'Dark atmospheric Moroccan fantasy ambient music loop, deep haunting low drone with slow sparse melancholic oud notes in minor Hijaz scale and distant soft bendir frame drum heartbeat, nocturnal obsidian citadel mood, seamless moody instrumental',
  },
  {
    id: 'music_boss',
    duration_seconds: 11.0,
    prompt_influence: 0.55,
    prompt: 'Epic dark Moroccan fantasy boss battle music loop, intense driving tribal bendir and iron qraqeb percussion rhythm, ominous low bowed strings and deep dark brass drone in Arabic Hijaz scale, high tension cinematic instrumental',
  },
];

const VOICE_SETTINGS = {
  lalla: {
    stability: 0.48,
    similarity_boost: 0.8,
    style: 0.42,
    use_speaker_boost: true,
  },
  tariq: {
    stability: 0.36,
    similarity_boost: 0.82,
    style: 0.65,
    use_speaker_boost: true,
  },
  sultan: {
    stability: 0.44,
    similarity_boost: 0.85,
    style: 0.55,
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

  const findBy = (pred) => voices.find(pred);

  // 1. Lalla Qamar: Warm haunting Moroccan female narrator (Ghalia preferred)
  const lalla =
    findBy((v) => /ghalia/i.test(v.name)) ||
    findBy((v) => v.labels?.accent === 'moroccan' && v.labels?.gender === 'female') ||
    findBy((v) => v.labels?.gender === 'female' && /velvet|warm|narrat/i.test(`${v.name} ${v.description ?? ''}`)) ||
    voices[0];

  // 2. Tariq: Low intense Moroccan male warrior (Yassin - Powerful & Raspy preferred)
  const tariq =
    findBy((v) => /yassin/i.test(v.name)) ||
    findBy((v) => v.labels?.accent === 'moroccan' && v.labels?.gender === 'male' && v.voice_id !== lalla?.voice_id) ||
    findBy((v) => v.labels?.gender === 'male' && /warrior|raspy|deep/i.test(`${v.name} ${v.description ?? ''}`)) ||
    voices[1];

  // 3. Sultan Al-Ghamam: Deep booming royal Moroccan baritone (Riffi - Warm, Deep preferred)
  const sultan =
    findBy((v) => /riffi/i.test(v.name)) ||
    findBy((v) => /badr/i.test(v.name) && v.voice_id !== tariq?.voice_id) ||
    findBy(
      (v) =>
        v.labels?.accent === 'moroccan' &&
        v.labels?.gender === 'male' &&
        v.voice_id !== tariq?.voice_id &&
        v.voice_id !== lalla?.voice_id
    ) ||
    findBy((v) => v.labels?.gender === 'male' && /deep|dominant/i.test(`${v.name} ${v.description ?? ''}`) && v.voice_id !== tariq?.voice_id) ||
    voices[2];

  if (!lalla || !tariq || !sultan) {
    throw new Error('Could not resolve 3 distinct voices from ElevenLabs /v1/voices');
  }

  console.log('Selected ElevenLabs Voices:');
  console.log(`  Lalla Qamar     -> ${lalla.name} (${lalla.voice_id})`);
  console.log(`  Tariq           -> ${tariq.name} (${tariq.voice_id})`);
  console.log(`  Sultan Al-Ghamam-> ${sultan.name} (${sultan.voice_id})`);

  return { lalla, tariq, sultan };
}

function isReady(filePath) {
  return !FORCE && fs.existsSync(filePath) && fs.statSync(filePath).size > 1500;
}

function runFfmpeg(args) {
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], {
    stdio: 'inherit',
  });
}

function masterVo(rawPath, outPath, speaker) {
  let filter;
  if (speaker === 'lalla') {
    // Warm haunting spirit narrator: subtle airy high-shelf + delicate short sanctuary echo
    filter =
      'highpass=f=75,equalizer=f=3200:t=q:w=1.2:g=1.5,aecho=0.85:0.8:55:0.16,loudnorm=I=-16:TP=-1.5:LRA=9';
  } else if (speaker === 'sultan') {
    // Deep booming royal Eclipse Sovereign: sub-bass authority + cavernous dome resonance
    filter =
      'highpass=f=55,bass=g=4.5:f=115,equalizer=f=2400:t=q:w=1.1:g=1.5,aecho=0.84:0.74:72:0.22,loudnorm=I=-15:TP=-1.5:LRA=8';
  } else {
    // Tariq: crisp, immediate, fierce close-mic combat bark
    filter =
      'highpass=f=85,equalizer=f=2600:t=q:w=1.2:g=2.5,acompressor=threshold=-16dB:ratio=3:attack=5:release=60,loudnorm=I=-14:TP=-1.2:LRA=7';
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

function masterSfx(rawPath, outPath) {
  runFfmpeg([
    '-i',
    rawPath,
    '-af',
    'highpass=f=35,loudnorm=I=-14:TP=-1.0:LRA=10',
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
  // Trim to clean 9.5s seamless loop by crossfading last 1.5s onto head, normalized gently for ambient underscore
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
  if (isReady(outPath)) {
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
  if (isReady(outPath)) {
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
    masterSfx(rawPath, outPath);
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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'koussouf-audio-'));

  try {
    const voices = await selectVoices(apiKey);

    console.log('\nGenerating Moroccan Darija VO lines (eleven_multilingual_v2)...');
    await runPool(VO_LINES, 3, (item) => generateVo(apiKey, voices[item.speaker].voice_id, item, tmpDir));

    console.log('\nGenerating Flagship Combat & World SFX (/v1/sound-generation)...');
    await runPool(SFX_ITEMS, 2, (item) => generateSound(apiKey, item, false, tmpDir));

    console.log('\nGenerating Dark Moroccan Music Loops (/v1/sound-generation)...');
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
    console.log(`Total payload: ${(totalBytes / 1024).toFixed(1)} KB (${(totalBytes / (1024 * 1024)).toFixed(2)} MB)`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Audio generation failed:', err);
  process.exit(1);
});
