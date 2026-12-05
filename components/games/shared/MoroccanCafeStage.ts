"use client";

import * as THREE from "three";
import {
  assignCafeCharacterArchetype,
  BanterTrigger,
  buildMoroccanCharacter,
  CafeCharacterArchetype,
  CafeCharacterArchetypeId,
  CafeCharacterHandle,
  CafeReactionKind,
  getArchetypeById,
  getBanterLine,
  MOROCCAN_CAFE_CAST,
  updateMoroccanCharacter,
} from "./moroccanCharacters";

export {
  assignCafeCharacterArchetype,
  getArchetypeById,
  getBanterLine,
  MOROCCAN_CAFE_CAST,
};
export type {
  BanterTrigger,
  CafeCharacterArchetype,
  CafeCharacterArchetypeId,
  CafeCharacterHandle,
  CafeReactionKind,
};

export type CafeTableTheme = "emerald" | "royal_blue" | "crimson_gold";
export type CafeTableShape = "octagonal" | "wide";
export type CafeSeatSlot = "south" | "north" | "east" | "west";
export type CafeCameraPreset = "pov" | "staredown" | "table";

export interface CafeOpponentConfig {
  playerId: string;
  name: string;
  seatIndex: number;
  slot: Exclude<CafeSeatSlot, "south">;
  cardCount: number;
  teamColor?: string;
  archetypeId?: CafeCharacterArchetypeId;
  isActiveTurn?: boolean;
}

export interface MoroccanCafeStageOptions {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  theme: CafeTableTheme;
  tableShape?: CafeTableShape;
  cardBackTexture?: THREE.Texture;
  teaPosition?: THREE.Vector3;
  onTableSlamImpact?: (playerId: string, intensity: number) => void;
}

export interface ProjectedScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

export interface OpponentHitInfo {
  playerId: string;
  seatIndex: number;
  archetypeId: CafeCharacterArchetypeId;
}

export interface ReactionResult {
  text: string;
  archetype: CafeCharacterArchetype;
}

export interface MoroccanCafeStageHandle {
  root: THREE.Group;
  tableGroup: THREE.Group;
  teaGroup: THREE.Group;
  opponentsGroup: THREE.Group;
  theme: CafeTableTheme;
  tableShape: CafeTableShape;
  syncOpponents: (configs: CafeOpponentConfig[]) => void;
  getOpponent: (playerId: string) => CafeCharacterHandle | undefined;
  getAllOpponents: () => CafeCharacterHandle[];
  getOpponentHitboxes: () => THREE.Object3D[];
  findOpponentFromHit: (
    hitObject: THREE.Object3D | null | undefined
  ) => OpponentHitInfo | null;
  triggerReaction: (
    playerId: string,
    reaction: CafeReactionKind,
    customText?: string
  ) => ReactionResult | null;
  triggerReactionAll: (
    reaction: CafeReactionKind,
    excludePlayerId?: string
  ) => void;
  rattleTeaService: (intensity?: number) => void;
  getHeadWorldPosition: (
    playerId: string,
    out?: THREE.Vector3
  ) => THREE.Vector3 | null;
  projectHeadToScreen: (
    playerId: string,
    camera: THREE.Camera,
    width: number,
    height: number
  ) => ProjectedScreenPoint | null;
  update: (
    dt: number,
    elapsed: number,
    camera: THREE.Camera,
    gazeTarget?: THREE.Vector3 | null
  ) => void;
  dispose: () => void;
}

interface ThemePalette {
  feltInner: string;
  feltOuter: string;
  zelligePrimary: string;
  zelligeSecondary: string;
  zelligeAccent: string;
  sceneBg: string;
  fogColor: string;
  spotTint: string;
}

const THEME_PALETTES: Record<CafeTableTheme, ThemePalette> = {
  emerald: {
    feltInner: "#0f6e50",
    feltOuter: "#052e20",
    zelligePrimary: "#047857",
    zelligeSecondary: "#1d4ed8",
    zelligeAccent: "#f59e0b",
    sceneBg: "#1b110b",
    fogColor: "#1b110b",
    spotTint: "#fff1d6",
  },
  royal_blue: {
    feltInner: "#14438a",
    feltOuter: "#071b3d",
    zelligePrimary: "#1d4ed8",
    zelligeSecondary: "#0d9488",
    zelligeAccent: "#fbbf24",
    sceneBg: "#13121c",
    fogColor: "#13121c",
    spotTint: "#ffefd4",
  },
  crimson_gold: {
    feltInner: "#7c1829",
    feltOuter: "#360710",
    zelligePrimary: "#9f1239",
    zelligeSecondary: "#065f46",
    zelligeAccent: "#fbbf24",
    sceneBg: "#1d0f0d",
    fogColor: "#1d0f0d",
    spotTint: "#ffebd0",
  },
};

// ============================================================================
// Procedural Moroccan Textures (Zellige 512x512, Tadelakt Plaster, Felt Top)
// ============================================================================

