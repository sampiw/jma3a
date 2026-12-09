"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { QafilaPublicViewData } from "@/games/qafila3d/types";
import { qafilaSound } from "./soundFx";
import {
  BanditHandle,
  buildCaravanRoadMesh,
  buildDesertBandit,
  buildHexArchipelago,
  buildPlayerKasbahMesh,
  buildPlayerVillageMesh,
  createDisposableBucket,
  createMoroccanSunsetEnvMap,
  createProceduralWaterNormalTexture,
  createQafilaDiceRig,
  createQafilaFxSystem,
  createQafilaOceanMaterial,
  createQafilaSkyMaterial,
  DisposableBucket,
  disposeObjectTree,
  easeOutBackOvershoot,
  getSynchronouslyCachedAssets,
  HexArchipelagoHandle,
  preloadQafilaAssets,
  QafilaAssetMap,
  QafilaDiceRig,
  QafilaFxSystem,
} from "./hexWorldArt";

export type QafilaBoardInteractMode =
  | "NONE"
  | "SETUP_VILLAGE"
  | "SETUP_ROAD"
  | "BUILD_VILLAGE"
  | "BUILD_KASBAH"
  | "BUILD_ROAD"
  | "MOVE_BANDIT";

export type QafilaCameraPreset = "overview" | "3d" | "top";

export interface QafilaCameraCommand {
  seq: number;
  kind: "fit" | "zoomIn" | "zoomOut";
}

export interface QafilaBoardCanvasProps {
  publicData: QafilaPublicViewData;
  interactMode: QafilaBoardInteractMode;
  legalVertexIds: number[];
  legalEdgeIds: number[];
  legalHexIds: number[];
  cameraPreset: QafilaCameraPreset;
  cameraCommand?: QafilaCameraCommand | null;
  onSelectVertex: (vertexId: number) => void;
  onSelectEdge: (edgeId: number) => void;
  onSelectHex: (hexId: number) => void;
}

interface BuildingEntry {
  key: string; // `${ownerId}:${kind}`
  group: THREE.Group;
  popAge: number;
  popDuration: number;
}

interface RoadEntry {
  ownerId: string;
  group: THREE.Group;
  popAge: number;
  popDuration: number;
}

interface BeaconVisual {
  kind: "vertex" | "edge" | "hex";
  id: number;
  visualGroup: THREE.Group;
  hitMesh: THREE.Mesh;
  baseY: number;
  x: number;
  z: number;
}

function getBoardFingerprint(data: QafilaPublicViewData): string {
  const hexSig = data.hexes
    .map((h) => `${h.id}:${h.terrain}:${h.numberToken ?? "x"}`)
    .join("|");
  const portSig = data.ports.map((p) => `${p.id}:${p.kind}:${p.edgeId}`).join("|");
  return `${hexSig}#${portSig}`;
}

interface BoardFitMetrics {
  fov: number;
  phi: number;
  dist: number;
  maxDist: number;
  targetZ: number;
}

/**
 * Exact viewport + HUD-safe auto-fit framing so the entire 19-hex archipelago + 6 harbors
 * fits cleanly edge-to-edge on 390x844 mobile portrait, 844x390 landscape, and desktop!
 */
function computeBoardFitMetrics(
  width: number,
  height: number,
  preset: QafilaCameraPreset
): BoardFitMetrics {
  const aspect = Math.max(0.38, width / Math.max(1, height));
  const isPortrait = aspect < 0.88;
  const isCompactLandscape = height < 500 && aspect >= 1.2;

  const fov = isPortrait ? 52 : aspect < 1.25 ? 46 : 42;
  const phi = preset === "top" ? 0.14 : preset === "overview" ? 0.56 : 0.84;

  const tanHalfV = Math.tan(((fov * Math.PI) / 180) * 0.5);
  const tanHalfH = tanHalfV * aspect;

  // Full island + coastal harbor piers radius
  const radiusX = preset === "3d" ? 11.8 : 12.6;
  const radiusZ = preset === "3d" ? 11.6 : 12.4;

  // Usable vertical fraction between top Empire Ribbon and bottom One-Hand Thumb Dock
  const usableV = isPortrait ? 0.68 : isCompactLandscape ? 0.72 : 0.76;

  const distX = radiusX / (tanHalfH * 0.94);
  const projectedZ = radiusZ * Math.cos(phi) + 2.2 * Math.sin(phi);
  const distY = projectedZ / (tanHalfV * usableV);

  const rawDist = Math.max(distX, distY);
  const presetFactor = preset === "3d" ? 0.88 : 1.0;
  const dist = THREE.MathUtils.clamp(rawDist * presetFactor, 22, 68);
  const maxDist = Math.max(50, dist * 1.25);

  // Subtle Z offset shifts the island vertically into the open gap between top HUD & bottom dock
  const targetZ = isPortrait
    ? preset === "top"
      ? 0.55
      : 1.05
    : preset === "top"
    ? 0.15
    : 0.45;

  return { fov, phi, dist, maxDist, targetZ };
}

