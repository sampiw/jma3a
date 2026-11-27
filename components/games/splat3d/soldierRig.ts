/**
 * Splat 3D: Medina Paintball — Character Rig, Stylized Paintball Markers,
 * Optimized 2-Bone Arm IK (single matrixWorld pass per frame), and 1P Viewmodel.
 *
 * Uses `/models/shooter/Soldier.glb` (`vanguard_Mesh`, `vanguard_visor`, Mixamo clips `Idle`/`Walk`/`Run`)
 * with an automatic procedural fallback rig for offline/headless environments.
 */

import * as THREE from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";

export type SplatTeam = "cyan" | "coral";
export type SplatWeaponId = "MARKER" | "SPLATTER" | "LONGSHOT";
export type SplatStance = "stand" | "crouch" | "air";

export interface TeamVisualPalette {
  primaryHex: number;
  trimHex: number;
  armorTintHex: number;
  cssPrimary: string;
  cssTrim: string;
}

export const SPLAT_TEAM_PALETTES: Record<SplatTeam, TeamVisualPalette> = {
  cyan: {
    primaryHex: 0x00f2fe,
    trimHex: 0x0ea5e9,
    armorTintHex: 0x1e3a4c,
    cssPrimary: "#00f2fe",
    cssTrim: "#0ea5e9",
  },
  coral: {
    primaryHex: 0xff4b6e,
    trimHex: 0xf97316,
    armorTintHex: 0x4a1d28,
    cssPrimary: "#ff4b6e",
    cssTrim: "#f97316",
  },
};

export function getOppositeTeam(team: SplatTeam): SplatTeam {
  return team === "cyan" ? "coral" : "cyan";
}

// -----------------------------------------------------------------------------
// GLB Asset Preload & Cache
// -----------------------------------------------------------------------------

const SOLDIER_GLB_URL = "/models/shooter/Soldier.glb";

let cachedSoldierGltf: GLTF | null = null;
let soldierLoadPromise: Promise<GLTF | null> | null = null;

export function loadSoldierGltf(): Promise<GLTF | null> {
  if (cachedSoldierGltf) return Promise.resolve(cachedSoldierGltf);
  if (soldierLoadPromise) return soldierLoadPromise;
  if (typeof window === "undefined") return Promise.resolve(null);

  const loader = new GLTFLoader();
  soldierLoadPromise = new Promise<GLTF | null>((resolve) => {
    loader.load(
      SOLDIER_GLB_URL,
      (gltf) => {
        gltf.scene.updateMatrixWorld(true);
        cachedSoldierGltf = gltf;
        resolve(gltf);
      },
      undefined,
      () => resolve(null)
    );
  });
  return soldierLoadPromise;
}

export function preloadSoldierAsset(): Promise<boolean> {
  return loadSoldierGltf().then((g) => Boolean(g));
}

// -----------------------------------------------------------------------------
// Fresnel Spawn-Shield Shader
// -----------------------------------------------------------------------------

function createSpawnShieldMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying float vLocalY;
      void main() {
        vLocalY = position.y;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying float vLocalY;

      void main() {
        if (uOpacity <= 0.005) discard;
        float ndv = clamp(dot(normalize(vNormalW), normalize(vViewDir)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.35);
        float scan = 0.85 + 0.15 * sin(vLocalY * 18.0 - uTime * 6.5);
        float pulse = 0.88 + 0.12 * sin(uTime * 5.0);
        float alpha = clamp((fresnel * 0.92 + 0.08) * scan * pulse * uOpacity, 0.0, 0.88);
        vec3 col = mix(uColor, vec3(1.0), fresnel * 0.42);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

// -----------------------------------------------------------------------------
// Procedural Stylized Paintball Markers
// -----------------------------------------------------------------------------

function collectDisposableResources(
  root: THREE.Object3D,
  geometries: Set<THREE.BufferGeometry>,
  materials: Set<THREE.Material>
): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (Array.isArray(mesh.material)) {
      for (const m of mesh.material) materials.add(m);
    } else if (mesh.material) {
      materials.add(mesh.material);
    }
  });
}

function disposeObjectSubtree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  collectDisposableResources(root, geos, mats);
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

/**
 * Builds a clearly recognizable stylized 3D paintball marker (+Z = muzzle forward).
 * Features: anodized ported barrel with rings, angled gravity-fed top/side hopper
 * with visible team-colored paintballs inside, rear compressed-air HPA tank stock,
 * and glowing pressure strip.
 *
 * Stores `group.userData.muzzleLocalPos: THREE.Vector3` for accurate muzzle VFX placement.
 */
