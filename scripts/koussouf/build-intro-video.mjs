#!/usr/bin/env node
/**
 * KOUSSOUF (كُسوف) — Pre-Game Cinematic Story Video Builder
 * Owned by @art-forge.
 *
 * Composes a dramatic 1280x720 H.264/AAC iPhone 13 Safari-ready cinematic short
 * (`public/koussouf/video/intro-cinematic.mp4`) combining high-res Nano Banana
 * dark-fantasy art with smooth subpixel Ken Burns camera motion, floating golden
 * ember overlay, moody cinema grading, crossfades, and Lalla Qamar's English VO
 * mixed over dark Moroccan music beds.
 */

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');

const RAW_BRAIN_DIR =
  'C:\\Users\\sampi\\.gemini\\antigravity\\brain\\2de899d9-f674-41c9-9845-3068c68833ed';

const OUT_VIDEO = path.join(ROOT, 'public', 'koussouf', 'video', 'intro-cinematic.mp4');
const AUDIO_DIR = path.join(ROOT, 'public', 'koussouf', 'audio');
const ART_DIR = path.join(ROOT, 'public', 'koussouf', 'art');

const VO_PATH = path.join(AUDIO_DIR, 'lalla_intro_cinematic.mp3');
const MUSIC_EXPLORE_PATH = path.join(AUDIO_DIR, 'music_exploration.mp3');
const MUSIC_BOSS_PATH = path.join(AUDIO_DIR, 'music_boss.mp3');
const SFX_SHRINE_PATH = path.join(AUDIO_DIR, 'sfx_shrine.mp3');
const SFX_ULTIMATE_PATH = path.join(AUDIO_DIR, 'sfx_ultimate.mp3');

function resolveImage(rawName, fallbackPublicName) {
  const raw = path.join(RAW_BRAIN_DIR, rawName);
  if (fs.existsSync(raw)) return raw;
  const fallback = path.join(ART_DIR, fallbackPublicName);
  if (fs.existsSync(fallback)) return fallback;
  throw new Error(`Missing source art: neither ${raw} nor ${fallback} exists`);
}

function probeDuration(filePath) {
  const out = execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ],
    { encoding: 'utf8' },
  ).trim();
  const val = Number.parseFloat(out);
  if (!Number.isFinite(val) || val <= 0) {
    throw new Error(`Unable to probe duration for ${filePath}: "${out}"`);
  }
  return val;
}

function runFfmpeg(args, label) {
  console.log(`[intro-video] ${label}...`);
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], {
    stdio: 'inherit',
  });
}

/**
 * Generates a lightweight 640x360 seamless floating golden-ember bokeh video
 * (pure RGB on black for additive screen-blending in ffmpeg) with zero external
 * npm dependencies.
 */
