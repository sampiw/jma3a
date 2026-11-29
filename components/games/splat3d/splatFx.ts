/**
 * Splat 3D: Medina Paintball — Zero-GC Pooled VFX System
 *
 * Pre-allocates ALL geometries, materials, InstancedMeshes, and scratch math objects upfront:
 * 1. True Surface-Projected Persistent Paint Splats (2x2 512x512 procedural glossy atlas, FIFO ring buffer)
 * 2. Arcing 3D Paintball Projectiles + Glowing Stretched Trails (max 96)
 * 3. Paint Splash Burst Droplet Particles with gravity & drag (max 320)
 * 4. Paint Bomb Spinning Canister + Expanding Fresnel Splash Shockwave Dome
 * 5. Muzzle Pop Flash Puff + Reused PointLight Decay
 */

import * as THREE from "three";

export type SplatFxTeam = "cyan" | "coral";

export interface SplatProjectileOptions {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  team: SplatFxTeam;
  gravity?: number;
  radius?: number;
  maxLifeSec?: number;
  /** Optional impact stop point; projectile expires cleanly upon reaching or passing it */
  targetX?: number;
  targetY?: number;
  targetZ?: number;
  onExpire?: (x: number, y: number, z: number) => void;
}

export interface SplatPaintBombOptions {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  team: SplatFxTeam;
  gravity?: number;
  fuseSec?: number;
  blastRadius?: number;
  floorY?: number;
  onExplode?: (x: number, y: number, z: number) => void;
}

export interface PaintCoverageRatio {
  cyan: number;
  coral: number;
}

const TEAM_FX_HEX: Record<SplatFxTeam, number> = {
  cyan: 0x00f2fe,
  coral: 0xff4b6e,
};

const TEAM_FX_ALT_HEX: Record<SplatFxTeam, number> = {
  cyan: 0x22d3ee,
  coral: 0xff6b4a,
};

const MAX_PROJECTILES = 96;
const MAX_PARTICLES = 320;
const MAX_BOMBS = 12;
const MAX_SHOCKWAVES = 8;
const MAX_MUZZLE_PUFFS = 16;

interface ProjectileSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  radius: number;
  age: number;
  maxLife: number;
  hasTarget: boolean;
  targetDistSq: number;
  startX: number;
  startY: number;
  startZ: number;
  onExpire?: (x: number, y: number, z: number) => void;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  age: number;
  maxLife: number;
}

interface BombSlot {
  active: boolean;
  mesh: THREE.Group;
  bandMat: THREE.MeshStandardMaterial;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  age: number;
  fuseSec: number;
  blastRadius: number;
  floorY: number;
  team: SplatFxTeam;
  spinX: number;
  spinZ: number;
  onExplode?: (x: number, y: number, z: number) => void;
}

interface ShockwaveSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  age: number;
  duration: number;
  maxRadius: number;
}

interface MuzzlePuffSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxLife: number;
  baseScale: number;
}

