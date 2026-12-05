"use client";

import * as THREE from "three";
import { DominoPip } from "@/games/domino3d/types";

export const DOMINO_LEN = 1.44;
export const DOMINO_WIDTH = 0.72;
export const DOMINO_HEIGHT = 0.24;

/** Pip dot coordinates inside a normalized [0..1] x [0..1] square half-face */
const PIP_COORDS: Record<DominoPip, Array<[number, number]>> = {
  0: [],
  1: [[0.5, 0.5]],
  2: [
    [0.26, 0.26],
    [0.74, 0.74],
  ],
  3: [
    [0.25, 0.25],
    [0.5, 0.5],
    [0.75, 0.75],
  ],
  4: [
    [0.26, 0.26],
    [0.74, 0.26],
    [0.26, 0.74],
    [0.74, 0.74],
  ],
  5: [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.5, 0.5],
    [0.25, 0.75],
    [0.75, 0.75],
  ],
  6: [
    [0.25, 0.24],
    [0.5, 0.24],
    [0.75, 0.24],
    [0.25, 0.76],
    [0.5, 0.76],
    [0.75, 0.76],
  ],
};

/** Subtle authentic high-contrast Moroccan café pip colors for instant 0.1s recognition */
const PIP_FILL: Record<DominoPip, string> = {
  0: "#1e1b18",
  1: "#991b1b", // Deep Marrakech crimson center pip
  2: "#065f46", // Fez emerald
  3: "#1e3a8a", // Majorelle cobalt
  4: "#92400e", // Warm cedar bronze
  5: "#0f766e", // Moroccan teal
  6: "#18181b", // Deep ebony
};

