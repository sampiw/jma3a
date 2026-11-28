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
  | "flag";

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

function createBiomeTopTexture(
  terrain: QafilaTerrain,
  bucket: DisposableBucket
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const palettes: Record<QafilaTerrain, { base: string; hi: string; lo: string; accent: string }> = {
    clay: { base: "#c8603a", hi: "#de7b52", lo: "#9b3f20", accent: "#e89a6f" },
    wood: { base: "#2f6e49", hi: "#428b5e", lo: "#1d4c31", accent: "#62aa75" },
    wool: { base: "#6da82a", hi: "#8ec640", lo: "#4f821b", accent: "#b8e468" },
    wheat: { base: "#d6941f", hi: "#f0b93c", lo: "#ad6f11", accent: "#fde068" },
    ore: { base: "#5e6d82", hi: "#7b8ca4", lo: "#3d4859", accent: "#c79a4e" },
    desert: { base: "#dfb171", hi: "#f3cc8d", lo: "#bf8c4d", accent: "#fae2b2" },
  };
  const pal = palettes[terrain];

  const grad = ctx.createRadialGradient(size * 0.45, size * 0.42, 16, size * 0.5, size * 0.5, size * 0.72);
  grad.addColorStop(0, pal.hi);
  grad.addColorStop(0.65, pal.base);
  grad.addColorStop(1, pal.lo);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  if (terrain === "wheat") {
    // Terraced golden wheat rows
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.42;
    for (let y = 10; y < size; y += 14) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const wy = y + Math.sin(x * 0.05 + y * 0.1) * 3.5;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (terrain === "desert") {
    // Wind-rippled Erg Chebbi sand dune ridges
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 6;
    ctx.globalAlpha = 0.35;
    for (let y = 16; y < size; y += 26) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 12) {
        const wy = y + Math.sin(x * 0.045 + y * 0.05) * 9;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (terrain === "clay") {
    // Terracotta ochre baked-earth strata & kiln warmth
    for (let i = 0; i < 42; i++) {
      const rx = hashSeed(i * 17 + 1) * size;
      const ry = hashSeed(i * 31 + 2) * size;
      const rad = 10 + hashSeed(i * 47 + 3) * 26;
      ctx.fillStyle = i % 2 === 0 ? pal.lo : pal.accent;
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rad * 1.4, rad * 0.65, hashSeed(i * 11) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (terrain === "ore") {
    // Basalt facets + gold/copper flecks
    for (let i = 0; i < 48; i++) {
      const rx = hashSeed(i * 23 + 7) * size;
      const ry = hashSeed(i * 41 + 9) * size;
      const r = 6 + hashSeed(i * 19) * 18;
      ctx.fillStyle = i % 5 === 0 ? pal.accent : i % 2 === 0 ? pal.lo : pal.hi;
      ctx.globalAlpha = i % 5 === 0 ? 0.5 : 0.25;
      ctx.beginPath();
      ctx.moveTo(rx, ry - r);
      ctx.lineTo(rx + r * 0.9, ry);
      ctx.lineTo(rx, ry + r * 0.8);
      ctx.lineTo(rx - r * 0.8, ry + r * 0.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (terrain === "wool") {
    // Spring pasture lush grass tufts + wildflowers
    for (let i = 0; i < 75; i++) {
      const rx = hashSeed(i * 13 + 5) * size;
      const ry = hashSeed(i * 29 + 11) * size;
      const r = 4 + hashSeed(i * 37) * 14;
      ctx.fillStyle = i % 6 === 0 ? "#fef08a" : i % 2 === 0 ? pal.hi : pal.lo;
      ctx.globalAlpha = i % 6 === 0 ? 0.55 : 0.22;
      ctx.beginPath();
      ctx.arc(rx, ry, i % 6 === 0 ? 2.5 : r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (terrain === "wood") {
    // Atlas cedar forest moss & pine dappled floor
    for (let i = 0; i < 65; i++) {
      const rx = hashSeed(i * 19 + 3) * size;
      const ry = hashSeed(i * 43 + 8) * size;
      const r = 6 + hashSeed(i * 53) * 18;
      ctx.fillStyle = i % 3 === 0 ? pal.lo : pal.accent;
      ctx.globalAlpha = 0.22;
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
  bucket: DisposableBucket
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const isRed = num === 6 || num === 8;
  const pips = PIP_WEIGHTS[num] ?? 1;

  // Ivory-parchment ceramic disc base
  const bg = ctx.createRadialGradient(128, 112, 18, 128, 128, 126);
  bg.addColorStop(0, "#fffdf6");
  bg.addColorStop(0.75, "#f7ebd2");
  bg.addColorStop(1, "#e2c794");
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();

  // Ornate gold outer ring
  ctx.strokeStyle = isRed ? "#d97706" : "#b8893a";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle Moroccan inner geometric ring
  ctx.strokeStyle = isRed ? "rgba(220,38,38,0.35)" : "rgba(120,86,38,0.28)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 128, 100, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp bold number
  ctx.fillStyle = isRed ? "#dc2626" : "#1e293b";
  ctx.font = `900 ${num >= 10 ? 104 : 114}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(num), 128, 114);

  // Probability dots (••••• for 6/8)
  const dotRadius = 7.5;
  const spacing = 22;
  const startX = 128 - ((pips - 1) * spacing) / 2;
  ctx.fillStyle = isRed ? "#dc2626" : "#475569";
  for (let i = 0; i < pips; i++) {
    ctx.beginPath();
    ctx.arc(startX + i * spacing, 192, dotRadius, 0, Math.PI * 2);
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
  baseY: number;
  highlightTimer: number;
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

  // Shared medallion geometries & base materials
  const discGeo = new THREE.CylinderGeometry(0.68, 0.72, 0.12, 28);
  const rimGeo = new THREE.TorusGeometry(0.72, 0.055, 10, 32);
  rimGeo.rotateX(Math.PI / 2);
  const discSideMat = new THREE.MeshStandardMaterial({
    color: "#d4a44d",
    roughness: 0.32,
    metalness: 0.65,
  });
  bucket.geometries.add(discGeo);
  bucket.geometries.add(rimGeo);
  bucket.materials.add(discSideMat);

  // Shared procedural prop materials
  const sharedProps = createSharedPropMaterials(bucket);

  // Build all 19 hexes
  for (const hex of hexes) {
    const hexGroup = new THREE.Group();
    hexGroup.position.set(hex.x, 0, hex.z);

    // Submerged sandy shoal shelf
    const shoal = new THREE.Mesh(shoalGeo, shoalMat);
    shoal.position.y = -0.56;
    shoal.receiveShadow = true;
    hexGroup.add(shoal);

    // Sandstone mortar bed bridging adjacent hex seams
    const mortar = new THREE.Mesh(mortarGeo, mortarMat);
    mortar.position.y = 0.02;
    mortar.receiveShadow = true;
    hexGroup.add(mortar);

    // Main sculpted biome hex tile (ExtrudeGeometry group 0 = top/bottom, group 1 = sides/bevel)
    const tile = new THREE.Mesh(tileGeo, [biomeTopMats[hex.terrain], cliffSideMat]);
    tile.position.y = 0.04;
    tile.castShadow = true;
    tile.receiveShadow = true;
    hexGroup.add(tile);

    // Biome 3D diorama props positioned cleanly outside the central medallion clearance (r > 1.05)
    populateHexBiomeProps(
      hex,
      hexGroup,
      assets,
      sharedProps,
      bucket,
      rotatingWindmills,
      upgradeSockets
    );

    // Crisp Floating 3D Number Medallion on non-desert hexes
    if (hex.numberToken !== null) {
      const medGroup = new THREE.Group();
      const baseY = 0.52;
      medGroup.position.set(0, baseY, 0);

      const topTex = createMedallionTexture(hex.numberToken, bucket);
      const topMat = new THREE.MeshStandardMaterial({
        map: topTex,
        roughness: 0.42,
        metalness: 0.08,
      });
      bucket.materials.add(topMat);

      const disc = new THREE.Mesh(discGeo, [discSideMat, topMat, discSideMat]);
      disc.castShadow = true;
      disc.receiveShadow = true;
      // Rotate so text reads cleanly upright from the default south camera
      disc.rotation.y = 0;
      medGroup.add(disc);

      const isHot = hex.numberToken === 6 || hex.numberToken === 8;
      const ringMat = new THREE.MeshStandardMaterial({
        color: isHot ? "#f59e0b" : "#eab308",
        emissive: isHot ? "#b45309" : "#78350f",
        emissiveIntensity: isHot ? 0.35 : 0.12,
        roughness: 0.25,
        metalness: 0.72,
      });
      bucket.materials.add(ringMat);

      const ringMesh = new THREE.Mesh(rimGeo, ringMat);
      ringMesh.position.y = 0.02;
      medGroup.add(ringMesh);

      hexGroup.add(medGroup);

      medallions.set(hex.id, {
        hexId: hex.id,
        group: medGroup,
        ringMesh,
        ringMat,
        baseY,
        highlightTimer: 0,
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
  hexGroup: THREE.Group,
  assets: QafilaAssetMap,
  mats: SharedPropMaterials,
  bucket: DisposableBucket,
  rotatingWindmills: THREE.Object3D[],
  sockets: PropUpgradeSocket[]
): void {
  const topY = 0.44;
  const baseAngle = hashSeed(hex.id * 37 + 13) * Math.PI * 2;

  if (hex.terrain === "wood") {
    // Rich Atlas Cedar forest + palm clusters around medallion
    const spots = [
      { a: baseAngle + 0.2, r: 1.52, key: "treeLarge" as QafilaModelKey, span: 1.02, h: 1.65 },
      { a: baseAngle + 1.45, r: 1.42, key: "palmStraight" as QafilaModelKey, span: 0.92, h: 1.55 },
      { a: baseAngle + 2.65, r: 1.56, key: "treeLarge" as QafilaModelKey, span: 0.95, h: 1.5 },
      { a: baseAngle + 3.9, r: 1.46, key: "treeLarge" as QafilaModelKey, span: 0.88, h: 1.38 },
      { a: baseAngle + 5.15, r: 1.48, key: "palmStraight" as QafilaModelKey, span: 0.86, h: 1.45 },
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
    // Terracotta ochre cliffs, brick kiln & stacked adobe brick blocks
    const kilnAngle = baseAngle + 0.5;
    const kiln = buildClayKiln(mats, bucket);
    kiln.position.set(Math.cos(kilnAngle) * 1.44, topY, Math.sin(kilnAngle) * 1.44);
    kiln.rotation.y = -kilnAngle;
    hexGroup.add(kiln);

    // Sculpted terracotta mounds + brick stacks
    for (let i = 0; i < 3; i++) {
      const a = baseAngle + 2.1 + i * 1.35;
      const r = 1.36 + (i % 2) * 0.22;
      const mound = buildClayMoundAndBricks(mats, bucket, i);
      mound.position.set(Math.cos(a) * r, topY, Math.sin(a) * r);
      mound.rotation.y = a * 1.3;
      hexGroup.add(mound);
    }
  } else if (hex.terrain === "wool") {
    // Vibrant spring pasture + 4 cute sculpted 3D fluffy white sheep + low wooden fence!
    const fenceAngle = baseAngle + 0.4;
    const fence = buildPastureFence(mats, bucket);
    fence.position.set(Math.cos(fenceAngle) * 1.42, topY, Math.sin(fenceAngle) * 1.42);
    fence.rotation.y = -fenceAngle + Math.PI * 0.5;
    hexGroup.add(fence);

    const sheepCount = 4;
    for (let i = 0; i < sheepCount; i++) {
      const a = baseAngle + 1.55 + i * 1.15;
      const r = 1.28 + (i % 2) * 0.28;
      const sheep = buildFluffySheep(mats, bucket);
      sheep.position.set(Math.cos(a) * r, topY, Math.sin(a) * r);
      sheep.rotation.y = a + Math.PI * 0.65;
      hexGroup.add(sheep);
    }
  } else if (hex.terrain === "wheat") {
    // Golden terraced wheat rows + windmill with gently rotating blades + hay bales!
    const millAngle = baseAngle + 0.35;
    const mx = Math.cos(millAngle) * 1.48;
    const mz = Math.sin(millAngle) * 1.48;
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
      1.05,
      1.75,
      assets,
      () => buildProceduralWindmillBody(mats, bucket),
      sockets
    );

    // Dedicated rotating windmill sails mounted cleanly on the front hub so they always spin!
    const rotor = buildWindmillBlades(mats, bucket);
    rotor.position.set(0, 1.18, 0.36);
    millGroup.add(rotor);
    rotatingWindmills.push(rotor);
    hexGroup.add(millGroup);

    // Golden terraced wheat sheaves & hay bales
    for (let i = 0; i < 4; i++) {
      const a = baseAngle + 1.85 + i * 1.12;
      const r = 1.38 + (i % 2) * 0.22;
      const bale = buildWheatCluster(mats, bucket, i);
      bale.position.set(Math.cos(a) * r, topY, Math.sin(a) * r);
      bale.rotation.y = a;
      hexGroup.add(bale);
    }
  } else if (hex.terrain === "ore") {
    // Slate-indigo Tafraoute rocky mountain peaks + gleaming metallic gold/copper crystal veins!
    const peakAngles = [baseAngle + 0.25, baseAngle + 2.15, baseAngle + 4.15];
    peakAngles.forEach((a, idx) => {
      const r = 1.44 + (idx % 2) * 0.14;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      addUpgradeableProp(
        hexGroup,
        px,
        topY,
        pz,
        a + idx,
        idx % 2 === 0 ? "rocksA" : "rocksB",
        1.22,
        1.55,
        assets,
        () => buildProceduralMountainPeak(mats, bucket, idx),
        sockets
      );

      // Gleaming metallic gold & copper crystal veins emerging beside each peak
      const crystals = buildOreCrystalCluster(mats, bucket, idx);
      crystals.position.set(
        Math.cos(a + 0.52) * 1.36,
        topY,
        Math.sin(a + 0.52) * 1.36
      );
      crystals.rotation.y = a * 2;
      hexGroup.add(crystals);
    });
  } else if (hex.terrain === "desert") {
    // Sculpted Merzouga golden sand dunes + tiny oasis pool + desert palm!
    const duneGeo = new THREE.SphereGeometry(0.95, 14, 10);
    bucket.geometries.add(duneGeo);
    const duneOffsets = [
      { x: -0.95, z: -0.65, sx: 1.25, sy: 0.34, sz: 0.82, ry: 0.4 },
      { x: 0.92, z: -0.45, sx: 1.05, sy: 0.28, sz: 0.72, ry: -0.6 },
      { x: -0.25, z: 1.08, sx: 1.32, sy: 0.3, sz: 0.7, ry: 0.2 },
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

    // Tiny turquoise desert oasis pool
    const poolGeo = new THREE.CylinderGeometry(0.54, 0.58, 0.05, 18);
    bucket.geometries.add(poolGeo);
    const pool = new THREE.Mesh(poolGeo, mats.oasisWater);
    pool.position.set(0.85, topY + 0.02, 0.78);
    hexGroup.add(pool);

    // Oasis palm leaning over the pool
    addUpgradeableProp(
      hexGroup,
      1.26,
      topY,
      0.56,
      2.2,
      "palmBend",
      0.95,
      1.55,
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
  const baleGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.34, 10);
  baleGeo.rotateZ(Math.PI / 2);
  bucket.geometries.add(baleGeo);

  const bale1 = new THREE.Mesh(baleGeo, mats.wheatGold);
  bale1.position.y = 0.15;
  bale1.castShadow = true;
  g.add(bale1);

  if (variant % 2 === 0) {
    const bale2 = new THREE.Mesh(baleGeo, mats.wheatGold);
    bale2.position.set(0.14, 0.15, 0.22);
    bale2.rotation.y = 0.6;
    bale2.castShadow = true;
    g.add(bale2);
  }
  return g;
}

function buildProceduralMountainPeak(
  mats: SharedPropMaterials,
  bucket: DisposableBucket,
  variant: number
): THREE.Group {
  const g = new THREE.Group();
  const p1Geo = new THREE.ConeGeometry(0.56, 1.18, 6);
  const p2Geo = new THREE.ConeGeometry(0.38, 0.78, 5);
  bucket.geometries.add(p1Geo);
  bucket.geometries.add(p2Geo);

  const p1 = new THREE.Mesh(p1Geo, mats.basalt);
  p1.position.y = 0.56;
  p1.rotation.y = variant * 0.9;
  p1.castShadow = true;
  p1.receiveShadow = true;
  g.add(p1);

  const p2 = new THREE.Mesh(p2Geo, mats.basalt);
  p2.position.set(0.34, 0.36, 0.18);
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

    // Crisp floating Harbor Badge Sprite above the pier
    const badgeTex = createHarborBadgeTexture(port, bucket);
    const badgeMat = new THREE.SpriteMaterial({
      map: badgeTex,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    bucket.materials.add(badgeMat);
    const badge = new THREE.Sprite(badgeMat);
    badge.position.set(port.x + port.outX * 0.25, 1.55, port.z + port.outZ * 0.25);
    badge.scale.set(1.85, 1.04, 1);
    parent.add(badge);
  });
}

/* -------------------------------------------------------------------------- */
/*                     PLAYER 3D PIECES & DESERT BANDIT                       */
/* -------------------------------------------------------------------------- */

/**
 * Raised stone-paved Moroccan Caravan Road segment aligned cleanly between edge.v1 & edge.v2.
 */
export function buildCaravanRoadMesh(
  edge: QafilaEdge,
  colorHex: string
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(edge.x, 0.44, edge.z);
  g.rotation.y = -edge.angle;

  const stoneMat = new THREE.MeshStandardMaterial({
    color: "#e2d4bc",
    roughness: 0.75,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.28,
    roughness: 0.36,
    metalness: 0.22,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: "#fef08a",
    emissive: "#f59e0b",
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });

  // Central stone-paved roadbed
  const roadGeo = new THREE.BoxGeometry(1.64, 0.14, 0.34);
  const road = new THREE.Mesh(roadGeo, stoneMat);
  road.position.y = 0.07;
  road.castShadow = true;
  road.receiveShadow = true;
  g.add(road);

  // Vivid player-colored side curb rails
  const curbGeo = new THREE.BoxGeometry(1.68, 0.18, 0.09);
  const c1 = new THREE.Mesh(curbGeo, trimMat);
  c1.position.set(0, 0.09, 0.18);
  c1.castShadow = true;
  const c2 = new THREE.Mesh(curbGeo, trimMat);
  c2.position.set(0, 0.09, -0.18);
  c2.castShadow = true;
  g.add(c1, c2);

  // Colored center Moroccan runner stripe
  const runnerGeo = new THREE.BoxGeometry(1.48, 0.03, 0.12);
  const runner = new THREE.Mesh(runnerGeo, trimMat);
  runner.position.y = 0.15;
  g.add(runner);

  // Mini glowing trail lanterns at both ends
  const postGeo = new THREE.CylinderGeometry(0.025, 0.03, 0.22, 6);
  const bulbGeo = new THREE.SphereGeometry(0.055, 8, 8);
  for (const dir of [-0.66, 0.66]) {
    const post = new THREE.Mesh(postGeo, trimMat);
    post.position.set(dir, 0.2, 0.16);
    const bulb = new THREE.Mesh(bulbGeo, lanternMat);
    bulb.position.set(dir, 0.32, 0.16);
    g.add(post, bulb);
  }

  return g;
}

/**
 * Player Village: Moroccan Kasbah courtyard house + player-colored roof dome & banner flag.
 */
export function buildPlayerVillageMesh(
  colorHex: string,
  assets: QafilaAssetMap
): THREE.Group {
  const g = new THREE.Group();

  const playerMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.25,
    roughness: 0.36,
    metalness: 0.22,
  });
  const plasterMat = new THREE.MeshStandardMaterial({
    color: "#f8ecd6",
    roughness: 0.78,
    metalness: 0.04,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    color: "#cbb08a",
    roughness: 0.82,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: "#f59e0b",
    roughness: 0.28,
    metalness: 0.82,
  });

  // Grounded stone plinth + vivid player-color ring base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.14, 16), plinthMat);
  plinth.position.y = 0.07;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const colorRing = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.065, 8, 20), playerMat);
  colorRing.rotation.x = Math.PI / 2;
  colorRing.position.y = 0.14;
  g.add(colorRing);

  const villaModel = assets.villa ?? assets.towerSmall;
  if (villaModel) {
    const fitted = fitModelToFootprint(villaModel, 0.82, 0.88);
    fitted.position.y = 0.14;
    g.add(fitted);
  } else {
    // Sculpted Moroccan courtyard riad fallback
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.62), plasterMat);
    body.position.y = 0.36;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.66), playerMat);
    parapet.position.y = 0.6;
    parapet.castShadow = true;
    g.add(parapet);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      playerMat
    );
    dome.position.y = 0.62;
    dome.castShadow = true;
    g.add(dome);
  }

  // Player-colored rooftop cap & banner flag for instant team readability
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.72, 6), goldMat);
  pole.position.set(0.26, 0.82, 0.22);
  g.add(pole);

  const flagGeo = new THREE.PlaneGeometry(0.38, 0.22);
  flagGeo.translate(0.19, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.35,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  const flag = new THREE.Mesh(flagGeo, flagMat);
  flag.position.set(0.26, 1.04, 0.22);
  g.add(flag);

  return g;
}

/**
 * Upgraded Royal Kasbah: Grand fortified citadel with kasbah-tower.glb,
 * gleaming golden dome crown, glowing warm windows, and tall royal pennant!
 */
export function buildPlayerKasbahMesh(
  colorHex: string,
  assets: QafilaAssetMap
): THREE.Group {
  const g = new THREE.Group();

  const playerMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.32,
    roughness: 0.32,
    metalness: 0.28,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: "#dfbe8c",
    roughness: 0.76,
    metalness: 0.06,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: "#fbbf24",
    emissive: "#b45309",
    emissiveIntensity: 0.3,
    roughness: 0.2,
    metalness: 0.88,
  });
  const windowGlow = new THREE.MeshStandardMaterial({
    color: "#fef08a",
    emissive: "#f59e0b",
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // Grand octagonal royal terrace plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.74, 0.2, 8), stoneMat);
  plinth.position.y = 0.1;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const royalBand = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.085, 10, 24), playerMat);
  royalBand.rotation.x = Math.PI / 2;
  royalBand.position.y = 0.2;
  g.add(royalBand);

  const towerModel = assets.kasbahTower;
  if (towerModel) {
    const fitted = fitModelToFootprint(towerModel, 0.96, 1.48);
    fitted.position.y = 0.2;
    g.add(fitted);
  } else {
    // Sculpted fortified Kasbah citadel fallback
    const keep = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.05, 0.76), stoneMat);
    keep.position.y = 0.72;
    keep.castShadow = true;
    keep.receiveShadow = true;
    g.add(keep);

    // 4 corner bastion turrets
    const turretGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.18, 8);
    const offsets: Array<[number, number]> = [
      [-0.36, -0.36],
      [0.36, -0.36],
      [-0.36, 0.36],
      [0.36, 0.36],
    ];
    for (const [tx, tz] of offsets) {
      const t = new THREE.Mesh(turretGeo, stoneMat);
      t.position.set(tx, 0.79, tz);
      t.castShadow = true;
      g.add(t);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.22, 8), playerMat);
      cap.position.set(tx, 1.48, tz);
      cap.castShadow = true;
      g.add(cap);
    }
  }

  // Warm glowing arch windows on all 4 sides
  const winGeo = new THREE.BoxGeometry(0.16, 0.24, 0.06);
  const winPositions: Array<[number, number, number]> = [
    [0, 0.85, 0.42],
    [0, 0.85, -0.42],
    [0.42, 0.85, 0],
    [-0.42, 0.85, 0],
  ];
  winPositions.forEach(([wx, wy, wz], idx) => {
    const w = new THREE.Mesh(winGeo, windowGlow);
    w.position.set(wx, wy, wz);
    if (idx >= 2) w.rotation.y = Math.PI / 2;
    g.add(w);
  });

  // Gleaming Golden Dome Crown + crescent spire on top
  const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.14, 14), playerMat);
  crownBase.position.y = 1.56;
  g.add(crownBase);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    goldMat
  );
  dome.position.y = 1.62;
  dome.castShadow = true;
  g.add(dome);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 8), goldMat);
  spire.position.y = 2.04;
  g.add(spire);

  // Tall waving royal pennant
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.92, 6), goldMat);
  pole.position.set(0.36, 1.68, 0.32);
  g.add(pole);

  const flagGeo = new THREE.PlaneGeometry(0.56, 0.3);
  flagGeo.translate(0.28, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.42,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  const pennant = new THREE.Mesh(flagGeo, flagMat);
  pennant.position.set(0.36, 1.98, 0.32);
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
 * Two crisp procedural 3D ivory-and-gold dice that tumble over the board center (~0.85s),
 * land face-up on exact [d1, d2] for ~1.8s, and fade neatly out.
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
        roughness: 0.24,
        metalness: 0.1,
        transparent: true,
        opacity: 1,
      });
      bucket.materials.add(mat);
      return mat;
    });

  const dieGeo = new THREE.BoxGeometry(1.18, 1.18, 1.18);
  bucket.geometries.add(dieGeo);

  const mats1 = makeDieMaterials();
  const mats2 = makeDieMaterials();

  const die1 = new THREE.Mesh(dieGeo, mats1);
  const die2 = new THREE.Mesh(dieGeo, mats2);
  die1.castShadow = true;
  die2.castShadow = true;

  // Soft glowing golden shadow halo underneath landed dice so they pop over any terrain
  const auraGeo = new THREE.RingGeometry(0.65, 1.12, 24);
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = new THREE.MeshBasicMaterial({
    color: "#fbbf24",
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  bucket.geometries.add(auraGeo);
  bucket.materials.add(auraMat);
  const aura1 = new THREE.Mesh(auraGeo, auraMat);
  const aura2 = new THREE.Mesh(auraGeo, auraMat);
  aura1.position.y = 2.02;
  aura2.position.y = 2.02;

  group.add(die1, die2, aura1, aura2);

  let active = false;
  let elapsed = 0;
  const TUMBLE_DUR = 0.85;
  const HOLD_DUR = 1.8;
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
    auraMat.opacity = alpha * 0.42;
  }

  function toss(d1: number, d2: number) {
    const v1 = Math.max(1, Math.min(6, Math.round(d1)));
    const v2 = Math.max(1, Math.min(6, Math.round(d2)));
    active = true;
    elapsed = 0;
    group.visible = true;
    setDiceOpacity(1);

    const yaw1 = (Math.random() - 0.5) * 0.65;
    const yaw2 = (Math.random() - 0.5) * 0.65;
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

    const landY = 2.65;

    if (elapsed < TUMBLE_DUR) {
      const t = elapsed / TUMBLE_DUR;
      const easeOut = 1 - Math.pow(1 - t, 3);
      // Bouncy arc over board center
      const arc1 = Math.abs(Math.sin(t * Math.PI * 1.5)) * (1 - t * 0.72) * 3.8;
      const arc2 = Math.abs(Math.sin(t * Math.PI * 1.5 + 0.35)) * (1 - t * 0.72) * 4.0;

      die1.position.set(-2.6 + easeOut * 1.65, landY + arc1, 1.4 - easeOut * 1.35);
      die2.position.set(2.6 - easeOut * 1.65, landY + arc2, -1.2 + easeOut * 1.25);

      const spinAngle = (1 - easeOut) * Math.PI * 5.2;
      spinQuat.setFromAxisAngle(spinAxis1, spinAngle);
      die1.quaternion.copy(targetQuat1).multiply(spinQuat);

      spinQuat.setFromAxisAngle(spinAxis2, spinAngle * 1.12);
      die2.quaternion.copy(targetQuat2).multiply(spinQuat);

      const scale = 0.75 + easeOut * 0.3;
      die1.scale.setScalar(scale);
      die2.scale.setScalar(scale);
      aura1.position.set(die1.position.x, 2.02, die1.position.z);
      aura2.position.set(die2.position.x, 2.02, die2.position.z);
      aura1.scale.setScalar(0.5 + easeOut * 0.5);
      aura2.scale.setScalar(0.5 + easeOut * 0.5);
    } else if (elapsed < TUMBLE_DUR + HOLD_DUR) {
      const holdT = (elapsed - TUMBLE_DUR) / HOLD_DUR;
      const gentleFloat = Math.sin(holdT * Math.PI * 3) * 0.06;
      die1.position.set(-0.95, landY + gentleFloat, 0.05);
      die2.position.set(0.95, landY - gentleFloat * 0.8, 0.05);
      die1.quaternion.copy(targetQuat1);
      die2.quaternion.copy(targetQuat2);
      die1.scale.setScalar(1.05);
      die2.scale.setScalar(1.05);
      aura1.position.set(-0.95, 2.02, 0.05);
      aura2.position.set(0.95, 2.02, 0.05);
      setDiceOpacity(1);
    } else {
      const fadeT = (elapsed - TUMBLE_DUR - HOLD_DUR) / FADE_DUR;
      const alpha = Math.max(0, 1 - fadeT);
      die1.position.y = landY + fadeT * 0.85;
      die2.position.y = landY + fadeT * 0.85;
      die1.scale.setScalar(1.05 * (1 - fadeT * 0.35));
      die2.scale.setScalar(1.05 * (1 - fadeT * 0.35));
      setDiceOpacity(alpha);
    }
  }

  return { group, toss, update };
}

/* -------------------------------------------------------------------------- */
/*                     RISING RESOURCE ORBS & TAP RIPPLES                     */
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

interface TapRipple {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
}

export interface QafilaFxSystem {
  group: THREE.Group;
  spawnHarvestOrbs: (x: number, z: number, terrain: QafilaTerrain, count?: number) => void;
  spawnTapRipple: (x: number, z: number, colorHex?: string) => void;
  update: (dt: number) => void;
}

export function createQafilaFxSystem(
  bucket: DisposableBucket
): QafilaFxSystem {
  const glowSpriteTex = createGlowSpriteTexture(bucket);
  const group = new THREE.Group();
  const orbs: RisingOrb[] = [];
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
      mesh.position.set(x + Math.cos(a) * spread * 0.45, 0.72, z + Math.sin(a) * spread * 0.45);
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
        duration: 1.35 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
      });
    }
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
    mesh.position.set(x, 0.58, z);
    group.add(mesh);
    ripples.push({ mesh, mat, age: 0, duration: 0.48 });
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
      const y = 0.75 + easeOut * 3.15;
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
      r.mesh.scale.setScalar(0.85 + ease * 2.4);
      r.mat.opacity = (1 - t) * 0.92;
    }
  }

  return { group, spawnHarvestOrbs, spawnTapRipple, update };
}
