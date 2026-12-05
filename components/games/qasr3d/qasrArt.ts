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
export const WALL_THICKNESS = 0.18;
export const WALL_HEIGHT = 0.92;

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
// High-Res 512x512 Procedural Zellige-Inlaid Sandstone, Ivory Marble & Cedar
// ============================================================================
function drawEightPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfSize: number,
  strokeStyle: string,
  fillStyle?: string,
  lineWidth = 3
) {
  ctx.save();
  ctx.translate(cx, cy);
  for (let rot = 0; rot < 2; rot++) {
    ctx.save();
    if (rot === 1) ctx.rotate(Math.PI / 4);
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fillRect(-halfSize, -halfSize, halfSize * 2, halfSize * 2);
    }
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.strokeRect(-halfSize, -halfSize, halfSize * 2, halfSize * 2);
    ctx.restore();
  }
  ctx.restore();
}

function createZelligeTileTexture(
  variant: "obsidian" | "ivory"
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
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
    grad.addColorStop(0, "#24304a");
    grad.addColorStop(0.5, "#182238");
    grad.addColorStop(1, "#101828");
    ctx.fillStyle = grad;
  } else {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, "#f5e8ce");
    grad.addColorStop(0.5, "#e7d2ab");
    grad.addColorStop(1, "#cfa974");
    ctx.fillStyle = grad;
  }
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = "#828282";
  bctx.fillRect(0, 0, size, size);

  // Subtle natural marble / carved sandstone veining
  ctx.save();
  ctx.globalAlpha = variant === "obsidian" ? 0.1 : 0.14;
  for (let v = 0; v < 10; v++) {
    ctx.strokeStyle = variant === "obsidian" ? "#fbbf24" : "#8c5d2a";
    ctx.lineWidth = 1.5 + (v % 3);
    ctx.beginPath();
    const y0 = (v / 10) * size;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(
      size * 0.3,
      y0 + Math.sin(v * 2.1) * 44,
      size * 0.65,
      y0 - Math.cos(v * 1.7) * 42,
      size,
      y0 + Math.sin(v) * 28
    );
    ctx.stroke();
  }
  ctx.restore();

  // Fine mineral grain + stone pores
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 2.6 + 0.6;
    const alpha = Math.random() * 0.07;
    ctx.fillStyle =
      variant === "obsidian"
        ? `rgba(255, 224, 150, ${alpha})`
        : `rgba(104, 62, 22, ${alpha})`;
    ctx.fillRect(x, y, r, r);

    const gv = Math.floor(114 + Math.random() * 28);
    bctx.fillStyle = `rgb(${gv},${gv},${gv})`;
    bctx.fillRect(x, y, r, r);
  }

  // Outer carved bevel highlight & shadow border
  ctx.strokeStyle =
    variant === "obsidian"
      ? "rgba(251, 191, 36, 0.45)"
      : "rgba(180, 125, 48, 0.46)";
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, size - 36, size - 36);

  ctx.strokeStyle =
    variant === "obsidian"
      ? "rgba(56, 189, 248, 0.25)"
      : "rgba(14, 116, 144, 0.26)";
  ctx.lineWidth = 3.5;
  ctx.strokeRect(34, 34, size - 68, size - 68);

  // Corner Moroccan Zellige turquoise & gold corner diamond inlays
  const cornerPts = [
    [48, 48],
    [size - 48, 48],
    [48, size - 48],
    [size - 48, size - 48],
  ];
  for (const [cx, cy] of cornerPts) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle =
      variant === "obsidian"
        ? "rgba(34, 211, 238, 0.26)"
        : "rgba(13, 148, 136, 0.22)";
    ctx.fillRect(-10, -10, 20, 20);
    ctx.strokeStyle =
      variant === "obsidian"
        ? "rgba(251, 191, 36, 0.55)"
        : "rgba(180, 115, 36, 0.5)";
    ctx.lineWidth = 2;
    ctx.strokeRect(-10, -10, 20, 20);
    ctx.restore();
  }

  // Center Khatam 8-point Moroccan star medallion
  drawEightPointStar(
    ctx,
    size / 2,
    size / 2,
    56,
    variant === "obsidian"
      ? "rgba(251, 191, 36, 0.24)"
      : "rgba(154, 102, 38, 0.24)",
    variant === "obsidian"
      ? "rgba(14, 116, 144, 0.1)"
      : "rgba(245, 158, 11, 0.08)",
    3
  );
  drawEightPointStar(
    ctx,
    size / 2,
    size / 2,
    24,
    variant === "obsidian"
      ? "rgba(253, 224, 71, 0.3)"
      : "rgba(180, 115, 36, 0.28)",
    undefined,
    2.5
  );

  // Crisp carved bump relief matching the inlays & outer bevel
  bctx.strokeStyle = "#3c3c3c";
  bctx.lineWidth = 14;
  bctx.strokeRect(8, 8, size - 16, size - 16);
  bctx.strokeStyle = "#cccccc";
  bctx.lineWidth = 6;
  bctx.strokeRect(22, 22, size - 44, size - 44);
  bctx.strokeStyle = "#5a5a5a";
  bctx.lineWidth = 3;
  bctx.strokeRect(36, 36, size - 72, size - 72);
  drawEightPointStar(bctx, size / 2, size / 2, 56, "#555555", undefined, 4);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(b);
  bump.anisotropy = 4;

  return { map, bump };
}

