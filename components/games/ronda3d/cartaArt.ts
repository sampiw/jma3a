"use client";

import * as THREE from "three";
import {
  CartaRank,
  CartaSuit,
  RANK_LABEL_AR,
  SUIT_META,
} from "@/games/ronda3d/types";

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

/** Draw an authentic Moroccan Carta suit emblem at (cx, cy) with scale `size`. */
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
    // Authentic Moroccan Gold Coin (الفلوس / الذهب)
    const grad = ctx.createRadialGradient(-size * 0.2, -size * 0.2, size * 0.1, 0, 0, size);
    grad.addColorStop(0, "#fef08a");
    grad.addColorStop(0.55, "#f59e0b");
    grad.addColorStop(1, "#b45309");
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, size * 0.12);
    ctx.strokeStyle = "#78350f";
    ctx.stroke();

    // Inner coin rim
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.78, 0, Math.PI * 2);
    ctx.strokeStyle = "#fef9c3";
    ctx.lineWidth = Math.max(1, size * 0.06);
    ctx.stroke();

    // Engraved Moroccan 8-point star inside coin
    drawEightPointStar(ctx, 0, 0, size * 0.56, size * 0.28);
    ctx.fillStyle = "#92400e";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = "#fef08a";
    ctx.fill();
  } else if (suit === "syouf") {
    // Authentic Moroccan Crossed / Curved Scimitar (السيوف)
    const drawBlade = (mirror: number) => {
      ctx.save();
      ctx.scale(mirror, 1);
      ctx.rotate(-0.42);
      // Curved steel blade
      const bladeGrad = ctx.createLinearGradient(-size * 0.16, -size, size * 0.2, size * 0.4);
      bladeGrad.addColorStop(0, "#e0f2fe");
      bladeGrad.addColorStop(0.45, "#3b82f6");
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

      // Golden crossguard
      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#78350f";
      roundRectPath(ctx, -size * 0.34, size * 0.38, size * 0.68, size * 0.16, size * 0.06);
      ctx.fill();
      ctx.stroke();

      // Grip & pommel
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
    // Authentic Moroccan Ornate Ceremonial Cup / Chalice (الكيسان)
    const cupGrad = ctx.createLinearGradient(-size * 0.7, -size * 0.8, size * 0.7, size * 0.9);
    cupGrad.addColorStop(0, "#fecaca");
    cupGrad.addColorStop(0.35, "#dc2626");
    cupGrad.addColorStop(0.8, "#991b1b");
    cupGrad.addColorStop(1, "#7f1d1d");

    // Bowl of chalice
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

    // Gold decorative band on chalice rim
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(-size * 0.66, -size * 0.84, size * 1.32, size * 0.16);
    ctx.strokeRect(-size * 0.66, -size * 0.84, size * 1.32, size * 0.16);

    // Stem & jeweled node
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(-size * 0.13, size * 0.2, size * 0.26, size * 0.5);
    ctx.beginPath();
    ctx.arc(0, size * 0.42, size * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = "#dc2626";
    ctx.fill();
    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = Math.max(1, size * 0.06);
    ctx.stroke();

    // Wide flared pedestal base
    ctx.beginPath();
    ctx.moveTo(-size * 0.56, size * 0.88);
    ctx.quadraticCurveTo(0, size * 0.58, size * 0.56, size * 0.88);
    ctx.closePath();
    ctx.fillStyle = "#f59e0b";
    ctx.fill();
    ctx.strokeStyle = "#78350f";
    ctx.stroke();
  } else {
    // Authentic Moroccan Carved Club / Gourz (الزرواطة / الباسطو)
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

    // Gold decorative bands & carved leaf buds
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

  if (rank === 1) {
    // Royal As (Ace) — huge central emblem surrounded by Moroccan golden sunburst
    ctx.save();
    drawEightPointStar(ctx, cx, cy, 74, 52);
    ctx.fillStyle = "rgba(245, 158, 11, 0.14)";
    ctx.fill();
    ctx.strokeStyle = "rgba(180, 83, 9, 0.38)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    drawSuitEmblem(ctx, suit, cx, cy, 52);
    return;
  }

  if (rank >= 10) {
    // Royal Face Card (10 = Sota, 11 = Cabal, 12 = Rey)
    const meta = SUIT_META[suit];
    ctx.save();

    // Moroccan horseshoe arch frame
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

    // Inner filigree accent
    roundRectPath(ctx, 56, 80, CARD_W - 112, CARD_H - 160, 18);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "#b45309";
    ctx.stroke();

    // Crown / Knight / Sota royal top icon
    ctx.fillStyle = meta.primaryColor;
    if (rank === 12) {
      // Rey (King) — Royal Crown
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
      // Cabal (Knight) — Stylized Arabian Horse Crest
      ctx.beginPath();
      ctx.arc(cx, 116, 22, 0, Math.PI * 2);
      ctx.fillStyle = meta.primaryColor;
      ctx.fill();
      ctx.fillStyle = "#fef9c3";
      ctx.font = "bold 28px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("♞", cx, 118);
    } else {
      // Sota (Jack) — Moroccan Royal Star Crest
      drawEightPointStar(ctx, cx, 116, 23, 12);
      ctx.fillStyle = meta.primaryColor;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#f59e0b";
      ctx.stroke();
    }

    // Center suit emblem
    drawSuitEmblem(ctx, suit, cx, cy + 4, 42);

    // Arabic royal title ribbon at bottom of arch
    roundRectPath(ctx, 74, 256, CARD_W - 148, 34, 10);
    ctx.fillStyle = meta.primaryColor;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 20px system-ui, 'Segoe UI', Tahoma, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(RANK_LABEL_AR[rank], cx, 274);

    ctx.restore();
    return;
  }

  // Number cards 2..7 — crisp symmetrical pip positions
  const left = 84;
  const right = CARD_W - 84;
  const top = 112;
  const mid = cy;
  const bot = CARD_H - 112;

  const coords: Record<2 | 3 | 4 | 5 | 6 | 7, Array<[number, number]>> = {
    2: [
      [cx, top + 14],
      [cx, bot - 14],
    ],
    3: [
      [cx, top],
      [cx, mid],
      [cx, bot],
    ],
    4: [
      [left, top + 12],
      [right, top + 12],
      [left, bot - 12],
      [right, bot - 12],
    ],
    5: [
      [left, top + 6],
      [right, top + 6],
      [cx, mid],
      [left, bot - 6],
      [right, bot - 6],
    ],
    6: [
      [left, top],
      [right, top],
      [left, mid],
      [right, mid],
      [left, bot],
      [right, bot],
    ],
    7: [
      [left, top],
      [right, top],
      [cx, top + 40],
      [left, mid + 6],
      [right, mid + 6],
      [left, bot],
      [right, bot],
    ],
  };

  const pipSize = rank <= 3 ? 28 : rank <= 5 ? 24 : 21;
  for (const [px, py] of coords[rank as 2 | 3 | 4 | 5 | 6 | 7]) {
    drawSuitEmblem(ctx, suit, px, py, pipSize);
  }
}

/** Paint a single 256×384 Moroccan Carta card onto an HTMLCanvasElement. */
export function renderCartaCardCanvas(
  suit: CartaSuit,
  rank: CartaRank
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d")!;

  const meta = SUIT_META[suit];

  // Warm ivory parchment card background
  const bg = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  bg.addColorStop(0, "#fffdf7");
  bg.addColorStop(0.55, "#fef7e6");
  bg.addColorStop(1, "#f7e8c8");
  roundRectPath(ctx, 2, 2, CARD_W - 4, CARD_H - 4, 22);
  ctx.fillStyle = bg;
  ctx.fill();

  // Outer gilded card rim
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#d4a351";
  ctx.stroke();

  // Inner suit-colored Moroccan border (Spanish/Moroccan Carta style with top/bottom breaks)
  roundRectPath(ctx, 14, 14, CARD_W - 28, CARD_H - 28, 14);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = meta.primaryColor;
  ctx.stroke();

  // Corner Rank + mini suit badge (Top-Left AND rotated Bottom-Right)
  const drawCornerIndex = () => {
    ctx.fillStyle = meta.primaryColor;
    ctx.font = "900 44px system-ui, -apple-system, 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(String(rank), 40, 20);
    drawSuitEmblem(ctx, suit, 40, 82, 14);
  };

  drawCornerIndex();
  ctx.save();
  ctx.translate(CARD_W, CARD_H);
  ctx.rotate(Math.PI);
  drawCornerIndex();
  ctx.restore();

  // Center Moroccan pip or royal face artwork
  drawPipLayout(ctx, suit, rank);

  return canvas;
}

/** Paint the royal Moroccan red-and-gold zellige Carta card back (256×384). */
export function renderCartaBackCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d")!;

  // Ivory outer edge
  roundRectPath(ctx, 2, 2, CARD_W - 4, CARD_H - 4, 22);
  ctx.fillStyle = "#fffbeb";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#b45309";
  ctx.stroke();

  // Deep royal Moroccan crimson interior
  const grad = ctx.createLinearGradient(14, 14, CARD_W - 14, CARD_H - 14);
  grad.addColorStop(0, "#991b1b");
  grad.addColorStop(0.5, "#7f1d1d");
  grad.addColorStop(1, "#450a0a");
  roundRectPath(ctx, 14, 14, CARD_W - 28, CARD_H - 28, 14);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#f59e0b";
  ctx.stroke();

  // Geometric zellige diamond lattice
  ctx.save();
  roundRectPath(ctx, 22, 22, CARD_W - 44, CARD_H - 44, 10);
  ctx.clip();
  ctx.strokeStyle = "rgba(251, 191, 36, 0.22)";
  ctx.lineWidth = 1.5;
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

  // Central Royal Emerald-and-Gold 8-Point Star Medallion
  const cx = CARD_W / 2;
  const cy = CARD_H / 2;

  drawEightPointStar(ctx, cx, cy, 74, 48);
  ctx.fillStyle = "#065f46";
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = "#fbbf24";
  ctx.stroke();

  drawEightPointStar(ctx, cx, cy, 46, 26);
  ctx.fillStyle = "#fbbf24";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.fillStyle = "#991b1b";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#fef3c7";
  ctx.stroke();

  // Top & Bottom small golden stars
  drawEightPointStar(ctx, cx, 64, 18, 9);
  ctx.fillStyle = "#fbbf24";
  ctx.fill();
  drawEightPointStar(ctx, cx, CARD_H - 64, 18, 9);
  ctx.fillStyle = "#fbbf24";
  ctx.fill();

  return canvas;
}

/** Cached data URL for the 2D mobile hand fan so HUD and 3D table match 100%. */
export function getCartaCardDataUrl(suit: CartaSuit, rank: CartaRank): string {
  const key = `${suit}_${rank}`;
  const cached = cardDataUrlCache.get(key);
  if (cached) return cached;
  if (typeof document === "undefined") return "";
  const canvas = renderCartaCardCanvas(suit, rank);
  const url = canvas.toDataURL("image/png");
  cardDataUrlCache.set(key, url);
  return url;
}

export function getCartaBackDataUrl(): string {
  if (cardBackDataUrlCache) return cardBackDataUrlCache;
  if (typeof document === "undefined") return "";
  cardBackDataUrlCache = renderCartaBackCanvas().toDataURL("image/png");
  return cardBackDataUrlCache;
}

export function createCartaTexture(
  suit: CartaSuit,
  rank: CartaRank,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = renderCartaCardCanvas(suit, rank);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createCartaBackTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = renderCartaBackCanvas();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Warm Moroccan Café PMREM environment map for gleaming brass & silver tea service. */
export function createCafeEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#1f1512");

  // Warm overhead brass pendant lantern glow
  const lanternGeo = new THREE.SphereGeometry(2.8, 16, 12);
  const lanternMat = new THREE.MeshBasicMaterial({ color: "#ffe3a8" });
  const lantern = new THREE.Mesh(lanternGeo, lanternMat);
  lantern.position.set(0, 12, 0);
  envScene.add(lantern);

  // Side amber & emerald Moroccan stained-glass accent panels
  const accent1 = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 8),
    new THREE.MeshBasicMaterial({ color: "#f59e0b", side: THREE.DoubleSide })
  );
  accent1.position.set(14, 5, -6);
  accent1.lookAt(0, 0, 0);
  envScene.add(accent1);

  const accent2 = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 8),
    new THREE.MeshBasicMaterial({ color: "#059669", side: THREE.DoubleSide })
  );
  accent2.position.set(-14, 5, 6);
  accent2.lookAt(0, 0, 0);
  envScene.add(accent2);

  const renderTarget = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  lanternGeo.dispose();
  lanternMat.dispose();
  accent1.geometry.dispose();
  (accent1.material as THREE.Material).dispose();
  accent2.geometry.dispose();
  (accent2.material as THREE.Material).dispose();
  return renderTarget.texture;
}

function createMarbleAndFeltTopTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;

  // Outer creamy Moroccan marble base
  const marbleGrad = ctx.createRadialGradient(cx, cy, 120, cx, cy, size * 0.52);
  marbleGrad.addColorStop(0, "#faf4ea");
  marbleGrad.addColorStop(0.72, "#ece2d2");
  marbleGrad.addColorStop(1, "#cbb99e");
  ctx.fillStyle = marbleGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle marble veining
  ctx.strokeStyle = "rgba(120, 102, 84, 0.14)";
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    const startX = (i * 97) % size;
    const startY = (i * 151) % size;
    ctx.moveTo(startX, startY);
    ctx.bezierCurveTo(
      startX + 120,
      startY + 60,
      startX - 80,
      startY + 190,
      startX + 210,
      startY + 260
    );
    ctx.lineWidth = 1.5 + (i % 3);
    ctx.stroke();
  }

  // Authentic Fez Zellige Geometric Mosaic Ring (24 alternating cobalt, emerald, saffron & ivory diamonds + stars!)
  const zelligeCount = 24;
  const zelligeRadius = size * 0.442;
  const zelligeColors = ["#1d4ed8", "#059669", "#d97706", "#991b1b"];
  for (let i = 0; i < zelligeCount; i++) {
    const angle = (i / zelligeCount) * Math.PI * 2;
    const tx = cx + Math.cos(angle) * zelligeRadius;
    const ty = cy + Math.sin(angle) * zelligeRadius;

    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(angle);
    // Diamond tile
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(22, 0);
    ctx.lineTo(0, 24);
    ctx.lineTo(-22, 0);
    ctx.closePath();
    ctx.fillStyle = zelligeColors[i % zelligeColors.length];
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#fef3c7";
    ctx.stroke();

    // Inner gold star dot
    drawEightPointStar(ctx, 0, 0, 10, 5);
    ctx.fillStyle = "#fde047";
    ctx.fill();
    ctx.restore();
  }

  // Outer brass inlay ring framing the Zellige band
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.468, 0, Math.PI * 2);
  ctx.lineWidth = 10;
  ctx.strokeStyle = "#d97706";
  ctx.stroke();

  // Deep Moroccan Emerald Velvet Play Area (high contrast for ivory Carta cards!)
  const feltGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.415);
  feltGrad.addColorStop(0, "#12694f");
  feltGrad.addColorStop(0.65, "#0b4836");
  feltGrad.addColorStop(1, "#062b20");
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.412, 0, Math.PI * 2);
  ctx.fillStyle = feltGrad;
  ctx.fill();

  // Brass inner bezel ring
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.412, 0, Math.PI * 2);
  ctx.lineWidth = 9;
  ctx.strokeStyle = "#fbbf24";
  ctx.stroke();

  // Subtle Moroccan zellige 8-point Khatam watermark at center of velvet mat
  ctx.save();
  drawEightPointStar(ctx, cx, cy, 165, 118);
  ctx.strokeStyle = "rgba(251, 191, 36, 0.2)";
  ctx.lineWidth = 4;
  ctx.stroke();
  drawEightPointStar(ctx, cx, cy, 98, 66);
  ctx.strokeStyle = "rgba(251, 191, 36, 0.16)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Build the octagonal Moroccan café brass-inlaid Zellige marble & emerald velvet table. */
