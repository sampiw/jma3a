import * as THREE from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  HEX_SIZE,
  PIP_WEIGHTS,
} from "@/games/qafila3d/boardGen";
import {
  QafilaEdge,
  QafilaHex,
  QafilaPort,
  QafilaResource,
  QafilaTerrain,
  QafilaVertex,
  RESOURCE_META,
  TERRAIN_META,
} from "@/games/qafila3d/types";

/* -------------------------------------------------------------------------- */
/*                            DISPOSAL & UTILITIES                            */
/* -------------------------------------------------------------------------- */

export interface DisposableBucket {
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
  textures: Set<THREE.Texture>;
  disposeAll: () => void;
}

export function createDisposableBucket(): DisposableBucket {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  return {
    geometries,
    materials,
    textures,
    disposeAll() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      geometries.clear();
      materials.clear();
      textures.clear();
    },
  };
}

export function disposeObjectTree(root: THREE.Object3D, excludeShared?: DisposableBucket): void {
  root.traverse((obj) => {
    if (obj.userData?.__sharedGltfAsset) return;
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && (!excludeShared || !excludeShared.geometries.has(mesh.geometry))) {
      mesh.geometry.dispose();
    }
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (!excludeShared || !excludeShared.materials.has(m)) {
          disposeMaterialTextures(m, excludeShared);
          m.dispose();
        }
      }
    } else if (mat) {
      if (!excludeShared || !excludeShared.materials.has(mat)) {
        disposeMaterialTextures(mat, excludeShared);
        mat.dispose();
      }
    }
  });
}

function disposeMaterialTextures(mat: THREE.Material, excludeShared?: DisposableBucket): void {
  const std = mat as THREE.MeshStandardMaterial & { map?: THREE.Texture | null };
  const keys: Array<keyof THREE.MeshStandardMaterial> = [
    "map",
    "normalMap",
    "roughnessMap",
    "bumpMap",
    "emissiveMap",
    "alphaMap",
  ];
  for (const k of keys) {
    const tex = std[k];
    if (tex instanceof THREE.Texture) {
      if (!excludeShared || !excludeShared.textures.has(tex)) {
        tex.dispose();
      }
    }
  }
}

function hashSeed(n: number): number {
  let x = (n ^ 0x45d9f3b) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function easeOutBackOvershoot(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  const c1 = 2.35;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/* -------------------------------------------------------------------------- */
/*                         GLB MODEL CACHE & LOADER                           */
/* -------------------------------------------------------------------------- */

export type QafilaModelKey =
  | "treeLarge"
  | "palmStraight"
  | "palmBend"
  | "windmill"
  | "blade"
  | "rocksA"
  | "rocksB"
  | "shipLarge"
  | "shipMedium"
  | "villa"
  | "towerSmall"
  | "kasbahTower"
  | "lantern"
  | "flag"
  | "cloud"
  | "archTop"
  | "stallGreen"
  | "cartHigh";

const MODEL_PATHS: Record<QafilaModelKey, string> = {
  treeLarge: "/models/simsar/suburban/tree-large.glb",
  palmStraight: "/models/ksida/palm-straight.glb",
  palmBend: "/models/ksida/palm-bend.glb",
  windmill: "/models/simsar/medina/windmill.glb",
  blade: "/models/simsar/medina/blade.glb",
  rocksA: "/models/ksida/rocks-a.glb",
  rocksB: "/models/ksida/rocks-b.glb",
  shipLarge: "/models/simsar/maritime/ship-large.glb",
  shipMedium: "/models/simsar/maritime/ship-medium.glb",
  villa: "/models/simsar/suburban/villa-d.glb",
  towerSmall: "/models/simsar/maritime/tower-small.glb",
  kasbahTower: "/models/ksida/kasbah-tower.glb",
  lantern: "/models/simsar/medina/lantern.glb",
  flag: "/models/simsar/props/flag.glb",
  cloud: "/models/simsar/props/cloud.glb",
  archTop: "/models/ksida/fantasy/arch-top.glb",
  stallGreen: "/models/ksida/fantasy/stall-green.glb",
  cartHigh: "/models/simsar/medina/cart-high.glb",
};

export type QafilaAssetMap = Partial<Record<QafilaModelKey, THREE.Group>>;

const gltfLoader = new GLTFLoader();
const gltfPromiseCache = new Map<QafilaModelKey, Promise<THREE.Group | null>>();
const gltfResolvedCache: QafilaAssetMap = {};

function loadOneModel(key: QafilaModelKey): Promise<THREE.Group | null> {
  if (gltfResolvedCache[key]) {
    return Promise.resolve(gltfResolvedCache[key]!);
  }
  let p = gltfPromiseCache.get(key);
  if (!p) {
    p = new Promise<THREE.Group | null>((resolve) => {
      gltfLoader.load(
        MODEL_PATHS[key],
        (gltf: GLTF) => {
          gltf.scene.updateMatrixWorld(true);
          gltfResolvedCache[key] = gltf.scene;
          resolve(gltf.scene);
        },
        undefined,
        () => {
          resolve(null);
        }
      );
    });
    gltfPromiseCache.set(key, p);
  }
  return p;
}

export function getSynchronouslyCachedAssets(): QafilaAssetMap {
  return { ...gltfResolvedCache };
}

export async function preloadQafilaAssets(): Promise<QafilaAssetMap> {
  const keys = Object.keys(MODEL_PATHS) as QafilaModelKey[];
  const results = await Promise.all(keys.map((k) => loadOneModel(k)));
  const map: QafilaAssetMap = {};
  keys.forEach((k, idx) => {
    if (results[idx]) map[k] = results[idx]!;
  });
  return map;
}

export function fitModelToFootprint(
  source: THREE.Object3D,
  targetSpan: number,
  maxHeight = targetSpan * 1.45,
  castShadow = true
): THREE.Group {
  const clone = source.clone(true);
  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxHoriz = Math.max(0.001, size.x, size.z);
  const scaleXZ = targetSpan / maxHoriz;
  const scaleY = maxHeight / Math.max(0.001, size.y);
  const scale = Math.min(scaleXZ, scaleY);

  clone.scale.multiplyScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  clone.traverse((node) => {
    node.userData.__sharedGltfAsset = true;
    if ((node as THREE.Mesh).isMesh) {
      node.castShadow = castShadow;
      node.receiveShadow = true;
    }
  });

  const wrapper = new THREE.Group();
  wrapper.add(clone);
  return wrapper;
}

/* -------------------------------------------------------------------------- */
/*                     ENVIRONMENT, SKY & TURQUOISE OCEAN                     */
/* -------------------------------------------------------------------------- */

/**
 * Generates a warm golden-hour Moroccan sunset PMREM environment texture
 * so turquoise water, golden Kasbah domes, and ore crystals glint richly.
 */
export function createMoroccanSunsetEnvMap(
  renderer: THREE.WebGLRenderer
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#2b3656");

  // Warm sunset sky dome inside the light probe
  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      void main() {
        float y = vPos.y;
        vec3 zenith = vec3(0.08, 0.22, 0.52);
        vec3 horizon = vec3(1.0, 0.62, 0.28);
        vec3 sea = vec3(0.05, 0.35, 0.48);
        vec3 col = y >= 0.0
          ? mix(horizon, zenith, pow(clamp(y, 0.0, 1.0), 0.55))
          : mix(horizon * 0.65, sea, clamp(-y * 2.2, 0.0, 1.0));
        vec3 sunDir = normalize(vec3(0.70, 0.32, -0.62));
        float s = max(dot(vPos, sunDir), 0.0);
        col += vec3(1.4, 1.05, 0.62) * pow(s, 18.0);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);

  // Soft studio highlight cards for crisp metallic sheen on gold domes & crystals
  const cardGeo = new THREE.PlaneGeometry(8, 8);
  const warmCardMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.4, 1.05, 0.65),
    side: THREE.DoubleSide,
  });
  const warmCard = new THREE.Mesh(cardGeo, warmCardMat);
  warmCard.position.set(10, 9, -8);
  warmCard.lookAt(0, 0, 0);
  envScene.add(warmCard);

  const coolCardMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.35, 0.78, 0.95),
    side: THREE.DoubleSide,
  });
  const coolCard = new THREE.Mesh(cardGeo, coolCardMat);
  coolCard.position.set(-10, 6, 9);
  coolCard.lookAt(0, 0, 0);
  envScene.add(coolCard);

  const envRT = pmrem.fromScene(envScene, 0.035);

  domeGeo.dispose();
  domeMat.dispose();
  cardGeo.dispose();
  warmCardMat.dispose();
  coolCardMat.dispose();
  pmrem.dispose();

  return envRT;
}

/**
 * Moroccan Golden-Sunset Sky Dome Shader (cobalt zenith -> coral mid -> amber horizon)
 */
export function createQafilaSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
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
      uniform float uTime;
      varying vec3 vWorldPos;

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y * 0.92 + 0.10, 0.0, 1.0);

        vec3 horizonCol = vec3(0.98, 0.60, 0.27); // Warm Moroccan Amber Horizon
        vec3 midSkyCol  = vec3(0.84, 0.36, 0.45); // Marrakech Sunset Coral
        vec3 zenithCol  = vec3(0.05, 0.19, 0.48); // Deep Cobalt Majorelle Zenith

        vec3 sky = mix(horizonCol, midSkyCol, smoothstep(0.0, 0.25, h));
        sky = mix(sky, zenithCol, smoothstep(0.20, 0.80, h));

        // Low golden sun disc on horizon
        vec3 sunDir = normalize(vec3(0.68, 0.20, -0.70));
        float sunDot = max(dot(dir, sunDir), 0.0);
        sky += vec3(1.0, 0.90, 0.58) * pow(sunDot, 72.0) * 0.95;
        sky += vec3(0.98, 0.58, 0.26) * pow(sunDot, 6.0) * 0.30;

        // Soft drifting sunset cloud ribbons
        float c1 = sin(dir.x * 7.5 + uTime * 0.05) * cos(dir.z * 6.5 - uTime * 0.035);
        float c2 = sin(dir.x * 15.0 - uTime * 0.08 + dir.z * 11.0) * 0.5;
        float cloudBand = smoothstep(0.08, 0.42, h) * (1.0 - smoothstep(0.46, 0.88, h));
        sky += vec3(1.0, 0.82, 0.64) * max(0.0, c1 + c2 * 0.5) * cloudBand * 0.13;

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

/**
 * Generates an instant procedural tiling normal map for ocean waves so frame 1 shimmers
 * immediately, even before `/textures/shooter/waternormals.jpg` finishes downloading.
 */