export function buildPaintballMarker(
  weapon: SplatWeaponId,
  team: SplatTeam
): THREE.Group {
  const pal = SPLAT_TEAM_PALETTES[team];
  const group = new THREE.Group();
  group.name = `PaintballMarker_${weapon}_${team}`;

  // Shared materials per marker instance (disposed cleanly with marker)
  const matteDark = new THREE.MeshStandardMaterial({
    color: 0x1b2230,
    roughness: 0.48,
    metalness: 0.35,
  });
  const anodizedBody = new THREE.MeshStandardMaterial({
    color: pal.trimHex,
    roughness: 0.28,
    metalness: 0.72,
  });
  const alloySilver = new THREE.MeshStandardMaterial({
    color: 0xb8c4d4,
    roughness: 0.24,
    metalness: 0.85,
  });
  const carbonTank = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.32,
    metalness: 0.45,
  });
  const glowStrip = new THREE.MeshStandardMaterial({
    color: pal.primaryHex,
    emissive: pal.primaryHex,
    emissiveIntensity: 1.35,
    roughness: 0.15,
    metalness: 0.2,
  });
  const hopperShell = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.18,
    metalness: 0.15,
    transparent: true,
    opacity: 0.56,
  });
  const paintballMat = new THREE.MeshStandardMaterial({
    color: pal.primaryHex,
    emissive: pal.primaryHex,
    emissiveIntensity: 0.55,
    roughness: 0.12,
    metalness: 0.1,
  });

  // Ergonomic pistol grip + trigger guard (Right hand grip @ y = -0.065, z = 0.01)
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.05), matteDark);
  grip.position.set(0, -0.064, 0.012);
  grip.rotation.x = -0.25;
  group.add(grip);

  const triggerGuard = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.044, 0.065), alloySilver);
  triggerGuard.position.set(0, -0.036, 0.052);
  group.add(triggerGuard);

  // Rear Compressed-Air HPA Tank Stock (iconic paintball marker silhouette!)
  const regCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.022, 0.07, 10),
    alloySilver
  );
  regCollar.rotation.x = Math.PI / 2;
  regCollar.position.set(0, -0.072, -0.05);
  group.add(regCollar);

  const hpaTankRadius = weapon === "SPLATTER" ? 0.05 : 0.042;
  const hpaTankLen = weapon === "LONGSHOT" ? 0.17 : 0.14;
  const hpaTank = new THREE.Mesh(
    new THREE.CapsuleGeometry(hpaTankRadius, hpaTankLen, 6, 12),
    carbonTank
  );
  hpaTank.rotation.x = Math.PI / 2;
  hpaTank.position.set(0, -0.072, -0.155);
  group.add(hpaTank);

  const tankRing = new THREE.Mesh(
    new THREE.TorusGeometry(hpaTankRadius + 0.002, 0.006, 6, 16),
    glowStrip
  );
  tankRing.position.set(0, -0.072, -0.125);
  group.add(tankRing);

  // Macroline braided air hose connecting grip bottom to front regulator
  const airLine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.007, 0.16, 6),
    alloySilver
  );
  airLine.rotation.x = Math.PI / 2;
  airLine.position.set(0.022, -0.092, 0.085);
  group.add(airLine);

  const muzzleLocalPos = new THREE.Vector3(0, 0.03, 0.62);

  if (weapon === "MARKER") {
    // Compact tournament speedball marker
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.084, 0.27), anodizedBody);
    body.position.set(0, 0.015, 0.1);
    group.add(body);

    // Side glowing pressure strips
    for (const sx of [-0.031, 0.031]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.018, 0.21), glowStrip);
      strip.position.set(sx, 0.022, 0.105);
      group.add(strip);
    }

    // Front vertical regulator (Left hand support grip)
    const frontReg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.022, 0.11, 10),
      matteDark
    );
    frontReg.position.set(0, -0.048, 0.22);
    frontReg.rotation.x = 0.14;
    group.add(frontReg);

    // Ported anodized barrel
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017, 0.021, 0.36, 12),
      anodizedBody
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.024, 0.41);
    group.add(barrel);

    // Porting rings + glowing tip collar
    for (const pz of [0.31, 0.39, 0.47, 0.54]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.02, 0.004, 6, 12),
        pz === 0.54 ? glowStrip : alloySilver
      );
      ring.position.set(0, 0.024, pz);
      group.add(ring);
    }

    // Angled gravity-fed paintball hopper on top with visible paintballs inside
    const feedneck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.02, 0.055, 10),
      alloySilver
    );
    feedneck.position.set(0, 0.078, 0.16);
    feedneck.rotation.x = -0.18;
    group.add(feedneck);

    const hopperGroup = new THREE.Group();
    hopperGroup.position.set(0, 0.145, 0.14);
    hopperGroup.rotation.x = -0.22;
    const hopperPod = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), hopperShell);
    hopperPod.scale.set(0.86, 0.85, 1.38);
    hopperGroup.add(hopperPod);

    const hopperLid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.042, 0.016, 10),
      anodizedBody
    );
    hopperLid.position.set(0, 0.058, -0.02);
    hopperGroup.add(hopperLid);

    // Visible glowing paintballs nestled inside hopper
    const ballOffsets: [number, number, number][] = [
      [-0.018, -0.01, 0.025],
      [0.02, -0.008, 0.018],
      [0.0, 0.015, -0.015],
      [-0.012, -0.018, -0.03],
    ];
    for (const [bx, by, bz] of ballOffsets) {
      const pb = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 6), paintballMat);
      pb.position.set(bx, by, bz);
      hopperGroup.add(pb);
    }
    group.add(hopperGroup);

    muzzleLocalPos.set(0, 0.024, 0.6);
  } else if (weapon === "SPLATTER") {
    // Wide dual-barrel splatter cannon with oversized drum hopper
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.096, 0.3), matteDark);
    body.position.set(0, 0.016, 0.11);
    group.add(body);

    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.024, 0.28), anodizedBody);
    topPlate.position.set(0, 0.068, 0.12);
    group.add(topPlate);

    // Dual wide ported barrels side-by-side
    for (const bx of [-0.027, 0.027]) {
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.024, 0.36, 12),
        anodizedBody
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(bx, 0.028, 0.41);
      group.add(barrel);

      const muzzleFlare = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.023, 0.055, 12),
        glowStrip
      );
      muzzleFlare.rotation.x = Math.PI / 2;
      muzzleFlare.position.set(bx, 0.028, 0.59);
      group.add(muzzleFlare);
    }

    // Heavy pump foregrip (Left hand support)
    const pump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.038, 0.17, 10),
      matteDark
    );
    pump.rotation.x = Math.PI / 2;
    pump.position.set(0, -0.022, 0.32);
    group.add(pump);

    const pumpAccent = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.02, 0.12), glowStrip);
    pumpAccent.position.set(0, -0.022, 0.32);
    group.add(pumpAccent);

    // Oversized pressurized drum hopper mounted on top
    const drumNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.026, 0.05, 10),
      alloySilver
    );
    drumNeck.position.set(0, 0.092, 0.16);
    group.add(drumNeck);

    const drumGroup = new THREE.Group();
    drumGroup.position.set(0, 0.175, 0.16);
    const drumOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.086, 0.086, 0.11, 16),
      hopperShell
    );
    drumOuter.rotation.z = Math.PI / 2;
    drumGroup.add(drumOuter);

    for (const dx of [-0.058, 0.058]) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.088, 0.012, 16),
        anodizedBody
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.x = dx;
      drumGroup.add(cap);
    }

    // Packed glowing paintballs inside drum
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const pb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), paintballMat);
      pb.position.set((i % 2 === 0 ? -0.018 : 0.018), Math.sin(ang) * 0.04, Math.cos(ang) * 0.04);
      drumGroup.add(pb);
    }
    group.add(drumGroup);

    muzzleLocalPos.set(0, 0.028, 0.63);
  } else {
    // LONGSHOT: extended fluted sniper barrel + optic sight + angled side-feed hopper
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.09, 0.38), matteDark);
    body.position.set(0, 0.015, 0.14);
    group.add(body);

    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.058, 0.28), anodizedBody);
    shroud.position.set(0, 0.022, 0.34);
    group.add(shroud);

    for (const sx of [-0.033, 0.033]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.014, 0.34), glowStrip);
      strip.position.set(sx, 0.028, 0.24);
      group.add(strip);
    }

    // Extended fluted long barrel
    const longBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.019, 0.56, 12),
      alloySilver
    );
    longBarrel.rotation.x = Math.PI / 2;
    longBarrel.position.set(0, 0.03, 0.68);
    group.add(longBarrel);

    // Fluted porting collars + muzzle brake
    for (const pz of [0.54, 0.65, 0.76, 0.87]) {
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.019, 0.004, 6, 12),
        pz === 0.87 ? glowStrip : anodizedBody
      );
      collar.position.set(0, 0.03, pz);
      group.add(collar);
    }

    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.075), matteDark);
    brake.position.set(0, 0.03, 0.94);
    group.add(brake);

    // Precision optic sight on top rail
    const scopeMount = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.032, 0.16), alloySilver);
    scopeMount.position.set(0, 0.075, 0.16);
    group.add(scopeMount);

    const scopeTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.021, 0.28, 12),
      matteDark
    );
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.108, 0.17);
    group.add(scopeTube);

    const scopeLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.021, 0.012, 12),
      glowStrip
    );
    scopeLens.rotation.x = Math.PI / 2;
    scopeLens.position.set(0, 0.108, 0.312);
    group.add(scopeLens);

    // Offset angled side-feed hopper (keeps top optic sightline completely clear!)
    const sideFeed = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.016, 0.06, 8),
      alloySilver
    );
    sideFeed.position.set(-0.048, 0.058, 0.22);
    sideFeed.rotation.z = 0.72;
    group.add(sideFeed);

    const sideHopper = new THREE.Group();
    sideHopper.position.set(-0.092, 0.102, 0.21);
    sideHopper.rotation.set(-0.14, 0, 0.45);
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), hopperShell);
    pod.scale.set(0.82, 0.86, 1.35);
    sideHopper.add(pod);
    for (let i = 0; i < 3; i++) {
      const pb = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), paintballMat);
      pb.position.set(0, (i - 1) * 0.014, (i - 1) * 0.022);
      sideHopper.add(pb);
    }
    group.add(sideHopper);

    muzzleLocalPos.set(0, 0.03, 0.99);
  }

  group.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = false;
    }
  });

  group.userData.muzzleLocalPos = muzzleLocalPos;
  return group;
}

// -----------------------------------------------------------------------------
// Soldier Rig Interfaces & State
// -----------------------------------------------------------------------------

export interface SoldierGripBones {
  spine2: THREE.Object3D | null;
  rightShoulder: THREE.Object3D;
  rightArm: THREE.Object3D;
  rightForeArm: THREE.Object3D;
  rightHand: THREE.Object3D;
  leftShoulder: THREE.Object3D;
  leftArm: THREE.Object3D;
  leftForeArm: THREE.Object3D;
  leftHand: THREE.Object3D;
  fingerPhalanges: THREE.Object3D[];
}

