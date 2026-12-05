"use client";

import * as THREE from "three";
import {
  RAMI_RANK_LABEL,
  RAMI_SUIT_META,
  RamiCard,
  RamiRank,
  RamiSuit,
} from "@/games/rami3d/types";

const cardTextureCache = new Map<string, THREE.CanvasTexture>();
const cardDataUrlCache = new Map<string, string>();
let cachedCardBackTexture: THREE.CanvasTexture | null = null;
let cachedCardBackDataUrl: string | null = null;

function cardCacheKey(card: Pick<RamiCard, "suit" | "rank" | "isJoker">): string {
  if (card.isJoker || card.suit === "joker") return "joker";
  return `${card.suit}-${card.rank}`;
}

function drawRoundedRect(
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

function drawMoroccanStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points = 8
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function renderCardFrontCanvas(
  card: Pick<RamiCard, "suit" | "rank" | "isJoker">
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 368;
  const ctx = canvas.getContext("2d")!;

  // Warm ivory linen stock
  const bg = ctx.createLinearGradient(0, 0, 256, 368);
  bg.addColorStop(0, "#fffef9");
  bg.addColorStop(0.65, "#fdf7e7");
  bg.addColorStop(1, "#f5e6c4");
  drawRoundedRect(ctx, 4, 4, 248, 360, 22);
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.lineWidth = 4;
  ctx.strokeStyle = card.isJoker ? "#9333ea" : "#d4a359";
  ctx.stroke();

  if (card.isJoker || card.suit === "joker") {
    // Authentic royal Moroccan Star Joker design
    const innerBg = ctx.createRadialGradient(128, 184, 16, 128, 184, 145);
    innerBg.addColorStop(0, "#faf5ff");
    innerBg.addColorStop(0.55, "#ede9fe");
    innerBg.addColorStop(1, "#ddd6fe");
    drawRoundedRect(ctx, 16, 16, 224, 336, 14);
    ctx.fillStyle = innerBg;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#a855f7";
    ctx.stroke();

    // Top-left & bottom-right JK corner markers
    ctx.fillStyle = "#7e22ce";
    ctx.font = "900 32px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("★", 40, 44);
    ctx.font = "900 22px system-ui, sans-serif";
    ctx.fillText("JK", 40, 74);

    ctx.save();
    ctx.translate(216, 324);
    ctx.rotate(Math.PI);
    ctx.font = "900 32px system-ui, sans-serif";
    ctx.fillText("★", 0, 0);
    ctx.font = "900 22px system-ui, sans-serif";
    ctx.fillText("JK", 0, 30);
    ctx.restore();

    // Central Royal Moroccan 8-point Star Medallion
    drawMoroccanStar(ctx, 128, 182, 76, 38, 8);
    const starGrad = ctx.createLinearGradient(52, 106, 204, 258);
    starGrad.addColorStop(0, "#fbbf24");
    starGrad.addColorStop(0.5, "#f59e0b");
    starGrad.addColorStop(1, "#9333ea");
    ctx.fillStyle = starGrad;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#581c87";
    ctx.stroke();

    // Inner crown & sparkle
    ctx.beginPath();
    ctx.arc(128, 182, 32, 0, Math.PI * 2);
    ctx.fillStyle = "#581c87";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#fde047";
    ctx.stroke();

    ctx.fillStyle = "#fef08a";
    ctx.font = "900 34px system-ui, sans-serif";
    ctx.fillText("👑", 128, 185);

    // Banner
    drawRoundedRect(ctx, 52, 266, 152, 34, 10);
    ctx.fillStyle = "#6b21a8";
    ctx.fill();
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#fef08a";
    ctx.font = "900 20px system-ui, sans-serif";
    ctx.fillText("JOKER", 128, 284);
    return canvas;
  }

  const suit = card.suit as RamiSuit;
  const rank = card.rank as RamiRank;
  const meta = RAMI_SUIT_META[suit];
  const rankLabel = RAMI_RANK_LABEL[rank];
  const ink = meta.isRed ? "#c81e2b" : "#111827";

  // Delicate inner frame
  drawRoundedRect(ctx, 16, 16, 224, 336, 14);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = meta.isRed ? "rgba(200,30,43,0.22)" : "rgba(15,23,42,0.18)";
  ctx.stroke();

  // Top-left corner rank + suit (oversized & crisp for 14-card mobile fan!)
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = rank === 10 ? "900 42px system-ui, sans-serif" : "900 46px system-ui, sans-serif";
  ctx.fillText(rankLabel, 44, 52);
  ctx.font = "40px system-ui, sans-serif";
  ctx.fillText(meta.symbol, 44, 94);

  // Bottom-right inverted corner rank + suit
  ctx.save();
  ctx.translate(212, 316);
  ctx.rotate(Math.PI);
  ctx.font = rank === 10 ? "900 42px system-ui, sans-serif" : "900 46px system-ui, sans-serif";
  ctx.fillText(rankLabel, 0, 0);
  ctx.font = "40px system-ui, sans-serif";
  ctx.fillText(meta.symbol, 0, 42);
  ctx.restore();

  // Center illustration
  if (rank === 1) {
    // Ornate Ace medallion
    drawMoroccanStar(ctx, 128, 184, 72, 46, 8);
    ctx.fillStyle = meta.isRed ? "rgba(220,38,38,0.09)" : "rgba(15,23,42,0.07)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#d97706";
    ctx.stroke();

    ctx.fillStyle = ink;
    ctx.font = "96px system-ui, sans-serif";
    ctx.fillText(meta.symbol, 128, 190);
  } else if (rank >= 11) {
    // Royal Court Card (J, Q, K) with Moroccan café brass frame
    drawRoundedRect(ctx, 64, 88, 128, 192, 16);
    const courtGrad = ctx.createLinearGradient(64, 88, 192, 280);
    if (meta.isRed) {
      courtGrad.addColorStop(0, "#fef2f2");
      courtGrad.addColorStop(1, "#fde68a");
    } else {
      courtGrad.addColorStop(0, "#f1f5f9");
      courtGrad.addColorStop(1, "#e2e8f0");
    }
    ctx.fillStyle = courtGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#b45309";
    ctx.stroke();

    // Crown/ornament
    ctx.fillStyle = "#d97706";
    ctx.font = "34px system-ui, sans-serif";
    ctx.fillText(rank === 13 ? "👑" : rank === 12 ? "✦" : "⚜", 128, 126);

    ctx.fillStyle = ink;
    ctx.font = "900 64px Georgia, serif";
    ctx.fillText(rankLabel, 128, 188);

    ctx.font = "44px system-ui, sans-serif";
    ctx.fillText(meta.symbol, 128, 244);
  } else {
    // Crisp central pip emblem + bold watermarked rank for instant readability on 3D table
    ctx.fillStyle = meta.isRed ? "rgba(220,38,38,0.08)" : "rgba(15,23,42,0.06)";
    ctx.beginPath();
    ctx.arc(128, 184, 58, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = ink;
    ctx.font = "82px system-ui, sans-serif";
    ctx.fillText(meta.symbol, 128, 188);
  }

  return canvas;
}

function renderCardBackCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 368;
  const ctx = canvas.getContext("2d")!;

  drawRoundedRect(ctx, 4, 4, 248, 360, 22);
  ctx.fillStyle = "#fffbeb";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#b45309";
  ctx.stroke();

  const inner = ctx.createLinearGradient(16, 16, 240, 352);
  inner.addColorStop(0, "#991b1b");
  inner.addColorStop(0.5, "#7f1d1d");
  inner.addColorStop(1, "#450a0a");
  drawRoundedRect(ctx, 16, 16, 224, 336, 14);
  ctx.fillStyle = inner;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#fbbf24";
  ctx.stroke();

  // Subtle Moroccan Zellige diamond lattice
  ctx.strokeStyle = "rgba(251, 191, 36, 0.22)";
  ctx.lineWidth = 1.4;
  for (let y = 32; y < 340; y += 34) {
    for (let x = 32; x < 230; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, y - 12);
      ctx.lineTo(x + 12, y);
      ctx.lineTo(x, y + 12);
      ctx.lineTo(x - 12, y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Central golden 8-point star
  drawMoroccanStar(ctx, 128, 184, 62, 30, 8);
  ctx.fillStyle = "#d97706";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#fef08a";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(128, 184, 22, 0, Math.PI * 2);
  ctx.fillStyle = "#7f1d1d";
  ctx.fill();
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = "#fef08a";
  ctx.font = "900 20px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("71", 128, 185);

  return canvas;
}

export function createRamiCardTexture(
  card: Pick<RamiCard, "suit" | "rank" | "isJoker">
): THREE.CanvasTexture {
  const key = cardCacheKey(card);
  const cached = cardTextureCache.get(key);
  if (cached) return cached;
  const canvas = renderCardFrontCanvas(card);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cardTextureCache.set(key, tex);
  return tex;
}

export function createRamiCardBackTexture(): THREE.CanvasTexture {
  if (cachedCardBackTexture) return cachedCardBackTexture;
  const canvas = renderCardBackCanvas();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedCardBackTexture = tex;
  return tex;
}

export function getRamiCardDataUrl(
  card: Pick<RamiCard, "suit" | "rank" | "isJoker">
): string {
  const key = cardCacheKey(card);
  const cached = cardDataUrlCache.get(key);
  if (cached) return cached;
  if (typeof document === "undefined") return "";
  const url = renderCardFrontCanvas(card).toDataURL("image/png");
  cardDataUrlCache.set(key, url);
  return url;
}

export function getRamiCardBackDataUrl(): string {
  if (cachedCardBackDataUrl) return cachedCardBackDataUrl;
  if (typeof document === "undefined") return "";
  cachedCardBackDataUrl = renderCardBackCanvas().toDataURL("image/png");
  return cachedCardBackDataUrl;
}

export interface RamiCardMeshHandle {
  group: THREE.Group;
  frontMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshBasicMaterial;
  setHighlight: (mode: "none" | "gold" | "emerald") => void;
}

export function buildRamiCardMesh(
  card: RamiCard | null,
  faceUp = true,
  scale = 1
): RamiCardMeshHandle {
  const group = new THREE.Group();
  const w = 0.88 * scale;
  const h = 1.26 * scale;
  const thick = 0.022 * scale;

  const frontTex = card ? createRamiCardTexture(card) : createRamiCardBackTexture();
  const backTex = createRamiCardBackTexture();

  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.65,
    metalness: 0.05,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: frontTex,
    roughness: 0.38,
    metalness: 0.04,
  });
  const backMat = new THREE.MeshStandardMaterial({
    map: backTex,
    roughness: 0.44,
    metalness: 0.08,
  });

  // BoxGeometry face order: +x, -x, +y (top), -y (bottom), +z, -z
  const geo = new THREE.BoxGeometry(w, thick, h);
  const mesh = new THREE.Mesh(geo, [
    edgeMat,
    edgeMat,
    faceUp ? frontMat : backMat,
    faceUp ? backMat : frontMat,
    edgeMat,
    edgeMat,
  ]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // Subtle selection / layoff halo ring under card
  const glowGeo = new THREE.PlaneGeometry(w + 0.14 * scale, h + 0.14 * scale);
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const glowPlane = new THREE.Mesh(glowGeo, glowMat);
  glowPlane.rotation.x = -Math.PI / 2;
  glowPlane.position.y = -thick * 0.52;
  group.add(glowPlane);

  return {
    group,
    frontMat,
    glowMat,
    setHighlight(mode) {
      if (mode === "none") {
        glowMat.opacity = 0;
        frontMat.emissive.setHex(0x000000);
        frontMat.emissiveIntensity = 0;
      } else if (mode === "emerald") {
        glowMat.color.setHex(0x34d399);
        glowMat.opacity = 0.62;
        frontMat.emissive.setHex(0x10b981);
        frontMat.emissiveIntensity = 0.16;
      } else {
        glowMat.color.setHex(0xfbbf24);
        glowMat.opacity = 0.68;
        frontMat.emissive.setHex(0xf59e0b);
        frontMat.emissiveIntensity = 0.18;
      }
    },
  };
}

/**
 * Procedural Emerald Felt + Gold Zellige Border Texture for the Moroccan Café Table
 */
function createZelligeFeltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext("2d")!;

  const feltGrad = ctx.createRadialGradient(512, 384, 60, 512, 384, 540);
  feltGrad.addColorStop(0, "#0f6e52");
  feltGrad.addColorStop(0.58, "#084c38");
  feltGrad.addColorStop(1, "#042b20");
  ctx.fillStyle = feltGrad;
  ctx.fillRect(0, 0, 1024, 768);

  // Subtle woven felt grain
  ctx.fillStyle = "rgba(255,255,255,0.025)";
  for (let i = 0; i < 4200; i++) {
    const x = (i * 197) % 1024;
    const y = (i * 353) % 768;
    ctx.fillRect(x, y, 2, 2);
  }

  // Ornamental Zellige inner gold border
  ctx.strokeStyle = "rgba(251, 191, 36, 0.42)";
  ctx.lineWidth = 6;
  drawRoundedRect(ctx, 36, 36, 952, 696, 46);
  ctx.stroke();

  ctx.strokeStyle = "rgba(251, 191, 36, 0.2)";
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 50, 50, 924, 668, 38);
  ctx.stroke();

  // Subtle central Moroccan star watermark
  ctx.save();
  ctx.globalAlpha = 0.08;
  drawMoroccanStar(ctx, 512, 384, 155, 86, 8);
  ctx.strokeStyle = "#fde047";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildRamiCafeTable(): THREE.Group {
  const group = new THREE.Group();

  // Outer carved dark walnut table frame
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x3b1f10,
    roughness: 0.42,
    metalness: 0.14,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    roughness: 0.28,
    metalness: 0.82,
  });

  // Main table body (rectangular with bevelled brass trim)
  const baseGeo = new THREE.BoxGeometry(12.6, 0.54, 8.8);
  const baseMesh = new THREE.Mesh(baseGeo, woodMat);
  baseMesh.position.y = -0.3;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // Brass inlay rim strips
  const rimNorth = new THREE.Mesh(new THREE.BoxGeometry(12.75, 0.12, 0.14), brassMat);
  rimNorth.position.set(0, 0.02, -4.4);
  group.add(rimNorth);

  const rimSouth = rimNorth.clone();
  rimSouth.position.set(0, 0.02, 4.4);
  group.add(rimSouth);

  const rimEast = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 8.95), brassMat);
  rimEast.position.set(6.3, 0.02, 0);
  group.add(rimEast);

  const rimWest = rimEast.clone();
  rimWest.position.set(-6.3, 0.02, 0);
  group.add(rimWest);

  // Corner brass studs
  for (const sx of [-6.25, 6.25]) {
    for (const sz of [-4.35, 4.35]) {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), brassMat);
      stud.position.set(sx, 0.06, sz);
      group.add(stud);
    }
  }

  // Emerald Zellige velvet surface
  const feltTex = createZelligeFeltTexture();
  const feltMat = new THREE.MeshStandardMaterial({
    map: feltTex,
    roughness: 0.86,
    metalness: 0.04,
  });
  const feltMesh = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.08, 8.0), feltMat);
  feltMesh.position.y = -0.02;
  feltMesh.receiveShadow = true;
  group.add(feltMesh);

  // Table pedestal legs beneath
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 3.2, 12), woodMat);
  pedestal.position.y = -2.15;
  group.add(pedestal);

  return group;
}

