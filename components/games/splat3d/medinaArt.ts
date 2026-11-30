/**
 * Splat 3D: Medina Paintball — Moroccan Medina Neon Sunset 3D Arena
 *
 * Builds the entire 68×56m symmetrical courtyard matching every collider, ramp,
 * horseshoe arch, inflatable bunker, lantern, balcony, pickup pad, and central
 * beacon in `games/splat3d/arena.ts`:
 *  - Custom GLSL Neon Sunset Sky Dome (indigo zenith -> violet/magenta -> golden-amber horizon + sun disc + animated clouds)
 *  - Procedural PMREM Environment reflections (sunset + cyan/coral neon studio)
 *  - Texel-snapped PCFSoft dynamic sunset shadows
 *  - Real PBR brick/hardwood textures + procedural Moroccan Zellige floor & glossy speedball vinyl textures
 *  - Instanced architecture + distant silhouette Kasbah minarets & domes for horizon depth
 *  - Custom GLSL pulsing Fresnel & capture-ring Central Beacon Zone
 *  - Animated spinning Pickup Holo-Pads
 */

import * as THREE from "three";
import {
  createInitialPickups,
  getSplatMap,
} from "@/games/splat3d/arena";
import {
  ArenaArch,
  ArenaRamp,
  BeaconOwner,
  PickupKind,
  PickupNode,
  SplatMapDefinition,
  SplatMapId,
  TEAM_COLORS,
} from "@/games/splat3d/types";
import {
  buildGrandDistrictExtensions,
  createExtendedDistrictMaterials,
} from "./grandDistrictArt";
import {
  buildCasablancaCityExtensions,
  CasablancaMaterialBundle,
  createCasablancaMaterials,
  createWorldUVBoxGeometry,
} from "./casablancaArt";

export type MedinaQuality = "auto" | "high" | "low";

export interface MedinaArenaHandle {
  update: (
    dt: number,
    nowMs: number,
    cameraPos: THREE.Vector3,
    beaconOwner: BeaconOwner,
    beaconProgress: number,
    beaconContested: boolean,
    pickups?: PickupNode[]
  ) => void;
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Palette Constants
// ---------------------------------------------------------------------------

const CYAN_HEX = TEAM_COLORS.cyan.primaryInt; // 0x00f2fe
const CORAL_HEX = TEAM_COLORS.coral.primaryInt; // 0xff4b6e
const GOLD_HEX = 0xffd166;
const WHITE_HEX = 0xffffff;

const SUN_DIR = new THREE.Vector3(-0.62, 0.5, -0.6).normalize();

// ---------------------------------------------------------------------------
// Procedural Canvas Textures (Moroccan Zellige Courtyard + Speedball Vinyl)
// ---------------------------------------------------------------------------

function createZelligeCourtyardTextures(repeatX = 17, repeatY = 14): {
  diffuse: THREE.CanvasTexture | null;
  bump: THREE.CanvasTexture | null;
} {
  if (typeof document === "undefined") return { diffuse: null, bump: null };

  const size = 512;
  const diffCanvas = document.createElement("canvas");
  diffCanvas.width = size;
  diffCanvas.height = size;
  const ctx = diffCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  if (!ctx || !bCtx) return { diffuse: null, bump: null };

  // Warm sunlit Moroccan sandstone courtyard base
  ctx.fillStyle = "#c99a6b";
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = "#888888";
  bCtx.fillRect(0, 0, size, size);

  // Subtle stone grain texture (deterministic LCG)
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 4x4 sandstone flagstones with slight hue warmth variance
  const grid = 4;
  const cell = size / grid;
  for (let gx = 0; gx < grid; gx++) {
    for (let gy = 0; gy < grid; gy++) {
      const shade = (rand() - 0.5) * 16;
      const r = Math.min(255, Math.max(0, Math.round(205 + shade)));
      const g = Math.min(255, Math.max(0, Math.round(158 + shade * 0.85)));
      const b = Math.min(255, Math.max(0, Math.round(112 + shade * 0.65)));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(gx * cell + 3, gy * cell + 3, cell - 6, cell - 6);

      const bVal = Math.round(145 + (rand() - 0.5) * 20);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(gx * cell + 3, gy * cell + 3, cell - 6, cell - 6);

      // Mortar lines
      ctx.strokeStyle = "rgba(82, 52, 34, 0.62)";
      ctx.lineWidth = 4;
      ctx.strokeRect(gx * cell + 1.5, gy * cell + 1.5, cell - 3, cell - 3);

      bCtx.strokeStyle = "#303030";
      bCtx.lineWidth = 4;
      bCtx.strokeRect(gx * cell + 1.5, gy * cell + 1.5, cell - 3, cell - 3);
    }
  }

  // Fine terracotta / ochre speckles across flagstones
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 3.2;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright
      ? "rgba(255, 224, 178, 0.08)"
      : "rgba(96, 56, 32, 0.09)";
    ctx.fillRect(x, y, w, w);

    bCtx.fillStyle = bright ? "rgba(220,220,220,0.08)" : "rgba(60,60,60,0.08)";
    bCtx.fillRect(x, y, w, w);
  }

  // Subtle Moroccan Zellige geometric border frame + 8-point Khatam star accents
  ctx.strokeStyle = "rgba(232, 184, 78, 0.42)";
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  ctx.strokeStyle = "rgba(18, 188, 212, 0.34)";
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, size - 36, size - 36);

  const drawKhatamStar = (cx: number, cy: number, r: number, color: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (let k = 0; k < 2; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 4);
      ctx.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
      ctx.restore();
    }
    ctx.fillStyle = "rgba(24, 198, 218, 0.28)";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawKhatamStar(size * 0.5, size * 0.5, 36, "rgba(242, 194, 88, 0.45)");
  drawKhatamStar(cell, cell, 16, "rgba(20, 185, 210, 0.32)");
  drawKhatamStar(size - cell, cell, 16, "rgba(20, 185, 210, 0.32)");
  drawKhatamStar(cell, size - cell, 16, "rgba(20, 185, 210, 0.32)");
  drawKhatamStar(size - cell, size - cell, 16, "rgba(20, 185, 210, 0.32)");

  const diffuse = new THREE.CanvasTexture(diffCanvas);
  diffuse.colorSpace = THREE.SRGBColorSpace;
  diffuse.wrapS = THREE.RepeatWrapping;
  diffuse.wrapT = THREE.RepeatWrapping;
  diffuse.repeat.set(repeatX, repeatY);
  diffuse.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(repeatX, repeatY);
  bump.needsUpdate = true;

  return { diffuse, bump };
}

function createInflatableVinylTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Glossy vinyl panel gradient
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.5, "#e6edf7");
  grad.addColorStop(1, "#cfd9e8");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle welded vinyl seams
  ctx.strokeStyle = "rgba(18, 28, 48, 0.22)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.25);
  ctx.lineTo(size, size * 0.25);
  ctx.moveTo(0, size * 0.75);
  ctx.lineTo(size, size * 0.75);
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.stroke();

  // Sport speedball chevron band across middle
  ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
  for (let x = -size; x < size * 2; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, size * 0.42);
    ctx.lineTo(x + 22, size * 0.42);
    ctx.lineTo(x + 38, size * 0.58);
    ctx.lineTo(x + 16, size * 0.58);
    ctx.closePath();
    ctx.fill();
  }

  // Highlight specular line along seam
  ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.25 + 3);
  ctx.lineTo(size, size * 0.25 + 3);
  ctx.moveTo(0, size * 0.75 + 3);
  ctx.lineTo(size, size * 0.75 + 3);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Custom GLSL Neon Sunset Sky Dome
// ---------------------------------------------------------------------------

function createNeonSunsetSkyDome(radius = 360): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  geometry: THREE.SphereGeometry;
} {
  const geometry = new THREE.SphereGeometry(radius, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIR.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          v += amp * noise2(p);
          p = p * 2.04 + vec2(17.1, 9.2);
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float elev = clamp(d.y, -0.2, 1.0);

        // Twilight indigo zenith -> electric violet/magenta -> Moroccan amber-gold horizon
        vec3 colZenith = vec3(0.078, 0.063, 0.200);   // #141033
        vec3 colUpper  = vec3(0.245, 0.115, 0.420);   // twilight violet
        vec3 colMid    = vec3(0.660, 0.210, 0.475);   // neon sunset magenta
        vec3 colLow    = vec3(1.000, 0.541, 0.239);   // #ff8a3d Moroccan sunset orange
        vec3 colHoriz  = vec3(1.000, 0.820, 0.400);   // #ffd166 golden amber

        vec3 sky = mix(colHoriz, colLow, smoothstep(0.0, 0.13, elev));
        sky = mix(sky, colMid, smoothstep(0.10, 0.32, elev));
        sky = mix(sky, colUpper, smoothstep(0.28, 0.58, elev));
        sky = mix(sky, colZenith, smoothstep(0.52, 0.92, elev));

        // Subtle below-horizon warm desert dusk bounce
        if (d.y < 0.0) {
          sky = mix(colHoriz * 0.72, vec3(0.14, 0.08, 0.22), smoothstep(0.0, -0.25, d.y));
        }

        // Glowing sun disc + warm Mie scattering bloom
        vec3 sDir = normalize(uSunDir);
        float sunDot = max(dot(d, sDir), 0.0);
        float sunHalo = pow(sunDot, 7.0) * 0.48 + pow(sunDot, 42.0) * 0.55;
        float sunDisc = smoothstep(0.9965, 0.9988, sunDot);
        sky += vec3(1.0, 0.62, 0.26) * sunHalo;
        sky = mix(sky, vec3(1.0, 0.96, 0.82), sunDisc);

        // Subtle high-altitude Moroccan sunset cirrus clouds
        if (d.y > 0.04) {
          vec2 cloudUv = d.xz / (d.y + 0.26) * 1.45;
          cloudUv.x += uTime * 0.008;
          cloudUv.y -= uTime * 0.004;
          float n = fbm(cloudUv * 1.6);
          float cloudMask = smoothstep(0.50, 0.78, n) * smoothstep(0.04, 0.22, d.y) * smoothstep(0.85, 0.26, d.y);
          vec3 cloudLit = mix(vec3(0.95, 0.40, 0.54), vec3(1.0, 0.80, 0.44), pow(sunDot, 2.0) * 0.8 + 0.2);
          sky = mix(sky, cloudLit, cloudMask * 0.52);
        }

        // Crisp twilight stars near zenith
        if (d.y > 0.32) {
          vec2 starGrid = floor(d.xz / (d.y + 0.1) * 95.0);
          float h = hash21(starGrid);
          if (h > 0.993) {
            float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + h * 100.0);
            float starAlpha = smoothstep(0.32, 0.72, d.y) * twinkle * 0.65;
            sky += vec3(0.88, 0.93, 1.0) * starAlpha;
          }
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "MedinaNeonSunsetSky";
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, material, geometry };
}

