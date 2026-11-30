/**
 * Splat 3D: Casablanca Boulevard & Derb Alleys — Iconic Casablanca 3D Props
 *
 * Builds all 10 Casablanca-specific street & shop props (`palm_tree`, `street_lamp`,
 * `traffic_light`, `dumpster`, `cafe_awning`, `delivery_van`, `street_mural`,
 * `clock_tower_top`, `cyber_booth`, `barber_pole`) with zero-GC per-frame animations
 * (swaying palms, cycling traffic lights, spinning barber poles, ticking clock hands!).
 */

import * as THREE from "three";
import {
  AnimatedPropHooks,
  PropDescriptor,
  ResourceTracker,
} from "./grandDistrictProps";

function hashStr(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures for Casablanca Special Props
// ---------------------------------------------------------------------------

function createStripedAwningTexture(
  tracker: ResourceTracker,
  stripeHexA: string,
  stripeHexB: string
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 256;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const stripes = 8;
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeHexA : stripeHexB;
    ctx.fillRect(i * sw, 0, sw, h);
  }
  // Subtle fabric weave & bottom trim
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.fillRect(0, h - 14, w, 14);
  ctx.fillStyle = "#fbbf24";
  ctx.fillRect(0, h - 18, w, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tracker.trackTex(tex);
}

function createBarberPoleTexture(tracker: ResourceTracker): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 128;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-0.55);
  for (let y = -h * 1.5; y < h * 1.5; y += 64) {
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(-w * 1.5, y, w * 3, 20);
    ctx.fillStyle = "#0ea5e9";
    ctx.fillRect(-w * 1.5, y + 32, w * 3, 20);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tracker.trackTex(tex);
}

function createClockFaceTexture(tracker: ResourceTracker): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.45;

  // Warm illuminated vintage ivory clock dial
  const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
  grad.addColorStop(0, "#fffbeb");
  grad.addColorStop(0.85, "#fde68a");
  grad.addColorStop(1, "#d97706");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 8;
  ctx.stroke();

  // 12 Moroccan/Art-Deco hour ticks
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const isMajor = i % 3 === 0;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = isMajor ? 7 : 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * (r * (isMajor ? 0.68 : 0.78)), cy + Math.sin(ang) * (r * (isMajor ? 0.68 : 0.78)));
    ctx.lineTo(cx + Math.cos(ang) * (r * 0.9), cy + Math.sin(ang) * (r * 0.9));
    ctx.stroke();
  }

  // Center brass boss
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tracker.trackTex(tex);
}