// -----------------------------------------------------------------------------
// Procedural 2x2 High-Res (512x512) Glossy Paint Splat Atlas
// -----------------------------------------------------------------------------

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createSplatAtlasTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const size = 512;
  const half = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);

  const drawSplatQuadrant = (qx: number, qy: number, seed: number) => {
    const rand = seededRand(seed);
    const cx = qx * half + half * 0.5;
    const cy = qy * half + half * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.rect(qx * half + 2, qy * half + 2, half - 4, half - 4);
    ctx.clip();

    // Soft paint outer edge halo
    const baseR = half * (0.23 + rand() * 0.04);

    // 1. Central organic undulating blob
    const pts = 22;
    const radii: number[] = [];
    for (let i = 0; i < pts; i++) {
      const wave =
        1 +
        0.22 * Math.sin(i * 2.1 + seed) +
        0.16 * Math.cos(i * 3.7 - seed * 0.5) +
        (rand() - 0.5) * 0.24;
      radii.push(baseR * wave);
    }

    const grad = ctx.createRadialGradient(cx - 8, cy - 8, baseR * 0.1, cx, cy, baseR * 1.45);
    grad.addColorStop(0, "rgba(255, 255, 255, 1.0)");
    grad.addColorStop(0.75, "rgba(242, 245, 255, 0.96)");
    grad.addColorStop(1, "rgba(218, 224, 240, 0.88)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    for (let i = 0; i <= pts; i++) {
      const idx = i % pts;
      const prevIdx = (i - 1 + pts) % pts;
      const ang = (idx / pts) * Math.PI * 2;
      const prevAng = (prevIdx / pts) * Math.PI * 2;
      const midAng = (prevAng + ang) * 0.5 + (ang < prevAng ? Math.PI : 0);
      const r = radii[idx];
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      const cpx = cx + Math.cos(midAng) * ((radii[prevIdx] + r) * 0.52);
      const cpy = cy + Math.sin(midAng) * ((radii[prevIdx] + r) * 0.52);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.quadraticCurveTo(cpx, cpy, px, py);
    }
    ctx.closePath();
    ctx.fill();

    // 2. Radial paint streaks & teardrop lobes
    const lobeCount = 8 + Math.floor(rand() * 5);
    for (let i = 0; i < lobeCount; i++) {
      const ang = (i / lobeCount) * Math.PI * 2 + (rand() - 0.5) * 0.45;
      const len = baseR * (0.85 + rand() * 0.85);
      const tipR = 4.5 + rand() * 8.5;
      const baseW = 6 + rand() * 7;

      const sx = cx + Math.cos(ang) * (baseR * 0.45);
      const sy = cy + Math.sin(ang) * (baseR * 0.45);
      const ex = cx + Math.cos(ang) * (baseR * 0.55 + len);
      const ey = cy + Math.sin(ang) * (baseR * 0.55 + len);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);

      ctx.fillStyle = "rgba(246, 248, 255, 0.96)";
      ctx.beginPath();
      ctx.moveTo(sx + nx * baseW, sy + ny * baseW);
      ctx.quadraticCurveTo(
        (sx + ex) * 0.5 + nx * (baseW * 0.25),
        (sy + ey) * 0.5 + ny * (baseW * 0.25),
        ex + nx * tipR * 0.7,
        ey + ny * tipR * 0.7
      );
      ctx.arc(ex, ey, tipR, ang - Math.PI * 0.5, ang + Math.PI * 0.5);
      ctx.quadraticCurveTo(
        (sx + ex) * 0.5 - nx * (baseW * 0.25),
        (sy + ey) * 0.5 - ny * (baseW * 0.25),
        sx - nx * baseW,
        sy - ny * baseW
      );
      ctx.closePath();
      ctx.fill();
    }

    // 3. Scattered micro-droplets around the perimeter
    const dropCount = 14 + Math.floor(rand() * 10);
    for (let i = 0; i < dropCount; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = baseR * (1.12 + rand() * 0.72);
      const dr = 2.2 + rand() * 5.8;
      const dx = cx + Math.cos(ang) * dist;
      const dy = cy + Math.sin(ang) * dist;

      ctx.fillStyle = "rgba(248, 250, 255, 0.94)";
      ctx.beginPath();
      ctx.ellipse(dx, dy, dr * (1 + rand() * 0.45), dr * 0.85, ang, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Glossy wet paint specular highlight arcs
    ctx.strokeStyle = "rgba(255, 255, 255, 0.82)";
    ctx.lineCap = "round";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx - baseR * 0.14, cy - baseR * 0.14, baseR * 0.52, Math.PI * 1.08, Math.PI * 1.48);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx + baseR * 0.16, cy + baseR * 0.12, baseR * 0.34, Math.PI * 0.1, Math.PI * 0.42);
    ctx.stroke();

    ctx.restore();
  };

  drawSplatQuadrant(0, 0, 101);
  drawSplatQuadrant(1, 0, 207);
  drawSplatQuadrant(0, 1, 319);
  drawSplatQuadrant(1, 1, 433);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createQuadrantPlaneGeometry(quadrantIndex: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(1, 1);
  const col = quadrantIndex & 1;
  const row = quadrantIndex >> 1;
  const u0 = col * 0.5;
  const u1 = u0 + 0.5;
  const v1 = 1 - row * 0.5;
  const v0 = v1 - 0.5;

  const uv = geo.attributes.uv;
  // Standard PlaneGeometry UV order: (0,1), (1,1), (0,0), (1,0)
  uv.setXY(0, u0, v1);
  uv.setXY(1, u1, v1);
  uv.setXY(2, u0, v0);
  uv.setXY(3, u1, v0);
  uv.needsUpdate = true;
  return geo;
}

function createShockwaveDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0x00f2fe) },
      uOpacity: { value: 0.0 },
      uProgress: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uProgress;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec2 vUv;

      void main() {
        if (uOpacity <= 0.005) discard;
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 1.9);
        float splashRing = smoothstep(0.15, 0.85, sin(vUv.y * 12.0 - uProgress * 9.0) * 0.5 + 0.5);
        float alpha = clamp((fresnel * 0.9 + 0.14 * splashRing) * uOpacity, 0.0, 0.92);
        vec3 col = mix(uColor, vec3(1.0), fresnel * 0.45);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

// -----------------------------------------------------------------------------
// Zero-GC Scratch Math Objects
// -----------------------------------------------------------------------------

const _zAxis = new THREE.Vector3(0, 0, 1);
const _yAxis = new THREE.Vector3(0, 1, 0);
const _normal = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _vel = new THREE.Vector3();
const _tangentA = new THREE.Vector3();
const _tangentB = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _spinQuat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _zeroMat4 = new THREE.Matrix4().makeScale(0, 0, 0);
const _color = new THREE.Color();

// -----------------------------------------------------------------------------
// SplatFxManager
// -----------------------------------------------------------------------------

export class SplatFxManager {
  private readonly scene: THREE.Scene;
  private readonly maxDecals: number;
  private readonly perVariantCapacity: number;

  // 1. Surface-Projected Paint Decals (4 atlas variant InstancedMeshes, unified FIFO ring)
  private readonly decalAtlasTex: THREE.CanvasTexture | null;
  private readonly decalMat: THREE.MeshStandardMaterial;
  private readonly decalGeos: THREE.PlaneGeometry[] = [];
  private readonly decalMeshes: THREE.InstancedMesh[] = [];
  private readonly decalTeams: Uint8Array; // 0 = empty, 1 = cyan, 2 = coral
  private decalHead = 0;
  private cyanDecalCount = 0;
  private coralDecalCount = 0;

  // 2. Arcing Paintball Projectiles + Trails
  private readonly projBallGeo: THREE.SphereGeometry;
  private readonly projBallMat: THREE.MeshStandardMaterial;
  private readonly projBallMesh: THREE.InstancedMesh;
  private readonly projTrailGeo: THREE.CylinderGeometry;
  private readonly projTrailMat: THREE.MeshBasicMaterial;
  private readonly projTrailMesh: THREE.InstancedMesh;
  private readonly projectiles: ProjectileSlot[] = [];