async function renderEmberOverlay(outPath, durationSec, fps = 30) {
  const W = 640;
  const H = 360;
  const totalFrames = Math.ceil(durationSec * fps);

  // Deterministic PRNG (Mulberry32)
  let seed = 0x5c3a91e7;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // 72 floating warm gold & ember-orange sparks drifting upward with gentle wind sway
  const embers = Array.from({ length: 72 }, () => {
    const isBright = rand() > 0.65;
    return {
      x0: rand() * W,
      y0: rand() * H,
      vy: 14 + rand() * 34,
      vx: -6 + rand() * 14,
      swayAmp: 6 + rand() * 18,
      swayFreq: 0.4 + rand() * 1.1,
      swayPhase: rand() * Math.PI * 2,
      radius: isBright ? 2.4 + rand() * 3.4 : 1.2 + rand() * 2.0,
      flickerFreq: 1.5 + rand() * 4.0,
      flickerPhase: rand() * Math.PI * 2,
      intensity: isBright ? 0.65 + rand() * 0.35 : 0.32 + rand() * 0.38,
      warmth: rand(), // 0 = fiery orange-gold, 1 = pale incandescent gold
    };
  });

  console.log(`[intro-video] Rendering procedural golden ember overlay (${totalFrames} frames)...`);

  const ff = spawn(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'rawvideo',
      '-pixel_format',
      'rgb24',
      '-video_size',
      `${W}x${H}`,
      '-framerate',
      String(fps),
      '-i',
      'pipe:0',
      '-vf',
      'scale=1280:720:flags=bilinear,gblur=sigma=0.8',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      outPath,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );

  const frameBuf = Buffer.alloc(W * H * 3);

  for (let f = 0; f < totalFrames; f++) {
    frameBuf.fill(0);
    const t = f / fps;
    // Fade embers cleanly at start/end so black fades stay pure pitch-black
    const env =
      Math.min(1, t / 1.1) * Math.min(1, Math.max(0, (durationSec - t) / 1.4));

    for (let i = 0; i < embers.length; i++) {
      const e = embers[i];
      let x = (e.x0 + e.vx * t + Math.sin(t * e.swayFreq + e.swayPhase) * e.swayAmp) % W;
      if (x < 0) x += W;
      let y = (e.y0 - e.vy * t) % H;
      if (y < 0) y += H;

      const flicker = 0.68 + 0.32 * Math.sin(t * e.flickerFreq + e.flickerPhase);
      const gain = e.intensity * flicker * env;
      if (gain <= 0.02) continue;

      const rMax = Math.ceil(e.radius * 2.6);
      const xMin = Math.max(0, Math.floor(x - rMax));
      const xMax = Math.min(W - 1, Math.ceil(x + rMax));
      const yMin = Math.max(0, Math.floor(y - rMax));
      const yMax = Math.min(H - 1, Math.ceil(y + rMax));

      const invR2 = 1 / (e.radius * e.radius);
      const cr = 255;
      const cg = Math.round(158 + e.warmth * 74);
      const cb = Math.round(42 + e.warmth * 88);

      for (let py = yMin; py <= yMax; py++) {
        const dy = py - y;
        const rowOff = py * W * 3;
        for (let px = xMin; px <= xMax; px++) {
          const dx = px - x;
          const d2 = (dx * dx + dy * dy) * invR2;
          if (d2 > 6.5) continue;
          const falloff = Math.exp(-d2 * 0.95) * gain;
          const idx = rowOff + px * 3;
          frameBuf[idx] = Math.min(255, frameBuf[idx] + Math.round(cr * falloff));
          frameBuf[idx + 1] = Math.min(255, frameBuf[idx + 1] + Math.round(cg * falloff));
          frameBuf[idx + 2] = Math.min(255, frameBuf[idx + 2] + Math.round(cb * falloff));
        }
      }
    }

    if (!ff.stdin.write(frameBuf)) {
      await new Promise((resolve) => ff.stdin.once('drain', resolve));
    }
  }

  ff.stdin.end();
  await new Promise((resolve, reject) => {
    ff.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`Ember overlay ffmpeg exited ${code}`)),
    );
    ff.on('error', reject);
  });
}

