/**
 * KOUSSOUF (كُسوف) — Hybrid ElevenLabs + Procedural Dark Moroccan WebAudio Engine
 *
 * Features:
 *  - iOS Safari / Mobile WebAudio unlock on first user gesture
 *  - Preloaded ElevenLabs Combat SFX with pitch randomization + layered WebAudio tactile punch
 *  - Moroccan Darija VO playback with automatic music ducking, subtitle callbacks & silent fallback
 *  - Adaptive Dark Moroccan Soundtrack: crossfaded ElevenLabs loops + procedural Hijaz Oud,
 *    Obsidian Drone, Bendir frame drum & Qraqeb metallic rhythm
 *  - Smooth Eclipse Time-Slow lowpass + pitch warp (`setTimeScale`)
 */

import { STORY_VO_LINES, type VoLine, type VoLineId } from '../game/story';

export type MusicState = 'title' | 'exploration' | 'combat' | 'boss' | 'boss_p2' | 'victory';

export type SfxName =
  | 'slash1'
  | 'slash2'
  | 'slash3'
  | 'deflect'
  | 'guard'
  | 'hit'
  | 'blink'
  | 'nova'
  | 'spears'
  | 'ultimate'
  | 'shrine'
  | 'shard'
  | 'flask'
  | 'boss_roar'
  | 'step'
  | 'riposte'
  | 'echo';

type SfxBufferKey =
  | 'sfx_slash'
  | 'sfx_deflect'
  | 'sfx_shatter'
  | 'sfx_blink'
  | 'sfx_nova'
  | 'sfx_spears'
  | 'sfx_ultimate'
  | 'sfx_shrine'
  | 'sfx_boss_roar'
  | 'sfx_guard';

type MusicBedKey = 'music_exploration' | 'music_boss';

const SFX_URLS: Record<SfxBufferKey, string> = {
  sfx_slash: '/koussouf/audio/sfx_slash.mp3',
  sfx_deflect: '/koussouf/audio/sfx_deflect.mp3',
  sfx_shatter: '/koussouf/audio/sfx_shatter.mp3',
  sfx_blink: '/koussouf/audio/sfx_blink.mp3',
  sfx_nova: '/koussouf/audio/sfx_nova.mp3',
  sfx_spears: '/koussouf/audio/sfx_spears.mp3',
  sfx_ultimate: '/koussouf/audio/sfx_ultimate.mp3',
  sfx_shrine: '/koussouf/audio/sfx_shrine.mp3',
  sfx_boss_roar: '/koussouf/audio/sfx_boss_roar.mp3',
  sfx_guard: '/koussouf/audio/sfx_guard.mp3',
};

const MUSIC_URLS: Record<MusicBedKey, string> = {
  music_exploration: '/koussouf/audio/music_exploration.mp3',
  music_boss: '/koussouf/audio/music_boss.mp3',
};

