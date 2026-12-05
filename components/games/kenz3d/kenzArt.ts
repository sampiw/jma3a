import * as THREE from "three";
import {
  ALL_TOKEN_COLORS,
  CardTier,
  GEM_COLORS,
  GEM_META,
  KenzCard,
  KenzNoble,
  TokenColor,
} from "@/games/kenz3d/types";

export interface DisposableBucket {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  trackGeo<T extends THREE.BufferGeometry>(g: T): T;
  trackMat<T extends THREE.Material>(m: T): T;
  trackTex<T extends THREE.Texture>(t: T): T;
  dispose(): void;
}

export function createDisposableBucket(): DisposableBucket {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  return {
    geometries,
    materials,
    textures,
    trackGeo<T extends THREE.BufferGeometry>(g: T): T {
      geometries.push(g);
      return g;
    },
    trackMat<T extends THREE.Material>(m: T): T {
      materials.push(m);
      return m;
    },
    trackTex<T extends THREE.Texture>(t: T): T {
      textures.push(t);
      return t;
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      geometries.length = 0;
      materials.length = 0;
      textures.length = 0;
    },
  };
}

export function disposeObjectTree(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        m.dispose();
      });
    } else if (mat) {
      const std = mat as THREE.MeshStandardMaterial;
      if (std.map) std.map.dispose();
      mat.dispose();
    }
  });
}

// World-space table layout constants (shared between art & canvas raycasting/animations)
export const TABLE_LAYOUT = {
  // Gem bank row along the front brass rail
  gemPositions: {
    diamond: new THREE.Vector3(-4.5, 0.22, 3.25),
    sapphire: new THREE.Vector3(-2.7, 0.22, 3.25),
    emerald: new THREE.Vector3(-0.9, 0.22, 3.25),
    ruby: new THREE.Vector3(0.9, 0.22, 3.25),
    onyx: new THREE.Vector3(2.7, 0.22, 3.25),
    gold: new THREE.Vector3(4.5, 0.22, 3.25),
  } as Record<TokenColor, THREE.Vector3>,

  // 3 Market tiers (Tier 3 back, Tier 2 middle, Tier 1 front) x 4 slots
  getCardPosition(tier: CardTier, slotIdx: number): THREE.Vector3 {
    const zByTier: Record<CardTier, number> = {
      3: -2.05,
      2: -0.25,
      1: 1.55,
    };
    const xStart = -3.3;
    const xStep = 2.2;
    return new THREE.Vector3(xStart + slotIdx * xStep, 0.24, zByTier[tier]);
  },

  // Royal Patron medallions along the back golden balcony
  getNoblePosition(index: number, total: number): THREE.Vector3 {
    const spacing = 1.95;
    const startX = -((total - 1) * spacing) / 2;
    return new THREE.Vector3(startX + index * spacing, 0.34, -3.72);
  },

  // Player pouch anchor for flying gem animations
  playerPouchAnchor: new THREE.Vector3(0, 0.65, 5.45),
};

const TIER_COLORS: Record<CardTier, { header: string; accent: string; badge: string; label: string }> = {
  1: { header: "#065f46", accent: "#10b981", badge: "#34d399", label: "I" },
  2: { header: "#92400e", accent: "#f59e0b", badge: "#fbbf24", label: "II" },
  3: { header: "#1e3a8a", accent: "#3b82f6", badge: "#60a5fa", label: "III" },
};

/**
 * Warm lantern-lit Moroccan Souk PMREM environment map for gleaming brass & gems.
 */