function createZelligeTileTexture(palette: ThemePalette): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Deep ceramic grout base
    ctx.fillStyle = "#1c1917";
    ctx.fillRect(0, 0, size, size);

    const cells = 4;
    const step = size / cells;

    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        const cx = (gx + 0.5) * step;
        const cy = (gy + 0.5) * step;

        // Warm ivory ceramic tile bed
        ctx.fillStyle = "#f5efe0";
        ctx.fillRect(gx * step + 3, gy * step + 3, step - 6, step - 6);

        // Interlocking diamond petals at corners
        ctx.fillStyle =
          (gx + gy) % 2 === 0
            ? palette.zelligeSecondary
            : palette.zelligePrimary;
        const corners = [
          [gx * step, gy * step],
          [(gx + 1) * step, gy * step],
          [gx * step, (gy + 1) * step],
          [(gx + 1) * step, (gy + 1) * step],
        ];
        for (const [kx, ky] of corners) {
          ctx.beginPath();
          ctx.moveTo(kx, ky - 20);
          ctx.lineTo(kx + 20, ky);
          ctx.lineTo(kx, ky + 20);
          ctx.lineTo(kx - 20, ky);
          ctx.closePath();
          ctx.fill();
        }

        // Classic 8-point Moroccan Khatam star
        const outerR = step * 0.42;
        const innerR = step * 0.2;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const ang = (i * Math.PI) / 8;
          const r = i % 2 === 0 ? outerR : innerR;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle =
          (gx + gy) % 2 === 0
            ? palette.zelligePrimary
            : palette.zelligeSecondary;
        ctx.fill();
        ctx.strokeStyle = "#fde68a";
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Inner saffron/gold rosette jewel
        ctx.beginPath();
        ctx.arc(cx, cy, step * 0.125, 0, Math.PI * 2);
        ctx.fillStyle = palette.zelligeAccent;
        ctx.fill();
        ctx.strokeStyle = "#fffbeb";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createTadelaktWallTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, "#4a2717");
    grad.addColorStop(0.55, "#6b371f");
    grad.addColorStop(1, "#3b1e11");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle hand-troweled warm plaster clouds
    for (let i = 0; i < 140; i++) {
      const x = (i * 97) % size;
      const y = (i * 151) % size;
      const r = 24 + (i % 5) * 14;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(
        0,
        i % 2 === 0 ? "rgba(251, 191, 36, 0.045)" : "rgba(24, 12, 6, 0.08)"
      );
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTabletopTexture(
  palette: ThemePalette,
  shape: CafeTableShape
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    // Rich Moroccan felt velvet radial gradient
    const feltGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.52);
    feltGrad.addColorStop(0, palette.feltInner);
    feltGrad.addColorStop(0.75, palette.feltOuter);
    feltGrad.addColorStop(1, "#120a06");
    ctx.fillStyle = feltGrad;
    ctx.fillRect(0, 0, size, size);

    // Subtle woven felt micro-grain
    ctx.fillStyle = "rgba(255,255,255,0.018)";
    for (let i = 0; i < 1600; i++) {
      const x = (i * 197) % size;
      const y = (i * 313) % size;
      ctx.fillRect(x, y, 2, 2);
    }

    // Center watermark Moroccan 8-point geometric star (very subtle so cards always pop!)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = "rgba(251, 191, 36, 0.14)";
    ctx.lineWidth = 4;
    for (let rot = 0; rot < 2; rot++) {
      ctx.save();
      ctx.rotate((rot * Math.PI) / 4);
      ctx.strokeRect(-145, -145, 290, 290);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 215, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Ornate Zellige border band around rim
    if (shape === "octagonal") {
      ctx.save();
      ctx.translate(cx, cy);
      const rimR = size * 0.44;
      for (let i = 0; i < 32; i++) {
        const ang = (i / 32) * Math.PI * 2;
        const tx = Math.cos(ang) * rimR;
        const ty = Math.sin(ang) * rimR;
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(ang);
        ctx.fillStyle =
          i % 3 === 0
            ? palette.zelligeAccent
            : i % 2 === 0
              ? palette.zelligePrimary
              : "#f5efe0";
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(14, 0);
        ctx.lineTo(0, 16);
        ctx.lineTo(-14, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.405, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      // Rectangular / wide Moroccan Café Zellige border
      const pad = 42;
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 6;
      ctx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);
      ctx.strokeStyle = "rgba(254, 243, 199, 0.35)";
      ctx.lineWidth = 2;
      ctx.strokeRect(pad + 14, pad + 14, size - (pad + 14) * 2, size - (pad + 14) * 2);

      // Decorative corner diamonds
      const step = 36;
      for (let x = pad + 18; x < size - pad - 10; x += step) {
        const isGold = Math.floor(x / step) % 2 === 0;
        ctx.fillStyle = isGold ? palette.zelligeAccent : "#f5efe0";
        for (const y of [pad - 14, size - pad + 14]) {
          ctx.beginPath();
          ctx.moveTo(x, y - 9);
          ctx.lineTo(x + 9, y);
          ctx.lineTo(x, y + 9);
          ctx.lineTo(x - 9, y);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createWarmCafeEnvMap(
  renderer: THREE.WebGLRenderer
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#2b180e");

  // Warm overhead amber lantern reflections
  const orbGeo = new THREE.SphereGeometry(1.8, 12, 10);
  const warmMat = new THREE.MeshBasicMaterial({ color: "#ffd28a" });
  const emeraldMat = new THREE.MeshBasicMaterial({ color: "#10b981" });
  const copperMat = new THREE.MeshBasicMaterial({ color: "#d97706" });

  const lights: [number, number, number, THREE.MeshBasicMaterial][] = [
    [0, 9, 0, warmMat],
    [-8, 6, -6, copperMat],
    [8, 6, -6, warmMat],
    [0, 4, 9, copperMat],
    [-9, 2, 3, emeraldMat],
    [9, 2, 3, emeraldMat],
  ];
  for (const [x, y, z, mat] of lights) {
    const m = new THREE.Mesh(orbGeo, mat);
    m.position.set(x, y, z);
    envScene.add(m);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  orbGeo.dispose();
  warmMat.dispose();
  emeraldMat.dispose();
  copperMat.dispose();
  pmrem.dispose();
  return rt;
}

// ============================================================================
// Interactive Rattling Moroccan Tea Service (Siniya + Berrad + Kissan d'Atay)
// ============================================================================

interface TeaDroplet {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  active: boolean;
}

interface InternalTeaService {
  group: THREE.Group;
  trayMesh: THREE.Mesh;
  berradGroup: THREE.Group;
  cups: THREE.Group[];
  steamWisps: { mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number }[];
  droplets: TeaDroplet[];
  rattleEnergy: number;
  rattlePhase: number;
}

function buildInteractiveTeaService(): InternalTeaService {
  const group = new THREE.Group();
  group.name = "MoroccanTeaService";

  const brassMat = new THREE.MeshStandardMaterial({
    color: "#e6b84c",
    roughness: 0.24,
    metalness: 0.88,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: "#eef2f6",
    roughness: 0.16,
    metalness: 0.94,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: "#fffbeb",
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: 0.54,
    clearcoat: 1.0,
  });
  const teaLiquidMat = new THREE.MeshStandardMaterial({
    color: "#d97706",
    emissive: "#92400e",
    emissiveIntensity: 0.48,
    roughness: 0.14,
  });
  const mintMat = new THREE.MeshStandardMaterial({
    color: "#16a34a",
    roughness: 0.6,
  });

  // Hammered brass Siniya tray
  const trayMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.16, 1.04, 0.07, 32),
    brassMat
  );
  trayMesh.position.y = 0.035;
  trayMesh.castShadow = true;
  trayMesh.receiveShadow = true;
  group.add(trayMesh);

  const trayRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.14, 0.045, 10, 36),
    brassMat
  );
  trayRim.rotation.x = Math.PI / 2;
  trayRim.position.y = 0.085;
  group.add(trayRim);

  // Sculpted Moroccan Silver Berrad Teapot
  const berradGroup = new THREE.Group();
  berradGroup.position.set(-0.24, 0.07, -0.14);
  group.add(berradGroup);

  const foot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.3, 0.16, 18),
    silverMat
  );
  foot.position.y = 0.08;
  berradGroup.add(foot);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 22, 18), silverMat);
  belly.scale.set(1, 0.94, 1);
  belly.position.y = 0.48;
  belly.castShadow = true;
  berradGroup.add(belly);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.27, 0.24, 18),
    silverMat
  );
  neck.position.y = 0.86;
  berradGroup.add(neck);

  const lidDome = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.34, 18),
    silverMat
  );
  lidDome.position.y = 1.12;
  berradGroup.add(lidDome);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), brassMat);
  finial.position.y = 1.32;
  berradGroup.add(finial);

  // Curved S-Spout
  const spoutBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.092, 0.46, 10),
    silverMat
  );
  spoutBase.position.set(0.38, 0.56, 0);
  spoutBase.rotation.z = -0.82;
  berradGroup.add(spoutBase);

  const spoutTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.048, 0.36, 10),
    silverMat
  );
  spoutTip.position.set(0.62, 0.8, 0);
  spoutTip.rotation.z = -0.34;
  berradGroup.add(spoutTip);

  // Sweeping Handle
  const handleArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.038, 8, 18, Math.PI * 1.18),
    silverMat
  );
  handleArc.position.set(-0.34, 0.58, 0);
  handleArc.rotation.z = Math.PI * 0.44;
  berradGroup.add(handleArc);

  // 2 Colorful Gilded Kissan d'Atay Mint Tea Glasses
  const cupConfigs = [
    { x: 0.48, z: 0.36, bandHex: "#059669" },
    { x: -0.06, z: 0.58, bandHex: "#dc2626" },
  ];
  const cups: THREE.Group[] = [];
  const steamWisps: InternalTeaService["steamWisps"] = [];
  const steamGeo = new THREE.SphereGeometry(0.085, 8, 8);

  cupConfigs.forEach((cfg, idx) => {
    const cupGroup = new THREE.Group();
    cupGroup.position.set(cfg.x, 0.07, cfg.z);
    group.add(cupGroup);

    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.175, 0.13, 0.44, 16),
      glassMat
    );
    glass.position.y = 0.22;
    glass.castShadow = true;
    cupGroup.add(glass);

    const tea = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.118, 0.31, 16),
      teaLiquidMat
    );
    tea.position.y = 0.17;
    cupGroup.add(tea);

    // Gilded colored glass band
    const colorBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.178, 0.165, 0.11, 16, 1, true),
      new THREE.MeshStandardMaterial({
        color: cfg.bandHex,
        roughness: 0.25,
        metalness: 0.65,
        side: THREE.DoubleSide,
      })
    );
    colorBand.position.y = 0.29;
    cupGroup.add(colorBand);

    const goldRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.174, 0.012, 8, 20),
      brassMat
    );
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 0.43;
    cupGroup.add(goldRim);

    // Floating fresh green mint leaf sprig
    const leaf1 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mintMat);
    leaf1.scale.set(1.4, 0.35, 0.8);
    leaf1.position.set(0.03, 0.33, 0.02);
    leaf1.rotation.y = 0.6;
    cupGroup.add(leaf1);

    cups.push(cupGroup);

    // Rising animated steam wisps above each glass
    for (let s = 0; s < 4; s++) {
      const wMat = new THREE.MeshBasicMaterial({
        color: "#fffbeb",
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      });
      const wisp = new THREE.Mesh(steamGeo, wMat);
      wisp.position.set(cfg.x, 0.55 + s * 0.24, cfg.z);
      group.add(wisp);
      steamWisps.push({
        mesh: wisp,
        baseX: cfg.x,
        baseZ: cfg.z,
        phase: idx * 0.5 + s * 0.25,
      });
    }
  });

  // Amber Tea Droplets pool (bursts upward on rattleTeaService!)
  const dropletGeo = new THREE.SphereGeometry(0.042, 8, 6);
  const dropletMat = new THREE.MeshStandardMaterial({
    color: "#f59e0b",
    emissive: "#b45309",
    emissiveIntensity: 0.6,
    roughness: 0.1,
  });
  const droplets: TeaDroplet[] = [];
  for (let d = 0; d < 16; d++) {
    const m = new THREE.Mesh(dropletGeo, dropletMat);
    m.visible = false;
    group.add(m);
    droplets.push({
      mesh: m,
      vel: new THREE.Vector3(),
      age: 0,
      life: 0.75,
      active: false,
    });
  }

  return {
    group,
    trayMesh,
    berradGroup,
    cups,
    steamWisps,
    droplets,
    rattleEnergy: 0,
    rattlePhase: 0,
  };
}

