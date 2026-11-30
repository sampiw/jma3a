/**
 * Splat 3D: Casablanca Street & Derb Alleys — PBR Texture Pack
 *
 * Loads 10 seamless 512×512 Casablanca architectural & street albedo PNGs from
 * `/textures/splat3d/*.png` with SRGBColorSpace, RepeatWrapping, and renderer
 * anisotropy, paired with lightweight geometry-matched procedural bump and
 * roughness maps so golden-sunset lighting catches stucco reliefs, corrugated
 * shop shutters, zellige glazes, louver slats, and boulevard asphalt with real depth.
 *
 * 100% SSR / headless safe (guards `typeof window === "undefined"` and
 * `typeof document === "undefined"`).
 */

import * as THREE from "three";

export type CasaTextureKey =
  | "asphalt"
  | "sidewalkZellige"
  | "facadeArtdeco"
  | "derbAlley"
  | "shopShutter"
  | "cafeTile"
  | "rooftopConcrete"
  | "woodShutter"
  | "berberRug"
  | "streetMural";

export interface CasaTextureFileDescriptor {
  readonly key: CasaTextureKey;
  readonly filename: string;
  readonly path: string;
  readonly bumpScale: number;
  readonly roughness: number;
  readonly metalness: number;
}

export const CASA_TEXTURE_FILES: readonly CasaTextureFileDescriptor[] = [
  {
    key: "asphalt",
    filename: "casa_asphalt.png",
    path: "/textures/splat3d/casa_asphalt.png",
    bumpScale: 0.045,
    roughness: 0.9,
    metalness: 0.04,
  },
  {
    key: "sidewalkZellige",
    filename: "casa_sidewalk_zellige.png",
    path: "/textures/splat3d/casa_sidewalk_zellige.png",
    bumpScale: 0.038,
    roughness: 0.62,
    metalness: 0.08,
  },
  {
    key: "facadeArtdeco",
    filename: "casa_facade_artdeco.png",
    path: "/textures/splat3d/casa_facade_artdeco.png",
    bumpScale: 0.052,
    roughness: 0.78,
    metalness: 0.05,
  },
  {
    key: "derbAlley",
    filename: "casa_derb_alley.png",
    path: "/textures/splat3d/casa_derb_alley.png",
    bumpScale: 0.075,
    roughness: 0.88,
    metalness: 0.03,
  },
  {
    key: "shopShutter",
    filename: "casa_shop_shutter.png",
    path: "/textures/splat3d/casa_shop_shutter.png",
    bumpScale: 0.085,
    roughness: 0.52,
    metalness: 0.42,
  },
  {
    key: "cafeTile",
    filename: "casa_cafe_tile.png",
    path: "/textures/splat3d/casa_cafe_tile.png",
    bumpScale: 0.032,
    roughness: 0.36,
    metalness: 0.1,
  },
  {
    key: "rooftopConcrete",
    filename: "casa_rooftop_concrete.png",
    path: "/textures/splat3d/casa_rooftop_concrete.png",
    bumpScale: 0.055,
    roughness: 0.86,
    metalness: 0.04,
  },
  {
    key: "woodShutter",
    filename: "casa_wood_shutter.png",
    path: "/textures/splat3d/casa_wood_shutter.png",
    bumpScale: 0.068,
    roughness: 0.58,
    metalness: 0.12,
  },
  {
    key: "berberRug",
    filename: "casa_berber_rug.png",
    path: "/textures/splat3d/casa_berber_rug.png",
    bumpScale: 0.035,
    roughness: 0.92,
    metalness: 0.02,
  },
  {
    key: "streetMural",
    filename: "casa_street_mural.png",
    path: "/textures/splat3d/casa_street_mural.png",
    bumpScale: 0.03,
    roughness: 0.74,
    metalness: 0.05,
  },
] as const;