export interface SoldierRigUpdateInput {
  dt: number;
  elapsedSec: number;
  moveSpeed: number;
  stance: SplatStance;
  yaw?: number;
  pitch: number;
  weapon: SplatWeaponId;
  alive: boolean;
  hitTint: number; // 0..1 enemy paint splatter coverage on armor
  spawnShieldActive: boolean;
  reloading?: boolean;
  sprinting?: boolean;
  skipIK?: boolean;
  // Optional HUD sync (pass to update overhead enemy badge in same call)
  name?: string;
  hp?: number;
  maxHp?: number;
  showHud?: boolean;
}

export interface SoldierRig {
  root: THREE.Group;
  bodyContainer: THREE.Group;
  weaponAnchor: THREE.Group;
  rightWristSocket: THREE.Object3D;
  leftWristSocket: THREE.Object3D;
  muzzleSocket: THREE.Object3D;
  weaponMeshes: Record<SplatWeaponId, THREE.Group>;
  groundRing: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  shieldMat: THREE.ShaderMaterial;
  hudSprite: THREE.Sprite;
  hudCanvas: HTMLCanvasElement | null;
  hudTex: THREE.CanvasTexture | null;
  lastHudKey: string;
  armorMaterials: THREE.MeshStandardMaterial[];
  baseArmorColors: THREE.Color[];
  baseArmorEmissives: THREE.Color[];
  visorMaterial: THREE.MeshStandardMaterial | null;
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction>;
  gripBones: SoldierGripBones | null;
  spineBone: THREE.Object3D | null;
  currentAnim: string;
  team: SplatTeam;
  isLocal: boolean;
  activeWeapon: SplatWeaponId;
  recoil: number;
  recoilVel: number;
  crouchBlend: number;
  elimTimer: number;
  wasAlive: boolean;
  elimSpinDir: number;
  animPhase: number;
  glbAttached: boolean;
  disposed: boolean;
  // Internal tracking for leak-free disposal
  _fallbackGroup: THREE.Group | null;
  _ownedGeometries: Set<THREE.BufferGeometry>;
  _ownedMaterials: Set<THREE.Material>;
  _ownedTextures: Set<THREE.Texture>;
}

function buildFallbackSoldier(
  team: SplatTeam,
  armorMaterials: THREE.MeshStandardMaterial[],
  baseArmorColors: THREE.Color[],
  baseArmorEmissives: THREE.Color[]
): { group: THREE.Group; visorMat: THREE.MeshStandardMaterial } {
  const pal = SPLAT_TEAM_PALETTES[team];
  const group = new THREE.Group();
  group.name = "FallbackPaintballSoldier";

  const armorMat = new THREE.MeshStandardMaterial({
    color: pal.armorTintHex,
    emissive: pal.trimHex,
    emissiveIntensity: 0.12,
    roughness: 0.52,
    metalness: 0.25,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: pal.trimHex,
    emissive: pal.primaryHex,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.45,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: pal.primaryHex,
    emissive: pal.primaryHex,
    emissiveIntensity: 1.15,
    roughness: 0.12,
    metalness: 0.85,
  });

  armorMaterials.push(armorMat);
  baseArmorColors.push(armorMat.color.clone());
  baseArmorEmissives.push(armorMat.emissive.clone());

  const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.56, 6, 10), armorMat);
  legs.position.y = 0.5;
  legs.castShadow = true;
  group.add(legs);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.54, 0.27), armorMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  group.add(torso);

  // Team shoulder pauldrons
  for (const sx of [-0.28, 0.28]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), trimMat);
    pad.position.set(sx, 1.33, 0);
    pad.scale.set(0.95, 0.78, 1.1);
    group.add(pad);
  }

  // Stylized arms reaching forward
  const rArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.34, 4, 8), armorMat);
  rArm.position.set(-0.2, 1.29, 0.14);
  rArm.rotation.x = Math.PI / 2.2;
  group.add(rArm);

  const lArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.38, 4, 8), armorMat);
  lArm.position.set(0.06, 1.29, 0.22);
  lArm.rotation.set(Math.PI / 2.1, 0, 0.48);
  group.add(lArm);

  // Paintball mask / helmet
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.215, 14, 12), armorMat);
  helmet.position.y = 1.62;
  helmet.castShadow = true;
  group.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.11, 0.12), visorMat);
  visor.position.set(0, 1.62, 0.165);
  group.add(visor);

  return { group, visorMat };
}

function attachSoldierGltf(
  rig: SoldierRig,
  gltf: GLTF,
  fallbackGroup: THREE.Group
): void {
  if (rig.disposed) return;

  gltf.scene.updateMatrixWorld(true);
  const cloned = SkeletonUtils.clone(gltf.scene) as THREE.Group;
  // Soldier.glb is ~1.83m tall facing -Z -> rotate Y by PI to face +Z
  cloned.rotation.y = Math.PI;
  cloned.scale.setScalar(1.0);

  const pal = SPLAT_TEAM_PALETTES[rig.team];

  const visorMat = new THREE.MeshStandardMaterial({
    color: pal.primaryHex,
    emissive: pal.primaryHex,
    emissiveIntensity: 1.18,
    roughness: 0.12,
    metalness: 0.85,
  });
  rig._ownedMaterials.add(visorMat);

  const boneMap = new Map<string, THREE.Object3D>();
  const fingerPhalanges: THREE.Object3D[] = [];

  // Clear fallback armor refs before binding GLB armor materials
  rig.armorMaterials.length = 0;
  rig.baseArmorColors.length = 0;
  rig.baseArmorEmissives.length = 0;
  rig.visorMaterial = visorMat;

  cloned.traverse((obj) => {
    if (obj.name) {
      const clean = obj.name.replace(/^mixamorig:?/i, "");
      boneMap.set(clean, obj);
      if (/^(Right|Left)Hand(Index|Middle|Ring|Pinky)[12]$/.test(clean)) {
        fingerPhalanges.push(obj);
      }
    }

    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    const mName = (mesh.name || "").toLowerCase();
    if (mName.includes("visor")) {
      mesh.material = visorMat;
    } else if (mesh.material) {
      const orig = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const std = (orig as THREE.MeshStandardMaterial).clone();
      // Rich tactical paintball armor tint with subtle team accent glow
      std.color.lerp(new THREE.Color(pal.armorTintHex), 0.34);
      std.emissive = new THREE.Color(pal.trimHex);
      std.emissiveIntensity = 0.16;
      std.roughness = Math.min(0.68, std.roughness ?? 0.55);
      std.metalness = Math.max(0.28, std.metalness ?? 0.3);
      mesh.material = std;

      rig._ownedMaterials.add(std);
      rig.armorMaterials.push(std);
      rig.baseArmorColors.push(std.color.clone());
      rig.baseArmorEmissives.push(std.emissive.clone());
    }
  });

  const spine2 = boneMap.get("Spine2") ?? boneMap.get("Spine1") ?? boneMap.get("Spine") ?? null;
  const rSh = boneMap.get("RightShoulder");
  const rArm = boneMap.get("RightArm");
  const rFore = boneMap.get("RightForeArm");
  const rHand = boneMap.get("RightHand");
  const lSh = boneMap.get("LeftShoulder");
  const lArm = boneMap.get("LeftArm");
  const lFore = boneMap.get("LeftForeArm");
  const lHand = boneMap.get("LeftHand");

  rig.spineBone = spine2;

  if (rSh && rArm && rFore && rHand && lSh && lArm && lFore && lHand) {
    rig.gripBones = {
      spine2,
      rightShoulder: rSh,
      rightArm: rArm,
      rightForeArm: rFore,
      rightHand: rHand,
      leftShoulder: lSh,
      leftArm: lArm,
      leftForeArm: lFore,
      leftHand: lHand,
      fingerPhalanges,
    };
  }

  // Dispose fallback meshes cleanly and swap in cloned GLB
  rig.bodyContainer.remove(fallbackGroup);
  disposeObjectSubtree(fallbackGroup);
  rig._fallbackGroup = null;
  rig.bodyContainer.add(cloned);

  // Attach weaponAnchor directly to mixamorigSpine2 so crouch/sprint never detaches the marker!
  if (spine2) {
    spine2.add(rig.weaponAnchor);
  }

  // Bind Mixamo animation clips (Idle, Walk, Run)
  const mixer = new THREE.AnimationMixer(cloned);
  const actions: Record<string, THREE.AnimationAction> = {};
  for (const clip of gltf.animations) {
    actions[clip.name] = mixer.clipAction(clip);
  }
  rig.mixer = mixer;
  rig.actions = actions;

  const idle = actions["Idle"];
  if (idle) {
    idle.reset().fadeIn(0.1).play();
    rig.currentAnim = "Idle";
  }

  rig.glbAttached = true;
}