  // 3. Paint Splash Burst Particles
  private readonly particleGeo: THREE.IcosahedronGeometry;
  private readonly particleMat: THREE.MeshStandardMaterial;
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particles: ParticleSlot[] = [];
  private particleHead = 0;

  // 4. Paint Bomb Canister Pool + Expanding Fresnel Shockwave Dome Pool
  private readonly bombBodyGeo: THREE.CylinderGeometry;
  private readonly bombCapGeo: THREE.CylinderGeometry;
  private readonly bombBandGeo: THREE.TorusGeometry;
  private readonly bombDarkMat: THREE.MeshStandardMaterial;
  private readonly bombs: BombSlot[] = [];

  private readonly shockGeo: THREE.SphereGeometry;
  private readonly shockwaves: ShockwaveSlot[] = [];

  // 5. Muzzle Pop Flash Puff Pool + Reused PointLight
  private readonly muzzlePuffGeo: THREE.DodecahedronGeometry;
  private readonly muzzlePuffMat: THREE.MeshBasicMaterial;
  private readonly muzzlePuffMesh: THREE.InstancedMesh;
  private readonly muzzlePuffs: MuzzlePuffSlot[] = [];
  private muzzlePuffHead = 0;
  private readonly flashLight: THREE.PointLight;
  private flashLightIntensity = 0;
  private floorSampler: ((x: number, y: number, z: number) => number) | null = null;

  private disposed = false;