// ---------------------------------------------------------------------------
// Procedural PMREM Sunset + Neon Studio Environment
// ---------------------------------------------------------------------------

function buildSunsetEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // Warm sunset gradient shell
  const shellGeo = new THREE.SphereGeometry(28, 24, 16);
  const shellMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vPos;
      void main() {
        float y = vPos.y;
        vec3 col = mix(vec3(0.24, 0.14, 0.28), vec3(1.0, 0.62, 0.30), smoothstep(-0.2, 0.08, y));
        col = mix(col, vec3(0.56, 0.20, 0.48), smoothstep(0.08, 0.42, y));
        col = mix(col, vec3(0.10, 0.08, 0.26), smoothstep(0.42, 0.95, y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const shell = new THREE.Mesh(shellGeo, shellMat);
  envScene.add(shell);

  // Golden sun highlight panel + Cyan/Coral neon bounce cards for metallic visors & wet paint
  const panelGeo = new THREE.PlaneGeometry(14, 8);
  const sunCardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.7, 0.85), side: THREE.DoubleSide });
  const cyanCardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.0, 1.45, 1.65), side: THREE.DoubleSide });
  const coralCardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.65, 0.35, 0.55), side: THREE.DoubleSide });

  const sunCard = new THREE.Mesh(panelGeo, sunCardMat);
  sunCard.position.copy(SUN_DIR).multiplyScalar(18);
  sunCard.lookAt(0, 0, 0);
  envScene.add(sunCard);

  const cyanCard = new THREE.Mesh(panelGeo, cyanCardMat);
  cyanCard.position.set(-18, 5, 0);
  cyanCard.lookAt(0, 0, 0);
  envScene.add(cyanCard);

  const coralCard = new THREE.Mesh(panelGeo, coralCardMat);
  coralCard.position.set(18, 5, 0);
  coralCard.lookAt(0, 0, 0);
  envScene.add(coralCard);

  const envRT = pmrem.fromScene(envScene, 0.035);

  shellGeo.dispose();
  shellMat.dispose();
  panelGeo.dispose();
  sunCardMat.dispose();
  cyanCardMat.dispose();
  coralCardMat.dispose();
  pmrem.dispose();

  return envRT;
}

// ---------------------------------------------------------------------------
// Custom GLSL Pulsing Fresnel / Capture-Ring Central Beacon Zone
// ---------------------------------------------------------------------------

function createBeaconWallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(GOLD_HEX) },
      uProgress: { value: 0 }, // 0..1 capture fill
      uContested: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uProgress;
      uniform float uContested;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      void main() {
        // Height fade: bright crisp base ring fading smoothly upward
        float baseBand = smoothstep(0.18, 0.0, vUv.y);
        float heightFade = pow(1.0 - vUv.y, 1.75);

        // Fresnel edge boost
        float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndv, 1.65);

        // Animated Moroccan diamond chevron energy scanlines
        float wave = sin((vUv.y * 16.0 - uTime * 3.4)) * 0.5 + 0.5;
        float diamond = abs(fract(vUv.x * 24.0 + vUv.y * 3.0 - uTime * 0.35) - 0.5);
        float lattice = smoothstep(0.46, 0.38, diamond) * 0.25;

        // Capture progress radial sweep highlight
        float progBoost = vUv.y < (0.14 + uProgress * 0.52) ? 0.28 : 0.0;

        // Contested strobe flash
        float strobe = uContested > 0.5 ? (0.55 + 0.45 * sin(uTime * 16.0)) : 1.0;

        vec3 col = mix(uColor, vec3(1.0), baseBand * 0.45 + uContested * 0.35);
        float alpha = clamp((baseBand * 0.72 + (fresnel * 0.52 + lattice + wave * 0.12 + progBoost) * heightFade) * strobe, 0.0, 0.85);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createBeaconFloorRingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(GOLD_HEX) },
      uProgress: { value: 0 },
      uContested: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uProgress;
      uniform float uContested;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        // Outer crisp neon boundary ring + inner concentric pulses
        float outerRing = smoothstep(0.92, 0.97, r) * smoothstep(1.0, 0.985, r);
        float innerRing = smoothstep(0.32, 0.35, r) * smoothstep(0.38, 0.35, r) * 0.55;
        float pulseWave = fract(r * 2.2 - uTime * 0.55);
        float ripple = smoothstep(0.86, 0.98, pulseWave) * (1.0 - r) * 0.38;

        // Radial progress arc (starts at -Z north, sweeps clockwise)
        float ang = (atan(p.x, -p.y) + 3.14159265) / 6.2831853;
        float arcBand = smoothstep(0.80, 0.84, r) * smoothstep(0.91, 0.87, r);
        float arcFill = step(ang, max(0.02, uProgress)) * arcBand * 0.72;

        // 8-spoke Moroccan compass ticks
        float spoke = pow(abs(cos(atan(p.y, p.x) * 4.0)), 32.0) * smoothstep(0.36, 0.82, r) * (1.0 - smoothstep(0.82, 0.94, r)) * 0.35;

        float flash = uContested > 0.5 ? (0.5 + 0.5 * sin(uTime * 16.0)) : 1.0;
        float alpha = clamp((outerRing * 0.95 + innerRing + ripple + arcFill + spoke) * flash, 0.0, 0.92);
        if (alpha < 0.01) discard;

        vec3 col = mix(uColor, vec3(1.0), outerRing * 0.35 + uContested * 0.45);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

// ---------------------------------------------------------------------------
// Exact Sloped Ramp Geometry Helper (matches `sampleRampHeight` in arena.ts)
// ---------------------------------------------------------------------------

function createExactRampGeometry(ramp: ArenaRamp): THREE.BufferGeometry {
  const hw = ramp.w / 2;
  const hd = ramp.d / 2;
  const y0 = ramp.yLow;
  const y1 = ramp.yHigh;

  // Height of each of the 4 top corners: (-hw, -hd), (+hw, -hd), (+hw, +hd), (-hw, +hd)
  let hNW = y0;
  let hNE = y0;
  let hSE = y0;
  let hSW = y0;
  if (ramp.dir === "+x") {
    hNE = y1;
    hSE = y1;
  } else if (ramp.dir === "-x") {
    hNW = y1;
    hSW = y1;
  } else if (ramp.dir === "+z") {
    hSW = y1;
    hSE = y1;
  } else {
    hNW = y1;
    hNE = y1;
  }

  // Bottom corners at y = y0
  const bNW = [-hw, y0, -hd];
  const bNE = [hw, y0, -hd];
  const bSE = [hw, y0, hd];
  const bSW = [-hw, y0, hd];

  const tNW = [-hw, hNW, -hd];
  const tNE = [hw, hNE, -hd];
  const tSE = [hw, hSE, hd];
  const tSW = [-hw, hSW, hd];

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (a: number[], b: number[], c: number[], uvScale = 0.45) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    // World-aligned UVs for crisp sandstone tiling
    const addUv = (v: number[]) => {
      uvs.push((v[0] + v[2]) * uvScale, v[1] * uvScale + v[0] * 0.25);
    };
    addUv(a);
    addUv(b);
    addUv(c);
  };

  // Top sloped walkable face (CCW upward normal)
  positions.push(
    tNW[0], tNW[1], tNW[2],
    tSW[0], tSW[1], tSW[2],
    tSE[0], tSE[1], tSE[2],
    tNW[0], tNW[1], tNW[2],
    tSE[0], tSE[1], tSE[2],
    tNE[0], tNE[1], tNE[2]
  );
  const uLen = Math.hypot(ramp.w, y1 - y0) * 0.42;
  const vLen = ramp.d * 0.42;
  uvs.push(0, 0, 0, vLen, uLen, vLen, 0, 0, uLen, vLen, uLen, 0);

  // North side (-hd): outward normal -Z
  pushTri(bNW, tNW, tNE);
  pushTri(bNW, tNE, bNE);

  // South side (+hd): outward normal +Z
  pushTri(bSW, bSE, tSE);
  pushTri(bSW, tSE, tSW);

  // West side (-hw): outward normal -X
  pushTri(bNW, bSW, tSW);
  pushTri(bNW, tSW, tNW);

  // East side (+hw): outward normal +X
  pushTri(bNE, tNE, tSE);
  pushTri(bNE, tSE, bSE);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Moroccan Horseshoe Arch Decorative Spandrel Mesh (Zero Collision Change!)
