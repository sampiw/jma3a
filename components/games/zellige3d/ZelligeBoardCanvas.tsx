"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  ZELLIGE_COLOR_META,
  ZelligeColor,
  ZelligePublicViewData,
} from "@/games/zellige3d/types";
import { zelligeSound } from "./soundFx";
import {
  buildBrassFactoryPlatter,
  buildCentralFountain,
  buildMoroccanLantern,
  buildPlayerWorkshopBoard,
  createRiadEnvironmentMap,
  createZelligeMaterialLibrary,
  getBoardSlotCoords,
  PlayerBoardVisual,
  ZelligeFxSystem,
  ZelligeMaterialLibrary,
} from "./zelligeArt";

export type ZelligeCameraPreset = "workshop" | "overhead" | "my_board" | "cinematic";

export interface SelectedDraftSource {
  source: "factory" | "center";
  factoryId: number | null;
  color: ZelligeColor;
}

export interface ZelligeBoardCanvasProps {
  publicData: ZelligePublicViewData;
  localPlayerId: string;
  isMyTurn: boolean;
  selectedDraft: SelectedDraftSource | null;
  legalRowsForSelected: number[];
  cameraPreset: ZelligeCameraPreset;
  onSelectSourceColor: (
    source: "factory" | "center",
    factoryId: number | null,
    color: ZelligeColor
  ) => void;
  onSelectTargetRow: (targetRow: number) => void;
  onSelectWallCell: (row: number, col: number) => void;
}

interface SeatLayout {
  pos: THREE.Vector3;
  rotY: number;
  scale: number;
}

const FOUNTAIN_CENTER = new THREE.Vector3(0, 0, -1.8);
const LOCAL_BOARD_POS = new THREE.Vector3(0, 0, 7.1);

function getFactoryWorldPos(
  index: number,
  total: number
): THREE.Vector3 {
  const radius = total <= 5 ? 4.1 : total <= 7 ? 4.3 : 4.55;
  // Arrange symmetrically starting from top-north (-PI/2)
  const angle = -Math.PI / 2 + (index / total) * Math.PI * 2;
  return new THREE.Vector3(
    FOUNTAIN_CENTER.x + Math.cos(angle) * radius,
    0,
    FOUNTAIN_CENTER.z + Math.sin(angle) * radius
  );
}

function getFactoryTileOffset(slotIndex: number): THREE.Vector3 {
  const d = 0.42;
  const offsets: [number, number][] = [
    [-d, -d],
    [d, -d],
    [-d, d],
    [d, d],
  ];
  const [ox, oz] = offsets[slotIndex % 4];
  return new THREE.Vector3(ox, 0.11, oz);
}

function getCenterTileOffset(index: number, total: number): THREE.Vector3 {
  if (total <= 1) return new THREE.Vector3(0.45, 0.25, 0.2);
  // Neat sunflower / phyllotaxis spiral inside the octagonal fountain basin
  const golden = 2.3999632;
  const r = Math.min(1.58, 0.44 * Math.sqrt(index + 1));
  const a = index * golden;
  return new THREE.Vector3(Math.cos(a) * r, 0.25, Math.sin(a) * r);
}

function computeSeatLayouts(
  turnOrder: string[],
  localPlayerId: string
): Record<string, SeatLayout> {
  const layouts: Record<string, SeatLayout> = {};
  const myIdx = Math.max(0, turnOrder.indexOf(localPlayerId));
  // Rotate turnOrder so localPlayer is seat 0 (foreground hero!)
  const ordered: string[] = [];
  for (let i = 0; i < turnOrder.length; i++) {
    ordered.push(turnOrder[(myIdx + i) % turnOrder.length]);
  }

  // Seat 0: Local hero board right in front of the player
  layouts[ordered[0]] = {
    pos: LOCAL_BOARD_POS.clone(),
    rotY: 0,
    scale: 1.0,
  };

  const oppIds = ordered.slice(1);
  if (oppIds.length === 1) {
    layouts[oppIds[0]] = {
      pos: new THREE.Vector3(0, 0, -9.8),
      rotY: 0,
      scale: 0.82,
    };
  } else if (oppIds.length === 2) {
    layouts[oppIds[0]] = {
      pos: new THREE.Vector3(-6.4, 0, -8.8),
      rotY: 0.2,
      scale: 0.76,
    };
    layouts[oppIds[1]] = {
      pos: new THREE.Vector3(6.4, 0, -8.8),
      rotY: -0.2,
      scale: 0.76,
    };
  } else if (oppIds.length >= 3) {
    layouts[oppIds[0]] = {
      pos: new THREE.Vector3(-9.7, 0, -2.0),
      rotY: 0.34,
      scale: 0.74,
    };
    layouts[oppIds[1]] = {
      pos: new THREE.Vector3(0, 0, -9.9),
      rotY: 0,
      scale: 0.74,
    };
    layouts[oppIds[2]] = {
      pos: new THREE.Vector3(9.7, 0, -2.0),
      rotY: -0.34,
      scale: 0.74,
    };
  }

  return layouts;
}