// D Hijaz (Phrygian Dominant) — haunting Moroccan dark-fantasy modal frequencies (Hz)
// D3, Eb3, F#3, G3, A3, Bb3, C4, D4, Eb4
const HIJAZ_SCALE = [146.83, 155.56, 185.0, 196.0, 220.0, 233.08, 261.63, 293.66, 311.13];
const VICTORY_SCALE = [146.83, 185.0, 220.0, 293.66, 369.99, 440.0];

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export class KoussoufAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private worldFilter: BiquadFilterNode | null = null;
  private musicBus: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private voBus: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private sfxBuffers = new Map<SfxBufferKey, AudioBuffer>();
  private voBuffers = new Map<VoLineId, AudioBuffer>();
  private musicBuffers = new Map<MusicBedKey, AudioBuffer>();

  // Active music loop bed nodes
  private explorationBedSource: AudioBufferSourceNode | null = null;
  private explorationBedGain: GainNode | null = null;
  private bossBedSource: AudioBufferSourceNode | null = null;
  private bossBedGain: GainNode | null = null;

  // Procedural dark Moroccan drone oscillators
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneOscSub: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;

  private seqTimer: ReturnType<typeof setInterval> | null = null;
  private seqStep = 0;

  // Active VO tracking
  private activeVoSource: AudioBufferSourceNode | null = null;
  private activeVoFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private activeVoSpeaker: VoLine['speaker'] | null = null;
  private activeSubtitleCb: ((line: VoLine | null) => void) | null = null;
  private voToken = 0;

  private muted = false;
  private unlocked = false;
  private preloadStarted = false;
  private musicState: MusicState = 'title';
  private timeScale = 1.0;
  private disposed = false;

  /**
   * Call on first user tap / click / keydown to unlock WebAudio on iOS Safari & desktop.
   */
  public unlock(): void {
    if (this.disposed || typeof window === 'undefined') return;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.muted ? 0 : 0.92;
      masterGain.connect(ctx.destination);
      this.masterGain = masterGain;

      // Global filter for Eclipse Time-Slow warp (affects music & combat SFX, keeps VO crisp)
      const worldFilter = ctx.createBiquadFilter();
      worldFilter.type = 'lowpass';
      worldFilter.frequency.value = 18000;
      worldFilter.Q.value = 0.7;
      worldFilter.connect(masterGain);
      this.worldFilter = worldFilter;

      const musicDuckGain = ctx.createGain();
      musicDuckGain.gain.value = 1.0;
      musicDuckGain.connect(worldFilter);
      this.musicDuckGain = musicDuckGain;

      const musicBus = ctx.createGain();
      musicBus.gain.value = 0.55;
      musicBus.connect(musicDuckGain);
      this.musicBus = musicBus;

      const sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.85;
      sfxBus.connect(worldFilter);
      this.sfxBus = sfxBus;

      const voBus = ctx.createGain();
      voBus.gain.value = 1.05;
      voBus.connect(masterGain);
      this.voBus = voBus;

      // Atmospheric Moroccan stone-hall delay for procedural Oud & chimes
      const delayNode = ctx.createDelay(1.0);
      delayNode.delayTime.value = 0.34;
      const delayFeedback = ctx.createGain();
      delayFeedback.gain.value = 0.32;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2100;
      delayNode.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(delayNode);
      delayFilter.connect(musicBus);
      this.delayNode = delayNode;
      this.delayFeedback = delayFeedback;

      this.noiseBuffer = this.createNoiseBuffer(ctx);
      this.startProceduralSoundscape(ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignore browser autoplay rejection until next gesture
      });
    }

    if (!this.unlocked && this.ctx) {
      // 1-sample silent trigger guarantees iOS Safari hardware audio session unlock
      try {
        const buf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch {
        // Safe no-op
      }
      this.unlocked = true;
    }

    if (!this.preloadStarted) {
      this.preloadStarted = true;
      void this.preloadAssets();
    }

    this.applyMusicMix();
    this.applyTimeScale();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.92, now, 0.04);
    }
  }

  public setMusicState(state: MusicState): void {
    if (this.musicState === state) return;
    this.musicState = state;
    this.applyMusicMix();
  }

  /**
   * Smoothly bends world lowpass filter & music tempo during Eclipse Time-Slow (`scale` in [0.2, 1.2]).
   */
  public setTimeScale(scale: number): void {
    const clamped = Math.max(0.2, Math.min(1.25, scale));
    if (Math.abs(clamped - this.timeScale) < 0.005) return;
    this.timeScale = clamped;
    this.applyTimeScale();
  }

  /**
   * Plays a Moroccan Darija VO line with smooth music ducking & subtitle lifecycle callbacks.
   * Safe silent/subtitle-only fallback if AudioContext is locked or an MP3 fails to load.
   */
  public playVo(
    id: VoLineId,
    onSubtitle?: (line: VoLine | null) => void,
    interrupt = true
  ): void {
    if (this.disposed) return;
    const line = STORY_VO_LINES[id];
    if (!line) return;

    // Short combat barks don't cut off Lalla Qamar or Sultan story monologues unless forced
    if (
      !interrupt &&
      this.activeVoSpeaker &&
      (this.activeVoSpeaker === 'lalla' || this.activeVoSpeaker === 'sultan') &&
      line.speaker === 'tariq'
    ) {
      return;
    }

    this.stopVo();

    const token = ++this.voToken;
    this.activeVoSpeaker = line.speaker;
    this.activeSubtitleCb = onSubtitle ?? null;
    onSubtitle?.(line);
    this.setMusicDuck(true);

    const finish = () => {
      if (this.voToken !== token) return;
      this.activeVoSource = null;
      this.activeVoSpeaker = null;
      if (this.activeVoFallbackTimer) {
        clearTimeout(this.activeVoFallbackTimer);
        this.activeVoFallbackTimer = null;
      }
      this.setMusicDuck(false);
      const cb = this.activeSubtitleCb;
      this.activeSubtitleCb = null;
      cb?.(null);
    };

    const scheduleFallbackTimer = (seconds: number) => {
      if (this.activeVoFallbackTimer) clearTimeout(this.activeVoFallbackTimer);
      this.activeVoFallbackTimer = setTimeout(finish, Math.max(1200, seconds * 1000));
    };

    // Always set a safety fallback timer so subtitles never get stuck
    scheduleFallbackTimer(line.durationHint + 0.6);

    if (!this.ctx || !this.voBus || this.ctx.state !== 'running') {
      return;
    }

    void this.loadVoBuffer(id, line.audioUrl).then((buffer) => {
      if (this.disposed || this.voToken !== token || !this.ctx || !this.voBus || !buffer) {
        return;
      }
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(this.voBus);
        src.onended = () => {
          // Keep subtitle visible briefly (250ms) after last syllable for reading comfort
          if (this.voToken === token) {
            if (this.activeVoFallbackTimer) clearTimeout(this.activeVoFallbackTimer);
            this.activeVoFallbackTimer = setTimeout(finish, 250);
          }
        };
        this.activeVoSource = src;
        src.start(0);
        // Update safety timer to match actual decoded duration + cushion
        scheduleFallbackTimer(buffer.duration + 0.8);
      } catch {
        // Fallback timer already handles subtitle completion cleanly
      }
    });
  }

  public stopVo(): void {
    this.voToken++;
    if (this.activeVoSource) {
      try {
        this.activeVoSource.onended = null;
        this.activeVoSource.stop();
        this.activeVoSource.disconnect();
      } catch {
        // Ignore already stopped source
      }
      this.activeVoSource = null;
    }
    if (this.activeVoFallbackTimer) {
      clearTimeout(this.activeVoFallbackTimer);
      this.activeVoFallbackTimer = null;
    }
    this.activeVoSpeaker = null;
    this.setMusicDuck(false);
    if (this.activeSubtitleCb) {
      const cb = this.activeSubtitleCb;
      this.activeSubtitleCb = null;
      cb(null);
    }
  }

  /**
   * Plays flagship ElevenLabs SFX (with pitch randomization) layered with procedural WebAudio punch.
   */
  public playSfx(name: SfxName): void {
    if (this.disposed || this.muted || !this.ctx || !this.sfxBus) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    const randPitch = (base: number, spread = 0.07) =>
      base * (1 + (Math.random() * 2 - 1) * spread) * (0.72 + this.timeScale * 0.28);

    switch (name) {
      case 'slash1':
        this.playBuffer('sfx_slash', 0.88, randPitch(1.06, 0.05));
        this.synthWhoosh(540, 150, 0.14, 0.24);
        this.synthSubImpact(125, 48, 0.11, 0.2);
        break;
      case 'slash2':
        this.playBuffer('sfx_slash', 0.92, randPitch(0.94, 0.05));
        this.synthWhoosh(640, 175, 0.15, 0.26);
        this.synthSubImpact(132, 46, 0.13, 0.24);
        break;
      case 'slash3':
        this.playBuffer('sfx_slash', 1.0, randPitch(0.83, 0.04));
        this.playBuffer('sfx_shatter', 0.48, randPitch(1.14, 0.05));
        this.synthSubImpact(122, 34, 0.28, 0.44);
        this.synthSteelChime(1120, 1680, 0.22, 0.14);
        break;
      case 'deflect':
        this.playBuffer('sfx_deflect', 1.05, randPitch(1.02, 0.03));
        this.synthSteelChime(1560, 2340, 0.65, 0.3);
        this.synthSubImpact(150, 44, 0.24, 0.42);
        break;
      case 'guard':
        this.playBuffer('sfx_guard', 0.92, randPitch(0.98, 0.06));
        this.synthSubImpact(110, 40, 0.16, 0.3);
        break;
      case 'hit':
        this.playBuffer('sfx_guard', 0.72, randPitch(0.8, 0.07));
        this.playBuffer('sfx_shatter', 0.34, randPitch(1.22, 0.06));
        this.synthSubImpact(108, 30, 0.22, 0.42);
        this.synthWhoosh(320, 85, 0.12, 0.2);
        break;
      case 'blink':
        this.playBuffer('sfx_blink', 0.96, randPitch(1.04, 0.05));
        this.synthWhoosh(1100, 200, 0.26, 0.28);
        this.synthSubImpact(140, 52, 0.14, 0.22);
        break;
      case 'nova':
        this.playBuffer('sfx_nova', 1.05, randPitch(0.98, 0.03));
        this.playBuffer('sfx_shatter', 0.5, randPitch(0.84, 0.04));
        this.synthSubImpact(118, 26, 0.52, 0.56);
        break;
      case 'spears':
        this.playBuffer('sfx_spears', 0.98, randPitch(1.03, 0.05));
        this.synthSteelChime(920, 1380, 0.32, 0.2);
        break;
      case 'ultimate':
        this.playBuffer('sfx_ultimate', 1.08, randPitch(0.97, 0.02));
        this.playBuffer('sfx_shatter', 0.62, randPitch(0.76, 0.03));
        this.synthSubImpact(92, 20, 1.05, 0.65);
        this.synthSteelChime(440, 659.25, 1.05, 0.24);
        break;
      case 'shrine':
        this.playBuffer('sfx_shrine', 0.92, randPitch(1.0, 0.03));
        this.synthOudPluck(293.66, 0.24, 1.4);
        this.synthOudPluck(440.0, 0.18, 1.6);
        break;
      case 'shard':
        this.synthSteelChime(1174.66, 1760, 0.26, 0.16);
        break;
      case 'flask':
        this.playBuffer('sfx_shrine', 0.4, randPitch(1.38, 0.04));
        this.synthSteelChime(587.33, 880, 0.4, 0.18);
        break;
      case 'boss_roar':
        this.playBuffer('sfx_boss_roar', 1.0, randPitch(0.96, 0.03));
        this.synthSubImpact(72, 24, 0.7, 0.45);
        break;
      case 'step':
        this.synthStep();
        break;
      case 'riposte':
        this.playBuffer('sfx_shatter', 0.95, randPitch(0.92, 0.04));
        this.playBuffer('sfx_deflect', 0.72, randPitch(0.86, 0.03));
        this.synthSubImpact(125, 28, 0.42, 0.5);
        break;
      case 'echo':
        this.playBuffer('sfx_shrine', 0.78, randPitch(0.82, 0.03));
        this.synthOudPluck(185.0, 0.22, 1.6);
        this.synthOudPluck(293.66, 0.18, 1.8);
        break;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stopVo();
    if (this.seqTimer) {
      clearInterval(this.seqTimer);
      this.seqTimer = null;
    }
    const stopNode = (n: AudioScheduledSourceNode | null) => {
      if (!n) return;
      try {
        n.stop();
        n.disconnect();
      } catch {
        // Ignore
      }
    };
    stopNode(this.explorationBedSource);
    stopNode(this.bossBedSource);
    stopNode(this.droneOscA);
    stopNode(this.droneOscB);
    stopNode(this.droneOscSub);
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  // ── Asset Loading ────────────────────────────────────────────────────────

  private async preloadAssets(): Promise<void> {
    const sfxEntries = Object.entries(SFX_URLS) as [SfxBufferKey, string][];
    await Promise.allSettled(
      sfxEntries.map(async ([key, url]) => {
        const buf = await this.fetchAndDecode(url);
        if (buf && !this.disposed) this.sfxBuffers.set(key, buf);
      })
    );

    const musicEntries = Object.entries(MUSIC_URLS) as [MusicBedKey, string][];
    await Promise.allSettled(
      musicEntries.map(async ([key, url]) => {
        const buf = await this.fetchAndDecode(url);
        if (buf && !this.disposed) this.musicBuffers.set(key, buf);
      })
    );

    if (!this.disposed) {
      this.startMusicBedLoops();
    }
  }

  private async loadVoBuffer(id: VoLineId, url: string): Promise<AudioBuffer | null> {
    const cached = this.voBuffers.get(id);
    if (cached) return cached;
    const buf = await this.fetchAndDecode(url);
    if (buf && !this.disposed) {
      this.voBuffers.set(id, buf);
    }
    return buf;
  }

  private async fetchAndDecode(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx || this.disposed) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      if (!this.ctx || this.disposed) return null;
      return await this.ctx.decodeAudioData(arr);
    } catch {
      return null;
    }
  }

  private playBuffer(key: SfxBufferKey, volume: number, playbackRate: number): boolean {
    if (!this.ctx || !this.sfxBus) return false;
    const buf = this.sfxBuffers.get(key);
    if (!buf) return false;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.45, Math.min(2.0, playbackRate));
      const g = this.ctx.createGain();
      g.gain.value = volume;
      src.connect(g);
      g.connect(this.sfxBus);
      src.start(0);
      return true;
    } catch {
      return false;
    }
  }

  // ── Adaptive Dark Moroccan Music Engine ──────────────────────────────────

  private startMusicBedLoops(): void {
    if (!this.ctx || !this.musicBus) return;

    const expBuf = this.musicBuffers.get('music_exploration');
    if (expBuf && !this.explorationBedSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = expBuf;
      src.loop = true;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.001;
      src.connect(gain);
      gain.connect(this.musicBus);
      src.start(0);
      this.explorationBedSource = src;
      this.explorationBedGain = gain;
    }

    const bossBuf = this.musicBuffers.get('music_boss');
    if (bossBuf && !this.bossBedSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = bossBuf;
      src.loop = true;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.001;
      src.connect(gain);
      gain.connect(this.musicBus);
      src.start(0);
      this.bossBedSource = src;
      this.bossBedGain = gain;
    }

    this.applyMusicMix();
    this.applyTimeScale();
  }

  private startProceduralSoundscape(ctx: AudioContext): void {
    if (!this.musicBus) return;

    // Obsidian Moroccan Hijaz Drone (D2 + A2 fifth + D1 sub warmth)
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 260;
    droneFilter.Q.value = 2.4;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.14;
    droneFilter.connect(droneGain);
    droneGain.connect(this.musicBus);

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 73.42; // D2
    oscA.detune.value = -6;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 110.0; // A2
    oscB.detune.value = 5;

    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.value = 36.71; // D1

    const subGain = ctx.createGain();
    subGain.gain.value = 0.45;

    oscA.connect(droneFilter);
    oscB.connect(droneFilter);
    oscSub.connect(subGain);
    subGain.connect(droneGain);

    oscA.start();
    oscB.start();
    oscSub.start();

    this.droneOscA = oscA;
    this.droneOscB = oscB;
    this.droneOscSub = oscSub;
    this.droneFilter = droneFilter;
    this.droneGain = droneGain;

    // 16th-note Moroccan modal Oud & Bendir/Qraqeb procedural pulse (240ms step ~ 125 BPM half-feel)
    this.seqTimer = setInterval(() => {
      if (this.disposed || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      this.tickProceduralSequencer();
    }, 240);
  }

  private tickProceduralSequencer(): void {
    const step = this.seqStep++ % 16;
    const state = this.musicState;

    if (state === 'title' || state === 'exploration') {
      // Haunting sparse Hijaz Oud motif & distant bendir heartbeat
      if (step === 0 || step === 10) {
        this.synthBendir(0.09, 86, 44);
      }
      if (step === 0 || step === 5 || step === 8 || step === 13) {
        if (Math.random() < 0.72) {
          const noteIdx = [0, 1, 2, 4, 3, 1, 0, 5][(step + Math.floor(this.seqStep / 16)) % 8];
          this.synthOudPluck(HIJAZ_SCALE[noteIdx], 0.11, 1.15);
        }
      }
    } else if (state === 'combat') {
      // Driving Moroccan 6/8-accented Bendir & crisp Oud tension
      if (step === 0 || step === 6 || step === 10) {
        this.synthBendir(0.18, 98, 46);
      }
      if (step === 3 || step === 8 || step === 14) {
        this.synthQraqeb(0.055);
      }
      if (step === 0 || step === 3 || step === 6 || step === 12) {
        const motif = [0, 1, 4, 2, 1, 0, 5, 4];
        const note = HIJAZ_SCALE[motif[(step + Math.floor(this.seqStep / 8)) % motif.length]];
        this.synthOudPluck(note, 0.14, 0.65);
      }
    } else if (state === 'boss' || state === 'boss_p2') {
      const p2 = state === 'boss_p2';
      // Relentless war bendir + iron qraqeb + ominous Hijaz ostinato
      if (step === 0 || step === 4 || step === 6 || step === 10 || (p2 && (step === 2 || step === 14))) {
        this.synthBendir(p2 ? 0.25 : 0.2, p2 ? 112 : 102, 42);
      }
      if (step % 2 === 1 || (p2 && step % 2 === 0)) {
        this.synthQraqeb(p2 ? 0.085 : 0.06);
      }
      if (step === 0 || step === 2 || step === 6 || step === 8 || step === 12) {
        const bossNotes = p2 ? [7, 6, 4, 5, 2, 1, 0, 4] : [0, 1, 2, 4, 5, 4, 1, 0];
        const freq = HIJAZ_SCALE[bossNotes[(step / 2) % bossNotes.length]];
        this.synthOudPluck(freq, p2 ? 0.15 : 0.13, 0.55);
      }
    } else if (state === 'victory') {
      // Radiant golden dawn Hijaz-major arpeggio
      if (step === 0 || step === 4 || step === 8 || step === 12) {
        const freq = VICTORY_SCALE[(step / 4 + Math.floor(this.seqStep / 16)) % VICTORY_SCALE.length];
        this.synthOudPluck(freq, 0.14, 1.8);
      }
    }
  }

  private applyMusicMix(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const state = this.musicState;

    const expTarget =
      state === 'title'
        ? 0.48
        : state === 'exploration'
          ? 0.42
          : state === 'combat'
            ? 0.34
            : state === 'victory'
              ? 0.32
              : 0.001;

    const bossTarget = state === 'boss' ? 0.54 : state === 'boss_p2' ? 0.68 : 0.001;

    if (this.explorationBedGain) {
      this.explorationBedGain.gain.setTargetAtTime(expTarget, now, 0.6);
    }
    if (this.bossBedGain) {
      this.bossBedGain.gain.setTargetAtTime(bossTarget, now, 0.45);
    }
    if (this.droneGain && this.droneFilter) {
      const droneLvl =
        state === 'boss_p2'
          ? 0.22
          : state === 'boss'
            ? 0.18
            : state === 'combat'
              ? 0.16
              : state === 'victory'
                ? 0.1
                : 0.13;
      const droneCutoff =
        state === 'boss_p2' ? 520 : state === 'boss' ? 400 : state === 'combat' ? 340 : 240;
      this.droneGain.gain.setTargetAtTime(droneLvl, now, 0.5);
      this.droneFilter.frequency.setTargetAtTime(droneCutoff, now, 0.5);
    }
  }

  private applyTimeScale(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const s = this.timeScale;

    if (this.worldFilter) {
      // Normal = 18kHz crisp; Eclipse Time-Slow (0.28x) = ~780Hz dark underwater time warp
      const cutoff = s < 0.92 ? 520 + s * 1100 : 18000;
      this.worldFilter.frequency.setTargetAtTime(cutoff, now, 0.07);
    }

    const bedRate = Math.max(0.62, Math.min(1.18, 0.62 + s * 0.38));
    if (this.explorationBedSource) {
      this.explorationBedSource.playbackRate.setTargetAtTime(bedRate, now, 0.08);
    }
    if (this.bossBedSource) {
      const p2Boost = this.musicState === 'boss_p2' ? 1.07 : 1.0;
      this.bossBedSource.playbackRate.setTargetAtTime(bedRate * p2Boost, now, 0.08);
    }
  }

  private setMusicDuck(ducked: boolean): void {
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    this.musicDuckGain.gain.cancelScheduledValues(now);
    this.musicDuckGain.gain.setTargetAtTime(ducked ? 0.3 : 1.0, now, ducked ? 0.14 : 0.45);
  }

  // ── Procedural Tactile SFX & Moroccan Instrument Synthesizers ────────────

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private synthOudPluck(freq: number, volume: number, duration: number): void {
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const oscHarm = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    oscHarm.type = 'sawtooth';
    oscHarm.frequency.setValueAtTime(freq * 2, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 7, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.4), now + duration * 0.7);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const harmGain = this.ctx.createGain();
    harmGain.gain.value = 0.25;

    osc.connect(filter);
    oscHarm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    if (this.delayNode) gain.connect(this.delayNode);

    osc.start(now);
    oscHarm.start(now);
    osc.stop(now + duration + 0.04);
    oscHarm.stop(now + duration + 0.04);
  }

  private synthBendir(volume: number, startHz: number, endHz: number): void {
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + 0.16);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(gain);
    gain.connect(this.musicBus);
    osc.start(now);
    osc.stop(now + 0.3);

    // Subtle bendir snare-gut buzz
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 2.0;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(volume * 0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.musicBus);
      n.start(now);
      n.stop(now + 0.13);
    }
  }

  private synthQraqeb(volume: number): void {
    if (!this.ctx || !this.musicBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 4600 + Math.random() * 900;
    hp.Q.value = 5.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    n.connect(hp);
    hp.connect(g);
    g.connect(this.musicBus);
    n.start(now);
    n.stop(now + 0.065);
  }

  private synthSubImpact(startHz: number, endHz: number, duration: number, volume: number): void {
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), now + duration * 0.75);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private synthSteelChime(freqA: number, freqB: number, duration: number, volume: number): void {
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freqA, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freqB, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxBus);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.03);
    osc2.stop(now + duration + 0.03);
  }

  private synthWhoosh(startHz: number, endHz: number, duration: number, volume: number): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startHz, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, endHz), now + duration);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + duration * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    n.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    n.start(now);
    n.stop(now + duration + 0.02);
  }

  private synthStep(): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420 + Math.random() * 180;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    n.connect(lp);
    lp.connect(g);
    g.connect(this.sfxBus);
    n.start(now);
    n.stop(now + 0.065);
  }
}
