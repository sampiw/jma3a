import {
  AgXToneMapping,
  BackSide,
  BoxGeometry,
  Color,
  FogExp2,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  PerspectiveCamera,
  PostProcessing,
  RenderTarget,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  WebGPURenderer,
} from 'three/webgpu';
import {
  clamp,
  float,
  length,
  luminance,
  mix,
  pass,
  screenUV,
  smoothstep,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { ParticleMode, PerfStats, QualityPreset, RendererBackend } from './types';

interface PresetConfig {
  minDpr: number;
  maxDpr: number;
  initialDpr: number;
  bloomStrength: number;
  bloomScale: number;
  usePostProcessing: boolean;
}

const PRESET_CONFIGS: Record<QualityPreset, PresetConfig> = {
  battery: {
    minDpr: 1.0,
    maxDpr: 1.25,
    initialDpr: 1.1,
    bloomStrength: 0.3,
    bloomScale: 0.4,
    usePostProcessing: true,
  },
  flagship: {
    minDpr: 1.0,
    maxDpr: 1.65,
    initialDpr: 1.45,
    bloomStrength: 0.46,
    bloomScale: 0.5,
    usePostProcessing: true,
  },
  ultra: {
    minDpr: 1.25,
    maxDpr: 2.0,
    initialDpr: 1.8,
    bloomStrength: 0.56,
    bloomScale: 0.5,
    usePostProcessing: true,
  },
};

export class KoussoufRenderer {
  public scene: Scene;
  public camera: PerspectiveCamera;
  public renderer!: WebGPURenderer;
  public backend: RendererBackend = 'webgl2';
  public preset: QualityPreset = 'flagship';
  public particleMode: ParticleMode = 'instanced';

  private container: HTMLElement | null = null;
  private postProcessing: PostProcessing | null = null;
  private postProcessingActive = false;
  private envRenderTarget: RenderTarget | null = null;
  private bloomNode: ReturnType<typeof bloom> | null = null;
  private disposed = false;

  // Post-processing dynamic uniforms
  private readonly uBloomStrength = uniform(0.46);
  private readonly uFlashColor = uniform(new Vector3(1.0, 0.82, 0.35));
  private readonly uFlashIntensity = uniform(0.0);
  private readonly uTimeSlow = uniform(0.0);

  private flashValue = 0;
  private timeSlowTarget = 0;
  private timeSlowCurrent = 0;

  // Dynamic resolution scaler & perf metrics
  private currentDpr = 1.25;
  private rollingFrameMs = 16.67;
  private fpsEstimate = 60;
  private dprAdjustCooldown = 1.0;
  private lastDrawCalls = 0;
  private lastTriangles = 0;
  private width = 1280;
  private height = 720;

  constructor() {
    this.scene = new Scene();
    this.scene.background = new Color(0x0e1428);
    this.scene.fog = new FogExp2(0x111830, 0.0034);

    this.camera = new PerspectiveCamera(52, 16 / 9, 0.2, 320);
    this.camera.position.set(0, 3.2, 10);
  }

  public async init(
    container: HTMLElement,
    preset: QualityPreset = 'flagship',
  ): Promise<RendererBackend> {
    this.container = container;
    this.preset = preset;
    this.disposed = false;

    const rect = container.getBoundingClientRect();
    this.width = Math.max(1, Math.round(rect.width || window.innerWidth || 844));
    this.height = Math.max(1, Math.round(rect.height || window.innerHeight || 390));

    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    // Try native WebGPU first; automatically fall back to WebGL 2 if WebGPU adapter/device fails.
    let created: WebGPURenderer | null = null;
    const preferWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator;

    if (preferWebGPU) {
      try {
        const candidate = new WebGPURenderer({
          antialias: preset !== 'battery',
          powerPreference: 'high-performance',
        });
        await candidate.init();
        created = candidate;
      } catch {
        created = null;
      }
    }

    if (!created) {
      const fallback = new WebGPURenderer({
        forceWebGL: true,
        antialias: preset !== 'battery',
        powerPreference: 'high-performance',
      });
      await fallback.init();
      created = fallback;
    }

    if (this.disposed) {
      try {
        await created.dispose();
      } catch {
        // Ignore disposal error on already-cancelled init
      }
      return 'webgl2';
    }

    this.renderer = created;
    const isWebGPU =
      (created.backend as { isWebGPUBackend?: boolean } | undefined)?.isWebGPUBackend === true;
    this.backend = isWebGPU ? 'webgpu' : 'webgl2';

    this.renderer.toneMapping = AgXToneMapping;
    this.renderer.toneMappingExposure = 1.32;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;

    const bounds = this.getDprBounds(preset);
    this.currentDpr = Math.min(bounds.maxDpr, Math.max(bounds.minDpr, bounds.initialDpr));
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(this.width, this.height, false);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.style.userSelect = 'none';

    container.replaceChildren(canvas);

    this.buildEclipseEnvironment();
    this.buildPostProcessing();
    this.applyPresetSettings(preset);

    return this.backend;
  }

  private getDprBounds(preset: QualityPreset): PresetConfig {
    const base = PRESET_CONFIGS[preset];
    const nativeDpr =
      typeof window !== 'undefined' ? Math.max(1, window.devicePixelRatio || 1) : 1;
    const maxDpr = Math.min(base.maxDpr, Math.max(1, nativeDpr));
    const minDpr = Math.min(base.minDpr, maxDpr);
    const initialDpr = Math.min(maxDpr, Math.max(minDpr, base.initialDpr));
    return {
      ...base,
      minDpr,
      maxDpr,
      initialDpr,
    };
  }

  private buildEclipseEnvironment(): void {
    try {
      const envScene = new Scene();
      const disposableGeos: Array<{ dispose(): void }> = [];
      const disposableMats: Array<{ dispose(): void }> = [];

      // Luminous moonlit night-indigo atmospheric shell for BDO metallic & basalt sheen
      const skyGeo = new SphereGeometry(30, 24, 16);
      const skyMat = new MeshBasicMaterial({
        color: new Color(0x142044),
        side: BackSide,
      });
      envScene.add(new Mesh(skyGeo, skyMat));
      disposableGeos.push(skyGeo);
      disposableMats.push(skyMat);

      // Blazing Black Sun corona ring along -Z (crisp molten-gold reflections on armor & brass)
      const coronaGeo = new TorusGeometry(5.6, 0.72, 16, 48);
      const coronaMat = new MeshBasicMaterial({
        color: new Color(4.6, 2.75, 0.88),
      });
      const corona = new Mesh(coronaGeo, coronaMat);
      corona.position.set(0, 7.2, -20);
      corona.lookAt(0, 0, 0);
      envScene.add(corona);
      disposableGeos.push(coronaGeo);
      disposableMats.push(coronaMat);

      // Pitch-black solar occlusion disc inside corona
      const coreGeo = new SphereGeometry(4.6, 20, 16);
      const coreMat = new MeshBasicMaterial({
        color: new Color(0x020206),
      });
      const core = new Mesh(coreGeo, coreMat);
      core.position.set(0, 7.2, -19.5);
      envScene.add(core);
      disposableGeos.push(coreGeo);
      disposableMats.push(coreMat);

      // Rich cool moonlit indigo zenith bounce so sculpted armor & masonry read vividly
      const zenithGeo = new BoxGeometry(28, 0.8, 28);
      const zenithMat = new MeshBasicMaterial({
        color: new Color(0.68, 0.92, 1.85),
      });
      const zenith = new Mesh(zenithGeo, zenithMat);
      zenith.position.set(0, 18, 0);
      envScene.add(zenith);
      disposableGeos.push(zenithGeo);
      disposableMats.push(zenithMat);

      // Warm golden amber horizon & brazier reflection strips left and right
      const sideGeo = new BoxGeometry(1.6, 4.2, 24);
      const sideMat = new MeshBasicMaterial({
        color: new Color(2.35, 1.28, 0.42),
      });
      const leftStrip = new Mesh(sideGeo, sideMat);
      leftStrip.position.set(-16, 1.5, -4);
      const rightStrip = new Mesh(sideGeo, sideMat);
      rightStrip.position.set(16, 1.5, -4);
      envScene.add(leftStrip, rightStrip);
      disposableGeos.push(sideGeo);
      disposableMats.push(sideMat);

      // Soft warm-indigo rear fill panel behind camera so Tariq's armor & back details shine
      const rearGeo = new BoxGeometry(18, 8, 1);
      const rearMat = new MeshBasicMaterial({
        color: new Color(0.52, 0.68, 1.25),
      });
      const rearFill = new Mesh(rearGeo, rearMat);
      rearFill.position.set(0, 5, 18);
      envScene.add(rearFill);
      disposableGeos.push(rearGeo);
      disposableMats.push(rearMat);

      // Warm indigo-bronze floor bounce from below
      const nadirGeo = new BoxGeometry(24, 0.8, 24);
      const nadirMat = new MeshBasicMaterial({
        color: new Color(0.26, 0.2, 0.44),
      });
      const nadir = new Mesh(nadirGeo, nadirMat);
      nadir.position.set(0, -14, 0);
      envScene.add(nadir);
      disposableGeos.push(nadirGeo);
      disposableMats.push(nadirMat);

      const pmrem = new PMREMGenerator(this.renderer);
      this.envRenderTarget = pmrem.fromScene(envScene, 0.035);
      this.scene.environment = this.envRenderTarget.texture;
      this.scene.environmentIntensity = 1.55;

      pmrem.dispose();
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    } catch {
      // Gracefully keep direct lighting if PMREM fails on a constrained GPU
      this.scene.environment = null;
    }
  }

  private buildPostProcessing(): void {
    try {
      const pp = new PostProcessing(this.renderer);
      const scenePass = pass(this.scene, this.camera);
      const scenePassColor = scenePass.getTextureNode('output');

      // Half-resolution selective HDR bloom blazing on molten blades, BDO VFX, embers & corona
      const bloomPass = bloom(scenePassColor, this.uBloomStrength, 0.46, 0.94);
      bloomPass.setResolutionScale(0.5);
      this.bloomNode = bloomPass;

      const hdrColor = scenePassColor.rgb.add(bloomPass.rgb);

      // Subtle cinematic vignette keeping daylight OLED readability high
      const centered = screenUV.sub(vec2(0.5, 0.5)).mul(vec2(1.12, 1.0));
      const radialDist = length(centered);
      const vignette = smoothstep(0.96, 0.34, radialDist);
      const vignetted = hdrColor.mul(mix(float(0.74), float(1.0), vignette));

      // Eclipse Time-Slow cool indigo-violet desaturation + subtle edge aura
      const luma = luminance(vignetted);
      const eclipseDesat = vec3(luma.mul(0.68), luma.mul(0.76), luma.mul(1.16));
      const slowEdge = smoothstep(0.28, 0.85, radialDist).mul(this.uTimeSlow);
      const timeSlowed = mix(vignetted, eclipseDesat, this.uTimeSlow.mul(0.62)).add(
        vec3(0.18, 0.12, 0.45).mul(slowEdge.mul(0.45)),
      );

      // Impact flash (Perfect Deflect molten gold burst / damage crimson edge pulse)
      const edgeWeight = mix(float(0.38), float(1.0), smoothstep(0.18, 0.82, radialDist));
      const flashed = timeSlowed.add(
        this.uFlashColor.mul(this.uFlashIntensity.mul(edgeWeight)),
      );

      pp.outputNode = vec4(clamp(flashed, vec3(0.0), vec3(12.0)), float(1.0));

      this.postProcessing = pp;
      this.postProcessingActive = true;
    } catch {
      this.postProcessing = null;
      this.postProcessingActive = false;
    }
  }

  private applyPresetSettings(preset: QualityPreset): void {
    const cfg = this.getDprBounds(preset);
    this.uBloomStrength.value = cfg.bloomStrength;
    if (this.bloomNode) {
      this.bloomNode.setResolutionScale(cfg.bloomScale);
    }
    this.currentDpr = Math.min(cfg.maxDpr, Math.max(cfg.minDpr, cfg.initialDpr));
    if (this.renderer) {
      this.renderer.setPixelRatio(this.currentDpr);
    }
  }

  public setPreset(preset: QualityPreset): void {
    this.preset = preset;
    this.applyPresetSettings(preset);
    this.dprAdjustCooldown = 0.6;
  }

  public setParticleMode(mode: ParticleMode): void {
    this.particleMode = mode;
  }

  public triggerFlash(r: number, g: number, b: number, intensity: number): void {
    this.uFlashColor.value.set(r, g, b);
    this.flashValue = Math.max(this.flashValue, Math.min(1.8, Math.max(0, intensity)));
    this.uFlashIntensity.value = this.flashValue;
  }

  public setTimeSlow(amount: number): void {
    this.timeSlowTarget = Math.min(1, Math.max(0, amount));
  }

  public resize(): void {
    if (!this.renderer || !this.container) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth || this.width));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight || this.height));
    if (w === this.width && h === this.height) return;

    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public renderFrame(dt: number): void {
    if (!this.renderer || this.disposed) return;

    const clampedDt = Math.min(0.1, Math.max(0.001, dt));
    const frameMs = clampedDt * 1000;

    // Smooth rolling frame time & FPS estimate
    this.rollingFrameMs = this.rollingFrameMs * 0.92 + frameMs * 0.08;
    this.fpsEstimate = Math.min(120, Math.max(1, 1000 / Math.max(1, this.rollingFrameMs)));

    // Decay impact flash & smooth eclipse time-slow tint
    if (this.flashValue > 0.001) {
      this.flashValue *= Math.exp(-clampedDt * 8.5);
      if (this.flashValue < 0.002) this.flashValue = 0;
      this.uFlashIntensity.value = this.flashValue;
    }

    const slowLerp = 1 - Math.exp(-clampedDt * 12);
    this.timeSlowCurrent += (this.timeSlowTarget - this.timeSlowCurrent) * slowLerp;
    if (Math.abs(this.timeSlowCurrent) < 0.001 && this.timeSlowTarget === 0) {
      this.timeSlowCurrent = 0;
    }
    this.uTimeSlow.value = this.timeSlowCurrent;

    // Dynamic Resolution Scaler tuned for iPhone 13 locked 60 FPS
    this.dprAdjustCooldown -= clampedDt;
    if (this.dprAdjustCooldown <= 0) {
      const bounds = this.getDprBounds(this.preset);
      let nextDpr = this.currentDpr;

      if (this.rollingFrameMs > 18.5 && this.currentDpr > bounds.minDpr + 0.01) {
        nextDpr = Math.max(bounds.minDpr, Number((this.currentDpr - 0.1).toFixed(2)));
      } else if (this.rollingFrameMs < 13.5 && this.currentDpr < bounds.maxDpr - 0.01) {
        nextDpr = Math.min(bounds.maxDpr, Number((this.currentDpr + 0.05).toFixed(2)));
      }

      if (nextDpr !== this.currentDpr) {
        this.currentDpr = nextDpr;
        this.renderer.setPixelRatio(this.currentDpr);
        this.dprAdjustCooldown = 0.75;
      } else {
        this.dprAdjustCooldown = 0.45;
      }
    }

    // Execute PostProcessing pass with automatic runtime fallback to direct render
    if (this.postProcessing && this.postProcessingActive) {
      try {
        this.postProcessing.render();
      } catch {
        this.postProcessingActive = false;
        this.renderer.render(this.scene, this.camera);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    const renderInfo = this.renderer.info?.render;
    if (renderInfo) {
      this.lastDrawCalls = renderInfo.drawCalls ?? renderInfo.frameCalls ?? 0;
      this.lastTriangles = renderInfo.triangles ?? 0;
    }
  }

  public getStats(): PerfStats {
    return {
      fps: Math.round(this.fpsEstimate),
      frameMs: Number(this.rollingFrameMs.toFixed(1)),
      dpr: Number(this.currentDpr.toFixed(2)),
      drawCalls: this.lastDrawCalls,
      triangles: this.lastTriangles,
      backend: this.backend,
      particleMode: this.particleMode,
    };
  }

  public dispose(): void {
    this.disposed = true;
    if (this.postProcessing) {
      try {
        this.postProcessing.dispose();
      } catch {
        // Ignore post-processing disposal errors
      }
      this.postProcessing = null;
      this.postProcessingActive = false;
    }

    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    this.scene.environment = null;

    if (this.renderer) {
      const dom = this.renderer.domElement;
      if (dom && dom.parentNode) {
        dom.parentNode.removeChild(dom);
      }
      try {
        void this.renderer.dispose();
      } catch {
        // Ignore disposal race
      }
    }
    this.container = null;
  }
}