// ============================================================================
// Hanging Pierced-Brass Fanous Chandeliers + Enclosed Moroccan Alcove Room
// ============================================================================

interface SwayingFanous {
  pivot: THREE.Group;
  light: THREE.PointLight;
  baseIntensity: number;
  phase: number;
  amp: number;
}

function buildMoroccanCafeInterior(
  palette: ThemePalette,
  zelligeTex: THREE.Texture,
  tadelaktTex: THREE.Texture
): { roomGroup: THREE.Group; fanousList: SwayingFanous[]; dustPoints: THREE.Points } {
  const roomGroup = new THREE.Group();
  roomGroup.name = "MoroccanCafeInterior";

  const wallMat = new THREE.MeshStandardMaterial({
    map: tadelaktTex,
    roughness: 0.88,
    metalness: 0.04,
  });
  const wainscotTex = zelligeTex.clone();
  wainscotTex.needsUpdate = true;
  wainscotTex.repeat.set(3.5, 1.2);
  const zelligeMat = new THREE.MeshStandardMaterial({
    map: wainscotTex,
    roughness: 0.28,
    metalness: 0.14,
  });
  const cedarMat = new THREE.MeshStandardMaterial({
    color: "#33190b",
    roughness: 0.56,
    metalness: 0.08,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: "#d4a441",
    roughness: 0.28,
    metalness: 0.86,
  });
  const nicheGlowMat = new THREE.MeshBasicMaterial({
    color: "#f59e0b",
    transparent: true,
    opacity: 0.32,
  });

  // Patterned Moroccan Café Floor & Carpet under the table
  const floorMat = new THREE.MeshStandardMaterial({
    color: "#22130b",
    roughness: 0.82,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(24, 32), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -4.2;
  floor.receiveShadow = true;
  roomGroup.add(floor);

  const rugMat = new THREE.MeshStandardMaterial({
    color: palette.feltOuter,
    roughness: 0.92,
  });
  const rug = new THREE.Mesh(new THREE.RingGeometry(1.2, 10.2, 8), rugMat);
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = -4.18;
  roomGroup.add(rug);

  // Enclosed Octagonal Moroccan Alcove Walls (8 bays wrapping completely around!)
  const wallRadius = 15.8;
  const wallWidth = 13.4;
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const bay = new THREE.Group();
    bay.position.set(
      Math.sin(angle) * wallRadius,
      -4.2,
      -Math.cos(angle) * wallRadius
    );
    bay.rotation.y = -angle;
    roomGroup.add(bay);

    // Lower Zellige ceramic wainscoting
    const wainscot = new THREE.Mesh(
      new THREE.BoxGeometry(wallWidth, 4.4, 0.6),
      zelligeMat
    );
    wainscot.position.set(0, 2.2, 0);
    bay.add(wainscot);

    // Brass dado rail separating Zellige from Tadelakt plaster
    const dadoRail = new THREE.Mesh(
      new THREE.BoxGeometry(wallWidth + 0.1, 0.2, 0.72),
      brassMat
    );
    dadoRail.position.set(0, 4.45, 0.05);
    bay.add(dadoRail);

    // Upper Tadelakt plaster wall
    const upperWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallWidth, 9.5, 0.6),
      wallMat
    );
    upperWall.position.set(0, 9.2, 0);
    bay.add(upperWall);

    // Carved Cedar Corner Pillar
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 14.0, 0.95),
      cedarMat
    );
    pillar.position.set(wallWidth * 0.5, 7.0, 0.15);
    bay.add(pillar);

    // Recessed Moorish Horseshoe Arch Alcove with Warm Illuminated Lattice!
    const archCenterY = 7.4;
    const archFrameL = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 4.2, 0.55),
      cedarMat
    );
    archFrameL.position.set(-2.35, archCenterY - 0.9, 0.34);
    bay.add(archFrameL);

    const archFrameR = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 4.2, 0.55),
      cedarMat
    );
    archFrameR.position.set(2.35, archCenterY - 0.9, 0.34);
    bay.add(archFrameR);

    const horseshoe = new THREE.Mesh(
      new THREE.TorusGeometry(2.25, 0.26, 10, 28, Math.PI * 1.25),
      brassMat
    );
    horseshoe.position.set(0, archCenterY + 1.15, 0.42);
    horseshoe.rotation.z = -Math.PI * 0.125;
    bay.add(horseshoe);

    // Glowing amber recessed niche inside the arch
    const nicheBack = new THREE.Mesh(
      new THREE.PlaneGeometry(4.1, 4.4),
      nicheGlowMat
    );
    nicheBack.position.set(0, archCenterY - 0.2, 0.33);
    bay.add(nicheBack);

    // Decorative lattice crossbars across the illuminated niche
    for (let bar = -1; bar <= 1; bar++) {
      const vBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 4.2, 0.08),
        cedarMat
      );
      vBar.position.set(bar * 1.1, archCenterY - 0.2, 0.38);
      bay.add(vBar);
    }
  }

  // Dark carved cedarwood ceiling canopy so looking up never reveals an empty void
  const ceiling = new THREE.Mesh(
    new THREE.CircleGeometry(18.5, 8),
    cedarMat
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 9.8;
  roomGroup.add(ceiling);

  // 3 Hanging Pierced-Brass Fanous Chandeliers swaying gently overhead!
  const fanousSpecs = [
    { x: 0, y: 9.6, z: -2.2, chainLen: 3.1, intensity: 14, phase: 0.2 },
    { x: -5.2, y: 9.6, z: -4.4, chainLen: 3.6, intensity: 11, phase: 1.9 },
    { x: 5.2, y: 9.6, z: -4.4, chainLen: 3.6, intensity: 11, phase: 3.7 },
  ];

  const fanousList: SwayingFanous[] = [];
  const glowGlassMat = new THREE.MeshStandardMaterial({
    color: "#fef08a",
    emissive: "#f59e0b",
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const coneVolMat = new THREE.MeshBasicMaterial({
    color: "#fbbf24",
    transparent: true,
    opacity: 0.055,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  for (const spec of fanousSpecs) {
    const pivot = new THREE.Group();
    pivot.position.set(spec.x, spec.y, spec.z);
    roomGroup.add(pivot);

    // Brass chain
    const chain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, spec.chainLen, 6),
      brassMat
    );
    chain.position.y = -spec.chainLen * 0.5;
    pivot.add(chain);

    const lampY = -spec.chainLen - 0.55;
    // Pierced-brass domed crown
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(0.56, 0.52, 6),
      brassMat
    );
    crown.position.y = lampY + 0.65;
    pivot.add(crown);

    // Glowing hexagonal amber glass core
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.34, 0.92, 6),
      glowGlassMat
    );
    core.position.y = lampY;
    pivot.add(core);

    // 6 Brass Cage Ribs
    for (let r = 0; r < 6; r++) {
      const ang = (r / 6) * Math.PI * 2;
      const rib = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.98, 5),
        brassMat
      );
      rib.position.set(Math.cos(ang) * 0.41, lampY, Math.sin(ang) * 0.41);
      pivot.add(rib);
    }

    // Pointed brass bottom finial
    const bottomCap = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.44, 6),
      brassMat
    );
    bottomCap.rotation.x = Math.PI;
    bottomCap.position.y = lampY - 0.66;
    pivot.add(bottomCap);

    // Subtle volumetric warm light cone downward
    const volCone = new THREE.Mesh(
      new THREE.ConeGeometry(2.6, 5.2, 16, 1, true),
      coneVolMat
    );
    volCone.position.y = lampY - 2.9;
    pivot.add(volCone);

    const pLight = new THREE.PointLight("#ffbe6b", spec.intensity, 18, 1.6);
    pLight.position.set(0, lampY - 0.25, 0);
    pivot.add(pLight);

    fanousList.push({
      pivot,
      light: pLight,
      baseIntensity: spec.intensity,
      phase: spec.phase,
      amp: 0.048,
    });
  }

  // Floating Golden Café Dust Motes in the Overhead Spotlight
  const dustCount = 90;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 14;
    dustPositions[i * 3 + 1] = 0.6 + Math.random() * 6.5;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 13 - 1.0;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: "#fde68a",
    size: 0.09,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  roomGroup.add(dustPoints);

  return { roomGroup, fanousList, dustPoints };
}