export const CASA_TEXTURE_PATHS: Record<CasaTextureKey, string> = {
  asphalt: "/textures/splat3d/casa_asphalt.png",
  sidewalkZellige: "/textures/splat3d/casa_sidewalk_zellige.png",
  facadeArtdeco: "/textures/splat3d/casa_facade_artdeco.png",
  derbAlley: "/textures/splat3d/casa_derb_alley.png",
  shopShutter: "/textures/splat3d/casa_shop_shutter.png",
  cafeTile: "/textures/splat3d/casa_cafe_tile.png",
  rooftopConcrete: "/textures/splat3d/casa_rooftop_concrete.png",
  woodShutter: "/textures/splat3d/casa_wood_shutter.png",
  berberRug: "/textures/splat3d/casa_berber_rug.png",
  streetMural: "/textures/splat3d/casa_street_mural.png",
};

const DESCRIPTOR_BY_KEY: Record<CasaTextureKey, CasaTextureFileDescriptor> =
  CASA_TEXTURE_FILES.reduce((acc, desc) => {
    acc[desc.key] = desc;
    return acc;
  }, {} as Record<CasaTextureKey, CasaTextureFileDescriptor>);

export interface CasaMaterialMapBundle {
  map: THREE.Texture;
  bumpMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
  bumpScale: number;
  roughness: number;
  metalness: number;
}