export interface TeaServiceHandle {
  group: THREE.Group;
  update: (elapsed: number) => void;
}

/**
 * Authentic Moroccan Café Tea Service:
 * Hammered brass Siniya tray + curved-spout silver Berrad teapot + steaming mint tea glasses!
 */
export function buildRamiTeaService(): TeaServiceHandle {
  const group = new THREE.Group();

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe2a830,
    roughness: 0.24,
    metalness: 0.86,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.92,
  });

  // Siniya hammered brass tray
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.86, 0.06, 28), brassMat);
  tray.position.y = 0.04;
  tray.castShadow = true;
  tray.receiveShadow = true;
  group.add(tray);

  const trayRim = new THREE.Mesh(new THREE.TorusGeometry(0.93, 0.035, 10, 28), brassMat);
  trayRim.rotation.x = Math.PI / 2;
  trayRim.position.y = 0.07;
  group.add(trayRim);

  // Moroccan Silver Berrad teapot
  const berrad = new THREE.Group();
  berrad.position.set(-0.22, 0.07, -0.14);

  const potFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.14, 16), silverMat);
  potFoot.position.y = 0.07;
  berrad.add(potFoot);

  const potBody = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 16), silverMat);
  potBody.scale.set(1, 0.92, 1);
  potBody.position.y = 0.34;
  potBody.castShadow = true;
  berrad.add(potBody);

  const potLid = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.28, 16), silverMat);
  potLid.position.y = 0.68;
  berrad.add(potLid);

  const potFinial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), brassMat);
  potFinial.position.y = 0.84;
  berrad.add(potFinial);

  // Curved spout
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.065, 0.46, 10), silverMat);
  spout.position.set(0.3, 0.42, 0);
  spout.rotation.z = -0.68;
  berrad.add(spout);

  // Curved handle
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 8, 16, Math.PI * 1.15), silverMat);
  handle.position.set(-0.28, 0.38, 0);
  handle.rotation.z = Math.PI * 0.45;
  berrad.add(handle);

  group.add(berrad);

  // 3 colorful Moroccan Kissan d'atay (mint tea glasses) + animated steam wisps
  const glassColors = [0x10b981, 0xe11d48, 0x2563eb];
  const glassPositions: Array<[number, number]> = [
    [0.36, 0.24],
    [0.04, 0.44],
    [0.44, -0.22],
  ];
  const steamWisps: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number }> = [];

  const steamGeo = new THREE.SphereGeometry(0.06, 8, 8);

  glassPositions.forEach(([gx, gz], idx) => {
    const glassGroup = new THREE.Group();
    glassGroup.position.set(gx, 0.07, gz);

    const glassMat = new THREE.MeshStandardMaterial({
      color: glassColors[idx],
      transparent: true,
      opacity: 0.72,
      roughness: 0.16,
      metalness: 0.2,
    });
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.09, 0.28, 14), glassMat);
    cup.position.y = 0.14;
    cup.castShadow = true;
    glassGroup.add(cup);

    // Gold decorative band
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.112, 0.045, 14), brassMat);
    band.position.y = 0.22;
    glassGroup.add(band);

    // Amber mint tea inside
    const teaMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x92400e,
      emissiveIntensity: 0.28,
      roughness: 0.2,
    });
    const tea = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.08, 0.2, 12), teaMat);
    tea.position.y = 0.11;
    glassGroup.add(tea);

    group.add(glassGroup);

    // Rising steam wisps
    for (let s = 0; s < 2; s++) {
      const wispMat = new THREE.MeshBasicMaterial({
        color: 0xfffbeb,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      });
      const wisp = new THREE.Mesh(steamGeo, wispMat);
      wisp.position.set(gx, 0.42 + s * 0.22, gz);
      group.add(wisp);
      steamWisps.push({
        mesh: wisp,
        baseX: gx,
        baseZ: gz,
        phase: idx * 1.7 + s * Math.PI,
      });
    }
  });

  return {
    group,
    update(elapsed: number) {
      for (const w of steamWisps) {
        const cycle = ((elapsed * 0.55 + w.phase) % 1 + 1) % 1;
        w.mesh.position.y = 0.38 + cycle * 0.65;
        w.mesh.position.x = w.baseX + Math.sin(elapsed * 2.2 + w.phase) * 0.05;
        w.mesh.position.z = w.baseZ + Math.cos(elapsed * 1.8 + w.phase) * 0.04;
        const sc = 0.65 + cycle * 1.1;
        w.mesh.scale.set(sc, sc * 1.3, sc);
        const mat = w.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.sin(cycle * Math.PI) * 0.24;
      }
    },
  };
}