// ============================================================================
// Museum-Grade Moroccan Café Table (Octagonal or Wide, Flush at y = 0.0)
// ============================================================================

function buildMoroccanCafeTable(
  palette: ThemePalette,
  shape: CafeTableShape,
  tabletopTex: THREE.Texture
): THREE.Group {
  const tableGroup = new THREE.Group();
  tableGroup.name = "MoroccanCafeTable";

  const cedarMat = new THREE.MeshStandardMaterial({
    color: "#3b1c0c",
    roughness: 0.42,
    metalness: 0.14,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: "#e2b24b",
    roughness: 0.24,
    metalness: 0.88,
  });
  const feltTopMat = new THREE.MeshStandardMaterial({
    map: tabletopTex,
    roughness: 0.72,
    metalness: 0.05,
  });

  if (shape === "octagonal") {
    // Beveled carved cedar octagonal body (surface sits cleanly at y = -0.02)
    const woodBase = new THREE.Mesh(
      new THREE.CylinderGeometry(6.52, 6.72, 0.52, 8),
      cedarMat
    );
    woodBase.position.y = -0.28;
    woodBase.receiveShadow = true;
    woodBase.castShadow = true;
    tableGroup.add(woodBase);

    // Hammered brass outer inlay rim
    const brassRim = new THREE.Mesh(
      new THREE.TorusGeometry(6.48, 0.075, 10, 8),
      brassMat
    );
    brassRim.rotation.x = Math.PI / 2;
    brassRim.rotation.z = Math.PI / 8;
    brassRim.position.y = -0.01;
    tableGroup.add(brassRim);

    // Playable velvety Zellige-bordered felt top strictly at y = 0.0
    const feltSlab = new THREE.Mesh(
      new THREE.CylinderGeometry(6.18, 6.2, 0.04, 8),
      feltTopMat
    );
    feltSlab.position.y = -0.02;
    feltSlab.receiveShadow = true;
    tableGroup.add(feltSlab);
  } else {
    // Wide Moroccan Café Table for Rami 71 (13.0 x 9.0, flush at y = 0.0!)
    const woodBase = new THREE.Mesh(
      new THREE.BoxGeometry(13.0, 0.52, 9.0),
      cedarMat
    );
    woodBase.position.y = -0.28;
    woodBase.receiveShadow = true;
    woodBase.castShadow = true;
    tableGroup.add(woodBase);

    // Gleaming brass bevel rails along all 4 sides
    const railN = new THREE.Mesh(
      new THREE.BoxGeometry(13.14, 0.12, 0.15),
      brassMat
    );
    railN.position.set(0, -0.02, -4.5);
    tableGroup.add(railN);
    const railS = railN.clone();
    railS.position.z = 4.5;
    tableGroup.add(railS);

    const railE = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.12, 9.14),
      brassMat
    );
    railE.position.set(6.5, -0.02, 0);
    tableGroup.add(railE);
    const railW = railE.clone();
    railW.position.x = -6.5;
    tableGroup.add(railW);

    // Playable velvet + Zellige bordered tabletop strictly at y = 0.0
    const feltSlab = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 0.04, 8.2),
      feltTopMat
    );
    feltSlab.position.y = -0.02;
    feltSlab.receiveShadow = true;
    tableGroup.add(feltSlab);
  }

  // Sculpted Turned Cedar Pedestal Base
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 2.35, 3.85, 8),
    cedarMat
  );
  pedestal.position.y = -2.35;
  tableGroup.add(pedestal);

  const pedRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.72, 0.09, 8, 16),
    brassMat
  );
  pedRing.rotation.x = Math.PI / 2;
  pedRing.position.y = -2.1;
  tableGroup.add(pedRing);

  return tableGroup;
}

