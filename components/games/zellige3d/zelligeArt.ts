import * as THREE from "three";
import {
  CLASSIC_WALL_PATTERN,
  ZELLIGE_COLOR_META,
  ZELLIGE_COLORS,
  ZelligeColor,
  ZelligeMode,
} from "@/games/zellige3d/types";

export interface ZelligeMaterialLibrary {
  tileGeo: THREE.BufferGeometry;
  ghostTileGeo: THREE.BufferGeometry;
  tileMats: Record<ZelligeColor, THREE.MeshPhysicalMaterial>;
  tileBlueprintMats: Record<ZelligeColor, THREE.MeshStandardMaterial>;
  tileGhostMats: Record<ZelligeColor, THREE.MeshStandardMaterial>;
  firstPlayerGeo: THREE.CylinderGeometry;
  firstPlayerMat: THREE.MeshPhysicalMaterial;
  brassMat: THREE.MeshStandardMaterial;
  darkBrassMat: THREE.MeshStandardMaterial;
  cedarWoodMat: THREE.MeshStandardMaterial;
  tableWoodMat: THREE.MeshStandardMaterial;
  marbleMat: THREE.MeshStandardMaterial;
  fountainFloorMat: THREE.MeshStandardMaterial;
  fountainWaterMat: THREE.MeshPhysicalMaterial;
  trayMandalaMat: THREE.MeshStandardMaterial;
  slotRecessMat: THREE.MeshStandardMaterial;
  floorSlotRecessMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Generates a high-resolution 512x512 procedural Moroccan Zellige glazed tile texture
 * with unique geometric motif per glaze (8-point Khatam star, floral rosette, sunburst,
 * lantern lattice, and Moorish arch) plus matching bump map for tactile ceramic speculars.
 */
function createZelligeTileTextures(color: ZelligeColor): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  const meta = ZELLIGE_COLOR_META[color];
  const cx = size / 2;
  const cy = size / 2;

