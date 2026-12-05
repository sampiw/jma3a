import * as THREE from "three";
import {
  BOARD_SIZE,
  GoalEdge,
  WALL_GRID_SIZE,
  WallOrientation,
} from "@/games/qasr3d/types";

// ============================================================================
// Shared Board Geometry Metrics (9x9 Palace Courtyard)
// ============================================================================
export const CELL_PITCH = 1.26;
export const TILE_SIZE = 1.04;
export const GROOVE_WIDTH = CELL_PITCH - TILE_SIZE; // 0.22
export const BOARD_SURFACE_Y = 0.0;
export const BOARD_SPAN = BOARD_SIZE * CELL_PITCH; // 11.34
export const WALL_LENGTH = CELL_PITCH * 2 - 0.14; // 2.38
export const WALL_THICKNESS = 0.17;
export const WALL_HEIGHT = 0.88;

export function cellToWorld(row: number, col: number): { x: number; z: number } {
  return {
    x: (col - 4) * CELL_PITCH,
    z: (row - 4) * CELL_PITCH,
  };
}

export function wallToWorld(
  row: number,
  col: number
): { x: number; z: number } {
  return {
    x: (col - 3.5) * CELL_PITCH,
    z: (row - 3.5) * CELL_PITCH,
  };
}

export interface DisposableBucket {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  dispose: () => void;
}

export function createDisposableBucket(): DisposableBucket {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  return {
    geometries,
    materials,
    textures,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      geometries.length = 0;
      materials.length = 0;
      textures.length = 0;
    },
  };
}

export function disposeObjectTree(
  root: THREE.Object3D,
  skipMaterials?: Set<THREE.Material>
): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === "function") {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const mat of mats) {
        if (
          mat &&
          (!skipMaterials || !skipMaterials.has(mat)) &&
          typeof mat.dispose === "function"
        ) {
          mat.dispose();
        }
      }
    }
  });
}

// ============================================================================
// Procedural PBR Textures (Obsidian, Ivory Sandstone, Cedarwood, Brass)
// ============================================================================
function createStoneTileTexture(
  variant: "obsidian" | "ivory"
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const b = document.createElement("canvas");
  b.width = size;
  b.height = size;
  const bctx = b.getContext("2d")!;

  if (variant === "obsidian") {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, "#1c2538");
    grad.addColorStop(0.5, "#151d2e");
    grad.addColorStop(1, "#0f1624");
    ctx.fillStyle = grad;
  } else {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, "#e6d2b1");
    grad.addColorStop(0.5, "#d8be94");
    grad.addColorStop(1, "#c4a476");
    ctx.fillStyle = grad;
  }
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);

  // Subtle carved stone speckle
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 2.1 + 0.5;
    const alpha = Math.random() * 0.08;
    ctx.fillStyle =
      variant === "obsidian"
        ? `rgba(255, 224, 150, ${alpha})`
        : `rgba(92, 54, 18, ${alpha})`;
    ctx.fillRect(x, y, r, r);

    const gVal = Math.floor(116 + Math.random() * 26);
    bctx.fillStyle = `rgb(${gVal},${gVal},${gVal})`;
    bctx.fillRect(x, y, r, r);
  }

  // Carved bevel & antique brass Moroccan geometric inlay border
  ctx.strokeStyle =
    variant === "obsidian"
      ? "rgba(217, 169, 78, 0.34)"
      : "rgba(154, 107, 42, 0.32)";
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, size - 24, size - 24);

  // Subtle inner 8-point Moroccan star motif at center
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle =
    variant === "obsidian"
      ? "rgba(251, 191, 36, 0.14)"
      : "rgba(120, 72, 24, 0.14)";
  ctx.lineWidth = 2;
  ctx.strokeRect(-26, -26, 52, 52);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-26, -26, 52, 52);
  ctx.restore();

  // Bump bevel
  bctx.strokeStyle = "#484848";
  bctx.lineWidth = 8;
  bctx.strokeRect(4, 4, size - 8, size - 8);
  bctx.strokeStyle = "#b8b8b8";
  bctx.lineWidth = 3;
  bctx.strokeRect(14, 14, size - 28, size - 28);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(b);
  bump.anisotropy = 4;

  return { map, bump };
}

