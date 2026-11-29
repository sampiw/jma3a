/**
 * Splat 3D: Grand Souk District — Interior Styling, Rooftop Landmarks & Warm Room Lighting
 *
 * Adds unmistakable Moroccan architectural personality to `grand_souk_district`:
 *  - Bright, readable interior room floor inlays (Hammam turquoise Zellige tiles,
 *    Ba Ali's Hanout warm cedar floorboards + Berber runner, Carpet Bazaar rugs,
 *    Secret Hiding Closet carpets)
 *  - Warm hanging Moroccan ceiling lanterns + budgeted interior PointLights so NO
 *    room or secret hiding closet is ever pitch black (while keeping 60 FPS locked)
 *  - Sniper Watchtower neon roof trim, Crow's Nest flags & rooftop accent framing
 *  - Delegates all 43+ funny comedy props & 8 animated bounce pads to `grandDistrictProps.ts`
 */

import * as THREE from "three";
import { ArenaBoxStyle, SplatMapDefinition, TEAM_COLORS } from "@/games/splat3d/types";
import {
  AnimatedPropHooks,
  buildGrandDistrictPropsAndBouncePads,
  createBerberCarpetTexture,
  createHammamTileTexture,
  createStuccoPlasterTexture,
  ResourceTracker,
} from "./grandDistrictProps";

export interface ExtendedStyleMaterials {
  byStyle: Partial<Record<ArenaBoxStyle, THREE.Material>>;
  carpetStairsMat: THREE.MeshStandardMaterial;
  woodPlankMat: THREE.MeshStandardMaterial;
}

/**
 * Creates rich procedural PBR materials for all extended `ArenaBoxStyle` and `ArenaRamp.style` values.
 */
export function createExtendedDistrictMaterials(
  tracker: ResourceTracker,
  base: {
    brickDiff: THREE.Texture;
    brickBump: THREE.Texture;
    brickRough: THREE.Texture;
    woodDiff: THREE.Texture;
    woodBump: THREE.Texture;
    woodRough: THREE.Texture;
    maxAniso: number;
  }
): ExtendedStyleMaterials {
  const hammamTileTex = createHammamTileTexture(tracker, 2, 2);
  if (hammamTileTex) hammamTileTex.anisotropy = base.maxAniso;

  const stuccoCreamTex = createStuccoPlasterTexture(tracker, "#f3e2c7", "#eab308", 101);
  if (stuccoCreamTex) stuccoCreamTex.anisotropy = base.maxAniso;

  const stuccoTerraTex = createStuccoPlasterTexture(tracker, "#d97a54", "#fb923c", 209);
  if (stuccoTerraTex) stuccoTerraTex.anisotropy = base.maxAniso;

  const carpetCrimsonTex = createBerberCarpetTexture(tracker, "crimson");
  if (carpetCrimsonTex) carpetCrimsonTex.anisotropy = base.maxAniso;

  const carpetRoyalTex = createBerberCarpetTexture(tracker, "royal");
  if (carpetRoyalTex) carpetRoyalTex.anisotropy = base.maxAniso;

  const stuccoCreamMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfae8ce,
      map: stuccoCreamTex,
      roughness: 0.78,
      metalness: 0.04,
      emissive: 0x261a10,
      emissiveIntensity: 0.12,
    })
  );

  const stuccoTerraMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe28a62,
      map: stuccoTerraTex,
      bumpMap: base.brickBump,
      bumpScale: 0.025,
      roughness: 0.8,
      metalness: 0.05,
      emissive: 0x241008,
      emissiveIntensity: 0.1,
    })
  );

  const zelligeTileMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6fbff,
      map: hammamTileTex,
      roughness: 0.34,
      metalness: 0.12,
      emissive: 0x0b3a4a,
      emissiveIntensity: 0.22,
      envMapIntensity: 1.1,
    })
  );

  const hammamMarbleMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdff5f7,
      map: stuccoCreamTex,
      roughness: 0.38,
      metalness: 0.1,
      emissive: 0x103240,
      emissiveIntensity: 0.18,
    })
  );

  const woodRoofMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc28a58,
      map: base.woodDiff,
      bumpMap: base.woodBump,
      bumpScale: 0.04,
      roughnessMap: base.woodRough,
      roughness: 0.7,
      metalness: 0.08,
    })
  );

  const carpetAwningMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe8d6,
      map: carpetCrimsonTex,
      roughness: 0.84,
      metalness: 0.04,
      emissive: 0x2b0a14,
      emissiveIntensity: 0.16,
    })
  );

  const shopCounterMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb6723e,
      map: base.woodDiff,
      bumpMap: base.woodBump,
      bumpScale: 0.045,
      roughness: 0.52,
      metalness: 0.12,
      emissive: 0x221206,
      emissiveIntensity: 0.14,
    })
  );

  const sniperParapetMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xecd0a4,
      map: base.brickDiff,
      bumpMap: base.brickBump,
      bumpScale: 0.04,
      roughness: 0.68,
      metalness: 0.1,
    })
  );

  const metalCrateMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.36,
      metalness: 0.62,
      emissive: 0x0f172a,
      emissiveIntensity: 0.15,
    })
  );

  const windowSillMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9a76a,
      map: base.woodDiff,
      roughness: 0.58,
      metalness: 0.14,
    })
  );

  const pillarMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf0d2a2,
      map: base.brickDiff,
      bumpMap: base.brickBump,
      bumpScale: 0.035,
      roughness: 0.62,
      metalness: 0.1,
    })
  );

  const carpetStairsMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: carpetRoyalTex,
      roughness: 0.82,
      metalness: 0.04,
      emissive: 0x161238,
      emissiveIntensity: 0.16,
    })
  );

  const woodPlankMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd19860,
      map: base.woodDiff,
      bumpMap: base.woodBump,
      bumpScale: 0.05,
      roughness: 0.72,
      metalness: 0.06,
    })
  );

  return {
    byStyle: {
      stucco_cream: stuccoCreamMat,
      stucco_terracotta: stuccoTerraMat,
      zellige_tile: zelligeTileMat,
      hammam_marble: hammamMarbleMat,
      wood_roof: woodRoofMat,
      carpet_awning: carpetAwningMat,
      shop_counter: shopCounterMat,
      sniper_parapet: sniperParapetMat,
      metal_crate: metalCrateMat,
      window_sill: windowSillMat,
      pillar: pillarMat,
    },
    carpetStairsMat,
    woodPlankMat,
  };
}