  // Base kiln-glazed radial gradient
  const grad = ctx.createRadialGradient(cx * 0.82, cy * 0.78, 28, cx, cy, size * 0.72);
  grad.addColorStop(0, meta.accentHex);
  grad.addColorStop(0.35, meta.hex);
  grad.addColorStop(1, meta.darkHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle kiln-fired glaze variation spots
  for (let i = 0; i < 65; i++) {
    const rx = ((i * 97) % size);
    const ry = ((i * 151) % size);
    const rr = 14 + (i % 34);
    ctx.fillStyle =
      i % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.045)";
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bump base (mid-high ceramic glaze)
  bCtx.fillStyle = "#b8b8b8";
  bCtx.fillRect(0, 0, size, size);

  // Outer carved bevel border + gold-grout frame
  ctx.strokeStyle = "rgba(253, 224, 71, 0.72)";
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = 3;
  ctx.strokeRect(34, 34, size - 68, size - 68);

  bCtx.strokeStyle = "#505050";
  bCtx.lineWidth = 16;
  bCtx.strokeRect(18, 18, size - 36, size - 36);
  bCtx.strokeStyle = "#ffffff";
  bCtx.lineWidth = 6;
  bCtx.strokeRect(34, 34, size - 68, size - 68);

  // Helper to draw an N-pointed star on both albedo & bump canvases
  const drawStar = (
    target: CanvasRenderingContext2D,
    points: number,
    outerR: number,
    innerR: number,
    rotOffset = 0
  ) => {
    target.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / points + rotOffset;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) target.moveTo(x, y);
      else target.lineTo(x, y);
    }
    target.closePath();
  };

  if (color === "cobalt") {
    // 8-point Khatam Moroccan Star (Rub el Hizb)
    ctx.save();
    ctx.translate(cx, cy);
    for (let k = 0; k < 2; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 4);
      ctx.fillStyle = k === 0 ? "rgba(255,255,255,0.22)" : "rgba(96,165,250,0.34)";
      ctx.strokeStyle = "#fef9c3";
      ctx.lineWidth = 8;
      ctx.fillRect(-125, -125, 250, 250);
      ctx.strokeRect(-125, -125, 250, 250);
      ctx.restore();
    }
    ctx.restore();

    drawStar(ctx, 8, 128, 62, Math.PI / 8);
    ctx.fillStyle = "#f8fafc";
    ctx.fill();
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 6;
    ctx.stroke();

    drawStar(ctx, 8, 66, 30, 0);
    ctx.fillStyle = "#1d4ed8";
    ctx.fill();

    // Bump relief
    drawStar(bCtx, 8, 132, 64, Math.PI / 8);
    bCtx.fillStyle = "#ffffff";
    bCtx.fill();
    bCtx.strokeStyle = "#444444";
    bCtx.lineWidth = 8;
    bCtx.stroke();
  } else if (color === "emerald") {
    // 8-petal Royal Meknes Arabesque Rosette
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(92, 0, 74, 34, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(236, 253, 245, 0.28)";
      ctx.fill();
      ctx.strokeStyle = "#fde68a";
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.restore();

      bCtx.save();
      bCtx.translate(cx, cy);
      bCtx.rotate(a);
      bCtx.beginPath();
      bCtx.ellipse(92, 0, 74, 34, 0, 0, Math.PI * 2);
      bCtx.fillStyle = "#eeeeee";
      bCtx.fill();
      bCtx.strokeStyle = "#484848";
      bCtx.lineWidth = 6;
      bCtx.stroke();
      bCtx.restore();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.fillStyle = "#ecfdf5";
    ctx.fill();
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.fillStyle = "#047857";
    ctx.fill();
  } else if (color === "saffron") {
    // Imperial Saffron 12-Ray Sunburst Geometric
    drawStar(ctx, 12, 180, 96, 0);
    ctx.fillStyle = "rgba(255, 251, 235, 0.34)";
    ctx.fill();
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = 8;
    ctx.stroke();

    drawStar(ctx, 12, 126, 62, Math.PI / 12);
    ctx.fillStyle = "#fef3c7";
    ctx.fill();
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.fillStyle = "#d97706";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 6;
    ctx.stroke();

    drawStar(bCtx, 12, 180, 96, 0);
    bCtx.fillStyle = "#f4f4f4";
    bCtx.fill();
    bCtx.strokeStyle = "#404040";
    bCtx.lineWidth = 8;
    bCtx.stroke();
  } else if (color === "terracotta") {
    // Marrakech Ruby-Terracotta Interlaced Diamond Lattice
    ctx.strokeStyle = "#fef2f2";
    ctx.lineWidth = 10;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(cx + k * 110, 40);
      ctx.lineTo(size - 40, cy - k * 110);
      ctx.lineTo(cx - k * 110, size - 40);
      ctx.lineTo(40, cy + k * 110);
      ctx.closePath();
      ctx.stroke();
    }

    drawStar(ctx, 4, 155, 68, Math.PI / 4);
    ctx.fillStyle = "rgba(254, 226, 226, 0.85)";
    ctx.fill();
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 8;
    ctx.stroke();

    drawStar(ctx, 8, 72, 34, 0);
    ctx.fillStyle = "#991b1b";
    ctx.fill();

    drawStar(bCtx, 4, 155, 68, Math.PI / 4);
    bCtx.fillStyle = "#ffffff";
    bCtx.fill();
    bCtx.strokeStyle = "#3a3a3a";
    bCtx.lineWidth = 10;
    bCtx.stroke();
  } else {
    // Atlas Obsidian & Brushed Gold Filigree Arch + Star
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 165, 0, Math.PI * 2);
    ctx.stroke();

    drawStar(ctx, 8, 160, 74, 0);
    ctx.fillStyle = "rgba(245, 158, 11, 0.25)";
    ctx.fill();
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 8;
    ctx.stroke();

    drawStar(ctx, 8, 92, 42, Math.PI / 8);
    ctx.fillStyle = "#f59e0b";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fillStyle = "#0f172a";
    ctx.fill();
    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 5;
    ctx.stroke();

    drawStar(bCtx, 8, 160, 74, 0);
    bCtx.fillStyle = "#ffffff";
    bCtx.fill();
    bCtx.strokeStyle = "#353535";
    bCtx.lineWidth = 10;
    bCtx.stroke();
  }

  // Corner ceramic jewel accents
  const corners = [
    [62, 62],
    [size - 62, 62],
    [62, size - 62],
    [size - 62, size - 62],
  ];
  for (const [x, y] of corners) {
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fillStyle = "#fef08a";
    ctx.fill();
    bCtx.beginPath();
    bCtx.arc(x, y, 11, 0, Math.PI * 2);
    bCtx.fillStyle = "#ffffff";
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function createFirstPlayerTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;

  const g = ctx.createRadialGradient(cx * 0.85, cy * 0.85, 10, cx, cy, 128);
  g.addColorStop(0, "#fef08a");
  g.addColorStop(0.55, "#f59e0b");
  g.addColorStop(1, "#78350f");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "#fffbeb";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 106, 0, Math.PI * 2);
  ctx.stroke();

  // 8-point star
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const r = i % 2 === 0 ? 90 : 48;
    const a = (i * Math.PI) / 8;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = "rgba(120, 53, 15, 0.72)";
  ctx.fill();
  ctx.strokeStyle = "#fef9c3";
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = "#fef08a";
  ctx.font = "900 74px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("1", cx, cy + 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrassMandalaTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 250);
  grad.addColorStop(0, "#b45309");
  grad.addColorStop(0.5, "#92400e");
  grad.addColorStop(0.88, "#78350f");
  grad.addColorStop(1, "#451a03");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Concentric engraved Moroccan Siniya brass rings
  ctx.strokeStyle = "rgba(254, 240, 138, 0.55)";
  [70, 135, 195, 224].forEach((r, idx) => {
    ctx.lineWidth = idx === 3 ? 6 : 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 16-petal engraved rosette
  ctx.strokeStyle = "rgba(253, 224, 71, 0.36)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 35, cy + Math.sin(a) * 35);
    ctx.lineTo(cx + Math.cos(a) * 215, cy + Math.sin(a) * 215);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCedarWoodTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#3c2214";
  ctx.fillRect(0, 0, size, size);

  // Warm Atlas cedarwood grain streaks
  for (let y = 0; y < size; y += 3) {
    const wave = Math.sin(y * 0.05) * 10 + Math.cos(y * 0.13) * 5;
    const alpha = 0.04 + ((y * 17) % 10) * 0.008;
    ctx.fillStyle = y % 6 === 0 ? `rgba(180, 110, 62, ${alpha})` : `rgba(22, 10, 4, ${alpha * 1.4})`;
    ctx.fillRect(0, y, size, 2 + (wave > 0 ? 1 : 0));
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createFountainMosaicTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 250);
  grad.addColorStop(0, "#0e7490");
  grad.addColorStop(0.55, "#155e75");
  grad.addColorStop(1, "#083344");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle turquoise mosaic grid rings
  ctx.strokeStyle = "rgba(103, 232, 249, 0.32)";
  ctx.lineWidth = 3;
  [65, 130, 195].forEach((r) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Central compass star
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const r = i % 2 === 0 ? 115 : 52;
    const a = (i * Math.PI) / 8;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = "rgba(34, 211, 238, 0.2)";
  ctx.fill();
  ctx.strokeStyle = "rgba(253, 224, 71, 0.55)";
  ctx.lineWidth = 4;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a chamfered/beveled square ceramic tile geometry with proper planar top UVs
 * so the procedural Moroccan star/rosette texture maps crisply across the glazed top face.
 */
function createBeveledTileGeometry(width: number, height: number): THREE.BufferGeometry {
  const half = width / 2;
  const bevel = width * 0.085;
  const inner = half - bevel;
  const radius = bevel * 0.65;

  const shape = new THREE.Shape();
  shape.moveTo(-inner + radius, -inner);
  shape.lineTo(inner - radius, -inner);
  shape.quadraticCurveTo(inner, -inner, inner, -inner + radius);
  shape.lineTo(inner, inner - radius);
  shape.quadraticCurveTo(inner, inner, inner - radius, inner);
  shape.lineTo(-inner + radius, inner);
  shape.quadraticCurveTo(-inner, inner, -inner, inner - radius);
  shape.lineTo(-inner, -inner + radius);
  shape.quadraticCurveTo(-inner, -inner, -inner + radius, -inner);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height - bevel * 0.9,
    bevelEnabled: true,
    bevelThickness: bevel * 0.55,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 3,
  });

  // Rotate so top face points +Y and rests cleanly at y = 0..height
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(0, -bb.min.y, 0);

  // Normalize UVs onto [0, 1] x [0, 1] across X and Z so top artwork centers perfectly
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const spanX = Math.max(0.0001, bb.max.x - bb.min.x);
  const spanZ = Math.max(0.0001, bb.max.z - bb.min.z);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, (x - bb.min.x) / spanX, 1 - (z - bb.min.z) / spanZ);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a warm Moroccan Riad twilight environment map via PMREMGenerator
 * so glazed ceramic tiles and brass platters gleam realistically.
 */
export function createRiadEnvironmentMap(
  renderer: THREE.WebGLRenderer
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  // Warm twilight dome gradient
  const domeGeo = new THREE.SphereGeometry(30, 24, 16);
  const domeCanvas = document.createElement("canvas");
  domeCanvas.width = 256;
  domeCanvas.height = 128;
  const ctx = domeCanvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "#1e1b4b"); // deep indigo zenith
  grad.addColorStop(0.45, "#7c2d12"); // warm amber sunset
  grad.addColorStop(0.65, "#f59e0b"); // golden horizon glow
  grad.addColorStop(1, "#27150d"); // warm cedar bounce
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  const domeTex = new THREE.CanvasTexture(domeCanvas);
  domeTex.colorSpace = THREE.SRGBColorSpace;

  const dome = new THREE.Mesh(
    domeGeo,
    new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide })
  );
  envScene.add(dome);

  // Studio softbox highlights for crisp ceramic speculars
  const lightPositions = [
    [8, 12, 8, 0xfff7ed, 4.2],
    [-10, 9, -6, 0xfde68a, 3.0],
    [0, 14, -12, 0xbae6fd, 2.2],
  ] as const;

  for (const [x, y, z, col, s] of lightPositions) {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(s * 2.4, s * 1.6),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
    );
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    envScene.add(panel);
  }

  const rt = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  domeGeo.dispose();
  domeTex.dispose();
  return rt.texture;
}