function createCedarWoodTexture(): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 128;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;

  const b = document.createElement("canvas");
  b.width = w;
  b.height = h;
  const bctx = b.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#a86434");
  grad.addColorStop(0.45, "#874820");
  grad.addColorStop(1, "#5c2e12");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, w, h);

  // Warm Atlas cedarwood horizontal grain lines
  for (let y = 0; y < h; y += 3) {
    const shade = Math.sin(y * 0.25) * 18;
    ctx.strokeStyle =
      shade > 0 ? "rgba(255, 206, 150, 0.14)" : "rgba(42, 16, 4, 0.2)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.33, y + Math.sin(y) * 2.5, w * 0.66, y - Math.cos(y) * 2.5, w, y);
    ctx.stroke();

    const bv = Math.floor(128 + shade);
    bctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(w, y);
    bctx.stroke();
  }

  // Carved brass diamond motif along the plank
  ctx.strokeStyle = "rgba(251, 191, 36, 0.45)";
  ctx.lineWidth = 2.5;
  for (let x = 32; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, h / 2 - 14);
    ctx.lineTo(x + 14, h / 2);
    ctx.lineTo(x, h / 2 + 14);
    ctx.lineTo(x - 14, h / 2);
    ctx.closePath();
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(b);
  bump.anisotropy = 4;

  return { map, bump };
}

/**
 * Desert-twilight PMREM reflection environment map for metallic brass & glossy pawn highlights.
 */
