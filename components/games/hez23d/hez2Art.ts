"use client";

import * as THREE from "three";
import {
  CartaRank,
  CartaSuit,
  SUIT_META,
} from "@/games/hez23d/types";

const CARD_W = 256;
const CARD_H = 384;

const cardDataUrlCache = new Map<string, string>();
let cardBackDataUrlCache: string | null = null;

function roundRectPath(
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

function drawEightPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
) {
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 8 - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Crisp iconic Moroccan Carta suit emblem readable at phone scale in 0.2s */
function drawSuitEmblem(
  ctx: CanvasRenderingContext2D,
  suit: CartaSuit,
  cx: number,
  cy: number,
  size: number
) {
  ctx.save();
  ctx.translate(cx, cy);

  if (suit === "dheb") {
    // الفلوس — Moroccan Gold Coin
    const grad = ctx.createRadialGradient(-size * 0.2, -size * 0.2, size * 0.08, 0, 0, size);
    grad.addColorStop(0, "#fef9c3");
    grad.addColorStop(0.55, "#f59e0b");
    grad.addColorStop(1, "#b45309");
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = Math.max(1.6, size * 0.12);
    ctx.strokeStyle = "#78350f";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, size * 0.78, 0, Math.PI * 2);
    ctx.strokeStyle = "#fef9c3";
    ctx.lineWidth = Math.max(1, size * 0.06);
    ctx.stroke();

    drawEightPointStar(ctx, 0, 0, size * 0.58, size * 0.28);
    ctx.fillStyle = "#92400e";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = "#fef08a";
    ctx.fill();
  } else if (suit === "syouf") {
    // السيوف — Crossed Moroccan Scimitars
    const drawBlade = (mirror: number) => {
      ctx.save();
      ctx.scale(mirror, 1);
      ctx.rotate(-0.42);
      const bladeGrad = ctx.createLinearGradient(-size * 0.16, -size, size * 0.2, size * 0.4);
      bladeGrad.addColorStop(0, "#e0f2fe");
      bladeGrad.addColorStop(0.45, "#2563eb");
      bladeGrad.addColorStop(1, "#1e3a8a");

      ctx.beginPath();
      ctx.moveTo(0, -size * 1.05);
      ctx.quadraticCurveTo(size * 0.28, -size * 0.35, size * 0.14, size * 0.42);
      ctx.lineTo(-size * 0.1, size * 0.42);
      ctx.quadraticCurveTo(size * 0.02, -size * 0.3, 0, -size * 1.05);
      ctx.closePath();
      ctx.fillStyle = bladeGrad;
      ctx.fill();
      ctx.lineWidth = Math.max(1.2, size * 0.07);
      ctx.strokeStyle = "#0f172a";
      ctx.stroke();

      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#78350f";
      roundRectPath(ctx, -size * 0.34, size * 0.38, size * 0.68, size * 0.16, size * 0.06);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#7c2d12";
      roundRectPath(ctx, -size * 0.09, size * 0.54, size * 0.18, size * 0.38, size * 0.05);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, size * 0.94, size * 0.13, 0, Math.PI * 2);
      ctx.fillStyle = "#fbbf24";
      ctx.fill();
      ctx.restore();
    };
    drawBlade(1);
    drawBlade(-1);
  } else if (suit === "kissan") {
    // الكيسان — Ornate Crimson & Gold Chalice
    const cupGrad = ctx.createLinearGradient(-size * 0.7, -size * 0.8, size * 0.7, size * 0.9);
    cupGrad.addColorStop(0, "#fecaca");
    cupGrad.addColorStop(0.35, "#dc2626");
    cupGrad.addColorStop(0.8, "#991b1b");
    cupGrad.addColorStop(1, "#7f1d1d");

    ctx.beginPath();
    ctx.moveTo(-size * 0.68, -size * 0.82);
    ctx.lineTo(size * 0.68, -size * 0.82);
    ctx.quadraticCurveTo(size * 0.62, size * 0.08, size * 0.14, size * 0.22);
    ctx.lineTo(-size * 0.14, size * 0.22);
    ctx.quadraticCurveTo(-size * 0.62, size * 0.08, -size * 0.68, -size * 0.82);
    ctx.closePath();
    ctx.fillStyle = cupGrad;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, size * 0.08);
    ctx.strokeStyle = "#78350f";
    ctx.stroke();

    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(-size * 0.66, -size * 0.84, size * 1.32, size * 0.16);
    ctx.strokeRect(-size * 0.66, -size * 0.84, size * 1.32, size * 0.16);

    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(-size * 0.13, size * 0.2, size * 0.26, size * 0.5);
    ctx.beginPath();
    ctx.arc(0, size * 0.42, size * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = "#dc2626";
    ctx.fill();
    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = Math.max(1, size * 0.06);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-size * 0.56, size * 0.88);
    ctx.quadraticCurveTo(0, size * 0.58, size * 0.56, size * 0.88);
    ctx.closePath();
    ctx.fillStyle = "#f59e0b";
    ctx.fill();
    ctx.strokeStyle = "#78350f";
    ctx.stroke();
  } else {
    // الزرواطة — Carved Moroccan Emerald Club
    ctx.rotate(0.28);
    const clubGrad = ctx.createLinearGradient(-size * 0.4, -size, size * 0.4, size);
    clubGrad.addColorStop(0, "#4ade80");
    clubGrad.addColorStop(0.42, "#16a34a");
    clubGrad.addColorStop(1, "#14532d");

    ctx.beginPath();
    ctx.moveTo(-size * 0.14, size * 0.94);
    ctx.lineTo(size * 0.14, size * 0.94);
    ctx.quadraticCurveTo(size * 0.42, -size * 0.2, size * 0.34, -size * 0.72);
    ctx.arc(0, -size * 0.72, size * 0.34, 0, Math.PI, true);
    ctx.quadraticCurveTo(-size * 0.42, -size * 0.2, -size * 0.14, size * 0.94);
    ctx.closePath();
    ctx.fillStyle = clubGrad;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, size * 0.08);
    ctx.strokeStyle = "#052e16";
    ctx.stroke();

    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(-size * 0.3, -size * 0.32, size * 0.6, size * 0.14);
    ctx.fillRect(-size * 0.22, size * 0.26, size * 0.44, size * 0.12);

    ctx.fillStyle = "#bbf7d0";
    ctx.beginPath();
    ctx.ellipse(-size * 0.36, -size * 0.1, size * 0.18, size * 0.09, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(size * 0.36, 0.1 * size, size * 0.18, size * 0.09, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPipLayout(
  ctx: CanvasRenderingContext2D,
  suit: CartaSuit,
  rank: CartaRank
) {
  const cx = CARD_W / 2;
  const cy = CARD_H / 2;
  const meta = SUIT_META[suit];

  if (rank === 1) {
    // 1 = SEKET (Ace / Skip!)
    ctx.save();
    drawEightPointStar(ctx, cx, cy, 76, 52);
    ctx.fillStyle = "rgba(56, 189, 248, 0.16)";
    ctx.fill();
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
    drawSuitEmblem(ctx, suit, cx, cy - 6, 48);

    // Bold Skip Banner
    ctx.save();
    roundRectPath(ctx, cx - 58, cy + 56, 116, 32, 16);
    ctx.fillStyle = "#0284c7";
    ctx.fill();
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 18px system-ui, Tahoma, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("⛔ سكت", cx, cy + 72);
    ctx.restore();
    return;
  }

  if (rank === 2) {
    // 2 = HEZ 2 (+2!)
    drawSuitEmblem(ctx, suit, cx, 118, 30);
    drawSuitEmblem(ctx, suit, cx, CARD_H - 118, 30);

    // Unmistakable Fiery +2 Medallion right in the center!
    ctx.save();
    const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, 46);
    grad.addColorStop(0, "#fb923c");
    grad.addColorStop(0.65, "#dc2626");
    grad.addColorStop(1, "#7f1d1d");
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#fef08a";
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 32px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("+2", cx, cy - 4);
    ctx.fillStyle = "#fef08a";
    ctx.font = "900 14px system-ui, Tahoma, sans-serif";
    ctx.fillText("هز!", cx, cy + 22);
    ctx.restore();
    return;
  }

  if (rank === 7) {
    // 7 = BEDDEL (Wild Suit Changer!)
    ctx.save();
    drawEightPointStar(ctx, cx, cy - 8, 76, 48);
    const wildGrad = ctx.createLinearGradient(cx - 60, cy - 70, cx + 60, cy + 70);
    wildGrad.addColorStop(0, "#f59e0b");
    wildGrad.addColorStop(0.35, "#ef4444");
    wildGrad.addColorStop(0.7, "#3b82f6");
    wildGrad.addColorStop(1, "#16a34a");
    ctx.fillStyle = wildGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#fef08a";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy - 8, 34, 0, Math.PI * 2);
    ctx.fillStyle = "#fffbeb";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#b45309";
    ctx.stroke();
    ctx.restore();

    drawSuitEmblem(ctx, suit, cx, cy - 8, 24);

    // Bold Wild Suit Banner
    ctx.save();
    roundRectPath(ctx, cx - 64, cy + 62, 128, 34, 17);
    ctx.fillStyle = "#7c3aed";
    ctx.fill();
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 18px system-ui, Tahoma, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🎨 بدل اللون", cx, cy + 79);
    ctx.restore();
    return;
  }

  if (rank >= 10) {
    // Royal Face Card (10 = Sota, 11 = Cabal, 12 = Rey)
    ctx.save();
    const frameGrad = ctx.createLinearGradient(44, 66, 212, 316);
    frameGrad.addColorStop(0, "#fffbeb");
    frameGrad.addColorStop(0.5, "#fef3c7");
    frameGrad.addColorStop(1, "#fde68a");

    roundRectPath(ctx, 48, 72, CARD_W - 96, CARD_H - 144, 24);
    ctx.fillStyle = frameGrad;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = meta.primaryColor;
    ctx.stroke();

    roundRectPath(ctx, 56, 80, CARD_W - 112, CARD_H - 160, 18);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "#b45309";
    ctx.stroke();

    if (rank === 12) {
      // King Crown
      ctx.beginPath();
      ctx.moveTo(cx - 38, 136);
      ctx.lineTo(cx - 42, 102);
      ctx.lineTo(cx - 18, 118);
      ctx.lineTo(cx, 94);
      ctx.lineTo(cx + 18, 118);
      ctx.lineTo(cx + 42, 102);
      ctx.lineTo(cx + 38, 136);
      ctx.closePath();
      ctx.fillStyle = "#f59e0b";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#78350f";
      ctx.stroke();
    } else if (rank === 11) {
      ctx.beginPath();
      ctx.arc(cx, 118, 22, 0, Math.PI * 2);
      ctx.fillStyle = meta.primaryColor;
      ctx.fill();
      ctx.fillStyle = "#fef9c3";
      ctx.font = "bold 28px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("♞", cx, 120);
    } else {
      drawEightPointStar(ctx, cx, 118, 24, 12);
      ctx.fillStyle = meta.primaryColor;
      ctx.fill();
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    drawSuitEmblem(ctx, suit, cx, cy + 12, 36);

    const royalName = rank === 12 ? "الراي" : rank === 11 ? "كابال" : "صوطا";
    ctx.fillStyle = meta.darkHex;
    ctx.font = "900 22px system-ui, Tahoma, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(royalName, cx, cy + 78);
    ctx.restore();
    return;
  }

  // Pip layouts for ranks 3, 4, 5, 6
  const pips: Array<[number, number]> =
    rank === 3
      ? [
          [cx, 110],
          [cx, cy],
          [cx, CARD_H - 110],
        ]
      : rank === 4
        ? [
            [92, 122],
            [CARD_W - 92, 122],
            [92, CARD_H - 122],
            [CARD_W - 92, CARD_H - 122],
          ]
        : rank === 5
          ? [
              [90, 118],
              [CARD_W - 90, 118],
              [cx, cy],
              [90, CARD_H - 118],
              [CARD_W - 90, CARD_H - 118],
            ]
          : [
              [90, 114],
              [CARD_W - 90, 114],
              [90, cy],
              [CARD_W - 90, cy],
              [90, CARD_H - 114],
              [CARD_W - 90, CARD_H - 114],
            ];

  const pipSize = rank <= 4 ? 26 : 23;
  for (const [px, py] of pips) {
    drawSuitEmblem(ctx, suit, px, py, pipSize);
  }
}

function drawCartaFaceCanvas(suit: CartaSuit, rank: CartaRank): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const meta = SUIT_META[suit];

  // Warm parchment ivory card base
  const bg = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  bg.addColorStop(0, "#fffdf8");
  bg.addColorStop(0.5, "#fef9eb");
  bg.addColorStop(1, "#faecc8");
  roundRectPath(ctx, 2, 2, CARD_W - 4, CARD_H - 4, 22);
  ctx.fillStyle = bg;
  ctx.fill();

  // Colored outer suit border (thick & unmistakably readable!)
  ctx.lineWidth = 7;
  ctx.strokeStyle = meta.primaryColor;
  ctx.stroke();

  // Inner golden filigree border
  roundRectPath(ctx, 13, 13, CARD_W - 26, CARD_H - 26, 15);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(180, 83, 9, 0.42)";
  ctx.stroke();

  // Subtle special card glow tint
  if (rank === 2 || rank === 1 || rank === 7) {
    roundRectPath(ctx, 14, 14, CARD_W - 28, CARD_H - 28, 14);
    ctx.fillStyle =
      rank === 2
        ? "rgba(239, 68, 68, 0.08)"
        : rank === 1
          ? "rgba(14, 165, 233, 0.08)"
          : "rgba(124, 58, 237, 0.08)";
    ctx.fill();
  }

  // Pip / royal / special center art
  drawPipLayout(ctx, suit, rank);

  // Huge, ultra-crisp corner rank numerals & suit mini-emblems (top-left & bottom-right)
  const drawCorner = (flipped: boolean) => {
    ctx.save();
    if (flipped) {
      ctx.translate(CARD_W, CARD_H);
      ctx.rotate(Math.PI);
    }

    // Soft white pill backing behind rank so it NEVER clashes with pips
    roundRectPath(ctx, 16, 16, 48, 76, 12);
    ctx.fillStyle = "rgba(255, 253, 245, 0.92)";
    ctx.fill();

    ctx.fillStyle = meta.primaryColor;
    ctx.font = rank >= 10 ? "900 34px system-ui, sans-serif" : "900 40px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(rank), 40, 42);

    drawSuitEmblem(ctx, suit, 40, 74, 13);
    ctx.restore();
  };

  drawCorner(false);
  drawCorner(true);

  return canvas;
}

function drawCartaBackCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  roundRectPath(ctx, 2, 2, CARD_W - 4, CARD_H - 4, 22);
  ctx.fillStyle = "#fffbeb";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#b45309";
  ctx.stroke();

  // Deep royal Moroccan crimson Zellige field
  const bg = ctx.createLinearGradient(16, 16, CARD_W - 16, CARD_H - 16);
  bg.addColorStop(0, "#991b1b");
  bg.addColorStop(0.5, "#7f1d1d");
  bg.addColorStop(1, "#450a0a");
  roundRectPath(ctx, 16, 16, CARD_W - 32, CARD_H - 32, 14);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#fbbf24";
  ctx.stroke();

  // Geometric diamond lattice
  ctx.save();
  ctx.beginPath();
  roundRectPath(ctx, 20, 20, CARD_W - 40, CARD_H - 40, 12);
  ctx.clip();
  ctx.strokeStyle = "rgba(251, 191, 36, 0.22)";
  ctx.lineWidth = 1.4;
  for (let y = 0; y < CARD_H + 40; y += 28) {
    for (let x = 0; x < CARD_W + 40; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, y - 14);
      ctx.lineTo(x + 14, y);
      ctx.lineTo(x, y + 14);
      ctx.lineTo(x - 14, y);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();

  // Central Moroccan 8-point golden medallion
  const cx = CARD_W / 2;
  const cy = CARD_H / 2;
  drawEightPointStar(ctx, cx, cy, 62, 34);
  ctx.fillStyle = "#b45309";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#fde047";
  ctx.stroke();

  drawEightPointStar(ctx, cx, cy, 36, 18);
  ctx.fillStyle = "#fef08a";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fillStyle = "#047857";
  ctx.fill();
  ctx.strokeStyle = "#fffbeb";
  ctx.lineWidth = 2;
  ctx.stroke();

  return canvas;
}

export function getCartaCardDataUrl(suit: CartaSuit, rank: CartaRank): string {
  const key = `${suit}_${rank}`;
  const cached = cardDataUrlCache.get(key);
  if (cached) return cached;
  if (typeof document === "undefined") return "";
  const url = drawCartaFaceCanvas(suit, rank).toDataURL("image/png");
  cardDataUrlCache.set(key, url);
  return url;
}

export function getCartaBackDataUrl(): string {
  if (cardBackDataUrlCache) return cardBackDataUrlCache;
  if (typeof document === "undefined") return "";
  cardBackDataUrlCache = drawCartaBackCanvas().toDataURL("image/png");
  return cardBackDataUrlCache;
}

export function createCartaTexture(
  suit: CartaSuit,
  rank: CartaRank,
  maxAniso = 4
): THREE.CanvasTexture {
  const canvas = drawCartaFaceCanvas(suit, rank);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createCartaBackTexture(maxAniso = 4): THREE.CanvasTexture {
  const canvas = drawCartaBackCanvas();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export interface CartaMeshHandle {
  group: THREE.Group;
  mesh: THREE.Mesh;
}

export function buildCartaCardMesh(
  frontTex: THREE.Texture,
  backTex: THREE.Texture,
  width = 1.44,
  height = 2.16
): CartaMeshHandle {
  const group = new THREE.Group();
  const edgeMat = new THREE.MeshStandardMaterial({
    color: "#f5ebd6",
    roughness: 0.45,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: frontTex,
    roughness: 0.34,
    metalness: 0.04,
  });
  const backMat = new THREE.MeshStandardMaterial({
    map: backTex,
    roughness: 0.38,
    metalness: 0.06,
  });

  const geo = new THREE.BoxGeometry(width, 0.028, height);
  const mesh = new THREE.Mesh(geo, [
    edgeMat,
    edgeMat,
    frontMat,
    backMat,
    edgeMat,
    edgeMat,
  ]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  return { group, mesh };
}

/** Procedural warm café environment map for gleaming brass & silver Berrad reflections */
export function createCafeEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#2a1a10");

  const warmSphere = new THREE.Mesh(
    new THREE.SphereGeometry(4, 16, 12),
    new THREE.MeshBasicMaterial({ color: "#fde68a" })
  );
  warmSphere.position.set(0, 12, 0);
  envScene.add(warmSphere);

  const lanternL = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 12, 10),
    new THREE.MeshBasicMaterial({ color: "#f59e0b" })
  );
  lanternL.position.set(-10, 5, -8);
  envScene.add(lanternL);

  const lanternR = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 12, 10),
    new THREE.MeshBasicMaterial({ color: "#fbbf24" })
  );
  lanternR.position.set(10, 5, -8);
  envScene.add(lanternR);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/** Procedural emerald-velvet + inlaid Moroccan brass compass + Zellige octagonal tabletop texture */
function createTableClothTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const cx = size / 2;
  const cy = size / 2;

  // Rich emerald velvet radial gradient
  const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.5);
  grad.addColorStop(0, "#156d51");
  grad.addColorStop(0.55, "#0d4f3a");
  grad.addColorStop(0.86, "#083426");
  grad.addColorStop(1, "#041f16");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle Moroccan Zellige geometric lattice in outer band
  ctx.save();
  ctx.strokeStyle = "rgba(251, 191, 36, 0.14)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 210, cy + Math.sin(angle) * 210);
    ctx.lineTo(cx + Math.cos(angle) * 470, cy + Math.sin(angle) * 470);
    ctx.stroke();
  }
  ctx.restore();

  // Inlaid brass concentric Moroccan rings
  [468, 444, 215].forEach((radius, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = idx === 1 ? "rgba(253, 224, 71, 0.55)" : "rgba(217, 119, 6, 0.65)";
    ctx.lineWidth = idx === 0 ? 10 : idx === 1 ? 4 : 3;
    ctx.stroke();
  });

  // Subtle central 8-point brass compass star under discard zone
  drawEightPointStar(ctx, cx, cy, 175, 112);
  ctx.fillStyle = "rgba(251, 191, 36, 0.06)";
  ctx.fill();
  ctx.strokeStyle = "rgba(251, 191, 36, 0.28)";
  ctx.lineWidth = 3;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface MoroccanTableHandle {
  group: THREE.Group;
  suitRingMesh: THREE.Mesh;
  suitRingMat: THREE.MeshBasicMaterial;
  suitGlowLight: THREE.PointLight;
  outerPulseRing: THREE.Mesh;
  outerPulseMat: THREE.MeshBasicMaterial;
}