export function createZelligeMaterialLibrary(): ZelligeMaterialLibrary {
  const disposables: Array<{ dispose: () => void }> = [];

  const tileGeo = createBeveledTileGeometry(0.62, 0.16);
  const ghostTileGeo = createBeveledTileGeometry(0.6, 0.14);
  disposables.push(tileGeo, ghostTileGeo);

  const tileMats = {} as Record<ZelligeColor, THREE.MeshPhysicalMaterial>;
  const tileBlueprintMats = {} as Record<ZelligeColor, THREE.MeshStandardMaterial>;
  const tileGhostMats = {} as Record<ZelligeColor, THREE.MeshStandardMaterial>;

  for (const color of ZELLIGE_COLORS) {
    const { map, bumpMap } = createZelligeTileTextures(color);
    disposables.push(map, bumpMap);

    tileMats[color] = new THREE.MeshPhysicalMaterial({
      map,
      bumpMap,
      bumpScale: 0.028,
      roughness: 0.14,
      metalness: color === "obsidian" ? 0.25 : 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 0.95,
    });

    tileBlueprintMats[color] = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.72,
      metalness: 0.05,
      transparent: true,
      opacity: 0.34,
    });

    tileGhostMats[color] = new THREE.MeshStandardMaterial({
      map,
      emissive: new THREE.Color(ZELLIGE_COLOR_META[color].accentHex),
      emissiveIntensity: 0.55,
      roughness: 0.25,
      transparent: true,
      opacity: 0.62,
    });

    disposables.push(
      tileMats[color],
      tileBlueprintMats[color],
      tileGhostMats[color]
    );
  }

  const firstPlayerGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.12, 24);
  const firstTex = createFirstPlayerTexture();
  const firstPlayerMat = new THREE.MeshPhysicalMaterial({
    map: firstTex,
    roughness: 0.2,
    metalness: 0.85,
    clearcoat: 0.8,
  });
  disposables.push(firstPlayerGeo, firstTex, firstPlayerMat);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    roughness: 0.28,
    metalness: 0.86,
  });
  const darkBrassMat = new THREE.MeshStandardMaterial({
    color: 0x7c4a12,
    roughness: 0.42,
    metalness: 0.78,
  });

  const cedarTex = createCedarWoodTexture();
  const cedarWoodMat = new THREE.MeshStandardMaterial({
    map: cedarTex,
    roughness: 0.62,
    metalness: 0.06,
  });
  const tableWoodMat = new THREE.MeshStandardMaterial({
    map: cedarTex,
    color: 0x5c3622,
    roughness: 0.52,
    metalness: 0.08,
  });

  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xf5efe6,
    roughness: 0.26,
    metalness: 0.04,
  });

  const fountainTex = createFountainMosaicTexture();
  const fountainFloorMat = new THREE.MeshStandardMaterial({
    map: fountainTex,
    roughness: 0.2,
    metalness: 0.1,
  });
  const fountainWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0x22d3ee,
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.35,
    transparent: true,
    opacity: 0.42,
    clearcoat: 1.0,
  });

  const mandalaTex = createBrassMandalaTexture();
  const trayMandalaMat = new THREE.MeshStandardMaterial({
    map: mandalaTex,
    roughness: 0.3,
    metalness: 0.78,
  });

  const slotRecessMat = new THREE.MeshStandardMaterial({
    color: 0x24140c,
    roughness: 0.78,
    metalness: 0.05,
  });
  const floorSlotRecessMat = new THREE.MeshStandardMaterial({
    color: 0x3b1316,
    roughness: 0.75,
    metalness: 0.06,
  });

  disposables.push(
    brassMat,
    darkBrassMat,
    cedarTex,
    cedarWoodMat,
    tableWoodMat,
    marbleMat,
    fountainTex,
    fountainFloorMat,
    fountainWaterMat,
    mandalaTex,
    trayMandalaMat,
    slotRecessMat,
    floorSlotRecessMat
  );

  return {
    tileGeo,
    ghostTileGeo,
    tileMats,
    tileBlueprintMats,
    tileGhostMats,
    firstPlayerGeo,
    firstPlayerMat,
    brassMat,
    darkBrassMat,
    cedarWoodMat,
    tableWoodMat,
    marbleMat,
    fountainFloorMat,
    fountainWaterMat,
    trayMandalaMat,
    slotRecessMat,
    floorSlotRecessMat,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/** Builds an ornate Moroccan Siniya hammered-brass factory platter */
export function buildBrassFactoryPlatter(
  libs: ZelligeMaterialLibrary,
  radius = 1.22
): { group: THREE.Group; glowRing: THREE.Mesh } {
  const group = new THREE.Group();

  // Outer carved brass rim via LatheGeometry
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius * 0.9, 0),
    new THREE.Vector2(radius, 0.08),
    new THREE.Vector2(radius * 1.06, 0.16),
    new THREE.Vector2(radius * 0.96, 0.18),
    new THREE.Vector2(radius * 0.88, 0.09),
    new THREE.Vector2(0, 0.09),
  ];
  const rimGeo = new THREE.LatheGeometry(pts, 32);
  const rimMesh = new THREE.Mesh(rimGeo, libs.brassMat);
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  group.add(rimMesh);

  // Engraved brass mandala floor
  const diskGeo = new THREE.CylinderGeometry(radius * 0.87, radius * 0.87, 0.02, 32);
  const diskMesh = new THREE.Mesh(diskGeo, libs.trayMandalaMat);
  diskMesh.position.y = 0.095;
  diskMesh.receiveShadow = true;
  group.add(diskMesh);

  // Interactive selection/hover glow ring
  const glowGeo = new THREE.RingGeometry(radius * 1.04, radius * 1.18, 36);
  glowGeo.rotateX(-Math.PI / 2);
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const glowRing = new THREE.Mesh(glowGeo, glowMat);
  glowRing.position.y = 0.04;
  group.add(glowRing);

  return { group, glowRing };
}

