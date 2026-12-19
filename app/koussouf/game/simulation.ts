import {
  AdditiveBlending,
  Color,
  ConeGeometry,
  DoubleSide,
  Mesh,
  MeshBasicNodeMaterial,
  OctahedronGeometry,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from "three/webgpu";
import { KOUSSOUF_ASSETS } from "../assets";
import { KoussoufAudio } from "../engine/audio";
import { createKoussoufMaterials, type KoussoufMaterialLibrary } from "../engine/materials";
import { KoussoufParticles } from "../engine/particles";
import { KoussoufRenderer } from "../engine/renderer";
import { KoussoufVfx } from "../engine/vfx";
import type { ActId, OathId, QualityPreset } from "../engine/types";
import {
  createBossRig,
  createEnemyRig,
  createTariqRig,
  type BossAnimState,
  type BossRig,
  type BossTelegraphStyle,
  type EnemyAnimState,
  type EnemyRig,
  type EnemyType,
  type TariqAnimState,
  type TariqRig,
} from "../entities/characters";
import { loadKoussoufModels, type KoussoufModelBank } from "../entities/modelLoader";
import {
  ACT_DATA,
  INTRO_CINEMATIC_SUBTITLES,
  MEMORY_ECHOES,
  OATHS,
  OATH_LIST,
  type VoLine,
  type VoLineId,
} from "./story";
import type {
  GameScreenMode,
  HudActBanner,
  HudContextPrompt,
  HudOathOption,
  HudSnapshot,
  HudSubtitle,
} from "../ui/HUD";
import { createCitadel, type CitadelWorld } from "../world/citadel";

const SAVE_STORAGE_KEY = "koussouf_save_v1";
const FIXED_DT = 1 / 60;

interface SaveDataV1 {
  version: 1;
  lastShrineId: number;
  unlockedAct: ActId;
  litShrines: number[];
  discoveredEchoes: string[];
  nourShards: number;
  bladeLevel: number;
  astrolabeLevel: number;
  vesselLevel: number;
  oath: OathId | null;
  novaUnlocked: boolean;
  spearsUnlocked: boolean;
  ultimateUnlocked: boolean;
  bossRushUnlocked: boolean;
  eclipsePlusTier: number;
  quality: QualityPreset;
  showArabicSubtitles: boolean;
  muted: boolean;
}

interface EnemyEntity {
  id: string;
  type: EnemyType;
  act: ActId;
  rig: EnemyRig;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  posture: number;
  maxPosture: number;
  shieldBroken: boolean;
  radius: number;
  moveSpeed: number;
  attackRange: number;
  damage: number;
  state: EnemyAnimState;
  stateTimer: number;
  stateDuration: number;
  attackCooldown: number;
  attackHitDone: boolean;
  staggerTimer: number;
  hitFlash: number;
  dissolve: number;
  dead: boolean;
  removed: boolean;
  aggro: boolean;
  shardReward: number;
}

type BossAttackKind = "cleave" | "slam" | "thrust" | "decree";

interface BossEntity {
  rig: BossRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  posture: number;
  maxPosture: number;
  phase: 1 | 2 | 3;
  active: boolean;
  awakened: boolean;
  dead: boolean;
  state: BossAnimState;
  stateTimer: number;
  stateDuration: number;
  currentAttack: BossAttackKind;
  attackCooldown: number;
  attackHitDone: boolean;
  staggerTimer: number;
  hitFlash: number;
  dissolve: number;
  orbSpawnTimer: number;
  telegraphStyle: BossTelegraphStyle;
  telegraphRadius: number;
  phase2Triggered: boolean;
  phase3Triggered: boolean;
}

interface HomingSpear {
  mesh: Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  damage: number;
  targetId: string | "boss" | null;
}

interface EnemyProjectile {
  mesh: Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  damage: number;
  reflected: boolean;
  radius: number;
}

interface ShardPickup {
  mesh: Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  value: number;
  age: number;
}

interface ExpandingRingVfx {
  mesh: Mesh;
  mat: MeshBasicNodeMaterial;
  age: number;
  duration: number;
  startScale: number;
  endScale: number;
}

interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  astral: number;
  maxAstral: number;
  ultimateCharge: number;
  flasks: number;
  maxFlasks: number;
  nourShards: number;
  bladeLevel: number;
  astrolabeLevel: number;
  vesselLevel: number;
  oath: OathId | null;
  novaUnlocked: boolean;
  spearsUnlocked: boolean;
  ultimateUnlocked: boolean;
  // Combat timers & states
  anim: TariqAnimState;
  actionTimer: number;
  actionDuration: number;
  actionHitDone: boolean;
  comboStep: 0 | 1 | 2;
  comboResetTimer: number;
  attackBufferTimer: number;
  deflectHeld: boolean;
  deflectWindowTimer: number;
  blinkTimer: number;
  blinkCooldown: number;
  blinkDirX: number;
  blinkDirZ: number;
  blinkPerfectEligible: boolean;
  blinkAfterimageCount: number;
  novaCooldown: number;
  spearsCooldown: number;
  ultDetonateTimer: number;
  ultActive: boolean;
  invulnTimer: number;
  hitFlash: number;
  stepTimer: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function damp(a: number, b: number, speed: number, dt: number): number {
  return lerp(a, b, 1 - Math.exp(-Math.min(dt, 0.1) * speed));
}

function angleDiff(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function lerpAngle(from: number, to: number, t: number): number {
  return from + angleDiff(from, to) * t;
}

function buildOathOptions(): HudOathOption[] {
  return OATH_LIST.map((o) => ({
    id: o.id,
    name: o.name,
    arabicName: o.arabicName,
    tagline: o.tagline,
    bonusText: o.bonusLabels.join(" · "),
    accentHex: o.accentHex,
    iconUrl: o.iconPath,
  }));
}

export function createInitialHudSnapshot(): HudSnapshot {
  return {
    mode: "booting",
    loadingProgress: 8,
    loadingLabel: "Loading Sculpted Citadel & Blades...",
    introVideoUrl: KOUSSOUF_ASSETS.video.introCinematic,
    introSubtitles: INTRO_CINEMATIC_SUBTITLES,
    hp: 120,
    maxHp: 120,
    astral: 60,
    maxAstral: 100,
    ultimateCharge: 0,
    nourShards: 0,
    flasks: 3,
    maxFlasks: 3,
    oath: null,
    actIndex: 0,
    objective: ACT_DATA[0].objective,
    novaUnlocked: true,
    novaCooldown: 0,
    spearsUnlocked: false,
    spearsCooldown: 0,
    ultimateUnlocked: false,
    blinkCooldown: 0,
    deflecting: false,
    hasSave: false,
    bossRushUnlocked: false,
    eclipsePlusTier: 0,
    isBossRush: false,
    echoesFound: 0,
    totalEchoes: MEMORY_ECHOES.length,
    perfectDeflects: 0,
    runTimeSeconds: 0,
    boss: {
      active: false,
      name: "Sultan Al-Ghamam",
      titleAr: "سلطان الغمام",
      hp: 100,
      maxHp: 100,
      posture: 0,
      maxPosture: 100,
      phase: 1,
      staggered: false,
    },
    actBanner: null,
    combatCallout: null,
    subtitle: null,
    contextPrompt: null,
    upgrades: {
      bladeLevel: 1,
      bladeCost: 45,
      astrolabeLevel: 1,
      astrolabeCost: 45,
      vesselLevel: 1,
      vesselCost: 50,
    },
    oathOptions: buildOathOptions(),
    perf: {
      fps: 60,
      frameMs: 16.6,
      dpr: 1.5,
      drawCalls: 0,
      triangles: 0,
      backend: "webgpu",
      particleMode: "compute",
    },
    quality: "flagship",
    muted: false,
    showArabicSubtitles: false,
    showPerfPill: false,
    errorMessage: null,
  };
}

export class KoussoufGame {
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;

  private renderer: KoussoufRenderer | null = null;
  private materials: KoussoufMaterialLibrary | null = null;
  private particles: KoussoufParticles | null = null;
  private vfx: KoussoufVfx | null = null;
  private modelBank: KoussoufModelBank | null = null;
  private audio = new KoussoufAudio();
  private citadel: CitadelWorld | null = null;
  private tariq: TariqRig | null = null;

  private enemies: EnemyEntity[] = [];
  private boss: BossEntity | null = null;
  private spears: HomingSpear[] = [];
  private projectiles: EnemyProjectile[] = [];
  private shards: ShardPickup[] = [];
  private vfxRings: ExpandingRingVfx[] = [];

  // Shared lightweight VFX geometries & materials
  private spearGeo: ConeGeometry | null = null;
  private spearMat: MeshBasicNodeMaterial | null = null;
  private orbGeo: SphereGeometry | null = null;
  private orbMat: MeshBasicNodeMaterial | null = null;
  private shardGeo: OctahedronGeometry | null = null;
  private shardMat: MeshBasicNodeMaterial | null = null;
  private ringGeo: RingGeometry | null = null;

  private mode: GameScreenMode = "booting";
  private loadingProgress = 8;
  private loadingLabel = "Loading Sculpted Citadel & Blades...";
  private introVideoReturnToTitle = false;
  private cutsceneTimer = 0;
  private readonly cutsceneDuration = 4.5;
  private disposed = false;
  private orientationBlocked = false;
  private rafId = 0;
  private lastFrameMs = 0;
  private accumulator = 0;
  private elapsedTime = 0;
  private hudEmitTimer = 0;

  // Hit-stop, time-slow, camera shake
  private hitStopTimer = 0;
  private timeSlowTimer = 0;
  private timeScale = 1.0;
  private shakeStrength = 0;

  // Camera state
  private camYaw = Math.PI; // looking toward -Z (into the citadel)
  private camPitch = 0.25;
  private camDist = 7.2;
  private camHeight = 2.65;
  private camShoulder = 1.05;
  private camFov = 52;
  private camFovPunch = 0;
  private readonly camPos = new Vector3(0, 3.2, 16);
  private readonly camTarget = new Vector3(0, 1.5, 4);
  private readonly desiredCamPos = new Vector3();
  private readonly desiredCamTarget = new Vector3();

  // Input state
  private moveInputX = 0;
  private moveInputY = 0;
  private sprintInput = false;

  // Campaign progression state
  private currentAct: ActId = 0;
  private unlockedAct: ActId = 0;
  private visitedActs = new Set<ActId>();
  private litShrines = new Set<number>();
  private discoveredEchoes = new Set<string>();
  private lastShrineId = -1;
  private bossRushUnlocked = false;
  private eclipsePlusTier = 0;
  private isBossRush = false;
  private hasSave = false;
  private quality: QualityPreset = "flagship";
  private showArabicSubtitles = false;
  private showPerfPill = false;

  // Run telemetry & UI transient banners
  private runTimeSeconds = 0;
  private perfectDeflects = 0;
  private subtitle: HudSubtitle | null = null;
  private actBanner: HudActBanner | null = null;
  private actBannerTimer = 0;
  private combatCallout: string | null = null;
  private combatCalloutTimer = 0;
  private lastBarkTime = -10;
  private victoryDelayTimer = 0;

  // Riposte window state
  private riposteTargetId: string | "boss" | null = null;
  private riposteWindowTimer = 0;
  private activeContextPrompt: HudContextPrompt | null = null;
  private activeContextTargetId: string | number | null = null;

  private player: PlayerState = this.createDefaultPlayerState();

  constructor(onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.onHudUpdate = onHudUpdate;
  }

  private createDefaultPlayerState(): PlayerState {
    return {
      x: 0,
      y: 0,
      z: 8.5,
      vx: 0,
      vz: 0,
      yaw: Math.PI,
      hp: 120,
      maxHp: 120,
      astral: 60,
      maxAstral: 100,
      ultimateCharge: 0,
      flasks: 3,
      maxFlasks: 3,
      nourShards: 0,
      bladeLevel: 1,
      astrolabeLevel: 1,
      vesselLevel: 1,
      oath: null,
      novaUnlocked: true,
      spearsUnlocked: false,
      ultimateUnlocked: false,
      anim: "idle",
      actionTimer: 0,
      actionDuration: 0,
      actionHitDone: false,
      comboStep: 0,
      comboResetTimer: 0,
      attackBufferTimer: 0,
      deflectHeld: false,
      deflectWindowTimer: 0,
      blinkTimer: 0,
      blinkCooldown: 0,
      blinkDirX: 0,
      blinkDirZ: -1,
      blinkPerfectEligible: false,
      blinkAfterimageCount: 0,
      novaCooldown: 0,
      spearsCooldown: 0,
      ultDetonateTimer: 0,
      ultActive: false,
      invulnTimer: 0,
      hitFlash: 0,
      stepTimer: 0,
    };
  }

  public async init(container: HTMLElement): Promise<void> {
    this.loadPreferencesAndSaveMeta();
    this.loadingProgress = 12;
    this.loadingLabel = "Igniting WebGPU Renderer...";
    this.emitHud();

    const renderer = new KoussoufRenderer();
    this.renderer = renderer;

    const backend = await renderer.init(container, this.quality);
    if (this.disposed) {
      renderer.dispose();
      return;
    }

    this.loadingProgress = 26;
    this.loadingLabel = "Forging Shaders & BDO VFX...";
    this.emitHud();

    const materials = createKoussoufMaterials(backend);
    this.materials = materials;

    const particles = new KoussoufParticles();
    this.particles = particles;
    const particleMode = await particles.init(renderer.scene, renderer.renderer, backend);
    renderer.setParticleMode(particleMode);

    this.vfx = new KoussoufVfx(renderer.scene);

    if (this.disposed) {
      this.vfx.dispose();
      particles.dispose();
      materials.dispose();
      renderer.dispose();
      return;
    }

    this.loadingProgress = 38;
    this.loadingLabel = "Loading Sculpted Citadel & Blades...";
    this.emitHud();

    const modelBank = await loadKoussoufModels((pct) => {
      if (this.disposed) return;
      this.loadingProgress = Math.round(38 + clamp(pct, 0, 100) * 0.56);
      this.emitHud();
    });

    if (this.disposed) {
      this.vfx.dispose();
      particles.dispose();
      materials.dispose();
      renderer.dispose();
      return;
    }
    this.modelBank = modelBank;

    this.loadingProgress = 96;
    this.loadingLabel = "Awakening Bab L-Mleh...";
    this.emitHud();

    const citadel = createCitadel(renderer.scene, materials);
    this.citadel = citadel;

    const tariq = createTariqRig(materials, modelBank);
    this.tariq = tariq;
    renderer.scene.add(tariq.group);

    this.initSharedVfxResources();
    this.setupTitleShowcase();

    window.addEventListener("resize", this.handleResize);
    this.loadingProgress = 100;
    this.mode = "title";
    this.audio.setMusicState("title");
    this.emitHud();

    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private initSharedVfxResources(): void {
    this.spearGeo = new ConeGeometry(0.11, 1.35, 6);
    this.spearGeo.rotateX(Math.PI / 2);
    this.spearMat = new MeshBasicNodeMaterial({
      color: new Color(0xf8cf6a),
      transparent: true,
      opacity: 0.94,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.orbGeo = new SphereGeometry(0.32, 10, 8);
    this.orbMat = new MeshBasicNodeMaterial({
      color: new Color(0xb55cff),
      transparent: true,
      opacity: 0.92,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.shardGeo = new OctahedronGeometry(0.24, 0);
    this.shardMat = new MeshBasicNodeMaterial({
      color: new Color(0xffd978),
      transparent: true,
      opacity: 0.96,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    this.ringGeo = new RingGeometry(0.72, 1.0, 32);
    this.ringGeo.rotateX(-Math.PI / 2);
  }

  private handleResize = (): void => {
    this.renderer?.resize();
  };

  // ============================================================================
  // PUBLIC CONTROLS & UI ACTIONS
  // ============================================================================

  public isPlaying(): boolean {
    return this.mode === "playing" && !this.orientationBlocked;
  }

  public setOrientationBlocked(blocked: boolean): void {
    this.orientationBlocked = blocked;
    if (blocked) {
      this.moveInputX = 0;
      this.moveInputY = 0;
      this.player.deflectHeld = false;
    } else {
      this.renderer?.resize();
    }
  }

  public startNewCampaign(): void {
    this.audio.unlock();
    this.audio.stopVo();
    this.subtitle = null;
    this.isBossRush = false;
    this.eclipsePlusTier = 0;
    this.introVideoReturnToTitle = false;
    this.mode = "intro_video";
    this.emitHud();
  }

  public watchStoryVideo(): void {
    this.audio.unlock();
    this.audio.stopVo();
    this.subtitle = null;
    this.introVideoReturnToTitle = true;
    this.mode = "intro_video";
    this.emitHud();
  }

  public finishIntroVideo(): void {
    this.audio.unlock();
    if (this.mode !== "intro_video") return;
    if (this.introVideoReturnToTitle) {
      this.mode = "title";
      this.audio.setMusicState("title");
      this.emitHud();
      return;
    }
    this.beginCampaignRun(false, false, true);
  }

  public skipCutscene(): void {
    if (this.mode !== "cutscene") return;
    this.mode = "playing";
    this.cutsceneTimer = this.cutsceneDuration;
    this.camYaw = Math.PI;
    this.camPitch = 0.24;
    this.emitHud();
  }

  public continueCampaign(): void {
    this.audio.unlock();
    this.isBossRush = false;
    this.beginCampaignRun(true, false, false);
  }

  public startBossRush(): void {
    this.audio.unlock();
    this.isBossRush = true;
    this.beginBossRushRun();
  }

  public startEclipsePlus(): void {
    this.audio.unlock();
    this.isBossRush = false;
    this.eclipsePlusTier += 1;
    this.beginCampaignRun(false, true);
  }

  public respawnAtLastShrine(): void {
    this.audio.unlock();
    if (this.isBossRush) {
      this.beginBossRushRun();
      return;
    }
    this.clearTransientCombatObjects();
    this.resetPlayerToLastShrine();
    this.respawnLivingEncounters();
    this.mode = "playing";
    this.audio.setMusicState("exploration");
    this.showCombatCallout("RISEN AT FANOUS");
    this.emitHud();
  }

  public returnToTitle(): void {
    this.clearTransientCombatObjects();
    this.clearAllEnemiesAndBoss();
    this.audio.stopVo();
    this.subtitle = null;
    this.setupTitleShowcase();
    this.mode = "title";
    this.audio.setMusicState("title");
    this.emitHud();
  }

  public togglePause(): void {
    if (this.mode === "playing") {
      this.mode = "paused";
      this.moveInputX = 0;
      this.moveInputY = 0;
      this.player.deflectHeld = false;
      this.emitHud();
    } else if (this.mode === "paused") {
      this.mode = "playing";
      this.emitHud();
    }
  }

  public handleEscape(): void {
    if (this.mode === "intro_video") {
      this.finishIntroVideo();
    } else if (this.mode === "cutscene") {
      this.skipCutscene();
    } else if (this.mode === "playing" || this.mode === "paused") {
      this.togglePause();
    } else if (this.mode === "shrine" || this.mode === "oath") {
      this.closeActiveModal();
    }
  }

  public closeActiveModal(): void {
    if (this.mode === "shrine" || this.mode === "oath" || this.mode === "paused") {
      this.mode = "playing";
      this.emitHud();
    }
  }

  public setQualityPreset(preset: QualityPreset): void {
    this.quality = preset;
    this.renderer?.setPreset(preset);
    this.saveToStorage();
    this.emitHud();
  }

  public toggleMute(): void {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.saveToStorage();
    this.emitHud();
  }

  public toggleArabicSubtitles(): void {
    this.showArabicSubtitles = !this.showArabicSubtitles;
    this.saveToStorage();
    this.emitHud();
  }

  public togglePerfPill(): void {
    this.showPerfPill = !this.showPerfPill;
    this.emitHud();
  }

  public resetSave(): void {
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    this.hasSave = false;
    this.bossRushUnlocked = false;
    this.eclipsePlusTier = 0;
    this.returnToTitle();
  }

  public setMoveInput(x: number, y: number, sprint: boolean): void {
    this.moveInputX = clamp(x, -1, 1);
    this.moveInputY = clamp(y, -1, 1);
    this.sprintInput = sprint;
  }

  public addCameraDrag(dx: number, dy: number): void {
    if (this.mode !== "playing") return;
    this.camYaw -= dx * 0.0052;
    this.camPitch = clamp(this.camPitch + dy * 0.0032, 0.14, 0.56);
  }

  public triggerAttack(): void {
    if (!this.isPlaying()) return;
    this.audio.unlock();

    // If a staggered Riposte target is right in front of Tariq, let attack or context execute cleanly
    if (this.player.actionTimer > 0.08 && this.player.actionTimer < 0.24) {
      this.player.attackBufferTimer = 0.14;
      return;
    }
    if (this.player.actionTimer > 0) {
      this.player.attackBufferTimer = 0.14;
      return;
    }
    this.executeComboSlash();
  }

  public setDeflectHeld(held: boolean): void {
    if (!this.isPlaying()) {
      this.player.deflectHeld = false;
      return;
    }
    this.audio.unlock();
    if (held && !this.player.deflectHeld) {
      const oathBonus = this.getOathBonuses().deflectWindowBonus;
      this.player.deflectWindowTimer = 0.28 + oathBonus;
      // Allow deflect cancel out of late attack recovery for snappy Sekiro feel
      if (this.player.actionTimer > 0 && this.player.actionHitDone) {
        this.player.actionTimer = 0;
      }
      this.player.anim = "deflect";
      this.softLockTowardNearestThreat(0.45);
    }
    this.player.deflectHeld = held;
    this.emitHud();
  }

  public triggerBlink(): void {
    if (!this.isPlaying()) return;
    this.audio.unlock();
    if (this.player.blinkCooldown > 0 || this.player.blinkTimer > 0) return;

    const oath = this.getOathBonuses();
    this.player.blinkTimer = 0.26;
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.30);
    this.player.blinkCooldown = 0.78 * oath.blinkCooldownMult;
    this.player.blinkPerfectEligible = true;
    this.player.blinkAfterimageCount = 1;
    this.player.actionTimer = 0;
    this.player.anim = "blink";

    const moveDir = this.getWorldMoveVector();
    if (moveDir.len > 0.1) {
      this.player.blinkDirX = moveDir.x;
      this.player.blinkDirZ = moveDir.z;
      this.player.yaw = Math.atan2(moveDir.x, moveDir.z);
    } else {
      this.player.blinkDirX = Math.sin(this.player.yaw);
      this.player.blinkDirZ = Math.cos(this.player.yaw);
    }

    this.camFovPunch = 6.5;
    this.audio.playSfx("blink");
    this.vfx?.spawnBlinkAfterimage(
      { x: this.player.x, y: this.player.y + 0.05, z: this.player.z },
      this.player.yaw,
      this.getOathAccentHex()
    );
    this.particles?.emitBurst(
      { x: this.player.x, y: this.player.y + 1.0, z: this.player.z },
      1.2,
      this.getOathAccentHex()
    );
    this.emitHud();
  }

  public triggerNova(): void {
    if (!this.isPlaying()) return;
    this.audio.unlock();
    if (!this.player.novaUnlocked || this.player.novaCooldown > 0 || this.player.astral < 25) {
      return;
    }

    this.player.astral -= 25;
    this.player.novaCooldown = 4.5;
    this.player.actionDuration = 0.44;
    this.player.actionTimer = 0.44;
    this.player.actionHitDone = true;
    this.player.anim = "nova";

    this.audio.playSfx("nova");
    this.playThrottledBark("tariq_ember_arc");
    this.renderer?.triggerFlash(1.0, 0.66, 0.22, 0.34);
    this.shakeStrength = Math.max(this.shakeStrength, 0.34);

    const origin = { x: this.player.x, y: this.player.y + 0.3, z: this.player.z };
    this.particles?.emitBurst(origin, 2.3, 0xf7a23b);
    this.vfx?.spawnEmberArcWave(
      { x: this.player.x, y: this.player.y + 0.12, z: this.player.z },
      this.player.yaw,
      this.getOathAccentHex()
    );
    this.vfx?.spawnImpactBurst(
      { x: this.player.x, y: this.player.y + 0.9, z: this.player.z },
      0xffaa3b,
      1.45,
      false
    );
    this.spawnRingVfx(this.player.x, this.player.y + 0.15, this.player.z, 0.9, 9.0, 0.48, 0xffaa3b);
    this.camFovPunch = 4.5;

    const dmg = this.getAbilityDamage(46);
    const postureDmg = 45 * this.getOathBonuses().postureDamageMult;
    const radius = 8.4;

    for (const e of this.enemies) {
      if (e.dead) continue;
      const dist = Math.hypot(e.x - this.player.x, e.z - this.player.z);
      if (dist <= radius + e.radius) {
        if (e.type === "sentinel" && !e.shieldBroken) {
          e.shieldBroken = true;
          e.rig.setShieldBroken(true);
          this.showCombatCallout("SHIELD SHATTERED");
        }
        this.damageEnemy(e, dmg, postureDmg, true);
      }
    }

    if (this.boss && this.boss.active && !this.boss.dead) {
      const dist = Math.hypot(this.boss.x - this.player.x, this.boss.z - this.player.z);
      if (dist <= radius + 2.1) {
        this.damageBoss(dmg * 1.1, postureDmg);
      }
    }

    this.emitHud();
  }

  public triggerSpears(): void {
    if (!this.isPlaying()) return;
    this.audio.unlock();
    if (!this.player.spearsUnlocked || this.player.spearsCooldown > 0 || this.player.astral < 30) {
      return;
    }
    if (!this.renderer || !this.spearGeo || !this.spearMat) return;

    this.player.astral -= 30;
    this.player.spearsCooldown = 5.2;
    this.player.actionDuration = 0.38;
    this.player.actionTimer = 0.38;
    this.player.actionHitDone = true;
    this.player.anim = "spears";

    this.audio.playSfx("spears");
    this.playThrottledBark("tariq_eclipse_spears");
    this.particles?.emitBurst(
      { x: this.player.x, y: this.player.y + 1.5, z: this.player.z },
      1.4,
      0xc07dff
    );

    const targets = this.getTargetIdsByDistance(5);
    const spearCount = 5;
    const perSpearDamage = this.getAbilityDamage(22);

    for (let i = 0; i < spearCount; i++) {
      const mesh = new Mesh(this.spearGeo, this.spearMat);
      const fanAngle = this.player.yaw + (i - 2) * 0.28;
      const sx = this.player.x + Math.sin(fanAngle) * 1.1;
      const sy = this.player.y + 1.7 + (i % 2) * 0.28;
      const sz = this.player.z + Math.cos(fanAngle) * 1.1;
      mesh.position.set(sx, sy, sz);
      this.renderer.scene.add(mesh);

      const targetId = targets.length > 0 ? targets[i % targets.length] : null;
      const targetPos = this.resolveTargetPosition(targetId) ?? {
        x: sx + Math.sin(fanAngle) * 14,
        y: this.player.y + 1.2,
        z: sz + Math.cos(fanAngle) * 14,
      };
      this.vfx?.spawnEclipseSpear({ x: sx, y: sy, z: sz }, targetPos, this.getOathAccentHex());

      this.spears.push({
        mesh,
        x: sx,
        y: sy,
        z: sz,
        vx: Math.sin(fanAngle) * 16,
        vy: 3.5 + (i % 2) * 1.5,
        vz: Math.cos(fanAngle) * 16,
        life: 2.4,
        damage: perSpearDamage,
        targetId,
      });
    }

    this.emitHud();
  }

  public triggerUltimate(): void {
    if (!this.isPlaying()) return;
    this.audio.unlock();
    if (!this.player.ultimateUnlocked || this.player.ultimateCharge < 100 || this.player.ultActive) {
      return;
    }

    this.player.ultimateCharge = 0;
    this.player.ultActive = true;
    this.player.ultDetonateTimer = 0.85;
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 1.2);
    this.player.actionDuration = 1.1;
    this.player.actionTimer = 1.1;
    this.player.actionHitDone = true;
    this.player.anim = "ultimate";

    this.audio.playSfx("ultimate");
    this.playVo("tariq_ultimate", true);
    this.showCombatCallout("LAILAT L-KOUSSOUF");
    this.renderer?.triggerFlash(0.68, 0.36, 1.0, 0.45);
    this.particles?.setVortex(
      { x: this.player.x, y: this.player.y + 1.6, z: this.player.z },
      2.6
    );
    this.vfx?.spawnUltimateCataclysm(
      { x: this.player.x, y: this.player.y + 0.1, z: this.player.z },
      this.getOathAccentHex()
    );
    this.camFovPunch = 10.0;
    this.spawnRingVfx(this.player.x, this.player.y + 0.16, this.player.z, 1.5, 13.5, 0.85, 0xb974ff);

    // Freeze nearby enemies during eclipse buildup
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.x - this.player.x, e.z - this.player.z) < 14) {
        e.staggerTimer = Math.max(e.staggerTimer, 1.2);
        e.state = "stagger";
        e.rig.setTelegraph(false, 0, 1);
        e.rig.setParryGlint(0);
      }
    }

    this.emitHud();
  }

  public triggerFlask(): void {
    if (!this.isPlaying()) return;
    this.audio.unlock();
    if (this.player.flasks <= 0 || this.player.hp >= this.player.maxHp - 1) return;

    this.player.flasks -= 1;
    const heal = Math.round(this.player.maxHp * 0.48);
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
    this.audio.playSfx("flask");
    this.renderer?.triggerFlash(0.98, 0.82, 0.34, 0.25);
    this.particles?.emitBurst(
      { x: this.player.x, y: this.player.y + 1.1, z: this.player.z },
      1.3,
      0xf6cf62
    );
    this.showCombatCallout(`+${heal} SAFFRON ELIXIR`);
    this.emitHud();
  }

  public triggerContextInteract(): void {
    if (!this.isPlaying() || !this.activeContextPrompt) return;
    this.audio.unlock();

    const kind = this.activeContextPrompt.kind;
    if (kind === "riposte") {
      this.executeRiposte();
      return;
    }

    if (kind === "shrine" && typeof this.activeContextTargetId === "number") {
      this.activateShrine(this.activeContextTargetId);
      return;
    }

    if (kind === "echo" && typeof this.activeContextTargetId === "string") {
      this.discoverMemoryEcho(this.activeContextTargetId);
      return;
    }

    if (kind === "oath") {
      this.mode = "oath";
      this.moveInputX = 0;
      this.moveInputY = 0;
      this.emitHud();
    }
  }

  public purchaseUpgrade(stat: "blade" | "astrolabe" | "vessel"): void {
    this.audio.unlock();
    const costs = this.getUpgradeCosts();

    if (stat === "blade") {
      if (this.player.nourShards < costs.bladeCost) return;
      this.player.nourShards -= costs.bladeCost;
      this.player.bladeLevel += 1;
    } else if (stat === "astrolabe") {
      if (this.player.nourShards < costs.astrolabeCost) return;
      this.player.nourShards -= costs.astrolabeCost;
      this.player.astrolabeLevel += 1;
      this.player.maxAstral += 20;
      this.player.astral = this.player.maxAstral;
    } else {
      if (this.player.nourShards < costs.vesselCost) return;
      this.player.nourShards -= costs.vesselCost;
      this.player.vesselLevel += 1;
      this.player.maxHp += 25;
      this.player.hp = this.player.maxHp;
      this.player.maxFlasks += 1;
      this.player.flasks = this.player.maxFlasks;
    }

    this.audio.playSfx("shrine");
    this.particles?.emitBurst(
      { x: this.player.x, y: this.player.y + 1.3, z: this.player.z },
      1.6,
      0xffd670
    );
    this.saveToStorage();
    this.emitHud();
  }

  public chooseOath(oath: OathId): void {
    this.audio.unlock();
    this.player.oath = oath;
    this.player.ultimateUnlocked = true;
    this.player.ultimateCharge = 100;
    this.tariq?.setOathColor(OATHS[oath].accentColor);

    this.audio.playSfx("shrine");
    this.renderer?.triggerFlash(0.95, 0.78, 0.35, 0.35);
    this.particles?.emitBurst(
      { x: this.player.x, y: this.player.y + 1.3, z: this.player.z },
      2.0,
      OATHS[oath].accentColor
    );
    this.showCombatCallout(`${OATHS[oath].name.toUpperCase()} SWORN`);

    // Check if Act III Forge Trial is cleared -> open Boss Gate 3
    this.checkActGateUnlocks();
    this.saveToStorage();
    this.mode = "playing";
    this.emitHud();
  }

  // ============================================================================
  // CAMPAIGN LIFECYCLE & ENCOUNTER SPAWNING
  // ============================================================================

  private setupTitleShowcase(): void {
    if (!this.citadel || !this.tariq) return;
    this.player.x = 0.25;
    this.player.z = 8.5;
    this.player.y = this.citadel.getGroundHeight(0.25, 8.5);
    this.player.yaw = Math.PI + 0.52;
    this.player.anim = "idle";
    this.tariq.group.position.set(this.player.x, this.player.y, this.player.z);
    this.tariq.group.rotation.y = this.player.yaw;
    this.particles?.setVortex(null, 0);
    this.renderer?.setTimeSlow(0);
    this.audio.setTimeScale(1);
  }

  private beginCampaignRun(
    fromSave: boolean,
    keepEclipsePlusGear = false,
    playAwakeningCutscene = false
  ): void {
    this.clearTransientCombatObjects();
    this.clearAllEnemiesAndBoss();

    const prevPlayer = this.player;
    this.player = this.createDefaultPlayerState();

    if (fromSave) {
      const saved = this.readSaveFromStorage();
      if (saved) {
        this.applySaveData(saved);
      }
    } else if (keepEclipsePlusGear) {
      this.player.bladeLevel = prevPlayer.bladeLevel;
      this.player.astrolabeLevel = prevPlayer.astrolabeLevel;
      this.player.vesselLevel = prevPlayer.vesselLevel;
      this.player.maxHp = 120 + (this.player.vesselLevel - 1) * 25;
      this.player.hp = this.player.maxHp;
      this.player.maxFlasks = 3 + (this.player.vesselLevel - 1);
      this.player.flasks = this.player.maxFlasks;
      this.player.maxAstral = 100 + (this.player.astrolabeLevel - 1) * 20;
      this.player.astral = this.player.maxAstral;
      this.player.oath = prevPlayer.oath;
      this.player.nourShards = prevPlayer.nourShards;
      this.player.novaUnlocked = true;
      this.player.spearsUnlocked = true;
      this.player.ultimateUnlocked = true;
      this.lastShrineId = -1;
      this.unlockedAct = 0;
      this.litShrines.clear();
      this.discoveredEchoes.clear();
    } else {
      this.lastShrineId = -1;
      this.unlockedAct = 0;
      this.litShrines.clear();
      this.discoveredEchoes.clear();
    }

    this.visitedActs.clear();
    this.runTimeSeconds = 0;
    this.perfectDeflects = 0;
    this.victoryDelayTimer = 0;

    if (this.player.oath) {
      this.tariq?.setOathColor(OATHS[this.player.oath].accentColor);
    } else {
      this.tariq?.setOathColor(0xf4c452);
    }

    this.syncCitadelState();
    this.resetPlayerToLastShrine();
    this.spawnCampaignEncounters();
    this.spawnBossEntity();

    this.camYaw = Math.PI;
    this.camPitch = 0.24;
    this.camFov = 52;
    this.camFovPunch = 0;

    if (playAwakeningCutscene) {
      this.cutsceneTimer = 0;
      this.mode = "cutscene";
    } else {
      this.mode = "playing";
    }
    this.audio.setMusicState("exploration");

    const startAct = this.citadel?.getActAtZ(this.player.z) ?? 0;
    this.onEnterAct(startAct, true);
    this.saveToStorage();
    this.emitHud();
  }

  private beginBossRushRun(): void {
    this.clearTransientCombatObjects();
    this.clearAllEnemiesAndBoss();

    const saved = this.readSaveFromStorage();
    this.player = this.createDefaultPlayerState();
    if (saved) {
      this.applySaveData(saved);
    }
    this.player.bladeLevel = Math.max(2, this.player.bladeLevel);
    this.player.astrolabeLevel = Math.max(2, this.player.astrolabeLevel);
    this.player.vesselLevel = Math.max(2, this.player.vesselLevel);
    this.player.maxHp = 120 + (this.player.vesselLevel - 1) * 25;
    this.player.hp = this.player.maxHp;
    this.player.maxFlasks = 3 + (this.player.vesselLevel - 1);
    this.player.flasks = this.player.maxFlasks;
    this.player.maxAstral = 100 + (this.player.astrolabeLevel - 1) * 20;
    this.player.astral = this.player.maxAstral;
    this.player.novaUnlocked = true;
    this.player.spearsUnlocked = true;
    this.player.ultimateUnlocked = true;
    this.player.ultimateCharge = 50;
    if (!this.player.oath) {
      this.player.oath = "nhas";
    }
    this.tariq?.setOathColor(OATHS[this.player.oath].accentColor);

    this.unlockedAct = 3;
    this.currentAct = 3;
    this.runTimeSeconds = 0;
    this.perfectDeflects = 0;
    this.victoryDelayTimer = 0;
    this.syncCitadelState();

    this.player.x = 0;
    this.player.z = -190;
    this.player.y = this.citadel?.getGroundHeight(0, -190) ?? 9;
    this.player.yaw = Math.PI;
    this.camYaw = Math.PI;
    this.camPitch = 0.26;

    this.spawnBossEntity();
    this.mode = "playing";
    this.awakenBoss();
    this.emitHud();
  }

  private syncCitadelState(): void {
    if (!this.citadel) return;
    for (const s of this.citadel.shrines) {
      this.citadel.setShrineLit(s.id, this.litShrines.has(s.id));
    }
    for (const e of this.citadel.echoes) {
      if (this.discoveredEchoes.has(e.id)) {
        this.citadel.setEchoDiscovered(e.id);
      }
    }
    this.citadel.setGateOpen(0, this.unlockedAct >= 1);
    this.citadel.setGateOpen(1, this.unlockedAct >= 2);
    this.citadel.setGateOpen(2, this.unlockedAct >= 3);
  }

  private resetPlayerToLastShrine(): void {
    if (!this.citadel) return;
    let spawnX = 0;
    let spawnZ = 8.5;
    if (this.lastShrineId >= 0) {
      const shrine = this.citadel.shrines.find((s) => s.id === this.lastShrineId);
      if (shrine) {
        spawnX = shrine.x;
        spawnZ = shrine.z + 2.8;
      }
    }
    this.player.x = spawnX;
    this.player.z = spawnZ;
    this.player.y = this.citadel.getGroundHeight(spawnX, spawnZ);
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.yaw = Math.PI;
    this.player.hp = this.player.maxHp;
    this.player.flasks = this.player.maxFlasks;
    this.player.astral = Math.max(this.player.astral, this.player.maxAstral * 0.6);
    this.player.anim = "idle";
    this.player.actionTimer = 0;
    this.player.deflectHeld = false;
    this.player.blinkTimer = 0;
    this.player.ultActive = false;
    this.particles?.setVortex(null, 0);
    this.renderer?.setTimeSlow(0);
    this.audio.setTimeScale(1);
    this.riposteTargetId = null;
    this.riposteWindowTimer = 0;
  }

  private spawnCampaignEncounters(): void {
    if (!this.renderer || !this.materials || !this.citadel) return;
    const scaleMult = 1 + this.eclipsePlusTier * 0.35;

    const specs: Array<{ id: string; type: EnemyType; act: ActId; x: number; z: number }> = [
      // Act I — Bab L-Mleh (Causeway)
      { id: "a1_s1", type: "stalker", act: 0, x: -2.4, z: -11 },
      { id: "a1_s2", type: "stalker", act: 0, x: 2.6, z: -14 },
      { id: "a1_s3", type: "stalker", act: 0, x: -3.0, z: -29 },
      { id: "a1_s4", type: "stalker", act: 0, x: 0.2, z: -32 },
      { id: "a1_s5", type: "stalker", act: 0, x: 3.1, z: -30 },

      // Act II — Riad L-Koussouf (Courtyard)
      { id: "a2_g1", type: "sentinel", act: 1, x: 0, z: -76 },
      { id: "a2_s1", type: "stalker", act: 1, x: -6.5, z: -79 },
      { id: "a2_s2", type: "stalker", act: 1, x: 6.5, z: -79 },
      { id: "a2_g2", type: "sentinel", act: 1, x: 0, z: -102 },
      { id: "a2_w1", type: "weaver", act: 1, x: -7.2, z: -104 },
      { id: "a2_w2", type: "weaver", act: 1, x: 7.2, z: -104 },

      // Act III — Burj L-Astrolabe (Forge Trial)
      { id: "a3_g1", type: "sentinel", act: 2, x: 0, z: -146 },
      { id: "a3_w1", type: "weaver", act: 2, x: 7.5, z: -151 },
      { id: "a3_s1", type: "stalker", act: 2, x: -6.5, z: -149 },
      { id: "a3_s2", type: "stalker", act: 2, x: 5.5, z: -142 },
    ];

    for (const s of specs) {
      // Skip already-cleared acts when continuing from a deeper shrine
      if (s.act < this.unlockedAct) continue;
      this.spawnEnemy(s.id, s.type, s.act, s.x, s.z, scaleMult);
    }
  }

  private respawnLivingEncounters(): void {
    // Reset HP & home positions of living enemies and reset Boss if boss wasn't defeated
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.x = e.homeX;
      e.z = e.homeZ;
      e.y = this.citadel?.getGroundHeight(e.x, e.z) ?? e.y;
      e.hp = e.maxHp;
      e.posture = 0;
      e.aggro = false;
      e.state = "idle";
      e.stateTimer = 0;
      e.staggerTimer = 0;
      e.rig.setTelegraph(false, 0, 1);
      e.rig.setParryGlint(0);
    }
    if (this.boss && !this.boss.dead) {
      this.boss.hp = this.boss.maxHp;
      this.boss.posture = 0;
      this.boss.phase = 1;
      this.boss.active = false;
      this.boss.awakened = false;
      this.boss.phase2Triggered = false;
      this.boss.phase3Triggered = false;
      this.boss.x = 0;
      this.boss.z = -225;
      this.boss.y = this.citadel?.getGroundHeight(0, -225) ?? 9;
      this.boss.state = "throne_idle";
      this.boss.rig.setTelegraph(false, 0, 1);
      this.boss.rig.setParryGlint(0);
    }
  }

  private spawnEnemy(
    id: string,
    type: EnemyType,
    act: ActId,
    x: number,
    z: number,
    scaleMult: number
  ): void {
    if (!this.renderer || !this.materials || !this.citadel) return;
    const rig = createEnemyRig(type, this.materials, this.modelBank);
    const y = this.citadel.getGroundHeight(x, z);
    rig.group.position.set(x, y, z);
    this.renderer.scene.add(rig.group);

    const baseStats =
      type === "stalker"
        ? { hp: 72, posture: 65, speed: 5.1, range: 2.35, dmg: 16, radius: 0.75, reward: 22 }
        : type === "sentinel"
          ? { hp: 165, posture: 120, speed: 3.1, range: 3.1, dmg: 26, radius: 1.1, reward: 48 }
          : { hp: 92, posture: 75, speed: 3.6, range: 11.5, dmg: 18, radius: 0.85, reward: 34 };

    this.enemies.push({
      id,
      type,
      act,
      rig,
      x,
      y,
      z,
      homeX: x,
      homeZ: z,
      yaw: 0,
      hp: Math.round(baseStats.hp * scaleMult),
      maxHp: Math.round(baseStats.hp * scaleMult),
      posture: 0,
      maxPosture: baseStats.posture,
      shieldBroken: type !== "sentinel",
      radius: baseStats.radius,
      moveSpeed: baseStats.speed,
      attackRange: baseStats.range,
      damage: Math.round(baseStats.dmg * scaleMult),
      state: "idle",
      stateTimer: 0,
      stateDuration: 0,
      attackCooldown: 0.8 + Math.random() * 0.6,
      attackHitDone: false,
      staggerTimer: 0,
      hitFlash: 0,
      dissolve: 0,
      dead: false,
      removed: false,
      aggro: false,
      shardReward: Math.round(baseStats.reward * (1 + this.eclipsePlusTier * 0.5)),
    });
  }

  private spawnBossEntity(): void {
    if (!this.renderer || !this.materials || !this.citadel) return;
    const scaleMult = 1 + this.eclipsePlusTier * 0.35;
    const rig = createBossRig(this.materials, this.modelBank);
    const bx = 0;
    const bz = -225;
    const by = this.citadel.getGroundHeight(bx, bz);
    rig.group.position.set(bx, by, bz);
    this.renderer.scene.add(rig.group);

    this.boss = {
      rig,
      x: bx,
      y: by,
      z: bz,
      yaw: 0,
      hp: Math.round(740 * scaleMult),
      maxHp: Math.round(740 * scaleMult),
      posture: 0,
      maxPosture: 180,
      phase: 1,
      active: false,
      awakened: false,
      dead: false,
      state: "throne_idle",
      stateTimer: 0,
      stateDuration: 0,
      currentAttack: "cleave",
      attackCooldown: 1.6,
      attackHitDone: false,
      staggerTimer: 0,
      hitFlash: 0,
      dissolve: 0,
      orbSpawnTimer: 4.0,
      telegraphStyle: "cone",
      telegraphRadius: 5.5,
      phase2Triggered: false,
      phase3Triggered: false,
    };
  }

  private awakenBoss(): void {
    if (!this.boss || this.boss.awakened) return;
    this.boss.awakened = true;
    this.boss.active = true;
    this.boss.state = "roar";
    this.boss.stateTimer = 0;
    this.boss.stateDuration = 1.6;
    this.boss.attackCooldown = 1.4;

    this.audio.setMusicState("boss");
    this.audio.playSfx("boss_roar");
    this.playVo("sultan_entrance", true);
    this.showCombatCallout("SULTAN AL-GHAMAM");
    this.shakeStrength = 0.45;
    this.emitHud();
  }

  // ============================================================================
  // MAIN 60HZ FIXED-TIMESTEP LOOP
  // ============================================================================

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = clamp((nowMs - this.lastFrameMs) / 1000, 0, 0.05);
    this.lastFrameMs = nowMs;

    if (this.orientationBlocked || !this.renderer) {
      return;
    }

    if (this.mode === "intro_video") {
      // Video overlay covers the viewport; avoid wasting GPU work while video streams on iPhone 13
      return;
    }

    if (this.mode === "cutscene") {
      this.elapsedTime += rawDt;
      this.cutsceneTimer += rawDt;
      this.updateCutsceneCamera(rawDt);
      this.updateWorldVisuals(rawDt, 0.55);
      this.renderer.renderFrame(rawDt);
      if (this.cutsceneTimer >= this.cutsceneDuration) {
        this.skipCutscene();
      }
      return;
    }

    if (this.mode === "title") {
      this.elapsedTime += rawDt;
      this.updateTitleCamera(rawDt);
      this.updateWorldVisuals(rawDt, 0.35);
      this.renderer.renderFrame(rawDt);
      this.hudEmitTimer += rawDt;
      if (this.hudEmitTimer >= 0.35) {
        this.hudEmitTimer = 0;
        this.emitHud();
      }
      return;
    }

    if (this.mode !== "playing") {
      // Render still/breathing scene behind modals
      this.elapsedTime += rawDt * 0.25;
      this.updateWorldVisuals(rawDt * 0.25, 0.2);
      this.renderer.renderFrame(rawDt);
      return;
    }

    // Active Gameplay: fixed 60Hz timestep with hit-stop & Eclipse Time-Slow!
    this.accumulator += rawDt;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 4) {
      this.fixedStep(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
    }

    const stormIntensity = this.boss?.active
      ? this.boss.phase === 3
        ? 2.2
        : this.boss.phase === 2
          ? 1.65
          : 1.0
      : this.currentAct === 2
        ? 0.9
        : 0.45;

    const scaledRenderDt = this.hitStopTimer > 0 ? 0.0005 : rawDt * this.timeScale;
    this.updateWorldVisuals(scaledRenderDt, stormIntensity);
    this.renderer.renderFrame(rawDt);

    this.hudEmitTimer += rawDt;
    if (this.hudEmitTimer >= 0.06) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  };

  private fixedStep(rawDt: number): void {
    // Hit-stop freezes world motion momentarily for tactile Sekiro steel weight
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      this.shakeStrength = Math.max(0, this.shakeStrength - rawDt * 1.4);
      return;
    }

    // Eclipse Time-Slow from Perfect Dodge
    if (this.timeSlowTimer > 0) {
      this.timeSlowTimer = Math.max(0, this.timeSlowTimer - rawDt);
      this.timeScale = 0.28;
      this.renderer?.setTimeSlow(1.0);
      this.audio.setTimeScale(0.35);
      if (this.timeSlowTimer <= 0) {
        this.timeScale = 1.0;
        this.renderer?.setTimeSlow(0.0);
        this.audio.setTimeScale(1.0);
      }
    } else {
      this.timeScale = 1.0;
    }

    const dt = rawDt * this.timeScale;
    this.elapsedTime += dt;
    this.runTimeSeconds += rawDt;
    this.shakeStrength = Math.max(0, this.shakeStrength - rawDt * 2.2);

    if (this.actBannerTimer > 0) {
      this.actBannerTimer = Math.max(0, this.actBannerTimer - rawDt);
      if (this.actBannerTimer <= 0) this.actBanner = null;
    }
    if (this.combatCalloutTimer > 0) {
      this.combatCalloutTimer = Math.max(0, this.combatCalloutTimer - rawDt);
      if (this.combatCalloutTimer <= 0) this.combatCallout = null;
    }

    if (this.victoryDelayTimer > 0) {
      this.victoryDelayTimer -= rawDt;
      if (this.victoryDelayTimer <= 0) {
        this.mode = "victory";
        this.emitHud();
        return;
      }
    }

    this.updatePlayer(dt, rawDt);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateSpears(dt);
    this.updateEnemyProjectiles(dt);
    this.updateShards(dt);
    this.updateVfxRings(dt);
    this.updateProgressionAndPrompts();
    this.updateGameplayCamera(rawDt);
  }

  // ============================================================================
  // PLAYER COMBAT & MOVEMENT
  // ============================================================================

  private updatePlayer(dt: number, rawDt: number): void {
    const p = this.player;
    const oath = this.getOathBonuses();

    // Cooldowns tick on real time or near-real time so controls stay snappy during slow-mo
    p.blinkCooldown = Math.max(0, p.blinkCooldown - rawDt);
    p.novaCooldown = Math.max(0, p.novaCooldown - rawDt);
    p.spearsCooldown = Math.max(0, p.spearsCooldown - rawDt);
    p.deflectWindowTimer = Math.max(0, p.deflectWindowTimer - rawDt);
    p.invulnTimer = Math.max(0, p.invulnTimer - rawDt);
    p.hitFlash = Math.max(0, p.hitFlash - rawDt * 4.5);
    p.attackBufferTimer = Math.max(0, p.attackBufferTimer - rawDt);
    p.comboResetTimer = Math.max(0, p.comboResetTimer - rawDt);
    if (p.comboResetTimer <= 0) p.comboStep = 0;

    if (this.riposteWindowTimer > 0) {
      this.riposteWindowTimer = Math.max(0, this.riposteWindowTimer - rawDt);
      if (this.riposteWindowTimer <= 0) this.riposteTargetId = null;
    }

    // Gentle passive Astral regen
    p.astral = Math.min(p.maxAstral, p.astral + 3.2 * oath.astralGainMult * dt);

    // Ultimate detonation timer
    if (p.ultActive) {
      p.ultDetonateTimer -= rawDt;
      if (p.ultDetonateTimer <= 0) {
        this.detonateUltimate();
      }
    }

    // Rih Blink motion with 3 staggered BDO shadow-flame afterimages
    if (p.blinkTimer > 0) {
      p.blinkTimer = Math.max(0, p.blinkTimer - dt);
      const blinkSpeed = 19.5 * oath.moveSpeedMult;
      p.vx = p.blinkDirX * blinkSpeed;
      p.vz = p.blinkDirZ * blinkSpeed;
      this.movePlayerAndConstrain(p.vx * dt, p.vz * dt);
      if (p.blinkAfterimageCount === 1 && p.blinkTimer < 0.17) {
        p.blinkAfterimageCount = 2;
        this.vfx?.spawnBlinkAfterimage(
          { x: p.x, y: p.y + 0.05, z: p.z },
          p.yaw,
          this.getOathAccentHex()
        );
      } else if (p.blinkAfterimageCount === 2 && p.blinkTimer < 0.08) {
        p.blinkAfterimageCount = 3;
        this.vfx?.spawnBlinkAfterimage(
          { x: p.x, y: p.y + 0.05, z: p.z },
          p.yaw,
          this.getOathAccentHex()
        );
      }
      if (p.blinkTimer <= 0) {
        p.blinkPerfectEligible = false;
      }
      return;
    }

    // Active combat action (combo slash / riposte / nova / spears / ultimate / hurt)
    if (p.actionTimer > 0) {
      p.actionTimer = Math.max(0, p.actionTimer - dt);
      const progress = 1 - p.actionTimer / Math.max(0.01, p.actionDuration);

      if (p.anim === "slash1" || p.anim === "slash2" || p.anim === "slash3") {
        const comboIdx = p.anim === "slash1" ? 0 : p.anim === "slash2" ? 1 : 2;
        this.tariq?.showSlashArc(comboIdx, progress, 1 + (p.bladeLevel - 1) * 0.08);

        // Directional step-in during early swing
        if (progress < 0.42) {
          const stepSpeed = comboIdx === 2 ? 7.8 : 5.4;
          this.movePlayerAndConstrain(
            Math.sin(p.yaw) * stepSpeed * dt,
            Math.cos(p.yaw) * stepSpeed * dt
          );
        }

        // Hit frame at 38% of swing
        if (!p.actionHitDone && progress >= 0.36) {
          p.actionHitDone = true;
          this.performMeleeHitCheck(comboIdx);
        }
      } else if (p.anim === "riposte") {
        this.tariq?.showSlashArc(2, progress, 1.4);
      }

      // Consume buffered combo input smoothly!
      if (p.actionTimer <= 0.04 && p.attackBufferTimer > 0) {
        p.attackBufferTimer = 0;
        this.executeComboSlash();
        return;
      }
      return;
    }

    // Free movement (walk / sprint / guard-walk)
    const move = this.getWorldMoveVector();
    const baseSpeed = p.deflectHeld ? 3.2 : this.sprintInput ? 8.8 : 6.1;
    const targetSpeed = baseSpeed * oath.moveSpeedMult;

    if (move.len > 0.05) {
      const targetVx = move.x * targetSpeed;
      const targetVz = move.z * targetSpeed;
      p.vx = damp(p.vx, targetVx, 14, dt);
      p.vz = damp(p.vz, targetVz, 14, dt);
      this.movePlayerAndConstrain(p.vx * dt, p.vz * dt);

      const moveYaw = Math.atan2(move.x, move.z);
      p.yaw = lerpAngle(p.yaw, moveYaw, 1 - Math.exp(-dt * 15));
      p.anim = p.deflectHeld ? "deflect" : this.sprintInput ? "sprint" : "walk";

      p.stepTimer -= dt;
      if (p.stepTimer <= 0) {
        p.stepTimer = this.sprintInput ? 0.27 : 0.38;
        this.audio.playSfx("step");
      }
    } else {
      p.vx = damp(p.vx, 0, 16, dt);
      p.vz = damp(p.vz, 0, 16, dt);
      p.anim = p.deflectHeld ? "deflect" : "idle";
    }
  }

  private getWorldMoveVector(): { x: number; z: number; len: number } {
    if (Math.abs(this.moveInputX) < 0.01 && Math.abs(this.moveInputY) < 0.01) {
      return { x: 0, z: 0, len: 0 };
    }
    // Camera forward projected onto XZ plane
    const fwdX = Math.sin(this.camYaw);
    const fwdZ = Math.cos(this.camYaw);
    // Camera right vector (fwd × up) -> (-fwdZ, fwdX)
    const rightX = -fwdZ;
    const rightZ = fwdX;

    // moveInputY < 0 means forward (up on joystick / W key)
    const wx = rightX * this.moveInputX + fwdX * -this.moveInputY;
    const wz = rightZ * this.moveInputX + fwdZ * -this.moveInputY;
    const len = Math.hypot(wx, wz);
    return len > 0.001 ? { x: wx / len, z: wz / len, len: Math.min(1, len) } : { x: 0, z: 0, len: 0 };
  }

  private movePlayerAndConstrain(dx: number, dz: number): void {
    if (!this.citadel) return;
    const p = this.player;
    const constrained = this.citadel.constrainPosition(
      p.x + dx,
      p.z + dz,
      0.65,
      this.unlockedAct
    );
    p.x = constrained.x;
    p.z = constrained.z;
    // During active Boss fight, keep Tariq inside the Throne Dome arena
    if (this.boss?.active && !this.boss.dead && p.z > -182) {
      p.z = -182;
    }
    p.y = this.citadel.getGroundHeight(p.x, p.z);
  }

  private executeComboSlash(): void {
    const p = this.player;
    const step = p.comboStep;
    const anims: TariqAnimState[] = ["slash1", "slash2", "slash3"];
    const durations = [0.30, 0.32, 0.42];
    const sfx: Array<"slash1" | "slash2" | "slash3"> = ["slash1", "slash2", "slash3"];

    p.anim = anims[step];
    p.actionDuration = durations[step];
    p.actionTimer = durations[step];
    p.actionHitDone = false;
    p.deflectHeld = false;
    p.comboStep = ((step + 1) % 3) as 0 | 1 | 2;
    p.comboResetTimer = 0.95;

    this.softLockTowardNearestThreat(0.85);
    this.audio.playSfx(sfx[step]);
    this.vfx?.spawnSlashWave(
      { x: p.x, y: p.y + 1.15, z: p.z },
      p.yaw,
      step,
      this.getOathAccentHex()
    );
  }

  private performMeleeHitCheck(comboIdx: number): void {
    const p = this.player;
    const oath = this.getOathBonuses();
    const bladeMult = 1 + (p.bladeLevel - 1) * 0.18;
    const baseDmg = comboIdx === 0 ? 22 : comboIdx === 1 ? 26 : 40;
    const dmg = Math.round(baseDmg * bladeMult * oath.attackMult);
    const postureDmg = (comboIdx === 2 ? 32 : 14) * oath.postureDamageMult;
    const reach = comboIdx === 2 ? 4.0 : 3.45;
    const fwdX = Math.sin(p.yaw);
    const fwdZ = Math.cos(p.yaw);

    let landed = false;

    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach + e.radius) continue;
      const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dot < 0.15 && dist > 1.6) continue;

      this.damageEnemy(e, dmg, postureDmg, comboIdx === 2);
      // BDO directional hit impact burst + crisp knockback
      this.vfx?.spawnImpactBurst(
        { x: e.x, y: e.y + 1.15, z: e.z },
        this.getOathAccentHex(),
        comboIdx === 2 ? 1.45 : 0.98,
        false
      );
      if (this.citadel && !e.dead) {
        const kb = comboIdx === 2 ? 1.35 : 0.55;
        const kbPos = this.citadel.constrainPosition(
          e.x + fwdX * kb,
          e.z + fwdZ * kb,
          e.radius,
          Math.max(this.unlockedAct, e.act)
        );
        e.x = kbPos.x;
        e.z = kbPos.z;
        e.y = this.citadel.getGroundHeight(e.x, e.z);
      }
      landed = true;
    }

    if (this.boss && this.boss.active && !this.boss.dead) {
      const dx = this.boss.x - p.x;
      const dz = this.boss.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= reach + 2.0) {
        const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
        if (dot >= 0.05 || dist <= 2.4) {
          this.damageBoss(dmg, postureDmg);
          this.vfx?.spawnImpactBurst(
            { x: this.boss.x, y: this.boss.y + 1.8, z: this.boss.z },
            this.getOathAccentHex(),
            comboIdx === 2 ? 1.55 : 1.05,
            false
          );
          landed = true;
        }
      }
    }

    if (landed) {
      this.hitStopTimer = comboIdx === 2 ? 0.05 : 0.032;
      this.shakeStrength = Math.max(this.shakeStrength, comboIdx === 2 ? 0.24 : 0.12);
      p.astral = Math.min(p.maxAstral, p.astral + (comboIdx === 2 ? 11 : 6) * oath.astralGainMult);
      this.addUltimateCharge((comboIdx === 2 ? 9 : 5) * oath.ultimateChargeMult);
      this.audio.playSfx("hit");
    }
  }

  private executeRiposte(): void {
    const p = this.player;
    const oath = this.getOathBonuses();
    const bladeMult = 1 + (p.bladeLevel - 1) * 0.18;
    const riposteDmg = Math.round(32 * 2.6 * bladeMult * oath.attackMult * oath.abilityDamageMult);

    let targetPos: { x: number; y: number; z: number } | null = null;

    if (this.riposteTargetId === "boss" && this.boss && !this.boss.dead) {
      const dx = this.boss.x - p.x;
      const dz = this.boss.z - p.z;
      p.yaw = Math.atan2(dx, dz);
      this.damageBoss(riposteDmg * 1.15, 35);
      this.boss.staggerTimer = Math.min(this.boss.staggerTimer, 0.25);
      targetPos = { x: this.boss.x, y: this.boss.y + 1.8, z: this.boss.z };
    } else if (this.riposteTargetId) {
      const enemy = this.enemies.find((e) => e.id === this.riposteTargetId && !e.dead);
      if (enemy) {
        const dx = enemy.x - p.x;
        const dz = enemy.z - p.z;
        p.yaw = Math.atan2(dx, dz);
        this.damageEnemy(enemy, riposteDmg, 60, true);
        targetPos = { x: enemy.x, y: enemy.y + 1.2, z: enemy.z };
      }
    }

    this.riposteTargetId = null;
    this.riposteWindowTimer = 0;

    if (targetPos) {
      p.anim = "riposte";
      p.actionDuration = 0.48;
      p.actionTimer = 0.48;
      p.actionHitDone = true;
      p.invulnTimer = Math.max(p.invulnTimer, 0.55);
      this.hitStopTimer = 0.08;
      this.shakeStrength = 0.42;
      this.renderer?.triggerFlash(1.0, 0.78, 0.28, 0.5);
      this.particles?.emitBurst(targetPos, 2.4, 0xffd363);
      this.vfx?.spawnImpactBurst(targetPos, 0xffe07a, 1.85, true);
      this.vfx?.spawnSlashWave({ x: p.x, y: p.y + 1.2, z: p.z }, p.yaw, 2, 0xffd86b);
      this.camFovPunch = -9.0;
      this.audio.playSfx("riposte");
      this.addUltimateCharge(18 * oath.ultimateChargeMult);
      this.showCombatCallout("EXECUTION RIPOSTE");
      this.emitHud();
    }
  }

  private detonateUltimate(): void {
    const p = this.player;
    p.ultActive = false;
    this.particles?.setVortex(null, 0);

    const origin = { x: p.x, y: p.y + 1.2, z: p.z };
    this.particles?.emitBurst(origin, 3.2, 0xf8c95a);
    this.vfx?.spawnImpactBurst(origin, 0xffe07d, 2.2, true);
    this.vfx?.spawnBossSlamRing({ x: p.x, y: p.y + 0.15, z: p.z }, 15.5, 0xffd268);
    this.spawnRingVfx(p.x, p.y + 0.2, p.z, 1.2, 16, 0.6, 0xffd56a);
    this.renderer?.triggerFlash(1.0, 0.85, 0.42, 0.62);
    this.hitStopTimer = 0.075;
    this.shakeStrength = 0.55;

    const ultDmg = this.getAbilityDamage(155);
    const radius = 15.5;

    for (const e of this.enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.x - p.x, e.z - p.z) <= radius) {
        if (e.type === "sentinel") {
          e.shieldBroken = true;
          e.rig.setShieldBroken(true);
        }
        this.damageEnemy(e, ultDmg, 110, true);
      }
    }

    if (this.boss && this.boss.active && !this.boss.dead) {
      if (Math.hypot(this.boss.x - p.x, this.boss.z - p.z) <= radius + 2.5) {
        this.damageBoss(ultDmg * 1.15, 85);
      }
    }
  }

  private handleIncomingAttack(
    damage: number,
    attackerId: string | "boss",
    attackerPos: { x: number; y: number; z: number },
    unblockable = false
  ): void {
    const p = this.player;
    if (this.mode !== "playing" || p.hp <= 0) return;

    // Perfect Dodge -> Eclipse Time-Slow!
    if (p.blinkTimer > 0 && p.blinkPerfectEligible) {
      p.blinkPerfectEligible = false;
      this.timeSlowTimer = 0.35;
      const oath = this.getOathBonuses();
      p.astral = Math.min(p.maxAstral, p.astral + 25 * oath.astralGainMult);
      this.addUltimateCharge(14 * oath.ultimateChargeMult);
      this.renderer?.triggerFlash(0.45, 0.85, 1.0, 0.32);
      this.particles?.emitBurst({ x: p.x, y: p.y + 1.0, z: p.z }, 1.6, 0x5ae8ff);
      this.playThrottledBark("tariq_blink");
      this.showCombatCallout("ECLIPSE SLOW");
      this.emitHud();
      return;
    }

    if (p.invulnTimer > 0) return;

    // Perfect Deflect (0.28s + Oath bonus window!)
    if (!unblockable && p.deflectWindowTimer > 0) {
      p.deflectWindowTimer = 0;
      this.perfectDeflects += 1;
      this.hitStopTimer = 0.07;
      this.shakeStrength = 0.34;
      this.camFovPunch = -8.5;

      const oath = this.getOathBonuses();
      const postureBurst = 35 * oath.postureDamageMult;
      p.astral = Math.min(p.maxAstral, p.astral + 20 * oath.astralGainMult);
      this.addUltimateCharge(16 * oath.ultimateChargeMult);

      const sparkPoint = {
        x: (p.x + attackerPos.x) * 0.5,
        y: p.y + 1.25,
        z: (p.z + attackerPos.z) * 0.5,
      };
      this.renderer?.triggerFlash(1.0, 0.85, 0.38, 0.46);
      this.particles?.emitBurst(sparkPoint, 2.1, 0xffdc70);
      this.vfx?.spawnImpactBurst(sparkPoint, 0xffe588, 1.65, true);
      this.audio.playSfx("deflect");
      this.playThrottledBark("tariq_deflect");
      this.showCombatCallout("PERFECT DEFLECT");

      if (attackerId === "boss" && this.boss) {
        this.boss.posture = Math.min(this.boss.maxPosture, this.boss.posture + postureBurst);
        this.boss.hitFlash = 1;
        if (this.boss.posture >= this.boss.maxPosture) {
          this.staggerBoss();
        } else {
          this.riposteTargetId = "boss";
          this.riposteWindowTimer = 1.4;
        }
      } else {
        const enemy = this.enemies.find((e) => e.id === attackerId && !e.dead);
        if (enemy) {
          enemy.posture = Math.min(enemy.maxPosture, enemy.posture + postureBurst);
          enemy.hitFlash = 1;
          enemy.staggerTimer = Math.max(enemy.staggerTimer, 1.45);
          enemy.state = "stagger";
          enemy.rig.setTelegraph(false, 0, 1);
          enemy.rig.setParryGlint(0);
          this.riposteTargetId = enemy.id;
          this.riposteWindowTimer = 1.4;
        }
      }
      this.emitHud();
      return;
    }

    // Holding Guard -> 70% damage reduction
    if (!unblockable && p.deflectHeld) {
      const reduced = Math.max(2, Math.round(damage * 0.3));
      p.hp = Math.max(0, p.hp - reduced);
      p.hitFlash = 0.4;
      this.shakeStrength = 0.16;
      this.audio.playSfx("guard");
      this.particles?.emitBurst({ x: p.x, y: p.y + 1.2, z: p.z }, 0.9, 0xe8ba58);
      if (p.hp <= 0) this.onPlayerDefeated();
      this.emitHud();
      return;
    }

    // Direct Hit
    p.hp = Math.max(0, p.hp - damage);
    p.hitFlash = 1.0;
    p.invulnTimer = 0.36;
    p.anim = "hurt";
    p.actionDuration = 0.24;
    p.actionTimer = 0.24;
    p.actionHitDone = true;
    this.shakeStrength = 0.34;
    this.renderer?.triggerFlash(0.95, 0.14, 0.16, 0.42);
    this.audio.playSfx("hit");

    if (p.hp <= 0) {
      this.onPlayerDefeated();
    }
    this.emitHud();
  }

  private onPlayerDefeated(): void {
    this.player.anim = "death";
    this.player.deflectHeld = false;
    this.moveInputX = 0;
    this.moveInputY = 0;
    this.particles?.setVortex(null, 0);
    this.mode = "defeat";
    this.emitHud();
  }

  // ============================================================================
  // ENEMIES AI & COMBAT
  // ============================================================================

  private updateEnemies(dt: number): void {
    if (!this.citadel) return;
    const p = this.player;
    let activeThreatCount = 0;

    for (const e of this.enemies) {
      if (e.removed) continue;

      if (e.dead) {
        e.dissolve = Math.min(1, e.dissolve + dt * 0.9);
        e.rig.setTelegraph(false, 0, 1);
        e.rig.setParryGlint(0);
        e.rig.update(dt, this.elapsedTime, {
          anim: "death",
          animProgress: e.dissolve,
          dissolve: e.dissolve,
        });
        if (e.dissolve >= 1) {
          e.removed = true;
          this.renderer?.scene.remove(e.rig.group);
          e.rig.dispose();
        }
        continue;
      }

      e.hitFlash = Math.max(0, e.hitFlash - dt * 5.0);
      e.rig.setHitFlash(e.hitFlash);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const dist = Math.hypot(dx, dz);

      if (!e.aggro && dist < 17 && e.act <= this.unlockedAct) {
        e.aggro = true;
      }
      if (e.aggro && dist < 24) {
        activeThreatCount += 1;
      }

      if (e.staggerTimer > 0) {
        e.staggerTimer -= dt;
        e.state = "stagger";
        e.rig.setTelegraph(false, 0, 1);
        e.rig.setParryGlint(0);
        if (e.staggerTimer <= 0) {
          e.posture = 0;
          e.state = "idle";
        }
      } else if (e.state === "windup") {
        e.stateTimer += dt;
        const prog = clamp(e.stateTimer / Math.max(0.05, e.stateDuration), 0, 1);
        e.yaw = lerpAngle(e.yaw, Math.atan2(dx, dz), dt * 6);
        e.rig.setTelegraph(true, prog, e.type === "sentinel" ? 3.5 : 2.6);
        // Crisp parry glint right before strike!
        e.rig.setParryGlint(prog > 0.58 ? (prog - 0.58) / 0.42 : 0);

        if (e.stateTimer >= e.stateDuration) {
          e.state = e.type === "weaver" ? "cast" : "attack";
          e.stateTimer = 0;
          e.stateDuration = 0.36;
          e.attackHitDone = false;
          e.rig.setTelegraph(false, 0, 1);
          e.rig.setParryGlint(0);
        }
      } else if (e.state === "attack" || e.state === "cast") {
        e.stateTimer += dt;
        const prog = clamp(e.stateTimer / Math.max(0.05, e.stateDuration), 0, 1);

        if (!e.attackHitDone && prog >= 0.32) {
          e.attackHitDone = true;
          if (e.type === "weaver") {
            this.spawnEnemyOrb(e.x, e.y + 1.5, e.z, p.x, p.y + 1.1, p.z, e.damage);
          } else if (dist <= e.attackRange + 0.9) {
            this.handleIncomingAttack(e.damage, e.id, { x: e.x, y: e.y, z: e.z });
          }
        }

        if (e.stateTimer >= e.stateDuration) {
          e.state = "idle";
          e.attackCooldown = e.type === "stalker" ? 1.15 : e.type === "sentinel" ? 1.65 : 2.1;
        }
      } else if (e.aggro) {
        const targetYaw = Math.atan2(dx, dz);
        e.yaw = lerpAngle(e.yaw, targetYaw, dt * 8);

        if (dist <= e.attackRange && e.attackCooldown <= 0) {
          e.state = "windup";
          e.stateTimer = 0;
          e.stateDuration = e.type === "stalker" ? 0.58 : e.type === "sentinel" ? 0.78 : 0.72;
        } else if (dist > e.attackRange * 0.85) {
          e.state = "walk";
          const stepX = (dx / Math.max(0.01, dist)) * e.moveSpeed * dt;
          const stepZ = (dz / Math.max(0.01, dist)) * e.moveSpeed * dt;
          const pos = this.citadel.constrainPosition(
            e.x + stepX,
            e.z + stepZ,
            e.radius,
            Math.max(this.unlockedAct, e.act)
          );
          e.x = pos.x;
          e.z = pos.z;
          e.y = this.citadel.getGroundHeight(e.x, e.z);
        } else {
          e.state = "idle";
        }
      }

      // Soft separation between enemies
      for (const other of this.enemies) {
        if (other === e || other.dead) continue;
        const sx = e.x - other.x;
        const sz = e.z - other.z;
        const sd = Math.hypot(sx, sz);
        const minSep = e.radius + other.radius + 0.35;
        if (sd > 0.001 && sd < minSep) {
          const push = (minSep - sd) * 2.5 * dt;
          e.x += (sx / sd) * push;
          e.z += (sz / sd) * push;
        }
      }

      e.rig.group.position.set(e.x, e.y, e.z);
      e.rig.group.rotation.y = e.yaw;
      e.rig.update(dt, this.elapsedTime, {
        anim: e.state,
        animProgress: e.stateDuration > 0 ? clamp(e.stateTimer / e.stateDuration, 0, 1) : 0,
        hitFlash: e.hitFlash,
      });
    }

    // Dynamic music state transitions when not in Boss Fight
    if (!this.boss?.active && this.victoryDelayTimer <= 0) {
      this.audio.setMusicState(activeThreatCount > 0 ? "combat" : "exploration");
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    rawDamage: number,
    postureDamage: number,
    heavyHit: boolean
  ): void {
    if (e.dead) return;
    let finalDmg = rawDamage;
    if (e.type === "sentinel" && !e.shieldBroken && !heavyHit) {
      finalDmg = Math.round(rawDamage * 0.45);
    }

    e.hp = Math.max(0, e.hp - finalDmg);
    e.posture = Math.min(e.maxPosture, e.posture + postureDamage);
    e.hitFlash = 1.0;
    e.aggro = true;

    this.particles?.emitBurst({ x: e.x, y: e.y + 1.2, z: e.z }, heavyHit ? 1.4 : 0.9, 0xf8c85a);

    if (e.hp <= 0) {
      e.dead = true;
      e.state = "death";
      e.rig.setTelegraph(false, 0, 1);
      e.rig.setParryGlint(0);
      this.spawnShardDrop(e.x, e.y + 0.9, e.z, e.shardReward);
      if (this.riposteTargetId === e.id) {
        this.riposteTargetId = null;
        this.riposteWindowTimer = 0;
      }
      this.checkActGateUnlocks();
      return;
    }

    if (e.posture >= e.maxPosture && e.staggerTimer <= 0) {
      e.staggerTimer = 2.0;
      e.state = "stagger";
      e.rig.setTelegraph(false, 0, 1);
      e.rig.setParryGlint(0);
      this.riposteTargetId = e.id;
      this.riposteWindowTimer = 1.6;
      this.showCombatCallout("POSTURE BROKEN");
    }
  }

  // ============================================================================
  // SULTAN AL-GHAMAM — 3-PHASE BOSS FIGHT
  // ============================================================================

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (!b || !this.citadel) return;
    const p = this.player;

    if (b.dead) {
      b.dissolve = Math.min(1, b.dissolve + dt * 0.55);
      b.rig.setTelegraph(false, 0, 1);
      b.rig.setParryGlint(0);
      b.rig.update(dt, this.elapsedTime, {
        anim: "death",
        animProgress: b.dissolve,
        phase: b.phase,
        dissolve: b.dissolve,
      });
      return;
    }

    if (!b.active) {
      b.rig.group.position.set(b.x, b.y, b.z);
      b.rig.group.rotation.y = Math.atan2(p.x - b.x, p.z - b.z);
      b.rig.update(dt, this.elapsedTime, { anim: "throne_idle", phase: 1 });
      return;
    }

    b.hitFlash = Math.max(0, b.hitFlash - dt * 4.5);
    b.rig.setHitFlash(b.hitFlash);
    b.attackCooldown = Math.max(0, b.attackCooldown - dt);

    const dx = p.x - b.x;
    const dz = p.z - b.z;
    const dist = Math.hypot(dx, dz);
    const dirToPlayer = Math.atan2(dx, dz);

    // Phase 2+ orbiting astral blades periodically fire homing eclipse orbs!
    if (b.phase >= 2 && b.state !== "stagger" && b.state !== "roar") {
      b.orbSpawnTimer -= dt;
      if (b.orbSpawnTimer <= 0) {
        b.orbSpawnTimer = b.phase === 3 ? 3.4 : 4.8;
        const side = Math.random() > 0.5 ? 1 : -1;
        this.spawnEnemyOrb(
          b.x + Math.cos(b.yaw) * 2.2 * side,
          b.y + 2.4,
          b.z - Math.sin(b.yaw) * 2.2 * side,
          p.x,
          p.y + 1.1,
          p.z,
          Math.round(18 * (1 + this.eclipsePlusTier * 0.35))
        );
      }
    }

    if (b.staggerTimer > 0) {
      b.staggerTimer -= dt;
      b.state = "stagger";
      b.rig.setTelegraph(false, 0, 1);
      b.rig.setParryGlint(0);
      if (b.staggerTimer <= 0) {
        b.posture = 0;
        b.state = "idle";
      }
    } else if (b.state === "roar") {
      b.stateTimer += dt;
      b.yaw = lerpAngle(b.yaw, dirToPlayer, dt * 6);
      if (b.stateTimer >= b.stateDuration) {
        b.state = "idle";
      }
    } else if (b.state === "windup") {
      b.stateTimer += dt;
      const prog = clamp(b.stateTimer / Math.max(0.05, b.stateDuration), 0, 1);
      b.yaw = lerpAngle(b.yaw, dirToPlayer, dt * 5);
      b.rig.setTelegraph(true, prog, b.telegraphRadius, b.telegraphStyle);
      const parryable = b.currentAttack !== "decree";
      b.rig.setParryGlint(parryable && prog > 0.6 ? (prog - 0.6) / 0.4 : 0);

      if (b.stateTimer >= b.stateDuration) {
        b.state = b.currentAttack;
        b.stateTimer = 0;
        b.stateDuration = b.currentAttack === "decree" ? 0.65 : 0.48;
        b.attackHitDone = false;
        b.rig.setTelegraph(false, 0, 1);
        b.rig.setParryGlint(0);
      }
    } else if (
      b.state === "cleave" ||
      b.state === "slam" ||
      b.state === "thrust" ||
      b.state === "decree"
    ) {
      b.stateTimer += dt;
      const prog = clamp(b.stateTimer / Math.max(0.05, b.stateDuration), 0, 1);

      if (b.state === "cleave") {
        b.rig.showSlashArc(prog, 0.25);
      } else if (b.state === "thrust" && prog < 0.45) {
        const lunge = 14.5 * dt;
        const pos = this.citadel.constrainPosition(
          b.x + Math.sin(b.yaw) * lunge,
          b.z + Math.cos(b.yaw) * lunge,
          1.4,
          3
        );
        b.x = pos.x;
        b.z = pos.z;
        b.y = this.citadel.getGroundHeight(b.x, b.z);
      }

      if (!b.attackHitDone && prog >= 0.34) {
        b.attackHitDone = true;
        const tierMult = 1 + this.eclipsePlusTier * 0.35;
        if (b.state === "decree") {
          this.spawnRingVfx(b.x, b.y + 0.2, b.z, 1.4, 11.5, 0.55, 0xc36cff);
          this.vfx?.spawnBossSlamRing({ x: b.x, y: b.y + 0.15, z: b.z }, 11.5, 0xc36cff);
          this.vfx?.spawnImpactBurst({ x: b.x, y: b.y + 1.6, z: b.z }, 0xc36cff, 1.8, false);
          this.particles?.emitBurst({ x: b.x, y: b.y + 1.8, z: b.z }, 2.4, 0xb86bff);
          this.shakeStrength = 0.42;
          if (dist <= b.telegraphRadius) {
            this.handleIncomingAttack(Math.round(34 * tierMult), "boss", { x: b.x, y: b.y, z: b.z }, true);
          }
        } else if (b.state === "slam") {
          this.spawnRingVfx(b.x, b.y + 0.2, b.z, 0.8, 7.2, 0.44, 0xf6a944);
          this.vfx?.spawnBossSlamRing({ x: b.x, y: b.y + 0.15, z: b.z }, 7.5, 0xff9b38);
          this.particles?.emitBurst({ x: b.x, y: b.y + 0.5, z: b.z }, 1.9, 0xf6b348);
          this.shakeStrength = 0.34;
          if (dist <= b.telegraphRadius) {
            this.handleIncomingAttack(Math.round(30 * tierMult), "boss", { x: b.x, y: b.y, z: b.z });
          }
        } else {
          // Cleave or Thrust
          if (b.state === "cleave") {
            this.vfx?.spawnSlashWave({ x: b.x, y: b.y + 1.8, z: b.z }, b.yaw, 2, 0xff6230);
          }
          if (dist <= b.telegraphRadius) {
            this.handleIncomingAttack(Math.round(26 * tierMult), "boss", { x: b.x, y: b.y, z: b.z });
          }
        }
      }

      if (b.stateTimer >= b.stateDuration) {
        b.state = "idle";
        b.attackCooldown = b.phase === 3 ? 0.85 : b.phase === 2 ? 1.15 : 1.45;
      }
    } else {
      b.yaw = lerpAngle(b.yaw, dirToPlayer, dt * 6);
      const desiredRange = b.phase >= 2 ? 6.5 : 5.0;

      if (b.attackCooldown <= 0 && dist <= 13) {
        this.chooseNextBossAttack(dist);
      } else if (dist > desiredRange) {
        b.state = "glide";
        const speed = b.phase === 3 ? 6.8 : b.phase === 2 ? 5.6 : 4.6;
        const pos = this.citadel.constrainPosition(
          b.x + (dx / Math.max(0.01, dist)) * speed * dt,
          b.z + (dz / Math.max(0.01, dist)) * speed * dt,
          1.4,
          3
        );
        b.x = pos.x;
        b.z = pos.z;
        b.y = this.citadel.getGroundHeight(b.x, b.z);
      } else {
        b.state = "idle";
      }
    }

    b.rig.group.position.set(b.x, b.y, b.z);
    b.rig.group.rotation.y = b.yaw;
    b.rig.update(dt, this.elapsedTime, {
      anim: b.state,
      animProgress: b.stateDuration > 0 ? clamp(b.stateTimer / b.stateDuration, 0, 1) : 0,
      phase: b.phase,
      hitFlash: b.hitFlash,
    });
  }

  private chooseNextBossAttack(dist: number): void {
    const b = this.boss;
    if (!b) return;
    const roll = Math.random();

    if (b.phase >= 2 && roll < 0.28) {
      b.currentAttack = "decree";
      b.telegraphStyle = "nova";
      b.telegraphRadius = 10.5;
      b.stateDuration = b.phase === 3 ? 0.92 : 1.08;
    } else if (dist > 6.2 || roll < 0.52) {
      b.currentAttack = "thrust";
      b.telegraphStyle = "cross";
      b.telegraphRadius = 6.2;
      b.stateDuration = b.phase === 3 ? 0.66 : 0.78;
    } else if (roll < 0.78) {
      b.currentAttack = "cleave";
      b.telegraphStyle = "cone";
      b.telegraphRadius = 6.0;
      b.stateDuration = b.phase === 3 ? 0.62 : 0.74;
    } else {
      b.currentAttack = "slam";
      b.telegraphStyle = "ring";
      b.telegraphRadius = 7.0;
      b.stateDuration = b.phase === 3 ? 0.74 : 0.88;
    }

    b.state = "windup";
    b.stateTimer = 0;
  }

  private damageBoss(damage: number, postureDamage: number): void {
    const b = this.boss;
    if (!b || b.dead || !b.active) return;

    b.hp = Math.max(0, b.hp - damage);
    b.posture = Math.min(b.maxPosture, b.posture + postureDamage);
    b.hitFlash = 1.0;

    this.particles?.emitBurst({ x: b.x, y: b.y + 1.8, z: b.z }, 1.2, 0xffd268);

    const hpRatio = b.hp / b.maxHp;
    if (!b.phase2Triggered && hpRatio <= 0.65 && b.hp > 0) {
      b.phase2Triggered = true;
      b.phase = 2;
      b.state = "roar";
      b.stateTimer = 0;
      b.stateDuration = 1.5;
      b.rig.setTelegraph(false, 0, 1);
      b.rig.setParryGlint(0);
      this.audio.setMusicState("boss_p2");
      this.audio.playSfx("boss_roar");
      this.playVo("sultan_phase2", true);
      this.renderer?.triggerFlash(0.7, 0.35, 1.0, 0.45);
      this.vfx?.spawnBossSlamRing({ x: b.x, y: b.y + 0.2, z: b.z }, 14.0, 0xb86bff);
      this.showCombatCallout("PHASE II · ECLIPSE DECREE");
      this.shakeStrength = 0.48;
    } else if (!b.phase3Triggered && hpRatio <= 0.3 && b.hp > 0) {
      b.phase3Triggered = true;
      b.phase = 3;
      b.state = "roar";
      b.stateTimer = 0;
      b.stateDuration = 1.4;
      b.rig.setTelegraph(false, 0, 1);
      b.rig.setParryGlint(0);
      this.audio.playSfx("boss_roar");
      this.playVo("sultan_phase3", true);
      this.renderer?.triggerFlash(1.0, 0.45, 0.25, 0.5);
      this.vfx?.spawnBossSlamRing({ x: b.x, y: b.y + 0.2, z: b.z }, 15.5, 0xff4526);
      this.showCombatCallout("PHASE III · SHATTERED CROWN");
      this.shakeStrength = 0.55;
    }

    if (b.hp <= 0) {
      this.onBossDefeated();
      return;
    }

    if (b.posture >= b.maxPosture && b.staggerTimer <= 0) {
      this.staggerBoss();
    }
  }

  private staggerBoss(): void {
    const b = this.boss;
    if (!b) return;
    b.staggerTimer = 2.6;
    b.state = "stagger";
    b.rig.setTelegraph(false, 0, 1);
    b.rig.setParryGlint(0);
    this.riposteTargetId = "boss";
    this.riposteWindowTimer = 2.2;
    this.showCombatCallout("CROWN STAGGERED · RIPOSTE!");
    this.emitHud();
  }

  private onBossDefeated(): void {
    const b = this.boss;
    if (!b) return;
    b.dead = true;
    b.active = false;
    b.state = "death";
    b.rig.setTelegraph(false, 0, 1);
    b.rig.setParryGlint(0);

    this.timeSlowTimer = 1.1;
    this.shakeStrength = 0.65;
    this.renderer?.triggerFlash(1.0, 0.9, 0.55, 0.72);
    this.particles?.emitBurst({ x: b.x, y: b.y + 2.0, z: b.z }, 3.4, 0xffdf7a);
    this.spawnRingVfx(b.x, b.y + 0.3, b.z, 1.5, 22, 1.0, 0xffd978);

    this.bossRushUnlocked = true;
    this.player.nourShards += 250;
    this.saveToStorage();

    this.audio.setMusicState("victory");
    this.playVo("sultan_defeat", true);
    this.showCombatCallout("SULTAN AL-GHAMAM FELLED");

    // Queue Lalla Qamar victory epilogue VO right before Victory overlay
    window.setTimeout(() => {
      if (!this.disposed && (this.mode === "playing" || this.mode === "victory")) {
        this.playVo("lalla_victory_epilogue", true);
      }
    }, 3600);

    this.victoryDelayTimer = 3.2;
    this.emitHud();
  }

  // ============================================================================
  // PROJECTILES, SHARDS & RING VFX
  // ============================================================================

  private updateSpears(dt: number): void {
    for (let i = this.spears.length - 1; i >= 0; i--) {
      const s = this.spears[i];
      s.life -= dt;

      const target = this.resolveTargetPosition(s.targetId);
      if (target) {
        const dx = target.x - s.x;
        const dy = target.y - s.y;
        const dz = target.z - s.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > 0.01) {
          const speed = 26;
          s.vx = lerp(s.vx, (dx / dist) * speed, clamp(dt * 9, 0, 1));
          s.vy = lerp(s.vy, (dy / dist) * speed, clamp(dt * 9, 0, 1));
          s.vz = lerp(s.vz, (dz / dist) * speed, clamp(dt * 9, 0, 1));
        }
      }

      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.mesh.position.set(s.x, s.y, s.z);
      s.mesh.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);

      let hit = false;
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - s.x, e.z - s.z) < e.radius + 0.85) {
          this.damageEnemy(e, s.damage, 12, false);
          this.particles?.emitBurst({ x: s.x, y: s.y, z: s.z }, 1.1, 0xc97eff);
          this.vfx?.spawnImpactBurst({ x: s.x, y: s.y, z: s.z }, 0xc97eff, 0.95, false);
          hit = true;
          break;
        }
      }

      if (!hit && this.boss && this.boss.active && !this.boss.dead) {
        if (Math.hypot(this.boss.x - s.x, this.boss.z - s.z) < 2.2) {
          this.damageBoss(s.damage, 10);
          this.particles?.emitBurst({ x: s.x, y: s.y, z: s.z }, 1.2, 0xc97eff);
          this.vfx?.spawnImpactBurst({ x: s.x, y: s.y, z: s.z }, 0xc97eff, 1.1, false);
          hit = true;
        }
      }

      if (hit || s.life <= 0) {
        this.renderer?.scene.remove(s.mesh);
        this.spears.splice(i, 1);
      }
    }
  }

  private spawnEnemyOrb(
    x: number,
    y: number,
    z: number,
    tx: number,
    ty: number,
    tz: number,
    damage: number
  ): void {
    if (!this.renderer || !this.orbGeo || !this.orbMat) return;
    const mesh = new Mesh(this.orbGeo, this.orbMat);
    mesh.position.set(x, y, z);
    this.renderer.scene.add(mesh);

    const dx = tx - x;
    const dy = ty - y;
    const dz = tz - z;
    const len = Math.max(0.01, Math.hypot(dx, dy, dz));
    const speed = 12.5;

    this.projectiles.push({
      mesh,
      x,
      y,
      z,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed,
      vz: (dz / len) * speed,
      life: 3.5,
      damage,
      reflected: false,
      radius: 0.45,
    });
  }

  private updateEnemyProjectiles(dt: number): void {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);

      let remove = pr.life <= 0;

      if (!pr.reflected) {
        const dPlayer = Math.hypot(pr.x - p.x, pr.z - p.z);
        if (dPlayer < 1.15) {
          // Deflecting an eclipse orb shoots it right back!
          if (p.deflectWindowTimer > 0) {
            pr.reflected = true;
            pr.vx = -pr.vx * 1.65;
            pr.vy = -pr.vy * 1.2;
            pr.vz = -pr.vz * 1.65;
            pr.life = 2.0;
            this.perfectDeflects += 1;
            this.audio.playSfx("deflect");
            this.renderer?.triggerFlash(1.0, 0.85, 0.38, 0.32);
            this.showCombatCallout("ORB DEFLECTED!");
          } else {
            this.handleIncomingAttack(pr.damage, "boss", { x: pr.x, y: pr.y, z: pr.z });
            remove = true;
          }
        }
      } else {
        for (const e of this.enemies) {
          if (e.dead) continue;
          if (Math.hypot(e.x - pr.x, e.z - pr.z) < e.radius + 0.9) {
            this.damageEnemy(e, pr.damage * 2.4, 45, true);
            remove = true;
            break;
          }
        }
        if (!remove && this.boss && this.boss.active && !this.boss.dead) {
          if (Math.hypot(this.boss.x - pr.x, this.boss.z - pr.z) < 2.2) {
            this.damageBoss(pr.damage * 2.4, 32);
            remove = true;
          }
        }
      }

      if (remove) {
        this.renderer?.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private spawnShardDrop(x: number, y: number, z: number, value: number): void {
    if (!this.renderer || !this.shardGeo || !this.shardMat) return;
    const count = 3;
    const per = Math.max(5, Math.round(value / count));
    for (let i = 0; i < count; i++) {
      const mesh = new Mesh(this.shardGeo, this.shardMat);
      const angle = (i / count) * Math.PI * 2 + Math.random();
      mesh.position.set(x, y, z);
      this.renderer.scene.add(mesh);
      this.shards.push({
        mesh,
        x,
        y,
        z,
        vx: Math.cos(angle) * 2.8,
        vy: 3.4 + Math.random() * 1.4,
        vz: Math.sin(angle) * 2.8,
        value: per,
        age: 0,
      });
    }
  }

  private updateShards(dt: number): void {
    const p = this.player;
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const sh = this.shards[i];
      sh.age += dt;
      sh.mesh.rotation.y += dt * 4.5;
      sh.mesh.rotation.x += dt * 2.2;

      if (sh.age < 0.35) {
        sh.vy -= 11 * dt;
        sh.x += sh.vx * dt;
        sh.y = Math.max((this.citadel?.getGroundHeight(sh.x, sh.z) ?? 0) + 0.35, sh.y + sh.vy * dt);
        sh.z += sh.vz * dt;
      } else {
        // Magnetic pull into Tariq!
        const dx = p.x - sh.x;
        const dy = p.y + 1.0 - sh.y;
        const dz = p.z - sh.z;
        const dist = Math.hypot(dx, dy, dz);
        const speed = 15 + sh.age * 10;
        if (dist < 0.9) {
          p.nourShards += sh.value;
          this.audio.playSfx("shard");
          this.renderer?.scene.remove(sh.mesh);
          this.shards.splice(i, 1);
          continue;
        }
        sh.x += (dx / dist) * speed * dt;
        sh.y += (dy / dist) * speed * dt;
        sh.z += (dz / dist) * speed * dt;
      }
      sh.mesh.position.set(sh.x, sh.y, sh.z);
    }
  }

  private spawnRingVfx(
    x: number,
    y: number,
    z: number,
    startScale: number,
    endScale: number,
    duration: number,
    colorHex: number
  ): void {
    if (!this.renderer || !this.ringGeo) return;
    const mat = new MeshBasicNodeMaterial({
      color: new Color(colorHex),
      transparent: true,
      opacity: 0.85,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthWrite: false,
    });
    const mesh = new Mesh(this.ringGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(startScale);
    this.renderer.scene.add(mesh);
    this.vfxRings.push({ mesh, mat, age: 0, duration, startScale, endScale });
  }

  private updateVfxRings(dt: number): void {
    for (let i = this.vfxRings.length - 1; i >= 0; i--) {
      const r = this.vfxRings[i];
      r.age += dt;
      const t = clamp(r.age / r.duration, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(lerp(r.startScale, r.endScale, ease));
      r.mat.opacity = (1 - t) * 0.85;
      if (t >= 1) {
        this.renderer?.scene.remove(r.mesh);
        r.mat.dispose();
        this.vfxRings.splice(i, 1);
      }
    }
  }

  // ============================================================================
  // PROGRESSION, SHRINES, ECHOES, GATES & CONTEXT PROMPTS
  // ============================================================================

  private checkActGateUnlocks(): void {
    // Act I -> II (Gate 0): clear all Act I enemies
    if (this.unlockedAct < 1) {
      const act1Alive = this.enemies.some((e) => e.act === 0 && !e.dead);
      if (!act1Alive) {
        this.unlockedAct = 1;
        this.citadel?.setGateOpen(0, true);
        this.audio.playSfx("shrine");
        this.showCombatCallout("SEAL GATE I UNLOCKED");
        this.saveToStorage();
      }
    }
    // Act II -> III (Gate 1): clear all Act II enemies
    if (this.unlockedAct < 2) {
      const act2Alive = this.enemies.some((e) => e.act === 1 && !e.dead);
      if (!act2Alive) {
        this.unlockedAct = 2;
        this.citadel?.setGateOpen(1, true);
        this.audio.playSfx("shrine");
        this.showCombatCallout("SEAL GATE II UNLOCKED");
        this.saveToStorage();
      }
    }
    // Act III -> IV (Boss Gate 2): clear Act III Forge Trial + swear an Oath (or auto-unlock if Oath sworn)
    if (this.unlockedAct < 3) {
      const act3Alive = this.enemies.some((e) => e.act === 2 && !e.dead);
      if (!act3Alive && this.player.oath !== null) {
        this.unlockedAct = 3;
        this.citadel?.setGateOpen(2, true);
        this.audio.playSfx("shrine");
        this.showCombatCallout("THRONE GATE OPENED");
        this.saveToStorage();
      }
    }
  }

  private updateProgressionAndPrompts(): void {
    if (!this.citadel) return;
    const p = this.player;

    // Detect Act transitions
    const actAtPos = this.citadel.getActAtZ(p.z);
    if (actAtPos !== this.currentAct) {
      this.onEnterAct(actAtPos, false);
    }

    // Trigger Boss entrance in Act IV arena
    if (this.boss && !this.boss.awakened && !this.boss.dead && p.z < -184) {
      this.awakenBoss();
    }

    // Context prompt priority: 1) Riposte -> 2) Memory Echo -> 3) Oath Altar -> 4) Fanous Shrine
    this.activeContextPrompt = null;
    this.activeContextTargetId = null;

    if (this.riposteTargetId && this.riposteWindowTimer > 0) {
      const tPos = this.resolveTargetPosition(this.riposteTargetId);
      if (tPos && Math.hypot(tPos.x - p.x, tPos.z - p.z) < 5.5) {
        this.activeContextPrompt = { kind: "riposte", label: "RIPOSTE · 2.6×" };
        this.activeContextTargetId = this.riposteTargetId;
        return;
      }
    }

    for (const echo of this.citadel.echoes) {
      if (this.discoveredEchoes.has(echo.id)) continue;
      if (Math.hypot(echo.x - p.x, echo.z - p.z) < 3.4) {
        this.activeContextPrompt = { kind: "echo", label: "MEMORY ECHO" };
        this.activeContextTargetId = echo.id;
        return;
      }
    }

    const altar = this.citadel.oathAltar;
    if (Math.hypot(altar.x - p.x, altar.z - p.z) < 4.0) {
      this.activeContextPrompt = {
        kind: "oath",
        label: p.oath ? "CHANGE OATH" : "SWEAR ASTROLABE OATH",
      };
      this.activeContextTargetId = "oath";
      return;
    }

    for (const shrine of this.citadel.shrines) {
      if (Math.hypot(shrine.x - p.x, shrine.z - p.z) < 3.6) {
        this.activeContextPrompt = {
          kind: "shrine",
          label: shrine.lit ? "FANOUS UPGRADES" : "LIGHT FANOUS SHRINE",
        };
        this.activeContextTargetId = shrine.id;
        return;
      }
    }
  }

  private onEnterAct(act: ActId, forceBanner: boolean): void {
    this.currentAct = act;
    const info = ACT_DATA[act];
    if (!this.visitedActs.has(act) || forceBanner) {
      this.visitedActs.add(act);
      this.actBanner = {
        actIndex: act,
        titleEn: info.name,
        titleAr: info.arabicName,
        subtitle: info.subtitle,
      };
      this.actBannerTimer = 4.2;

      if (act === 1 && !this.player.spearsUnlocked) {
        this.player.spearsUnlocked = true;
        this.showCombatCallout("UNLOCKED: ECLIPSE SPEARS");
      }

      this.playVo(info.voId, false);
      this.emitHud();
    }
  }

  private activateShrine(shrineId: number): void {
    this.litShrines.add(shrineId);
    this.lastShrineId = shrineId;
    this.citadel?.setShrineLit(shrineId, true);

    this.player.hp = this.player.maxHp;
    this.player.flasks = this.player.maxFlasks;
    this.player.astral = this.player.maxAstral;
    this.player.novaUnlocked = true;
    if (shrineId >= 1) {
      this.player.spearsUnlocked = true;
    }

    this.audio.playSfx("shrine");
    this.playVo("tariq_shrine", false);
    this.renderer?.triggerFlash(1.0, 0.82, 0.36, 0.3);
    this.particles?.emitBurst(
      { x: this.player.x, y: this.player.y + 1.2, z: this.player.z },
      1.8,
      0xffd76c
    );

    this.saveToStorage();
    this.mode = "shrine";
    this.moveInputX = 0;
    this.moveInputY = 0;
    this.emitHud();
  }

  private discoverMemoryEcho(echoId: string): void {
    const info = MEMORY_ECHOES.find((m) => m.id === echoId);
    if (!info) return;
    this.discoveredEchoes.add(echoId);
    this.citadel?.setEchoDiscovered(echoId);
    this.player.nourShards += info.shardReward;
    this.audio.playSfx("echo");
    this.playVo(info.voId, true);
    this.showCombatCallout(`${info.title.toUpperCase()} · +${info.shardReward} NOUR`);
    this.particles?.emitBurst(
      { x: this.player.x, y: this.player.y + 1.4, z: this.player.z },
      1.6,
      0x99d6ff
    );
    this.saveToStorage();
    this.emitHud();
  }

  // ============================================================================
  // DYNAMIC HYBRID 3D CAMERA & WORLD VISUAL SYNC
  // ============================================================================

  private updateTitleCamera(dt: number): void {
    if (!this.renderer) return;
    // Frame sculpted Concept C Tariq heroically on the right-center while the Title lockup sits left
    // and the moonlit Moroccan horseshoe arches + Black Sun tower behind!
    const orbit = Math.sin(this.elapsedTime * 0.24) * 0.32;
    const camX = -1.6 + Math.sin(orbit) * 2.2;
    const camY = 1.95 + Math.sin(this.elapsedTime * 0.32) * 0.14;
    const camZ = 12.6 + Math.cos(orbit) * 0.85;
    this.camPos.set(camX, camY, camZ);
    this.camTarget.set(-0.95, 1.65, -8.5);
    this.renderer.camera.position.copy(this.camPos);
    this.renderer.camera.lookAt(this.camTarget);
    void dt;
  }

  private updateCutsceneCamera(dt: number): void {
    if (!this.renderer) return;
    const p = this.player;
    const t = clamp(this.cutsceneTimer / this.cutsceneDuration, 0, 1);
    // Smooth S-curve sweep: begins high facing the Black Sun through the giant Bab L-Mleh arches,
    // swoops down through the causeway, and settles cleanly behind Concept C Tariq's right shoulder!
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    const startX = -3.8;
    const startY = 11.2;
    const startZ = -10.5;
    const endX = p.x + 1.05;
    const endY = p.y + 3.45;
    const endZ = p.z + 7.0;

    const midArcX = Math.sin(ease * Math.PI) * 3.2;
    this.camPos.set(
      lerp(startX, endX, ease) + midArcX,
      lerp(startY, endY, ease),
      lerp(startZ, endZ, ease)
    );

    const lookStartY = 14.5;
    const lookStartZ = -75.0;
    const lookEndX = p.x + 0.45;
    const lookEndY = p.y + 1.65;
    const lookEndZ = p.z - 3.8;

    this.camTarget.set(
      lerp(0, lookEndX, ease),
      lerp(lookStartY, lookEndY, ease),
      lerp(lookStartZ, lookEndZ, ease)
    );

    // Subtle heroic blade flourish midway through the awakening sweep
    if (t > 0.62 && t < 0.72 && this.player.anim !== "slash1") {
      this.vfx?.spawnSlashWave({ x: p.x, y: p.y + 1.15, z: p.z }, p.yaw, 0, this.getOathAccentHex());
      this.player.anim = "slash1";
    } else if (t >= 0.78) {
      this.player.anim = "idle";
    }

    this.renderer.camera.position.copy(this.camPos);
    this.renderer.camera.lookAt(this.camTarget);
    void dt;
  }

  private updateGameplayCamera(dt: number): void {
    if (!this.renderer) return;
    const p = this.player;

    // Count nearby active threats to smoothly transition between close cinematic (7.2m)
    // and wide arena pullback (10.5m) when surrounded by 3+ enemies or during big boss attacks!
    let nearbyCount = 0;
    for (const e of this.enemies) {
      if (!e.dead && e.aggro && Math.hypot(e.x - p.x, e.z - p.z) < 13) {
        nearbyCount += 1;
      }
    }
    const bossBigAttack =
      this.boss?.active &&
      (this.boss.state === "decree" ||
        this.boss.state === "slam" ||
        this.boss.state === "roar" ||
        this.boss.phase >= 2);
    const wideMode = nearbyCount >= 3 || Boolean(bossBigAttack);

    const targetDist = wideMode ? 10.5 : 7.2;
    const targetHeight = wideMode ? 4.1 : 2.65;
    const targetShoulder = wideMode ? 0.55 : 1.05;

    this.camDist = damp(this.camDist, targetDist, 3.8, dt);
    this.camHeight = damp(this.camHeight, targetHeight, 3.8, dt);
    this.camShoulder = damp(this.camShoulder, targetShoulder, 4.2, dt);

    // Subtle soft-lock assist during active boss fight so Sultan stays in frame
    if (this.boss?.active && !this.boss.dead) {
      const toBossYaw = Math.atan2(this.boss.x - p.x, this.boss.z - p.z);
      this.camYaw = lerpAngle(this.camYaw, toBossYaw, dt * 1.15);
    }

    const fwdX = Math.sin(this.camYaw);
    const fwdZ = Math.cos(this.camYaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    // Right-shoulder offset puts Tariq + Astrolabe Halo cleanly on the left-third of widescreen!
    const horizDist = Math.cos(this.camPitch) * this.camDist;
    const pitchLift = Math.sin(this.camPitch) * this.camDist * 0.45;

    this.desiredCamPos.set(
      p.x - fwdX * horizDist + rightX * this.camShoulder,
      p.y + this.camHeight + pitchLift,
      p.z - fwdZ * horizDist + rightZ * this.camShoulder
    );

    this.desiredCamTarget.set(
      p.x + fwdX * 3.8 + rightX * (this.camShoulder * 0.45),
      p.y + 1.65,
      p.z + fwdZ * 3.8 + rightZ * (this.camShoulder * 0.45)
    );

    this.camPos.lerp(this.desiredCamPos, 1 - Math.exp(-dt * 9.5));
    this.camTarget.lerp(this.desiredCamTarget, 1 - Math.exp(-dt * 12));

    // Smooth dynamic FOV punch (Perfect Deflect zoom-in, Blink/Ultimate surge)
    this.camFovPunch = damp(this.camFovPunch, 0, 7.5, dt);
    const targetFov = clamp((wideMode ? 55 : 52) + this.camFovPunch, 42, 64);
    const nextFov = damp(this.camFov, targetFov, 11, dt);
    if (Math.abs(nextFov - this.camFov) > 0.04) {
      this.camFov = nextFov;
      this.renderer.camera.fov = this.camFov;
      this.renderer.camera.updateProjectionMatrix();
    }

    // Apply micro screen-shake
    const sx = (Math.random() - 0.5) * this.shakeStrength;
    const sy = (Math.random() - 0.5) * this.shakeStrength;
    this.renderer.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.renderer.camera.lookAt(this.camTarget);
  }

  private updateWorldVisuals(dt: number, stormIntensity: number): void {
    const p = this.player;
    const speedMag = Math.hypot(p.vx, p.vz);
    const bossPhase = this.boss?.active ? this.boss.phase : 0;
    const astralRatio = clamp(p.astral / Math.max(1, p.maxAstral), 0, 1);

    this.materials?.update(this.elapsedTime, dt, {
      bossPhase,
      oathColor: this.getOathAccentHex(),
      astralCharge: astralRatio,
      playerVel: speedMag,
    });

    this.citadel?.update(dt, this.elapsedTime, { x: p.x, y: p.y, z: p.z }, bossPhase);

    if (this.tariq) {
      this.tariq.group.position.set(p.x, p.y, p.z);
      this.tariq.group.rotation.y = p.yaw;
      const animProgress =
        p.actionDuration > 0 ? clamp(1 - p.actionTimer / p.actionDuration, 0, 1) : 0;
      this.tariq.update(dt, this.elapsedTime, {
        anim: p.anim,
        animProgress,
        moveSpeed: speedMag,
        astralCharge: astralRatio,
        bladeLevel: p.bladeLevel,
        astralLevel: p.astrolabeLevel,
        oathColor: this.getOathAccentHex(),
        guarding: p.deflectHeld,
        hitFlash: p.hitFlash,
      });
    }

    this.particles?.update(dt, this.elapsedTime, { x: p.x, y: p.y, z: p.z }, stormIntensity);
    this.vfx?.update(dt, this.elapsedTime);
  }

  // ============================================================================
  // HELPERS, PERSISTENCE & HUD SNAPSHOT EMISSION
  // ============================================================================

  private softLockTowardNearestThreat(strength: number): void {
    const p = this.player;
    let bestDist = 11;
    let targetYaw: number | null = null;

    if (this.boss && this.boss.active && !this.boss.dead) {
      const d = Math.hypot(this.boss.x - p.x, this.boss.z - p.z);
      if (d < 16) {
        bestDist = d;
        targetYaw = Math.atan2(this.boss.x - p.x, this.boss.z - p.z);
      }
    }

    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < bestDist) {
        bestDist = d;
        targetYaw = Math.atan2(e.x - p.x, e.z - p.z);
      }
    }

    if (targetYaw !== null) {
      p.yaw = lerpAngle(p.yaw, targetYaw, strength);
    }
  }

  private getTargetIdsByDistance(maxCount: number): Array<string | "boss"> {
    const list: Array<{ id: string | "boss"; dist: number }> = [];
    const p = this.player;

    if (this.boss && this.boss.active && !this.boss.dead) {
      list.push({ id: "boss", dist: Math.hypot(this.boss.x - p.x, this.boss.z - p.z) });
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < 26) {
        list.push({ id: e.id, dist: d });
      }
    }
    list.sort((a, b) => a.dist - b.dist);
    return list.slice(0, maxCount).map((item) => item.id);
  }

  private resolveTargetPosition(
    id: string | "boss" | null
  ): { x: number; y: number; z: number } | null {
    if (!id) return null;
    if (id === "boss") {
      return this.boss && !this.boss.dead
        ? { x: this.boss.x, y: this.boss.y + 1.8, z: this.boss.z }
        : null;
    }
    const e = this.enemies.find((en) => en.id === id && !en.dead);
    return e ? { x: e.x, y: e.y + 1.15, z: e.z } : null;
  }

  private getOathBonuses() {
    if (this.player.oath) {
      return OATHS[this.player.oath].bonuses;
    }
    return {
      attackMult: 1,
      moveSpeedMult: 1,
      blinkCooldownMult: 1,
      deflectWindowBonus: 0,
      postureDamageMult: 1,
      astralGainMult: 1,
      abilityDamageMult: 1,
      ultimateChargeMult: 1,
    };
  }

  private getOathAccentHex(): number {
    return this.player.oath ? OATHS[this.player.oath].accentColor : 0xf4c452;
  }

  private getAbilityDamage(base: number): number {
    const astroMult = 1 + (this.player.astrolabeLevel - 1) * 0.2;
    return Math.round(base * astroMult * this.getOathBonuses().abilityDamageMult);
  }

  private addUltimateCharge(amount: number): void {
    if (!this.player.ultimateUnlocked) return;
    this.player.ultimateCharge = Math.min(100, this.player.ultimateCharge + amount);
  }

  private getUpgradeCosts() {
    return {
      bladeLevel: this.player.bladeLevel,
      bladeCost: 45 + (this.player.bladeLevel - 1) * 35,
      astrolabeLevel: this.player.astrolabeLevel,
      astrolabeCost: 45 + (this.player.astrolabeLevel - 1) * 35,
      vesselLevel: this.player.vesselLevel,
      vesselCost: 50 + (this.player.vesselLevel - 1) * 40,
    };
  }

  private playVo(id: VoLineId, interrupt: boolean): void {
    this.audio.playVo(
      id,
      (line: VoLine | null) => {
        if (this.disposed) return;
        this.subtitle = line
          ? {
              speakerName: line.speakerName,
              english: line.english,
              darija: line.darija,
            }
          : null;
        this.emitHud();
      },
      interrupt
    );
  }

  private playThrottledBark(id: VoLineId): void {
    if (this.elapsedTime - this.lastBarkTime < 3.4) return;
    this.lastBarkTime = this.elapsedTime;
    this.playVo(id, false);
  }

  private showCombatCallout(text: string): void {
    this.combatCallout = text;
    this.combatCalloutTimer = 1.45;
  }

  private loadPreferencesAndSaveMeta(): void {
    const saved = this.readSaveFromStorage();
    if (!saved) {
      this.hasSave = false;
      return;
    }
    this.hasSave = true;
    this.bossRushUnlocked = Boolean(saved.bossRushUnlocked);
    this.eclipsePlusTier = saved.eclipsePlusTier ?? 0;
    this.quality = saved.quality ?? "flagship";
    this.showArabicSubtitles = Boolean(saved.showArabicSubtitles);
    if (saved.muted) {
      this.audio.setMuted(true);
    }
  }

  private applySaveData(saved: SaveDataV1): void {
    this.lastShrineId = saved.lastShrineId ?? -1;
    this.unlockedAct = saved.unlockedAct ?? 0;
    this.litShrines = new Set(saved.litShrines ?? []);
    this.discoveredEchoes = new Set(saved.discoveredEchoes ?? []);
    this.bossRushUnlocked = Boolean(saved.bossRushUnlocked);
    this.eclipsePlusTier = saved.eclipsePlusTier ?? 0;

    this.player.nourShards = saved.nourShards ?? 0;
    this.player.bladeLevel = Math.max(1, saved.bladeLevel ?? 1);
    this.player.astrolabeLevel = Math.max(1, saved.astrolabeLevel ?? 1);
    this.player.vesselLevel = Math.max(1, saved.vesselLevel ?? 1);
    this.player.maxHp = 120 + (this.player.vesselLevel - 1) * 25;
    this.player.hp = this.player.maxHp;
    this.player.maxFlasks = 3 + (this.player.vesselLevel - 1);
    this.player.flasks = this.player.maxFlasks;
    this.player.maxAstral = 100 + (this.player.astrolabeLevel - 1) * 20;
    this.player.astral = this.player.maxAstral;
    this.player.oath = saved.oath ?? null;
    this.player.novaUnlocked = saved.novaUnlocked ?? true;
    this.player.spearsUnlocked = Boolean(saved.spearsUnlocked);
    this.player.ultimateUnlocked = Boolean(saved.ultimateUnlocked);
  }

  private readSaveFromStorage(): SaveDataV1 | null {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<SaveDataV1>;
      if (parsed.version !== 1) return null;
      return parsed as SaveDataV1;
    } catch {
      return null;
    }
  }

  private saveToStorage(): void {
    const payload: SaveDataV1 = {
      version: 1,
      lastShrineId: this.lastShrineId,
      unlockedAct: this.unlockedAct,
      litShrines: Array.from(this.litShrines),
      discoveredEchoes: Array.from(this.discoveredEchoes),
      nourShards: this.player.nourShards,
      bladeLevel: this.player.bladeLevel,
      astrolabeLevel: this.player.astrolabeLevel,
      vesselLevel: this.player.vesselLevel,
      oath: this.player.oath,
      novaUnlocked: this.player.novaUnlocked,
      spearsUnlocked: this.player.spearsUnlocked,
      ultimateUnlocked: this.player.ultimateUnlocked,
      bossRushUnlocked: this.bossRushUnlocked,
      eclipsePlusTier: this.eclipsePlusTier,
      quality: this.quality,
      showArabicSubtitles: this.showArabicSubtitles,
      muted: this.audio.isMuted(),
    };
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
      this.hasSave = true;
    } catch {
      // ignore private browsing quota errors
    }
  }

  private emitHud(): void {
    if (this.disposed) return;
    const perf = this.renderer?.getStats() ?? {
      fps: 60,
      frameMs: 16.6,
      dpr: 1.5,
      drawCalls: 0,
      triangles: 0,
      backend: "webgpu" as const,
      particleMode: "compute" as const,
    };

    const actInfo = ACT_DATA[this.currentAct];
    const objective = this.boss?.active
      ? "Shatter Sultan Al-Ghamam's Eclipse Crown"
      : actInfo.objective;

    this.onHudUpdate({
      mode: this.mode,
      loadingProgress: this.loadingProgress,
      loadingLabel: this.loadingLabel,
      introVideoUrl: KOUSSOUF_ASSETS.video.introCinematic,
      introSubtitles: INTRO_CINEMATIC_SUBTITLES,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      astral: this.player.astral,
      maxAstral: this.player.maxAstral,
      ultimateCharge: this.player.ultimateCharge,
      nourShards: this.player.nourShards,
      flasks: this.player.flasks,
      maxFlasks: this.player.maxFlasks,
      oath: this.player.oath,
      actIndex: this.currentAct,
      objective,
      novaUnlocked: this.player.novaUnlocked,
      novaCooldown: this.player.novaCooldown,
      spearsUnlocked: this.player.spearsUnlocked,
      spearsCooldown: this.player.spearsCooldown,
      ultimateUnlocked: this.player.ultimateUnlocked,
      blinkCooldown: this.player.blinkCooldown,
      deflecting: this.player.deflectHeld,
      hasSave: this.hasSave,
      bossRushUnlocked: this.bossRushUnlocked,
      eclipsePlusTier: this.eclipsePlusTier,
      isBossRush: this.isBossRush,
      echoesFound: this.discoveredEchoes.size,
      totalEchoes: MEMORY_ECHOES.length,
      perfectDeflects: this.perfectDeflects,
      runTimeSeconds: this.runTimeSeconds,
      boss: {
        active: Boolean(this.boss?.active && !this.boss.dead),
        name: "Sultan Al-Ghamam",
        titleAr: "سلطان الغمام",
        hp: this.boss?.hp ?? 0,
        maxHp: this.boss?.maxHp ?? 100,
        posture: this.boss?.posture ?? 0,
        maxPosture: this.boss?.maxPosture ?? 100,
        phase: this.boss?.phase ?? 1,
        staggered: Boolean(this.boss && this.boss.staggerTimer > 0),
      },
      actBanner: this.actBanner,
      combatCallout: this.combatCallout,
      subtitle: this.subtitle,
      contextPrompt: this.activeContextPrompt,
      upgrades: this.getUpgradeCosts(),
      oathOptions: buildOathOptions(),
      perf,
      quality: this.quality,
      muted: this.audio.isMuted(),
      showArabicSubtitles: this.showArabicSubtitles,
      showPerfPill: this.showPerfPill,
      errorMessage: null,
    });
  }

  private clearTransientCombatObjects(): void {
    const scene = this.renderer?.scene;
    for (const s of this.spears) scene?.remove(s.mesh);
    this.spears = [];
    for (const pr of this.projectiles) scene?.remove(pr.mesh);
    this.projectiles = [];
    for (const sh of this.shards) scene?.remove(sh.mesh);
    this.shards = [];
    for (const r of this.vfxRings) {
      scene?.remove(r.mesh);
      r.mat.dispose();
    }
    this.vfxRings = [];
  }

  private clearAllEnemiesAndBoss(): void {
    const scene = this.renderer?.scene;
    for (const e of this.enemies) {
      if (!e.removed) {
        scene?.remove(e.rig.group);
        e.rig.dispose();
      }
    }
    this.enemies = [];

    if (this.boss) {
      scene?.remove(this.boss.rig.group);
      this.boss.rig.dispose();
      this.boss = null;
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);

    this.clearTransientCombatObjects();
    this.clearAllEnemiesAndBoss();

    this.spearGeo?.dispose();
    this.spearMat?.dispose();
    this.orbGeo?.dispose();
    this.orbMat?.dispose();
    this.shardGeo?.dispose();
    this.shardMat?.dispose();
    this.ringGeo?.dispose();

    if (this.tariq) {
      this.renderer?.scene.remove(this.tariq.group);
      this.tariq.dispose();
      this.tariq = null;
    }
    this.citadel?.dispose();
    this.citadel = null;
    this.vfx?.dispose();
    this.vfx = null;
    this.particles?.dispose();
    this.particles = null;
    this.materials?.dispose();
    this.materials = null;
    this.audio.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