/**
 * Octagonal carved Moroccan cedar & emerald-velvet café table with brass compass border
 * and glowing Active Suit Hologram Ring around the center discard pile.
 */
export function buildMoroccanCafeTable(): MoroccanTableHandle {
  const group = new THREE.Group();

  // Café warm terracotta & cedar wood floor below
  const floorMat = new THREE.MeshStandardMaterial({
    color: "#22140d",
    roughness: 0.88,
    metalness: 0.05,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(28, 32), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.2;
  floor.receiveShadow = true;
  group.add(floor);

  // Carved Cedar Octagonal Tabletop Base
  const cedarMat = new THREE.MeshStandardMaterial({
    color: "#4a2511",
    roughness: 0.46,
    metalness: 0.1,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: "#eab308",
    roughness: 0.25,
    metalness: 0.85,
  });

  const outerRim = new THREE.Mesh(
    new THREE.CylinderGeometry(5.65, 5.45, 0.42, 8),
    cedarMat
  );
  outerRim.position.y = -0.22;
  outerRim.rotation.y = Math.PI / 8;
  outerRim.receiveShadow = true;
  outerRim.castShadow = true;
  group.add(outerRim);

  // Inlaid Hammered Brass Octagonal Trim Bezel
  const brassRim = new THREE.Mesh(
    new THREE.TorusGeometry(5.32, 0.08, 12, 8),
    brassMat
  );
  brassRim.rotation.x = Math.PI / 2;
  brassRim.rotation.z = Math.PI / 8;
  brassRim.position.y = 0.01;
  group.add(brassRim);

  // Emerald-velvet inlaid playing surface
  const feltTex = createTableClothTexture();
  const feltMat = new THREE.MeshStandardMaterial({
    map: feltTex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const feltTop = new THREE.Mesh(
    new THREE.CylinderGeometry(5.18, 5.18, 0.08, 8),
    feltMat
  );
  feltTop.position.y = -0.025;
  feltTop.rotation.y = Math.PI / 8;
  feltTop.receiveShadow = true;
  group.add(feltTop);

  // Carved Moroccan wooden pedestal & decorative base
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.35, 2.8, 8),
    cedarMat
  );
  pedestal.position.y = -1.8;
  group.add(pedestal);

  // Glowing Active Suit Hologram Ring around the Center Discard Pile (0, 0, -0.3)
  const suitRingMat = new THREE.MeshBasicMaterial({
    color: "#fbbf24",
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });
  const suitRingMesh = new THREE.Mesh(
    new THREE.RingGeometry(1.38, 1.62, 48),
    suitRingMat
  );
  suitRingMesh.rotation.x = -Math.PI / 2;
  suitRingMesh.position.set(0.35, 0.025, -0.3);
  group.add(suitRingMesh);

  const outerPulseMat = new THREE.MeshBasicMaterial({
    color: "#fbbf24",
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });
  const outerPulseRing = new THREE.Mesh(
    new THREE.RingGeometry(1.68, 1.88, 48),
    outerPulseMat
  );
  outerPulseRing.rotation.x = -Math.PI / 2;
  outerPulseRing.position.set(0.35, 0.024, -0.3);
  group.add(outerPulseRing);

  const suitGlowLight = new THREE.PointLight("#fbbf24", 1.8, 7, 1.6);
  suitGlowLight.position.set(0.35, 1.15, -0.3);
  group.add(suitGlowLight);

  return {
    group,
    suitRingMesh,
    suitRingMat,
    suitGlowLight,
    outerPulseRing,
    outerPulseMat,
  };
}

export interface MoroccanTeaSetHandle {
  group: THREE.Group;
  update: (elapsed: number) => void;
}

/**
 * Authentic Moroccan brass Siniya tea tray + sculpted silver Berrad teapot
 * + 2 steaming Moroccan Atay mint tea glasses!
 */
export function buildMoroccanTeaSet(): MoroccanTeaSetHandle {
  const group = new THREE.Group();

  const brassMat = new THREE.MeshStandardMaterial({
    color: "#f59e0b",
    roughness: 0.22,
    metalness: 0.88,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: "#e2e8f0",
    roughness: 0.16,
    metalness: 0.94,
  });

  // Hammered brass Siniya tray
  const trayBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 0.92, 0.07, 28),
    brassMat
  );
  trayBase.position.y = 0.04;
  trayBase.castShadow = true;
  trayBase.receiveShadow = true;
  group.add(trayBase);

  const trayRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.02, 0.045, 10, 28),
    brassMat
  );
  trayRim.rotation.x = Math.PI / 2;
  trayRim.position.y = 0.09;
  group.add(trayRim);

  // Sculpted silver Moroccan Berrad teapot
  const berrad = new THREE.Group();
  berrad.position.set(-0.24, 0.08, -0.1);

  const foot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 0.12, 20),
    silverMat
  );
  foot.position.y = 0.06;
  berrad.add(foot);

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 22, 18),
    silverMat
  );
  body.scale.set(1, 0.92, 1);
  body.position.y = 0.36;
  body.castShadow = true;
  berrad.add(body);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.22, 0.16, 18),
    silverMat
  );
  collar.position.y = 0.65;
  berrad.add(collar);

  // Pointed domed Moroccan Berrad lid + finial
  const lid = new THREE.Mesh(
    new THREE.ConeGeometry(0.21, 0.32, 18),
    silverMat
  );
  lid.position.y = 0.86;
  berrad.add(lid);

  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 12, 10),
    brassMat
  );
  finial.position.y = 1.04;
  berrad.add(finial);

  // Curved S-spout
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.26, 0.26, 0),
    new THREE.Vector3(0.5, 0.42, 0),
    new THREE.Vector3(0.58, 0.72, 0),
    new THREE.Vector3(0.68, 0.8, 0),
  ]);
  const spout = new THREE.Mesh(
    new THREE.TubeGeometry(spoutCurve, 14, 0.045, 10, false),
    silverMat
  );
  spout.castShadow = true;
  berrad.add(spout);

  // Curved handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 0.58, 0),
    new THREE.Vector3(-0.5, 0.52, 0),
    new THREE.Vector3(-0.46, 0.24, 0),
    new THREE.Vector3(-0.26, 0.2, 0),
  ]);
  const handle = new THREE.Mesh(
    new THREE.TubeGeometry(handleCurve, 12, 0.036, 8, false),
    silverMat
  );
  berrad.add(handle);
  group.add(berrad);

  // 2 Colorful Moroccan Atay mint tea glasses with animated rising steam wisps
  const steamWisps: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number }> = [];
  const glassColors = ["#ef4444", "#2563eb"];
  const glassPositions: Array<[number, number]> = [
    [0.42, 0.34],
    [0.54, -0.22],
  ];

  glassPositions.forEach(([gx, gz], idx) => {
    const gGroup = new THREE.Group();
    gGroup.position.set(gx, 0.08, gz);

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: glassColors[idx],
      roughness: 0.14,
      metalness: 0.08,
      transparent: true,
      opacity: 0.78,
    });
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.11, 0.34, 16),
      glassMat
    );
    cup.position.y = 0.17;
    cup.castShadow = true;
    gGroup.add(cup);

    // Gold decorative Moroccan ring around tea glass
    const goldBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.145, 0.06, 16, 1, true),
      brassMat
    );
    goldBand.position.y = 0.21;
    gGroup.add(goldBand);

    // Amber-mint tea liquid inside
    const teaFill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.095, 0.22, 14),
      new THREE.MeshStandardMaterial({
        color: "#d97706",
        emissive: "#92400e",
        emissiveIntensity: 0.25,
        roughness: 0.2,
      })
    );
    teaFill.position.y = 0.13;
    gGroup.add(teaFill);

    // Tiny green nana mint leaf on top
    const mint = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 8, 6),
      new THREE.MeshStandardMaterial({ color: "#22c55e", roughness: 0.6 })
    );
    mint.scale.set(1.3, 0.45, 0.8);
    mint.position.set(0.02, 0.25, 0);
    gGroup.add(mint);

    group.add(gGroup);

    // Rising translucent steam wisps
    for (let s = 0; s < 3; s++) {
      const wisp = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 8, 8),
        new THREE.MeshBasicMaterial({
          color: "#fffbeb",
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
        })
      );
      wisp.position.set(gx, 0.48 + s * 0.16, gz);
      group.add(wisp);
      steamWisps.push({
        mesh: wisp,
        baseX: gx,
        baseZ: gz,
        phase: idx * 2.1 + s * 1.4,
      });
    }
  });

  const update = (elapsed: number) => {
    for (const w of steamWisps) {
      const cycle = ((elapsed * 0.55 + w.phase) % 1 + 1) % 1;
      w.mesh.position.y = 0.44 + cycle * 0.72;
      w.mesh.position.x = w.baseX + Math.sin(elapsed * 2.4 + w.phase) * 0.06;
      w.mesh.position.z = w.baseZ + Math.cos(elapsed * 2.0 + w.phase) * 0.05;
      const scale = 0.65 + cycle * 1.1;
      w.mesh.scale.set(scale, scale * 1.25, scale);
      const mat = w.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.sin(cycle * Math.PI) * 0.28;
    }
  };

  return { group, update };
}

