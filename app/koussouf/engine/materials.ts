import {
  AdditiveBlending,
  BackSide,
  Color,
  DataTexture,
  DoubleSide,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  UnsignedByteType,
  Vector3,
  type UniformNode,
} from 'three/webgpu';
import {
  abs,
  atan,
  clamp,
  cos,
  dot,
  float,
  fract,
  length,
  max,
  min,
  mix,
  mx_fractal_noise_float,
  normalize,
  positionLocal,
  positionViewDirection,
  positionWorld,
  pow,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  normalView,
  normalWorld,
} from 'three/tsl';
import type { MaterialUpdateOptions, RendererBackend } from './types';

export interface TelegraphMaterialInstance {
  material: MeshBasicNodeMaterial;
  setProgress: (progress: number) => void;
  setDangerTint: (r: number, g: number, b: number) => void;
  dispose: () => void;
}

export interface KoussoufMaterialLibrary {
  obsidianStone: MeshStandardNodeMaterial;
  zellijFloor: MeshStandardNodeMaterial;
  gildedBrass: MeshStandardNodeMaterial;
  heroArmor: MeshStandardNodeMaterial;
  heroCloak: MeshStandardNodeMaterial;
  eclipseBlade: MeshStandardNodeMaterial;
  enemyObsidian: MeshStandardNodeMaterial;
  enemyBrass: MeshStandardNodeMaterial;
  bossArmor: MeshStandardNodeMaterial;
  bossWings: MeshStandardNodeMaterial;
  eclipseSky: MeshBasicNodeMaterial;
  brazierFire: MeshBasicNodeMaterial;
  shrineFlame: MeshBasicNodeMaterial;
  echoCrystal: MeshStandardNodeMaterial;
  slashRibbon: MeshBasicNodeMaterial;
  telegraphDanger: MeshBasicNodeMaterial;
  telegraphParryGlint: MeshBasicNodeMaterial;
  contactShadow: MeshBasicNodeMaterial;
  createTelegraphMaterial: () => TelegraphMaterialInstance;
  update: (time: number, dt: number, opts: MaterialUpdateOptions) => void;
  dispose: () => void;
}