/**
 * Create a complete 3D Paintball Soldier rig with team styling, spawn shield,
 * overhead enemy badge, all 3 paintball markers, and optimized 2-bone IK.
 */
export function createSoldierRig(
  team: SplatTeam,
  initialWeapon: SplatWeaponId = "MARKER",
  isLocal = false
): SoldierRig {
  const pal = SPLAT_TEAM_PALETTES[team];
  const root = new THREE.Group();
  root.name = `SplatSoldier_${team}`;

  const _ownedGeometries = new Set<THREE.BufferGeometry>();
  const _ownedMaterials = new Set<THREE.Material>();
  const _ownedTextures = new Set<THREE.Texture>();

  // 1. Subtle Team Ground Ring
  const ringGeo = new THREE.RingGeometry(0.52, 0.62, 28);
  const ringMat = new THREE.MeshBasicMaterial({
    color: pal.primaryHex,
    transparent: true,
    opacity: isLocal ? 0.34 : 0.68,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  _ownedGeometries.add(ringGeo);
  _ownedMaterials.add(ringMat);
  const groundRing = new THREE.Mesh(ringGeo, ringMat);
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.03;
  root.add(groundRing);

  // 2. Body Container (handles crouch drop, sprint lean, and elimination tumble)
  const bodyContainer = new THREE.Group();
  root.add(bodyContainer);

  const armorMaterials: THREE.MeshStandardMaterial[] = [];
  const baseArmorColors: THREE.Color[] = [];
  const baseArmorEmissives: THREE.Color[] = [];

  const { group: fallbackGroup, visorMat: fallbackVisor } = buildFallbackSoldier(
    team,
    armorMaterials,
    baseArmorColors,
    baseArmorEmissives
  );
  bodyContainer.add(fallbackGroup);

  // 3. Weapon Anchor + Right/Left Wrist IK Sockets + Dynamic Muzzle Socket
  const weaponAnchor = new THREE.Group();
  weaponAnchor.name = "WeaponAnchor";
  weaponAnchor.position.set(-0.15, 1.34, 0.17);
  weaponAnchor.rotation.y = 0.12;
  bodyContainer.add(weaponAnchor);

  const rightWristSocket = new THREE.Object3D();
  rightWristSocket.position.set(0.0, -0.064, -0.105);
  const leftWristSocket = new THREE.Object3D();
  leftWristSocket.position.set(0.052, -0.032, 0.21);
  const muzzleSocket = new THREE.Object3D();
  muzzleSocket.position.set(0, 0.024, 0.6);
  weaponAnchor.add(rightWristSocket, leftWristSocket, muzzleSocket);

  const weaponMeshes: Record<SplatWeaponId, THREE.Group> = {
    MARKER: buildPaintballMarker("MARKER", team),
    SPLATTER: buildPaintballMarker("SPLATTER", team),
    LONGSHOT: buildPaintballMarker("LONGSHOT", team),
  };
  (Object.keys(weaponMeshes) as SplatWeaponId[]).forEach((wid) => {
    const wMesh = weaponMeshes[wid];
    wMesh.visible = wid === initialWeapon;
    collectDisposableResources(wMesh, _ownedGeometries, _ownedMaterials);
    weaponAnchor.add(wMesh);
  });
  const initMuzzle = weaponMeshes[initialWeapon].userData.muzzleLocalPos as
    | THREE.Vector3
    | undefined;
  if (initMuzzle) muzzleSocket.position.copy(initMuzzle);

  // 4. Fresnel Spawn-Shield Shell (visible ONLY when spawnShieldActive = true)
  const shieldGeo = new THREE.SphereGeometry(0.92, 18, 14);
  const shieldMat = createSpawnShieldMaterial(pal.primaryHex);
  _ownedGeometries.add(shieldGeo);
  _ownedMaterials.add(shieldMat);
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.y = 0.98;
  shieldMesh.scale.set(0.86, 1.15, 0.86);
  shieldMesh.visible = false;
  root.add(shieldMesh);

  // 5. Reused Overhead Team Badge + HP Bar Sprite (never recreated per frame)
  let hudCanvas: HTMLCanvasElement | null = null;
  let hudTex: THREE.CanvasTexture | null = null;
  if (typeof document !== "undefined") {
    hudCanvas = document.createElement("canvas");
    hudCanvas.width = 256;
    hudCanvas.height = 72;
    hudTex = new THREE.CanvasTexture(hudCanvas);
    hudTex.minFilter = THREE.LinearFilter;
    _ownedTextures.add(hudTex);
  }
  const hudMat = new THREE.SpriteMaterial({
    map: hudTex,
    transparent: true,
    depthTest: false,
  });
  _ownedMaterials.add(hudMat);
  const hudSprite = new THREE.Sprite(hudMat);
  hudSprite.renderOrder = 25;
  hudSprite.scale.set(1.95, 0.55, 1);
  hudSprite.position.y = 2.18;
  hudSprite.visible = false;
  root.add(hudSprite);

  const rig: SoldierRig = {
    root,
    bodyContainer,
    weaponAnchor,
    rightWristSocket,
    leftWristSocket,
    muzzleSocket,
    weaponMeshes,
    groundRing,
    shieldMesh,
    shieldMat,
    hudSprite,
    hudCanvas,
    hudTex,
    lastHudKey: "",
    armorMaterials,
    baseArmorColors,
    baseArmorEmissives,
    visorMaterial: fallbackVisor,
    mixer: null,
    actions: {},
    gripBones: null,
    spineBone: null,
    currentAnim: "Idle",
    team,
    isLocal,
    activeWeapon: initialWeapon,
    recoil: 0,
    recoilVel: 0,
    crouchBlend: 0,
    elimTimer: 0,
    wasAlive: true,
    elimSpinDir: 1,
    animPhase: Math.random() * Math.PI * 2,
    glbAttached: false,
    disposed: false,
    _fallbackGroup: fallbackGroup,
    _ownedGeometries,
    _ownedMaterials,
    _ownedTextures,
  };

  if (cachedSoldierGltf) {
    attachSoldierGltf(rig, cachedSoldierGltf, fallbackGroup);
  } else {
    loadSoldierGltf().then((gltf) => {
      if (gltf && !rig.disposed) {
        attachSoldierGltf(rig, gltf, fallbackGroup);
      }
    });
  }

  return rig;
}

/**
 * Updates the reused overhead badge + HP bar canvas ONLY when values change.
 */
export function syncSoldierHudBadge(
  rig: SoldierRig,
  name: string,
  hp: number,
  maxHp: number,
  visible: boolean
): void {
  if (rig.isLocal || !visible || !rig.hudCanvas || !rig.hudTex) {
    rig.hudSprite.visible = false;
    return;
  }
  rig.hudSprite.visible = true;

  const pct = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  const bucket = Math.round(pct * 32);
  const key = `${name}|${bucket}|${rig.team}`;
  if (rig.lastHudKey === key) return;
  rig.lastHudKey = key;

  const ctx = rig.hudCanvas.getContext("2d");
  if (!ctx) return;

  const pal = SPLAT_TEAM_PALETTES[rig.team];
  ctx.clearRect(0, 0, 256, 72);

  const label = name.length > 14 ? `${name.slice(0, 13)}…` : name;
  ctx.font = "800 20px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(8, 10, 22, 0.92)";
  ctx.strokeText(label, 128, 25);
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(label, 128, 25);

  // Team badge dot
  ctx.fillStyle = pal.cssPrimary;
  ctx.beginPath();
  ctx.arc(24, 47, 7, 0, Math.PI * 2);
  ctx.fill();

  // HP bar background
  const bx = 40;
  const bw = 186;
  ctx.fillStyle = "rgba(8, 12, 24, 0.85)";
  ctx.beginPath();
  ctx.roundRect(bx - 3, 37, bw + 6, 20, 6);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (pct > 0.01) {
    ctx.fillStyle = pal.cssPrimary;
    ctx.beginPath();
    ctx.roundRect(bx, 40, Math.max(6, bw * pct), 14, 4);
    ctx.fill();
  }

  rig.hudTex.needsUpdate = true;
}

/**
 * Trigger recoil kickback impulse on a soldier rig when firing.
 */
export function triggerSoldierFire(rig: SoldierRig, kick = 1.0): void {
  rig.recoil = Math.min(1.35, rig.recoil + kick);
  rig.recoilVel = Math.max(rig.recoilVel, 4.5 * kick);
}

/**
 * Computes accurate world-space muzzle tip position for muzzle flash / paintball spawning.
 */
export function getMuzzleWorldPos(
  rig: SoldierRig,
  outVec: THREE.Vector3
): THREE.Vector3 {
  outVec.setFromMatrixPosition(rig.muzzleSocket.matrixWorld);
  return outVec;
}

// -----------------------------------------------------------------------------
// Optimized Zero-GC 2-Bone Arm IK (ZERO recursive updateMatrixWorld inside IK!)
// -----------------------------------------------------------------------------

const _parentQuat = new THREE.Quaternion();
const _targetQuat = new THREE.Quaternion();
const _rootWorldQuat = new THREE.Quaternion();
const _gunWorldQuat = new THREE.Quaternion();
const _gunLocalAimQuat = new THREE.Quaternion();
const _gunAimEuler = new THREE.Euler();
const _basisMat = new THREE.Matrix4();
const _matA = new THREE.Matrix4();
const _matB = new THREE.Matrix4();
const _matC = new THREE.Matrix4();
const _oneVec = new THREE.Vector3(1, 1, 1);
const _spineWorldPos = new THREE.Vector3();
const _weaponOffsetWorld = new THREE.Vector3();
const _weaponWorldPos = new THREE.Vector3();
const _dirY = new THREE.Vector3();
const _dirZ = new THREE.Vector3();
const _dirX = new THREE.Vector3();
const _rootPos = new THREE.Vector3();
const _elbowPos = new THREE.Vector3();
const _wristPos = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _bendDir = new THREE.Vector3();
const _solvedElbow = new THREE.Vector3();
const _solvedWrist = new THREE.Vector3();
const _handEnd = new THREE.Vector3();
const _rWristTarget = new THREE.Vector3();
const _lWristTarget = new THREE.Vector3();
const _rPoleWorld = new THREE.Vector3();
const _lPoleWorld = new THREE.Vector3();
const _rRollWorld = new THREE.Vector3();
const _lRollWorld = new THREE.Vector3();
const _gunFwdWorld = new THREE.Vector3();
const _lHandAimWorld = new THREE.Vector3();
const _shPos = new THREE.Vector3();
const _shAim = new THREE.Vector3();
const _shRoll = new THREE.Vector3();
const _enemyPaintColor = new THREE.Color();
const _tmpColor = new THREE.Color();

/**
 * Updates ONLY a single bone's local + world matrix in O(1) — zero subtree traversal!
 */
function syncSingleBoneMatrix(bone: THREE.Object3D): void {
  bone.updateMatrix();
  if (bone.parent) {
    bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
  } else {
    bone.matrixWorld.copy(bone.matrix);
  }
}

function aimBoneYAxisFast(
  bone: THREE.Object3D,
  worldFrom: THREE.Vector3,
  worldTo: THREE.Vector3,
  rollHintWorld: THREE.Vector3
): void {
  const parent = bone.parent;
  if (!parent) return;

  // Extract parent world rotation directly from already-current parent.matrixWorld
  _parentQuat.setFromRotationMatrix(
    _matA.extractRotation(parent.matrixWorld)
  );

  _dirY.subVectors(worldTo, worldFrom);
  if (_dirY.lengthSq() < 1e-8) return;
  _dirY.normalize();

  _dirZ.copy(rollHintWorld).addScaledVector(_dirY, -rollHintWorld.dot(_dirY));
  if (_dirZ.lengthSq() < 1e-5) {
    _dirZ.set(0, 1, 0).addScaledVector(_dirY, -_dirY.y);
  }
  _dirZ.normalize();

  _dirX.crossVectors(_dirY, _dirZ).normalize();
  _dirZ.crossVectors(_dirX, _dirY).normalize();

  _basisMat.makeBasis(_dirX, _dirY, _dirZ);
  _targetQuat.setFromRotationMatrix(_basisMat);
  bone.quaternion.copy(_parentQuat.invert().multiply(_targetQuat));
  syncSingleBoneMatrix(bone);
}

function solveTwoBoneArmIKFast(
  upperBone: THREE.Object3D,
  foreBone: THREE.Object3D,
  handBone: THREE.Object3D,
  wristTargetWorld: THREE.Vector3,
  poleWorld: THREE.Vector3,
  palmRollWorld: THREE.Vector3,
  handAimWorld: THREE.Vector3
): void {
  // Read current bone world positions directly from matrixWorld (already updated once!)
  _rootPos.setFromMatrixPosition(upperBone.matrixWorld);
  _elbowPos.setFromMatrixPosition(foreBone.matrixWorld);
  _wristPos.setFromMatrixPosition(handBone.matrixWorld);

  const L1 = Math.max(0.12, _rootPos.distanceTo(_elbowPos));
  const L2 = Math.max(0.12, _elbowPos.distanceTo(_wristPos));

  _toTarget.subVectors(wristTargetWorld, _rootPos);
  const rawDist = _toTarget.length();
  const maxReach = (L1 + L2) * 0.992;
  const minReach = Math.abs(L1 - L2) + 0.03;
  const dist = Math.max(minReach, Math.min(maxReach, rawDist));
  if (rawDist > 1e-5) _toTarget.divideScalar(rawDist);
  else _toTarget.set(0, 0, 1);

  const cosA = Math.max(
    -1,
    Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist))
  );
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  _bendDir.subVectors(poleWorld, _rootPos);
  _bendDir.addScaledVector(_toTarget, -_bendDir.dot(_toTarget));
  if (_bendDir.lengthSq() < 1e-5) _bendDir.set(0, -1, 0);
  _bendDir.normalize();

  _solvedElbow
    .copy(_rootPos)
    .addScaledVector(_toTarget, L1 * cosA)
    .addScaledVector(_bendDir, L1 * sinA);
  _solvedWrist.copy(_rootPos).addScaledVector(_toTarget, dist);

  // Step down the 3-bone chain updating ONLY each bone's own matrixWorld (O(1))
  aimBoneYAxisFast(upperBone, _rootPos, _solvedElbow, _bendDir);
  syncSingleBoneMatrix(foreBone);

  _elbowPos.setFromMatrixPosition(foreBone.matrixWorld);
  aimBoneYAxisFast(foreBone, _elbowPos, _solvedWrist, palmRollWorld);
  syncSingleBoneMatrix(handBone);

  _wristPos.setFromMatrixPosition(handBone.matrixWorld);
  _handEnd.copy(_wristPos).add(handAimWorld);
  aimBoneYAxisFast(handBone, _wristPos, _handEnd, palmRollWorld);
}

