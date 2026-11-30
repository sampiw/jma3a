/**
 * Splat 3D: Casablanca Boulevard & Derb Alleys — Richly Textured 3D City Renderer
 *
 * Uses `@texture-artist`'s 10 generated seamless 512×512 PBR textures (`casaTextures.ts`)
 * with world-space UV mapping (`createWorldUVBoxGeometry`) so every Art-Deco facade,
 * narrow Derb alley wall, corrugated metal shop shutter, café ceramic tile floor,
 * rooftop concrete slab, wooden louver shutter, and street mural looks razor-sharp
 * with zero stretching and minimal draw calls.
 */

import * as THREE from "three";
import { ArenaBoxStyle, SplatMapDefinition, TEAM_COLORS } from "@/games/splat3d/types";
import { CasaTexturePack, createCasaTexturePack } from "./casaTextures";
import {
  AnimatedPropHooks,
  buildGrandDistrictPropsAndBouncePads,
  ResourceTracker,
} from "./grandDistrictProps";
import {
  buildCasablancaSpecialProps,
  CASABLANCA_PROP_KINDS,
} from "./casablancaProps";

// ---------------------------------------------------------------------------
// World-Space UV Box Geometry (Zero Texture Stretching Across Any Wall Size!)
// ---------------------------------------------------------------------------

/**
 * Creates a `THREE.BoxGeometry(w, h, d)` whose UVs are scaled in real world meters
 * (`tileMeters` per texture repeat) on all 6 faces (+X, -X, +Y, -Y, +Z, -Z).
 */