async function main() {
  if (!fs.existsSync(VO_PATH)) {
    throw new Error(`Missing required VO track: ${VO_PATH}`);
  }

  fs.mkdirSync(path.dirname(OUT_VIDEO), { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'koussouf-cine-'));

  try {
    const voDuration = probeDuration(VO_PATH);
    // Keep VO at t=0.0s so INTRO_CINEMATIC_SUBTITLES (start: 0.1..27.6) stay 100% frame-accurate!
    const voDelaySec = 0.0;
    // Allow ~0.9s lingering fade-to-black after Lalla Qamar's final word (~28.5s total)
    const totalDuration = Number(Math.max(24.0, Math.min(29.0, voDuration + 0.9)).toFixed(2));
    console.log(
      `[intro-video] VO duration: ${voDuration.toFixed(2)}s -> Cinematic target: ${totalDuration.toFixed(2)}s`,
    );

    const imgKeyart = resolveImage(
      'moroccan_dark_fantasy_key_art_1797660553905.jpg',
      'title-keyart.webp',
    );
    const imgEclipse = resolveImage(
      'oath_medallion_emblem_1797660528466.jpg',
      'oath-koussouf.webp',
    );
    const imgForge = resolveImage(
      'oath_medallion_emblem_1797660540445.jpg',
      'oath-nhas.webp',
    );
    const imgTariqSheet = resolveImage(
      'cursed_jinn_blade_tariq_concept_1797663702333.jpg',
      'tariq-jinn-blade.webp',
    );

    // Pre-crop and upscale clean high-res plates (2560x1440) so zoompan has ultra-smooth subpixel precision!
    const plateCitadel = path.join(tmpDir, 'plate_citadel.png');
    const plateEclipse = path.join(tmpDir, 'plate_eclipse.png');
    const plateForge = path.join(tmpDir, 'plate_forge.png');
    const plateTariq = path.join(tmpDir, 'plate_tariq.png');

    runFfmpeg(
      [
        '-i',
        imgKeyart,
        '-vf',
        'scale=2560:1440:force_original_aspect_ratio=increase:flags=lanczos,crop=2560:1440,eq=contrast=1.06:saturation=1.08:brightness=-0.01',
        '-frames:v',
        '1',
        plateCitadel,
      ],
      'Prep Shot 1/5 Citadel plate',
    );

    // Medallion plates: pad 1:1 medallion centered onto rich obsidian 16:9 canvas with subtle glow depth
    runFfmpeg(
      [
        '-i',
        imgEclipse,
        '-vf',
        'scale=1380:1380:flags=lanczos,pad=2560:1440:(2560-iw)/2:(1440-ih)/2:color=#030306,eq=contrast=1.08:saturation=1.12',
        '-frames:v',
        '1',
        plateEclipse,
      ],
      'Prep Shot 2 Eclipse Seal plate',
    );

    runFfmpeg(
      [
        '-i',
        imgForge,
        '-vf',
        'scale=1380:1380:flags=lanczos,pad=2560:1440:(2560-iw)/2:(1440-ih)/2:color=#050304,eq=contrast=1.10:saturation=1.16',
        '-frames:v',
        '1',
        plateForge,
      ],
      'Prep Shot 3 Jinn Forge plate',
    );

    // Concept C Tariq plate: crop ONLY the heroic front-facing warrior on the left half
    // (excludes rear turnaround duplicate) over a softly blurred darkened dark-fantasy backdrop
    // so there is zero vertical seam at any zoom level!
    runFfmpeg(
      [
        '-i',
        imgTariqSheet,
        '-filter_complex',
        '[0:v]crop=iw*0.50:ih:0:0,split=2[fg][bg];' +
          '[bg]scale=2560:1440:force_original_aspect_ratio=increase:flags=lanczos,crop=2560:1440,gblur=sigma=38,eq=brightness=-0.10:contrast=1.08[bgf];' +
          '[fg]scale=-2:1440:flags=lanczos,format=rgba,geq=r=\'r(X,Y)\':g=\'g(X,Y)\':b=\'b(X,Y)\':a=\'255*min(1,min(X/90,(W-X)/90))\'[fgf];' +
          '[bgf][fgf]overlay=(W-w)/2:0,eq=contrast=1.10:saturation=1.15:brightness=-0.02,vignette=angle=PI/3.9',
        '-frames:v',
        '1',
        plateTariq,
      ],
      'Prep Shot 4 Concept C Tariq hero plate (seamless front-pose crop)',
    );

    // Distribute 5 storyboard shots cleanly synced to Lalla Qamar's silencedetect narrative beats:
    //   Beat 1 (0.1–8.5s):  Citadel & Black Sun
    //   Beat 2 (8.7–14.4s): Eclipse Seal (8.6–11.7s) -> Molten Forge Seal (11.7–14.6s)
    //   Beat 3 (14.7–22.8s): Awakening of Tariq, The Cursed Jinn-Blade
    //   Beat 4 (23.0–27.6s+fade): Ascend the citadel & break the Koussouf
    const xfade = 0.70;
    const scale = totalDuration / 28.5;
    const cut1 = Number((8.6 * scale).toFixed(2));
    const cut2 = Number((11.7 * scale).toFixed(2));
    const cut3 = Number((14.6 * scale).toFixed(2));
    const cut4 = Number((22.9 * scale).toFixed(2));

    const d1 = Number((cut1 + xfade * 0.5).toFixed(2));
    const d2 = Number((cut2 - cut1 + xfade).toFixed(2));
    const d3 = Number((cut3 - cut2 + xfade).toFixed(2));
    const d4 = Number((cut4 - cut3 + xfade).toFixed(2));
    const d5 = Number((totalDuration - (d1 + d2 + d3 + d4 - 4 * xfade)).toFixed(2));

    const FPS = 30;
    const f1 = Math.round(d1 * FPS);
    const f2 = Math.round(d2 * FPS);
    const f3 = Math.round(d3 * FPS);
    const f4 = Math.round(d4 * FPS);
    const f5 = Math.round(d5 * FPS);

    // Render 5 silky Ken Burns shots at 1280x720@30fps
    const shot1 = path.join(tmpDir, 'shot1.mp4');
    const shot2 = path.join(tmpDir, 'shot2.mp4');
    const shot3 = path.join(tmpDir, 'shot3.mp4');
    const shot4 = path.join(tmpDir, 'shot4.mp4');
    const shot5 = path.join(tmpDir, 'shot5.mp4');

    // Shot 1: Wide obsidian bridge slowly pushing toward the roaring Black Sun upper-right
    runFfmpeg(
      [
        '-loop',
        '1',
        '-i',
        plateCitadel,
        '-vf',
        `zoompan=z='1.02+0.26*on/${f1}':x='(iw-iw/zoom)*0.68':y='(ih-ih/zoom)*0.18':d=${f1}:s=1280x720:fps=${FPS},vignette=angle=PI/4.6,fade=t=in:st=0:d=1.0`,
        '-t',
        String(d1),
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '16',
        '-pix_fmt',
        'yuv420p',
        shot1,
      ],
      `Render Shot 1 (${d1}s): Obsidian Citadel & Black Sun`,
    );

    // Shot 2: Dramatic slow zoom into the violet-gold Eclipse Seal medallion
    runFfmpeg(
      [
        '-loop',
        '1',
        '-i',
        plateEclipse,
        '-vf',
        `zoompan=z='1.08+0.34*on/${f2}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${f2}:s=1280x720:fps=${FPS},vignette=angle=PI/4.2`,
        '-t',
        String(d2),
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '16',
        '-pix_fmt',
        'yuv420p',
        shot2,
      ],
      `Render Shot 2 (${d2}s): Forbidden Eclipse Seal`,
    );

    // Shot 3: Molten Jinn-Fire Forge medallion pulsing deeper into molten amber core
    runFfmpeg(
      [
        '-loop',
        '1',
        '-i',
        plateForge,
        '-vf',
        `zoompan=z='1.12+0.36*on/${f3}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${f3}:s=1280x720:fps=${FPS},eq=saturation=1.12,vignette=angle=PI/4.2`,
        '-t',
        String(d3),
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '16',
        '-pix_fmt',
        'yuv420p',
        shot3,
      ],
      `Render Shot 3 (${d3}s): Jinn-Fire Ignition`,
    );

    // Shot 4: Concept C Tariq — heroic pan upward from twin molten sabers & cursed glowing arm to his fierce amber eyes
    runFfmpeg(
      [
        '-loop',
        '1',
        '-i',
        plateTariq,
        '-vf',
        `zoompan=z='1.48+0.24*on/${f4}':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*(0.72-0.56*on/${f4})':d=${f4}:s=1280x720:fps=${FPS},vignette=angle=PI/3.8`,
        '-t',
        String(d4),
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '16',
        '-pix_fmt',
        'yuv420p',
        shot4,
      ],
      `Render Shot 4 (${d4}s): Tariq, The Cursed Jinn-Blade`,
    );

    // Shot 5: Dramatic final push through the wet obsidian horseshoe arches toward the Eclipse Throne, fading cleanly to black
    const fadeOutDur = 1.45;
    const fadeOutStart = Math.max(0.5, d5 - fadeOutDur);
    runFfmpeg(
      [
        '-loop',
        '1',
        '-i',
        plateCitadel,
        '-vf',
        `zoompan=z='1.18+0.26*on/${f5}':x='(iw-iw/zoom)*0.34':y='(ih-ih/zoom)*0.42':d=${f5}:s=1280x720:fps=${FPS},vignette=angle=PI/4.2,fade=t=out:st=${fadeOutStart.toFixed(2)}:d=${fadeOutDur}`,
        '-t',
        String(d5),
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '16',
        '-pix_fmt',
        'yuv420p',
        shot5,
      ],
      `Render Shot 5 (${d5}s): March to Qal'at L-Koussouf`,
    );

    // Render subtle procedural golden ember bokeh overlay
    const emberPath = path.join(tmpDir, 'embers.mp4');
    await renderEmberOverlay(emberPath, totalDuration + 0.5, FPS);

    // Compute exact xfade offsets
    const off1 = Number((d1 - xfade).toFixed(3));
    const off2 = Number((off1 + d2 - xfade).toFixed(3));
    const off3 = Number((off2 + d3 - xfade).toFixed(3));
    const off4 = Number((off3 + d4 - xfade).toFixed(3));

    const hasExploreMusic = fs.existsSync(MUSIC_EXPLORE_PATH);
    const hasBossMusic = fs.existsSync(MUSIC_BOSS_PATH);
    const hasShrineSfx = fs.existsSync(SFX_SHRINE_PATH);
    const hasUltSfx = fs.existsSync(SFX_ULTIMATE_PATH);

    const inputs = [
      '-i',
      shot1, // 0
      '-i',
      shot2, // 1
      '-i',
      shot3, // 2
      '-i',
      shot4, // 3
      '-i',
      shot5, // 4
      '-i',
      emberPath, // 5
      '-i',
      VO_PATH, // 6
    ];

    let nextIdx = 7;
    const exploreIdx = hasExploreMusic ? nextIdx++ : -1;
    if (hasExploreMusic) inputs.push('-stream_loop', '-1', '-i', MUSIC_EXPLORE_PATH);

    const bossIdx = hasBossMusic ? nextIdx++ : -1;
    if (hasBossMusic) inputs.push('-stream_loop', '-1', '-i', MUSIC_BOSS_PATH);

    const shrineIdx = hasShrineSfx ? nextIdx++ : -1;
    if (hasShrineSfx) inputs.push('-i', SFX_SHRINE_PATH);

    const ultIdx = hasUltSfx ? nextIdx++ : -1;
    if (hasUltSfx) inputs.push('-i', SFX_ULTIMATE_PATH);

    const voDelayMs = Math.round(voDelaySec * 1000);
    const shot3Ms = Math.round(off2 * 1000);
    const shot4Ms = Math.round(off3 * 1000);
    const musicFadeOutSt = Math.max(1, totalDuration - 2.2).toFixed(2);

    const filterParts = [
      // Video xfade storyboard + additive golden ember blend + subtle cinema letterbox sheen
      `[0:v][1:v]xfade=transition=fadeblack:duration=${xfade}:offset=${off1}[v01]`,
      `[v01][2:v]xfade=transition=dissolve:duration=${xfade}:offset=${off2}[v02]`,
      `[v02][3:v]xfade=transition=fadeblack:duration=${xfade}:offset=${off3}[v03]`,
      `[v03][4:v]xfade=transition=dissolve:duration=${xfade}:offset=${off4}[vseq]`,
      `[vseq]trim=0:${totalDuration.toFixed(3)},setpts=PTS-STARTPTS,format=gbrp[vbase]`,
      `[5:v]trim=0:${totalDuration.toFixed(3)},setpts=PTS-STARTPTS,format=gbrp[vemb]`,
      `[vbase][vemb]blend=all_mode=screen:all_opacity=0.72,format=yuv420p[vout]`,

      // Foreground clear English VO (Lalla Qamar)
      voDelayMs > 0
        ? `[6:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${voDelayMs}|${voDelayMs},volume=1.08[avo]`
        : `[6:a]aresample=44100,aformat=channel_layouts=stereo,volume=1.08[avo]`,
    ];

    const mixInputs = ['[avo]'];

    if (hasExploreMusic && hasBossMusic) {
      // Dark exploration drone in first half crossfading smoothly into rising boss tension in second half
      const splitSec = (totalDuration * 0.56).toFixed(2);
      filterParts.push(
        `[${exploreIdx}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${(totalDuration * 0.64).toFixed(2)},afade=t=in:st=0:d=1.2,afade=t=out:st=${splitSec}:d=2.2,volume=-14dB[amus1]`,
        `[${bossIdx}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${totalDuration.toFixed(2)},afade=t=in:st=${splitSec}:d=2.4,afade=t=out:st=${musicFadeOutSt}:d=2.2,volume=-15dB[amus2]`,
      );
      mixInputs.push('[amus1]', '[amus2]');
    } else if (hasExploreMusic) {
      filterParts.push(
        `[${exploreIdx}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${totalDuration.toFixed(2)},afade=t=in:st=0:d=1.2,afade=t=out:st=${musicFadeOutSt}:d=2.2,volume=-14dB[amus1]`,
      );
      mixInputs.push('[amus1]');
    }

    if (hasShrineSfx) {
      filterParts.push(
        `[${shrineIdx}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${shot3Ms}|${shot3Ms},volume=-19dB[asfx1]`,
      );
      mixInputs.push('[asfx1]');
    }

    if (hasUltSfx) {
      filterParts.push(
        `[${ultIdx}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${shot4Ms}|${shot4Ms},volume=-21dB[asfx2]`,
      );
      mixInputs.push('[asfx2]');
    }

    filterParts.push(
      `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=longest:normalize=0,atrim=0:${totalDuration.toFixed(3)},afade=t=out:st=${(totalDuration - 0.8).toFixed(2)}:d=0.8,alimiter=limit=0.95[aout]`,
    );

    runFfmpeg(
      [
        ...inputs,
        '-filter_complex',
        filterParts.join(';'),
        '-map',
        '[vout]',
        '-map',
        '[aout]',
        '-t',
        totalDuration.toFixed(3),
        '-c:v',
        'libx264',
        '-profile:v',
        'main',
        '-level',
        '3.1',
        '-pix_fmt',
        'yuv420p',
        '-r',
        String(FPS),
        '-crf',
        '26',
        '-maxrate',
        '860k',
        '-bufsize',
        '1720k',
        '-preset',
        'slow',
        '-movflags',
        '+faststart',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-ac',
        '2',
        '-ar',
        '44100',
        OUT_VIDEO,
      ],
      'Mux & encode final H.264/AAC iPhone 13 Safari cinematic MP4',
    );

    const stats = fs.statSync(OUT_VIDEO);
    const outDur = probeDuration(OUT_VIDEO);
    console.log(
      `[intro-video] SUCCESS: ${path.relative(ROOT, OUT_VIDEO)} | ${outDur.toFixed(2)}s | 1280x720 H.264 Main/AAC | ${(stats.size / 1024).toFixed(1)} KB (${(stats.size / (1024 * 1024)).toFixed(2)} MB)`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[intro-video] FAILED:', err);
  process.exit(1);
});