export interface FanousLanternHandle {
  group: THREE.Group;
  update: (elapsed: number) => void;
}

/** Pierced-brass hexagonal Moroccan Fanous lantern casting warm café glow */
export function buildMoroccanFanousLantern(phaseOffset = 0): FanousLanternHandle {
  const group = new THREE.Group();

  const brassMat = new THREE.MeshStandardMaterial({
    color: "#d97706",
    roughness: 0.28,
    metalness: 0.86,
  });

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.42, 0.16, 6),
    brassMat
  );
  base.position.y = 0.08;
  base.castShadow = true;
  group.add(base);

  const glassMat = new THREE.MeshStandardMaterial({
    color: "#fef08a",
    emissive: "#f59e0b",
    emissiveIntensity: 1.5,
    roughness: 0.18,
    transparent: true,
    opacity: 0.9,
  });
  const glassCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.25, 0.78, 6),
    glassMat
  );
  glassCore.position.y = 0.54;
  group.add(glassCore);

  // 6 vertical brass filigree struts around hexagonal glass
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const strut = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.84, 0.04),
      brassMat
    );
    strut.position.set(Math.cos(angle) * 0.29, 0.54, Math.sin(angle) * 0.29);
    group.add(strut);
  }

  // Pierced Moroccan onion dome roof + finial ring
  const dome = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.44, 6),
    brassMat
  );
  dome.position.y = 1.14;
  dome.castShadow = true;
  group.add(dome);

  const finialRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.09, 0.025, 8, 16),
    brassMat
  );
  finialRing.position.y = 1.44;
  group.add(finialRing);

  const lanternLight = new THREE.PointLight("#fbbf24", 1.85, 14, 1.5);
  lanternLight.position.y = 0.65;
  group.add(lanternLight);

  const update = (elapsed: number) => {
    const flicker =
      1 +
      Math.sin(elapsed * 5.2 + phaseOffset) * 0.08 +
      Math.cos(elapsed * 9.1 + phaseOffset * 1.7) * 0.04;
    glassMat.emissiveIntensity = 1.45 * flicker;
    lanternLight.intensity = 1.85 * flicker;
  };

  return { group, update };
}