const dataUrlCache = new Map<string, string>();

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawHalfPips(
  ctx: CanvasRenderingContext2D,
  pip: DominoPip,
  offsetX: number,
  offsetY: number,
  boxW: number,
  boxH: number
) {
  const coords = PIP_COORDS[pip];
  const radius = Math.min(boxW, boxH) * (pip === 1 ? 0.145 : 0.118);

  for (const [nx, ny] of coords) {
    const cx = offsetX + nx * boxW;
    const cy = offsetY + ny * boxH;

    // Outer recessed brass ring bevel
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.16, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(180, 130, 55, 0.55)";
    ctx.fill();

    // Recessed pip body gradient
    const grad = ctx.createRadialGradient(
      cx - radius * 0.25,
      cy - radius * 0.25,
      radius * 0.1,
      cx,
      cy,
      radius
    );
    grad.addColorStop(0, PIP_FILL[pip]);
    grad.addColorStop(0.75, "#111010");
    grad.addColorStop(1, "#050505");

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp gold specular glint on upper-left of pip
    ctx.beginPath();
    ctx.arc(
      cx - radius * 0.28,
      cy - radius * 0.28,
      radius * 0.24,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = "rgba(254, 243, 199, 0.55)";
    ctx.fill();
  }
}

/**
 * Render a razor-sharp 512x256 ivory-and-brass domino face canvas.
 * Left half = leftVal, Right half = rightVal.
 */
function renderDominoFaceCanvas(
  leftVal: DominoPip,
  rightVal: DominoPip
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  // Dark ebony outer rim bevel
  ctx.fillStyle = "#1c1410";
  ctx.fillRect(0, 0, 512, 256);

  // Polished warm ivory face
  const ivoryGrad = ctx.createLinearGradient(0, 0, 512, 256);
  ivoryGrad.addColorStop(0, "#fffef8");
  ivoryGrad.addColorStop(0.5, "#faf3e3");
  ivoryGrad.addColorStop(1, "#eee2c8");
  drawRoundRect(ctx, 10, 10, 492, 236, 22);
  ctx.fillStyle = ivoryGrad;
  ctx.fill();

  // Subtle brass inner inlay hairline border
  drawRoundRect(ctx, 18, 18, 476, 220, 16);
  ctx.strokeStyle = "rgba(180, 134, 58, 0.65)";
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Center recessed brass divider bar
  const divGrad = ctx.createLinearGradient(250, 26, 262, 230);
  divGrad.addColorStop(0, "#92400e");
  divGrad.addColorStop(0.5, "#f59e0b");
  divGrad.addColorStop(1, "#78350f");
  drawRoundRect(ctx, 251, 28, 10, 200, 5);
  ctx.fillStyle = divGrad;
  ctx.fill();

  // Authentic brass spinner rivet in exact center
  const rivetGrad = ctx.createRadialGradient(253, 125, 2, 256, 128, 12);
  rivetGrad.addColorStop(0, "#fef3c7");
  rivetGrad.addColorStop(0.55, "#d97706");
  rivetGrad.addColorStop(1, "#78350f");
  ctx.beginPath();
  ctx.arc(256, 128, 11.5, 0, Math.PI * 2);
  ctx.fillStyle = rivetGrad;
  ctx.fill();
  ctx.strokeStyle = "#451a03";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Draw left & right half pips
  drawHalfPips(ctx, leftVal, 24, 20, 222, 216);
  drawHalfPips(ctx, rightVal, 266, 20, 222, 216);

  return canvas;
}

export function createDominoFaceTexture(
  leftVal: DominoPip,
  rightVal: DominoPip,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = renderDominoFaceCanvas(leftVal, rightVal);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Crisp vertical data URL for HTML thumb tray buttons (top = a, bottom = b) */
export function getDominoTileDataUrl(a: DominoPip, b: DominoPip): string {
  const key = `v_${a}_${b}`;
  const cached = dataUrlCache.get(key);
  if (cached) return cached;
  if (typeof document === "undefined") return "";

  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 310;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Ebony outer rim
  drawRoundRect(ctx, 0, 0, 160, 310, 20);
  ctx.fillStyle = "#1c1410";
  ctx.fill();

  // Warm ivory face
  const grad = ctx.createLinearGradient(0, 0, 160, 310);
  grad.addColorStop(0, "#fffef9");
  grad.addColorStop(0.55, "#faf3e3");
  grad.addColorStop(1, "#eadbc0");
  drawRoundRect(ctx, 6, 6, 148, 298, 16);
  ctx.fillStyle = grad;
  ctx.fill();

  // Inner brass outline
  drawRoundRect(ctx, 11, 11, 138, 288, 12);
  ctx.strokeStyle = "rgba(180, 134, 58, 0.72)";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Horizontal brass divider bar
  const divGrad = ctx.createLinearGradient(18, 152, 142, 158);
  divGrad.addColorStop(0, "#92400e");
  divGrad.addColorStop(0.5, "#f59e0b");
  divGrad.addColorStop(1, "#78350f");
  drawRoundRect(ctx, 18, 151, 124, 8, 4);
  ctx.fillStyle = divGrad;
  ctx.fill();

  // Center brass rivet
  ctx.beginPath();
  ctx.arc(80, 155, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#fbbf24";
  ctx.fill();
  ctx.strokeStyle = "#78350f";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Top half (a) & Bottom half (b)
  drawHalfPips(ctx, a, 16, 16, 128, 128);
  drawHalfPips(ctx, b, 16, 166, 128, 128);

  const url = canvas.toDataURL("image/png");
  dataUrlCache.set(key, url);
  return url;
}

/** Ornate Moroccan ebony-and-gold Zellige back texture for opponent tiles & boneyard */
export function createDominoBackTexture(
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;

  const bg = ctx.createLinearGradient(0, 0, 256, 128);
  bg.addColorStop(0, "#1c130d");
  bg.addColorStop(0.5, "#2b1c12");
  bg.addColorStop(1, "#140d09");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);

  // Brass inlay border
  drawRoundRect(ctx, 10, 10, 236, 108, 12);
  ctx.strokeStyle = "#d97706";
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Moroccan 8-point brass star emblem in center
  ctx.save();
  ctx.translate(128, 64);
  ctx.fillStyle = "#f59e0b";
  for (let rot = 0; rot < 2; rot++) {
    ctx.save();
    ctx.rotate((rot * Math.PI) / 4);
    ctx.fillRect(-19, -19, 38, 38);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fillStyle = "#065f46";
  ctx.fill();
  ctx.strokeStyle = "#fde68a";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Corner brass flourishes
  [
    [34, 64],
    [222, 64],
  ].forEach(([cx, cy]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(245, 158, 11, 0.7)";
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural 1024x1024 Carrara white marble + octagonal Fez Zellige border texture */
function createMarbleZelligeTableTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const half = size / 2;

  // Base warm Carrara white marble
  const baseGrad = ctx.createRadialGradient(half, half, 60, half, half, half);
  baseGrad.addColorStop(0, "#fdfbf7");
  baseGrad.addColorStop(0.65, "#f3eee5");
  baseGrad.addColorStop(1, "#dfd6c7");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic grey-gold marble veins
  ctx.save();
  for (let v = 0; v < 26; v++) {
    ctx.beginPath();
    let x = ((v * 197) % size) - 80;
    let y = ((v * 313) % size) - 80;
    ctx.moveTo(x, y);
    for (let s = 0; s < 14; s++) {
      x += 65 + Math.sin(v * 1.7 + s * 0.9) * 48;
      y += 45 + Math.cos(v * 2.3 + s * 1.1) * 42;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle =
      v % 4 === 0
        ? "rgba(180, 145, 90, 0.11)"
        : "rgba(120, 115, 108, 0.13)";
    ctx.lineWidth = 1.4 + (v % 3) * 1.1;
    ctx.stroke();
  }
  ctx.restore();

  // Outer Moroccan Fez Zellige Mosaic Band (ring between r=418 and r=506)
  ctx.save();
  ctx.translate(half, half);

  // Deep emerald mosaic ring background
  ctx.beginPath();
  ctx.arc(0, 0, 504, 0, Math.PI * 2);
  ctx.arc(0, 0, 424, 0, Math.PI * 2, true);
  ctx.fillStyle = "#064e3b";
  ctx.fill();

  // Repeating geometric Zellige tiles around circumference
  const segments = 32;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const aMid = ((i + 0.5) / segments) * Math.PI * 2;

    // Alternating Cobalt & Emerald diamond tile
    ctx.save();
    ctx.rotate(aMid);
    ctx.beginPath();
    ctx.moveTo(464, -22);
    ctx.lineTo(494, 0);
    ctx.lineTo(464, 22);
    ctx.lineTo(434, 0);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? "#1d4ed8" : "#059669";
    ctx.fill();
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Inner saffron gold star diamond
    ctx.beginPath();
    ctx.moveTo(464, -9);
    ctx.lineTo(476, 0);
    ctx.lineTo(464, 9);
    ctx.lineTo(452, 0);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? "#f59e0b" : "#fef3c7";
    ctx.fill();
    ctx.restore();

    // Small terracotta chevron between diamonds
    ctx.save();
    ctx.rotate(a0);
    ctx.beginPath();
    ctx.arc(464, 0, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = "#d97706";
    ctx.fill();
    ctx.restore();
  }

  // Double brass inlay rings framing the marble playing surface
  [424, 412, 502].forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx === 1 ? "rgba(217, 119, 6, 0.55)" : "#f59e0b";
    ctx.lineWidth = idx === 1 ? 2.5 : 5;
    ctx.stroke();
  });

  // Delicate faint gold compass watermark at exact center of the marble table
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = "#b45309";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 88, 0, Math.PI * 2);
  ctx.stroke();
  for (let rot = 0; rot < 2; rot++) {
    ctx.save();
    ctx.rotate((rot * Math.PI) / 4);
    ctx.strokeRect(-52, -52, 104, 104);
    ctx.restore();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural warm golden Moroccan café PMREM reflection environment */
export function createCafeEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#2b1c12");

  const warmCeiling = new THREE.Mesh(
    new THREE.SphereGeometry(14, 16, 12),
    new THREE.MeshBasicMaterial({
      color: "#432818",
      side: THREE.BackSide,
    })
  );
  envScene.add(warmCeiling);

  const lanternPositions: Array<[number, number, number, string, number]> = [
    [0, 8, 0, "#fff4d2", 2.8],
    [-6, 5, -5, "#fbbf24", 1.8],
    [6, 5, -4, "#f59e0b", 1.7],
    [0, 4, 7, "#34d399", 1.2],
  ];
  for (const [x, y, z, col, rad] of lanternPositions) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(rad, 12, 10),
      new THREE.MeshBasicMaterial({ color: col })
    );
    bulb.position.set(x, y, z);
    envScene.add(bulb);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Build the authentic octagonal Moroccan Zellige-bordered white marble café table
 * plus carved cedar under-apron, turned pedestal, and café tile floor.
 */
export function buildMoroccanMarbleTable(): THREE.Group {
  const group = new THREE.Group();
  const marbleTex = createMarbleZelligeTableTexture();

  // Octagonal marble slab (radius 7.25)
  const marbleTopMat = new THREE.MeshStandardMaterial({
    map: marbleTex,
    roughness: 0.24,
    metalness: 0.06,
  });
  const marbleEdgeMat = new THREE.MeshStandardMaterial({
    color: "#e6dfd3",
    roughness: 0.35,
    metalness: 0.05,
  });

  const tableTop = new THREE.Mesh(
    new THREE.CylinderGeometry(7.25, 7.35, 0.36, 8),
    [marbleEdgeMat, marbleTopMat, marbleEdgeMat]
  );
  tableTop.position.y = -0.18;
  tableTop.rotation.y = Math.PI / 8;
  tableTop.receiveShadow = true;
  group.add(tableTop);

  // Hammered brass octagonal rim band around the marble slab
  const brassMat = new THREE.MeshStandardMaterial({
    color: "#e0a93b",
    roughness: 0.28,
    metalness: 0.86,
  });
  const brassRim = new THREE.Mesh(
    new THREE.TorusGeometry(7.26, 0.14, 12, 8),
    brassMat
  );
  brassRim.rotation.x = Math.PI / 2;
  brassRim.rotation.z = Math.PI / 8;
  brassRim.position.y = -0.04;
  brassRim.castShadow = true;
  group.add(brassRim);

  // Carved dark Moroccan cedar octagonal apron underneath
  const cedarMat = new THREE.MeshStandardMaterial({
    color: "#3d2314",
    roughness: 0.58,
    metalness: 0.08,
  });
  const apron = new THREE.Mesh(
    new THREE.CylinderGeometry(6.75, 6.2, 0.82, 8),
    cedarMat
  );
  apron.position.y = -0.77;
  apron.rotation.y = Math.PI / 8;
  group.add(apron);

  // Turned pedestal column
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.85, 5.0, 12),
    cedarMat
  );
  pedestal.position.y = -3.4;
  group.add(pedestal);

  // Warm café floor below table
  const floorMat = new THREE.MeshStandardMaterial({
    color: "#221610",
    roughness: 0.85,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(28, 32), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -5.8;
  group.add(floor);

  // Subtle Moroccan horseshoe arch café wall backdrop silhouettes in far north
  const archMat = new THREE.MeshStandardMaterial({
    color: "#2c1b12",
    roughness: 0.88,
  });
  [-6.8, 0, 6.8].forEach((ax) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 9, 0.8), archMat);
    pillar.position.set(ax, -1.2, -13.5);
    group.add(pillar);
  });

  return group;
}

export interface MoroccanTeaSetHandle {
  group: THREE.Group;
  updateSteam: (elapsedSec: number) => void;
}

/**
 * Build an authentic Moroccan brass Siniya tea tray with:
 * - Sculpted silver Berrad teapot (curved spout, handle, finial lid)
 * - 2 colorful Moroccan Kissan d'atay mint tea glasses with rising animated steam
 * - Conical Moroccan brass/ivory sugar dome (Qaleb Sokkar box)
 */
export function buildMoroccanTeaService(): MoroccanTeaSetHandle {
  const group = new THREE.Group();

  const brassMat = new THREE.MeshStandardMaterial({
    color: "#e2ae42",
    roughness: 0.26,
    metalness: 0.88,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: "#eef2f6",
    roughness: 0.16,
    metalness: 0.94,
  });

  // 1. Hammered brass Siniya tray
  const trayBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.48, 1.38, 0.07, 24),
    brassMat
  );
  trayBase.position.y = 0.035;
  trayBase.castShadow = true;
  trayBase.receiveShadow = true;
  group.add(trayBase);

  const trayRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.45, 0.055, 10, 28),
    brassMat
  );
  trayRim.rotation.x = Math.PI / 2;
  trayRim.position.y = 0.08;
  group.add(trayRim);

  // 2. Sculpted Silver Moroccan Berrad Teapot
  const teapot = new THREE.Group();
  teapot.position.set(-0.36, 0.07, -0.18);

  const lathePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.34, 0.0),
    new THREE.Vector2(0.32, 0.12),
    new THREE.Vector2(0.5, 0.42),
    new THREE.Vector2(0.46, 0.72),
    new THREE.Vector2(0.28, 0.96),
    new THREE.Vector2(0.34, 1.06),
    new THREE.Vector2(0.24, 1.12),
    new THREE.Vector2(0.18, 1.24),
    new THREE.Vector2(0.05, 1.34),
    new THREE.Vector2(0.0, 1.38),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 20), silverMat);
  body.castShadow = true;
  teapot.add(body);

  // Finial ball on lid
  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 10, 10),
    brassMat
  );
  finial.position.y = 1.41;
  teapot.add(finial);

  // Curved S-spout
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.38, 0.34, 0),
    new THREE.Vector3(0.72, 0.56, 0),
    new THREE.Vector3(0.84, 0.94, 0),
    new THREE.Vector3(0.96, 1.12, 0),
  ]);
  const spout = new THREE.Mesh(
    new THREE.TubeGeometry(spoutCurve, 14, 0.055, 8, false),
    silverMat
  );
  spout.castShadow = true;
  teapot.add(spout);

  // Ornate handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.32, 0.92, 0),
    new THREE.Vector3(-0.72, 0.86, 0),
    new THREE.Vector3(-0.68, 0.42, 0),
    new THREE.Vector3(-0.38, 0.25, 0),
  ]);
  const handle = new THREE.Mesh(
    new THREE.TubeGeometry(handleCurve, 14, 0.045, 8, false),
    silverMat
  );
  teapot.add(handle);

  group.add(teapot);

  // 3. Two Colorful Moroccan Mint Tea Glasses (Kissan d'Atay) + Rising Steam
  const steamWisps: Array<{
    mesh: THREE.Mesh;
    basePos: THREE.Vector3;
    phase: number;
  }> = [];

  const glassSpecs: Array<{ pos: [number, number]; accentColor: string }> = [
    { pos: [0.58, -0.32], accentColor: "#059669" }, // Emerald glass
    { pos: [0.64, 0.44], accentColor: "#dc2626" }, // Ruby Marrakech glass
  ];

  const steamMat = new THREE.MeshBasicMaterial({
    color: "#fffbeb",
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  glassSpecs.forEach((spec, idx) => {
    const glassGroup = new THREE.Group();
    glassGroup.position.set(spec.pos[0], 0.07, spec.pos[1]);

    const glassOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.13, 0.5, 16, 1, true),
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0.42,
        roughness: 0.1,
        metalness: 0.15,
        side: THREE.DoubleSide,
      })
    );
    glassOuter.position.y = 0.25;
    glassGroup.add(glassOuter);

    // Colorful gilded band around Moroccan tea glass
    const colorBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.168, 0.155, 0.14, 16, 1, true),
      new THREE.MeshStandardMaterial({
        color: spec.accentColor,
        roughness: 0.25,
        metalness: 0.4,
        side: THREE.DoubleSide,
      })
    );
    colorBand.position.y = 0.27;
    glassGroup.add(colorBand);

    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.175, 0.014, 8, 18),
      brassMat
    );
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.45;
    glassGroup.add(goldRing);

    // Glowing amber mint tea liquid + fresh mint leaf
    const teaLiquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.115, 0.36, 14),
      new THREE.MeshStandardMaterial({
        color: "#d97706",
        emissive: "#92400e",
        emissiveIntensity: 0.35,
        roughness: 0.15,
      })
    );
    teaLiquid.position.y = 0.19;
    glassGroup.add(teaLiquid);

    const mintLeaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 8, 6),
      new THREE.MeshStandardMaterial({ color: "#10b981", roughness: 0.6 })
    );
    mintLeaf.scale.set(1.3, 0.45, 0.85);
    mintLeaf.position.set(0.03, 0.39, 0.02);
    glassGroup.add(mintLeaf);

    group.add(glassGroup);

    // 3 gentle rising steam wisps per glass
    for (let s = 0; s < 3; s++) {
      const wisp = new THREE.Mesh(
        new THREE.SphereGeometry(0.055 + s * 0.018, 8, 8),
        steamMat.clone()
      );
      const basePos = new THREE.Vector3(spec.pos[0], 0.62, spec.pos[1]);
      wisp.position.copy(basePos);
      group.add(wisp);
      steamWisps.push({
        mesh: wisp,
        basePos,
        phase: idx * 1.9 + s * 2.1,
      });
    }
  });

  // 4. Moroccan Conical Brass Sugar Box (Qaleb Sokkar / Rabouz)
  const sugarBox = new THREE.Group();
  sugarBox.position.set(-0.28, 0.07, 0.66);

  const sugarBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.27, 0.22, 0.28, 16),
    brassMat
  );
  sugarBase.position.y = 0.14;
  sugarBase.castShadow = true;
  sugarBox.add(sugarBase);

  const sugarCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.27, 0.38, 16),
    brassMat
  );
  sugarCone.position.y = 0.47;
  sugarCone.castShadow = true;
  sugarBox.add(sugarCone);

  const sugarKnob = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 10, 10),
    silverMat
  );
  sugarKnob.position.y = 0.68;
  sugarBox.add(sugarKnob);
  group.add(sugarBox);

  const updateSteam = (elapsedSec: number) => {
    for (const w of steamWisps) {
      const cycle = ((elapsedSec * 0.48 + w.phase) % 2.4) / 2.4;
      w.mesh.position.set(
        w.basePos.x + Math.sin(elapsedSec * 1.8 + w.phase) * 0.09,
        w.basePos.y + cycle * 0.95,
        w.basePos.z + Math.cos(elapsedSec * 1.5 + w.phase) * 0.07
      );
      const scale = 0.65 + cycle * 1.35;
      w.mesh.scale.set(scale, scale * 1.15, scale);
      const mat = w.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.sin(cycle * Math.PI) * 0.28;
    }
  };

  return { group, updateSteam };
}