// ---------------------------------------------------------------------------

function buildArchVisual(
  arch: ArenaArch,
  sandstoneMat: THREE.Material,
  kasbahMat: THREE.Material,
  goldTrimMat: THREE.Material,
  neonMat: THREE.Material,
  lanternGlowMat: THREE.Material,
  darkIronMat: THREE.Material,
  geometriesToDispose: THREE.BufferGeometry[]
): THREE.Group {
  const group = new THREE.Group();
  group.name = arch.id;
  group.position.set(arch.x, arch.y, arch.z);

  const halfSpan = arch.span / 2;
  const pOffset = halfSpan - arch.pillarWidth / 2;
  const lintelH = Math.max(0.4, arch.height - arch.openingHeight);
  const innerSpan = arch.span - arch.pillarWidth * 2;

  // Build in local "ns" orientation (span along X, thickness along Z), then rotate 90deg for "ew"
  if (arch.orientation === "ew") {
    group.rotation.y = Math.PI / 2;
  }

  // Two solid side pillars matching exact colliders
  const pillarGeo = new THREE.BoxGeometry(arch.pillarWidth, arch.height, arch.thickness);
  geometriesToDispose.push(pillarGeo);
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(pillarGeo, kasbahMat);
    pillar.position.set(side * pOffset, arch.height / 2, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);

    // Decorative carved stone base plinth & capital collar
    const baseGeo = new THREE.BoxGeometry(arch.pillarWidth + 0.14, 0.35, arch.thickness + 0.14);
    geometriesToDispose.push(baseGeo);
    const base = new THREE.Mesh(baseGeo, sandstoneMat);
    base.position.set(side * pOffset, 0.175, 0);
    base.receiveShadow = true;
    group.add(base);

    const capGeo = new THREE.BoxGeometry(arch.pillarWidth + 0.18, 0.24, arch.thickness + 0.18);
    geometriesToDispose.push(capGeo);
    const cap = new THREE.Mesh(capGeo, sandstoneMat);
    cap.position.set(side * pOffset, arch.openingHeight - 0.12, 0);
    group.add(cap);
  }

  // Top lintel matching exact collider
  const lintelGeo = new THREE.BoxGeometry(arch.span, lintelH, arch.thickness);
  geometriesToDispose.push(lintelGeo);
  const lintel = new THREE.Mesh(lintelGeo, kasbahMat);
  lintel.position.set(0, arch.openingHeight + lintelH / 2, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  group.add(lintel);

  // Crown cornice + Moroccan stepped battlements along arch top
  const corniceGeo = new THREE.BoxGeometry(arch.span + 0.28, 0.22, arch.thickness + 0.26);
  geometriesToDispose.push(corniceGeo);
  const cornice = new THREE.Mesh(corniceGeo, sandstoneMat);
  cornice.position.set(0, arch.height + 0.11, 0);
  cornice.castShadow = true;
  group.add(cornice);

  const merlonGeo = new THREE.BoxGeometry(0.46, 0.42, 0.32);
  geometriesToDispose.push(merlonGeo);
  const merlonCount = 7;
  for (let i = 0; i < merlonCount; i++) {
    const mx = -halfSpan + 0.38 + (i / (merlonCount - 1)) * (arch.span - 0.76);
    const m = new THREE.Mesh(merlonGeo, sandstoneMat);
    m.position.set(mx, arch.height + 0.4, 0);
    m.castShadow = true;
    group.add(m);
  }

  // Sculpted Horseshoe Arch inner curved rim (stays strictly at top of opening > 3.1m, zero player collision!)
  const archR = innerSpan * 0.5;
  const ringGeo = new THREE.TorusGeometry(archR * 0.98, 0.14, 8, 22, Math.PI);
  geometriesToDispose.push(ringGeo);
  const archSpringY = arch.openingHeight - archR * 0.34;
  for (const fz of [-arch.thickness * 0.46, arch.thickness * 0.46]) {
    const rim = new THREE.Mesh(ringGeo, goldTrimMat);
    rim.position.set(0, archSpringY, fz);
    group.add(rim);
  }

  // Glowing neon strip lining the horseshoe arch crown on both faces
  const neonArcGeo = new THREE.TorusGeometry(archR * 0.91, 0.048, 6, 22, Math.PI);
  geometriesToDispose.push(neonArcGeo);
  for (const fz of [-arch.thickness * 0.49, arch.thickness * 0.49]) {
    const neonRim = new THREE.Mesh(neonArcGeo, neonMat);
    neonRim.position.set(0, archSpringY, fz);
    group.add(neonRim);
  }

  // Hanging Moroccan Brass Lantern suspended from arch center crown (high clearance > 3.35m)
  const chainGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6);
  const cageGeo = new THREE.OctahedronGeometry(0.22, 0);
  const capConeGeo = new THREE.ConeGeometry(0.24, 0.18, 6);
  geometriesToDispose.push(chainGeo, cageGeo, capConeGeo);

  const chain = new THREE.Mesh(chainGeo, darkIronMat);
  chain.position.set(0, arch.openingHeight - 0.21, 0);
  group.add(chain);

  const lanternCap = new THREE.Mesh(capConeGeo, darkIronMat);
  lanternCap.position.set(0, arch.openingHeight - 0.44, 0);
  group.add(lanternCap);

  const lanternCore = new THREE.Mesh(cageGeo, lanternGlowMat);
  lanternCore.position.set(0, arch.openingHeight - 0.62, 0);
  lanternCore.scale.set(0.82, 1.15, 0.82);
  group.add(lanternCore);

  return group;
}

// ---------------------------------------------------------------------------
// Main Arena Builder
// ---------------------------------------------------------------------------

interface PickupVisualSlot {
  id: string;
  kind: PickupKind;
  group: THREE.Group;
  iconMesh: THREE.Object3D;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  baseY: number;
}

export function buildMedinaSunsetArena(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  quality: MedinaQuality = "auto",
  mapOrId: SplatMapId | SplatMapDefinition = "medina_courtyard"
): MedinaArenaHandle {
  return buildSplatArena(scene, renderer, mapOrId, quality);
}