function createCedarFiligreeTexture(): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;

  const b = document.createElement("canvas");
  b.width = w;
  b.height = h;
  const bctx = b.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#b96f37");
  grad.addColorStop(0.4, "#8e491d");
  grad.addColorStop(0.8, "#6a3312");
  grad.addColorStop(1, "#4a2009");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, w, h);

  // Warm Atlas cedarwood organic grain
  for (let y = 0; y < h; y += 3) {
    const shade = Math.sin(y * 0.19) * 20;
    ctx.strokeStyle =
      shade > 0 ? "rgba(255, 212, 160, 0.16)" : "rgba(38, 14, 3, 0.24)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      w * 0.33,
      y + Math.sin(y * 0.3) * 4,
      w * 0.66,
      y - Math.cos(y * 0.25) * 4,
      w,
      y
    );
    ctx.stroke();

    const bv = Math.floor(128 + shade);
    bctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(w, y);
    bctx.stroke();
  }

  // Embossed Moroccan gold filigree horizontal rails & geometric lattice
  ctx.strokeStyle = "rgba(253, 224, 71, 0.72)";
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 16, w - 24, h - 32);

  bctx.strokeStyle = "#dcdcdc";
  bctx.lineWidth = 6;
  bctx.strokeRect(12, 16, w - 24, h - 32);

  for (let x = 64; x < w; x += 128) {
    drawEightPointStar(
      ctx,
      x,
      h / 2,
      36,
      "rgba(254, 240, 138, 0.78)",
      "rgba(217, 119, 6, 0.22)",
      3.5
    );
    drawEightPointStar(bctx, x, h / 2, 36, "#e5e5e5", undefined, 4);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(b);
  bump.anisotropy = 4;

  return { map, bump };
}

/**
 * Desert-twilight PMREM reflection environment map for metallic brass, water sheen & crown highlights.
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
      topColor: { value: new THREE.Color("#091128") },
      midColor: { value: new THREE.Color("#3b1f4c") },
      horizonColor: { value: new THREE.Color("#ea8c2c") },
      groundColor: { value: new THREE.Color("#131826") },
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
        vec3 col = mix(horizonColor, midColor, smoothstep(-0.05, 0.34, h));
        col = mix(col, topColor, smoothstep(0.28, 0.85, h));
        if (h < 0.0) {
          col = mix(horizonColor * 0.42, groundColor, smoothstep(0.0, -0.4, h));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  envScene.add(sky);

  // Warm palace lantern orbs baked into reflections
  const orbGeo = new THREE.SphereGeometry(1.5, 10, 10);
  const orbMat = new THREE.MeshBasicMaterial({ color: "#fef08a" });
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

/**
 * Rich Moroccan desert-twilight sky dome so camera orbits always frame a lush palace night!
 */
export function buildQasrSkyDome(bucket: DisposableBucket): THREE.Mesh {
  const skyGeo = new THREE.SphereGeometry(68, 28, 18);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color("#070d1f") },
      midColor: { value: new THREE.Color("#1f163b") },
      horizonColor: { value: new THREE.Color("#6b3426") },
      bottomColor: { value: new THREE.Color("#08101c") },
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
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = mix(horizonColor, midColor, smoothstep(-0.04, 0.25, h));
        col = mix(col, topColor, smoothstep(0.22, 0.78, h));
        if (h < -0.02) {
          col = mix(horizonColor * 0.55, bottomColor, smoothstep(-0.02, -0.35, h));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  bucket.geometries.push(skyGeo);
  bucket.materials.push(skyMat);
  return new THREE.Mesh(skyGeo, skyMat);
}

/**
 * Creates a beveled 3D tile geometry so every single board square catches warm specular highlights!
 */
function createBeveledTileGeometry(): THREE.BufferGeometry {
  const inner = TILE_SIZE - 0.08;
  const half = inner / 2;
  const r = 0.05;
  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.036,
    bevelSegments: 2,
  });
  // Rotate so the extruded tile lies flat on XZ with top surface right at y = 0
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -0.162, 0);

  // Normalize UVs onto [0, 1] across the top face so the 512x512 Zellige texture maps perfectly!
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const invSpan = 1 / TILE_SIZE;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, x * invSpan + 0.5, z * invSpan + 0.5);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// Elevated Moroccan Royal Palace Courtyard + Oasis Moat + Corner Arches
// ============================================================================
export interface QasrBoardArtHandle {
  group: THREE.Group;
  tileMeshes: THREE.Mesh[][];
  lanternLights: THREE.PointLight[];
  lanternBulbs: THREE.Mesh[];
  waterMat: THREE.ShaderMaterial;
  dustPoints: THREE.Points;
  cedarMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
}