function createCyberScreenTexture(tracker: ResourceTracker): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 256;
  const h = 192;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#071426";
  ctx.fillRect(0, 0, w, h);

  // Nostalgic retro Moroccan cyber cafe desktop / FPS game window
  ctx.fillStyle = "#0ea5e9";
  ctx.fillRect(0, 0, w, 26);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 16px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("CYBER DERB - 2DH / 15 MIN", w / 2, 13);

  // Mini paintball crosshair graphic on screen
  ctx.strokeStyle = "#00f2fe";
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 42, w - 40, 108);
  ctx.beginPath();
  ctx.arc(w / 2, 96, 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ff4b6e";
  ctx.beginPath();
  ctx.arc(w / 2, 96, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#34d399";
  ctx.font = "800 18px 'Segoe UI', Tahoma, Arial, sans-serif";
  ctx.fillText("SPLAT 3D LAN PARTY!", w / 2, 170);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tracker.trackTex(tex);
}

function createFallbackMuralTexture(tracker: ResourceTracker): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#0284c7");
  grad.addColorStop(0.5, "#f43f5e");
  grad.addColorStop(1, "#f59e0b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Geometric Casablanca sun & waves
  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.42, 68, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#0f172a";
  ctx.font = "900 54px 'Segoe UI', Tahoma, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("كازابلانكا 🎨", w / 2, h * 0.65);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tracker.trackTex(tex);
}

// ---------------------------------------------------------------------------
// Set of Casablanca-Specific Prop Kinds (so base props can skip them)
// ---------------------------------------------------------------------------

export const CASABLANCA_PROP_KINDS = new Set<string>([
  "palm_tree",
  "street_lamp",
  "traffic_light",
  "dumpster",
  "cafe_awning",
  "delivery_van",
  "street_mural",
  "clock_tower_top",
  "cyber_booth",
  "barber_pole",
]);

export interface CasablancaPropBuildOptions {
  muralTexture?: THREE.Texture | null;
  sidewalkTileTexture?: THREE.Texture | null;
  darkIronMat: THREE.MeshStandardMaterial;
  goldTrimMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  neonCyanMat: THREE.MeshStandardMaterial;
  neonCoralMat: THREE.MeshStandardMaterial;
  neonGoldMat: THREE.MeshStandardMaterial;
}

export function buildCasablancaSpecialProps(
  root: THREE.Group,
  props: PropDescriptor[],
  tracker: ResourceTracker,
  opts: CasablancaPropBuildOptions
): AnimatedPropHooks {
  const swayingPalms: Array<{ crown: THREE.Object3D; phase: number }> = [];
  const barberCyls: THREE.Object3D[] = [];
  const clockHands: Array<{ minute: THREE.Object3D; hour: THREE.Object3D }> = [];
  const trafficHeads: Array<{
    redMat: THREE.MeshStandardMaterial;
    amberMat: THREE.MeshStandardMaterial;
    greenMat: THREE.MeshStandardMaterial;
    phase: number;
  }> = [];

  // Shared Casablanca materials
  const palmTrunkMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c5436, roughness: 0.9, metalness: 0.04 })
  );
  const palmFrondMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x228b4e,
      roughness: 0.65,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );
  const planterMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4e4cb,
      map: opts.sidewalkTileTexture ?? null,
      roughness: 0.72,
    })
  );
  const lampGlobeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: 0xffb347,
      emissiveIntensity: 2.1,
      roughness: 0.15,
    })
  );
  const whitePaintMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.34, metalness: 0.2 })
  );
  const vanStripeBlueMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.32, metalness: 0.25 })
  );
  const glassMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.14,
      metalness: 0.78,
      emissive: 0x0c1b2e,
      emissiveIntensity: 0.3,
    })
  );
  const tireMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88 })
  );
  const greenTileRoofMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.32,
      metalness: 0.22,
      emissive: 0x064e3b,
      emissiveIntensity: 0.18,
    })
  );
  const artDecoStoneMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf5e8d2,
      roughness: 0.65,
      metalness: 0.08,
    })
  );

  const awningRedMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createStripedAwningTexture(tracker, "#dc2626", "#fef3c7"),
      roughness: 0.78,
      side: THREE.DoubleSide,
    })
  );
  const awningTealMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createStripedAwningTexture(tracker, "#0284c7", "#fef3c7"),
      roughness: 0.78,
      side: THREE.DoubleSide,
    })
  );
  const barberMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createBarberPoleTexture(tracker),
      emissive: 0x222638,
      emissiveIntensity: 0.45,
      roughness: 0.18,
    })
  );
  const clockFaceMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createClockFaceTexture(tracker),
      emissive: 0xfff0c2,
      emissiveMap: createClockFaceTexture(tracker),
      emissiveIntensity: 0.85,
      roughness: 0.25,
    })
  );
  const cyberScreenMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createCyberScreenTexture(tracker),
      emissive: 0x8be9fd,
      emissiveMap: createCyberScreenTexture(tracker),
      emissiveIntensity: 1.15,
      roughness: 0.2,
    })
  );
  const muralTex = opts.muralTexture ?? createFallbackMuralTexture(tracker);
  const muralMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: muralTex,
      emissive: 0x1c1928,
      emissiveIntensity: 0.22,
      roughness: 0.62,
      side: THREE.DoubleSide,
    })
  );

  // Shared primitive geometries for instancing / reuse
  const palmSegGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.24, 0.3, 1.25, 8));
  const palmFrondGeo = tracker.trackGeo(new THREE.BoxGeometry(0.46, 0.04, 2.85));

  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!CASABLANCA_PROP_KINDS.has(p.kind)) continue;

    const hSeed = hashStr(p.id || `casa_${i}`);
    const g = new THREE.Group();
    g.name = p.id;
    g.position.set(p.x, p.y, p.z);
    if (p.rotY) g.rotation.y = p.rotY;
    const sc = p.scale ?? 1;

    switch (p.kind) {
      case "palm_tree": {
        // Iconic Casablanca Boulevard Palm Tree!
        const planterW = (p.colliderW ?? 1.25) * sc;
        const planterGeo = tracker.trackGeo(new THREE.BoxGeometry(planterW, 0.52, planterW));
        const planter = new THREE.Mesh(planterGeo, planterMat);
        planter.position.y = 0.26;
        planter.castShadow = true;
        planter.receiveShadow = true;
        g.add(planter);

        // Curved segmented trunk (6 segments ~7.2m tall)
        const segs = 6;
        const leanX = ((hSeed % 7) - 3) * 0.04;
        const leanZ = (((hSeed >> 3) % 7) - 3) * 0.04;
        let topX = 0;
        let topY = 0.5;
        let topZ = 0;
        for (let s = 0; s < segs; s++) {
          const t = s / segs;
          const seg = new THREE.Mesh(palmSegGeo, palmTrunkMat);
          const taper = 1 - t * 0.32;
          seg.scale.set(taper * sc, sc, taper * sc);
          seg.position.set(topX + leanX * s * 0.5, topY + 0.58 * sc, topZ + leanZ * s * 0.5);
          seg.rotation.z = -leanX * 0.22;
          seg.rotation.x = leanZ * 0.22;
          seg.castShadow = true;
          g.add(seg);
          topX += leanX * 0.55;
          topY += 1.15 * sc;
          topZ += leanZ * 0.55;
        }

        // Lush radiating palm crown (sways gently in Atlantic breeze!)
        const crown = new THREE.Group();
        crown.position.set(topX, topY, topZ);
        const frondCount = 9;
        for (let f = 0; f < frondCount; f++) {
          const ang = (f / frondCount) * Math.PI * 2 + (hSeed % 5) * 0.12;
          const pivot = new THREE.Group();
          pivot.rotation.y = ang;
          const frond1 = new THREE.Mesh(palmFrondGeo, palmFrondMat);
          frond1.position.set(0, 0.12, 1.35 * sc);
          frond1.rotation.x = 0.22 + (f % 2) * 0.14;
          frond1.scale.setScalar(sc);
          frond1.castShadow = true;
          pivot.add(frond1);

          const tip = new THREE.Mesh(palmFrondGeo, palmFrondMat);
          tip.position.set(0, -0.32 * sc, 2.85 * sc);
          tip.rotation.x = 0.65;
          tip.scale.set(0.68 * sc, sc, 0.65 * sc);
          pivot.add(tip);
          crown.add(pivot);
        }
        g.add(crown);
        swayingPalms.push({ crown, phase: (hSeed % 60) * 0.11 });
        break;
      }

      case "street_lamp": {
        // Vintage Casablanca boulevard double-globe wrought-iron streetlamp
        const poleH = 5.4 * sc;
        const baseGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.18 * sc, 0.28 * sc, 0.9 * sc, 8));
        const base = new THREE.Mesh(baseGeo, opts.darkIronMat);
        base.position.y = 0.45 * sc;
        g.add(base);

        const poleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.07 * sc, 0.12 * sc, poleH, 8));
        const pole = new THREE.Mesh(poleGeo, opts.darkIronMat);
        pole.position.y = poleH * 0.5;
        pole.castShadow = true;
        g.add(pole);

        // Crossbar + 2 warm glowing vintage glass globes
        const armGeo = tracker.trackGeo(new THREE.BoxGeometry(1.45 * sc, 0.08 * sc, 0.08 * sc));
        const arm = new THREE.Mesh(armGeo, opts.darkIronMat);
        arm.position.y = poleH - 0.15 * sc;
        g.add(arm);

        const globeGeo = tracker.trackGeo(new THREE.SphereGeometry(0.24 * sc, 10, 8));
        for (const sx of [-0.66 * sc, 0.66 * sc]) {
          const globe = new THREE.Mesh(globeGeo, lampGlobeMat);
          globe.position.set(sx, poleH + 0.08 * sc, 0);
          g.add(globe);
        }
        break;
      }

      case "traffic_light": {
        // Casablanca boulevard cantilevered traffic signal with animated lights!
        const poleH = 5.2 * sc;
        const poleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.09 * sc, 0.13 * sc, poleH, 8));
        const pole = new THREE.Mesh(poleGeo, opts.darkIronMat);
        pole.position.y = poleH * 0.5;
        pole.castShadow = true;
        g.add(pole);

        const armGeo = tracker.trackGeo(new THREE.BoxGeometry(2.2 * sc, 0.12 * sc, 0.12 * sc));
        const arm = new THREE.Mesh(armGeo, opts.darkIronMat);
        arm.position.set(1.0 * sc, poleH - 0.2 * sc, 0);
        g.add(arm);

        const headBoxGeo = tracker.trackGeo(new THREE.BoxGeometry(0.42 * sc, 1.15 * sc, 0.36 * sc));
        const headBox = new THREE.Mesh(headBoxGeo, opts.darkIronMat);
        headBox.position.set(1.85 * sc, poleH - 0.65 * sc, 0);
        g.add(headBox);

        const redMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.0 })
        );
        const amberMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.2 })
        );
        const greenMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.2 })
        );

        const lensGeo = tracker.trackGeo(new THREE.CircleGeometry(0.12 * sc, 10));
        const addPair = (ly: number, mat: THREE.MeshStandardMaterial) => {
          for (const fz of [-0.19 * sc, 0.19 * sc]) {
            const lens = new THREE.Mesh(lensGeo, mat);
            lens.position.set(1.85 * sc, ly, fz);
            if (fz < 0) lens.rotation.y = Math.PI;
            g.add(lens);
          }
        };
        addPair(poleH - 0.34 * sc, redMat);
        addPair(poleH - 0.65 * sc, amberMat);
        addPair(poleH - 0.96 * sc, greenMat);

        trafficHeads.push({ redMat, amberMat, greenMat, phase: (hSeed % 12) * 1.1 });
        break;
      }

      case "dumpster": {
        // Gritty Moroccan Derb alley metal dumpster (exact collider cover!)
        const w = p.colliderW ?? 2.2 * sc;
        const h = p.colliderH ?? 1.2 * sc;
        const d = p.colliderD ?? 1.2 * sc;
        const dumpMat = tracker.trackMat(
          new THREE.MeshStandardMaterial({
            color: p.colorHex ? new THREE.Color(p.colorHex) : 0x15803d,
            roughness: 0.62,
            metalness: 0.35,
          })
        );
        const bodyH = h * 0.78;
        const bodyGeo = tracker.trackGeo(new THREE.BoxGeometry(w * 0.94, bodyH, d * 0.92));
        const body = new THREE.Mesh(bodyGeo, dumpMat);
        body.position.y = bodyH * 0.5 + 0.14;
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        // Dark plastic hinged lid
        const lidGeo = tracker.trackGeo(new THREE.BoxGeometry(w * 0.98, 0.14, d * 0.96));
        const lid = new THREE.Mesh(lidGeo, opts.darkIronMat);
        lid.position.y = bodyH + 0.2;
        lid.rotation.x = 0.04;
        lid.castShadow = true;
        g.add(lid);

        // 4 chunky wheels underneath
        const wheelGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 8));
        for (const sx of [-w * 0.38, w * 0.38]) {
          for (const sz of [-d * 0.35, d * 0.35]) {
            const wh = new THREE.Mesh(wheelGeo, tireMat);
            wh.rotation.z = Math.PI / 2;
            wh.position.set(sx, 0.11, sz);
            g.add(wh);
          }
        }
        break;
      }

      case "cafe_awning": {
        // Striped Casablanca Café shopfront canopy!
        const aw = (p.colliderW ?? 4.6) * sc;
        const ad = (p.colliderD ?? 2.2) * sc;
        const aMat = p.teamTint === "cyan" || (hSeed % 2 === 0 && p.teamTint !== "coral")
          ? awningTealMat
          : awningRedMat;

        const slopeGeo = tracker.trackGeo(new THREE.BoxGeometry(aw, 0.08, ad));
        const slope = new THREE.Mesh(slopeGeo, aMat);
        slope.rotation.x = 0.26;
        slope.castShadow = true;
        slope.receiveShadow = true;
        g.add(slope);

        // Vertical valance front flap
        const flapGeo = tracker.trackGeo(new THREE.BoxGeometry(aw, 0.34, 0.05));
        const flap = new THREE.Mesh(flapGeo, aMat);
        flap.position.set(0, -ad * 0.14 - 0.15, ad * 0.48);
        g.add(flap);

        // Diagonal iron support rods
        const rodGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.03, 0.03, ad * 0.9, 6));
        for (const sx of [-aw * 0.45, aw * 0.45]) {
          const rod = new THREE.Mesh(rodGeo, opts.darkIronMat);
          rod.position.set(sx, -0.38, 0);
          rod.rotation.x = Math.PI / 2 - 0.35;
          g.add(rod);
        }
        break;
      }

      case "delivery_van": {
        // Retro Moroccan white/blue Casablanca utility delivery van!
        const rawW = p.colliderW ?? 4.4 * sc;
        const rawH = p.colliderH ?? 2.15 * sc;
        const rawD = p.colliderD ?? 2.0 * sc;
        const longAlongX = rawW > rawD;
        const vw = longAlongX ? rawD : rawW;
        const vd = longAlongX ? rawW : rawD;
        const vh = rawH;

        const vanRoot = new THREE.Group();
        if (longAlongX) vanRoot.rotation.y = Math.PI / 2;
        g.add(vanRoot);

        const bodyH = vh * 0.78;
        const cargoGeo = tracker.trackGeo(new THREE.BoxGeometry(vw * 0.94, bodyH, vd * 0.66));
        const cargo = new THREE.Mesh(cargoGeo, whitePaintMat);
        cargo.position.set(0, bodyH * 0.5 + 0.3, -vd * 0.15);
        cargo.castShadow = true;
        cargo.receiveShadow = true;
        vanRoot.add(cargo);

        const stripeGeo = tracker.trackGeo(new THREE.BoxGeometry(vw * 0.96, 0.24, vd * 0.64));
        const stripe = new THREE.Mesh(
          stripeGeo,
          p.teamTint === "coral" ? opts.neonCoralMat : vanStripeBlueMat
        );
        stripe.position.set(0, bodyH * 0.45 + 0.3, -vd * 0.15);
        vanRoot.add(stripe);

        // Front cab
        const cabH = bodyH * 0.88;
        const cabGeo = tracker.trackGeo(new THREE.BoxGeometry(vw * 0.9, cabH, vd * 0.3));
        const cab = new THREE.Mesh(cabGeo, whitePaintMat);
        cab.position.set(0, cabH * 0.5 + 0.3, vd * 0.33);
        cab.castShadow = true;
        vanRoot.add(cab);

        const windGeo = tracker.trackGeo(new THREE.BoxGeometry(vw * 0.84, cabH * 0.42, vd * 0.22));
        const wind = new THREE.Mesh(windGeo, glassMat);
        wind.position.set(0, cabH * 0.68 + 0.3, vd * 0.37);
        vanRoot.add(wind);

        // Headlights & taillights
        const hlGeo = tracker.trackGeo(new THREE.BoxGeometry(0.24, 0.14, 0.06));
        for (const sx of [-vw * 0.34, vw * 0.34]) {
          const hl = new THREE.Mesh(hlGeo, opts.neonGoldMat);
          hl.position.set(sx, 0.65, vd * 0.49);
          vanRoot.add(hl);
          const tl = new THREE.Mesh(hlGeo, opts.neonCoralMat);
          tl.position.set(sx, 0.65, -vd * 0.49);
          vanRoot.add(tl);
        }

        // 4 chunky wheels
        const wheelGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12));
        for (const sx of [-vw * 0.46, vw * 0.46]) {
          for (const sz of [-vd * 0.3, vd * 0.3]) {
            const wh = new THREE.Mesh(wheelGeo, tireMat);
            wh.rotation.z = Math.PI / 2;
            wh.position.set(sx, 0.34, sz);
            wh.castShadow = true;
            vanRoot.add(wh);
          }
        }
        break;
      }

      case "street_mural": {
        // Large colorful Casablanca Street-Art Mural panel!
        const mw = 4.6 * sc;
        const mh = 2.6 * sc;
        const frameGeo = tracker.trackGeo(new THREE.BoxGeometry(mw + 0.16, mh + 0.16, 0.08));
        const frame = new THREE.Mesh(frameGeo, opts.darkIronMat);
        g.add(frame);

        const artGeo = tracker.trackGeo(new THREE.PlaneGeometry(mw, mh));
        const artFront = new THREE.Mesh(artGeo, muralMat);
        artFront.position.z = 0.05;
        g.add(artFront);

        const artBack = new THREE.Mesh(artGeo, muralMat);
        artBack.position.z = -0.05;
        artBack.rotation.y = Math.PI;
        g.add(artBack);
        break;
      }

      case "clock_tower_top": {
        // Iconic Casablanca Place des Nations Unies Clock Tower Top!!
        const w = (p.colliderW ?? 2.8) * sc;
        const h = (p.colliderH ?? 6.2) * sc;

        // Art-Deco carved square clock turret shaft
        const shaftH = h * 0.66;
        const shaftGeo = tracker.trackGeo(new THREE.BoxGeometry(w, shaftH, w));
        const shaft = new THREE.Mesh(shaftGeo, artDecoStoneMat);
        shaft.position.y = shaftH * 0.5;
        shaft.castShadow = true;
        shaft.receiveShadow = true;
        g.add(shaft);

        // Decorative cornice band
        const cornGeo = tracker.trackGeo(new THREE.BoxGeometry(w + 0.36, 0.28, w + 0.36));
        const corn = new THREE.Mesh(cornGeo, opts.goldTrimMat);
        corn.position.y = shaftH + 0.12;
        g.add(corn);

        // 4 Glowing Illuminated Vintage Clock Faces + Animated Hands!
        const faceR = w * 0.36;
        const faceGeo = tracker.trackGeo(new THREE.CircleGeometry(faceR, 20));
        const minGeo = tracker.trackGeo(new THREE.BoxGeometry(0.05, faceR * 0.72, 0.03));
        const hrGeo = tracker.trackGeo(new THREE.BoxGeometry(0.07, faceR * 0.48, 0.03));

        const dirs: Array<[number, number, number]> = [
          [0, w * 0.5 + 0.04, 0],
          [0, -(w * 0.5 + 0.04), Math.PI],
          [w * 0.5 + 0.04, 0, Math.PI / 2],
          [-(w * 0.5 + 0.04), 0, -Math.PI / 2],
        ];
        for (const [fx, fz, rot] of dirs) {
          const dialGrp = new THREE.Group();
          dialGrp.position.set(fx, shaftH * 0.68, fz);
          dialGrp.rotation.y = rot;

          const dial = new THREE.Mesh(faceGeo, clockFaceMat);
          dialGrp.add(dial);

          const minPivot = new THREE.Group();
          minPivot.position.z = 0.03;
          const minHand = new THREE.Mesh(minGeo, opts.darkIronMat);
          minHand.position.y = faceR * 0.28;
          minPivot.add(minHand);
          dialGrp.add(minPivot);

          const hrPivot = new THREE.Group();
          hrPivot.position.z = 0.045;
          const hrHand = new THREE.Mesh(hrGeo, opts.darkIronMat);
          hrHand.position.y = faceR * 0.18;
          hrPivot.add(hrHand);
          dialGrp.add(hrPivot);

          clockHands.push({ minute: minPivot, hour: hrPivot });
          g.add(dialGrp);
        }

        // Emerald-green glazed Moroccan tiled pyramid roof + golden crescent spire
        const roofH = h * 0.32;
        const roofGeo = tracker.trackGeo(new THREE.ConeGeometry(w * 0.78, roofH, 4));
        const roof = new THREE.Mesh(roofGeo, greenTileRoofMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = shaftH + 0.24 + roofH * 0.5;
        roof.castShadow = true;
        g.add(roof);

        const spireGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.04, 0.07, 1.35, 8));
        const spire = new THREE.Mesh(spireGeo, opts.goldTrimMat);
        spire.position.y = shaftH + roofH + 0.85;
        g.add(spire);
        break;
      }

      case "cyber_booth": {
        // Nostalgic Moroccan "سيبير الدرب 2DH" Internet Cafe Computer Desk!
        const w = (p.colliderW ?? 1.8) * sc;
        const h = (p.colliderH ?? 1.15) * sc;
        const d = (p.colliderD ?? 0.9) * sc;

        // Desk & wooden privacy dividers
        const deskGeo = tracker.trackGeo(new THREE.BoxGeometry(w, 0.08, d));
        const desk = new THREE.Mesh(deskGeo, opts.woodMat);
        desk.position.y = 0.76 * sc;
        desk.castShadow = true;
        desk.receiveShadow = true;
        g.add(desk);

        const sideGeo = tracker.trackGeo(new THREE.BoxGeometry(0.08, h * 1.15, d));
        for (const sx of [-w * 0.48, 0, w * 0.48]) {
          const panel = new THREE.Mesh(sideGeo, opts.woodMat);
          panel.position.set(sx, h * 0.58, 0);
          panel.castShadow = true;
          g.add(panel);
        }

        // 2 glowing retro computer monitors!
        const monGeo = tracker.trackGeo(new THREE.BoxGeometry(0.56 * sc, 0.42 * sc, 0.26 * sc));
        for (const mx of [-w * 0.24, w * 0.24]) {
          const mon = new THREE.Mesh(monGeo, [
            opts.darkIronMat,
            opts.darkIronMat,
            opts.darkIronMat,
            opts.darkIronMat,
            cyberScreenMat,
            opts.darkIronMat,
          ]);
          mon.position.set(mx, 0.76 * sc + 0.26 * sc, -d * 0.14);
          g.add(mon);
        }

        // Molded blue plastic cyber-cafe chairs
        const seatGeo = tracker.trackGeo(new THREE.BoxGeometry(0.42 * sc, 0.06, 0.42 * sc));
        const backGeo = tracker.trackGeo(new THREE.BoxGeometry(0.42 * sc, 0.44 * sc, 0.06));
        for (const cx of [-w * 0.24, w * 0.24]) {
          const seat = new THREE.Mesh(seatGeo, vanStripeBlueMat);
          seat.position.set(cx, 0.46 * sc, d * 0.58);
          g.add(seat);
          const back = new THREE.Mesh(backGeo, vanStripeBlueMat);
          back.position.set(cx, 0.68 * sc, d * 0.78);
          g.add(back);
        }
        break;
      }

      case "barber_pole": {
        // Spinning illuminated Red-White-Blue Moroccan Barbershop Pole!
        const poleH = 1.35 * sc;
        const cylGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.14 * sc, 0.14 * sc, poleH, 14));
        const cyl = new THREE.Mesh(cylGeo, barberMat);
        cyl.position.y = poleH * 0.5;
        g.add(cyl);
        barberCyls.push(cyl);

        const capGeo = tracker.trackGeo(new THREE.SphereGeometry(0.17 * sc, 10, 8));
        const botCap = new THREE.Mesh(capGeo, opts.goldTrimMat);
        botCap.position.y = 0.02;
        const topCap = new THREE.Mesh(capGeo, opts.goldTrimMat);
        topCap.position.y = poleH;
        g.add(botCap, topCap);
        break;
      }
    }

    root.add(g);
  }

  return {
    update: (dt: number, elapsedSec: number) => {
      // Gentle Atlantic sunset breeze swaying Casablanca palm crowns
      for (let i = 0; i < swayingPalms.length; i++) {
        const sp = swayingPalms[i];
        sp.crown.rotation.z = Math.sin(elapsedSec * 1.45 + sp.phase) * 0.055;
        sp.crown.rotation.x = Math.cos(elapsedSec * 1.15 + sp.phase) * 0.04;
      }

      // Spinning barbershop poles!
      for (let i = 0; i < barberCyls.length; i++) {
        barberCyls[i].rotation.y += dt * 3.8;
      }

      // Ticking Place des Nations Clock Tower hands
      for (let i = 0; i < clockHands.length; i++) {
        clockHands[i].minute.rotation.z = -elapsedSec * 0.45;
        clockHands[i].hour.rotation.z = -elapsedSec * 0.04 - 0.8;
      }

      // Animated Red -> Green -> Amber Casablanca traffic lights
      for (let i = 0; i < trafficHeads.length; i++) {
        const th = trafficHeads[i];
        const cycle = (elapsedSec + th.phase) % 9.0;
        const isGreen = cycle < 4.2;
        const isAmber = cycle >= 4.2 && cycle < 5.6;
        const isRed = cycle >= 5.6;
        th.greenMat.emissiveIntensity = isGreen ? 2.4 : 0.12;
        th.amberMat.emissiveIntensity = isAmber ? 2.4 : 0.12;
        th.redMat.emissiveIntensity = isRed ? 2.4 : 0.12;
      }
    },
  };
}