export function createProceduralWaterNormalTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const dx =
        Math.cos(u * 3 + v * 2) * 0.38 +
        Math.cos(u * 7 - v * 4) * 0.22 +
        Math.sin(u * 11 + v * 9) * 0.12;
      const dy =
        Math.sin(u * 2 + v * 4) * 0.38 +
        Math.cos(u * 5 + v * 8) * 0.22 -
        Math.cos(u * 9 - v * 10) * 0.12;
      const len = Math.hypot(dx, dy, 1.6);
      const nx = (dx / len) * 0.5 + 0.5;
      const ny = (dy / len) * 0.5 + 0.5;
      const nz = (1.6 / len) * 0.5 + 0.5;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(nx * 255);
      data[idx + 1] = Math.round(ny * 255);
      data[idx + 2] = Math.round(nz * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Custom GLSL Animated Turquoise Atlantic/Mediterranean Ocean Shader
 * with rolling wave displacement, golden sunset specular glints, shallow lagoon gradient,
 * and glowing animated white shoreline foam halo around the 19-hex archipelago.
 */
export function createQafilaOceanMaterial(
  waterNormalTex: THREE.Texture
): THREE.ShaderMaterial {
  waterNormalTex.wrapS = THREE.RepeatWrapping;
  waterNormalTex.wrapT = THREE.RepeatWrapping;

  return new THREE.ShaderMaterial({
    transparent: false,
    uniforms: {
      uTime: { value: 0 },
      uWaterNormals: { value: waterNormalTex },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec3 pos = position;
        // Plane is rotated -PI/2 on X, so local (x, y) maps to world (x, -z) and local z is world y
        float wave1 = sin(pos.x * 0.24 + uTime * 1.45) * cos(pos.y * 0.22 - uTime * 1.15) * 0.09;
        float wave2 = sin((pos.x * 0.42 - pos.y * 0.36) + uTime * 2.1) * 0.04;
        pos.z += wave1 + wave2;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uWaterNormals;
      varying vec3 vWorldPos;

      // Exact hexagonal SDF approximating the 19-hex island archipelago footprint (~11.3m)
      float sdHexArchipelago(vec2 p) {
        p = abs(p);
        float d = max(dot(p, normalize(vec2(1.0, 1.73205))), p.x);
        return d - 10.65;
      }

      void main() {
        vec2 uv1 = vWorldPos.xz * 0.054 + vec2(uTime * 0.026, uTime * 0.018);
        vec2 uv2 = vWorldPos.xz * 0.092 - vec2(uTime * 0.020, -uTime * 0.028);

        vec3 n1 = texture2D(uWaterNormals, uv1).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D(uWaterNormals, uv2).xyz * 2.0 - 1.0;
        vec3 normal = normalize(vec3((n1.x + n2.x) * 0.65, 2.35, (n1.y + n2.y) * 0.65));

        vec3 sunDir = normalize(vec3(0.68, 0.20, -0.70));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfVec = normalize(sunDir + viewDir);

        float fresnel = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 3.2);
        float spec = pow(max(dot(normal, halfVec), 0.0), 110.0);
        float softGlint = pow(max(dot(normal, halfVec), 0.0), 18.0);

        float shoreDist = sdHexArchipelago(vWorldPos.xz);
        float shallowLagoon = 1.0 - smoothstep(-0.5, 11.5, shoreDist);
        float reefGlow = 1.0 - smoothstep(-0.2, 4.2, shoreDist);

        vec3 deepAtlantic   = vec3(0.018, 0.17, 0.40);
        vec3 turquoiseSea   = vec3(0.035, 0.50, 0.62);
        vec3 tropicalLagoon = vec3(0.11, 0.72, 0.74);

        vec3 col = mix(deepAtlantic, turquoiseSea, shallowLagoon * 0.88);
        col = mix(col, tropicalLagoon, reefGlow * 0.42);
        col = mix(col, vec3(0.95, 0.55, 0.28), fresnel * 0.26);

        // Animated glowing white shoreline surf foam halo around the island
        float surfWave = sin(shoreDist * 2.1 - uTime * 2.8 + n1.x * 2.6 + n2.y * 1.4);
        float surfBand = (1.0 - smoothstep(0.0, 3.8, shoreDist)) * smoothstep(-1.4, 0.35, shoreDist);
        float innerFoam = (1.0 - smoothstep(0.0, 1.35, abs(shoreDist - 0.3))) * 0.45;
        float foamIntensity = smoothstep(0.42, 0.92, surfWave) * surfBand * 0.62 + innerFoam;
        col = mix(col, vec3(0.92, 0.98, 1.0), clamp(foamIntensity, 0.0, 0.85));

        // Shimmering golden sunset specular highlights on wave crests
        col += vec3(1.0, 0.86, 0.50) * spec * 0.75;
        col += vec3(1.0, 0.66, 0.32) * softGlint * 0.10;

        // Subtle atmospheric horizon blend far away
        float distFade = smoothstep(38.0, 68.0, length(vWorldPos.xz));
        col = mix(col, vec3(0.92, 0.58, 0.34), distFade * 0.48);

        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `,
  });
}

/* -------------------------------------------------------------------------- */
/*                       PROCEDURAL BIOME & UI TEXTURES                       */
/* -------------------------------------------------------------------------- */

export function getTerrainElevation(terrain: QafilaTerrain): number {
  switch (terrain) {
    case "desert":
      return 0.0;
    case "wool":
      return 0.06;
    case "wheat":
      return 0.08;
    case "wood":
      return 0.12;
    case "clay":
      return 0.14;
    case "ore":
      return 0.2;
    default:
      return 0.04;
  }
}

function createBiomeTopTexture(
  terrain: QafilaTerrain,
  bucket: DisposableBucket
): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const palettes: Record<QafilaTerrain, { base: string; hi: string; lo: string; accent: string }> = {
    clay: { base: "#c85a32", hi: "#e3794f", lo: "#8f3618", accent: "#f0a477" },
    wood: { base: "#276440", hi: "#3c8557", lo: "#163e26", accent: "#5fb076" },
    wool: { base: "#68a626", hi: "#8ecf3e", lo: "#467a16", accent: "#c5ee72" },
    wheat: { base: "#d69017", hi: "#f5c242", lo: "#9e620c", accent: "#fef08a" },
    ore: { base: "#526075", hi: "#7486a1", lo: "#323c4c", accent: "#dfb05e" },
    desert: { base: "#dfb171", hi: "#f5d399", lo: "#b88242", accent: "#fde7ba" },
  };
  const pal = palettes[terrain];

  const grad = ctx.createRadialGradient(size * 0.44, size * 0.4, 24, size * 0.5, size * 0.5, size * 0.72);
  grad.addColorStop(0, pal.hi);
  grad.addColorStop(0.62, pal.base);
  grad.addColorStop(1, pal.lo);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  if (terrain === "wheat") {
    // Crisp golden terraced furrows & waving grain rows
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.48;
    for (let y = 14; y < size; y += 22) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 18) {
        const wy = y + Math.sin(x * 0.03 + y * 0.08) * 5;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = pal.lo;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.25;
    for (let y = 25; y < size; y += 22) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 18) {
        const wy = y + Math.sin(x * 0.03 + y * 0.08) * 5;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (terrain === "desert") {
    // Wind-rippled Erg Chebbi sand dune ridges + crisp shadow troughs
    for (let y = 22; y < size; y += 44) {
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 10;
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const wy = y + Math.sin(x * 0.025 + y * 0.04) * 14;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();

      ctx.strokeStyle = pal.lo;
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const wy = y + 9 + Math.sin(x * 0.025 + y * 0.04) * 14;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (terrain === "clay") {
    // Terracotta ochre strata, quarry cracks & warm brick earth
    for (let i = 0; i < 68; i++) {
      const rx = hashSeed(i * 17 + 1) * size;
      const ry = hashSeed(i * 31 + 2) * size;
      const rad = 16 + hashSeed(i * 47 + 3) * 44;
      ctx.fillStyle = i % 2 === 0 ? pal.lo : pal.accent;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rad * 1.5, rad * 0.65, hashSeed(i * 11) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Subtle sun-baked clay fissure lines
    ctx.strokeStyle = pal.lo;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.22;
    for (let i = 0; i < 18; i++) {
      const sx = hashSeed(i * 59 + 4) * size;
      const sy = hashSeed(i * 71 + 9) * size;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (hashSeed(i * 13) - 0.5) * 90, sy + (hashSeed(i * 29) - 0.5) * 90);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (terrain === "ore") {
    // Basalt angular facets + gleaming metallic gold/copper mineral veins
    for (let i = 0; i < 72; i++) {
      const rx = hashSeed(i * 23 + 7) * size;
      const ry = hashSeed(i * 41 + 9) * size;
      const r = 12 + hashSeed(i * 19) * 32;
      ctx.fillStyle = i % 5 === 0 ? pal.accent : i % 2 === 0 ? pal.lo : pal.hi;
      ctx.globalAlpha = i % 5 === 0 ? 0.58 : 0.3;
      ctx.beginPath();
      ctx.moveTo(rx, ry - r);
      ctx.lineTo(rx + r * 0.92, ry);
      ctx.lineTo(rx, ry + r * 0.85);
      ctx.lineTo(rx - r * 0.82, ry + r * 0.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (terrain === "wool") {
    // Spring pasture lush grass tufts + bright wildflowers
    for (let i = 0; i < 120; i++) {
      const rx = hashSeed(i * 13 + 5) * size;
      const ry = hashSeed(i * 29 + 11) * size;
      const r = 8 + hashSeed(i * 37) * 24;
      const isFlower = i % 7 === 0;
      ctx.fillStyle = isFlower ? (i % 14 === 0 ? "#ffffff" : "#fef08a") : i % 2 === 0 ? pal.hi : pal.lo;
      ctx.globalAlpha = isFlower ? 0.72 : 0.25;
      ctx.beginPath();
      ctx.arc(rx, ry, isFlower ? 4 : r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (terrain === "wood") {
    // Atlas cedar forest moss, dappled light & pine needles
    for (let i = 0; i < 110; i++) {
      const rx = hashSeed(i * 19 + 3) * size;
      const ry = hashSeed(i * 43 + 8) * size;
      const r = 12 + hashSeed(i * 53) * 30;
      ctx.fillStyle = i % 3 === 0 ? pal.lo : pal.accent;
      ctx.globalAlpha = 0.26;
      ctx.beginPath();
      ctx.arc(rx, ry, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.22, 0.22);
  tex.offset.set(0.5, 0.5);
  tex.anisotropy = 4;
  bucket.textures.add(tex);
  return tex;
}

function createSandstoneCliffTexture(bucket: DisposableBucket): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;

  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "#e6c38d");
  g.addColorStop(0.45, "#cc9b5e");
  g.addColorStop(1, "#9b6b3a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = "rgba(84, 48, 20, 0.16)";
  for (let y = 12; y < 128; y += 18) {
    ctx.fillRect(0, y, 128, 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  bucket.textures.add(tex);
  return tex;
}

function createMedallionTexture(
  num: number,
  terrain: QafilaTerrain,
  bucket: DisposableBucket
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const isRed = num === 6 || num === 8;
  const pips = PIP_WEIGHTS[num] ?? 1;
  const terrainMeta = TERRAIN_META[terrain];

  // Crisp ivory-parchment ceramic disc base
  const bg = ctx.createRadialGradient(128, 112, 16, 128, 128, 126);
  bg.addColorStop(0, "#ffffff");
  bg.addColorStop(0.75, "#fbf2df");
  bg.addColorStop(1, "#e5cc99");
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(128, 128, 123, 0, Math.PI * 2);
  ctx.fill();

  // Terrain-tinted outer accent ring so resource type reads instantly from overview
  ctx.strokeStyle = terrainMeta.color;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 116, 0, Math.PI * 2);
  ctx.stroke();

  // Inner gold trim ring
  ctx.strokeStyle = isRed ? "#dc2626" : "#b8893a";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle resource icon crest at top of medallion
  ctx.font = "36px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(terrainMeta.emoji, 128, 52);

  // Extra-bold high-contrast number readable on 390px mobile screens
  ctx.fillStyle = isRed ? "#dc2626" : "#0f172a";
  ctx.font = `900 ${num >= 10 ? 96 : 108}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(String(num), 128, 134);

  // Probability dots (••••• for 6/8)
  const dotRadius = 7.5;
  const spacing = 22;
  const startX = 128 - ((pips - 1) * spacing) / 2;
  ctx.fillStyle = isRed ? "#dc2626" : "#334155";
  for (let i = 0; i < pips; i++) {
    ctx.beginPath();
    ctx.arc(startX + i * spacing, 202, dotRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  bucket.textures.add(tex);
  return tex;
}

function createHarborBadgeTexture(
  port: QafilaPort,
  bucket: DisposableBucket
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 144;
  const ctx = c.getContext("2d")!;

  const isAny = port.kind === "ANY_3_1";
  const accent = isAny ? "#fbbf24" : RESOURCE_META[port.kind as QafilaResource].accentColor;
  const emoji = isAny ? "⚓" : RESOURCE_META[port.kind as QafilaResource].emoji;
  const labelAr = isAny ? "ميناء عام" : RESOURCE_META[port.kind as QafilaResource].labelAr;

  // Rounded Moroccan plaque
  ctx.clearRect(0, 0, 256, 144);
  const r = 28;
  ctx.beginPath();
  ctx.moveTo(10 + r, 10);
  ctx.lineTo(246 - r, 10);
  ctx.quadraticCurveTo(246, 10, 246, 10 + r);
  ctx.lineTo(246, 134 - r);
  ctx.quadraticCurveTo(246, 134, 246 - r, 134);
  ctx.lineTo(10 + r, 134);
  ctx.quadraticCurveTo(10, 134, 10, 134 - r);
  ctx.lineTo(10, 10 + r);
  ctx.quadraticCurveTo(10, 10, 10 + r, 10);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, 10, 0, 134);
  grad.addColorStop(0, "rgba(15, 23, 42, 0.94)");
  grad.addColorStop(1, "rgba(30, 41, 59, 0.92)");
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 7;
  ctx.stroke();

  // Ratio + Emoji
  ctx.fillStyle = "#fef3c7";
  ctx.font = "900 48px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${port.ratio}:1 ${emoji}`, 128, 58);

  // Arabic sublabel
  ctx.fillStyle = accent;
  ctx.font = "700 28px system-ui, -apple-system, sans-serif";
  ctx.fillText(labelAr, 128, 106);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  bucket.textures.add(tex);
  return tex;
}

function createGlowSpriteTexture(bucket: DisposableBucket): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.32, "rgba(255,245,210,0.8)");
  g.addColorStop(0.7, "rgba(255,215,120,0.22)");
  g.addColorStop(1, "rgba(255,200,90,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  bucket.textures.add(tex);
  return tex;
}

function createDieFaceTexture(
  value: number,
  bucket: DisposableBucket
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  // Warm ivory face
  const g = ctx.createRadialGradient(112, 102, 18, 128, 128, 156);
  g.addColorStop(0, "#fffdf8");
  g.addColorStop(0.75, "#f5ead4");
  g.addColorStop(1, "#dfd0b2");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Brushed gold border frame
  ctx.strokeStyle = "#d4a243";
  ctx.lineWidth = 14;
  ctx.strokeRect(12, 12, size - 24, size - 24);

  const p1 = 72;
  const p2 = 128;
  const p3 = 184;
  const pipMap: Record<number, Array<[number, number]>> = {
    1: [[p2, p2]],
    2: [[p1, p1], [p3, p3]],
    3: [[p1, p1], [p2, p2], [p3, p3]],
    4: [[p1, p1], [p3, p1], [p1, p3], [p3, p3]],
    5: [[p1, p1], [p3, p1], [p2, p2], [p1, p3], [p3, p3]],
    6: [[p1, p1], [p3, p1], [p1, p2], [p3, p2], [p1, p3], [p3, p3]],
  };

  const isCrimson = value === 1 || value === 6;
  const pips = pipMap[value] ?? [[p2, p2]];
  for (const [px, py] of pips) {
    // Subtle recessed rim
    ctx.fillStyle = "rgba(180, 130, 52, 0.45)";
    ctx.beginPath();
    ctx.arc(px, py + 2, value === 1 ? 29 : 21, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isCrimson ? "#b91c1c" : "#1e293b";
    ctx.beginPath();
    ctx.arc(px, py, value === 1 ? 26 : 19, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  bucket.textures.add(tex);
  return tex;
}

/* -------------------------------------------------------------------------- */
/*                       HEX GEOMETRY & ARCHIPELAGO                           */
/* -------------------------------------------------------------------------- */

function createPointyHexShape(radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const angleRad = ((60 * i - 30) * Math.PI) / 180;
    const x = radius * Math.cos(angleRad);
    const y = radius * Math.sin(angleRad);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

export interface HexMedallionHandle {
  hexId: number;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  hexGlowMesh: THREE.Mesh;
  hexGlowMat: THREE.MeshBasicMaterial;
  baseY: number;
  highlightTimer: number;
  highlightDuration: number;
  isBlockedHighlight: boolean;
  terrain: QafilaTerrain;
  x: number;
  z: number;
}

export interface PropUpgradeSocket {
  container: THREE.Group;
  modelKey: QafilaModelKey;
  targetSpan: number;
  maxHeight: number;
  rotY: number;
  upgraded: boolean;
}

export interface HexArchipelagoHandle {
  group: THREE.Group;
  medallions: Map<number, HexMedallionHandle>;
  rotatingWindmills: THREE.Object3D[];
  bobbingShips: Array<{
    obj: THREE.Object3D;
    baseY: number;
    phase: number;
    baseRotY: number;
  }>;
  wavingFlags: Array<{
    obj: THREE.Object3D;
    phase: number;
    baseRotY: number;
  }>;
  grazingSheep: Array<{
    obj: THREE.Object3D;
    baseY: number;
    phase: number;
  }>;
  driftingClouds: Array<{
    obj: THREE.Object3D;
    angle: number;
    radius: number;
    speed: number;
    baseY: number;
    phase: number;
  }>;
  circlingBirds: Array<{
    obj: THREE.Object3D;
    leftWing: THREE.Object3D;
    rightWing: THREE.Object3D;
    angle: number;
    radius: number;
    speed: number;
    baseY: number;
    phase: number;
  }>;
  upgradeSockets: PropUpgradeSocket[];
  glowSpriteTex: THREE.CanvasTexture;
  upgradeWithAssets: (assets: QafilaAssetMap) => void;
}

/**
 * Builds the 19-hex sculpted 3D Moroccan archipelago, biome dioramas,
 * floating ceramic number medallions, and 6 coastal harbors with bobbing ships.
 */
export function buildHexArchipelago(
  hexes: QafilaHex[],
  vertices: QafilaVertex[],
  ports: QafilaPort[],
  assets: QafilaAssetMap,
  bucket: DisposableBucket
): HexArchipelagoHandle {
  const group = new THREE.Group();
  const medallions = new Map<number, HexMedallionHandle>();
  const rotatingWindmills: THREE.Object3D[] = [];
  const bobbingShips: HexArchipelagoHandle["bobbingShips"] = [];
  const wavingFlags: HexArchipelagoHandle["wavingFlags"] = [];
  const grazingSheep: HexArchipelagoHandle["grazingSheep"] = [];
  const driftingClouds: HexArchipelagoHandle["driftingClouds"] = [];
  const circlingBirds: HexArchipelagoHandle["circlingBirds"] = [];
  const upgradeSockets: PropUpgradeSocket[] = [];
  const glowSpriteTex = createGlowSpriteTexture(bucket);

  // Shared extruded geometries
  const shoalShape = createPointyHexShape(HEX_SIZE + 0.34);
  const shoalGeo = new THREE.ExtrudeGeometry(shoalShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.22,
    bevelSegments: 2,
  });
  shoalGeo.rotateX(-Math.PI / 2);
  bucket.geometries.add(shoalGeo);

  const mortarShape = createPointyHexShape(HEX_SIZE + 0.02);
  const mortarGeo = new THREE.ExtrudeGeometry(mortarShape, {
    depth: 0.34,
    bevelEnabled: false,
  });
  mortarGeo.rotateX(-Math.PI / 2);
  bucket.geometries.add(mortarGeo);

  const tileShape = createPointyHexShape(2.46);
  const tileGeo = new THREE.ExtrudeGeometry(tileShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  tileGeo.rotateX(-Math.PI / 2);
  bucket.geometries.add(tileGeo);

  const shoalMat = new THREE.MeshStandardMaterial({
    color: "#e2be84",
    roughness: 0.92,
    metalness: 0.02,
  });
  bucket.materials.add(shoalMat);

  const mortarMat = new THREE.MeshStandardMaterial({
    color: "#b88a55",
    roughness: 0.88,
    metalness: 0.05,
  });
  bucket.materials.add(mortarMat);

  const cliffTex = createSandstoneCliffTexture(bucket);
  const cliffSideMat = new THREE.MeshStandardMaterial({
    map: cliffTex,
    roughness: 0.85,
    metalness: 0.04,
  });
  bucket.materials.add(cliffSideMat);

  // Biome top materials (one per terrain, reused across hexes)
  const biomeTopMats: Record<QafilaTerrain, THREE.MeshStandardMaterial> = {
    clay: new THREE.MeshStandardMaterial({
      map: createBiomeTopTexture("clay", bucket),
      roughness: 0.86,
      metalness: 0.05,
    }),
    wood: new THREE.MeshStandardMaterial({
      map: createBiomeTopTexture("wood", bucket),
      roughness: 0.88,
      metalness: 0.02,
    }),
    wool: new THREE.MeshStandardMaterial({
      map: createBiomeTopTexture("wool", bucket),
      roughness: 0.84,
      metalness: 0.02,
    }),
    wheat: new THREE.MeshStandardMaterial({
      map: createBiomeTopTexture("wheat", bucket),
      roughness: 0.8,
      metalness: 0.06,
    }),
    ore: new THREE.MeshStandardMaterial({
      map: createBiomeTopTexture("ore", bucket),
      roughness: 0.72,
      metalness: 0.18,
    }),
    desert: new THREE.MeshStandardMaterial({
      map: createBiomeTopTexture("desert", bucket),
      roughness: 0.9,
      metalness: 0.04,
    }),
  };
  Object.values(biomeTopMats).forEach((m) => bucket.materials.add(m));

  // Shared medallion geometries & base materials (larger & bolder for mobile portrait readability)
  const discGeo = new THREE.CylinderGeometry(0.8, 0.85, 0.14, 28);
  const rimGeo = new THREE.TorusGeometry(0.85, 0.065, 10, 32);
  rimGeo.rotateX(Math.PI / 2);
  const hexGlowGeo = new THREE.TorusGeometry(2.38, 0.11, 8, 6);
  hexGlowGeo.rotateX(Math.PI / 2);
  hexGlowGeo.rotateY(Math.PI / 6);
  const discSideMat = new THREE.MeshStandardMaterial({
    color: "#d4a44d",
    roughness: 0.32,
    metalness: 0.65,
  });
  bucket.geometries.add(discGeo);
  bucket.geometries.add(rimGeo);
  bucket.geometries.add(hexGlowGeo);
  bucket.materials.add(discSideMat);

  // Shared procedural prop materials
  const sharedProps = createSharedPropMaterials(bucket);

  // Build all 19 hexes with sculpted biome elevation tiers
  for (const hex of hexes) {
    const hexGroup = new THREE.Group();
    hexGroup.position.set(hex.x, 0, hex.z);
    const elev = getTerrainElevation(hex.terrain);
    const surfaceTopY = 0.44 + elev;

    // Submerged sandy shoal shelf
    const shoal = new THREE.Mesh(shoalGeo, shoalMat);
    shoal.position.y = -0.56;
    shoal.receiveShadow = true;
    hexGroup.add(shoal);

    // Sandstone mortar bed bridging adjacent hex seams
    const mortar = new THREE.Mesh(mortarGeo, mortarMat);
    mortar.position.y = 0.04;
    mortar.receiveShadow = true;
    hexGroup.add(mortar);

    // Main sculpted biome hex tile with per-terrain relief height
    const tile = new THREE.Mesh(tileGeo, [biomeTopMats[hex.terrain], cliffSideMat]);
    tile.position.y = 0.04 + elev;
    tile.castShadow = true;
    tile.receiveShadow = true;
    hexGroup.add(tile);

    // Whole-hex golden / bandit-crimson glow ring (lights up on matching dice roll!)
    const hexGlowMat = new THREE.MeshBasicMaterial({
      color: "#fde047",
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    bucket.materials.add(hexGlowMat);
    const hexGlowMesh = new THREE.Mesh(hexGlowGeo, hexGlowMat);
    hexGlowMesh.position.y = surfaceTopY + 0.06;
    hexGlowMesh.visible = false;
    hexGroup.add(hexGlowMesh);

    // Biome 3D diorama props positioned cleanly outside the central medallion clearance (r > 1.15)
    populateHexBiomeProps(
      hex,
      surfaceTopY,
      hexGroup,
      assets,
      sharedProps,
      bucket,
      rotatingWindmills,
      grazingSheep,
      upgradeSockets
    );

    // Crisp Floating 3D Number Medallion on non-desert hexes
    if (hex.numberToken !== null) {
      const medGroup = new THREE.Group();
      const baseY = surfaceTopY + 0.1;
      medGroup.position.set(0, baseY, 0);

      const topTex = createMedallionTexture(hex.numberToken, hex.terrain, bucket);
      const topMat = new THREE.MeshStandardMaterial({
        map: topTex,
        roughness: 0.36,
        metalness: 0.06,
      });
      bucket.materials.add(topMat);

      const disc = new THREE.Mesh(discGeo, [discSideMat, topMat, discSideMat]);
      disc.castShadow = true;
      disc.receiveShadow = true;
      disc.rotation.y = 0;
      medGroup.add(disc);

      const isHot = hex.numberToken === 6 || hex.numberToken === 8;
      const ringMat = new THREE.MeshStandardMaterial({
        color: isHot ? "#f59e0b" : "#eab308",
        emissive: isHot ? "#b45309" : "#78350f",
        emissiveIntensity: isHot ? 0.42 : 0.14,
        roughness: 0.25,
        metalness: 0.72,
      });
      bucket.materials.add(ringMat);

      const ringMesh = new THREE.Mesh(rimGeo, ringMat);
      ringMesh.position.y = 0.03;
      medGroup.add(ringMesh);

      hexGroup.add(medGroup);

      medallions.set(hex.id, {
        hexId: hex.id,
        group: medGroup,
        ringMesh,
        ringMat,
        hexGlowMesh,
        hexGlowMat,
        baseY,
        highlightTimer: 0,
        highlightDuration: 2.6,
        isBlockedHighlight: false,
        terrain: hex.terrain,
        x: hex.x,
        z: hex.z,
      });
    }

    group.add(hexGroup);
  }

  // Build 6 Coastal Harbors, wooden docks, bobbing merchant ships & Harbor Badges
  buildCoastalHarbors(
    ports,
    vertices,
    group,
    assets,
    sharedProps,
    bucket,
    bobbingShips,
    wavingFlags,
    upgradeSockets
  );

  // Build Surrounding Living Moroccan Atlas World (distant peaks, palm islets, clouds & birds)
  buildSurroundingAtlasWorld(
    group,
    assets,
    sharedProps,
    bucket,
    driftingClouds,
    circlingBirds,
    upgradeSockets
  );

  function upgradeWithAssets(loadedAssets: QafilaAssetMap) {
    for (const sock of upgradeSockets) {
      if (sock.upgraded) continue;
      const model = loadedAssets[sock.modelKey];
      if (!model) continue;
      // Remove fallback children cleanly
      while (sock.container.children.length > 0) {
        const ch = sock.container.children[0];
        sock.container.remove(ch);
      }
      const fitted = fitModelToFootprint(model, sock.targetSpan, sock.maxHeight);
      fitted.rotation.y = sock.rotY;
      sock.container.add(fitted);
      sock.upgraded = true;
    }
  }

  return {
    group,
    medallions,
    rotatingWindmills,
    bobbingShips,
    wavingFlags,
    grazingSheep,
    driftingClouds,
    circlingBirds,
    upgradeSockets,
    glowSpriteTex,
    upgradeWithAssets,
  };
}

interface SharedPropMaterials {
  trunk: THREE.MeshStandardMaterial;
  cedarDark: THREE.MeshStandardMaterial;
  cedarMid: THREE.MeshStandardMaterial;
  palmLeaf: THREE.MeshStandardMaterial;
  clayBrick: THREE.MeshStandardMaterial;
  clayDark: THREE.MeshStandardMaterial;
  kilnGlow: THREE.MeshStandardMaterial;
  sheepWool: THREE.MeshStandardMaterial;
  sheepDark: THREE.MeshStandardMaterial;
  fenceWood: THREE.MeshStandardMaterial;
  wheatGold: THREE.MeshStandardMaterial;
  windmillWall: THREE.MeshStandardMaterial;
  windmillRoof: THREE.MeshStandardMaterial;
  sailCloth: THREE.MeshStandardMaterial;
  basalt: THREE.MeshStandardMaterial;
  goldCrystal: THREE.MeshStandardMaterial;
  copperCrystal: THREE.MeshStandardMaterial;
  sandDune: THREE.MeshStandardMaterial;
  oasisWater: THREE.MeshStandardMaterial;
  dockWood: THREE.MeshStandardMaterial;
  shipHull: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
}

function createSharedPropMaterials(bucket: DisposableBucket): SharedPropMaterials {
  const mk = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(params);
    bucket.materials.add(m);
    return m;
  };
  return {
    trunk: mk({ color: "#6b4423", roughness: 0.9 }),
    cedarDark: mk({ color: "#1c5234", roughness: 0.82 }),
    cedarMid: mk({ color: "#2d7a4d", roughness: 0.8 }),
    palmLeaf: mk({ color: "#3d8b40", roughness: 0.76 }),
    clayBrick: mk({ color: "#c24e2b", roughness: 0.85 }),
    clayDark: mk({ color: "#8c3219", roughness: 0.9 }),
    kilnGlow: mk({
      color: "#fb923c",
      emissive: "#ea580c",
      emissiveIntensity: 0.9,
      roughness: 0.4,
    }),
    sheepWool: mk({ color: "#f8fafc", roughness: 0.92 }),
    sheepDark: mk({ color: "#1f2937", roughness: 0.78 }),
    fenceWood: mk({ color: "#85522c", roughness: 0.88 }),
    wheatGold: mk({ color: "#eab308", roughness: 0.76, metalness: 0.05 }),
    windmillWall: mk({ color: "#f5ebd6", roughness: 0.82 }),
    windmillRoof: mk({ color: "#b45309", roughness: 0.72 }),
    sailCloth: mk({ color: "#fef3c7", roughness: 0.78, side: THREE.DoubleSide }),
    basalt: mk({ color: "#475569", roughness: 0.74, metalness: 0.16 }),
    goldCrystal: mk({
      color: "#fbbf24",
      emissive: "#b45309",
      emissiveIntensity: 0.42,
      roughness: 0.18,
      metalness: 0.88,
    }),
    copperCrystal: mk({
      color: "#ea7b45",
      emissive: "#9a3412",
      emissiveIntensity: 0.3,
      roughness: 0.22,
      metalness: 0.82,
    }),
    sandDune: mk({ color: "#e5ba78", roughness: 0.9 }),
    oasisWater: mk({
      color: "#0ea5e9",
      emissive: "#0369a1",
      emissiveIntensity: 0.25,
      roughness: 0.12,
      metalness: 0.25,
    }),
    dockWood: mk({ color: "#7c4a26", roughness: 0.88 }),
    shipHull: mk({ color: "#6d3b1e", roughness: 0.82 }),
    brass: mk({ color: "#eab308", roughness: 0.28, metalness: 0.82 }),
    lanternGlow: mk({
      color: "#fef08a",
      emissive: "#f59e0b",
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  };
}

function addUpgradeableProp(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY: number,
  modelKey: QafilaModelKey,
  targetSpan: number,
  maxHeight: number,
  assets: QafilaAssetMap,
  fallbackBuilder: () => THREE.Object3D,
  sockets: PropUpgradeSocket[]
): THREE.Group {
  const container = new THREE.Group();
  container.position.set(x, y, z);

  const existing = assets[modelKey];
  if (existing) {
    const fitted = fitModelToFootprint(existing, targetSpan, maxHeight);
    fitted.rotation.y = rotY;
    container.add(fitted);
    sockets.push({ container, modelKey, targetSpan, maxHeight, rotY, upgraded: true });
  } else {
    const fb = fallbackBuilder();
    fb.rotation.y = rotY;
    container.add(fb);
    sockets.push({ container, modelKey, targetSpan, maxHeight, rotY, upgraded: false });
  }

  parent.add(container);
  return container;
}

function populateHexBiomeProps(
  hex: QafilaHex,
  topY: number,
  hexGroup: THREE.Group,
  assets: QafilaAssetMap,
  mats: SharedPropMaterials,
  bucket: DisposableBucket,
  rotatingWindmills: THREE.Object3D[],
  grazingSheep: HexArchipelagoHandle["grazingSheep"],
  sockets: PropUpgradeSocket[]
): void {
  const baseAngle = hashSeed(hex.id * 37 + 13) * Math.PI * 2;

  if (hex.terrain === "wood") {
    // Lush layered Atlas Cedar forest + palm clusters around medallion
    const spots = [
      { a: baseAngle + 0.15, r: 1.54, key: "treeLarge" as QafilaModelKey, span: 1.15, h: 1.85 },
      { a: baseAngle + 1.18, r: 1.46, key: "palmStraight" as QafilaModelKey, span: 0.96, h: 1.72 },
      { a: baseAngle + 2.22, r: 1.58, key: "treeLarge" as QafilaModelKey, span: 1.06, h: 1.65 },
      { a: baseAngle + 3.25, r: 1.48, key: "treeLarge" as QafilaModelKey, span: 0.98, h: 1.52 },
      { a: baseAngle + 4.3, r: 1.54, key: "palmStraight" as QafilaModelKey, span: 0.92, h: 1.6 },
      { a: baseAngle + 5.3, r: 1.44, key: "treeLarge" as QafilaModelKey, span: 0.9, h: 1.42 },
    ];
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      const px = Math.cos(s.a) * s.r;
      const pz = Math.sin(s.a) * s.r;
      addUpgradeableProp(
        hexGroup,
        px,
        topY,
        pz,
        s.a + i * 0.7,
        s.key,
        s.span,
        s.h,
        assets,
        () => buildProceduralCedar(mats, bucket, s.key === "palmStraight"),
        sockets
      );
    }
  } else if (hex.terrain === "clay") {
    // Terracotta ochre cliffs, Moroccan brick archway, glowing kiln & adobe stacks
    const kilnAngle = baseAngle + 0.45;
    const kiln = buildClayKiln(mats, bucket);
    kiln.scale.setScalar(1.18);
    kiln.position.set(Math.cos(kilnAngle) * 1.48, topY, Math.sin(kilnAngle) * 1.48);
    kiln.rotation.y = -kilnAngle;
    hexGroup.add(kiln);

    // Sculpted Moroccan archway landmark on opposite flank
    const archAngle = baseAngle + 3.45;
    addUpgradeableProp(
      hexGroup,
      Math.cos(archAngle) * 1.5,
      topY,
      Math.sin(archAngle) * 1.5,
      -archAngle + Math.PI * 0.5,
      "archTop",
      1.05,
      1.35,
      assets,
      () => buildClayMoundAndBricks(mats, bucket, 0),
      sockets
    );

    // Sculpted terracotta mounds + brick stacks
    for (let i = 0; i < 3; i++) {
      const a = baseAngle + 1.65 + i * 1.1;
      if (Math.abs(a - archAngle) < 0.55) continue;
      const r = 1.42 + (i % 2) * 0.18;
      const mound = buildClayMoundAndBricks(mats, bucket, i);
      mound.scale.setScalar(1.15);
      mound.position.set(Math.cos(a) * r, topY, Math.sin(a) * r);
      mound.rotation.y = a * 1.3;
      hexGroup.add(mound);
    }
  } else if (hex.terrain === "wool") {
    // Vibrant spring pasture + Berber nomad pavilion + wooden fence + animated fluffy sheep!
    const tentAngle = baseAngle + 0.35;
    addUpgradeableProp(
      hexGroup,
      Math.cos(tentAngle) * 1.52,
      topY,
      Math.sin(tentAngle) * 1.52,
      -tentAngle + Math.PI * 0.5,
      "stallGreen",
      1.05,
      1.2,
      assets,
      () => buildPastureFence(mats, bucket),
      sockets
    );

    const fenceAngle = baseAngle + 2.3;
    const fence = buildPastureFence(mats, bucket);
    fence.scale.setScalar(1.12);
    fence.position.set(Math.cos(fenceAngle) * 1.46, topY, Math.sin(fenceAngle) * 1.46);
    fence.rotation.y = -fenceAngle + Math.PI * 0.5;
    hexGroup.add(fence);

    const sheepCount = 4;
    for (let i = 0; i < sheepCount; i++) {
      const a = baseAngle + 3.15 + i * 0.82;
      const r = 1.36 + (i % 2) * 0.24;
      const sheep = buildFluffySheep(mats, bucket);
      sheep.scale.setScalar(1.22);
      sheep.position.set(Math.cos(a) * r, topY, Math.sin(a) * r);
      sheep.rotation.y = a + Math.PI * 0.65;
      hexGroup.add(sheep);
      grazingSheep.push({ obj: sheep, baseY: topY, phase: hex.id * 1.3 + i * 1.7 });
    }
  } else if (hex.terrain === "wheat") {
    // Golden terraced wheat rows + spinning windmill + harvest cart + lush wheat sheaves!
    const millAngle = baseAngle + 0.35;
    const mx = Math.cos(millAngle) * 1.52;
    const mz = Math.sin(millAngle) * 1.52;
    const millGroup = new THREE.Group();
    millGroup.position.set(mx, topY, mz);
    millGroup.rotation.y = -millAngle + Math.PI * 0.5;

    addUpgradeableProp(
      millGroup,
      0,
      0,
      0,
      0,
      "windmill",
      1.16,
      1.92,
      assets,
      () => buildProceduralWindmillBody(mats, bucket),
      sockets
    );

    const rotor = buildWindmillBlades(mats, bucket);
    rotor.position.set(0, 1.28, 0.4);
    millGroup.add(rotor);
    rotatingWindmills.push(rotor);
    hexGroup.add(millGroup);

    // Harvest cart on opposite side
    const cartAngle = baseAngle + 3.2;
    addUpgradeableProp(
      hexGroup,
      Math.cos(cartAngle) * 1.5,
      topY,
      Math.sin(cartAngle) * 1.5,
      cartAngle,
      "cartHigh",
      0.86,
      0.85,
      assets,
      () => buildWheatCluster(mats, bucket, 0),
      sockets
    );

    // Lush golden wheat sheaves & hay bales ringing the tile
    for (let i = 0; i < 5; i++) {
      const a = baseAngle + 1.35 + i * 0.92;
      if (Math.abs(a - cartAngle) < 0.45) continue;
      const r = 1.4 + (i % 2) * 0.22;
      const bale = buildWheatCluster(mats, bucket, i);
      bale.position.set(Math.cos(a) * r, topY, Math.sin(a) * r);
      bale.rotation.y = a;
      hexGroup.add(bale);
    }
  } else if (hex.terrain === "ore") {
    // Dramatic Atlas rocky crags with snow-dusted tips + gleaming gold/copper crystal veins!
    const peakAngles = [baseAngle + 0.25, baseAngle + 2.25, baseAngle + 4.25];
    peakAngles.forEach((a, idx) => {
      const r = 1.48 + (idx % 2) * 0.14;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      // Procedural snow-capped peak always adds crisp Atlas mountain drama
      const peak = buildProceduralMountainPeak(mats, bucket, idx);
      peak.scale.setScalar(1.18);
      peak.position.set(px, topY, pz);
      peak.rotation.y = a + idx;
      hexGroup.add(peak);

      // Gleaming metallic gold & copper crystal veins emerging beside each peak
      const crystals = buildOreCrystalCluster(mats, bucket, idx);
      crystals.scale.setScalar(1.22);
      crystals.position.set(
        Math.cos(a + 0.62) * 1.42,
        topY,
        Math.sin(a + 0.62) * 1.42
      );
      crystals.rotation.y = a * 2;
      hexGroup.add(crystals);
    });
  } else if (hex.terrain === "desert") {
    // Sculpted Merzouga golden sand dunes + shimmering turquoise oasis pool + palms!
    const duneGeo = new THREE.SphereGeometry(1.02, 14, 10);
    bucket.geometries.add(duneGeo);
    const duneOffsets = [
      { x: -1.0, z: -0.7, sx: 1.32, sy: 0.4, sz: 0.86, ry: 0.4 },
      { x: 0.96, z: -0.52, sx: 1.15, sy: 0.34, sz: 0.78, ry: -0.6 },
      { x: -0.25, z: 1.15, sx: 1.38, sy: 0.36, sz: 0.76, ry: 0.2 },
    ];
    for (const d of duneOffsets) {
      const dune = new THREE.Mesh(duneGeo, mats.sandDune);
      dune.scale.set(d.sx, d.sy, d.sz);
      dune.position.set(d.x, topY + 0.02, d.z);
      dune.rotation.y = d.ry;
      dune.castShadow = true;
      dune.receiveShadow = true;
      hexGroup.add(dune);
    }

    // Turquoise desert oasis pool with wet sand rim
    const rimGeo = new THREE.CylinderGeometry(0.76, 0.82, 0.04, 20);
    const poolGeo = new THREE.CylinderGeometry(0.62, 0.66, 0.06, 20);
    bucket.geometries.add(rimGeo);
    bucket.geometries.add(poolGeo);
    const rim = new THREE.Mesh(rimGeo, mats.cedarMid);
    rim.position.set(0.86, topY + 0.01, 0.8);
    const pool = new THREE.Mesh(poolGeo, mats.oasisWater);
    pool.position.set(0.86, topY + 0.03, 0.8);
    hexGroup.add(rim, pool);

    // Leaning oasis palms
    addUpgradeableProp(
      hexGroup,
      1.34,
      topY,
      0.52,
      2.2,
      "palmBend",
      1.08,
      1.75,
      assets,
      () => buildProceduralCedar(mats, bucket, true),
      sockets
    );
    addUpgradeableProp(
      hexGroup,
      0.56,
      topY,
      1.32,
      -0.8,
      "palmStraight",
      0.88,
      1.48,
      assets,
      () => buildProceduralCedar(mats, bucket, true),
      sockets
    );
  }
}

/* --------------------- Procedural Sculpted Diorama Fallbacks --------------------- */

function buildProceduralCedar(
  mats: SharedPropMaterials,
  bucket: DisposableBucket,
  isPalm: boolean
): THREE.Group {
  const g = new THREE.Group();
  const trunkGeo = new THREE.CylinderGeometry(0.06, 0.11, isPalm ? 0.95 : 0.42, 7);
  bucket.geometries.add(trunkGeo);
  const trunk = new THREE.Mesh(trunkGeo, mats.trunk);
  trunk.position.y = isPalm ? 0.48 : 0.21;
  trunk.castShadow = true;
  g.add(trunk);

  if (isPalm) {
    const frondGeo = new THREE.ConeGeometry(0.16, 0.65, 5);
    bucket.geometries.add(frondGeo);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(frondGeo, mats.palmLeaf);
      frond.position.set(Math.cos(a) * 0.24, 0.94, Math.sin(a) * 0.24);
      frond.rotation.z = -Math.PI * 0.38;
      frond.rotation.y = -a;
      frond.castShadow = true;
      g.add(frond);
    }
  } else {
    const c1Geo = new THREE.ConeGeometry(0.42, 0.56, 7);
    const c2Geo = new THREE.ConeGeometry(0.32, 0.48, 7);
    const c3Geo = new THREE.ConeGeometry(0.2, 0.36, 7);
    bucket.geometries.add(c1Geo);
    bucket.geometries.add(c2Geo);
    bucket.geometries.add(c3Geo);

    const t1 = new THREE.Mesh(c1Geo, mats.cedarDark);
    t1.position.y = 0.58;
    t1.castShadow = true;
    const t2 = new THREE.Mesh(c2Geo, mats.cedarMid);
    t2.position.y = 0.92;
    t2.castShadow = true;
    const t3 = new THREE.Mesh(c3Geo, mats.cedarDark);
    t3.position.y = 1.22;
    t3.castShadow = true;
    g.add(t1, t2, t3);
  }
  return g;
}

function buildClayKiln(mats: SharedPropMaterials, bucket: DisposableBucket): THREE.Group {
  const g = new THREE.Group();
  const domeGeo = new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const chimGeo = new THREE.CylinderGeometry(0.11, 0.15, 0.34, 10);
  const doorGeo = new THREE.BoxGeometry(0.22, 0.22, 0.14);
  bucket.geometries.add(domeGeo);
  bucket.geometries.add(chimGeo);
  bucket.geometries.add(doorGeo);

  const dome = new THREE.Mesh(domeGeo, mats.clayBrick);
  dome.scale.set(1, 1.15, 1);
  dome.castShadow = true;
  dome.receiveShadow = true;
  g.add(dome);

  const chimney = new THREE.Mesh(chimGeo, mats.clayDark);
  chimney.position.y = 0.5;
  chimney.castShadow = true;
  g.add(chimney);

  const glow = new THREE.Mesh(doorGeo, mats.kilnGlow);
  glow.position.set(0, 0.12, 0.35);
  g.add(glow);

  return g;
}

function buildClayMoundAndBricks(
  mats: SharedPropMaterials,
  bucket: DisposableBucket,
  variant: number
): THREE.Group {
  const g = new THREE.Group();
  const moundGeo = new THREE.DodecahedronGeometry(0.36, 0);
  const brickGeo = new THREE.BoxGeometry(0.24, 0.11, 0.13);
  bucket.geometries.add(moundGeo);
  bucket.geometries.add(brickGeo);

  const mound = new THREE.Mesh(moundGeo, variant % 2 === 0 ? mats.clayBrick : mats.clayDark);
  mound.scale.set(1.2, 0.62, 0.9);
  mound.position.y = 0.14;
  mound.castShadow = true;
  mound.receiveShadow = true;
  g.add(mound);

  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(brickGeo, mats.clayBrick);
    b.position.set(0.24 + (i % 2) * 0.08, 0.06 + Math.floor(i / 2) * 0.11, -0.18 + i * 0.06);
    b.rotation.y = 0.3 * i;
    b.castShadow = true;
    g.add(b);
  }
  return g;
}

function buildFluffySheep(mats: SharedPropMaterials, bucket: DisposableBucket): THREE.Group {
  const g = new THREE.Group();
  const bodyGeo = new THREE.SphereGeometry(0.18, 10, 8);
  const puffGeo = new THREE.SphereGeometry(0.12, 8, 6);
  const headGeo = new THREE.SphereGeometry(0.095, 8, 8);
  const legGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.14, 5);
  bucket.geometries.add(bodyGeo);
  bucket.geometries.add(puffGeo);
  bucket.geometries.add(headGeo);
  bucket.geometries.add(legGeo);

  const body = new THREE.Mesh(bodyGeo, mats.sheepWool);
  body.scale.set(1.25, 0.95, 0.95);
  body.position.y = 0.22;
  body.castShadow = true;
  g.add(body);

  const puff1 = new THREE.Mesh(puffGeo, mats.sheepWool);
  puff1.position.set(-0.08, 0.28, 0.06);
  const puff2 = new THREE.Mesh(puffGeo, mats.sheepWool);
  puff2.position.set(0.08, 0.27, -0.05);
  g.add(puff1, puff2);

  const head = new THREE.Mesh(headGeo, mats.sheepDark);
  head.position.set(0.22, 0.24, 0);
  head.castShadow = true;
  g.add(head);

  const legOffsets: Array<[number, number]> = [
    [-0.1, -0.07],
    [-0.1, 0.07],
    [0.1, -0.07],
    [0.1, 0.07],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, mats.sheepDark);
    leg.position.set(lx, 0.07, lz);
    g.add(leg);
  }

  return g;
}

function buildPastureFence(mats: SharedPropMaterials, bucket: DisposableBucket): THREE.Group {
  const g = new THREE.Group();
  const postGeo = new THREE.BoxGeometry(0.06, 0.26, 0.06);
  const railGeo = new THREE.BoxGeometry(0.95, 0.045, 0.035);
  bucket.geometries.add(postGeo);
  bucket.geometries.add(railGeo);

  for (let i = -1; i <= 1; i++) {
    const post = new THREE.Mesh(postGeo, mats.fenceWood);
    post.position.set(i * 0.44, 0.13, 0);
    post.castShadow = true;
    g.add(post);
  }
  const r1 = new THREE.Mesh(railGeo, mats.fenceWood);
  r1.position.y = 0.19;
  const r2 = new THREE.Mesh(railGeo, mats.fenceWood);
  r2.position.y = 0.1;
  g.add(r1, r2);
  return g;
}

function buildProceduralWindmillBody(
  mats: SharedPropMaterials,
  bucket: DisposableBucket
): THREE.Group {
  const g = new THREE.Group();
  const towerGeo = new THREE.CylinderGeometry(0.24, 0.38, 1.18, 10);
  const roofGeo = new THREE.ConeGeometry(0.32, 0.36, 10);
  bucket.geometries.add(towerGeo);
  bucket.geometries.add(roofGeo);

  const tower = new THREE.Mesh(towerGeo, mats.windmillWall);
  tower.position.y = 0.59;
  tower.castShadow = true;
  tower.receiveShadow = true;
  g.add(tower);

  const roof = new THREE.Mesh(roofGeo, mats.windmillRoof);
  roof.position.y = 1.35;
  roof.castShadow = true;
  g.add(roof);

  return g;
}

function buildWindmillBlades(
  mats: SharedPropMaterials,
  bucket: DisposableBucket
): THREE.Group {
  const rotor = new THREE.Group();
  const hubGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.14, 8);
  hubGeo.rotateX(Math.PI / 2);
  const sparGeo = new THREE.BoxGeometry(0.04, 0.56, 0.03);
  const sailGeo = new THREE.BoxGeometry(0.16, 0.44, 0.015);
  bucket.geometries.add(hubGeo);
  bucket.geometries.add(sparGeo);
  bucket.geometries.add(sailGeo);

  const hub = new THREE.Mesh(hubGeo, mats.fenceWood);
  rotor.add(hub);

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(sparGeo, mats.fenceWood);
    spar.position.y = 0.28;
    const sail = new THREE.Mesh(sailGeo, mats.sailCloth);
    sail.position.set(0.09, 0.32, 0.01);
    sail.castShadow = true;
    arm.add(spar, sail);
    rotor.add(arm);
  }
  return rotor;
}

function buildWheatCluster(
  mats: SharedPropMaterials,
  bucket: DisposableBucket,
  variant: number
): THREE.Group {
  const g = new THREE.Group();
  const sheafGeo = new THREE.ConeGeometry(0.18, 0.48, 6);
  const baleGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.34, 10);
  baleGeo.rotateZ(Math.PI / 2);
  bucket.geometries.add(sheafGeo);
  bucket.geometries.add(baleGeo);

  // Cluster of standing golden wheat sheaves
  const tufts: Array<[number, number, number]> = [
    [0, 0, 1.0],
    [0.2, 0.14, 0.85],
    [-0.18, 0.16, 0.9],
  ];
  for (const [tx, tz, sc] of tufts) {
    const s = new THREE.Mesh(sheafGeo, mats.wheatGold);
    s.position.set(tx, 0.22 * sc, tz);
    s.scale.set(sc, sc, sc);
    s.castShadow = true;
    g.add(s);
  }

  if (variant % 2 === 0) {
    const bale = new THREE.Mesh(baleGeo, mats.wheatGold);
    bale.position.set(0.14, 0.16, -0.2);
    bale.rotation.y = 0.6;
    bale.castShadow = true;
    g.add(bale);
  }
  return g;
}

function buildProceduralMountainPeak(
  mats: SharedPropMaterials,
  bucket: DisposableBucket,
  variant: number
): THREE.Group {
  const g = new THREE.Group();
  const p1Geo = new THREE.ConeGeometry(0.58, 1.32, 6);
  const p2Geo = new THREE.ConeGeometry(0.4, 0.88, 5);
  const snowGeo = new THREE.ConeGeometry(0.24, 0.42, 6);
  bucket.geometries.add(p1Geo);
  bucket.geometries.add(p2Geo);
  bucket.geometries.add(snowGeo);

  const p1 = new THREE.Mesh(p1Geo, mats.basalt);
  p1.position.y = 0.64;
  p1.rotation.y = variant * 0.9;
  p1.castShadow = true;
  p1.receiveShadow = true;
  g.add(p1);

  // Crisp snow-dusted High Atlas peak cap
  const snow = new THREE.Mesh(snowGeo, mats.sheepWool);
  snow.position.y = 1.12;
  snow.rotation.y = variant * 0.9;
  g.add(snow);

  const p2 = new THREE.Mesh(p2Geo, mats.basalt);
  p2.position.set(0.36, 0.42, 0.18);
  p2.rotation.y = variant * 1.4;
  p2.castShadow = true;
  g.add(p2);

  return g;
}

function buildOreCrystalCluster(
  mats: SharedPropMaterials,
  bucket: DisposableBucket,
  variant: number
): THREE.Group {
  const g = new THREE.Group();
  const crysGeo = new THREE.OctahedronGeometry(0.16, 0);
  bucket.geometries.add(crysGeo);

  const m = variant % 2 === 0 ? mats.goldCrystal : mats.copperCrystal;
  const specs = [
    { x: 0, y: 0.22, z: 0, sx: 0.75, sy: 1.85, sz: 0.75, rz: 0.18 },
    { x: 0.16, y: 0.14, z: 0.08, sx: 0.62, sy: 1.35, sz: 0.62, rz: -0.32 },
    { x: -0.14, y: 0.13, z: -0.06, sx: 0.55, sy: 1.2, sz: 0.55, rz: 0.36 },
  ];
  for (const s of specs) {
    const c = new THREE.Mesh(crysGeo, m);
    c.position.set(s.x, s.y, s.z);
    c.scale.set(s.sx, s.sy, s.sz);
    c.rotation.z = s.rz;
    c.castShadow = true;
    g.add(c);
  }
  return g;
}

/* -------------------------------------------------------------------------- */
/*                      6 COASTAL HARBORS & MERCHANT SHIPS                    */
/* -------------------------------------------------------------------------- */

function buildProceduralShip(
  mats: SharedPropMaterials,
  bucket: DisposableBucket,
  accentColor: string
): THREE.Group {
  const g = new THREE.Group();
  const hullGeo = new THREE.BoxGeometry(1.35, 0.32, 0.56);
  const prowGeo = new THREE.ConeGeometry(0.32, 0.52, 4);
  prowGeo.rotateZ(-Math.PI / 2);
  const mastGeo = new THREE.CylinderGeometry(0.035, 0.045, 1.35, 6);
  const sailGeo = new THREE.PlaneGeometry(0.88, 0.78);
  bucket.geometries.add(hullGeo);
  bucket.geometries.add(prowGeo);
  bucket.geometries.add(mastGeo);
  bucket.geometries.add(sailGeo);

  const hull = new THREE.Mesh(hullGeo, mats.shipHull);
  hull.position.y = 0.18;
  hull.castShadow = true;
  g.add(hull);

  const prow = new THREE.Mesh(prowGeo, mats.shipHull);
  prow.position.set(0.86, 0.22, 0);
  prow.castShadow = true;
  g.add(prow);

  const mast = new THREE.Mesh(mastGeo, mats.dockWood);
  mast.position.set(0.06, 0.85, 0);
  mast.castShadow = true;
  g.add(mast);

  const sailMat = new THREE.MeshStandardMaterial({
    color: "#fffbeb",
    emissive: accentColor,
    emissiveIntensity: 0.08,
    roughness: 0.75,
    side: THREE.DoubleSide,
  });
  bucket.materials.add(sailMat);

  const sail = new THREE.Mesh(sailGeo, sailMat);
  sail.position.set(0.08, 0.96, 0.14);
  sail.rotation.y = 0.15;
  sail.castShadow = true;
  g.add(sail);

  return g;
}

function buildCoastalHarbors(
  ports: QafilaPort[],
  vertices: QafilaVertex[],
  parent: THREE.Group,
  assets: QafilaAssetMap,
  mats: SharedPropMaterials,
  bucket: DisposableBucket,
  bobbingShips: HexArchipelagoHandle["bobbingShips"],
  wavingFlags: HexArchipelagoHandle["wavingFlags"],
  sockets: PropUpgradeSocket[]
): void {
  const pierDeckGeo = new THREE.BoxGeometry(1.15, 0.12, 1.55);
  const pilingGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.9, 7);
  const plankGeo = new THREE.BoxGeometry(0.28, 0.08, 1.0);
  const postGeo = new THREE.CylinderGeometry(0.035, 0.04, 0.85, 6);
  const lanternBulbGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const pennantGeo = new THREE.PlaneGeometry(0.46, 0.24);
  pennantGeo.translate(0.23, 0, 0);
  bucket.geometries.add(pierDeckGeo);
  bucket.geometries.add(pilingGeo);
  bucket.geometries.add(plankGeo);
  bucket.geometries.add(postGeo);
  bucket.geometries.add(lanternBulbGeo);
  bucket.geometries.add(pennantGeo);

  ports.forEach((port, idx) => {
    const outAngle = Math.atan2(port.outX, port.outZ);
    const accent =
      port.kind === "ANY_3_1"
        ? "#fbbf24"
        : RESOURCE_META[port.kind as QafilaResource].accentColor;

    // Pier deck anchored at (port.x, 0.16, port.z) facing outward into the sea
    const pierGroup = new THREE.Group();
    pierGroup.position.set(port.x, 0.16, port.z);
    pierGroup.rotation.y = outAngle;

    const deck = new THREE.Mesh(pierDeckGeo, mats.dockWood);
    deck.castShadow = true;
    deck.receiveShadow = true;
    pierGroup.add(deck);

    // 4 wooden support pilings plunging into the turquoise lagoon
    const pilings: Array<[number, number]> = [
      [-0.46, -0.58],
      [0.46, -0.58],
      [-0.46, 0.58],
      [0.46, 0.58],
    ];
    for (const [px, pz] of pilings) {
      const p = new THREE.Mesh(pilingGeo, mats.trunk);
      p.position.set(px, -0.38, pz);
      pierGroup.add(p);
    }

    // Glowing brass harbor lantern at corner of pier (upgrades to lantern.glb!)
    addUpgradeableProp(
      pierGroup,
      -0.44,
      0.06,
      0.52,
      0,
      "lantern",
      0.34,
      0.92,
      assets,
      () => {
        const g = new THREE.Group();
        const lanternPost = new THREE.Mesh(postGeo, mats.brass);
        lanternPost.position.y = 0.42;
        const lanternBulb = new THREE.Mesh(lanternBulbGeo, mats.lanternGlow);
        lanternBulb.position.y = 0.84;
        g.add(lanternPost, lanternBulb);
        return g;
      },
      sockets
    );
    const warmBeacon = new THREE.Mesh(lanternBulbGeo, mats.lanternGlow);
    warmBeacon.scale.setScalar(0.75);
    warmBeacon.position.set(-0.44, 0.78, 0.52);
    pierGroup.add(warmBeacon);

    // Waving harbor trade flag on opposite corner
    const flagPost = new THREE.Mesh(postGeo, mats.dockWood);
    flagPost.position.set(0.44, 0.45, 0.52);
    pierGroup.add(flagPost);

    const flagMat = new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 0.25,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });
    bucket.materials.add(flagMat);
    const pennant = new THREE.Mesh(pennantGeo, flagMat);
    pennant.position.set(0.44, 0.75, 0.52);
    pierGroup.add(pennant);
    wavingFlags.push({ obj: pennant, phase: idx * 1.1, baseRotY: 0 });

    parent.add(pierGroup);

    // Connecting boardwalk planks from the pier to BOTH unlocked coastal vertices
    for (const vid of port.vertexIds) {
      const v = vertices[vid];
      if (!v) continue;
      const dx = port.x - v.x;
      const dz = port.z - v.z;
      const len = Math.hypot(dx, dz);
      const midX = (port.x + v.x) * 0.5;
      const midZ = (port.z + v.z) * 0.5;
      const plank = new THREE.Mesh(plankGeo, mats.dockWood);
      plank.scale.set(1, 1, Math.max(0.4, len * 0.92));
      plank.position.set(midX, 0.24, midZ);
      plank.rotation.y = Math.atan2(dx, dz);
      plank.castShadow = true;
      plank.receiveShadow = true;
      parent.add(plank);
    }

    // Bobbing merchant ship anchored just outside the pier
    const shipX = port.x + port.outX * 1.38;
    const shipZ = port.z + port.outZ * 1.38;
    const shipRotY = outAngle + Math.PI * 0.5;
    const shipKey: QafilaModelKey = idx % 2 === 0 ? "shipLarge" : "shipMedium";
    const shipWrap = addUpgradeableProp(
      parent,
      shipX,
      -0.28,
      shipZ,
      shipRotY,
      shipKey,
      1.95,
      2.15,
      assets,
      () => buildProceduralShip(mats, bucket, accent),
      sockets
    );
    bobbingShips.push({
      obj: shipWrap,
      baseY: -0.28,
      phase: idx * 1.05,
      baseRotY: 0,
    });

    // Crisp floating Harbor Badge Sprite above the pier (larger for mobile portrait readability)
    const badgeTex = createHarborBadgeTexture(port, bucket);
    const badgeMat = new THREE.SpriteMaterial({
      map: badgeTex,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    bucket.materials.add(badgeMat);
    const badge = new THREE.Sprite(badgeMat);
    badge.position.set(port.x + port.outX * 0.25, 1.72, port.z + port.outZ * 0.25);
    badge.scale.set(2.15, 1.2, 1);
    parent.add(badge);
  });
}

/* -------------------------------------------------------------------------- */
/*       SURROUNDING MOROCCAN ATLAS WORLD (PEAKS, ISLETS, CLOUDS, BIRDS)      */
/* -------------------------------------------------------------------------- */

function buildProceduralCloud(bucket: DisposableBucket): THREE.Group {
  const g = new THREE.Group();
  const puffGeo = new THREE.SphereGeometry(0.95, 10, 8);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: "#fff4e6",
    emissive: "#f59e0b",
    emissiveIntensity: 0.08,
    roughness: 0.95,
    transparent: true,
    opacity: 0.88,
  });
  bucket.geometries.add(puffGeo);
  bucket.materials.add(cloudMat);

  const puffs: Array<[number, number, number, number]> = [
    [0, 0.2, 0, 1.15],
    [-1.05, 0.0, 0.15, 0.88],
    [1.08, 0.05, -0.1, 0.92],
    [0.35, 0.38, 0.45, 0.72],
  ];
  for (const [x, y, z, s] of puffs) {
    const m = new THREE.Mesh(puffGeo, cloudMat);
    m.position.set(x, y, z);
    m.scale.set(s * 1.2, s * 0.65, s * 0.9);
    g.add(m);
  }
  return g;
}