export function createQasrDesertEnvMap(
  renderer: THREE.WebGLRenderer
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const skyGeo = new THREE.SphereGeometry(28, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color("#0b132b") },
      midColor: { value: new THREE.Color("#3b2147") },
      horizonColor: { value: new THREE.Color("#d97706") },
      groundColor: { value: new THREE.Color("#1a131f") },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = mix(horizonColor, midColor, smoothstep(-0.05, 0.35, h));
        col = mix(col, topColor, smoothstep(0.3, 0.85, h));
        if (h < 0.0) {
          col = mix(horizonColor * 0.45, groundColor, smoothstep(0.0, -0.4, h));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  envScene.add(sky);

  // Warm palace lantern light orbs baked into reflection map
  const orbGeo = new THREE.SphereGeometry(1.4, 10, 10);
  const orbMat = new THREE.MeshBasicMaterial({ color: "#fde68a" });
  const positions: [number, number, number][] = [
    [12, 9, 10],
    [-12, 10, -10],
    [10, 8, -12],
    [-10, 8, 12],
  ];
  for (const [x, y, z] of positions) {
    const m = new THREE.Mesh(orbGeo, orbMat);
    m.position.set(x, y, z);
    envScene.add(m);
  }

  const rt = pmrem.fromScene(envScene, 0.03);
  skyGeo.dispose();
  skyMat.dispose();
  orbGeo.dispose();
  orbMat.dispose();
  pmrem.dispose();

  return rt.texture;
}

// ============================================================================
// Palace Courtyard 9x9 Board Builder
// ============================================================================
export interface QasrBoardArtHandle {
  group: THREE.Group;
  tileMeshes: THREE.Mesh[][];
  lanternLights: THREE.PointLight[];
  dustPoints: THREE.Points;
  cedarMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
}

export function buildQasrPalaceBoard(
  bucket: DisposableBucket
): QasrBoardArtHandle {
  const group = new THREE.Group();

  const obsidianTex = createStoneTileTexture("obsidian");
  const ivoryTex = createStoneTileTexture("ivory");
  const cedarTex = createCedarWoodTexture();

  bucket.textures.push(
    obsidianTex.map,
    obsidianTex.bump,
    ivoryTex.map,
    ivoryTex.bump,
    cedarTex.map,
    cedarTex.bump
  );

  const obsidianMat = new THREE.MeshStandardMaterial({
    map: obsidianTex.map,
    bumpMap: obsidianTex.bump,
    bumpScale: 0.025,
    roughness: 0.36,
    metalness: 0.16,
  });

  const ivoryMat = new THREE.MeshStandardMaterial({
    map: ivoryTex.map,
    bumpMap: ivoryTex.bump,
    bumpScale: 0.025,
    roughness: 0.48,
    metalness: 0.08,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: "#e2a93b",
    roughness: 0.24,
    metalness: 0.88,
    emissive: new THREE.Color("#452704"),
    emissiveIntensity: 0.22,
  });

  const cedarMat = new THREE.MeshStandardMaterial({
    map: cedarTex.map,
    bumpMap: cedarTex.bump,
    bumpScale: 0.03,
    roughness: 0.44,
    metalness: 0.12,
  });

  const darkPlinthMat = new THREE.MeshStandardMaterial({
    color: "#0e1320",
    roughness: 0.62,
    metalness: 0.25,
  });

  const grooveFloorMat = new THREE.MeshStandardMaterial({
    color: "#1b1410",
    roughness: 0.72,
    metalness: 0.28,
    emissive: new THREE.Color("#3b2208"),
    emissiveIntensity: 0.16,
  });

  bucket.materials.push(
    obsidianMat,
    ivoryMat,
    brassMat,
    cedarMat,
    darkPlinthMat,
    grooveFloorMat
  );

  // 1. Terraced Royal Palace Plinth Base
  const outerSpan = BOARD_SPAN + 1.55;
  const plinthGeo = new THREE.BoxGeometry(outerSpan, 0.75, outerSpan);
  bucket.geometries.push(plinthGeo);
  const plinth = new THREE.Mesh(plinthGeo, darkPlinthMat);
  plinth.position.y = -0.48;
  plinth.receiveShadow = true;
  group.add(plinth);

  const subPlinthGeo = new THREE.BoxGeometry(outerSpan + 0.9, 0.5, outerSpan + 0.9);
  bucket.geometries.push(subPlinthGeo);
  const subPlinth = new THREE.Mesh(subPlinthGeo, darkPlinthMat);
  subPlinth.position.y = -0.92;
  group.add(subPlinth);

  // Groove floor bed (visible between the 9x9 tiles so wall slots are unmistakable!)
  const grooveBedGeo = new THREE.BoxGeometry(BOARD_SPAN + 0.18, 0.16, BOARD_SPAN + 0.18);
  bucket.geometries.push(grooveBedGeo);
  const grooveBed = new THREE.Mesh(grooveBedGeo, grooveFloorMat);
  grooveBed.position.y = -0.14;
  grooveBed.receiveShadow = true;
  group.add(grooveBed);

  // Antique brass outer frame molding bars
  const frameLen = outerSpan + 0.08;
  const barLongGeo = new THREE.BoxGeometry(frameLen, 0.14, 0.2);
  const barSideGeo = new THREE.BoxGeometry(0.2, 0.14, frameLen);
  bucket.geometries.push(barLongGeo, barSideGeo);
  const halfOuter = outerSpan / 2 - 0.08;

  const northBar = new THREE.Mesh(barLongGeo, brassMat);
  northBar.position.set(0, -0.06, -halfOuter);
  const southBar = new THREE.Mesh(barLongGeo, brassMat);
  southBar.position.set(0, -0.06, halfOuter);
  const westBar = new THREE.Mesh(barSideGeo, brassMat);
  westBar.position.set(-halfOuter, -0.06, 0);
  const eastBar = new THREE.Mesh(barSideGeo, brassMat);
  eastBar.position.set(halfOuter, -0.06, 0);
  group.add(northBar, southBar, westBar, eastBar);

  // 2. Carved 9x9 Tile Grid
  const tileGeo = new THREE.BoxGeometry(TILE_SIZE, 0.16, TILE_SIZE);
  bucket.geometries.push(tileGeo);

  const tileMeshes: THREE.Mesh[][] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    const rowArr: THREE.Mesh[] = [];
    for (let c = 0; c < BOARD_SIZE; c++) {
      const isLight = (r + c) % 2 === 0;
      const mesh = new THREE.Mesh(tileGeo, isLight ? ivoryMat : obsidianMat);
      const { x, z } = cellToWorld(r, c);
      mesh.position.set(x, -0.08, z);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      group.add(mesh);
      rowArr.push(mesh);
    }
    tileMeshes.push(rowArr);
  }

  // 3. Tiny antique brass intersection studs in the 8x8 mortar crossroads
  //    (gives crystal-clear visual snapping points for wall placement!)
  const studGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.05, 8);
  bucket.geometries.push(studGeo);
  const studInstanced = new THREE.InstancedMesh(
    studGeo,
    brassMat,
    WALL_GRID_SIZE * WALL_GRID_SIZE
  );
  const dummy = new THREE.Object3D();
  let sIdx = 0;
  for (let r = 0; r < WALL_GRID_SIZE; r++) {
    for (let c = 0; c < WALL_GRID_SIZE; c++) {
      const { x, z } = wallToWorld(r, c);
      dummy.position.set(x, -0.04, z);
      dummy.updateMatrix();
      studInstanced.setMatrixAt(sIdx++, dummy.matrix);
    }
  }
  studInstanced.instanceMatrix.needsUpdate = true;
  group.add(studInstanced);

  // 4. Four Corner Palace Lantern Pillars (warm atmospheric glow!)
  const lanternLights: THREE.PointLight[] = [];
  const pillarGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.35, 8);
  const capGeo = new THREE.ConeGeometry(0.32, 0.34, 8);
  const bulbGeo = new THREE.OctahedronGeometry(0.16, 1);
  const bulbMat = new THREE.MeshBasicMaterial({ color: "#fef08a" });
  bucket.geometries.push(pillarGeo, capGeo, bulbGeo);
  bucket.materials.push(bulbMat);

  const cornerOffset = outerSpan / 2 + 0.05;
  const corners: [number, number][] = [
    [-cornerOffset, -cornerOffset],
    [cornerOffset, -cornerOffset],
    [-cornerOffset, cornerOffset],
    [cornerOffset, cornerOffset],
  ];
  for (const [cx, cz] of corners) {
    const lantern = new THREE.Group();
    lantern.position.set(cx, 0, cz);

    const pillar = new THREE.Mesh(pillarGeo, darkPlinthMat);
    pillar.position.y = 0.2;
    lantern.add(pillar);

    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.y = 1.02;
    lantern.add(bulb);

    const cap = new THREE.Mesh(capGeo, brassMat);
    cap.position.y = 1.28;
    lantern.add(cap);

    const pt = new THREE.PointLight("#fbbf24", 1.15, 11, 1.8);
    pt.position.set(0, 1.1, 0);
    lantern.add(pt);
    lanternLights.push(pt);

    group.add(lantern);
  }

  // 5. Floating Golden Desert Dust Motes
  const moteCount = 95;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 18;
    motePos[i * 3 + 1] = Math.random() * 5.2 + 0.4;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 18;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: "#fde68a",
    size: 0.095,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  bucket.geometries.push(dustGeo);
  bucket.materials.push(dustMat);
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  return {
    group,
    tileMeshes,
    lanternLights,
    dustPoints,
    cedarMat,
    brassMat,
  };
}

