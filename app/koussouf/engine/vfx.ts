import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshBasicNodeMaterial,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  SphereGeometry,
  Vector3,
  type UniformNode,
} from 'three/webgpu';
import {
  abs,
  clamp,
  cos,
  dot,
  exp,
  float,
  length,
  max,
  min,
  mix,
  mx_fractal_noise_float,
  normalize,
  normalView,
  positionViewDirection,
  pow,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import type { Vec3Like } from './types';

const SLASH_POOL_SIZE = 10;
const RING_POOL_SIZE = 16;
const FLASH_POOL_SIZE = 12;
const BLINK_POOL_SIZE = 10;
const EMBER_WAVE_POOL_SIZE = 6;
const FISSURE_POOL_SIZE = 28;
const SPEAR_POOL_SIZE = 18;
const CATACLYSM_POOL_SIZE = 2;
const SPARK_POOL_SIZE = 160;

const UP = new Vector3(0, 1, 0);

interface SlashSlot {
  active: boolean;
  age: number;
  duration: number;
  comboIndex: number;
  yaw: number;
  root: Group;
  primaryMesh: Mesh;
  coreMesh: Mesh;
  crossMesh: Mesh;
  uProgress: UniformNode<'float', number>;
  uColor: UniformNode<'vec3', Vector3>;
  uAlpha: UniformNode<'float', number>;
  matOuter: MeshBasicNodeMaterial;
  matCore: MeshBasicNodeMaterial;
}

interface RingSlot {
  active: boolean;
  age: number;
  duration: number;
  startRadius: number;
  endRadius: number;
  mesh: Mesh;
  uColor: UniformNode<'vec3', Vector3>;
  uAlpha: UniformNode<'float', number>;
  mat: MeshBasicNodeMaterial;
}

interface FlashSlot {
  active: boolean;
  age: number;
  duration: number;
  maxScale: number;
  isDeflect: boolean;
  root: Group;
  coreMat: MeshBasicMaterial;
  flareMat: MeshBasicNodeMaterial;
  uColor: UniformNode<'vec3', Vector3>;
  uAlpha: UniformNode<'float', number>;
}

interface BlinkSlot {
  active: boolean;
  age: number;
  duration: number;
  root: Group;
  ringA: Mesh;
  ringB: Mesh;
  veilMesh: Mesh;
  uProgress: UniformNode<'float', number>;
  uColor: UniformNode<'vec3', Vector3>;
  mat: MeshBasicNodeMaterial;
  ringMat: MeshBasicMaterial;
}

interface FissureSlot {
  active: boolean;
  age: number;
  duration: number;
  mesh: Mesh;
  uColor: UniformNode<'vec3', Vector3>;
  uAlpha: UniformNode<'float', number>;
  mat: MeshBasicNodeMaterial;
}

interface EmberWaveSlot {
  active: boolean;
  age: number;
  duration: number;
  yaw: number;
  dirX: number;
  dirZ: number;
  fissureTimer: number;
  sparkTimer: number;
  colorHex: number;
  root: Group;
  uProgress: UniformNode<'float', number>;
  uColor: UniformNode<'vec3', Vector3>;
  matOuter: MeshBasicNodeMaterial;
  matCore: MeshBasicNodeMaterial;
}

interface SpearSlot {
  active: boolean;
  age: number;
  duration: number;
  startPos: Vector3;
  targetPos: Vector3;
  controlPos: Vector3;
  prevPos: Vector3;
  colorHex: number;
  root: Group;
  uColor: UniformNode<'vec3', Vector3>;
  matShaft: MeshBasicMaterial;
  matTrail: MeshBasicNodeMaterial;
}

interface CataclysmSlot {
  active: boolean;
  age: number;
  duration: number;
  center: Vector3;
  colorHex: number;
  detonated: boolean;
  root: Group;
  sigilMesh: Mesh;
  domeMesh: Mesh;
  pillars: Group[];
  uProgress: UniformNode<'float', number>;
  uColor: UniformNode<'vec3', Vector3>;
  uAlpha: UniformNode<'float', number>;
  uDomeAlpha: UniformNode<'float', number>;
  sigilMat: MeshBasicNodeMaterial;
  pillarMat: MeshBasicNodeMaterial;
  pillarCoreMat: MeshBasicMaterial;
  domeMat: MeshBasicNodeMaterial;
}

interface SparkSlot {
  active: boolean;
  age: number;
  duration: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  size: number;
  r: number;
  g: number;
  b: number;
}

/**
 * Builds a curved 3D ribbon arc with true polar UVs (u = sweep 0..1, v = inner..outer 0..1)
 * and subtle parabolic blade-cup curvature so slashes read dramatically from every angle.
 */
function createSlashArcGeometry(
  innerR: number,
  outerR: number,
  arcAngle: number,
  segments = 28,
  cupHeight = 0.24,
): BufferGeometry {
  const vertCount = (segments + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const startAngle = -arcAngle * 0.5;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const angle = startAngle + u * arcAngle;
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    // Slight arc lift at center for 3D depth
    const archY = Math.sin(u * Math.PI) * cupHeight;

    const vi = i * 2;
    // Inner edge (v = 0)
    positions[vi * 3] = s * innerR;
    positions[vi * 3 + 1] = archY * 0.35;
    positions[vi * 3 + 2] = c * innerR;
    uvs[vi * 2] = u;
    uvs[vi * 2 + 1] = 0;

    // Outer edge (v = 1)
    positions[(vi + 1) * 3] = s * outerR;
    positions[(vi + 1) * 3 + 1] = archY;
    positions[(vi + 1) * 3 + 2] = c * outerR;
    uvs[(vi + 1) * 2] = u;
    uvs[(vi + 1) * 2 + 1] = 1;

    if (i < segments) {
      const a = vi;
      const b = vi + 1;
      const d = vi + 2;
      const e = vi + 3;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('uv', new BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a vertical curved fire prow wall for Qaws Al-Nar (Ember Arc Wave).
 */
function createWaveWallGeometry(
  radius: number,
  height: number,
  arcAngle: number,
  segments = 24,
): BufferGeometry {
  const vertCount = (segments + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const startAngle = -arcAngle * 0.5;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const angle = startAngle + u * arcAngle;
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    const crest = Math.sin(u * Math.PI);
    const topH = height * (0.35 + crest * 0.65);

    const vi = i * 2;
    // Bottom edge along floor
    positions[vi * 3] = s * radius;
    positions[vi * 3 + 1] = 0.04;
    positions[vi * 3 + 2] = (c - 1) * radius;
    uvs[vi * 2] = u;
    uvs[vi * 2 + 1] = 0;

    // Swept-back flaring fiery crest
    positions[(vi + 1) * 3] = s * (radius + 0.38);
    positions[(vi + 1) * 3 + 1] = topH;
    positions[(vi + 1) * 3 + 2] = (c - 1) * (radius + 0.38) - 0.55;
    uvs[(vi + 1) * 2] = u;
    uvs[(vi + 1) * 2 + 1] = 1;

    if (i < segments) {
      const a = vi;
      const b = vi + 1;
      const d = vi + 2;
      const e = vi + 3;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('uv', new BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class KoussoufVfx {
  private readonly scene: Scene;
  private readonly root = new Group();
  private readonly uTime = uniform(0.0);

  // Shared geometries
  private readonly slashOuterGeo: BufferGeometry;
  private readonly slashCoreGeo: BufferGeometry;
  private readonly ringGeo: RingGeometry;
  private readonly flashCoreGeo: IcosahedronGeometry;
  private readonly flareQuadGeo: PlaneGeometry;
  private readonly blinkVeilGeo: CylinderGeometry;
  private readonly blinkRingGeo: RingGeometry;
  private readonly emberWallOuterGeo: BufferGeometry;
  private readonly emberWallCoreGeo: BufferGeometry;
  private readonly fissureGeo: PlaneGeometry;
  private readonly spearShaftGeo: CylinderGeometry;
  private readonly spearTipGeo: ConeGeometry;
  private readonly spearGuardGeo: CylinderGeometry;
  private readonly spearTrailGeo: PlaneGeometry;
  private readonly sigilGeo: PlaneGeometry;
  private readonly pillarOuterGeo: CylinderGeometry;
  private readonly pillarCoreGeo: CylinderGeometry;
  private readonly domeGeo: SphereGeometry;
  private readonly sparkGeo: OctahedronGeometry;

  // Pools
  private readonly slashPool: SlashSlot[] = [];
  private readonly ringPool: RingSlot[] = [];
  private readonly flashPool: FlashSlot[] = [];
  private readonly blinkPool: BlinkSlot[] = [];
  private readonly emberWavePool: EmberWaveSlot[] = [];
  private readonly fissurePool: FissureSlot[] = [];
  private readonly spearPool: SpearSlot[] = [];
  private readonly cataclysmPool: CataclysmSlot[] = [];

  private readonly sparkPool: SparkSlot[] = [];
  private readonly sparkMesh: InstancedMesh;
  private readonly sparkMat: MeshBasicMaterial;
  private sparkCursor = 0;

  // Scratch math objects (zero per-frame GC!)
  private readonly tmpColor = new Color();
  private readonly tmpVecA = new Vector3();
  private readonly tmpVecB = new Vector3();
  private readonly tmpQuat = new Quaternion();
  private readonly dummy = new Object3D();

  constructor(scene: Scene) {
    this.scene = scene;
    this.root.name = 'KoussoufVfxRoot';
    this.scene.add(this.root);

    // Shared geometries
    this.slashOuterGeo = createSlashArcGeometry(1.05, 3.55, Math.PI * 1.28, 30, 0.28);
    this.slashCoreGeo = createSlashArcGeometry(2.35, 3.35, Math.PI * 1.18, 28, 0.26);
    this.ringGeo = new RingGeometry(0.62, 1.0, 36);
    this.ringGeo.rotateX(-Math.PI * 0.5);
    this.flashCoreGeo = new IcosahedronGeometry(0.45, 1);
    this.flareQuadGeo = new PlaneGeometry(3.2, 3.2);
    this.blinkVeilGeo = new CylinderGeometry(0.32, 0.78, 2.25, 16, 1, true);
    this.blinkVeilGeo.translate(0, 1.12, 0);
    this.blinkRingGeo = new RingGeometry(0.68, 0.92, 24);
    this.blinkRingGeo.rotateX(-Math.PI * 0.5);
    this.emberWallOuterGeo = createWaveWallGeometry(3.6, 2.55, Math.PI * 0.78, 24);
    this.emberWallCoreGeo = createWaveWallGeometry(3.48, 1.7, Math.PI * 0.72, 20);
    this.fissureGeo = new PlaneGeometry(2.6, 3.4);
    this.fissureGeo.rotateX(-Math.PI * 0.5);

    // Sculpted 3D Moroccan Celestial Spear geometry (aligned along +Z forward)
    this.spearShaftGeo = new CylinderGeometry(0.036, 0.022, 1.75, 6);
    this.spearShaftGeo.rotateX(Math.PI * 0.5);
    this.spearTipGeo = new ConeGeometry(0.095, 0.62, 4);
    this.spearTipGeo.rotateX(Math.PI * 0.5);
    this.spearTipGeo.translate(0, 0, 1.12);
    this.spearGuardGeo = new CylinderGeometry(0.24, 0.24, 0.06, 8);
    this.spearGuardGeo.rotateX(Math.PI * 0.5);
    this.spearGuardGeo.translate(0, 0, 0.58);
    this.spearTrailGeo = new PlaneGeometry(0.48, 3.6);
    this.spearTrailGeo.rotateX(Math.PI * 0.5);
    this.spearTrailGeo.translate(0, 0, -2.05);

    this.sigilGeo = new PlaneGeometry(2, 2);
    this.sigilGeo.rotateX(-Math.PI * 0.5);
    this.pillarOuterGeo = new CylinderGeometry(1.15, 0.85, 22, 16, 1, true);
    this.pillarOuterGeo.translate(0, 11, 0);
    this.pillarCoreGeo = new CylinderGeometry(0.42, 0.34, 22, 10);
    this.pillarCoreGeo.translate(0, 11, 0);
    this.domeGeo = new SphereGeometry(1, 24, 16);

    // Single-draw-call InstancedMesh spark streaks (160 needles!)
    this.sparkGeo = new OctahedronGeometry(0.5, 0);
    this.sparkMat = new MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new InstancedMesh(this.sparkGeo, this.sparkMat, SPARK_POOL_SIZE);
    this.sparkMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.renderOrder = 8;
    this.root.add(this.sparkMesh);

    this.initPools();
  }

  private initPools(): void {
    // 1. Slash wave pool
    for (let i = 0; i < SLASH_POOL_SIZE; i++) {
      const uProgress = uniform(0.0);
      const uColor = uniform(new Vector3(1.8, 0.95, 0.22));
      const uAlpha = uniform(0.0);

      const sUv = uv();
      const plasma = mx_fractal_noise_float(
        vec3(sUv.x.mul(7.0).sub(this.uTime.mul(14.0)), sUv.y.mul(4.5), float(i * 1.3)),
        2,
        2.0,
        0.52,
      )
        .mul(0.5)
        .add(0.5);

      // Sweeping wipe from tail (0) to leading razor head (1)
      const head = clamp(uProgress.mul(1.7), 0.0, 1.35);
      const tail = clamp(uProgress.sub(0.28).mul(1.5), 0.0, 1.15);
      const sweepMask = smoothstep(tail, tail.add(0.24), sUv.x).mul(
        smoothstep(head.add(0.08), head.sub(0.18), sUv.x),
      );
      const radialEdge = smoothstep(0.0, 0.55, sUv.y).mul(
        smoothstep(1.0, 0.82, sUv.y).mul(0.45).add(0.55),
      );
      const hotRim = pow(sUv.y, float(2.8));

      const matOuter = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      matOuter.colorNode = mix(
        uColor.mul(1.65),
        vec3(3.6, 2.85, 1.65),
        hotRim.mul(0.75),
      ).mul(float(0.65).add(plasma.mul(0.95)));
      matOuter.opacityNode = sweepMask
        .mul(radialEdge)
        .mul(float(0.55).add(plasma.mul(0.65)))
        .mul(uAlpha);

      const matCore = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      matCore.colorNode = mix(uColor.mul(2.2), vec3(4.2, 3.85, 2.8), float(0.68));
      matCore.opacityNode = sweepMask.mul(pow(sUv.y, float(1.6))).mul(uAlpha);

      const primaryMesh = new Mesh(this.slashOuterGeo, matOuter);
      const coreMesh = new Mesh(this.slashCoreGeo, matCore);
      const crossMesh = new Mesh(this.slashOuterGeo, matOuter);
      crossMesh.visible = false;
      primaryMesh.renderOrder = 6;
      coreMesh.renderOrder = 7;
      crossMesh.renderOrder = 6;

      const root = new Group();
      root.visible = false;
      root.add(primaryMesh, coreMesh, crossMesh);
      this.root.add(root);

      this.slashPool.push({
        active: false,
        age: 0,
        duration: 0.34,
        comboIndex: 0,
        yaw: 0,
        root,
        primaryMesh,
        coreMesh,
        crossMesh,
        uProgress,
        uColor,
        uAlpha,
        matOuter,
        matCore,
      });
    }

    // 2. Shockwave ring pool
    for (let i = 0; i < RING_POOL_SIZE; i++) {
      const uColor = uniform(new Vector3(2.4, 1.5, 0.35));
      const uAlpha = uniform(0.0);

      const mat = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      const rUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
      const rad = length(rUv);
      const outerEdge = smoothstep(0.62, 0.94, rad).mul(smoothstep(1.0, 0.93, rad));
      const innerGlow = smoothstep(0.62, 0.9, rad).mul(0.55);

      mat.colorNode = mix(uColor, vec3(3.8, 3.3, 2.2), outerEdge);
      mat.opacityNode = clamp(outerEdge.add(innerGlow), 0.0, 1.0).mul(uAlpha);

      const mesh = new Mesh(this.ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 6;
      this.root.add(mesh);

      this.ringPool.push({
        active: false,
        age: 0,
        duration: 0.45,
        startRadius: 0.4,
        endRadius: 5.0,
        mesh,
        uColor,
        uAlpha,
        mat,
      });
    }

    // 3. Impact flash core + twin crossed 4-point BDO starburst flares
    for (let i = 0; i < FLASH_POOL_SIZE; i++) {
      const uColor = uniform(new Vector3(3.0, 2.1, 0.8));
      const uAlpha = uniform(0.0);

      const coreMat = new MeshBasicMaterial({
        color: 0xfff5d6,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
      });

      const flareMat = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      const p = uv().sub(vec2(0.5, 0.5)).mul(2.0);
      const d = length(p);
      const crossH = float(0.045)
        .div(abs(p.y).add(0.03))
        .mul(smoothstep(1.0, 0.02, abs(p.x)));
      const crossV = float(0.045)
        .div(abs(p.x).add(0.03))
        .mul(smoothstep(1.0, 0.02, abs(p.y)));
      const diagA = p.x.add(p.y).mul(0.70710678);
      const diagB = p.x.sub(p.y).mul(0.70710678);
      const diag = float(0.028)
        .div(abs(diagA).add(0.028))
        .add(float(0.028).div(abs(diagB).add(0.028)))
        .mul(smoothstep(0.88, 0.04, d))
        .mul(0.55);
      const coreGlow = exp(d.mul(d).mul(-8.0));
      const star = clamp(coreGlow.mul(2.0).add(crossH).add(crossV).add(diag), 0.0, 3.2);

      flareMat.colorNode = mix(uColor, vec3(4.0, 3.8, 3.0), coreGlow);
      flareMat.opacityNode = clamp(star.mul(smoothstep(1.0, 0.12, d)), 0.0, 1.0).mul(uAlpha);

      const coreMesh = new Mesh(this.flashCoreGeo, coreMat);
      const flareA = new Mesh(this.flareQuadGeo, flareMat);
      const flareB = new Mesh(this.flareQuadGeo, flareMat);
      flareB.rotation.y = Math.PI * 0.5;
      const flareC = new Mesh(this.flareQuadGeo, flareMat);
      flareC.rotation.x = Math.PI * 0.5;
      coreMesh.renderOrder = 8;
      flareA.renderOrder = 8;
      flareB.renderOrder = 8;
      flareC.renderOrder = 8;

      const root = new Group();
      root.visible = false;
      root.add(coreMesh, flareA, flareB, flareC);
      this.root.add(root);

      this.flashPool.push({
        active: false,
        age: 0,
        duration: 0.22,
        maxScale: 1.4,
        isDeflect: false,
        root,
        coreMat,
        flareMat,
        uColor,
        uAlpha,
      });
    }

    // 4. Blink shadow-flame afterimage pool
    for (let i = 0; i < BLINK_POOL_SIZE; i++) {
      const uProgress = uniform(0.0);
      const uColor = uniform(new Vector3(1.6, 0.95, 0.28));

      const mat = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      const bUv = uv();
      const veilNoise = mx_fractal_noise_float(
        vec3(bUv.x.mul(6.0), bUv.y.mul(4.5).sub(this.uTime.mul(5.0)), float(i * 1.9)),
        2,
        2.0,
        0.55,
      )
        .mul(0.5)
        .add(0.5);
      const fade = float(1.0).sub(uProgress);
      const rim = pow(
        clamp(
          float(1.0).sub(abs(dot(normalize(normalView), normalize(positionViewDirection)))),
          0.0,
          1.0,
        ),
        float(1.8),
      );
      const verticalMask = smoothstep(0.0, 0.2, bUv.y).mul(smoothstep(1.0, 0.15, bUv.y));
      mat.colorNode = mix(vec3(0.32, 0.18, 0.65), uColor.mul(2.1), rim.mul(0.75).add(0.25));
      mat.opacityNode = verticalMask
        .mul(float(0.45).add(veilNoise.mul(0.75)))
        .mul(fade.mul(fade))
        .mul(0.95);

      const ringMat = new MeshBasicMaterial({
        color: 0xffc855,
        transparent: true,
        opacity: 0.85,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });

      const veilMesh = new Mesh(this.blinkVeilGeo, mat);
      const ringA = new Mesh(this.blinkRingGeo, ringMat);
      ringA.position.y = 0.75;
      ringA.rotation.x = 0.35;
      const ringB = new Mesh(this.blinkRingGeo, ringMat);
      ringB.position.y = 1.35;
      ringB.rotation.x = -0.35;
      veilMesh.renderOrder = 5;
      ringA.renderOrder = 6;
      ringB.renderOrder = 6;

      const root = new Group();
      root.visible = false;
      root.add(veilMesh, ringA, ringB);
      this.root.add(root);

      this.blinkPool.push({
        active: false,
        age: 0,
        duration: 0.48,
        root,
        ringA,
        ringB,
        veilMesh,
        uProgress,
        uColor,
        mat,
        ringMat,
      });
    }

    // 5. Ground magma fissure decals left by Ember Arc Wave
    for (let i = 0; i < FISSURE_POOL_SIZE; i++) {
      const uColor = uniform(new Vector3(2.4, 0.85, 0.16));
      const uAlpha = uniform(0.0);

      const mat = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      const fUv = uv();
      const p = fUv.sub(vec2(0.5, 0.5)).mul(2.0);
      const crackNoise = abs(
        mx_fractal_noise_float(
          vec3(fUv.x.mul(5.5), fUv.y.mul(5.5), float(i * 2.17)),
          3,
          2.1,
          0.54,
        ),
      );
      const crack = float(1.0).sub(smoothstep(0.0, 0.11, crackNoise));
      const radialFade = smoothstep(1.0, 0.2, length(p));
      const emberCore = exp(length(p).mul(-2.4)).mul(0.38);

      mat.colorNode = mix(uColor, vec3(3.6, 2.5, 0.9), crack);
      mat.opacityNode = clamp(crack.mul(1.25).add(emberCore), 0.0, 1.0)
        .mul(radialFade)
        .mul(uAlpha);

      const mesh = new Mesh(this.fissureGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 5;
      this.root.add(mesh);

      this.fissurePool.push({
        active: false,
        age: 0,
        duration: 1.15,
        mesh,
        uColor,
        uAlpha,
        mat,
      });
    }

    // 6. Ember Arc Wave pool (Qaws Al-Nar)
    for (let i = 0; i < EMBER_WAVE_POOL_SIZE; i++) {
      const uProgress = uniform(0.0);
      const uColor = uniform(new Vector3(2.6, 0.92, 0.18));

      const wUv = uv();
      const fireNoise = mx_fractal_noise_float(
        vec3(wUv.x.mul(7.0), wUv.y.mul(5.5).sub(this.uTime.mul(9.5)), float(i * 1.7)),
        3,
        2.1,
        0.54,
      )
        .mul(0.5)
        .add(0.5);
      const fade = smoothstep(0.0, 0.08, uProgress).mul(smoothstep(1.0, 0.65, uProgress));
      const sideTaper = smoothstep(0.0, 0.18, wUv.x).mul(smoothstep(1.0, 0.82, wUv.x));
      const flameMask = smoothstep(
        float(0.95).sub(fireNoise.mul(0.55)),
        float(0.08),
        wUv.y,
      );

      const matOuter = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      matOuter.colorNode = mix(
        uColor.mul(1.5),
        vec3(3.8, 2.75, 1.1),
        smoothstep(0.65, 0.05, wUv.y),
      );
      matOuter.opacityNode = sideTaper.mul(flameMask).mul(fade);

      const matCore = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      matCore.colorNode = vec3(4.0, 3.2, 1.8);
      matCore.opacityNode = sideTaper
        .mul(smoothstep(0.85, 0.05, wUv.y))
        .mul(fade)
        .mul(0.85);

      const outerMesh = new Mesh(this.emberWallOuterGeo, matOuter);
      const coreMesh = new Mesh(this.emberWallCoreGeo, matCore);
      outerMesh.renderOrder = 6;
      coreMesh.renderOrder = 7;

      const root = new Group();
      root.visible = false;
      root.add(outerMesh, coreMesh);
      this.root.add(root);

      this.emberWavePool.push({
        active: false,
        age: 0,
        duration: 0.85,
        yaw: 0,
        dirX: 0,
        dirZ: 1,
        fissureTimer: 0,
        sparkTimer: 0,
        colorHex: 0xff8a24,
        root,
        uProgress,
        uColor,
        matOuter,
        matCore,
      });
    }

    // 7. Homing Eclipse Spears pool (Rmah L-Koussouf)
    for (let i = 0; i < SPEAR_POOL_SIZE; i++) {
      const uColor = uniform(new Vector3(2.8, 1.85, 0.45));

      const matShaft = new MeshBasicMaterial({
        color: 0xffe49a,
        transparent: true,
        opacity: 0.96,
        blending: AdditiveBlending,
        depthWrite: false,
      });

      const matTrail = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      const tUv = uv();
      const centerLine = smoothstep(0.5, 0.04, abs(tUv.x.sub(0.5)));
      const tailFade = smoothstep(0.0, 0.85, tUv.y);
      matTrail.colorNode = mix(uColor, vec3(4.0, 3.6, 2.4), centerLine);
      matTrail.opacityNode = centerLine.mul(tailFade).mul(0.92);

      const shaft = new Mesh(this.spearShaftGeo, matShaft);
      const tip = new Mesh(this.spearTipGeo, matShaft);
      const guard = new Mesh(this.spearGuardGeo, matShaft);
      const trailA = new Mesh(this.spearTrailGeo, matTrail);
      const trailB = new Mesh(this.spearTrailGeo, matTrail);
      trailB.rotation.z = Math.PI * 0.5;
      shaft.renderOrder = 7;
      tip.renderOrder = 7;
      guard.renderOrder = 7;
      trailA.renderOrder = 6;
      trailB.renderOrder = 6;

      const root = new Group();
      root.visible = false;
      root.add(shaft, tip, guard, trailA, trailB);
      this.root.add(root);

      this.spearPool.push({
        active: false,
        age: 0,
        duration: 0.46,
        startPos: new Vector3(),
        targetPos: new Vector3(),
        controlPos: new Vector3(),
        prevPos: new Vector3(),
        colorHex: 0xffca4b,
        root,
        uColor,
        matShaft,
        matTrail,
      });
    }

    // 8. Ultimate Cataclysm pool (Lailat L-Koussouf — 14m 8-point Moroccan Sigil + 6 Black-Gold Pillars + Shockwave Dome)
    for (let i = 0; i < CATACLYSM_POOL_SIZE; i++) {
      const uProgress = uniform(0.0);
      const uColor = uniform(new Vector3(2.4, 1.45, 0.32));
      const uAlpha = uniform(0.0);
      const uDomeAlpha = uniform(0.0);

      // Giant 8-point Moroccan Rub-el-Hizb Eclipse Sigil floor shader
      const sigilMat = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      const p = uv().sub(vec2(0.5, 0.5)).mul(2.0);
      const rad = length(p);
      const sq1 = max(abs(p.x), abs(p.y));
      const sq2 = max(abs(p.x.add(p.y)), abs(p.x.sub(p.y))).mul(0.70710678);
      const starSdf = min(sq1, sq2);

      const starOuter = smoothstep(0.72, 0.76, starSdf).sub(
        smoothstep(0.8, 0.84, starSdf),
      );
      const starInner = smoothstep(0.42, 0.46, starSdf).sub(
        smoothstep(0.49, 0.53, starSdf),
      );
      const outerRing = smoothstep(0.92, 0.955, rad).sub(smoothstep(0.975, 1.0, rad));
      const midRing = smoothstep(0.62, 0.65, rad).sub(smoothstep(0.67, 0.7, rad));
      const blackSunFill = smoothstep(0.32, 0.0, rad).mul(0.32);

      const sigilPattern = clamp(
        starOuter.mul(1.8).add(starInner.mul(1.3)).add(outerRing.mul(1.6)).add(midRing),
        0.0,
        2.5,
      );
      sigilMat.colorNode = mix(
        vec3(0.95, 0.42, 2.35),
        mix(uColor.mul(1.4), vec3(3.8, 3.0, 1.5), starOuter),
        clamp(starOuter.add(outerRing), 0.0, 1.0),
      );
      sigilMat.opacityNode = clamp(sigilPattern.add(blackSunFill), 0.0, 1.0).mul(uAlpha);

      const sigilMesh = new Mesh(this.sigilGeo, sigilMat);
      sigilMesh.position.y = 0.08;
      sigilMesh.renderOrder = 5;

      // Spiraling molten-gold lightning sheath around black eclipse core pillars
      const pillarMat = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      const pUv = uv();
      const spiral = abs(
        sin(pUv.x.mul(18.8495).add(pUv.y.mul(14.0)).sub(this.uTime.mul(18.0))),
      );
      const bolt = smoothstep(0.78, 0.97, spiral);
      const noiseBolt = mx_fractal_noise_float(
        vec3(pUv.x.mul(6.0), pUv.y.mul(8.0).sub(this.uTime.mul(10.0)), float(i * 3.1)),
        2,
        2.0,
        0.55,
      )
        .mul(0.5)
        .add(0.5);
      const pillarFade = smoothstep(0.0, 0.08, pUv.y).mul(smoothstep(1.0, 0.4, pUv.y));
      pillarMat.colorNode = mix(
        vec3(1.15, 0.35, 2.2),
        mix(uColor.mul(1.9), vec3(4.0, 3.5, 2.2), bolt),
        bolt.mul(0.7).add(0.3),
      );
      pillarMat.opacityNode = clamp(bolt.mul(1.3).add(noiseBolt.mul(0.55)), 0.0, 1.0)
        .mul(pillarFade)
        .mul(uAlpha);

      const pillarCoreMat = new MeshBasicMaterial({
        color: 0x080412,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });

      const pillars: Group[] = [];
      const root = new Group();
      root.visible = false;
      root.add(sigilMesh);

      for (let pIdx = 0; pIdx < 6; pIdx++) {
        const pGroup = new Group();
        const outerP = new Mesh(this.pillarOuterGeo, pillarMat);
        const coreP = new Mesh(this.pillarCoreGeo, pillarCoreMat);
        outerP.renderOrder = 7;
        coreP.renderOrder = 6;
        pGroup.add(coreP, outerP);
        root.add(pGroup);
        pillars.push(pGroup);
      }

      // Expanding blinding shockwave dome with sharp Fresnel rim
      const domeMat = new MeshBasicNodeMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      const fresnel = pow(
        clamp(
          float(1.0).sub(abs(dot(normalize(normalView), normalize(positionViewDirection)))),
          0.0,
          1.0,
        ),
        float(2.2),
      );
      domeMat.colorNode = mix(vec3(1.1, 0.45, 2.3), uColor.mul(2.4), fresnel);
      domeMat.opacityNode = fresnel.mul(uDomeAlpha);

      const domeMesh = new Mesh(this.domeGeo, domeMat);
      domeMesh.renderOrder = 8;
      root.add(domeMesh);

      this.root.add(root);

      this.cataclysmPool.push({
        active: false,
        age: 0,
        duration: 1.9,
        center: new Vector3(),
        colorHex: 0xffc84b,
        detonated: false,
        root,
        sigilMesh,
        domeMesh,
        pillars,
        uProgress,
        uColor,
        uAlpha,
        uDomeAlpha,
        sigilMat,
        pillarMat,
        pillarCoreMat,
        domeMat,
      });
    }

    // 9. Initialize 160 pooled spark streaks hidden at scale 0
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      this.sparkPool.push({
        active: false,
        age: 0,
        duration: 0.4,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 9.5,
        drag: 0.94,
        size: 0.14,
        r: 1,
        g: 0.8,
        b: 0.3,
      });
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
      this.sparkMesh.setColorAt(i, this.tmpColor.setRGB(0, 0, 0));
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  private setUniformColor(target: UniformNode<'vec3', Vector3>, hex: number, boost = 1.65): void {
    this.tmpColor.setHex(hex);
    target.value.set(this.tmpColor.r * boost, this.tmpColor.g * boost, this.tmpColor.b * boost);
  }

  private spawnSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    duration = 0.38,
    size = 0.14,
    gravity = 9.0,
  ): void {
    const slot = this.sparkPool[this.sparkCursor];
    this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL_SIZE;

    this.tmpColor.setHex(colorHex);
    slot.active = true;
    slot.age = 0;
    slot.duration = duration;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.gravity = gravity;
    slot.drag = 0.95;
    slot.size = size;
    slot.r = Math.min(1, this.tmpColor.r * 1.45);
    slot.g = Math.min(1, this.tmpColor.g * 1.45);
    slot.b = Math.min(1, this.tmpColor.b * 1.45);
  }

  private acquireRing(
    pos: Vec3Like,
    startRadius: number,
    endRadius: number,
    duration: number,
    colorHex: number,
    tiltX = 0,
    tiltZ = 0,
  ): void {
    let slot = this.ringPool.find((r) => !r.active);
    if (!slot) {
      slot = this.ringPool.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest));
    }
    slot.active = true;
    slot.age = 0;
    slot.duration = duration;
    slot.startRadius = startRadius;
    slot.endRadius = endRadius;
    slot.mesh.position.set(pos.x, pos.y, pos.z);
    slot.mesh.rotation.set(tiltX, Math.random() * Math.PI * 2, tiltZ);
    slot.mesh.scale.setScalar(startRadius);
    slot.mesh.visible = true;
    this.setUniformColor(slot.uColor, colorHex, 2.2);
    slot.uAlpha.value = 1.0;
  }

  private spawnFissure(x: number, y: number, z: number, yaw: number, colorHex: number): void {
    let slot = this.fissurePool.find((f) => !f.active);
    if (!slot) {
      slot = this.fissurePool.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest));
    }
    slot.active = true;
    slot.age = 0;
    slot.duration = 1.15;
    slot.mesh.position.set(x, y + 0.06, z);
    slot.mesh.rotation.set(0, yaw + (Math.random() - 0.5) * 0.35, 0);
    slot.mesh.scale.set(0.95 + Math.random() * 0.45, 1, 0.9 + Math.random() * 0.4);
    slot.mesh.visible = true;
    this.setUniformColor(slot.uColor, colorHex, 2.1);
    slot.uAlpha.value = 0.95;
  }

  // ===========================================================================
  // PUBLIC BDO-LEVEL COMBAT & ABILITY VFX SPAWN API
  // ===========================================================================

  public spawnSlashWave(
    pos: Vec3Like,
    yaw: number,
    comboIndex: number,
    oathColor = 0xffa832,
  ): void {
    let slot = this.slashPool.find((s) => !s.active);
    if (!slot) {
      slot = this.slashPool.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest));
    }

    const idx = ((comboIndex % 3) + 3) % 3;
    slot.active = true;
    slot.age = 0;
    slot.duration = idx === 2 ? 0.42 : 0.32;
    slot.comboIndex = idx;
    slot.yaw = yaw;
    slot.root.position.set(pos.x, pos.y + 1.18, pos.z);
    slot.root.rotation.set(0, yaw, 0);
    slot.root.visible = true;

    // Alternating left / right / Dual-Saber Cross-X finisher!
    if (idx === 0) {
      slot.primaryMesh.rotation.set(0.18, 0, -0.26);
      slot.coreMesh.rotation.set(0.18, 0, -0.26);
      slot.primaryMesh.scale.set(1.05, 1.0, 1.05);
      slot.coreMesh.scale.set(1.05, 1.0, 1.05);
      slot.crossMesh.visible = false;
    } else if (idx === 1) {
      slot.primaryMesh.rotation.set(-0.16, 0, 0.3);
      slot.coreMesh.rotation.set(-0.16, 0, 0.3);
      slot.primaryMesh.scale.set(-1.12, 1.0, 1.12);
      slot.coreMesh.scale.set(-1.12, 1.0, 1.12);
      slot.crossMesh.visible = false;
    } else {
      // 3rd Hit Dual Jinn-Blade Cross-X Cleave!
      slot.primaryMesh.rotation.set(0.24, 0, -0.46);
      slot.coreMesh.rotation.set(0.24, 0, -0.46);
      slot.primaryMesh.scale.set(1.32, 1.15, 1.32);
      slot.coreMesh.scale.set(1.32, 1.15, 1.32);
      slot.crossMesh.visible = true;
      slot.crossMesh.rotation.set(-0.22, 0, 0.46);
      slot.crossMesh.scale.set(-1.32, 1.15, 1.32);
    }

    this.setUniformColor(slot.uColor, oathColor, 1.9);
    slot.uProgress.value = 0.0;
    slot.uAlpha.value = 1.0;

    // Spray directional flying molten sparks along the crescent arc
    const sparkCount = idx === 2 ? 16 : 10;
    const baseDist = idx === 2 ? 3.2 : 2.6;
    for (let i = 0; i < sparkCount; i++) {
      const t = i / Math.max(1, sparkCount - 1);
      const localAngle = (t - 0.5) * Math.PI * 1.15;
      const worldAngle = yaw + localAngle;
      const sx = pos.x + Math.sin(worldAngle) * baseDist;
      const sz = pos.z + Math.cos(worldAngle) * baseDist;
      const sy = pos.y + 1.1 + (Math.random() - 0.5) * 0.55;
      const speed = 5.5 + Math.random() * 6.5;
      const tangentDir = idx === 1 ? -1 : 1;
      const vx =
        Math.sin(worldAngle) * speed * 0.75 +
        Math.cos(worldAngle) * tangentDir * speed * 0.65;
      const vz =
        Math.cos(worldAngle) * speed * 0.75 -
        Math.sin(worldAngle) * tangentDir * speed * 0.65;
      this.spawnSpark(
        sx,
        sy,
        sz,
        vx,
        1.2 + Math.random() * 3.5,
        vz,
        i % 3 === 0 ? 0xfff3c4 : oathColor,
        0.28 + Math.random() * 0.22,
        0.13 + Math.random() * 0.08,
        8.5,
      );
    }
  }

  public spawnImpactBurst(
    pos: Vec3Like,
    color = 0xffc64b,
    scale = 1.0,
    isDeflect = false,
  ): void {
    // 1. Expanding blinding flash core + BDO starburst cross flare
    let flash = this.flashPool.find((f) => !f.active);
    if (!flash) {
      flash = this.flashPool.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest));
    }
    flash.active = true;
    flash.age = 0;
    flash.duration = isDeflect ? 0.34 : 0.22;
    flash.maxScale = scale * (isDeflect ? 2.45 : 1.35);
    flash.isDeflect = isDeflect;
    flash.root.position.set(pos.x, pos.y, pos.z);
    flash.root.rotation.set(
      (Math.random() - 0.5) * 0.6,
      Math.random() * Math.PI,
      (Math.random() - 0.5) * 0.6,
    );
    flash.root.scale.setScalar(0.35 * scale);
    flash.root.visible = true;
    flash.coreMat.color.setHex(isDeflect ? 0xfff8dc : color);
    flash.coreMat.opacity = 1.0;
    this.setUniformColor(flash.uColor, isDeflect ? 0xffdf72 : color, isDeflect ? 2.8 : 2.2);
    flash.uAlpha.value = 1.0;

    // 2. Expanding 3D shockwave ring(s)
    this.acquireRing(
      pos,
      0.35 * scale,
      (isDeflect ? 5.8 : 3.2) * scale,
      isDeflect ? 0.42 : 0.3,
      isDeflect ? 0xffe27a : color,
      (Math.random() - 0.5) * 0.5,
      (Math.random() - 0.5) * 0.5,
    );
    if (isDeflect) {
      // Secondary perpendicular shockwave ring for ultra-juicy Sekiro/BDO deflect clash!
      this.acquireRing(
        pos,
        0.5 * scale,
        7.2 * scale,
        0.5,
        0xffa228,
        Math.PI * 0.42,
        0.2,
      );
    }

    // 3. 14–24 spiky radial flying molten sparks
    const sparkCount = isDeflect ? 24 : 15;
    for (let i = 0; i < sparkCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.3) * Math.PI * 0.75;
      const speed = (6.0 + Math.random() * (isDeflect ? 13.0 : 8.5)) * scale;
      const cosPhi = Math.cos(phi);
      this.spawnSpark(
        pos.x,
        pos.y,
        pos.z,
        Math.cos(theta) * cosPhi * speed,
        Math.sin(phi) * speed + 2.4,
        Math.sin(theta) * cosPhi * speed,
        i % 3 === 0 ? 0xfff7d6 : color,
        0.28 + Math.random() * 0.28,
        (isDeflect ? 0.16 : 0.12) * Math.min(1.6, scale),
        12.0,
      );
    }
  }

  public spawnBlinkAfterimage(pos: Vec3Like, yaw: number, oathColor = 0x70e5ff): void {
    let slot = this.blinkPool.find((b) => !b.active);
    if (!slot) {
      slot = this.blinkPool.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest));
    }

    slot.active = true;
    slot.age = 0;
    slot.duration = 0.5;
    slot.root.position.set(pos.x, pos.y, pos.z);
    slot.root.rotation.set(0, yaw, 0);
    slot.root.scale.set(1, 1, 1);
    slot.root.visible = true;
    slot.uProgress.value = 0;
    this.setUniformColor(slot.uColor, oathColor, 1.85);
    slot.ringMat.color.setHex(oathColor);
    slot.ringMat.opacity = 0.9;

    // Trailing shadow-ember sparks rising off the blink silhouette
    for (let i = 0; i < 8; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * 0.55;
      this.spawnSpark(
        pos.x + Math.cos(angle) * r,
        pos.y + 0.3 + Math.random() * 1.4,
        pos.z + Math.sin(angle) * r,
        -Math.sin(yaw) * (2.0 + Math.random() * 2.5) + (Math.random() - 0.5) * 1.4,
        1.8 + Math.random() * 3.0,
        -Math.cos(yaw) * (2.0 + Math.random() * 2.5) + (Math.random() - 0.5) * 1.4,
        i % 2 === 0 ? oathColor : 0xffb840,
        0.35 + Math.random() * 0.22,
        0.11,
        2.5,
      );
    }
  }

  public spawnEmberArcWave(pos: Vec3Like, yaw: number, oathColor = 0xff7b22): void {
    let slot = this.emberWavePool.find((w) => !w.active);
    if (!slot) {
      slot = this.emberWavePool.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest));
    }

    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);
    slot.active = true;
    slot.age = 0;
    slot.duration = 0.85;
    slot.yaw = yaw;
    slot.dirX = dirX;
    slot.dirZ = dirZ;
    slot.fissureTimer = 0;
    slot.sparkTimer = 0;
    slot.colorHex = oathColor;

    slot.root.position.set(pos.x + dirX * 1.2, pos.y, pos.z + dirZ * 1.2);
    slot.root.rotation.set(0, yaw, 0);
    slot.root.scale.set(0.7, 0.7, 0.7);
    slot.root.visible = true;
    slot.uProgress.value = 0;
    this.setUniformColor(slot.uColor, oathColor, 2.2);

    // Immediate launch shockwave & magma fissure under Tariq's slam
    this.acquireRing({ x: pos.x, y: pos.y + 0.14, z: pos.z }, 0.6, 5.2, 0.42, oathColor);
    this.spawnFissure(pos.x + dirX * 1.4, pos.y, pos.z + dirZ * 1.4, yaw, oathColor);
  }

  public spawnEclipseSpear(
    from: Vec3Like,
    targetPos: Vec3Like,
    oathColor = 0xffca4b,
  ): void {
    let slot = this.spearPool.find((s) => !s.active);
    if (!slot) {
      slot = this.spearPool.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest));
    }

    slot.active = true;
    slot.age = 0;
    slot.startPos.set(from.x, from.y, from.z);
    slot.targetPos.set(targetPos.x, targetPos.y, targetPos.z);

    // Graceful outward celestial arc control point
    const dx = targetPos.x - from.x;
    const dz = targetPos.z - from.z;
    const dist = Math.max(2, Math.hypot(dx, dz));
    const sideSign = Math.random() > 0.5 ? 1 : -1;
    const perpX = (-dz / dist) * sideSign * (1.2 + Math.random() * 1.6);
    const perpZ = (dx / dist) * sideSign * (1.2 + Math.random() * 1.6);

    slot.controlPos.set(
      (from.x + targetPos.x) * 0.5 + perpX,
      Math.max(from.y, targetPos.y) + 1.8 + Math.random() * 1.4,
      (from.z + targetPos.z) * 0.5 + perpZ,
    );
    slot.prevPos.copy(slot.startPos);
    slot.duration = Math.min(0.62, Math.max(0.28, dist / 28));
    slot.colorHex = oathColor;

    slot.root.position.copy(slot.startPos);
    slot.root.lookAt(slot.controlPos);
    slot.root.visible = true;
    slot.matShaft.color.setHex(oathColor);
    this.setUniformColor(slot.uColor, oathColor, 2.5);

    // Launch flash ring at origin
    this.acquireRing(from, 0.18, 1.35, 0.24, oathColor, Math.PI * 0.5, 0);
  }

  public spawnUltimateCataclysm(center: Vec3Like, oathColor = 0xffc84b): void {
    let slot = this.cataclysmPool.find((c) => !c.active);
    if (!slot) {
      slot = this.cataclysmPool.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest));
    }

    slot.active = true;
    slot.age = 0;
    slot.duration = 2.05;
    slot.center.set(center.x, center.y, center.z);
    slot.colorHex = oathColor;
    slot.detonated = false;

    slot.root.position.set(center.x, center.y, center.z);
    slot.root.visible = true;
    slot.sigilMesh.scale.setScalar(1.0);
    slot.domeMesh.scale.setScalar(0.5);
    slot.uProgress.value = 0;
    slot.uAlpha.value = 1.0;
    slot.uDomeAlpha.value = 0.0;
    this.setUniformColor(slot.uColor, oathColor, 2.35);

    // Position 6 towering black-gold eclipse pillars in a grand 10.5m hex ring
    for (let i = 0; i < slot.pillars.length; i++) {
      const a = (i / slot.pillars.length) * Math.PI * 2;
      const r = 9.5;
      slot.pillars[i].position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      slot.pillars[i].scale.set(0.2, 0.05, 0.2);
    }

    // Opening shockwave ring + rising vortex sparks
    this.acquireRing({ x: center.x, y: center.y + 0.16, z: center.z }, 1.2, 15.0, 0.72, oathColor);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const r = 3.0 + Math.random() * 9.5;
      this.spawnSpark(
        center.x + Math.cos(a) * r,
        center.y + 0.4 + Math.random() * 2.5,
        center.z + Math.sin(a) * r,
        -Math.sin(a) * 6.5,
        6.5 + Math.random() * 8.0,
        Math.cos(a) * 6.5,
        i % 2 === 0 ? oathColor : 0x9b52ff,
        0.75 + Math.random() * 0.45,
        0.18,
        2.0,
      );
    }
  }

  public spawnBossSlamRing(pos: Vec3Like, radius = 8.5, color = 0xff4628): void {
    const ringPos = { x: pos.x, y: pos.y + 0.16, z: pos.z };
    // Triple-layered dramatic BDO boss shockwave!
    this.acquireRing(ringPos, 0.6, radius, 0.56, color);
    this.acquireRing(ringPos, 0.4, radius * 1.18, 0.72, 0xffb83c);
    this.spawnImpactBurst({ x: pos.x, y: pos.y + 0.6, z: pos.z }, color, 1.5, false);

    // Ring of molten ember shards erupting outward from the boss impact
    const count = 24;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.15;
      const speed = (6.5 + Math.random() * 8.5) * Math.min(1.6, radius / 7);
      this.spawnSpark(
        pos.x + Math.cos(a) * 0.9,
        pos.y + 0.35,
        pos.z + Math.sin(a) * 0.9,
        Math.cos(a) * speed,
        3.5 + Math.random() * 5.5,
        Math.sin(a) * speed,
        i % 3 === 0 ? 0xffd260 : color,
        0.42 + Math.random() * 0.28,
        0.17,
        13.0,
      );
    }
  }

  // ===========================================================================
  // FRAME UPDATE (60 FPS, ZERO ALLOCATIONS)
  // ===========================================================================

  public update(dt: number, time: number): void {
    const clampedDt = Math.min(0.05, Math.max(0.0005, dt));
    this.uTime.value = time;

    // 1. Slash Waves
    for (let i = 0; i < this.slashPool.length; i++) {
      const s = this.slashPool[i];
      if (!s.active) continue;
      s.age += clampedDt;
      if (s.age >= s.duration) {
        s.active = false;
        s.root.visible = false;
        continue;
      }
      const p = s.age / s.duration;
      s.uProgress.value = p;
      s.uAlpha.value = Math.sin(Math.min(1, p * 4.0) * Math.PI * 0.5) * (1 - p * p);
      // Forward sweep momentum
      const spinDir = s.comboIndex === 1 ? -1 : 1;
      s.root.rotation.y = s.yaw + spinDir * p * 0.52;
      const expand = 0.88 + p * 0.32;
      s.root.scale.setScalar(expand);
    }

    // 2. Shockwave Rings
    for (let i = 0; i < this.ringPool.length; i++) {
      const r = this.ringPool[i];
      if (!r.active) continue;
      r.age += clampedDt;
      if (r.age >= r.duration) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const p = r.age / r.duration;
      const easeOut = 1 - (1 - p) * (1 - p) * (1 - p);
      const scale = r.startRadius + (r.endRadius - r.startRadius) * easeOut;
      r.mesh.scale.setScalar(scale);
      r.uAlpha.value = (1 - p) * (1 - p * 0.45);
    }

    // 3. Impact Flash Cores & Cross-Flares
    for (let i = 0; i < this.flashPool.length; i++) {
      const f = this.flashPool[i];
      if (!f.active) continue;
      f.age += clampedDt;
      if (f.age >= f.duration) {
        f.active = false;
        f.root.visible = false;
        continue;
      }
      const p = f.age / f.duration;
      const snap = 1 - (1 - p) * (1 - p);
      f.root.scale.setScalar(0.3 + f.maxScale * snap);
      f.root.rotation.z += clampedDt * (f.isDeflect ? 6.5 : 3.5);
      const fade = (1 - p) * (1 - p);
      f.coreMat.opacity = fade;
      f.uAlpha.value = fade;
    }

    // 4. Blink Afterimage Echoes
    for (let i = 0; i < this.blinkPool.length; i++) {
      const b = this.blinkPool[i];
      if (!b.active) continue;
      b.age += clampedDt;
      if (b.age >= b.duration) {
        b.active = false;
        b.root.visible = false;
        continue;
      }
      const p = b.age / b.duration;
      b.uProgress.value = p;
      b.root.position.y += clampedDt * 0.45;
      b.ringA.scale.setScalar(1 + p * 1.15);
      b.ringB.scale.setScalar(0.85 + p * 1.35);
      b.ringA.rotation.z += clampedDt * 4.0;
      b.ringB.rotation.z -= clampedDt * 4.5;
      b.ringMat.opacity = (1 - p) * (1 - p) * 0.9;
    }

    // 5. Magma Fissures
    for (let i = 0; i < this.fissurePool.length; i++) {
      const f = this.fissurePool[i];
      if (!f.active) continue;
      f.age += clampedDt;
      if (f.age >= f.duration) {
        f.active = false;
        f.mesh.visible = false;
        continue;
      }
      const p = f.age / f.duration;
      const fadeIn = Math.min(1, p * 8);
      f.uAlpha.value = fadeIn * (1 - p) * (1 - p * 0.3);
    }

    // 6. Ember Arc Traveling Fire Waves
    for (let i = 0; i < this.emberWavePool.length; i++) {
      const w = this.emberWavePool[i];
      if (!w.active) continue;
      w.age += clampedDt;
      if (w.age >= w.duration) {
        w.active = false;
        w.root.visible = false;
        continue;
      }
      const p = w.age / w.duration;
      w.uProgress.value = p;
      const speed = 18.5 * (1 - p * 0.25);
      w.root.position.x += w.dirX * speed * clampedDt;
      w.root.position.z += w.dirZ * speed * clampedDt;
      const widthScale = 0.78 + p * 0.92;
      const heightScale = 0.72 + Math.sin(p * Math.PI) * 0.55;
      w.root.scale.set(widthScale, heightScale, 0.9 + p * 0.45);

      // Lay glowing magma cracks along floor behind wave
      w.fissureTimer -= clampedDt;
      if (w.fissureTimer <= 0 && p < 0.8) {
        w.fissureTimer = 0.085;
        this.spawnFissure(
          w.root.position.x,
          w.root.position.y,
          w.root.position.z,
          w.yaw,
          w.colorHex,
        );
      }

      // Spray rising molten flame embers along crest
      w.sparkTimer -= clampedDt;
      if (w.sparkTimer <= 0 && p < 0.85) {
        w.sparkTimer = 0.04;
        const perpX = -w.dirZ;
        const perpZ = w.dirX;
        for (let k = 0; k < 2; k++) {
          const lateral = (Math.random() - 0.5) * 4.0 * widthScale;
          this.spawnSpark(
            w.root.position.x + perpX * lateral,
            w.root.position.y + 0.4 + Math.random() * 1.4,
            w.root.position.z + perpZ * lateral,
            w.dirX * 3.0 + (Math.random() - 0.5) * 2.5,
            3.2 + Math.random() * 4.8,
            w.dirZ * 3.0 + (Math.random() - 0.5) * 2.5,
            k === 0 ? 0xffdf78 : w.colorHex,
            0.35 + Math.random() * 0.22,
            0.14,
            5.0,
          );
        }
      }
    }

    // 7. Homing Eclipse Spears
    for (let i = 0; i < this.spearPool.length; i++) {
      const sp = this.spearPool[i];
      if (!sp.active) continue;
      sp.age += clampedDt;
      const t = Math.min(1, sp.age / sp.duration);

      // Quadratic Bezier curve from start -> control -> target
      const inv = 1 - t;
      const nx =
        inv * inv * sp.startPos.x +
        2 * inv * t * sp.controlPos.x +
        t * t * sp.targetPos.x;
      const ny =
        inv * inv * sp.startPos.y +
        2 * inv * t * sp.controlPos.y +
        t * t * sp.targetPos.y;
      const nz =
        inv * inv * sp.startPos.z +
        2 * inv * t * sp.controlPos.z +
        t * t * sp.targetPos.z;

      this.tmpVecA.set(nx, ny, nz);
      this.tmpVecB.subVectors(this.tmpVecA, sp.prevPos);
      if (this.tmpVecB.lengthSq() > 1e-6) {
        sp.root.position.copy(this.tmpVecA);
        sp.root.lookAt(
          nx + this.tmpVecB.x,
          ny + this.tmpVecB.y,
          nz + this.tmpVecB.z,
        );
      }
      sp.prevPos.copy(this.tmpVecA);

      if (t >= 1) {
        sp.active = false;
        sp.root.visible = false;
        // Star shockwave detonation on impact!
        this.spawnImpactBurst(sp.targetPos, sp.colorHex, 1.15, false);
      }
    }

    // 8. Ultimate Cataclysm (Lailat L-Koussouf)
    for (let i = 0; i < this.cataclysmPool.length; i++) {
      const c = this.cataclysmPool[i];
      if (!c.active) continue;
      c.age += clampedDt;
      if (c.age >= c.duration) {
        c.active = false;
        c.root.visible = false;
        continue;
      }

      const p = c.age / c.duration;
      c.uProgress.value = p;

      // Expand 8-point Moroccan Eclipse Sigil rapidly to 14m radius and rotate dramatically
      const sigilExpand = Math.min(1, p * 4.5);
      const sigilRadius = 2.0 + 12.0 * (1 - (1 - sigilExpand) * (1 - sigilExpand));
      c.sigilMesh.scale.setScalar(sigilRadius);
      c.sigilMesh.rotation.y += clampedDt * (1.2 + p * 1.4);

      const envFade =
        Math.min(1, p * 6.0) * (p > 0.7 ? Math.max(0, (1 - p) / 0.3) : 1);
      c.uAlpha.value = envFade;

      // 6 towering black-gold pillars erupt up from the ground, then contract & detonate!
      const pillarRise = Math.min(1, Math.max(0, (p - 0.08) * 5.0));
      const pillarWidth = (0.65 + Math.sin(p * Math.PI) * 0.75) * envFade;
      const orbitAngle = p * 1.65;
      const orbitRadius = p < 0.58 ? 9.6 - p * 3.8 : 7.4 + (p - 0.58) * 14.0;

      for (let k = 0; k < c.pillars.length; k++) {
        const a = (k / c.pillars.length) * Math.PI * 2 + orbitAngle;
        const pGroup = c.pillars[k];
        pGroup.position.set(Math.cos(a) * orbitRadius, 0, Math.sin(a) * orbitRadius);
        pGroup.scale.set(
          Math.max(0.01, pillarWidth),
          Math.max(0.01, pillarRise),
          Math.max(0.01, pillarWidth),
        );
        pGroup.rotation.y += clampedDt * 5.0;
      }

      // Climax detonation at p = 0.56: blinding shockwave dome + dual rings + spark storm
      if (p >= 0.56) {
        if (!c.detonated) {
          c.detonated = true;
          this.acquireRing(
            { x: c.center.x, y: c.center.y + 0.25, z: c.center.z },
            1.5,
            17.5,
            0.68,
            c.colorHex,
          );
          this.acquireRing(
            { x: c.center.x, y: c.center.y + 0.35, z: c.center.z },
            1.0,
            15.0,
            0.55,
            0x9e54ff,
          );
          for (let sIdx = 0; sIdx < 36; sIdx++) {
            const a = (sIdx / 36) * Math.PI * 2;
            const speed = 11.0 + Math.random() * 14.0;
            this.spawnSpark(
              c.center.x,
              c.center.y + 1.2,
              c.center.z,
              Math.cos(a) * speed,
              3.0 + Math.random() * 9.5,
              Math.sin(a) * speed,
              sIdx % 3 === 0 ? 0xfff4c8 : sIdx % 2 === 0 ? c.colorHex : 0xa05cff,
              0.55 + Math.random() * 0.35,
              0.2,
              10.0,
            );
          }
        }
        const dp = Math.min(1, (p - 0.56) / 0.38);
        const domeScale = 1.0 + 15.5 * (1 - (1 - dp) * (1 - dp));
        c.domeMesh.scale.setScalar(domeScale);
        c.uDomeAlpha.value = (1 - dp) * (1 - dp) * 1.15;
      } else {
        c.domeMesh.scale.setScalar(0.01);
        c.uDomeAlpha.value = 0;
      }
    }

    // 9. Update single-draw-call 160-spark streak InstancedMesh
    let anySparksUpdated = false;
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const sp = this.sparkPool[i];
      if (!sp.active) continue;
      anySparksUpdated = true;

      sp.age += clampedDt;
      if (sp.age >= sp.duration) {
        sp.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const p = sp.age / sp.duration;
      const damp = Math.pow(sp.drag, clampedDt * 60);
      sp.vx *= damp;
      sp.vy = (sp.vy - sp.gravity * clampedDt) * damp;
      sp.vz *= damp;

      sp.x += sp.vx * clampedDt;
      sp.y += sp.vy * clampedDt;
      sp.z += sp.vz * clampedDt;

      // Orient needle along velocity & stretch dramatically for BDO speed-streak feel
      this.tmpVecA.set(sp.vx, sp.vy, sp.vz);
      const speed = this.tmpVecA.length();
      if (speed > 0.05) {
        this.tmpVecA.divideScalar(speed);
        this.tmpQuat.setFromUnitVectors(UP, this.tmpVecA);
      } else {
        this.tmpQuat.identity();
      }

      const fade = 1 - p * p;
      const thickness = Math.max(0.01, sp.size * (0.45 + fade * 0.55));
      const stretch = Math.max(thickness * 1.8, thickness * (2.6 + speed * 0.42));

      this.dummy.position.set(sp.x, sp.y, sp.z);
      this.dummy.quaternion.copy(this.tmpQuat);
      this.dummy.scale.set(thickness, stretch, thickness);
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);

      this.tmpColor.setRGB(sp.r * fade, sp.g * fade, sp.b * fade);
      this.sparkMesh.setColorAt(i, this.tmpColor);
    }

    if (anySparksUpdated) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.scene.remove(this.root);

    for (const s of this.slashPool) {
      s.matOuter.dispose();
      s.matCore.dispose();
    }
    for (const r of this.ringPool) {
      r.mat.dispose();
    }
    for (const f of this.flashPool) {
      f.coreMat.dispose();
      f.flareMat.dispose();
    }
    for (const b of this.blinkPool) {
      b.mat.dispose();
      b.ringMat.dispose();
    }
    for (const f of this.fissurePool) {
      f.mat.dispose();
    }
    for (const w of this.emberWavePool) {
      w.matOuter.dispose();
      w.matCore.dispose();
    }
    for (const sp of this.spearPool) {
      sp.matShaft.dispose();
      sp.matTrail.dispose();
    }
    for (const c of this.cataclysmPool) {
      c.sigilMat.dispose();
      c.pillarMat.dispose();
      c.pillarCoreMat.dispose();
      c.domeMat.dispose();
    }

    this.sparkMat.dispose();
    this.slashOuterGeo.dispose();
    this.slashCoreGeo.dispose();
    this.ringGeo.dispose();
    this.flashCoreGeo.dispose();
    this.flareQuadGeo.dispose();
    this.blinkVeilGeo.dispose();
    this.blinkRingGeo.dispose();
    this.emberWallOuterGeo.dispose();
    this.emberWallCoreGeo.dispose();
    this.fissureGeo.dispose();
    this.spearShaftGeo.dispose();
    this.spearTipGeo.dispose();
    this.spearGuardGeo.dispose();
    this.spearTrailGeo.dispose();
    this.sigilGeo.dispose();
    this.pillarOuterGeo.dispose();
    this.pillarCoreGeo.dispose();
    this.domeGeo.dispose();
    this.sparkGeo.dispose();
  }
}