export function createSoukEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#130a12");

  // Warm dome glow
  const domeGeo = new THREE.SphereGeometry(28, 24, 16);
  const domeMat = new THREE.MeshBasicMaterial({
    color: "#22111c",
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Golden overhead souk lantern light panels
  const panelGeo = new THREE.PlaneGeometry(8, 8);
  const warmMat = new THREE.MeshBasicMaterial({
    color: "#ffd98a",
    side: THREE.DoubleSide,
  });
  const topPanel = new THREE.Mesh(panelGeo, warmMat);
  topPanel.position.set(0, 14, 2);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  // Emerald & amber side rim reflections
  const sideMat1 = new THREE.MeshBasicMaterial({
    color: "#fbbf24",
    side: THREE.DoubleSide,
  });
  const side1 = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), sideMat1);
  side1.position.set(-14, 6, -4);
  side1.lookAt(0, 0, 0);
  envScene.add(side1);

  const sideMat2 = new THREE.MeshBasicMaterial({
    color: "#34d399",
    side: THREE.DoubleSide,
  });
  const side2 = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), sideMat2);
  side2.position.set(14, 6, 4);
  side2.lookAt(0, 0, 0);
  envScene.add(side2);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  domeGeo.dispose();
  domeMat.dispose();
  panelGeo.dispose();
  warmMat.dispose();
  sideMat1.dispose();
  sideMat2.dispose();
  return rt.texture;
}

/**
 * Procedural deep emerald-burgundy Moroccan velvet cloth texture with subtle golden zellige motifs.
 */
function createVelvetTableTexture(bucket: DisposableBucket): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  // Rich emerald-to-midnight velvet radial gradient
  const grad = ctx.createRadialGradient(512, 512, 80, 512, 512, 620);
  grad.addColorStop(0, "#104037");
  grad.addColorStop(0.55, "#0a2a26");
  grad.addColorStop(1, "#071819");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle woven velvet grain
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    ctx.fillStyle =
      i % 2 === 0 ? "rgba(255,220,150,0.025)" : "rgba(0,0,0,0.06)";
    ctx.fillRect(x, y, 2, 2);
  }

  // Ornate golden Moroccan filigree border lines
  ctx.strokeStyle = "rgba(251, 191, 36, 0.32)";
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 952, 952);
  ctx.strokeStyle = "rgba(251, 191, 36, 0.16)";
  ctx.lineWidth = 2;
  ctx.strokeRect(52, 52, 920, 920);

  // Subtle Moroccan 8-point star watermark in center
  ctx.save();
  ctx.translate(512, 470);
  ctx.strokeStyle = "rgba(251, 191, 36, 0.11)";
  ctx.lineWidth = 3;
  for (let r = 0; r < 2; r++) {
    ctx.rotate((r * Math.PI) / 4);
    ctx.strokeRect(-140, -140, 280, 280);
  }
  ctx.beginPath();
  ctx.arc(0, 0, 198, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Recessed zone dividers (Nobles rail / Market / Gem Bank)
  ctx.strokeStyle = "rgba(251, 191, 36, 0.2)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, 185);
  ctx.lineTo(944, 185);
  ctx.moveTo(80, 775);
  ctx.lineTo(944, 775);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return bucket.trackTex(tex);
}

/**
 * Luxury velvet-and-brass Moroccan Bazaar table with carved wood rim and brass corner ornaments.
 */