function buildSurroundingAtlasWorld(
  parent: THREE.Group,
  assets: QafilaAssetMap,
  mats: SharedPropMaterials,
  bucket: DisposableBucket,
  driftingClouds: HexArchipelagoHandle["driftingClouds"],
  circlingBirds: HexArchipelagoHandle["circlingBirds"],
  sockets: PropUpgradeSocket[]
): void {
  // 1. Distant Atlas Mountain Silhouettes framing the sunset horizon (very cheap low-poly cones)
  const mtnGeo = new THREE.ConeGeometry(6.2, 10.5, 6);
  const mtnSnowGeo = new THREE.ConeGeometry(2.3, 3.4, 6);
  const mtnMat = new THREE.MeshStandardMaterial({
    color: "#6b4752",
    roughness: 0.95,
    metalness: 0.02,
  });
  const mtnMatFar = new THREE.MeshStandardMaterial({
    color: "#523b56",
    roughness: 0.96,
    metalness: 0.02,
  });
  const mtnSnowMat = new THREE.MeshStandardMaterial({
    color: "#fde8d7",
    roughness: 0.88,
  });
  bucket.geometries.add(mtnGeo);
  bucket.geometries.add(mtnSnowGeo);
  bucket.materials.add(mtnMat);
  bucket.materials.add(mtnMatFar);
  bucket.materials.add(mtnSnowMat);

  const mountainCount = 16;
  for (let i = 0; i < mountainCount; i++) {
    const angle = (i / mountainCount) * Math.PI * 2 + hashSeed(i * 19) * 0.24;
    const dist = 37 + hashSeed(i * 41) * 12;
    const scaleH = 0.75 + hashSeed(i * 29) * 1.15;
    const scaleW = 0.9 + hashSeed(i * 53) * 0.85;

    const peakGroup = new THREE.Group();
    peakGroup.position.set(Math.cos(angle) * dist, -0.6, Math.sin(angle) * dist);
    peakGroup.rotation.y = angle + i;

    const peak = new THREE.Mesh(mtnGeo, i % 2 === 0 ? mtnMat : mtnMatFar);
    peak.scale.set(scaleW, scaleH, scaleW);
    peak.position.y = (10.5 * scaleH) * 0.44;
    peakGroup.add(peak);

    if (scaleH > 1.25) {
      const cap = new THREE.Mesh(mtnSnowGeo, mtnSnowMat);
      cap.scale.set(scaleW * 0.98, scaleH * 0.96, scaleW * 0.98);
      cap.position.y = 10.5 * scaleH * 0.78;
      peakGroup.add(cap);
    }

    parent.add(peakGroup);
  }

  // 2. Decorative coastal palm islets & sea rocks scattered around the turquoise lagoon
  const isletSandGeo = new THREE.CylinderGeometry(1.15, 1.85, 0.52, 9);
  const seaRockGeo = new THREE.DodecahedronGeometry(0.68, 0);
  bucket.geometries.add(isletSandGeo);
  bucket.geometries.add(seaRockGeo);

  const isletSpecs = [
    { angle: 0.42, dist: 18.2, scale: 1.15, palm: true },
    { angle: 1.65, dist: 19.6, scale: 0.95, palm: true },
    { angle: 2.78, dist: 17.8, scale: 1.25, palm: true },
    { angle: 3.92, dist: 20.4, scale: 1.0, palm: false },
    { angle: 5.05, dist: 18.8, scale: 1.12, palm: true },
    { angle: 5.88, dist: 21.5, scale: 0.85, palm: false },
  ];

  isletSpecs.forEach((sp, idx) => {
    const ix = Math.cos(sp.angle) * sp.dist;
    const iz = Math.sin(sp.angle) * sp.dist;
    const isl = new THREE.Group();
    isl.position.set(ix, -0.28, iz);
    isl.scale.setScalar(sp.scale);

    const sand = new THREE.Mesh(isletSandGeo, mats.sandDune);
    sand.position.y = 0.08;
    sand.receiveShadow = true;
    isl.add(sand);

    const rock = new THREE.Mesh(seaRockGeo, mats.basalt);
    rock.position.set(-0.55, 0.25, 0.35);
    rock.scale.set(1.1, 0.72, 0.9);
    rock.rotation.y = idx * 1.1;
    isl.add(rock);

    if (sp.palm) {
      addUpgradeableProp(
        isl,
        0.25,
        0.3,
        -0.18,
        sp.angle + idx,
        idx % 2 === 0 ? "palmBend" : "palmStraight",
        1.15,
        1.9,
        assets,
        () => buildProceduralCedar(mats, bucket, true),
        sockets
      );
    }

    parent.add(isl);
  });

  // 3. Drifting fluffy 3D clouds high outside the archipelago perimeter (never block taps)
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2 + 0.3;
    const radius = 21 + (i % 3) * 5.2;
    const baseY = 8.8 + (i % 3) * 1.8;
    const cloudWrap = addUpgradeableProp(
      parent,
      Math.cos(angle) * radius,
      baseY,
      Math.sin(angle) * radius,
      angle,
      "cloud",
      3.8 + (i % 2) * 1.2,
      2.2,
      assets,
      () => buildProceduralCloud(bucket),
      sockets
    );
    driftingClouds.push({
      obj: cloudWrap,
      angle,
      radius,
      speed: 0.018 + (i % 3) * 0.006,
      baseY,
      phase: i * 1.4,
    });
  }

  // 4. Graceful circling seabirds gliding over the outer turquoise lagoon
  const wingGeo = new THREE.BoxGeometry(0.46, 0.03, 0.14);
  wingGeo.translate(0.23, 0, 0);
  const birdMat = new THREE.MeshStandardMaterial({
    color: "#fffbeb",
    emissive: "#fde68a",
    emissiveIntensity: 0.18,
    roughness: 0.6,
  });
  bucket.geometries.add(wingGeo);
  bucket.materials.add(birdMat);

  for (let i = 0; i < 4; i++) {
    const birdGroup = new THREE.Group();
    const leftWing = new THREE.Mesh(wingGeo, birdMat);
    const rightWing = new THREE.Mesh(wingGeo, birdMat);
    rightWing.scale.x = -1;
    birdGroup.add(leftWing, rightWing);

    const angle = (i / 4) * Math.PI * 2 + 0.5;
    const radius = 14.5 + (i % 2) * 3.8;
    const baseY = 5.6 + (i % 3) * 0.9;
    birdGroup.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    parent.add(birdGroup);

    circlingBirds.push({
      obj: birdGroup,
      leftWing,
      rightWing,
      angle,
      radius,
      speed: 0.22 + (i % 2) * 0.06,
      baseY,
      phase: i * 1.9,
    });
  }
}

