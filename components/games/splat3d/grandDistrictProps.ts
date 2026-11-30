/**
 * Splat 3D: Grand Souk District — Procedural Textures, Funny Moroccan Props & Animated Landmarks
 *
 * Synchronous zero-network procedural 3D art builders so every building interior,
 * rooftop sniper perch, hiding nook, comedy prop, and flying-carpet bounce pad
 * renders on frame 1 with exact collider alignment and locked 60 FPS performance.
 */

import * as THREE from "three";

// ---------------------------------------------------------------------------
// Structural Input Types (matches games/splat3d/types.ts contract 1:1)
// ---------------------------------------------------------------------------

export interface PropDescriptor {
  id: string;
  kind: string;
  x: number;
  y: number;
  z: number;
  rotY?: number;
  scale?: number;
  endX?: number;
  endY?: number;
  endZ?: number;
  textAr?: string;
  textEn?: string;
  colorHex?: string;
  teamTint?: "cyan" | "coral";
  hasCollider?: boolean;
  colliderW?: number;
  colliderH?: number;
  colliderD?: number;
}

export interface BouncePadDescriptor {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  launchVy: number;
  launchVx?: number;
  launchVz?: number;
  style?: "flying_carpet" | "steam_geyser" | "neon_spring" | string;
  labelAr?: string;
  labelEn?: string;
  colorHex?: string;
}

export interface ResourceTracker {
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  trackTex: <T extends THREE.Texture>(t: T) => T;
}

export interface AnimatedPropHooks {
  update: (dt: number, elapsedSec: number) => void;
}

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG
// ---------------------------------------------------------------------------

function makeRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures
// ---------------------------------------------------------------------------

export function createHammamTileTexture(
  tracker: ResourceTracker,
  repeatX = 3,
  repeatY = 2
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Glossy white-cream marble grout base
  ctx.fillStyle = "#e8f6f8";
  ctx.fillRect(0, 0, size, size);

  const cells = 4;
  const cell = size / cells;
  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const cx = gx * cell + cell * 0.5;
      const cy = gy * cell + cell * 0.5;
      const alt = (gx + gy) % 2 === 0;

      // Inner tile fill
      ctx.fillStyle = alt ? "#1597bb" : "#0e7490";
      ctx.fillRect(gx * cell + 3, gy * cell + 3, cell - 6, cell - 6);

      // Moroccan 8-point turquoise/cobalt Zellige rosette
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = alt ? "#5ce1e6" : "#38bdf8";
      for (let k = 0; k < 2; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI) / 4);
        ctx.fillRect(-cell * 0.24, -cell * 0.24, cell * 0.48, cell * 0.48);
        ctx.restore();
      }
      ctx.fillStyle = "#fef3c7";
      ctx.beginPath();
      ctx.arc(0, 0, cell * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Specular ceramic highlight corner
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(gx * cell + 5, gy * cell + 5, cell * 0.35, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tracker.trackTex(tex);
}

export function createBerberCarpetTexture(
  tracker: ResourceTracker,
  palette: "crimson" | "royal" | "emerald" = "crimson"
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 256;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const colors =
    palette === "royal"
      ? { bg: "#1e1b4b", mid: "#06b6d4", accent: "#fbbf24", trim: "#f43f5e" }
      : palette === "emerald"
        ? { bg: "#064e3b", mid: "#f59e0b", accent: "#fef3c7", trim: "#ec4899" }
        : { bg: "#9f1239", mid: "#f59e0b", accent: "#fde68a", trim: "#06b6d4" };

  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, w, h);

  // Outer ornamental borders
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Geometric Amazigh diamond lattice
  ctx.fillStyle = colors.mid;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = 44 + col * 56;
      const cy = 44 + row * 56;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 20);
      ctx.lineTo(cx + 20, cy);
      ctx.lineTo(cx, cy + 20);
      ctx.lineTo(cx - 20, cy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = colors.accent;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 9);
      ctx.lineTo(cx + 9, cy);
      ctx.lineTo(cx, cy + 9);
      ctx.lineTo(cx - 9, cy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = colors.mid;
    }
  }

  // Woven fabric horizontal micro-lines
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tracker.trackTex(tex);
}

export function createStuccoPlasterTexture(
  tracker: ResourceTracker,
  baseColor: string,
  warmAccent: string,
  seed = 901
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  const rand = makeRand(seed);
  // Subtle hand-troweled lime plaster blotches
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 4 + rand() * 18;
    ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(65,36,20,0.05)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle decorative Moroccan dado band near bottom edge
  ctx.fillStyle = warmAccent;
  ctx.globalAlpha = 0.22;
  ctx.fillRect(0, size - 26, size, 10);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tracker.trackTex(tex);
}