function getCameraGoal(
  preset: ZelligeCameraPreset,
  aspect: number,
  hasSelection: boolean
): {
  target: THREE.Vector3;
  yaw: number;
  pitch: number;
  dist: number;
  fov: number;
} {
  const portraitBoost = aspect < 0.9 ? Math.min(1.58, 0.95 / Math.max(0.45, aspect)) : 1.0;

  if (preset === "overhead") {
    return {
      target: new THREE.Vector3(0, 0, -0.7),
      yaw: 0,
      pitch: 1.38,
      dist: 23.5 * portraitBoost,
      fov: 42,
    };
  }
  if (preset === "my_board") {
    return {
      target: new THREE.Vector3(0, 0.2, 7.0),
      yaw: 0,
      pitch: 1.02,
      dist: 10.6 * portraitBoost,
      fov: 40,
    };
  }
  if (preset === "cinematic") {
    return {
      target: new THREE.Vector3(0, 0.2, 0.6),
      yaw: 0.35,
      pitch: 0.56,
      dist: 19.2 * portraitBoost,
      fov: 38,
    };
  }
  // Default "workshop" hero view: seamlessly shifts subtly closer to your board when drafting!
  return {
    target: new THREE.Vector3(0, 0.1, hasSelection ? 2.45 : 1.55),
    yaw: 0,
    pitch: hasSelection ? 0.96 : 0.86,
    dist: (hasSelection ? 16.4 : 18.2) * portraitBoost,
    fov: hasSelection ? 39.5 : 42,
  };
}