export function buildMoroccanCafeTable(): THREE.Group {
  const group = new THREE.Group();

  const topTex = createMarbleAndFeltTopTexture();

  // Main octagonal tabletop slab (radius 6.45 for crisp portrait + desktop composition)
  const topGeo = new THREE.CylinderGeometry(6.45, 6.62, 0.5, 8);
  const sideMat = new THREE.MeshStandardMaterial({
    color: "#432211",
    roughness: 0.44,
    metalness: 0.16,
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: topTex,
    roughness: 0.52,
    metalness: 0.08,
  });
  const tabletop = new THREE.Mesh(topGeo, [sideMat, topMat, sideMat]);
  tabletop.position.y = -0.25;
  tabletop.receiveShadow = true;
  group.add(tabletop);

  // Carved dark cedarwood outer octagonal rail
  const rimGeo = new THREE.TorusGeometry(6.35, 0.27, 12, 8);
  const rimMat = new THREE.MeshStandardMaterial({
    color: "#522813",
    roughness: 0.34,
    metalness: 0.14,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.rotation.z = Math.PI / 8;
  rim.position.y = 0.04;
  group.add(rim);

  // 8 Gleaming Moroccan brass corner studs around the octagonal cedarwood rim
  const brassMat = new THREE.MeshStandardMaterial({
    color: "#fbbf24",
    roughness: 0.22,
    metalness: 0.9,
  });
  const studGeo = new THREE.SphereGeometry(0.14, 10, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const stud = new THREE.Mesh(studGeo, brassMat);
    stud.scale.set(1, 0.55, 1);
    stud.position.set(Math.cos(a) * 6.32, 0.28, Math.sin(a) * 6.32);
    group.add(stud);
  }

  // Gleaming brass inner trim ring
  const brassRingGeo = new THREE.TorusGeometry(5.96, 0.06, 10, 48);
  const brassRing = new THREE.Mesh(brassRingGeo, brassMat);
  brassRing.rotation.x = Math.PI / 2;
  brassRing.position.y = 0.03;
  group.add(brassRing);

  // Pedestal base underneath
  const pedGeo = new THREE.CylinderGeometry(1.3, 2.5, 4.2, 8);
  const pedMat = new THREE.MeshStandardMaterial({
    color: "#2b160c",
    roughness: 0.5,
    metalness: 0.2,
  });
  const pedestal = new THREE.Mesh(pedGeo, pedMat);
  pedestal.position.y = -2.55;
  group.add(pedestal);

  return group;
}

export interface MoroccanTeaSetHandle {
  group: THREE.Group;
  steamWisps: Array<{
    mesh: THREE.Mesh;
    basePos: THREE.Vector3;
    phase: number;
    speed: number;
  }>;
}

/** Build a complete Moroccan Tea Service: hammered brass Siniya tray, curved silver Berrad teapot, 2 colorful Kissan d'Atay mint tea glasses, and conical sugar caddy. */
export function buildMoroccanTeaSet(): MoroccanTeaSetHandle {
  const group = new THREE.Group();

  const silverMat = new THREE.MeshStandardMaterial({
    color: "#e2e8f0",
    roughness: 0.15,
    metalness: 0.94,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: "#f59e0b",
    roughness: 0.24,
    metalness: 0.88,
  });

  // Engraved Moroccan round hammered brass tray (Siniya)
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.12, 0.06, 28), brassMat);
  tray.position.y = 0.03;
  tray.receiveShadow = true;
  group.add(tray);

  const trayRim = new THREE.Mesh(new THREE.TorusGeometry(1.19, 0.045, 8, 28), brassMat);
  trayRim.rotation.x = Math.PI / 2;
  trayRim.position.y = 0.075;
  group.add(trayRim);

  // Moroccan Silver Teapot (Berrad)
  const potGroup = new THREE.Group();
  potGroup.position.set(-0.3, 0.06, -0.1);

  const potFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.15, 16), silverMat);
  potFoot.position.y = 0.075;
  potGroup.add(potFoot);

  const potBody = new THREE.Mesh(new THREE.SphereGeometry(0.43, 18, 14), silverMat);
  potBody.scale.set(1, 0.92, 1);
  potBody.position.y = 0.45;
  potBody.castShadow = true;
  potGroup.add(potBody);

  // Decorative brass belt around teapot belly
  const potBelt = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.022, 8, 20), brassMat);
  potBelt.rotation.x = Math.PI / 2;
  potBelt.position.y = 0.46;
  potGroup.add(potBelt);

  const potNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.22, 16), silverMat);
  potNeck.position.y = 0.82;
  potGroup.add(potNeck);

  // Pointed Moroccan dome lid
  const potLid = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.36, 16), silverMat);
  potLid.position.y = 1.09;
  potGroup.add(potLid);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), brassMat);
  finial.position.y = 1.29;
  potGroup.add(finial);

  // Curved gooseneck spout (2 segments)
  const spoutBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.095, 0.44, 10), silverMat);
  spoutBase.position.set(0.37, 0.56, 0);
  spoutBase.rotation.z = -0.68;
  potGroup.add(spoutBase);

  const spoutTip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.055, 0.34, 10), silverMat);
  spoutTip.position.set(0.57, 0.84, 0);
  spoutTip.rotation.z = -0.32;
  potGroup.add(spoutTip);

  // Ornate curved handle
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.036, 8, 16, Math.PI * 1.12), silverMat);
  handle.position.set(-0.37, 0.56, 0);
  handle.rotation.z = Math.PI * 0.45;
  potGroup.add(handle);

  group.add(potGroup);

  // Miniature conical Moroccan sugar / mint caddy (Rabouz)
  const caddy = new THREE.Group();
  caddy.position.set(-0.08, 0.06, 0.68);
  const caddyBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.26, 14), silverMat);
  caddyBase.position.y = 0.13;
  caddy.add(caddyBase);
  const caddyDome = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.28, 14), brassMat);
  caddyDome.position.y = 0.39;
  caddy.add(caddyDome);
  const caddyTop = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), silverMat);
  caddyTop.position.y = 0.54;
  caddy.add(caddyTop);
  group.add(caddy);

  // Two Colorful Traditional Moroccan Mint Tea Glasses (Kissan d'Atay)
  const glassMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    transparent: true,
    opacity: 0.42,
    roughness: 0.1,
    metalness: 0.12,
  });
  const teaLiquidMat = new THREE.MeshStandardMaterial({
    color: "#d97706",
    emissive: "#b45309",
    emissiveIntensity: 0.42,
    roughness: 0.2,
  });
  const mintLeafMat = new THREE.MeshStandardMaterial({
    color: "#16a34a",
    emissive: "#15803d",
    emissiveIntensity: 0.2,
    roughness: 0.45,
  });

  const glassSpecs: Array<{ x: number; z: number; bandColor: string }> = [
    { x: 0.5, z: 0.34, bandColor: "#059669" }, // Royal Emerald glass
    { x: 0.56, z: -0.34, bandColor: "#dc2626" }, // Royal Ruby glass
  ];

  const steamWisps: MoroccanTeaSetHandle["steamWisps"] = [];
  const steamGeo = new THREE.SphereGeometry(0.09, 8, 8);

  glassSpecs.forEach(({ x: gx, z: gz, bandColor }, gIdx) => {
    const g = new THREE.Group();
    g.position.set(gx, 0.06, gz);

    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.125, 0.4, 14), glassMat);
    cup.position.y = 0.2;
    g.add(cup);

    const tea = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.115, 0.29, 14), teaLiquidMat);
    tea.position.y = 0.155;
    g.add(tea);

    // Colorful Moroccan painted enamel glass band + gold filigree rings
    const enamelBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.154, 0.1, 14, 1, true),
      new THREE.MeshStandardMaterial({
        color: bandColor,
        emissive: bandColor,
        emissiveIntensity: 0.22,
        roughness: 0.25,
        metalness: 0.3,
        side: THREE.DoubleSide,
      })
    );
    enamelBand.position.y = 0.26;
    g.add(enamelBand);

    const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.015, 6, 16), brassMat);
    goldBand.rotation.x = Math.PI / 2;
    goldBand.position.y = 0.315;
    g.add(goldBand);

    // Fresh green mint leaf floating on top
    const mint = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mintLeafMat);
    mint.scale.set(1.3, 0.35, 0.9);
    mint.position.set(0.02, 0.3, 0.01);
    g.add(mint);

    group.add(g);

    // Rising steam wisps above each glass
    for (let s = 0; s < 3; s++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: "#fffbeb",
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      });
      const wisp = new THREE.Mesh(steamGeo, sMat);
      const basePos = new THREE.Vector3(gx, 0.5, gz);
      wisp.position.copy(basePos);
      group.add(wisp);
      steamWisps.push({
        mesh: wisp,
        basePos,
        phase: gIdx * 1.7 + s * 2.1,
        speed: 0.72 + s * 0.14,
      });
    }
  });

  // Also add steam from teapot spout
  for (let s = 0; s < 2; s++) {
    const sMat = new THREE.MeshBasicMaterial({
      color: "#fffbeb",
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const wisp = new THREE.Mesh(steamGeo, sMat);
    const basePos = new THREE.Vector3(0.32, 1.02, -0.1);
    wisp.position.copy(basePos);
    group.add(wisp);
    steamWisps.push({
      mesh: wisp,
      basePos,
      phase: 3.1 + s * 2.4,
      speed: 0.85,
    });
  }

  return { group, steamWisps };
}

/** Iconic crimson Moroccan Tarbouche (Fez hat with black silk tassel) + gleaming gold Dheb score coins. */
export function buildMoroccanTarboucheAndCoins(): THREE.Group {
  const group = new THREE.Group();

  // Miniature Crimson Moroccan Tarbouche (Fez Hat)
  const feltMat = new THREE.MeshStandardMaterial({
    color: "#b91c1c",
    roughness: 0.78,
    metalness: 0.04,
  });
  const hatBody = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.54, 20), feltMat);
  hatBody.position.set(0, 0.27, 0);
  hatBody.castShadow = true;
  group.add(hatBody);

  // Dark braided silk tassel falling down one side
  const tasselMat = new THREE.MeshStandardMaterial({
    color: "#111827",
    roughness: 0.6,
  });
  const tasselButton = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), tasselMat);
  tasselButton.position.set(0, 0.55, 0);
  group.add(tasselButton);

  const tasselCord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 8), tasselMat);
  tasselCord.position.set(0.22, 0.48, 0.12);
  tasselCord.rotation.z = -1.1;
  group.add(tasselCord);

  const tasselDrop = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.34, 10), tasselMat);
  tasselDrop.position.set(0.42, 0.25, 0.2);
  group.add(tasselDrop);

  // Gleaming stack of Moroccan gold Dheb score coins beside the Tarbouche
  const coinMat = new THREE.MeshStandardMaterial({
    color: "#fbbf24",
    emissive: "#b45309",
    emissiveIntensity: 0.18,
    roughness: 0.2,
    metalness: 0.92,
  });
  const coinGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.045, 18);
  for (let i = 0; i < 4; i++) {
    const coin = new THREE.Mesh(coinGeo, coinMat);
    coin.position.set(-0.58 + (i % 2) * 0.02, 0.025 + i * 0.046, 0.28);
    group.add(coin);
  }
  const looseCoin = new THREE.Mesh(coinGeo, coinMat);
  looseCoin.position.set(-0.28, 0.025, 0.52);
  group.add(looseCoin);

  return group;
}