export function buildBazaarTable(bucket: DisposableBucket): THREE.Group {
  const group = new THREE.Group();

  const velvetTex = createVelvetTableTexture(bucket);
  const velvetMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      map: velvetTex,
      roughness: 0.86,
      metalness: 0.08,
    })
  );

  // Main velvet tabletop
  const topGeo = bucket.trackGeo(new THREE.BoxGeometry(12.2, 0.34, 9.4));
  const topMesh = new THREE.Mesh(topGeo, velvetMat);
  topMesh.position.set(0, 0, -0.2);
  topMesh.receiveShadow = true;
  group.add(topMesh);

  // Dark carved cedarwood outer frame
  const woodMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#2b160d",
      roughness: 0.55,
      metalness: 0.18,
    })
  );
  const brassMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#eab308",
      roughness: 0.26,
      metalness: 0.86,
    })
  );

  // Frame rails (North, South, West, East)
  const railH = 0.54;
  const railNS = bucket.trackGeo(new THREE.BoxGeometry(13.0, railH, 0.48));
  const railEW = bucket.trackGeo(new THREE.BoxGeometry(0.48, railH, 9.9));

  const north = new THREE.Mesh(railNS, woodMat);
  north.position.set(0, 0.06, -5.05);
  north.receiveShadow = true;
  north.castShadow = true;
  group.add(north);

  const south = new THREE.Mesh(railNS, woodMat);
  south.position.set(0, 0.06, 4.65);
  south.receiveShadow = true;
  south.castShadow = true;
  group.add(south);

  const west = new THREE.Mesh(railEW, woodMat);
  west.position.set(-6.26, 0.06, -0.2);
  west.receiveShadow = true;
  west.castShadow = true;
  group.add(west);

  const east = new THREE.Mesh(railEW, woodMat);
  east.position.set(6.26, 0.06, -0.2);
  east.receiveShadow = true;
  east.castShadow = true;
  group.add(east);

  // Gleaming brass inner trim strips
  const trimNS = bucket.trackGeo(new THREE.BoxGeometry(12.28, 0.06, 0.08));
  const trimEW = bucket.trackGeo(new THREE.BoxGeometry(0.08, 0.06, 9.48));
  [
    [0, 0.21, -4.82, trimNS],
    [0, 0.21, 4.42, trimNS],
    [-6.02, 0.21, -0.2, trimEW],
    [6.02, 0.21, -0.2, trimEW],
  ].forEach(([x, y, z, geo]) => {
    const m = new THREE.Mesh(geo as THREE.BufferGeometry, brassMat);
    m.position.set(x as number, y as number, z as number);
    group.add(m);
  });

  // Brass corner filigree bosses
  const cornerGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 0.14, 8));
  [
    [-6.22, 0.33, -5.0],
    [6.22, 0.33, -5.0],
    [-6.22, 0.33, 4.6],
    [6.22, 0.33, 4.6],
  ].forEach(([x, y, z]) => {
    const boss = new THREE.Mesh(cornerGeo, brassMat);
    boss.position.set(x, y, z);
    boss.castShadow = true;
    group.add(boss);
  });

  // Sculpted brass socket dishes under the 6 gem bank stacks
  const dishGeo = bucket.trackGeo(new THREE.TorusGeometry(0.64, 0.055, 10, 28));
  const feltDishGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.62, 0.64, 0.04, 24));
  const feltDishMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#1b0b12",
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  for (const color of ALL_TOKEN_COLORS) {
    const pos = TABLE_LAYOUT.gemPositions[color];
    const dish = new THREE.Mesh(feltDishGeo, feltDishMat);
    dish.position.set(pos.x, 0.18, pos.z);
    group.add(dish);

    const ring = new THREE.Mesh(dishGeo, brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(pos.x, 0.2, pos.z);
    group.add(ring);
  }

  // Two glowing Moroccan pierced-brass lanterns on the top corners
  group.add(buildSoukLantern(-5.65, 0.35, -4.35, bucket));
  group.add(buildSoukLantern(5.65, 0.35, -4.35, bucket));

  return group;
}

function buildSoukLantern(
  x: number,
  y: number,
  z: number,
  bucket: DisposableBucket
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const brassMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#d97706",
      roughness: 0.3,
      metalness: 0.85,
    })
  );
  const glowMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fef08a",
      emissive: "#f59e0b",
      emissiveIntensity: 2.2,
      roughness: 0.2,
    })
  );

  const base = new THREE.Mesh(
    bucket.trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 0.16, 8)),
    brassMat
  );
  base.position.y = 0.08;
  g.add(base);

  const glass = new THREE.Mesh(
    bucket.trackGeo(new THREE.CylinderGeometry(0.24, 0.22, 0.62, 6)),
    glowMat
  );
  glass.position.y = 0.46;
  g.add(glass);

  const dome = new THREE.Mesh(
    bucket.trackGeo(new THREE.ConeGeometry(0.32, 0.38, 8)),
    brassMat
  );
  dome.position.y = 0.94;
  g.add(dome);

  const finial = new THREE.Mesh(
    bucket.trackGeo(new THREE.SphereGeometry(0.08, 10, 10)),
    brassMat
  );
  finial.position.y = 1.18;
  g.add(finial);

  return g;
}

/**
 * Single weighted luxury gemstone token chip (used for stacks AND flying chip animations).
 */
