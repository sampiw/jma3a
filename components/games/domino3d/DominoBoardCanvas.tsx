"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  DominoPip,
  DominoPublicViewData,
  DominoSide,
  PlacedDomino,
} from "@/games/domino3d/types";
import {
  buildDominoTileMesh,
  buildMoroccanCafeCharacter,
  buildMoroccanFanousLantern,
  buildMoroccanMarbleTable,
  buildMoroccanTeaService,
  buildStandingDominoMesh,
  createCafeEnvMap,
  createDominoBackTexture,
  createDominoFaceTexture,
  createDominoFxSystem,
  disposeObjectTree,
  DOMINO_LEN,
  DOMINO_WIDTH,
  DominoMeshHandle,
  MoroccanCafeCharacterHandle,
} from "./dominoArt";

export type DominoCameraPreset = "3d" | "eyes" | "top" | "cinema";

export interface DominoBoardCanvasProps {
  publicData: DominoPublicViewData;
  localSeatIndex: number;
  cameraPreset: DominoCameraPreset;
  isMyTurn: boolean;
  /** Highlight clickable 3D left/right end target pads on the table */
  highlightLeftEnd: boolean;
  highlightRightEnd: boolean;
  /** Incrementing emote pulse to trigger live opponent staredown/shock reaction */
  emoteTriggerSeq?: number;
  onSelectEnd?: (side: DominoSide) => void;
}

interface PlacedLayout {
  id: string;
  placed: PlacedDomino;
  x: number;
  z: number;
  rotY: number;
}