/** Builds the central Riad Octagonal Marble Courtyard Fountain */
export function buildCentralFountain(libs: ZelligeMaterialLibrary): {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  glowRing: THREE.Mesh;
} {
  const group = new THREE.Group();
  const r = 2.05;

  // Octagonal marble outer rim
  const rimGeo = new THREE.CylinderGeometry(r + 0.16, r + 0.24, 0.22, 8);
  const rimMesh = new THREE.Mesh(rimGeo, libs.marbleMat);
  rimMesh.position.y = 0.11;
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  group.add(rimMesh);

  // Brass inner inlay collar
  const brassCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.23, 8),
    libs.brassMat
  );
  brassCollar.position.y = 0.115;
  group.add(brassCollar);

  // Turquoise Zellige mosaic basin floor
  const basinFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(r - 0.06, r - 0.06, 0.18, 8),
    libs.fountainFloorMat
  );
  basinFloor.position.y = 0.14;
  basinFloor.receiveShadow = true;
  group.add(basinFloor);

  // Subtle shimmering turquoise water glaze
  const waterMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(r - 0.08, r - 0.08, 0.015, 16),
    libs.fountainWaterMat
  );
  waterMesh.position.y = 0.238;
  group.add(waterMesh);

  // Glow ring for center-pool hover/selection
  const glowGeo = new THREE.RingGeometry(r + 0.22, r + 0.38, 32);
  glowGeo.rotateX(-Math.PI / 2);
  const glowRing = new THREE.Mesh(
    glowGeo,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    })
  );
  glowRing.position.y = 0.03;
  group.add(glowRing);

  return { group, waterMesh, glowRing };
}