export function createWorldUVBoxGeometry(
  w: number,
  h: number,
  d: number,
  tileMeters = 3.8
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv || uv.count < 24) return geo;

  const inv = 1 / Math.max(0.5, tileMeters);
  // BoxGeometry face order: 0:+X (d×h), 1:-X (d×h), 2:+Y (w×d), 3:-Y (w×d), 4:+Z (w×h), 5:-Z (w×h)
  const faceScales: Array<[number, number]> = [
    [d * inv, h * inv],
    [d * inv, h * inv],
    [w * inv, d * inv],
    [w * inv, d * inv],
    [w * inv, h * inv],
    [w * inv, h * inv],
  ];

  for (let face = 0; face < 6; face++) {
    const [su, sv] = faceScales[face];
    const base = face * 4;
    for (let v = 0; v < 4; v++) {
      const idx = base + v;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

export interface CasablancaMaterialBundle {
  texturePack: CasaTexturePack;
  byStyle: Partial<Record<ArenaBoxStyle, THREE.Material>>;
  tileSizeByStyle: Partial<Record<ArenaBoxStyle, number>>;
  asphaltFloorMat: THREE.MeshStandardMaterial;
  sidewalkFloorMat: THREE.MeshStandardMaterial;
  carpetStairsMat: THREE.MeshStandardMaterial;
}

/**
 * Builds all 9 Casablanca PBR materials from `createCasaTexturePack(renderer)`.
 */
export function createCasablancaMaterials(
  renderer: THREE.WebGLRenderer,
  tracker: ResourceTracker
): CasablancaMaterialBundle {
  const texturePack = createCasaTexturePack(renderer);

  const makePbr = (
    key: Parameters<CasaTexturePack["getMaterialMaps"]>[0],
    colorHex: number,
    emissiveHex: number,
    emissiveIntensity: number
  ) => {
    const maps = texturePack.getMaterialMaps(key, 1, 1);
    return tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        map: maps.map,
        bumpMap: maps.bumpMap,
        bumpScale: maps.bumpScale,
        roughnessMap: maps.roughnessMap,
        roughness: maps.roughness,
        metalness: maps.metalness,
        emissive: emissiveHex,
        emissiveIntensity,
      })
    );
  };

  const casaArtdecoMat = makePbr("facadeArtdeco", 0xfff4e4, 0x241a10, 0.14);
  const casaAlleyWallMat = makePbr("derbAlley", 0xf7e1c8, 0x26150c, 0.14);
  const casaShopShutterMat = makePbr("shopShutter", 0xdff5f8, 0x0b2630, 0.14);
  const casaAsphaltMat = makePbr("asphalt", 0xd8dce4, 0x10131e, 0.1);
  const casaSidewalkMat = makePbr("sidewalkZellige", 0xf7e9d4, 0x20160d, 0.12);
  const casaCafeTileMat = makePbr("cafeTile", 0xffffff, 0x161d2e, 0.18);
  const casaRooftopMat = makePbr("rooftopConcrete", 0xf0dfca, 0x1c1410, 0.12);
  const casaWoodShutterMat = makePbr("woodShutter", 0xf2f8ff, 0x0c2240, 0.16);
  const casaBalconyRailMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.42,
      metalness: 0.72,
      emissive: 0x0f172a,
      emissiveIntensity: 0.18,
    })
  );

  // Boulevard asphalt floor (high world repeat!)
  const asphaltMaps = texturePack.getMaterialMaps("asphalt", 26, 4);
  const asphaltFloorMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcfd6e2,
      map: asphaltMaps.map,
      bumpMap: asphaltMaps.bumpMap,
      bumpScale: asphaltMaps.bumpScale,
      roughnessMap: asphaltMaps.roughnessMap,
      roughness: 0.88,
      metalness: 0.05,
    })
  );

  // Sidewalk & Derb alley zellige paver floor
  const sidewalkMaps = texturePack.getMaterialMaps("sidewalkZellige", 44, 33);
  const sidewalkFloorMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7ead6,
      map: sidewalkMaps.map,
      bumpMap: sidewalkMaps.bumpMap,
      bumpScale: sidewalkMaps.bumpScale,
      roughnessMap: sidewalkMaps.roughnessMap,
      roughness: 0.66,
      metalness: 0.08,
    })
  );

  const rugMaps = texturePack.getMaterialMaps("berberRug", 2, 2);
  const carpetStairsMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rugMaps.map,
      bumpMap: rugMaps.bumpMap,
      bumpScale: rugMaps.bumpScale,
      roughness: 0.85,
      emissive: 0x260b14,
      emissiveIntensity: 0.16,
    })
  );

  return {
    texturePack,
    byStyle: {
      casa_artdeco: casaArtdecoMat,
      casa_alley_wall: casaAlleyWallMat,
      casa_shop_shutter: casaShopShutterMat,
      casa_asphalt: casaAsphaltMat,
      casa_sidewalk: casaSidewalkMat,
      casa_cafe_tile: casaCafeTileMat,
      casa_rooftop: casaRooftopMat,
      casa_wood_shutter: casaWoodShutterMat,
      casa_balcony_rail: casaBalconyRailMat,
    },
    tileSizeByStyle: {
      casa_artdeco: 4.4,
      casa_alley_wall: 4.0,
      casa_shop_shutter: 3.4,
      casa_asphalt: 5.0,
      casa_sidewalk: 3.2,
      casa_cafe_tile: 2.6,
      casa_rooftop: 4.6,
      casa_wood_shutter: 2.8,
      casa_balcony_rail: 2.4,
    },
    asphaltFloorMat,
    sidewalkFloorMat,
    carpetStairsMat,
  };
}

// ---------------------------------------------------------------------------
// Casablanca Boulevard Markings, Sidewalks, Interiors, Skyline & Props Builder
// ---------------------------------------------------------------------------