// ============================================================================
// Glowing Colored Goal Gate Arches (3-Second Visual Clarity!)
// ============================================================================
export interface GoalGateHandle {
  group: THREE.Group;
  edge: GoalEdge;
  ownerId: string;
  portalMat: THREE.MeshBasicMaterial;
  stripMat: THREE.MeshBasicMaterial;
  crownMesh: THREE.Mesh;
  baseColor: THREE.Color;
}

export function buildGoalGateArch(
  edge: GoalEdge,
  ownerId: string,
  colorHex: string,
  brassMat: THREE.MeshStandardMaterial
): GoalGateHandle {
  const group = new THREE.Group();
  const baseColor = new THREE.Color(colorHex);

  // Glowing floor threshold strip along the entire 9-tile finish edge!
  const stripGeo = new THREE.BoxGeometry(BOARD_SPAN - 0.16, 0.045, 0.14);
  const stripMat = new THREE.MeshBasicMaterial({
    color: baseColor,
    transparent: true,
    opacity: 0.78,
  });
  const strip = new THREE.Mesh(stripGeo, stripMat);
  strip.position.set(0, 0.03, -0.58);
  group.add(strip);

  // Twin Royal Horseshoe Gate Pillars centered at the finish edge
  const pillarGeo = new THREE.CylinderGeometry(0.19, 0.25, 1.55, 10);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: "#1e293b",
    roughness: 0.42,
    metalness: 0.35,
  });
  const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
  leftPillar.position.set(-1.35, 0.72, -0.96);
  leftPillar.castShadow = true;

  const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
  rightPillar.position.set(1.35, 0.72, -0.96);
  rightPillar.castShadow = true;
  group.add(leftPillar, rightPillar);

  // Glowing Moroccan Archway Curve connecting the two pillars
  const archGeo = new THREE.TorusGeometry(1.35, 0.14, 10, 26, Math.PI);
  const arch = new THREE.Mesh(archGeo, brassMat);
  arch.position.set(0, 1.38, -0.96);
  group.add(arch);

  // Radiant Portal Energy Veil inside the Arch
  const portalGeo = new THREE.CircleGeometry(1.24, 24, 0, Math.PI);
  const portalMat = new THREE.MeshBasicMaterial({
    color: baseColor,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const portal = new THREE.Mesh(portalGeo, portalMat);
  portal.position.set(0, 1.38, -0.96);
  group.add(portal);

  // Lower portal curtain
  const curtainGeo = new THREE.PlaneGeometry(2.48, 1.38);
  const curtain = new THREE.Mesh(curtainGeo, portalMat);
  curtain.position.set(0, 0.69, -0.96);
  group.add(curtain);

  // Floating glowing crown diamond finial atop the arch
  const crownGeo = new THREE.OctahedronGeometry(0.28, 0);
  const crownMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    emissive: baseColor,
    emissiveIntensity: 1.15,
    roughness: 0.18,
    metalness: 0.4,
  });
  const crownMesh = new THREE.Mesh(crownGeo, crownMat);
  crownMesh.position.set(0, 2.98, -0.96);
  group.add(crownMesh);

  // Position & rotate gate group to its assigned edge
  const edgeOffset = BOARD_SPAN / 2;
  if (edge === "TOP") {
    group.position.set(0, 0, -edgeOffset);
    group.rotation.y = 0;
  } else if (edge === "BOTTOM") {
    group.position.set(0, 0, edgeOffset);
    group.rotation.y = Math.PI;
  } else if (edge === "RIGHT") {
    group.position.set(edgeOffset, 0, 0);
    group.rotation.y = -Math.PI / 2;
  } else {
    group.position.set(-edgeOffset, 0, 0);
    group.rotation.y = Math.PI / 2;
  }

  return {
    group,
    edge,
    ownerId,
    portalMat,
    stripMat,
    crownMesh,
    baseColor,
  };
}