export interface MoroccanBackdropHandle {
  group: THREE.Group;
  lanternGlows: THREE.Mesh[];
  lanternLights: THREE.PointLight[];
  motes: Array<{
    mesh: THREE.Mesh;
    basePos: THREE.Vector3;
    phase: number;
    speed: number;
  }>;
}

/** Build the warm Marrakech/Casablanca Café backdrop: 3 carved horseshoe arches, 2 pierced-brass Fanous lanterns, Berber rug floor, and golden ambient motes! */
export function buildMoroccanCafeBackdrop(): MoroccanBackdropHandle {
  const group = new THREE.Group();
  const lanternGlows: THREE.Mesh[] = [];
  const lanternLights: THREE.PointLight[] = [];
  const motes: MoroccanBackdropHandle["motes"] = [];

  // 1. Warm Moroccan Berber Rug & Terracotta Café Floor
  const floorCanvas = document.createElement("canvas");
  floorCanvas.width = 512;
  floorCanvas.height = 512;
  const fctx = floorCanvas.getContext("2d")!;
  fctx.fillStyle = "#2b1911";
  fctx.fillRect(0, 0, 512, 512);
  // Subtle geometric Berber diamond rug pattern
  fctx.strokeStyle = "rgba(217, 119, 6, 0.16)";
  fctx.lineWidth = 3;
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      fctx.beginPath();
      fctx.moveTo(x + 32, y + 6);
      fctx.lineTo(x + 58, y + 32);
      fctx.lineTo(x + 32, y + 58);
      fctx.lineTo(x + 6, y + 32);
      fctx.closePath();
      fctx.stroke();
    }
  }
  const floorTex = new THREE.CanvasTexture(floorCanvas);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.wrapS = THREE.RepeatWrapping;
  floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(4, 4);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(24, 36),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -4.6;
  group.add(floor);

  // 2. Three Carved Marrakech Terracotta Horseshoe Arch Wall Panels behind the table
  const wallMat = new THREE.MeshStandardMaterial({
    color: "#4a2416",
    roughness: 0.82,
    metalness: 0.04,
  });
  const stuccoMat = new THREE.MeshStandardMaterial({
    color: "#d6b892",
    roughness: 0.7,
    metalness: 0.05,
  });
  const alcoveMat = new THREE.MeshStandardMaterial({
    color: "#22100a",
    emissive: "#7c2d12",
    emissiveIntensity: 0.25,
    roughness: 0.9,
  });
  const zelligeBandMat = new THREE.MeshStandardMaterial({
    color: "#0f766e",
    emissive: "#064e3b",
    emissiveIntensity: 0.2,
    roughness: 0.35,
    metalness: 0.2,
  });

  const archXPositions = [-6.2, 0, 6.2];
  for (const ax of archXPositions) {
    const archGroup = new THREE.Group();
    archGroup.position.set(ax, -1.6, -9.2);

    // Pillars left & right
    const pillarGeo = new THREE.BoxGeometry(1.15, 7.2, 0.9);
    const leftP = new THREE.Mesh(pillarGeo, wallMat);
    leftP.position.set(-2.35, 3.6, 0);
    archGroup.add(leftP);
    const rightP = new THREE.Mesh(pillarGeo, wallMat);
    rightP.position.set(2.35, 3.6, 0);
    archGroup.add(rightP);

    // Top spandrel beam
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(5.85, 2.2, 0.9), wallMat);
    topBeam.position.set(0, 6.5, 0);
    archGroup.add(topBeam);

    // Glowing recessed alcove backdrop + stucco horseshoe crown ring
    const alcove = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 6.2), alcoveMat);
    alcove.position.set(0, 3.1, -0.35);
    archGroup.add(alcove);

    const archRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.85, 0.16, 8, 24, Math.PI * 1.18),
      stuccoMat
    );
    archRing.position.set(0, 4.35, 0.36);
    archRing.rotation.z = -Math.PI * 0.09;
    archGroup.add(archRing);

    // Emerald Zellige lower wainscot trim
    const band = new THREE.Mesh(new THREE.BoxGeometry(5.9, 1.1, 0.95), zelligeBandMat);
    band.position.set(0, 0.85, 0.04);
    archGroup.add(band);

    group.add(archGroup);
  }

  // 3. Two Ornate Pierced-Brass Moroccan Fanous Lanterns flanking the north table corners
  const brassMat = new THREE.MeshStandardMaterial({
    color: "#f59e0b",
    roughness: 0.24,
    metalness: 0.88,
  });
  const cedarMat = new THREE.MeshStandardMaterial({
    color: "#3b1d0e",
    roughness: 0.45,
    metalness: 0.1,
  });

  const lanternCoords: Array<[number, number]> = [
    [-5.4, -4.85],
    [5.4, -4.85],
  ];

  lanternCoords.forEach(([lx, lz]) => {
    const fGroup = new THREE.Group();
    fGroup.position.set(lx, 0, lz);

    // Carved cedar café lantern pedestal
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 4.8, 8), cedarMat);
    stand.position.y = -2.2;
    fGroup.add(stand);

    const standTop = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.54, 0.16, 8), brassMat);
    standTop.position.y = 0.24;
    fGroup.add(standTop);

    // Pierced-brass hexagonal Fanous body
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.18, 6), brassMat);
    base.position.y = 0.4;
    fGroup.add(base);

    const glowMat = new THREE.MeshStandardMaterial({
      color: "#fef08a",
      emissive: "#f59e0b",
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.95, 6), glowMat);
    core.position.y = 0.96;
    fGroup.add(core);
    lanternGlows.push(core);

    // 6 thin brass corner ribs forming the pierced cage
    const ribGeo = new THREE.CylinderGeometry(0.028, 0.028, 1.0, 6);
    for (let r = 0; r < 6; r++) {
      const a = (r / 6) * Math.PI * 2;
      const rib = new THREE.Mesh(ribGeo, brassMat);
      rib.position.set(Math.cos(a) * 0.39, 0.96, Math.sin(a) * 0.39);
      fGroup.add(rib);
    }

    // Domed Moroccan lantern crown + finial ring
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.52, 6), brassMat);
    crown.position.y = 1.68;
    fGroup.add(crown);

    const topBall = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), brassMat);
    topBall.position.y = 1.98;
    fGroup.add(topBall);

    // Warm animated lantern light
    const pLight = new THREE.PointLight("#fbbf24", 1.85, 16, 1.5);
    pLight.position.set(0, 1.15, 0);
    fGroup.add(pLight);
    lanternLights.push(pLight);

    group.add(fGroup);
  });

  // 4. Floating Golden Ambient Café Dust Motes
  const moteGeo = new THREE.SphereGeometry(0.05, 6, 6);
  for (let i = 0; i < 18; i++) {
    const mMat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? "#fde047" : "#fbbf24",
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(moteGeo, mMat);
    const angle = (i / 18) * Math.PI * 2;
    const rad = 2.4 + (i % 4) * 1.45;
    const basePos = new THREE.Vector3(
      Math.cos(angle) * rad,
      0.8 + (i % 5) * 0.55,
      Math.sin(angle) * rad - 1.2
    );
    mesh.position.copy(basePos);
    group.add(mesh);
    motes.push({
      mesh,
      basePos,
      phase: i * 1.37,
      speed: 0.45 + (i % 3) * 0.18,
    });
  }

  return { group, lanternGlows, lanternLights, motes };
}