/**
 * Warm Moroccan Café Backdrop with pierced-brass Fanous lanterns & arched ambient walls
 */
export function buildRamiCafeBackdrop(): {
  group: THREE.Group;
  lanternLights: THREE.PointLight[];
  update: (elapsed: number) => void;
} {
  const group = new THREE.Group();
  const lanternLights: THREE.PointLight[] = [];
  const lanternMeshes: THREE.Group[] = [];

  // Warm café floor
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x1a110b,
    roughness: 0.9,
    metalness: 0.05,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(28, 32), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.6;
  group.add(floor);

  // Subtle Moroccan terracotta/espresso surrounding cylinder wall
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x26160d,
    roughness: 0.92,
    side: THREE.BackSide,
  });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 16, 24, 1, true), wallMat);
  wall.position.y = 3.5;
  group.add(wall);

  // Pierced-brass Moroccan Fanous hanging lanterns
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    roughness: 0.3,
    metalness: 0.85,
  });
  const glowGlassMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
  });

  const lanternCoords: Array<[number, number, number]> = [
    [-7.6, 5.2, -5.8],
    [7.6, 5.2, -5.8],
    [0, 6.4, -7.8],
  ];

  lanternCoords.forEach(([lx, ly, lz]) => {
    const lGroup = new THREE.Group();
    lGroup.position.set(lx, ly, lz);

    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.2, 6), brassMat);
    chain.position.y = 2.0;
    lGroup.add(chain);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.55, 6), brassMat);
    cap.position.y = 0.55;
    lGroup.add(cap);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.72, 6), glowGlassMat);
    lGroup.add(core);

    const bottom = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.35, 6), brassMat);
    bottom.rotation.x = Math.PI;
    bottom.position.y = -0.5;
    lGroup.add(bottom);

    const ptLight = new THREE.PointLight(0xffb443, 14, 22, 1.5);
    ptLight.position.set(0, -0.1, 0);
    lGroup.add(ptLight);

    lanternLights.push(ptLight);
    lanternMeshes.push(lGroup);
    group.add(lGroup);
  });

  return {
    group,
    lanternLights,
    update(elapsed: number) {
      lanternMeshes.forEach((lm, idx) => {
        lm.rotation.z = Math.sin(elapsed * 0.9 + idx * 1.4) * 0.035;
        lanternLights[idx].intensity = 13.5 + Math.sin(elapsed * 3.8 + idx * 2.1) * 1.4;
      });
    },
  };
}