export interface FanousLanternHandle {
  group: THREE.Group;
  light: THREE.PointLight;
  updateFlicker: (elapsedSec: number) => void;
}

/** Build a glowing pierced-brass Moroccan Fanous café lantern */
export function buildMoroccanFanousLantern(): FanousLanternHandle {
  const group = new THREE.Group();

  const brassMat = new THREE.MeshStandardMaterial({
    color: "#c88d2c",
    roughness: 0.32,
    metalness: 0.85,
  });

  // Base pedestal
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.54, 0.22, 8),
    brassMat
  );
  base.position.y = 0.11;
  base.castShadow = true;
  group.add(base);

  // Glowing warm amber glass core
  const coreMat = new THREE.MeshStandardMaterial({
    color: "#fef08a",
    emissive: "#f59e0b",
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.28, 0.88, 8),
    coreMat
  );
  core.position.y = 0.66;
  group.add(core);

  // 8 vertical brass filigree cage ribs
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.94, 6),
      brassMat
    );
    rib.position.set(Math.cos(ang) * 0.35, 0.66, Math.sin(ang) * 0.35);
    group.add(rib);
  }

  // Pierced dome cap + spire
  const dome = new THREE.Mesh(
    new THREE.ConeGeometry(0.46, 0.48, 8),
    brassMat
  );
  dome.position.y = 1.32;
  group.add(dome);

  const ringTop = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.025, 8, 16),
    brassMat
  );
  ringTop.position.y = 1.65;
  group.add(ringTop);

  const light = new THREE.PointLight("#fbbf24", 2.3, 18, 1.35);
  light.position.set(0, 0.85, 0);
  group.add(light);

  const updateFlicker = (elapsedSec: number) => {
    const wave =
      Math.sin(elapsedSec * 5.2) * 0.12 + Math.sin(elapsedSec * 11.7) * 0.06;
    light.intensity = 2.25 + wave;
    coreMat.emissiveIntensity = 1.85 + wave * 0.5;
  };

  return { group, light, updateFlicker };
}