// ============================================================================
// Sculpted Royal Moroccan Chess-Pawn Figurine
// ============================================================================
export interface RoyalPawnHandle {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  crownGem: THREE.Mesh;
  activeRing: THREE.Mesh;
  colorHex: string;
}

export function buildRoyalPawnMesh(
  colorHex: string,
  accentHex: string,
  brassMat: THREE.MeshStandardMaterial
): RoyalPawnHandle {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const primaryColor = new THREE.Color(colorHex);
  const accentColor = new THREE.Color(accentHex);

  // Lathe silhouette for sculpted Moroccan chess pawn
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.38, 0.0),
    new THREE.Vector2(0.4, 0.09),
    new THREE.Vector2(0.32, 0.17),
    new THREE.Vector2(0.24, 0.25),
    new THREE.Vector2(0.17, 0.56),
    new THREE.Vector2(0.23, 0.65),
    new THREE.Vector2(0.14, 0.72),
    new THREE.Vector2(0.22, 0.88),
    new THREE.Vector2(0.15, 1.04),
    new THREE.Vector2(0.0, 1.06),
  ];

  const bodyGeo = new THREE.LatheGeometry(pts, 24);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.22,
    metalness: 0.26,
    emissive: primaryColor,
    emissiveIntensity: 0.18,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  bodyGroup.add(body);

  // Antique brass base collar & neck ring
  const baseCollarGeo = new THREE.TorusGeometry(0.36, 0.04, 10, 24);
  const baseCollar = new THREE.Mesh(baseCollarGeo, brassMat);
  baseCollar.rotation.x = Math.PI / 2;
  baseCollar.position.y = 0.09;
  bodyGroup.add(baseCollar);

  const neckCollarGeo = new THREE.TorusGeometry(0.21, 0.032, 10, 20);
  const neckCollar = new THREE.Mesh(neckCollarGeo, brassMat);
  neckCollar.rotation.x = Math.PI / 2;
  neckCollar.position.y = 0.66;
  bodyGroup.add(neckCollar);

  // Glowing faceted crystal crown orb
  const crownGeo = new THREE.OctahedronGeometry(0.19, 1);
  const crownMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: primaryColor,
    emissiveIntensity: 1.1,
    roughness: 0.12,
    metalness: 0.2,
  });
  const crownGem = new THREE.Mesh(crownGeo, crownMat);
  crownGem.position.y = 1.24;
  crownGem.castShadow = true;
  bodyGroup.add(crownGem);

  // Active-turn pulsing ground halo ring (hidden unless active)
  const ringGeo = new THREE.RingGeometry(0.42, 0.54, 28);
  const ringMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const activeRing = new THREE.Mesh(ringGeo, ringMat);
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.035;
  activeRing.visible = false;
  group.add(activeRing);

  return {
    group,
    bodyGroup,
    crownGem,
    activeRing,
    colorHex,
  };
}