/* -------------------------------------------------------------------------- */
/*                     PLAYER 3D PIECES & DESERT BANDIT                       */
/* -------------------------------------------------------------------------- */

function isLightPlayerColor(colorHex: string): boolean {
  const c = new THREE.Color(colorHex);
  const luma = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  return luma > 0.72;
}

/**
 * High-contrast, solid player-colored Moroccan Caravan Road segment with crisp dark outline base
 * so connected routes & Longest Road read effortlessly on mobile portrait screens.
 */
export function buildCaravanRoadMesh(
  edge: QafilaEdge,
  colorHex: string
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(edge.x, 0.54, edge.z);
  g.rotation.y = -edge.angle;

  const isLight = isLightPlayerColor(colorHex);

  const outlineMat = new THREE.MeshStandardMaterial({
    color: "#0f172a",
    roughness: 0.78,
    metalness: 0.18,
  });
  const playerMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: isLight ? 0.22 : 0.36,
    roughness: 0.3,
    metalness: 0.16,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isLight ? "#1e293b" : "#fffbeb",
    emissive: isLight ? "#0f172a" : "#fde68a",
    emissiveIntensity: isLight ? 0.05 : 0.28,
    roughness: 0.35,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: "#fef08a",
    emissive: "#f59e0b",
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });

  // Grounded dark obsidian stone skirt (extends down so roads sit flush across any hex height)
  const baseGeo = new THREE.BoxGeometry(1.78, 0.26, 0.52);
  const base = new THREE.Mesh(baseGeo, outlineMat);
  base.position.y = -0.02;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Bold solid player-colored road beam — unmistakable even from full-island mobile overview!
  const deckGeo = new THREE.BoxGeometry(1.66, 0.22, 0.38);
  const deck = new THREE.Mesh(deckGeo, playerMat);
  deck.position.y = 0.12;
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  // Crisp center runner stripe for extra readability
  const stripeGeo = new THREE.BoxGeometry(1.42, 0.04, 0.1);
  const stripe = new THREE.Mesh(stripeGeo, accentMat);
  stripe.position.y = 0.24;
  g.add(stripe);

  // Mini glowing trail lanterns at both ends
  const postGeo = new THREE.CylinderGeometry(0.03, 0.035, 0.24, 6);
  const bulbGeo = new THREE.SphereGeometry(0.065, 8, 8);
  for (const dir of [-0.66, 0.66]) {
    const post = new THREE.Mesh(postGeo, outlineMat);
    post.position.set(dir, 0.26, 0.18);
    const bulb = new THREE.Mesh(bulbGeo, lanternMat);
    bulb.position.set(dir, 0.4, 0.18);
    g.add(post, bulb);
  }

  return g;
}