export function buildSingleGemChip(
  color: TokenColor,
  sharedGeo?: {
    disc: THREE.CylinderGeometry;
    rim: THREE.TorusGeometry;
    gem: THREE.OctahedronGeometry;
  }
): THREE.Group {
  const meta = GEM_META[color];
  const g = new THREE.Group();

  const discGeo = sharedGeo?.disc ?? new THREE.CylinderGeometry(0.52, 0.54, 0.13, 24);
  const rimGeo = sharedGeo?.rim ?? new THREE.TorusGeometry(0.51, 0.036, 8, 24);
  const gemGeo = sharedGeo?.gem ?? new THREE.OctahedronGeometry(0.23, 0);

  const chipBodyColor = color === "gold" ? "#b45309" : color === "diamond" ? "#cbd5e1" : meta.darkHex;
  const bodyMat = new THREE.MeshStandardMaterial({
    color: chipBodyColor,
    roughness: 0.32,
    metalness: color === "gold" ? 0.78 : 0.35,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: color === "gold" ? "#fde047" : "#f59e0b",
    roughness: 0.24,
    metalness: 0.88,
  });
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: meta.hex,
    emissive: meta.hex,
    emissiveIntensity: color === "onyx" ? 0.12 : 0.28,
    roughness: 0.08,
    metalness: color === "gold" ? 0.65 : 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const disc = new THREE.Mesh(discGeo, bodyMat);
  disc.castShadow = true;
  disc.receiveShadow = true;
  g.add(disc);

  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.055;
  g.add(rim);

  const gem = new THREE.Mesh(gemGeo, gemMat);
  gem.scale.set(1.15, 0.62, 1.15);
  gem.position.y = 0.11;
  gem.castShadow = true;
  g.add(gem);

  return g;
}

/**
 * Create a glowing numeric badge plane showing remaining count on top/front of a gem stack.
 */
function createCountBadgeTexture(count: number, selectedQty: number, color: TokenColor): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, 160, 96);
  // Pill background
  ctx.fillStyle = selectedQty > 0 ? "#065f46" : "rgba(15, 23, 42, 0.9)";
  ctx.beginPath();
  ctx.roundRect(10, 10, 140, 76, 36);
  ctx.fill();

  ctx.strokeStyle = selectedQty > 0 ? "#34d399" : GEM_META[color].ringHex;
  ctx.lineWidth = selectedQty > 0 ? 7 : 5;
  ctx.stroke();

  ctx.fillStyle = selectedQty > 0 ? "#fef08a" : "#ffffff";
  ctx.font = "900 44px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(selectedQty > 0 ? `${count} (+${selectedQty})` : `${count}`, 80, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds an entire 3D gem bank stack with selection glow halo and live count badge.
 */
export function buildGemStackGroup(
  color: TokenColor,
  count: number,
  selectedQty: number
): THREE.Group {
  const group = new THREE.Group();
  const pos = TABLE_LAYOUT.gemPositions[color];
  group.position.copy(pos);

  const visualChips = Math.min(count, 7);
  for (let i = 0; i < visualChips; i++) {
    const chip = buildSingleGemChip(color);
    chip.position.set(
      Math.sin(i * 2.1) * 0.025,
      i * 0.145,
      Math.cos(i * 1.7) * 0.025
    );
    chip.rotation.y = i * 0.55;
    group.add(chip);
  }

  // Selection bright emerald-gold halo ring on table
  if (selectedQty > 0) {
    const haloGeo = new THREE.RingGeometry(0.62, 0.82, 32);
    const haloMat = new THREE.MeshBasicMaterial({
      color: "#34d399",
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.02;
    halo.name = "selection_halo";
    group.add(halo);
  }

  // Front angled numeric count plaque
  const badgeTex = createCountBadgeTexture(count, selectedQty, color);
  const badgeMat = new THREE.MeshBasicMaterial({
    map: badgeTex,
    transparent: true,
  });
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.54), badgeMat);
  badge.position.set(0, 0.25, 0.78);
  badge.rotation.x = -Math.PI / 3.4;
  group.add(badge);

  // Invisible generous raycast hit cylinder
  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76, 0.76, 1.35, 16),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.y = 0.55;
  hitMesh.userData = { interactKind: "GEM_BANK", gemColor: color };
  group.add(hitMesh);

  return group;
}