// ============================================================================
// Seat Placement Math
// ============================================================================

function computeSeatTransform(
  slot: Exclude<CafeSeatSlot, "south">,
  tableShape: CafeTableShape
): { pos: THREE.Vector3; rotY: number } {
  // Seated chair height (-1.12) puts torso chest cleanly above table surface (y = 0)
  // and expressive head center around y = 2.05..2.15!
  const y = -1.12;
  if (tableShape === "wide") {
    switch (slot) {
      case "north":
        return { pos: new THREE.Vector3(0, y, -5.55), rotY: 0 };
      case "east":
        return { pos: new THREE.Vector3(7.15, y, -0.65), rotY: -Math.PI * 0.58 };
      case "west":
        return { pos: new THREE.Vector3(-7.15, y, -0.65), rotY: Math.PI * 0.58 };
    }
  }
  switch (slot) {
    case "north":
      return { pos: new THREE.Vector3(0, y, -6.15), rotY: 0 };
    case "east":
      return { pos: new THREE.Vector3(6.25, y, -0.6), rotY: -Math.PI * 0.56 };
    case "west":
      return { pos: new THREE.Vector3(-6.25, y, -0.6), rotY: Math.PI * 0.56 };
  }
}

// ============================================================================
// Main Factory: createMoroccanCafeStage
// ============================================================================