function fadeSoldierAnim(rig: SoldierRig, nextName: string, timeScale = 1): void {
  if (!rig.mixer) return;
  const next = rig.actions[nextName];
  if (!next) return;
  next.timeScale = timeScale;
  if (rig.currentAnim === nextName) return;

  const prev = rig.actions[rig.currentAnim];
  if (prev) prev.fadeOut(0.14);
  next.reset().fadeIn(0.14).play();
  rig.currentAnim = nextName;
}

const ELIM_TUMBLE_DURATION = 0.55;

/**
 * Per-frame update for a 3D Soldier Rig.
 * Calls `rig.root.updateMatrixWorld(true)` AT MOST ONCE per frame!
 */
export function updateSoldierRig(
  rig: SoldierRig,
  input: SoldierRigUpdateInput
): void {
  if (rig.disposed) return;

  const {
    dt,
    elapsedSec,
    moveSpeed,
    stance,
    pitch,
    weapon,
    alive,
    hitTint,
    spawnShieldActive,
    reloading = false,
    sprinting = false,
    skipIK = false,
  } = input;

  // 0. Active Weapon Switch + Muzzle Socket Alignment
  if (rig.activeWeapon !== weapon) {
    rig.activeWeapon = weapon;
    (Object.keys(rig.weaponMeshes) as SplatWeaponId[]).forEach((wid) => {
      rig.weaponMeshes[wid].visible = wid === weapon;
    });
    const mPos = rig.weaponMeshes[weapon]?.userData?.muzzleLocalPos as
      | THREE.Vector3
      | undefined;
    if (mPos) rig.muzzleSocket.position.copy(mPos);
  }

  // 1. Elimination Playful Paint-Splashed Tumble Animation (0.55s then hide)
  if (!alive) {
    if (rig.wasAlive) {
      rig.wasAlive = false;
      rig.elimTimer = 0;
      rig.elimSpinDir = Math.random() < 0.5 ? 1 : -1;
    }
    rig.elimTimer += dt;
    rig.hudSprite.visible = false;
    rig.shieldMesh.visible = false;
    rig.groundRing.visible = false;

    if (rig.elimTimer >= ELIM_TUMBLE_DURATION) {
      rig.root.visible = false;
      return;
    }

    rig.root.visible = true;
    const t = rig.elimTimer / ELIM_TUMBLE_DURATION;
    const easeOut = 1 - (1 - t) * (1 - t);
    // Playful knockback hop + spin + tumble onto back
    rig.bodyContainer.position.set(
      0,
      Math.sin(t * Math.PI) * 0.42 - easeOut * 0.35,
      -easeOut * 0.65
    );
    rig.bodyContainer.rotation.set(
      -easeOut * 1.48,
      rig.elimSpinDir * easeOut * Math.PI * 1.35,
      rig.elimSpinDir * easeOut * 0.45
    );
    // Boost enemy paint splatter tint while tumbling
    applyArmorPaintTint(rig, Math.min(1, Math.max(hitTint, 0.65 + t * 0.35)));
    rig.root.updateMatrixWorld(true);
    return;
  }

  // Alive reset after respawn
  if (!rig.wasAlive) {
    rig.wasAlive = true;
    rig.elimTimer = 0;
    rig.root.visible = true;
    rig.groundRing.visible = true;
    rig.bodyContainer.position.set(0, 0, 0);
    rig.bodyContainer.rotation.set(0, 0, 0);
  }

  // 2. Dynamic Armor Paint-Splatter Hit Tint (blends enemy team paint color onto armor)
  applyArmorPaintTint(rig, hitTint);

  // 3. Overhead Enemy Badge (if caller passed name/hp)
  if (input.name !== undefined && input.hp !== undefined) {
    syncSoldierHudBadge(
      rig,
      input.name,
      input.hp,
      input.maxHp ?? 100,
      input.showHud ?? !rig.isLocal
    );
  }

  // 4. Spawn Shield Fresnel Shell (visible ONLY when spawnShieldActive = true)
  rig.shieldMat.uniforms.uTime.value = elapsedSec;
  if (spawnShieldActive) {
    rig.shieldMesh.visible = true;
    rig.shieldMat.uniforms.uOpacity.value = 0.86;
  } else {
    rig.shieldMesh.visible = false;
    rig.shieldMat.uniforms.uOpacity.value = 0.0;
  }

  // 5. Skeletal Locomotion Animation Blending (Idle / Walk / Run)
  const isCrouching = stance === "crouch";
  const isAirborne = stance === "air";
  const targetCrouch = isCrouching ? 1 : 0;
  rig.crouchBlend += (targetCrouch - rig.crouchBlend) * Math.min(1, dt * 14);

  if (rig.mixer) {
    if (isAirborne) {
      fadeSoldierAnim(rig, "Idle", 0.7);
    } else if ((moveSpeed > 5.2 || sprinting) && !isCrouching && rig.actions["Run"]) {
      const rate = Math.min(1.45, Math.max(0.88, moveSpeed / 6.2));
      fadeSoldierAnim(rig, "Run", rate);
    } else if (moveSpeed > 0.35 && rig.actions["Walk"]) {
      const rate = Math.min(1.4, Math.max(0.75, moveSpeed / (isCrouching ? 2.4 : 3.2)));
      fadeSoldierAnim(rig, "Walk", rate);
    } else {
      fadeSoldierAnim(rig, "Idle", 1.0);
    }
    rig.mixer.update(dt);
  } else {
    rig.animPhase += dt * (moveSpeed > 0.35 ? 10 : 2.4);
  }

  // Crouch height drop + forward tactical hunch (uniform scale avoids matrix shear on IK/weapon)
  const fallbackWalkBob =
    !rig.mixer && moveSpeed > 0.35 && !isAirborne
      ? Math.abs(Math.sin(rig.animPhase)) * 0.045
      : 0;
  rig.bodyContainer.position.set(0, -rig.crouchBlend * 0.38 + fallbackWalkBob, 0);

  const targetLeanX =
    rig.crouchBlend * 0.25 + (sprinting && !isCrouching ? 0.14 : moveSpeed > 5.8 ? 0.07 : 0);
  rig.bodyContainer.rotation.x +=
    (targetLeanX - rig.bodyContainer.rotation.x) * Math.min(1, dt * 12);
  rig.bodyContainer.rotation.y = 0;
  rig.bodyContainer.rotation.z = 0;

  // Keep HUD plate & shield centered over crouching/standing height
  rig.hudSprite.position.y = 2.18 - rig.crouchBlend * 0.48;
  rig.shieldMesh.position.y = 0.98 - rig.crouchBlend * 0.24;

  // 6. Spring-Damped Recoil Recovery
  if (rig.recoil > 0.0005 || Math.abs(rig.recoilVel) > 0.0005) {
    const springK = 140;
    const damping = 18;
    const acc = -springK * rig.recoil - damping * rig.recoilVel;
    rig.recoilVel += acc * dt;
    rig.recoil = Math.max(0, rig.recoil + rig.recoilVel * dt);
    if (rig.recoil === 0 && rig.recoilVel < 0) rig.recoilVel = 0;
  }

  // 7. SINGLE updateMatrixWorld(true) per frame for the entire rig!
  if (!rig.root.visible) return;
  rig.root.updateMatrixWorld(true);

  const clampedPitch = Math.max(-0.62, Math.min(0.68, pitch));
  const sprintBob =
    moveSpeed > 3.5 && !isAirborne
      ? Math.sin(elapsedSec * (sprinting ? 14 : 10)) * 0.016
      : 0;
  const reloadTilt = reloading ? Math.sin(elapsedSec * 12) * 0.18 + 0.32 : 0;

  _rootWorldQuat.setFromRotationMatrix(_matA.extractRotation(rig.root.matrixWorld));

  // Position weaponAnchor locked to Spine2 chest bone (never detaches on crouch/sprint!)
  _gunAimEuler.set(
    -clampedPitch - rig.recoil * 0.19 + (sprinting && rig.recoil < 0.05 ? 0.16 : 0) - reloadTilt * 0.4,
    sprinting && rig.recoil < 0.05 ? 0.34 : 0.11,
    reloadTilt,
    "YXZ"
  );
  _gunLocalAimQuat.setFromEuler(_gunAimEuler);
  _gunWorldQuat.copy(_rootWorldQuat).multiply(_gunLocalAimQuat);

  if (rig.spineBone && rig.weaponAnchor.parent === rig.spineBone) {
    // Anchor directly to live Spine2 world position, compensating Mixamo 0.01 bone scale cleanly!
    _spineWorldPos.setFromMatrixPosition(rig.spineBone.matrixWorld);
    _weaponOffsetWorld
      .set(
        -0.155,
        0.095 + sprintBob - rig.crouchBlend * 0.03,
        0.21 - rig.recoil * 0.075
      )
      .applyQuaternion(_rootWorldQuat);
    _weaponWorldPos.copy(_spineWorldPos).add(_weaponOffsetWorld);

    _matB.compose(_weaponWorldPos, _gunWorldQuat, _oneVec);
    _matC.copy(rig.spineBone.matrixWorld).invert().multiply(_matB);
    _matC.decompose(
      rig.weaponAnchor.position,
      rig.weaponAnchor.quaternion,
      rig.weaponAnchor.scale
    );
    rig.weaponAnchor.updateMatrix();
    rig.weaponAnchor.matrixWorld.copy(_matB);
  } else {
    // Fallback rig (pre-GLB load)
    rig.weaponAnchor.position.set(
      -0.15,
      1.34 + sprintBob,
      0.17 - rig.recoil * 0.075
    );
    rig.weaponAnchor.quaternion.copy(_gunLocalAimQuat);
    syncSingleBoneMatrix(rig.weaponAnchor);
  }

  // Update the 3 weapon child sockets directly in O(1) (no recursive tree rebuild!)
  syncSingleBoneMatrix(rig.rightWristSocket);
  syncSingleBoneMatrix(rig.leftWristSocket);
  syncSingleBoneMatrix(rig.muzzleSocket);

  // 8. Optimized 2-Bone Arm IK (O(1) local chain matrix updates, zero recursive traversals!)
  if (rig.gripBones && !skipIK) {
    const gb = rig.gripBones;

    // Slightly protract left clavicle so left palm reaches the foregrip cleanly
    _shPos.setFromMatrixPosition(gb.leftShoulder.matrixWorld);
    _shAim.set(0.7, -0.14, 0.7).applyQuaternion(_rootWorldQuat).add(_shPos);
    _shRoll.set(0, 0, -1).applyQuaternion(_rootWorldQuat);
    aimBoneYAxisFast(gb.leftShoulder, _shPos, _shAim, _shRoll);
    syncSingleBoneMatrix(gb.leftArm);
    syncSingleBoneMatrix(gb.leftForeArm);
    syncSingleBoneMatrix(gb.leftHand);

    _rWristTarget.setFromMatrixPosition(rig.rightWristSocket.matrixWorld);
    _lWristTarget.setFromMatrixPosition(rig.leftWristSocket.matrixWorld);

    const poleYOffset = 1.06 - rig.crouchBlend * 0.36;
    _rPoleWorld.set(-0.36, poleYOffset, -0.06).applyMatrix4(rig.root.matrixWorld);
    _lPoleWorld.set(0.32, poleYOffset - 0.02, 0.12).applyMatrix4(rig.root.matrixWorld);

    _rRollWorld.set(1, 0, 0).applyQuaternion(_rootWorldQuat);
    _lRollWorld.set(-0.5, 0.85, 0).normalize().applyQuaternion(_rootWorldQuat);

    _gunFwdWorld.set(0, 0, 1).applyQuaternion(_gunWorldQuat);
    _lHandAimWorld.set(-0.4, 0.08, 0.91).normalize().applyQuaternion(_gunWorldQuat);

    solveTwoBoneArmIKFast(
      gb.rightArm,
      gb.rightForeArm,
      gb.rightHand,
      _rWristTarget,
      _rPoleWorld,
      _rRollWorld,
      _gunFwdWorld
    );
    solveTwoBoneArmIKFast(
      gb.leftArm,
      gb.leftForeArm,
      gb.leftHand,
      _lWristTarget,
      _lPoleWorld,
      _lRollWorld,
      _lHandAimWorld
    );

    // Curl fingers around grip & foregrip (parent-before-child traversal order)
    for (let i = 0; i < gb.fingerPhalanges.length; i++) {
      const f = gb.fingerPhalanges[i];
      f.rotation.z = f.name.includes("Right") ? -0.82 : 0.82;
      syncSingleBoneMatrix(f);
    }
  }
}