function createPlaceholderTexture(r: number, g: number, b: number): DataTexture {
  const data = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) {
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = 255;
  }
  const tex = new DataTexture(data, 4, 4, RGBAFormat, UnsignedByteType);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createKoussoufMaterials(
  rendererBackend: RendererBackend,
): KoussoufMaterialLibrary {
  // Shared live uniforms driven every frame by update()
  const uTime = uniform(0.0);
  const uBossPhase = uniform(1.0);
  const uOathColor = uniform(new Vector3(1.0, 0.72, 0.25));
  const uAstralCharge = uniform(0.0);
  const uPlayerVel = uniform(0.0);

  // Texture load blend uniforms (0 = pure procedural TSL, 1 = Nano Banana texture blended with TSL)
  const uObsidianLoaded = uniform(0.0);
  const uZellijLoaded = uniform(0.0);
  const uBrassLoaded = uniform(0.0);

  const placeholderObsidian = createPlaceholderTexture(20, 21, 30);
  const placeholderZellij = createPlaceholderTexture(18, 22, 42);
  const placeholderBrass = createPlaceholderTexture(148, 114, 52);

  const managedTextures: Texture[] = [
    placeholderObsidian,
    placeholderZellij,
    placeholderBrass,
  ];
  const managedMaterials: Array<{ dispose: () => void }> = [];
  const tempColor = new Color();

  // World-space triplanar-blended UV coordinates so walkways & vertical arches both stay razor-sharp
  const stoneWallUv = vec2(
    positionWorld.x.add(positionWorld.z).mul(0.28),
    positionWorld.y.mul(0.28),
  );
  const stoneFloorUv = positionWorld.xz.mul(0.34);
  const stoneUv = mix(
    stoneWallUv,
    stoneFloorUv,
    smoothstep(0.45, 0.78, abs(normalWorld.y)),
  );
  const floorUv = positionWorld.xz.mul(0.24);
  const brassUv = uv().mul(2.0);

  const obsidianTexNode = texture(placeholderObsidian, stoneUv);
  const zellijTexNode = texture(placeholderZellij, floorUv);
  const brassTexNode = texture(placeholderBrass, brassUv);

  // Load Nano Banana PBR textures asynchronously without blocking first frame
  if (typeof window !== 'undefined') {
    const loader = new TextureLoader();
    const anisotropy = rendererBackend === 'webgpu' ? 8 : 4;

    const loadTiledTexture = (
      url: string,
      targetNode: typeof obsidianTexNode,
      loadedUniform: typeof uObsidianLoaded,
    ) => {
      loader.load(
        url,
        (tex) => {
          tex.wrapS = RepeatWrapping;
          tex.wrapT = RepeatWrapping;
          tex.colorSpace = SRGBColorSpace;
          tex.anisotropy = anisotropy;
          tex.needsUpdate = true;
          targetNode.value = tex;
          loadedUniform.value = 1.0;
          managedTextures.push(tex);
        },
        undefined,
        () => {
          // Keep procedural TSL detail if texture is unavailable
        },
      );
    };

    loadTiledTexture(
      '/koussouf/textures/obsidian-stone.webp',
      obsidianTexNode,
      uObsidianLoaded,
    );
    loadTiledTexture(
      '/koussouf/textures/zellij-dark.webp',
      zellijTexNode,
      uZellijLoaded,
    );
    loadTiledTexture(
      '/koussouf/textures/gilded-brass.webp',
      brassTexNode,
      uBrassLoaded,
    );
  }

  // Shared Fresnel helper (view-space silhouette edge)
  const makeFresnel = (power: number) => {
    const ndotv = abs(dot(normalize(normalView), normalize(positionViewDirection)));
    return pow(clamp(float(1.0).sub(ndotv), 0.0, 1.0), float(power));
  };

  // ---------------------------------------------------------------------------
  // 1. OBSIDIAN STONE — carved volcanic masonry + wet mirror puddles + gold flecks
  // ---------------------------------------------------------------------------
  const obsidianStone = new MeshStandardNodeMaterial({
    metalness: 0.24,
    roughness: 0.62,
  });
  {
    const macroNoise = mx_fractal_noise_float(positionWorld.mul(0.24), 4, 2.1, 0.52)
      .mul(0.5)
      .add(0.5);
    const fineGrain = mx_fractal_noise_float(positionWorld.mul(1.85), 3, 2.0, 0.5)
      .mul(0.5)
      .add(0.5);

    // World-space wet puddle mask concentrated in discrete dark mirror pools on walkways
    const puddleNoise = mx_fractal_noise_float(
      vec3(positionWorld.x.mul(0.14), float(0.4), positionWorld.z.mul(0.14)),
      3,
      2.0,
      0.55,
    )
      .mul(0.5)
      .add(0.5);
    const upwardFace = smoothstep(0.58, 0.92, normalWorld.y);
    const wetMask = smoothstep(0.58, 0.75, puddleNoise).mul(upwardFace);

    // Subtle ancient gold mineral flecks
    const fleckNoise = mx_fractal_noise_float(positionWorld.mul(4.5), 2, 2.2, 0.5);
    const goldFlecks = smoothstep(0.6, 0.76, fleckNoise);

    // Abyssal height mist darkening gently below citadel causeway
    const heightMist = smoothstep(-10.0, 1.2, positionWorld.y);

    // Brightened ~1.8x moonlit carved obsidian basalt so relief & masonry read vividly on OLED
    const proceduralAlbedo = mix(
      vec3(0.052, 0.06, 0.095),
      vec3(0.145, 0.16, 0.22),
      clamp(macroNoise.mul(0.65).add(fineGrain.mul(0.35)), 0.0, 1.0),
    );
    const carvedTex = pow(
      clamp(obsidianTexNode.rgb, vec3(0.001), vec3(1.0)),
      vec3(1.2),
    ).mul(vec3(0.78, 0.82, 0.96));
    const texturedAlbedo = mix(
      proceduralAlbedo,
      carvedTex.add(proceduralAlbedo.mul(0.26)),
      uObsidianLoaded.mul(0.86),
    );
    // Wet puddles deepen obsidian for crisp mirror reflections of braziers & moonlit sky
    const wettedAlbedo = mix(texturedAlbedo, texturedAlbedo.mul(0.54), wetMask);
    const fleckedAlbedo = wettedAlbedo.add(vec3(0.95, 0.68, 0.22).mul(goldFlecks.mul(0.32)));

    obsidianStone.colorNode = fleckedAlbedo.mul(mix(float(0.42), float(1.0), heightMist));
    obsidianStone.roughnessNode = mix(
      mix(float(0.52), float(0.82), fineGrain),
      float(0.1),
      wetMask,
    );
    obsidianStone.metalnessNode = mix(float(0.18), float(0.52), wetMask.add(goldFlecks.mul(0.45)));
    obsidianStone.emissiveNode = vec3(0.92, 0.62, 0.18).mul(goldFlecks.mul(0.16));
  }
  managedMaterials.push(obsidianStone);

  // ---------------------------------------------------------------------------
  // 2. ZELLIJ FLOOR — fractured midnight 8-point Moroccan tile + molten gold seams
  // ---------------------------------------------------------------------------
  const zellijFloor = new MeshStandardNodeMaterial({
    metalness: 0.34,
    roughness: 0.32,
  });
  {
    const tilePos = positionWorld.xz.mul(0.45);
    const cellUv = fract(tilePos).sub(vec2(0.5, 0.5)).mul(2.0);

    // Dual-square 8-point Moroccan star (Rub el Hizb) SDF
    const dAxis = max(abs(cellUv.x), abs(cellUv.y));
    const dDiag = max(
      abs(cellUv.x.add(cellUv.y)),
      abs(cellUv.x.sub(cellUv.y)),
    ).mul(0.70710678);
    const starDist = min(dAxis, dDiag);
    const starBorder = smoothstep(0.72, 0.78, starDist).sub(
      smoothstep(0.82, 0.88, starDist),
    );
    const starInterior = smoothstep(0.75, 0.62, starDist);

    // Molten gold fracture cracks across the courtyard
    const crackField = abs(
      mx_fractal_noise_float(
        vec3(positionWorld.x.mul(0.17), float(1.3), positionWorld.z.mul(0.17)),
        4,
        2.15,
        0.52,
      ),
    );
    const moltenCrack = float(1.0).sub(smoothstep(0.0, 0.055, crackField));
    const crackPulse = sin(uTime.mul(2.1).add(positionWorld.z.mul(0.14)))
      .mul(0.28)
      .add(0.85);

    const proceduralTile = mix(
      vec3(0.042, 0.058, 0.125),
      vec3(0.118, 0.158, 0.285),
      starInterior,
    ).add(vec3(0.52, 0.38, 0.14).mul(starBorder.mul(0.5)));

    const richZellijTex = pow(
      clamp(zellijTexNode.rgb, vec3(0.001), vec3(1.0)),
      vec3(1.18),
    ).mul(vec3(0.95, 0.98, 1.15));

    zellijFloor.colorNode = mix(
      proceduralTile,
      richZellijTex.add(proceduralTile.mul(0.3)),
      uZellijLoaded.mul(0.85),
    );

    const wetSheen = mx_fractal_noise_float(
      vec3(positionWorld.x.mul(0.12), float(0.0), positionWorld.z.mul(0.12)),
      2,
      2.0,
      0.5,
    )
      .mul(0.5)
      .add(0.5);
    zellijFloor.roughnessNode = mix(
      float(0.14),
      float(0.44),
      clamp(wetSheen.sub(starInterior.mul(0.24)), 0.0, 1.0),
    );

    const seamGlowColor = mix(vec3(1.45, 0.82, 0.18), uOathColor, float(0.24));
    const bossBoost = float(0.85).add(uBossPhase.mul(0.3));
    zellijFloor.emissiveNode = seamGlowColor
      .mul(moltenCrack.mul(crackPulse).mul(2.35).mul(bossBoost))
      .add(vec3(0.68, 0.46, 0.14).mul(starBorder.mul(0.28)));
  }
  managedMaterials.push(zellijFloor);

  // ---------------------------------------------------------------------------
  // 3. GILDED BRASS — antique astrolabe bronze + oxidized crevices + runic filigree
  // ---------------------------------------------------------------------------
  const gildedBrass = new MeshStandardNodeMaterial({
    metalness: 0.92,
    roughness: 0.26,
  });
  {
    const patinaNoise = mx_fractal_noise_float(positionWorld.mul(1.35), 3, 2.0, 0.52)
      .mul(0.5)
      .add(0.5);
    const crevice = smoothstep(0.22, 0.56, patinaNoise);

    // Subtle astrolabe engraved line pattern
    const runeWave = abs(sin(uv().x.mul(25.1327)).mul(sin(uv().y.mul(25.1327))));
    const runeLine = smoothstep(0.92, 0.985, runeWave);
    const runePulse = sin(uTime.mul(2.4).add(positionWorld.y.mul(0.6)))
      .mul(0.35)
      .add(0.65);

    const baseBrass = mix(
      vec3(0.22, 0.15, 0.06),
      vec3(0.84, 0.64, 0.28),
      crevice,
    );
    gildedBrass.colorNode = mix(
      baseBrass,
      brassTexNode.rgb.mul(vec3(1.06, 0.95, 0.78)),
      uBrassLoaded.mul(0.72),
    );
    gildedBrass.roughnessNode = mix(float(0.46), float(0.2), crevice);
    gildedBrass.emissiveNode = mix(vec3(1.0, 0.66, 0.18), uOathColor, float(0.3))
      .mul(runeLine.mul(runePulse).mul(0.95));
  }
  managedMaterials.push(gildedBrass);

  // ---------------------------------------------------------------------------
  // 4. HERO ARMOR (Tariq) — sleek obsidian-slate PBR + dual-tone Fresnel rim
  // ---------------------------------------------------------------------------
  const heroArmor = new MeshStandardNodeMaterial({
    metalness: 0.78,
    roughness: 0.3,
  });
  {
    const detail = mx_fractal_noise_float(positionLocal.mul(6.0), 3, 2.0, 0.5)
      .mul(0.5)
      .add(0.5);
    const fresnel = makeFresnel(2.6);
    const filigree = smoothstep(0.68, 0.84, detail);
    const pulse = sin(uTime.mul(3.0)).mul(0.25).add(0.75);

    heroArmor.colorNode = mix(
      vec3(0.055, 0.062, 0.098),
      vec3(0.14, 0.15, 0.22),
      detail.mul(0.65),
    );
    heroArmor.roughnessNode = mix(float(0.22), float(0.38), detail);

    const coolRim = vec3(0.26, 0.36, 0.88).mul(fresnel.mul(0.82));
    const warmRim = mix(vec3(1.05, 0.74, 0.22), uOathColor, float(0.55))
      .mul(fresnel.mul(float(0.38).add(uAstralCharge.mul(0.95))));
    const filigreeGlow = uOathColor.mul(
      filigree.mul(pulse).mul(float(0.18).add(uAstralCharge.mul(0.65))),
    );
    heroArmor.emissiveNode = coolRim.add(warmRim).add(filigreeGlow);
  }
  managedMaterials.push(heroArmor);

  // ---------------------------------------------------------------------------
  // 5. HERO CLOAK — TSL vertex wave cloth simulation + glowing ember-dissolve hem
  // ---------------------------------------------------------------------------
  const heroCloak = new MeshStandardNodeMaterial({
    side: DoubleSide,
    transparent: true,
    metalness: 0.12,
    roughness: 0.76,
    depthWrite: true,
  });
  {
    const clothUv = uv();
    // Pin top shoulder edge (uv.y near 1), flow freely down to hem (uv.y near 0)
    const freeMask = smoothstep(0.95, 0.12, clothUv.y);
    const speedFactor = float(1.0).add(clamp(uPlayerVel.mul(0.28), 0.0, 2.4));

    const wave1 = sin(
      clothUv.y.mul(8.5).sub(uTime.mul(4.8).mul(speedFactor)).add(clothUv.x.mul(3.4)),
    );
    const wave2 = cos(
      clothUv.y.mul(13.0).sub(uTime.mul(7.2).mul(speedFactor)).sub(clothUv.x.mul(5.2)),
    );
    const billowZ = freeMask.mul(
      wave1.mul(0.075).add(wave2.mul(0.032)).add(clamp(uPlayerVel.mul(0.045), 0.0, 0.35)),
    );
    const flutterX = freeMask.mul(wave2.mul(0.04));

    heroCloak.positionNode = positionLocal.add(vec3(flutterX, float(0.0), billowZ));

    // Ember-dissolve ragged hem at bottom UV
    const ashNoise = mx_fractal_noise_float(
      vec3(clothUv.x.mul(5.5), clothUv.y.mul(6.0).sub(uTime.mul(0.95)), float(2.1)),
      3,
      2.1,
      0.55,
    )
      .mul(0.5)
      .add(0.5);
    const dissolveVal = clothUv.y.add(ashNoise.mul(0.28));
    const hemAlpha = smoothstep(0.18, 0.29, dissolveVal);
    const emberBand = smoothstep(0.17, 0.24, dissolveVal).sub(
      smoothstep(0.25, 0.34, dissolveVal),
    );

    const cloakFresnel = makeFresnel(2.2);
    heroCloak.colorNode = mix(
      vec3(0.03, 0.035, 0.08),
      vec3(0.075, 0.082, 0.165),
      clothUv.y,
    );
    heroCloak.emissiveNode = mix(vec3(1.5, 0.72, 0.16), uOathColor.mul(1.4), float(0.45))
      .mul(emberBand.mul(2.4))
      .add(vec3(0.16, 0.22, 0.55).mul(cloakFresnel.mul(0.42)));
    heroCloak.opacityNode = hemAlpha;
    heroCloak.alphaTest = 0.08;
  }
  managedMaterials.push(heroCloak);

  // ---------------------------------------------------------------------------
  // 6. ECLIPSE BLADE — obsidian spine -> molten gold plasma edge
  // ---------------------------------------------------------------------------
  const eclipseBlade = new MeshStandardNodeMaterial({
    metalness: 0.92,
    roughness: 0.18,
  });
  {
    const bUv = uv();
    const heatNoise = mx_fractal_noise_float(
      vec3(bUv.x.mul(4.0), bUv.y.mul(7.0).sub(uTime.mul(2.8)), uTime.mul(0.35)),
      3,
      2.0,
      0.5,
    )
      .mul(0.5)
      .add(0.5);

    const edgeMask = smoothstep(0.35, 0.96, bUv.x.add(heatNoise.mul(0.14)));
    const tipBoost = smoothstep(0.35, 1.0, bUv.y).mul(0.45);
    const chargeBoost = float(0.75).add(uAstralCharge.mul(1.65));

    eclipseBlade.colorNode = mix(
      vec3(0.03, 0.03, 0.055),
      vec3(0.95, 0.72, 0.26),
      edgeMask,
    );

    const moltenCore = mix(vec3(1.65, 0.92, 0.22), uOathColor.mul(1.8), float(0.5));
    const whiteHot = vec3(2.4, 2.05, 1.35);
    const edgeColor = mix(moltenCore, whiteHot, smoothstep(0.78, 0.98, edgeMask));

    eclipseBlade.emissiveNode = edgeColor.mul(
      edgeMask.add(tipBoost.mul(0.35)).mul(chargeBoost),
    );
  }
  managedMaterials.push(eclipseBlade);

  // ---------------------------------------------------------------------------
  // 7. ENEMY OBSIDIAN — Ramad Stalker & dark carapace with crimson-gold rim
  // ---------------------------------------------------------------------------
  const enemyObsidian = new MeshStandardNodeMaterial({
    metalness: 0.55,
    roughness: 0.36,
  });
  {
    const n = mx_fractal_noise_float(positionLocal.mul(4.8), 3, 2.0, 0.5)
      .mul(0.5)
      .add(0.5);
    const rim = makeFresnel(2.4);
    const vein = smoothstep(0.66, 0.82, n);

    enemyObsidian.colorNode = mix(
      vec3(0.04, 0.032, 0.055),
      vec3(0.11, 0.08, 0.12),
      n,
    );
    enemyObsidian.emissiveNode = vec3(0.95, 0.32, 0.14)
      .mul(rim.mul(0.65))
      .add(vec3(1.15, 0.48, 0.12).mul(vein.mul(0.38)));
  }
  managedMaterials.push(enemyObsidian);

  // ---------------------------------------------------------------------------
  // 8. ENEMY BRASS — Haris Al-Nhas Sentinel armor & Weaver astrolabe rings
  // ---------------------------------------------------------------------------
  const enemyBrass = new MeshStandardNodeMaterial({
    metalness: 0.88,
    roughness: 0.3,
  });
  {
    const n = mx_fractal_noise_float(positionLocal.mul(3.5), 3, 2.0, 0.5)
      .mul(0.5)
      .add(0.5);
    const rim = makeFresnel(2.8);
    const pulse = sin(uTime.mul(2.8)).mul(0.25).add(0.75);

    enemyBrass.colorNode = mix(
      vec3(0.26, 0.16, 0.06),
      vec3(0.78, 0.56, 0.22),
      n,
    );
    enemyBrass.emissiveNode = vec3(1.1, 0.52, 0.12).mul(rim.mul(0.55).mul(pulse));
  }
  managedMaterials.push(enemyBrass);

  // ---------------------------------------------------------------------------
  // 9. BOSS ARMOR (Sultan Al-Ghamam) — royal obsidian-gold regalia reacting to phase
  // ---------------------------------------------------------------------------
  const bossArmor = new MeshStandardNodeMaterial({
    metalness: 0.86,
    roughness: 0.22,
  });
  {
    const n = mx_fractal_noise_float(positionLocal.mul(4.0), 3, 2.0, 0.5)
      .mul(0.5)
      .add(0.5);
    const rim = makeFresnel(2.2);
    const phaseFactor = clamp(uBossPhase.sub(1.0).mul(0.5), 0.0, 1.0);
    const pulse = sin(uTime.mul(3.5)).mul(0.25).add(0.75);

    bossArmor.colorNode = mix(
      vec3(0.05, 0.04, 0.09),
      vec3(0.22, 0.16, 0.28),
      n.mul(0.6),
    );
    const sovereignRim = mix(
      vec3(1.3, 0.82, 0.2),
      vec3(1.15, 0.36, 1.55),
      phaseFactor,
    );
    const crackGlow = smoothstep(0.64, 0.82, n);
    bossArmor.emissiveNode = sovereignRim
      .mul(rim.mul(float(1.1).add(phaseFactor.mul(0.95))))
      .add(vec3(1.5, 0.76, 0.18).mul(crackGlow.mul(pulse).mul(float(0.4).add(phaseFactor))));
  }
  managedMaterials.push(bossArmor);

  // ---------------------------------------------------------------------------
  // 10. BOSS WINGS — vertex-animated ash-dissolving shadow wings
  // ---------------------------------------------------------------------------
  const bossWings = new MeshStandardNodeMaterial({
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    metalness: 0.2,
    roughness: 0.65,
  });
  {
    const wUv = uv();
    const span = smoothstep(0.05, 0.95, wUv.x);
    const flapSpeed = float(2.8).add(uBossPhase.mul(0.75));
    const flapZ = sin(uTime.mul(flapSpeed).sub(wUv.x.mul(2.8)))
      .mul(0.32)
      .mul(span);
    const featherWaveY = cos(uTime.mul(flapSpeed.mul(1.4)).add(wUv.y.mul(6.0)))
      .mul(0.1)
      .mul(span);
    bossWings.positionNode = positionLocal.add(vec3(float(0.0), featherWaveY, flapZ));

    const smokeNoise = mx_fractal_noise_float(
      vec3(wUv.x.mul(4.5).sub(uTime.mul(0.85)), wUv.y.mul(5.2).sub(uTime.mul(0.45)), float(3.7)),
      3,
      2.1,
      0.55,
    )
      .mul(0.5)
      .add(0.5);

    const edgeFade = float(1.0).sub(wUv.x.mul(0.72)).mul(smoothstep(0.0, 0.25, wUv.y));
    const dissolve = edgeFade.add(smokeNoise.mul(0.48));
    const wingAlpha = smoothstep(0.34, 0.56, dissolve);
    const coronaEdge = smoothstep(0.32, 0.44, dissolve).sub(
      smoothstep(0.48, 0.62, dissolve),
    );

    const phaseTint = clamp(uBossPhase.sub(1.0).mul(0.5), 0.0, 1.0);
    const edgeGlowColor = mix(
      vec3(1.55, 0.82, 0.2),
      vec3(1.3, 0.35, 1.75),
      phaseTint,
    );

    bossWings.colorNode = vec3(0.025, 0.018, 0.052);
    bossWings.emissiveNode = edgeGlowColor
      .mul(coronaEdge.mul(2.6))
      .add(vec3(0.42, 0.16, 0.72).mul(smokeNoise.mul(0.38)));
    bossWings.opacityNode = wingAlpha.mul(0.92);
  }
  managedMaterials.push(bossWings);

  // ---------------------------------------------------------------------------
  // 11. ECLIPSE SKY — Towering Black Sun + roaring corona flares + Atlas storm clouds
  // ---------------------------------------------------------------------------
  const eclipseSky = new MeshBasicNodeMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
  });
  {
    const dir = normalize(positionLocal);

    // Luminous moonlit night-indigo gradient: deep indigo nadir -> moonlit cobalt horizon -> velvet night zenith
    const h = clamp(dir.y, -1.0, 1.0);
    const horizonMask = pow(float(1.0).sub(abs(h)), float(4.0));
    const upperSky = mix(
      vec3(0.045, 0.065, 0.145),
      vec3(0.015, 0.024, 0.065),
      smoothstep(0.0, 0.68, h),
    );
    const lowerAbyss = mix(
      vec3(0.028, 0.036, 0.078),
      vec3(0.008, 0.01, 0.024),
      smoothstep(0.0, -0.5, h),
    );
    const baseSky = mix(lowerAbyss, upperSky, step(0.0, h));

    // Subtle Atlas mountain range silhouette along horizon
    const azim = atan(dir.x, dir.z);
    const ridgeNoise = mx_fractal_noise_float(
      vec3(azim.mul(2.4), float(0.5), float(1.7)),
      4,
      2.1,
      0.52,
    )
      .mul(0.5)
      .add(0.5);
    const mountainHeight = ridgeNoise.mul(0.085).add(0.01);
    const mountainMask = smoothstep(mountainHeight.add(0.012), mountainHeight.sub(0.008), dir.y)
      .mul(smoothstep(-0.08, 0.01, dir.y));

    // Brooding dark storm clouds rimmed softly near the eclipse
    const cloudSample = mx_fractal_noise_float(
      vec3(
        dir.x.mul(3.4).add(uTime.mul(0.022)),
        dir.y.mul(6.0),
        dir.z.mul(3.4).sub(uTime.mul(0.016)),
      ),
      4,
      2.05,
      0.54,
    )
      .mul(0.5)
      .add(0.5);
    const cloudDensity = smoothstep(0.48, 0.8, cloudSample).mul(
      smoothstep(-0.02, 0.35, dir.y),
    );

    // Towering Black Sun positioned ahead along -Z, framed crisply through the horseshoe arches
    const sunDir = normalize(vec3(0.0, 0.34, -0.94));
    const sunCos = dot(dir, sunDir);
    const sunAngle = clamp(float(1.0).sub(sunCos), 0.0, 2.0);

    // Animated roaring solar corona tendrils
    const flareNoise = mx_fractal_noise_float(
      vec3(
        dir.x.mul(9.0).add(uTime.mul(0.28)),
        dir.y.mul(9.0).sub(uTime.mul(0.22)),
        dir.z.mul(5.0).add(uTime.mul(0.15)),
      ),
      4,
      2.1,
      0.55,
    )
      .mul(0.5)
      .add(0.5);

    const discRadius = float(0.0135);
    const blackSunCore = smoothstep(discRadius.mul(1.03), discRadius.mul(0.88), sunAngle);

    // Razor-sharp blazing molten-gold diamond ring tightly hugging the Black Sun limb
    const ringDist = abs(sunAngle.sub(discRadius.mul(1.04)));
    const innerRing = smoothstep(0.0045, 0.0, ringDist);

    // Tight roaring fiery molten-gold outer corona flares (no milky sky washout)
    const outerCorona = pow(
      clamp(float(1.0).sub(sunAngle.mul(14.5)), 0.0, 1.0),
      float(3.6),
    ).mul(float(0.55).add(flareNoise.mul(1.25)));

    // Deep royal violet-indigo outer eclipse aura
    const violetHalo = pow(
      clamp(float(1.0).sub(sunAngle.mul(5.2)), 0.0, 1.0),
      float(3.0),
    ).mul(float(0.32).add(uBossPhase.mul(0.14)));

    // Combine sky layers with luminous moonlit night-indigo & warm golden horizon rim
    const horizonMist = vec3(0.14, 0.095, 0.16).mul(horizonMask.mul(0.48));
    const cloudLit = mix(vec3(0.028, 0.04, 0.092), vec3(0.24, 0.15, 0.18), violetHalo);
    let skyCol = baseSky.add(horizonMist);
    skyCol = mix(skyCol, cloudLit, cloudDensity.mul(0.52));

    // Add royal indigo aura + fiery molten-gold corona tendrils + blazing inner diamond ring
    const coronaColor = vec3(1.85, 0.92, 0.2).mul(outerCorona.mul(1.3));
    const ringColor = vec3(3.4, 1.95, 0.45).mul(innerRing.mul(1.75));
    const indigoAura = vec3(0.18, 0.08, 0.42).mul(violetHalo.mul(0.65));
    skyCol = skyCol.add(indigoAura).add(coronaColor).add(ringColor);

    // Carve pure pitch-black eclipse sun disc right in the center
    skyCol = mix(skyCol, vec3(0.002, 0.002, 0.005), blackSunCore);

    // Grounded Atlas mountain silhouette in front of distant mist
    skyCol = mix(skyCol, vec3(0.007, 0.007, 0.015), mountainMask.mul(0.92));

    eclipseSky.colorNode = skyCol;
  }
  managedMaterials.push(eclipseSky);

  // ---------------------------------------------------------------------------
  // 12. BRAZIER FIRE — animated flickering warm amber-gold flames
  // ---------------------------------------------------------------------------
  const brazierFire = new MeshBasicNodeMaterial({
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
  {
    const fUv = uv();
    const sway = sin(uTime.mul(7.5).add(fUv.y.mul(5.5)))
      .mul(0.09)
      .mul(fUv.y);
    brazierFire.positionNode = positionLocal.add(vec3(sway, float(0.0), sway.mul(0.6)));

    const flameNoise = mx_fractal_noise_float(
      vec3(fUv.x.mul(3.8), fUv.y.mul(4.2).sub(uTime.mul(3.6)), uTime.mul(0.5)),
      3,
      2.0,
      0.55,
    )
      .mul(0.5)
      .add(0.5);

    const centerX = abs(fUv.x.sub(0.5)).mul(2.0);
    const taper = float(1.0).sub(fUv.y.mul(0.82));
    const shape = smoothstep(taper, taper.sub(0.38), centerX.add(flameNoise.mul(0.32).sub(0.16)))
      .mul(smoothstep(0.0, 0.14, fUv.y))
      .mul(smoothstep(1.0, 0.25, fUv.y));

    const fireCol = mix(
      vec3(2.4, 0.58, 0.08),
      vec3(3.2, 2.35, 0.95),
      smoothstep(0.25, 0.85, shape.mul(float(1.0).sub(fUv.y.mul(0.5)))),
    );
    brazierFire.colorNode = fireCol;
    brazierFire.opacityNode = shape.mul(0.95);
  }
  managedMaterials.push(brazierFire);

  // ---------------------------------------------------------------------------
  // 13. SHRINE FLAME — sacred Fanous golden-saffron astral flame
  // ---------------------------------------------------------------------------
  const shrineFlame = new MeshBasicNodeMaterial({
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
  {
    const sUv = uv();
    const helix = sin(uTime.mul(5.4).add(sUv.y.mul(7.0))).mul(0.07).mul(sUv.y);
    shrineFlame.positionNode = positionLocal.add(vec3(helix, float(0.0), helix.mul(-0.7)));

    const n = mx_fractal_noise_float(
      vec3(sUv.x.mul(4.0), sUv.y.mul(4.5).sub(uTime.mul(2.9)), uTime.mul(0.4)),
      3,
      2.0,
      0.55,
    )
      .mul(0.5)
      .add(0.5);
    const radial = abs(sUv.x.sub(0.5)).mul(2.0);
    const envelope = smoothstep(
      float(0.92).sub(sUv.y.mul(0.75)),
      float(0.15),
      radial.add(n.mul(0.24).sub(0.12)),
    )
      .mul(smoothstep(0.0, 0.15, sUv.y))
      .mul(smoothstep(1.0, 0.18, sUv.y));

    const sacredGold = mix(vec3(2.2, 1.35, 0.28), vec3(3.4, 3.05, 2.2), envelope);
    shrineFlame.colorNode = sacredGold;
    shrineFlame.opacityNode = envelope.mul(0.95);
  }
  managedMaterials.push(shrineFlame);

  // ---------------------------------------------------------------------------
  // 14. ECHO CRYSTAL — astral-violet & pale-gold lore monolith crystal
  // ---------------------------------------------------------------------------
  const echoCrystal = new MeshStandardNodeMaterial({
    transparent: true,
    metalness: 0.45,
    roughness: 0.14,
  });
  {
    const rim = makeFresnel(2.0);
    const shimmer = mx_fractal_noise_float(
      positionLocal.mul(3.2).add(vec3(float(0.0), uTime.mul(0.75), float(0.0))),
      3,
      2.0,
      0.5,
    )
      .mul(0.5)
      .add(0.5);
    const pulse = sin(uTime.mul(2.6)).mul(0.28).add(0.85);

    echoCrystal.colorNode = mix(
      vec3(0.24, 0.14, 0.56),
      vec3(0.82, 0.72, 1.0),
      shimmer.mul(0.65),
    );
    echoCrystal.emissiveNode = mix(
      vec3(0.75, 0.42, 1.85),
      vec3(1.85, 1.45, 0.65),
      rim,
    ).mul(pulse.mul(float(0.55).add(rim.mul(1.35))));
    echoCrystal.opacityNode = mix(float(0.62), float(0.96), rim);
  }
  managedMaterials.push(echoCrystal);

  // ---------------------------------------------------------------------------
  // 15. SLASH RIBBON — glowing curved odachi arc trail
  // ---------------------------------------------------------------------------
  const slashRibbon = new MeshBasicNodeMaterial({
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
  {
    const rUv = uv();
    const headFade = smoothstep(0.0, 0.22, rUv.x).mul(smoothstep(1.0, 0.68, rUv.x));
    const leadingEdge = smoothstep(0.15, 0.92, rUv.y);
    const streakNoise = mx_fractal_noise_float(
      vec3(rUv.x.mul(6.0).sub(uTime.mul(10.0)), rUv.y.mul(3.0), float(0.5)),
      2,
      2.0,
      0.5,
    )
      .mul(0.5)
      .add(0.5);

    const trailCol = mix(
      uOathColor.mul(1.5),
      vec3(3.2, 2.75, 1.75),
      pow(leadingEdge, float(2.2)),
    );
    slashRibbon.colorNode = trailCol;
    slashRibbon.opacityNode = headFade
      .mul(leadingEdge)
      .mul(float(0.55).add(streakNoise.mul(0.55)));
  }
  managedMaterials.push(slashRibbon);

  // ---------------------------------------------------------------------------
  // 16. TELEGRAPH DANGER — custom TSL 8-point Moroccan star expanding fill ring
  // ---------------------------------------------------------------------------
  const buildTelegraphMaterial = (
    sharedProgress?: UniformNode<'float', number>,
    sharedTint?: UniformNode<'vec3', Vector3>,
  ) => {
    const uProgress = sharedProgress ?? uniform(0.72);
    const uTint = sharedTint ?? uniform(new Vector3(1.85, 0.24, 0.14));

    const mat = new MeshBasicNodeMaterial({
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });

    const p = uv().sub(vec2(0.5, 0.5)).mul(2.0);
    const r = length(p);

    // Subtle rotation of the sacred 8-point Moroccan star
    const angle = uTime.mul(0.45);
    const ca = cos(angle);
    const sa = sin(angle);
    const rx = p.x.mul(ca).sub(p.y.mul(sa));
    const ry = p.x.mul(sa).add(p.y.mul(ca));

    const sq1 = max(abs(rx), abs(ry));
    const sq2 = max(abs(rx.add(ry)), abs(rx.sub(ry))).mul(0.70710678);
    const starSdf = min(sq1, sq2);

    // Crisp outer 8-point star edge & bounding circle
    const outerStar = smoothstep(0.72, 0.77, starSdf).sub(
      smoothstep(0.81, 0.86, starSdf),
    );
    const outerCircle = smoothstep(0.91, 0.95, r).sub(smoothstep(0.97, 1.0, r));

    // Expanding inner fill wave synced with progress (or rhythmic wave on shared mat)
    const fillRadius = clamp(uProgress, 0.05, 1.0).mul(0.82);
    const innerFill = smoothstep(fillRadius.add(0.05), fillRadius.sub(0.04), starSdf);
    const innerRing = smoothstep(fillRadius.sub(0.07), fillRadius.sub(0.01), starSdf).sub(
      smoothstep(fillRadius.add(0.01), fillRadius.add(0.06), starSdf),
    );

    const pulse = sin(uTime.mul(10.0)).mul(0.18).add(0.92);
    const goldEdge = vec3(2.4, 1.48, 0.34);

    const col = uTint
      .mul(innerFill.mul(0.42))
      .add(mix(uTint, goldEdge, float(0.55)).mul(outerStar.mul(1.65).add(outerCircle.mul(1.2))))
      .add(goldEdge.mul(innerRing.mul(1.85)));

    const alpha = clamp(
      innerFill.mul(0.32).add(outerStar.mul(0.95)).add(outerCircle.mul(0.85)).add(innerRing.mul(0.95)),
      0.0,
      1.0,
    ).mul(pulse);

    mat.colorNode = col;
    mat.opacityNode = alpha;

    return { mat, uProgress, uTint };
  };

  const uSharedTelegraphProgress = uniform(0.78);
  const { mat: telegraphDanger } = buildTelegraphMaterial(uSharedTelegraphProgress);
  managedMaterials.push(telegraphDanger);

  const createTelegraphMaterial = (): TelegraphMaterialInstance => {
    const { mat, uProgress, uTint } = buildTelegraphMaterial();
    return {
      material: mat,
      setProgress: (progress: number) => {
        uProgress.value = Math.min(1, Math.max(0, progress));
      },
      setDangerTint: (r: number, g: number, b: number) => {
        uTint.value.set(r, g, b);
      },
      dispose: () => {
        mat.dispose();
      },
    };
  };

  // ---------------------------------------------------------------------------
  // 17. TELEGRAPH PARRY GLINT — crisp Sekiro-style dazzling golden steel star flare
  // ---------------------------------------------------------------------------
  const telegraphParryGlint = new MeshBasicNodeMaterial({
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
  {
    const p = uv().sub(vec2(0.5, 0.5)).mul(2.0);
    const d = length(p);

    // 4-point primary razor cross + 4-point diagonal shimmer
    const crossH = float(0.032).div(abs(p.y).add(0.032)).mul(smoothstep(1.0, 0.05, abs(p.x)));
    const crossV = float(0.032).div(abs(p.x).add(0.032)).mul(smoothstep(1.0, 0.05, abs(p.y)));
    const diagA = p.x.add(p.y).mul(0.70710678);
    const diagB = p.x.sub(p.y).mul(0.70710678);
    const diagCross = float(0.02)
      .div(abs(diagA).add(0.025))
      .add(float(0.02).div(abs(diagB).add(0.025)))
      .mul(smoothstep(0.85, 0.05, d))
      .mul(0.45);

    const core = smoothstep(0.32, 0.0, d);
    const flare = clamp(core.mul(1.8).add(crossH).add(crossV).add(diagCross), 0.0, 3.0);

    telegraphParryGlint.colorNode = mix(
      vec3(2.6, 1.65, 0.32),
      vec3(3.8, 3.55, 2.75),
      core,
    );
    telegraphParryGlint.opacityNode = clamp(flare.mul(smoothstep(1.0, 0.15, d)), 0.0, 1.0);
  }
  managedMaterials.push(telegraphParryGlint);

  // ---------------------------------------------------------------------------
  // 18. CONTACT SHADOW — soft grounded oval decal beneath characters
  // ---------------------------------------------------------------------------
  const contactShadow = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
  });
  {
    const d = length(uv().sub(vec2(0.5, 0.5)));
    const shadowAlpha = smoothstep(0.5, 0.08, d).mul(0.62);
    contactShadow.colorNode = vec3(0.01, 0.01, 0.025);
    contactShadow.opacityNode = shadowAlpha;
  }
  managedMaterials.push(contactShadow);

  // ---------------------------------------------------------------------------
  // Update & Disposal
  // ---------------------------------------------------------------------------
  const update = (time: number, _dt: number, opts: MaterialUpdateOptions): void => {
    uTime.value = time;
    uBossPhase.value = Math.max(1, opts.bossPhase);
    uAstralCharge.value = Math.min(1, Math.max(0, opts.astralCharge));
    uPlayerVel.value = Math.max(0, opts.playerVel);

    tempColor.setHex(opts.oathColor);
    uOathColor.value.set(tempColor.r, tempColor.g, tempColor.b);

    // Subtle animated fill pulse on the default shared telegraphDanger material
    uSharedTelegraphProgress.value = 0.25 + ((time * 0.9) % 0.75);
  };

  const dispose = (): void => {
    for (const m of managedMaterials) {
      m.dispose();
    }
    for (const t of managedTextures) {
      t.dispose();
    }
  };

  return {
    obsidianStone,
    zellijFloor,
    gildedBrass,
    heroArmor,
    heroCloak,
    eclipseBlade,
    enemyObsidian,
    enemyBrass,
    bossArmor,
    bossWings,
    eclipseSky,
    brazierFire,
    shrineFlame,
    echoCrystal,
    slashRibbon,
    telegraphDanger,
    telegraphParryGlint,
    contactShadow,
    createTelegraphMaterial,
    update,
    dispose,
  };
}