export function createMoroccanCafeStage(
  options: MoroccanCafeStageOptions
): MoroccanCafeStageHandle {
  const {
    scene,
    renderer,
    theme,
    tableShape = "octagonal",
    cardBackTexture,
    teaPosition,
    onTableSlamImpact,
  } = options;

  const palette = THEME_PALETTES[theme];
  scene.background = new THREE.Color(palette.sceneBg);
  scene.fog = new THREE.FogExp2(palette.fogColor, 0.0155);

  const envRT = createWarmCafeEnvMap(renderer);
  scene.environment = envRT.texture;

  const root = new THREE.Group();
  root.name = "MoroccanCafeStageRoot";
  scene.add(root);

  // Owned procedural textures (explicitly disposed on stage.dispose())
  const zelligeTex = createZelligeTileTexture(palette);
  const tadelaktTex = createTadelaktWallTexture();
  const tabletopTex = createTabletopTexture(palette, tableShape);

  // 1. Atmospheric Cinema Lighting Rig
  const hemiLight = new THREE.HemisphereLight("#ffe4b8", "#2d160b", 0.92);
  root.add(hemiLight);

  // Dramatic Overhead Cinema Spotlight focused cleanly on table + cards
  const overheadSpot = new THREE.SpotLight(
    palette.spotTint,
    44,
    28,
    Math.PI * 0.34,
    0.58,
    1.15
  );
  overheadSpot.position.set(0, 10.6, 1.4);
  overheadSpot.target.position.set(0, 0, -0.35);
  overheadSpot.castShadow = true;
  overheadSpot.shadow.mapSize.set(1024, 1024);
  overheadSpot.shadow.bias = -0.0005;
  root.add(overheadSpot);
  root.add(overheadSpot.target);

  // Warm Face-Key Fill Light from South-Above so opponents' eyes & expressions shine!
  const faceFill = new THREE.DirectionalLight("#ffd8a6", 1.15);
  faceFill.position.set(1.5, 6.2, 8.8);
  root.add(faceFill);

  // Subtle Cool-Emerald / Royal Rim Backlight from North Alcove for silhouette depth
  const rimLight = new THREE.DirectionalLight("#fbbf24", 0.55);
  rimLight.position.set(-3.5, 5.4, -9.5);
  root.add(rimLight);

  // 2. Enclosed Moroccan Midnight Café Interior + Hanging Fanous + Dust Motes
  const { roomGroup, fanousList, dustPoints } = buildMoroccanCafeInterior(
    palette,
    zelligeTex,
    tadelaktTex
  );
  root.add(roomGroup);

  // 3. Moroccan Café Table
  const tableGroup = buildMoroccanCafeTable(palette, tableShape, tabletopTex);
  root.add(tableGroup);

  // 4. Interactive Rattling Moroccan Tea Service
  const teaService = buildInteractiveTeaService();
  const defaultTeaPos =
    tableShape === "wide"
      ? new THREE.Vector3(4.95, 0.01, -2.95)
      : new THREE.Vector3(3.95, 0.01, -2.55);
  teaService.group.position.copy(teaPosition ?? defaultTeaPos);
  root.add(teaService.group);

  // 5. Opponents Container & Registry
  const opponentsGroup = new THREE.Group();
  opponentsGroup.name = "MoroccanCafeOpponents";
  root.add(opponentsGroup);

  const opponents = new Map<string, CafeCharacterHandle>();

  const rattleTeaService = (intensity = 1.0) => {
    const clamped = THREE.MathUtils.clamp(intensity, 0.25, 2.0);
    teaService.rattleEnergy = Math.max(teaService.rattleEnergy, clamped);
    // Burst glistening amber tea droplets into the air!
    let launched = 0;
    const targetDrops = Math.min(14, Math.round(7 * clamped));
    for (const drop of teaService.droplets) {
      if (launched >= targetDrops) break;
      drop.active = true;
      drop.age = 0;
      drop.life = 0.55 + Math.random() * 0.35;
      const cup = teaService.cups[launched % teaService.cups.length];
      drop.mesh.position.set(
        cup.position.x + (Math.random() - 0.5) * 0.14,
        0.48,
        cup.position.z + (Math.random() - 0.5) * 0.14
      );
      drop.vel.set(
        (Math.random() - 0.5) * 1.45 * clamped,
        1.65 + Math.random() * 1.4 * clamped,
        (Math.random() - 0.5) * 1.45 * clamped
      );
      drop.mesh.visible = true;
      launched++;
    }
  };

  const handleSlamImpact = (playerId: string, intensity: number) => {
    rattleTeaService(intensity);
    onTableSlamImpact?.(playerId, intensity);
  };

  const disposeSubtree = (obj: THREE.Object3D) => {
    obj.traverse((node) => {
      if ((node as THREE.Mesh).isMesh || (node as THREE.Points).isPoints) {
        const mesh = node as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        for (const mat of mats) {
          if (!mat) continue;
          const std = mat as THREE.MeshStandardMaterial;
          if (std.map && std.map !== cardBackTexture) {
            std.map.dispose();
          }
          mat.dispose();
        }
      }
    });
  };

  const syncOpponents = (configs: CafeOpponentConfig[]) => {
    const wantedIds = new Set(configs.map((c) => c.playerId));

    // Remove departed opponents cleanly
    for (const [pid, handle] of opponents.entries()) {
      if (!wantedIds.has(pid)) {
        opponentsGroup.remove(handle.root);
        disposeSubtree(handle.root);
        opponents.delete(pid);
      }
    }

    // Track already-assigned archetypes so all seated players remain visually distinct!
    const usedArchetypes = new Set<CafeCharacterArchetypeId>();
    for (const handle of opponents.values()) {
      usedArchetypes.add(handle.archetype.id);
    }

    for (const cfg of configs) {
      let handle = opponents.get(cfg.playerId);
      if (!handle) {
        const archetype = assignCafeCharacterArchetype(
          cfg.playerId,
          cfg.seatIndex,
          usedArchetypes,
          cfg.archetypeId
        );
        handle = buildMoroccanCharacter({
          playerId: cfg.playerId,
          seatIndex: cfg.seatIndex,
          archetype,
          teamColorHex: cfg.teamColor,
          cardBackTexture,
        });
        opponents.set(cfg.playerId, handle);
        opponentsGroup.add(handle.root);
      }

      const tf = computeSeatTransform(cfg.slot, tableShape);
      handle.root.position.copy(tf.pos);
      handle.root.rotation.y = tf.rotY;
      handle.baseYaw = tf.rotY;
      handle.setCardCount(cfg.cardCount);
      handle.setActiveTurn(Boolean(cfg.isActiveTurn));
    }
  };

  const getOpponentHitboxes = (): THREE.Object3D[] => {
    const boxes: THREE.Object3D[] = [];
    for (const h of opponents.values()) {
      boxes.push(h.faceHitbox);
    }
    return boxes;
  };

  const findOpponentFromHit = (
    hitObject: THREE.Object3D | null | undefined
  ): OpponentHitInfo | null => {
    let curr: THREE.Object3D | null | undefined = hitObject;
    while (curr) {
      if (curr.userData?.cafeInteract === "OPPONENT_FACE") {
        return {
          playerId: String(curr.userData.playerId),
          seatIndex: Number(curr.userData.seatIndex ?? 0),
          archetypeId: curr.userData.archetypeId as CafeCharacterArchetypeId,
        };
      }
      curr = curr.parent;
    }
    return null;
  };

  const triggerReaction = (
    playerId: string,
    reaction: CafeReactionKind,
    customText?: string
  ): ReactionResult | null => {
    const handle = opponents.get(playerId);
    if (!handle) return null;
    handle.triggerReaction(reaction);

    const triggerKey: BanterTrigger =
      reaction === "THINKING" ? "IDLE" : reaction;
    const text = customText ?? getBanterLine(handle.archetype.id, triggerKey);
    return { text, archetype: handle.archetype };
  };

  const triggerReactionAll = (
    reaction: CafeReactionKind,
    excludePlayerId?: string
  ) => {
    for (const [pid, handle] of opponents.entries()) {
      if (excludePlayerId && pid === excludePlayerId) continue;
      handle.triggerReaction(reaction);
    }
  };

  const _headVec = new THREE.Vector3();

  const getHeadWorldPosition = (
    playerId: string,
    out?: THREE.Vector3
  ): THREE.Vector3 | null => {
    const handle = opponents.get(playerId);
    if (!handle) return null;
    const target = out ?? new THREE.Vector3();
    handle.headGroup.getWorldPosition(target);
    return target;
  };

  const projectHeadToScreen = (
    playerId: string,
    camera: THREE.Camera,
    width: number,
    height: number
  ): ProjectedScreenPoint | null => {
    const handle = opponents.get(playerId);
    if (!handle) return null;
    handle.headGroup.getWorldPosition(_headVec);
    _headVec.y += 1.05; // Float speech bubble cleanly above Tarbouche/Cap!
    _headVec.project(camera);
    const visible = _headVec.z >= -1 && _headVec.z <= 1;
    const x = (_headVec.x * 0.5 + 0.5) * width;
    const y = (-_headVec.y * 0.5 + 0.5) * height;
    return { x, y, visible };
  };

  const _camPos = new THREE.Vector3();

  const update = (
    dt: number,
    elapsed: number,
    camera: THREE.Camera,
    gazeTarget?: THREE.Vector3 | null
  ) => {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    // 1. Swaying Fanous Chandeliers + Warm Candle Flicker
    for (const f of fanousList) {
      f.pivot.rotation.z = Math.sin(elapsed * 0.85 + f.phase) * f.amp;
      f.pivot.rotation.x = Math.cos(elapsed * 0.65 + f.phase) * f.amp * 0.7;
      f.light.intensity =
        f.baseIntensity +
        Math.sin(elapsed * 6.5 + f.phase) * 0.65 +
        Math.sin(elapsed * 14.2 + f.phase * 2) * 0.3;
    }

    // 2. Floating Golden Café Dust Motes
    const dustAttr = dustPoints.geometry.getAttribute(
      "position"
    ) as THREE.BufferAttribute;
    for (let i = 0; i < dustAttr.count; i++) {
      let y = dustAttr.getY(i) + safeDt * 0.14;
      if (y > 7.2) y = 0.55;
      const x = dustAttr.getX(i) + Math.sin(elapsed * 0.7 + i) * safeDt * 0.08;
      dustAttr.setXY(i, x, y);
    }
    dustAttr.needsUpdate = true;

    // 3. Interactive Tea Service Steam & Spring-Rattle Physics!
    for (const w of teaService.steamWisps) {
      const t = (elapsed * 0.34 + w.phase) % 1;
      w.mesh.position.set(
        w.baseX + Math.sin(elapsed * 1.9 + w.phase * 6) * 0.12 * t,
        0.5 + t * 1.35,
        w.baseZ + Math.cos(elapsed * 1.5 + w.phase * 5) * 0.09 * t
      );
      w.mesh.scale.setScalar(0.55 + t * 1.55);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity =
        Math.sin(t * Math.PI) * 0.25;
    }

    if (teaService.rattleEnergy > 0.005) {
      teaService.rattlePhase += safeDt * 38;
      teaService.rattleEnergy = Math.max(
        0,
        teaService.rattleEnergy - safeDt * 2.15
      );
      const e = teaService.rattleEnergy;
      const hop = Math.abs(Math.sin(teaService.rattlePhase)) * 0.18 * e;
      teaService.berradGroup.position.y = 0.07 + hop * 1.15;
      teaService.berradGroup.rotation.z =
        Math.sin(teaService.rattlePhase * 0.85) * 0.14 * e;
      teaService.berradGroup.rotation.x =
        Math.cos(teaService.rattlePhase * 0.7) * 0.1 * e;

      teaService.cups.forEach((cup, idx) => {
        const cupHop =
          Math.abs(Math.sin(teaService.rattlePhase + idx * 1.3)) * 0.22 * e;
        cup.position.y = 0.07 + cupHop;
        cup.rotation.z =
          Math.sin(teaService.rattlePhase * 1.1 + idx) * 0.19 * e;
      });
      teaService.trayMesh.rotation.z =
        Math.sin(teaService.rattlePhase * 0.6) * 0.03 * e;
    } else {
      teaService.berradGroup.position.y = THREE.MathUtils.lerp(
        teaService.berradGroup.position.y,
        0.07,
        safeDt * 12
      );
      teaService.berradGroup.rotation.set(0, 0, 0);
      teaService.trayMesh.rotation.z = 0;
      for (const cup of teaService.cups) {
        cup.position.y = THREE.MathUtils.lerp(cup.position.y, 0.07, safeDt * 12);
        cup.rotation.set(0, 0, 0);
      }
    }

    for (const drop of teaService.droplets) {
      if (!drop.active) continue;
      drop.age += safeDt;
      if (drop.age >= drop.life) {
        drop.active = false;
        drop.mesh.visible = false;
        continue;
      }
      drop.vel.y -= 6.8 * safeDt;
      drop.mesh.position.addScaledVector(drop.vel, safeDt);
      if (drop.mesh.position.y < 0.09) {
        drop.active = false;
        drop.mesh.visible = false;
      }
    }

    // 4. Update Articulated Moroccan Characters (Live Eye-Tracking + Reactions!)
    camera.getWorldPosition(_camPos);
    const defaultGaze = gazeTarget ?? _camPos;
    for (const handle of opponents.values()) {
      // During STAREDOWN / SHOCK / SIP_ATAY, always lock gaze straight into camera!
      const effectiveGaze =
        handle.reaction === "STAREDOWN" ||
        handle.reaction === "SHOCK" ||
        handle.reaction === "SMUG"
          ? _camPos
          : defaultGaze;
      updateMoroccanCharacter(
        handle,
        safeDt,
        elapsed,
        effectiveGaze,
        handleSlamImpact
      );
    }
  };

  const dispose = () => {
    scene.remove(root);
    disposeSubtree(root);
    zelligeTex.dispose();
    tadelaktTex.dispose();
    tabletopTex.dispose();
    if (scene.environment === envRT.texture) {
      scene.environment = null;
    }
    envRT.dispose();
    opponents.clear();
  };

  return {
    root,
    tableGroup,
    teaGroup: teaService.group,
    opponentsGroup,
    theme,
    tableShape,
    syncOpponents,
    getOpponent: (pid) => opponents.get(pid),
    getAllOpponents: () => Array.from(opponents.values()),
    getOpponentHitboxes,
    findOpponentFromHit,
    triggerReaction,
    triggerReactionAll,
    rattleTeaService,
    getHeadWorldPosition,
    projectHeadToScreen,
    update,
    dispose,
  };
}