export function createHanoutShelfTexture(tracker: ResourceTracker): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 256;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Warm cedar back panel
  ctx.fillStyle = "#4a2c1a";
  ctx.fillRect(0, 0, w, h);

  const rand = makeRand(3141);
  const itemColors = ["#00f2fe", "#ff4b6e", "#fbbf24", "#34d399", "#a855f7", "#fb923c", "#f8fafc"];

  // 4 stocked grocery shelves (tea boxes, paint cans, spice jars, soda bottles)
  for (let row = 0; row < 4; row++) {
    const shelfY = (row + 1) * 60;
    // Wooden plank
    ctx.fillStyle = "#8c542e";
    ctx.fillRect(0, shelfY - 6, w, 8);
    ctx.fillStyle = "#b57442";
    ctx.fillRect(0, shelfY - 6, w, 2);

    let x = 10;
    while (x < w - 18) {
      const iw = 14 + Math.floor(rand() * 18);
      const ih = 22 + Math.floor(rand() * 24);
      const col = itemColors[Math.floor(rand() * itemColors.length)];
      ctx.fillStyle = col;
      ctx.fillRect(x, shelfY - 6 - ih, iw, ih);

      // Cute label stripe on each can/box
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.fillRect(x + 2, shelfY - 6 - ih * 0.65, iw - 4, Math.max(4, ih * 0.25));
      ctx.fillStyle = "rgba(15,23,42,0.5)";
      ctx.fillRect(x + 4, shelfY - 6 - ih * 0.56, iw - 8, 2);

      x += iw + 5;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tracker.trackTex(tex);
}

export function createNeonSignTexture(
  tracker: ResourceTracker,
  textAr: string,
  textEn: string,
  colorHex: string
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 512;
  const h = 192;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Deep midnight neon backing board
  ctx.fillStyle = "#0e1026";
  ctx.fillRect(0, 0, w, h);

  // Double neon border tube
  ctx.strokeStyle = colorHex;
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 18;
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#ffffff";
  ctx.strokeRect(14, 14, w - 28, h - 28);

  // Corner Moroccan diamonds
  ctx.fillStyle = colorHex;
  for (const [cx, cy] of [
    [34, 34],
    [w - 34, 34],
    [34, h - 34],
    [w - 34, h - 34],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9);
    ctx.lineTo(cx + 9, cy);
    ctx.lineTo(cx, cy + 9);
    ctx.lineTo(cx - 9, cy);
    ctx.closePath();
    ctx.fill();
  }

  // Main funny Arabic headline
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 22;
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 54px 'Segoe UI', Tahoma, Arial, sans-serif";
  ctx.fillText(textAr || "سبلات المدينة!", w / 2, textEn ? h * 0.42 : h * 0.52, w - 76);

  // English subtitle
  if (textEn) {
    ctx.shadowBlur = 12;
    ctx.fillStyle = colorHex;
    ctx.font = "800 26px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(textEn.toUpperCase(), w / 2, h * 0.76, w - 80);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tracker.trackTex(tex);
}

export function createCardboardDecoyTexture(
  tracker: ResourceTracker,
  teamTint?: "cyan" | "coral",
  captionAr?: string
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 256;
  const h = 384;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const teamCol = teamTint === "coral" ? "#ff4b6e" : teamTint === "cyan" ? "#00f2fe" : "#fbbf24";

  // Corrugated cardboard tan background
  ctx.fillStyle = "#c99863";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(92,55,22,0.14)";
  for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);

  // Duct tape strips on corners
  ctx.fillStyle = "#94a3b8";
  ctx.save();
  ctx.translate(32, 24);
  ctx.rotate(-0.45);
  ctx.fillRect(-26, -8, 52, 16);
  ctx.restore();
  ctx.save();
  ctx.translate(w - 32, 24);
  ctx.rotate(0.45);
  ctx.fillRect(-26, -8, 52, 16);
  ctx.restore();

  // Goofy hand-drawn paintball soldier cartoon
  ctx.strokeStyle = "#1e1b24";
  ctx.lineWidth = 6;

  // Helmet / Fez hat!
  ctx.fillStyle = "#dc2626";
  ctx.beginPath();
  ctx.moveTo(92, 74);
  ctx.lineTo(164, 74);
  ctx.lineTo(154, 34);
  ctx.lineTo(102, 34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Head circle
  ctx.fillStyle = "#fde68a";
  ctx.beginPath();
  ctx.arc(128, 114, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Giant hilarious googly goggles
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(110, 110, 15, 0, Math.PI * 2);
  ctx.arc(146, 110, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(114, 112, 6, 0, Math.PI * 2);
  ctx.arc(142, 108, 6, 0, Math.PI * 2);
  ctx.fill();

  // Big cheeky grin + Moroccan mustache
  ctx.fillStyle = "#1e1b24";
  ctx.beginPath();
  ctx.ellipse(116, 130, 14, 5, -0.18, 0, Math.PI * 2);
  ctx.ellipse(140, 130, 14, 5, 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(128, 136, 14, 0.1, Math.PI - 0.1);
  ctx.stroke();

  // Jersey torso in team color with bullseye target!
  ctx.fillStyle = teamCol;
  ctx.fillRect(68, 162, 120, 136);
  ctx.strokeRect(68, 162, 120, 136);

  // Bullseye painted on chest
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(128, 224, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 224, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.arc(128, 224, 7, 0, Math.PI * 2);
  ctx.fill();

  // Funny sign text at bottom
  ctx.fillStyle = "#111827";
  ctx.fillRect(16, 316, w - 32, 50);
  ctx.fillStyle = "#fde047";
  ctx.font = "900 24px 'Segoe UI', Tahoma, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(captionAr || "أنا غير كرتونة! 😂", w / 2, 341, w - 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tracker.trackTex(tex);
}

// ---------------------------------------------------------------------------
// Shared Material Palette for Props
// ---------------------------------------------------------------------------

interface PropSharedMaterials {
  darkIron: THREE.MeshStandardMaterial;
  goldBrass: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  clay: THREE.MeshStandardMaterial;
  whiteMetal: THREE.MeshStandardMaterial;
  neonCyan: THREE.MeshStandardMaterial;
  neonCoral: THREE.MeshStandardMaterial;
  neonGold: THREE.MeshStandardMaterial;
  steamMat: THREE.MeshBasicMaterial;
  carpetCrimsonMat: THREE.MeshStandardMaterial;
  carpetRoyalMat: THREE.MeshStandardMaterial;
  carpetEmeraldMat: THREE.MeshStandardMaterial;
  hanoutShelfMat: THREE.MeshStandardMaterial;
}

// ---------------------------------------------------------------------------
// Build All Props & Animated Bounce Pads for a Map
// ---------------------------------------------------------------------------

interface SteamPuffAnim {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  riseHeight: number;
  speed: number;
  baseScale: number;
}

interface BouncePadAnim {
  carpetGroup: THREE.Object3D;
  ring1: THREE.Mesh;
  ring2: THREE.Mesh;
  baseY: number;
  phase: number;
}

export function buildGrandDistrictPropsAndBouncePads(
  root: THREE.Group,
  props: PropDescriptor[],
  bouncePads: BouncePadDescriptor[],
  tracker: ResourceTracker,
  shared?: {
    darkIronMat?: THREE.MeshStandardMaterial;
    goldTrimMat?: THREE.MeshStandardMaterial;
    woodMat?: THREE.MeshStandardMaterial;
    neonCyanMat?: THREE.MeshStandardMaterial;
    neonCoralMat?: THREE.MeshStandardMaterial;
    neonGoldMat?: THREE.MeshStandardMaterial;
    skipKinds?: Set<string>;
  }
): AnimatedPropHooks {
  const mats: PropSharedMaterials = {
    darkIron:
      shared?.darkIronMat ??
      tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x1e2433, roughness: 0.42, metalness: 0.78 })
      ),
    goldBrass:
      shared?.goldTrimMat ??
      tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf4c459,
          roughness: 0.28,
          metalness: 0.78,
          emissive: 0x664010,
          emissiveIntensity: 0.22,
        })
      ),
    wood:
      shared?.woodMat ??
      tracker.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x8b522e, roughness: 0.72, metalness: 0.06 })
      ),
    clay: tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xc85a32, roughness: 0.62, metalness: 0.08 })
    ),
    whiteMetal: tracker.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.38, metalness: 0.35 })
    ),
    neonCyan:
      shared?.neonCyanMat ??
      tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x00f2fe,
          emissive: 0x00f2fe,
          emissiveIntensity: 1.75,
          roughness: 0.16,
        })
      ),
    neonCoral:
      shared?.neonCoralMat ??
      tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xff4b6e,
          emissive: 0xff4b6e,
          emissiveIntensity: 1.75,
          roughness: 0.16,
        })
      ),
    neonGold:
      shared?.neonGoldMat ??
      tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffd166,
          emissive: 0xffa62b,
          emissiveIntensity: 1.5,
          roughness: 0.18,
        })
      ),
    steamMat: tracker.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe6faff,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
    ),
    carpetCrimsonMat: tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: createBerberCarpetTexture(tracker, "crimson"),
        roughness: 0.85,
        metalness: 0.04,
      })
    ),
    carpetRoyalMat: tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: createBerberCarpetTexture(tracker, "royal"),
        roughness: 0.85,
        metalness: 0.04,
      })
    ),
    carpetEmeraldMat: tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: createBerberCarpetTexture(tracker, "emerald"),
        roughness: 0.85,
        metalness: 0.04,
      })
    ),
    hanoutShelfMat: tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: createHanoutShelfTexture(tracker),
        roughness: 0.65,
        metalness: 0.05,
      })
    ),
  };

  const decoyCyanTex = createCardboardDecoyTexture(tracker, "cyan");
  const decoyCoralTex = createCardboardDecoyTexture(tracker, "coral");
  const decoyCyanMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: decoyCyanTex,
      roughness: 0.85,
      side: THREE.DoubleSide,
    })
  );
  const decoyCoralMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: decoyCoralTex,
      roughness: 0.85,
      side: THREE.DoubleSide,
    })
  );

  // Reusable primitive geometries
  const steamGeo = tracker.trackGeo(new THREE.IcosahedronGeometry(0.45, 1));
  const steamPuffs: SteamPuffAnim[] = [];
  const spinFans: THREE.Object3D[] = [];
  const swayClothes: Array<{ obj: THREE.Object3D; phase: number; baseRotX: number }> = [];
  const swayDecoys: Array<{ obj: THREE.Object3D; phase: number }> = [];
  const animatedBouncePads: BouncePadAnim[] = [];
  const pulsingLights: Array<{ mat: THREE.MeshStandardMaterial; phase: number }> = [];

  const spawnSteamColumn = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    count: number,
    riseHeight: number,
    scale: number,
    seed: number
  ) => {
    for (let i = 0; i < count; i++) {
      const puff = new THREE.Mesh(steamGeo, mats.steamMat);
      puff.position.set(x, y, z);
      parent.add(puff);
      steamPuffs.push({
        mesh: puff,
        baseX: x + Math.sin(seed + i * 2.1) * 0.22,
        baseY: y,
        baseZ: z + Math.cos(seed + i * 2.1) * 0.22,
        phase: (i / count) + (seed % 17) * 0.05,
        riseHeight,
        speed: 0.34 + (i % 3) * 0.07,
        baseScale: scale * (0.75 + (i % 3) * 0.2),
      });
    }
  };

  // -------------------------------------------------------------------------
  // 1. Build All Funny Moroccan Props
  // -------------------------------------------------------------------------
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (shared?.skipKinds?.has(p.kind)) continue;
    const hSeed = hashString(p.id || `prop_${i}`);
    const g = new THREE.Group();
    g.name = p.id;
    g.position.set(p.x, p.y, p.z);
    if (p.rotY) g.rotation.y = p.rotY;
    const sc = p.scale ?? 1;

    switch (p.kind) {
      case "giant_tagine": {
        // Colossal steaming neon Moroccan Tagine landmark!
        const radius = p.colliderW ? p.colliderW * 0.5 : 1.7 * sc;
        const totalH = p.colliderH ? Math.max(p.colliderH, 2.8) : 3.4 * sc;

        // Ornate Zellige pedestal base
        const pedGeo = tracker.trackGeo(
          new THREE.CylinderGeometry(radius * 0.94, radius * 1.04, totalH * 0.16, 16)
        );
        const ped = new THREE.Mesh(pedGeo, mats.goldBrass);
        ped.position.y = totalH * 0.08;
        ped.castShadow = true;
        ped.receiveShadow = true;
        g.add(ped);

        // Wide terracotta dish bowl
        const bowlGeo = tracker.trackGeo(
          new THREE.CylinderGeometry(radius * 1.04, radius * 0.74, totalH * 0.22, 20)
        );
        const bowl = new THREE.Mesh(bowlGeo, mats.clay);
        bowl.position.y = totalH * 0.24;
        bowl.castShadow = true;
        bowl.receiveShadow = true;
        g.add(bowl);

        // Glowing golden-orange spice broth ring peeking under lid
        const spiceRingGeo = tracker.trackGeo(new THREE.TorusGeometry(radius * 0.94, 0.09, 8, 24));
        const spiceRing = new THREE.Mesh(spiceRingGeo, mats.neonGold);
        spiceRing.rotation.x = Math.PI / 2;
        spiceRing.position.y = totalH * 0.36;
        g.add(spiceRing);

        // Iconic tall conical clay Tagine lid with neon Moroccan zigzag band
        const lidH = totalH * 0.54;
        const lidGeo = tracker.trackGeo(new THREE.ConeGeometry(radius * 0.98, lidH, 20));
        const lid = new THREE.Mesh(lidGeo, mats.clay);
        lid.position.y = totalH * 0.36 + lidH * 0.5;
        lid.castShadow = true;
        lid.receiveShadow = true;
        g.add(lid);

        // Decorative neon rings wrapping the cone
        const band1Geo = tracker.trackGeo(new THREE.TorusGeometry(radius * 0.72, 0.06, 6, 24));
        const band1 = new THREE.Mesh(band1Geo, mats.neonCyan);
        band1.rotation.x = Math.PI / 2;
        band1.position.y = totalH * 0.49;
        g.add(band1);

        const band2Geo = tracker.trackGeo(new THREE.TorusGeometry(radius * 0.45, 0.055, 6, 24));
        const band2 = new THREE.Mesh(band2Geo, mats.neonCoral);
        band2.rotation.x = Math.PI / 2;
        band2.position.y = totalH * 0.65;
        g.add(band2);

        // Signature top Tagine knob handle
        const knobStemGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.2, 0.28, 0.36, 12));
        const knobStem = new THREE.Mesh(knobStemGeo, mats.clay);
        knobStem.position.y = totalH * 0.91;
        g.add(knobStem);

        const knobTopGeo = tracker.trackGeo(new THREE.SphereGeometry(0.36, 12, 10));
        const knobTop = new THREE.Mesh(knobTopGeo, mats.goldBrass);
        knobTop.position.y = totalH * 0.99;
        g.add(knobTop);

        // Rising fragrant Tagine steam clouds!
        spawnSteamColumn(g, 0, totalH * 1.0, 0, 6, 3.6, 0.95, hSeed);
        break;
      }

      case "petit_taxi": {
        // Hilarious retro Moroccan Petit-Taxi matching exact collider footprint!
        const rawW = p.colliderW ?? 3.8 * sc;
        const rawH = p.colliderH ?? 1.55 * sc;
        const rawD = p.colliderD ?? 1.85 * sc;
        // Build car in local frame with length along Z, width along X, then rotate 90deg if colliderW > colliderD!
        const longAlongX = rawW > rawD;
        const carW = longAlongX ? rawD : rawW;
        const carD = longAlongX ? rawW : rawD;
        const carH = rawH;

        const carRoot = new THREE.Group();
        if (longAlongX) carRoot.rotation.y = Math.PI / 2;
        g.add(carRoot);

        const taxiColor = p.colorHex
          ? new THREE.Color(p.colorHex)
          : new THREE.Color(p.teamTint === "cyan" ? 0x0ea5e9 : 0xe11d48);

        const bodyMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({
            color: taxiColor,
            roughness: 0.28,
            metalness: 0.25,
          })
        );
        const glassMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            roughness: 0.12,
            metalness: 0.75,
            emissive: 0x0c192c,
            emissiveIntensity: 0.35,
          })
        );
        const tireMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 })
        );

        // Lower chassis
        const lowerH = carH * 0.46;
        const chassisGeo = tracker.trackGeo(new THREE.BoxGeometry(carW * 0.94, lowerH, carD * 0.95));
        const chassis = new THREE.Mesh(chassisGeo, bodyMat);
        chassis.position.y = lowerH * 0.5 + 0.22;
        chassis.castShadow = true;
        chassis.receiveShadow = true;
        carRoot.add(chassis);

        // Upper greenhouse cabin
        const cabinH = carH * 0.42;
        const cabinGeo = tracker.trackGeo(new THREE.BoxGeometry(carW * 0.84, cabinH, carD * 0.54));
        const cabin = new THREE.Mesh(cabinGeo, bodyMat);
        cabin.position.set(0, lowerH + cabinH * 0.5 + 0.2, -carD * 0.04);
        cabin.castShadow = true;
        cabin.receiveShadow = true;
        carRoot.add(cabin);

        // Windows band
        const winGeo = tracker.trackGeo(new THREE.BoxGeometry(carW * 0.86, cabinH * 0.66, carD * 0.48));
        const win = new THREE.Mesh(winGeo, glassMat);
        win.position.set(0, lowerH + cabinH * 0.52 + 0.2, -carD * 0.04);
        carRoot.add(win);

        // Classic Moroccan white/yellow side taxi stripe
        const stripeGeo = tracker.trackGeo(new THREE.BoxGeometry(carW * 0.96, 0.12, carD * 0.94));
        const stripe = new THREE.Mesh(stripeGeo, mats.goldBrass);
        stripe.position.y = lowerH * 0.65 + 0.22;
        carRoot.add(stripe);

        // Glowing roof "TAXI" lightbox
        const roofY = lowerH + cabinH + 0.2;
        const signGeo = tracker.trackGeo(new THREE.BoxGeometry(carW * 0.44, 0.22, 0.36));
        const sign = new THREE.Mesh(signGeo, mats.neonGold);
        sign.position.set(0, roofY + 0.11, -carD * 0.02);
        carRoot.add(sign);

        // Cheeky rolled carpet strapped on the roof behind the TAXI sign!
        const rugGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.15, 0.15, carW * 0.68, 10));
        const rug = new THREE.Mesh(rugGeo, mats.carpetCrimsonMat);
        rug.rotation.z = Math.PI / 2;
        rug.position.set(0, roofY + 0.15, -carD * 0.18);
        carRoot.add(rug);

        // Headlights + Taillights
        const headGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10));
        for (const sx of [-carW * 0.34, carW * 0.34]) {
          const hl = new THREE.Mesh(headGeo, mats.neonGold);
          hl.rotation.x = Math.PI / 2;
          hl.position.set(sx, lowerH * 0.5 + 0.22, carD * 0.48);
          carRoot.add(hl);

          const tl = new THREE.Mesh(headGeo, mats.neonCoral);
          tl.rotation.x = Math.PI / 2;
          tl.position.set(sx, lowerH * 0.5 + 0.22, -carD * 0.48);
          carRoot.add(tl);
        }

        // 4 chunky retro wheels
        const wheelGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12));
        for (const sx of [-carW * 0.44, carW * 0.44]) {
          for (const sz of [-carD * 0.3, carD * 0.3]) {
            const wheel = new THREE.Mesh(wheelGeo, tireMat);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(sx, 0.3, sz);
            wheel.castShadow = true;
            carRoot.add(wheel);
          }
        }
        break;
      }

      case "cardboard_decoy": {
        // Cheeky fake sniper/soldier cardboard cutout decoy with custom funny caption!
        const boardW = 0.95 * sc;
        const boardH = 1.65 * sc;
        const decoyMat = p.textAr
          ? tracker.trackMat(
              new THREE.MeshStandardMaterial({
                color: 0xffffff,
                map: createCardboardDecoyTexture(tracker, p.teamTint, p.textAr),
                roughness: 0.85,
                side: THREE.DoubleSide,
              })
            )
          : p.teamTint === "coral"
            ? decoyCoralMat
            : decoyCyanMat;

        const boardGeo = tracker.trackGeo(new THREE.BoxGeometry(boardW, boardH, 0.05));
        const board = new THREE.Mesh(boardGeo, decoyMat);
        board.position.y = boardH * 0.5 + 0.04;
        board.castShadow = true;
        board.receiveShadow = true;
        g.add(board);

        // Wooden easel rear support strut
        const strutGeo = tracker.trackGeo(new THREE.BoxGeometry(0.1, boardH * 0.72, 0.08));
        const strut = new THREE.Mesh(strutGeo, mats.wood);
        strut.position.set(0, boardH * 0.34, -0.28);
        strut.rotation.x = 0.42;
        g.add(strut);

        const baseGeo = tracker.trackGeo(new THREE.BoxGeometry(boardW * 0.85, 0.06, 0.65));
        const base = new THREE.Mesh(baseGeo, mats.wood);
        base.position.set(0, 0.03, -0.15);
        g.add(base);

        swayDecoys.push({ obj: g, phase: (hSeed % 100) * 0.06 });
        break;
      }

      case "tea_table": {
        // Cozy Moroccan Mint-Tea Café table + silver teapot + pouf cushions!
        const r = 0.65 * sc;
        const th = 0.72 * sc;
        const topGeo = tracker.trackGeo(new THREE.CylinderGeometry(r, r * 0.95, 0.08, 8));
        const top = new THREE.Mesh(topGeo, mats.wood);
        top.position.y = th;
        top.castShadow = true;
        top.receiveShadow = true;
        g.add(top);

        const legGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.1, 0.24, th, 8));
        const leg = new THREE.Mesh(legGeo, mats.wood);
        leg.position.y = th * 0.5;
        g.add(leg);

        // Brass Siniya tray
        const trayGeo = tracker.trackGeo(new THREE.CylinderGeometry(r * 0.65, r * 0.58, 0.04, 14));
        const tray = new THREE.Mesh(trayGeo, mats.goldBrass);
        tray.position.y = th + 0.06;
        g.add(tray);

        // Iconic Moroccan silver Berred teapot
        const potBodyGeo = tracker.trackGeo(new THREE.SphereGeometry(0.16 * sc, 10, 8));
        const potBody = new THREE.Mesh(potBodyGeo, mats.whiteMetal);
        potBody.position.set(0, th + 0.2, 0);
        potBody.scale.set(1, 1.15, 1);
        g.add(potBody);

        const potSpoutGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.025 * sc, 0.04 * sc, 0.26 * sc, 6));
        const spout = new THREE.Mesh(potSpoutGeo, mats.whiteMetal);
        spout.position.set(0.16 * sc, th + 0.25, 0);
        spout.rotation.z = -0.68;
        g.add(spout);

        // 3 mint-tea glasses (glowing mint green/gold)
        const glassMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x34d399,
            emissive: 0x059669,
            emissiveIntensity: 0.55,
            roughness: 0.15,
          })
        );
        const glassGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.042 * sc, 0.036 * sc, 0.11 * sc, 8));
        for (let k = 0; k < 3; k++) {
          const ang = (k / 3) * Math.PI * 2 + 0.5;
          const gl = new THREE.Mesh(glassGeo, glassMat);
          gl.position.set(Math.cos(ang) * 0.24 * sc, th + 0.13, Math.sin(ang) * 0.24 * sc);
          g.add(gl);
        }

        // 2 colorful Moroccan leather pouf cushions beside table
        const poufGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.28 * sc, 0.3 * sc, 0.32 * sc, 10));
        for (let k = 0; k < 2; k++) {
          const ang = k * Math.PI + 0.4;
          const pouf = new THREE.Mesh(
            poufGeo,
            k === 0 ? mats.carpetCrimsonMat : mats.carpetRoyalMat
          );
          pouf.position.set(Math.cos(ang) * (r + 0.32 * sc), 0.16 * sc, Math.sin(ang) * (r + 0.32 * sc));
          pouf.castShadow = true;
          g.add(pouf);
        }
        break;
      }

      case "hanout_shelf": {
        // Ba Ali's Hanout stocked wooden grocery shelf!
        const sw = (p.colliderW ?? 2.4) * sc;
        const sh = (p.colliderH ?? 2.2) * sc;
        const sd = (p.colliderD ?? 0.7) * sc;
        const bodyGeo = tracker.trackGeo(new THREE.BoxGeometry(sw, sh, sd));
        const body = new THREE.Mesh(bodyGeo, [
          mats.wood,
          mats.wood,
          mats.wood,
          mats.wood,
          mats.hanoutShelfMat,
          mats.hanoutShelfMat,
        ]);
        body.position.y = sh * 0.5;
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        // Cute decorative scalloped canopy lip at top
        const capGeo = tracker.trackGeo(new THREE.BoxGeometry(sw + 0.12, 0.16, sd + 0.24));
        const cap = new THREE.Mesh(capGeo, mats.carpetCrimsonMat);
        cap.position.y = sh + 0.08;
        g.add(cap);
        break;
      }

      case "hammam_basin": {
        // Ornate marble Hammam fountain basin + turquoise glowing water + steam!
        const bw = (p.colliderW ?? 2.0) * sc;
        const bh = (p.colliderH ?? 1.05) * sc;
        const bd = (p.colliderD ?? 2.0) * sc;
        const r = Math.min(bw, bd) * 0.48;

        const marbleMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({ color: 0xe6f7fa, roughness: 0.28, metalness: 0.12 })
        );
        const waterMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x00f2fe,
            emissive: 0x0891b2,
            emissiveIntensity: 0.85,
            roughness: 0.08,
            metalness: 0.2,
          })
        );

        const outerGeo = tracker.trackGeo(new THREE.CylinderGeometry(r, r * 0.88, bh, 12));
        const outer = new THREE.Mesh(outerGeo, marbleMat);
        outer.position.y = bh * 0.5;
        outer.castShadow = true;
        outer.receiveShadow = true;
        g.add(outer);

        const waterGeo = tracker.trackGeo(new THREE.CircleGeometry(r * 0.82, 16));
        const water = new THREE.Mesh(waterGeo, waterMat);
        water.rotation.x = -Math.PI / 2;
        water.position.y = bh + 0.015;
        g.add(water);

        // Brass central spout
        const spoutGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.08 * sc, 0.12 * sc, 0.52 * sc, 8));
        const spout = new THREE.Mesh(spoutGeo, mats.goldBrass);
        spout.position.y = bh + 0.22 * sc;
        g.add(spout);

        spawnSteamColumn(g, 0, bh + 0.25, 0, 3, 2.2 * sc, 0.55 * sc, hSeed);
        break;
      }

      case "steam_vent": {
        // Brass Hammam steam floor grate + rising steam puffs
        const grateGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.55 * sc, 0.62 * sc, 0.08, 12));
        const grate = new THREE.Mesh(grateGeo, mats.goldBrass);
        grate.position.y = 0.04;
        g.add(grate);

        const glowGeo = tracker.trackGeo(new THREE.CircleGeometry(0.42 * sc, 12));
        const glow = new THREE.Mesh(glowGeo, mats.neonCyan);
        glow.rotation.x = -Math.PI / 2;
        glow.position.y = 0.085;
        g.add(glow);

        spawnSteamColumn(g, 0, 0.15, 0, 4, 2.9 * sc, 0.68 * sc, hSeed);
        break;
      }

      case "rolled_carpets": {
        // Vibrant bundle of rolled Berber rugs + leaning display carpet
        const carpetMats = [mats.carpetCrimsonMat, mats.carpetRoyalMat, mats.carpetEmeraldMat];
        const rollGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.2 * sc, 0.2 * sc, 1.85 * sc, 10));
        for (let k = 0; k < 5; k++) {
          const roll = new THREE.Mesh(rollGeo, carpetMats[(hSeed + k) % 3]);
          const col = k < 3 ? k - 1 : k - 3.5;
          const row = k < 3 ? 0 : 1;
          roll.rotation.z = Math.PI / 2;
          roll.position.set(0, 0.2 * sc + row * 0.34 * sc, col * 0.42 * sc);
          roll.castShadow = true;
          roll.receiveShadow = true;
          g.add(roll);
        }
        // Standing rolled carpet on side for silhouette flair
        const upright = new THREE.Mesh(rollGeo, carpetMats[hSeed % 3]);
        upright.position.set(0.95 * sc, 0.9 * sc, 0.25 * sc);
        upright.rotation.z = 0.14;
        upright.castShadow = true;
        g.add(upright);
        break;
      }

      case "laundry_line": {
        // Colorful Moroccan laundry line strung between buildings/rooftops!
        const ex = (p.endX ?? p.x + 8) - p.x;
        const ey = (p.endY ?? p.y) - p.y;
        const ez = (p.endZ ?? p.z) - p.z;
        const span = Math.hypot(ex, ey, ez);
        if (span > 0.4) {
          const segs = 10;
          const pts: THREE.Vector3[] = [];
          const sag = Math.min(1.1, span * 0.08);
          for (let s = 0; s <= segs; s++) {
            const t = s / segs;
            pts.push(
              new THREE.Vector3(
                ex * t,
                ey * t - Math.sin(t * Math.PI) * sag,
                ez * t
              )
            );
          }
          const curve = new THREE.CatmullRomCurve3(pts);
          const ropeGeo = tracker.trackGeo(new THREE.TubeGeometry(curve, 14, 0.025, 5, false));
          const rope = new THREE.Mesh(ropeGeo, mats.darkIron);
          g.add(rope);

          const clothColors = [0xff4b6e, 0x00f2fe, 0xffd166, 0x34d399, 0xa855f7, 0xfb923c, 0xf8fafc];
          const clothCount = Math.max(4, Math.min(11, Math.floor(span / 1.35)));
          const lineYaw = Math.atan2(ex, ez);
          const clothGeo = tracker.trackGeo(new THREE.BoxGeometry(0.04, 0.72, 0.52));

          for (let c = 0; c < clothCount; c++) {
            const t = (c + 0.5) / clothCount;
            const pt = curve.getPoint(t);
            const cMat = tracker.trackMat(
              new THREE.MeshStandardMaterial({
                color: clothColors[(hSeed + c) % clothColors.length],
                roughness: 0.78,
                side: THREE.DoubleSide,
              })
            );
            const pivot = new THREE.Group();
            pivot.position.copy(pt);
            pivot.rotation.y = lineYaw;
            const cloth = new THREE.Mesh(clothGeo, cMat);
            const hScale = 0.65 + ((hSeed + c * 7) % 5) * 0.14;
            cloth.scale.set(1, hScale, 0.8 + ((c * 3) % 4) * 0.12);
            cloth.position.y = -0.36 * hScale;
            pivot.add(cloth);
            g.add(pivot);
            swayClothes.push({ obj: pivot, phase: c * 0.85 + (hSeed % 13), baseRotX: 0 });
          }
        }
        break;
      }

      case "satellite_dish": {
        // Classic Moroccan rooftop "البارابول" satellite dish!
        const mastGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.06 * sc, 0.09 * sc, 1.05 * sc, 8));
        const mast = new THREE.Mesh(mastGeo, mats.darkIron);
        mast.position.y = 0.52 * sc;
        g.add(mast);

        const baseGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.38 * sc, 0.45 * sc, 0.08 * sc, 10));
        const base = new THREE.Mesh(baseGeo, mats.darkIron);
        base.position.y = 0.04 * sc;
        g.add(base);

        // Concave dish bowl
        const dishGroup = new THREE.Group();
        dishGroup.position.set(0, 1.08 * sc, 0);
        dishGroup.rotation.x = -0.52;
        const dishGeo = tracker.trackGeo(
          new THREE.SphereGeometry(0.75 * sc, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.34)
        );
        const dishMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xf1f5f9,
            roughness: 0.32,
            metalness: 0.25,
            side: THREE.DoubleSide,
          })
        );
        const dish = new THREE.Mesh(dishGeo, dishMat);
        dish.rotation.x = Math.PI;
        dish.position.y = 0.52 * sc;
        dish.castShadow = true;
        dishGroup.add(dish);

        // LNB receiver arm + blinking red LED
        const armGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.025 * sc, 0.025 * sc, 0.65 * sc, 6));
        const arm = new THREE.Mesh(armGeo, mats.darkIron);
        arm.position.set(0, 0.25 * sc, 0);
        dishGroup.add(arm);

        const ledMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xff4b6e,
            emissive: 0xff4b6e,
            emissiveIntensity: 2.0,
          })
        );
        const ledGeo = tracker.trackGeo(new THREE.SphereGeometry(0.07 * sc, 8, 6));
        const led = new THREE.Mesh(ledGeo, ledMat);
        led.position.set(0, 0.58 * sc, 0);
        dishGroup.add(led);
        pulsingLights.push({ mat: ledMat, phase: hSeed % 20 });

        g.add(dishGroup);
        break;
      }

      case "water_tank": {
        // Rooftop Moroccan blue/cyan water tank ("شاطو دالما")
        const r = (p.colliderW ? p.colliderW * 0.45 : 0.78) * sc;
        const h = (p.colliderH ?? 1.75) * sc;
        const tankMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({
            color: p.colorHex ? new THREE.Color(p.colorHex) : 0x0284c7,
            roughness: 0.42,
            metalness: 0.12,
          })
        );
        const standH = h * 0.24;
        const legGeo = tracker.trackGeo(new THREE.BoxGeometry(0.1, standH, 0.1));
        for (const [lx, lz] of [
          [-r * 0.62, -r * 0.62],
          [r * 0.62, -r * 0.62],
          [-r * 0.62, r * 0.62],
          [r * 0.62, r * 0.62],
        ]) {
          const leg = new THREE.Mesh(legGeo, mats.darkIron);
          leg.position.set(lx, standH * 0.5, lz);
          g.add(leg);
        }

        const cylH = h * 0.68;
        const tankGeo = tracker.trackGeo(new THREE.CylinderGeometry(r, r, cylH, 16));
        const tank = new THREE.Mesh(tankGeo, tankMat);
        tank.position.y = standH + cylH * 0.5;
        tank.castShadow = true;
        tank.receiveShadow = true;
        g.add(tank);

        // Ribbed rings + black lid
        const ribGeo = tracker.trackGeo(new THREE.TorusGeometry(r * 1.01, 0.035, 6, 18));
        for (const ry of [standH + cylH * 0.3, standH + cylH * 0.7]) {
          const rib = new THREE.Mesh(ribGeo, mats.darkIron);
          rib.rotation.x = Math.PI / 2;
          rib.position.y = ry;
          g.add(rib);
        }
        const capGeo = tracker.trackGeo(new THREE.CylinderGeometry(r * 0.32, r * 0.35, 0.14, 12));
        const cap = new THREE.Mesh(capGeo, mats.darkIron);
        cap.position.y = standH + cylH + 0.07;
        g.add(cap);
        break;
      }

      case "ac_unit": {
        // Rooftop AC compressor box with spinning fan!
        const aw = (p.colliderW ?? 1.1) * sc;
        const ah = (p.colliderH ?? 0.85) * sc;
        const ad = (p.colliderD ?? 0.55) * sc;
        const boxGeo = tracker.trackGeo(new THREE.BoxGeometry(aw, ah, ad));
        const box = new THREE.Mesh(boxGeo, mats.whiteMetal);
        box.position.y = ah * 0.5;
        box.castShadow = true;
        box.receiveShadow = true;
        g.add(box);

        // Fan grille recess + spinning blades on front (+Z)
        const grilleGeo = tracker.trackGeo(new THREE.CylinderGeometry(ah * 0.36, ah * 0.36, 0.04, 14));
        const grille = new THREE.Mesh(grilleGeo, mats.darkIron);
        grille.rotation.x = Math.PI / 2;
        grille.position.set(-aw * 0.12, ah * 0.5, ad * 0.5 + 0.01);
        g.add(grille);

        const fanGroup = new THREE.Group();
        fanGroup.position.set(-aw * 0.12, ah * 0.5, ad * 0.5 + 0.035);
        const bladeGeo = tracker.trackGeo(new THREE.BoxGeometry(ah * 0.58, 0.08, 0.02));
        const b1 = new THREE.Mesh(bladeGeo, mats.neonCyan);
        const b2 = new THREE.Mesh(bladeGeo, mats.neonCyan);
        b2.rotation.z = Math.PI / 2;
        fanGroup.add(b1, b2);
        g.add(fanGroup);
        spinFans.push(fanGroup);
        break;
      }

      case "neon_sign": {
        // Hilarious glowing Moroccan Arabic + English neon sign!
        const colorHex = p.colorHex ?? (p.teamTint === "coral" ? "#ff4b6e" : p.teamTint === "cyan" ? "#00f2fe" : "#ffd166");
        const signTex = createNeonSignTexture(
          tracker,
          p.textAr ?? "مرحبا بكم!",
          p.textEn ?? "",
          colorHex
        );
        const sw = 3.2 * sc;
        const sh = 1.18 * sc;

        const faceMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: signTex,
            emissive: new THREE.Color(0xffffff),
            emissiveMap: signTex,
            emissiveIntensity: 1.35,
            roughness: 0.25,
          })
        );
        const frameGeo = tracker.trackGeo(new THREE.BoxGeometry(sw, sh, 0.14));
        const signMesh = new THREE.Mesh(frameGeo, [
          mats.darkIron,
          mats.darkIron,
          mats.darkIron,
          mats.darkIron,
          faceMat,
          faceMat,
        ]);
        g.add(signMesh);

        // Mounting brackets
        const brGeo = tracker.trackGeo(new THREE.BoxGeometry(0.1, 0.1, 0.45));
        for (const sx of [-sw * 0.36, sw * 0.36]) {
          const br = new THREE.Mesh(brGeo, mats.darkIron);
          br.position.set(sx, 0, -0.22);
          g.add(br);
        }
        break;
      }

      case "inflatable_camel": {
        // Hilarious GIANT glossy inflatable neon Moroccan Camel cover!!
        const w = p.colliderW ? Math.min(p.colliderW, p.colliderD ?? p.colliderW) * 0.85 : 1.55 * sc;
        const d = p.colliderW ? Math.max(p.colliderW, p.colliderD ?? p.colliderW) * 1.05 : 2.5 * sc;
        const h = p.colliderH ? Math.max(p.colliderH * 1.25, 1.6) : 2.1 * sc;
        const camelCol = p.teamTint === "cyan" ? 0x0bc5e8 : p.teamTint === "coral" ? 0xf4436c : 0xf59e0b;
        const camelMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({
            color: camelCol,
            roughness: 0.22,
            metalness: 0.08,
            emissive: camelCol,
            emissiveIntensity: 0.18,
          })
        );

        // Weighted rubber base pad
        const baseGeo = tracker.trackGeo(new THREE.BoxGeometry(w * 0.95, 0.14, d * 0.92));
        const base = new THREE.Mesh(baseGeo, mats.darkIron);
        base.position.y = 0.07;
        g.add(base);

        // 4 chunky balloon legs
        const legGeo = tracker.trackGeo(new THREE.CylinderGeometry(w * 0.14, w * 0.17, h * 0.4, 10));
        for (const [lx, lz] of [
          [-w * 0.28, -d * 0.28],
          [w * 0.28, -d * 0.28],
          [-w * 0.28, d * 0.28],
          [w * 0.28, d * 0.28],
        ]) {
          const leg = new THREE.Mesh(legGeo, camelMat);
          leg.position.set(lx, h * 0.22, lz);
          leg.castShadow = true;
          g.add(leg);
        }

        // Plump balloon torso
        const torsoGeo = tracker.trackGeo(new THREE.SphereGeometry(1, 14, 10));
        const torso = new THREE.Mesh(torsoGeo, camelMat);
        torso.scale.set(w * 0.46, h * 0.28, d * 0.42);
        torso.position.set(0, h * 0.54, -d * 0.04);
        torso.castShadow = true;
        torso.receiveShadow = true;
        g.add(torso);

        // Two comical bouncy humps + Moroccan carpet saddle blanket!
        const humpGeo = tracker.trackGeo(new THREE.SphereGeometry(w * 0.26, 12, 10));
        const hump1 = new THREE.Mesh(humpGeo, camelMat);
        hump1.position.set(0, h * 0.8, -d * 0.16);
        hump1.scale.set(1, 1.15, 1);
        hump1.castShadow = true;
        g.add(hump1);

        const hump2 = new THREE.Mesh(humpGeo, camelMat);
        hump2.position.set(0, h * 0.78, d * 0.1);
        hump2.scale.set(0.92, 1.05, 0.92);
        hump2.castShadow = true;
        g.add(hump2);

        const saddleGeo = tracker.trackGeo(new THREE.BoxGeometry(w * 0.94, 0.12, d * 0.45));
        const saddle = new THREE.Mesh(saddleGeo, mats.carpetCrimsonMat);
        saddle.position.set(0, h * 0.66, -d * 0.03);
        g.add(saddle);

        // Goofy long curved neck + head with cool neon sunglasses!
        const neckGeo = tracker.trackGeo(new THREE.CylinderGeometry(w * 0.13, w * 0.19, h * 0.46, 10));
        const neck = new THREE.Mesh(neckGeo, camelMat);
        neck.position.set(0, h * 0.76, d * 0.35);
        neck.rotation.x = 0.38;
        neck.castShadow = true;
        g.add(neck);

        const headGeo = tracker.trackGeo(new THREE.BoxGeometry(w * 0.3, h * 0.18, d * 0.24));
        const head = new THREE.Mesh(headGeo, camelMat);
        head.position.set(0, h * 0.96, d * 0.45);
        head.castShadow = true;
        g.add(head);

        // Cool neon visor shades on the camel!
        const shadesGeo = tracker.trackGeo(new THREE.BoxGeometry(w * 0.34, 0.11, 0.12));
        const shades = new THREE.Mesh(shadesGeo, mats.neonCyan);
        shades.position.set(0, h * 0.99, d * 0.54);
        g.add(shades);
        break;
      }

      case "inflatable_chicken": {
        // Hilarious GIANT glossy inflatable rubber chicken paintball cover!!
        const w = p.colliderW ?? 1.9 * sc;
        const h = p.colliderH ? Math.max(p.colliderH * 1.25, 1.55) : 1.85 * sc;
        const d = p.colliderD ?? 1.9 * sc;
        const r = Math.min(w, d) * 0.44;
        const chickCol = p.teamTint === "cyan" ? 0xfacc15 : p.teamTint === "coral" ? 0xfde047 : 0xfbbf24;
        const chickMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({
            color: chickCol,
            roughness: 0.2,
            metalness: 0.06,
            emissive: 0x78350f,
            emissiveIntensity: 0.18,
          })
        );
        const combMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xef4444,
            emissive: 0x991b1b,
            emissiveIntensity: 0.35,
            roughness: 0.25,
          })
        );
        const beakMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.3 })
        );

        // Weighted rubber base pad
        const baseGeo = tracker.trackGeo(new THREE.CylinderGeometry(r * 1.05, r * 1.12, 0.14, 16));
        const base = new THREE.Mesh(baseGeo, mats.darkIron);
        base.position.y = 0.07;
        g.add(base);

        // Chubby balloon chicken body
        const bodyGeo = tracker.trackGeo(new THREE.SphereGeometry(r, 16, 12));
        const body = new THREE.Mesh(bodyGeo, chickMat);
        body.scale.set(1.0, h * 0.44 / r, 1.08);
        body.position.y = h * 0.46;
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        // Team scarf/collar band around chicken belly
        const scarfGeo = tracker.trackGeo(new THREE.TorusGeometry(r * 0.92, 0.08, 8, 20));
        const scarf = new THREE.Mesh(scarfGeo, p.teamTint === "coral" ? mats.neonCoral : mats.neonCyan);
        scarf.rotation.x = Math.PI / 2;
        scarf.position.y = h * 0.56;
        g.add(scarf);

        // Stubby flapping balloon wings
        const wingGeo = tracker.trackGeo(new THREE.SphereGeometry(r * 0.38, 10, 8));
        for (const sx of [-1, 1]) {
          const wing = new THREE.Mesh(wingGeo, chickMat);
          wing.scale.set(0.55, 0.85, 1.15);
          wing.position.set(sx * r * 0.98, h * 0.48, -0.05);
          wing.rotation.z = sx * 0.45;
          wing.castShadow = true;
          g.add(wing);
        }

        // Goofy chicken head + giant red comb + orange beak + wide eyes!
        const headR = r * 0.52;
        const headGeo = tracker.trackGeo(new THREE.SphereGeometry(headR, 14, 10));
        const head = new THREE.Mesh(headGeo, chickMat);
        head.position.set(0, h * 0.86, r * 0.32);
        head.castShadow = true;
        g.add(head);

        const combGeo = tracker.trackGeo(new THREE.BoxGeometry(0.14, 0.34, 0.42));
        const comb = new THREE.Mesh(combGeo, combMat);
        comb.position.set(0, h * 0.86 + headR * 0.95, r * 0.28);
        g.add(comb);

        const beakGeo = tracker.trackGeo(new THREE.ConeGeometry(0.18, 0.42, 8));
        const beak = new THREE.Mesh(beakGeo, beakMat);
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, h * 0.83, r * 0.32 + headR + 0.16);
        g.add(beak);

        const eyeWhiteGeo = tracker.trackGeo(new THREE.SphereGeometry(0.11, 8, 8));
        const pupilGeo = tracker.trackGeo(new THREE.SphereGeometry(0.055, 6, 6));
        for (const sx of [-0.18, 0.18]) {
          const ew = new THREE.Mesh(eyeWhiteGeo, mats.whiteMetal);
          ew.position.set(sx, h * 0.91, r * 0.32 + headR * 0.82);
          g.add(ew);
          const ep = new THREE.Mesh(pupilGeo, mats.darkIron);
          ep.position.set(sx, h * 0.91, r * 0.32 + headR * 0.95);
          g.add(ep);
        }
        break;
      }

      case "market_stall": {
        // Colorful Souk spice/produce canopy stall
        const sw = (p.colliderW ?? 2.8) * sc;
        const sh = (p.colliderH ?? 2.6) * sc;
        const sd = (p.colliderD ?? 1.8) * sc;

        // Wooden counter base
        const counterH = Math.min(1.05, sh * 0.4);
        const counterGeo = tracker.trackGeo(new THREE.BoxGeometry(sw, counterH, sd));
        const counter = new THREE.Mesh(counterGeo, mats.wood);
        counter.position.y = counterH * 0.5;
        counter.castShadow = true;
        counter.receiveShadow = true;
        g.add(counter);

        // 4 corner canopy poles
        const poleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.055, 0.065, sh, 6));
        for (const [px, pz] of [
          [-sw * 0.46, -sd * 0.44],
          [sw * 0.46, -sd * 0.44],
          [-sw * 0.46, sd * 0.44],
          [sw * 0.46, sd * 0.44],
        ]) {
          const pole = new THREE.Mesh(poleGeo, mats.wood);
          pole.position.set(px, sh * 0.5, pz);
          g.add(pole);
        }

        // Sloped Berber fabric awning roof
        const roofGeo = tracker.trackGeo(new THREE.BoxGeometry(sw + 0.35, 0.14, sd + 0.45));
        const roof = new THREE.Mesh(
          roofGeo,
          p.teamTint === "cyan"
            ? mats.carpetRoyalMat
            : p.teamTint === "coral"
              ? mats.carpetCrimsonMat
              : mats.carpetEmeraldMat
        );
        roof.position.y = sh;
        roof.rotation.x = 0.12;
        roof.castShadow = true;
        g.add(roof);

        // Spice cones on the counter (turmeric yellow, paprika red, mint green!)
        const spiceCols = [0xfacc15, 0xef4444, 0x22c55e, 0xf97316];
        const coneGeo = tracker.trackGeo(new THREE.ConeGeometry(0.24 * sc, 0.36 * sc, 10));
        for (let k = 0; k < 4; k++) {
          const sMat = tracker.trackMat(
            new THREE.MeshStandardMaterial({ color: spiceCols[k], roughness: 0.9 })
          );
          const cone = new THREE.Mesh(coneGeo, sMat);
          cone.position.set((-1.5 + k) * (sw * 0.22), counterH + 0.18 * sc, 0);
          g.add(cone);
        }
        break;
      }

      default: {
        // Fallback decorative Moroccan lantern pedestal for any custom prop kind
        const pedGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.4 * sc, 0.5 * sc, 1.1 * sc, 8));
        const ped = new THREE.Mesh(pedGeo, mats.goldBrass);
        ped.position.y = 0.55 * sc;
        g.add(ped);
        break;
      }
    }

    root.add(g);
  }

  // -------------------------------------------------------------------------
  // 2. Build Animated Glowing Bounce / Launch Pads (Flying Carpets, Steam Geysers, Springs!)
  // -------------------------------------------------------------------------
  for (let i = 0; i < bouncePads.length; i++) {
    const bp = bouncePads[i];
    const grp = new THREE.Group();
    grp.name = bp.id;
    grp.position.set(bp.x, bp.y, bp.z);

    const accentHex = bp.colorHex
      ? new THREE.Color(bp.colorHex)
      : bp.style === "steam_geyser"
        ? new THREE.Color(0x00f2fe)
        : bp.style === "neon_spring"
          ? new THREE.Color(0xff4b6e)
          : new THREE.Color(0xffd166);

    const glowMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 1.85,
        roughness: 0.15,
      })
    );
    const ringBasicMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    // Base glowing pad ring flush on ground
    const baseRingGeo = tracker.trackGeo(
      new THREE.TorusGeometry(bp.radius * 0.96, 0.075, 8, 28)
    );
    const baseRing = new THREE.Mesh(baseRingGeo, glowMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.06;
    grp.add(baseRing);

    // Subtle glowing floor disc
    const discGeo = tracker.trackGeo(new THREE.CircleGeometry(bp.radius * 0.92, 24));
    const discMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.025;
    grp.add(disc);

    // Center hovering visual (Flying Carpet / Steam Valve / Neon Spring!)
    const hoverGroup = new THREE.Group();
    const baseHoverY = 0.18;
    hoverGroup.position.y = baseHoverY;

    if (bp.style === "steam_geyser") {
      const nozzleGeo = tracker.trackGeo(
        new THREE.CylinderGeometry(bp.radius * 0.55, bp.radius * 0.72, 0.16, 14)
      );
      const nozzle = new THREE.Mesh(nozzleGeo, mats.goldBrass);
      hoverGroup.add(nozzle);
      spawnSteamColumn(grp, 0, 0.2, 0, 4, 2.4, 0.52, i * 19 + 7);
    } else if (bp.style === "neon_spring") {
      const coilGeo = tracker.trackGeo(new THREE.TorusGeometry(bp.radius * 0.62, 0.07, 8, 22));
      const coil = new THREE.Mesh(coilGeo, glowMat);
      coil.rotation.x = Math.PI / 2;
      hoverGroup.add(coil);
      const topPlateGeo = tracker.trackGeo(
        new THREE.CylinderGeometry(bp.radius * 0.74, bp.radius * 0.74, 0.08, 16)
      );
      const topPlate = new THREE.Mesh(topPlateGeo, mats.darkIron);
      topPlate.position.y = 0.1;
      hoverGroup.add(topPlate);
    } else {
      // Iconic Moroccan Flying Carpet Trampoline!
      const cw = bp.radius * 1.48;
      const cd = bp.radius * 1.85;
      const carpetGeo = tracker.trackGeo(new THREE.BoxGeometry(cw, 0.07, cd));
      const carpet = new THREE.Mesh(carpetGeo, mats.carpetCrimsonMat);
      carpet.castShadow = true;
      hoverGroup.add(carpet);

      // Golden glowing border + corner tassels
      const trimGeo = tracker.trackGeo(new THREE.BoxGeometry(cw + 0.08, 0.05, cd + 0.08));
      const trim = new THREE.Mesh(trimGeo, glowMat);
      trim.position.y = -0.025;
      hoverGroup.add(trim);

      const tasselGeo = tracker.trackGeo(new THREE.SphereGeometry(0.09, 6, 6));
      for (const [tx, tz] of [
        [-cw * 0.5, -cd * 0.5],
        [cw * 0.5, -cd * 0.5],
        [-cw * 0.5, cd * 0.5],
        [cw * 0.5, cd * 0.5],
      ]) {
        const tassel = new THREE.Mesh(tasselGeo, mats.goldBrass);
        tassel.position.set(tx, -0.02, tz);
        hoverGroup.add(tassel);
      }
    }
    grp.add(hoverGroup);

    // 2 rising animated energy chevron rings signalling "STEP HERE TO FLY!"
    const pulseRingGeo = tracker.trackGeo(
      new THREE.RingGeometry(bp.radius * 0.68, bp.radius * 0.84, 24)
    );
    const ring1 = new THREE.Mesh(pulseRingGeo, ringBasicMat);
    ring1.rotation.x = -Math.PI / 2;
    ring1.position.y = 0.4;
    grp.add(ring1);

    const ring2 = new THREE.Mesh(pulseRingGeo, ringBasicMat);
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.y = 1.0;
    grp.add(ring2);

    root.add(grp);
    animatedBouncePads.push({
      carpetGroup: hoverGroup,
      ring1,
      ring2,
      baseY: baseHoverY,
      phase: i * 1.37,
    });
  }

  // -------------------------------------------------------------------------
  // Zero-GC Per-Frame Animation Update
  // -------------------------------------------------------------------------
  const update = (dt: number, elapsedSec: number): void => {
    // Rising Hammam & Tagine steam clouds
    for (let i = 0; i < steamPuffs.length; i++) {
      const sp = steamPuffs[i];
      const t = (elapsedSec * sp.speed + sp.phase) % 1;
      sp.mesh.position.set(
        sp.baseX + Math.sin(elapsedSec * 1.4 + sp.phase * 6.28) * 0.35 * t,
        sp.baseY + t * sp.riseHeight,
        sp.baseZ + Math.cos(elapsedSec * 1.2 + sp.phase * 6.28) * 0.35 * t
      );
      const s = sp.baseScale * (0.45 + t * 1.25) * (t > 0.78 ? (1 - t) / 0.22 : 1);
      sp.mesh.scale.setScalar(Math.max(0.01, s));
    }

    // Spinning rooftop AC fans
    for (let i = 0; i < spinFans.length; i++) {
      spinFans[i].rotation.z -= dt * 9.5;
    }

    // Breezy flapping laundry lines
    for (let i = 0; i < swayClothes.length; i++) {
      const c = swayClothes[i];
      c.obj.rotation.z = Math.sin(elapsedSec * 2.6 + c.phase) * 0.16;
    }

    // Subtle cardboard decoy wobble
    for (let i = 0; i < swayDecoys.length; i++) {
      const d = swayDecoys[i];
      d.obj.rotation.z = Math.sin(elapsedSec * 1.8 + d.phase) * 0.025;
    }

    // Blinking satellite dish LEDs
    for (let i = 0; i < pulsingLights.length; i++) {
      const l = pulsingLights[i];
      l.mat.emissiveIntensity = Math.sin(elapsedSec * 4.5 + l.phase) > 0.2 ? 2.4 : 0.25;
    }

    // Hovering Flying Carpet Bounce Pads + upward launch energy rings!
    for (let i = 0; i < animatedBouncePads.length; i++) {
      const bp = animatedBouncePads[i];
      bp.carpetGroup.position.y = bp.baseY + Math.sin(elapsedSec * 3.8 + bp.phase) * 0.09;
      bp.carpetGroup.rotation.z = Math.sin(elapsedSec * 2.3 + bp.phase) * 0.04;
      bp.carpetGroup.rotation.x = Math.cos(elapsedSec * 2.0 + bp.phase) * 0.03;

      const t1 = (elapsedSec * 0.95 + bp.phase) % 1;
      bp.ring1.position.y = 0.15 + t1 * 1.85;
      const s1 = 1.0 - t1 * 0.42;
      bp.ring1.scale.set(s1, s1, 1);

      const t2 = (elapsedSec * 0.95 + bp.phase + 0.5) % 1;
      bp.ring2.position.y = 0.15 + t2 * 1.85;
      const s2 = 1.0 - t2 * 0.42;
      bp.ring2.scale.set(s2, s2, 1);
    }
  };

  return { update };
}
