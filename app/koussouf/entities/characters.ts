import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicNodeMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  PointLight,
  Shape,
  SphereGeometry,
  TorusGeometry,
} from 'three/webgpu';
import type { KoussoufMaterialLibrary } from '../engine/materials';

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

/**
 * 8-point Moroccan Rub el Hizb star geometry (2 overlapping squares extruded thinly).
 */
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

/**
 * Gently curved Eclipse Fang odachi blade rising along +Y with sharp tip.
 */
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

/**
 * Colossal solar crescent blade for Sultan Al-Ghamam's Eclipse Glaive.
 */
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

/**
 * Sculpted sweeping cloak plane with UVs preserved (v=1 at collar, v=0 at ash-dissolve hem).
 */
function createMantleGeo(width: number, height: number): PlaneGeometry {
  const geo = new PlaneGeometry(width, height, 8, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // vNorm: 0 at top collar, 1 at bottom tattered hem
    const vNorm = clamp(0.5 - y / height, 0, 1);
    const flare = 0.56 + vNorm * 0.72;
    const archCurve = Math.cos((x / (width * 0.5)) * Math.PI * 0.5);
    const zBack = -vNorm * 0.34 - (1 - archCurve) * 0.14 * (1 - vNorm * 0.4);
    pos.setXYZ(i, x * flare, y - height * 0.5, zBack);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sweeping sovereign shadow wing plane for Sultan Al-Ghamam (`side: -1 | 1`).
 */
function createBossWingGeo(side: -1 | 1): PlaneGeometry {
  const geo = new PlaneGeometry(2.35, 1.55, 10, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    // u: 0 at shoulder root, 1 at outer wingtip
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
 * 3D sweeping crescent slash ribbon arc around the character's forward +Z plane,
 * with polar UVs (u: 0..1 along the arc sweep, v: 0 inner -> 1 outer leading blade edge)
 * tailored for TSL `slashRibbon`.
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
    // Angle = 0 points straight along +Z; sweeps left-to-right across the forward strike zone
    const a = startAngle + t * sweepAngle;
    const sinA = Math.sin(a);
    const cosA = Math.cos(a);
    // Taper ribbon width at tail & tip for a sleek crescent silhouette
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
 * Crisp 8-point golden Parry-Glint star flare using crossed quads tailored for
 * TSL `telegraphParryGlint` so it pops unmistakably from any camera angle.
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

/**
 * Grounded contact shadow disc beneath every character/enemy/boss.
 */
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
// 1. TARIQ — PROTAGONIST RIG (~1.95m, Obsidian-Gold Shadow Knight)
// =============================================================================
export function createTariqRig(materials: KoussoufMaterialLibrary): TariqRig {
  const group = new Group();
  group.name = 'TariqRig';

  const geos: BufferGeometry[] = [];
  const localMats: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  // Dedicated per-hero glowing emissive accent material (eye glint + 8-point oath core)
  const oathGlowMat = new MeshBasicNodeMaterial({
    color: 0xffc663,
    transparent: true,
    opacity: 0.96,
  });
  localMats.push(oathGlowMat);

  const eyeGlowMat = new MeshBasicNodeMaterial({
    color: 0xffe8a8,
  });
  localMats.push(eyeGlowMat);

  const lanternGlowMat = new MeshBasicNodeMaterial({
    color: 0xffb347,
  });
  localMats.push(lanternGlowMat);

  const hitFlashMat = new MeshBasicNodeMaterial({
    color: 0xfff0d0,
    transparent: true,
    opacity: 0.45,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  localMats.push(hitFlashMat);

  // Contact shadow
  group.add(createContactShadow(materials, trackGeo, 0.92));

  // Root body pivot for vertical bob, crouch, blink stretch, death fall
  const bodyRoot = new Group();
  bodyRoot.position.y = 0.98;
  group.add(bodyRoot);

  // Hit-flash aura shell (cheap, zero material cloning!)
  const hitAura = new Mesh(trackGeo(new SphereGeometry(0.62, 10, 8)), hitFlashMat);
  hitAura.position.y = 0.25;
  hitAura.scale.set(0.85, 1.45, 0.75);
  hitAura.visible = false;
  bodyRoot.add(hitAura);

  // --- PELVIS & HIP TASSETS ---
  const pelvis = new Mesh(trackGeo(new BoxGeometry(0.38, 0.18, 0.24)), materials.heroArmor);
  bodyRoot.add(pelvis);

  const belt = new Mesh(trackGeo(new BoxGeometry(0.42, 0.08, 0.27)), materials.gildedBrass);
  belt.position.y = 0.04;
  bodyRoot.add(belt);

  const frontTasset = new Mesh(trackGeo(new BoxGeometry(0.22, 0.46, 0.04)), materials.heroArmor);
  frontTasset.position.set(0, -0.26, 0.13);
  frontTasset.rotation.x = -0.08;
  bodyRoot.add(frontTasset);

  // Hip Brass Fanous Lantern (left hip) + subtle warm PointLight
  const lanternGroup = new Group();
  lanternGroup.position.set(-0.26, -0.06, 0.06);
  const lanternCage = new Mesh(
    trackGeo(new CylinderGeometry(0.055, 0.045, 0.17, 6)),
    materials.gildedBrass
  );
  lanternGroup.add(lanternCage);
  const lanternCore = new Mesh(trackGeo(new OctahedronGeometry(0.036, 0)), lanternGlowMat);
  lanternGroup.add(lanternCore);
  const lanternLight = new PointLight(0xffb44c, 1.45, 9.5, 1.8);
  lanternLight.position.set(0, 0.05, 0.12);
  lanternGroup.add(lanternLight);
  bodyRoot.add(lanternGroup);

  // --- ARTICULATED LEGS ---
  const buildLeg = (side: -1 | 1) => {
    const hip = new Group();
    hip.position.set(side * 0.13, -0.06, 0);
    const thigh = new Mesh(
      trackGeo(new CylinderGeometry(0.085, 0.068, 0.46, 8)),
      materials.heroArmor
    );
    thigh.position.y = -0.22;
    hip.add(thigh);

    const knee = new Group();
    knee.position.y = -0.45;
    hip.add(knee);

    const shin = new Mesh(
      trackGeo(new CylinderGeometry(0.068, 0.052, 0.46, 8)),
      materials.heroArmor
    );
    shin.position.y = -0.22;
    knee.add(shin);

    const greaveTrim = new Mesh(
      trackGeo(new BoxGeometry(0.05, 0.34, 0.06)),
      materials.gildedBrass
    );
    greaveTrim.position.set(0, -0.2, 0.055);
    knee.add(greaveTrim);

    const boot = new Mesh(trackGeo(new BoxGeometry(0.11, 0.09, 0.24)), materials.heroArmor);
    boot.position.set(0, -0.45, 0.05);
    knee.add(boot);

    bodyRoot.add(hip);
    return { hip, knee };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // --- TORSO, CUIRASS, 8-POINT STAR CORE & ASYMMETRICAL PAULDRONS ---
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

  // Gilded Moroccan chest harness ribs
  const chestPlate = new Mesh(trackGeo(new BoxGeometry(0.34, 0.24, 0.22)), materials.gildedBrass);
  chestPlate.position.set(0, 0.36, 0.06);
  torso.add(chestPlate);

  // Glowing 8-point Moroccan Star Core embedded in cuirass
  const starCore = new Mesh(trackGeo(createMoroccanStarGeo(0.11, 0.062, 0.03)), oathGlowMat);
  starCore.position.set(0, 0.36, 0.18);
  torso.add(starCore);

  // Asymmetrical Left Pauldron (tall sweeping obsidian-gold crescent layered guard)
  const leftPauldron = new Group();
  leftPauldron.position.set(-0.31, 0.5, 0);
  const lpMain = new Mesh(
    trackGeo(new SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    materials.heroArmor
  );
  lpMain.scale.set(1.25, 1.1, 1.15);
  lpMain.rotation.z = 0.42;
  leftPauldron.add(lpMain);
  const lpUpper = new Mesh(trackGeo(new ConeGeometry(0.14, 0.24, 6)), materials.gildedBrass);
  lpUpper.position.set(-0.07, 0.15, -0.02);
  lpUpper.rotation.z = 0.55;
  leftPauldron.add(lpUpper);
  torso.add(leftPauldron);

  // Asymmetrical Right Pauldron (sleek agile combat shoulder)
  const rightPauldron = new Mesh(
    trackGeo(new SphereGeometry(0.14, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    materials.heroArmor
  );
  rightPauldron.position.set(0.28, 0.48, 0);
  rightPauldron.rotation.z = -0.38;
  torso.add(rightPauldron);

  // --- GPU VERTEX-ANIMATED ASH-DISSOLVING SHADOW MANTLE (heroCloak) ---
  const cloakMesh = new Mesh(trackGeo(createMantleGeo(0.92, 1.46)), materials.heroCloak);
  cloakMesh.position.set(0, 0.54, -0.14);
  torso.add(cloakMesh);

  // --- FLOATING COUNTER-ROTATING BRASS ASTROLABE HALO (behind left shoulder) ---
  const haloPivot = new Group();
  haloPivot.position.set(-0.36, 0.64, -0.26);
  haloPivot.rotation.set(0.18, -0.32, 0.22);
  torso.add(haloPivot);

  const haloOuter = new Mesh(
    trackGeo(new TorusGeometry(0.34, 0.018, 6, 28)),
    materials.gildedBrass
  );
  haloPivot.add(haloOuter);

  const haloInner = new Mesh(
    trackGeo(new TorusGeometry(0.22, 0.015, 6, 22)),
    materials.gildedBrass
  );
  haloPivot.add(haloInner);

  const haloStarGem = new Mesh(trackGeo(new OctahedronGeometry(0.065, 0)), oathGlowMat);
  haloPivot.add(haloStarGem);

  // --- HEAD, POINTED HOOD, DARK CRESCENT HALF-MASK & EYE GLINT ---
  const headGroup = new Group();
  headGroup.position.set(0, 0.6, 0.01);
  torso.add(headGroup);

  const skull = new Mesh(trackGeo(new SphereGeometry(0.13, 10, 10)), materials.heroArmor);
  skull.position.y = 0.13;
  headGroup.add(skull);

  // Pointed Moroccan dark-fantasy hood shell
  const hood = new Mesh(trackGeo(new ConeGeometry(0.205, 0.36, 8)), materials.heroCloak);
  hood.position.set(0, 0.2, -0.04);
  hood.rotation.x = -0.24;
  headGroup.add(hood);

  // Dark crescent half-mask across lower face with gold bridge trim
  const halfMask = new Mesh(
    trackGeo(new CylinderGeometry(0.135, 0.115, 0.11, 8, 1, false, -Math.PI * 0.45, Math.PI * 0.9)),
    materials.heroArmor
  );
  halfMask.position.set(0, 0.095, 0.025);
  headGroup.add(halfMask);

  const maskTrim = new Mesh(trackGeo(new BoxGeometry(0.16, 0.018, 0.04)), materials.gildedBrass);
  maskTrim.position.set(0, 0.145, 0.125);
  headGroup.add(maskTrim);

  // Bright pale-gold razor eye glints
  const eyeGeo = trackGeo(new BoxGeometry(0.048, 0.016, 0.015));
  const leftEye = new Mesh(eyeGeo, eyeGlowMat);
  leftEye.position.set(-0.046, 0.165, 0.128);
  leftEye.rotation.z = -0.14;
  headGroup.add(leftEye);
  const rightEye = new Mesh(eyeGeo, eyeGlowMat);
  rightEye.position.set(0.046, 0.165, 0.128);
  rightEye.rotation.z = 0.14;
  headGroup.add(rightEye);

  // --- LEFT & RIGHT ARMS ---
  const buildArm = (side: -1 | 1) => {
    const shoulder = new Group();
    shoulder.position.set(side * 0.27, 0.46, 0);
    const upper = new Mesh(
      trackGeo(new CylinderGeometry(0.062, 0.052, 0.34, 8)),
      materials.heroArmor
    );
    upper.position.y = -0.16;
    shoulder.add(upper);

    const elbow = new Group();
    elbow.position.y = -0.33;
    shoulder.add(elbow);

    const forearm = new Mesh(
      trackGeo(new CylinderGeometry(0.056, 0.046, 0.32, 8)),
      materials.heroArmor
    );
    forearm.position.y = -0.15;
    elbow.add(forearm);

    const vambrace = new Mesh(
      trackGeo(new BoxGeometry(0.075, 0.2, 0.075)),
      materials.gildedBrass
    );
    vambrace.position.set(0, -0.16, 0.025);
    elbow.add(vambrace);

    const hand = new Group();
    hand.position.y = -0.32;
    elbow.add(hand);

    torso.add(shoulder);
    return { shoulder, elbow, hand };
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // --- ECLIPSE FANG ODACHI (Right Hand) ---
  const swordPivot = new Group();
  swordPivot.rotation.set(Math.PI * 0.46, 0, 0);
  rightArm.hand.add(swordPivot);

  const hilt = new Mesh(
    trackGeo(new CylinderGeometry(0.022, 0.024, 0.34, 6)),
    materials.heroArmor
  );
  hilt.position.y = -0.12;
  swordPivot.add(hilt);

  const guard = new Mesh(
    trackGeo(createMoroccanStarGeo(0.11, 0.065, 0.025)),
    materials.gildedBrass
  );
  guard.rotation.x = Math.PI * 0.5;
  guard.position.y = 0.05;
  swordPivot.add(guard);

  const bladeMesh = new Mesh(
    trackGeo(createCurvedOdachiGeo(1.42, 0.075)),
    materials.eclipseBlade
  );
  bladeMesh.position.y = 0.06;
  swordPivot.add(bladeMesh);

  // --- 3D DYNAMIC SLASH RIBBON ARC ---
  const slashPivot = new Group();
  slashPivot.position.set(0, 1.18, 0.22);
  group.add(slashPivot);

  const slashMesh = new Mesh(
    trackGeo(createSlashRibbonGeo(1.05, 2.35)),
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
    const s = scale * (0.85 + fade * 0.32);
    slashMesh.scale.set(s, 1, s);

    if (comboIndex === 0) {
      // Right-to-left diagonal slash
      slashPivot.rotation.set(0.28, -0.4 + progress * 1.45, -0.32);
    } else if (comboIndex === 1) {
      // Left-to-right upward reverse slash
      slashPivot.rotation.set(-0.22, 0.7 - progress * 1.65, 0.36);
    } else if (comboIndex === 2) {
      // Heavy 3rd-hit overhead crescent cleave
      slashPivot.rotation.set(0.45, -0.8 + progress * 2.1, -0.62);
    } else {
      // Riposte / Nova sweeping 360 flare
      slashPivot.rotation.set(0.08, progress * Math.PI * 2, 0.12);
    }
  };

  const setOathColor = (hex: number): void => {
    oathGlowMat.color.setHex(hex);
  };

  // --- PROCEDURAL ANIMATION STATE MACHINE ---
  let activeOathHex = 0xffc663;
  const targetColor = new Color(activeOathHex);

  const update = (dt: number, time: number, state: TariqVisualState): void => {
    const anim = state.anim;
    const p = clamp(state.animProgress ?? 0, 0, 1);
    const speedNorm = clamp(state.moveSpeed ?? 0, 0, 1);
    const astral = clamp(state.astralCharge ?? 0, 0, 1);
    const bladeLvl = clamp(state.bladeLevel ?? 1, 1, 5);
    const astralLvl = clamp(state.astralLevel ?? 1, 1, 5);

    if (state.oathColor !== undefined && state.oathColor !== activeOathHex) {
      activeOathHex = state.oathColor;
      targetColor.setHex(activeOathHex);
    }
    oathGlowMat.color.lerp(targetColor, 1 - Math.exp(-Math.min(dt, 0.1) * 6));

    // Visual upgrade scaling: blade length/thickness & astrolabe halo aura
    const bladeLenScale = 1 + (bladeLvl - 1) * 0.065;
    bladeMesh.scale.set(1 + (bladeLvl - 1) * 0.04, bladeLenScale, 1);

    const haloSpin = 0.65 + astral * 3.4 + (astralLvl - 1) * 0.35;
    haloOuter.rotation.z += dt * haloSpin;
    haloInner.rotation.z -= dt * haloSpin * 1.45;
    haloInner.rotation.x = Math.sin(time * 2.1) * 0.32;
    const haloScale = 0.92 + astral * 0.28 + (astralLvl - 1) * 0.07;
    haloPivot.scale.setScalar(haloScale);
    haloPivot.position.y = 0.64 + Math.sin(time * 2.6) * 0.04;
    haloStarGem.rotation.y = time * (2.0 + astral * 4.0);
    haloStarGem.scale.setScalar(0.85 + astral * 0.55 + Math.sin(time * 6) * 0.08);

    // Lantern subtle sway & warm pulse
    lanternGroup.rotation.z = Math.sin(time * 3.5) * 0.12;
    lanternLight.intensity = 1.3 + Math.sin(time * 7.2) * 0.22 + astral * 0.45;

    // Hit flash shell
    const hf = state.hitFlash ?? 0;
    hitAura.visible = hf > 0.04;
    if (hitAura.visible) {
      hitAura.scale.setScalar(0.95 + hf * 0.25);
    }

    // Target joint angles
    let bodyY = 0.98;
    let bodyPitch = 0;
    let bodyRoll = 0;
    let torsoYaw = 0;
    let torsoPitch = 0;
    let lLegX = 0;
    let rLegX = 0;
    let lKneeX = 0.06;
    let rKneeX = 0.06;
    let lArmX = 0.12;
    let lArmZ = -0.16;
    let lElbowX = -0.35;
    let rArmX = 0.2;
    let rArmY = 0;
    let rArmZ = 0.18;
    let rElbowX = -0.42;
    let swordPitch = Math.PI * 0.46;
    let swordRoll = 0;
    let scaleY = 1;
    let scaleXZ = 1;

    if (anim === 'idle') {
      const breathe = Math.sin(time * 2.4);
      bodyY = 0.98 + breathe * 0.018;
      torsoYaw = -0.18;
      torsoPitch = 0.04;
      rArmX = 0.28 + breathe * 0.04;
      rArmZ = 0.22;
      rElbowX = -0.35;
      lArmX = 0.18 - breathe * 0.03;
      lArmZ = -0.2;
      lElbowX = -0.52;
      swordPitch = Math.PI * 0.58;
    } else if (anim === 'walk' || anim === 'sprint') {
      const isSprint = anim === 'sprint';
      const freq = isSprint ? 12.2 : 8.2;
      const amp = (isSprint ? 0.78 : 0.48) * Math.max(0.45, speedNorm);
      const cyc = time * freq;
      bodyY = 0.96 + Math.abs(Math.sin(cyc)) * (isSprint ? 0.08 : 0.045) - (isSprint ? 0.05 : 0);
      torsoPitch = isSprint ? 0.26 : 0.11;
      torsoYaw = Math.sin(cyc) * 0.14;
      lLegX = Math.sin(cyc) * amp;
      rLegX = -Math.sin(cyc) * amp;
      lKneeX = Math.max(0.08, -Math.cos(cyc) * amp * 0.9);
      rKneeX = Math.max(0.08, Math.cos(cyc) * amp * 0.9);
      lArmX = -Math.sin(cyc) * amp * 0.75;
      lElbowX = isSprint ? -1.1 : -0.55;
      // Trail odachi low and sleek during sprint
      rArmX = isSprint ? 0.55 : 0.32 + Math.sin(cyc) * 0.22;
      rArmZ = isSprint ? 0.42 : 0.24;
      rElbowX = isSprint ? -0.22 : -0.35;
      swordPitch = isSprint ? Math.PI * 0.72 : Math.PI * 0.58;
    } else if (anim === 'slash1') {
      const swing = Math.sin(Math.min(1, p * 1.35) * Math.PI * 0.5);
      bodyY = 0.92;
      torsoPitch = 0.18;
      torsoYaw = lerp(-0.95, 1.05, swing);
      rArmX = lerp(-0.85, -1.25, swing);
      rArmY = lerp(-0.6, 1.15, swing);
      rArmZ = lerp(0.85, -0.45, swing);
      rElbowX = -0.2;
      lArmX = 0.35;
      lArmZ = -0.55;
      lLegX = -0.32;
      rLegX = 0.38;
      swordPitch = Math.PI * 0.48;
      swordRoll = -0.45;
    } else if (anim === 'slash2') {
      const swing = Math.sin(Math.min(1, p * 1.35) * Math.PI * 0.5);
      bodyY = 0.93;
      torsoPitch = 0.16;
      torsoYaw = lerp(1.0, -1.05, swing);
      rArmX = lerp(-0.55, -1.55, swing);
      rArmY = lerp(1.0, -0.95, swing);
      rArmZ = lerp(-0.35, 0.95, swing);
      rElbowX = -0.18;
      lArmX = -0.35;
      lArmZ = -0.48;
      lLegX = 0.36;
      rLegX = -0.28;
      swordPitch = Math.PI * 0.42;
      swordRoll = 0.55;
    } else if (anim === 'slash3' || anim === 'riposte') {
      const wind = p < 0.35 ? p / 0.35 : 1;
      const strike = p >= 0.35 ? clamp((p - 0.35) / 0.45, 0, 1) : 0;
      bodyY = 0.98 + (anim === 'riposte' ? Math.sin(p * Math.PI) * 0.22 : 0) - strike * 0.14;
      torsoPitch = lerp(-0.22, 0.38, strike);
      torsoYaw = lerp(-0.55, 0.88, strike);
      rArmX = lerp(-2.45 * wind, 0.35, strike);
      rArmZ = lerp(0.45, -0.15, strike);
      rElbowX = lerp(-0.45, -0.12, strike);
      lArmX = lerp(-1.6 * wind, 0.55, strike);
      lArmZ = -0.4;
      lLegX = -0.42 * strike;
      rLegX = 0.48 * strike;
      swordPitch = lerp(Math.PI * 0.2, Math.PI * 0.62, strike);
    } else if (anim === 'deflect' || state.guarding) {
      // Crisp Sekiro diagonal blade guard across chest
      bodyY = 0.9;
      torsoPitch = 0.12;
      torsoYaw = -0.45;
      rArmX = -1.28;
      rArmY = 0.55;
      rArmZ = -0.25;
      rElbowX = -0.95;
      lArmX = -1.15;
      lArmZ = 0.25;
      lElbowX = -0.9;
      swordPitch = Math.PI * 0.15;
      swordRoll = 0.82;
      lLegX = -0.25;
      rLegX = 0.25;
    } else if (anim === 'blink') {
      // Sleek shadow-dash forward blur posture
      bodyY = 0.86;
      torsoPitch = 0.55;
      scaleXZ = 0.72;
      scaleY = 1.12;
      lArmX = 0.95;
      rArmX = 1.05;
      rArmZ = 0.35;
      lLegX = -0.55;
      rLegX = 0.65;
      swordPitch = Math.PI * 0.78;
    } else if (anim === 'nova') {
      // Qaws Al-Nar ground slam
      const slam = clamp(p * 1.6, 0, 1);
      bodyY = 0.98 + Math.sin(p * Math.PI) * 0.45 - slam * 0.22;
      torsoPitch = lerp(-0.25, 0.48, slam);
      rArmX = lerp(-2.5, 0.45, slam);
      lArmX = lerp(-2.1, 0.35, slam);
      swordPitch = Math.PI * 0.55;
    } else if (anim === 'spears') {
      // Rmah L-Koussouf astral spear volley cast
      bodyY = 1.06;
      torsoPitch = -0.12;
      torsoYaw = -0.35;
      lArmX = -1.65;
      lArmZ = -0.28;
      lElbowX = -0.15;
      rArmX = 0.38;
      rArmZ = 0.42;
    } else if (anim === 'ultimate') {
      // Lailat L-Koussouf hovering eclipse ascension
      bodyY = 1.38 + Math.sin(p * Math.PI) * 0.55;
      torsoPitch = -0.22;
      lArmX = -2.05;
      lArmZ = -0.85;
      rArmX = -2.05;
      rArmZ = 0.85;
      lLegX = 0.25;
      rLegX = -0.22;
      swordPitch = Math.PI * 0.12;
    } else if (anim === 'hurt') {
      bodyY = 0.92;
      torsoPitch = -0.32;
      bodyRoll = Math.sin(p * Math.PI) * 0.18;
      lArmX = -0.5;
      rArmX = -0.3;
    } else if (anim === 'death') {
      const fall = clamp(p * 1.2, 0, 1);
      bodyY = lerp(0.95, 0.24, fall);
      bodyPitch = lerp(0, -Math.PI * 0.48, fall);
      lArmX = -0.6;
      rArmX = -0.4;
    }

    const spd = anim === 'slash1' || anim === 'slash2' || anim === 'slash3' || anim === 'blink' ? 24 : 14;
    bodyRoot.position.y = damp(bodyRoot.position.y, bodyY, spd, dt);
    bodyRoot.rotation.x = damp(bodyRoot.rotation.x, bodyPitch, spd, dt);
    bodyRoot.rotation.z = damp(bodyRoot.rotation.z, bodyRoll, spd, dt);
    bodyRoot.scale.set(
      damp(bodyRoot.scale.x, scaleXZ, spd, dt),
      damp(bodyRoot.scale.y, scaleY, spd, dt),
      damp(bodyRoot.scale.z, scaleXZ, spd, dt)
    );

    torso.rotation.y = damp(torso.rotation.y, torsoYaw, spd, dt);
    torso.rotation.x = damp(torso.rotation.x, torsoPitch, spd, dt);

    leftLeg.hip.rotation.x = damp(leftLeg.hip.rotation.x, lLegX, spd, dt);
    rightLeg.hip.rotation.x = damp(rightLeg.hip.rotation.x, rLegX, spd, dt);
    leftLeg.knee.rotation.x = damp(leftLeg.knee.rotation.x, lKneeX, spd, dt);
    rightLeg.knee.rotation.x = damp(rightLeg.knee.rotation.x, rKneeX, spd, dt);

    leftArm.shoulder.rotation.x = damp(leftArm.shoulder.rotation.x, lArmX, spd, dt);
    leftArm.shoulder.rotation.z = damp(leftArm.shoulder.rotation.z, lArmZ, spd, dt);
    leftArm.elbow.rotation.x = damp(leftArm.elbow.rotation.x, lElbowX, spd, dt);

    rightArm.shoulder.rotation.x = damp(rightArm.shoulder.rotation.x, rArmX, spd, dt);
    rightArm.shoulder.rotation.y = damp(rightArm.shoulder.rotation.y, rArmY, spd, dt);
    rightArm.shoulder.rotation.z = damp(rightArm.shoulder.rotation.z, rArmZ, spd, dt);
    rightArm.elbow.rotation.x = damp(rightArm.elbow.rotation.x, rElbowX, spd, dt);

    swordPivot.rotation.x = damp(swordPivot.rotation.x, swordPitch, spd, dt);
    swordPivot.rotation.z = damp(swordPivot.rotation.z, swordRoll, spd, dt);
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
// 2. ENEMY RIGS — STALKER / SENTINEL / WEAVER
// =============================================================================
export function createEnemyRig(
  type: EnemyType,
  materials: KoussoufMaterialLibrary
): EnemyRig {
  const group = new Group();
  group.name = `EnemyRig_${type}`;

  const geos: BufferGeometry[] = [];
  const localMats: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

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

  // Grounded contact shadow
  const shadowRadius = type === 'sentinel' ? 1.38 : type === 'weaver' ? 0.95 : 0.85;
  group.add(createContactShadow(materials, trackGeo, shadowRadius));

  // Built-in 3D Moroccan Star Ground Telegraph (dedicated TSL expanding star shader)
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
    type === 'sentinel' ? 0.52 : 0.36
  );
  parryGlint.position.set(0, type === 'sentinel' ? 1.85 : 1.35, 0.55);
  group.add(parryGlint);

  // Main articulated body container
  const bodyRoot = new Group();
  group.add(bodyRoot);

  // Hit-flash shell
  const hitAura = new Mesh(trackGeo(new SphereGeometry(0.68, 8, 8)), hitFlashMat);
  hitAura.position.y = type === 'sentinel' ? 1.3 : 1.05;
  hitAura.scale.setScalar(type === 'sentinel' ? 1.35 : 0.95);
  hitAura.visible = false;
  bodyRoot.add(hitAura);

  // Archetype-specific parts references for animation
  const torso = new Group();
  bodyRoot.add(torso);
  const leftArm = new Group();
  const rightArm = new Group();
  const leftLeg = new Group();
  const rightLeg = new Group();
  let shieldMesh: Mesh | null = null;
  let haloCrown: Group | null = null;
  const weaverRings: Mesh[] = [];
  let shieldBroken = false;

  if (type === 'stalker') {
    // --- RAMAD STALKER (~1.7m hunched obsidian wraith with glowing rune mask & twin claws) ---
    bodyRoot.position.y = 0.78;
    torso.position.y = 0.1;

    const spine = new Mesh(
      trackGeo(new CylinderGeometry(0.18, 0.11, 0.62, 7)),
      materials.enemyObsidian
    );
    spine.position.y = 0.28;
    spine.rotation.x = 0.38;
    torso.add(spine);

    // Jagged obsidian back spikes
    for (let i = 0; i < 3; i++) {
      const spike = new Mesh(trackGeo(new ConeGeometry(0.05, 0.24, 5)), materials.enemyObsidian);
      spike.position.set(0, 0.2 + i * 0.16, -0.14 - i * 0.02);
      spike.rotation.x = -0.85;
      torso.add(spike);
    }

    // Eerie dark mask with glowing golden rune
    const head = new Mesh(trackGeo(new OctahedronGeometry(0.16, 1)), materials.enemyObsidian);
    head.scale.set(0.85, 1.15, 0.95);
    head.position.set(0, 0.64, 0.24);
    torso.add(head);

    const runeMask = new Mesh(trackGeo(createMoroccanStarGeo(0.095, 0.04, 0.015)), runeGlowMat);
    runeMask.position.set(0, 0.64, 0.37);
    torso.add(runeMask);

    // Gaunt limbs + twin curved molten claws
    for (const [side, armPivot] of [
      [-1, leftArm],
      [1, rightArm],
    ] as const) {
      armPivot.position.set(side * 0.26, 0.48, 0.12);
      const limb = new Mesh(
        trackGeo(new CylinderGeometry(0.048, 0.036, 0.68, 6)),
        materials.enemyObsidian
      );
      limb.position.y = -0.32;
      armPivot.add(limb);

      // Twin molten claws
      for (const cOffset of [-0.045, 0.045]) {
        const claw = new Mesh(trackGeo(createCurvedOdachiGeo(0.46, 0.04)), materials.eclipseBlade);
        claw.position.set(cOffset, -0.64, 0.04);
        claw.rotation.x = Math.PI * 0.72;
        armPivot.add(claw);
      }
      torso.add(armPivot);
    }

    for (const [side, legPivot] of [
      [-1, leftLeg],
      [1, rightLeg],
    ] as const) {
      legPivot.position.set(side * 0.14, 0, 0);
      const legMesh = new Mesh(
        trackGeo(new CylinderGeometry(0.06, 0.04, 0.78, 6)),
        materials.enemyObsidian
      );
      legMesh.position.y = -0.39;
      legPivot.add(legMesh);
      bodyRoot.add(legPivot);
    }
  } else if (type === 'sentinel') {
    // --- HARIS AL-NHAS (~2.5m headless brass-and-obsidian colossus + 8-point shield + molten halberd) ---
    bodyRoot.position.y = 1.16;
    torso.position.y = 0.12;

    const chest = new Mesh(
      trackGeo(new CylinderGeometry(0.46, 0.32, 0.92, 8)),
      materials.enemyBrass
    );
    chest.scale.set(1.15, 1, 0.82);
    chest.position.y = 0.48;
    torso.add(chest);

    const chestObsidian = new Mesh(
      trackGeo(new BoxGeometry(0.55, 0.52, 0.42)),
      materials.enemyObsidian
    );
    chestObsidian.position.set(0, 0.54, 0.06);
    torso.add(chestObsidian);

    // Massive broad pauldrons
    for (const side of [-1, 1]) {
      const p = new Mesh(trackGeo(new IcosahedronGeometry(0.28, 0)), materials.enemyBrass);
      p.position.set(side * 0.56, 0.82, 0);
      p.scale.set(1.15, 0.95, 1.05);
      torso.add(p);
    }

    // Headless glowing neck well + floating rotating gold halo-crown
    const neckVoid = new Mesh(trackGeo(new OctahedronGeometry(0.14, 0)), runeGlowMat);
    neckVoid.position.set(0, 1.08, 0);
    torso.add(neckVoid);

    haloCrown = new Group();
    haloCrown.position.set(0, 1.24, 0);
    const crownRing = new Mesh(
      trackGeo(new TorusGeometry(0.32, 0.036, 6, 16)),
      materials.gildedBrass
    );
    crownRing.rotation.x = Math.PI * 0.5;
    haloCrown.add(crownRing);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const spire = new Mesh(trackGeo(new ConeGeometry(0.055, 0.22, 4)), materials.gildedBrass);
      spire.position.set(Math.cos(a) * 0.32, 0.1, Math.sin(a) * 0.32);
      haloCrown.add(spire);
    }
    torso.add(haloCrown);

    // Left Arm + Heavy 8-Point Moroccan Star Tower Shield
    leftArm.position.set(-0.56, 0.72, 0.05);
    const lLimb = new Mesh(
      trackGeo(new CylinderGeometry(0.11, 0.09, 0.85, 8)),
      materials.enemyObsidian
    );
    lLimb.position.y = -0.4;
    leftArm.add(lLimb);

    shieldMesh = new Mesh(
      trackGeo(createMoroccanStarGeo(0.78, 0.54, 0.11)),
      materials.enemyBrass
    );
    shieldMesh.position.set(-0.14, -0.45, 0.26);
    shieldMesh.scale.set(0.95, 1.35, 1);
    leftArm.add(shieldMesh);
    torso.add(leftArm);

    // Right Arm + Towering Molten Halberd
    rightArm.position.set(0.56, 0.72, 0.05);
    const rLimb = new Mesh(
      trackGeo(new CylinderGeometry(0.11, 0.09, 0.85, 8)),
      materials.enemyObsidian
    );
    rLimb.position.y = -0.4;
    rightArm.add(rLimb);

    const halberdGroup = new Group();
    halberdGroup.position.set(0, -0.78, 0.08);
    halberdGroup.rotation.x = Math.PI * 0.44;
    const shaft = new Mesh(
      trackGeo(new CylinderGeometry(0.036, 0.04, 2.75, 6)),
      materials.gildedBrass
    );
    shaft.position.y = 0.65;
    halberdGroup.add(shaft);
    const axeHead = new Mesh(trackGeo(createCrescentGlaiveGeo(0.75)), materials.eclipseBlade);
    axeHead.position.set(0.05, 1.75, 0);
    halberdGroup.add(axeHead);
    rightArm.add(halberdGroup);
    torso.add(rightArm);

    // Heavy armored pillar legs
    for (const [side, legPivot] of [
      [-1, leftLeg],
      [1, rightLeg],
    ] as const) {
      legPivot.position.set(side * 0.24, 0, 0);
      const legMesh = new Mesh(
        trackGeo(new CylinderGeometry(0.14, 0.11, 1.16, 8)),
        materials.enemyObsidian
      );
      legMesh.position.y = -0.58;
      legPivot.add(legMesh);
      const shinTrim = new Mesh(
        trackGeo(new BoxGeometry(0.18, 0.52, 0.18)),
        materials.enemyBrass
      );
      shinTrim.position.set(0, -0.82, 0.06);
      legPivot.add(shinTrim);
      bodyRoot.add(legPivot);
    }
  } else {
    // --- KAHIN AL-ZALAM (~2.1m levitating dark-draped eclipse mage with 3 orbiting gold rings) ---
    bodyRoot.position.y = 1.15;
    torso.position.y = 0;

    // Flowing dark obsidian-cloak robe cone
    const robe = new Mesh(
      trackGeo(new ConeGeometry(0.46, 1.55, 10, 1, true)),
      materials.heroCloak
    );
    robe.position.y = -0.15;
    torso.add(robe);

    const bodice = new Mesh(
      trackGeo(new CylinderGeometry(0.18, 0.24, 0.62, 8)),
      materials.enemyObsidian
    );
    bodice.position.y = 0.28;
    torso.add(bodice);

    // Tall veiled headdress with glowing third-eye rune
    const headdress = new Mesh(
      trackGeo(new ConeGeometry(0.17, 0.48, 6)),
      materials.enemyObsidian
    );
    headdress.position.set(0, 0.84, 0);
    torso.add(headdress);

    const thirdEye = new Mesh(trackGeo(new OctahedronGeometry(0.065, 0)), runeGlowMat);
    thirdEye.position.set(0, 0.74, 0.15);
    torso.add(thirdEye);

    // Slender rune-casting arms
    for (const [side, armPivot] of [
      [-1, leftArm],
      [1, rightArm],
    ] as const) {
      armPivot.position.set(side * 0.26, 0.46, 0.04);
      const sleeve = new Mesh(
        trackGeo(new CylinderGeometry(0.055, 0.09, 0.56, 6)),
        materials.enemyObsidian
      );
      sleeve.position.y = -0.26;
      armPivot.add(sleeve);
      const orb = new Mesh(trackGeo(new OctahedronGeometry(0.06, 0)), runeGlowMat);
      orb.position.set(0, -0.58, 0.08);
      armPivot.add(orb);
      torso.add(armPivot);
    }

    // 3 Orbiting geometric gold rings around the Weaver
    const ringRadii = [0.68, 0.86, 1.02];
    for (let i = 0; i < 3; i++) {
      const r = new Mesh(
        trackGeo(new TorusGeometry(ringRadii[i], 0.022, 6, 8 + i * 4)),
        materials.gildedBrass
      );
      r.position.y = 0.36;
      r.rotation.set(0.6 + i * 0.55, i * 0.9, i === 1 ? -0.5 : 0.4);
      torso.add(r);
      weaverRings.push(r);
    }
  }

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
    const p = clamp(progress, 0, 1);
    telegraphMatInst.setProgress(p);
    telePlane.scale.setScalar(radius);
  };

  const setHitFlash = (amount: number): void => {
    localHitFlash = clamp(amount, 0, 1);
  };

  const setShieldBroken = (broken: boolean): void => {
    shieldBroken = broken;
    if (shieldMesh) {
      shieldMesh.visible = !broken;
    }
  };

  const baseY = type === 'sentinel' ? 1.16 : type === 'weaver' ? 1.15 : 0.78;

  const update = (dt: number, time: number, state: EnemyVisualState): void => {
    const anim = state.anim;
    const p = clamp(state.animProgress ?? 0, 0, 1);
    const hf = Math.max(localHitFlash, state.hitFlash ?? 0);
    localHitFlash = Math.max(0, localHitFlash - dt * 5);
    const dissolve = clamp(state.dissolve ?? 0, 0, 1);

    // Spin parry glint when active
    if (parryGlint.visible) {
      parryGlint.rotation.z += dt * 7.5;
    }

    // Hit flash pulse
    hitAura.visible = hf > 0.04;
    if (hitAura.visible) {
      const baseS = type === 'sentinel' ? 1.35 : 0.95;
      hitAura.scale.setScalar(baseS * (1 + hf * 0.2));
    }

    // Sentinel floating crown / Weaver 3 orbiting rings
    if (haloCrown) {
      haloCrown.rotation.y = time * (anim === 'windup' ? 3.2 : 1.1);
      haloCrown.position.y = 1.24 + Math.sin(time * 2.5) * 0.05;
    }
    for (let i = 0; i < weaverRings.length; i++) {
      const r = weaverRings[i];
      const boost = anim === 'windup' || anim === 'cast' ? 3.6 : 1.0;
      r.rotation.x += dt * (0.6 + i * 0.25) * boost * (i % 2 === 0 ? 1 : -1);
      r.rotation.y += dt * (0.85 - i * 0.15) * boost;
      const spread = anim === 'windup' ? 1.18 : anim === 'cast' ? 0.85 : 1.0;
      r.scale.setScalar(damp(r.scale.x, spread, 8, dt));
    }

    let y = baseY;
    let bodyPitch = 0;
    let torsoYaw = 0;
    let torsoPitch = 0;
    let lArmX = 0;
    let lArmZ = 0;
    let rArmX = 0;
    let rArmZ = 0;
    let lLegX = 0;
    let rLegX = 0;

    if (anim === 'idle') {
      y = baseY + Math.sin(time * (type === 'weaver' ? 2.6 : 2.1)) * (type === 'weaver' ? 0.14 : 0.03);
      lArmX = type === 'sentinel' && !shieldBroken ? -0.65 : -0.25;
      rArmX = type === 'sentinel' ? -0.35 : -0.25;
    } else if (anim === 'walk') {
      if (type === 'weaver') {
        y = baseY + 0.08 + Math.sin(time * 3.2) * 0.12;
        torsoPitch = 0.18;
        lArmX = -0.45;
        rArmX = -0.45;
      } else {
        const freq = type === 'sentinel' ? 5.2 : 9.4;
        const amp = type === 'sentinel' ? 0.42 : 0.65;
        const cyc = time * freq;
        y = baseY + Math.abs(Math.sin(cyc)) * 0.06;
        torsoPitch = type === 'stalker' ? 0.22 : 0.08;
        lLegX = Math.sin(cyc) * amp;
        rLegX = -Math.sin(cyc) * amp;
        lArmX = type === 'sentinel' && !shieldBroken ? -0.7 : -Math.sin(cyc) * 0.55;
        rArmX = Math.sin(cyc) * 0.45 - 0.2;
      }
    } else if (anim === 'windup') {
      // Clear readable attack telegraph pose
      y = baseY + (type === 'weaver' ? 0.24 : -0.06);
      torsoPitch = -0.24;
      torsoYaw = -0.62 * p;
      rArmX = -2.15 * (0.4 + p * 0.6);
      rArmZ = 0.55;
      lArmX = type === 'stalker' ? -1.85 * p : -0.95;
      lArmZ = -0.45;
    } else if (anim === 'attack' || anim === 'cast') {
      const s = Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5);
      torsoPitch = lerp(-0.18, 0.36, s);
      torsoYaw = lerp(-0.55, 0.85, s);
      rArmX = lerp(-2.1, 0.48, s);
      rArmZ = lerp(0.55, -0.25, s);
      lArmX = type === 'weaver' ? -1.55 : lerp(-1.5, 0.35, s);
      lArmZ = type === 'weaver' ? -0.35 : -0.35;
    } else if (anim === 'stagger') {
      // Dramatic kneel pose exposing enemy for Riposte execution!
      y = baseY * 0.68;
      torsoPitch = 0.52;
      lArmX = 0.45;
      lArmZ = -0.65;
      rArmX = 0.45;
      rArmZ = 0.65;
      lLegX = -0.65;
      rLegX = 0.55;
    } else if (anim === 'hurt') {
      torsoPitch = -0.32;
      lArmX = -0.4;
      rArmX = -0.4;
    } else if (anim === 'death') {
      const f = clamp(Math.max(p, dissolve), 0, 1);
      y = lerp(baseY, 0.18, f);
      bodyPitch = lerp(0, -Math.PI * 0.48, f);
      lArmZ = -0.85;
      rArmZ = 0.85;
    }

    const spd = anim === 'attack' || anim === 'windup' ? 20 : 12;
    bodyRoot.position.y = damp(bodyRoot.position.y, y, spd, dt);
    bodyRoot.rotation.x = damp(bodyRoot.rotation.x, bodyPitch, spd, dt);

    // Death dissolve shrink + hit impact punch
    const dissScale = Math.max(0.001, 1 - dissolve * 0.96);
    const punch = 1 + hf * 0.06;
    bodyRoot.scale.setScalar(dissScale * punch);

    torso.rotation.y = damp(torso.rotation.y, torsoYaw, spd, dt);
    torso.rotation.x = damp(torso.rotation.x, torsoPitch, spd, dt);
    leftArm.rotation.x = damp(leftArm.rotation.x, lArmX, spd, dt);
    leftArm.rotation.z = damp(leftArm.rotation.z, lArmZ, spd, dt);
    rightArm.rotation.x = damp(rightArm.rotation.x, rArmX, spd, dt);
    rightArm.rotation.z = damp(rightArm.rotation.z, rArmZ, spd, dt);
    leftLeg.rotation.x = damp(leftLeg.rotation.x, lLegX, spd, dt);
    rightLeg.rotation.x = damp(rightLeg.rotation.x, rLegX, spd, dt);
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
// 3. BOSS RIG — SULTAN AL-GHAMAM, THE ECLIPSE SOVEREIGN (~3.6m Floating God-King)
// =============================================================================
export function createBossRig(materials: KoussoufMaterialLibrary): BossRig {
  const group = new Group();
  group.name = 'SultanAlGhamamBossRig';

  const geos: BufferGeometry[] = [];
  const localMats: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const eyeGlowMat = new MeshBasicNodeMaterial({ color: 0xffb84d });
  localMats.push(eyeGlowMat);

  const hitFlashMat = new MeshBasicNodeMaterial({
    color: 0xffebb8,
    transparent: true,
    opacity: 0.42,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  localMats.push(hitFlashMat);

  // Grounded contact shadow
  group.add(createContactShadow(materials, trackGeo, 2.25));

  // --- MULTI-PATTERN 3D FLOOR STAR TELEGRAPH RIG (Dedicated TSL expanding star shader) ---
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

  // Centered on theta = -PI/2 so after rotateX(-PI/2) the wedge points forward along local +Z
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
  const parryGlint = createParryGlintRig(materials, trackGeo, 0.72);
  parryGlint.position.set(0, 2.45, 0.95);
  group.add(parryGlint);

  // Floating god-king body root (levitates ~1.7m waist height, total height ~3.6m)
  const bodyRoot = new Group();
  bodyRoot.position.y = 1.72;
  group.add(bodyRoot);

  const hitAura = new Mesh(trackGeo(new SphereGeometry(1.15, 10, 8)), hitFlashMat);
  hitAura.position.y = 0.45;
  hitAura.scale.set(0.95, 1.4, 0.85);
  hitAura.visible = false;
  bodyRoot.add(hitAura);

  // Lower floating sovereign imperial robes & tassets
  const lowerRobe = new Mesh(
    trackGeo(new ConeGeometry(0.76, 1.72, 10, 1, true)),
    materials.heroCloak
  );
  lowerRobe.position.y = -0.68;
  bodyRoot.add(lowerRobe);

  const waistBelt = new Mesh(
    trackGeo(new CylinderGeometry(0.42, 0.48, 0.24, 8)),
    materials.gildedBrass
  );
  bodyRoot.add(waistBelt);

  // --- ORNATE GILDED OBSIDIAN TORSO ---
  const torso = new Group();
  torso.position.y = 0.1;
  bodyRoot.add(torso);

  const cuirass = new Mesh(
    trackGeo(new CylinderGeometry(0.56, 0.38, 1.15, 8)),
    materials.bossArmor
  );
  cuirass.scale.set(1.18, 1, 0.82);
  cuirass.position.y = 0.56;
  torso.add(cuirass);

  const royalStar = new Mesh(
    trackGeo(createMoroccanStarGeo(0.28, 0.15, 0.05)),
    materials.gildedBrass
  );
  royalStar.position.set(0, 0.65, 0.44);
  torso.add(royalStar);

  // Towering Layered Sovereign Pauldrons
  for (const side of [-1, 1]) {
    const pauldron = new Group();
    pauldron.position.set(side * 0.72, 0.96, 0);
    const dome = new Mesh(
      trackGeo(new SphereGeometry(0.32, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)),
      materials.bossArmor
    );
    dome.rotation.z = -side * 0.42;
    pauldron.add(dome);
    const fin = new Mesh(trackGeo(new ConeGeometry(0.18, 0.52, 6)), materials.gildedBrass);
    fin.position.set(side * 0.14, 0.28, -0.04);
    fin.rotation.z = -side * 0.55;
    pauldron.add(fin);
    torso.add(pauldron);
  }

  // --- ROYAL OBSIDIAN ECLIPSE MASK & SHATTERED FLOATING CELESTIAL RING-CROWN ---
  const headGroup = new Group();
  headGroup.position.set(0, 1.24, 0.04);
  torso.add(headGroup);

  const maskHelm = new Mesh(trackGeo(new OctahedronGeometry(0.26, 1)), materials.bossArmor);
  maskHelm.scale.set(0.88, 1.22, 0.92);
  maskHelm.position.y = 0.22;
  headGroup.add(maskHelm);

  const eyeGeo = trackGeo(new BoxGeometry(0.09, 0.028, 0.02));
  const lEye = new Mesh(eyeGeo, eyeGlowMat);
  lEye.position.set(-0.085, 0.25, 0.22);
  lEye.rotation.z = -0.18;
  headGroup.add(lEye);
  const rEye = new Mesh(eyeGeo, eyeGlowMat);
  rEye.position.set(0.085, 0.25, 0.22);
  rEye.rotation.z = 0.18;
  headGroup.add(rEye);

  // Shattered Celestial Ring-Crown
  const crownGroup = new Group();
  crownGroup.position.y = 0.62;
  headGroup.add(crownGroup);

  const crownRing = new Mesh(
    trackGeo(new TorusGeometry(0.46, 0.042, 6, 20)),
    materials.gildedBrass
  );
  crownRing.rotation.x = Math.PI * 0.5 - 0.15;
  crownGroup.add(crownRing);

  const crownShards: Mesh[] = [];
  const shardGeo = trackGeo(new ConeGeometry(0.08, 0.36, 4));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const shard = new Mesh(shardGeo, materials.gildedBrass);
    shard.position.set(Math.cos(a) * 0.52, 0.16 + (i % 2) * 0.12, Math.sin(a) * 0.52);
    shard.rotation.z = -Math.cos(a) * 0.24;
    shard.rotation.x = Math.sin(a) * 0.24;
    crownGroup.add(shard);
    crownShards.push(shard);
  }

  // --- TWIN GPU ASH-DISSOLVING SHADOW WINGS (bossWings) ---
  const leftWingPivot = new Group();
  leftWingPivot.position.set(-0.36, 0.92, -0.32);
  const leftWing = new Mesh(trackGeo(createBossWingGeo(-1)), materials.bossWings);
  leftWingPivot.add(leftWing);
  torso.add(leftWingPivot);

  const rightWingPivot = new Group();
  rightWingPivot.position.set(0.36, 0.92, -0.32);
  const rightWing = new Mesh(trackGeo(createBossWingGeo(1)), materials.bossWings);
  rightWingPivot.add(rightWing);
  torso.add(rightWingPivot);

  // --- 4 ORBITING PHASE-2 ASTRAL BLADES ---
  const astralBladesGroup = new Group();
  astralBladesGroup.position.set(0, 1.05, -0.55);
  astralBladesGroup.visible = false;
  torso.add(astralBladesGroup);

  const astralBladeGeo = trackGeo(createCurvedOdachiGeo(1.18, 0.11));
  const astralBlades: Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const ab = new Mesh(astralBladeGeo, materials.eclipseBlade);
    ab.position.set(Math.cos(a) * 1.65, Math.sin(a) * 1.15, 0);
    ab.rotation.z = a - Math.PI * 0.5;
    astralBladesGroup.add(ab);
    astralBlades.push(ab);
  }

  // --- ARMS & COLOSSAL CRESCENT ECLIPSE GLAIVE ---
  const leftArm = new Group();
  leftArm.position.set(-0.74, 0.88, 0.04);
  const lUpper = new Mesh(
    trackGeo(new CylinderGeometry(0.11, 0.088, 0.96, 8)),
    materials.bossArmor
  );
  lUpper.position.y = -0.46;
  leftArm.add(lUpper);
  const lGauntlet = new Mesh(trackGeo(new BoxGeometry(0.18, 0.34, 0.18)), materials.gildedBrass);
  lGauntlet.position.y = -0.82;
  leftArm.add(lGauntlet);
  torso.add(leftArm);

  const rightArm = new Group();
  rightArm.position.set(0.74, 0.88, 0.04);
  const rUpper = new Mesh(
    trackGeo(new CylinderGeometry(0.11, 0.088, 0.96, 8)),
    materials.bossArmor
  );
  rUpper.position.y = -0.46;
  rightArm.add(rUpper);
  const rGauntlet = new Mesh(trackGeo(new BoxGeometry(0.18, 0.34, 0.18)), materials.gildedBrass);
  rGauntlet.position.y = -0.82;
  rightArm.add(rGauntlet);
  torso.add(rightArm);

  // Colossal 3.8m Crescent Eclipse Glaive
  const glaivePivot = new Group();
  glaivePivot.position.set(0, -0.92, 0.1);
  glaivePivot.rotation.set(Math.PI * 0.42, 0, 0);
  rightArm.add(glaivePivot);

  const glaiveShaft = new Mesh(
    trackGeo(new CylinderGeometry(0.045, 0.052, 3.45, 8)),
    materials.gildedBrass
  );
  glaiveShaft.position.y = 0.72;
  glaivePivot.add(glaiveShaft);

  const glaiveCollar = new Mesh(
    trackGeo(createMoroccanStarGeo(0.24, 0.14, 0.06)),
    materials.gildedBrass
  );
  glaiveCollar.position.y = 2.18;
  glaivePivot.add(glaiveCollar);

  const glaiveBlade = new Mesh(
    trackGeo(createCrescentGlaiveGeo(1.18)),
    materials.eclipseBlade
  );
  glaiveBlade.position.set(0.06, 2.32, 0);
  glaivePivot.add(glaiveBlade);

  // Wide Sovereign Glaive Slash Ribbon Arc
  const bossSlashPivot = new Group();
  bossSlashPivot.position.set(0, 1.95, 0.35);
  group.add(bossSlashPivot);

  const bossSlashMesh = new Mesh(
    trackGeo(createSlashRibbonGeo(2.0, 4.45)),
    materials.slashRibbon
  );
  bossSlashMesh.visible = false;
  bossSlashPivot.add(bossSlashMesh);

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
    bossSlashMesh.scale.setScalar(0.85 + fade * 0.3);
    bossSlashPivot.rotation.set(slant, -0.9 + progress * 2.1, slant * 0.8);
  };

  const setHitFlash = (amount: number): void => {
    localHitFlash = clamp(amount, 0, 1);
  };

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

    hitAura.visible = hf > 0.04;
    if (hitAura.visible) {
      hitAura.scale.set(0.95 + hf * 0.2, 1.4 + hf * 0.2, 0.85 + hf * 0.2);
    }

    // Phase-driven eye color & shattered crown energy
    eyeGlowMat.color.setHex(phase === 3 ? 0xff4c24 : phase === 2 ? 0xd966ff : 0xffc663);
    crownGroup.rotation.y = time * (phase === 3 ? 2.4 : phase === 2 ? 1.45 : 0.7);
    const crownSpread = phase === 3 ? 1.28 : phase === 2 ? 1.12 : 1.0;
    for (let i = 0; i < crownShards.length; i++) {
      const a = (i / crownShards.length) * Math.PI * 2;
      const r = 0.52 * crownSpread;
      crownShards[i].position.set(
        Math.cos(a) * r,
        0.16 + Math.sin(time * 3 + i) * 0.08 * phase,
        Math.sin(a) * r
      );
    }

    // Phase 2+ Orbiting Astral Blades
    const bladesTarget = phase >= 2 && anim !== 'death' ? 1 : 0;
    const bladesCur = damp(astralBladesGroup.scale.x, bladesTarget, 4.5, dt);
    astralBladesGroup.visible = bladesCur > 0.02;
    astralBladesGroup.scale.setScalar(Math.max(0.001, bladesCur));
    if (astralBladesGroup.visible) {
      astralBladesGroup.rotation.z += dt * (phase === 3 ? 2.8 : 1.55);
      for (let i = 0; i < astralBlades.length; i++) {
        astralBlades[i].rotation.x = Math.sin(time * 3 + i) * 0.35;
      }
    }

    // Wing majestic flap & flare
    const wingBaseFlare =
      anim === 'roar' || anim === 'decree'
        ? 0.52
        : anim === 'windup'
          ? 0.34
          : phase >= 2
            ? 0.22
            : 0.06;
    const wingFlap = Math.sin(time * (phase >= 2 ? 3.2 : 1.9)) * 0.16;
    leftWingPivot.rotation.y = damp(leftWingPivot.rotation.y, 0.32 - wingBaseFlare + wingFlap, 8, dt);
    rightWingPivot.rotation.y = damp(rightWingPivot.rotation.y, -0.32 + wingBaseFlare - wingFlap, 8, dt);
    leftWingPivot.rotation.z = damp(leftWingPivot.rotation.z, wingBaseFlare * 0.45 + wingFlap * 0.5, 8, dt);
    rightWingPivot.rotation.z = damp(rightWingPivot.rotation.z, -wingBaseFlare * 0.45 - wingFlap * 0.5, 8, dt);

    let bodyY = 1.72 + Math.sin(time * 1.8) * 0.12;
    let bodyPitch = 0;
    let torsoYaw = 0;
    let torsoPitch = 0;
    let lArmX = -0.25;
    let lArmZ = -0.22;
    let rArmX = -0.2;
    let rArmZ = 0.22;
    let glaivePitch = Math.PI * 0.42;

    if (anim === 'throne_idle') {
      bodyY = 1.52 + Math.sin(time * 1.4) * 0.04;
      lArmX = -0.55;
      rArmX = -0.45;
      glaivePitch = Math.PI * 0.06;
    } else if (anim === 'glide') {
      bodyY = 1.85 + Math.sin(time * 2.6) * 0.14;
      torsoPitch = 0.24;
      lArmX = 0.38;
      lArmZ = -0.42;
      rArmX = 0.45;
      rArmZ = 0.48;
      glaivePitch = Math.PI * 0.65;
    } else if (anim === 'windup') {
      bodyY = 1.92;
      torsoPitch = -0.22;
      torsoYaw = -0.78 * p;
      rArmX = -2.35 * (0.4 + p * 0.6);
      rArmZ = 0.65;
      lArmX = -1.25;
      lArmZ = -0.55;
      glaivePitch = Math.PI * 0.22;
    } else if (anim === 'cleave') {
      const s = Math.sin(Math.min(1, p * 1.35) * Math.PI * 0.5);
      torsoPitch = lerp(-0.15, 0.34, s);
      torsoYaw = lerp(-0.85, 1.15, s);
      rArmX = lerp(-2.2, 0.25, s);
      rArmZ = lerp(0.75, -0.45, s);
      lArmX = 0.35;
      lArmZ = -0.55;
      glaivePitch = Math.PI * 0.48;
    } else if (anim === 'slam') {
      const s = clamp(p * 1.4, 0, 1);
      bodyY = 1.78 + Math.sin(p * Math.PI) * 0.95 - s * 0.45;
      torsoPitch = lerp(-0.32, 0.52, s);
      rArmX = lerp(-2.6, 0.58, s);
      lArmX = lerp(-2.1, 0.45, s);
      glaivePitch = Math.PI * 0.56;
    } else if (anim === 'thrust') {
      const s = clamp(p * 1.5, 0, 1);
      torsoPitch = 0.22;
      torsoYaw = lerp(-0.55, 0.35, s);
      rArmX = lerp(-0.8, -1.52, s);
      rArmZ = 0.1;
      glaivePitch = Math.PI * 0.5;
    } else if (anim === 'decree' || anim === 'roar') {
      bodyY = 2.25 + Math.sin(time * 4.5) * 0.14;
      torsoPitch = -0.28;
      lArmX = -2.1;
      lArmZ = -0.95;
      rArmX = -2.1;
      rArmZ = 0.95;
      glaivePitch = Math.PI * 0.12;
    } else if (anim === 'stagger') {
      bodyY = 1.24;
      torsoPitch = 0.48;
      lArmX = 0.4;
      lArmZ = -0.7;
      rArmX = 0.4;
      rArmZ = 0.7;
    } else if (anim === 'hurt') {
      torsoPitch = -0.25;
    } else if (anim === 'death') {
      const f = clamp(Math.max(p, dissolve), 0, 1);
      bodyY = lerp(1.72, 0.35, f);
      bodyPitch = lerp(0, -Math.PI * 0.46, f);
      lArmZ = -0.95;
      rArmZ = 0.95;
    }

    const spd = anim === 'cleave' || anim === 'slam' || anim === 'thrust' ? 20 : 10;
    bodyRoot.position.y = damp(bodyRoot.position.y, bodyY, spd, dt);
    bodyRoot.rotation.x = damp(bodyRoot.rotation.x, bodyPitch, spd, dt);

    const dissScale = Math.max(0.001, 1 - dissolve * 0.94);
    const punch = 1 + hf * 0.045;
    bodyRoot.scale.setScalar(dissScale * punch);

    torso.rotation.y = damp(torso.rotation.y, torsoYaw, spd, dt);
    torso.rotation.x = damp(torso.rotation.x, torsoPitch, spd, dt);
    leftArm.rotation.x = damp(leftArm.rotation.x, lArmX, spd, dt);
    leftArm.rotation.z = damp(leftArm.rotation.z, lArmZ, spd, dt);
    rightArm.rotation.x = damp(rightArm.rotation.x, rArmX, spd, dt);
    rightArm.rotation.z = damp(rightArm.rotation.z, rArmZ, spd, dt);
    glaivePivot.rotation.x = damp(glaivePivot.rotation.x, glaivePitch, spd, dt);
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