// ============================================================================
// True First-Person Seated POV Camera Rig (Portrait 9:16 + Desktop 16:9!)
// ============================================================================

export interface CafePovCameraRigOptions {
  camera: THREE.PerspectiveCamera;
  aspect: number;
  initialPreset?: CafeCameraPreset;
  tableShape?: CafeTableShape;
}

export class CafePovCameraRig {
  private camera: THREE.PerspectiveCamera;
  private aspect: number;
  private preset: CafeCameraPreset;
  private tableShape: CafeTableShape;

  private currentPos = new THREE.Vector3();
  private currentLookAt = new THREE.Vector3();
  private currentFov = 46;

  private yawOffset = 0;
  private pitchOffset = 0;
  private pointerX = 0;
  private pointerY = 0;

  private focusPlayerId: string | null = null;
  private focusRemaining = 0;

  private shakeAmp = 0;
  private fovPunch = 0;

  private _tmpTargetPos = new THREE.Vector3();
  private _tmpTargetLook = new THREE.Vector3();
  private _tmpHeadPos = new THREE.Vector3();
  private _tmpDir = new THREE.Vector3();

  constructor(options: CafePovCameraRigOptions) {
    this.camera = options.camera;
    this.aspect = Math.max(0.4, Math.min(2.5, options.aspect));
    this.preset = options.initialPreset ?? "pov";
    this.tableShape = options.tableShape ?? "octagonal";
    this.snapImmediate(0);
  }

  public setPreset(preset: CafeCameraPreset): void {
    this.preset = preset;
    // Gently clear manual drag when switching presets so framing snaps crisp
    this.yawOffset *= 0.35;
    this.pitchOffset *= 0.35;
  }

  public getPreset(): CafeCameraPreset {
    return this.preset;
  }