/**
 * Player Village (دوار): ~35% larger, unmistakable Moroccan Riad house with bold player-colored
 * base collar, solid player-colored dome roof & parapet, whitewashed walls, and large waving flag!
 */
export function buildPlayerVillageMesh(
  colorHex: string,
  _assets: QafilaAssetMap
): THREE.Group {
  const g = new THREE.Group();
  const isLight = isLightPlayerColor(colorHex);

  const playerMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: isLight ? 0.24 : 0.38,
    roughness: 0.28,
    metalness: 0.18,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: isLight ? "#e2e8f0" : "#fffaf0",
    roughness: 0.72,
    metalness: 0.04,
  });
  const outlineMat = new THREE.MeshStandardMaterial({
    color: "#0f172a",
    roughness: 0.72,
    metalness: 0.2,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: "#fbbf24",
    emissive: "#b45309",
    emissiveIntensity: 0.28,
    roughness: 0.22,
    metalness: 0.85,
  });
  const doorGlowMat = new THREE.MeshStandardMaterial({
    color: "#fef08a",
    emissive: "#f59e0b",
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  // Grounded stone foundation skirt extending down so it never floats on sloped/elevated hexes
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.74, 0.34, 16), outlineMat);
  skirt.position.y = -0.02;
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  g.add(skirt);

  // Thick vivid player-colored token base collar (instantly visible from Top-Down & 3D!)
  const colorPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.68, 0.14, 16), playerMat);
  colorPlinth.position.y = 0.2;
  colorPlinth.castShadow = true;
  g.add(colorPlinth);

  // Dark contrast trim ring around the collar so even Pearl White pops sharply
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.67, 0.055, 8, 22), outlineMat);
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = 0.24;
  g.add(rimRing);

  // Sculpted Moroccan Riad house body (crisp whitewashed plaster walls)
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.56, 0.8), wallMat);
  body.position.y = 0.54;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Warm glowing arched doorways on front & back
  const doorGeo = new THREE.BoxGeometry(0.22, 0.32, 0.06);
  for (const dz of [0.4, -0.4]) {
    const door = new THREE.Mesh(doorGeo, doorGlowMat);
    door.position.set(0, 0.44, dz);
    g.add(door);
  }

  // Bold player-colored rooftop parapet + corner crenellations
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.9), playerMat);
  parapet.position.y = 0.87;
  parapet.castShadow = true;
  g.add(parapet);

  const merlonGeo = new THREE.BoxGeometry(0.16, 0.14, 0.16);
  const corners: Array<[number, number]> = [
    [-0.36, -0.36],
    [0.36, -0.36],
    [-0.36, 0.36],
    [0.36, 0.36],
  ];
  for (const [cx, cz] of corners) {
    const m = new THREE.Mesh(merlonGeo, isLight ? outlineMat : playerMat);
    m.position.set(cx, 0.99, cz);
    g.add(m);
  }

  // Prominent solid player-colored Moroccan Riad Dome covering the roof!
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    playerMat
  );
  dome.position.y = 0.92;
  dome.castShadow = true;
  g.add(dome);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), goldMat);
  finial.position.y = 1.32;
  g.add(finial);

  // Tall bold player-colored banner flag for instant ownership ID at any zoom
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.92, 6), goldMat);
  pole.position.set(0.36, 1.08, 0.34);
  g.add(pole);

  const flagGeo = new THREE.PlaneGeometry(0.56, 0.32);
  flagGeo.translate(0.28, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: isLight ? 0.25 : 0.48,
    roughness: 0.32,
    side: THREE.DoubleSide,
  });
  const flag = new THREE.Mesh(flagGeo, flagMat);
  flag.position.set(0.36, 1.36, 0.34);
  g.add(flag);

  return g;
}