export function ZelligeBoardCanvas({
  publicData,
  localPlayerId,
  isMyTurn,
  selectedDraft,
  legalRowsForSelected,
  cameraPreset,
  onSelectSourceColor,
  onSelectTargetRow,
  onSelectWallCell,
}: ZelligeBoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    publicData,
    localPlayerId,
    isMyTurn,
    selectedDraft,
    legalRowsForSelected,
    cameraPreset,
    onSelectSourceColor,
    onSelectTargetRow,
    onSelectWallCell,
  });
  propsRef.current = {
    publicData,
    localPlayerId,
    isMyTurn,
    selectedDraft,
    legalRowsForSelected,
    cameraPreset,
    onSelectSourceColor,
    onSelectTargetRow,
    onSelectWallCell,
  };

  // Shared mutable scene handles updated by state-sync effect
  const sceneSyncRef = useRef<(() => void) | null>(null);
  const triggerDraftAnimRef = useRef<(() => void) | null>(null);
  const triggerRoundAnimRef = useRef<(() => void) | null>(null);
  const lastDraftSeqRef = useRef<number>(publicData.lastDraft?.seq ?? 0);
  const lastRoundSeqRef = useRef<number>(publicData.lastRoundResolution?.seq ?? 0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 1. Renderer with modern ACES Filmic tone mapping & soft shadows
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    // 2. Scene & Riad Twilight Studio Lighting
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x130c18);
    scene.fog = new THREE.FogExp2(0x160e1c, 0.0155);

    const envTex = createRiadEnvironmentMap(renderer);
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 120);

    // Warm Moroccan courtyard lighting rig
    const hemiLight = new THREE.HemisphereLight(0xfef3c7, 0x3b1d2e, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    keyLight.position.set(11, 22, 13);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 52;
    keyLight.shadow.camera.left = -18;
    keyLight.shadow.camera.right = 18;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.72);
    rimLight.position.set(-14, 12, -16);
    scene.add(rimLight);

    // 3. Material Library & Workshop Table Architecture
    const libs: ZelligeMaterialLibrary = createZelligeMaterialLibrary();
    const fx = new ZelligeFxSystem(libs);
    scene.add(fx.group);

    // Sculpted Cedarwood Courtyard Workshop Table
    const tableGroup = new THREE.Group();
    const tableSlab = new THREE.Mesh(
      new THREE.CylinderGeometry(17.5, 18.2, 0.8, 48),
      libs.tableWoodMat
    );
    tableSlab.position.y = -0.4;
    tableSlab.receiveShadow = true;
    tableGroup.add(tableSlab);

    // Brass inlaid geometric rings on the workshop tabletop
    [5.85, 13.6, 17.35].forEach((rad, i) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(rad, rad + (i === 2 ? 0.24 : 0.08), 64),
        libs.brassMat
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.006, i === 0 ? FOUNTAIN_CENTER.z : 0);
      tableGroup.add(ring);
    });
    scene.add(tableGroup);

    // 4 Glowing Moroccan Fanous Corner Lanterns with warm flickering PointLights
    const lanternPositions: [number, number][] = [
      [-11.8, -10.8],
      [11.8, -10.8],
      [-11.8, 9.2],
      [11.8, 9.2],
    ];
    const lanternLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }> = [];
    lanternPositions.forEach(([lx, lz], i) => {
      const { group: lGroup } = buildMoroccanLantern(libs);
      lGroup.position.set(lx, 0, lz);
      scene.add(lGroup);

      const pt = new THREE.PointLight(0xffb443, 4.8, 22, 1.5);
      pt.position.set(lx, 1.0, lz);
      scene.add(pt);
      lanternLights.push({ light: pt, baseIntensity: 4.8, phase: i * 1.7 });
    });

    // Floating Golden Courtyard Dust Motes
    const moteCount = 90;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 28;
      motePos[i * 3 + 1] = 0.6 + Math.random() * 8.5;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 26;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xfde68a,
      size: 0.11,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    // Central Octagonal Marble Fountain
    const fountain = buildCentralFountain(libs);
    fountain.group.position.copy(FOUNTAIN_CENTER);
    scene.add(fountain.group);

    // Dynamic Scene Containers
    const factoriesGroup = new THREE.Group();
    const centerTilesGroup = new THREE.Group();
    const boardsGroup = new THREE.Group();
    scene.add(factoriesGroup, centerTilesGroup, boardsGroup);

    // Interactive Mesh Registries for Raycasting
    let interactiveTileMeshes: THREE.Mesh[] = [];
    let factoryGlowRings: Map<number, THREE.Mesh> = new Map();
    let boardVisuals: Map<string, PlayerBoardVisual> = new Map();
    let seatLayouts: Record<string, SeatLayout> = {};
    let builtBoardSignature = "";

    // Hover state
    let hoveredSource: {
      source: "factory" | "center";
      factoryId: number | null;
      color: ZelligeColor;
    } | null = null;
    let hoveredRow: number | null = null;

    const slotCoords = getBoardSlotCoords();

    /** Computes world position of a slot on a specific player's board */
    function getBoardSlotWorldPos(
      playerId: string,
      kind: "pattern" | "wall" | "floor",
      a: number,
      b = 0
    ): THREE.Vector3 {
      const layout = seatLayouts[playerId];
      const local =
        kind === "pattern"
          ? slotCoords.patternPos(a, b)
          : kind === "wall"
          ? slotCoords.wallPos(a, b)
          : slotCoords.floorPos(a);
      if (!layout) return local;
      const v = local.clone().multiplyScalar(layout.scale);
      v.applyAxisAngle(new THREE.Vector3(0, 1, 0), layout.rotY);
      v.add(layout.pos);
      return v;
    }

    /** Rebuilds static player boards when roster/mode changes, and syncs all tiles & ghost previews */
    const syncSceneToState = () => {
      const {
        publicData: data,
        localPlayerId: meId,
        isMyTurn: myTurn,
        selectedDraft: sel,
        legalRowsForSelected: legalRows,
      } = propsRef.current;

      const sig = `${data.turnOrder.join(",")}|${meId}|${data.mode}`;
      if (sig !== builtBoardSignature) {
        builtBoardSignature = sig;
        while (boardsGroup.children.length > 0) {
          boardsGroup.remove(boardsGroup.children[0]);
        }
        boardVisuals.clear();
        seatLayouts = computeSeatLayouts(data.turnOrder, meId);

        for (const pid of data.turnOrder) {
          const p = data.players[pid];
          const layout = seatLayouts[pid];
          if (!p || !layout) continue;
          const bv = buildPlayerWorkshopBoard(libs, p.colorHex, data.mode);
          bv.root.position.copy(layout.pos);
          bv.root.rotation.y = layout.rotY;
          bv.root.scale.setScalar(layout.scale);
          boardsGroup.add(bv.root);
          boardVisuals.set(pid, bv);
        }
      }

      // 1. Rebuild Factories + Factory Tiles
      while (factoriesGroup.children.length > 0) {
        factoriesGroup.remove(factoriesGroup.children[0]);
      }
      factoryGlowRings.clear();
      interactiveTileMeshes = [];

      const totalF = data.factories.length;
      data.factories.forEach((f, idx) => {
        const fPos = getFactoryWorldPos(idx, totalF);
        const { group: platter, glowRing } = buildBrassFactoryPlatter(libs, 1.18);
        platter.position.copy(fPos);
        factoriesGroup.add(platter);
        factoryGlowRings.set(f.id, glowRing);

        f.tiles.forEach((color, slotIdx) => {
          const mesh = new THREE.Mesh(libs.tileGeo, libs.tileMats[color]);
          const off = getFactoryTileOffset(slotIdx);
          mesh.position.set(fPos.x + off.x, off.y, fPos.z + off.z);
          mesh.rotation.y = (slotIdx % 2 === 0 ? 1 : -1) * 0.04;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData = {
            interactKind: "SOURCE_TILE",
            source: "factory",
            factoryId: f.id,
            color,
            baseY: off.y,
          };
          factoriesGroup.add(mesh);
          interactiveTileMeshes.push(mesh);
        });
      });

      // 2. Rebuild Center Fountain Pool Tiles + First Player Medallion
      while (centerTilesGroup.children.length > 0) {
        centerTilesGroup.remove(centerTilesGroup.children[0]);
      }

      if (data.centerHasFirstPlayerToken) {
        const med = new THREE.Mesh(libs.firstPlayerGeo, libs.firstPlayerMat);
        med.position.set(
          FOUNTAIN_CENTER.x,
          0.32,
          FOUNTAIN_CENTER.z
        );
        med.castShadow = true;
        med.userData = { isFirstPlayerSpin: true };
        centerTilesGroup.add(med);
      }

      // Group center tiles neatly by color so counting them visually is effortless!
      const sortedCenter = [...data.centerPool].sort();
      sortedCenter.forEach((color, idx) => {
        const mesh = new THREE.Mesh(libs.tileGeo, libs.tileMats[color]);
        const off = getCenterTileOffset(
          idx + (data.centerHasFirstPlayerToken ? 1 : 0),
          sortedCenter.length + (data.centerHasFirstPlayerToken ? 1 : 0)
        );
        mesh.position.set(
          FOUNTAIN_CENTER.x + off.x,
          off.y,
          FOUNTAIN_CENTER.z + off.z
        );
        mesh.rotation.y = ((idx * 17) % 9 - 4) * 0.06;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = {
          interactKind: "SOURCE_TILE",
          source: "center",
          factoryId: null,
          color,
          baseY: off.y,
        };
        centerTilesGroup.add(mesh);
        interactiveTileMeshes.push(mesh);
      });

      // 3. Rebuild Each Player's Pattern Lines, 5x5 Wall, Floor Line, and Ghost Previews
      for (const pid of data.turnOrder) {
        const p = data.players[pid];
        const bv = boardVisuals.get(pid);
        if (!p || !bv) continue;

        while (bv.dynamicGroup.children.length > 0) {
          bv.dynamicGroup.remove(bv.dynamicGroup.children[0]);
        }
        while (bv.ghostGroup.children.length > 0) {
          bv.ghostGroup.remove(bv.ghostGroup.children[0]);
        }

        // Pattern line tiles
        p.patternLines.forEach((line, r) => {
          if (!line.color || line.count <= 0) return;
          for (let s = 0; s < line.count; s++) {
            const tile = new THREE.Mesh(
              libs.tileGeo,
              libs.tileMats[line.color]
            );
            tile.position.copy(slotCoords.patternPos(r, s));
            tile.castShadow = true;
            tile.receiveShadow = true;
            bv.dynamicGroup.add(tile);
          }
        });

        // 5x5 Wall tiles
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 5; c++) {
            const colColor = p.wall[r][c];
            if (!colColor) continue;
            const tile = new THREE.Mesh(libs.tileGeo, libs.tileMats[colColor]);
            tile.position.copy(slotCoords.wallPos(r, c));
            tile.castShadow = true;
            tile.receiveShadow = true;
            bv.dynamicGroup.add(tile);
          }
        }

        // Floor line tiles / First-Player token
        p.floorLine.forEach((tok, idx) => {
          if (idx >= 7) return;
          const pos = slotCoords.floorPos(idx);
          if (tok === "first_player") {
            const med = new THREE.Mesh(
              libs.firstPlayerGeo,
              libs.firstPlayerMat
            );
            med.position.set(pos.x, pos.y + 0.06, pos.z);
            med.castShadow = true;
            bv.dynamicGroup.add(med);
          } else {
            const tile = new THREE.Mesh(libs.tileGeo, libs.tileMats[tok]);
            tile.position.copy(pos);
            tile.rotation.y = 0.14 * (idx % 2 === 0 ? 1 : -1);
            tile.castShadow = true;
            bv.dynamicGroup.add(tile);
          }
        });

        // Legal Wall Cell Beacons (MASTER mode WALL_PLACE)
        const pendingChoice =
          data.phase === "WALL_PLACE" &&
          data.pendingWallChoice?.playerId === pid
            ? data.pendingWallChoice
            : null;
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 5; c++) {
            const isLegalCell =
              Boolean(pendingChoice) &&
              pendingChoice!.row === r &&
              pendingChoice!.legalCols.includes(c);
            const mat = bv.wallBeaconMeshes[r][c]
              .material as THREE.MeshBasicMaterial;
            mat.opacity = isLegalCell ? 0.92 : 0.0;
          }
        }

        // Local player's legal pattern-row highlights + translucent ghost preview tiles!
        const isLocal = pid === meId;
        for (let r = 0; r < 5; r++) {
          const isLegal =
            isLocal &&
            myTurn &&
            data.phase === "DRAFTING" &&
            Boolean(sel) &&
            legalRows.includes(r);
          const hlMat = bv.rowHighlightMeshes[r]
            .material as THREE.MeshBasicMaterial;
          hlMat.opacity = isLegal ? (hoveredRow === r ? 0.45 : 0.24) : 0.0;

          if (isLegal && sel) {
            // Count how many tiles we'd draft from `sel`
            const pool =
              sel.source === "center"
                ? data.centerPool
                : data.factories.find((f) => f.id === sel.factoryId)?.tiles ??
                  [];
            const count = pool.filter((c) => c === sel.color).length;
            const line = p.patternLines[r];
            const toPlace = Math.min(line.capacity - line.count, count);
            for (let k = 0; k < toPlace; k++) {
              const gTile = new THREE.Mesh(
                libs.ghostTileGeo,
                libs.tileGhostMats[sel.color]
              );
              const pos = slotCoords.patternPos(r, line.count + k);
              gTile.position.set(pos.x, pos.y + 0.04, pos.z);
              bv.ghostGroup.add(gTile);
            }
          }
        }

        const showFloorHl =
          isLocal && myTurn && data.phase === "DRAFTING" && Boolean(sel);
        (bv.floorHighlightMesh.material as THREE.MeshBasicMaterial).opacity =
          showFloorHl ? (hoveredRow === -1 ? 0.42 : 0.16) : 0.0;
      }
    };

    sceneSyncRef.current = syncSceneToState;

    // Camera Rig State (smooth spring/damped orbital + cinematic choreography + micro shake)
    const camState = {
      target: new THREE.Vector3(0, 0.1, 1.55),
      yaw: 0,
      pitch: 0.86,
      dist: 18.2,
      fov: 42,
      userYawOffset: 0,
      userPitchOffset: 0,
      userDistOffset: 0,
      mouseParallaxX: 0,
      mouseParallaxY: 0,
      shakeAmp: 0,
      cineFocusTimer: 0,
      cineTarget: new THREE.Vector3(0, 0.2, 6.8),
      cineRoll: 0,
    };

    // Trigger Draft Flight VFX when a draft occurs
    triggerDraftAnimRef.current = () => {
      const { publicData: data } = propsRef.current;
      const draft = data.lastDraft;
      if (!draft) return;

      const origin =
        draft.source === "center" || draft.factoryId === null
          ? FOUNTAIN_CENTER.clone().add(new THREE.Vector3(0, 0.35, 0))
          : getFactoryWorldPos(draft.factoryId, data.factories.length).add(
              new THREE.Vector3(0, 0.25, 0)
            );

      const layout = seatLayouts[draft.playerId];
      const rotY = layout?.rotY ?? 0;

      // Launch tiles onto pattern line
      for (let i = 0; i < draft.placedCount; i++) {
        const dest = getBoardSlotWorldPos(
          draft.playerId,
          "pattern",
          draft.placedOnRow,
          i
        );
        fx.spawnTileFlight({
          color: draft.color,
          from: origin,
          to: dest,
          targetRotY: rotY,
          delay: i * 0.055,
          duration: 0.48,
          arcHeight: 2.35,
          onLand: () => {
            camState.shakeAmp = Math.max(camState.shakeAmp, 0.055);
          },
        });
      }

      // Launch overflow tiles onto floor tray with shatter sparks
      for (let i = 0; i < draft.overflowCount; i++) {
        const dest = getBoardSlotWorldPos(
          draft.playerId,
          "floor",
          Math.min(6, i)
        );
        fx.spawnTileFlight({
          color: draft.color,
          from: origin,
          to: dest,
          targetRotY: rotY,
          delay: (draft.placedCount + i) * 0.055,
          duration: 0.5,
          arcHeight: 2.1,
          onLand: () => {
            camState.shakeAmp = Math.max(camState.shakeAmp, 0.14);
            fx.spawnShatterBurst(dest, ZELLIGE_COLOR_META[draft.color].hex, 10);
          },
        });
      }

      // Launch first-player medallion if taken
      if (draft.tookFirstPlayer) {
        const dest = getBoardSlotWorldPos(draft.playerId, "floor", 0);
        fx.spawnTileFlight({
          color: "first_player",
          from: FOUNTAIN_CENTER.clone().add(new THREE.Vector3(0, 0.4, 0)),
          to: dest,
          delay: 0.08,
          duration: 0.54,
          arcHeight: 2.6,
        });
      }

      // Spill remaining factory tiles into the central fountain!
      draft.spilledToCenter.forEach((spColor, idx) => {
        const dest = FOUNTAIN_CENTER.clone().add(
          getCenterTileOffset(idx, Math.max(1, draft.spilledToCenter.length))
        );
        fx.spawnTileFlight({
          color: spColor,
          from: origin,
          to: dest,
          delay: 0.04 + idx * 0.04,
          duration: 0.42,
          arcHeight: 1.5,
        });
      });
    };

    // Trigger Cinematic Wall Tiling Sequence at round end!
    triggerRoundAnimRef.current = () => {
      const { publicData: data, localPlayerId: meId } = propsRef.current;
      const res = data.lastRoundResolution;
      if (!res) return;

      // Focus camera momentarily on local player's board during scoring spectacle
      const myLayout = seatLayouts[meId];
      if (myLayout && res.placements.length > 0) {
        camState.cineTarget.copy(myLayout.pos).add(new THREE.Vector3(0, 0.2, -0.4));
        camState.cineFocusTimer = 2.35;
      }

      res.placements.forEach((step, idx) => {
        const from = getBoardSlotWorldPos(step.playerId, "pattern", step.row, 0);
        const to = getBoardSlotWorldPos(
          step.playerId,
          "wall",
          step.row,
          step.col
        );
        const delay = 0.08 + idx * 0.16;

        fx.spawnTileFlight({
          color: step.color,
          from,
          to,
          targetRotY: seatLayouts[step.playerId]?.rotY ?? 0,
          delay,
          duration: 0.44,
          arcHeight: 1.45,
          onLand: () => {
            const hex =
              step.points >= 4
                ? "#fde047"
                : ZELLIGE_COLOR_META[step.color].accentHex;
            fx.spawnComboShockwave(to, hex, 2.2 + step.points * 0.55);
            camState.shakeAmp = Math.max(
              camState.shakeAmp,
              0.08 + Math.min(0.22, step.points * 0.03)
            );
            zelligeSound.playWallTileSnap(step.points, 0);
          },
        });
      });

      res.penalties.forEach((pen) => {
        if (pen.penalty < 0) {
          const floorPos = getBoardSlotWorldPos(pen.playerId, "floor", 2);
          window.setTimeout(() => {
            fx.spawnShatterBurst(floorPos, "#f43f5e", 16);
            camState.shakeAmp = Math.max(camState.shakeAmp, 0.18);
            zelligeSound.playFloorShatter(pen.tileCount, 0);
          }, Math.min(1200, 260 + res.placements.length * 140));
        }
      });
    };

    // Initial scene population
    syncSceneToState();

    // Pointer / Touch Raycasting & Smooth Orbit Controls
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let isDragging = false;
    let dragMoved = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let pinchDist = 0;

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      camState.mouseParallaxX = pointerNdc.x;
      camState.mouseParallaxY = pointerNdc.y;
    };

    const pickInteractable = (): {
      kind: "SOURCE_TILE" | "PATTERN_ROW" | "WALL_CELL" | null;
      data?: Record<string, unknown>;
    } => {
      const {
        publicData: data,
        localPlayerId: meId,
        isMyTurn: myTurn,
        selectedDraft: sel,
        legalRowsForSelected: legalRows,
      } = propsRef.current;

      if (!myTurn || data.phase === "FINISHED") return { kind: null };
      raycaster.setFromCamera(pointerNdc, camera);

      const myBoard = boardVisuals.get(meId);

      // Priority 1: WALL_PLACE cell choice in MASTER mode
      if (
        data.phase === "WALL_PLACE" &&
        data.pendingWallChoice?.playerId === meId &&
        myBoard
      ) {
        const targets: THREE.Mesh[] = [];
        const row = data.pendingWallChoice.row;
        for (const col of data.pendingWallChoice.legalCols) {
          targets.push(myBoard.wallCellHitMeshes[row][col]);
        }
        const hits = raycaster.intersectObjects(targets, false);
        if (hits.length > 0) {
          return { kind: "WALL_CELL", data: hits[0].object.userData };
        }
        return { kind: null };
      }

      if (data.phase !== "DRAFTING") return { kind: null };

      // Priority 2: If a source+color is already selected, check local player's legal pattern rows & floor
      if (sel && myBoard) {
        const rowTargets: THREE.Mesh[] = [];
        for (const r of legalRows) {
          if (r >= 0 && r <= 4) rowTargets.push(myBoard.rowHitMeshes[r]);
          else if (r === -1) rowTargets.push(myBoard.floorHitMesh);
        }
        const rowHits = raycaster.intersectObjects(rowTargets, false);
        if (rowHits.length > 0) {
          return { kind: "PATTERN_ROW", data: rowHits[0].object.userData };
        }
      }

      // Priority 3: Source tiles (brass platters or central fountain)
      const tileHits = raycaster.intersectObjects(interactiveTileMeshes, false);
      if (tileHits.length > 0) {
        return { kind: "SOURCE_TILE", data: tileHits[0].object.userData };
      }

      return { kind: null };
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      isDragging = true;
      dragMoved = false;
      downX = lastX = e.clientX;
      downY = lastY = e.clientY;
      updateNdc(e.clientX, e.clientY);
    };

    const onPointerMove = (e: PointerEvent) => {
      updateNdc(e.clientX, e.clientY);
      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7) {
          dragMoved = true;
          camState.userYawOffset = THREE.MathUtils.clamp(
            camState.userYawOffset - dx * 0.0045,
            -0.85,
            0.85
          );
          camState.userPitchOffset = THREE.MathUtils.clamp(
            camState.userPitchOffset + dy * 0.0038,
            -0.32,
            0.42
          );
        }
        return;
      }

      // Hover feedback on desktop
      const pick = pickInteractable();
      let changedHover = false;
      if (pick.kind === "SOURCE_TILE" && pick.data) {
        const next = {
          source: pick.data.source as "factory" | "center",
          factoryId: (pick.data.factoryId as number | null) ?? null,
          color: pick.data.color as ZelligeColor,
        };
        if (
          !hoveredSource ||
          hoveredSource.source !== next.source ||
          hoveredSource.factoryId !== next.factoryId ||
          hoveredSource.color !== next.color
        ) {
          hoveredSource = next;
          zelligeSound.playHoverChime();
        }
        if (hoveredRow !== null) {
          hoveredRow = null;
          changedHover = true;
        }
        renderer.domElement.style.cursor = "pointer";
      } else if (pick.kind === "PATTERN_ROW" && pick.data) {
        const r = pick.data.row as number;
        if (hoveredRow !== r) {
          hoveredRow = r;
          changedHover = true;
        }
        hoveredSource = null;
        renderer.domElement.style.cursor = "pointer";
      } else if (pick.kind === "WALL_CELL") {
        hoveredSource = null;
        hoveredRow = null;
        renderer.domElement.style.cursor = "pointer";
      } else {
        hoveredSource = null;
        if (hoveredRow !== null) {
          hoveredRow = null;
          changedHover = true;
        }
        renderer.domElement.style.cursor = "grab";
      }

      if (changedHover) syncSceneToState();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      if (dragMoved) return;

      updateNdc(e.clientX, e.clientY);
      const pick = pickInteractable();
      if (pick.kind === "SOURCE_TILE" && pick.data) {
        zelligeSound.unlock();
        zelligeSound.playTileSelect();
        propsRef.current.onSelectSourceColor(
          pick.data.source as "factory" | "center",
          (pick.data.factoryId as number | null) ?? null,
          pick.data.color as ZelligeColor
        );
      } else if (pick.kind === "PATTERN_ROW" && pick.data) {
        zelligeSound.unlock();
        propsRef.current.onSelectTargetRow(pick.data.row as number);
      } else if (pick.kind === "WALL_CELL" && pick.data) {
        zelligeSound.unlock();
        propsRef.current.onSelectWallCell(
          pick.data.row as number,
          pick.data.col as number
        );
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camState.userDistOffset = THREE.MathUtils.clamp(
        camState.userDistOffset + e.deltaY * 0.008,
        -5.5,
        8.5
      );
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const delta = pinchDist - d;
        pinchDist = d;
        camState.userDistOffset = THREE.MathUtils.clamp(
          camState.userDistOffset + delta * 0.035,
          -5.5,
          8.5
        );
      }
    };

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("wheel", onWheel, { passive: false });
    dom.addEventListener("touchstart", onTouchStart, { passive: true });
    dom.addEventListener("touchmove", onTouchMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    // 4. Main 60fps Animation Loop
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const {
        publicData: data,
        selectedDraft: sel,
        cameraPreset: preset,
      } = propsRef.current;

      // Flicker Moroccan brass lanterns warmly
      lanternLights.forEach((l) => {
        l.light.intensity =
          l.baseIntensity +
          Math.sin(elapsed * 5.2 + l.phase) * 0.45 +
          Math.cos(elapsed * 11.4 + l.phase) * 0.22;
      });

      // Gently drift golden courtyard dust motes
      motes.rotation.y = elapsed * 0.025;
      motes.position.y = Math.sin(elapsed * 0.6) * 0.16;

      // Subtle fountain water shimmer
      fountain.waterMesh.rotation.y = elapsed * 0.14;

      // Spin First-Player brass medallion in center fountain
      centerTilesGroup.children.forEach((child) => {
        if (child.userData?.isFirstPlayerSpin) {
          child.rotation.y = elapsed * 1.1;
          child.position.y = 0.34 + Math.sin(elapsed * 2.8) * 0.04;
        }
      });

      // Lift & gently bob hovered OR selected source tiles simultaneously!
      const activeHighlight = sel ?? hoveredSource;
      interactiveTileMeshes.forEach((tile) => {
        const ud = tile.userData;
        const baseY = (ud.baseY as number) ?? 0.11;
        const isMatch =
          Boolean(activeHighlight) &&
          ud.source === activeHighlight!.source &&
          ud.factoryId === activeHighlight!.factoryId &&
          ud.color === activeHighlight!.color;
        const targetY = isMatch
          ? baseY + 0.34 + Math.sin(elapsed * 6.0) * 0.04
          : baseY;
        const targetScale = isMatch ? 1.1 : 1.0;
        const damp = 1 - Math.exp(-14 * dt);
        tile.position.y += (targetY - tile.position.y) * damp;
        const s = tile.scale.x + (targetScale - tile.scale.x) * damp;
        tile.scale.setScalar(s);
      });

      // Illuminate selected/hovered factory brass platter halo & fountain halo
      factoryGlowRings.forEach((ring, fid) => {
        const isLit =
          activeHighlight?.source === "factory" &&
          activeHighlight.factoryId === fid;
        const mat = ring.material as THREE.MeshBasicMaterial;
        const goal = isLit ? 0.65 + Math.sin(elapsed * 6) * 0.2 : 0.0;
        mat.opacity += (goal - mat.opacity) * (1 - Math.exp(-12 * dt));
      });
      const fountainLit = activeHighlight?.source === "center";
      const fGlowMat = fountain.glowRing.material as THREE.MeshBasicMaterial;
      const fGoal = fountainLit ? 0.6 + Math.sin(elapsed * 6) * 0.2 : 0.0;
      fGlowMat.opacity += (fGoal - fGlowMat.opacity) * (1 - Math.exp(-12 * dt));

      // Pulse active player's board frame border & ghost previews
      boardVisuals.forEach((bv, pid) => {
        const isActive = pid === data.activePlayerId && data.phase !== "FINISHED";
        const bMat = bv.activeBorderMesh.material as THREE.MeshBasicMaterial;
        const targetOp = isActive ? 0.32 + Math.sin(elapsed * 4.5) * 0.14 : 0.07;
        bMat.opacity += (targetOp - bMat.opacity) * (1 - Math.exp(-8 * dt));

        // Gently float ghost tiles
        bv.ghostGroup.position.y = Math.sin(elapsed * 5.2) * 0.045;
      });

      // Update VFX flights, shockwaves & ceramic shatter shards
      fx.update(dt);

      // Smooth Cinematic Camera Rig Update
      const goal = getCameraGoal(preset, camera.aspect, Boolean(sel));
      let goalTarget = goal.target.clone();
      let goalYaw = goal.yaw + camState.userYawOffset;
      let goalPitch = THREE.MathUtils.clamp(
        goal.pitch + camState.userPitchOffset,
        0.38,
        1.48
      );
      let goalDist = Math.max(8.0, goal.dist + camState.userDistOffset);
      let goalFov = goal.fov;
      let goalRoll = 0;

      if (preset === "cinematic") {
        goalYaw = Math.sin(elapsed * 0.22) * 0.72 + camState.userYawOffset;
      } else {
        // Subtle living camera breathing + mouse parallax
        goalYaw += camState.mouseParallaxX * 0.045 + Math.sin(elapsed * 0.45) * 0.015;
        goalPitch += -camState.mouseParallaxY * 0.028;
      }

      // Cinematic auto-dolly during Wall Tiling scoring spectacle!
      if (camState.cineFocusTimer > 0) {
        camState.cineFocusTimer = Math.max(0, camState.cineFocusTimer - dt);
        goalTarget.lerp(camState.cineTarget, 0.72);
        goalDist *= 0.76;
        goalPitch = 0.88;
        goalFov = 37;
        goalRoll = Math.sin(elapsed * 3.0) * 0.016;
      }

      const camDamp = 1 - Math.exp(-5.8 * dt);
      camState.target.lerp(goalTarget, camDamp);
      camState.yaw += (goalYaw - camState.yaw) * camDamp;
      camState.pitch += (goalPitch - camState.pitch) * camDamp;
      camState.dist += (goalDist - camState.dist) * camDamp;
      camState.fov += (goalFov - camState.fov) * camDamp;
      camState.cineRoll += (goalRoll - camState.cineRoll) * camDamp;

      // Exponentially decay micro camera shake
      camState.shakeAmp *= Math.exp(-10 * dt);
      const sx = (Math.random() - 0.5) * 2 * camState.shakeAmp;
      const sy = (Math.random() - 0.5) * 2 * camState.shakeAmp;

      const horiz = Math.cos(camState.pitch) * camState.dist;
      camera.position.set(
        camState.target.x + Math.sin(camState.yaw) * horiz + sx,
        camState.target.y + Math.sin(camState.pitch) * camState.dist + sy,
        camState.target.z + Math.cos(camState.yaw) * horiz
      );
      if (Math.abs(camera.fov - camState.fov) > 0.05) {
        camera.fov = camState.fov;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(camState.target);
      if (Math.abs(camState.cineRoll) > 0.0005) {
        camera.rotateZ(camState.cineRoll);
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("touchstart", onTouchStart);
      dom.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("resize", onResize);
      moteGeo.dispose();
      moteMat.dispose();
      fx.dispose();
      libs.dispose();
      envTex.dispose();
      renderer.dispose();
      if (dom.parentNode === container) {
        container.removeChild(dom);
      }
    };
  }, []);

  // Re-sync 3D scene whenever game state, selection, or turn changes
  useEffect(() => {
    sceneSyncRef.current?.();
  }, [publicData, localPlayerId, isMyTurn, selectedDraft, legalRowsForSelected]);

  // Trigger Draft Flight VFX when a new draft occurs
  useEffect(() => {
    const seq = publicData.lastDraft?.seq ?? 0;
    if (seq > lastDraftSeqRef.current) {
      lastDraftSeqRef.current = seq;
      triggerDraftAnimRef.current?.();
    }
  }, [publicData.lastDraft?.seq]);

  // Trigger Cinematic Wall Tiling VFX when a round finishes scoring
  useEffect(() => {
    const seq = publicData.lastRoundResolution?.seq ?? 0;
    if (seq > lastRoundSeqRef.current) {
      lastRoundSeqRef.current = seq;
      triggerRoundAnimRef.current?.();
    }
  }, [publicData.lastRoundResolution?.seq]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full touch-none select-none overflow-hidden"
    />
  );
}
