import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicNodeMaterial,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  PointLight,
  Quaternion,
  RingGeometry,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three/webgpu';
import type { KoussoufMaterialLibrary } from '../engine/materials';
import type { ActId, Vec3Like } from '../engine/types';

export interface CitadelShrine {
  id: number;
  act: 0 | 1 | 2;
  x: number;
  y: number;
  z: number;
  lit: boolean;
  lightMesh: Object3D;
}

export interface CitadelEcho {
  id: string;
  act: number;
  x: number;
  y: number;
  z: number;
  discovered: boolean;
  mesh: Object3D;
}

export interface CitadelOathAltar {
  x: number;
  y: number;
  z: number;
  mesh: Object3D;
}

export interface CitadelWorld {
  root: Group;
  shrines: CitadelShrine[];
  echoes: CitadelEcho[];
  oathAltar: CitadelOathAltar;
  getGroundHeight: (x: number, z: number) => number;
  constrainPosition: (
    x: number,
    z: number,
    radius: number,
    unlockedAct: number
  ) => { x: number; z: number };
  getActAtZ: (z: number) => ActId;
  setShrineLit: (id: number, lit: boolean) => void;
  setEchoDiscovered: (id: string) => void;
  setGateOpen: (gateIndex: number, open: boolean) => void;
  update: (dt: number, time: number, playerPos: Vec3Like, bossPhase: number) => void;
  dispose: () => void;
}