export interface CafeOpponentAvatarHandle {
  group: THREE.Group;
  seatSlot: "north" | "east" | "west";
  playerId: string;
  setHandCount: (count: number) => void;
  setActiveTurn: (active: boolean) => void;
  setOpened: (opened: boolean) => void;
  triggerReaction: (kind: "shock" | "glare" | "amused" | "stare", durationSec?: number) => void;
  update: (
    elapsed: number,
    dt: number,
    lookTargetWorld: THREE.Vector3,
    isStaredownMode: boolean
  ) => void;
}

const OPPONENT_STYLES = [
  // Seat 0 (North): Classic Crimson Tarbouche + Emerald Jabador Vest
  {
    skin: 0xd9a074,
    robe: 0x065f46,
    vest: 0x064e3b,
    hatColor: 0xb91c1c,
    hatKind: "tarbouche" as const,
    trim: 0xfbbf24,
    hasBeard: true,
    irisColor: 0x3b2417,
  },
  // Seat 1 (East): Warm Saffron Djellaba + Burgundy Scarf
  {
    skin: 0xc68b5e,
    robe: 0xb45309,
    vest: 0x7c2d12,
    hatColor: 0xd97706,
    hatKind: "chechia" as const,
    trim: 0xfef08a,
    hasBeard: false,
    irisColor: 0x1e3a2f,
  },
  // Seat 2 (West): Royal Cobalt Café Vest + Deep Burgundy Tarbouche
  {
    skin: 0xe3b18a,
    robe: 0x1e3a8a,
    vest: 0x172554,
    hatColor: 0x9f1239,
    hatKind: "tarbouche" as const,
    trim: 0xf59e0b,
    hasBeard: true,
    irisColor: 0x2b1d12,
  },
];