function applyArmorPaintTint(rig: SoldierRig, hitTint: number): void {
  const t = Math.max(0, Math.min(1, hitTint));
  const enemyPal = SPLAT_TEAM_PALETTES[getOppositeTeam(rig.team)];
  _enemyPaintColor.setHex(enemyPal.primaryHex);

  for (let i = 0; i < rig.armorMaterials.length; i++) {
    const mat = rig.armorMaterials[i];
    const baseCol = rig.baseArmorColors[i];
    const baseEm = rig.baseArmorEmissives[i];
    if (!baseCol || !baseEm) continue;

    if (t <= 0.005) {
      mat.color.copy(baseCol);
      mat.emissive.copy(baseEm);
      mat.emissiveIntensity = 0.16;
    } else {
      _tmpColor.copy(baseCol).lerp(_enemyPaintColor, t * 0.72);
      mat.color.copy(_tmpColor);
      _tmpColor.copy(baseEm).lerp(_enemyPaintColor, t * 0.85);
      mat.emissive.copy(_tmpColor);
      mat.emissiveIntensity = 0.16 + t * 0.58;
    }
  }
}

/**
 * Cleanly disposes all cloned materials, geometries, textures, and mixer bindings (zero VRAM leaks).
 */
export function disposeSoldierRig(rig: SoldierRig): void {
  if (rig.disposed) return;
  rig.disposed = true;

  if (rig.mixer) {
    rig.mixer.stopAllAction();
    rig.mixer.uncacheRoot(rig.root);
    rig.mixer = null;
  }

  if (rig._fallbackGroup) {
    disposeObjectSubtree(rig._fallbackGroup);
    rig._fallbackGroup = null;
  }

  rig._ownedGeometries.forEach((g) => g.dispose());
  rig._ownedMaterials.forEach((m) => m.dispose());
  rig._ownedTextures.forEach((t) => t.dispose());
  rig._ownedGeometries.clear();
  rig._ownedMaterials.clear();
  rig._ownedTextures.clear();

  if (rig.root.parent) {
    rig.root.parent.remove(rig.root);
  }
}