/** Builds a glowing Moroccan pierced-brass Fanous corner lantern */
export function buildMoroccanLantern(libs: ZelligeMaterialLibrary): {
  group: THREE.Group;
  flameMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.42, 0.18, 6),
    libs.darkBrassMat
  );
  base.position.y = 0.09;
  base.castShadow = true;
  group.add(base);

  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.72, 6),
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.85,
    })
  );
  glass.position.y = 0.54;
  group.add(glass);

  // 6 brass lantern ribs
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.76, 0.04),
      libs.brassMat
    );
    rib.position.set(Math.cos(a) * 0.27, 0.54, Math.sin(a) * 0.27);
    group.add(rib);
  }

  const dome = new THREE.Mesh(
    new THREE.ConeGeometry(0.34, 0.42, 6),
    libs.brassMat
  );
  dome.position.y = 1.1;
  dome.castShadow = true;
  group.add(dome);

  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 12, 12),
    libs.brassMat
  );
  finial.position.y = 1.35;
  group.add(finial);

  return { group, flameMesh: glass };
}

export interface BoardSlotCoords {
  /** patternSlotLocal(row 0..4, slotIdx 0..row): right-aligned toward wall */
  patternPos: (row: number, slotIdx: number) => THREE.Vector3;
  /** wallPos(row 0..4, col 0..4) */
  wallPos: (row: number, col: number) => THREE.Vector3;
  /** floorPos(idx 0..6) */
  floorPos: (idx: number) => THREE.Vector3;
}

