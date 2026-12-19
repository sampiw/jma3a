import {
  AdditiveBlending,
  AnimationAction,
  AnimationMixer,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LoopOnce,
  LoopRepeat,
  Material,
  Mesh,
  MeshBasicNodeMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  PointLight,
  Shape,
  SphereGeometry,
  TorusGeometry,
} from 'three/webgpu';
import type { KoussoufMaterialLibrary } from '../engine/materials';
import {
  cloneAnimatedModel,
  type KoussoufModelBank,
  type LoadedModelAsset,
} from './modelLoader';

export type TariqAnimState =
  | 'idle'
  | 'walk'
  | 'sprint'
  | 'slash1'
  | 'slash2'
  | 'slash3'
  | 'deflect'
  | 'blink'
  | 'nova'
  | 'spears'
  | 'ultimate'
  | 'riposte'
  | 'hurt'
  | 'death';

export interface TariqVisualState {
  anim: TariqAnimState;
  animProgress?: number;
  moveSpeed?: number;
  astralCharge?: number;
  bladeLevel?: number;
  astralLevel?: number;
  oathColor?: number;
  guarding?: boolean;
  hitFlash?: number;
}

export interface TariqRig {
  group: Group;
  lanternLight: PointLight;
  showSlashArc: (comboIndex: number, progress: number, scale?: number) => void;
  setOathColor: (hex: number) => void;
  update: (dt: number, time: number, state: TariqVisualState) => void;
  dispose: () => void;
}

export type EnemyType = 'stalker' | 'sentinel' | 'weaver';

export type EnemyAnimState =
  | 'idle'
  | 'walk'
  | 'windup'
  | 'attack'
  | 'cast'
  | 'stagger'
  | 'hurt'
  | 'death';

export interface EnemyVisualState {
  anim: EnemyAnimState;
  animProgress?: number;
  hitFlash?: number;
  dissolve?: number;
}

export interface EnemyRig {
  group: Group;
  type: EnemyType;
  setParryGlint: (intensity: number) => void;
  setTelegraph: (active: boolean, progress: number, radius: number) => void;
  setHitFlash: (amount: number) => void;
  setShieldBroken: (broken: boolean) => void;
  update: (dt: number, time: number, state: EnemyVisualState) => void;
  dispose: () => void;
}

export type BossAnimState =
  | 'throne_idle'
  | 'idle'
  | 'glide'
  | 'windup'
  | 'cleave'
  | 'slam'
  | 'thrust'
  | 'decree'
  | 'roar'
  | 'stagger'
  | 'hurt'
  | 'death';

export type BossTelegraphStyle = 'ring' | 'cone' | 'nova' | 'cross';

export interface BossVisualState {
  anim: BossAnimState;
  animProgress?: number;
  phase: 1 | 2 | 3;
  hitFlash?: number;
  dissolve?: number;
}

export interface BossRig {
  group: Group;
  setParryGlint: (intensity: number) => void;
  setTelegraph: (
    active: boolean,
    progress: number,
    radius: number,
    style?: BossTelegraphStyle
  ) => void;
  showSlashArc: (progress: number, slant?: number) => void;
  setHitFlash: (amount: number) => void;
  update: (dt: number, time: number, state: BossVisualState) => void;
  dispose: () => void;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function damp(current: number, target: number, speed: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-Math.min(dt, 0.1) * speed));
}

// =============================================================================
// SKELETAL GLB CONTROLLER (Smooth 0.10-0.14s Crossfades + Emissive Hit-Flash)
// =============================================================================
interface TrackedPbrMaterial {
  mat: MeshStandardMaterial | MeshPhysicalMaterial;
  baseEmissive: Color;
  baseIntensity: number;
  isGlowAccent: boolean;
}

interface SkeletalController {
  root: Object3D;
  mixer: AnimationMixer;
  clips: Record<string, AnimationAction>;
  materials: TrackedPbrMaterial[];
  play: (
    clipName: string,
    opts?: {
      loop?: boolean;
      fade?: number;
      timeScale?: number;
      forceRestart?: boolean;
    }
  ) => void;
  applyEmissiveEffects: (
    hitFlash: number,
    accentBoost?: number,
    accentTint?: Color | null
  ) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

const FLASH_COLOR = new Color(0xfff1cc);

function createSkeletalController(
  asset: LoadedModelAsset,
  uniformScale: number
): SkeletalController {
  const { root, mixer, clips } = cloneAnimatedModel(asset);
  root.scale.setScalar(uniformScale);
  root.position.set(0, 0, 0);

  const trackedMats: TrackedPbrMaterial[] = [];
  const allClonedMats: Material[] = [];
  const seenMats = new Set<Material>();

  root.traverse((obj) => {
    const mesh = obj as Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of list) {
      if (seenMats.has(m)) continue;
      seenMats.add(m);
      allClonedMats.push(m);
      const std = m as MeshStandardMaterial | MeshPhysicalMaterial;
      if ('emissive' in std && std.emissive instanceof Color) {
        const baseIntensity =
          typeof std.emissiveIntensity === 'number' ? std.emissiveIntensity : 1;
        const isGlowAccent =
          /magma|emiss|blade|saber|fire|glow|eye|core|furnace|glaive|rune|crown|sigil/i.test(
            m.name || ''
          ) || baseIntensity > 1.05;
        trackedMats.push({
          mat: std,
          baseEmissive: std.emissive.clone(),
          baseIntensity,
          isGlowAccent,
        });
      }
    }
  });

  const clipList = Object.values(clips);
  const resolveAction = (name: string): AnimationAction | null =>
    clips[name] ?? clips[name.toLowerCase()] ?? clips['Idle'] ?? clips['idle'] ?? clipList[0] ?? null;

  let currentAction: AnimationAction | null = null;
  let currentKey = '';