/**
 * Procedural high-contrast CanvasTexture for a 3D Merchant Card slab.
 */
function createMerchantCardTexture(card: KenzCard, isAffordable: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext("2d")!;

  const tierMeta = TIER_COLORS[card.tier];
  const bonusMeta = GEM_META[card.bonus];

  // Rich card body gradient
  const bg = ctx.createLinearGradient(0, 0, 256, 320);
  bg.addColorStop(0, "#1e1b2e");
  bg.addColorStop(0.5, "#151221");
  bg.addColorStop(1, "#0d0b16");
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(0, 0, 256, 320, 20);
  ctx.fill();

  // Header ribbon tinted by tier
  const hdr = ctx.createLinearGradient(0, 0, 256, 86);
  hdr.addColorStop(0, tierMeta.header);
  hdr.addColorStop(1, "#111827");
  ctx.fillStyle = hdr;
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 82, 14);
  ctx.fill();

  // Outer gilded border (pulses bright emerald-gold when affordable)
  ctx.strokeStyle = isAffordable ? "#34d399" : tierMeta.accent;
  ctx.lineWidth = isAffordable ? 10 : 6;
  ctx.beginPath();
  ctx.roundRect(5, 5, 246, 310, 18);
  ctx.stroke();

  // Top-left Prestige Points
  if (card.points > 0) {
    ctx.fillStyle = "#fef08a";
    ctx.font = "900 58px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`${card.points}`, 26, 52);
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.font = "800 24px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(tierMeta.label, 26, 48);
  }

  // Top-right permanent discount gem jewel
  ctx.save();
  ctx.translate(206, 48);
  ctx.fillStyle = bonusMeta.hex;
  ctx.strokeStyle = "#fef08a";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(24, 0);
  ctx.lineTo(0, 26);
  ctx.lineTo(-24, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Specular highlight
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(11, -3);
  ctx.lineTo(0, 2);
  ctx.lineTo(-11, -3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Center Moroccan arch emblem
  ctx.strokeStyle = `${bonusMeta.hex}55`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 152, 42, Math.PI, 0);
  ctx.lineTo(170, 198);
  ctx.lineTo(86, 198);
  ctx.closePath();
  ctx.stroke();

  // Affordable ribbon badge
  if (isAffordable) {
    ctx.fillStyle = "#10b981";
    ctx.beginPath();
    ctx.roundRect(44, 128, 168, 42, 21);
    ctx.fill();
    ctx.fillStyle = "#022c22";
    ctx.font = "900 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("✓ متاحة للشراء", 128, 149);
  }

  // Bottom Cost Gem pills
  const costEntries = GEM_COLORS.filter((c) => (card.cost[c] ?? 0) > 0);
  const pillR = 23;
  const totalW = costEntries.length * 52;
  let startX = 128 - totalW / 2 + 26;
  const pillY = 266;

  costEntries.forEach((c) => {
    const qty = card.cost[c] ?? 0;
    const cm = GEM_META[c];
    ctx.fillStyle = cm.hex;
    ctx.beginPath();
    ctx.arc(startX, pillY, pillR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = cm.textHex;
    ctx.font = "900 28px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${qty}`, startX, pillY + 1);
    startX += 52;
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 3D Merchant Card slab with gleaming metallic bevel and affordable emerald-gold plinth glow.
 */
export function buildMerchantCardMesh(
  card: KenzCard,
  tier: CardTier,
  slotIdx: number,
  isAffordable: boolean
): THREE.Group {
  const group = new THREE.Group();
  const pos = TABLE_LAYOUT.getCardPosition(tier, slotIdx);
  group.position.copy(pos);

  const faceTex = createMerchantCardTexture(card, isAffordable);
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.34,
    metalness: 0.14,
  });
  const sideMat = new THREE.MeshStandardMaterial({
    color: isAffordable ? "#34d399" : "#d97706",
    roughness: 0.25,
    metalness: 0.82,
    emissive: isAffordable ? "#10b981" : "#000000",
    emissiveIntensity: isAffordable ? 0.55 : 0,
  });

  const slabGeo = new THREE.BoxGeometry(1.48, 0.08, 1.56);
  const slab = new THREE.Mesh(slabGeo, [
    sideMat,
    sideMat,
    faceMat, // top face
    sideMat,
    sideMat,
    sideMat,
  ]);
  slab.rotation.x = 0.22; // Slight ergonomic tilt toward player camera
  slab.position.y = 0.14;
  slab.castShadow = true;
  slab.receiveShadow = true;
  slab.userData = { interactKind: "MARKET_CARD", cardId: card.id };
  group.add(slab);

  // Bright emerald-gold under-glow plinth when player can afford this card right now!
  if (isAffordable) {
    const glowGeo = new THREE.PlaneGeometry(1.78, 1.84);
    const glowMat = new THREE.MeshBasicMaterial({
      color: "#34d399",
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.015;
    glow.name = "affordable_glow";
    group.add(glow);
  }

  return group;
}

/**
 * Procedural golden Royal Patron (Noble) medallion texture + 3D easel plaque.
 */
function createNobleTexture(noble: KenzNoble): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 256, 192);
  grad.addColorStop(0, "#78350f");
  grad.addColorStop(0.5, "#451a03");
  grad.addColorStop(1, "#1c0a00");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(0, 0, 256, 192, 22);
  ctx.fill();

  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 180, 18);
  ctx.stroke();

  // Points + Crown
  ctx.fillStyle = "#fef08a";
  ctx.font = "900 54px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`👑 ${noble.points}`, 22, 54);

  // Requirement squares along bottom
  const reqs = GEM_COLORS.filter((c) => (noble.requirement[c] ?? 0) > 0);
  const startX = 128 - (reqs.length * 64) / 2 + 32;
  reqs.forEach((c, idx) => {
    const cm = GEM_META[c];
    const x = startX + idx * 64;
    ctx.fillStyle = cm.hex;
    ctx.beginPath();
    ctx.roundRect(x - 24, 108, 48, 56, 10);
    ctx.fill();
    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = cm.textHex;
    ctx.font = "900 32px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${noble.requirement[c]}`, x, 137);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildNobleMedallionMesh(
  noble: KenzNoble,
  index: number,
  total: number
): THREE.Group {
  const group = new THREE.Group();
  const pos = TABLE_LAYOUT.getNoblePosition(index, total);
  group.position.copy(pos);

  const faceTex = createNobleTexture(noble);
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.3,
    metalness: 0.35,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: "#f59e0b",
    roughness: 0.22,
    metalness: 0.88,
  });

  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 1.08, 0.1),
    [goldMat, goldMat, goldMat, goldMat, faceMat, goldMat]
  );
  plaque.position.y = 0.45;
  plaque.rotation.x = -0.24;
  plaque.castShadow = true;
  group.add(plaque);

  return group;
}