export const BOARD_W = 8.4;
export const BOARD_D = 5.4;
const CELL_STEP = 0.72;

export function getBoardSlotCoords(): BoardSlotCoords {
  const topRowZ = -1.78;
  const patternRightX = -0.58;
  const wallLeftX = 0.62;
  const floorStartX = -2.32;
  const floorZ = 1.98;
  const surfaceY = 0.22;

  return {
    patternPos: (row: number, slotIdx: number) => {
      // slotIdx 0 is rightmost (closest to wall), slotIdx increases leftward
      const x = patternRightX - slotIdx * CELL_STEP;
      const z = topRowZ + row * CELL_STEP;
      return new THREE.Vector3(x, surfaceY, z);
    },
    wallPos: (row: number, col: number) => {
      const x = wallLeftX + col * CELL_STEP;
      const z = topRowZ + row * CELL_STEP;
      return new THREE.Vector3(x, surfaceY, z);
    },
    floorPos: (idx: number) => {
      const x = floorStartX + idx * 0.78;
      return new THREE.Vector3(x, surfaceY, floorZ);
    },
  };
}

export interface PlayerBoardVisual {
  root: THREE.Group;
  activeBorderMesh: THREE.Mesh;
  rowHitMeshes: THREE.Mesh[]; // 0..4
  rowHighlightMeshes: THREE.Mesh[]; // 0..4
  floorHitMesh: THREE.Mesh;
  floorHighlightMesh: THREE.Mesh;
  wallCellHitMeshes: THREE.Mesh[][]; // [5][5]
  wallBeaconMeshes: THREE.Mesh[][]; // [5][5]
  dynamicGroup: THREE.Group;
  ghostGroup: THREE.Group;
}

/**
 * Builds an ornate Carved Cedarwood & Brass Player Workshop Board with
 * 5 Pattern Lines, 5x5 Recessed Mosaic Wall (with Classic Blueprint hints),
 * and 7-Slot Floor Penalty Tray.
 */
