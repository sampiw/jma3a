import {
  AnimationAction,
  AnimationClip,
  AnimationMixer,
  DoubleSide,
  FrontSide,
  Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  SkinnedMesh,
} from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export type KoussoufModelKey =
  | 'tariq'
  | 'stalker'
  | 'sentinel'
  | 'weaver'
  | 'sultan';

export interface LoadedModelAsset {
  scene: Object3D;
  animations: AnimationClip[];
}

export type KoussoufModelBank = Record<KoussoufModelKey, LoadedModelAsset | null>;

export interface ClonedAnimatedModel {
  root: Object3D;
  mixer: AnimationMixer;
  clips: Record<string, AnimationAction>;
}

const MODEL_PATHS: Record<KoussoufModelKey, string> = {
  tariq: '/koussouf/models/tariq.glb',
  stalker: '/koussouf/models/stalker.glb',
  sentinel: '/koussouf/models/sentinel.glb',
  weaver: '/koussouf/models/weaver.glb',
  sultan: '/koussouf/models/sultan.glb',
};

const MODEL_KEYS: KoussoufModelKey[] = [
  'tariq',
  'stalker',
  'sentinel',
  'weaver',
  'sultan',
];

const DOUBLE_SIDED_NAME_RE =
  /cloth|veil|shroud|robe|mantle|scarf|sash|hood|cape|skirt|brocade|blade|hair/i;

function normalizeLoadedMaterial(mat: Material): void {
  const std = mat as MeshStandardMaterial | MeshPhysicalMaterial;
  const isClothOrCape = DOUBLE_SIDED_NAME_RE.test(mat.name || '');

  // Ensure both WebGPU and WebGL2 backends receive valid PBR parameters & tone mapping
  mat.toneMapped = true;
  if (isClothOrCape || mat.side === DoubleSide) {
    mat.side = DoubleSide;
  } else if (mat.side !== FrontSide) {
    mat.side = DoubleSide;
  }

  if ('envMapIntensity' in std && typeof std.envMapIntensity === 'number') {
    std.envMapIntensity = Math.max(std.envMapIntensity, 1.15);
  }

  // Clamp extreme roughness/metalness values to avoid NaN specular lobes in WebGPU TSL
  if ('roughness' in std && typeof std.roughness === 'number') {
    std.roughness = Math.min(Math.max(std.roughness, 0.08), 0.98);
  }
  if ('metalness' in std && typeof std.metalness === 'number') {
    std.metalness = Math.min(Math.max(std.metalness, 0.0), 1.0);
  }

  mat.needsUpdate = true;
}

function prepareLoadedScene(root: Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as Mesh | SkinnedMesh;
    if (!mesh.isMesh) return;

    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // Prevent skinned limb animations from being falsely frustum-culled
    if ((mesh as SkinnedMesh).isSkinnedMesh) {
      mesh.frustumCulled = false;
    }

    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const mat of mats) {
      normalizeLoadedMaterial(mat);
    }
  });
}

let cachedBank: KoussoufModelBank | null = null;
let inflightLoad: Promise<KoussoufModelBank> | null = null;

export async function loadKoussoufModels(
  onProgress?: (pct: number) => void,
): Promise<KoussoufModelBank> {
  if (cachedBank) {
    onProgress?.(100);
    return cachedBank;
  }

  if (inflightLoad) {
    const bank = await inflightLoad;
    onProgress?.(100);
    return bank;
  }

  inflightLoad = (async (): Promise<KoussoufModelBank> => {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/koussouf/draco/');
    dracoLoader.preload();

    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);

    const perFilePct: Record<KoussoufModelKey, number> = {
      tariq: 0,
      stalker: 0,
      sentinel: 0,
      weaver: 0,
      sultan: 0,
    };

    const emitProgress = () => {
      if (!onProgress) return;
      const sum =
        perFilePct.tariq +
        perFilePct.stalker +
        perFilePct.sentinel +
        perFilePct.weaver +
        perFilePct.sultan;
      onProgress(Math.min(100, Math.round(sum / MODEL_KEYS.length)));
    };

    const bank: KoussoufModelBank = {
      tariq: null,
      stalker: null,
      sentinel: null,
      weaver: null,
      sultan: null,
    };

    try {
      await Promise.all(
        MODEL_KEYS.map(async (key) => {
          const url = MODEL_PATHS[key];
          try {
            const gltf = await gltfLoader.loadAsync(url, (evt) => {
              if (evt.total > 0) {
                perFilePct[key] = Math.min(99, (evt.loaded / evt.total) * 100);
                emitProgress();
              }
            });
            const scene = gltf.scene as unknown as Object3D;
            const animations = (gltf.animations ?? []) as unknown as AnimationClip[];
            prepareLoadedScene(scene);
            bank[key] = { scene, animations };
          } catch (err) {
            console.warn(`[KOUSSOUF] Failed to load sculpted model "${key}" (${url}):`, err);
            bank[key] = null;
          } finally {
            perFilePct[key] = 100;
            emitProgress();
          }
        }),
      );
    } finally {
      dracoLoader.dispose();
    }

    cachedBank = bank;
    onProgress?.(100);
    return bank;
  })();

  try {
    return await inflightLoad;
  } finally {
    inflightLoad = null;
  }
}

export function cloneAnimatedModel(asset: LoadedModelAsset): ClonedAnimatedModel {
  const root = cloneSkinned(
    asset.scene as unknown as Parameters<typeof cloneSkinned>[0],
  ) as unknown as Object3D;

  // Clone material instances so per-entity hit-flashes, dissolve, or emissive pulses never bleed across enemies
  root.traverse((obj) => {
    const mesh = obj as Mesh | SkinnedMesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if ((mesh as SkinnedMesh).isSkinnedMesh) {
      mesh.frustumCulled = false;
    }
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => {
        const cloned = m.clone();
        normalizeLoadedMaterial(cloned);
        return cloned;
      });
    } else if (mesh.material) {
      const cloned = mesh.material.clone();
      normalizeLoadedMaterial(cloned);
      mesh.material = cloned;
    }
  });

  const mixer = new AnimationMixer(root);
  const clips: Record<string, AnimationAction> = {};

  for (const clip of asset.animations) {
    const action = mixer.clipAction(clip);
    clips[clip.name] = action;
    // Also expose lowercase alias if unique so callers can look up either 'Idle' or 'idle'
    const lower = clip.name.toLowerCase();
    if (!(lower in clips)) {
      clips[lower] = action;
    }
  }

  return { root, mixer, clips };
}