export interface Hez2FxSystem {
  spawnShockwave: (pos: THREE.Vector3, colorHex: string, maxScale?: number) => void;
  spawnSparks: (pos: THREE.Vector3, colorHex: string, count?: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

interface ShockwaveItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  maxScale: number;
}

interface SparkItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  age: number;
  duration: number;
}

export function createHez2FxSystem(scene: THREE.Scene): Hez2FxSystem {
  const fxGroup = new THREE.Group();
  scene.add(fxGroup);

  const ringGeo = new THREE.RingGeometry(0.45, 0.65, 36);
  const sparkGeo = new THREE.OctahedronGeometry(0.085, 0);

  const shockwaves: ShockwaveItem[] = [];
  const sparks: SparkItem[] = [];

  const spawnShockwave = (
    pos: THREE.Vector3,
    colorHex: string,
    maxScale = 4.2
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, pos.y + 0.06, pos.z);
    fxGroup.add(mesh);
    shockwaves.push({
      mesh,
      mat,
      age: 0,
      duration: 0.56,
      maxScale,
    });
  };

  const spawnSparks = (
    pos: THREE.Vector3,
    colorHex: string,
    count = 16
  ) => {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.position.set(pos.x, pos.y + 0.16, pos.z);
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 2.0 + Math.random() * 2.8;
      const vel = new THREE.Vector3(
        Math.cos(angle) * speed,
        2.6 + Math.random() * 2.4,
        Math.sin(angle) * speed
      );
      fxGroup.add(mesh);
      sparks.push({
        mesh,
        mat,
        vel,
        age: 0,
        duration: 0.55 + Math.random() * 0.25,
      });
    }
  };

  const update = (dt: number) => {
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const s = shockwaves[i];
      s.age += dt;
      const t = Math.min(1, s.age / s.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const scale = 0.6 + ease * s.maxScale;
      s.mesh.scale.set(scale, scale, 1);
      s.mat.opacity = (1 - t) * 0.88;
      if (t >= 1) {
        fxGroup.remove(s.mesh);
        s.mat.dispose();
        shockwaves.splice(i, 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.age += dt;
      const t = Math.min(1, sp.age / sp.duration);
      sp.vel.y -= 8.8 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.x += dt * 7;
      sp.mesh.rotation.y += dt * 5;
      const sc = 1 - t * 0.7;
      sp.mesh.scale.setScalar(sc);
      sp.mat.opacity = 1 - t;
      if (t >= 1) {
        fxGroup.remove(sp.mesh);
        sp.mat.dispose();
        sparks.splice(i, 1);
      }
    }
  };

  const dispose = () => {
    for (const s of shockwaves) s.mat.dispose();
    for (const sp of sparks) sp.mat.dispose();
    ringGeo.dispose();
    sparkGeo.dispose();
    scene.remove(fxGroup);
  };

  return { spawnShockwave, spawnSparks, update, dispose };
}

export type OpponentMood =
  | "IDLE"
  | "THINKING"
  | "SHOCKED"
  | "SMUG"
  | "STAREDOWN";

export interface MoroccanOpponentHandle {
  group: THREE.Group;
  cardAnchor: THREE.Group;
  update: (
    elapsed: number,
    dt: number,
    opts: {
      mood: OpponentMood;
      isMyTurn: boolean;
      lookTargetWorld: THREE.Vector3;
      isStaredown: boolean;
    }
  ) => void;
}

/**
 * Expressive 3D Moroccan Café Opponent seated directly across the table:
 * - Distinct Moroccan persona (Fez Tarbouche + Mustache, Saffron Headscarf + Gold Pin, Hooded Djellaba + Beard)
 * - Animated blinking eyelids, expressive eyebrows, live eye-tracking pupils that lock onto the table OR YOUR camera eyes!
 * - Breathing torso, turn lean-in, and dramatic shock recoil when hit by +2/+4/+6 Hez!
 */
export function buildMoroccanCafeOpponent(
  personaIndex: number,
  accentHex: string
): MoroccanOpponentHandle {
  const group = new THREE.Group();
  const variant = ((personaIndex % 3) + 3) % 3;

  const skinColors = ["#d99b6c", "#e0aa7e", "#c98b5b"];
  const robeColors = ["#064e3b", "#312e81", "#78350f"];
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColors[variant],
    roughness: 0.56,
    metalness: 0.04,
  });
  const robeMat = new THREE.MeshStandardMaterial({
    color: robeColors[variant],
    roughness: 0.72,
    metalness: 0.06,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.35,
    metalness: 0.45,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: "#1c1917",
    roughness: 0.8,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: "#fbbf24",
    roughness: 0.25,
    metalness: 0.85,
  });

  // Upper body pivot (breathes, leans forward on turn, recoils back on shock!)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, -0.35, 0);
  group.add(torsoPivot);

  // Broad café shoulders / Djellaba torso
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.86, 1.38, 16),
    robeMat
  );
  torso.position.y = 0.65;
  torso.scale.set(1.12, 1, 0.74);
  torso.castShadow = true;
  torsoPivot.add(torso);

  // Embroidered Moroccan collar trim (Sfifa gold braid)
  const collarTrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.055, 10, 20),
    brassMat
  );
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.position.set(0, 1.32, 0.04);
  torsoPivot.add(collarTrim);

  // Accent lapel stripe
  const lapel = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.72, 0.08),
    accentMat
  );
  lapel.position.set(0, 0.92, 0.52);
  torsoPivot.add(lapel);

  // Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.22, 0.28, 14),
    skinMat
  );
  neck.position.set(0, 1.44, 0);
  torsoPivot.add(neck);

  // Articulated Head Group (tracks cards & locks straight into player's eyes!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.88, 0.02);
  torsoPivot.add(headGroup);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 22, 18),
    skinMat
  );
  head.scale.set(0.95, 1.06, 0.96);
  head.castShadow = true;
  headGroup.add(head);

  // Sculpted nose
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.065, 0.17, 10),
    skinMat
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.02, 0.41);
  headGroup.add(nose);

  // Expressive Eyes (sclera + mobile iris + specular catchlight + animated eyelid!)
  const scleraMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    emissive: "#fffbeb",
    emissiveIntensity: 0.18,
    roughness: 0.15,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: "#111827",
    roughness: 0.1,
    metalness: 0.2,
  });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });

  const createEye = (side: -1 | 1) => {
    const socket = new THREE.Group();
    socket.position.set(side * 0.155, 0.06, 0.34);

    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.092, 14, 12),
      scleraMat
    );
    sclera.scale.set(1.05, 0.92, 0.58);
    socket.add(sclera);

    const pupilGroup = new THREE.Group();
    const iris = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 12, 10),
      irisMat
    );
    iris.scale.set(1, 1, 0.5);
    iris.position.z = 0.044;
    pupilGroup.add(iris);

    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.017, 8, 8),
      catchlightMat
    );
    glint.position.set(0.018, 0.018, 0.068);
    pupilGroup.add(glint);
    socket.add(pupilGroup);

    // Upper Eyelid for blinking & sly squinting
    const eyelid = new THREE.Mesh(
      new THREE.SphereGeometry(0.098, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
      skinMat
    );
    eyelid.scale.set(1.06, 0.96, 0.64);
    eyelid.rotation.x = -0.58;
    socket.add(eyelid);

    headGroup.add(socket);

    // Expressive Eyebrow
    const brow = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.036, 0.045),
      hairMat
    );
    brow.position.set(side * 0.155, 0.185, 0.385);
    headGroup.add(brow);

    return { socket, pupilGroup, eyelid, brow };
  };

  const leftEye = createEye(-1);
  const rightEye = createEye(1);

  // Subtle expressive mouth (neutral / smirk / shocked O)
  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.028, 0.03),
    new THREE.MeshStandardMaterial({ color: "#7c2d12", roughness: 0.7 })
  );
  mouth.position.set(0, -0.17, 0.37);
  headGroup.add(mouth);

  // Distinct Authentic Moroccan Headwear & Facial Styling per Persona
  let tasselMesh: THREE.Mesh | null = null;
  if (variant === 0) {
    // Classic Moroccan Red Fez (Tarbouche) + Black Swinging Tassel + Groomed Mustache
    const fezMat = new THREE.MeshStandardMaterial({
      color: "#b91c1c",
      roughness: 0.62,
    });
    const fez = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.36, 0.36, 18),
      fezMat
    );
    fez.position.set(0, 0.44, -0.02);
    fez.castShadow = true;
    headGroup.add(fez);

    tasselMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.05, 0.32, 8),
      hairMat
    );
    tasselMesh.position.set(0.29, 0.42, 0.02);
    tasselMesh.rotation.z = -0.35;
    headGroup.add(tasselMesh);

    const stacheL = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.038, 0.04),
      hairMat
    );
    stacheL.position.set(-0.06, -0.105, 0.39);
    stacheL.rotation.z = 0.18;
    headGroup.add(stacheL);
    const stacheR = stacheL.clone();
    stacheR.position.x = 0.06;
    stacheR.rotation.z = -0.18;
    headGroup.add(stacheR);
  } else if (variant === 1) {
    // Elegant Moroccan Saffron-Gold & Indigo Headscarf Wrap + Gold Hairpin
    const scarfMat = new THREE.MeshStandardMaterial({
      color: "#d97706",
      roughness: 0.55,
    });
    const scarfDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.455, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.68),
      scarfMat
    );
    scarfDome.position.set(0, 0.04, -0.04);
    scarfDome.rotation.x = -0.22;
    headGroup.add(scarfDome);

    const scarfDrape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.48, 0.52, 16, 1, true, Math.PI * 0.55, Math.PI * 1.9),
      scarfMat
    );
    scarfDrape.position.set(0, -0.14, -0.06);
    headGroup.add(scarfDrape);

    const goldPin = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 0),
      brassMat
    );
    goldPin.position.set(0.28, 0.3, 0.24);
    headGroup.add(goldPin);
  } else {
    // Cream Moroccan Hooded Djellaba + Sleek Café Beard
    const hoodMat = new THREE.MeshStandardMaterial({
      color: "#f5ebd6",
      roughness: 0.72,
    });
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.47, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
      hoodMat
    );
    hood.position.set(0, 0.06, -0.05);
    hood.rotation.x = -0.25;
    headGroup.add(hood);

    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
      hairMat
    );
    beard.position.set(0, -0.11, 0.14);
    beard.scale.set(0.92, 0.85, 0.86);
    headGroup.add(beard);
  }

  // Articulated 3D Hands holding the opponent's curved card fan right in front of chest!
  const cardAnchor = new THREE.Group();
  cardAnchor.position.set(0, 0.94, 0.88);
  torsoPivot.add(cardAnchor);

  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), skinMat);
  handL.scale.set(1.0, 0.72, 1.15);
  handL.position.set(-0.46, -0.22, -0.04);
  cardAnchor.add(handL);

  const handR = handL.clone();
  handR.position.x = 0.46;
  cardAnchor.add(handR);

  // Animation state
  let blinkTimer = 1.6 + personaIndex * 1.1;
  let blinkPhase = 0;
  let currentHeadYaw = 0;
  let currentHeadPitch = 0;
  let currentLeanZ = 0;
  const tempLocalTarget = new THREE.Vector3();

  const update: MoroccanOpponentHandle["update"] = (
    elapsed,
    dt,
    { mood, isMyTurn, lookTargetWorld, isStaredown }
  ) => {
    // Breathing & turn lean / shock recoil
    const breath = Math.sin(elapsed * 2.1 + personaIndex * 1.7) * 0.025;
    torsoPivot.position.y = -0.35 + breath;

    const targetLean =
      mood === "SHOCKED"
        ? -0.24
        : isStaredown || mood === "STAREDOWN"
          ? 0.14
          : isMyTurn
            ? 0.11
            : 0.0;
    currentLeanZ += (targetLean - currentLeanZ) * Math.min(1, dt * 7);
    torsoPivot.rotation.x = currentLeanZ;

    // Head & Pupil Tracking toward table card OR straight into player's eyes!
    tempLocalTarget.copy(lookTargetWorld);
    group.worldToLocal(tempLocalTarget);

    let targetYaw = Math.atan2(tempLocalTarget.x, Math.max(0.5, tempLocalTarget.z));
    targetYaw = Math.max(-0.55, Math.min(0.55, targetYaw));

    let targetPitch =
      mood === "THINKING"
        ? 0.24
        : mood === "SHOCKED"
          ? -0.18
          : isStaredown || mood === "STAREDOWN"
            ? -0.04
            : 0.16;

    if (mood === "THINKING") {
      targetYaw += Math.sin(elapsed * 2.8 + personaIndex) * 0.16;
    } else if (mood === "SMUG") {
      targetPitch += Math.sin(elapsed * 5.2) * 0.05;
    }

    currentHeadYaw += (targetYaw - currentHeadYaw) * Math.min(1, dt * 6);
    currentHeadPitch += (targetPitch - currentHeadPitch) * Math.min(1, dt * 6);
    headGroup.rotation.y = currentHeadYaw;
    headGroup.rotation.x = currentHeadPitch;

    // Subtle iris darting inside sclera socket!
    const eyeShiftX = Math.max(-0.028, Math.min(0.028, (targetYaw - currentHeadYaw) * 0.12 + (mood === "THINKING" ? Math.sin(elapsed * 4.5) * 0.018 : 0)));
    const eyeShiftY = mood === "SHOCKED" ? 0.012 : isStaredown ? 0.008 : -0.01;
    leftEye.pupilGroup.position.set(eyeShiftX, eyeShiftY, 0);
    rightEye.pupilGroup.position.set(eyeShiftX, eyeShiftY, 0);

    // Natural Blinking + Moody Eyelid Squint
    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      blinkPhase = 1;
      blinkTimer = 2.6 + ((personaIndex * 1.3 + elapsed) % 2.4);
    }
    if (blinkPhase > 0) {
      blinkPhase = Math.max(0, blinkPhase - dt * 7.5);
    }
    const blinkAmount = Math.sin(blinkPhase * Math.PI);
    const baseLidAngle =
      mood === "SHOCKED"
        ? -0.95
        : mood === "STAREDOWN" || mood === "SMUG" || isStaredown
          ? -0.32
          : -0.58;
    const lidAngle = baseLidAngle + blinkAmount * 0.85;
    leftEye.eyelid.rotation.x = lidAngle;
    rightEye.eyelid.rotation.x = lidAngle;

    // Expressive Eyebrows & Mouth!
    if (mood === "SHOCKED") {
      leftEye.brow.position.y = 0.245;
      rightEye.brow.position.y = 0.245;
      leftEye.brow.rotation.z = 0.24;
      rightEye.brow.rotation.z = -0.24;
      mouth.scale.set(0.65, 2.6, 1);
    } else if (mood === "SMUG") {
      leftEye.brow.position.y = 0.175;
      rightEye.brow.position.y = 0.23;
      leftEye.brow.rotation.z = -0.14;
      rightEye.brow.rotation.z = 0.18;
      mouth.scale.set(1.25, 1.0, 1);
    } else if (mood === "STAREDOWN" || isStaredown) {
      const twitch = Math.sin(elapsed * 6.5 + personaIndex) > 0.82 ? 0.025 : 0;
      leftEye.brow.position.y = 0.17;
      rightEye.brow.position.y = 0.195 + twitch;
      leftEye.brow.rotation.z = -0.22;
      rightEye.brow.rotation.z = 0.22;
      mouth.scale.set(1.05, 0.9, 1);
    } else if (mood === "THINKING") {
      leftEye.brow.position.y = 0.175;
      rightEye.brow.position.y = 0.175;
      leftEye.brow.rotation.z = -0.15;
      rightEye.brow.rotation.z = 0.15;
      mouth.scale.set(0.85, 0.9, 1);
    } else {
      leftEye.brow.position.y = 0.19;
      rightEye.brow.position.y = 0.19;
      leftEye.brow.rotation.z = 0;
      rightEye.brow.rotation.z = 0;
      mouth.scale.set(1, 1, 1);
    }

    if (tasselMesh) {
      tasselMesh.rotation.z = -0.35 + Math.sin(elapsed * 3.1) * 0.08 + currentHeadYaw * 0.25;
    }
  };

  return { group, cardAnchor, update };
}

export function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else if (obj.material) {
        obj.material.dispose();
      }
    }
  });
}