export function buildPlayerWorkshopBoard(
  libs: ZelligeMaterialLibrary,
  playerColorHex: string,
  mode: ZelligeMode
): PlayerBoardVisual {
  const root = new THREE.Group();
  const coords = getBoardSlotCoords();

  // Main cedarwood board slab
  const baseGeo = new THREE.BoxGeometry(BOARD_W, 0.22, BOARD_D);
  const baseMesh = new THREE.Mesh(baseGeo, libs.cedarWoodMat);
  baseMesh.position.y = 0.11;
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  root.add(baseMesh);

  // Brass perimeter trim rails
  const trimT = 0.1;
  const trimH = 0.26;
  const topTrim = new THREE.Mesh(
    new THREE.BoxGeometry(BOARD_W + trimT, trimH, trimT),
    libs.brassMat
  );
  topTrim.position.set(0, 0.13, -BOARD_D / 2);
  const botTrim = topTrim.clone();
  botTrim.position.z = BOARD_D / 2;
  const leftTrim = new THREE.Mesh(
    new THREE.BoxGeometry(trimT, trimH, BOARD_D + trimT),
    libs.brassMat
  );
  leftTrim.position.set(-BOARD_W / 2, 0.13, 0);
  const rightTrim = leftTrim.clone();
  rightTrim.position.x = BOARD_W / 2;
  root.add(topTrim, botTrim, leftTrim, rightTrim);

  // Player signature color glowing halo frame (illuminates on their active turn!)
  const borderGeo = new THREE.RingGeometry(
    Math.max(BOARD_W, BOARD_D) * 0.56,
    Math.max(BOARD_W, BOARD_D) * 0.585,
    4
  );
  // Better: clean rectangular outline using 4 thin glowing bars
  const activeBorderMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(BOARD_W + 0.42, BOARD_D + 0.42),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(playerColorHex),
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    })
  );
  activeBorderMesh.rotation.x = -Math.PI / 2;
  activeBorderMesh.position.y = 0.015;
  root.add(activeBorderMesh);
  borderGeo.dispose();

  // Center brass divider bar between pattern lines and 5x5 wall
  const divider = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.06, 3.65),
    libs.brassMat
  );
  divider.position.set(0.02, 0.23, -0.34);
  root.add(divider);

  // Pattern Line recessed slots + invisible raycast hit planes + legal highlight strips
  const slotBoxGeo = new THREE.BoxGeometry(0.65, 0.03, 0.65);
  const rowHitMeshes: THREE.Mesh[] = [];
  const rowHighlightMeshes: THREE.Mesh[] = [];

  for (let r = 0; r < 5; r++) {
    const cap = r + 1;
    for (let s = 0; s < cap; s++) {
      const p = coords.patternPos(r, s);
      const recess = new THREE.Mesh(slotBoxGeo, libs.slotRecessMat);
      recess.position.set(p.x, 0.215, p.z);
      recess.receiveShadow = true;
      root.add(recess);
    }

    // Small brass arrow between pattern line and wall
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.18, 4),
      libs.brassMat
    );
    arrow.rotation.z = -Math.PI / 2;
    const p0 = coords.patternPos(r, 0);
    arrow.position.set(0.04, 0.26, p0.z);
    root.add(arrow);

    // Row highlight glow strip (shown when this row is a legal drop target!)
    const rowWidth = cap * CELL_STEP + 0.08;
    const rowCenterX = p0.x - ((cap - 1) * CELL_STEP) / 2;
    const hlMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(rowWidth, 0.68),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      })
    );
    hlMesh.rotation.x = -Math.PI / 2;
    hlMesh.position.set(rowCenterX, 0.236, p0.z);
    root.add(hlMesh);
    rowHighlightMeshes.push(hlMesh);

    // Invisible larger hit plane for easy mobile tap
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(rowWidth + 0.22, 0.26, 0.7),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.set(rowCenterX, 0.3, p0.z);
    hitMesh.userData = { interactKind: "PATTERN_ROW", row: r };
    root.add(hitMesh);
    rowHitMeshes.push(hitMesh);
  }

  // 5x5 Mosaic Wall recessed slots + Classic ghost blueprint hints + Master beacons
  const wallCellHitMeshes: THREE.Mesh[][] = [];
  const wallBeaconMeshes: THREE.Mesh[][] = [];

  for (let r = 0; r < 5; r++) {
    const hitRow: THREE.Mesh[] = [];
    const beaconRow: THREE.Mesh[] = [];
    for (let c = 0; c < 5; c++) {
      const p = coords.wallPos(r, c);
      const recess = new THREE.Mesh(slotBoxGeo, libs.slotRecessMat);
      recess.position.set(p.x, 0.215, p.z);
      recess.receiveShadow = true;
      root.add(recess);

      if (mode === "CLASSIC") {
        const expectedColor = CLASSIC_WALL_PATTERN[r][c];
        const bp = new THREE.Mesh(
          new THREE.PlaneGeometry(0.58, 0.58),
          libs.tileBlueprintMats[expectedColor]
        );
        bp.rotation.x = -Math.PI / 2;
        bp.position.set(p.x, 0.234, p.z);
        root.add(bp);
      }

      const beacon = new THREE.Mesh(
        new THREE.RingGeometry(0.2, 0.31, 16),
        new THREE.MeshBasicMaterial({
          color: 0xfde047,
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide,
        })
      );
      beacon.rotation.x = -Math.PI / 2;
      beacon.position.set(p.x, 0.25, p.z);
      root.add(beacon);
      beaconRow.push(beacon);

      const cellHit = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.26, 0.68),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      cellHit.position.set(p.x, 0.3, p.z);
      cellHit.userData = { interactKind: "WALL_CELL", row: r, col: c };
      root.add(cellHit);
      hitRow.push(cellHit);
    }
    wallCellHitMeshes.push(hitRow);
    wallBeaconMeshes.push(beaconRow);
  }

  // 7-Slot Floor Penalty Tray
  for (let i = 0; i < 7; i++) {
    const p = coords.floorPos(i);
    const fSlot = new THREE.Mesh(slotBoxGeo, libs.floorSlotRecessMat);
    fSlot.position.set(p.x, 0.215, p.z);
    fSlot.receiveShadow = true;
    root.add(fSlot);
  }

  const floorCenterX = coords.floorPos(3).x;
  const floorZ = coords.floorPos(0).z;
  const floorHighlightMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.65, 0.72),
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    })
  );
  floorHighlightMesh.rotation.x = -Math.PI / 2;
  floorHighlightMesh.position.set(floorCenterX, 0.236, floorZ);
  root.add(floorHighlightMesh);

  const floorHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 0.26, 0.78),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  floorHitMesh.position.set(floorCenterX, 0.3, floorZ);
  floorHitMesh.userData = { interactKind: "PATTERN_ROW", row: -1 };
  root.add(floorHitMesh);

  const dynamicGroup = new THREE.Group();
  const ghostGroup = new THREE.Group();
  root.add(dynamicGroup, ghostGroup);

  return {
    root,
    activeBorderMesh,
    rowHitMeshes,
    rowHighlightMeshes,
    floorHitMesh,
    floorHighlightMesh,
    wallCellHitMeshes,
    wallBeaconMeshes,
    dynamicGroup,
    ghostGroup,
  };
}

/** Particle & Flying Tile VFX System */
interface FlyingTileEntry {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  targetRotY: number;
  age: number;
  delay: number;
  duration: number;
  arcHeight: number;
  onLand?: () => void;
  landed: boolean;
}