/**
 * Upgraded Royal Kasbah (قصبة): Grand fortified Moroccan citadel (~40% larger & much taller than Village!)
 * with 4 player-capped corner towers, a large PLAYER-COLORED glazed dome (crowned with gold crescent),
 * glowing arch windows, dark contrast terrace, and tall royal pennant!
 */
export function buildPlayerKasbahMesh(
  colorHex: string,
  _assets: QafilaAssetMap
): THREE.Group {
  const g = new THREE.Group();
  const isLight = isLightPlayerColor(colorHex);

  const playerMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: isLight ? 0.26 : 0.42,
    roughness: 0.26,
    metalness: 0.22,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: isLight ? "#e2e8f0" : "#f7e7cc",
    roughness: 0.7,
    metalness: 0.06,
  });
  const outlineMat = new THREE.MeshStandardMaterial({
    color: "#0f172a",
    roughness: 0.72,
    metalness: 0.22,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: "#fbbf24",
    emissive: "#b45309",
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.9,
  });
  const windowGlow = new THREE.MeshStandardMaterial({
    color: "#fef08a",
    emissive: "#f59e0b",
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  // Grand grounded octagonal royal foundation skirt
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.92, 0.38, 8), outlineMat);
  skirt.position.y = 0.0;
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  g.add(skirt);

  // Wide vivid player-colored royal base collar
  const royalPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.86, 0.18, 8), playerMat);
  royalPlinth.position.y = 0.26;
  royalPlinth.castShadow = true;
  g.add(royalPlinth);

  const rimBand = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.065, 10, 24), outlineMat);
  rimBand.rotation.x = Math.PI / 2;
  rimBand.position.y = 0.32;
  g.add(rimBand);

  // Main fortified Kasbah citadel keep (tall & commanding silhouette!)
  const keep = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.32, 0.96), stoneMat);
  keep.position.y = 1.0;
  keep.castShadow = true;
  keep.receiveShadow = true;
  g.add(keep);

  // Mid-height player-colored royal sash band around the fortress
  const sash = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.18, 1.04), playerMat);
  sash.position.y = 1.62;
  sash.castShadow = true;
  g.add(sash);

  // 4 tall corner bastion turrets capped with bright player-colored roofs
  const turretGeo = new THREE.CylinderGeometry(0.18, 0.22, 1.48, 8);
  const capGeo = new THREE.ConeGeometry(0.24, 0.34, 8);
  const offsets: Array<[number, number]> = [
    [-0.44, -0.44],
    [0.44, -0.44],
    [-0.44, 0.44],
    [0.44, 0.44],
  ];
  for (const [tx, tz] of offsets) {
    const t = new THREE.Mesh(turretGeo, stoneMat);
    t.position.set(tx, 1.06, tz);
    t.castShadow = true;
    g.add(t);

    const cap = new THREE.Mesh(capGeo, playerMat);
    cap.position.set(tx, 1.96, tz);
    cap.castShadow = true;
    g.add(cap);
  }

  // Warm glowing Moroccan arch windows on all 4 sides
  const winGeo = new THREE.BoxGeometry(0.22, 0.34, 0.06);
  const winPositions: Array<[number, number, number]> = [
    [0, 1.02, 0.5],
    [0, 1.02, -0.5],
    [0.5, 1.02, 0],
    [-0.5, 1.02, 0],
  ];
  winPositions.forEach(([wx, wy, wz], idx) => {
    const w = new THREE.Mesh(winGeo, windowGlow);
    w.position.set(wx, wy, wz);
    if (idx >= 2) w.rotation.y = Math.PI / 2;
    g.add(w);
  });

  // Grand PLAYER-COLORED Glazed Moroccan Dome (NOT generic gold — so owner color is 100% instant!)
  const crownDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.46, 0.22, 16),
    isLight ? outlineMat : goldMat
  );
  crownDrum.position.y = 1.78;
  g.add(crownDrum);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.64),
    playerMat
  );
  dome.position.y = 1.88;
  dome.castShadow = true;
  g.add(dome);

  // Gleaming golden royal spire crowning the player-colored dome
  const spireBase = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), goldMat);
  spireBase.position.y = 2.36;
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.34, 8), goldMat);
  spire.position.y = 2.58;
  g.add(spireBase, spire);

  // Tall waving royal pennant
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.05, 6), goldMat);
  pole.position.set(0.46, 2.02, 0.42);
  g.add(pole);

  const flagGeo = new THREE.PlaneGeometry(0.72, 0.4);
  flagGeo.translate(0.36, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: isLight ? 0.26 : 0.5,
    roughness: 0.3,
    side: THREE.DoubleSide,
  });
  const pennant = new THREE.Mesh(flagGeo, flagMat);
  pennant.position.set(0.46, 2.36, 0.42);
  g.add(pennant);

  return g;
}