export function QafilaBoardCanvas({
  publicData,
  interactMode,
  legalVertexIds,
  legalEdgeIds,
  legalHexIds,
  cameraPreset,
  cameraCommand,
  onSelectVertex,
  onSelectEdge,
  onSelectHex,
}: QafilaBoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Latest props ref so pointer handlers and RAF always read fresh callbacks/state
  const propsRef = useRef({
    publicData,
    interactMode,
    legalVertexIds,
    legalEdgeIds,
    legalHexIds,
    cameraPreset,
    onSelectVertex,
    onSelectEdge,
    onSelectHex,
  });
  propsRef.current = {
    publicData,
    interactMode,
    legalVertexIds,
    legalEdgeIds,
    legalHexIds,
    cameraPreset,
    onSelectVertex,
    onSelectEdge,
    onSelectHex,
  };

  // Internal imperative Three.js scene controller stored in ref
  const engineRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    worldBucket: DisposableBucket;
    archipelagoBucket: DisposableBucket | null;
    archipelago: HexArchipelagoHandle | null;
    boardFingerprint: string;
    piecesGroup: THREE.Group;
    beaconsGroup: THREE.Group;
    beaconsBucket: DisposableBucket | null;
    beacons: BeaconVisual[];
    hitMeshes: THREE.Mesh[];
    buildings: Map<number, BuildingEntry>;
    roads: Map<number, RoadEntry>;
    bandit: BanditHandle;
    banditPos: THREE.Vector3;
    banditTarget: THREE.Vector3;
    banditInitialized: boolean;
    diceRig: QafilaDiceRig;
    fxSystem: QafilaFxSystem;
    assets: QafilaAssetMap;
    lastDiceEventSeq: number;
    lastSetupHarvestSeq: number;
    hoveredHitMesh: THREE.Mesh | null;
    maxDist: number;
    // Camera orbit + preset easing state
    camState: {
      theta: number;
      phi: number;
      dist: number;
      targetX: number;
      targetZ: number;
      goalTheta: number;
      goalPhi: number;
      goalDist: number;
      goalTargetX: number;
      goalTargetZ: number;
      presetTween: {
        active: boolean;
        elapsed: number;
        duration: number;
        fromTheta: number;
        fromPhi: number;
        fromDist: number;
        fromTargetX: number;
        fromTargetZ: number;
        toTheta: number;
        toPhi: number;
        toDist: number;
      };
    };
    syncDynamicPieces: (data: QafilaPublicViewData, animateNew: boolean) => void;
    rebuildBeacons: () => void;
    rebuildArchipelagoIfNeeded: (data: QafilaPublicViewData) => void;
    applyCameraPreset: (preset: QafilaCameraPreset, immediate?: boolean, resetTheta?: boolean) => void;
    stepZoom: (factor: number) => void;
  } | null>(null);

  /* ------------------------------------------------------------------------ */
  /*                        ONE-TIME THREE.JS LIFECYCLE                       */
  /* ------------------------------------------------------------------------ */
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const worldBucket = createDisposableBucket();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;
    const isMobile = Math.min(width, height) < 768;

    const initFit = computeBoardFitMetrics(width, height, propsRef.current.cameraPreset);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2("#e49d6b", 0.0036);

    const camera = new THREE.PerspectiveCamera(initFit.fov, aspect, 0.4, 260);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 1.75));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    // IMPORTANT: Three.js r186 uses PCFShadowMap (avoid deprecated PCFSoftShadowMap warning!)
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    container.appendChild(renderer.domElement);

    // Warm Moroccan Golden-Sunset PMREM Environment Map
    const envRT = createMoroccanSunsetEnvMap(renderer);
    scene.environment = envRT.texture;

    // Golden-Hour Lighting Rig
    const hemiLight = new THREE.HemisphereLight("#ffe4b8", "#1d5d73", 0.92);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight("#fff0cf", 2.15);
    sunLight.position.set(19, 24, -15);
    sunLight.castShadow = true;
    const shadowRes = isMobile ? 1024 : 2048;
    sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 75;
    const sc = 17.5;
    sunLight.shadow.camera.left = -sc;
    sunLight.shadow.camera.right = sc;
    sunLight.shadow.camera.top = sc;
    sunLight.shadow.camera.bottom = -sc;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);

    // Subtle cool Atlantic azure rim fill so shaded facets stay rich & luminous
    const rimLight = new THREE.DirectionalLight("#7dd3fc", 0.62);
    rimLight.position.set(-16, 12, 18);
    scene.add(rimLight);

    // 1. GLSL Moroccan Golden-Sunset Sky Dome
    const skyGeo = new THREE.SphereGeometry(115, 32, 20);
    const skyMat = createQafilaSkyMaterial();
    worldBucket.geometries.add(skyGeo);
    worldBucket.materials.add(skyMat);
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

    // 2. Custom GLSL Animated Turquoise Atlantic/Mediterranean Ocean
    const procWaterNorm = createProceduralWaterNormalTexture();
    worldBucket.textures.add(procWaterNorm);
    const oceanGeo = new THREE.PlaneGeometry(140, 140, 64, 64);
    const oceanMat = createQafilaOceanMaterial(procWaterNorm);
    worldBucket.geometries.add(oceanGeo);
    worldBucket.materials.add(oceanMat);

    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.rotation.x = -Math.PI / 2;
    oceanMesh.position.y = -0.34;
    oceanMesh.receiveShadow = true;
    scene.add(oceanMesh);

    // Async upgrade water normal map with real `/textures/shooter/waternormals.jpg` if available
    const texLoader = new THREE.TextureLoader();
    let disposed = false;
    texLoader.load(
      "/textures/shooter/waternormals.jpg",
      (loadedTex) => {
        if (disposed) {
          loadedTex.dispose();
          return;
        }
        loadedTex.wrapS = THREE.RepeatWrapping;
        loadedTex.wrapT = THREE.RepeatWrapping;
        worldBucket.textures.add(loadedTex);
        oceanMat.uniforms.uWaterNormals.value = loadedTex;
      },
      undefined,
      () => {
        // Keep crisp procedural water normal map silently
      }
    );

    // Dynamic layers
    const piecesGroup = new THREE.Group();
    const beaconsGroup = new THREE.Group();
    scene.add(piecesGroup, beaconsGroup);

    const bandit = buildDesertBandit(worldBucket);
    scene.add(bandit.group);

    const diceRig = createQafilaDiceRig(worldBucket);
    scene.add(diceRig.group);

    // Initial archipelago + FX system
    const initialAssets = getSynchronouslyCachedAssets();
    const initialData = propsRef.current.publicData;
    const initialArchBucket = createDisposableBucket();
    const initialArch = buildHexArchipelago(
      initialData.hexes,
      initialData.vertices,
      initialData.ports,
      initialAssets,
      initialArchBucket
    );
    scene.add(initialArch.group);

    const fxSystem = createQafilaFxSystem(worldBucket);
    scene.add(fxSystem.group);

    const initDist = initFit.dist;
    const initPhi = initFit.phi;
    const initTargetZ = initFit.targetZ;

    const buildings = new Map<number, BuildingEntry>();
    const roads = new Map<number, RoadEntry>();

    const banditPos = new THREE.Vector3(0, 0.62, 0);
    const banditTarget = new THREE.Vector3(0, 0.62, 0);
    const startBanditHex = initialData.hexes[initialData.banditHexId];
    if (startBanditHex) {
      banditPos.set(startBanditHex.x, 0.62, startBanditHex.z);
      banditTarget.copy(banditPos);
      bandit.group.position.copy(banditPos);
    }

    const ctrl = {
      scene,
      camera,
      renderer,
      worldBucket,
      archipelagoBucket: initialArchBucket as DisposableBucket | null,
      archipelago: initialArch as HexArchipelagoHandle | null,
      boardFingerprint: getBoardFingerprint(initialData),
      piecesGroup,
      beaconsGroup,
      beaconsBucket: null as DisposableBucket | null,
      beacons: [] as BeaconVisual[],
      hitMeshes: [] as THREE.Mesh[],
      buildings,
      roads,
      bandit,
      banditPos,
      banditTarget,
      banditInitialized: Boolean(startBanditHex),
      diceRig,
      fxSystem,
      assets: initialAssets,
      lastDiceEventSeq: initialData.lastEvent?.seq ?? -1,
      lastSetupHarvestSeq: initialData.lastEvent?.seq ?? -1,
      hoveredHitMesh: null as THREE.Mesh | null,
      maxDist: initFit.maxDist,
      camState: {
        theta: 0.08,
        phi: initPhi,
        dist: initDist,
        targetX: 0,
        targetZ: initTargetZ,
        goalTheta: 0.08,
        goalPhi: initPhi,
        goalDist: initDist,
        goalTargetX: 0,
        goalTargetZ: initTargetZ,
        presetTween: {
          active: false,
          elapsed: 0,
          duration: 0.45,
          fromTheta: 0.08,
          fromPhi: initPhi,
          fromDist: initDist,
          fromTargetX: 0,
          fromTargetZ: initTargetZ,
          toTheta: 0.08,
          toPhi: initPhi,
          toDist: initDist,
        },
      },
      rebuildArchipelagoIfNeeded(data: QafilaPublicViewData) {
        const fp = getBoardFingerprint(data);
        if (fp === ctrl.boardFingerprint && ctrl.archipelago) return;

        if (ctrl.archipelago) {
          scene.remove(ctrl.archipelago.group);
          disposeObjectTree(ctrl.archipelago.group, ctrl.archipelagoBucket ?? undefined);
        }
        ctrl.archipelagoBucket?.disposeAll();

        const nextBucket = createDisposableBucket();
        const nextArch = buildHexArchipelago(
          data.hexes,
          data.vertices,
          data.ports,
          ctrl.assets,
          nextBucket
        );
        scene.add(nextArch.group);
        ctrl.archipelago = nextArch;
        ctrl.archipelagoBucket = nextBucket;
        ctrl.boardFingerprint = fp;
      },
      syncDynamicPieces(data: QafilaPublicViewData, animateNew: boolean) {
        // 1. Sync buildings on all 54 vertices
        const activeVertexIds = new Set<number>();
        for (const v of data.vertices) {
          if (!v.building) continue;
          activeVertexIds.add(v.id);
          const owner = data.players[v.building.ownerId];
          const colorHex = owner?.colorHex ?? "#f59e0b";
          const desiredKey = `${v.building.ownerId}:${v.building.kind}`;
          const existing = ctrl.buildings.get(v.id);

          if (!existing || existing.key !== desiredKey) {
            if (existing) {
              ctrl.piecesGroup.remove(existing.group);
              disposeObjectTree(existing.group);
            }
            const piece =
              v.building.kind === "KASBAH"
                ? buildPlayerKasbahMesh(colorHex, ctrl.assets)
                : buildPlayerVillageMesh(colorHex, ctrl.assets);
            piece.position.set(v.x, 0.54, v.z);
            if (animateNew) {
              piece.scale.setScalar(0.01);
              ctrl.fxSystem.spawnTapRipple(v.x, v.z, colorHex);
            }
            ctrl.piecesGroup.add(piece);
            ctrl.buildings.set(v.id, {
              key: desiredKey,
              group: piece,
              popAge: animateNew ? 0 : 1,
              popDuration: v.building.kind === "KASBAH" ? 0.62 : 0.5,
            });
          }
        }
        for (const [vid, entry] of Array.from(ctrl.buildings.entries())) {
          if (!activeVertexIds.has(vid)) {
            ctrl.piecesGroup.remove(entry.group);
            disposeObjectTree(entry.group);
            ctrl.buildings.delete(vid);
          }
        }

        // 2. Sync caravan roads on all 72 edges
        const activeEdgeIds = new Set<number>();
        for (const e of data.edges) {
          if (!e.ownerId) continue;
          activeEdgeIds.add(e.id);
          const owner = data.players[e.ownerId];
          const colorHex = owner?.colorHex ?? "#f59e0b";
          const existing = ctrl.roads.get(e.id);

          if (!existing || existing.ownerId !== e.ownerId) {
            if (existing) {
              ctrl.piecesGroup.remove(existing.group);
              disposeObjectTree(existing.group);
            }
            const road = buildCaravanRoadMesh(e, colorHex);
            if (animateNew) {
              road.scale.set(0.1, 0.1, 0.1);
              ctrl.fxSystem.spawnTapRipple(e.x, e.z, colorHex);
            }
            ctrl.piecesGroup.add(road);
            ctrl.roads.set(e.id, {
              ownerId: e.ownerId,
              group: road,
              popAge: animateNew ? 0 : 1,
              popDuration: 0.4,
            });
          }
        }
        for (const [eid, entry] of Array.from(ctrl.roads.entries())) {
          if (!activeEdgeIds.has(eid)) {
            ctrl.piecesGroup.remove(entry.group);
            disposeObjectTree(entry.group);
            ctrl.roads.delete(eid);
          }
        }

        // 3. Sync Desert Bandit target hex
        const bHex = data.hexes[data.banditHexId];
        if (bHex) {
          // Offset slightly so if bandit sits on a numbered hex, the number medallion remains legible!
          const offX = bHex.numberToken !== null ? 0.74 : 0;
          const offZ = bHex.numberToken !== null ? -0.68 : 0;
          ctrl.banditTarget.set(bHex.x + offX, 0.62, bHex.z + offZ);
          if (!ctrl.banditInitialized) {
            ctrl.banditPos.copy(ctrl.banditTarget);
            ctrl.bandit.group.position.copy(ctrl.banditPos);
            ctrl.banditInitialized = true;
          }
        }
      },
      rebuildBeacons() {
        // Clear old beacons & dispose cleanly
        while (ctrl.beaconsGroup.children.length > 0) {
          ctrl.beaconsGroup.remove(ctrl.beaconsGroup.children[0]);
        }
        ctrl.beaconsBucket?.disposeAll();
        ctrl.beaconsBucket = createDisposableBucket();
        ctrl.beacons = [];
        ctrl.hitMeshes = [];
        ctrl.hoveredHitMesh = null;

        const {
          publicData: data,
          interactMode: mode,
          legalVertexIds: vIds,
          legalEdgeIds: eIds,
          legalHexIds: hIds,
        } = propsRef.current;

        if (mode === "NONE") return;
        const bBucket = ctrl.beaconsBucket;

        // Invisible shared hit material
        const hitMat = new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        bBucket.materials.add(hitMat);

        if (
          mode === "SETUP_VILLAGE" ||
          mode === "BUILD_VILLAGE" ||
          mode === "BUILD_KASBAH"
        ) {
          const isUpgrade = mode === "BUILD_KASBAH";
          const mainColor = isUpgrade ? "#fbbf24" : "#facc15";
          const pillarColor = isUpgrade ? "#f59e0b" : "#fde047";

          const ringGeo = new THREE.TorusGeometry(isUpgrade ? 0.66 : 0.48, 0.085, 10, 24);
          ringGeo.rotateX(Math.PI / 2);
          const pillarGeo = new THREE.CylinderGeometry(0.16, 0.34, isUpgrade ? 2.25 : 1.75, 12, 1, true);
          const gemGeo = new THREE.OctahedronGeometry(0.24, 0);
          // Generous radius=0.85 invisible raycast sphere for effortless mobile thumb tapping!
          const hitGeo = new THREE.SphereGeometry(0.85, 10, 8);
          bBucket.geometries.add(ringGeo);
          bBucket.geometries.add(pillarGeo);
          bBucket.geometries.add(gemGeo);
          bBucket.geometries.add(hitGeo);

          const ringMat = new THREE.MeshStandardMaterial({
            color: mainColor,
            emissive: mainColor,
            emissiveIntensity: 1.25,
            roughness: 0.2,
          });
          const pillarMat = new THREE.MeshBasicMaterial({
            color: pillarColor,
            transparent: true,
            opacity: 0.34,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          const gemMat = new THREE.MeshStandardMaterial({
            color: "#fffbeb",
            emissive: mainColor,
            emissiveIntensity: 1.4,
            roughness: 0.15,
            metalness: 0.4,
          });
          bBucket.materials.add(ringMat);
          bBucket.materials.add(pillarMat);
          bBucket.materials.add(gemMat);

          for (const vid of vIds) {
            const v = data.vertices[vid];
            if (!v) continue;

            const vis = new THREE.Group();
            const baseY = 0.68;
            vis.position.set(v.x, baseY, v.z);

            const ring = new THREE.Mesh(ringGeo, ringMat);
            const pillar = new THREE.Mesh(pillarGeo, pillarMat);
            pillar.position.y = isUpgrade ? 1.12 : 0.88;
            const gem = new THREE.Mesh(gemGeo, gemMat);
            gem.position.y = isUpgrade ? 2.25 : 1.55;
            vis.add(ring, pillar, gem);
            ctrl.beaconsGroup.add(vis);

            const hit = new THREE.Mesh(hitGeo, hitMat);
            hit.position.set(v.x, 0.78, v.z);
            hit.userData = { hitKind: "vertex", id: vid, x: v.x, z: v.z };
            ctrl.beaconsGroup.add(hit);

            ctrl.hitMeshes.push(hit);
            ctrl.beacons.push({ kind: "vertex", id: vid, visualGroup: vis, hitMesh: hit, baseY, x: v.x, z: v.z });
          }
        } else if (mode === "SETUP_ROAD" || mode === "BUILD_ROAD") {
          const ghostGeo = new THREE.BoxGeometry(1.56, 0.18, 0.38);
          const glowBarGeo = new THREE.BoxGeometry(1.42, 0.34, 0.22);
          // Generous 1.7 × 0.85 × 0.85 hit box for effortless mobile thumb tapping!
          const hitGeo = new THREE.BoxGeometry(1.7, 0.85, 0.85);
          bBucket.geometries.add(ghostGeo);
          bBucket.geometries.add(glowBarGeo);
          bBucket.geometries.add(hitGeo);

          const ghostMat = new THREE.MeshStandardMaterial({
            color: "#fbbf24",
            emissive: "#f59e0b",
            emissiveIntensity: 1.15,
            roughness: 0.25,
            transparent: true,
            opacity: 0.86,
          });
          const glowBarMat = new THREE.MeshBasicMaterial({
            color: "#fef08a",
            transparent: true,
            opacity: 0.36,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          bBucket.materials.add(ghostMat);
          bBucket.materials.add(glowBarMat);

          for (const eid of eIds) {
            const e = data.edges[eid];
            if (!e) continue;

            const vis = new THREE.Group();
            const baseY = 0.68;
            vis.position.set(e.x, baseY, e.z);
            vis.rotation.y = -e.angle;

            const ghost = new THREE.Mesh(ghostGeo, ghostMat);
            const glow = new THREE.Mesh(glowBarGeo, glowBarMat);
            glow.position.y = 0.16;
            vis.add(ghost, glow);
            ctrl.beaconsGroup.add(vis);

            const hit = new THREE.Mesh(hitGeo, hitMat);
            hit.position.set(e.x, 0.62, e.z);
            hit.rotation.y = -e.angle;
            hit.userData = { hitKind: "edge", id: eid, x: e.x, z: e.z };
            ctrl.beaconsGroup.add(hit);

            ctrl.hitMeshes.push(hit);
            ctrl.beacons.push({ kind: "edge", id: eid, visualGroup: vis, hitMesh: hit, baseY, x: e.x, z: e.z });
          }
        } else if (mode === "MOVE_BANDIT") {
          const outerRingGeo = new THREE.TorusGeometry(1.65, 0.11, 10, 6);
          outerRingGeo.rotateX(Math.PI / 2);
          outerRingGeo.rotateY(Math.PI / 6);
          const innerRingGeo = new THREE.RingGeometry(0.95, 1.32, 24);
          innerRingGeo.rotateX(-Math.PI / 2);
          const hitGeo = new THREE.CylinderGeometry(2.42, 2.42, 0.6, 6);
          hitGeo.rotateY(Math.PI / 6);
          bBucket.geometries.add(outerRingGeo);
          bBucket.geometries.add(innerRingGeo);
          bBucket.geometries.add(hitGeo);

          const outerMat = new THREE.MeshStandardMaterial({
            color: "#f43f5e",
            emissive: "#e11d48",
            emissiveIntensity: 1.2,
            roughness: 0.25,
          });
          const innerMat = new THREE.MeshBasicMaterial({
            color: "#fbbf24",
            transparent: true,
            opacity: 0.35,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          bBucket.materials.add(outerMat);
          bBucket.materials.add(innerMat);

          for (const hid of hIds) {
            if (hid === data.banditHexId) continue;
            const h = data.hexes[hid];
            if (!h) continue;

            const vis = new THREE.Group();
            const baseY = 0.74;
            vis.position.set(h.x, baseY, h.z);

            const outer = new THREE.Mesh(outerRingGeo, outerMat);
            const inner = new THREE.Mesh(innerRingGeo, innerMat);
            inner.position.y = 0.04;
            vis.add(outer, inner);
            ctrl.beaconsGroup.add(vis);

            const hit = new THREE.Mesh(hitGeo, hitMat);
            hit.position.set(h.x, 0.56, h.z);
            hit.userData = { hitKind: "hex", id: hid, x: h.x, z: h.z };
            ctrl.beaconsGroup.add(hit);

            ctrl.hitMeshes.push(hit);
            ctrl.beacons.push({ kind: "hex", id: hid, visualGroup: vis, hitMesh: hit, baseY, x: h.x, z: h.z });
          }
        }
      },
      applyCameraPreset(
        preset: QafilaCameraPreset,
        immediate = false,
        resetTheta = false
      ) {
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        const fit = computeBoardFitMetrics(w, h, preset);

        camera.fov = fit.fov;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        ctrl.maxDist = fit.maxDist;

        const targetTheta = resetTheta
          ? preset === "top"
            ? 0
            : 0.08
          : preset === "top"
          ? 0
          : ctrl.camState.theta;

        if (immediate) {
          ctrl.camState.theta = targetTheta;
          ctrl.camState.goalTheta = targetTheta;
          ctrl.camState.phi = fit.phi;
          ctrl.camState.goalPhi = fit.phi;
          ctrl.camState.dist = fit.dist;
          ctrl.camState.goalDist = fit.dist;
          ctrl.camState.targetX = 0;
          ctrl.camState.goalTargetX = 0;
          ctrl.camState.targetZ = fit.targetZ;
          ctrl.camState.goalTargetZ = fit.targetZ;
          ctrl.camState.presetTween.active = false;
        } else {
          ctrl.camState.presetTween = {
            active: true,
            elapsed: 0,
            duration: 0.48,
            fromTheta: ctrl.camState.theta,
            fromPhi: ctrl.camState.phi,
            fromDist: ctrl.camState.dist,
            fromTargetX: ctrl.camState.targetX,
            fromTargetZ: ctrl.camState.targetZ,
            toTheta: targetTheta,
            toPhi: fit.phi,
            toDist: fit.dist,
          };
          ctrl.camState.goalTheta = targetTheta;
          ctrl.camState.goalPhi = fit.phi;
          ctrl.camState.goalDist = fit.dist;
          ctrl.camState.goalTargetX = 0;
          ctrl.camState.goalTargetZ = fit.targetZ;
        }
      },
      stepZoom(factor: number) {
        ctrl.camState.presetTween.active = false;
        ctrl.camState.goalDist = THREE.MathUtils.clamp(
          ctrl.camState.goalDist * factor,
          14,
          ctrl.maxDist
        );
      },
    };

    engineRef.current = ctrl;

    // Initial sync of pieces & beacons
    ctrl.syncDynamicPieces(initialData, false);
    ctrl.rebuildBeacons();

    // Preload GLB assets asynchronously and hot-swap props/buildings/ships cleanly
    preloadQafilaAssets().then((loaded) => {
      if (disposed) return;
      ctrl.assets = loaded;
      ctrl.archipelago?.upgradeWithAssets(loaded);
      // Upgrade any already-built villages/kasbahs with crisp GLB meshes seamlessly
      for (const [vid, entry] of Array.from(ctrl.buildings.entries())) {
        const v = propsRef.current.publicData.vertices[vid];
        if (!v?.building) continue;
        const owner = propsRef.current.publicData.players[v.building.ownerId];
        const colorHex = owner?.colorHex ?? "#f59e0b";
        const upgraded =
          v.building.kind === "KASBAH"
            ? buildPlayerKasbahMesh(colorHex, loaded)
            : buildPlayerVillageMesh(colorHex, loaded);
        upgraded.position.copy(entry.group.position);
        upgraded.scale.copy(entry.group.scale);
        ctrl.piecesGroup.remove(entry.group);
        disposeObjectTree(entry.group);
        ctrl.piecesGroup.add(upgraded);
        entry.group = upgraded;
      }
    });

    /* ---------------------------------------------------------------------- */
    /*     MOBILE-FIRST TOUCH ORBIT + PINCH-ZOOM + PAN + TAP-VS-DRAG GUARD    */
    /* ---------------------------------------------------------------------- */
    const dom = renderer.domElement;
    const activePointers = new Map<number, { x: number; y: number }>();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    let gestureStartX = 0;
    let gestureStartY = 0;
    let gestureTravel = 0;
    let gestureMaxPointers = 0;
    let lastPinchDist = 0;
    let lastPinchMidX = 0;
    let lastPinchMidY = 0;
    let isRightDragging = false;

    const getPinchMetrics = () => {
      const pts = Array.from(activePointers.values());
      if (pts.length < 2) return null;
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      return {
        dist: Math.hypot(dx, dy),
        midX: (pts[0].x + pts[1].x) * 0.5,
        midY: (pts[0].y + pts[1].y) * 0.5,
      };
    };

    const raycastBeacons = (clientX: number, clientY: number): THREE.Mesh | null => {
      if (ctrl.hitMeshes.length === 0) return null;
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(ctrl.hitMeshes, false);
      if (hits.length === 0) return null;
      return hits[0].object as THREE.Mesh;
    };

    const handlePointerDown = (ev: PointerEvent) => {
      qafilaSound.unlock();
      if (ev.button === 2) {
        isRightDragging = true;
      }
      dom.setPointerCapture(ev.pointerId);
      activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

      if (activePointers.size === 1) {
        gestureStartX = ev.clientX;
        gestureStartY = ev.clientY;
        gestureTravel = 0;
        gestureMaxPointers = 1;
      } else {
        gestureMaxPointers = Math.max(gestureMaxPointers, activePointers.size);
        const pm = getPinchMetrics();
        if (pm) {
          lastPinchDist = pm.dist;
          lastPinchMidX = pm.midX;
          lastPinchMidY = pm.midY;
        }
      }
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const prev = activePointers.get(ev.pointerId);
      if (!prev) {
        // Desktop hover preview on beacons
        if (ev.pointerType === "mouse" && ctrl.hitMeshes.length > 0) {
          const hit = raycastBeacons(ev.clientX, ev.clientY);
          ctrl.hoveredHitMesh = hit;
          dom.style.cursor = hit ? "pointer" : "grab";
        }
        return;
      }

      const dx = ev.clientX - prev.x;
      const dy = ev.clientY - prev.y;
      activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

      if (activePointers.size === 1) {
        gestureTravel += Math.hypot(dx, dy);
        if (gestureTravel >= 4) {
          ctrl.camState.presetTween.active = false;
        }

        if (isRightDragging || ev.shiftKey) {
          // Pan along camera's horizontal basis
          const panSpeed = ctrl.camState.goalDist * 0.0014;
          const sinT = Math.sin(ctrl.camState.theta);
          const cosT = Math.cos(ctrl.camState.theta);
          ctrl.camState.goalTargetX = THREE.MathUtils.clamp(
            ctrl.camState.goalTargetX - (dx * cosT + dy * sinT) * panSpeed,
            -5.5,
            5.5
          );
          ctrl.camState.goalTargetZ = THREE.MathUtils.clamp(
            ctrl.camState.goalTargetZ - (-dx * sinT + dy * cosT) * panSpeed,
            -5.5,
            5.5
          );
        } else {
          // 1-finger smooth orbit
          ctrl.camState.goalTheta -= dx * 0.0068;
          ctrl.camState.goalPhi = THREE.MathUtils.clamp(
            ctrl.camState.goalPhi - dy * 0.0058,
            0.12,
            1.15
          );
        }
      } else if (activePointers.size >= 2) {
        ctrl.camState.presetTween.active = false;
        const pm = getPinchMetrics();
        if (pm && lastPinchDist > 4) {
          // 2-finger pinch zoom
          const scale = lastPinchDist / Math.max(10, pm.dist);
          ctrl.camState.goalDist = THREE.MathUtils.clamp(
            ctrl.camState.goalDist * scale,
            14,
            ctrl.maxDist
          );

          // Gentle 2-finger pan
          const mdx = pm.midX - lastPinchMidX;
          const mdy = pm.midY - lastPinchMidY;
          const panSpeed = ctrl.camState.goalDist * 0.0012;
          const sinT = Math.sin(ctrl.camState.theta);
          const cosT = Math.cos(ctrl.camState.theta);
          ctrl.camState.goalTargetX = THREE.MathUtils.clamp(
            ctrl.camState.goalTargetX - (mdx * cosT + mdy * sinT) * panSpeed,
            -5.5,
            5.5
          );
          ctrl.camState.goalTargetZ = THREE.MathUtils.clamp(
            ctrl.camState.goalTargetZ - (-mdx * sinT + mdy * cosT) * panSpeed,
            -5.5,
            5.5
          );

          lastPinchDist = pm.dist;
          lastPinchMidX = pm.midX;
          lastPinchMidY = pm.midY;
        }
      }
    };

    const handlePointerUpOrCancel = (ev: PointerEvent) => {
      const wasTracked = activePointers.has(ev.pointerId);
      activePointers.delete(ev.pointerId);
      if (ev.button === 2) isRightDragging = false;
      try {
        if (dom.hasPointerCapture(ev.pointerId)) {
          dom.releasePointerCapture(ev.pointerId);
        }
      } catch {
        // Ignore already-released capture
      }

      if (activePointers.size === 1) {
        // Re-anchor remaining finger so releasing a pinch doesn't jump
        const remaining = Array.from(activePointers.values())[0];
        lastPinchDist = 0;
        gestureStartX = remaining.x;
        gestureStartY = remaining.y;
      }

      // Tap vs Drag Guard: ONLY select if single-pointer tap with travel < 12px!
      const totalDisplacement = Math.hypot(
        ev.clientX - gestureStartX,
        ev.clientY - gestureStartY
      );
      if (
        wasTracked &&
        ev.type === "pointerup" &&
        activePointers.size === 0 &&
        gestureMaxPointers === 1 &&
        gestureTravel < 12 &&
        totalDisplacement < 12 &&
        propsRef.current.interactMode !== "NONE"
      ) {
        const hit = raycastBeacons(ev.clientX, ev.clientY);
        if (hit && hit.userData) {
          const { hitKind, id, x, z } = hit.userData as {
            hitKind: "vertex" | "edge" | "hex";
            id: number;
            x: number;
            z: number;
          };
          qafilaSound.playTileTap();
          ctrl.fxSystem.spawnTapRipple(
            x,
            z,
            hitKind === "hex" ? "#f43f5e" : "#fbbf24"
          );
          if (hitKind === "vertex") propsRef.current.onSelectVertex(id);
          else if (hitKind === "edge") propsRef.current.onSelectEdge(id);
          else if (hitKind === "hex") propsRef.current.onSelectHex(id);
        }
      }
    };

    const handleWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      ctrl.camState.presetTween.active = false;
      ctrl.camState.goalDist = THREE.MathUtils.clamp(
        ctrl.camState.goalDist + ev.deltaY * 0.022,
        14,
        ctrl.maxDist
      );
    };

    const handleContextMenu = (ev: MouseEvent) => ev.preventDefault();

    dom.addEventListener("pointerdown", handlePointerDown);
    dom.addEventListener("pointermove", handlePointerMove);
    dom.addEventListener("pointerup", handlePointerUpOrCancel);
    dom.addEventListener("pointercancel", handlePointerUpOrCancel);
    dom.addEventListener("wheel", handleWheel, { passive: false });
    dom.addEventListener("contextmenu", handleContextMenu);

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
    };
    dom.addEventListener("webglcontextlost", handleContextLost);

    /* ---------------------------------------------------------------------- */
    /*         RESPONSIVE RESIZE (ResizeObserver + visualViewport)            */
    /* ---------------------------------------------------------------------- */
    let lastAspectBucket = aspect < 0.88 ? "portrait" : "landscape";
    const updateSize = () => {
      if (disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const nextAspect = w / h;
      const fit = computeBoardFitMetrics(w, h, propsRef.current.cameraPreset);
      camera.fov = fit.fov;
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      ctrl.maxDist = fit.maxDist;

      const nextBucket = nextAspect < 0.88 ? "portrait" : "landscape";
      if (nextBucket !== lastAspectBucket) {
        lastAspectBucket = nextBucket;
        ctrl.applyCameraPreset(propsRef.current.cameraPreset, false, false);
      } else {
        ctrl.camState.goalDist = THREE.MathUtils.clamp(ctrl.camState.goalDist, 14, fit.maxDist);
      }

      const mobileNow = Math.min(w, h) < 768;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobileNow ? 1.5 : 1.75));
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);
    window.addEventListener("orientationchange", updateSize);
    window.visualViewport?.addEventListener("resize", updateSize);

    /* ---------------------------------------------------------------------- */
    /*                   LOCKED 60 FPS ANIMATION LOOP                         */
    /* ---------------------------------------------------------------------- */
    let rafId = 0;
    let lastTime = performance.now();
    let elapsedTotal = 0;

    const tick = (now: number) => {
      if (disposed) return;
      if (document.hidden) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsedTotal += dt;

      // 1. Shaders
      skyMat.uniforms.uTime.value = elapsedTotal;
      oceanMat.uniforms.uTime.value = elapsedTotal;

      // 2. Living diorama motion (windmills, ships, flags, medallion pulse)
      const arch = ctrl.archipelago;
      if (arch) {
        for (const rotor of arch.rotatingWindmills) {
          rotor.rotation.z -= dt * 1.15;
        }
        for (const ship of arch.bobbingShips) {
          ship.obj.position.y =
            ship.baseY + Math.sin(elapsedTotal * 1.85 + ship.phase) * 0.085;
          ship.obj.rotation.z =
            Math.sin(elapsedTotal * 1.45 + ship.phase) * 0.055;
          ship.obj.rotation.x =
            Math.cos(elapsedTotal * 1.15 + ship.phase) * 0.035;
        }
        for (const fl of arch.wavingFlags) {
          fl.obj.rotation.y =
            fl.baseRotY + Math.sin(elapsedTotal * 4.4 + fl.phase) * 0.24;
        }
        for (const sh of arch.grazingSheep) {
          sh.obj.position.y =
            sh.baseY + Math.max(0, Math.sin(elapsedTotal * 2.2 + sh.phase)) * 0.055;
        }
        for (const cl of arch.driftingClouds) {
          cl.angle += dt * cl.speed;
          cl.obj.position.set(
            Math.cos(cl.angle) * cl.radius,
            cl.baseY + Math.sin(elapsedTotal * 0.55 + cl.phase) * 0.35,
            Math.sin(cl.angle) * cl.radius
          );
          cl.obj.rotation.y = -cl.angle;
        }
        for (const bd of arch.circlingBirds) {
          bd.angle += dt * bd.speed;
          bd.obj.position.set(
            Math.cos(bd.angle) * bd.radius,
            bd.baseY + Math.sin(elapsedTotal * 1.1 + bd.phase) * 0.35,
            Math.sin(bd.angle) * bd.radius
          );
          bd.obj.rotation.y = -bd.angle;
          const flap = Math.sin(elapsedTotal * 6.8 + bd.phase) * 0.45;
          bd.leftWing.rotation.z = flap;
          bd.rightWing.rotation.z = -flap;
        }

        // Highlighted number medallions + whole-hex golden/crimson glow rings on matching roll
        arch.medallions.forEach((med) => {
          if (med.highlightTimer > 0) {
            med.highlightTimer = Math.max(0, med.highlightTimer - dt);
            const p = med.highlightTimer / Math.max(0.01, med.highlightDuration);
            const bounce = Math.abs(Math.sin(p * Math.PI * 4.0)) * 0.48 * p;
            med.group.position.y = med.baseY + bounce;
            const sc = 1 + Math.sin(p * Math.PI) * 0.28;
            med.group.scale.setScalar(sc);
            med.ringMat.emissiveIntensity = 0.45 + p * 2.1;

            // Whole-hex glowing border ring so players instantly spot producing / blocked tiles
            med.hexGlowMesh.visible = true;
            med.hexGlowMat.color.set(med.isBlockedHighlight ? "#ef4444" : "#fde047");
            med.hexGlowMat.opacity = Math.min(0.95, p * 1.15) * (0.65 + 0.35 * Math.sin(elapsedTotal * 12));
            med.hexGlowMesh.scale.setScalar(1 + Math.sin(elapsedTotal * 8) * 0.025);
          } else {
            med.group.position.y = med.baseY;
            med.group.scale.setScalar(1);
            med.hexGlowMesh.visible = false;
            med.hexGlowMat.opacity = 0;
            const isHot =
              propsRef.current.publicData.hexes[med.hexId]?.numberToken === 6 ||
              propsRef.current.publicData.hexes[med.hexId]?.numberToken === 8;
            med.ringMat.emissiveIntensity = isHot ? 0.42 : 0.14;
          }
        });
      }

      // 3. Building & Road spring pop-in animations
      ctrl.buildings.forEach((entry) => {
        if (entry.popAge < entry.popDuration) {
          entry.popAge = Math.min(entry.popDuration, entry.popAge + dt);
          const s = easeOutBackOvershoot(entry.popAge / entry.popDuration);
          entry.group.scale.setScalar(Math.max(0.01, s));
        } else {
          entry.group.scale.setScalar(1);
        }
      });

      ctrl.roads.forEach((entry) => {
        if (entry.popAge < entry.popDuration) {
          entry.popAge = Math.min(entry.popDuration, entry.popAge + dt);
          const s = easeOutBackOvershoot(entry.popAge / entry.popDuration);
          entry.group.scale.set(
            Math.max(0.05, s),
            Math.max(0.05, s),
            Math.max(0.05, s)
          );
        } else {
          entry.group.scale.set(1, 1, 1);
        }
      });

      // 4. Desert Bandit smooth glide + pulsing crimson danger halo
      const banditDist = ctrl.banditPos.distanceTo(ctrl.banditTarget);
      if (banditDist > 0.01) {
        const alpha = 1 - Math.exp(-dt * 6.5);
        ctrl.banditPos.lerp(ctrl.banditTarget, alpha);
        const hop = Math.min(1.4, banditDist * 0.25);
        ctrl.bandit.group.position.set(
          ctrl.banditPos.x,
          ctrl.banditPos.y + hop,
          ctrl.banditPos.z
        );
      } else {
        ctrl.bandit.group.position.copy(ctrl.banditTarget);
      }
      ctrl.bandit.body.position.y = Math.sin(elapsedTotal * 2.8) * 0.08 + 0.08;
      ctrl.bandit.body.rotation.y = Math.sin(elapsedTotal * 1.1) * 0.22;
      const dangerPulse = 1 + Math.sin(elapsedTotal * 4.2) * 0.12;
      ctrl.bandit.dangerRing.scale.setScalar(dangerPulse);
      ctrl.bandit.ringMat.emissiveIntensity =
        0.9 + Math.sin(elapsedTotal * 4.2) * 0.45;

      // 5. Pulsing Placement Beacons
      for (let i = 0; i < ctrl.beacons.length; i++) {
        const b = ctrl.beacons[i];
        const hovered = ctrl.hoveredHitMesh === b.hitMesh;
        const pulse = 1 + Math.sin(elapsedTotal * 4.6 + i * 0.45) * 0.11;
        const boost = hovered ? 1.24 : 1.0;
        b.visualGroup.scale.setScalar(pulse * boost);
        if (b.kind === "vertex") {
          b.visualGroup.position.y =
            b.baseY + Math.sin(elapsedTotal * 3.8 + i * 0.5) * 0.06;
          b.visualGroup.rotation.y += dt * 1.4;
        } else if (b.kind === "hex") {
          b.visualGroup.rotation.y += dt * 0.55;
        }
      }

      // 6. Dice Rig & Harvest Orbs / Ripples FX
      ctrl.diceRig.update(dt);
      ctrl.fxSystem.update(dt);

      // 7. Smooth damped Camera Orbit & Preset Easing
      const cs = ctrl.camState;
      if (cs.presetTween.active) {
        cs.presetTween.elapsed += dt;
        const t = Math.min(1, cs.presetTween.elapsed / cs.presetTween.duration);
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        cs.theta = THREE.MathUtils.lerp(cs.presetTween.fromTheta, cs.presetTween.toTheta, ease);
        cs.phi = THREE.MathUtils.lerp(cs.presetTween.fromPhi, cs.presetTween.toPhi, ease);
        cs.dist = THREE.MathUtils.lerp(cs.presetTween.fromDist, cs.presetTween.toDist, ease);
        cs.targetX = THREE.MathUtils.lerp(cs.presetTween.fromTargetX, cs.goalTargetX, ease);
        cs.targetZ = THREE.MathUtils.lerp(cs.presetTween.fromTargetZ, cs.goalTargetZ, ease);
        cs.goalTheta = cs.theta;
        cs.goalPhi = cs.phi;
        cs.goalDist = cs.dist;
        if (t >= 1) {
          cs.presetTween.active = false;
        }
      } else {
        const damp = 1 - Math.exp(-dt * 11);
        cs.theta = THREE.MathUtils.lerp(cs.theta, cs.goalTheta, damp);
        cs.phi = THREE.MathUtils.lerp(cs.phi, cs.goalPhi, damp);
        cs.dist = THREE.MathUtils.lerp(cs.dist, cs.goalDist, damp);
        cs.targetX = THREE.MathUtils.lerp(cs.targetX, cs.goalTargetX, damp);
        cs.targetZ = THREE.MathUtils.lerp(cs.targetZ, cs.goalTargetZ, damp);
      }

      const sinPhi = Math.sin(cs.phi);
      const cosPhi = Math.cos(cs.phi);
      camera.position.set(
        cs.targetX + cs.dist * sinPhi * Math.sin(cs.theta),
        cs.dist * cosPhi,
        cs.targetZ + cs.dist * sinPhi * Math.cos(cs.theta)
      );
      camera.lookAt(cs.targetX, 0.35, cs.targetZ);

      renderer.render(scene, camera);
    };

    const handleVisibilityChange = () => {
      if (disposed) return;
      if (!document.hidden && rafId === 0) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);

      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("orientationchange", updateSize);
      window.visualViewport?.removeEventListener("resize", updateSize);
      resizeObserver.disconnect();

      dom.removeEventListener("pointerdown", handlePointerDown);
      dom.removeEventListener("pointermove", handlePointerMove);
      dom.removeEventListener("pointerup", handlePointerUpOrCancel);
      dom.removeEventListener("pointercancel", handlePointerUpOrCancel);
      dom.removeEventListener("wheel", handleWheel);
      dom.removeEventListener("contextmenu", handleContextMenu);
      dom.removeEventListener("webglcontextlost", handleContextLost);

      // Cleanly dispose all geometries, materials, textures, render targets, and renderer
      ctrl.buildings.forEach((e) => disposeObjectTree(e.group));
      ctrl.roads.forEach((e) => disposeObjectTree(e.group));
      if (ctrl.archipelago) {
        disposeObjectTree(ctrl.archipelago.group, ctrl.archipelagoBucket ?? undefined);
      }
      ctrl.archipelagoBucket?.disposeAll();
      ctrl.beaconsBucket?.disposeAll();
      worldBucket.disposeAll();
      envRT.dispose();
      renderer.dispose();

      if (dom.parentElement === container) {
        container.removeChild(dom);
      }
      engineRef.current = null;
    };
  }, []);

  /* ------------------------------------------------------------------------ */
  /*               SYNC PUBLIC GAME STATE, DICE & HARVEST FX                  */
  /* ------------------------------------------------------------------------ */
  useEffect(() => {
    const ctrl = engineRef.current;
    if (!ctrl) return;

    ctrl.rebuildArchipelagoIfNeeded(publicData);
    ctrl.syncDynamicPieces(publicData, true);

    // Detect fresh dice rolls via lastEvent.seq & kind
    const ev = publicData.lastEvent;
    const isRollEvent =
      ev &&
      (ev.kind === "ROLL_HARVEST" ||
        ev.kind === "ROLL_SEVEN_DISCARD" ||
        ev.kind === "ROLL_SEVEN_BANDIT");

    if (
      isRollEvent &&
      publicData.lastDice &&
      ev.seq !== ctrl.lastDiceEventSeq
    ) {
      ctrl.lastDiceEventSeq = ev.seq;
      const [d1, d2] = publicData.lastDice;
      const sum = d1 + d2;
      ctrl.diceRig.toss(d1, d2);

      // Highlight matching hexes & launch crisp Source -> Building harvest popups!
      if (sum !== 7 && ctrl.archipelago) {
        const harvestedHexIds = new Set<number>(
          publicData.lastHarvestEvents.map((h) => h.hexId)
        );
        for (const hex of publicData.hexes) {
          if (hex.numberToken !== sum || hex.terrain === "desert") continue;
          const med = ctrl.archipelago.medallions.get(hex.id);
          const isBlocked = hex.id === publicData.banditHexId;

          if (med) {
            med.highlightDuration = 2.8;
            med.highlightTimer = 2.8;
            med.isBlockedHighlight = isBlocked;
          }

          if (isBlocked) {
            ctrl.fxSystem.spawnTapRipple(hex.x, hex.z, "#ef4444");
            ctrl.fxSystem.spawnBlockedPopup(hex.x, hex.z);
          } else if (harvestedHexIds.has(hex.id)) {
            ctrl.fxSystem.spawnHarvestOrbs(hex.x, hex.z, hex.terrain, 5);
          }
        }

        // Launch arcing Source Hex -> Earning Building "+1 🌾" / "+2 🪵" player-colored popups!
        publicData.lastHarvestEvents.forEach((h, idx) => {
          const hex = publicData.hexes[h.hexId];
          if (!hex) return;
          const v = h.vertexId !== undefined ? publicData.vertices[h.vertexId] : undefined;
          const ownerColor = publicData.players[h.playerId]?.colorHex ?? "#fbbf24";
          const toX = v ? v.x : hex.x;
          const toZ = v ? v.z : hex.z;
          ctrl.fxSystem.spawnHarvestPopup(
            hex.x,
            hex.z,
            toX,
            toZ,
            h.resource,
            h.amount,
            ownerColor,
            0.35 + idx * 0.12
          );
        });
      } else if (sum === 7) {
        // Dramatic crimson ripple pulse on the Bandit when a 7 hits!
        const bHex = publicData.hexes[publicData.banditHexId];
        if (bHex) {
          ctrl.fxSystem.spawnTapRipple(bHex.x, bHex.z, "#ef4444");
        }
      }
    }

    // Also show crisp Source -> Building popups when 2nd setup village grants starting resources!
    if (
      ev &&
      ev.kind === "SETUP_VILLAGE" &&
      publicData.lastHarvestEvents.length > 0 &&
      ev.seq !== ctrl.lastSetupHarvestSeq
    ) {
      ctrl.lastSetupHarvestSeq = ev.seq;
      publicData.lastHarvestEvents.forEach((h, idx) => {
        const hex = publicData.hexes[h.hexId];
        if (!hex) return;
        const v = h.vertexId !== undefined ? publicData.vertices[h.vertexId] : undefined;
        const ownerColor = publicData.players[h.playerId]?.colorHex ?? "#fbbf24";
        ctrl.fxSystem.spawnHarvestPopup(
          hex.x,
          hex.z,
          v ? v.x : hex.x,
          v ? v.z : hex.z,
          h.resource,
          h.amount,
          ownerColor,
          0.12 + idx * 0.14
        );
      });
    }
  }, [publicData]);

  /* ------------------------------------------------------------------------ */
  /*                     SYNC INTERACTIVE PLACEMENT BEACONS                   */
  /* ------------------------------------------------------------------------ */
  useEffect(() => {
    const ctrl = engineRef.current;
    if (!ctrl) return;
    ctrl.rebuildBeacons();
  }, [
    interactMode,
    legalVertexIds,
    legalEdgeIds,
    legalHexIds,
    publicData.banditHexId,
    publicData.hexes,
  ]);

  /* ------------------------------------------------------------------------ */
  /*            SMOOTH CAMERA PRESET TRANSITIONS & QUICK COMMANDS             */
  /* ------------------------------------------------------------------------ */
  const prevPresetRef = useRef<QafilaCameraPreset>(cameraPreset);
  useEffect(() => {
    const ctrl = engineRef.current;
    if (!ctrl) return;
    if (prevPresetRef.current === cameraPreset) return;
    prevPresetRef.current = cameraPreset;
    ctrl.applyCameraPreset(cameraPreset, false, cameraPreset === "top");
  }, [cameraPreset]);

  const prevCmdSeqRef = useRef<number>(0);
  useEffect(() => {
    const ctrl = engineRef.current;
    if (!ctrl || !cameraCommand || cameraCommand.seq === prevCmdSeqRef.current) return;
    prevCmdSeqRef.current = cameraCommand.seq;
    if (cameraCommand.kind === "fit") {
      ctrl.applyCameraPreset(propsRef.current.cameraPreset, false, true);
    } else if (cameraCommand.kind === "zoomIn") {
      ctrl.stepZoom(0.8);
    } else if (cameraCommand.kind === "zoomOut") {
      ctrl.stepZoom(1.25);
    }
  }, [cameraCommand]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden select-none bg-[#0f172a]"
      style={{ touchAction: "none" }}
      aria-label="لوحة قافلة الأطلس ثلاثية الأبعاد"
    />
  );
}

export default QafilaBoardCanvas;