interface ShockwaveEntry {
  mesh: THREE.Mesh;
  age: number;
  duration: number;
  maxScale: number;
}

interface ShardEntry {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  duration: number;
}

export class ZelligeFxSystem {
  public readonly group = new THREE.Group();
  private flights: FlyingTileEntry[] = [];
  private waves: ShockwaveEntry[] = [];
  private shards: ShardEntry[] = [];
  private shardGeo = new THREE.TetrahedronGeometry(0.11, 0);
  private waveGeo = new THREE.RingGeometry(0.24, 0.38, 28);

  constructor(private libs: ZelligeMaterialLibrary) {
    this.waveGeo.rotateX(-Math.PI / 2);
  }

  public spawnTileFlight(opts: {
    color: ZelligeColor | "first_player";
    from: THREE.Vector3;
    to: THREE.Vector3;
    targetRotY?: number;
    delay?: number;
    duration?: number;
    arcHeight?: number;
    onLand?: () => void;
  }): void {
    const mesh =
      opts.color === "first_player"
        ? new THREE.Mesh(this.libs.firstPlayerGeo, this.libs.firstPlayerMat)
        : new THREE.Mesh(this.libs.tileGeo, this.libs.tileMats[opts.color]);

    mesh.position.copy(opts.from);
    mesh.castShadow = true;
    mesh.visible = (opts.delay ?? 0) <= 0;
    this.group.add(mesh);

    this.flights.push({
      mesh,
      from: opts.from.clone(),
      to: opts.to.clone(),
      targetRotY: opts.targetRotY ?? 0,
      age: 0,
      delay: opts.delay ?? 0,
      duration: opts.duration ?? 0.52,
      arcHeight: opts.arcHeight ?? 2.1,
      onLand: opts.onLand,
      landed: false,
    });
  }

  public spawnComboShockwave(pos: THREE.Vector3, hexColor: string, maxScale = 4.2): void {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(hexColor),
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.waveGeo, mat);
    mesh.position.set(pos.x, pos.y + 0.22, pos.z);
    this.group.add(mesh);
    this.waves.push({ mesh, age: 0, duration: 0.72, maxScale });
  }

  public spawnShatterBurst(pos: THREE.Vector3, hexColor: string, count = 12): void {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hexColor),
      emissive: new THREE.Color(hexColor),
      emissiveIntensity: 0.3,
      roughness: 0.2,
    });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.shardGeo, mat);
      mesh.position.copy(pos);
      mesh.position.y += 0.24;
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 2.8;
      this.group.add(mesh);
      this.shards.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(a) * spd,
          2.6 + Math.random() * 2.6,
          Math.sin(a) * spd
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        age: 0,
        duration: 0.65 + Math.random() * 0.35,
      });
    }
  }

  public update(dt: number): void {
    // Update flying tiles
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      f.age += dt;
      if (f.age < f.delay) continue;
      f.mesh.visible = true;
      const t = Math.min(1, (f.age - f.delay) / f.duration);
      // Smooth cubic ease
      const ease = 1 - Math.pow(1 - t, 3);
      f.mesh.position.lerpVectors(f.from, f.to, ease);
      f.mesh.position.y += Math.sin(t * Math.PI) * f.arcHeight;
      f.mesh.rotation.y = f.targetRotY + (1 - ease) * Math.PI * 1.25;
      f.mesh.rotation.x = Math.sin(t * Math.PI) * 0.45;

      if (t >= 1) {
        if (!f.landed) {
          f.landed = true;
          f.onLand?.();
        }
        this.group.remove(f.mesh);
        this.flights.splice(i, 1);
      }
    }

    // Update shockwaves
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.age += dt;
      const t = Math.min(1, w.age / w.duration);
      const s = 0.5 + (w.maxScale - 0.5) * (1 - Math.pow(1 - t, 3));
      w.mesh.scale.setScalar(s);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.88;
      if (t >= 1) {
        this.group.remove(w.mesh);
        (w.mesh.material as THREE.Material).dispose();
        this.waves.splice(i, 1);
      }
    }

    // Update shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.age += dt;
      s.vel.y -= 9.8 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.mesh.position.y < 0.08) {
        s.mesh.position.y = 0.08;
        s.vel.y *= -0.35;
        s.vel.x *= 0.65;
        s.vel.z *= 0.65;
      }
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;
      const t = s.age / s.duration;
      s.mesh.scale.setScalar(Math.max(0.01, 1 - t));
      if (t >= 1) {
        this.group.remove(s.mesh);
        this.shards.splice(i, 1);
      }
    }
  }

  public dispose(): void {
    this.shardGeo.dispose();
    this.waveGeo.dispose();
  }
}