/**
 * Seated 3D Moroccan Café Opponent with Expressive Animated Eye-Tracking!
 * Blinks naturally, tracks table melds, widens eyes in shock on Tahbita 71 / Rami Sec,
 * and locks eyes directly with YOU in "👀 شوف فـ الخصوم" Staredown POV or emotes!
 */
export function buildCafeOpponentAvatar(
  playerId: string,
  seatSlot: "north" | "east" | "west",
  styleIndex: number
): CafeOpponentAvatarHandle {
  const style = OPPONENT_STYLES[styleIndex % OPPONENT_STYLES.length];
  const group = new THREE.Group();

  // Position & face inward toward table center
  if (seatSlot === "north") {
    group.position.set(0, -0.35, -5.45);
    group.rotation.y = 0; // faces +Z (toward south camera!)
  } else if (seatSlot === "east") {
    group.position.set(7.2, -0.35, -0.45);
    group.rotation.y = -Math.PI / 2; // faces -X
  } else {
    group.position.set(-7.2, -0.35, -0.45);
    group.rotation.y = Math.PI / 2; // faces +X
  }

  const robeMat = new THREE.MeshStandardMaterial({
    color: style.robe,
    roughness: 0.72,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: style.vest,
    roughness: 0.6,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: style.trim,
    roughness: 0.35,
    metalness: 0.65,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: style.skin,
    roughness: 0.52,
  });

  // Torso (broad Moroccan café djellaba shoulders)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.88, 1.55, 16), robeMat);
  torso.position.y = 0.72;
  torso.castShadow = true;
  group.add(torso);

  // Embroidered Jabador vest panel + gold trim buttons
  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.84, 1.35, 16, 1, false, -0.9, 1.8), vestMat);
  vest.position.y = 0.74;
  group.add(vest);

  for (let b = 0; b < 3; b++) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), trimMat);
    btn.position.set(0, 1.1 - b * 0.24, 0.68);
    group.add(btn);
  }

  // Shoulders
  const leftShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), robeMat);
  leftShoulder.position.set(-0.68, 1.24, 0.08);
  group.add(leftShoulder);
  const rightShoulder = leftShoulder.clone();
  rightShoulder.position.set(0.68, 1.24, 0.08);
  group.add(rightShoulder);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.3, 12), skinMat);
  neck.position.y = 1.56;
  group.add(neck);

  // --- ARTICULATED HEAD GROUP ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.02, 0.04);
  group.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.54, 20, 18), skinMat);
  head.scale.set(0.94, 1.06, 0.96);
  head.castShadow = true;
  headGroup.add(head);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.11, 10, 10);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.5, -0.02, -0.02);
  headGroup.add(leftEar);
  const rightEar = leftEar.clone();
  rightEar.position.x = 0.5;
  headGroup.add(rightEar);

  // Nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 10), skinMat);
  nose.position.set(0, -0.03, 0.52);
  nose.rotation.x = Math.PI * 0.38;
  headGroup.add(nose);

  // Authentic Mustache / Trim Beard
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x1c1410,
    roughness: 0.85,
  });
  if (style.hasBeard) {
    const stacheL = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.14, 4, 8), hairMat);
    stacheL.position.set(-0.1, -0.17, 0.46);
    stacheL.rotation.z = 1.28;
    headGroup.add(stacheL);
    const stacheR = stacheL.clone();
    stacheR.position.x = 0.1;
    stacheR.rotation.z = -1.28;
    headGroup.add(stacheR);

    const goatee = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), hairMat);
    goatee.scale.set(1.1, 0.75, 0.65);
    goatee.position.set(0, -0.36, 0.38);
    headGroup.add(goatee);
  }

  // Expressive Mouth
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x6b2c25, roughness: 0.6 });
  const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.16, 4, 8), mouthMat);
  mouth.rotation.z = Math.PI / 2;
  mouth.position.set(0, -0.24, 0.46);
  headGroup.add(mouth);

  // --- EXPRESSIVE EYE-TRACKING EYES ---
  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.15,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: style.irisColor,
    roughness: 0.2,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyelidMat = new THREE.MeshStandardMaterial({
    color: style.skin,
    roughness: 0.55,
  });

  const makeEye = (xOffset: number) => {
    const eyePivot = new THREE.Group();
    eyePivot.position.set(xOffset, 0.1, 0.44);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 14), scleraMat);
    eyePivot.add(sclera);

    const pupilGroup = new THREE.Group();
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.064, 14), irisMat);
    iris.position.z = 0.112;
    pupilGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.036, 12), pupilMat);
    pupil.position.z = 0.116;
    pupilGroup.add(pupil);

    const catchlight = new THREE.Mesh(new THREE.CircleGeometry(0.015, 8), catchlightMat);
    catchlight.position.set(0.022, 0.022, 0.119);
    pupilGroup.add(catchlight);

    eyePivot.add(pupilGroup);

    // Articulated Upper Eyelid (rotates down to blink or squint!)
    const upperLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.123, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      eyelidMat
    );
    upperLid.rotation.x = -0.78; // wide open resting angle
    eyePivot.add(upperLid);

    headGroup.add(eyePivot);
    return { eyePivot, pupilGroup, upperLid };
  };

  const leftEye = makeEye(-0.185);
  const rightEye = makeEye(0.185);

  // Articulated Eyebrows
  const browGeo = new THREE.BoxGeometry(0.22, 0.045, 0.05);
  const leftBrow = new THREE.Mesh(browGeo, hairMat);
  leftBrow.position.set(-0.19, 0.26, 0.48);
  headGroup.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, hairMat);
  rightBrow.position.set(0.19, 0.26, 0.48);
  headGroup.add(rightBrow);

  // Authentic Moroccan Headwear (Tarbouche Fez with tassel OR Chechia)
  const hatMat = new THREE.MeshStandardMaterial({
    color: style.hatColor,
    roughness: 0.72,
  });
  let tassel: THREE.Mesh | null = null;
  if (style.hatKind === "tarbouche") {
    const fez = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.52, 18), hatMat);
    fez.position.set(0, 0.64, -0.02);
    fez.castShadow = true;
    headGroup.add(fez);

    const fezBand = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.03, 8, 20), trimMat);
    fezBand.rotation.x = Math.PI / 2;
    fezBand.position.set(0, 0.41, -0.02);
    headGroup.add(fezBand);

    // Black silk swaying tassel
    tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.045, 0.42, 8), hairMat);
    tassel.position.set(0.36, 0.62, 0.08);
    tassel.rotation.z = -0.35;
    headGroup.add(tassel);
  } else {
    const chechia = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hatMat
    );
    chechia.position.set(0, 0.22, 0);
    headGroup.add(chechia);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.045, 8, 20), trimMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.24, 0);
    headGroup.add(band);
  }

  // --- HELD 3D CARD FAN IN FRONT OF OPPONENT ---
  const cardFanGroup = new THREE.Group();
  cardFanGroup.position.set(0, 1.05, 0.96);
  group.add(cardFanGroup);

  const fanCardBackMat = new THREE.MeshStandardMaterial({
    map: createRamiCardBackTexture(),
    roughness: 0.45,
  });
  const fanCardGeo = new THREE.BoxGeometry(0.46, 0.68, 0.016);
  const fanMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const cm = new THREE.Mesh(fanCardGeo, fanCardBackMat);
    cm.castShadow = true;
    cardFanGroup.add(cm);
    fanMeshes.push(cm);
  }

  // Active Turn Golden Halo Ring + Opened Emerald Gem
  const turnHaloMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  const turnHalo = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.15, 28), turnHaloMat);
  turnHalo.rotation.x = -Math.PI / 2;
  turnHalo.position.set(0, 0.42, 0.15);
  group.add(turnHalo);

  const openedCrown = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.13, 0),
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.7,
      roughness: 0.2,
    })
  );
  openedCrown.position.set(0, 3.25, 0);
  openedCrown.visible = false;
  group.add(openedCrown);

  // Live animation state
  let isActiveTurn = false;
  let reactionKind: "none" | "shock" | "glare" | "amused" | "stare" = "none";
  let reactionTimer = 0;
  let nextBlinkAt = 1.6 + (styleIndex * 1.1) % 2.4;
  let blinkProgress = 0; // 0 = open, 1 = closed
  let currentHeadYaw = 0;
  let currentHeadPitch = 0;
  const tempLocalTarget = new THREE.Vector3();

  const updateFanLayout = (count: number) => {
    const visible = Math.min(12, Math.max(0, count));
    for (let i = 0; i < fanMeshes.length; i++) {
      const m = fanMeshes[i];
      if (i >= visible) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      const t = visible === 1 ? 0 : (i / (visible - 1)) * 2 - 1;
      m.position.set(t * Math.min(0.85, visible * 0.085), -Math.abs(t) * 0.08, i * 0.008);
      m.rotation.set(-0.22, 0, -t * 0.36);
    }
  };
  updateFanLayout(14);

  return {
    group,
    seatSlot,
    playerId,
    setHandCount: updateFanLayout,
    setActiveTurn(active: boolean) {
      isActiveTurn = active;
    },
    setOpened(opened: boolean) {
      openedCrown.visible = opened;
    },
    triggerReaction(kind, durationSec = 2.6) {
      reactionKind = kind;
      reactionTimer = durationSec;
    },
    update(elapsed, dt, lookTargetWorld, isStaredownMode) {
      // Subtle breathing bob
      group.position.y = -0.35 + Math.sin(elapsed * 1.6 + styleIndex * 1.7) * 0.035;

      // Active turn halo pulse
      turnHaloMat.opacity = isActiveTurn
        ? 0.55 + Math.sin(elapsed * 5.2) * 0.25
        : 0;
      if (openedCrown.visible) {
        openedCrown.rotation.y = elapsed * 1.8;
        openedCrown.position.y = 3.22 + Math.sin(elapsed * 3) * 0.06;
      }

      if (tassel) {
        tassel.rotation.z = -0.34 + Math.sin(elapsed * 2.4 + styleIndex) * 0.09;
      }

      if (reactionTimer > 0) {
        reactionTimer = Math.max(0, reactionTimer - dt);
        if (reactionTimer === 0) reactionKind = "none";
      }

      // Compute head & eye target in avatar's local coordinate frame
      tempLocalTarget.copy(lookTargetWorld);
      group.worldToLocal(tempLocalTarget);
      const dx = tempLocalTarget.x - headGroup.position.x;
      const dy = tempLocalTarget.y - headGroup.position.y;
      const dz = Math.max(0.4, tempLocalTarget.z - headGroup.position.z);

      const rawYaw = Math.atan2(dx, dz);
      const rawPitch = Math.atan2(dy, Math.sqrt(dx * dx + dz * dz));

      // Clamp head rotation organically, let eyes take fine gaze lock!
      const targetHeadYaw = THREE.MathUtils.clamp(
        rawYaw * (isStaredownMode ? 0.82 : 0.52),
        -0.55,
        0.55
      );
      const targetHeadPitch = THREE.MathUtils.clamp(
        -rawPitch * (isStaredownMode ? 0.65 : 0.45),
        -0.28,
        0.38
      );

      const smooth = 1 - Math.exp(-dt * 7.5);
      currentHeadYaw += (targetHeadYaw - currentHeadYaw) * smooth;
      currentHeadPitch += (targetHeadPitch - currentHeadPitch) * smooth;

      // Subtle head recoil on shock
      const shockRecoil = reactionKind === "shock" ? -0.14 : 0;
      headGroup.rotation.y = currentHeadYaw;
      headGroup.rotation.x = currentHeadPitch + shockRecoil;

      // Fine eye pupil gaze tracking (locks straight onto target!)
      const eyeYaw = THREE.MathUtils.clamp(rawYaw - currentHeadYaw, -0.36, 0.36);
      const eyePitch = THREE.MathUtils.clamp(-rawPitch - currentHeadPitch, -0.28, 0.28);
      leftEye.pupilGroup.rotation.y = eyeYaw;
      leftEye.pupilGroup.rotation.x = eyePitch;
      rightEye.pupilGroup.rotation.y = eyeYaw;
      rightEye.pupilGroup.rotation.x = eyePitch;

      // Natural blinking timer
      if (elapsed >= nextBlinkAt) {
        blinkProgress = 1;
        nextBlinkAt = elapsed + 2.6 + ((Math.sin(elapsed * 19.3 + styleIndex) + 1) * 1.4);
      }
      if (blinkProgress > 0) {
        blinkProgress = Math.max(0, blinkProgress - dt * 6.5);
      }
      const blinkAngle = Math.sin(blinkProgress * Math.PI) * 0.92;

      // Expressive Eyelids + Eyebrows + Mouth based on state!
      let baseLid = -0.78; // relaxed open
      let browY = 0.26;
      let leftBrowRot = 0.04;
      let rightBrowRot = -0.04;
      let mouthScaleY = 1;

      if (reactionKind === "shock") {
        baseLid = -1.18; // WIDE-EYED SHOCK!
        browY = 0.34;
        leftBrowRot = 0.22;
        rightBrowRot = -0.22;
        mouthScaleY = 2.6;
      } else if (reactionKind === "glare") {
        baseLid = -0.45; // suspicious narrow squint!
        browY = 0.22;
        leftBrowRot = -0.24;
        rightBrowRot = 0.24;
      } else if (reactionKind === "amused") {
        baseLid = -0.68;
        browY = 0.29;
        leftBrowRot = 0.12;
        rightBrowRot = -0.04;
      } else if (isStaredownMode || reactionKind === "stare") {
        // Skeptical Moroccan café staredown: one raised eyebrow, intense gaze!
        baseLid = -0.58;
        browY = 0.25;
        leftBrowRot = -0.14;
        rightBrowRot = 0.18;
      }

      leftEye.upperLid.rotation.x = baseLid + blinkAngle;
      rightEye.upperLid.rotation.x = baseLid + blinkAngle;
      leftBrow.position.y = browY;
      rightBrow.position.y = isStaredownMode ? browY + 0.045 : browY;
      leftBrow.rotation.z = leftBrowRot;
      rightBrow.rotation.z = rightBrowRot;
      mouth.scale.set(1, mouthScaleY, 1);

      // Subtle card fan breathing sway
      cardFanGroup.position.y = 1.05 + Math.sin(elapsed * 2.1 + styleIndex) * 0.025;
    },
  };
}

export function createRamiCafeEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x2d180c);

  const warmGlow = new THREE.Mesh(
    new THREE.SphereGeometry(6, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xffd17a, side: THREE.BackSide })
  );
  warmGlow.position.set(0, 6, 0);
  envScene.add(warmGlow);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

export function disposeRamiObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}