  const play: SkeletalController['play'] = (clipName, opts) => {
    const loop = opts?.loop ?? true;
    const fade = opts?.fade ?? 0.12;
    const timeScale = opts?.timeScale ?? 1.0;
    const forceRestart = opts?.forceRestart ?? false;

    const next = resolveAction(clipName);
    if (!next) return;

    const key = clipName.toLowerCase();
    if (currentAction === next && currentKey === key && !forceRestart) {
      next.setEffectiveTimeScale(timeScale);
      return;
    }

    next.enabled = true;
    next.setLoop(loop ? LoopRepeat : LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.setEffectiveTimeScale(timeScale);
    next.setEffectiveWeight(1);
    next.reset();
    next.play();

    if (currentAction && currentAction !== next) {
      currentAction.crossFadeTo(next, fade, false);
    }

    currentAction = next;
    currentKey = key;
  };

  // Start cleanly in Idle pose so frame 0 is never stuck in bind T-pose
  play('Idle', { loop: true, fade: 0.01 });

  let lastFlashApplied = 0;
  let lastBoostApplied = 0;

  const applyEmissiveEffects: SkeletalController['applyEmissiveEffects'] = (
    hitFlash,
    accentBoost = 0,
    accentTint = null
  ) => {
    const hf = clamp(hitFlash, 0, 1);
    const boost = Math.max(0, accentBoost);
    if (
      hf <= 0.005 &&
      lastFlashApplied <= 0.005 &&
      Math.abs(boost - lastBoostApplied) < 0.01 &&
      !accentTint
    ) {
      return;
    }
    lastFlashApplied = hf;
    lastBoostApplied = boost;

    for (let i = 0; i < trackedMats.length; i++) {
      const entry = trackedMats[i];
      entry.mat.emissive.copy(entry.baseEmissive);
      let intensity = entry.baseIntensity;

      if (entry.isGlowAccent && boost > 0) {
        intensity = entry.baseIntensity * (1 + boost);
        if (accentTint) {
          entry.mat.emissive.lerp(accentTint, 0.35);
        }
      }
      if (hf > 0.005) {
        entry.mat.emissive.lerp(FLASH_COLOR, hf * 0.85);
        intensity = Math.max(intensity, 1.0) + hf * 2.2;
      }
      entry.mat.emissiveIntensity = intensity;
    }
  };

  const update = (dt: number): void => {
    mixer.update(Math.min(dt, 0.08));
  };

  const dispose = (): void => {
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
    for (const m of allClonedMats) {
      m.dispose();
    }
  };

  return {
    root,
    mixer,
    clips,
    materials: trackedMats,
    play,
    applyEmissiveEffects,
    update,
    dispose,
  };
}

// =============================================================================
// SHARED PROCEDURAL GEOMETRIES (VFX Ribbons, Telegraphs, Glints & Fallbacks)
// =============================================================================
function createMoroccanStarGeo(outerR: number, innerR: number, depth: number): ExtrudeGeometry {
  const shape = new Shape();
  const points = 16;
  for (let i = 0; i <= points; i++) {
    const a = (i / points) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geo = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.2,
    bevelSize: outerR * 0.03,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

function createCurvedOdachiGeo(length: number, width: number): ExtrudeGeometry {
  const s = new Shape();
  s.moveTo(-width * 0.45, 0);
  s.quadraticCurveTo(-width * 0.55, length * 0.55, -width * 0.22 + length * 0.08, length * 0.92);
  s.lineTo(length * 0.12, length);
  s.quadraticCurveTo(width * 0.36 + length * 0.05, length * 0.52, width * 0.48, 0);
  s.closePath();

  const geo = new ExtrudeGeometry(s, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -0.011);
  return geo;
}

function createCrescentGlaiveGeo(scale: number): ExtrudeGeometry {
  const s = new Shape();
  s.moveTo(0, -0.35 * scale);
  s.quadraticCurveTo(0.85 * scale, 0.15 * scale, 0.22 * scale, 1.25 * scale);
  s.quadraticCurveTo(0.38 * scale, 0.32 * scale, -0.04 * scale, 0.02 * scale);
  s.quadraticCurveTo(0.28 * scale, -0.15 * scale, 0, -0.35 * scale);
  s.closePath();

  const geo = new ExtrudeGeometry(s, {
    depth: 0.055 * scale,
    bevelEnabled: true,
    bevelThickness: 0.02 * scale,
    bevelSize: 0.016 * scale,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -0.0275 * scale);
  return geo;
}

function createMantleGeo(width: number, height: number): PlaneGeometry {
  const geo = new PlaneGeometry(width, height, 8, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const vNorm = clamp(0.5 - y / height, 0, 1);
    const flare = 0.56 + vNorm * 0.72;
    const archCurve = Math.cos((x / (width * 0.5)) * Math.PI * 0.5);
    const zBack = -vNorm * 0.34 - (1 - archCurve) * 0.14 * (1 - vNorm * 0.4);
    pos.setXYZ(i, x * flare, y - height * 0.5, zBack);
  }
  geo.computeVertexNormals();
  return geo;
}

function createBossWingGeo(side: -1 | 1): PlaneGeometry {
  const geo = new PlaneGeometry(2.35, 1.55, 10, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const u = clamp((px + 1.175) / 2.35, 0, 1);
    const v = clamp((py + 0.775) / 1.55, 0, 1);
    const spanX = side * u * 2.55;
    const archY = Math.sin(u * Math.PI * 0.85) * 0.78 + (v - 0.5) * (0.45 + u * 1.15);
    const sweepZ = -0.35 - Math.pow(u, 1.45) * 0.95 - (1 - v) * 0.2;
    pos.setXYZ(i, spanX, archY, sweepZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 3D sweeping crescent slash ribbon arc around local +Z with polar UVs
 * (u: 0..1 along sweep, v: 0 inner -> 1 outer leading edge) for TSL `slashRibbon`.
 */
function createSlashRibbonGeo(innerR: number, outerR: number): BufferGeometry {
  const segs = 28;
  const startAngle = -Math.PI * 0.65;
  const sweepAngle = Math.PI * 1.3;

  const positions = new Float32Array((segs + 1) * 2 * 3);
  const normals = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = startAngle + t * sweepAngle;
    const sinA = Math.sin(a);
    const cosA = Math.cos(a);
    const taper = Math.sin(t * Math.PI);
    const rIn = lerp(outerR * 0.86, innerR, taper);
    const rOut = outerR;

    const vIdx = i * 2;
    positions[vIdx * 3] = sinA * rIn;
    positions[vIdx * 3 + 1] = 0;
    positions[vIdx * 3 + 2] = cosA * rIn;

    positions[(vIdx + 1) * 3] = sinA * rOut;
    positions[(vIdx + 1) * 3 + 1] = 0;
    positions[(vIdx + 1) * 3 + 2] = cosA * rOut;

    normals[vIdx * 3] = 0;
    normals[vIdx * 3 + 1] = 1;
    normals[vIdx * 3 + 2] = 0;
    normals[(vIdx + 1) * 3] = 0;
    normals[(vIdx + 1) * 3 + 1] = 1;
    normals[(vIdx + 1) * 3 + 2] = 0;

    uvs[vIdx * 2] = t;
    uvs[vIdx * 2 + 1] = 0;
    uvs[(vIdx + 1) * 2] = t;
    uvs[(vIdx + 1) * 2 + 1] = 1;

    if (i < segs) {
      const a0 = vIdx;
      const a1 = vIdx + 1;
      const b0 = vIdx + 2;
      const b1 = vIdx + 3;
      indices.push(a0, a1, b1, a0, b1, b0);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Crisp 8-point golden Parry-Glint star flare using crossed quads for TSL `telegraphParryGlint`.
 */
function createParryGlintRig(
  materials: KoussoufMaterialLibrary,
  trackGeo: <T extends BufferGeometry>(g: T) => T,
  size: number
): Group {
  const glintGroup = new Group();
  const quadGeo = trackGeo(new PlaneGeometry(size * 3.2, size * 3.2));

  const quadA = new Mesh(quadGeo, materials.telegraphParryGlint);
  glintGroup.add(quadA);

  const quadB = new Mesh(quadGeo, materials.telegraphParryGlint);
  quadB.rotation.y = Math.PI * 0.5;
  glintGroup.add(quadB);

  const quadC = new Mesh(quadGeo, materials.telegraphParryGlint);
  quadC.rotation.x = Math.PI * 0.35;
  glintGroup.add(quadC);

  glintGroup.visible = false;
  glintGroup.scale.setScalar(0.001);
  return glintGroup;
}

function createContactShadow(
  materials: KoussoufMaterialLibrary,
  trackGeo: <T extends BufferGeometry>(g: T) => T,
  radius: number
): Mesh {
  const geo = trackGeo(new CircleGeometry(radius, 20));
  geo.rotateX(-Math.PI * 0.5);
  const mesh = new Mesh(geo, materials.contactShadow);
  mesh.position.y = 0.035;
  mesh.renderOrder = 1;
  return mesh;
}

// =============================================================================
// 1. TARIQ — PROTAGONIST RIG (~1.95m, Sculpted Concept C Cursed Jinn-Blade GLB)
// =============================================================================
export function createTariqRig(
  materials: KoussoufMaterialLibrary,
  modelBank?: KoussoufModelBank | null
): TariqRig {
  const group = new Group();
  group.name = 'TariqRig';

  const geos: BufferGeometry[] = [];
  const localMats: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const oathGlowMat = new MeshBasicNodeMaterial({
    color: 0xffc663,
    transparent: true,
    opacity: 0.96,
  });
  localMats.push(oathGlowMat);

  // Grounded contact shadow
  group.add(createContactShadow(materials, trackGeo, 0.96));

  // Warm hip Fanous lantern PointLight (illuminates Tariq's armor & surrounding basalt)
  const lanternLight = new PointLight(0xffb854, 2.35, 11.5, 1.55);
  lanternLight.position.set(-0.32, 0.96, 0.16);
  group.add(lanternLight);

  // 3D Dynamic Slash Ribbon Arc (supports alternating left/right/cross-X twin-blade arcs)
  const slashPivot = new Group();
  slashPivot.position.set(0, 1.18, 0.24);
  group.add(slashPivot);

  const slashMesh = new Mesh(
    trackGeo(createSlashRibbonGeo(1.05, 2.55)),
    materials.slashRibbon
  );
  slashMesh.visible = false;
  slashPivot.add(slashMesh);

  const showSlashArc = (comboIndex: number, progress: number, scale = 1): void => {
    if (progress <= 0.01 || progress >= 0.99) {
      slashMesh.visible = false;
      return;
    }
    slashMesh.visible = true;
    const fade = Math.sin(progress * Math.PI);
    const s = scale * (0.88 + fade * 0.36);
    slashMesh.scale.set(s, 1, s);

    if (comboIndex === 0) {
      slashPivot.rotation.set(0.28, -0.45 + progress * 1.55, -0.34);
    } else if (comboIndex === 1) {
      slashPivot.rotation.set(-0.22, 0.72 - progress * 1.7, 0.38);
    } else if (comboIndex === 2) {
      slashPivot.rotation.set(0.45, -0.82 + progress * 2.15, -0.62);
    } else {
      slashPivot.rotation.set(0.08, progress * Math.PI * 2, 0.12);
    }
  };

  let activeOathHex = 0xffc663;
  const targetColor = new Color(activeOathHex);
  const setOathColor = (hex: number): void => {
    activeOathHex = hex;
    targetColor.setHex(hex);
    oathGlowMat.color.setHex(hex);
  };

  // --- SCULPTED SKELETAL GLB PATH (Concept C: Cursed Jinn-Blade, H = 1.92m -> 1.95m) ---
  const glbAsset = modelBank?.tariq ?? null;
  if (glbAsset) {
    const skel = createSkeletalController(glbAsset, 1.95 / 1.92);
    const modelWrap = new Group();
    modelWrap.add(skel.root);
    group.add(modelWrap);

    // Floating counter-rotating brass Astrolabe Halo behind Tariq's left shoulder
    const haloPivot = new Group();
    haloPivot.position.set(-0.34, 1.58, -0.32);
    haloPivot.rotation.set(0.18, -0.32, 0.22);
    group.add(haloPivot);

    const haloOuter = new Mesh(
      trackGeo(new TorusGeometry(0.32, 0.018, 6, 28)),
      materials.gildedBrass
    );
    haloPivot.add(haloOuter);

    const haloInner = new Mesh(
      trackGeo(new TorusGeometry(0.2, 0.015, 6, 22)),
      materials.gildedBrass
    );
    haloPivot.add(haloInner);

    const haloStarGem = new Mesh(trackGeo(new OctahedronGeometry(0.06, 0)), oathGlowMat);
    haloPivot.add(haloStarGem);

    let lastAnim: TariqAnimState = 'idle';
    let lastProgress = 0;

    const update = (dt: number, time: number, state: TariqVisualState): void => {
      const anim = state.anim;
      const p = clamp(state.animProgress ?? 0, 0, 1);
      const astral = clamp(state.astralCharge ?? 0, 0, 1);
      const bladeLvl = clamp(state.bladeLevel ?? 1, 1, 5);
      const astralLvl = clamp(state.astralLevel ?? 1, 1, 5);
      const hf = clamp(state.hitFlash ?? 0, 0, 1);

      if (state.oathColor !== undefined && state.oathColor !== activeOathHex) {
        activeOathHex = state.oathColor;
        targetColor.setHex(activeOathHex);
      }
      oathGlowMat.color.lerp(targetColor, 1 - Math.exp(-Math.min(dt, 0.1) * 6));

      // Detect action restart when animProgress wraps back near 0
      const restarted = anim === lastAnim && p + 0.25 < lastProgress;
      lastAnim = anim;
      lastProgress = p;

      if (anim === 'idle') {
        skel.play('Idle', { loop: true, fade: 0.14 });
      } else if (anim === 'walk') {
        skel.play('Walk', { loop: true, fade: 0.12, timeScale: 0.9 + (state.moveSpeed ?? 0.6) * 0.45 });
      } else if (anim === 'sprint') {
        skel.play('Run', { loop: true, fade: 0.11, timeScale: 1.05 + (state.moveSpeed ?? 1) * 0.25 });
      } else if (anim === 'slash1') {
        skel.play('Slash1', { loop: false, fade: 0.08, timeScale: 1.2, forceRestart: restarted });
      } else if (anim === 'slash2') {
        skel.play('Slash2', { loop: false, fade: 0.08, timeScale: 1.22, forceRestart: restarted });
      } else if (anim === 'slash3') {
        skel.play('Slash3', { loop: false, fade: 0.09, timeScale: 1.18, forceRestart: restarted });
      } else if (anim === 'riposte') {
        skel.play('Slash3', { loop: false, fade: 0.08, timeScale: 1.35, forceRestart: restarted });
      } else if (anim === 'deflect' || state.guarding) {
        skel.play('Block', { loop: true, fade: 0.08 });
      } else if (anim === 'blink') {
        skel.play('Dodge', { loop: false, fade: 0.07, timeScale: 1.35, forceRestart: restarted });
      } else if (anim === 'nova') {
        skel.play('Nova', { loop: false, fade: 0.09, timeScale: 1.15, forceRestart: restarted });
      } else if (anim === 'spears') {
        skel.play('Spears', { loop: false, fade: 0.09, timeScale: 1.15, forceRestart: restarted });
      } else if (anim === 'ultimate') {
        skel.play('Ultimate', { loop: false, fade: 0.11, timeScale: 1.0, forceRestart: restarted });
      } else if (anim === 'hurt') {
        skel.play('Hit', { loop: false, fade: 0.07, timeScale: 1.1, forceRestart: restarted });
      } else if (anim === 'death') {
        skel.play('Death', { loop: false, fade: 0.14, timeScale: 1.0 });
      }

      skel.update(dt);

      // Subtle aerodynamic blink stretch / ultimate hover lift
      const targetLift = anim === 'ultimate' ? Math.sin(p * Math.PI) * 0.45 : 0;
      const targetStretchXZ = anim === 'blink' ? 0.84 : 1.0 + hf * 0.04;
      const targetStretchY = anim === 'blink' ? 1.08 : 1.0 + hf * 0.04;
      modelWrap.position.y = damp(modelWrap.position.y, targetLift, 14, dt);
      modelWrap.scale.set(
        damp(modelWrap.scale.x, targetStretchXZ, 18, dt),
        damp(modelWrap.scale.y, targetStretchY, 18, dt),
        damp(modelWrap.scale.z, targetStretchXZ, 18, dt)
      );

      // Boost molten left arm & twin Jinn saber emissive with bladeLevel + astralCharge + hitFlash
      const glowBoost = (bladeLvl - 1) * 0.16 + astral * 0.55;
      skel.applyEmissiveEffects(hf, glowBoost, astral > 0.25 ? targetColor : null);

      // Astrolabe Halo reacts dynamically to astralCharge & astralLevel
      const haloSpin = 0.7 + astral * 3.6 + (astralLvl - 1) * 0.35;
      haloOuter.rotation.z += dt * haloSpin;
      haloInner.rotation.z -= dt * haloSpin * 1.45;
      haloInner.rotation.x = Math.sin(time * 2.1) * 0.32;
      const haloScale = 0.88 + astral * 0.28 + (astralLvl - 1) * 0.07;
      haloPivot.scale.setScalar(haloScale);
      haloPivot.position.y = 1.58 + targetLift + Math.sin(time * 2.6) * 0.045;
      haloStarGem.rotation.y = time * (2.0 + astral * 4.0);
      haloStarGem.scale.setScalar(0.85 + astral * 0.55 + Math.sin(time * 6) * 0.08);

      // Warm hip Fanous lantern flicker
      lanternLight.intensity = 2.25 + Math.sin(time * 7.2) * 0.32 + astral * 0.75;
    };

    const dispose = (): void => {
      skel.dispose();
      for (const g of geos) g.dispose();
      for (const m of localMats) m.dispose();
    };

    return {
      group,
      lanternLight,
      showSlashArc,
      setOathColor,
      update,
      dispose,
    };
  }

  // --- GRACEFUL PROCEDURAL FALLBACK (only used if tariq.glb failed to load) ---
  const eyeGlowMat = new MeshBasicNodeMaterial({ color: 0xffe8a8 });
  localMats.push(eyeGlowMat);
  const hitFlashMat = new MeshBasicNodeMaterial({
    color: 0xfff0d0,
    transparent: true,
    opacity: 0.45,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  localMats.push(hitFlashMat);

  const bodyRoot = new Group();
  bodyRoot.position.y = 0.98;
  group.add(bodyRoot);

  const hitAura = new Mesh(trackGeo(new SphereGeometry(0.62, 10, 8)), hitFlashMat);
  hitAura.position.y = 0.25;
  hitAura.scale.set(0.85, 1.45, 0.75);
  hitAura.visible = false;
  bodyRoot.add(hitAura);

  const pelvis = new Mesh(trackGeo(new BoxGeometry(0.38, 0.18, 0.24)), materials.heroArmor);
  bodyRoot.add(pelvis);

  const buildLeg = (side: -1 | 1) => {
    const hip = new Group();
    hip.position.set(side * 0.13, -0.06, 0);
    const legMesh = new Mesh(
      trackGeo(new CylinderGeometry(0.082, 0.056, 0.92, 8)),
      materials.heroArmor
    );
    legMesh.position.y = -0.46;
    hip.add(legMesh);
    bodyRoot.add(hip);
    return hip;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const torso = new Group();
  torso.position.y = 0.08;
  bodyRoot.add(torso);

  const chest = new Mesh(
    trackGeo(new CylinderGeometry(0.24, 0.175, 0.54, 8)),
    materials.heroArmor
  );
  chest.scale.set(1.12, 1, 0.78);
  chest.position.y = 0.28;
  torso.add(chest);

  const starCore = new Mesh(trackGeo(createMoroccanStarGeo(0.11, 0.062, 0.03)), oathGlowMat);
  starCore.position.set(0, 0.36, 0.18);
  torso.add(starCore);

  const cloakMesh = new Mesh(trackGeo(createMantleGeo(0.92, 1.46)), materials.heroCloak);
  cloakMesh.position.set(0, 0.54, -0.14);
  torso.add(cloakMesh);

  const head = new Mesh(trackGeo(new SphereGeometry(0.13, 10, 10)), materials.heroArmor);
  head.position.set(0, 0.73, 0.01);
  torso.add(head);

  const eyeGeo = trackGeo(new BoxGeometry(0.048, 0.016, 0.015));
  const leftEye = new Mesh(eyeGeo, eyeGlowMat);
  leftEye.position.set(-0.046, 0.76, 0.13);
  torso.add(leftEye);
  const rightEye = new Mesh(eyeGeo, eyeGlowMat);
  rightEye.position.set(0.046, 0.76, 0.13);
  torso.add(rightEye);

  const leftArm = new Group();
  leftArm.position.set(-0.27, 0.46, 0);
  const lLimb = new Mesh(trackGeo(new CylinderGeometry(0.06, 0.048, 0.62, 8)), materials.eclipseBlade);
  lLimb.position.y = -0.3;
  leftArm.add(lLimb);
  const lSaber = new Mesh(trackGeo(createCurvedOdachiGeo(1.05, 0.068)), materials.eclipseBlade);
  lSaber.position.y = -0.6;
  lSaber.rotation.x = Math.PI * 0.48;
  leftArm.add(lSaber);
  torso.add(leftArm);

  const rightArm = new Group();
  rightArm.position.set(0.27, 0.46, 0);
  const rLimb = new Mesh(trackGeo(new CylinderGeometry(0.06, 0.048, 0.62, 8)), materials.heroArmor);
  rLimb.position.y = -0.3;
  rightArm.add(rLimb);
  const rSaber = new Mesh(trackGeo(createCurvedOdachiGeo(1.15, 0.072)), materials.eclipseBlade);
  rSaber.position.y = -0.6;
  rSaber.rotation.x = Math.PI * 0.48;
  rightArm.add(rSaber);
  torso.add(rightArm);

  const update = (dt: number, time: number, state: TariqVisualState): void => {
    const anim = state.anim;
    const p = clamp(state.animProgress ?? 0, 0, 1);
    const speedNorm = clamp(state.moveSpeed ?? 0, 0, 1);
    const astral = clamp(state.astralCharge ?? 0, 0, 1);
    const hf = clamp(state.hitFlash ?? 0, 0, 1);

    if (state.oathColor !== undefined && state.oathColor !== activeOathHex) {
      activeOathHex = state.oathColor;
      targetColor.setHex(activeOathHex);
    }
    oathGlowMat.color.lerp(targetColor, 1 - Math.exp(-Math.min(dt, 0.1) * 6));
    lanternLight.intensity = 2.25 + Math.sin(time * 7.2) * 0.32 + astral * 0.75;
    hitAura.visible = hf > 0.04;

    let bodyY = 0.98 + Math.sin(time * 2.4) * 0.02;
    let bodyPitch = 0;
    let torsoYaw = 0;
    let lArmX = 0.2;
    let rArmX = 0.2;
    let lLegX = 0;
    let rLegX = 0;

    if (anim === 'walk' || anim === 'sprint') {
      const cyc = time * (anim === 'sprint' ? 12 : 8);
      const amp = (anim === 'sprint' ? 0.72 : 0.45) * Math.max(0.45, speedNorm);
      lLegX = Math.sin(cyc) * amp;
      rLegX = -Math.sin(cyc) * amp;
      lArmX = -Math.sin(cyc) * amp * 0.6;
      rArmX = Math.sin(cyc) * amp * 0.6;
    } else if (anim === 'slash1' || anim === 'slash2' || anim === 'slash3' || anim === 'riposte') {
      const dir = anim === 'slash2' ? -1 : 1;
      torsoYaw = lerp(-0.9 * dir, 1.0 * dir, p);
      rArmX = lerp(-1.8, 0.35, p);
      lArmX = lerp(-1.5, 0.25, p);
    } else if (anim === 'deflect' || state.guarding) {
      rArmX = -1.25;
      lArmX = -1.25;
    } else if (anim === 'death') {
      bodyY = lerp(0.95, 0.24, p);
      bodyPitch = lerp(0, -Math.PI * 0.48, p);
    }

    bodyRoot.position.y = damp(bodyRoot.position.y, bodyY, 16, dt);
    bodyRoot.rotation.x = damp(bodyRoot.rotation.x, bodyPitch, 16, dt);
    torso.rotation.y = damp(torso.rotation.y, torsoYaw, 18, dt);
    leftArm.rotation.x = damp(leftArm.rotation.x, lArmX, 18, dt);
    rightArm.rotation.x = damp(rightArm.rotation.x, rArmX, 18, dt);
    leftLeg.rotation.x = damp(leftLeg.rotation.x, lLegX, 16, dt);
    rightLeg.rotation.x = damp(rightLeg.rotation.x, rLegX, 16, dt);
  };

  const dispose = (): void => {
    for (const g of geos) g.dispose();
    for (const m of localMats) m.dispose();
  };

  return {
    group,
    lanternLight,
    showSlashArc,
    setOathColor,
    update,
    dispose,
  };
}

// =============================================================================
// 2. ENEMY RIGS — STALKER / SENTINEL / WEAVER (Sculpted Skeletal GLBs + Fallback)
// =============================================================================
export function createEnemyRig(
  type: EnemyType,
  materials: KoussoufMaterialLibrary,
  modelBank?: KoussoufModelBank | null
): EnemyRig {
  const group = new Group();
  group.name = `EnemyRig_${type}`;

  const geos: BufferGeometry[] = [];
  const localMats: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  // Grounded contact shadow
  const shadowRadius = type === 'sentinel' ? 1.38 : type === 'weaver' ? 0.98 : 0.88;
  group.add(createContactShadow(materials, trackGeo, shadowRadius));

  // Dedicated TSL 8-point Moroccan Star Ground Telegraph
  const telegraphMatInst = materials.createTelegraphMaterial();
  localMats.push(telegraphMatInst);

  const telegraphGroup = new Group();
  telegraphGroup.position.y = 0.06;
  telegraphGroup.visible = false;
  group.add(telegraphGroup);

  const telePlane = new Mesh(
    trackGeo(new PlaneGeometry(2, 2)).rotateX(-Math.PI * 0.5),
    telegraphMatInst.material
  );
  telegraphGroup.add(telePlane);

  // Built-in Gold Parry-Glint Flare Mesh
  const parryGlint = createParryGlintRig(
    materials,
    trackGeo,
    type === 'sentinel' ? 0.56 : 0.4
  );
  parryGlint.position.set(0, type === 'sentinel' ? 1.9 : 1.42, 0.58);
  group.add(parryGlint);

  let localHitFlash = 0;

  const setParryGlint = (intensity: number): void => {
    const v = clamp(intensity, 0, 1.5);
    parryGlint.visible = v > 0.03;
    if (parryGlint.visible) {
      parryGlint.scale.setScalar(0.25 + v * 1.15);
    }
  };

  const setTelegraph = (active: boolean, progress: number, radius: number): void => {
    telegraphGroup.visible = active && radius > 0.05;
    if (!telegraphGroup.visible) return;
    telegraphMatInst.setProgress(clamp(progress, 0, 1));
    telePlane.scale.setScalar(radius);
  };

  const setHitFlash = (amount: number): void => {
    localHitFlash = clamp(amount, 0, 1);
  };

  // --- SCULPTED SKELETAL GLB PATH (stalker 1.8m / sentinel 2.45m / weaver 2.1m) ---
  const glbAsset = modelBank?.[type] ?? null;
  if (glbAsset) {
    const scaleMap: Record<EnemyType, number> = {
      stalker: 1.0,
      sentinel: 1.0,
      weaver: 2.1 / 2.17,
    };
    const skel = createSkeletalController(glbAsset, scaleMap[type]);
    const modelWrap = new Group();
    modelWrap.add(skel.root);
    group.add(modelWrap);

    // Track shield child nodes on Sentinel for visual shield-break feedback
    const shieldNodes: Object3D[] = [];
    if (type === 'sentinel') {
      skel.root.traverse((obj) => {
        if (/shield/i.test(obj.name || '')) {
          shieldNodes.push(obj);
        }
      });
    }

    const setShieldBroken = (broken: boolean): void => {
      for (const s of shieldNodes) {
        s.visible = !broken;
      }
    };

    let lastAnim: EnemyAnimState = 'idle';
    let lastProgress = 0;

    const update = (dt: number, time: number, state: EnemyVisualState): void => {
      const anim = state.anim;
      const p = clamp(state.animProgress ?? 0, 0, 1);
      const hf = Math.max(localHitFlash, state.hitFlash ?? 0);
      localHitFlash = Math.max(0, localHitFlash - dt * 5);
      const dissolve = clamp(state.dissolve ?? 0, 0, 1);

      if (parryGlint.visible) {
        parryGlint.rotation.z += dt * 7.5;
      }

      const restarted = anim === lastAnim && p + 0.25 < lastProgress;
      lastAnim = anim;
      lastProgress = p;

      if (anim === 'idle') {
        skel.play('Idle', { loop: true, fade: 0.14 });
      } else if (anim === 'walk') {
        skel.play('Walk', { loop: true, fade: 0.12, timeScale: type === 'sentinel' ? 0.92 : 1.1 });
      } else if (anim === 'windup') {
        skel.play('Attack', { loop: false, fade: 0.1, timeScale: 0.42, forceRestart: restarted });
      } else if (anim === 'attack' || anim === 'cast') {
        skel.play('Attack', { loop: false, fade: 0.08, timeScale: 1.28, forceRestart: restarted });
      } else if (anim === 'stagger') {
        skel.play('Hit', { loop: false, fade: 0.1, timeScale: 0.35 });
      } else if (anim === 'hurt') {
        skel.play('Hit', { loop: false, fade: 0.08, timeScale: 1.1, forceRestart: restarted });
      } else if (anim === 'death') {
        skel.play('Death', { loop: false, fade: 0.14, timeScale: 1.0 });
      }

      skel.update(dt);

      // Weaver subtle levitation hover + stagger kneel tilt + death ash-dissolve shrink
      const hoverY =
        type === 'weaver' && anim !== 'death'
          ? 0.14 + Math.sin(time * 2.8) * 0.08
          : anim === 'stagger'
            ? -0.18
            : 0;
      const staggerTilt = anim === 'stagger' ? 0.24 : 0;
      modelWrap.position.y = damp(modelWrap.position.y, hoverY, 10, dt);
      modelWrap.rotation.x = damp(modelWrap.rotation.x, staggerTilt, 10, dt);

      const dissScale = Math.max(0.001, 1 - dissolve * 0.95);
      const punch = 1 + hf * 0.055;
      modelWrap.scale.setScalar(dissScale * punch);

      skel.applyEmissiveEffects(hf, anim === 'windup' ? 0.45 : 0);
    };

    const dispose = (): void => {
      skel.dispose();
      for (const g of geos) g.dispose();
      for (const m of localMats) m.dispose();
    };

    return {
      group,
      type,
      setParryGlint,
      setTelegraph,
      setHitFlash,
      setShieldBroken,
      update,
      dispose,
    };
  }

  // --- GRACEFUL PROCEDURAL FALLBACK (only used if GLB failed to load) ---
  const runeGlowMat = new MeshBasicNodeMaterial({
    color: type === 'weaver' ? 0xc084fc : 0xffb84d,
  });
  localMats.push(runeGlowMat);

  const hitFlashMat = new MeshBasicNodeMaterial({
    color: 0xffe9b5,
    transparent: true,
    opacity: 0.45,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  localMats.push(hitFlashMat);

  const bodyRoot = new Group();
  const baseY = type === 'sentinel' ? 1.16 : type === 'weaver' ? 1.15 : 0.78;
  bodyRoot.position.y = baseY;
  group.add(bodyRoot);

  const hitAura = new Mesh(trackGeo(new SphereGeometry(0.68, 8, 8)), hitFlashMat);
  hitAura.position.y = 0.35;
  hitAura.visible = false;
  bodyRoot.add(hitAura);

  const torso = new Group();
  bodyRoot.add(torso);

  const coreMesh = new Mesh(
    trackGeo(
      type === 'sentinel'
        ? new CylinderGeometry(0.46, 0.32, 0.96, 8)
        : type === 'weaver'
          ? new ConeGeometry(0.46, 1.55, 10, 1, true)
          : new CylinderGeometry(0.18, 0.11, 0.65, 7)
    ),
    type === 'sentinel' ? materials.enemyBrass : materials.enemyObsidian
  );
  coreMesh.position.y = 0.28;
  torso.add(coreMesh);

  let shieldMesh: Mesh | null = null;
  if (type === 'sentinel') {
    shieldMesh = new Mesh(
      trackGeo(createMoroccanStarGeo(0.75, 0.52, 0.11)),
      materials.enemyBrass
    );
    shieldMesh.position.set(-0.55, 0.3, 0.25);
    torso.add(shieldMesh);
  } else if (type === 'weaver') {
    const ring = new Mesh(trackGeo(new TorusGeometry(0.78, 0.025, 6, 12)), materials.gildedBrass);
    ring.position.y = 0.35;
    torso.add(ring);
  } else {
    const mask = new Mesh(trackGeo(createMoroccanStarGeo(0.095, 0.04, 0.015)), runeGlowMat);
    mask.position.set(0, 0.64, 0.32);
    torso.add(mask);
  }

  const setShieldBroken = (broken: boolean): void => {
    if (shieldMesh) shieldMesh.visible = !broken;
  };

  const update = (dt: number, time: number, state: EnemyVisualState): void => {
    const anim = state.anim;
    const p = clamp(state.animProgress ?? 0, 0, 1);
    const hf = Math.max(localHitFlash, state.hitFlash ?? 0);
    localHitFlash = Math.max(0, localHitFlash - dt * 5);
    const dissolve = clamp(state.dissolve ?? 0, 0, 1);

    if (parryGlint.visible) parryGlint.rotation.z += dt * 7.5;
    hitAura.visible = hf > 0.04;

    const y =
      anim === 'death'
        ? lerp(baseY, 0.2, Math.max(p, dissolve))
        : anim === 'stagger'
          ? baseY * 0.68
          : baseY + Math.sin(time * 2.6) * (type === 'weaver' ? 0.12 : 0.04);
    bodyRoot.position.y = damp(bodyRoot.position.y, y, 12, dt);
    bodyRoot.rotation.x = damp(
      bodyRoot.rotation.x,
      anim === 'death' ? -Math.PI * 0.48 : anim === 'stagger' ? 0.35 : 0,
      12,
      dt
    );
    bodyRoot.scale.setScalar(Math.max(0.001, 1 - dissolve * 0.96) * (1 + hf * 0.06));
  };

  const dispose = (): void => {
    for (const g of geos) g.dispose();
    for (const m of localMats) m.dispose();
  };

  return {
    group,
    type,
    setParryGlint,
    setTelegraph,
    setHitFlash,
    setShieldBroken,
    update,
    dispose,
  };
}

// =============================================================================
// 3. BOSS RIG — SULTAN AL-GHAMAM (~3.5m Sculpted Sovereign GLB + Astral Blades)
// =============================================================================
export function createBossRig(
  materials: KoussoufMaterialLibrary,
  modelBank?: KoussoufModelBank | null
): BossRig {
  const group = new Group();
  group.name = 'SultanAlGhamamBossRig';

  const geos: BufferGeometry[] = [];
  const localMats: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  // Grounded contact shadow
  group.add(createContactShadow(materials, trackGeo, 2.3));

  // Multi-pattern TSL 8-point Moroccan Star Ground Telegraph
  const bossTeleMatInst = materials.createTelegraphMaterial();
  localMats.push(bossTeleMatInst);

  const teleGroup = new Group();
  teleGroup.position.y = 0.07;
  teleGroup.visible = false;
  group.add(teleGroup);

  const teleCircleOuter = new Mesh(
    trackGeo(new PlaneGeometry(2, 2)).rotateX(-Math.PI * 0.5),
    bossTeleMatInst.material
  );
  teleGroup.add(teleCircleOuter);

  const teleCone = new Mesh(
    trackGeo(new CircleGeometry(1, 20, -Math.PI * 0.75, Math.PI * 0.5)).rotateX(-Math.PI * 0.5),
    bossTeleMatInst.material
  );
  teleCone.position.y = 0.02;
  teleCone.visible = false;
  teleGroup.add(teleCone);

  const teleCrossA = new Mesh(
    trackGeo(new PlaneGeometry(0.38, 2.0)).rotateX(-Math.PI * 0.5),
    bossTeleMatInst.material
  );
  teleCrossA.position.y = 0.02;
  teleCrossA.visible = false;
  teleGroup.add(teleCrossA);

  const teleCrossB = new Mesh(
    trackGeo(new PlaneGeometry(2.0, 0.38)).rotateX(-Math.PI * 0.5),
    bossTeleMatInst.material
  );
  teleCrossB.position.y = 0.02;
  teleCrossB.visible = false;
  teleGroup.add(teleCrossB);

  // Built-in Gold Parry-Glint Flare Mesh
  const parryGlint = createParryGlintRig(materials, trackGeo, 0.74);
  parryGlint.position.set(0, 2.45, 1.05);
  group.add(parryGlint);

  // Wide Sovereign Glaive 3D Slash Ribbon Arc
  const bossSlashPivot = new Group();
  bossSlashPivot.position.set(0, 1.95, 0.4);
  group.add(bossSlashPivot);

  const bossSlashMesh = new Mesh(
    trackGeo(createSlashRibbonGeo(2.0, 4.55)),
    materials.slashRibbon
  );
  bossSlashMesh.visible = false;
  bossSlashPivot.add(bossSlashMesh);

  // 4 Orbiting Phase-2/3 Astral Blades floating behind Sultan
  const astralBladesGroup = new Group();
  astralBladesGroup.position.set(0, 2.45, -0.78);
  astralBladesGroup.visible = false;
  group.add(astralBladesGroup);

  const astralBladeGeo = trackGeo(createCurvedOdachiGeo(1.18, 0.11));
  const astralBlades: Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const ab = new Mesh(astralBladeGeo, materials.eclipseBlade);
    ab.position.set(Math.cos(a) * 1.75, Math.sin(a) * 1.2, 0);
    ab.rotation.z = a - Math.PI * 0.5;
    astralBladesGroup.add(ab);
    astralBlades.push(ab);
  }

  let localHitFlash = 0;

  const setParryGlint = (intensity: number): void => {
    const v = clamp(intensity, 0, 1.5);
    parryGlint.visible = v > 0.03;
    if (parryGlint.visible) {
      parryGlint.scale.setScalar(0.35 + v * 1.35);
    }
  };

  const setTelegraph = (
    active: boolean,
    progress: number,
    radius: number,
    style: BossTelegraphStyle = 'ring'
  ): void => {
    teleGroup.visible = active && radius > 0.05;
    if (!teleGroup.visible) return;
    const p = clamp(progress, 0, 1);
    bossTeleMatInst.setProgress(p);

    const isCircle = style === 'ring' || style === 'nova';
    teleCircleOuter.visible = isCircle;
    teleCone.visible = style === 'cone';
    teleCrossA.visible = style === 'cross';
    teleCrossB.visible = style === 'cross';

    if (style === 'nova') {
      bossTeleMatInst.setDangerTint(1.65, 0.42, 1.95);
    } else {
      bossTeleMatInst.setDangerTint(1.95, 0.28, 0.14);
    }

    if (isCircle) {
      teleCircleOuter.scale.setScalar(radius);
    } else if (style === 'cone') {
      teleCone.scale.setScalar(radius * (0.28 + p * 0.72));
    } else if (style === 'cross') {
      const len = radius * (0.25 + p * 0.75);
      teleCrossA.scale.set(radius * 0.26, 1, len);
      teleCrossB.scale.set(len, 1, radius * 0.26);
    }
  };

  const showSlashArc = (progress: number, slant = 0.25): void => {
    if (progress <= 0.01 || progress >= 0.99) {
      bossSlashMesh.visible = false;
      return;
    }
    bossSlashMesh.visible = true;
    const fade = Math.sin(progress * Math.PI);
    bossSlashMesh.scale.setScalar(0.85 + fade * 0.34);
    bossSlashPivot.rotation.set(slant, -0.9 + progress * 2.1, slant * 0.8);
  };

  const setHitFlash = (amount: number): void => {
    localHitFlash = clamp(amount, 0, 1);
  };

  const updateAstralBlades = (dt: number, time: number, phase: 1 | 2 | 3, dead: boolean): void => {
    const bladesTarget = phase >= 2 && !dead ? 1 : 0;
    const bladesCur = damp(astralBladesGroup.scale.x, bladesTarget, 4.5, dt);
    astralBladesGroup.visible = bladesCur > 0.02;
    astralBladesGroup.scale.setScalar(Math.max(0.001, bladesCur));
    if (astralBladesGroup.visible) {
      astralBladesGroup.rotation.z += dt * (phase === 3 ? 2.9 : 1.6);
      for (let i = 0; i < astralBlades.length; i++) {
        astralBlades[i].rotation.x = Math.sin(time * 3 + i) * 0.35;
      }
    }
  };

  // --- SCULPTED SKELETAL GLB PATH (Sultan Al-Ghamam, ~3.55m sovereign god-king) ---
  const glbAsset = modelBank?.sultan ?? null;
  if (glbAsset) {
    const skel = createSkeletalController(glbAsset, 3.55 / 3.76);
    const modelWrap = new Group();
    modelWrap.add(skel.root);
    group.add(modelWrap);

    const phase2Tint = new Color(0xc866ff);
    const phase3Tint = new Color(0xff5228);

    let lastAnim: BossAnimState = 'throne_idle';
    let lastProgress = 0;

    const update = (dt: number, time: number, state: BossVisualState): void => {
      const anim = state.anim;
      const p = clamp(state.animProgress ?? 0, 0, 1);
      const phase = state.phase;
      const hf = Math.max(localHitFlash, state.hitFlash ?? 0);
      localHitFlash = Math.max(0, localHitFlash - dt * 5);
      const dissolve = clamp(state.dissolve ?? 0, 0, 1);

      if (parryGlint.visible) {
        parryGlint.rotation.z += dt * 8.2;
      }
      updateAstralBlades(dt, time, phase, anim === 'death');

      const restarted = anim === lastAnim && p + 0.25 < lastProgress;
      lastAnim = anim;
      lastProgress = p;

      if (anim === 'throne_idle' || anim === 'idle') {
        skel.play('Idle', { loop: true, fade: 0.14 });
      } else if (anim === 'glide') {
        skel.play('Walk', { loop: true, fade: 0.12, timeScale: 1.15 });
      } else if (anim === 'windup') {
        skel.play('Attack', { loop: false, fade: 0.1, timeScale: 0.42, forceRestart: restarted });
      } else if (anim === 'cleave' || anim === 'thrust') {
        skel.play('Attack', { loop: false, fade: 0.09, timeScale: 1.25, forceRestart: restarted });
      } else if (anim === 'slam') {
        skel.play('Slam', { loop: false, fade: 0.1, timeScale: 1.15, forceRestart: restarted });
      } else if (anim === 'decree' || anim === 'roar') {
        skel.play('Decree', { loop: false, fade: 0.12, timeScale: 1.0, forceRestart: restarted });
      } else if (anim === 'stagger') {
        skel.play('Stagger', { loop: true, fade: 0.12 });
      } else if (anim === 'hurt') {
        skel.play('Hit', { loop: false, fade: 0.08, timeScale: 1.05, forceRestart: restarted });
      } else if (anim === 'death') {
        skel.play('Death', { loop: false, fade: 0.14, timeScale: 1.0 });
      }

      skel.update(dt);

      // Sovereign float hover during Decree/Roar/Phase 2+ & slam leap arc
      const liftY =
        anim === 'slam'
          ? Math.sin(p * Math.PI) * 0.85
          : anim === 'decree' || anim === 'roar'
            ? 0.45 + Math.sin(time * 4.5) * 0.12
            : anim === 'death'
              ? 0
              : phase >= 2
                ? 0.16 + Math.sin(time * 2.2) * 0.08
                : 0;
      modelWrap.position.y = damp(modelWrap.position.y, liftY, 10, dt);

      const dissScale = Math.max(0.001, 1 - dissolve * 0.94);
      const punch = 1 + hf * 0.045;
      modelWrap.scale.setScalar(dissScale * punch);

      const phaseBoost = phase === 3 ? 0.85 : phase === 2 ? 0.45 : 0.15;
      const phaseTint = phase === 3 ? phase3Tint : phase === 2 ? phase2Tint : null;
      skel.applyEmissiveEffects(hf, phaseBoost, phaseTint);
    };

    const dispose = (): void => {
      skel.dispose();
      for (const g of geos) g.dispose();
      for (const m of localMats) m.dispose();
    };

    return {
      group,
      setParryGlint,
      setTelegraph,
      showSlashArc,
      setHitFlash,
      update,
      dispose,
    };
  }

  // --- GRACEFUL PROCEDURAL FALLBACK (only used if sultan.glb failed to load) ---
  const hitFlashMat = new MeshBasicNodeMaterial({
    color: 0xffebb8,
    transparent: true,
    opacity: 0.42,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  localMats.push(hitFlashMat);

  const bodyRoot = new Group();
  bodyRoot.position.y = 1.72;
  group.add(bodyRoot);

  const hitAura = new Mesh(trackGeo(new SphereGeometry(1.15, 10, 8)), hitFlashMat);
  hitAura.position.y = 0.45;
  hitAura.visible = false;
  bodyRoot.add(hitAura);

  const cuirass = new Mesh(
    trackGeo(new CylinderGeometry(0.56, 0.38, 1.15, 8)),
    materials.bossArmor
  );
  cuirass.position.y = 0.56;
  bodyRoot.add(cuirass);

  const leftWing = new Mesh(trackGeo(createBossWingGeo(-1)), materials.bossWings);
  leftWing.position.set(-0.36, 0.92, -0.32);
  bodyRoot.add(leftWing);

  const rightWing = new Mesh(trackGeo(createBossWingGeo(1)), materials.bossWings);
  rightWing.position.set(0.36, 0.92, -0.32);
  bodyRoot.add(rightWing);

  const crownRing = new Mesh(
    trackGeo(new TorusGeometry(0.46, 0.042, 6, 20)),
    materials.gildedBrass
  );
  crownRing.position.y = 1.86;
  crownRing.rotation.x = Math.PI * 0.5;
  bodyRoot.add(crownRing);

  const glaiveBlade = new Mesh(trackGeo(createCrescentGlaiveGeo(1.15)), materials.eclipseBlade);
  glaiveBlade.position.set(0.85, 1.35, 0.45);
  bodyRoot.add(glaiveBlade);

  const update = (dt: number, time: number, state: BossVisualState): void => {
    const anim = state.anim;
    const p = clamp(state.animProgress ?? 0, 0, 1);
    const hf = Math.max(localHitFlash, state.hitFlash ?? 0);
    localHitFlash = Math.max(0, localHitFlash - dt * 5);
    const dissolve = clamp(state.dissolve ?? 0, 0, 1);

    if (parryGlint.visible) parryGlint.rotation.z += dt * 8.2;
    updateAstralBlades(dt, time, state.phase, anim === 'death');
    hitAura.visible = hf > 0.04;
    crownRing.rotation.z = time * (state.phase === 3 ? 2.4 : 1.0);

    const bodyY =
      anim === 'death'
        ? lerp(1.72, 0.35, Math.max(p, dissolve))
        : anim === 'stagger'
          ? 1.24
          : 1.72 + Math.sin(time * 1.8) * 0.12;
    bodyRoot.position.y = damp(bodyRoot.position.y, bodyY, 10, dt);
    bodyRoot.rotation.x = damp(
      bodyRoot.rotation.x,
      anim === 'death' ? -Math.PI * 0.46 : anim === 'stagger' ? 0.36 : 0,
      10,
      dt
    );
    bodyRoot.scale.setScalar(Math.max(0.001, 1 - dissolve * 0.94) * (1 + hf * 0.045));
  };

  const dispose = (): void => {
    for (const g of geos) g.dispose();
    for (const m of localMats) m.dispose();
  };

  return {
    group,
    setParryGlint,
    setTelegraph,
    showSlashArc,
    setHitFlash,
    update,
    dispose,
  };
}