// ============================================================================
// Beveled Cedarwood & Antique Brass 3D Wall Mesh + Preview Wall
// ============================================================================
export function buildWallMesh(
  orientation: WallOrientation,
  ownerColorHex: string,
  cedarMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();

  // Main cedarwood plank
  const plankGeo = new THREE.BoxGeometry(WALL_LENGTH, WALL_HEIGHT, WALL_THICKNESS);
  const plank = new THREE.Mesh(plankGeo, cedarMat);
  plank.position.y = WALL_HEIGHT / 2;
  plank.castShadow = true;
  plank.receiveShadow = true;
  group.add(plank);

  // Antique brass top crest rail
  const crestGeo = new THREE.BoxGeometry(
    WALL_LENGTH + 0.04,
    0.09,
    WALL_THICKNESS + 0.04
  );
  const crest = new THREE.Mesh(crestGeo, brassMat);
  crest.position.y = WALL_HEIGHT + 0.02;
  crest.castShadow = true;
  group.add(crest);

  // Subtle owner gemstone inlay line along the top crest
  const inlayGeo = new THREE.BoxGeometry(WALL_LENGTH - 0.36, 0.04, 0.07);
  const inlayMat = new THREE.MeshStandardMaterial({
    color: ownerColorHex,
    emissive: new THREE.Color(ownerColorHex),
    emissiveIntensity: 0.7,
    roughness: 0.25,
    metalness: 0.3,
  });
  const inlay = new THREE.Mesh(inlayGeo, inlayMat);
  inlay.position.y = WALL_HEIGHT + 0.068;
  group.add(inlay);

  // End-cap brass finials
  const capGeo = new THREE.CylinderGeometry(0.11, 0.12, WALL_HEIGHT + 0.08, 8);
  const capL = new THREE.Mesh(capGeo, brassMat);
  capL.position.set(-WALL_LENGTH / 2, WALL_HEIGHT / 2 + 0.02, 0);
  const capR = new THREE.Mesh(capGeo, brassMat);
  capR.position.set(WALL_LENGTH / 2, WALL_HEIGHT / 2 + 0.02, 0);
  group.add(capL, capR);

  if (orientation === "V") {
    group.rotation.y = Math.PI / 2;
  }

  return group;
}

export interface WallPreviewHandle {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  edgeMat: THREE.MeshBasicMaterial;
  setValid: (valid: boolean) => void;
}

