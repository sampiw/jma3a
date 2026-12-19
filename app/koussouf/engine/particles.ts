import {
  AdditiveBlending,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  Scene,
  Sprite,
  SpriteNodeMaterial,
  Vector3,
  WebGPURenderer,
  type ComputeNode,
} from 'three/webgpu';
import {
  Fn,
  If,
  abs,
  clamp,
  cos,
  cross,
  exp,
  float,
  hash,
  instanceIndex,
  instancedArray,
  instancedBufferAttribute,
  length,
  mix,
  normalize,
  positionView,
  sin,
  smoothstep,
  uint,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { ParticleMode, RendererBackend, Vec3Like } from './types';

const COMPUTE_COUNT = 4096;
const FALLBACK_COUNT = 512;

interface CpuParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  kind: number; // 0 = ash, 1 = golden ember, 2 = astral violet spark
  size: number;
  r: number;
  g: number;
  b: number;
  baseR: number;
  baseG: number;
  baseB: number;
}

function paletteForKind(kind: number): [number, number, number] {
  if (kind === 1) {
    // Blazing molten golden ember
    return [2.8, 1.35, 0.26];
  }
  if (kind === 2) {
    // Luminous astral eclipse violet-indigo spark
    return [1.05, 0.52, 2.45];
  }
  // Delicate warm volcanic desert ash speck
  return [0.52, 0.44, 0.38];
}

export class KoussoufParticles {
  public mode: ParticleMode = 'instanced';
  public count = 0;

  private scene: Scene | null = null;
  private renderer: WebGPURenderer | null = null;
  private initialized = false;
  private disposed = false;

  // WebGPU WGSL Compute state
  private computeNode: ComputeNode | null = null;
  private computeSprite: Sprite | null = null;
  private computeMaterial: SpriteNodeMaterial | null = null;
  private computeInFlight = false;

  private readonly uDelta = uniform(0.016);
  private readonly uTime = uniform(0.0);
  private readonly uPlayerPos = uniform(new Vector3(0, 0, 0));
  private readonly uImpulsePos = uniform(new Vector3(0, 0, 0));
  private readonly uImpulseStrength = uniform(0.0);
  private readonly uImpulseColor = uniform(new Vector3(2.4, 1.75, 0.45));
  private readonly uVortexPos = uniform(new Vector3(0, 0, 0));
  private readonly uVortexStrength = uniform(0.0);
  private readonly uStormIntensity = uniform(0.35);

  private impulseFramesRemaining = 0;
  private burstColorTemp = new Color();

  // WebGL2 / fallback instanced soft-glow sprite state (zero square confetti!)
  private fallbackSprite: Sprite | null = null;
  private fallbackMaterial: SpriteNodeMaterial | null = null;
  private fallbackPosAttr: InstancedBufferAttribute | null = null;
  private fallbackColAttr: InstancedBufferAttribute | null = null;
  private fallbackScaleAttr: InstancedBufferAttribute | null = null;
  private cpuParticles: CpuParticle[] = [];

  private vortexActive = false;
  private readonly vortexPos = new Vector3();
  private vortexStrength = 0;

  public async init(
    scene: Scene,
    renderer: WebGPURenderer,
    backend: RendererBackend,
  ): Promise<ParticleMode> {
    this.scene = scene;
    this.renderer = renderer;
    this.disposed = false;

    if (backend === 'webgpu') {
      try {
        this.initComputeParticles(scene);
        if (this.computeNode) {
          await renderer.computeAsync(this.computeNode);
        }
        this.mode = 'compute';
        this.count = COMPUTE_COUNT;
        this.initialized = true;
        return this.mode;
      } catch {
        this.cleanupCompute();
      }
    }

    this.initFallbackParticles(scene);
    this.mode = 'instanced';
    this.count = FALLBACK_COUNT;
    this.initialized = true;
    return this.mode;
  }