interface InstanceTransform {
  pos: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

interface ChainAnchor {
  x: number;
  y: number;
  z: number;
  length: number;
  phase: number;
  links: number;
}

interface BrazierSpot {
  x: number;
  y: number;
  z: number;
  phase: number;
  scale: number;
}

interface GateRig {
  z: number;
  y: number;
  leftDoor: Mesh;
  rightDoor: Mesh;
  sealRing: Mesh;
  targetOpen: boolean;
  progress: number;
}

const FOUNTAIN_CENTER_Z = -92;
const FOUNTAIN_RADIUS = 4.65;
const FORGE_CENTER_Z = -154;
const FORGE_RADIUS = 20;
const OATH_ALTAR_Z = -152;
const OATH_ALTAR_RADIUS = 1.65;
const THRONE_CENTER_Z = -210;
const THRONE_RADIUS = 26;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Two orthogonal vertical quads merged into one BufferGeometry with clean [0,1] UVs
 * (y=0 at base, y=1 at tip) so TSL `brazierFire` and `shrineFlame` read volumetrically
 * from every camera angle in a single draw call.
 */
function createCrossedFlameGeo(width: number, height: number): BufferGeometry {
  const hw = width * 0.5;
  const positions = new Float32Array([
    // Quad A (XY plane)
    -hw, 0, 0,
     hw, 0, 0,
     hw, height, 0,
    -hw, height, 0,
    // Quad B (ZY plane)
    0, 0, -hw,
    0, 0,  hw,
    0, height,  hw,
    0, height, -hw,
  ]);
  const normals = new Float32Array([
    0, 0, 1,  0, 0, 1,  0, 0, 1,  0, 0, 1,
    1, 0, 0,  1, 0, 0,  1, 0, 0,  1, 0, 0,
  ]);
  const uvs = new Float32Array([
    0, 0,  1, 0,  1, 1,  0, 1,
    0, 0,  1, 0,  1, 1,  0, 1,
  ]);
  const indices = [
    0, 1, 2,  0, 2, 3,
    4, 5, 6,  4, 6, 7,
  ];
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildInstancedMesh(
  geometry: BufferGeometry,
  material: Mesh['material'],
  transforms: InstanceTransform[]
): InstancedMesh {
  const count = Math.max(1, transforms.length);
  const inst = new InstancedMesh(geometry, material, count);
  inst.frustumCulled = false;

  const dummy = new Object3D();
  for (let i = 0; i < transforms.length; i++) {
    const tr = transforms[i];
    dummy.position.set(tr.pos[0], tr.pos[1], tr.pos[2]);
    if (tr.rot) {
      dummy.rotation.set(tr.rot[0], tr.rot[1], tr.rot[2]);
    } else {
      dummy.rotation.set(0, 0, 0);
    }
    if (tr.scale) {
      dummy.scale.set(tr.scale[0], tr.scale[1], tr.scale[2]);
    } else {
      dummy.scale.set(1, 1, 1);
    }
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  return inst;
}

/**
 * Generates Moroccan pointed horseshoe arch voussoir transforms spanning `spanWidth`
 * centered at `(cx, baseY, cz)` rotated by `yaw`.
 */
function pushHorseshoeArch(
  stoneBoxes: InstanceTransform[],
  stoneCyls: InstanceTransform[],
  brassBoxes: InstanceTransform[],
  brassCaps: InstanceTransform[],
  cx: number,
  baseY: number,
  cz: number,
  spanHalf: number,
  pillarHeight: number,
  archRise: number,
  yaw: number,
  pillarRadius: number,
  thickness: number
): void {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
    cx + lx * cosY + lz * sinY,
    baseY + ly,
    cz - lx * sinY + lz * cosY,
  ];

  // Twin stepped plinths + fluted monolith columns + muqarnas brass capitals
  for (const side of [-1, 1]) {
    const px = side * spanHalf;
    // Lower obsidian plinth
    stoneBoxes.push({
      pos: toWorld(px, 0.7, 0),
      rot: [0, yaw, 0],
      scale: [pillarRadius * 2.5, 1.4, pillarRadius * 2.5],
    });
    // Upper plinth collar
    brassBoxes.push({
      pos: toWorld(px, 1.52, 0),
      rot: [0, yaw, 0],
      scale: [pillarRadius * 2.25, 0.24, pillarRadius * 2.25],
    });
    // Main column shaft
    stoneCyls.push({
      pos: toWorld(px, 1.5 + pillarHeight * 0.5, 0),
      rot: [0, yaw, 0],
      scale: [pillarRadius, pillarHeight, pillarRadius],
    });
    // Mid-column gilded band
    brassBoxes.push({
      pos: toWorld(px, 1.5 + pillarHeight * 0.52, 0),
      rot: [0, yaw, 0],
      scale: [pillarRadius * 2.15, 0.28, pillarRadius * 2.15],
    });
    // Muqarnas stepped brass capital (tiered flared silhouette)
    brassCaps.push({
      pos: toWorld(px, 1.5 + pillarHeight + 0.55, 0),
      rot: [0, yaw + Math.PI * 0.25, 0],
      scale: [pillarRadius * 1.45, 1.15, pillarRadius * 1.45],
    });
    stoneBoxes.push({
      pos: toWorld(px, 1.5 + pillarHeight + 1.28, 0),
      rot: [0, yaw, 0],
      scale: [pillarRadius * 2.7, 0.45, pillarRadius * 2.7],
    });
  }

  // Pointed Moroccan horseshoe arch ring (curves slightly inward past springline, meets in a Gothic/Moroccan ogee point)
  const springY = 1.5 + pillarHeight + 1.45;
  const segmentsPerSide = 7;
  const archW = spanHalf - pillarRadius * 0.15;

  for (const side of [-1, 1]) {
    for (let i = 0; i < segmentsPerSide; i++) {
      const t0 = i / segmentsPerSide;
      const t1 = (i + 1) / segmentsPerSide;
      const tm = (t0 + t1) * 0.5;

      // Horseshoe bulge near springline (t=0..0.25 bows slightly outward/inward, then sweeps sharply to pointed apex)
      const evalPoint = (t: number): [number, number] => {
        const angle = -0.22 + t * (Math.PI * 0.5 + 0.22);
        // Blend circular horseshoe with pointed apex lift
        const xNorm = Math.cos(angle) * (1 - 0.14 * t * t);
        const yNorm = Math.sin(angle) + 0.34 * Math.pow(t, 2.2);
        return [side * archW * Math.max(0, xNorm), springY + archRise * (yNorm + 0.18) * 0.72];
      };

      const [x0, y0] = evalPoint(t0);
      const [x1, y1] = evalPoint(t1);
      const [xm, ym] = evalPoint(tm);
      const dx = x1 - x0;
      const dy = y1 - y0;
      const segLen = Math.hypot(dx, dy) * 1.14;
      const tilt = Math.atan2(dy, dx);

      // Outer beveled obsidian voussoir block
      stoneBoxes.push({
        pos: toWorld(xm, ym, 0),
        rot: [0, yaw, tilt],
        scale: [segLen, thickness * 1.18, thickness * 1.35],
      });
      // Inner glowing gilded brass filigree arch trim
      const nx = -Math.sin(tilt) * side;
      const ny = Math.cos(tilt) * side;
      brassBoxes.push({
        pos: toWorld(xm - nx * thickness * 0.52, ym - ny * thickness * 0.52, 0),
        rot: [0, yaw, tilt],
        scale: [segLen * 1.02, thickness * 0.22, thickness * 1.48],
      });
    }
  }

  // Pointed crown keystone + Moroccan crescent-spire finial at apex
  const apexY = springY + archRise * 1.1;
  stoneBoxes.push({
    pos: toWorld(0, apexY, 0),
    rot: [0, yaw, Math.PI * 0.25],
    scale: [thickness * 1.45, thickness * 1.45, thickness * 1.55],
  });
  brassCaps.push({
    pos: toWorld(0, apexY + thickness * 1.35, 0),
    rot: [0, yaw, 0],
    scale: [thickness * 0.55, thickness * 1.9, thickness * 0.55],
  });
}

export function createCitadel(
  scene: Scene,
  materials: KoussoufMaterialLibrary
): CitadelWorld {
  const root = new Group();
  root.name = 'KoussoufCitadel';
  scene.add(root);

  // Luminous moonlit night-indigo fog matching Koussouf V2 brightness
  scene.fog = new FogExp2(0x111830, 0.0034);

  const geometriesToDispose: BufferGeometry[] = [];
  const localMaterialsToDispose: Array<{ dispose: () => void }> = [];

  const trackGeo = <T extends BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
  };

  // ---------------------------------------------------------------------------
  // 1. ECLIPSE SKY DOME & ABYSSAL MIST SEA (3 draw calls)
  // ---------------------------------------------------------------------------
  const skyGeo = trackGeo(new SphereGeometry(260, 40, 24));
  const skyMesh = new Mesh(skyGeo, materials.eclipseSky);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  root.add(skyMesh);

  const mistMatUpper = new MeshBasicNodeMaterial({
    color: 0x161f3c,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
  });
  localMaterialsToDispose.push(mistMatUpper);

  const mistMatDeep = new MeshBasicNodeMaterial({
    color: 0x0b1022,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  localMaterialsToDispose.push(mistMatDeep);

  const mistGeo = trackGeo(new PlaneGeometry(520, 520, 1, 1));
  const mistUpper = new Mesh(mistGeo, mistMatUpper);
  mistUpper.rotation.x = -Math.PI * 0.5;
  mistUpper.position.set(0, -11, -110);
  root.add(mistUpper);

  const mistDeep = new Mesh(mistGeo, mistMatDeep);
  mistDeep.rotation.x = -Math.PI * 0.5;
  mistDeep.position.set(0, -24, -110);
  root.add(mistDeep);

  // ---------------------------------------------------------------------------
  // 2. INSTANCE TRANSFORM COLLECTORS (Keeps entire Citadel < 45 draw calls!)
  // ---------------------------------------------------------------------------
  const stoneBoxes: InstanceTransform[] = [];
  const stoneCyls: InstanceTransform[] = [];
  const brassBoxes: InstanceTransform[] = [];
  const brassCaps: InstanceTransform[] = [];
  const brazierSpots: BrazierSpot[] = [];
  const chainAnchors: ChainAnchor[] = [];

  // ---------------------------------------------------------------------------
  // ACT I — BAB L-MLEH (z: +14 to -56, elevation y = 0)
  // ---------------------------------------------------------------------------
  // Ceremonial spawn terrace (z: +14 to +4, width 17m)
  stoneBoxes.push({ pos: [0, -1.2, 9], scale: [17.4, 2.4, 11] });
  brassBoxes.push({ pos: [0, 0.03, 13.7], scale: [16.6, 0.14, 0.35] });
  // Main wet obsidian causeway (z: +4 to -56, width 13m)
  stoneBoxes.push({ pos: [0, -1.2, -26], scale: [13.4, 2.4, 62] });

  // Carved side parapets, glowing floor trim rails & abyssal bridge buttress piers
  for (const side of [-1, 1]) {
    // Low edge curb along causeway
    stoneBoxes.push({ pos: [side * 6.55, 0.38, -26], scale: [0.65, 0.78, 61] });
    brassBoxes.push({ pos: [side * 6.18, 0.04, -26], scale: [0.16, 0.08, 60] });
    // Spawn terrace side wings
    stoneBoxes.push({ pos: [side * 8.45, 0.45, 9], scale: [0.7, 0.9, 10.6] });
  }
  // Underslung monumental bridge support piers plunging into the mist sea
  for (let z = 6; z >= -52; z -= 14) {
    stoneBoxes.push({ pos: [-5.2, -13, z], scale: [2.4, 24, 2.8] });
    stoneBoxes.push({ pos: [5.2, -13, z], scale: [2.4, 24, 2.8] });
  }

  // 6 Monolithic 18m Moroccan Pointed Horseshoe Arches framing the causeway & Black Sun
  const act1ArchZs = [2, -10, -22, -34, -46, -54];
  for (let i = 0; i < act1ArchZs.length; i++) {
    const az = act1ArchZs[i];
    const isGateArch = az === -54;
    pushHorseshoeArch(
      stoneBoxes,
      stoneCyls,
      brassBoxes,
      brassCaps,
      0,
      0,
      az,
      6.75,
      isGateArch ? 10.8 : 9.8,
      isGateArch ? 6.2 : 5.6,
      0,
      isGateArch ? 0.78 : 0.62,
      isGateArch ? 1.15 : 0.95
    );

    // Swaying iron chains hanging down from inner arch flanks
    if (i < act1ArchZs.length - 1) {
      chainAnchors.push({ x: -4.6, y: 12.6, z: az, length: 5.2, phase: i * 1.1, links: 6 });
      chainAnchors.push({ x: 4.6, y: 12.6, z: az, length: 4.8, phase: i * 1.1 + 1.8, links: 6 });
    }
  }

  // Twin flaming brass braziers flanking Bab L-Mleh
  const act1BrazierZs = [8, -4, -16, -28, -40, -50];
  for (let i = 0; i < act1BrazierZs.length; i++) {
    const bz = act1BrazierZs[i];
    const bx = bz > 4 ? 7.0 : 5.45;
    brazierSpots.push({ x: -bx, y: 0, z: bz, phase: i * 0.9, scale: 1 });
    brazierSpots.push({ x: bx, y: 0, z: bz, phase: i * 0.9 + 2.1, scale: 1 });
  }

  // ---------------------------------------------------------------------------
  // STAIRWAY I -> II (z: -56 to -64, rises y = 0 -> 3)
  // ---------------------------------------------------------------------------
  const stair1Steps = 10;
  for (let i = 0; i < stair1Steps; i++) {
    const t = (i + 0.5) / stair1Steps;
    const sz = lerp(-56, -64, t);
    const sy = lerp(0, 3, (i + 1) / stair1Steps);
    stoneBoxes.push({ pos: [0, sy - 1.2, sz], scale: [13.2, 2.4, 1.05] });
    if (i % 2 === 0) {
      brassBoxes.push({ pos: [0, sy + 0.02, sz + 0.42], scale: [11.6, 0.06, 0.12] });
    }
  }
  for (const side of [-1, 1]) {
    stoneBoxes.push({
      pos: [side * 6.55, 2.1, -60],
      rot: [Math.atan2(3, 8), 0, 0],
      scale: [0.75, 1.3, 9.2],
    });
  }

  // ---------------------------------------------------------------------------
  // ACT II — RIAD L-KOUSSOUF (z: -64 to -124, elevation y = 3)
  // ---------------------------------------------------------------------------
  // Wide obsidian foundation slab beneath the shattered star courtyard (32m x 56m)
  stoneBoxes.push({ pos: [0, 1.8, -92], scale: [34.4, 2.4, 57.5] });
  // Exit throat leading to Gate 2
  stoneBoxes.push({ pos: [0, 1.8, -122], scale: [13.6, 2.4, 6.5] });

  // Glowing cracked 8-point Moroccan Zellij floor mesh (1 draw call)
  const riadFloorGeo = trackGeo(new PlaneGeometry(32, 56, 1, 1));
  const riadFloorMesh = new Mesh(riadFloorGeo, materials.zellijFloor);
  riadFloorMesh.rotation.x = -Math.PI * 0.5;
  riadFloorMesh.position.set(0, 3.03, -92);
  root.add(riadFloorMesh);

  // Riad perimeter retaining walls + gilded cornice bands
  for (const side of [-1, 1]) {
    stoneBoxes.push({ pos: [side * 17.6, 7.6, -92], scale: [1.6, 9.4, 58] });
    brassBoxes.push({ pos: [side * 16.75, 3.12, -92], scale: [0.22, 0.24, 56] });
    brassBoxes.push({ pos: [side * 16.75, 11.9, -92], scale: [0.35, 0.35, 57] });
  }
  // North & south flanking courtyard walls leaving central 13m openings
  for (const wallZ of [-63.6, -120.4]) {
    for (const side of [-1, 1]) {
      stoneBoxes.push({ pos: [side * 12.1, 7.2, wallZ], scale: [10.6, 8.6, 1.5] });
      brassBoxes.push({ pos: [side * 12.1, 11.4, wallZ], scale: [10.8, 0.32, 1.7] });
    }
  }

  // Recessed side Moroccan colonnade galleries (6 pointed horseshoe bays per side)
  const colonnadeZs = [-69, -78, -87, -96, -105, -114];
  for (const side of [-1, 1]) {
    for (let i = 0; i < colonnadeZs.length; i++) {
      const cz = colonnadeZs[i];
      pushHorseshoeArch(
        stoneBoxes,
        stoneCyls,
        brassBoxes,
        brassCaps,
        side * 15.6,
        3,
        cz,
        3.9,
        5.4,
        3.2,
        Math.PI * 0.5,
        0.42,
        0.65
      );
      if (i % 2 === 0) {
        brazierSpots.push({ x: side * 14.2, y: 3, z: cz, phase: i * 1.3 + side, scale: 0.92 });
      }
    }
  }

  // Central Broken Obsidian Fountain at (0, 3, -92) leaking upward astral light shafts
  stoneCyls.push({ pos: [0, 3.55, FOUNTAIN_CENTER_Z], scale: [4.55, 1.1, 4.55] });
  brassCaps.push({ pos: [0, 4.18, FOUNTAIN_CENTER_Z], scale: [4.7, 0.16, 4.7] });
  // Fractured central fountain obelisk shards
  stoneCyls.push({ pos: [0, 5.4, FOUNTAIN_CENTER_Z], scale: [1.25, 3.1, 1.25] });
  stoneBoxes.push({
    pos: [1.45, 4.45, FOUNTAIN_CENTER_Z + 1.1],
    rot: [0.35, 0.5, -0.45],
    scale: [1.1, 2.2, 0.85],
  });
  stoneBoxes.push({
    pos: [-1.55, 4.25, FOUNTAIN_CENTER_Z - 0.9],
    rot: [-0.28, -0.7, 0.55],
    scale: [0.95, 1.75, 0.8],
  });
  // Fountain upward astral light shaft (1 draw call, crossed additive beam)
  const astralShaftMat = new MeshBasicNodeMaterial({
    color: 0xd9a85b,
    transparent: true,
    opacity: 0.24,
    blending: AdditiveBlending,
    side: DoubleSide,
    depthWrite: false,
  });
  localMaterialsToDispose.push(astralShaftMat);
  const shaftGeo = trackGeo(new CylinderGeometry(1.15, 2.35, 22, 12, 1, true));
  const fountainShaft = new Mesh(shaftGeo, astralShaftMat);
  fountainShaft.position.set(0, 14.5, FOUNTAIN_CENTER_Z);
  root.add(fountainShaft);

  // Gate 2 Monumental Arch at z = -122
  pushHorseshoeArch(
    stoneBoxes,
    stoneCyls,
    brassBoxes,
    brassCaps,
    0,
    3,
    -122,
    6.75,
    10.4,
    6.0,
    0,
    0.76,
    1.12
  );
  brazierSpots.push({ x: -5.4, y: 3, z: -118.5, phase: 0.4, scale: 1.05 });
  brazierSpots.push({ x: 5.4, y: 3, z: -118.5, phase: 2.3, scale: 1.05 });

  // ---------------------------------------------------------------------------
  // STAIRWAY II -> III (z: -124 to -134, climbs grand stairs y = 3 -> 7)
  // ---------------------------------------------------------------------------
  const stair2Steps = 14;
  for (let i = 0; i < stair2Steps; i++) {
    const t = (i + 0.5) / stair2Steps;
    const sz = lerp(-124, -134, t);
    const sy = lerp(3, 7, (i + 1) / stair2Steps);
    stoneBoxes.push({ pos: [0, sy - 1.2, sz], scale: [13.2, 2.4, 0.95] });
    if (i % 2 === 0) {
      brassBoxes.push({ pos: [0, sy + 0.02, sz + 0.36], scale: [11.6, 0.06, 0.12] });
    }
  }
  for (const side of [-1, 1]) {
    stoneBoxes.push({
      pos: [side * 6.55, 5.7, -129],
      rot: [Math.atan2(4, 10), 0, 0],
      scale: [0.8, 1.4, 11.4],
    });
    // Flanking sentinel obelisks partway up the grand stairs
    stoneBoxes.push({ pos: [side * 7.6, 7.6, -129], scale: [1.4, 8.2, 1.4] });
    brassCaps.push({ pos: [side * 7.6, 12.1, -129], scale: [0.75, 1.4, 0.75] });
  }

  // ---------------------------------------------------------------------------
  // ACT III — BURJ L-ASTROLABE (z: -134 to -178, elevation y = 7)
  // ---------------------------------------------------------------------------
  // Circular Obsidian Sky-Forge Dais (radius 20m centered at z = -154)
  stoneCyls.push({ pos: [0, 5.8, FORGE_CENTER_Z], scale: [FORGE_RADIUS, 2.4, FORGE_RADIUS] });
  // Entry & exit bridge tongues
  stoneBoxes.push({ pos: [0, 5.8, -135.5], scale: [13.4, 2.4, 5.0] });
  stoneBoxes.push({ pos: [0, 5.8, -175], scale: [13.4, 2.4, 8.5] });

  // Perimeter Sky-Forge pylons & braziers (leaving N/S passages clear)
  const forgePylonCount = 10;
  for (let i = 0; i < forgePylonCount; i++) {
    const ang = (i / forgePylonCount) * Math.PI * 2;
    const fx = Math.sin(ang) * (FORGE_RADIUS - 0.5);
    const fz = FORGE_CENTER_Z + Math.cos(ang) * (FORGE_RADIUS - 0.5);
    if (Math.abs(fx) < 6.5) continue; // Keep entry & exit passages clear
    stoneCyls.push({ pos: [fx, 11.2, fz], scale: [0.82, 8.4, 0.82] });
    brassCaps.push({ pos: [fx, 15.8, fz], scale: [1.05, 1.1, 1.05] });
    brazierSpots.push({
      x: Math.sin(ang) * (FORGE_RADIUS - 2.3),
      y: 7,
      z: FORGE_CENTER_Z + Math.cos(ang) * (FORGE_RADIUS - 2.3),
      phase: i * 0.7,
      scale: 0.95,
    });
  }

  // Molten floor conduits (8 radial glowing brass inlays + concentric ring)
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    brassBoxes.push({
      pos: [Math.sin(ang) * 10.5, 7.03, FORGE_CENTER_Z + Math.cos(ang) * 10.5],
      rot: [0, ang, 0],
      scale: [0.34, 0.07, 17.5],
    });
  }
  const forgeRingGeo = trackGeo(new RingGeometry(11.6, 12.2, 48));
  const forgeRingMesh = new Mesh(forgeRingGeo, materials.gildedBrass);
  forgeRingMesh.rotation.x = -Math.PI * 0.5;
  forgeRingMesh.position.set(0, 7.05, FORGE_CENTER_Z);
  root.add(forgeRingMesh);

  // 3 Colossal Counter-Rotating Gilded Brass Armillary Rings (r = 22m, 26m, 30m)
  const armillaryCenter = new Vector3(0, 21, FORGE_CENTER_Z);
  const armillaryRings: Group[] = [];
  const armillaryRadii = [22, 26, 30];
  const armillaryNodeGeo = trackGeo(new OctahedronGeometry(0.68, 0));

  for (let rIdx = 0; rIdx < armillaryRadii.length; rIdx++) {
    const radius = armillaryRadii[rIdx];
    const ringGroup = new Group();
    ringGroup.position.copy(armillaryCenter);

    const torusGeo = trackGeo(new TorusGeometry(radius, 0.42 + rIdx * 0.06, 10, 56));
    const ringMesh = new Mesh(torusGeo, materials.gildedBrass);
    ringGroup.add(ringMesh);

    // Glowing star nodes studded along each colossal armillary ring (1 InstancedMesh per ring)
    const nodeCount = 8 + rIdx * 2;
    const nodeTransforms: InstanceTransform[] = [];
    for (let n = 0; n < nodeCount; n++) {
      const a = (n / nodeCount) * Math.PI * 2;
      nodeTransforms.push({
        pos: [Math.cos(a) * radius, Math.sin(a) * radius, 0],
        scale: [1, 1, 1],
      });
    }
    const nodesInst = buildInstancedMesh(armillaryNodeGeo, materials.echoCrystal, nodeTransforms);
    ringGroup.add(nodesInst);

    // Stagger initial dramatic celestial tilts
    ringGroup.rotation.set(
      0.55 + rIdx * 0.48,
      rIdx * 0.85,
      rIdx === 1 ? -0.62 : 0.38
    );

    root.add(ringGroup);
    armillaryRings.push(ringGroup);
  }

  // Boss Gate 3 Arch at z = -176
  pushHorseshoeArch(
    stoneBoxes,
    stoneCyls,
    brassBoxes,
    brassCaps,
    0,
    7,
    -176,
    6.9,
    11.4,
    6.5,
    0,
    0.85,
    1.22
  );
  brazierSpots.push({ x: -5.4, y: 7, z: -173, phase: 1.2, scale: 1.12 });
  brazierSpots.push({ x: 5.4, y: 7, z: -173, phase: 3.1, scale: 1.12 });

  // ---------------------------------------------------------------------------
  // STAIRWAY III -> IV (z: -178 to -184, rises y = 7 -> 9)
  // ---------------------------------------------------------------------------
  const stair3Steps = 8;
  for (let i = 0; i < stair3Steps; i++) {
    const t = (i + 0.5) / stair3Steps;
    const sz = lerp(-178, -184, t);
    const sy = lerp(7, 9, (i + 1) / stair3Steps);
    stoneBoxes.push({ pos: [0, sy - 1.2, sz], scale: [13.2, 2.4, 1.0] });
    if (i % 2 === 0) {
      brassBoxes.push({ pos: [0, sy + 0.02, sz + 0.36], scale: [11.6, 0.06, 0.12] });
    }
  }

  // ---------------------------------------------------------------------------
  // ACT IV — QUBBAT AL-SULTAN (z: -178 to -238, elevation y = 9)
  // ---------------------------------------------------------------------------
  // Grand Circular Wet Mirror-Obsidian Throne Arena (radius 26m centered at z = -210)
  stoneCyls.push({ pos: [0, 7.8, THRONE_CENTER_Z], scale: [THRONE_RADIUS, 2.4, THRONE_RADIUS] });
  // Entry throat connecting stairs to arena
  stoneBoxes.push({ pos: [0, 7.8, -185.5], scale: [13.4, 2.4, 6.0] });

  // Royal 8-point inlaid Zellij Sovereign Star Ring on the wet mirror arena floor (1 draw call)
  const throneStarGeo = trackGeo(new CircleGeometry(14.5, 32));
  const throneStarMesh = new Mesh(throneStarGeo, materials.zellijFloor);
  throneStarMesh.rotation.x = -Math.PI * 0.5;
  throneStarMesh.position.set(0, 9.04, THRONE_CENTER_Z);
  root.add(throneStarMesh);

  // Towering Fractured Ribbed Dome Arches (12 ribs curving toward an open oculus to the Black Sun!)
  const ribCount = 12;
  const ribSegments = 8;
  for (let r = 0; r < ribCount; r++) {
    const ang = (r / ribCount) * Math.PI * 2;
    const rx = Math.sin(ang);
    const rz = Math.cos(ang);

    // Leave the southern entry sightline cleanly open (pillar gap around ang ~ 0)
    const isEntryGap = Math.abs(Math.sin(ang)) < 0.28 && Math.cos(ang) > 0.85;
    if (!isEntryGap) {
      // Dramatic perimeter pillar base + shaft + gilded capital
      const px = rx * (THRONE_RADIUS + 0.3);
      const pz = THRONE_CENTER_Z + rz * (THRONE_RADIUS + 0.3);
      stoneBoxes.push({
        pos: [px, 10.2, pz],
        rot: [0, ang, 0],
        scale: [2.4, 2.4, 2.4],
      });
      stoneCyls.push({
        pos: [px, 17.5, pz],
        scale: [0.95, 13.0, 0.95],
      });
      brassCaps.push({
        pos: [px, 24.4, pz],
        rot: [0, ang, 0],
        scale: [1.4, 1.3, 1.4],
      });

      // Perimeter brazier at base of alternating pillars
      if (r % 2 === 1) {
        brazierSpots.push({
          x: rx * (THRONE_RADIUS - 2.1),
          y: 9,
          z: THRONE_CENTER_Z + rz * (THRONE_RADIUS - 2.1),
          phase: r * 0.65,
          scale: 1.15,
        });
      }
    }

    // Fractured curved dome rib rising from y = 24.5 inward toward shattered open oculus (r ~ 11..15m)
    const maxSegs = r % 3 === 0 ? ribSegments - 2 : ribSegments - (r % 2);
    for (let s = 0; s < maxSegs; s++) {
      const t0 = s / ribSegments;
      const t1 = (s + 1) / ribSegments;
      const tm = (t0 + t1) * 0.5;

      const radAt = (t: number) => lerp(THRONE_RADIUS + 0.3, 9.5, Math.pow(t, 1.35));
      const yAt = (t: number) => 24.2 + Math.sin(t * Math.PI * 0.52) * 16.5;

      const r0 = radAt(t0);
      const y0 = yAt(t0);
      const r1 = radAt(t1);
      const y1 = yAt(t1);
      const rm = radAt(tm);
      const ym = yAt(tm);

      const segLen = Math.hypot(r1 - r0, y1 - y0) * 1.14;
      const pitch = Math.atan2(y1 - y0, r0 - r1);

      // Compute oriented rib segment along radial plane
      const qYaw = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), ang);
      const qPitch = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch - Math.PI * 0.5);
      const e = new Euler().setFromQuaternion(qYaw.multiply(qPitch));

      stoneBoxes.push({
        pos: [rx * rm, ym, THRONE_CENTER_Z + rz * rm],
        rot: [e.x, e.y, e.z],
        scale: [1.35, segLen, 1.45],
      });
      brassBoxes.push({
        pos: [rx * (rm - 0.55), ym - 0.35, THRONE_CENTER_Z + rz * (rm - 0.55)],
        rot: [e.x, e.y, e.z],
        scale: [0.32, segLen * 1.02, 0.28],
      });
    }
  }

  // Elevated Royal Throne Plinth at z = -232
  stoneBoxes.push({ pos: [0, 9.3, -231.5], scale: [10.8, 0.6, 7.6] });
  stoneBoxes.push({ pos: [0, 9.85, -232.6], scale: [7.6, 0.55, 5.2] });
  brassBoxes.push({ pos: [0, 9.62, -227.7], scale: [10.8, 0.08, 0.22] });
  brassBoxes.push({ pos: [0, 10.14, -230.0], scale: [7.6, 0.08, 0.22] });
  // Sovereign Obsidian Throne seat & razor-spired Moroccan horseshoe back
  stoneBoxes.push({ pos: [0, 11.1, -233.4], scale: [3.4, 2.0, 2.2] });
  stoneBoxes.push({ pos: [0, 14.8, -234.2], scale: [4.2, 8.8, 0.9] });
  brassBoxes.push({ pos: [0, 15.6, -233.65], scale: [3.2, 7.4, 0.22] });
  // Twin gilded throne flanking obelisks
  for (const side of [-1, 1]) {
    stoneBoxes.push({ pos: [side * 3.8, 13.8, -233.2], scale: [1.1, 7.6, 1.1] });
    brassCaps.push({ pos: [side * 3.8, 18.2, -233.2], scale: [0.65, 1.4, 0.65] });
  }

  // (Static InstancedMesh commit moved below Shrines/Echoes/Altar to batch their pedestals!)

  // ---------------------------------------------------------------------------
  // 4. INSTANCED BRAZIERS & ANIMATED FLAMES (2 draw calls)
  // ---------------------------------------------------------------------------
  const brazierBowls: InstanceTransform[] = [];
  for (const b of brazierSpots) {
    const s = b.scale;
    brazierBowls.push({
      pos: [b.x, b.y + 0.92 * s, b.z],
      scale: [0.65 * s, 1.85 * s, 0.65 * s],
    });
  }
  const brazierStandGeo = trackGeo(new CylinderGeometry(0.92, 0.42, 1, 8));
  root.add(buildInstancedMesh(brazierStandGeo, materials.gildedBrass, brazierBowls));

  const flameGeo = trackGeo(createCrossedFlameGeo(1.15, 1.75));
  const brazierFlameInst = new InstancedMesh(
    flameGeo,
    materials.brazierFire,
    Math.max(1, brazierSpots.length)
  );
  brazierFlameInst.frustumCulled = false;
  root.add(brazierFlameInst);

  // ---------------------------------------------------------------------------
  // 5. SWAYING IRON CHAINS (1 draw call, animated in update)
  // ---------------------------------------------------------------------------
  let totalChainLinks = 0;
  for (const c of chainAnchors) totalChainLinks += c.links;
  const chainLinkGeo = trackGeo(new TorusGeometry(0.22, 0.055, 5, 8));
  const chainInst = new InstancedMesh(
    chainLinkGeo,
    materials.obsidianStone,
    Math.max(1, totalChainLinks)
  );
  chainInst.frustumCulled = false;
  root.add(chainInst);

  // ---------------------------------------------------------------------------
  // 6. SEAL GATES 1, 2, 3 (Slides & dissolves dramatically when unlocked)
  // ---------------------------------------------------------------------------
  const gateConfigs = [
    { z: -54, y: 0 },
    { z: -122, y: 3 },
    { z: -176, y: 7 },
  ];
  const doorGeo = trackGeo(new BoxGeometry(6.1, 10.2, 0.72));
  const sealGeo = trackGeo(new TorusGeometry(2.1, 0.22, 8, 8));
  const gates: GateRig[] = [];

  for (const cfg of gateConfigs) {
    const leftDoor = new Mesh(doorGeo, materials.obsidianStone);
    leftDoor.position.set(-3.08, cfg.y + 5.1, cfg.z);
    root.add(leftDoor);

    const rightDoor = new Mesh(doorGeo, materials.obsidianStone);
    rightDoor.position.set(3.08, cfg.y + 5.1, cfg.z);
    root.add(rightDoor);

    const sealRing = new Mesh(sealGeo, materials.gildedBrass);
    sealRing.position.set(0, cfg.y + 5.0, cfg.z + 0.48);
    root.add(sealRing);

    gates.push({
      z: cfg.z,
      y: cfg.y,
      leftDoor,
      rightDoor,
      sealRing,
      targetOpen: false,
      progress: 0,
    });
  }

  // ---------------------------------------------------------------------------
  // 7. FANOUS SHRINES 0, 1, 2 (Shrine 0: z=-46, Shrine 1: z=-114, Shrine 2: z=-170)
  // ---------------------------------------------------------------------------
  const shrineConfigs: Array<{ id: number; act: 0 | 1 | 2; x: number; y: number; z: number }> = [
    { id: 0, act: 0, x: 0, y: 0, z: -46 },
    { id: 1, act: 1, x: 0, y: 3, z: -114 },
    { id: 2, act: 2, x: 0, y: 7, z: -170 },
  ];
  const shrineFlameGeo = trackGeo(createCrossedFlameGeo(0.95, 1.55));
  const shrines: CitadelShrine[] = [];

  for (const cfg of shrineConfigs) {
    // Pedestal & lantern cage baked into static instanced geometry to save draw calls
    stoneCyls.push({ pos: [cfg.x, cfg.y + 0.55, cfg.z], scale: [0.82, 1.1, 0.82] });
    brassCaps.push({ pos: [cfg.x, cfg.y + 1.35, cfg.z], scale: [0.76, 0.55, 0.76] });
    brassCaps.push({ pos: [cfg.x, cfg.y + 2.95, cfg.z], scale: [0.58, 0.45, 0.58] });

    const shrineGroup = new Group();
    shrineGroup.position.set(cfg.x, cfg.y, cfg.z);

    const flameMesh = new Mesh(shrineFlameGeo, materials.shrineFlame);
    flameMesh.position.y = 1.55;
    flameMesh.scale.setScalar(0.001);
    flameMesh.visible = false;
    shrineGroup.add(flameMesh);

    root.add(shrineGroup);
    shrines.push({
      id: cfg.id,
      act: cfg.act,
      x: cfg.x,
      y: cfg.y,
      z: cfg.z,
      lit: false,
      lightMesh: flameMesh,
    });
  }

  // ---------------------------------------------------------------------------
  // 8. 3 MEMORY ECHO MONOLITHS (Natural sightlines in Act II & Act III)
  // ---------------------------------------------------------------------------
  const echoConfigs = [
    { id: 'echo_1', act: 1, x: -11.5, y: 3, z: -76 },
    { id: 'echo_2', act: 1, x: 11.5, y: 3, z: -104 },
    { id: 'echo_3', act: 2, x: -11.0, y: 7, z: -146 },
  ];
  const echoCrystalGeo = trackGeo(new OctahedronGeometry(0.58, 0));
  const echoes: CitadelEcho[] = [];

  for (const cfg of echoConfigs) {
    // Cradle pedestal baked into static instanced geometry
    stoneCyls.push({ pos: [cfg.x, cfg.y + 0.35, cfg.z], scale: [0.85, 0.7, 0.85] });
    brassCaps.push({ pos: [cfg.x, cfg.y + 0.85, cfg.z], scale: [0.68, 0.32, 0.68] });

    const echoGroup = new Group();
    echoGroup.position.set(cfg.x, cfg.y, cfg.z);

    const crystal = new Mesh(echoCrystalGeo, materials.echoCrystal);
    crystal.position.y = 1.95;
    crystal.scale.set(0.75, 1.75, 0.75);
    echoGroup.add(crystal);

    root.add(echoGroup);
    echoes.push({
      id: cfg.id,
      act: cfg.act,
      x: cfg.x,
      y: cfg.y,
      z: cfg.z,
      discovered: false,
      mesh: crystal,
    });
  }

  // ---------------------------------------------------------------------------
  // 9. ASTROLABE OATH ALTAR (Act III, z = -152)
  // ---------------------------------------------------------------------------
  stoneCyls.push({ pos: [0, 7.7, OATH_ALTAR_Z], scale: [1.45, 1.4, 1.45] });
  brassCaps.push({ pos: [0, 8.52, OATH_ALTAR_Z], scale: [1.15, 0.26, 1.15] });

  const oathAltarGroup = new Group();
  oathAltarGroup.position.set(0, 7, OATH_ALTAR_Z);

  const altarOuterRing = new Mesh(
    trackGeo(new TorusGeometry(1.15, 0.08, 8, 28)),
    materials.gildedBrass
  );
  altarOuterRing.position.y = 2.65;
  oathAltarGroup.add(altarOuterRing);

  const altarInnerRing = new Mesh(
    trackGeo(new TorusGeometry(0.78, 0.065, 8, 24)),
    materials.gildedBrass
  );
  altarInnerRing.position.y = 2.65;
  oathAltarGroup.add(altarInnerRing);

  const altarCore = new Mesh(
    trackGeo(new OctahedronGeometry(0.36, 0)),
    materials.echoCrystal
  );
  altarCore.position.y = 2.65;
  oathAltarGroup.add(altarCore);

  root.add(oathAltarGroup);
  const oathAltar: CitadelOathAltar = {
    x: 0,
    y: 7,
    z: OATH_ALTAR_Z,
    mesh: oathAltarGroup,
  };

  // ---------------------------------------------------------------------------
  // 9b. COMMIT STATIC INSTANCED ARCHITECTURE (4 draw calls total!)
  // ---------------------------------------------------------------------------
  const unitBoxGeo = trackGeo(new BoxGeometry(1, 1, 1));
  const unitCylGeo = trackGeo(new CylinderGeometry(1, 1, 1, 12));
  const capitalGeo = trackGeo(new CylinderGeometry(1.15, 0.72, 1, 8));

  root.add(buildInstancedMesh(unitBoxGeo, materials.obsidianStone, stoneBoxes));
  root.add(buildInstancedMesh(unitCylGeo, materials.obsidianStone, stoneCyls));
  root.add(buildInstancedMesh(unitBoxGeo, materials.gildedBrass, brassBoxes));
  root.add(buildInstancedMesh(capitalGeo, materials.gildedBrass, brassCaps));

  // ---------------------------------------------------------------------------
  // 10. BRIGHT MOONLIT INDIGO + WARM GILDED RIM LIGHTING RIG (BDO-Grade Readability)
  // ---------------------------------------------------------------------------
  const hemiLight = new HemisphereLight(0x7a96e0, 0x4d3826, 1.45);
  root.add(hemiLight);

  // Cool silver-blue moonlight key light sculpting arches, basalt & glossy armor
  const moonKeyLight = new DirectionalLight(0xc8dcff, 3.4);
  moonKeyLight.position.set(36, 72, -90);
  root.add(moonKeyLight);
  root.add(moonKeyLight.target);

  // Secondary warm gilded rim directional light from opposite angle for crisp BDO silhouettes
  const gildedRimLight = new DirectionalLight(0xffb968, 1.15);
  gildedRimLight.position.set(-42, 46, 38);
  root.add(gildedRimLight);
  root.add(gildedRimLight.target);

  // Boosted pooled local lights (2.2x intensity, wide reach) tracking braziers, acts & lit shrines
  const warmPoolA = new PointLight(0xffa447, 9.2, 34, 1.25);
  const warmPoolB = new PointLight(0xffbb5e, 8.0, 32, 1.25);
  const astralPool = new PointLight(0x9a84ff, 8.8, 44, 1.25);
  const shrinePool = new PointLight(0xffd478, 0.0, 32, 1.25);
  root.add(warmPoolA, warmPoolB, astralPool, shrinePool);

  // ---------------------------------------------------------------------------
  // 11. SPATIAL QUERIES: getActAtZ, getGroundHeight, constrainPosition
  // ---------------------------------------------------------------------------
  const getActAtZ = (z: number): ActId => {
    if (z > -56) return 0;
    if (z > -124) return 1;
    if (z > -178) return 2;
    return 3;
  };

  const getGroundHeight = (x: number, z: number): number => {
    if (z >= -56) return 0;
    if (z >= -64) {
      return 3 * clamp((-56 - z) / 8, 0, 1);
    }
    if (z >= -124) return 3;
    if (z >= -134) {
      return 3 + 4 * clamp((-124 - z) / 10, 0, 1);
    }
    if (z >= -178) return 7;
    if (z >= -184) {
      return 7 + 2 * clamp((-178 - z) / 6, 0, 1);
    }
    // Act IV Royal Throne stepped dais gentle lift
    if (z < -227.5 && Math.abs(x) < 5.4) {
      const daisT = clamp((-227.5 - z) / 3.5, 0, 1);
      return 9 + 0.9 * daisT;
    }
    return 9;
  };

  const constrainPosition = (
    rawX: number,
    rawZ: number,
    radius: number,
    unlockedAct: number
  ): { x: number; z: number } => {
    let x = rawX;
    let z = clamp(rawZ, -234.5 + radius, 13.0 - radius);

    // Sealed Gate Z barriers (passable once gate is opened OR unlockedAct surpasses gate)
    if (!gates[0].targetOpen && unlockedAct < 1 && z < -52.8 + radius) {
      z = -52.8 + radius;
    }
    if (!gates[1].targetOpen && unlockedAct < 2 && z < -120.8 + radius) {
      z = -120.8 + radius;
    }
    if (!gates[2].targetOpen && unlockedAct < 3 && z < -174.8 + radius) {
      z = -174.8 + radius;
    }

    // Lateral & Arena walkable boundary constraints
    if (z >= 4) {
      const maxX = Math.max(1, 8.0 - radius);
      x = clamp(x, -maxX, maxX);
    } else if (z >= -64) {
      const maxX = Math.max(1, 6.0 - radius);
      x = clamp(x, -maxX, maxX);
    } else if (z >= -120) {
      const maxX = Math.max(1, 15.2 - radius);
      x = clamp(x, -maxX, maxX);

      // Push cleanly outside central broken obsidian fountain in Act II
      const fdx = x;
      const fdz = z - FOUNTAIN_CENTER_Z;
      const fDist = Math.hypot(fdx, fdz);
      const minFDist = FOUNTAIN_RADIUS + radius;
      if (fDist < minFDist) {
        const inv = fDist > 0.0001 ? 1 / fDist : 1;
        x = (fDist > 0.0001 ? fdx * inv : 1) * minFDist;
        z = FOUNTAIN_CENTER_Z + (fDist > 0.0001 ? fdz * inv : 0) * minFDist;
      }
    } else if (z >= -134) {
      const maxX = Math.max(1, 6.0 - radius);
      x = clamp(x, -maxX, maxX);
    } else if (z >= -174) {
      // Act III circular Sky-Forge Dais seamlessly merged with N/S bridges
      const dz = z - FORGE_CENTER_Z;
      const effR = Math.max(2, FORGE_RADIUS - 0.65 - radius);
      const circleMaxX = Math.abs(dz) < effR ? Math.sqrt(effR * effR - dz * dz) : 0;
      const maxX = Math.max(6.0 - radius, circleMaxX);
      x = clamp(x, -maxX, maxX);

      // Push cleanly around the Astrolabe Oath Altar pedestal
      const adx = x;
      const adz = z - OATH_ALTAR_Z;
      const aDist = Math.hypot(adx, adz);
      const minADist = OATH_ALTAR_RADIUS + radius;
      if (aDist < minADist) {
        const inv = aDist > 0.0001 ? 1 / aDist : 1;
        x = (aDist > 0.0001 ? adx * inv : 1) * minADist;
        z = OATH_ALTAR_Z + (aDist > 0.0001 ? adz * inv : 0) * minADist;
      }
    } else if (z >= -184) {
      const maxX = Math.max(1, 6.0 - radius);
      x = clamp(x, -maxX, maxX);
    } else {
      // Act IV Grand Circular Throne Arena seamlessly merged with southern entry throat
      const dz = z - THRONE_CENTER_Z;
      const effR = Math.max(3, THRONE_RADIUS - 0.85 - radius);
      const dist = Math.hypot(x, dz);
      const inEntryThroat = z > -188 && Math.abs(x) <= 6.0 - radius;
      if (!inEntryThroat && dist > effR) {
        const s = effR / dist;
        x *= s;
        z = THRONE_CENTER_Z + dz * s;
      }
      // Keep out of the solid throne backrest
      if (z < -231.5 + radius && Math.abs(x) < 3.6 + radius) {
        z = -231.5 + radius;
      }
    }

    return { x, z };
  };

  // ---------------------------------------------------------------------------
  // 12. INTERACTIVE STATE MUTATORS
  // ---------------------------------------------------------------------------
  const setShrineLit = (id: number, lit: boolean): void => {
    const s = shrines.find((sh) => sh.id === id);
    if (!s) return;
    s.lit = lit;
    if (lit) {
      s.lightMesh.visible = true;
    }
  };

  const setEchoDiscovered = (id: string): void => {
    const e = echoes.find((ec) => ec.id === id);
    if (!e) return;
    e.discovered = true;
  };

  const setGateOpen = (gateIndex: number, open: boolean): void => {
    const g = gates[gateIndex];
    if (!g) return;
    g.targetOpen = open;
  };

  // ---------------------------------------------------------------------------
  // 13. PER-FRAME ANIMATION & POOLED LIGHTING UPDATE
  // ---------------------------------------------------------------------------
  const tempDummy = new Object3D();
  const tempColorA = new Color();
  const tempColorB = new Color();
  const tempLightTarget = new Vector3();

  const update = (
    dt: number,
    time: number,
    playerPos: Vec3Like,
    bossPhase: number
  ): void => {
    const smooth = 1 - Math.exp(-Math.min(dt, 0.1) * 5.0);

    // Keep Eclipse Sky Dome centered on player horizontally so Black Sun looms infinitely
    skyMesh.position.set(playerPos.x, 0, playerPos.z);

    // Subtle abyssal mist vertical breathe
    mistUpper.position.y = -11 + Math.sin(time * 0.35) * 0.65;

    // Counter-rotate the 3 colossal Act III armillary rings
    const ringBoost = bossPhase >= 2 ? 1.85 : 1.0;
    armillaryRings[0].rotation.z += dt * 0.22 * ringBoost;
    armillaryRings[0].rotation.y += dt * 0.08 * ringBoost;
    armillaryRings[1].rotation.z -= dt * 0.16 * ringBoost;
    armillaryRings[1].rotation.x += dt * 0.06 * ringBoost;
    armillaryRings[2].rotation.y -= dt * 0.11 * ringBoost;
    armillaryRings[2].rotation.z += dt * 0.09 * ringBoost;

    // Animate Astrolabe Oath Altar floating rings & core
    altarOuterRing.rotation.y = time * 0.75;
    altarOuterRing.rotation.x = Math.sin(time * 0.5) * 0.38;
    altarInnerRing.rotation.x = -time * 1.15;
    altarInnerRing.rotation.z = time * 0.65;
    altarCore.rotation.y = time * 1.4;
    altarCore.position.y = 2.65 + Math.sin(time * 2.2) * 0.14;

    // Animate Fountain upward astral beam pulse
    fountainShaft.rotation.y = time * 0.28;
    const shaftPulse = 0.92 + Math.sin(time * 2.4) * 0.08;
    fountainShaft.scale.set(shaftPulse, 1, shaftPulse);

    // Animate Brazier flames (base anchored cleanly in the gilded bowl!)
    for (let i = 0; i < brazierSpots.length; i++) {
      const b = brazierSpots[i];
      const flicker = 0.88 + Math.sin(time * 9.5 + b.phase) * 0.12 + Math.cos(time * 15.2 + b.phase * 1.7) * 0.06;
      tempDummy.position.set(b.x, b.y + 1.62 * b.scale, b.z);
      tempDummy.rotation.set(0, b.phase, 0);
      tempDummy.scale.set(b.scale * (0.94 + flicker * 0.08), b.scale * flicker, b.scale * (0.94 + flicker * 0.08));
      tempDummy.updateMatrix();
      brazierFlameInst.setMatrixAt(i, tempDummy.matrix);
    }
    brazierFlameInst.instanceMatrix.needsUpdate = true;

    // Animate swaying hanging iron chains
    let linkIdx = 0;
    for (let c = 0; c < chainAnchors.length; c++) {
      const ch = chainAnchors[c];
      const sway = Math.sin(time * 1.35 + ch.phase) * 0.14;
      const swayZ = Math.cos(time * 1.05 + ch.phase * 1.3) * 0.08;
      const step = ch.length / ch.links;
      for (let k = 0; k < ch.links; k++) {
        const frac = (k + 0.5) / ch.links;
        const dx = Math.sin(sway * frac) * (step * (k + 1));
        const dz = Math.sin(swayZ * frac) * (step * (k + 1));
        tempDummy.position.set(ch.x + dx, ch.y - step * (k + 0.5), ch.z + dz);
        tempDummy.rotation.set(swayZ * frac, (k % 2) * Math.PI * 0.5, sway * frac);
        tempDummy.scale.set(1, 1.35, 1);
        tempDummy.updateMatrix();
        chainInst.setMatrixAt(linkIdx++, tempDummy.matrix);
      }
    }
    chainInst.instanceMatrix.needsUpdate = true;

    // Animate Seal Gates sliding & sinking open dramatically
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      const target = g.targetOpen ? 1 : 0;
      g.progress = lerp(g.progress, target, 1 - Math.exp(-Math.min(dt, 0.1) * 2.6));
      const p = g.progress;
      const slide = p * 5.6;
      const sink = p * p * 3.2;

      g.leftDoor.position.set(-3.08 - slide, g.y + 5.1 - sink, g.z);
      g.rightDoor.position.set(3.08 + slide, g.y + 5.1 - sink, g.z);
      g.leftDoor.visible = p < 0.985;
      g.rightDoor.visible = p < 0.985;

      g.sealRing.rotation.z = time * (0.4 + p * 3.5);
      const sealScale = Math.max(0.001, 1 - p * 1.25);
      g.sealRing.scale.setScalar(sealScale);
      g.sealRing.visible = p < 0.82;
    }

    // Animate Fanous Shrines
    let nearestLitShrine: CitadelShrine | null = null;
    let nearestLitDist = Infinity;
    for (const s of shrines) {
      const targetScale = s.lit ? 1 : 0.001;
      const curScale = lerp(s.lightMesh.scale.x, targetScale, smooth * 1.4);
      s.lightMesh.scale.set(
        curScale,
        curScale * (1.25 + Math.sin(time * 6.5 + s.id) * 0.14),
        curScale
      );
      s.lightMesh.rotation.y = time * 0.9 + s.id;
      s.lightMesh.position.y = 1.55;
      s.lightMesh.visible = curScale > 0.02;

      if (s.lit) {
        const d = Math.hypot(playerPos.x - s.x, playerPos.z - s.z);
        if (d < nearestLitDist) {
          nearestLitDist = d;
          nearestLitShrine = s;
        }
      }
    }

    // Animate Memory Echo crystals
    for (let i = 0; i < echoes.length; i++) {
      const e = echoes[i];
      const targetScale = e.discovered ? 0.38 : 1.0;
      const cur = lerp(e.mesh.scale.x / 0.75, targetScale, smooth);
      e.mesh.scale.set(0.75 * cur, 1.75 * cur, 0.75 * cur);
      e.mesh.rotation.y = time * (e.discovered ? 0.4 : 1.25) + i;
      e.mesh.position.y = (e.discovered ? 1.45 : 1.95) + Math.sin(time * 2.3 + i * 1.7) * (e.discovered ? 0.05 : 0.16);
    }

    // Smoothly track Moon Key + Opposite Gilded Rim + Pooled Local PointLights around the player & active Act
    moonKeyLight.position.set(playerPos.x + 34, playerPos.y + 68, playerPos.z - 55);
    moonKeyLight.target.position.set(playerPos.x, playerPos.y, playerPos.z - 12);
    moonKeyLight.target.updateMatrixWorld();

    gildedRimLight.position.set(playerPos.x - 42, playerPos.y + 44, playerPos.z + 36);
    gildedRimLight.target.position.set(playerPos.x, playerPos.y, playerPos.z - 8);
    gildedRimLight.target.updateMatrixWorld();

    // Find 2 nearest braziers to player for warm pool lights
    let bestA = brazierSpots[0];
    let bestB = brazierSpots[1];
    let distA = Infinity;
    let distB = Infinity;
    for (let i = 0; i < brazierSpots.length; i++) {
      const b = brazierSpots[i];
      const d = (b.x - playerPos.x) ** 2 + (b.z - playerPos.z) ** 2;
      if (d < distA) {
        distB = distA;
        bestB = bestA;
        distA = d;
        bestA = b;
      } else if (d < distB) {
        distB = d;
        bestB = b;
      }
    }

    tempLightTarget.set(bestA.x, bestA.y + 3.0, bestA.z);
    warmPoolA.position.lerp(tempLightTarget, smooth);
    tempLightTarget.set(bestB.x, bestB.y + 3.0, bestB.z);
    warmPoolB.position.lerp(tempLightTarget, smooth);
    warmPoolA.intensity = 9.0 + Math.sin(time * 7.2) * 0.95;
    warmPoolB.intensity = 7.8 + Math.cos(time * 6.4) * 0.85;

    // Astral Pool Light adapts dramatically to the active Act & Boss Phase
    const act = getActAtZ(playerPos.z);
    if (act === 0) {
      tempLightTarget.set(0, 8.5, Math.min(playerPos.z - 14, -10));
      astralPool.position.lerp(tempLightTarget, smooth);
      tempColorA.setHex(0x8da0ff);
      astralPool.color.lerp(tempColorA, smooth);
      astralPool.intensity = lerp(astralPool.intensity, 6.8, smooth);
    } else if (act === 1) {
      tempLightTarget.set(0, 10.5, FOUNTAIN_CENTER_Z);
      astralPool.position.lerp(tempLightTarget, smooth);
      tempColorA.setHex(0xf2bd63);
      astralPool.color.lerp(tempColorA, smooth);
      astralPool.intensity = lerp(astralPool.intensity, 10.5, smooth);
    } else if (act === 2) {
      tempLightTarget.set(0, 13.5, OATH_ALTAR_Z);
      astralPool.position.lerp(tempLightTarget, smooth);
      tempColorA.setHex(0xb48eff);
      astralPool.color.lerp(tempColorA, smooth);
      astralPool.intensity = lerp(astralPool.intensity, 11.2, smooth);
    } else {
      tempLightTarget.set(0, 17, THRONE_CENTER_Z);
      astralPool.position.lerp(tempLightTarget, smooth);
      const bossHex = bossPhase >= 3 ? 0xff5a2c : bossPhase === 2 ? 0xc86eff : 0xffc05c;
      tempColorB.setHex(bossHex);
      astralPool.color.lerp(tempColorB, smooth);
      astralPool.intensity = lerp(astralPool.intensity, bossPhase >= 2 ? 15.5 : 11.8, smooth);
    }

    // Lit Shrine Pool Light
    if (nearestLitShrine) {
      tempLightTarget.set(
        nearestLitShrine.x,
        nearestLitShrine.y + 3.0,
        nearestLitShrine.z
      );
      shrinePool.position.lerp(tempLightTarget, smooth);
      shrinePool.intensity = lerp(
        shrinePool.intensity,
        12.0 + Math.sin(time * 5.2) * 1.1,
        smooth
      );
    } else {
      shrinePool.intensity = lerp(shrinePool.intensity, 0, smooth);
    }
  };

  const dispose = (): void => {
    scene.remove(root);
    for (const g of geometriesToDispose) {
      g.dispose();
    }
    for (const m of localMaterialsToDispose) {
      m.dispose();
    }
  };

  return {
    root,
    shrines,
    echoes,
    oathAltar,
    getGroundHeight,
    constrainPosition,
    getActAtZ,
    setShrineLit,
    setEchoDiscovered,
    setGateOpen,
    update,
    dispose,
  };
}