export function buildSplatArena(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  mapOrId?: SplatMapId | SplatMapDefinition,
  quality: MedinaQuality = "auto"
): MedinaArenaHandle {
  const map = getSplatMap(mapOrId);
  const isCasablanca = map.id === "casablanca_streets" || map.halfX >= 70;
  const isBigDistrict = isCasablanca || map.id === "grand_souk_district" || map.halfX > 40;
  const beaconCfg = map.beacon;

  const root = new THREE.Group();
  root.name = `SplatArenaRoot_${map.id}`;
  scene.add(root);

  // Track all GPU resources for leak-free disposal
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTextures.push(t);
    return t;
  };

  // -------------------------------------------------------------------------
  // 1. Renderer Shadow Config, Tone Mapping, PMREM Environment & Fog
  // -------------------------------------------------------------------------
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = isCasablanca ? 1.15 : isBigDistrict ? 1.12 : 1.08;

  const envRT = buildSunsetEnvironment(renderer);
  const prevEnv = scene.environment;
  const prevFog = scene.fog;
  scene.environment = envRT.texture;
  const fogHex = new THREE.Color(map.theme?.fogColorHex ?? "#2b1944").getHex();
  scene.fog = new THREE.FogExp2(
    fogHex,
    isCasablanca ? 0.0029 : isBigDistrict ? 0.0046 : 0.0086
  );

  // -------------------------------------------------------------------------
  // 2. Custom GLSL Neon Sunset Sky Dome
  // -------------------------------------------------------------------------
  const sky = createNeonSunsetSkyDome(isCasablanca ? 480 : isBigDistrict ? 380 : 280);
  trackGeo(sky.geometry);
  trackMat(sky.material);
  scene.add(sky.mesh);

  // -------------------------------------------------------------------------
  // 3. Lighting & Texel-Snapped Dynamic Sunset Shadows
  // -------------------------------------------------------------------------
  const hemiLight = new THREE.HemisphereLight(
    0xffcc92,
    isCasablanca ? 0x523978 : isBigDistrict ? 0x4b326e : 0x3b2458,
    isCasablanca ? 1.14 : isBigDistrict ? 1.08 : 0.9
  );
  root.add(hemiLight);

  const shadowMapSize = quality === "low" ? 1024 : 2048;
  // On massive 176x132m Casablanca, follow camera with a crisp 48m radius texel-snapped box!
  const shadowHalfExtent = isCasablanca
    ? 48
    : Math.ceil(Math.hypot(map.halfX, map.halfZ) * 0.94);
  const sunDist = isCasablanca ? 112 : isBigDistrict ? 96 : 72;
  const sunLight = new THREE.DirectionalLight(0xffb86b, 2.3);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  sunLight.shadow.camera.left = -shadowHalfExtent;
  sunLight.shadow.camera.right = shadowHalfExtent;
  sunLight.shadow.camera.top = shadowHalfExtent;
  sunLight.shadow.camera.bottom = -shadowHalfExtent;
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = isCasablanca ? 255 : isBigDistrict ? 215 : 145;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.036;

  // Texel-snap directional sun target so shadow texels never swim
  const texelWorldSize = (shadowHalfExtent * 2) / shadowMapSize;
  const snappedTargetX = Math.round(0 / texelWorldSize) * texelWorldSize;
  const snappedTargetZ = Math.round(0 / texelWorldSize) * texelWorldSize;
  sunLight.target.position.set(snappedTargetX, 0, snappedTargetZ);
  sunLight.position
    .copy(SUN_DIR)
    .multiplyScalar(sunDist)
    .add(sunLight.target.position);
  root.add(sunLight, sunLight.target);

  // Subtle Cyan (West) & Coral (East) Team-Base Rim Lights + Dynamic Central Beacon Light
  const baseLightX = Math.max(20, map.halfX - 7.5);
  const westCyanLight = new THREE.PointLight(CYAN_HEX, 2.1, isBigDistrict ? 36 : 28, 1.5);
  westCyanLight.position.set(-baseLightX, 5.2, 0);
  root.add(westCyanLight);

  const eastCoralLight = new THREE.PointLight(CORAL_HEX, 2.1, isBigDistrict ? 36 : 28, 1.5);
  eastCoralLight.position.set(baseLightX, 5.2, 0);
  root.add(eastCoralLight);

  const beaconLight = new THREE.PointLight(GOLD_HEX, 2.0, isBigDistrict ? 24 : 20, 1.55);
  beaconLight.position.set(beaconCfg.x, 2.8, beaconCfg.z);
  root.add(beaconLight);

  // -------------------------------------------------------------------------
  // 4. Photographic PBR Textures + Procedural Moroccan Zellige & Vinyl
  // -------------------------------------------------------------------------
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const texLoader = new THREE.TextureLoader();

  const loadPbrTex = (url: string, isColor: boolean, rx: number, ry: number): THREE.Texture => {
    const t = texLoader.load(url);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = maxAniso;
    return trackTex(t);
  };

  // Real PBR Brick (tinted warm Moroccan terracotta & ochre sandstone)
  const brickDiff = loadPbrTex("/textures/shooter/brick_diffuse.jpg", true, 3, 2);
  const brickBump = loadPbrTex("/textures/shooter/brick_bump.jpg", false, 3, 2);
  const brickRough = loadPbrTex("/textures/shooter/brick_roughness.jpg", false, 3, 2);

  // Separate UV scale for long perimeter walls so bricks never stretch
  const wallBrickDiff = loadPbrTex("/textures/shooter/brick_diffuse.jpg", true, 16, 2.5);
  const wallBrickBump = loadPbrTex("/textures/shooter/brick_bump.jpg", false, 16, 2.5);
  const wallBrickRough = loadPbrTex("/textures/shooter/brick_roughness.jpg", false, 16, 2.5);

  // Real PBR Hardwood (Medina crates & cedar balcony trim)
  const woodDiff = loadPbrTex("/textures/shooter/hardwood2_diffuse.jpg", true, 1, 1);
  const woodBump = loadPbrTex("/textures/shooter/hardwood2_bump.jpg", false, 1, 1);
  const woodRough = loadPbrTex("/textures/shooter/hardwood2_roughness.jpg", false, 1, 1);

  // Procedural Zellige floor & glossy speedball vinyl (scaled proportionally to map dimensions)
  const zellige = createZelligeCourtyardTextures(
    Math.max(12, Math.round(map.halfX / 2)),
    Math.max(10, Math.round(map.halfZ / 2))
  );
  if (zellige.diffuse) {
    zellige.diffuse.anisotropy = maxAniso;
    trackTex(zellige.diffuse);
  }
  if (zellige.bump) {
    zellige.bump.anisotropy = maxAniso;
    trackTex(zellige.bump);
  }

  const vinylTex = createInflatableVinylTexture();
  if (vinylTex) {
    vinylTex.anisotropy = maxAniso;
    trackTex(vinylTex);
  }

  const tracker = { trackGeo, trackMat, trackTex };
  const extMats = createExtendedDistrictMaterials(tracker, {
    brickDiff,
    brickBump,
    brickRough,
    woodDiff,
    woodBump,
    woodRough,
    maxAniso,
  });
  const casaMats: CasablancaMaterialBundle | null = isCasablanca
    ? createCasablancaMaterials(renderer, tracker)
    : null;

  // Materials
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4dec4,
      map: zellige.diffuse,
      bumpMap: zellige.bump,
      bumpScale: 0.03,
      roughness: 0.72,
      metalness: 0.06,
      envMapIntensity: 0.75,
    })
  );

  const outerDesertMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2442,
      roughness: 0.94,
      metalness: 0.02,
    })
  );

  const kasbahWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd98a5f, // Warm Marrakech terracotta kasbah
      map: wallBrickDiff,
      bumpMap: wallBrickBump,
      bumpScale: 0.06,
      roughnessMap: wallBrickRough,
      roughness: 0.82,
      metalness: 0.05,
    })
  );

  const kasbahBlockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc9368,
      map: brickDiff,
      bumpMap: brickBump,
      bumpScale: 0.055,
      roughnessMap: brickRough,
      roughness: 0.8,
      metalness: 0.05,
    })
  );

  const sandstoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6be8a, // Golden Moroccan ochre sandstone
      map: brickDiff,
      bumpMap: brickBump,
      bumpScale: 0.04,
      roughnessMap: brickRough,
      roughness: 0.75,
      metalness: 0.06,
    })
  );

  const balconyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdfb17d,
      map: brickDiff,
      bumpMap: brickBump,
      bumpScale: 0.045,
      roughnessMap: brickRough,
      roughness: 0.72,
      metalness: 0.08,
    })
  );

  const fountainStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xead0a8,
      map: brickDiff,
      bumpMap: brickBump,
      bumpScale: 0.035,
      roughness: 0.56,
      metalness: 0.12,
      envMapIntensity: 0.95,
    })
  );

  const crateWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8a36c,
      map: woodDiff,
      bumpMap: woodBump,
      bumpScale: 0.05,
      roughnessMap: woodRough,
      roughness: 0.68,
      metalness: 0.08,
    })
  );

  const cedarTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6e3d28,
      map: woodDiff,
      roughness: 0.64,
      metalness: 0.12,
    })
  );

  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2230,
      roughness: 0.42,
      metalness: 0.78,
    })
  );

  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4c459,
      roughness: 0.28,
      metalness: 0.78,
      emissive: 0x664010,
      emissiveIntensity: 0.25,
    })
  );

  const neonCyanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: CYAN_HEX,
      emissive: CYAN_HEX,
      emissiveIntensity: 1.8,
      roughness: 0.15,
      metalness: 0.2,
    })
  );

  const neonCoralMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: CORAL_HEX,
      emissive: CORAL_HEX,
      emissiveIntensity: 1.8,
      roughness: 0.15,
      metalness: 0.2,
    })
  );

  const neonGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: GOLD_HEX,
      emissive: 0xffa62b,
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.25,
    })
  );

  const inflatableCyanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0bc5e8,
      map: vinylTex,
      roughness: 0.22,
      metalness: 0.08,
      emissive: 0x00495c,
      emissiveIntensity: 0.28,
      envMapIntensity: 1.35,
    })
  );

  const inflatableCoralMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4436c,
      map: vinylTex,
      roughness: 0.22,
      metalness: 0.08,
      emissive: 0x5c1122,
      emissiveIntensity: 0.28,
      envMapIntensity: 1.35,
    })
  );

  const inflatableNeutralMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      map: vinylTex,
      roughness: 0.22,
      metalness: 0.08,
      emissive: 0x4d3108,
      emissiveIntensity: 0.22,
      envMapIntensity: 1.35,
    })
  );

  const inflatableBaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161b28,
      roughness: 0.55,
      metalness: 0.3,
    })
  );

  // -------------------------------------------------------------------------
  // 5. Courtyard Floor + Outer Medina Desert Apron
  // -------------------------------------------------------------------------
  const floorGeo = trackGeo(new THREE.PlaneGeometry(map.halfX * 2, map.halfZ * 2));
  const floorMesh = new THREE.Mesh(
    floorGeo,
    casaMats ? casaMats.sidewalkFloorMat : floorMat
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = true;
  root.add(floorMesh);

  const apronSpan = Math.max(260, Math.max(map.halfX, map.halfZ) * 6.5);
  const apronGeo = trackGeo(new THREE.PlaneGeometry(apronSpan, apronSpan));
  const apronMesh = new THREE.Mesh(apronGeo, outerDesertMat);
  apronMesh.rotation.x = -Math.PI / 2;
  apronMesh.position.y = -0.08;
  root.add(apronMesh);

  // Subtle glowing team-side floor lane lines (West cyan / East coral) flush on floor
  if (!isCasablanca) {
    const laneX = isBigDistrict ? map.halfX - 14.5 : 22.5;
    const laneStripGeo = trackGeo(new THREE.PlaneGeometry(0.18, map.halfZ * 2 - 4));
    const westLane = new THREE.Mesh(laneStripGeo, neonCyanMat);
    westLane.rotation.x = -Math.PI / 2;
    westLane.position.set(-laneX, 0.012, 0);
    root.add(westLane);

    const eastLane = new THREE.Mesh(laneStripGeo, neonCoralMat);
    eastLane.rotation.x = -Math.PI / 2;
    eastLane.position.set(laneX, 0.012, 0);
    root.add(eastLane);
  }

  // -------------------------------------------------------------------------
  // 6. All map.boxes (Exact Colliders + World-Space UV Textures + Architectural Detailing)
  // -------------------------------------------------------------------------
  const crateBraceMatrices: THREE.Matrix4[] = [];
  const merlonMatrices: THREE.Matrix4[] = [];
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();

  for (const b of map.boxes) {
    const isPerimeter =
      b.id.startsWith("wall_") ||
      b.id.startsWith("gd_wall_") ||
      b.id.startsWith("cs_wall_");
    const isClassicTower = b.id.startsWith("tower_");

    const casaStyleMat = casaMats?.byStyle[b.style];
    let mat: THREE.Material = sandstoneMat;
    if (casaStyleMat) mat = casaStyleMat;
    else if (isPerimeter) mat = kasbahWallMat;
    else if (extMats.byStyle[b.style]) mat = extMats.byStyle[b.style]!;
    else if (b.style === "kasbah") mat = kasbahBlockMat;
    else if (b.style === "crate") mat = crateWoodMat;
    else if (b.style === "balcony") mat = balconyMat;
    else if (b.style === "fountain") mat = fountainStoneMat;

    // World-space UV scaling on Casablanca generated PBR textures so walls & alleys NEVER stretch!
    const tileMeters = casaMats?.tileSizeByStyle[b.style];
    const geo = trackGeo(
      tileMeters
        ? createWorldUVBoxGeometry(b.w, b.h, b.d, tileMeters)
        : new THREE.BoxGeometry(b.w, b.h, b.d)
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.x, b.y + b.h / 2, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);

    // Architectural trim & flair strictly honoring collider footprint
    if (isPerimeter) {
      // Stepped Moroccan Kasbah crenellations along top of perimeter walls
      const alongX = b.w > b.d;
      const span = alongX ? b.w - 2 : b.d - 2;
      const count = Math.floor(span / 2.6);
      for (let i = 0; i < count; i++) {
        const offset = -span / 2 + (i + 0.5) * (span / count);
        _p.set(
          alongX ? b.x + offset : b.x,
          b.y + b.h + 0.42,
          alongX ? b.z : b.z + offset
        );
        _q.identity();
        _s.set(alongX ? 1.0 : 0.72, 0.84, alongX ? 0.72 : 1.0);
        _m.compose(_p, _q, _s);
        merlonMatrices.push(_m.clone());
      }

      // Glowing team neon horizon band on West (cyan) & East (coral) walls
      if (b.teamTint) {
        const stripMat = b.teamTint === "cyan" ? neonCyanMat : neonCoralMat;
        const inwardX = b.teamTint === "cyan" ? b.x + b.w / 2 + 0.03 : b.x - b.w / 2 - 0.03;
        const bandGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.16, b.d - 6));
        const band = new THREE.Mesh(bandGeo, stripMat);
        band.position.set(inwardX, Math.min(b.h - 1.2, 5.2), b.z);
        root.add(band);
      } else {
        // Warm sunset gold neon accent trim along North & South walls
        const inwardZ = b.z < 0 ? b.z + b.d / 2 + 0.03 : b.z - b.d / 2 - 0.03;
        const bandGeo = trackGeo(new THREE.BoxGeometry(b.w - 10, 0.12, 0.06));
        const band = new THREE.Mesh(bandGeo, neonGoldMat);
        band.position.set(b.x, Math.min(b.h - 1.0, 5.4), inwardZ);
        root.add(band);
      }
    } else if (b.style === "balcony" && !b.buildingId) {
      // Carved cedar cornice moulding beneath classic balcony edge + glowing gold accent bar
      const edgeZ = b.z < 0 ? b.z + b.d / 2 + 0.04 : b.z - b.d / 2 - 0.04;
      const trimGeo = trackGeo(new THREE.BoxGeometry(b.w + 0.1, 0.24, 0.1));
      const trim = new THREE.Mesh(trimGeo, cedarTrimMat);
      trim.position.set(b.x, b.y + b.h - 0.14, edgeZ);
      root.add(trim);

      const glowBarGeo = trackGeo(new THREE.BoxGeometry(b.w - 1.2, 0.07, 0.06));
      const glowBar = new THREE.Mesh(glowBarGeo, neonGoldMat);
      glowBar.position.set(b.x, b.y + b.h - 0.34, edgeZ);
      root.add(glowBar);

      // Decorative vertical arcade ribs on the inner balcony facade
      const ribGeo = trackGeo(new THREE.BoxGeometry(0.35, b.h - 0.3, 0.14));
      for (const rx of [-6.2, -2.1, 2.1, 6.2]) {
        const rib = new THREE.Mesh(ribGeo, sandstoneMat);
        rib.position.set(b.x + rx, b.y + (b.h - 0.3) / 2, edgeZ);
        root.add(rib);
      }
    } else if (b.style === "sniper_parapet" || b.style === "casa_balcony_rail") {
      // Crisp sniper parapet / Art-Deco wrought-iron balcony top rail accent!
      const lipMat =
        b.teamTint === "cyan"
          ? neonCyanMat
          : b.teamTint === "coral"
            ? neonCoralMat
            : b.style === "casa_balcony_rail"
              ? goldTrimMat
              : neonGoldMat;
      const lipGeo = trackGeo(new THREE.BoxGeometry(b.w + 0.04, 0.065, b.d + 0.04));
      const lip = new THREE.Mesh(lipGeo, lipMat);
      lip.position.set(b.x, b.y + b.h - 0.02, b.z);
      root.add(lip);
    } else if (b.style === "window_sill") {
      // Carved cedar window sill ledge so every shootable room window is crystal clear!
      const sillCapGeo = trackGeo(new THREE.BoxGeometry(b.w + 0.08, 0.09, b.d + 0.14));
      const sillCap = new THREE.Mesh(sillCapGeo, cedarTrimMat);
      sillCap.position.set(b.x, b.y + b.h - 0.04, b.z);
      root.add(sillCap);
    } else if (b.style === "shop_counter") {
      // Brass trim bar on Ba Ali's Hanout counter
      const capGeo = trackGeo(new THREE.BoxGeometry(b.w + 0.08, 0.08, b.d + 0.12));
      const cap = new THREE.Mesh(capGeo, goldTrimMat);
      cap.position.set(b.x, b.y + b.h - 0.03, b.z);
      root.add(cap);
    } else if (b.style === "metal_crate") {
      // Neon paintball cargo band on tactical metal crates
      const stripMat = b.teamTint === "cyan" ? neonCyanMat : b.teamTint === "coral" ? neonCoralMat : neonGoldMat;
      const bandGeo = trackGeo(new THREE.BoxGeometry(b.w + 0.03, 0.08, b.d + 0.03));
      const band = new THREE.Mesh(bandGeo, stripMat);
      band.position.set(b.x, b.y + b.h * 0.72, b.z);
      root.add(band);
    } else if (b.style === "fountain") {
      // Subtle beveled gold-edged stone cap on central courtyard cover walls
      const capGeo = trackGeo(new THREE.BoxGeometry(b.w + 0.06, 0.08, b.d + 0.06));
      const cap = new THREE.Mesh(capGeo, goldTrimMat);
      cap.position.set(b.x, b.y + b.h - 0.04, b.z);
      root.add(cap);
    } else if (b.style === "crate") {
      // Dark metal corner straps around wooden Medina crates (instanced!)
      for (const sx of [-b.w / 2, b.w / 2]) {
        for (const sz of [-b.d / 2, b.d / 2]) {
          _p.set(b.x + sx * 0.99, b.y + b.h / 2, b.z + sz * 0.99);
          _q.identity();
          _s.set(0.09, b.h + 0.01, 0.09);
          _m.compose(_p, _q, _s);
          crateBraceMatrices.push(_m.clone());
        }
      }
    } else if (
      (b.id.startsWith("spawn_wall_") ||
        b.id.startsWith("gd_spawn_wall_") ||
        b.id.startsWith("cs_spawn_wall_")) &&
      b.teamTint
    ) {
      // Team neon emblem bar on both faces of spawn anti-camp walls
      const tMat = b.teamTint === "cyan" ? neonCyanMat : neonCoralMat;
      const stripGeo = trackGeo(new THREE.BoxGeometry(b.w + 0.06, 0.16, b.d - 0.8));
      const strip = new THREE.Mesh(stripGeo, tMat);
      strip.position.set(b.x, b.y + b.h - 0.35, b.z);
      root.add(strip);
    } else if (isClassicTower) {
      // Decorative Kasbah tower crown, glowing neon slit windows & Moroccan finial spire (above y = 4.4m)
      const capGeo = trackGeo(new THREE.BoxGeometry(b.w + 0.24, 0.26, b.d + 0.24));
      const cap = new THREE.Mesh(capGeo, sandstoneMat);
      cap.position.set(b.x, b.y + b.h + 0.13, b.z);
      cap.castShadow = true;
      root.add(cap);

      const domeGeo = trackGeo(new THREE.SphereGeometry(1.1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58));
      const dome = new THREE.Mesh(domeGeo, sandstoneMat);
      dome.position.set(b.x, b.y + b.h + 0.22, b.z);
      dome.castShadow = true;
      root.add(dome);

      const spireGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.9, 8));
      const spire = new THREE.Mesh(spireGeo, goldTrimMat);
      spire.position.set(b.x, b.y + b.h + 1.55, b.z);
      root.add(spire);

      // Glowing arched window accent in team color
      const winMat = b.teamTint === "cyan" ? neonCyanMat : neonCoralMat;
      const winGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.9, b.d + 0.06));
      const win1 = new THREE.Mesh(winGeo, winMat);
      win1.position.set(b.x, b.y + b.h - 1.15, b.z);
      root.add(win1);

      const winGeo2 = trackGeo(new THREE.BoxGeometry(b.w + 0.06, 0.9, 0.28));
      const win2 = new THREE.Mesh(winGeo2, winMat);
      win2.position.set(b.x, b.y + b.h - 1.15, b.z);
      root.add(win2);
    }
  }

  // Instanced Merlons (1 draw call for all perimeter crenellations!)
  if (merlonMatrices.length > 0) {
    const merlonGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const merlonInst = new THREE.InstancedMesh(merlonGeo, sandstoneMat, merlonMatrices.length);
    merlonInst.castShadow = true;
    merlonInst.receiveShadow = true;
    for (let i = 0; i < merlonMatrices.length; i++) {
      merlonInst.setMatrixAt(i, merlonMatrices[i]);
    }
    merlonInst.instanceMatrix.needsUpdate = true;
    root.add(merlonInst);
  }

  // Instanced Crate Corner Braces (1 draw call!)
  if (crateBraceMatrices.length > 0) {
    const braceGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const braceInst = new THREE.InstancedMesh(braceGeo, darkIronMat, crateBraceMatrices.length);
    for (let i = 0; i < crateBraceMatrices.length; i++) {
      braceInst.setMatrixAt(i, crateBraceMatrices[i]);
    }
    braceInst.instanceMatrix.needsUpdate = true;
    root.add(braceInst);
  }

  // -------------------------------------------------------------------------
  // 7. All map.ramps (Exact Sloped Wedges + 4-Direction Side Guide Rails!)
  // -------------------------------------------------------------------------
  for (const ramp of map.ramps) {
    const rampGeo = trackGeo(createExactRampGeometry(ramp));
    const rampMat =
      ramp.style === "carpet_stairs"
        ? (casaMats ? casaMats.carpetStairsMat : extMats.carpetStairsMat)
        : ramp.style === "wood_plank"
          ? extMats.woodPlankMat
          : ramp.style === "kasbah"
            ? kasbahBlockMat
            : casaMats?.byStyle.casa_sidewalk ?? sandstoneMat;
    const rampMesh = new THREE.Mesh(rampGeo, rampMat);
    rampMesh.position.set(ramp.x, 0, ramp.z);
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    root.add(rampMesh);

    // Subtle low sloped neon guide rails aligned accurately for +x, -x, +z, AND -z ramps!
    const alongX = ramp.dir === "+x" || ramp.dir === "-x";
    const runLen = alongX ? ramp.w : ramp.d;
    const rise = ramp.yHigh - ramp.yLow;
    const slopeLen = Math.hypot(runLen, rise);
    const slopeAngle = Math.atan2(rise, runLen);
    const midY = (ramp.yLow + ramp.yHigh) / 2;

    if (alongX) {
      const dirSign = ramp.dir === "+x" ? 1 : -1;
      const railGeo = trackGeo(new THREE.BoxGeometry(slopeLen, 0.14, 0.12));
      const neonRailGeo = trackGeo(new THREE.BoxGeometry(slopeLen - 0.3, 0.04, 0.05));
      for (const sz of [-ramp.d / 2 + 0.07, ramp.d / 2 - 0.07]) {
        const rail = new THREE.Mesh(railGeo, cedarTrimMat);
        rail.position.set(ramp.x, midY + 0.07, ramp.z + sz);
        rail.rotation.z = dirSign * slopeAngle;
        root.add(rail);

        const neonRail = new THREE.Mesh(neonRailGeo, neonGoldMat);
        neonRail.position.set(ramp.x, midY + 0.15, ramp.z + sz);
        neonRail.rotation.z = dirSign * slopeAngle;
        root.add(neonRail);
      }
    } else {
      // +z rises toward +Z (rotation.x = -slopeAngle), -z rises toward -Z (rotation.x = +slopeAngle)
      const dirSign = ramp.dir === "-z" ? 1 : -1;
      const railGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.14, slopeLen));
      const neonRailGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.04, slopeLen - 0.3));
      for (const sx of [-ramp.w / 2 + 0.07, ramp.w / 2 - 0.07]) {
        const rail = new THREE.Mesh(railGeo, cedarTrimMat);
        rail.position.set(ramp.x + sx, midY + 0.07, ramp.z);
        rail.rotation.x = dirSign * slopeAngle;
        root.add(rail);

        const neonRail = new THREE.Mesh(neonRailGeo, neonGoldMat);
        neonRail.position.set(ramp.x + sx, midY + 0.15, ramp.z);
        neonRail.rotation.x = dirSign * slopeAngle;
        root.add(neonRail);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 8. All map.arches (Horseshoe Moroccan Arches + Hanging Brass Lanterns)
  // -------------------------------------------------------------------------
  const archLanternGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xff9f1c,
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.1,
    })
  );

  for (const arch of map.arches) {
    const accentMat =
      arch.accent === "cyan"
        ? neonCyanMat
        : arch.accent === "coral"
          ? neonCoralMat
          : neonGoldMat;

    const archGroup = buildArchVisual(
      arch,
      sandstoneMat,
      kasbahBlockMat,
      goldTrimMat,
      accentMat,
      archLanternGlowMat,
      darkIronMat,
      ownedGeometries
    );
    root.add(archGroup);
  }

  // -------------------------------------------------------------------------
  // 9. All map.inflatables (Glossy Rounded Speedball Bunkers)
  // -------------------------------------------------------------------------
  for (const inf of map.inflatables) {
    const bodyMat =
      inf.teamTint === "cyan"
        ? inflatableCyanMat
        : inf.teamTint === "coral"
          ? inflatableCoralMat
          : inflatableNeutralMat;
    const pipMat =
      inf.teamTint === "cyan"
        ? neonCyanMat
        : inf.teamTint === "coral"
          ? neonCoralMat
          : neonGoldMat;

    const g = new THREE.Group();
    g.position.set(inf.x, inf.y, inf.z);

    if (inf.shape === "cylinder") {
      const r = Math.min(inf.w, inf.d) * 0.49;
      const bodyH = Math.max(0.2, inf.h - 0.24);
      const cylGeo = trackGeo(new THREE.CylinderGeometry(r * 0.95, r, bodyH, 18));
      const cyl = new THREE.Mesh(cylGeo, bodyMat);
      cyl.position.y = bodyH / 2 + 0.06;
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      g.add(cyl);

      // Glossy rounded air-cushion dome cap
      const capGeo = trackGeo(new THREE.SphereGeometry(r * 0.95, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5));
      const cap = new THREE.Mesh(capGeo, bodyMat);
      cap.position.y = bodyH + 0.06;
      cap.scale.set(1, (inf.h - (bodyH + 0.06)) / Math.max(0.1, r * 0.95), 1);
      cap.castShadow = true;
      g.add(cap);

      const baseGeo = trackGeo(new THREE.CylinderGeometry(r + 0.03, r + 0.05, 0.1, 18));
      const base = new THREE.Mesh(baseGeo, inflatableBaseMat);
      base.position.y = 0.05;
      g.add(base);

      const ringGeo = trackGeo(new THREE.TorusGeometry(r * 0.97, 0.028, 6, 22));
      const ring = new THREE.Mesh(ringGeo, pipMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = inf.h * 0.68;
      g.add(ring);
    } else if (inf.shape === "bunker") {
      // Rounded speedball pillow bunker matching exact (w, h, d)
      const mainH = inf.h * 0.84;
      const boxGeo = trackGeo(new THREE.BoxGeometry(inf.w * 0.88, mainH, inf.d * 0.88));
      const mainMesh = new THREE.Mesh(boxGeo, bodyMat);
      mainMesh.position.y = mainH / 2 + 0.06;
      mainMesh.castShadow = true;
      mainMesh.receiveShadow = true;
      g.add(mainMesh);

      // Rounded inflatable pillow ribs on sides & top
      const topCylGeo = trackGeo(new THREE.CylinderGeometry(inf.w * 0.44, inf.w * 0.46, inf.d * 0.86, 14));
      const topCyl = new THREE.Mesh(topCylGeo, bodyMat);
      topCyl.rotation.x = Math.PI / 2;
      topCyl.position.y = inf.h - inf.w * 0.22;
      topCyl.scale.set(1, 1, 0.48);
      topCyl.castShadow = true;
      g.add(topCyl);

      const baseGeo = trackGeo(new THREE.BoxGeometry(inf.w * 0.96, 0.1, inf.d * 0.96));
      const base = new THREE.Mesh(baseGeo, inflatableBaseMat);
      base.position.y = 0.05;
      g.add(base);

      const stripGeo = trackGeo(new THREE.BoxGeometry(inf.w * 0.92, 0.055, inf.d * 0.92));
      const strip = new THREE.Mesh(stripGeo, pipMat);
      strip.position.y = inf.h * 0.62;
      g.add(strip);
    } else {
      // "wedge" — tapered speedball wedge bunker
      const wedgeGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.82, inf.h - 0.1, 4));
      const wedge = new THREE.Mesh(wedgeGeo, bodyMat);
      wedge.rotation.y = Math.PI / 4;
      wedge.scale.set(inf.w / 1.16, 1, inf.d / 1.16);
      wedge.position.y = (inf.h - 0.1) / 2 + 0.08;
      wedge.castShadow = true;
      wedge.receiveShadow = true;
      g.add(wedge);

      const baseGeo = trackGeo(new THREE.BoxGeometry(inf.w * 0.98, 0.1, inf.d * 0.98));
      const base = new THREE.Mesh(baseGeo, inflatableBaseMat);
      base.position.y = 0.05;
      g.add(base);

      const trimGeo = trackGeo(new THREE.BoxGeometry(inf.w * 0.72, 0.06, inf.d * 0.72));
      const trim = new THREE.Mesh(trimGeo, pipMat);
      trim.position.y = inf.h - 0.06;
      g.add(trim);
    }

    root.add(g);
  }

  // -------------------------------------------------------------------------
  // 10. All map.lanterns (Instanced Wrought-Iron Posts + Glowing Crystals)
  // -------------------------------------------------------------------------
  const lanternCount = map.lanterns.length;
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.095, 1, 8));
  const lanternCageGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 6));
  const lanternCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.18, 0));

  const lanternCrystalMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
    })
  );

  const _col = new THREE.Color();
  if (lanternCount > 0) {
    const postInst = new THREE.InstancedMesh(postGeo, darkIronMat, lanternCount);
    const cageInst = new THREE.InstancedMesh(lanternCageGeo, goldTrimMat, lanternCount);
    const coreInst = new THREE.InstancedMesh(lanternCoreGeo, lanternCrystalMat, lanternCount);
    postInst.castShadow = true;

    for (let i = 0; i < lanternCount; i++) {
      const lan = map.lanterns[i];

      // Pole
      _p.set(lan.x, lan.y + lan.height * 0.5, lan.z);
      _q.identity();
      _s.set(1, lan.height, 1);
      _m.compose(_p, _q, _s);
      postInst.setMatrixAt(i, _m);

      // Ornate Moroccan cap crown
      _p.set(lan.x, lan.y + lan.height + 0.14, lan.z);
      _s.set(1, 0.35, 1);
      _m.compose(_p, _q, _s);
      cageInst.setMatrixAt(i, _m);

      // Glowing crystal bulb
      _p.set(lan.x, lan.y + lan.height - 0.1, lan.z);
      _s.set(1, 1.35, 1);
      _m.compose(_p, _q, _s);
      coreInst.setMatrixAt(i, _m);

      _col.set(lan.colorHex);
      coreInst.setColorAt(i, _col);
    }
    postInst.instanceMatrix.needsUpdate = true;
    cageInst.instanceMatrix.needsUpdate = true;
    coreInst.instanceMatrix.needsUpdate = true;
    if (coreInst.instanceColor) coreInst.instanceColor.needsUpdate = true;
    root.add(postInst, cageInst, coreInst);
  }

  // -------------------------------------------------------------------------
  // 11. Distant Moroccan Medina Skyline Silhouette (Minarets, Domes & Kasbahs)
  // -------------------------------------------------------------------------
  const skylineKasbahMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c304e, // Atmospheric sunset-silhouetted terracotta
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  const skylineDomeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7a3d58,
      roughness: 0.72,
      metalness: 0.12,
    })
  );

  const bldgMats: THREE.Matrix4[] = [];
  const domeMats: THREE.Matrix4[] = [];
  const spireMats: THREE.Matrix4[] = [];

  // Ring of distant Moroccan Medina structures outside the arena perimeter walls
  let skySeed = 7731;
  const sRand = () => {
    skySeed = (skySeed * 1664525 + 1013904223) >>> 0;
    return skySeed / 4294967296;
  };

  const skylineCount = isCasablanca ? 56 : isBigDistrict ? 44 : 36;
  for (let i = 0; i < skylineCount; i++) {
    const ang = (i / skylineCount) * Math.PI * 2 + (sRand() - 0.5) * 0.08;
    const radX = map.halfX + 18 + sRand() * 34;
    const radZ = map.halfZ + 18 + sRand() * 30;
    const bx = Math.cos(ang) * radX;
    const bz = Math.sin(ang) * radZ;

    const isMinaret = i % 5 === 0;
    if (isMinaret) {
      // Koutoubia-style tall square Moroccan Minaret tower + upper lantern + golden finial
      const mw = 4.2 + sRand() * 1.4;
      const mh = 22 + sRand() * 11;
      _p.set(bx, mh / 2 - 0.5, bz);
      _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), sRand() * 0.4);
      _s.set(mw, mh, mw);
      _m.compose(_p, _q, _s);
      bldgMats.push(_m.clone());

      // Upper cupola box
      _p.set(bx, mh + 1.8, bz);
      _s.set(mw * 0.55, 3.8, mw * 0.55);
      _m.compose(_p, _q, _s);
      bldgMats.push(_m.clone());

      // Dome crown
      _p.set(bx, mh + 3.6, bz);
      _q.identity();
      _s.set(mw * 0.34, mw * 0.38, mw * 0.34);
      _m.compose(_p, _q, _s);
      domeMats.push(_m.clone());

      // Golden crescent spire
      _p.set(bx, mh + 5.6, bz);
      _s.set(0.45, 2.6, 0.45);
      _m.compose(_p, _q, _s);
      spireMats.push(_m.clone());
    } else {
      // Medina Kasbah courtyard villas & riad blocks
      const w = 7 + sRand() * 9;
      const d = 7 + sRand() * 9;
      const h = 8 + sRand() * 9;
      _p.set(bx, h / 2 - 0.5, bz);
      _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), sRand() * Math.PI);
      _s.set(w, h, d);
      _m.compose(_p, _q, _s);
      bldgMats.push(_m.clone());

      if (sRand() > 0.48) {
        const dr = 2.4 + sRand() * 2.2;
        _p.set(bx, h - 0.6, bz);
        _q.identity();
        _s.set(dr, dr * 0.9, dr);
        _m.compose(_p, _q, _s);
        domeMats.push(_m.clone());
      }
    }
  }

  const skyBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const skyBldgInst = new THREE.InstancedMesh(skyBoxGeo, skylineKasbahMat, bldgMats.length);
  for (let i = 0; i < bldgMats.length; i++) skyBldgInst.setMatrixAt(i, bldgMats[i]);
  skyBldgInst.instanceMatrix.needsUpdate = true;
  root.add(skyBldgInst);

  if (domeMats.length > 0) {
    const skyDomeGeo = trackGeo(new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55));
    const skyDomeInst = new THREE.InstancedMesh(skyDomeGeo, skylineDomeMat, domeMats.length);
    for (let i = 0; i < domeMats.length; i++) skyDomeInst.setMatrixAt(i, domeMats[i]);
    skyDomeInst.instanceMatrix.needsUpdate = true;
    root.add(skyDomeInst);
  }

  if (spireMats.length > 0) {
    const skySpireGeo = trackGeo(new THREE.ConeGeometry(0.5, 1, 8));
    const skySpireInst = new THREE.InstancedMesh(skySpireGeo, goldTrimMat, spireMats.length);
    for (let i = 0; i < spireMats.length; i++) skySpireInst.setMatrixAt(i, spireMats[i]);
    skySpireInst.instanceMatrix.needsUpdate = true;
    root.add(skySpireInst);
  }

  // -------------------------------------------------------------------------
  // 12. Central Beacon Courtyard Plinth & Custom GLSL Pulsing Beacon Zone
  // -------------------------------------------------------------------------
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(beaconCfg.x, beaconCfg.y, beaconCfg.z);
  root.add(beaconGroup);

  // Subtle decorative octagonal zellige floor inlay rim (flush so physics stays flat)
  const plinthRingGeo = trackGeo(new THREE.RingGeometry(beaconCfg.radius - 0.25, beaconCfg.radius + 0.12, 32));
  const plinthRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6b85c,
      roughness: 0.35,
      metalness: 0.65,
      side: THREE.DoubleSide,
    })
  );
  const plinthRing = new THREE.Mesh(plinthRingGeo, plinthRingMat);
  plinthRing.rotation.x = -Math.PI / 2;
  plinthRing.position.y = 0.015;
  beaconGroup.add(plinthRing);

  // Custom GLSL floor capture-arc & pulsing Moroccan compass ring
  const beaconFloorMat = trackMat(createBeaconFloorRingMaterial());
  const beaconFloorGeo = trackGeo(new THREE.PlaneGeometry(beaconCfg.radius * 2.08, beaconCfg.radius * 2.08));
  const beaconFloorMesh = new THREE.Mesh(beaconFloorGeo, beaconFloorMat);
  beaconFloorMesh.rotation.x = -Math.PI / 2;
  beaconFloorMesh.position.y = 0.026;
  beaconFloorMesh.renderOrder = 3;
  beaconGroup.add(beaconFloorMesh);

  // Custom GLSL vertical pulsing Fresnel energy cylinder wall
  const beaconWallMat = trackMat(createBeaconWallMaterial());
  const beaconWallGeo = trackGeo(
    new THREE.CylinderGeometry(beaconCfg.radius, beaconCfg.radius, 2.3, 40, 1, true)
  );
  const beaconWallMesh = new THREE.Mesh(beaconWallGeo, beaconWallMat);
  beaconWallMesh.position.y = 1.15;
  beaconWallMesh.renderOrder = 4;
  beaconGroup.add(beaconWallMesh);

  // Elevated landmark holographic Beacon crystal (floats above Clock Tower / Giant Tagine!)
  const holoBaseY = isCasablanca ? 13.8 : isBigDistrict ? 8.9 : 3.85;
  const holoCrystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: GOLD_HEX,
      emissive: GOLD_HEX,
      emissiveIntensity: 1.5,
      roughness: 0.12,
      metalness: 0.55,
      transparent: true,
      opacity: 0.9,
    })
  );
  const holoCrystalGeo = trackGeo(new THREE.OctahedronGeometry(isBigDistrict ? 0.68 : 0.52, 0));
  const holoCrystal = new THREE.Mesh(holoCrystalGeo, holoCrystalMat);
  holoCrystal.position.y = holoBaseY;
  holoCrystal.scale.set(0.85, 1.35, 0.85);
  beaconGroup.add(holoCrystal);

  const holoRingGeo = trackGeo(new THREE.TorusGeometry(isBigDistrict ? 1.1 : 0.86, 0.04, 8, 28));
  const holoRing = new THREE.Mesh(holoRingGeo, holoCrystalMat);
  holoRing.position.y = holoBaseY;
  beaconGroup.add(holoRing);

  // -------------------------------------------------------------------------
  // 13. Animated Spinning Pickup Holo-Pads (`PickupNode`s)
  // -------------------------------------------------------------------------
  const initialPickups = createInitialPickups(map);
  const pickupSlots: PickupVisualSlot[] = [];

  const padRingGeo = trackGeo(new THREE.RingGeometry(0.42, 0.68, 24));
  const healthBarGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.18, 0.16));
  const speedBoltGeo = trackGeo(new THREE.OctahedronGeometry(0.32, 0));
  const refillCanGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.46, 12));

  for (const p of initialPickups) {
    const grp = new THREE.Group();
    grp.position.set(p.x, p.y, p.z);

    const colorHex =
      p.kind === "HEALTH"
        ? 0x34d399
        : p.kind === "SPEED_BOOST"
          ? 0xfbbf24
          : 0xa855f7;

    const ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const ringMesh = new THREE.Mesh(padRingGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.03;
    grp.add(ringMesh);

    const iconMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 1.4,
        roughness: 0.18,
        metalness: 0.35,
      })
    );

    const iconGroup = new THREE.Group();
    if (p.kind === "HEALTH") {
      const hBar = new THREE.Mesh(healthBarGeo, iconMat);
      const vBar = new THREE.Mesh(healthBarGeo, iconMat);
      vBar.rotation.z = Math.PI / 2;
      iconGroup.add(hBar, vBar);
    } else if (p.kind === "SPEED_BOOST") {
      const bolt1 = new THREE.Mesh(speedBoltGeo, iconMat);
      bolt1.scale.set(0.75, 1.35, 0.55);
      const bolt2 = new THREE.Mesh(speedBoltGeo, iconMat);
      bolt2.scale.set(0.5, 0.9, 0.4);
      bolt2.position.y = -0.22;
      iconGroup.add(bolt1, bolt2);
    } else {
      const can = new THREE.Mesh(refillCanGeo, iconMat);
      iconGroup.add(can);
    }

    const baseY = 0.88;
    iconGroup.position.y = baseY;
    grp.add(iconGroup);

    root.add(grp);
    pickupSlots.push({
      id: p.id,
      kind: p.kind,
      group: grp,
      iconMesh: iconGroup,
      ringMesh,
      ringMat,
      baseY,
    });
  }

  // -------------------------------------------------------------------------
  // 14. Map-Specific City / District Extensions (Interiors, Warm Lamps, Props & Bounce Pads!)
  // -------------------------------------------------------------------------
  const districtHooks =
    isCasablanca && casaMats
      ? buildCasablancaCityExtensions(
          root,
          map,
          casaMats,
          tracker,
          {
            darkIronMat,
            goldTrimMat,
            woodMat: crateWoodMat,
            neonCyanMat,
            neonCoralMat,
            neonGoldMat,
          },
          quality === "low"
        )
      : map.id === "grand_souk_district" || map.props.length > 0 || map.bouncePads.length > 0
        ? buildGrandDistrictExtensions(
            root,
            map,
            tracker,
            {
              darkIronMat,
              goldTrimMat,
              woodMat: crateWoodMat,
              neonCyanMat,
              neonCoralMat,
              neonGoldMat,
              maxAniso,
            },
            quality === "low"
          )
        : null;

  // -------------------------------------------------------------------------
  // Zero-GC Per-Frame Update
  // -------------------------------------------------------------------------
  const _targetBeaconColor = new THREE.Color(GOLD_HEX);
  const _curBeaconColor = new THREE.Color(GOLD_HEX);
  let elapsedSec = 0;
  let disposed = false;

  const update = (
    dt: number,
    _nowMs: number,
    cameraPos: THREE.Vector3,
    beaconOwner: BeaconOwner,
    beaconProgress: number,
    beaconContested: boolean,
    pickups?: PickupNode[]
  ): void => {
    if (disposed) return;
    const step = Math.min(0.05, Math.max(0.0005, dt));
    elapsedSec += step;

    // 1. Keep Neon Sunset Sky Dome centered on camera XZ (NEVER clips past camera.far!)
    sky.mesh.position.set(cameraPos.x, 0, cameraPos.z);
    sky.material.uniforms.uTime.value = elapsedSec;

    // 1b. On massive Casablanca (176×132m), smoothly track camera with texel-snapped shadows
    // so shadows stay razor-sharp in every Derb alley, boulevard & sniper tower!
    if (isCasablanca) {
      const snapX = Math.round(cameraPos.x / texelWorldSize) * texelWorldSize;
      const snapZ = Math.round(cameraPos.z / texelWorldSize) * texelWorldSize;
      if (
        sunLight.target.position.x !== snapX ||
        sunLight.target.position.z !== snapZ
      ) {
        sunLight.target.position.set(snapX, 0, snapZ);
        sunLight.position
          .copy(SUN_DIR)
          .multiplyScalar(sunDist)
          .add(sunLight.target.position);
      }
    }

    // 2. Dynamic Central Beacon Color, Progress Ring & Floating Holo Crystal
    if (beaconContested || beaconOwner === "contested") {
      _targetBeaconColor.setHex(WHITE_HEX);
    } else if (beaconOwner === "cyan") {
      _targetBeaconColor.setHex(CYAN_HEX);
    } else if (beaconOwner === "coral") {
      _targetBeaconColor.setHex(CORAL_HEX);
    } else {
      // Neutral — tint subtly toward whichever team is capturing
      if (beaconProgress > 6) {
        _targetBeaconColor.setHex(GOLD_HEX).lerp(_col.setHex(CYAN_HEX), Math.min(1, beaconProgress / 100));
      } else if (beaconProgress < -6) {
        _targetBeaconColor.setHex(GOLD_HEX).lerp(_col.setHex(CORAL_HEX), Math.min(1, -beaconProgress / 100));
      } else {
        _targetBeaconColor.setHex(GOLD_HEX);
      }
    }

    _curBeaconColor.lerp(_targetBeaconColor, Math.min(1, step * 8));
    const normProg = Math.min(1, Math.abs(beaconProgress) / 100);
    const contestedVal = beaconContested || beaconOwner === "contested" ? 1.0 : 0.0;

    beaconWallMat.uniforms.uTime.value = elapsedSec;
    beaconWallMat.uniforms.uColor.value.copy(_curBeaconColor);
    beaconWallMat.uniforms.uProgress.value = normProg;
    beaconWallMat.uniforms.uContested.value = contestedVal;

    beaconFloorMat.uniforms.uTime.value = elapsedSec;
    beaconFloorMat.uniforms.uColor.value.copy(_curBeaconColor);
    beaconFloorMat.uniforms.uProgress.value = normProg;
    beaconFloorMat.uniforms.uContested.value = contestedVal;

    beaconLight.color.copy(_curBeaconColor);
    beaconLight.intensity = contestedVal > 0.5
      ? 1.8 + Math.sin(elapsedSec * 16) * 0.9
      : 1.85 + Math.sin(elapsedSec * 3.2) * 0.35;

    holoCrystalMat.color.copy(_curBeaconColor);
    holoCrystalMat.emissive.copy(_curBeaconColor);
    holoCrystal.rotation.y = elapsedSec * 1.15;
    holoCrystal.position.y = holoBaseY + Math.sin(elapsedSec * 2.4) * 0.18;
    holoRing.rotation.x = Math.PI * 0.35 + Math.sin(elapsedSec * 1.4) * 0.25;
    holoRing.rotation.y = -elapsedSec * 1.65;
    holoRing.position.y = holoCrystal.position.y;

    // 3. Animate Grand Souk District Props, Steam, Laundry & Bounce Pads
    if (districtHooks) {
      districtHooks.update(step, elapsedSec);
    }

    // 3. Animate Pickup Holo-Pads
    for (let i = 0; i < pickupSlots.length; i++) {
      const slot = pickupSlots[i];
      let available = true;
      if (pickups && pickups.length > 0) {
        for (let j = 0; j < pickups.length; j++) {
          if (pickups[j].id === slot.id) {
            available = pickups[j].available;
            break;
          }
        }
      }

      slot.iconMesh.visible = available;
      if (available) {
        slot.iconMesh.rotation.y = elapsedSec * 2.1 + i * 1.1;
        slot.iconMesh.position.y = slot.baseY + Math.sin(elapsedSec * 3.2 + i) * 0.13;
        slot.ringMat.opacity = 0.65 + Math.sin(elapsedSec * 4.5 + i) * 0.22;
        const s = 1 + Math.sin(elapsedSec * 3.5 + i) * 0.06;
        slot.ringMesh.scale.set(s, s, 1);
      } else {
        slot.ringMat.opacity = 0.18;
        slot.ringMesh.scale.set(0.85, 0.85, 1);
      }
    }
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;

    scene.remove(root);
    scene.remove(sky.mesh);
    if (scene.environment === envRT.texture) {
      scene.environment = prevEnv;
    }
    scene.fog = prevFog;

    envRT.dispose();
    if (casaMats) casaMats.texturePack.dispose();
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
    for (const t of ownedTextures) t.dispose();
  };

  return { update, dispose };
}