  private initComputeParticles(scene: Scene): void {
    const posLifeArray = new Float32Array(COMPUTE_COUNT * 4);
    const velKindArray = new Float32Array(COMPUTE_COUNT * 4);
    const colorSizeArray = new Float32Array(COMPUTE_COUNT * 4);

    for (let i = 0; i < COMPUTE_COUNT; i++) {
      const i4 = i * 4;
      const roll = Math.random();
      const kind = roll < 0.46 ? 0 : roll < 0.85 ? 1 : 2;

      posLifeArray[i4] = (Math.random() - 0.5) * 44;
      posLifeArray[i4 + 1] = Math.random() * 16 - 1.5;
      posLifeArray[i4 + 2] = (Math.random() - 0.5) * 44;
      posLifeArray[i4 + 3] = Math.random();

      velKindArray[i4] = (Math.random() - 0.5) * 0.65;
      velKindArray[i4 + 1] =
        kind === 1 ? 0.55 + Math.random() * 1.15 : 0.15 + Math.random() * 0.45;
      velKindArray[i4 + 2] = (Math.random() - 0.5) * 0.65;
      velKindArray[i4 + 3] = kind;

      const [r, g, b] = paletteForKind(kind);
      colorSizeArray[i4] = r;
      colorSizeArray[i4 + 1] = g;
      colorSizeArray[i4 + 2] = b;
      // Fine delicate embers & tiny ash specks (~55% smaller than previous scale)
      colorSizeArray[i4 + 3] =
        kind === 1
          ? 0.036 + Math.random() * 0.044
          : kind === 2
            ? 0.04 + Math.random() * 0.046
            : 0.024 + Math.random() * 0.03;
    }

    const posLifeBuffer = instancedArray(posLifeArray, 'vec4');
    const velKindBuffer = instancedArray(velKindArray, 'vec4');
    const colorSizeBuffer = instancedArray(colorSizeArray, 'vec4');

    const uDelta = this.uDelta;
    const uTime = this.uTime;
    const uPlayerPos = this.uPlayerPos;
    const uImpulsePos = this.uImpulsePos;
    const uImpulseStrength = this.uImpulseStrength;
    const uImpulseColor = this.uImpulseColor;
    const uVortexPos = this.uVortexPos;
    const uVortexStrength = this.uVortexStrength;
    const uStormIntensity = this.uStormIntensity;

    const computeUpdate = Fn(() => {
      const idx = instanceIndex;
      const posLife = posLifeBuffer.element(idx);
      const velKind = velKindBuffer.element(idx);
      const colSize = colorSizeBuffer.element(idx);

      const pos = posLife.xyz.toVar();
      const life = posLife.w.toVar();
      const vel = velKind.xyz.toVar();
      const kind = velKind.w;
      const col = colSize.rgb.toVar();

      const seed = hash(idx);
      const seed2 = hash(idx.add(1337));
      const dt = clamp(uDelta, 0.001, 0.05);

      // Base atmospheric wind & warm convective ember updraft
      const windPhase = uTime.mul(0.85).add(seed.mul(6.28318));
      const stormScale = float(1.0).add(uStormIntensity.mul(2.2));
      const swirlX = sin(windPhase.add(pos.z.mul(0.12))).mul(0.55).mul(stormScale);
      const swirlZ = cos(windPhase.mul(0.8).add(pos.x.mul(0.12))).mul(0.55).mul(stormScale);
      const buoyancy = mix(float(0.28), float(1.25), clamp(kind, 0.0, 1.0)).mul(
        float(0.85).add(uStormIntensity.mul(0.65)),
      );

      vel.x.addAssign(swirlX.mul(dt));
      vel.z.addAssign(swirlZ.mul(dt));
      vel.y.addAssign(buoyancy.sub(vel.y).mul(dt.mul(1.8)));

      // Soft drag to keep motion graceful and organic
      const drag = clamp(float(1.0).sub(dt.mul(1.25)), 0.82, 0.995);
      vel.mulAssign(drag);

      // Subtle wake repulsion around Tariq
      const toPlayer = pos.sub(uPlayerPos);
      const distPlayer = length(toPlayer).add(0.001);
      If(distPlayer.lessThan(2.6), () => {
        const push = float(1.0).sub(distPlayer.div(2.6)).mul(4.5).mul(dt);
        vel.addAssign(normalize(toPlayer).mul(push));
      });

      // Combat burst impulse (Perfect Deflect, Ember Arc, Spears, Ultimate detonate)
      If(uImpulseStrength.greaterThan(0.01), () => {
        const fromBurst = pos.sub(uImpulsePos);
        const burstDist = length(fromBurst).add(0.001);
        If(burstDist.lessThan(11.0), () => {
          const falloff = float(1.0).sub(burstDist.div(11.0));
          const impulseDir = normalize(fromBurst.add(vec3(0.0, 0.55, 0.0)));
          vel.addAssign(impulseDir.mul(falloff.mul(falloff).mul(uImpulseStrength).mul(14.0)));

          If(burstDist.lessThan(5.2), () => {
            col.assign(mix(col, uImpulseColor, falloff.mul(0.92)));
            life.assign(0.35);
          });
        });
      });

      // Total Eclipse Ultimate Vortex — pulls & spirals embers into a celestial pillar
      If(uVortexStrength.greaterThan(0.01), () => {
        const toVortex = uVortexPos.sub(pos);
        const vDist = length(toVortex).add(0.001);
        If(vDist.lessThan(18.0), () => {
          const vFalloff = float(1.0).sub(vDist.div(18.0));
          const inward = normalize(toVortex);
          const tangent = normalize(
            cross(inward, vec3(0.0, 1.0, 0.0)).add(vec3(0.001, 0.0, 0.0)),
          );
          const force = vFalloff.mul(uVortexStrength).mul(dt);
          vel.addAssign(inward.mul(force.mul(14.0)));
          vel.addAssign(tangent.mul(force.mul(22.0)));
          vel.y.addAssign(force.mul(7.5));
          col.assign(mix(col, vec3(1.5, 0.65, 2.45), vFalloff.mul(dt.mul(4.0))));
        });
      });

      // Integrate position & life
      pos.addAssign(vel.mul(dt));
      life.addAssign(dt.mul(float(0.14).add(seed2.mul(0.18))));

      // Smoothly return burst-tinted color back toward particle's natural palette
      const isEmber = smoothstep(0.5, 1.1, kind).sub(smoothstep(1.5, 2.1, kind));
      const isAstral = smoothstep(1.5, 2.1, kind);
      const naturalColor = mix(
        mix(vec3(0.42, 0.34, 0.3), vec3(2.4, 1.15, 0.22), isEmber),
        vec3(0.85, 0.42, 2.1),
        isAstral,
      );
      col.assign(mix(col, naturalColor, clamp(dt.mul(1.8), 0.0, 1.0)));

      // Wrap & recycle inside 44m volume tracking Tariq through all 4 Acts
      const rel = pos.sub(uPlayerPos);
      const outOfBounds = life
        .greaterThan(1.0)
        .or(rel.x.abs().greaterThan(23.0))
        .or(rel.z.abs().greaterThan(23.0))
        .or(rel.y.greaterThan(15.0))
        .or(rel.y.lessThan(-3.5));

      If(outOfBounds, () => {
        const timeTick = uint(uTime.mul(60.0));
        const rx = hash(idx.add(timeTick)).sub(0.5).mul(42.0);
        const rz = hash(idx.add(timeTick).add(911)).sub(0.5).mul(42.0);
        const ry = hash(idx.add(timeTick).add(2719)).mul(7.5).sub(1.0);
        pos.assign(uPlayerPos.add(vec3(rx, ry, rz)));
        vel.assign(
          vec3(
            seed.sub(0.5).mul(0.6),
            float(0.25).add(seed2.mul(0.85)),
            seed2.sub(0.5).mul(0.6),
          ),
        );
        life.assign(0.0);
        col.assign(naturalColor);
      });

      posLifeBuffer.element(idx).assign(vec4(pos, life));
      velKindBuffer.element(idx).assign(vec4(vel, kind));
      colorSizeBuffer.element(idx).assign(vec4(col, colSize.w));
    });

    this.computeNode = computeUpdate().compute(COMPUTE_COUNT);

    // Camera-facing additive soft-glow ember sprites reading directly from GPU storage buffers
    const posLifeAttr = posLifeBuffer.toAttribute();
    const colSizeAttr = colorSizeBuffer.toAttribute();

    const lifeFade = smoothstep(0.0, 0.14, posLifeAttr.w).mul(
      smoothstep(1.0, 0.72, posLifeAttr.w),
    );

    const spriteMat = new SpriteNodeMaterial({
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    const pUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
    const dist = length(pUv);
    const distSq = dist.mul(dist);
    const hotCore = exp(distSq.mul(-12.0));
    const softHalo = exp(distSq.mul(-3.6)).mul(smoothstep(1.0, 0.2, dist));
    const nearCameraFade = smoothstep(0.65, 2.5, abs(positionView.z));

    spriteMat.positionNode = posLifeAttr.xyz;
    spriteMat.scaleNode = colSizeAttr.w.mul(float(0.7).add(lifeFade.mul(0.6)));
    spriteMat.colorNode = colSizeAttr.rgb.mul(float(0.55).add(hotCore.mul(1.85)));
    spriteMat.opacityNode = clamp(softHalo.mul(0.88).add(hotCore.mul(0.45)), 0.0, 1.0)
      .mul(lifeFade)
      .mul(nearCameraFade);

    const sprite = new Sprite(spriteMat);
    sprite.count = COMPUTE_COUNT;
    sprite.frustumCulled = false;
    sprite.renderOrder = 4;
    scene.add(sprite);

    this.computeMaterial = spriteMat;
    this.computeSprite = sprite;
  }

  private initFallbackParticles(scene: Scene): void {
    this.cpuParticles = [];
    const positions = new Float32Array(FALLBACK_COUNT * 3);
    const colors = new Float32Array(FALLBACK_COUNT * 3);
    const scales = new Float32Array(FALLBACK_COUNT);

    for (let i = 0; i < FALLBACK_COUNT; i++) {
      const roll = Math.random();
      const kind = roll < 0.44 ? 0 : roll < 0.85 ? 1 : 2;
      const [r, g, b] = paletteForKind(kind);
      // Fine delicate glowing embers & ash specks (~55% smaller than previous scale)
      const size =
        kind === 1
          ? 0.042 + Math.random() * 0.044
          : kind === 2
            ? 0.045 + Math.random() * 0.045
            : 0.028 + Math.random() * 0.03;

      const x = (Math.random() - 0.5) * 38;
      const y = Math.random() * 12 - 1;
      const z = (Math.random() - 0.5) * 38;

      this.cpuParticles.push({
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * 0.6,
        vy: kind === 1 ? 0.5 + Math.random() * 1.1 : 0.15 + Math.random() * 0.45,
        vz: (Math.random() - 0.5) * 0.6,
        life: Math.random(),
        kind,
        size,
        r,
        g,
        b,
        baseR: r,
        baseG: g,
        baseB: b,
      });

      const i3 = i * 3;
      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = z;
      colors[i3] = r;
      colors[i3 + 1] = g;
      colors[i3 + 2] = b;
      scales[i] = size;
    }

    const posAttr = new InstancedBufferAttribute(positions, 3);
    const colAttr = new InstancedBufferAttribute(colors, 3);
    const scaleAttr = new InstancedBufferAttribute(scales, 1);
    posAttr.setUsage(DynamicDrawUsage);
    colAttr.setUsage(DynamicDrawUsage);
    scaleAttr.setUsage(DynamicDrawUsage);

    // Crisp camera-facing radial soft-glow sprite shader (runs natively on WebGL 2 via TSL)
    const spriteMat = new SpriteNodeMaterial({
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    const pUv = uv().sub(vec2(0.5, 0.5)).mul(2.0);
    const dist = length(pUv);
    const distSq = dist.mul(dist);
    const hotCore = exp(distSq.mul(-12.0));
    const softHalo = exp(distSq.mul(-3.6)).mul(smoothstep(1.0, 0.2, dist));
    const nearCameraFade = smoothstep(0.65, 2.5, abs(positionView.z));

    const posNode = instancedBufferAttribute<'vec3'>(posAttr, 'vec3');
    const colNode = instancedBufferAttribute<'vec3'>(colAttr, 'vec3');
    const scaleNode = instancedBufferAttribute<'float'>(scaleAttr, 'float');

    spriteMat.positionNode = posNode;
    spriteMat.scaleNode = scaleNode;
    spriteMat.colorNode = colNode.mul(float(0.55).add(hotCore.mul(1.85)));
    spriteMat.opacityNode = clamp(softHalo.mul(0.88).add(hotCore.mul(0.45)), 0.0, 1.0).mul(
      nearCameraFade,
    );

    const sprite = new Sprite(spriteMat);
    sprite.count = FALLBACK_COUNT;
    sprite.frustumCulled = false;
    sprite.renderOrder = 4;
    scene.add(sprite);

    this.fallbackPosAttr = posAttr;
    this.fallbackColAttr = colAttr;
    this.fallbackScaleAttr = scaleAttr;
    this.fallbackMaterial = spriteMat;
    this.fallbackSprite = sprite;
  }

  public update(
    dt: number,
    time: number,
    playerPos: Vec3Like,
    stormIntensity = 0.35,
  ): void {
    if (!this.initialized || this.disposed) return;

    const clampedDt = Math.min(0.05, Math.max(0.001, dt));

    if (this.mode === 'compute' && this.computeNode && this.renderer) {
      this.uDelta.value = clampedDt;
      this.uTime.value = time;
      this.uPlayerPos.value.set(playerPos.x, playerPos.y, playerPos.z);
      this.uStormIntensity.value = Math.min(2.5, Math.max(0, stormIntensity));

      if (this.impulseFramesRemaining > 0) {
        this.impulseFramesRemaining -= 1;
      } else {
        this.uImpulseStrength.value = 0;
      }

      if (!this.computeInFlight) {
        this.computeInFlight = true;
        this.renderer
          .computeAsync(this.computeNode)
          .then(() => {
            this.computeInFlight = false;
          })
          .catch(() => {
            this.computeInFlight = false;
            if (!this.disposed && this.scene) {
              this.cleanupCompute();
              this.initFallbackParticles(this.scene);
              this.mode = 'instanced';
              this.count = FALLBACK_COUNT;
            }
          });
      }
      return;
    }

    if (this.fallbackSprite) {
      this.updateFallbackCpu(clampedDt, time, playerPos, stormIntensity);
    }
  }

  private updateFallbackCpu(
    dt: number,
    time: number,
    playerPos: Vec3Like,
    stormIntensity: number,
  ): void {
    const posAttr = this.fallbackPosAttr;
    const colAttr = this.fallbackColAttr;
    const scaleAttr = this.fallbackScaleAttr;
    if (!posAttr || !colAttr || !scaleAttr) return;

    const posArr = posAttr.array as Float32Array;
    const colArr = colAttr.array as Float32Array;
    const scaleArr = scaleAttr.array as Float32Array;

    const stormScale = 1 + stormIntensity * 2.0;
    const drag = Math.max(0.84, 1 - dt * 1.25);

    for (let i = 0; i < this.cpuParticles.length; i++) {
      const p = this.cpuParticles[i];

      const phase = time * 0.85 + i * 0.37;
      p.vx += Math.sin(phase + p.z * 0.12) * 0.55 * stormScale * dt;
      p.vz += Math.cos(phase * 0.8 + p.x * 0.12) * 0.55 * stormScale * dt;
      const targetVy = (p.kind === 1 ? 1.15 : 0.35) * (0.85 + stormIntensity * 0.65);
      p.vy += (targetVy - p.vy) * dt * 1.8;

      // Player wake
      const dxP = p.x - playerPos.x;
      const dyP = p.y - playerPos.y;
      const dzP = p.z - playerPos.z;
      const distP = Math.sqrt(dxP * dxP + dyP * dyP + dzP * dzP) + 0.001;
      if (distP < 2.5) {
        const push = (1 - distP / 2.5) * 4.2 * dt;
        p.vx += (dxP / distP) * push;
        p.vy += (dyP / distP) * push;
        p.vz += (dzP / distP) * push;
      }

      // Vortex
      if (this.vortexActive && this.vortexStrength > 0.01) {
        const dxV = this.vortexPos.x - p.x;
        const dyV = this.vortexPos.y - p.y;
        const dzV = this.vortexPos.z - p.z;
        const distV = Math.sqrt(dxV * dxV + dyV * dyV + dzV * dzV) + 0.001;
        if (distV < 17) {
          const f = (1 - distV / 17) * this.vortexStrength * dt;
          const ix = dxV / distV;
          const iy = dyV / distV;
          const iz = dzV / distV;
          const tx = -iz;
          const tz = ix;
          p.vx += (ix * 12 + tx * 20) * f;
          p.vy += (iy * 10 + 6.5) * f;
          p.vz += (iz * 12 + tz * 20) * f;
        }
      }

      p.vx *= drag;
      p.vy *= drag;
      p.vz *= drag;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.life += dt * (0.16 + (i % 7) * 0.025);

      const colorLerp = Math.min(1, dt * 2.0);
      p.r += (p.baseR - p.r) * colorLerp;
      p.g += (p.baseG - p.g) * colorLerp;
      p.b += (p.baseB - p.b) * colorLerp;

      const relX = Math.abs(p.x - playerPos.x);
      const relZ = Math.abs(p.z - playerPos.z);
      const relY = p.y - playerPos.y;

      if (p.life >= 1 || relX > 22 || relZ > 22 || relY > 14 || relY < -3) {
        p.x = playerPos.x + (Math.random() - 0.5) * 38;
        p.y = playerPos.y + Math.random() * 7 - 0.8;
        p.z = playerPos.z + (Math.random() - 0.5) * 38;
        p.vx = (Math.random() - 0.5) * 0.55;
        p.vy = 0.25 + Math.random() * 0.75;
        p.vz = (Math.random() - 0.5) * 0.55;
        p.life = 0;
        p.r = p.baseR;
        p.g = p.baseG;
        p.b = p.baseB;
      }

      const fade =
        Math.min(1, p.life / 0.14) * Math.min(1, Math.max(0, (1 - p.life) / 0.28));
      const i3 = i * 3;
      posArr[i3] = p.x;
      posArr[i3 + 1] = p.y;
      posArr[i3 + 2] = p.z;
      colArr[i3] = p.r * fade;
      colArr[i3 + 1] = p.g * fade;
      colArr[i3 + 2] = p.b * fade;
      scaleArr[i] = Math.max(0.001, p.size * (0.7 + fade * 0.6));
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    scaleAttr.needsUpdate = true;
  }

  public emitBurst(pos: Vec3Like, strength = 1.0, colorHex = 0xffc64b): void {
    this.burstColorTemp.setHex(colorHex);
    const cr = this.burstColorTemp.r * 2.6;
    const cg = this.burstColorTemp.g * 2.6;
    const cb = this.burstColorTemp.b * 2.6;

    if (this.mode === 'compute') {
      this.uImpulsePos.value.set(pos.x, pos.y, pos.z);
      this.uImpulseStrength.value = Math.max(this.uImpulseStrength.value, strength);
      this.uImpulseColor.value.set(cr, cg, cb);
      this.impulseFramesRemaining = 2;
      return;
    }

    // Apply burst immediately on fallback CPU particles
    let spawned = 0;
    for (let i = 0; i < this.cpuParticles.length; i++) {
      const p = this.cpuParticles[i];
      const dx = p.x - pos.x;
      const dy = p.y - pos.y;
      const dz = p.z - pos.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.001;
      if (dist < 9.0) {
        const f = (1 - dist / 9.0) * strength * 10;
        p.vx += (dx / dist) * f;
        p.vy += (dy / dist + 0.45) * f;
        p.vz += (dz / dist) * f;
        if (dist < 4.5) {
          p.r = cr;
          p.g = cg;
          p.b = cb;
          p.life = 0.25;
        }
      } else if (spawned < 36) {
        spawned += 1;
        const theta = Math.random() * Math.PI * 2;
        const speed = (2.5 + Math.random() * 5.5) * strength;
        p.x = pos.x + (Math.random() - 0.5) * 0.4;
        p.y = pos.y + (Math.random() - 0.5) * 0.4;
        p.z = pos.z + (Math.random() - 0.5) * 0.4;
        p.vx = Math.cos(theta) * speed;
        p.vy = (1.2 + Math.random() * 3.8) * strength;
        p.vz = Math.sin(theta) * speed;
        p.r = cr;
        p.g = cg;
        p.b = cb;
        p.life = 0.1;
      }
    }
  }

  public setVortex(pos: Vec3Like | null, strength = 1.0): void {
    if (!pos || strength <= 0.001) {
      this.vortexActive = false;
      this.vortexStrength = 0;
      this.uVortexStrength.value = 0;
      return;
    }
    this.vortexActive = true;
    this.vortexPos.set(pos.x, pos.y, pos.z);
    this.vortexStrength = strength;
    this.uVortexPos.value.set(pos.x, pos.y, pos.z);
    this.uVortexStrength.value = strength;
  }

  private cleanupCompute(): void {
    if (this.computeSprite && this.scene) {
      this.scene.remove(this.computeSprite);
    }
    if (this.computeMaterial) {
      this.computeMaterial.dispose();
    }
    this.computeSprite = null;
    this.computeMaterial = null;
    this.computeNode = null;
  }

  public dispose(): void {
    this.disposed = true;
    this.initialized = false;
    this.cleanupCompute();

    if (this.fallbackSprite && this.scene) {
      this.scene.remove(this.fallbackSprite);
    }
    if (this.fallbackMaterial) {
      this.fallbackMaterial.dispose();
    }
    this.fallbackSprite = null;
    this.fallbackMaterial = null;
    this.fallbackPosAttr = null;
    this.fallbackColAttr = null;
    this.fallbackScaleAttr = null;
    this.cpuParticles = [];
    this.scene = null;
    this.renderer = null;
  }
}