/**
 * Builds Grand Souk District interior room styling, ceiling lamps, warm interior lighting,
 * rooftop visual landmarks, comedy props, and animated bounce pads.
 */
export function buildGrandDistrictExtensions(
  root: THREE.Group,
  map: SplatMapDefinition,
  tracker: ResourceTracker,
  shared: {
    darkIronMat: THREE.MeshStandardMaterial;
    goldTrimMat: THREE.MeshStandardMaterial;
    woodMat: THREE.MeshStandardMaterial;
    neonCyanMat: THREE.MeshStandardMaterial;
    neonCoralMat: THREE.MeshStandardMaterial;
    neonGoldMat: THREE.MeshStandardMaterial;
    maxAniso: number;
  },
  isLowQuality: boolean
): AnimatedPropHooks {
  const animatedBanners: Array<{ mesh: THREE.Mesh; phase: number }> = [];

  // -------------------------------------------------------------------------
  // 1. Distinct Enterable Interior Floor Inlays & Warm Ceiling Lamps
  // -------------------------------------------------------------------------
  if (map.id === "grand_souk_district") {
    // A. Secret Steam Hammam tiled turquoise interior floor (x: -13..13, z: -34..-20) + Closet (-4.1..4.1, -38.2..-34)
    const hammamFloorTex = createHammamTileTexture(tracker, 10, 6);
    if (hammamFloorTex) hammamFloorTex.anisotropy = shared.maxAniso;
    const hammamFloorMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6fcff,
        map: hammamFloorTex,
        roughness: 0.25,
        metalness: 0.14,
        emissive: 0x0a3848,
        emissiveIntensity: 0.22,
      })
    );
    const hammamFloorGeo = tracker.trackGeo(new THREE.PlaneGeometry(25.4, 13.4));
    const hammamFloor = new THREE.Mesh(hammamFloorGeo, hammamFloorMat);
    hammamFloor.rotation.x = -Math.PI / 2;
    hammamFloor.position.set(0, 0.015, -27.0);
    hammamFloor.receiveShadow = true;
    root.add(hammamFloor);

    const closetFloorGeo = tracker.trackGeo(new THREE.PlaneGeometry(7.8, 3.9));
    const closetFloor = new THREE.Mesh(closetFloorGeo, hammamFloorMat);
    closetFloor.rotation.x = -Math.PI / 2;
    closetFloor.position.set(0, 0.016, -36.1);
    closetFloor.receiveShadow = true;
    root.add(closetFloor);

    // B. Ba Ali's Hanout warm wooden floor + Berber carpet runner (x: -14..14, z: 20..34)
    const hanoutFloorMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd4a373,
        roughness: 0.65,
        metalness: 0.06,
        emissive: 0x261608,
        emissiveIntensity: 0.18,
      })
    );
    const hanoutFloorGeo = tracker.trackGeo(new THREE.PlaneGeometry(27.4, 13.4));
    const hanoutFloor = new THREE.Mesh(hanoutFloorGeo, hanoutFloorMat);
    hanoutFloor.rotation.x = -Math.PI / 2;
    hanoutFloor.position.set(0, 0.015, 27.0);
    hanoutFloor.receiveShadow = true;
    root.add(hanoutFloor);

    const runnerTex = createBerberCarpetTexture(tracker, "crimson");
    if (runnerTex) {
      runnerTex.repeat.set(4, 1);
      runnerTex.anisotropy = shared.maxAniso;
    }
    const runnerMat = tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: runnerTex,
        roughness: 0.85,
        emissive: 0x2a0b12,
        emissiveIntensity: 0.18,
      })
    );
    const runnerGeo = tracker.trackGeo(new THREE.PlaneGeometry(18.0, 2.8));
    const runner = new THREE.Mesh(runnerGeo, runnerMat);
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.022, 22.8);
    root.add(runner);

    // C. Carpet Bazaar interior woven rugs (SW & SE shops)
    const rugRoyalTex = createBerberCarpetTexture(tracker, "royal");
    if (rugRoyalTex) {
      rugRoyalTex.repeat.set(2, 2);
      rugRoyalTex.anisotropy = shared.maxAniso;
    }
    const rugEmeraldTex = createBerberCarpetTexture(tracker, "emerald");
    if (rugEmeraldTex) {
      rugEmeraldTex.repeat.set(2, 2);
      rugEmeraldTex.anisotropy = shared.maxAniso;
    }
    const rugGeo = tracker.trackGeo(new THREE.PlaneGeometry(9.2, 9.2));
    const rugSW = new THREE.Mesh(
      rugGeo,
      tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: rugRoyalTex,
          roughness: 0.86,
          emissive: 0x10183a,
          emissiveIntensity: 0.22,
        })
      )
    );
    rugSW.rotation.x = -Math.PI / 2;
    rugSW.position.set(-31.0, 0.016, 26.0);
    root.add(rugSW);

    const rugSE = new THREE.Mesh(
      rugGeo,
      tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: rugEmeraldTex,
          roughness: 0.86,
          emissive: 0x0a291e,
          emissiveIntensity: 0.22,
        })
      )
    );
    rugSE.rotation.x = -Math.PI / 2;
    rugSE.position.set(31.0, 0.016, 26.0);
    root.add(rugSE);

    // D. Warm Interior Pendant Ceiling Lamps + Budgeted Non-Shadow PointLights
    // Keeps every enterable room, tunnel & secret closet bright, cozy, and super readable!
    const lampBulbGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.24, 0));
    const lampCapGeo = tracker.trackGeo(new THREE.ConeGeometry(0.32, 0.22, 8));

    const interiorLamps: Array<{ x: number; y: number; z: number; color: number; dist: number; intensity: number; addLight: boolean }> = [
      // Hammam main hall + west/east rooms + Secret Bucket Closet
      { x: 0, y: 3.45, z: -27.0, color: 0x67e8f9, dist: 16, intensity: 2.2, addLight: true },
      { x: -8.8, y: 3.45, z: -27.0, color: 0xffd166, dist: 13, intensity: 1.7, addLight: !isLowQuality },
      { x: 8.8, y: 3.45, z: -27.0, color: 0xffd166, dist: 13, intensity: 1.7, addLight: !isLowQuality },
      { x: 0, y: 2.9, z: -36.1, color: 0xc084fc, dist: 10, intensity: 1.9, addLight: true },
      // Ba Ali's Hanout Cafe + Secret Mint-Tea Closet
      { x: 0, y: 3.45, z: 23.8, color: 0xffcf70, dist: 18, intensity: 2.3, addLight: true },
      { x: 0, y: 3.45, z: 31.2, color: 0x34d399, dist: 15, intensity: 1.9, addLight: true },
      // Watchtower ground bunkers + Carpet Bazaar tunnels
      { x: -29.0, y: 3.45, z: -27.0, color: 0x38bdf8, dist: 13, intensity: 1.8, addLight: true },
      { x: 29.0, y: 3.45, z: -27.0, color: 0xfb7185, dist: 13, intensity: 1.8, addLight: true },
      { x: -31.0, y: 3.45, z: 26.0, color: 0x38bdf8, dist: 13, intensity: 1.7, addLight: !isLowQuality },
      { x: 31.0, y: 3.45, z: 26.0, color: 0xfb7185, dist: 13, intensity: 1.7, addLight: !isLowQuality },
      // Giant Tagine Pavilion under-roof warm downlight
      { x: 0, y: 3.45, z: 0, color: 0xffd166, dist: 14, intensity: 1.6, addLight: false },
    ];

    for (const lamp of interiorLamps) {
      const bulbMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({ color: lamp.color })
      );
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

    // E. Sniper Watchtower Crow's Nest Team Flags (instant visual landmarks across 108m!)
    const poleGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 3.2, 8));
    const flagGeo = tracker.trackGeo(new THREE.PlaneGeometry(1.65, 0.92, 4, 1));
    for (const side of [-1, 1] as const) {
      const isCyan = side < 0;
      const fx = side * 31.4;
      const fy = 7.4;
      const fz = -27.6;

      const pole = new THREE.Mesh(poleGeo, shared.darkIronMat);
      pole.position.set(fx, fy + 1.6, fz);
      root.add(pole);

      const finial = new THREE.Mesh(
        tracker.trackGeo(new THREE.SphereGeometry(0.14, 8, 8)),
        shared.goldTrimMat
      );
      finial.position.set(fx, fy + 3.25, fz);
      root.add(finial);

      const flagMat = tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: isCyan ? TEAM_COLORS.cyan.primaryInt : TEAM_COLORS.coral.primaryInt,
          emissive: isCyan ? TEAM_COLORS.cyan.primaryInt : TEAM_COLORS.coral.primaryInt,
          emissiveIntensity: 0.75,
          roughness: 0.45,
          side: THREE.DoubleSide,
        })
      );
      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.position.set(fx + (isCyan ? 0.84 : -0.84), fy + 2.68, fz);
      root.add(flag);
      animatedBanners.push({ mesh: flag, phase: isCyan ? 0 : 1.7 });
    }

    // F. Glowing neon edge trims on Giant Tagine Pavilion roof & Skybridges
    const pavTrimGeo = tracker.trackGeo(new THREE.BoxGeometry(10.0, 0.12, 10.0));
    const pavTrim = new THREE.Mesh(pavTrimGeo, shared.neonGoldMat);
    pavTrim.position.set(0, 3.86, 0);
    root.add(pavTrim);

    const bridgeTrimGeo = tracker.trackGeo(new THREE.BoxGeometry(11.4, 0.1, 0.12));
    for (const side of [-1, 1] as const) {
      const trim = new THREE.Mesh(
        bridgeTrimGeo,
        side < 0 ? shared.neonCyanMat : shared.neonCoralMat
      );
      trim.position.set(side * 18.5, 3.9, -25.28);
      root.add(trim);
    }
  }

  // -------------------------------------------------------------------------
  // 2. Build All Props & Animated Bounce Pads (Flying Carpets, Steam Geysers, Springs!)
  // -------------------------------------------------------------------------
  const propHooks = buildGrandDistrictPropsAndBouncePads(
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
    }
  );

  return {
    update: (dt: number, elapsedSec: number) => {
      propHooks.update(dt, elapsedSec);
      for (let i = 0; i < animatedBanners.length; i++) {
        const b = animatedBanners[i];
        b.mesh.rotation.y = Math.sin(elapsedSec * 3.1 + b.phase) * 0.24;
      }
    },
  };
}