export interface BanditHandle {
  group: THREE.Group;
  body: THREE.Group;
  dangerRing: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
}

/**
 * Dramatic dark-cloaked Desert Bandit Raider + pulsing crimson danger halo!
 */
export function buildDesertBandit(bucket: DisposableBucket): BanditHandle {
  const group = new THREE.Group();
  const body = new THREE.Group();

  const cloakMat = new THREE.MeshStandardMaterial({
    color: "#18181b",
    roughness: 0.72,
    metalness: 0.18,
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: "#991b1b",
    emissive: "#7f1d1d",
    emissiveIntensity: 0.45,
    roughness: 0.55,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: "#fbbf24",
    emissive: "#b45309",
    emissiveIntensity: 0.3,
    roughness: 0.25,
    metalness: 0.85,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: "#fca5a5",
    emissive: "#ef4444",
    emissiveIntensity: 2.0,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: "#ef4444",
    emissive: "#dc2626",
    emissiveIntensity: 1.15,
    roughness: 0.3,
    transparent: true,
    opacity: 0.88,
  });

  bucket.materials.add(cloakMat);
  bucket.materials.add(scarfMat);
  bucket.materials.add(goldMat);
  bucket.materials.add(eyeMat);
  bucket.materials.add(ringMat);

  // Flowing dark nomad robe
  const robeGeo = new THREE.ConeGeometry(0.46, 1.15, 12);
  const shoulderGeo = new THREE.SphereGeometry(0.3, 12, 10);
  const headGeo = new THREE.SphereGeometry(0.21, 12, 10);
  const turbanGeo = new THREE.TorusGeometry(0.21, 0.085, 8, 16);
  const bladeGeo = new THREE.BoxGeometry(0.06, 0.58, 0.03);
  const eyeGeo = new THREE.SphereGeometry(0.035, 6, 6);
  const ringGeo = new THREE.TorusGeometry(0.86, 0.07, 10, 32);
  ringGeo.rotateX(Math.PI / 2);

  [robeGeo, shoulderGeo, headGeo, turbanGeo, bladeGeo, eyeGeo, ringGeo].forEach((geo) =>
    bucket.geometries.add(geo)
  );

  const robe = new THREE.Mesh(robeGeo, cloakMat);
  robe.position.y = 0.62;
  robe.castShadow = true;
  body.add(robe);

  const shoulders = new THREE.Mesh(shoulderGeo, scarfMat);
  shoulders.scale.set(1.1, 0.65, 0.9);
  shoulders.position.y = 1.06;
  shoulders.castShadow = true;
  body.add(shoulders);

  const head = new THREE.Mesh(headGeo, cloakMat);
  head.position.y = 1.32;
  head.castShadow = true;
  body.add(head);

  const turban = new THREE.Mesh(turbanGeo, scarfMat);
  turban.rotation.x = Math.PI * 0.48;
  turban.position.y = 1.43;
  turban.castShadow = true;
  body.add(turban);

  // Glowing menacing eyes beneath hood
  const e1 = new THREE.Mesh(eyeGeo, eyeMat);
  e1.position.set(-0.07, 1.32, 0.18);
  const e2 = new THREE.Mesh(eyeGeo, eyeMat);
  e2.position.set(0.07, 1.32, 0.18);
  body.add(e1, e2);

  // Curved golden scimitar at side
  const blade = new THREE.Mesh(bladeGeo, goldMat);
  blade.position.set(0.36, 0.85, 0.14);
  blade.rotation.z = -0.35;
  blade.castShadow = true;
  body.add(blade);

  group.add(body);

  // Pulsing crimson danger ring beneath the Bandit
  const dangerRing = new THREE.Mesh(ringGeo, ringMat);
  dangerRing.position.y = 0.08;
  group.add(dangerRing);

  return { group, body, dangerRing, ringMat };
}

/* -------------------------------------------------------------------------- */
/*                           ANIMATED 3D DICE RIG                             */
/* -------------------------------------------------------------------------- */

const DIE_FACE_UP_QUATERNIONS: Record<number, THREE.Quaternion> = {
  1: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)),
  2: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)),
  3: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)),
  4: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2)),
  5: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
  6: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0)),
};

const UP_AXIS = new THREE.Vector3(0, 1, 0);

export interface QafilaDiceRig {
  group: THREE.Group;
  toss: (d1: number, d2: number) => void;
  update: (dt: number) => void;
}

/**
 * Two larger, mobile-readable 3D ivory-and-gold dice that tumble cleanly over the board center (~1.2s),
 * land face-up on exact [d1, d2] above a golden halo tray for ~2.4s, and fade smoothly out.
 */