export interface CartaMeshHandle {
  group: THREE.Group;
  cardMesh: THREE.Mesh;
  glowRing: THREE.Mesh;
  glowMat: THREE.MeshBasicMaterial;
}

/** Build a crisp 3D Carta card mesh with a toggleable emerald-gold capture glow ring. */
export function buildCartaCardMesh(
  frontTex: THREE.Texture,
  backTex: THREE.Texture,
  width = 1.48,
  height = 2.22
): CartaMeshHandle {
  const group = new THREE.Group();

  const cardGeo = new THREE.BoxGeometry(width, 0.032, height);
  const edgeMat = new THREE.MeshStandardMaterial({
    color: "#f5ebd6",
    roughness: 0.5,
    metalness: 0.05,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: frontTex,
    roughness: 0.32,
    metalness: 0.05,
  });
  const backMat = new THREE.MeshStandardMaterial({
    map: backTex,
    roughness: 0.36,
    metalness: 0.1,
  });

  // BoxGeometry faces: +x, -x, +y (top/front), -y (bottom/back), +z, -z
  const cardMesh = new THREE.Mesh(cardGeo, [
    edgeMat,
    edgeMat,
    frontMat,
    backMat,
    edgeMat,
    edgeMat,
  ]);
  cardMesh.castShadow = true;
  cardMesh.receiveShadow = true;
  group.add(cardMesh);

  // Glowing emerald-gold capture highlight halo beneath card
  const glowGeo = new THREE.PlaneGeometry(width + 0.34, height + 0.34);
  const glowMat = new THREE.MeshBasicMaterial({
    color: "#34d399",
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const glowRing = new THREE.Mesh(glowGeo, glowMat);
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = -0.012;
  group.add(glowRing);

  return { group, cardMesh, glowRing, glowMat };
}

export interface RondaFxSystem {
  triggerSlamShockwave: (x: number, z: number, colorHex: string, scale?: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

/** Shockwave ring + golden spark bursts on slams, Este, Ronda, Tringa, and Missa! */
export function createRondaFxSystem(scene: THREE.Scene): RondaFxSystem {
  const root = new THREE.Group();
  scene.add(root);

  const ringGeo = new THREE.RingGeometry(0.45, 0.72, 36);
  const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);

  const activeRings: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    age: number;
    duration: number;
    maxScale: number;
  }> = [];

  const activeSparks: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    vel: THREE.Vector3;
    age: number;
    duration: number;
  }> = [];

  function triggerSlamShockwave(
    x: number,
    z: number,
    colorHex: string,
    scale = 1
  ) {
    // 2 concentric shockwave rings
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: i === 0 ? 0.85 : 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.06 + i * 0.02, z);
      mesh.scale.setScalar(0.35);
      root.add(mesh);
      activeRings.push({
        mesh,
        mat,
        age: -i * 0.06,
        duration: 0.58 + i * 0.14,
        maxScale: (3.2 + i * 1.4) * scale,
      });
    }

    // Golden spark fountain
    const sparkCount = Math.min(24, Math.floor(12 * scale));
    for (let i = 0; i < sparkCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? "#fde047" : colorHex,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.position.set(x, 0.2, z);
      const angle = (i / sparkCount) * Math.PI * 2 + Math.random() * 0.35;
      const speed = (2.2 + Math.random() * 2.8) * scale;
      root.add(mesh);
      activeSparks.push({
        mesh,
        mat,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          2.8 + Math.random() * 2.4,
          Math.sin(angle) * speed
        ),
        age: 0,
        duration: 0.55 + Math.random() * 0.25,
      });
    }
  }

  function update(dt: number) {
    for (let i = activeRings.length - 1; i >= 0; i--) {
      const r = activeRings[i];
      r.age += dt;
      if (r.age < 0) continue;
      const t = Math.min(1, r.age / r.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(0.35 + eased * r.maxScale);
      r.mat.opacity = (1 - t) * 0.85;
      if (t >= 1) {
        root.remove(r.mesh);
        r.mat.dispose();
        activeRings.splice(i, 1);
      }
    }

    for (let i = activeSparks.length - 1; i >= 0; i--) {
      const s = activeSparks[i];
      s.age += dt;
      const t = Math.min(1, s.age / s.duration);
      s.vel.y -= 9.5 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += dt * 6;
      s.mesh.rotation.y += dt * 8;
      s.mat.opacity = 1 - t;
      s.mesh.scale.setScalar(1 - t * 0.6);
      if (t >= 1) {
        root.remove(s.mesh);
        s.mat.dispose();
        activeSparks.splice(i, 1);
      }
    }
  }

  function dispose() {
    for (const r of activeRings) {
      root.remove(r.mesh);
      r.mat.dispose();
    }
    for (const s of activeSparks) {
      root.remove(s.mesh);
      s.mat.dispose();
    }
    activeRings.length = 0;
    activeSparks.length = 0;
    ringGeo.dispose();
    sparkGeo.dispose();
    scene.remove(root);
  }

  return { triggerSlamShockwave, update, dispose };
}

/** Recursively dispose geometries and materials in a Three.js scene subtree. */
export function disposeObjectTree(
  root: THREE.Object3D,
  disposeTextures = false
) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (disposeTextures) {
          const std = m as THREE.MeshStandardMaterial;
          if (std.map) std.map.dispose();
        }
        m.dispose();
      }
    }
  });
}