  constructor(scene: THREE.Scene, maxDecals = 420) {
    this.scene = scene;
    this.maxDecals = Math.max(16, Math.floor(maxDecals));
    this.perVariantCapacity = Math.ceil(this.maxDecals / 4);
    this.decalTeams = new Uint8Array(this.maxDecals);

    // -------------------------------------------------------------------------
    // 1. Pre-allocate Persistent Surface-Projected Splat Decals
    // -------------------------------------------------------------------------
    this.decalAtlasTex = createSplatAtlasTexture();
    this.decalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.decalAtlasTex,
      transparent: true,
      alphaTest: 0.08,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      roughness: 0.16,
      metalness: 0.08,
      emissive: new THREE.Color(0x202436),
      emissiveIntensity: 0.34,
    });

    for (let v = 0; v < 4; v++) {
      const geo = createQuadrantPlaneGeometry(v);
      const mesh = new THREE.InstancedMesh(geo, this.decalMat, this.perVariantCapacity);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.renderOrder = 2;
      _color.setHex(0xffffff);
      for (let i = 0; i < this.perVariantCapacity; i++) {
        mesh.setMatrixAt(i, _zeroMat4);
        mesh.setColorAt(i, _color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.decalGeos.push(geo);
      this.decalMeshes.push(mesh);
      this.scene.add(mesh);
    }

    // -------------------------------------------------------------------------
    // 2. Pre-allocate Arcing 3D Paintball Projectiles & Glowing Trails
    // -------------------------------------------------------------------------
    this.projBallGeo = new THREE.SphereGeometry(0.088, 10, 8);
    this.projBallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0x282838),
      emissiveIntensity: 0.55,
      roughness: 0.14,
      metalness: 0.12,
    });
    this.projBallMesh = new THREE.InstancedMesh(
      this.projBallGeo,
      this.projBallMat,
      MAX_PROJECTILES
    );
    this.projBallMesh.frustumCulled = false;

    this.projTrailGeo = new THREE.CylinderGeometry(0.036, 0.006, 1.0, 6, 1, true);
    this.projTrailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.projTrailMesh = new THREE.InstancedMesh(
      this.projTrailGeo,
      this.projTrailMat,
      MAX_PROJECTILES
    );
    this.projTrailMesh.frustumCulled = false;

    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this.projBallMesh.setMatrixAt(i, _zeroMat4);
      this.projBallMesh.setColorAt(i, _color);
      this.projTrailMesh.setMatrixAt(i, _zeroMat4);
      this.projTrailMesh.setColorAt(i, _color);
      this.projectiles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 6.5,
        radius: 1,
        age: 0,
        maxLife: 1.5,
        hasTarget: false,
        targetDistSq: Infinity,
        startX: 0,
        startY: 0,
        startZ: 0,
      });
    }
    this.projBallMesh.instanceMatrix.needsUpdate = true;
    this.projTrailMesh.instanceMatrix.needsUpdate = true;
    if (this.projBallMesh.instanceColor) this.projBallMesh.instanceColor.needsUpdate = true;
    if (this.projTrailMesh.instanceColor) this.projTrailMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.projBallMesh);
    this.scene.add(this.projTrailMesh);

    // -------------------------------------------------------------------------
    // 3. Pre-allocate Splash Droplet Particle Pool (320 droplets)
    // -------------------------------------------------------------------------
    this.particleGeo = new THREE.IcosahedronGeometry(0.068, 1);
    this.particleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0x222230),
      emissiveIntensity: 0.45,
      roughness: 0.16,
      metalness: 0.08,
    });
    this.particleMesh = new THREE.InstancedMesh(
      this.particleGeo,
      this.particleMat,
      MAX_PARTICLES
    );
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particleMesh.setMatrixAt(i, _zeroMat4);
      this.particleMesh.setColorAt(i, _color);
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        age: 0,
        maxLife: 0.45,
      });
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // -------------------------------------------------------------------------
    // 4. Pre-allocate Paint Bomb Canisters + Expanding Fresnel Shockwave Domes
    // -------------------------------------------------------------------------
    this.bombBodyGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.28, 12);
    this.bombCapGeo = new THREE.CylinderGeometry(0.075, 0.095, 0.065, 10);
    this.bombBandGeo = new THREE.TorusGeometry(0.115, 0.02, 6, 16);
    this.bombDarkMat = new THREE.MeshStandardMaterial({
      color: 0x161d2b,
      roughness: 0.35,
      metalness: 0.65,
    });

    for (let i = 0; i < MAX_BOMBS; i++) {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(this.bombBodyGeo, this.bombDarkMat);
      grp.add(body);

      const cap = new THREE.Mesh(this.bombCapGeo, this.bombDarkMat);
      cap.position.y = 0.165;
      grp.add(cap);

      const bandMat = new THREE.MeshStandardMaterial({
        color: TEAM_FX_HEX.cyan,
        emissive: TEAM_FX_HEX.cyan,
        emissiveIntensity: 1.5,
        roughness: 0.15,
        metalness: 0.2,
      });
      const bandTop = new THREE.Mesh(this.bombBandGeo, bandMat);
      bandTop.rotation.x = Math.PI / 2;
      bandTop.position.y = 0.055;
      const bandBot = new THREE.Mesh(this.bombBandGeo, bandMat);
      bandBot.rotation.x = Math.PI / 2;
      bandBot.position.y = -0.055;
      grp.add(bandTop, bandBot);

      grp.visible = false;
      this.scene.add(grp);
      this.bombs.push({
        active: false,
        mesh: grp,
        bandMat,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 18,
        age: 0,
        fuseSec: 1.5,
        blastRadius: 5.8,
        floorY: 0,
        team: "cyan",
        spinX: 6,
        spinZ: 4,
      });
    }

    this.shockGeo = new THREE.SphereGeometry(1, 22, 16);
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const mat = createShockwaveDomeMaterial();
      const mesh = new THREE.Mesh(this.shockGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 6;
      this.scene.add(mesh);
      this.shockwaves.push({
        active: false,
        mesh,
        mat,
        age: 0,
        duration: 0.42,
        maxRadius: 5.8,
      });
    }

    // -------------------------------------------------------------------------
    // 5. Pre-allocate Muzzle Pop Puff Pool + Reused Flash PointLight
    // -------------------------------------------------------------------------
    this.muzzlePuffGeo = new THREE.DodecahedronGeometry(0.11, 0);
    this.muzzlePuffMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.muzzlePuffMesh = new THREE.InstancedMesh(
      this.muzzlePuffGeo,
      this.muzzlePuffMat,
      MAX_MUZZLE_PUFFS
    );
    this.muzzlePuffMesh.frustumCulled = false;
    for (let i = 0; i < MAX_MUZZLE_PUFFS; i++) {
      this.muzzlePuffMesh.setMatrixAt(i, _zeroMat4);
      this.muzzlePuffMesh.setColorAt(i, _color);
      this.muzzlePuffs.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxLife: 0.075,
        baseScale: 1,
      });
    }
    this.muzzlePuffMesh.instanceMatrix.needsUpdate = true;
    if (this.muzzlePuffMesh.instanceColor) this.muzzlePuffMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.muzzlePuffMesh);

    this.flashLight = new THREE.PointLight(0x00f2fe, 0, 9.5, 2.0);
    this.flashLight.visible = false;
    this.scene.add(this.flashLight);
  }

  // ---------------------------------------------------------------------------
  // 1. Surface-Projected Paint Splat Decals
  // ---------------------------------------------------------------------------

  /**
   * Projects a glossy organic paint splat decal flush against any surface normal `(nx, ny, nz)`.
   * Writes into a zero-GC FIFO ring buffer of up to `maxDecals` persistent splats.
   */
  public spawnDecal(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    team: SplatFxTeam,
    radius = 0.65
  ): void {
    if (this.disposed) return;

    const slot = this.decalHead;
    this.decalHead = (this.decalHead + 1) % this.maxDecals;

    // Update team coverage counts on FIFO overwrite
    const prev = this.decalTeams[slot];
    if (prev === 1) this.cyanDecalCount--;
    else if (prev === 2) this.coralDecalCount--;

    const nextCode = team === "cyan" ? 1 : 2;
    this.decalTeams[slot] = nextCode;
    if (nextCode === 1) this.cyanDecalCount++;
    else this.coralDecalCount++;

    const variant = slot & 3;
    const instIdx = slot >> 2;
    const mesh = this.decalMeshes[variant];

    _normal.set(nx, ny, nz);
    if (_normal.lengthSq() < 1e-6) _normal.set(0, 1, 0);
    else _normal.normalize();

    // Offset +0.018m along surface normal to eliminate Z-fighting
    _pos.set(x + _normal.x * 0.018, y + _normal.y * 0.018, z + _normal.z * 0.018);

    // Align quad +Z to surface normal, then apply random spin around normal
    _quat.setFromUnitVectors(_zAxis, _normal);
    _spinQuat.setFromAxisAngle(_normal, Math.random() * Math.PI * 2);
    _quat.premultiply(_spinQuat);

    const diameter = Math.max(0.24, radius * 2.0);
    const stretch = 0.9 + Math.random() * 0.22;
    _scale.set(diameter * stretch, diameter / stretch, 1);

    _mat4.compose(_pos, _quat, _scale);
    mesh.setMatrixAt(instIdx, _mat4);
    mesh.instanceMatrix.needsUpdate = true;

    // Subtle per-splat vibrance blend between primary & trim hue
    _color.setHex(TEAM_FX_HEX[team]);
    if (Math.random() < 0.35) {
      _color.lerp(_tmpFxColor.setHex(TEAM_FX_ALT_HEX[team]), 0.35);
    }
    mesh.setColorAt(instIdx, _color);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  public clearDecals(): void {
    if (this.disposed) return;
    this.decalHead = 0;
    this.cyanDecalCount = 0;
    this.coralDecalCount = 0;
    this.decalTeams.fill(0);
    for (let v = 0; v < 4; v++) {
      const mesh = this.decalMeshes[v];
      for (let i = 0; i < this.perVariantCapacity; i++) {
        mesh.setMatrixAt(i, _zeroMat4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /**
   * Returns current team paint coverage ratio (`0..1`) across active arena decals.
   */
  public getPaintCoverage(): PaintCoverageRatio {
    const total = this.cyanDecalCount + this.coralDecalCount;
    if (total <= 0) return { cyan: 0, coral: 0 };
    return {
      cyan: this.cyanDecalCount / total,
      coral: this.coralDecalCount / total,
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Arcing 3D Paintball Projectiles + Trails
  // ---------------------------------------------------------------------------

  public spawnProjectile(opts: SplatProjectileOptions): number {
    if (this.disposed) return -1;

    // Pick first inactive slot, or recycle oldest
    let idx = -1;
    let oldestAge = -1;
    let oldestIdx = 0;
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      if (!this.projectiles[i].active) {
        idx = i;
        break;
      }
      if (this.projectiles[i].age > oldestAge) {
        oldestAge = this.projectiles[i].age;
        oldestIdx = i;
      }
    }
    if (idx === -1) idx = oldestIdx;

    const p = this.projectiles[idx];
    p.active = true;
    p.x = opts.x;
    p.y = opts.y;
    p.z = opts.z;
    p.startX = opts.x;
    p.startY = opts.y;
    p.startZ = opts.z;
    p.vx = opts.vx;
    p.vy = opts.vy;
    p.vz = opts.vz;
    p.gravity = opts.gravity ?? 6.5;
    p.radius = opts.radius ?? 1.0;
    p.age = 0;
    p.maxLife = opts.maxLifeSec ?? 1.4;
    p.onExpire = opts.onExpire;

    if (
      opts.targetX !== undefined &&
      opts.targetY !== undefined &&
      opts.targetZ !== undefined
    ) {
      const dx = opts.targetX - opts.x;
      const dy = opts.targetY - opts.y;
      const dz = opts.targetZ - opts.z;
      p.hasTarget = true;
      p.targetDistSq = dx * dx + dy * dy + dz * dz;
    } else {
      p.hasTarget = false;
      p.targetDistSq = Infinity;
    }

    _color.setHex(TEAM_FX_HEX[opts.team]);
    this.projBallMesh.setColorAt(idx, _color);
    this.projTrailMesh.setColorAt(idx, _color);
    if (this.projBallMesh.instanceColor) this.projBallMesh.instanceColor.needsUpdate = true;
    if (this.projTrailMesh.instanceColor) this.projTrailMesh.instanceColor.needsUpdate = true;

    return idx;
  }

  // ---------------------------------------------------------------------------
  // 3. Paint Splash Burst Particles
  // ---------------------------------------------------------------------------

  public spawnSplash(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    team: SplatFxTeam,
    count = 12,
    speed = 6.5
  ): void {
    if (this.disposed) return;

    _normal.set(nx, ny, nz);
    if (_normal.lengthSq() < 1e-6) _normal.set(0, 1, 0);
    else _normal.normalize();

    // Construct orthonormal tangent basis around hit normal
    if (Math.abs(_normal.y) < 0.92) {
      _tangentA.crossVectors(_yAxis, _normal).normalize();
    } else {
      _tangentA.crossVectors(_zAxis, _normal).normalize();
    }
    _tangentB.crossVectors(_normal, _tangentA).normalize();

    const clampedCount = Math.min(64, Math.max(1, Math.floor(count)));
    _color.setHex(TEAM_FX_HEX[team]);

    for (let i = 0; i < clampedCount; i++) {
      const slot = this.particleHead;
      this.particleHead = (this.particleHead + 1) % MAX_PARTICLES;
      const p = this.particles[slot];

      const phi = Math.random() * Math.PI * 2;
      const spread = 0.25 + Math.random() * 0.85;
      const outBias = 0.45 + Math.random() * 0.75;
      const spd = speed * (0.45 + Math.random() * 0.85);

      const cx = Math.cos(phi) * spread;
      const cy = Math.sin(phi) * spread;
      const vx = (_normal.x * outBias + _tangentA.x * cx + _tangentB.x * cy) * spd;
      const vy =
        (_normal.y * outBias + _tangentA.y * cx + _tangentB.y * cy) * spd +
        1.2 +
        Math.random() * 1.8;
      const vz = (_normal.z * outBias + _tangentA.z * cx + _tangentB.z * cy) * spd;

      p.active = true;
      p.x = x + _normal.x * 0.04;
      p.y = y + _normal.y * 0.04;
      p.z = z + _normal.z * 0.04;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.size = 0.55 + Math.random() * 1.15;
      p.age = 0;
      p.maxLife = 0.3 + Math.random() * 0.34;

      if (i % 3 === 0) {
        _tmpFxColor.setHex(TEAM_FX_ALT_HEX[team]);
        this.particleMesh.setColorAt(slot, _tmpFxColor);
      } else {
        this.particleMesh.setColorAt(slot, _color);
      }
    }

    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Paint Bomb Canister + Splash Shockwave Explosion
  // ---------------------------------------------------------------------------

  public spawnPaintBomb(opts: SplatPaintBombOptions): number {
    if (this.disposed) return -1;

    let idx = this.bombs.findIndex((b) => !b.active);
    if (idx === -1) idx = 0;
    const b = this.bombs[idx];

    b.active = true;
    b.x = opts.x;
    b.y = opts.y;
    b.z = opts.z;
    b.vx = opts.vx;
    b.vy = opts.vy;
    b.vz = opts.vz;
    b.gravity = opts.gravity ?? 18;
    b.age = 0;
    b.fuseSec = opts.fuseSec ?? 1.55;
    b.blastRadius = opts.blastRadius ?? 5.8;
    b.floorY = opts.floorY ?? 0.12;
    b.team = opts.team;
    b.spinX = 7 + Math.random() * 4;
    b.spinZ = 5 + Math.random() * 4;
    b.onExplode = opts.onExplode;

    const hex = TEAM_FX_HEX[opts.team];
    b.bandMat.color.setHex(hex);
    b.bandMat.emissive.setHex(hex);
    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.rotation.set(0, 0, 0);
    b.mesh.visible = true;

    return idx;
  }

  /**
   * Triggers a full paint-bomb splash detonation: Fresnel shockwave dome,
   * huge droplet burst, ring of glossy surface splats, and team light pulse.
   */
  public spawnPaintBombExplosion(
    x: number,
    y: number,
    z: number,
    team: SplatFxTeam,
    radius = 5.8,
    splatCount = 9
  ): void {
    if (this.disposed) return;

    // 1. Expanding Fresnel Shockwave Dome
    let swIdx = this.shockwaves.findIndex((s) => !s.active);
    if (swIdx === -1) swIdx = 0;
    const sw = this.shockwaves[swIdx];
    sw.active = true;
    sw.age = 0;
    sw.duration = 0.44;
    sw.maxRadius = radius;
    sw.mat.uniforms.uColor.value.setHex(TEAM_FX_HEX[team]);
    sw.mat.uniforms.uOpacity.value = 0.95;
    sw.mat.uniforms.uProgress.value = 0;
    sw.mesh.position.set(x, Math.max(0.08, y), z);
    sw.mesh.scale.setScalar(0.4);
    sw.mesh.visible = true;

    // 2. Massive Paint Droplet Burst
    this.spawnSplash(x, Math.max(0.25, y), z, 0, 1, 0, team, 42, 11.5);

    // 3. Ring of Persistent Surface Splats on Ground / Rooftop Surface
    const centerFloorY = this.floorSampler
      ? this.floorSampler(x, y + 0.5, z)
      : Math.max(0, y - 0.15);
    this.spawnDecal(x, centerFloorY, z, 0, 1, 0, team, Math.min(2.1, radius * 0.36));
    const ringCount = Math.max(0, Math.min(14, splatCount - 1));
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / Math.max(1, ringCount)) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const dist = radius * (0.28 + Math.random() * 0.48);
      const sx = x + Math.cos(ang) * dist;
      const sz = z + Math.sin(ang) * dist;
      const sy = this.floorSampler ? this.floorSampler(sx, y + 0.6, sz) : centerFloorY;
      this.spawnDecal(
        sx,
        sy,
        sz,
        0,
        1,
        0,
        team,
        0.75 + Math.random() * 0.65
      );
    }

    // 4. Reused Flash Light Pulse
    this.flashLight.color.setHex(TEAM_FX_HEX[team]);
    this.flashLight.position.set(x, y + 0.9, z);
    this.flashLight.distance = Math.max(12, radius * 2.4);
    this.flashLightIntensity = 9.0;
    this.flashLight.intensity = 9.0;
    this.flashLight.visible = true;
  }

  /**
   * Registers an active-map floor height sampler so paint bombs & rooftop explosions
   * bounce and splat cleanly on elevated roofs, balconies, and multi-story interiors.
   */
  public setFloorSampler(sampler: ((x: number, y: number, z: number) => number) | null): void {
    this.floorSampler = sampler;
  }

  /**
   * Triggers a crisp upward sparkle & ring burst when a unit launches off a bounce pad.
   */
  public spawnBounceBurst(x: number, y: number, z: number, colorHex = 0xffd166): void {
    if (this.disposed) return;

    // Expanding low ring shockwave
    let swIdx = this.shockwaves.findIndex((s) => !s.active);
    if (swIdx === -1) swIdx = 0;
    const sw = this.shockwaves[swIdx];
    sw.active = true;
    sw.age = 0;
    sw.duration = 0.34;
    sw.maxRadius = 2.6;
    sw.mat.uniforms.uColor.value.setHex(colorHex);
    sw.mat.uniforms.uOpacity.value = 0.85;
    sw.mat.uniforms.uProgress.value = 0;
    sw.mesh.position.set(x, y + 0.15, z);
    sw.mesh.scale.setScalar(0.35);
    sw.mesh.visible = true;

    // Upward golden/cyan sparkle droplets
    _color.setHex(colorHex);
    for (let i = 0; i < 16; i++) {
      const slot = this.particleHead;
      this.particleHead = (this.particleHead + 1) % MAX_PARTICLES;
      const p = this.particles[slot];
      const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.25;
      const radSpd = 1.6 + Math.random() * 2.4;
      p.active = true;
      p.x = x + Math.cos(ang) * 0.55;
      p.y = y + 0.18;
      p.z = z + Math.sin(ang) * 0.55;
      p.vx = Math.cos(ang) * radSpd;
      p.vy = 5.5 + Math.random() * 4.5;
      p.vz = Math.sin(ang) * radSpd;
      p.size = 0.65 + Math.random() * 0.85;
      p.age = 0;
      p.maxLife = 0.38 + Math.random() * 0.28;
      this.particleMesh.setColorAt(slot, _color);
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Muzzle Pop Flash Puff + Reused Light
  // ---------------------------------------------------------------------------

  public spawnMuzzleFlash(
    x: number,
    y: number,
    z: number,
    team: SplatFxTeam,
    dirX = 0,
    dirY = 0,
    dirZ = 1
  ): void {
    if (this.disposed) return;

    const slot = this.muzzlePuffHead;
    this.muzzlePuffHead = (this.muzzlePuffHead + 1) % MAX_MUZZLE_PUFFS;
    const puff = this.muzzlePuffs[slot];
    puff.active = true;
    puff.x = x;
    puff.y = y;
    puff.z = z;
    puff.vx = dirX * 2.8;
    puff.vy = dirY * 2.8 + 0.35;
    puff.vz = dirZ * 2.8;
    puff.age = 0;
    puff.maxLife = 0.075;
    puff.baseScale = 0.85 + Math.random() * 0.4;

    _color.setHex(TEAM_FX_HEX[team]);
    this.muzzlePuffMesh.setColorAt(slot, _color);
    if (this.muzzlePuffMesh.instanceColor) {
      this.muzzlePuffMesh.instanceColor.needsUpdate = true;
    }

    // Brief reused point light flash
    this.flashLight.color.setHex(TEAM_FX_HEX[team]);
    this.flashLight.position.set(x, y, z);
    this.flashLight.distance = 7.5;
    this.flashLightIntensity = Math.max(this.flashLightIntensity, 3.8);
    this.flashLight.intensity = this.flashLightIntensity;
    this.flashLight.visible = true;
  }

  // ---------------------------------------------------------------------------
  // Per-Frame Zero-GC Update
  // ---------------------------------------------------------------------------

  public update(dt: number, _nowMs?: number): void {
    if (this.disposed) return;
    const step = Math.min(0.05, Math.max(0.0005, dt));

    // 1. Update Paintball Projectiles & Trails
    let projDirty = false;
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;
      projDirty = true;

      p.age += step;
      p.vy -= p.gravity * step;
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.z += p.vz * step;

      let expired = p.age >= p.maxLife || p.y < -2;
      if (!expired && p.hasTarget) {
        const dx = p.x - p.startX;
        const dy = p.y - p.startY;
        const dz = p.z - p.startZ;
        if (dx * dx + dy * dy + dz * dz >= p.targetDistSq) {
          expired = true;
        }
      }

      if (expired) {
        p.active = false;
        this.projBallMesh.setMatrixAt(i, _zeroMat4);
        this.projTrailMesh.setMatrixAt(i, _zeroMat4);
        if (p.onExpire) {
          const cb = p.onExpire;
          p.onExpire = undefined;
          cb(p.x, p.y, p.z);
        }
        continue;
      }

      // Paintball sphere transform
      _pos.set(p.x, p.y, p.z);
      _quat.identity();
      _scale.setScalar(p.radius);
      _mat4.compose(_pos, _quat, _scale);
      this.projBallMesh.setMatrixAt(i, _mat4);

      // Stretched glowing trail oriented backward along velocity
      _vel.set(p.vx, p.vy, p.vz);
      const speed = _vel.length();
      if (speed > 0.1) {
        _vel.divideScalar(speed);
        const trailLen = Math.min(2.6, Math.max(0.32, speed * 0.036));
        _pos.set(
          p.x - _vel.x * trailLen * 0.5,
          p.y - _vel.y * trailLen * 0.5,
          p.z - _vel.z * trailLen * 0.5
        );
        _quat.setFromUnitVectors(_yAxis, _vel);
        _scale.set(p.radius, trailLen, p.radius);
        _mat4.compose(_pos, _quat, _scale);
        this.projTrailMesh.setMatrixAt(i, _mat4);
      } else {
        this.projTrailMesh.setMatrixAt(i, _zeroMat4);
      }
    }
    if (projDirty) {
      this.projBallMesh.instanceMatrix.needsUpdate = true;
      this.projTrailMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Update Splash Droplet Particles
    let partDirty = false;
    const drag = Math.exp(-2.8 * step);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      partDirty = true;

      p.age += step;
      if (p.age >= p.maxLife) {
        p.active = false;
        this.particleMesh.setMatrixAt(i, _zeroMat4);
        continue;
      }

      p.vx *= drag;
      p.vz *= drag;
      p.vy = p.vy * drag - 17.5 * step;
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.z += p.vz * step;

      if (p.y < 0.03) {
        p.y = 0.03;
        p.vy = Math.abs(p.vy) * 0.25;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }

      const lifeRatio = 1 - p.age / p.maxLife;
      const s = p.size * lifeRatio;
      _pos.set(p.x, p.y, p.z);
      _quat.identity();
      _scale.set(s, s * (0.85 + Math.min(0.65, Math.abs(p.vy) * 0.06)), s);
      _mat4.compose(_pos, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
    }
    if (partDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Update Spinning Paint Bombs
    for (let i = 0; i < MAX_BOMBS; i++) {
      const b = this.bombs[i];
      if (!b.active) continue;

      b.age += step;
      b.vy -= b.gravity * step;
      b.x += b.vx * step;
      b.y += b.vy * step;
      b.z += b.vz * step;

      // Ground / rooftop bounce using active map floor sampler when available
      const surfaceY = this.floorSampler
        ? Math.max(b.floorY, this.floorSampler(b.x, b.y + 0.35, b.z) + 0.12)
        : b.floorY;
      if (b.y <= surfaceY) {
        b.y = surfaceY;
        b.vy = Math.abs(b.vy) * 0.42;
        b.vx *= 0.72;
        b.vz *= 0.72;
      }

      b.mesh.position.set(b.x, b.y, b.z);
      b.mesh.rotation.x += b.spinX * step;
      b.mesh.rotation.z += b.spinZ * step;
      // Pulsing emissive warning near fuse detonation
      const pulse = 1.2 + Math.sin(b.age * 24) * 0.6;
      b.bandMat.emissiveIntensity = pulse;

      if (b.age >= b.fuseSec) {
        b.active = false;
        b.mesh.visible = false;
        this.spawnPaintBombExplosion(b.x, b.y, b.z, b.team, b.blastRadius);
        if (b.onExplode) {
          const cb = b.onExplode;
          b.onExplode = undefined;
          cb(b.x, b.y, b.z);
        }
      }
    }

    // 4. Update Expanding Fresnel Splash Shockwave Domes
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;

      sw.age += step;
      const t = sw.age / sw.duration;
      if (t >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }

      const easeOut = 1 - Math.pow(1 - t, 3);
      const r = 0.45 + (sw.maxRadius - 0.45) * easeOut;
      sw.mesh.scale.set(r, r * 0.78, r);
      sw.mat.uniforms.uProgress.value = t;
      sw.mat.uniforms.uOpacity.value = (1 - t) * (1 - t) * 0.92;
    }

    // 5. Update Muzzle Pop Puffs & Flash Light Decay
    let puffDirty = false;
    for (let i = 0; i < MAX_MUZZLE_PUFFS; i++) {
      const puff = this.muzzlePuffs[i];
      if (!puff.active) continue;
      puffDirty = true;

      puff.age += step;
      if (puff.age >= puff.maxLife) {
        puff.active = false;
        this.muzzlePuffMesh.setMatrixAt(i, _zeroMat4);
        continue;
      }

      puff.x += puff.vx * step;
      puff.y += puff.vy * step;
      puff.z += puff.vz * step;

      const t = puff.age / puff.maxLife;
      const s = puff.baseScale * (t < 0.3 ? 0.6 + t * 2.5 : (1 - t) * 1.65);
      _pos.set(puff.x, puff.y, puff.z);
      _quat.setFromAxisAngle(_yAxis, puff.age * 18);
      _scale.setScalar(Math.max(0.01, s));
      _mat4.compose(_pos, _quat, _scale);
      this.muzzlePuffMesh.setMatrixAt(i, _mat4);
    }
    if (puffDirty) {
      this.muzzlePuffMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.flashLightIntensity > 0.02) {
      this.flashLightIntensity *= Math.exp(-26 * step);
      this.flashLight.intensity = this.flashLightIntensity;
      if (this.flashLightIntensity <= 0.05) {
        this.flashLightIntensity = 0;
        this.flashLight.intensity = 0;
        this.flashLight.visible = false;
      }
    }
  }

  /**
   * Resets all transient VFX and persistent decals (ideal for round/match reset).
   */
  public clearAll(): void {
    if (this.disposed) return;
    this.clearDecals();

    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this.projectiles[i].active = false;
      this.projectiles[i].onExpire = undefined;
      this.projBallMesh.setMatrixAt(i, _zeroMat4);
      this.projTrailMesh.setMatrixAt(i, _zeroMat4);
    }
    this.projBallMesh.instanceMatrix.needsUpdate = true;
    this.projTrailMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles[i].active = false;
      this.particleMesh.setMatrixAt(i, _zeroMat4);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_BOMBS; i++) {
      this.bombs[i].active = false;
      this.bombs[i].onExplode = undefined;
      this.bombs[i].mesh.visible = false;
    }

    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      this.shockwaves[i].active = false;
      this.shockwaves[i].mesh.visible = false;
    }

    for (let i = 0; i < MAX_MUZZLE_PUFFS; i++) {
      this.muzzlePuffs[i].active = false;
      this.muzzlePuffMesh.setMatrixAt(i, _zeroMat4);
    }
    this.muzzlePuffMesh.instanceMatrix.needsUpdate = true;

    this.flashLightIntensity = 0;
    this.flashLight.intensity = 0;
    this.flashLight.visible = false;
  }

  /**
   * Cleanly disposes every GPU geometry, material, texture, and light resource.
   */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    for (let v = 0; v < this.decalMeshes.length; v++) {
      this.scene.remove(this.decalMeshes[v]);
      this.decalMeshes[v].dispose();
      this.decalGeos[v].dispose();
    }
    this.decalMat.dispose();
    if (this.decalAtlasTex) this.decalAtlasTex.dispose();

    this.scene.remove(this.projBallMesh);
    this.projBallMesh.dispose();
    this.projBallGeo.dispose();
    this.projBallMat.dispose();

    this.scene.remove(this.projTrailMesh);
    this.projTrailMesh.dispose();
    this.projTrailGeo.dispose();
    this.projTrailMat.dispose();

    this.scene.remove(this.particleMesh);
    this.particleMesh.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();

    for (const b of this.bombs) {
      this.scene.remove(b.mesh);
      b.bandMat.dispose();
    }
    this.bombBodyGeo.dispose();
    this.bombCapGeo.dispose();
    this.bombBandGeo.dispose();
    this.bombDarkMat.dispose();

    for (const sw of this.shockwaves) {
      this.scene.remove(sw.mesh);
      sw.mat.dispose();
    }
    this.shockGeo.dispose();

    this.scene.remove(this.muzzlePuffMesh);
    this.muzzlePuffMesh.dispose();
    this.muzzlePuffGeo.dispose();
    this.muzzlePuffMat.dispose();

    this.scene.remove(this.flashLight);
    this.flashLight.dispose();
  }
}

const _tmpFxColor = new THREE.Color();