  public setAspect(aspect: number): void {
    this.aspect = Math.max(0.4, Math.min(2.5, aspect));
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  public focusOnOpponent(playerId: string, durationSec = 1.85): void {
    this.focusPlayerId = playerId;
    this.focusRemaining = Math.max(0.4, durationSec);
  }

  public clearFocus(): void {
    this.focusPlayerId = null;
    this.focusRemaining = 0;
  }

  public triggerImpact(shakeAmp = 0.22, fovPunch = -4.5): void {
    this.shakeAmp = Math.min(0.65, Math.max(this.shakeAmp, shakeAmp));
    this.fovPunch = THREE.MathUtils.clamp(fovPunch, -10, 8);
  }

  public applyDragDelta(dxPx: number, dyPx: number): void {
    this.yawOffset = THREE.MathUtils.clamp(
      this.yawOffset - dxPx * 0.0042,
      -0.46,
      0.46
    );
    this.pitchOffset = THREE.MathUtils.clamp(
      this.pitchOffset + dyPx * 0.0032,
      -0.22,
      0.24
    );
  }

  public setPointerNormalized(nx: number, ny: number): void {
    this.pointerX = THREE.MathUtils.clamp(nx, -1, 1);
    this.pointerY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  public resetOffsets(): void {
    this.yawOffset = 0;
    this.pitchOffset = 0;
  }

  private computePresetGoal(
    elapsed: number,
    outPos: THREE.Vector3,
    outLook: THREE.Vector3
  ): number {
    const safeAspect = this.aspect;
    const isPortrait = safeAspect < 0.86;
    const isWide = this.tableShape === "wide";
    const breathY = Math.sin(elapsed * 1.35) * 0.042;
    const breathX = Math.cos(elapsed * 0.8) * 0.028;

    const parallaxYaw = this.pointerX * 0.045 + this.yawOffset;
    const parallaxPitch = this.pointerY * 0.028 + this.pitchOffset;

    if (this.preset === "staredown") {
      // Dramatic eye-level Moroccan Café Staredown across the steaming mint tea!
      const fov = isPortrait ? 38 : 34;
      const zSeat = isPortrait ? 6.15 : 5.05;
      outPos.set(
        -Math.sin(parallaxYaw) * 1.5 + breathX,
        3.15 + breathY,
        zSeat
      );
      outLook.set(
        Math.sin(parallaxYaw) * 3.8,
        2.1 + parallaxPitch * 1.6,
        isWide ? -5.55 : -6.15
      );
      return fov;
    }

    if (this.preset === "table") {
      // Crisp High Tactical Table View showing every card & meld clearly!
      const fov = isPortrait ? 48 : 42;
      const halfV = THREE.MathUtils.degToRad(fov * 0.5);
      const tanHalfH = Math.tan(halfV) * safeAspect;
      const desiredHalfW = isWide
        ? isPortrait
          ? 6.15
          : 7.1
        : isPortrait
          ? 5.1
          : 6.3;
      const minDist = desiredHalfW / Math.max(0.18, tanHalfH);
      const dist = THREE.MathUtils.clamp(
        Math.max(isWide ? 14.8 : 13.4, minDist),
        12.4,
        28.0
      );
      const polar = THREE.MathUtils.clamp(0.24 + parallaxPitch * 0.6, 0.12, 0.55);
      const lookZ = isPortrait ? 1.15 : 0.25;
      outLook.set(0, 0.05, lookZ);
      const horiz = Math.sin(polar) * dist;
      outPos.set(
        Math.sin(parallaxYaw) * horiz,
        Math.cos(polar) * dist + breathY,
        lookZ + Math.cos(parallaxYaw) * horiz
      );
      return fov;
    }

    // DEFAULT "pov": True First-Person Seated Moroccan Café POV!
    // Calibrated so Frame 0 on BOTH portrait 9:16 phones AND 16:9 desktop shows:
    // - Upper ~42%: Expressive Moroccan opponents across the table + arches + Fanous
    // - Middle ~38%: Large crystal-clear playable table cards + rattling tea service
    // - Bottom ~20%: Open felt margin for your handheld card fan (zero overlap!)
    if (isPortrait) {
      const fov = 55;
      const halfV = THREE.MathUtils.degToRad(fov * 0.5);
      const tanHalfH = Math.tan(halfV) * safeAspect;
      const desiredHalfW = isWide ? 4.55 : 3.72;
      const minDist = desiredHalfW / Math.max(0.18, tanHalfH);
      const dist = THREE.MathUtils.clamp(
        Math.max(isWide ? 15.8 : 14.2, minDist),
        13.2,
        22.5
      );
      const elevPolar = THREE.MathUtils.clamp(
        1.14 + parallaxPitch * 0.55,
        0.82,
        1.32
      );
      const lookZ = 0.45;
      outLook.set(Math.sin(parallaxYaw) * 1.4, 0.55, lookZ);
      const horiz = Math.sin(elevPolar) * dist;
      outPos.set(
        Math.sin(parallaxYaw) * horiz * 0.65 + breathX,
        Math.max(3.95, Math.cos(elevPolar) * dist + breathY),
        lookZ + Math.cos(parallaxYaw) * horiz
      );
      return fov;
    }

    // Desktop / Landscape Seated POV (Eye level right in the café chair!)
    const fov = 44;
    const baseZ = isWide ? 10.6 : 9.4;
    const baseY = isWide ? 4.75 : 4.25;
    const lookZ = isWide ? -0.9 : -1.1;
    outLook.set(
      Math.sin(parallaxYaw) * 2.1,
      0.82 - parallaxPitch * 1.1,
      lookZ
    );
    const orbitRadius = baseZ - lookZ;
    outPos.set(
      Math.sin(parallaxYaw) * orbitRadius * 0.55 + breathX,
      Math.max(3.35, baseY + parallaxPitch * 2.2 + breathY),
      lookZ + Math.cos(parallaxYaw) * orbitRadius
    );
    return fov;
  }

  public snapImmediate(elapsed = 0): void {
    const fov = this.computePresetGoal(
      elapsed,
      this.currentPos,
      this.currentLookAt
    );
    this.currentFov = fov;
    this.camera.fov = fov;
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);
    this.camera.updateProjectionMatrix();
  }

  public update(
    dt: number,
    elapsed: number,
    stage?: MoroccanCafeStageHandle
  ): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    let goalFov = this.computePresetGoal(
      elapsed,
      this._tmpTargetPos,
      this._tmpTargetLook
    );

    // Cinema Focus Dolly-Zoom into a specific opponent's face (on tap or shock!)
    if (this.focusPlayerId && this.focusRemaining > 0 && stage) {
      this.focusRemaining = Math.max(0, this.focusRemaining - safeDt);
      const headPos = stage.getHeadWorldPosition(
        this.focusPlayerId,
        this._tmpHeadPos
      );
      if (headPos) {
        // Position camera smoothly closer along the line from seat toward opponent's eyes
        this._tmpDir
          .copy(this._tmpTargetPos)
          .sub(headPos)
          .normalize();
        const closeDist = this.aspect < 0.86 ? 7.6 : 6.4;
        this._tmpTargetPos.copy(headPos).addScaledVector(this._tmpDir, closeDist);
        this._tmpTargetPos.y = THREE.MathUtils.clamp(
          headPos.y + 0.65,
          2.65,
          4.25
        );
        this._tmpTargetLook.copy(headPos);
        this._tmpTargetLook.y -= 0.08;
        goalFov = this.aspect < 0.86 ? 40 : 34;
      }
      if (this.focusRemaining <= 0) {
        this.focusPlayerId = null;
      }
    }

    // Smooth cinematic damping
    const lerpSpeed = this.focusPlayerId ? 7.5 : 5.8;
    const alpha = 1 - Math.exp(-lerpSpeed * safeDt);
    this.currentPos.lerp(this._tmpTargetPos, alpha);
    this.currentLookAt.lerp(this._tmpTargetLook, alpha);

    // Decay kinetic impact micro-shake & FOV punch
    this.shakeAmp = Math.max(0, this.shakeAmp - safeDt * 1.45);
    this.fovPunch = THREE.MathUtils.lerp(this.fovPunch, 0, safeDt * 8.5);

    const shakeX =
      this.shakeAmp > 0.002
        ? Math.sin(elapsed * 58) * this.shakeAmp * 0.75
        : 0;
    const shakeY =
      this.shakeAmp > 0.002
        ? Math.cos(elapsed * 67) * this.shakeAmp * 0.6
        : 0;

    this.currentFov = THREE.MathUtils.lerp(
      this.currentFov,
      goalFov + this.fovPunch,
      safeDt * 8
    );

    if (Math.abs(this.camera.fov - this.currentFov) > 0.02) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(
      this.currentPos.x + shakeX,
      this.currentPos.y + shakeY,
      this.currentPos.z
    );
    this.camera.lookAt(
      this.currentLookAt.x + shakeX * 0.35,
      this.currentLookAt.y + shakeY * 0.35,
      this.currentLookAt.z
    );
  }
}
