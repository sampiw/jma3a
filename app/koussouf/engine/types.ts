export type QualityPreset = 'flagship' | 'ultra' | 'battery';

export type RendererBackend = 'webgpu' | 'webgl2';

export type ParticleMode = 'compute' | 'instanced';

export interface PerfStats {
  fps: number;
  frameMs: number;
  dpr: number;
  drawCalls: number;
  triangles: number;
  backend: RendererBackend;
  particleMode: ParticleMode;
}

export type OathId = 'rih' | 'nhas' | 'koussouf';

export type ActId = 0 | 1 | 2 | 3;

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface MaterialUpdateOptions {
  bossPhase: number;
  oathColor: number;
  astralCharge: number;
  playerVel: number;
}