interface ChainLayoutResult {
  tiles: PlacedLayout[];
  leftMarker: { x: number; z: number; rotY: number };
  rightMarker: { x: number; z: number; rotY: number };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

interface TileSceneEntry {
  placed: PlacedDomino;
  handle: DominoMeshHandle;
  targetPos: THREE.Vector3;
  targetRotY: number;
}

interface SlamAnim {
  tileId: string;
  handle: DominoMeshHandle;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startRotY: number;
  endRotY: number;
  peakY: number;
  age: number;
  duration: number;
  isBig: boolean;
  colorHex: string;
  landed: boolean;
}

const GAP = 0.05;

/**
 * Compute deterministic, non-overlapping authentic café snake coordinates for any 0..28 domino chain.
 * Anchors at the first-played center tile so existing tiles never jump when new tiles attach!
 */
function computeDominoChainLayout(
  chain: PlacedDomino[],
  maxHalfX: number
): ChainLayoutResult {
  if (chain.length === 0) {
    return {
      tiles: [],
      leftMarker: { x: 0, z: 0, rotY: 0 },
      rightMarker: { x: 0, z: 0, rotY: 0 },
      bounds: { minX: -2.2, maxX: 2.2, minZ: -1.6, maxZ: 1.6 },
    };
  }

  let centerIdx = chain.findIndex((p) => p.side === "center" || p.seq === 1);
  if (centerIdx < 0) centerIdx = Math.floor(chain.length / 2);

  const placedMap = new Map<number, PlacedLayout>();
  const anchor = chain[centerIdx];
  const anchorHalfX = anchor.isDouble ? DOMINO_WIDTH / 2 : DOMINO_LEN / 2;

  placedMap.set(centerIdx, {
    id: anchor.id,
    placed: anchor,
    x: 0,
    z: 0,
    rotY: anchor.isDouble ? Math.PI / 2 : 0,
  });

  // Walk one arm outward (side === "right" snakes +Z; side === "left" snakes -Z)
  const walkArm = (
    indices: number[],
    initialEdgeX: number,
    initialDirX: 1 | -1,
    stepZ: 1 | -1,
    isRightArm: boolean
  ): { nextMarker: { x: number; z: number; rotY: number } } => {
    let edgeX = initialEdgeX;
    let rowZ = 0;
    let dirX: 1 | -1 = initialDirX;

    const placeStep = (
      isDouble: boolean,
      commit: (x: number, z: number, rotY: number) => void
    ) => {
      const spanX = isDouble ? DOMINO_WIDTH : DOMINO_LEN;
      const projectedEnd = edgeX + dirX * (GAP + spanX);

      if (Math.abs(projectedEnd) <= maxHalfX) {
        const cx = edgeX + dirX * (GAP + spanX / 2);
        const cz = rowZ;
        let rotY: number;
        if (isDouble) {
          rotY = Math.PI / 2;
        } else if (isRightArm) {
          rotY = dirX > 0 ? 0 : Math.PI;
        } else {
          rotY = dirX < 0 ? 0 : Math.PI;
        }
        commit(cx, cz, rotY);
        edgeX = cx + dirX * (spanX / 2);
      } else {
        // Turn corner vertically in stepZ to avoid overflowing the marble table
        const cx = edgeX - dirX * (DOMINO_WIDTH / 2);
        const cz = rowZ + stepZ * (DOMINO_WIDTH / 2 + GAP + DOMINO_LEN / 2);
        const rotY = isRightArm
          ? Math.atan2(-stepZ, 0)
          : Math.atan2(stepZ, 0);
        commit(cx, cz, rotY);

        // Next row runs inward along -dirX, flush with the far end of the vertical bridge
        rowZ = cz + stepZ * (DOMINO_LEN / 2 - DOMINO_WIDTH / 2);
        dirX = (dirX * -1) as 1 | -1;
        edgeX = cx + dirX * (DOMINO_WIDTH / 2);
      }
    };

    for (const idx of indices) {
      const p = chain[idx];
      placeStep(p.isDouble, (x, z, rotY) => {
        placedMap.set(idx, { id: p.id, placed: p, x, z, rotY });
      });
    }

    let marker = { x: edgeX + dirX * 0.72, z: rowZ, rotY: 0 };
    placeStep(false, (x, z, rotY) => {
      marker = { x, z, rotY };
    });

    return { nextMarker: marker };
  };

  const rightIndices: number[] = [];
  for (let i = centerIdx + 1; i < chain.length; i++) rightIndices.push(i);
  const leftIndices: number[] = [];
  for (let i = centerIdx - 1; i >= 0; i--) leftIndices.push(i);

  const rightRes = walkArm(rightIndices, anchorHalfX, 1, 1, true);
  const leftRes = walkArm(leftIndices, -anchorHalfX, -1, -1, false);

  const tiles: PlacedLayout[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const includePoint = (x: number, z: number, padX = 0.8, padZ = 0.7) => {
    if (x - padX < minX) minX = x - padX;
    if (x + padX > maxX) maxX = x + padX;
    if (z - padZ < minZ) minZ = z - padZ;
    if (z + padZ > maxZ) maxZ = z + padZ;
  };

  for (let i = 0; i < chain.length; i++) {
    const item = placedMap.get(i);
    if (!item) continue;
    tiles.push(item);
    includePoint(item.x, item.z, 0.85, 0.75);
  }

  includePoint(leftRes.nextMarker.x, leftRes.nextMarker.z, 0.65, 0.65);
  includePoint(rightRes.nextMarker.x, rightRes.nextMarker.z, 0.65, 0.65);

  return {
    tiles,
    leftMarker: leftRes.nextMarker,
    rightMarker: rightRes.nextMarker,
    bounds: {
      minX: Number.isFinite(minX) ? minX : -2.5,
      maxX: Number.isFinite(maxX) ? maxX : 2.5,
      minZ: Number.isFinite(minZ) ? minZ : -1.8,
      maxZ: Number.isFinite(maxZ) ? maxZ : 1.8,
    },
  };
}

function getRelativeSeatSlot(
  seatIndex: number,
  localSeatIndex: number,
  totalSeats: number
): "south" | "north" | "east" | "west" {
  const rel = (seatIndex - localSeatIndex + totalSeats) % totalSeats;
  if (totalSeats === 2) {
    return rel === 0 ? "south" : "north";
  }
  if (totalSeats === 3) {
    if (rel === 0) return "south";
    if (rel === 1) return "west";
    return "east";
  }
  if (rel === 0) return "south";
  if (rel === 1) return "west";
  if (rel === 2) return "north";
  return "east";
}

function getSeatOrigin(
  slot: "south" | "north" | "east" | "west"
): THREE.Vector3 {
  switch (slot) {
    case "south":
      return new THREE.Vector3(0, 1.5, 6.2);
    case "north":
      return new THREE.Vector3(0, 1.5, -6.2);
    case "west":
      return new THREE.Vector3(-6.2, 1.5, 0);
    case "east":
      return new THREE.Vector3(6.2, 1.5, 0);
  }
}

/** Build a crisp glowing 3D pip badge sprite for leftEnd / rightEnd clickable markers */
function createEndMarkerTexture(
  pip: DominoPip,
  label: string,
  colorHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, 256, 128);
  ctx.fillStyle = "rgba(6, 78, 59, 0.9)";
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(10, 10, 236, 108, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fef3c7";
  ctx.font = "900 46px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`[${pip}] ${label}`, 128, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function DominoBoardCanvas({
  publicData,
  localSeatIndex,
  cameraPreset,
  isMyTurn,
  highlightLeftEnd,
  highlightRightEnd,
  emoteTriggerSeq = 0,
  onSelectEnd,
}: DominoBoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const propsRef = useRef({
    publicData,
    localSeatIndex,
    cameraPreset,
    isMyTurn,
    highlightLeftEnd,
    highlightRightEnd,
    emoteTriggerSeq,
    onSelectEnd,
  });
  propsRef.current = {
    publicData,
    localSeatIndex,
    cameraPreset,
    isMyTurn,
    highlightLeftEnd,
    highlightRightEnd,
    emoteTriggerSeq,
    onSelectEnd,
  };

  const syncTriggerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncTriggerRef.current?.();
  }, [
    publicData?.chain,
    publicData?.boneyardCount,
    publicData?.lastPlay?.seq,
    publicData?.lastCallout?.seq,
    publicData?.activePlayerId,
    publicData?.roundNumber,
    localSeatIndex,
    isMyTurn,
    highlightLeftEnd,
    highlightRightEnd,
    cameraPreset,
    emoteTriggerSeq,
  ]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const getSize = () => ({
      width: Math.max(
        300,
        container.clientWidth ||
          (typeof window !== "undefined" ? window.innerWidth : 390)
      ),
      height: Math.max(
        300,
        container.clientHeight ||
          (typeof window !== "undefined" ? window.innerHeight : 760)
      ),
    });