export function buildCasablancaCityExtensions(
  root: THREE.Group,
  map: SplatMapDefinition,
  casaMats: CasablancaMaterialBundle,
  tracker: ResourceTracker,
  shared: {
    darkIronMat: THREE.MeshStandardMaterial;
    goldTrimMat: THREE.MeshStandardMaterial;
    woodMat: THREE.MeshStandardMaterial;
    neonCyanMat: THREE.MeshStandardMaterial;
    neonCoralMat: THREE.MeshStandardMaterial;
    neonGoldMat: THREE.MeshStandardMaterial;
  },
  isLowQuality: boolean
): AnimatedPropHooks {
  const fullW = map.halfX * 2; // 176m

  // -------------------------------------------------------------------------
  // 1. Casablanca Boulevard Asphalt Roadway + Lane Stripes + Zebra Crosswalks
  // -------------------------------------------------------------------------
  const blvdW = fullW - 2;
  const blvdD = 20.6; // z ∈ [-10.3, +10.3]
  const blvdGeo = tracker.trackGeo(new THREE.PlaneGeometry(blvdW, blvdD));
  const blvdMesh = new THREE.Mesh(blvdGeo, casaMats.asphaltFloorMat);
  blvdMesh.rotation.x = -Math.PI / 2;
  blvdMesh.position.set(0, 0.014, 0);
  blvdMesh.receiveShadow = true;
  root.add(blvdMesh);

  // Raised curb visual strips bordering North & South sidewalks (z = ±10.35)
  const curbMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2d5c3, roughness: 0.72, metalness: 0.06 })
  );
  const curbGeo = tracker.trackGeo(new THREE.BoxGeometry(blvdW, 0.06, 0.34));
  for (const cz of [-10.38, 10.38]) {
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(0, 0.02, cz);
    curb.receiveShadow = true;
    root.add(curb);
  }

  // Painted Road Markings (Instanced white dashed lane lines + zebra crosswalks = 2 draw calls!)
  const whitePaintMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.82 })
  );
  const yellowPaintMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.88 })
  );

  const whiteMarkMats: THREE.Matrix4[] = [];
  const yellowMarkMats: THREE.Matrix4[] = [];
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();

  // Double yellow center line segments (skip Place des Nations Clock Plaza |x| < 12)
  for (const side of [-1, 1] as const) {
    const segLen = map.halfX - 16;
    const midX = side * (13.5 + segLen * 0.5);
    for (const yz of [-0.22, 0.22]) {
      _p.set(midX, 0.022, yz);
      _s.set(segLen, 0.16, 1);
      _m.compose(_p, _q, _s);
      yellowMarkMats.push(_m.clone());
    }
  }

  // White dashed lane dividers at z = ±5.1m
  for (let x = -map.halfX + 8; x <= map.halfX - 8; x += 6.5) {
    if (Math.abs(x) < 13) continue;
    for (const lz of [-5.1, 5.1]) {
      _p.set(x, 0.022, lz);
      _s.set(2.8, 0.16, 1);
      _m.compose(_p, _q, _s);
      whiteMarkMats.push(_m.clone());
    }
  }

  // Zebra pedestrian crosswalks at Boulevard intersections (x = ±14, ±43, ±63)
  for (const cx of [-63, -43, -14, 14, 43, 63]) {
    for (let cz = -8.6; cz <= 8.6; cz += 1.55) {
      _p.set(cx, 0.023, cz);
      _s.set(2.8, 0.62, 1);
      _m.compose(_p, _q, _s);
      whiteMarkMats.push(_m.clone());
    }
  }

  const unitPlaneGeo = tracker.trackGeo(new THREE.PlaneGeometry(1, 1));
  if (whiteMarkMats.length > 0) {
    const inst = new THREE.InstancedMesh(unitPlaneGeo, whitePaintMat, whiteMarkMats.length);
    for (let i = 0; i < whiteMarkMats.length; i++) inst.setMatrixAt(i, whiteMarkMats[i]);
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
  }
  if (yellowMarkMats.length > 0) {
    const inst = new THREE.InstancedMesh(unitPlaneGeo, yellowPaintMat, yellowMarkMats.length);
    for (let i = 0; i < yellowMarkMats.length; i++) inst.setMatrixAt(i, yellowMarkMats[i]);
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
  }

  // -------------------------------------------------------------------------
  // 2. Enterable Interior Shop Floors (`casa_cafe_tile.png` & Berber Rugs!)
  // -------------------------------------------------------------------------
  const cafeFloorMaps = casaMats.texturePack.getMaterialMaps("cafeTile", 9, 6);
  const cafeFloorMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cafeFloorMaps.map,
      bumpMap: cafeFloorMaps.bumpMap,
      bumpScale: cafeFloorMaps.bumpScale,
      roughness: 0.36,
      metalness: 0.1,
      emissive: 0x1c2032,
      emissiveIntensity: 0.22,
    })
  );

  // Café Casablanca & Mahlaba Saada ceramic rosette floors
  const bigShopGeo = tracker.trackGeo(new THREE.PlaneGeometry(29.4, 18.4));
  const cafeFloor = new THREE.Mesh(bigShopGeo, cafeFloorMat);
  cafeFloor.rotation.x = -Math.PI / 2;
  cafeFloor.position.set(0, 0.016, -24.5);
  cafeFloor.receiveShadow = true;
  root.add(cafeFloor);

  const mahlabaFloor = new THREE.Mesh(bigShopGeo, cafeFloorMat);
  mahlabaFloor.rotation.x = -Math.PI / 2;
  mahlabaFloor.position.set(0, 0.016, 24.5);
  mahlabaFloor.receiveShadow = true;
  root.add(mahlabaFloor);

  // Cyber Café & Barber Shop patterned tile floors + Corner Hanout Berber Rugs
  const medShopGeo = tracker.trackGeo(new THREE.PlaneGeometry(19.2, 19.2));
  const medRugMaps = casaMats.texturePack.getMaterialMaps("berberRug", 3, 3);
  const medRugMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: medRugMaps.map,
      roughness: 0.88,
      emissive: 0x260c14,
      emissiveIntensity: 0.2,
    })
  );
  for (const side of [-1, 1] as const) {
    // Cyber Café (z=-25) & Sniper Barber (z=+25)
    for (const sz of [-25.0, 25.0]) {
      const f = new THREE.Mesh(medShopGeo, cafeFloorMat);
      f.rotation.x = -Math.PI / 2;
      f.position.set(side * 31.0, 0.016, sz);
      f.receiveShadow = true;
      root.add(f);
    }
    // Corner Hanout & Carpet Derbs (x=±57, z=28)
    const rugGeo = tracker.trackGeo(new THREE.PlaneGeometry(17.2, 21.2));
    const rug = new THREE.Mesh(rugGeo, medRugMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(side * 57.0, 0.016, 28.0);
    rug.receiveShadow = true;
    root.add(rug);
  }

  // -------------------------------------------------------------------------
  // 3. Instanced Illuminated Art-Deco Apartment Shutters & Windows + Warm Interior Lamps
  // -------------------------------------------------------------------------
  const lampBulbGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.24, 0));
  const lampCapGeo = tracker.trackGeo(new THREE.ConeGeometry(0.32, 0.22, 8));
  const interiorLamps: Array<{ x: number; y: number; z: number; color: number; dist: number; intensity: number; addLight: boolean }> = [
    // Café Casablanca & Mahlaba Saada ground & 2nd floor
    { x: 0, y: 3.45, z: -22.5, color: 0xffd166, dist: 20, intensity: 2.3, addLight: true },
    { x: 0, y: 3.45, z: 22.5, color: 0x7dd3fc, dist: 20, intensity: 2.2, addLight: true },
    { x: 0, y: 3.45, z: 31.0, color: 0x34d399, dist: 16, intensity: 1.9, addLight: !isLowQuality },
    // Cyber Cafés (neon cyan/coral arcade glow!)
    { x: -31.0, y: 3.45, z: -23.0, color: 0x00f2fe, dist: 18, intensity: 2.2, addLight: true },
    { x: 31.0, y: 3.45, z: -23.0, color: 0xff4b6e, dist: 18, intensity: 2.2, addLight: true },
    // Sniper Barbers
    { x: -31.0, y: 3.45, z: 23.0, color: 0xfde68a, dist: 16, intensity: 1.9, addLight: !isLowQuality },
    { x: 31.0, y: 3.45, z: 23.0, color: 0xfde68a, dist: 16, intensity: 1.9, addLight: !isLowQuality },
    // Derb Bakery & Secret Flour Closet + Derb Shops
    { x: 0, y: 3.45, z: -49.0, color: 0xfbbf24, dist: 18, intensity: 2.0, addLight: true },
    { x: 0, y: 2.85, z: -60.1, color: 0xc084fc, dist: 12, intensity: 1.8, addLight: !isLowQuality },
    { x: 0, y: 3.45, z: 49.0, color: 0xfbbf24, dist: 18, intensity: 1.9, addLight: true },
    // Red Taxi Garages & Corner Hanouts
    { x: -57.0, y: 3.45, z: -28.0, color: 0xfb923c, dist: 16, intensity: 1.8, addLight: false },
    { x: 57.0, y: 3.45, z: -28.0, color: 0xfb923c, dist: 16, intensity: 1.8, addLight: false },
    { x: -57.0, y: 3.45, z: 28.0, color: 0x38bdf8, dist: 16, intensity: 1.8, addLight: false },
    { x: 57.0, y: 3.45, z: 28.0, color: 0xfb7185, dist: 16, intensity: 1.8, addLight: false },
  ];

  for (const lamp of interiorLamps) {
    const bulbMat = tracker.trackMat(new THREE.MeshBasicMaterial({ color: lamp.color }));
    const cap = new THREE.Mesh(lampCapGeo, shared.darkIronMat);
    cap.position.set(lamp.x, lamp.y + 0.18, lamp.z);
    root.add(cap);

    const bulb = new THREE.Mesh(lampBulbGeo, bulbMat);
    bulb.position.set(lamp.x, lamp.y, lamp.z);
    bulb.scale.set(0.85, 1.2, 0.85);
    root.add(bulb);

    if (lamp.addLight) {
      const pt = new THREE.PointLight(lamp.color, lamp.intensity, lamp.dist, 1.5);
      pt.position.set(lamp.x, lamp.y - 0.35, lamp.z);
      root.add(pt);
    }
  }

  // Decorative Majorelle-Blue Wooden Louver Shutters flanking upper apartment facades (instanced!)
  const shutterMats: THREE.Matrix4[] = [];
  const shutterQ = new THREE.Quaternion();
  const shutterGeo = tracker.trackGeo(new THREE.BoxGeometry(0.95, 1.85, 0.14));
  const shutterLocations: Array<[number, number, number]> = [
    [-12.2, 5.9, -17.2],
    [-6.8, 5.9, -17.2],
    [6.8, 5.9, -17.2],
    [12.2, 5.9, -17.2],
    [-12.2, 5.9, 17.2],
    [-6.8, 5.9, 17.2],
    [6.8, 5.9, 17.2],
    [12.2, 5.9, 17.2],
    [-38.2, 5.9, -17.2],
    [-23.8, 5.9, -17.2],
    [23.8, 5.9, -17.2],
    [38.2, 5.9, -17.2],
    [-38.2, 5.9, 17.2],
    [-23.8, 5.9, 17.2],
    [23.8, 5.9, 17.2],
    [38.2, 5.9, 17.2],
  ];
  for (const [sx, sy, sz] of shutterLocations) {
    _p.set(sx, sy, sz);
    _s.set(1, 1, 1);
    _m.compose(_p, shutterQ, _s);
    shutterMats.push(_m.clone());
  }
  const woodShutterMat = casaMats.byStyle.casa_wood_shutter ?? shared.woodMat;
  const shutterInst = new THREE.InstancedMesh(shutterGeo, woodShutterMat, shutterMats.length);
  for (let i = 0; i < shutterMats.length; i++) shutterInst.setMatrixAt(i, shutterMats[i]);
  shutterInst.instanceMatrix.needsUpdate = true;
  root.add(shutterInst);

  // -------------------------------------------------------------------------
  // 4. Iconic Distant Hassan II Mosque Minaret Silhouette + Coastal Laser Beacon!
  // -------------------------------------------------------------------------
  const hassanGroup = new THREE.Group();
  hassanGroup.position.set(-124, 0, -118);
  const hassanMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x623456, roughness: 0.85, metalness: 0.08 })
  );
  const shaft = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(11, 62, 11)), hassanMat);
  shaft.position.y = 31;
  hassanGroup.add(shaft);

  const lantern = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(6.5, 11, 6.5)), hassanMat);
  lantern.position.y = 67.5;
  hassanGroup.add(lantern);

  const crown = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(4.5, 8.5, 4)), shared.goldTrimMat);
  crown.rotation.y = Math.PI / 4;
  crown.position.y = 77;
  hassanGroup.add(crown);

  // Subtle emerald-green Hassan II coastal night beacon beam pointing across the twilight sky!
  const beamMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const beamGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.25, 1.4, 95, 8, 1, true));
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(32, 86, 26);
  beam.rotation.z = -1.28;
  beam.rotation.y = -0.65;
  hassanGroup.add(beam);
  root.add(hassanGroup);

  // -------------------------------------------------------------------------
  // 5. High-Rise 11.4m Sniper Perch Team Flags (unmistakable landmarks!)
  // -------------------------------------------------------------------------
  const flags: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  const flagPoleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 8));
  const flagGeo = tracker.trackGeo(new THREE.PlaneGeometry(1.9, 1.05, 4, 1));
  for (const side of [-1, 1] as const) {
    const isCyan = side < 0;
    const fx = side * 34.4;
    const fy = 11.4;
    const fz = -21.8;
    const pole = new THREE.Mesh(flagPoleGeo, shared.darkIronMat);
    pole.position.set(fx, fy + 1.8, fz);
    root.add(pole);

    const fMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: isCyan ? TEAM_COLORS.cyan.primaryInt : TEAM_COLORS.coral.primaryInt,
        emissive: isCyan ? TEAM_COLORS.cyan.primaryInt : TEAM_COLORS.coral.primaryInt,
        emissiveIntensity: 0.8,
        roughness: 0.42,
        side: THREE.DoubleSide,
      })
    );
    const flag = new THREE.Mesh(flagGeo, fMat);
    flag.position.set(fx + (isCyan ? 0.95 : -0.95), fy + 2.95, fz);
    root.add(flag);
    flags.push({ mesh: flag, phase: isCyan ? 0 : 1.9 });
  }

  // -------------------------------------------------------------------------
  // 6. Delegate Props & Bounce Pads:
  //    - 10 Casablanca-specific props -> `buildCasablancaSpecialProps`
  //    - Shared Moroccan props (petit_taxi, neon_sign, laundry_line, satellite_dish,
  //      water_tank, ac_unit, tea_table, cardboard_decoy, etc.) + 16 Bounce Pads
  //      -> `buildGrandDistrictPropsAndBouncePads`
  // -------------------------------------------------------------------------
  const casaPropHooks = buildCasablancaSpecialProps(root, map.props, tracker, {
    muralTexture: casaMats.texturePack.textures.streetMural,
    sidewalkTileTexture: casaMats.texturePack.textures.sidewalkZellige,
    darkIronMat: shared.darkIronMat,
    goldTrimMat: shared.goldTrimMat,
    woodMat: shared.woodMat,
    neonCyanMat: shared.neonCyanMat,
    neonCoralMat: shared.neonCoralMat,
    neonGoldMat: shared.neonGoldMat,
  });

  const sharedPropHooks = buildGrandDistrictPropsAndBouncePads(
    root,
    map.props,
    map.bouncePads,
    tracker,
    {
      darkIronMat: shared.darkIronMat,
      goldTrimMat: shared.goldTrimMat,
      woodMat: shared.woodMat,
      neonCyanMat: shared.neonCyanMat,
      neonCoralMat: shared.neonCoralMat,
      neonGoldMat: shared.neonGoldMat,
      skipKinds: CASABLANCA_PROP_KINDS,
    }
  );

  return {
    update: (dt: number, elapsedSec: number) => {
      casaPropHooks.update(dt, elapsedSec);
      sharedPropHooks.update(dt, elapsedSec);
      for (let i = 0; i < flags.length; i++) {
        flags[i].mesh.rotation.y = Math.sin(elapsedSec * 3.0 + flags[i].phase) * 0.24;
      }
    },
  };
}