export function buildWallPreviewMesh(): WallPreviewHandle {
  const group = new THREE.Group();

  const bodyGeo = new THREE.BoxGeometry(
    WALL_LENGTH,
    WALL_HEIGHT,
    WALL_THICKNESS + 0.03
  );
  const bodyMat = new THREE.MeshStandardMaterial({
    color: "#34d399",
    emissive: new THREE.Color("#10b981"),
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.62,
    roughness: 0.2,
    metalness: 0.2,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = WALL_HEIGHT / 2 + 0.03;
  group.add(body);

  const edgeGeo = new THREE.BoxGeometry(
    WALL_LENGTH + 0.08,
    0.09,
    WALL_THICKNESS + 0.08
  );
  const edgeMat = new THREE.MeshBasicMaterial({
    color: "#fef08a",
    transparent: true,
    opacity: 0.95,
  });
  const edge = new THREE.Mesh(edgeGeo, edgeMat);
  edge.position.y = WALL_HEIGHT + 0.07;
  group.add(edge);

  const setValid = (valid: boolean) => {
    if (valid) {
      bodyMat.color.set("#34d399");
      bodyMat.emissive.set("#10b981");
      edgeMat.color.set("#fef08a");
    } else {
      bodyMat.color.set("#f43f5e");
      bodyMat.emissive.set("#e11d48");
      edgeMat.color.set("#fecdd3");
    }
  };

  group.visible = false;
  return { group, bodyMat, edgeMat, setValid };
}

// ============================================================================
// Wall-Slam Shockwave & Dust Plume + Pawn Sparkle FX System
// ============================================================================
interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  maxScale: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  duration: number;
}

export interface QasrFxSystem {
  group: THREE.Group;
  spawnWallSlam: (x: number, z: number, colorHex: string) => void;
  spawnPawnLanding: (x: number, z: number, colorHex: string, isJump: boolean) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createQasrFxSystem(): QasrFxSystem {
  const group = new THREE.Group();
  const rings: ShockwaveRing[] = [];
  const particles: BurstParticle[] = [];

  const ringGeo = new THREE.RingGeometry(0.28, 0.44, 28);
  const puffGeo = new THREE.DodecahedronGeometry(0.1, 0);

  const spawnWallSlam = (x: number, z: number, colorHex: string) => {
    // 1. Expanding golden shockwave ring
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.06, z);
    group.add(mesh);
    rings.push({ mesh, mat, age: 0, duration: 0.58, maxScale: 4.8 });

    // 2. Cedar & sandstone dust plume particles
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 1.4 + Math.random() * 2.1;
      const pMat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? "#fde68a" : "#d6b485",
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const pMesh = new THREE.Mesh(puffGeo, pMat);
      pMesh.position.set(
        x + (Math.random() - 0.5) * 0.7,
        0.14,
        z + (Math.random() - 0.5) * 0.7
      );
      group.add(pMesh);
      particles.push({
        mesh: pMesh,
        mat: pMat,
        vx: Math.cos(angle) * speed,
        vy: 1.5 + Math.random() * 1.9,
        vz: Math.sin(angle) * speed,
        age: 0,
        duration: 0.45 + Math.random() * 0.3,
      });
    }
  };

  const spawnPawnLanding = (
    x: number,
    z: number,
    colorHex: string,
    isJump: boolean
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.05, z);
    group.add(mesh);
    rings.push({
      mesh,
      mat,
      age: 0,
      duration: isJump ? 0.52 : 0.36,
      maxScale: isJump ? 3.1 : 2.1,
    });

    const count = isJump ? 12 : 6;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = (isJump ? 1.8 : 1.0) + Math.random() * 0.9;
      const pMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? colorHex : "#fef08a",
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const pMesh = new THREE.Mesh(puffGeo, pMat);
      pMesh.scale.setScalar(0.65);
      pMesh.position.set(x, 0.16, z);
      group.add(pMesh);
      particles.push({
        mesh: pMesh,
        mat: pMat,
        vx: Math.cos(angle) * speed,
        vy: 1.4 + Math.random() * 1.4,
        vz: Math.sin(angle) * speed,
        age: 0,
        duration: 0.38 + Math.random() * 0.2,
      });
    }
  };

  const update = (dt: number) => {
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.age += dt;
      const t = Math.min(1, r.age / r.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(1 + ease * r.maxScale);
      r.mat.opacity = (1 - t) * 0.88;
      if (r.age >= r.duration) {
        group.remove(r.mesh);
        r.mat.dispose();
        rings.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      const t = Math.min(1, p.age / p.duration);
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 5.8 * dt;
      if (p.mesh.position.y < 0.05) p.mesh.position.y = 0.05;
      p.mesh.scale.setScalar((1 - t * 0.7) * 0.9);
      p.mat.opacity = (1 - t) * 0.85;
      if (p.age >= p.duration) {
        group.remove(p.mesh);
        p.mat.dispose();
        particles.splice(i, 1);
      }
    }
  };

  const dispose = () => {
    for (const r of rings) {
      group.remove(r.mesh);
      r.mat.dispose();
    }
    for (const p of particles) {
      group.remove(p.mesh);
      p.mat.dispose();
    }
    rings.length = 0;
    particles.length = 0;
    ringGeo.dispose();
    puffGeo.dispose();
  };

  return { group, spawnWallSlam, spawnPawnLanding, update, dispose };
}