export interface DominoMeshHandle {
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  glowRing: THREE.Mesh;
}

/**
 * Heavy beveled ivory-and-ebony 3D domino block.
 * Top face (+Y) has leftVal toward -X and rightVal toward +X.
 */
export function buildDominoTileMesh(
  faceTexture: THREE.Texture,
  backTexture: THREE.Texture
): DominoMeshHandle {
  const group = new THREE.Group();

  const sideEbonyMat = new THREE.MeshStandardMaterial({
    color: "#1e1611",
    roughness: 0.34,
    metalness: 0.15,
  });
  const topIvoryMat = new THREE.MeshStandardMaterial({
    map: faceTexture,
    roughness: 0.22,
    metalness: 0.08,
  });
  const bottomBackMat = new THREE.MeshStandardMaterial({
    map: backTexture,
    roughness: 0.36,
    metalness: 0.18,
  });

  // Main heavy ivory-capped block
  const bodyGeo = new THREE.BoxGeometry(DOMINO_LEN, DOMINO_HEIGHT, DOMINO_WIDTH);
  const bodyMesh = new THREE.Mesh(bodyGeo, [
    sideEbonyMat,
    sideEbonyMat,
    topIvoryMat,
    bottomBackMat,
    sideEbonyMat,
    sideEbonyMat,
  ]);
  bodyMesh.position.y = DOMINO_HEIGHT / 2;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Thin warm-ivory upper trim rim to simulate chamfered ivory cap
  const capRimMat = new THREE.MeshStandardMaterial({
    color: "#f4ead5",
    roughness: 0.26,
    metalness: 0.05,
  });
  const capRim = new THREE.Mesh(
    new THREE.BoxGeometry(DOMINO_LEN * 1.005, 0.06, DOMINO_WIDTH * 1.005),
    capRimMat
  );
  capRim.position.y = DOMINO_HEIGHT - 0.04;
  group.add(capRim);

  // Optional highlight aura ring underneath (hidden by default; shown on last-played tile)
  const glowRing = new THREE.Mesh(
    new THREE.PlaneGeometry(DOMINO_LEN + 0.22, DOMINO_WIDTH + 0.22),
    new THREE.MeshBasicMaterial({
      color: "#fbbf24",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.012;
  group.add(glowRing);

  return { group, bodyMesh, glowRing };
}

/** Build a standing face-down domino tile for opponents' racks & boneyard stack */
export function buildStandingDominoMesh(
  backTexture: THREE.Texture
): THREE.Mesh {
  const sideMat = new THREE.MeshStandardMaterial({
    color: "#f2e7d0",
    roughness: 0.32,
  });
  const backMat = new THREE.MeshStandardMaterial({
    map: backTexture,
    roughness: 0.34,
    metalness: 0.2,
  });

  // Standing upright: width along X = 0.56, height = 1.08, thickness = 0.19
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 1.08, 0.19),
    [sideMat, sideMat, sideMat, sideMat, backMat, backMat]
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export interface DominoFxSystem {
  spawnSlamBurst: (pos: THREE.Vector3, colorHex: string, isBig: boolean) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

/** Golden shockwave rings + spark bursts on every marble domino slam */
export function createDominoFxSystem(scene: THREE.Scene): DominoFxSystem {
  interface RingFx {
    mesh: THREE.Mesh;
    age: number;
    maxAge: number;
    maxScale: number;
  }
  interface SparkFx {
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    age: number;
    maxAge: number;
  }

  const rings: RingFx[] = [];
  const sparks: SparkFx[] = [];
  const ringGeo = new THREE.RingGeometry(0.45, 0.64, 32);
  const sparkGeo = new THREE.OctahedronGeometry(0.08, 0);

  const spawnSlamBurst = (
    pos: THREE.Vector3,
    colorHex: string,
    isBig: boolean
  ) => {
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, 0.03, pos.z);
    scene.add(ring);
    rings.push({
      mesh: ring,
      age: 0,
      maxAge: isBig ? 0.68 : 0.45,
      maxScale: isBig ? 3.9 : 2.5,
    });

    const count = isBig ? 18 : 10;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const spd = (isBig ? 3.2 : 2.1) + Math.random() * 1.9;
      const sparkMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? "#fde047" : colorHex,
        transparent: true,
        opacity: 0.95,
      });
      const spark = new THREE.Mesh(sparkGeo, sparkMat);
      spark.position.set(pos.x, 0.22, pos.z);
      scene.add(spark);
      sparks.push({
        mesh: spark,
        vel: new THREE.Vector3(
          Math.cos(ang) * spd,
          2.2 + Math.random() * 2.2,
          Math.sin(ang) * spd
        ),
        age: 0,
        maxAge: isBig ? 0.65 : 0.46,
      });
    }
  };

  const update = (dt: number) => {
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.age += dt;
      const t = r.age / r.maxAge;
      if (t >= 1) {
        scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        rings.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      const sc = 0.55 + ease * r.maxScale;
      r.mesh.scale.set(sc, sc, 1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.88;
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.age += dt;
      const t = s.age / s.maxAge;
      if (t >= 1) {
        scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        sparks.splice(i, 1);
        continue;
      }
      s.vel.y -= 9.5 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += 7 * dt;
      s.mesh.rotation.y += 5 * dt;
      const sc = Math.max(0.01, 1 - t);
      s.mesh.scale.setScalar(sc);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    }
  };

  const dispose = () => {
    for (const r of rings) {
      scene.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    }
    for (const s of sparks) {
      scene.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose();
    }
    rings.length = 0;
    sparks.length = 0;
    ringGeo.dispose();
    sparkGeo.dispose();
  };

  return { spawnSlamBurst, update, dispose };
}

export type CafeCharacterMood =
  | "IDLE"
  | "THINKING"
  | "SHOCKED"
  | "SMUG"
  | "STAREDOWN";

export interface MoroccanCafeCharacterHandle {
  group: THREE.Group;
  setMood: (mood: CafeCharacterMood, durationSec?: number) => void;
  update: (
    elapsedSec: number,
    dt: number,
    lookTargetWorld: THREE.Vector3,
    isActiveTurn: boolean
  ) => void;
}

/**
 * Build an expressive stylized 3D Moroccan Café Opponent seated at the marble domino table!
 * Features sculpted head, animated blinking eyelids, eye-tracking pupils, expressive eyebrows,
 * distinctive Moroccan headgear (Fez Tarbouche / Kufi / Djellaba hood), and breathing torso.
 */
export function buildMoroccanCafeCharacter(
  seatStyleIndex: number,
  accentHex: string
): MoroccanCafeCharacterHandle {
  const group = new THREE.Group();

  const skinTones = ["#d6a37a", "#c68e63", "#dfae86", "#b87f55"];
  const robeColors = ["#065f46", "#1e3a8a", "#7c2d12", "#3b0764"];
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinTones[seatStyleIndex % skinTones.length],
    roughness: 0.62,
  });
  const robeMat = new THREE.MeshStandardMaterial({
    color: robeColors[seatStyleIndex % robeColors.length],
    roughness: 0.72,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.42,
    metalness: 0.35,
  });
  const darkHairMat = new THREE.MeshStandardMaterial({
    color: "#1b1410",
    roughness: 0.85,
  });
  const chairWoodMat = new THREE.MeshStandardMaterial({
    color: "#3b2113",
    roughness: 0.6,
  });

  // Carved café chair backrest behind player
  const chairBack = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 2.6, 0.18),
    chairWoodMat
  );
  chairBack.position.set(0, 1.55, -0.78);
  chairBack.castShadow = true;
  group.add(chairBack);

  // Breathing upper torso & shoulders pivot
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.25, 0);
  group.add(torsoGroup);

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76, 0.96, 1.85, 14),
    robeMat
  );
  torso.position.y = 0.85;
  torso.scale.set(1.15, 1, 0.78);
  torso.castShadow = true;
  torsoGroup.add(torso);

  // Embroidered Moroccan collar trim (Sfifa)
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.08, 8, 16),
    trimMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.75, 0.05);
  torsoGroup.add(collar);

  // Forearms resting toward the domino rack
  [-0.92, 0.92].forEach((sx) => {
    const arm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.22, 0.78, 6, 10),
      robeMat
    );
    arm.position.set(sx, 0.95, 0.42);
    arm.rotation.x = 0.95;
    arm.rotation.z = sx > 0 ? 0.28 : -0.28;
    arm.castShadow = true;
    torsoGroup.add(arm);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 10, 10),
      skinMat
    );
    hand.position.set(sx * 0.82, 0.58, 0.92);
    torsoGroup.add(hand);
  });

  // Neck + Expressive Head Pivot
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.36, 10),
    skinMat
  );
  neck.position.set(0, 1.86, 0.02);
  torsoGroup.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 2.38, 0.06);
  torsoGroup.add(headPivot);

  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 18, 16),
    skinMat
  );
  headMesh.scale.set(0.94, 1.06, 0.96);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Ears
  [-0.58, 0.58].forEach((ex) => {
    const ear = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 8, 8),
      skinMat
    );
    ear.position.set(ex, -0.02, -0.02);
    headPivot.add(ear);
  });

  // Sculpted nose
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.26, 8),
    skinMat
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.06, 0.6);
  headPivot.add(nose);

  // Expressive Eyes (Sclera + Tracking Pupil + Specular Glint + Blinking Eyelid)
  const scleraMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.18,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: "#140f0c",
    roughness: 0.1,
    metalness: 0.2,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });

  const pupilGroups: THREE.Group[] = [];
  const eyelids: THREE.Mesh[] = [];
  const eyebrows: THREE.Mesh[] = [];

  [-0.22, 0.22].forEach((ex) => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(ex, 0.1, 0.51);
    headPivot.add(eyeSocket);

    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 12, 10),
      scleraMat
    );
    sclera.scale.set(1.05, 0.92, 0.65);
    eyeSocket.add(sclera);

    const pupilGroup = new THREE.Group();
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 10, 8),
      pupilMat
    );
    pupil.position.set(0, 0, 0.065);
    pupilGroup.add(pupil);

    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 6, 6),
      glintMat
    );
    glint.position.set(0.026, 0.028, 0.125);
    pupilGroup.add(glint);

    eyeSocket.add(pupilGroup);
    pupilGroups.push(pupilGroup);

    // Upper blinking eyelid
    const eyelid = new THREE.Mesh(
      new THREE.SphereGeometry(
        0.145,
        12,
        8,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.52
      ),
      skinMat
    );
    eyelid.scale.set(1.08, 0.96, 0.72);
    eyelid.rotation.x = -0.78;
    eyeSocket.add(eyelid);
    eyelids.push(eyelid);

    // Expressive eyebrow bar
    const brow = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.055, 0.07),
      darkHairMat
    );
    brow.position.set(ex, 0.27, 0.54);
    headPivot.add(brow);
    eyebrows.push(brow);
  });

  // Mouth + Distinct Moroccan Café Mustache / Beard
  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.045, 0.05),
    new THREE.MeshStandardMaterial({ color: "#5c2b22", roughness: 0.7 })
  );
  mouth.position.set(0, -0.27, 0.52);
  headPivot.add(mouth);

  if (seatStyleIndex % 3 !== 2) {
    // Classic Moroccan café mustache
    const mustache = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.075, 0.09),
      darkHairMat
    );
    mustache.position.set(0, -0.18, 0.54);
    headPivot.add(mustache);
  }
  if (seatStyleIndex % 3 === 1) {
    // Neat trimmed beard
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 12, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
      darkHairMat
    );
    beard.position.set(0, -0.24, 0.24);
    beard.scale.set(1.02, 0.85, 0.85);
    headPivot.add(beard);
  }

  // Distinct Authentic Moroccan Headgear per seat
  const hatVariant = seatStyleIndex % 3;
  if (hatVariant === 0) {
    // Iconic Crimson Moroccan Fez (Tarbouche) with swinging silk tassel!
    const tarboucheMat = new THREE.MeshStandardMaterial({
      color: "#b91c1c",
      roughness: 0.65,
    });
    const fez = new THREE.Mesh(
      new THREE.CylinderGeometry(0.37, 0.48, 0.56, 16),
      tarboucheMat
    );
    fez.position.set(0, 0.68, -0.02);
    fez.rotation.x = -0.1;
    fez.castShadow = true;
    headPivot.add(fez);

    const tassel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.055, 0.42, 8),
      darkHairMat
    );
    tassel.position.set(0.36, 0.68, -0.02);
    tassel.rotation.z = -0.45;
    headPivot.add(tassel);
  } else if (hatVariant === 1) {
    // Embroidered Cream & Gold Moroccan Kufi / Taguia Cap
    const kufiMat = new THREE.MeshStandardMaterial({
      color: "#fef3c7",
      roughness: 0.6,
    });
    const kufi = new THREE.Mesh(
      new THREE.CylinderGeometry(0.49, 0.54, 0.34, 16),
      kufiMat
    );
    kufi.position.set(0, 0.54, -0.02);
    kufi.castShadow = true;
    headPivot.add(kufi);

    const kufiBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.51, 0.035, 8, 18),
      trimMat
    );
    kufiBand.rotation.x = Math.PI / 2;
    kufiBand.position.set(0, 0.42, -0.02);
    headPivot.add(kufiBand);
  } else {
    // Moroccan Café Cap / Berber Hooded Collar
    const hoodMat = new THREE.MeshStandardMaterial({
      color: "#0f766e",
      roughness: 0.68,
    });
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.58, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hoodMat
    );
    cap.position.set(0, 0.24, -0.04);
    cap.castShadow = true;
    headPivot.add(cap);
  }

  let currentMood: CafeCharacterMood = "IDLE";
  let moodTimer = 0;
  let blinkPhase = seatStyleIndex * 1.37;
  const localLook = new THREE.Vector3();

  const setMood = (mood: CafeCharacterMood, durationSec = 2.0) => {
    currentMood = mood;
    moodTimer = durationSec;
  };

  const update = (
    elapsedSec: number,
    dt: number,
    lookTargetWorld: THREE.Vector3,
    isActiveTurn: boolean
  ) => {
    if (moodTimer > 0) {
      moodTimer = Math.max(0, moodTimer - dt);
      if (moodTimer === 0) {
        currentMood = isActiveTurn ? "THINKING" : "IDLE";
      }
    } else if (currentMood === "IDLE" && isActiveTurn) {
      currentMood = "THINKING";
    } else if (currentMood === "THINKING" && !isActiveTurn) {
      currentMood = "IDLE";
    }

    // Breathing + active-turn forward lean + shock recoil
    const breath = Math.sin(elapsedSec * 2.1 + seatStyleIndex) * 0.035;
    let targetTorsoX = isActiveTurn ? 0.14 : 0.02;
    let targetTorsoZ = 0;
    if (currentMood === "SHOCKED") {
      targetTorsoX = -0.22;
      targetTorsoZ = -0.26;
    } else if (currentMood === "STAREDOWN") {
      targetTorsoX = 0.22;
      targetTorsoZ = 0.18;
    } else if (currentMood === "SMUG") {
      targetTorsoX = -0.06;
    }

    torsoGroup.position.y = 0.25 + breath;
    torsoGroup.position.z = THREE.MathUtils.lerp(
      torsoGroup.position.z,
      targetTorsoZ,
      Math.min(1, dt * 8)
    );
    torsoGroup.rotation.x = THREE.MathUtils.lerp(
      torsoGroup.rotation.x,
      targetTorsoX,
      Math.min(1, dt * 7)
    );

    // Convert lookTargetWorld into character-local coordinates so head & eyes track accurately!
    localLook.copy(lookTargetWorld);
    group.worldToLocal(localLook);

    const dx = localLook.x;
    const dy = localLook.y - 2.6;
    const dz = Math.max(0.6, localLook.z);
    const targetYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -0.58, 0.58);
    let targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, dz) * 0.72, -0.35, 0.42);

    if (currentMood === "SHOCKED") {
      targetPitch -= 0.16;
    } else if (currentMood === "SMUG") {
      targetPitch += Math.sin(elapsedSec * 8) * 0.08;
    }

    headPivot.rotation.y = THREE.MathUtils.lerp(
      headPivot.rotation.y,
      targetYaw,
      Math.min(1, dt * 7.5)
    );
    headPivot.rotation.x = THREE.MathUtils.lerp(
      headPivot.rotation.x,
      targetPitch,
      Math.min(1, dt * 7.5)
    );

    // Pupils track subtly even faster than head!
    const eyeShiftX = THREE.MathUtils.clamp(dx * 0.012, -0.042, 0.042);
    const eyeShiftY = THREE.MathUtils.clamp(dy * 0.012, -0.032, 0.032);
    for (const pg of pupilGroups) {
      pg.position.x = THREE.MathUtils.lerp(pg.position.x, eyeShiftX, Math.min(1, dt * 14));
      pg.position.y = THREE.MathUtils.lerp(pg.position.y, eyeShiftY, Math.min(1, dt * 14));
    }

    // Natural periodic blink + mood eyelids & eyebrows
    const blinkCycle = (elapsedSec + blinkPhase) % 3.9;
    const isBlinking = blinkCycle > 3.74 && currentMood !== "SHOCKED";

    const targetLidRot = isBlinking
      ? 0.35
      : currentMood === "SHOCKED"
        ? -1.25
        : currentMood === "STAREDOWN" || currentMood === "THINKING"
          ? -0.46
          : -0.78;

    for (const lid of eyelids) {
      lid.rotation.x = THREE.MathUtils.lerp(
        lid.rotation.x,
        targetLidRot,
        Math.min(1, dt * 18)
      );
    }

    const leftBrow = eyebrows[0];
    const rightBrow = eyebrows[1];
    if (leftBrow && rightBrow) {
      let browYLeft = 0.27;
      let browYRight = 0.27;
      let browZLeft = 0;
      let browZRight = 0;

      if (currentMood === "SHOCKED") {
        browYLeft = 0.36;
        browYRight = 0.36;
        browZLeft = 0.16;
        browZRight = -0.16;
      } else if (currentMood === "THINKING") {
        browYLeft = 0.23;
        browYRight = 0.23;
        browZLeft = -0.22;
        browZRight = 0.22;
      } else if (currentMood === "SMUG") {
        browYLeft = 0.24;
        browYRight = 0.34;
        browZLeft = -0.08;
        browZRight = -0.18;
      } else if (currentMood === "STAREDOWN") {
        const twitch = Math.sin(elapsedSec * 9) > 0.7 ? 0.045 : 0;
        browYLeft = 0.23;
        browYRight = 0.31 + twitch;
        browZLeft = -0.24;
        browZRight = 0.12;
      }

      leftBrow.position.y = THREE.MathUtils.lerp(leftBrow.position.y, browYLeft, Math.min(1, dt * 12));
      rightBrow.position.y = THREE.MathUtils.lerp(rightBrow.position.y, browYRight, Math.min(1, dt * 12));
      leftBrow.rotation.z = THREE.MathUtils.lerp(leftBrow.rotation.z, browZLeft, Math.min(1, dt * 12));
      rightBrow.rotation.z = THREE.MathUtils.lerp(rightBrow.rotation.z, browZRight, Math.min(1, dt * 12));
    }

    // Shocked open mouth O-shape vs calm line
    const targetMouthScaleY = currentMood === "SHOCKED" ? 2.5 : 1.0;
    mouth.scale.y = THREE.MathUtils.lerp(mouth.scale.y, targetMouthScaleY, Math.min(1, dt * 12));
  };

  return { group, setMood, update };
}

export function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}