/**
 * FX system: parabolic flying gem chips, golden card-purchase sparkle bursts,
 * expanding brass shockwave rings, and ambient souk dust motes.
 */
interface FlyingChip {
  mesh: THREE.Group;
  start: THREE.Vector3;
  end: THREE.Vector3;
  age: number;
  duration: number;
  arcHeight: number;
}

interface SparkleParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  maxScale: number;
}

export interface KenzFxSystem {
  spawnFlyingGem(color: TokenColor, from: THREE.Vector3, to: THREE.Vector3, delaySec?: number): void;
  spawnPurchaseBurst(pos: THREE.Vector3, colorHex: string, big?: boolean): void;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

export function createKenzFxSystem(scene: THREE.Scene): KenzFxSystem {
  const root = new THREE.Group();
  scene.add(root);

  const flyingChips: FlyingChip[] = [];
  const sparkles: SparkleParticle[] = [];
  const rings: ShockwaveRing[] = [];

  const sparkGeo = new THREE.OctahedronGeometry(0.08, 0);
  const ringGeo = new THREE.RingGeometry(0.45, 0.62, 36);

  // Ambient floating warm souk gold dust motes
  const dustCount = 42;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 14;
    dustPositions[i * 3 + 1] = 0.6 + Math.random() * 4.5;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 10;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: "#fde68a",
    size: 0.08,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  root.add(dustPoints);

  function spawnFlyingGem(
    color: TokenColor,
    from: THREE.Vector3,
    to: THREE.Vector3,
    delaySec = 0
  ) {
    const chip = buildSingleGemChip(color);
    chip.position.copy(from);
    chip.scale.setScalar(0.95);
    root.add(chip);
    flyingChips.push({
      mesh: chip,
      start: from.clone(),
      end: to.clone(),
      age: -delaySec,
      duration: 0.52,
      arcHeight: 1.85 + Math.random() * 0.5,
    });
  }

  function spawnPurchaseBurst(pos: THREE.Vector3, colorHex: string, big = false) {
    // Golden shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: big ? "#fde047" : colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(pos.x, pos.y + 0.16, pos.z);
    root.add(ringMesh);
    rings.push({
      mesh: ringMesh,
      age: 0,
      life: big ? 0.85 : 0.58,
      maxScale: big ? 5.6 : 3.2,
    });

    // Sparkle particles
    const count = big ? 28 : 16;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? "#fef08a" : colorHex,
        transparent: true,
        opacity: 1,
      });
      const m = new THREE.Mesh(sparkGeo, mat);
      m.position.set(pos.x, pos.y + 0.25, pos.z);
      root.add(m);
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const speed = (big ? 2.4 : 1.5) + Math.random() * 1.8;
      sparkles.push({
        mesh: m,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          2.2 + Math.random() * (big ? 2.6 : 1.4),
          Math.sin(angle) * speed
        ),
        age: 0,
        life: 0.55 + Math.random() * 0.35,
      });
    }
  }

  function update(dt: number, elapsed: number) {
    // Drift souk dust gently
    dustPoints.rotation.y = elapsed * 0.03;
    dustPoints.position.y = Math.sin(elapsed * 0.6) * 0.14;

    // Parabolic flying gem chips
    for (let i = flyingChips.length - 1; i >= 0; i--) {
      const fc = flyingChips[i];
      fc.age += dt;
      if (fc.age < 0) {
        fc.mesh.visible = false;
        continue;
      }
      fc.mesh.visible = true;
      const t = Math.min(1, fc.age / fc.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      fc.mesh.position.lerpVectors(fc.start, fc.end, ease);
      fc.mesh.position.y += Math.sin(t * Math.PI) * fc.arcHeight;
      fc.mesh.rotation.y += dt * 9;
      fc.mesh.rotation.x = Math.sin(t * Math.PI) * 0.6;
      if (t >= 1) {
        root.remove(fc.mesh);
        disposeObjectTree(fc.mesh);
        flyingChips.splice(i, 1);
      }
    }

    // Sparkles
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const sp = sparkles[i];
      sp.age += dt;
      const t = sp.age / sp.life;
      if (t >= 1) {
        root.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        sparkles.splice(i, 1);
        continue;
      }
      sp.vel.y -= 6.5 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.y += dt * 7;
      sp.mesh.scale.setScalar(Math.max(0.01, 1 - t));
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    }

    // Shockwave rings
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.age += dt;
      const t = r.age / r.life;
      if (t >= 1) {
        root.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        rings.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(0.5 + ease * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }
  }

  function dispose() {
    flyingChips.forEach((f) => disposeObjectTree(f.mesh));
    sparkles.forEach((s) => (s.mesh.material as THREE.Material).dispose());
    rings.forEach((r) => (r.mesh.material as THREE.Material).dispose());
    sparkGeo.dispose();
    ringGeo.dispose();
    dustGeo.dispose();
    dustMat.dispose();
    scene.remove(root);
  }

  return {
    spawnFlyingGem,
    spawnPurchaseBurst,
    update,
    dispose,
  };
}