// -----------------------------------------------------------------------------
// 1st-Person Camera-Attached Viewmodel (`createFirstPersonMarker`)
// -----------------------------------------------------------------------------

export interface FirstPersonMarkerUpdateInput {
  dt: number;
  elapsedSec: number;
  moveSpeed: number;
  strafeInput: number; // -1..1
  lookDeltaX?: number;
  lookDeltaY?: number;
  ads: boolean;
  reloading: boolean;
  reloadProgress?: number; // 0..1
  sprinting?: boolean;
  grounded?: boolean;
  weapon?: SplatWeaponId;
}

export interface FirstPersonMarkerRig {
  root: THREE.Group;
  holder: THREE.Group;
  muzzleSocket: THREE.Object3D;
  weaponMeshes: Record<SplatWeaponId, THREE.Group>;
  team: SplatTeam;
  activeWeapon: SplatWeaponId;
  adsBlend: number;
  recoilZ: number;
  recoilVel: number;
  recoilPitch: number;
  swayX: number;
  swayY: number;
  bobPhase: number;
  setWeapon: (weapon: SplatWeaponId) => void;
  setTeam: (team: SplatTeam) => void;
  setVisible: (visible: boolean) => void;
  triggerFire: (kick?: number) => void;
  getMuzzleWorldPos: (outVec: THREE.Vector3) => THREE.Vector3;
  update: (input: FirstPersonMarkerUpdateInput) => void;
  dispose: () => void;
}

const HIP_POS = new THREE.Vector3(0.24, -0.22, -0.44);
const ADS_POS = new THREE.Vector3(0.0, -0.155, -0.36);

/**
 * Creates a camera-attached 1st-Person Paintball Marker viewmodel.
 * Attach `fp.root` directly to the Three.js `PerspectiveCamera` (shown ONLY in `"fps"` mode).
 */