export function buildQasrPalaceBoard(
  bucket: DisposableBucket
): QasrBoardArtHandle {
  const group = new THREE.Group();

  const obsidianTex = createZelligeTileTexture("obsidian");
  const ivoryTex = createZelligeTileTexture("ivory");
  const cedarTex = createCedarFiligreeTexture();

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
    bumpScale: 0.035,
    roughness: 0.3,
    metalness: 0.22,
  });

  const ivoryMat = new THREE.MeshStandardMaterial({
    map: ivoryTex.map,
    bumpMap: ivoryTex.bump,
    bumpScale: 0.032,
    roughness: 0.38,
    metalness: 0.1,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: "#eab343",
    roughness: 0.2,
    metalness: 0.9,
    emissive: new THREE.Color("#522e04"),
    emissiveIntensity: 0.24,
  });

  const cedarMat = new THREE.MeshStandardMaterial({
    map: cedarTex.map,
    bumpMap: cedarTex.bump,
    bumpScale: 0.038,
    roughness: 0.38,
    metalness: 0.16,
  });

  const sandstonePlinthMat = new THREE.MeshStandardMaterial({
    color: "#221c2c",
    roughness: 0.56,
    metalness: 0.2,
  });

  const warmSandstoneMat = new THREE.MeshStandardMaterial({
    color: "#b78e5f",
    roughness: 0.62,
    metalness: 0.08,
  });

  const grooveFloorMat = new THREE.MeshStandardMaterial({
    color: "#1b140f",
    roughness: 0.68,
    metalness: 0.34,
    emissive: new THREE.Color("#452708"),
    emissiveIntensity: 0.22,
  });

  bucket.materials.push(
    obsidianMat,
    ivoryMat,
    brassMat,
    cedarMat,
    sandstonePlinthMat,
    warmSandstoneMat,
    grooveFloorMat
  );

  // 1. Elevated Royal Palace Courtyard Plinth + Stepped Sandstone Terrace
  const outerSpan = BOARD_SPAN + 1.65;
  const plinthGeo = new THREE.BoxGeometry(outerSpan, 0.72, outerSpan);
  const terraceGeo = new THREE.BoxGeometry(outerSpan + 0.95, 0.45, outerSpan + 0.95);
  bucket.geometries.push(plinthGeo, terraceGeo);

  const plinth = new THREE.Mesh(plinthGeo, sandstonePlinthMat);
  plinth.position.y = -0.48;
  plinth.receiveShadow = true;
  group.add(plinth);

  const terrace = new THREE.Mesh(terraceGeo, warmSandstoneMat);
  terrace.position.y = -0.92;
  terrace.receiveShadow = true;
  group.add(terrace);

  // Groove floor bed (shows recessed brass-warm mortar channels cleanly!)
  const grooveBedGeo = new THREE.BoxGeometry(
    BOARD_SPAN + 0.2,
    0.16,
    BOARD_SPAN + 0.2
  );
  bucket.geometries.push(grooveBedGeo);
  const grooveBed = new THREE.Mesh(grooveBedGeo, grooveFloorMat);
  grooveBed.position.y = -0.15;
  grooveBed.receiveShadow = true;
  group.add(grooveBed);

  // Antique brass outer frame rails
  const frameLen = outerSpan + 0.1;
  const barLongGeo = new THREE.BoxGeometry(frameLen, 0.16, 0.22);
  const barSideGeo = new THREE.BoxGeometry(0.22, 0.16, frameLen);
  bucket.geometries.push(barLongGeo, barSideGeo);
  const halfOuter = outerSpan / 2 - 0.08;

  const northBar = new THREE.Mesh(barLongGeo, brassMat);
  northBar.position.set(0, -0.05, -halfOuter);
  const southBar = new THREE.Mesh(barLongGeo, brassMat);
  southBar.position.set(0, -0.05, halfOuter);
  const westBar = new THREE.Mesh(barSideGeo, brassMat);
  westBar.position.set(-halfOuter, -0.05, 0);
  const eastBar = new THREE.Mesh(barSideGeo, brassMat);
  eastBar.position.set(halfOuter, -0.05, 0);
  group.add(northBar, southBar, westBar, eastBar);

  // 2. Shimmering Turquoise Oasis Water Moat + Outer Palace Courtyard Wall
  const moatSpan = outerSpan + 7.2;
  const waterGeo = new THREE.PlaneGeometry(moatSpan, moatSpan, 1, 1);
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color("#064e63") },
      uShallowColor: { value: new THREE.Color("#14b8a6") },
      uHighlight: { value: new THREE.Color("#99f6e4") },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uHighlight;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 12.0;
        float w1 = sin(p.x * 1.4 + uTime * 1.15) * cos(p.y * 1.3 - uTime * 0.9);
        float w2 = sin((p.x + p.y) * 1.1 - uTime * 1.45) * 0.5;
        float caustic = smoothstep(0.35, 1.0, (w1 + w2) * 0.5 + 0.5);

        // Distance from center for soft turquoise glow around the palace island
        float dist = length(vUv - vec2(0.5)) * 2.0;
        vec3 col = mix(uShallowColor, uDeepColor, clamp((dist - 0.52) * 1.6, 0.0, 1.0));
        col = mix(col, uHighlight, caustic * 0.28);

        // Soft fade at outer moat rim
        float edgeFade = 1.0 - smoothstep(0.84, 1.0, dist);
        gl_FragColor = vec4(col, 0.88 * edgeFade);
      }
    `,
  });
  bucket.geometries.push(waterGeo);
  bucket.materials.push(waterMat);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -1.04;
  group.add(waterMesh);

  // Subtle dark courtyard basin floor underneath the translucent oasis moat
  const basinGeo = new THREE.PlaneGeometry(moatSpan + 4, moatSpan + 4);
  const basinMat = new THREE.MeshStandardMaterial({
    color: "#051923",
    roughness: 0.9,
    metalness: 0.1,
  });
  bucket.geometries.push(basinGeo);
  bucket.materials.push(basinMat);
  const basin = new THREE.Mesh(basinGeo, basinMat);
  basin.rotation.x = -Math.PI / 2;
  basin.position.y = -1.24;
  group.add(basin);

  // Outer carved palace courtyard parapet wall framing the water moat
  const wallOuterDist = outerSpan / 2 + 2.65;
  const parapetLen = wallOuterDist * 2 + 0.6;
  const parapetLongGeo = new THREE.BoxGeometry(parapetLen, 0.55, 0.45);
  const parapetSideGeo = new THREE.BoxGeometry(0.45, 0.55, parapetLen);
  bucket.geometries.push(parapetLongGeo, parapetSideGeo);

  const pN = new THREE.Mesh(parapetLongGeo, warmSandstoneMat);
  pN.position.set(0, -0.92, -wallOuterDist);
  const pS = new THREE.Mesh(parapetLongGeo, warmSandstoneMat);
  pS.position.set(0, -0.92, wallOuterDist);
  const pW = new THREE.Mesh(parapetSideGeo, warmSandstoneMat);
  pW.position.set(-wallOuterDist, -0.92, 0);
  const pE = new THREE.Mesh(parapetSideGeo, warmSandstoneMat);
  pE.position.set(wallOuterDist, -0.92, 0);
  group.add(pN, pS, pW, pE);

  // 3. Carved 9x9 Beveled Zellige Tile Grid
  const beveledTileGeo = createBeveledTileGeometry();
  bucket.geometries.push(beveledTileGeo);

  const tileMeshes: THREE.Mesh[][] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    const rowArr: THREE.Mesh[] = [];
    for (let c = 0; c < BOARD_SIZE; c++) {
      const isLight = (r + c) % 2 === 0;
      const mesh = new THREE.Mesh(
        beveledTileGeo,
        isLight ? ivoryMat : obsidianMat
      );
      const { x, z } = cellToWorld(r, c);
      mesh.position.set(x, 0, z);
      mesh.receiveShadow = true;
      group.add(mesh);
      rowArr.push(mesh);
    }
    tileMeshes.push(rowArr);
  }

  // 4. Antique Brass Intersection Studs at all 8x8 mortar crossroads
  const studGeo = new THREE.CylinderGeometry(0.06, 0.075, 0.055, 8);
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

  // 5. Four Sculpted Corner Moroccan Horseshoe Arch Pavilions + Glowing Amber Fanous Lanterns!
  const lanternLights: THREE.PointLight[] = [];
  const lanternBulbs: THREE.Mesh[] = [];

  const colGeo = new THREE.CylinderGeometry(0.14, 0.18, 1.75, 10);
  const plinthCornerGeo = new THREE.BoxGeometry(1.18, 0.42, 1.18);
  const archMiniGeo = new THREE.TorusGeometry(0.42, 0.085, 8, 18, Math.PI);
  const domeGeo = new THREE.SphereGeometry(0.46, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const spireGeo = new THREE.ConeGeometry(0.09, 0.36, 8);
  const fanousBodyGeo = new THREE.OctahedronGeometry(0.22, 0);
  const fanousMat = new THREE.MeshBasicMaterial({ color: "#fef08a" });

  bucket.geometries.push(
    colGeo,
    plinthCornerGeo,
    archMiniGeo,
    domeGeo,
    spireGeo,
    fanousBodyGeo
  );
  bucket.materials.push(fanousMat);

  const cornerOffset = outerSpan / 2 + 0.16;
  const corners: [number, number][] = [
    [-cornerOffset, -cornerOffset],
    [cornerOffset, -cornerOffset],
    [-cornerOffset, cornerOffset],
    [cornerOffset, cornerOffset],
  ];

  for (const [cx, cz] of corners) {
    const pavilion = new THREE.Group();
    pavilion.position.set(cx, -0.1, cz);

    const base = new THREE.Mesh(plinthCornerGeo, sandstonePlinthMat);
    base.position.y = -0.15;
    pavilion.add(base);

    // 4 miniature corner columns
    const cOffsets: [number, number][] = [
      [-0.4, -0.4],
      [0.4, -0.4],
      [-0.4, 0.4],
      [0.4, 0.4],
    ];
    for (const [ox, oz] of cOffsets) {
      const col = new THREE.Mesh(colGeo, warmSandstoneMat);
      col.position.set(ox, 0.78, oz);
      col.castShadow = true;
      pavilion.add(col);
    }

    // Crossed Moroccan horseshoe arches crowning the pavilion
    const arch1 = new THREE.Mesh(archMiniGeo, brassMat);
    arch1.position.set(0, 1.56, 0.4);
    const arch2 = new THREE.Mesh(archMiniGeo, brassMat);
    arch2.position.set(0, 1.56, -0.4);
    const arch3 = new THREE.Mesh(archMiniGeo, brassMat);
    arch3.rotation.y = Math.PI / 2;
    arch3.position.set(0.4, 1.56, 0);
    const arch4 = new THREE.Mesh(archMiniGeo, brassMat);
    arch4.rotation.y = Math.PI / 2;
    arch4.position.set(-0.4, 1.56, 0);
    pavilion.add(arch1, arch2, arch3, arch4);

    // Gilded dome & brass finial spire
    const dome = new THREE.Mesh(domeGeo, brassMat);
    dome.position.y = 1.9;
    const spire = new THREE.Mesh(spireGeo, brassMat);
    spire.position.y = 2.48;
    pavilion.add(dome, spire);

    // Suspended glowing amber Moroccan Fanous lantern inside!
    const bulb = new THREE.Mesh(fanousBodyGeo, fanousMat);
    bulb.position.y = 1.18;
    pavilion.add(bulb);
    lanternBulbs.push(bulb);

    const pt = new THREE.PointLight("#fbbf24", 1.55, 13.5, 1.65);
    pt.position.set(0, 1.2, 0);
    pavilion.add(pt);
    lanternLights.push(pt);

    group.add(pavilion);
  }

  // 6. Floating Golden Desert Dust Motes
  const moteCount = 120;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 21;
    motePos[i * 3 + 1] = Math.random() * 5.8 + 0.35;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 21;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: "#fde68a",
    size: 0.105,
    transparent: true,
    opacity: 0.46,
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
    lanternBulbs,
    waterMat,
    dustPoints,
    cedarMat,
    brassMat,
  };
}

// ============================================================================
// Glowing Goal Gate Portals with Animated Vertical Light Pillars
// ============================================================================
export interface GoalGateHandle {
  group: THREE.Group;
  edge: GoalEdge;
  ownerId: string;
  portalMat: THREE.MeshBasicMaterial;
  stripMat: THREE.MeshBasicMaterial;
  beamMat: THREE.MeshBasicMaterial;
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

  // Full-width glowing floor finish strip along the 9-tile goal edge!
  const stripGeo = new THREE.BoxGeometry(BOARD_SPAN - 0.1, 0.06, 0.16);
  const stripMat = new THREE.MeshBasicMaterial({
    color: baseColor,
    transparent: true,
    opacity: 0.84,
  });
  const strip = new THREE.Mesh(stripGeo, stripMat);
  strip.position.set(0, 0.035, -0.56);
  group.add(strip);

  // Twin Royal Horseshoe Gate Pillars centered at the finish edge
  const pillarGeo = new THREE.CylinderGeometry(0.2, 0.27, 1.72, 12);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: "#1e293b",
    roughness: 0.38,
    metalness: 0.35,
  });
  const capGeo = new THREE.CylinderGeometry(0.28, 0.22, 0.18, 12);

  const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
  leftPillar.position.set(-1.42, 0.82, -0.98);
  leftPillar.castShadow = true;
  const leftCap = new THREE.Mesh(capGeo, brassMat);
  leftCap.position.set(-1.42, 1.68, -0.98);

  const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
  rightPillar.position.set(1.42, 0.82, -0.98);
  rightPillar.castShadow = true;
  const rightCap = new THREE.Mesh(capGeo, brassMat);
  rightCap.position.set(1.42, 1.68, -0.98);
  group.add(leftPillar, rightPillar, leftCap, rightCap);

  // Glowing Moroccan Horseshoe Archway Curve
  const archGeo = new THREE.TorusGeometry(1.42, 0.15, 12, 28, Math.PI);
  const arch = new THREE.Mesh(archGeo, brassMat);
  arch.position.set(0, 1.54, -0.98);
  group.add(arch);

  // Radiant Portal Energy Veil inside the Arch
  const portalGeo = new THREE.CircleGeometry(1.3, 26, 0, Math.PI);
  const portalMat = new THREE.MeshBasicMaterial({
    color: baseColor,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const portal = new THREE.Mesh(portalGeo, portalMat);
  portal.position.set(0, 1.54, -0.98);
  group.add(portal);

  const curtainGeo = new THREE.PlaneGeometry(2.6, 1.54);
  const curtain = new THREE.Mesh(curtainGeo, portalMat);
  curtain.position.set(0, 0.77, -0.98);
  group.add(curtain);

  // Animated Vertical Light Pillars flanking the finish edge so players spot their target instantly!
  const beamGeo = new THREE.CylinderGeometry(0.06, 0.18, 2.75, 10, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: baseColor,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beamOffsets = [-BOARD_SPAN * 0.42, -1.42, 1.42, BOARD_SPAN * 0.42];
  for (const bx of beamOffsets) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(bx, 1.42, Math.abs(bx) > 2 ? -0.62 : -0.98);
    group.add(beam);
  }

  // Floating glowing crown diamond finial atop the arch
  const crownGeo = new THREE.OctahedronGeometry(0.3, 0);
  const crownMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    emissive: baseColor,
    emissiveIntensity: 1.25,
    roughness: 0.16,
    metalness: 0.45,
  });
  const crownMesh = new THREE.Mesh(crownGeo, crownMat);
  crownMesh.position.set(0, 3.22, -0.98);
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
    beamMat,
    crownMesh,
    baseColor,
  };
}

// ============================================================================
// Multi-Tiered Carved Moroccan Sultan / Vizier Royal Pawn Figurine
// ============================================================================
export interface RoyalPawnHandle {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  crownGem: THREE.Mesh;
  activeRing: THREE.Mesh;
  outerAuraRing: THREE.Mesh;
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

  // Ornate multi-tiered Moroccan Sultan/Vizier lathe silhouette
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.4, 0.0),
    new THREE.Vector2(0.42, 0.08),
    new THREE.Vector2(0.36, 0.14),
    new THREE.Vector2(0.34, 0.21),
    new THREE.Vector2(0.24, 0.3),
    new THREE.Vector2(0.18, 0.54),
    new THREE.Vector2(0.25, 0.64),
    new THREE.Vector2(0.21, 0.72),
    new THREE.Vector2(0.15, 0.78),
    new THREE.Vector2(0.25, 0.92),
    new THREE.Vector2(0.22, 1.06),
    new THREE.Vector2(0.16, 1.12),
    new THREE.Vector2(0.0, 1.14),
  ];

  const bodyGeo = new THREE.LatheGeometry(pts, 28);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.18,
    metalness: 0.3,
    emissive: primaryColor,
    emissiveIntensity: 0.22,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  bodyGroup.add(body);

  // Heavy gilded brass base ring, waist band & Sultan collar bezel
  const baseCollarGeo = new THREE.TorusGeometry(0.39, 0.044, 10, 28);
  const baseCollar = new THREE.Mesh(baseCollarGeo, brassMat);
  baseCollar.rotation.x = Math.PI / 2;
  baseCollar.position.y = 0.08;
  bodyGroup.add(baseCollar);

  const waistBandGeo = new THREE.TorusGeometry(0.23, 0.032, 10, 24);
  const waistBand = new THREE.Mesh(waistBandGeo, brassMat);
  waistBand.rotation.x = Math.PI / 2;
  waistBand.position.y = 0.64;
  bodyGroup.add(waistBand);

  const crownSeatGeo = new THREE.TorusGeometry(0.19, 0.03, 10, 22);
  const crownSeat = new THREE.Mesh(crownSeatGeo, brassMat);
  crownSeat.rotation.x = Math.PI / 2;
  crownSeat.position.y = 1.12;
  bodyGroup.add(crownSeat);

  // 4-prong miniature gold crown bezel holding the crystalline gem
  const prongGeo = new THREE.ConeGeometry(0.036, 0.16, 6);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const prong = new THREE.Mesh(prongGeo, brassMat);
    prong.position.set(Math.cos(a) * 0.16, 1.19, Math.sin(a) * 0.16);
    bodyGroup.add(prong);
  }

  // Glowing faceted crystal crown gem
  const crownGeo = new THREE.OctahedronGeometry(0.21, 0);
  const crownMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: primaryColor,
    emissiveIntensity: 1.35,
    roughness: 0.1,
    metalness: 0.22,
  });
  const crownGem = new THREE.Mesh(crownGeo, crownMat);
  crownGem.position.y = 1.34;
  crownGem.castShadow = true;
  bodyGroup.add(crownGem);

  // Dual floating ground aura rings for the active player
  const ringGeo = new THREE.RingGeometry(0.43, 0.53, 30);
  const ringMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });
  const activeRing = new THREE.Mesh(ringGeo, ringMat);
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.04;
  activeRing.visible = false;
  group.add(activeRing);

  const outerGeo = new THREE.RingGeometry(0.56, 0.63, 8);
  const outerMat = new THREE.MeshBasicMaterial({
    color: primaryColor,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerAuraRing = new THREE.Mesh(outerGeo, outerMat);
  outerAuraRing.rotation.x = -Math.PI / 2;
  outerAuraRing.position.y = 0.035;
  outerAuraRing.visible = false;
  group.add(outerAuraRing);

  return {
    group,
    bodyGroup,
    crownGem,
    activeRing,
    outerAuraRing,
    colorHex,
  };
}

// ============================================================================
// Carved Cedarwood + Embossed Gold Filigree 3D Wall Mesh + Holographic Preview
// ============================================================================
export function buildWallMesh(
  orientation: WallOrientation,
  ownerColorHex: string,
  cedarMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();

  // Main carved cedarwood plank
  const plankGeo = new THREE.BoxGeometry(WALL_LENGTH, WALL_HEIGHT, WALL_THICKNESS);
  const plank = new THREE.Mesh(plankGeo, cedarMat);
  plank.position.y = WALL_HEIGHT / 2;
  plank.castShadow = true;
  plank.receiveShadow = true;
  group.add(plank);

  // Raised antique brass base molding & crown rail
  const baseRailGeo = new THREE.BoxGeometry(
    WALL_LENGTH + 0.06,
    0.09,
    WALL_THICKNESS + 0.05
  );
  const baseRail = new THREE.Mesh(baseRailGeo, brassMat);
  baseRail.position.y = 0.045;
  group.add(baseRail);

  const crestGeo = new THREE.BoxGeometry(
    WALL_LENGTH + 0.05,
    0.1,
    WALL_THICKNESS + 0.05
  );
  const crest = new THREE.Mesh(crestGeo, brassMat);
  crest.position.y = WALL_HEIGHT + 0.03;
  crest.castShadow = true;
  group.add(crest);

  // Glowing player-gemstone filigree crest line along the top
  const inlayGeo = new THREE.BoxGeometry(WALL_LENGTH - 0.34, 0.045, 0.075);
  const inlayMat = new THREE.MeshStandardMaterial({
    color: ownerColorHex,
    emissive: new THREE.Color(ownerColorHex),
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.35,
  });
  const inlay = new THREE.Mesh(inlayGeo, inlayMat);
  inlay.position.y = WALL_HEIGHT + 0.088;
  group.add(inlay);

  // Fluted brass end-pillars with miniature Moroccan onion-dome finials
  const capGeo = new THREE.CylinderGeometry(0.115, 0.13, WALL_HEIGHT + 0.09, 10);
  const finialGeo = new THREE.SphereGeometry(0.11, 10, 8);

  const capL = new THREE.Mesh(capGeo, brassMat);
  capL.position.set(-WALL_LENGTH / 2, WALL_HEIGHT / 2 + 0.03, 0);
  const finL = new THREE.Mesh(finialGeo, brassMat);
  finL.position.set(-WALL_LENGTH / 2, WALL_HEIGHT + 0.11, 0);

  const capR = new THREE.Mesh(capGeo, brassMat);
  capR.position.set(WALL_LENGTH / 2, WALL_HEIGHT / 2 + 0.03, 0);
  const finR = new THREE.Mesh(finialGeo, brassMat);
  finR.position.set(WALL_LENGTH / 2, WALL_HEIGHT + 0.11, 0);

  group.add(capL, finL, capR, finR);

  if (orientation === "V") {
    group.rotation.y = Math.PI / 2;
  }

  return group;
}

export interface WallPreviewHandle {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  edgeMat: THREE.MeshBasicMaterial;
  wireMat: THREE.LineBasicMaterial;
  setValid: (valid: boolean) => void;
}

export function buildWallPreviewMesh(): WallPreviewHandle {
  const group = new THREE.Group();

  const bodyGeo = new THREE.BoxGeometry(
    WALL_LENGTH,
    WALL_HEIGHT,
    WALL_THICKNESS + 0.05
  );
  const bodyMat = new THREE.MeshStandardMaterial({
    color: "#34d399",
    emissive: new THREE.Color("#10b981"),
    emissiveIntensity: 1.05,
    transparent: true,
    opacity: 0.56,
    roughness: 0.18,
    metalness: 0.2,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = WALL_HEIGHT / 2 + 0.04;
  group.add(body);

  // Holographic crisp edge wireframe outline for instant mobile readability
  const edgesGeo = new THREE.EdgesGeometry(bodyGeo);
  const wireMat = new THREE.LineBasicMaterial({
    color: "#fef08a",
    transparent: true,
    opacity: 0.95,
  });
  const wire = new THREE.LineSegments(edgesGeo, wireMat);
  wire.position.y = WALL_HEIGHT / 2 + 0.04;
  group.add(wire);

  // Glowing top beacon bar
  const edgeGeo = new THREE.BoxGeometry(
    WALL_LENGTH + 0.1,
    0.1,
    WALL_THICKNESS + 0.1
  );
  const edgeMat = new THREE.MeshBasicMaterial({
    color: "#fef08a",
    transparent: true,
    opacity: 0.95,
  });
  const edge = new THREE.Mesh(edgeGeo, edgeMat);
  edge.position.y = WALL_HEIGHT + 0.08;
  group.add(edge);

  const setValid = (valid: boolean) => {
    if (valid) {
      bodyMat.color.set("#34d399");
      bodyMat.emissive.set("#10b981");
      edgeMat.color.set("#fef08a");
      wireMat.color.set("#a7f3d0");
    } else {
      bodyMat.color.set("#f43f5e");
      bodyMat.emissive.set("#e11d48");
      edgeMat.color.set("#fecdd3");
      wireMat.color.set("#fda4af");
    }
  };

  group.visible = false;
  return { group, bodyMat, edgeMat, wireMat, setValid };
}

// ============================================================================
// Wall-Slam Shockwave & Golden Dust Plume + Pawn Sparkle FX System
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
  spawnPawnLanding: (
    x: number,
    z: number,
    colorHex: string,
    isJump: boolean
  ) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createQasrFxSystem(): QasrFxSystem {
  const group = new THREE.Group();
  const rings: ShockwaveRing[] = [];
  const particles: BurstParticle[] = [];

  const ringGeo = new THREE.RingGeometry(0.28, 0.45, 30);
  const puffGeo = new THREE.DodecahedronGeometry(0.105, 0);

  const spawnWallSlam = (x: number, z: number, colorHex: string) => {
    // Dual expanding shockwave rings (outer gold + inner player color)
    [
      { col: "#fde047", dur: 0.62, max: 5.2 },
      { col: colorHex, dur: 0.48, max: 3.8 },
    ].forEach((cfg) => {
      const mat = new THREE.MeshBasicMaterial({
        color: cfg.col,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.065, z);
      group.add(mesh);
      rings.push({ mesh, mat, age: 0, duration: cfg.dur, maxScale: cfg.max });
    });

    // Golden & cedarwood dust plume particles
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2 + Math.random() * 0.25;
      const speed = 1.5 + Math.random() * 2.3;
      const pMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? "#fef08a" : "#d6b485",
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const pMesh = new THREE.Mesh(puffGeo, pMat);
      pMesh.position.set(
        x + (Math.random() - 0.5) * 0.75,
        0.15,
        z + (Math.random() - 0.5) * 0.75
      );
      group.add(pMesh);
      particles.push({
        mesh: pMesh,
        mat: pMat,
        vx: Math.cos(angle) * speed,
        vy: 1.7 + Math.random() * 2.0,
        vz: Math.sin(angle) * speed,
        age: 0,
        duration: 0.48 + Math.random() * 0.32,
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
      opacity: 0.88,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.055, z);
    group.add(mesh);
    rings.push({
      mesh,
      mat,
      age: 0,
      duration: isJump ? 0.54 : 0.38,
      maxScale: isJump ? 3.3 : 2.2,
    });

    const count = isJump ? 14 : 7;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = (isJump ? 1.9 : 1.1) + Math.random() * 0.9;
      const pMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? colorHex : "#fef08a",
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const pMesh = new THREE.Mesh(puffGeo, pMat);
      pMesh.scale.setScalar(0.68);
      pMesh.position.set(x, 0.16, z);
      group.add(pMesh);
      particles.push({
        mesh: pMesh,
        mat: pMat,
        vx: Math.cos(angle) * speed,
        vy: 1.5 + Math.random() * 1.5,
        vz: Math.sin(angle) * speed,
        age: 0,
        duration: 0.4 + Math.random() * 0.2,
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
      r.mat.opacity = (1 - t) * 0.9;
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
      p.mesh.scale.setScalar((1 - t * 0.7) * 0.95);
      p.mat.opacity = (1 - t) * 0.88;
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