export interface CasaTexturePack {
  /** Base 1×1 repeating sRGB albedo textures loaded from `/textures/splat3d/*.png`. */
  textures: Record<CasaTextureKey, THREE.Texture>;
  /** Geometry-matched procedural linear bump maps (null in SSR/headless environments). */
  bumpTextures: Record<CasaTextureKey, THREE.Texture | null>;
  /** Geometry-matched procedural linear roughness maps (null in SSR/headless environments). */
  roughnessTextures: Record<CasaTextureKey, THREE.Texture | null>;
  /**
   * Returns a cached, properly disposed repeating diffuse texture configured
   * with `repeat.set(repeatX, repeatY)`, `RepeatWrapping`, `SRGBColorSpace`,
   * and safe async update propagation when the PNG finishes decoding.
   */
  getRepeatingTexture: (
    key: CasaTextureKey,
    repeatX: number,
    repeatY: number
  ) => THREE.Texture;
  /** Returns a cached repeating procedural bump texture matching `getRepeatingTexture`. */
  getRepeatingBumpTexture: (
    key: CasaTextureKey,
    repeatX: number,
    repeatY: number
  ) => THREE.Texture | null;
  /** Returns a cached repeating procedural roughness texture matching `getRepeatingTexture`. */
  getRepeatingRoughnessTexture: (
    key: CasaTextureKey,
    repeatX: number,
    repeatY: number
  ) => THREE.Texture | null;
  /**
   * Convenience helper returning `{ map, bumpMap, roughnessMap, bumpScale, roughness, metalness }`
   * ready to spread directly into `new THREE.MeshStandardMaterial({ ... })`.
   */
  getMaterialMaps: (
    key: CasaTextureKey,
    repeatX?: number,
    repeatY?: number
  ) => CasaMaterialMapBundle;
  /** Disposes all loaded PNG textures, cached repeating clones, and procedural maps. */
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG for Procedural Bump & Roughness Maps
// ---------------------------------------------------------------------------

function makeRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureLinearTexture(
  tex: THREE.Texture,
  anisotropy: number
): THREE.Texture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function configureDiffuseTexture(
  tex: THREE.Texture,
  anisotropy: number
): THREE.Texture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Creates geometry-matched 256×256 procedural bump & roughness CanvasTextures
 * aligned 1:1 with the layouts of the 10 Casablanca PNG textures.
 */
function createProceduralPbrPair(
  key: CasaTextureKey,
  anisotropy: number
): { bump: THREE.CanvasTexture | null; rough: THREE.CanvasTexture | null } {
  if (typeof document === "undefined") {
    return { bump: null, rough: null };
  }

  const size = 256;
  const bCanvas = document.createElement("canvas");
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext("2d");

  const rCanvas = document.createElement("canvas");
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext("2d");

  if (!bCtx || !rCtx) {
    return { bump: null, rough: null };
  }

  const rand = makeRand(key.length * 7919 + key.charCodeAt(0) * 131 + key.charCodeAt(key.length - 1) * 37);

  // Helper: fill grayscale noise speckles
  const sprinkleNoise = (
    ctx: CanvasRenderingContext2D,
    count: number,
    minVal: number,
    maxVal: number,
    alpha: number,
    maxRadius = 2
  ) => {
    for (let i = 0; i < count; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      const v = Math.floor(minVal + rand() * (maxVal - minVal));
      const r = 1 + Math.floor(rand() * maxRadius);
      ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
      ctx.fillRect(x, y, r, r);
    }
  };

  switch (key) {
    case "asphalt": {
      // Coarse mineral aggregate + slight worn tire polish bands
      bCtx.fillStyle = "#7a7a7a";
      bCtx.fillRect(0, 0, size, size);
      sprinkleNoise(bCtx, 5500, 35, 225, 0.42, 2);

      rCtx.fillStyle = "#e4e4e4"; // matte ~0.89
      rCtx.fillRect(0, 0, size, size);
      // Subtle smoother tire lanes
      const g = rCtx.createLinearGradient(0, 0, size, 0);
      g.addColorStop(0.0, "rgba(180,180,180,0.22)");
      g.addColorStop(0.25, "rgba(235,235,235,0.08)");
      g.addColorStop(0.5, "rgba(180,180,180,0.22)");
      g.addColorStop(0.75, "rgba(235,235,235,0.08)");
      g.addColorStop(1.0, "rgba(180,180,180,0.22)");
      rCtx.fillStyle = g;
      rCtx.fillRect(0, 0, size, size);
      sprinkleNoise(rCtx, 2500, 170, 250, 0.25, 2);
      break;
    }

    case "sidewalkZellige": {
      // 8x8 tile grid matching casa_sidewalk_zellige.png (rows/cols 0 & 4 are glazed zellige)
      const tile = size / 8; // 32px
      bCtx.fillStyle = "#c8c8c8";
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = "#c4c4c4"; // matte sandstone pavers
      rCtx.fillRect(0, 0, size, size);

      for (let gy = 0; gy < 8; gy++) {
        for (let gx = 0; gx < 8; gx++) {
          const x0 = gx * tile;
          const y0 = gy * tile;
          const isZellige = gy === 0 || gy === 4 || gx === 0 || gx === 4;
          // Glazed zellige tiles are noticeably glossier under golden sunlight!
          rCtx.fillStyle = isZellige ? "#585858" : "#c6c6c6";
          rCtx.fillRect(x0 + 2, y0 + 2, tile - 4, tile - 4);
          // Raised tile center, recessed grout
          bCtx.fillStyle = isZellige ? "#dcdcdc" : "#c4c4c4";
          bCtx.fillRect(x0 + 2, y0 + 2, tile - 4, tile - 4);
          bCtx.strokeStyle = "#2b2b2b";
          bCtx.lineWidth = 2;
          bCtx.strokeRect(x0 + 0.5, y0 + 0.5, tile - 1, tile - 1);
          rCtx.strokeStyle = "#e8e8e8";
          rCtx.lineWidth = 2;
          rCtx.strokeRect(x0 + 0.5, y0 + 0.5, tile - 1, tile - 1);
        }
      }
      sprinkleNoise(bCtx, 1400, 90, 170, 0.16, 2);
      break;
    }

    case "facadeArtdeco": {
      // Matches casa_facade_artdeco.png: cornice (0..35), 4 fluted bays (38..218), plinth (220..256)
      bCtx.fillStyle = "#8c8c8c";
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = "#d4d4d4"; // matte limewash stucco
      rCtx.fillRect(0, 0, size, size);

      // Raised cornice ledges + semi-gloss ceramic inlay band (y = 11..27)
      bCtx.fillStyle = "#e0e0e0";
      bCtx.fillRect(0, 4, size, 5);
      bCtx.fillStyle = "#3c3c3c";
      bCtx.fillRect(0, 9, size, 3);
      bCtx.fillStyle = "#c0c0c0";
      bCtx.fillRect(0, 12, size, 15);
      rCtx.fillStyle = "#626262"; // ceramic tile strip catches sunset specular!
      rCtx.fillRect(0, 12, size, 15);
      bCtx.fillStyle = "#3c3c3c";
      bCtx.fillRect(0, 27, size, 3);
      bCtx.fillStyle = "#dcdcdc";
      bCtx.fillRect(0, 30, size, 4);

      // 4 bays of vertical fluted pilasters & recessed arch panels
      const bay = size / 4; // 64px
      for (let i = 0; i < 4; i++) {
        const bx = i * bay;
        for (const fx of [bx + 3, bx + 6, bx + 9]) {
          bCtx.fillStyle = "#484848";
          bCtx.fillRect(fx, 38, 2, 180);
        }
        bCtx.strokeStyle = "#525252";
        bCtx.lineWidth = 2;
        bCtx.strokeRect(bx + 16, 50, bay - 20, 156);
        bCtx.strokeStyle = "#d8d8d8";
        bCtx.lineWidth = 1;
        bCtx.strokeRect(bx + 18, 52, bay - 24, 152);
      }

      // Lower plinth band
      bCtx.fillStyle = "#d8d8d8";
      bCtx.fillRect(0, 219, size, 3);
      bCtx.fillStyle = "#464646";
      bCtx.fillRect(0, 222, size, 3);
      for (let x = 0; x < size; x += 32) {
        bCtx.fillRect(x, 225, 2, 31);
      }
      sprinkleNoise(bCtx, 2200, 75, 185, 0.2, 2);
      break;
    }

    case "derbAlley": {
      // Rough peeling plaster over staggered brick courses
      bCtx.fillStyle = "#989898";
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = "#e0e0e0";
      rCtx.fillRect(0, 0, size, size);

      // Subtle staggered brick relief underneath
      const rows = 16;
      const rh = size / rows;
      const cw = size / 8;
      bCtx.strokeStyle = "rgba(45,45,45,0.45)";
      bCtx.lineWidth = 2;
      for (let r = 0; r < rows; r++) {
        const off = r % 2 === 1 ? cw / 2 : 0;
        bCtx.beginPath();
        bCtx.moveTo(0, r * rh);
        bCtx.lineTo(size, r * rh);
        bCtx.stroke();
        for (let c = 0; c < 8; c++) {
          const x = (c * cw + off) % size;
          bCtx.beginPath();
          bCtx.moveTo(x, r * rh);
          bCtx.lineTo(x, (r + 1) * rh);
          bCtx.stroke();
        }
      }
      sprinkleNoise(bCtx, 3500, 40, 225, 0.34, 3);
      sprinkleNoise(rCtx, 1800, 185, 248, 0.25, 3);
      break;
    }

    case "shopShutter": {
      // 16 horizontal corrugated rolling-shutter slats (16px each in 256px)
      const slatH = size / 16;
      for (let y = 0; y < size; y++) {
        const phase = (y % slatH) / slatH;
        const prof = Math.max(
          0,
          Math.min(
            1,
            0.55 +
              0.38 * Math.sin(phase * Math.PI) -
              0.55 * Math.exp(-Math.pow((phase - 0.96) / 0.055, 2)) -
              0.42 * Math.exp(-Math.pow((phase - 0.03) / 0.045, 2))
          )
        );
        const bv = Math.round(prof * 235);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fillRect(0, y, size, 1);

        // Painted steel is smoother on raised ridges (~0.45) and rougher in dusty creases (~0.78)
        const rv = Math.round(115 + (1 - prof) * 95);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(0, y, size, 1);
      }
      // Subtle vertical roller-track scratches & rust roughness speckles
      sprinkleNoise(rCtx, 1400, 140, 240, 0.26, 3);
      sprinkleNoise(bCtx, 900, 80, 180, 0.16, 2);
      break;
    }

    case "cafeTile": {
      // 4x4 encaustic ceramic tiles (64px each) with glossy faces & matte recessed grout
      const tile = size / 4;
      bCtx.fillStyle = "#d4d4d4";
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = "#5a5a5a"; // vintage ceramic sheen (~0.35)
      rCtx.fillRect(0, 0, size, size);

      for (let gy = 0; gy < 4; gy++) {
        for (let gx = 0; gx < 4; gx++) {
          const x0 = gx * tile;
          const y0 = gy * tile;
          bCtx.strokeStyle = "#262626";
          bCtx.lineWidth = 3;
          bCtx.strokeRect(x0 + 1, y0 + 1, tile - 2, tile - 2);
          rCtx.strokeStyle = "#e0e0e0"; // matte grout
          rCtx.lineWidth = 3;
          rCtx.strokeRect(x0 + 1, y0 + 1, tile - 2, tile - 2);
        }
      }
      sprinkleNoise(rCtx, 1200, 65, 135, 0.18, 2);
      sprinkleNoise(bCtx, 900, 140, 210, 0.14, 2);
      break;
    }

    case "rooftopConcrete": {
      // 2x2 poured concrete slabs (128px each) with terracotta mortar expansion joints
      const slab = size / 2;
      bCtx.fillStyle = "#b8b8b8";
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = "#dedede";
      rCtx.fillRect(0, 0, size, size);

      sprinkleNoise(bCtx, 3800, 60, 220, 0.3, 2);
      sprinkleNoise(rCtx, 2000, 185, 250, 0.25, 2);

      // Recessed expansion joints at 0 and 128
      bCtx.fillStyle = "#363636";
      bCtx.fillRect(0, 0, size, 4);
      bCtx.fillRect(0, slab - 2, size, 5);
      bCtx.fillRect(0, 0, 4, size);
      bCtx.fillRect(slab - 2, 0, 5, size);

      rCtx.fillStyle = "#f2f2f2";
      rCtx.fillRect(0, slab - 2, size, 5);
      rCtx.fillRect(slab - 2, 0, 5, size);
      break;
    }

    case "woodShutter": {
      // Twin-leaf wooden shutter frame + 16 angled louver blades + brass hinges
      bCtx.fillStyle = "#b8b8b8";
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = "#9e9e9e"; // painted wood satin
      rCtx.fillRect(0, 0, size, size);

      for (let leaf = 0; leaf < 2; leaf++) {
        const lx0 = leaf * 128;
        const ox0 = lx0 + 16;
        const ox1 = lx0 + 112;
        const oy0 = 16;
        const oy1 = 160;
        const nSlats = 16;
        const step = (oy1 - oy0) / nSlats;

        for (let s = 0; s < nSlats; s++) {
          const sy0 = Math.round(oy0 + s * step);
          const sy1 = Math.round(oy0 + (s + 1) * step);
          bCtx.fillStyle = "#e6e6e6";
          bCtx.fillRect(ox0, sy0, ox1 - ox0, Math.max(2, Math.round(step * 0.55)));
          bCtx.fillStyle = "#262626";
          bCtx.fillRect(ox0, sy1 - 2, ox1 - ox0, 2);
        }

        // Lower carved diamond panel
        bCtx.strokeStyle = "#424242";
        bCtx.lineWidth = 3;
        bCtx.strokeRect(ox0, 178, ox1 - ox0, 62);

        // Shiny brass hinge plates (low roughness!)
        const hx = leaf === 0 ? lx0 + 3 : lx0 + 113;
        rCtx.fillStyle = "#3c3c3c";
        rCtx.fillRect(hx, 35, 11, 7);
        rCtx.fillRect(hx, 205, 11, 7);
        bCtx.fillStyle = "#f0f0f0";
        bCtx.fillRect(hx, 35, 11, 7);
        bCtx.fillRect(hx, 205, 11, 7);
      }

      // Center meeting groove
      bCtx.fillStyle = "#1c1c1c";
      bCtx.fillRect(126, 0, 4, size);
      sprinkleNoise(bCtx, 1200, 95, 175, 0.16, 2);
      break;
    }

    case "berberRug": {
      // Fine woven wool horizontal weft & vertical warp relief
      bCtx.fillStyle = "#888888";
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = "#ececec"; // soft matte woven wool
      rCtx.fillRect(0, 0, size, size);

      for (let y = 0; y < size; y += 2) {
        bCtx.fillStyle = y % 4 === 0 ? "rgba(215,215,215,0.48)" : "rgba(55,55,55,0.42)";
        bCtx.fillRect(0, y, size, 1);
      }
      for (let x = 0; x < size; x += 3) {
        bCtx.fillStyle = x % 6 === 0 ? "rgba(190,190,190,0.22)" : "rgba(70,70,70,0.2)";
        bCtx.fillRect(x, 0, 1, size);
      }
      sprinkleNoise(bCtx, 1800, 85, 175, 0.18, 1);
      break;
    }

    case "streetMural": {
      // Troweled lime plaster relief behind painted Casamouja mural
      bCtx.fillStyle = "#8c8c8c";
      bCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = "#c0c0c0";
      rCtx.fillRect(0, 0, size, size);

      sprinkleNoise(bCtx, 2800, 65, 205, 0.28, 3);
      sprinkleNoise(rCtx, 1500, 145, 230, 0.22, 3);
      break;
    }
  }

  const bump = new THREE.CanvasTexture(bCanvas);
  const rough = new THREE.CanvasTexture(rCanvas);
  configureLinearTexture(bump, anisotropy);
  configureLinearTexture(rough, anisotropy);
  return { bump, rough };
}

// ---------------------------------------------------------------------------
// Public Factory: createCasaTexturePack
// ---------------------------------------------------------------------------

/**
 * Loads all 10 Casablanca PNG textures from `/textures/splat3d/*.png` and pairs
 * them with matched procedural bump & roughness maps.
 *
 * Safe to invoke during SSR or headless unit tests (returns valid stub
 * `THREE.Texture` instances without accessing `window` or `document`).
 */
export function createCasaTexturePack(
  renderer?: THREE.WebGLRenderer | null
): CasaTexturePack {
  const isBrowser =
    typeof window !== "undefined" && typeof document !== "undefined";

  const maxAniso =
    renderer &&
    renderer.capabilities &&
    typeof renderer.capabilities.getMaxAnisotropy === "function"
      ? Math.min(8, Math.max(1, renderer.capabilities.getMaxAnisotropy()))
      : 4;

  const trackedTextures: THREE.Texture[] = [];
  const clonesByKey: Record<CasaTextureKey, THREE.Texture[]> = {
    asphalt: [],
    sidewalkZellige: [],
    facadeArtdeco: [],
    derbAlley: [],
    shopShutter: [],
    cafeTile: [],
    rooftopConcrete: [],
    woodShutter: [],
    berberRug: [],
    streetMural: [],
  };

  const textures = {} as Record<CasaTextureKey, THREE.Texture>;
  const bumpTextures = {} as Record<CasaTextureKey, THREE.Texture | null>;
  const roughnessTextures = {} as Record<CasaTextureKey, THREE.Texture | null>;

  const repeatCache = new Map<string, THREE.Texture>();
  const bumpRepeatCache = new Map<string, THREE.Texture>();
  const roughRepeatCache = new Map<string, THREE.Texture>();

  const loader = isBrowser ? new THREE.TextureLoader() : null;

  for (const desc of CASA_TEXTURE_FILES) {
    const key = desc.key;

    let diffuse: THREE.Texture;
    if (loader) {
      diffuse = loader.load(
        desc.path,
        (loadedTex) => {
          configureDiffuseTexture(loadedTex, maxAniso);
          loadedTex.needsUpdate = true;
          // Propagate decoded image readiness to all pre-created repeating clones!
          const clones = clonesByKey[key];
          for (let i = 0; i < clones.length; i++) {
            const c = clones[i];
            c.source = loadedTex.source;
            c.needsUpdate = true;
          }
        },
        undefined,
        () => {
          // Non-fatal fallback: keep valid texture instance if network fails
        }
      );
      configureDiffuseTexture(diffuse, maxAniso);
    } else {
      // Headless / SSR safe stub texture
      diffuse = configureDiffuseTexture(new THREE.Texture(), maxAniso);
    }

    textures[key] = diffuse;
    trackedTextures.push(diffuse);

    const pbrPair = createProceduralPbrPair(key, maxAniso);
    bumpTextures[key] = pbrPair.bump;
    roughnessTextures[key] = pbrPair.rough;
    if (pbrPair.bump) trackedTextures.push(pbrPair.bump);
    if (pbrPair.rough) trackedTextures.push(pbrPair.rough);
  }

  const normalizeRepeat = (v: number): number =>
    Math.round(Math.max(0.05, v) * 100) / 100;

  const getRepeatingTexture = (
    key: CasaTextureKey,
    repeatX: number,
    repeatY: number
  ): THREE.Texture => {
    const rx = normalizeRepeat(repeatX);
    const ry = normalizeRepeat(repeatY);
    if (rx === 1 && ry === 1) {
      return textures[key];
    }
    const cacheKey = `${key}:${rx}x${ry}`;
    const cached = repeatCache.get(cacheKey);
    if (cached) return cached;

    const base = textures[key];
    const cloned = base.clone();
    cloned.source = base.source;
    cloned.wrapS = THREE.RepeatWrapping;
    cloned.wrapT = THREE.RepeatWrapping;
    cloned.colorSpace = THREE.SRGBColorSpace;
    cloned.anisotropy = maxAniso;
    cloned.repeat.set(rx, ry);
    cloned.needsUpdate = true;

    repeatCache.set(cacheKey, cloned);
    clonesByKey[key].push(cloned);
    trackedTextures.push(cloned);
    return cloned;
  };

  const getRepeatingLinear = (
    sourceMap: Record<CasaTextureKey, THREE.Texture | null>,
    cache: Map<string, THREE.Texture>,
    key: CasaTextureKey,
    repeatX: number,
    repeatY: number
  ): THREE.Texture | null => {
    const base = sourceMap[key];
    if (!base) return null;
    const rx = normalizeRepeat(repeatX);
    const ry = normalizeRepeat(repeatY);
    if (rx === 1 && ry === 1) return base;

    const cacheKey = `${key}:${rx}x${ry}`;
    const cached = cache.get(cacheKey);
    if (cached) return cached;

    const cloned = base.clone();
    cloned.source = base.source;
    cloned.wrapS = THREE.RepeatWrapping;
    cloned.wrapT = THREE.RepeatWrapping;
    cloned.colorSpace = THREE.NoColorSpace;
    cloned.anisotropy = maxAniso;
    cloned.repeat.set(rx, ry);
    cloned.needsUpdate = true;

    cache.set(cacheKey, cloned);
    trackedTextures.push(cloned);
    return cloned;
  };

  const getRepeatingBumpTexture = (
    key: CasaTextureKey,
    repeatX: number,
    repeatY: number
  ): THREE.Texture | null =>
    getRepeatingLinear(bumpTextures, bumpRepeatCache, key, repeatX, repeatY);

  const getRepeatingRoughnessTexture = (
    key: CasaTextureKey,
    repeatX: number,
    repeatY: number
  ): THREE.Texture | null =>
    getRepeatingLinear(roughnessTextures, roughRepeatCache, key, repeatX, repeatY);

  const getMaterialMaps = (
    key: CasaTextureKey,
    repeatX = 1,
    repeatY = 1
  ): CasaMaterialMapBundle => {
    const desc = DESCRIPTOR_BY_KEY[key];
    return {
      map: getRepeatingTexture(key, repeatX, repeatY),
      bumpMap: getRepeatingBumpTexture(key, repeatX, repeatY),
      roughnessMap: getRepeatingRoughnessTexture(key, repeatX, repeatY),
      bumpScale: desc.bumpScale,
      roughness: desc.roughness,
      metalness: desc.metalness,
    };
  };

  const dispose = () => {
    for (let i = 0; i < trackedTextures.length; i++) {
      trackedTextures[i].dispose();
    }
    trackedTextures.length = 0;
    repeatCache.clear();
    bumpRepeatCache.clear();
    roughRepeatCache.clear();
    for (const desc of CASA_TEXTURE_FILES) {
      clonesByKey[desc.key].length = 0;
    }
  };

  return {
    textures,
    bumpTextures,
    roughnessTextures,
    getRepeatingTexture,
    getRepeatingBumpTexture,
    getRepeatingRoughnessTexture,
    getMaterialMaps,
    dispose,
  };
}