export function createFirstPersonMarker(
  team: SplatTeam = "cyan",
  initialWeapon: SplatWeaponId = "MARKER"
): FirstPersonMarkerRig {
  const root = new THREE.Group();
  root.name = "FirstPersonPaintballMarker";

  const holder = new THREE.Group();
  // Rotate +Z muzzle forward into camera -Z forward space
  holder.rotation.y = Math.PI;
  holder.scale.setScalar(0.86);
  root.add(holder);

  const muzzleSocket = new THREE.Object3D();
  holder.add(muzzleSocket);

  const buildWeaponSet = (t: SplatTeam): Record<SplatWeaponId, THREE.Group> => {
    const set: Record<SplatWeaponId, THREE.Group> = {
      MARKER: buildPaintballMarker("MARKER", t),
      SPLATTER: buildPaintballMarker("SPLATTER", t),
      LONGSHOT: buildPaintballMarker("LONGSHOT", t),
    };
    (Object.keys(set) as SplatWeaponId[]).forEach((wid) => {
      set[wid].traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = false;
          m.receiveShadow = false;
          m.frustumCulled = false;
        }
      });
    });
    return set;
  };

  let weaponMeshes = buildWeaponSet(team);
  let currentTeam = team;
  let activeWeapon = initialWeapon;
  let disposed = false;

  const mountWeapons = () => {
    (Object.keys(weaponMeshes) as SplatWeaponId[]).forEach((wid) => {
      weaponMeshes[wid].visible = wid === activeWeapon;
      holder.add(weaponMeshes[wid]);
    });
    const mPos = weaponMeshes[activeWeapon].userData.muzzleLocalPos as
      | THREE.Vector3
      | undefined;
    if (mPos) muzzleSocket.position.copy(mPos);
  };
  mountWeapons();

  const fp: FirstPersonMarkerRig = {
    root,
    holder,
    muzzleSocket,
    weaponMeshes,
    team: currentTeam,
    activeWeapon,
    adsBlend: 0,
    recoilZ: 0,
    recoilVel: 0,
    recoilPitch: 0,
    swayX: 0,
    swayY: 0,
    bobPhase: 0,

    setWeapon(weapon: SplatWeaponId) {
      if (disposed || activeWeapon === weapon) return;
      activeWeapon = weapon;
      fp.activeWeapon = weapon;
      (Object.keys(weaponMeshes) as SplatWeaponId[]).forEach((wid) => {
        weaponMeshes[wid].visible = wid === weapon;
      });
      const mPos = weaponMeshes[weapon].userData.muzzleLocalPos as
        | THREE.Vector3
        | undefined;
      if (mPos) muzzleSocket.position.copy(mPos);
    },

    setTeam(nextTeam: SplatTeam) {
      if (disposed || currentTeam === nextTeam) return;
      (Object.keys(weaponMeshes) as SplatWeaponId[]).forEach((wid) => {
        holder.remove(weaponMeshes[wid]);
        disposeObjectSubtree(weaponMeshes[wid]);
      });
      currentTeam = nextTeam;
      fp.team = nextTeam;
      weaponMeshes = buildWeaponSet(nextTeam);
      fp.weaponMeshes = weaponMeshes;
      mountWeapons();
    },

    setVisible(visible: boolean) {
      root.visible = visible;
    },

    triggerFire(kick = 1.0) {
      fp.recoilZ = Math.min(0.11, fp.recoilZ + 0.048 * kick);
      fp.recoilVel = Math.max(fp.recoilVel, 0.35 * kick);
      fp.recoilPitch = Math.min(0.24, fp.recoilPitch + 0.095 * kick);
    },

    getMuzzleWorldPos(outVec: THREE.Vector3) {
      root.updateMatrixWorld(true);
      outVec.setFromMatrixPosition(muzzleSocket.matrixWorld);
      return outVec;
    },

    update(input: FirstPersonMarkerUpdateInput) {
      if (disposed || !root.visible) return;
      if (input.weapon && input.weapon !== activeWeapon) {
        fp.setWeapon(input.weapon);
      }

      const dt = Math.min(0.05, Math.max(0.001, input.dt));
      const grounded = input.grounded ?? true;

      // Smooth ADS blend
      const adsTarget = input.ads && !input.reloading ? 1 : 0;
      fp.adsBlend += (adsTarget - fp.adsBlend) * Math.min(1, dt * 14);

      // Spring-damped recoil kickback & pitch recovery
      const springK = 180;
      const damp = 20;
      const acc = -springK * fp.recoilZ - damp * fp.recoilVel;
      fp.recoilVel += acc * dt;
      fp.recoilZ = Math.max(0, fp.recoilZ + fp.recoilVel * dt);
      if (fp.recoilZ === 0 && fp.recoilVel < 0) fp.recoilVel = 0;
      fp.recoilPitch += (0 - fp.recoilPitch) * Math.min(1, dt * 16);

      // Walk/Sprint Bob
      const moving = grounded && input.moveSpeed > 0.35;
      const bobFreq = input.sprinting ? 13.5 : 9.2;
      if (moving) fp.bobPhase += dt * bobFreq;
      const bobScale = (moving ? Math.min(1, input.moveSpeed / 7.5) : 0) * (1 - fp.adsBlend * 0.78);
      const bobX = Math.cos(fp.bobPhase) * 0.012 * bobScale;
      const bobY = Math.abs(Math.sin(fp.bobPhase)) * 0.015 * bobScale;

      // Strafe & Look Sway
      const lookX = input.lookDeltaX ?? 0;
      const lookY = input.lookDeltaY ?? 0;
      const targetSwayX = Math.max(-0.04, Math.min(0.04, -input.strafeInput * 0.022 - lookX * 0.14));
      const targetSwayY = Math.max(-0.03, Math.min(0.03, -lookY * 0.12));
      fp.swayX += (targetSwayX - fp.swayX) * Math.min(1, dt * 12);
      fp.swayY += (targetSwayY - fp.swayY) * Math.min(1, dt * 12);

      // Reload tilt & hopper-shake animation
      let reloadDrop = 0;
      let reloadRoll = 0;
      let reloadPitch = 0;
      if (input.reloading) {
        const prog = input.reloadProgress ?? (input.elapsedSec % 1.2) / 1.2;
        const env = Math.sin(Math.min(1, Math.max(0, prog)) * Math.PI);
        const rattle = Math.sin(input.elapsedSec * 28) * 0.045 * env;
        reloadDrop = -0.075 * env;
        reloadRoll = -0.48 * env + rattle;
        reloadPitch = -0.28 * env;
      }

      // Sprint tuck
      const sprintBlend =
        input.sprinting && !input.ads && !input.reloading ? 1 : 0;

      // Compose hip -> ADS position
      const baseX = HIP_POS.x + (ADS_POS.x - HIP_POS.x) * fp.adsBlend;
      const baseY = HIP_POS.y + (ADS_POS.y - HIP_POS.y) * fp.adsBlend;
      const baseZ = HIP_POS.z + (ADS_POS.z - HIP_POS.z) * fp.adsBlend;

      holder.position.set(
        baseX + bobX + fp.swayX * (1 - fp.adsBlend * 0.65) - sprintBlend * 0.03,
        baseY - bobY + fp.swayY * (1 - fp.adsBlend * 0.65) + reloadDrop - sprintBlend * 0.035,
        baseZ + fp.recoilZ
      );

      holder.rotation.set(
        -fp.recoilPitch + reloadPitch - sprintBlend * 0.14,
        Math.PI + sprintBlend * 0.24 - fp.swayX * 1.4,
        reloadRoll - input.strafeInput * 0.045 * (1 - fp.adsBlend * 0.7)
      );
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      (Object.keys(weaponMeshes) as SplatWeaponId[]).forEach((wid) => {
        disposeObjectSubtree(weaponMeshes[wid]);
      });
      if (root.parent) root.parent.remove(root);
    },
  };

  return fp;
}