export function createQafilaDiceRig(bucket: DisposableBucket): QafilaDiceRig {
  const group = new THREE.Group();
  group.visible = false;

  // BoxGeometry material order: [+X (3), -X (4), +Y (1), -Y (6), +Z (2), -Z (5)]
  const faceValues = [3, 4, 1, 6, 2, 5];
  const makeDieMaterials = () =>
    faceValues.map((v) => {
      const mat = new THREE.MeshStandardMaterial({
        map: createDieFaceTexture(v, bucket),
        roughness: 0.22,
        metalness: 0.1,
        transparent: true,
        opacity: 1,
      });
      bucket.materials.add(mat);
      return mat;
    });

  const dieGeo = new THREE.BoxGeometry(1.56, 1.56, 1.56);
  bucket.geometries.add(dieGeo);

  const mats1 = makeDieMaterials();
  const mats2 = makeDieMaterials();

  const die1 = new THREE.Mesh(dieGeo, mats1);
  const die2 = new THREE.Mesh(dieGeo, mats2);
  die1.castShadow = true;
  die2.castShadow = true;

  // Crisp dark shadow backdrop + golden aura ring beneath each die so faces pop on mobile portrait
  const discGeo = new THREE.CircleGeometry(1.18, 28);
  discGeo.rotateX(-Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({
    color: "#090f1d",
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const auraGeo = new THREE.RingGeometry(1.05, 1.38, 28);
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = new THREE.MeshBasicMaterial({
    color: "#fbbf24",
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  bucket.geometries.add(discGeo);
  bucket.geometries.add(auraGeo);
  bucket.materials.add(discMat);
  bucket.materials.add(auraMat);

  const shadow1 = new THREE.Mesh(discGeo, discMat);
  const shadow2 = new THREE.Mesh(discGeo, discMat);
  const aura1 = new THREE.Mesh(auraGeo, auraMat);
  const aura2 = new THREE.Mesh(auraGeo, auraMat);
  shadow1.position.y = 2.32;
  shadow2.position.y = 2.32;
  aura1.position.y = 2.34;
  aura2.position.y = 2.34;

  group.add(die1, die2, shadow1, shadow2, aura1, aura2);

  let active = false;
  let elapsed = 0;
  const TUMBLE_DUR = 1.22;
  const HOLD_DUR = 2.4;
  const FADE_DUR = 0.45;
  const TOTAL_DUR = TUMBLE_DUR + HOLD_DUR + FADE_DUR;

  const targetQuat1 = new THREE.Quaternion();
  const targetQuat2 = new THREE.Quaternion();
  const spinQuat = new THREE.Quaternion();
  const spinAxis1 = new THREE.Vector3(1, 0.7, 0.4).normalize();
  const spinAxis2 = new THREE.Vector3(-0.6, 0.9, 1).normalize();

  function setDiceOpacity(alpha: number) {
    for (const m of mats1) m.opacity = alpha;
    for (const m of mats2) m.opacity = alpha;
    discMat.opacity = alpha * 0.55;
    auraMat.opacity = alpha * 0.65;
  }

  function toss(d1: number, d2: number) {
    const v1 = Math.max(1, Math.min(6, Math.round(d1)));
    const v2 = Math.max(1, Math.min(6, Math.round(d2)));
    active = true;
    elapsed = 0;
    group.visible = true;
    setDiceOpacity(1);

    const yaw1 = (Math.random() - 0.5) * 0.5;
    const yaw2 = (Math.random() - 0.5) * 0.5;
    targetQuat1
      .setFromAxisAngle(UP_AXIS, yaw1)
      .multiply(DIE_FACE_UP_QUATERNIONS[v1]);
    targetQuat2
      .setFromAxisAngle(UP_AXIS, yaw2)
      .multiply(DIE_FACE_UP_QUATERNIONS[v2]);
  }

  function update(dt: number) {
    if (!active) return;
    elapsed += dt;
    if (elapsed >= TOTAL_DUR) {
      active = false;
      group.visible = false;
      return;
    }

    const landY = 3.2;

    if (elapsed < TUMBLE_DUR) {
      const t = elapsed / TUMBLE_DUR;
      const easeOut = 1 - Math.pow(1 - t, 3);
      // Satisfying 2-bounce physical arc over board center
      const arc1 = Math.abs(Math.sin(t * Math.PI * 2.0)) * Math.pow(1 - t, 1.35) * 5.2;
      const arc2 = Math.abs(Math.sin(t * Math.PI * 2.0 + 0.38)) * Math.pow(1 - t, 1.35) * 5.5;

      die1.position.set(-3.4 + easeOut * 2.1, landY + arc1, 1.6 - easeOut * 1.55);
      die2.position.set(3.4 - easeOut * 2.1, landY + arc2, -1.4 + easeOut * 1.45);

      const spinAngle = (1 - easeOut) * Math.PI * 6.0;
      spinQuat.setFromAxisAngle(spinAxis1, spinAngle);
      die1.quaternion.copy(targetQuat1).multiply(spinQuat);

      spinQuat.setFromAxisAngle(spinAxis2, spinAngle * 1.12);
      die2.quaternion.copy(targetQuat2).multiply(spinQuat);

      const scale = 0.78 + easeOut * 0.28;
      die1.scale.setScalar(scale);
      die2.scale.setScalar(scale);

      shadow1.position.set(die1.position.x, 2.32, die1.position.z);
      shadow2.position.set(die2.position.x, 2.32, die2.position.z);
      aura1.position.set(die1.position.x, 2.34, die1.position.z);
      aura2.position.set(die2.position.x, 2.34, die2.position.z);
      const auraSc = 0.45 + easeOut * 0.55;
      shadow1.scale.setScalar(auraSc);
      shadow2.scale.setScalar(auraSc);
      aura1.scale.setScalar(auraSc);
      aura2.scale.setScalar(auraSc);
    } else if (elapsed < TUMBLE_DUR + HOLD_DUR) {
      const holdT = (elapsed - TUMBLE_DUR) / HOLD_DUR;
      const gentleFloat = Math.sin(holdT * Math.PI * 3.5) * 0.07;
      die1.position.set(-1.3, landY + gentleFloat, 0.05);
      die2.position.set(1.3, landY - gentleFloat * 0.8, 0.05);
      die1.quaternion.copy(targetQuat1);
      die2.quaternion.copy(targetQuat2);
      die1.scale.setScalar(1.06);
      die2.scale.setScalar(1.06);
      shadow1.position.set(-1.3, 2.32, 0.05);
      shadow2.position.set(1.3, 2.32, 0.05);
      aura1.position.set(-1.3, 2.34, 0.05);
      aura2.position.set(1.3, 2.34, 0.05);
      shadow1.scale.setScalar(1);
      shadow2.scale.setScalar(1);
      aura1.scale.setScalar(1 + Math.sin(holdT * Math.PI * 4) * 0.05);
      aura2.scale.setScalar(1 + Math.sin(holdT * Math.PI * 4) * 0.05);
      setDiceOpacity(1);
    } else {
      const fadeT = (elapsed - TUMBLE_DUR - HOLD_DUR) / FADE_DUR;
      const alpha = Math.max(0, 1 - fadeT);
      die1.position.y = landY + fadeT * 0.9;
      die2.position.y = landY + fadeT * 0.9;
      die1.scale.setScalar(1.06 * (1 - fadeT * 0.3));
      die2.scale.setScalar(1.06 * (1 - fadeT * 0.3));
      setDiceOpacity(alpha);
    }
  }

  return { group, toss, update };
}

/* -------------------------------------------------------------------------- */
/*          SOURCE->BUILDING HARVEST POPUPS, ORBS & TAP RIPPLES               */
/* -------------------------------------------------------------------------- */

interface RisingOrb {
  mesh: THREE.Mesh;
  sprite: THREE.Sprite;
  mat: THREE.MeshStandardMaterial;
  spriteMat: THREE.SpriteMaterial;
  startX: number;
  startZ: number;
  driftX: number;
  driftZ: number;
  age: number;
  duration: number;
  phase: number;
}

interface FloatingHarvestPopup {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  age: number;
  duration: number;
  baseScaleX: number;
  baseScaleY: number;
}

interface TapRipple {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
}

export interface QafilaFxSystem {
  group: THREE.Group;
  spawnHarvestOrbs: (x: number, z: number, terrain: QafilaTerrain, count?: number) => void;
  spawnHarvestPopup: (
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
    resource: QafilaResource,
    amount: number,
    playerColorHex: string,
    delaySec?: number
  ) => void;
  spawnBlockedPopup: (x: number, z: number) => void;
  spawnTapRipple: (x: number, z: number, colorHex?: string) => void;
  update: (dt: number) => void;
}

function createHarvestBadgeTexture(
  resource: QafilaResource,
  amount: number,
  playerColorHex: string,
  bucket: DisposableBucket
): THREE.CanvasTexture {
  const w = 256;
  const h = 112;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;

  const meta = RESOURCE_META[resource];

  // Rounded high-contrast badge pill
  const r = 46;
  ctx.beginPath();
  ctx.moveTo(10 + r, 10);
  ctx.lineTo(w - 10 - r, 10);
  ctx.quadraticCurveTo(w - 10, 10, w - 10, 10 + r);
  ctx.lineTo(w - 10, h - 10 - r);
  ctx.quadraticCurveTo(w - 10, h - 10, w - 10 - r, h - 10);
  ctx.lineTo(10 + r, h - 10);
  ctx.quadraticCurveTo(10, h - 10, 10, h - 10 - r);
  ctx.lineTo(10, 10 + r);
  ctx.quadraticCurveTo(10, 10, 10 + r, 10);
  ctx.closePath();

  ctx.fillStyle = "rgba(9, 15, 29, 0.94)";
  ctx.fill();

  // Thick player-colored outer border so ownership reads immediately
  ctx.strokeStyle = playerColorHex;
  ctx.lineWidth = 10;
  ctx.stroke();

  // Solid player color dot on the left
  ctx.fillStyle = playerColorHex;
  ctx.beginPath();
  ctx.arc(54, h / 2, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Bold "+1" / "+2" amount + resource emoji
  ctx.fillStyle = "#fef08a";
  ctx.font = "900 50px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`+${amount} ${meta.emoji}`, 152, h / 2 + 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  bucket.textures.add(tex);
  return tex;
}

function createBlockedBadgeTexture(bucket: DisposableBucket): THREE.CanvasTexture {
  const w = 256;
  const h = 96;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;

  const r = 38;
  ctx.beginPath();
  ctx.moveTo(10 + r, 10);
  ctx.lineTo(w - 10 - r, 10);
  ctx.quadraticCurveTo(w - 10, 10, w - 10, 10 + r);
  ctx.lineTo(w - 10, h - 10 - r);
  ctx.quadraticCurveTo(w - 10, h - 10, w - 10 - r, h - 10);
  ctx.lineTo(10 + r, h - 10);
  ctx.quadraticCurveTo(10, h - 10, 10, h - 10 - r);
  ctx.lineTo(10, 10 + r);
  ctx.quadraticCurveTo(10, 10, 10 + r, 10);
  ctx.closePath();

  ctx.fillStyle = "rgba(127, 29, 29, 0.94)";
  ctx.fill();
  ctx.strokeStyle = "#fca5a5";
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 40px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("🚫 محاصر", w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  bucket.textures.add(tex);
  return tex;
}

export function createQafilaFxSystem(
  bucket: DisposableBucket
): QafilaFxSystem {
  const glowSpriteTex = createGlowSpriteTexture(bucket);
  const blockedTex = createBlockedBadgeTexture(bucket);
  const badgeTexCache = new Map<string, THREE.CanvasTexture>();

  const group = new THREE.Group();
  const orbs: RisingOrb[] = [];
  const popups: FloatingHarvestPopup[] = [];
  const ripples: TapRipple[] = [];

  const orbGeo = new THREE.OctahedronGeometry(0.22, 1);
  const rippleGeo = new THREE.RingGeometry(0.32, 0.56, 28);
  rippleGeo.rotateX(-Math.PI / 2);
  bucket.geometries.add(orbGeo);
  bucket.geometries.add(rippleGeo);

  function spawnHarvestOrbs(x: number, z: number, terrain: QafilaTerrain, count = 5) {
    const meta = TERRAIN_META[terrain];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spread = 0.42 + Math.random() * 0.55;
      const mat = new THREE.MeshStandardMaterial({
        color: meta.accentColor,
        emissive: meta.color,
        emissiveIntensity: 0.95,
        roughness: 0.18,
        metalness: 0.45,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(orbGeo, mat);
      mesh.position.set(x + Math.cos(a) * spread * 0.45, 0.82, z + Math.sin(a) * spread * 0.45);
      group.add(mesh);

      const spriteMat = new THREE.SpriteMaterial({
        map: glowSpriteTex,
        color: meta.accentColor,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(0.95, 0.95, 1);
      sprite.position.copy(mesh.position);
      group.add(sprite);

      orbs.push({
        mesh,
        sprite,
        mat,
        spriteMat,
        startX: mesh.position.x,
        startZ: mesh.position.z,
        driftX: Math.cos(a) * spread,
        driftZ: Math.sin(a) * spread,
        age: -i * 0.06,
        duration: 1.5 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function spawnHarvestPopup(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
    resource: QafilaResource,
    amount: number,
    playerColorHex: string,
    delaySec = 0
  ) {
    const key = `${resource}:${amount}:${playerColorHex}`;
    let tex = badgeTexCache.get(key);
    if (!tex) {
      tex = createHarvestBadgeTexture(resource, amount, playerColorHex, bucket);
      badgeTexCache.set(key, tex);
    }

    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 1,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 25;
    sprite.position.set(fromX, 1.15, fromZ);
    sprite.scale.set(0.01, 0.01, 1);
    sprite.visible = delaySec <= 0;
    group.add(sprite);

    popups.push({
      sprite,
      mat,
      fromX,
      fromZ,
      toX,
      toZ,
      age: -delaySec,
      duration: 2.55,
      baseScaleX: 2.55,
      baseScaleY: 1.12,
    });
  }

  function spawnBlockedPopup(x: number, z: number) {
    const mat = new THREE.SpriteMaterial({
      map: blockedTex,
      transparent: true,
      opacity: 1,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 26;
    sprite.position.set(x, 1.75, z);
    sprite.scale.set(0.01, 0.01, 1);
    group.add(sprite);

    popups.push({
      sprite,
      mat,
      fromX: x,
      fromZ: z,
      toX: x,
      toZ: z,
      age: -0.15,
      duration: 2.4,
      baseScaleX: 2.75,
      baseScaleY: 1.04,
    });
  }

  function spawnTapRipple(x: number, z: number, colorHex = "#fbbf24") {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.position.set(x, 0.68, z);
    group.add(mesh);
    ripples.push({ mesh, mat, age: 0, duration: 0.52 });
  }

  function update(dt: number) {
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.age += dt;
      if (o.age < 0) {
        o.mesh.visible = false;
        o.sprite.visible = false;
        continue;
      }
      o.mesh.visible = true;
      o.sprite.visible = true;

      const t = o.age / o.duration;
      if (t >= 1) {
        group.remove(o.mesh, o.sprite);
        o.mat.dispose();
        o.spriteMat.dispose();
        orbs.splice(i, 1);
        continue;
      }

      const easeOut = 1 - Math.pow(1 - t, 2.2);
      const y = 0.85 + easeOut * 3.15;
      const spiral = Math.sin(o.age * 6.5 + o.phase) * 0.16 * (1 - t);
      o.mesh.position.set(
        o.startX + o.driftX * easeOut + spiral,
        y,
        o.startZ + o.driftZ * easeOut + Math.cos(o.age * 5.2 + o.phase) * 0.14 * (1 - t)
      );
      o.mesh.rotation.y += dt * 4.5;
      o.mesh.rotation.x += dt * 2.8;

      const scale = t < 0.2 ? (t / 0.2) * 1.15 : 1.15 * (1 - (t - 0.2) / 0.8);
      const alpha = t < 0.65 ? 1 : Math.max(0, 1 - (t - 0.65) / 0.35);
      o.mesh.scale.setScalar(Math.max(0.01, scale));
      o.mat.opacity = alpha;

      o.sprite.position.copy(o.mesh.position);
      o.sprite.scale.setScalar(Math.max(0.01, scale * 1.15));
      o.spriteMat.opacity = alpha * 0.85;
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.age += dt;
      if (p.age < 0) {
        p.sprite.visible = false;
        continue;
      }
      p.sprite.visible = true;

      const t = p.age / p.duration;
      if (t >= 1) {
        group.remove(p.sprite);
        p.mat.dispose();
        popups.splice(i, 1);
        continue;
      }

      // Phase 1 (0..0.38): Arc cleanly from producing hex -> earning building!
      // Phase 2 (0.38..1.0): Hover & gently rise above the building so player clearly reads it!
      const travelT = Math.min(1, t / 0.38);
      const easeTravel = 1 - Math.pow(1 - travelT, 3);
      const x = THREE.MathUtils.lerp(p.fromX, p.toX, easeTravel);
      const z = THREE.MathUtils.lerp(p.fromZ, p.toZ, easeTravel);
      const arcBoost = Math.sin(travelT * Math.PI) * 1.15;
      const hoverRise = t > 0.38 ? ((t - 0.38) / 0.62) * 1.35 : 0;
      const y = 1.45 + easeTravel * 1.05 + arcBoost + hoverRise;

      p.sprite.position.set(x, y, z);

      const popScale = t < 0.14 ? easeOutBackOvershoot(t / 0.14) : 1;
      const fadeAlpha = t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28);
      p.sprite.scale.set(p.baseScaleX * popScale, p.baseScaleY * popScale, 1);
      p.mat.opacity = fadeAlpha;
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.age += dt;
      const t = r.age / r.duration;
      if (t >= 1) {
        group.remove(r.mesh);
        r.mat.dispose();
        ripples.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(0.85 + ease * 2.5);
      r.mat.opacity = (1 - t) * 0.92;
    }
  }

  return { group, spawnHarvestOrbs, spawnHarvestPopup, spawnBlockedPopup, spawnTapRipple, update };
}