    const initial = getSize();
    const aspect = initial.width / initial.height;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#1d130d");
    scene.fog = new THREE.FogExp2("#1d130d", 0.015);

    const FOV = 42;
    const camera = new THREE.PerspectiveCamera(FOV, aspect, 0.1, 120);
    // Initial instant POV so frame 0 is already cleanly centered!
    const isInitialPortrait = aspect < 0.85;
    if (isInitialPortrait) {
      camera.position.set(0, 21.5, 16.5);
      camera.lookAt(0, 0, 1.55);
    } else {
      camera.position.set(0, 13.5, 10.2);
      camera.lookAt(0, 0, 0.55);
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initial.width, initial.height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;

    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    container.appendChild(renderer.domElement);

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    let envMap: THREE.Texture | null = null;
    try {
      envMap = createCafeEnvMap(renderer);
      scene.environment = envMap;
    } catch {
      envMap = null;
    }

    // Warm Moroccan Café Twilight Lighting
    const hemi = new THREE.HemisphereLight("#fff4dd", "#1f2e28", 0.9);
    scene.add(hemi);

    const ambient = new THREE.AmbientLight("#ffefd8", 0.52);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight("#fff5df", 1.9);
    keyLight.position.set(5, 16, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 36;
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    const emeraldRim = new THREE.PointLight("#10b981", 1.15, 22, 1.4);
    emeraldRim.position.set(5.8, 4.2, 5.8);
    scene.add(emeraldRim);

    // 1. Octagonal Moroccan Zellige-Bordered White Marble Café Table
    const tableGroup = buildMoroccanMarbleTable();
    scene.add(tableGroup);

    // 2. Hammered Brass Siniya Tea Service (Silver Berrad + 2 Steaming Atay Glasses + Sugar Cone)
    const teaService = buildMoroccanTeaService();
    teaService.group.position.set(4.65, 0.01, -4.15);
    teaService.group.rotation.y = -0.55;
    scene.add(teaService.group);

    // 3. Pierced Brass Moroccan Fanous Corner Lanterns
    const lanternLeft = buildMoroccanFanousLantern();
    lanternLeft.group.position.set(-5.4, 0.01, -4.35);
    scene.add(lanternLeft.group);

    const lanternRight = buildMoroccanFanousLantern();
    lanternRight.group.position.set(5.95, 0.01, 3.3);
    lanternRight.group.scale.setScalar(0.82);
    scene.add(lanternRight.group);

    // Texture caches (disposed on unmount)
    const backTexture = createDominoBackTexture(maxAniso);
    const faceTextureCache = new Map<string, THREE.CanvasTexture>();
    const getFaceTexture = (
      leftVal: DominoPip,
      rightVal: DominoPip
    ): THREE.CanvasTexture => {
      const key = `${leftVal}_${rightVal}`;
      let tex = faceTextureCache.get(key);
      if (!tex) {
        tex = createDominoFaceTexture(leftVal, rightVal, maxAniso);
        faceTextureCache.set(key, tex);
      }
      return tex;
    };

    // Scene containers
    const chainGroup = new THREE.Group();
    scene.add(chainGroup);

    const opponentRacksGroup = new THREE.Group();
    scene.add(opponentRacksGroup);

    const charactersGroup = new THREE.Group();
    scene.add(charactersGroup);
    const opponentCharacters = new Map<
      string,
      {
        playerId: string;
        slot: "north" | "west" | "east";
        handle: MoroccanCafeCharacterHandle;
      }
    >();
    let characterRosterSig = "";
    const lastActionLookTarget = new THREE.Vector3(0, 0.25, 0);
    let lastCalloutReactSeq = propsRef.current.publicData?.lastCallout?.seq ?? 0;
    let lastEmoteReactSeq = propsRef.current.emoteTriggerSeq ?? 0;

    const boneyardGroup = new THREE.Group();
    boneyardGroup.position.set(-5.05, 0.01, 2.35);
    boneyardGroup.rotation.y = 0.25;
    scene.add(boneyardGroup);

    // Clickable 3D Left/Right End Target Pads
    const endMarkerGeo = new THREE.BoxGeometry(
      DOMINO_LEN + 0.14,
      0.08,
      DOMINO_WIDTH + 0.14
    );
    const leftPadMat = new THREE.MeshStandardMaterial({
      color: "#10b981",
      emissive: "#059669",
      emissiveIntensity: 1.15,
      transparent: true,
      opacity: 0.72,
      roughness: 0.25,
    });
    const rightPadMat = new THREE.MeshStandardMaterial({
      color: "#f59e0b",
      emissive: "#d97706",
      emissiveIntensity: 1.15,
      transparent: true,
      opacity: 0.72,
      roughness: 0.25,
    });

    const leftMarkerMesh = new THREE.Mesh(endMarkerGeo, leftPadMat);
    leftMarkerMesh.position.y = 0.05;
    leftMarkerMesh.visible = false;
    leftMarkerMesh.userData = { endSide: "left" as DominoSide };
    scene.add(leftMarkerMesh);

    const rightMarkerMesh = new THREE.Mesh(endMarkerGeo, rightPadMat);
    rightMarkerMesh.position.y = 0.05;
    rightMarkerMesh.visible = false;
    rightMarkerMesh.userData = { endSide: "right" as DominoSide };
    scene.add(rightMarkerMesh);

    // Floating pip badge sprites above the clickable 3D end pads
    const leftLabelSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ transparent: true, depthTest: false })
    );
    leftLabelSprite.scale.set(1.55, 0.78, 1);
    leftLabelSprite.visible = false;
    scene.add(leftLabelSprite);

    const rightLabelSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ transparent: true, depthTest: false })
    );
    rightLabelSprite.scale.set(1.55, 0.78, 1);
    rightLabelSprite.visible = false;
    scene.add(rightLabelSprite);

    let leftLabelPip: DominoPip | null = null;
    let rightLabelPip: DominoPip | null = null;

    const fx = createDominoFxSystem(scene);

    // Track placed domino entries + active slam animations
    const tileEntries = new Map<string, TileSceneEntry>();
    const activeSlams: SlamAnim[] = [];
    let lastAnimatedPlaySeq = propsRef.current.publicData?.lastPlay?.seq ?? 0;
    let lastRoundNumber = propsRef.current.publicData?.roundNumber ?? 1;
    let cameraShake = 0;

    let currentBounds = { minX: -3.2, maxX: 3.2, minZ: -2.2, maxZ: 2.2 };
    let viewportWidth = initial.width;
    let viewportHeight = initial.height;

    const rebuildBoneyardMeshes = (count: number) => {
      while (boneyardGroup.children.length > 0) {
        const child = boneyardGroup.children[0];
        boneyardGroup.remove(child);
        disposeObjectTree(child);
      }
      if (count <= 0) return;

      // Neat double-column stacked café boneyard tiles (up to 14 visible)
      const shown = Math.min(14, count);
      const tileGeo = new THREE.BoxGeometry(0.96, 0.16, 0.48);
      const sideMat = new THREE.MeshStandardMaterial({
        color: "#f2e7d0",
        roughness: 0.35,
      });
      const backMat = new THREE.MeshStandardMaterial({
        map: backTexture,
        roughness: 0.34,
        metalness: 0.18,
      });

      for (let i = 0; i < shown; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2) % 4;
        const layer = Math.floor(i / 8);
        const m = new THREE.Mesh(tileGeo, [
          sideMat,
          sideMat,
          backMat,
          sideMat,
          sideMat,
          sideMat,
        ]);
        m.position.set(
          (col - 0.5) * 1.06 + (layer * 0.04),
          0.08 + layer * 0.17,
          (row - 1.5) * 0.54
        );
        m.rotation.y = ((i * 13) % 5 - 2) * 0.035;
        m.castShadow = true;
        m.receiveShadow = true;
        boneyardGroup.add(m);
      }
    };

    const rebuildOpponentRacks = (
      pub: DominoPublicViewData,
      localSeat: number
    ) => {
      while (opponentRacksGroup.children.length > 0) {
        const child = opponentRacksGroup.children[0];
        opponentRacksGroup.remove(child);
        disposeObjectTree(child);
      }

      const totalSeats = pub.turnOrder.length;
      for (const pid of pub.turnOrder) {
        const p = pub.players[pid];
        if (!p || p.seatIndex === localSeat || p.handCount <= 0) continue;

        const slot = getRelativeSeatSlot(p.seatIndex, localSeat, totalSeats);
        const rack = new THREE.Group();
        const shown = Math.min(10, p.handCount);
        const spacing = shown > 7 ? 0.54 : 0.62;

        for (let i = 0; i < shown; i++) {
          const tileMesh = buildStandingDominoMesh(backTexture);
          tileMesh.position.set((i - (shown - 1) / 2) * spacing, 0.55, 0);
          rack.add(tileMesh);
        }

        if (slot === "north") {
          rack.position.set(0, 0.01, -5.65);
          rack.rotation.y = 0;
        } else if (slot === "west") {
          rack.position.set(-5.7, 0.01, -0.35);
          rack.rotation.y = Math.PI / 2;
        } else if (slot === "east") {
          rack.position.set(5.7, 0.01, -0.35);
          rack.rotation.y = -Math.PI / 2;
        }
        opponentRacksGroup.add(rack);
      }
    };

    const syncSceneWithState = () => {
      const {
        publicData: pub,
        localSeatIndex: localSeat,
        isMyTurn: myTurn,
        highlightLeftEnd: hlLeft,
        highlightRightEnd: hlRight,
      } = propsRef.current;
      if (!pub || !Array.isArray(pub.chain)) return;

      const isPortrait = viewportWidth / viewportHeight < 0.85;
      const maxHalfX = isPortrait ? 3.25 : 4.05;
      const layout = computeDominoChainLayout(pub.chain, maxHalfX);
      currentBounds = layout.bounds;

      // Clear all meshes if round reset
      if (pub.roundNumber !== lastRoundNumber) {
        lastRoundNumber = pub.roundNumber;
        for (const entry of tileEntries.values()) {
          chainGroup.remove(entry.handle.group);
          disposeObjectTree(entry.handle.group);
        }
        tileEntries.clear();
        activeSlams.length = 0;
      }

      const activeIds = new Set(layout.tiles.map((t) => t.id));
      for (const [id, entry] of tileEntries.entries()) {
        if (!activeIds.has(id)) {
          chainGroup.remove(entry.handle.group);
          disposeObjectTree(entry.handle.group);
          tileEntries.delete(id);
        }
      }

      const lastPlay = pub.lastPlay;
      const isNewPlay = Boolean(
        lastPlay && lastPlay.seq > lastAnimatedPlaySeq
      );
      if (isNewPlay && lastPlay) {
        lastAnimatedPlaySeq = lastPlay.seq;
      }

      for (const item of layout.tiles) {
        let entry = tileEntries.get(item.id);
        const targetPos = new THREE.Vector3(item.x, 0.01, item.z);

        if (!entry) {
          const tex = getFaceTexture(item.placed.leftVal, item.placed.rightVal);
          const handle = buildDominoTileMesh(tex, backTexture);
          handle.group.position.copy(targetPos);
          handle.group.rotation.y = item.rotY;
          chainGroup.add(handle.group);

          entry = {
            placed: item.placed,
            handle,
            targetPos,
            targetRotY: item.rotY,
          };
          tileEntries.set(item.id, entry);

          // Animate dramatic café slam for newly played domino!
          if (isNewPlay && lastPlay && lastPlay.tile.id === item.id) {
            const slot = getRelativeSeatSlot(
              lastPlay.seatIndex,
              localSeat,
              pub.turnOrder.length
            );
            const origin = getSeatOrigin(slot);
            const playerColor =
              pub.players[lastPlay.playerId]?.colorHex ?? "#fbbf24";
            handle.group.position.copy(origin);
            activeSlams.push({
              tileId: item.id,
              handle,
              startPos: origin,
              endPos: targetPos.clone(),
              startRotY: item.rotY + (slot === "south" ? 0.5 : -0.5),
              endRotY: item.rotY,
              peakY: lastPlay.isDouble ? 3.2 : 2.35,
              age: 0,
              duration: lastPlay.isDouble ? 0.42 : 0.34,
              isBig: lastPlay.isDouble || pub.chain.length >= 12,
              colorHex: playerColor,
              landed: false,
            });
          }
        } else {
          entry.targetPos.copy(targetPos);
          entry.targetRotY = item.rotY;
        }

        // Highlight the most recently played domino subtly with golden rim
        const glowMat = entry.handle.glowRing.material as THREE.MeshBasicMaterial;
        glowMat.opacity =
          lastPlay && lastPlay.tile.id === item.id ? 0.58 : 0;
      }

      // Update clickable 3D left/right end target pads
      const showMarkers = myTurn && pub.chain.length > 0 && (hlLeft || hlRight);
      leftMarkerMesh.visible = Boolean(showMarkers && hlLeft);
      rightMarkerMesh.visible = Boolean(showMarkers && hlRight);

      if (leftMarkerMesh.visible && pub.leftEnd !== null) {
        leftMarkerMesh.position.set(
          layout.leftMarker.x,
          0.05,
          layout.leftMarker.z
        );
        leftMarkerMesh.rotation.y = layout.leftMarker.rotY;

        leftLabelSprite.visible = true;
        leftLabelSprite.position.set(
          layout.leftMarker.x,
          0.88,
          layout.leftMarker.z
        );
        if (leftLabelPip !== pub.leftEnd) {
          leftLabelPip = pub.leftEnd;
          const oldMap = leftLabelSprite.material.map;
          leftLabelSprite.material.map = createEndMarkerTexture(
            pub.leftEnd,
            "يسار",
            "#34d399"
          );
          leftLabelSprite.material.needsUpdate = true;
          oldMap?.dispose();
        }
      } else {
        leftLabelSprite.visible = false;
      }

      if (rightMarkerMesh.visible && pub.rightEnd !== null) {
        rightMarkerMesh.position.set(
          layout.rightMarker.x,
          0.05,
          layout.rightMarker.z
        );
        rightMarkerMesh.rotation.y = layout.rightMarker.rotY;

        rightLabelSprite.visible = true;
        rightLabelSprite.position.set(
          layout.rightMarker.x,
          0.88,
          layout.rightMarker.z
        );
        if (rightLabelPip !== pub.rightEnd) {
          rightLabelPip = pub.rightEnd;
          const oldMap = rightLabelSprite.material.map;
          rightLabelSprite.material.map = createEndMarkerTexture(
            pub.rightEnd,
            "يمين",
            "#fbbf24"
          );
          rightLabelSprite.material.needsUpdate = true;
          oldMap?.dispose();
        }
      } else {
        rightLabelSprite.visible = false;
      }

      rebuildBoneyardMeshes(pub.boneyardCount);
      rebuildOpponentRacks(pub, localSeat);

      // Build/sync seated 3D Moroccan Café Opponents across the marble table!
      const rosterSig = `${localSeat}|${pub.turnOrder.join(",")}`;
      if (rosterSig !== characterRosterSig) {
        characterRosterSig = rosterSig;
        for (const entry of opponentCharacters.values()) {
          charactersGroup.remove(entry.handle.group);
          disposeObjectTree(entry.handle.group);
        }
        opponentCharacters.clear();

        const totalSeats = pub.turnOrder.length;
        for (const pid of pub.turnOrder) {
          const p = pub.players[pid];
          if (!p || p.seatIndex === localSeat) continue;
          const slot = getRelativeSeatSlot(p.seatIndex, localSeat, totalSeats);
          if (slot === "south") continue;

          const charHandle = buildMoroccanCafeCharacter(p.seatIndex, p.colorHex);
          if (slot === "north") {
            charHandle.group.position.set(0, -1.05, -7.85);
            charHandle.group.rotation.y = 0;
          } else if (slot === "west") {
            charHandle.group.position.set(-7.85, -1.05, -0.35);
            charHandle.group.rotation.y = Math.PI / 2;
          } else if (slot === "east") {
            charHandle.group.position.set(7.85, -1.05, -0.35);
            charHandle.group.rotation.y = -Math.PI / 2;
          }
          charactersGroup.add(charHandle.group);
          opponentCharacters.set(pid, {
            playerId: pid,
            slot,
            handle: charHandle,
          });
        }
      }

      // React opponent eyes & faces to slams, doubles, مسدودة, and staredowns!
      if (isNewPlay && lastPlay) {
        const playedItem = layout.tiles.find((t) => t.id === lastPlay.tile.id);
        if (playedItem) {
          lastActionLookTarget.set(playedItem.x, 0.25, playedItem.z);
        }
        for (const entry of opponentCharacters.values()) {
          if (entry.playerId === lastPlay.playerId) {
            entry.handle.setMood(lastPlay.isDouble ? "SMUG" : "IDLE", 1.8);
          } else {
            entry.handle.setMood(
              lastPlay.isDouble ? "SHOCKED" : "IDLE",
              lastPlay.isDouble ? 2.1 : 1.0
            );
          }
        }
      }

      if (pub.lastCallout && pub.lastCallout.seq > lastCalloutReactSeq) {
        lastCalloutReactSeq = pub.lastCallout.seq;
        const kind = pub.lastCallout.kind;
        for (const entry of opponentCharacters.values()) {
          if (entry.playerId === pub.lastCallout.playerId) {
            entry.handle.setMood("SMUG", 2.8);
          } else if (
            kind === "DOMINO_WIN" ||
            kind === "BLOCKED_WIN" ||
            kind === "DOUBLE_SLAM"
          ) {
            entry.handle.setMood("SHOCKED", 2.8);
          }
        }
      }

      const curEmoteSeq = propsRef.current.emoteTriggerSeq ?? 0;
      if (curEmoteSeq > lastEmoteReactSeq) {
        lastEmoteReactSeq = curEmoteSeq;
        for (const entry of opponentCharacters.values()) {
          entry.handle.setMood("STAREDOWN", 2.4);
        }
      }
    };

    syncTriggerRef.current = syncSceneWithState;
    syncSceneWithState();

    // Pointer raycasting for clicking 3D Left/Right end target pads directly
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const handlePointerDown = (ev: PointerEvent) => {
      const { onSelectEnd: selectEnd } = propsRef.current;
      if (!selectEnd) return;
      const targets: THREE.Object3D[] = [];
      if (leftMarkerMesh.visible) targets.push(leftMarkerMesh);
      if (rightMarkerMesh.visible) targets.push(rightMarkerMesh);
      if (targets.length === 0) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const endSide = hits[0].object.userData?.endSide as
          | DominoSide
          | undefined;
        if (endSide) {
          selectEnd(endSide);
        }
      }
    };
    renderer.domElement.addEventListener("pointerdown", handlePointerDown);

    // ResizeObserver for rock-solid responsive POV on mobile rotation & splits
    const updateResize = () => {
      const sz = getSize();
      viewportWidth = sz.width;
      viewportHeight = sz.height;
      camera.aspect = sz.width / sz.height;
      camera.updateProjectionMatrix();
      renderer.setSize(sz.width, sz.height);
      syncSceneWithState();
    };
    const resizeObserver = new ResizeObserver(updateResize);
    resizeObserver.observe(container);

    // Smooth camera tracking variables
    const desiredCamPos = new THREE.Vector3().copy(camera.position);
    const desiredLookAt = new THREE.Vector3(0, 0, isInitialPortrait ? 1.55 : 0.55);
    const currentLookAt = desiredLookAt.clone();
    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;

      // Animate Moroccan café steam, Fanous lanterns & expressive 3D opponents!
      teaService.updateSteam(elapsed);
      lanternLeft.updateFlicker(elapsed);
      lanternRight.updateFlicker(elapsed + 1.4);
      fx.update(dt);

      const curPreset = propsRef.current.cameraPreset;
      const curActivePid = propsRef.current.publicData?.activePlayerId;
      const eyeLookTarget =
        curPreset === "eyes" ? camera.position : lastActionLookTarget;

      for (const entry of opponentCharacters.values()) {
        if (curPreset === "eyes") {
          entry.handle.setMood("STAREDOWN", 0.4);
        }
        entry.handle.update(
          elapsed,
          dt,
          eyeLookTarget,
          entry.playerId === curActivePid
        );
      }

      // Pulse 3D clickable end markers
      const pulse = 0.62 + Math.sin(elapsed * 5.5) * 0.24;
      if (leftMarkerMesh.visible) {
        leftPadMat.opacity = pulse;
        leftMarkerMesh.position.y = 0.05 + Math.sin(elapsed * 5.5) * 0.03;
      }
      if (rightMarkerMesh.visible) {
        rightPadMat.opacity = pulse;
        rightMarkerMesh.position.y = 0.05 + Math.cos(elapsed * 5.5) * 0.03;
      }

      // Update active domino slam animations
      const slammingIds = new Set<string>();
      for (let i = activeSlams.length - 1; i >= 0; i--) {
        const anim = activeSlams[i];
        slammingIds.add(anim.tileId);
        anim.age += dt;
        const t = Math.min(1, anim.age / anim.duration);
        // Accelerate sharply downward at the end for an authentic café SLAM!
        const easePos = 1 - Math.pow(1 - t, 2.4);
        const arcY = Math.sin(t * Math.PI) * anim.peakY * (1 - t * 0.25);

        anim.handle.group.position.lerpVectors(
          anim.startPos,
          anim.endPos,
          easePos
        );
        anim.handle.group.position.y = anim.endPos.y + arcY;
        anim.handle.group.rotation.y = THREE.MathUtils.lerp(
          anim.startRotY,
          anim.endRotY,
          easePos
        );
        anim.handle.group.rotation.x = Math.sin(t * Math.PI) * 0.42;

        if (t >= 1) {
          anim.handle.group.position.copy(anim.endPos);
          anim.handle.group.rotation.set(0, anim.endRotY, 0);
          if (!anim.landed) {
            anim.landed = true;
            cameraShake = anim.isBig ? 0.34 : 0.16;
            fx.spawnSlamBurst(anim.endPos, anim.colorHex, anim.isBig);
          }
          activeSlams.splice(i, 1);
        }
      }

      // Gently settle any non-slamming tiles into exact snake positions
      for (const [id, entry] of tileEntries.entries()) {
        if (slammingIds.has(id)) continue;
        entry.handle.group.position.lerp(entry.targetPos, Math.min(1, dt * 11));
        entry.handle.group.rotation.y = THREE.MathUtils.lerp(
          entry.handle.group.rotation.y,
          entry.targetRotY,
          Math.min(1, dt * 11)
        );
      }

      // Dynamic Auto-Framing Camera: ALWAYS keeps entire marble table + both chain ends
      // dead-center ABOVE the bottom domino tray on mobile portrait AND desktop!
      const curAspect = Math.max(0.35, viewportWidth / viewportHeight);
      const isPortrait = curAspect < 0.85;
      const vFovRad = THREE.MathUtils.degToRad(FOV);
      const tanHalfV = Math.tan(vFovRad / 2);
      const tanHalfH = tanHalfV * curAspect;

      const centerX = (currentBounds.minX + currentBounds.maxX) * 0.5;
      const centerZ = (currentBounds.minZ + currentBounds.maxZ) * 0.5;
      const halfSpanX = Math.max(
        isPortrait ? 4.35 : 5.35,
        (currentBounds.maxX - currentBounds.minX) * 0.5 + 1.1
      );
      const halfSpanZ = Math.max(
        isPortrait ? 4.2 : 4.5,
        (currentBounds.maxZ - currentBounds.minZ) * 0.5 + 1.35
      );

      const distForX = (halfSpanX / tanHalfH) * (isPortrait ? 1.07 : 1.12);
      const distForZ = (halfSpanZ / tanHalfV) * (isPortrait ? 1.24 : 1.22);
      const baseDist = Math.min(34, Math.max(13.2, distForX, distForZ));

      // Shift lookAt slightly south (+Z) so table sits cleanly in upper-middle safe area above thumb tray
      const southBias = isPortrait ? 1.65 : 0.72;
      const targetX = centerX * 0.42;
      const targetZ = centerZ * 0.42 + southBias;
      desiredLookAt.set(targetX, 0, targetZ);

      const preset = propsRef.current.cameraPreset;
      if (preset === "eyes") {
        // Seated eye-level first-person café staredown right across the marble table into opponents' eyes!
        const breatheY = Math.sin(elapsed * 1.6) * 0.08;
        desiredCamPos.set(
          Math.sin(elapsed * 0.35) * 0.45,
          isPortrait ? 3.55 + breatheY : 3.25 + breatheY,
          isPortrait ? 8.35 : 7.45
        );
        desiredLookAt.set(0, 1.55, -5.8);
      } else if (preset === "top") {
        desiredCamPos.set(
          targetX,
          baseDist * 0.96,
          targetZ + baseDist * 0.22
        );
      } else if (preset === "cinema") {
        const sway = Math.sin(elapsed * 0.28) * 1.4;
        desiredCamPos.set(
          targetX + sway,
          baseDist * 0.65,
          targetZ + baseDist * 0.76
        );
      } else {
        // Default crisp "3d" Moroccan café angle
        desiredCamPos.set(
          targetX,
          baseDist * (isPortrait ? 0.84 : 0.81),
          targetZ + baseDist * (isPortrait ? 0.54 : 0.58)
        );
      }

      camera.position.lerp(desiredCamPos, Math.min(1, dt * 4.2));
      currentLookAt.lerp(desiredLookAt, Math.min(1, dt * 4.8));

      // Apply micro camera slam shake
      if (cameraShake > 0.005) {
        const sx = (Math.random() - 0.5) * cameraShake;
        const sy = (Math.random() - 0.5) * cameraShake * 0.7;
        camera.position.x += sx;
        camera.position.y += sy;
        cameraShake = Math.max(0, cameraShake - dt * 1.9);
      }

      camera.lookAt(currentLookAt);
      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener(
        "webglcontextlost",
        handleContextLost
      );
      syncTriggerRef.current = null;
      fx.dispose();
      disposeObjectTree(tableGroup);
      disposeObjectTree(teaService.group);
      disposeObjectTree(lanternLeft.group);
      disposeObjectTree(lanternRight.group);
      disposeObjectTree(chainGroup);
      disposeObjectTree(opponentRacksGroup);
      disposeObjectTree(charactersGroup);
      disposeObjectTree(boneyardGroup);
      endMarkerGeo.dispose();
      leftPadMat.dispose();
      rightPadMat.dispose();
      leftLabelSprite.material.map?.dispose();
      leftLabelSprite.material.dispose();
      rightLabelSprite.material.map?.dispose();
      rightLabelSprite.material.dispose();
      backTexture.dispose();
      for (const tex of faceTextureCache.values()) {
        tex.dispose();
      }
      faceTextureCache.clear();
      envMap?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#1c130d] text-amber-100 p-6 text-center">
        <div className="text-3xl mb-2">🁣</div>
        <div className="font-bold text-base mb-1">طابلة الدومينو 2D</div>
        <div className="text-xs text-amber-200/80 mb-3">
          الأطراف المفتوحة:{" "}
          {publicData.leftEnd !== null
            ? `[${publicData.leftEnd}] و [${publicData.rightEnd}]`
            : "الطابلة خاوية"}
        </div>
        <div className="flex flex-wrap justify-center gap-1.5 max-w-md">
          {publicData.chain.map((p) => (
            <span
              key={p.id}
              className="px-2 py-1 rounded bg-amber-50 text-stone-900 font-black text-xs border border-amber-500"
            >
              {p.leftVal}|{p.rightVal}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="domino-canvas-layer"
      aria-label="طابلة الدومينو المغربي ثلاثية الأبعاد"
    />
  );
}
