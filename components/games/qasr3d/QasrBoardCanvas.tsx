"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  GoalEdge,
  GridPos,
  LegalMoveOption,
  QasrPublicViewData,
  WALL_GRID_SIZE,
  WallOrientation,
} from "@/games/qasr3d/types";
import {
  BOARD_SPAN,
  buildGoalGateArch,
  buildQasrPalaceBoard,
  buildQasrSkyDome,
  buildRoyalPawnMesh,
  buildWallMesh,
  buildWallPreviewMesh,
  CELL_PITCH,
  cellToWorld,
  createDisposableBucket,
  createQasrDesertEnvMap,
  createQasrFxSystem,
  DisposableBucket,
  disposeObjectTree,
  GoalGateHandle,
  QasrBoardArtHandle,
  QasrFxSystem,
  RoyalPawnHandle,
  TILE_SIZE,
  WallPreviewHandle,
  wallToWorld,
} from "./qasrArt";

export type QasrCameraPreset = "tactical" | "top" | "cinema";
export type QasrInteractMode = "MOVE" | "WALL";

export interface WallPreviewSelection {
  row: number;
  col: number;
  orientation: WallOrientation;
  valid: boolean;
}

export interface QasrBoardCanvasProps {
  publicData: QasrPublicViewData;
  localPlayerId: string;
  myGoalEdge: GoalEdge;
  isMyTurn: boolean;
  interactMode: QasrInteractMode;
  legalMoves: LegalMoveOption[];
  wallPreview: WallPreviewSelection | null;
  showPath: boolean;
  cameraPreset: QasrCameraPreset;
  onMovePawn: (row: number, col: number) => void;
  onSelectWallCell: (row: number, col: number) => void;
}

interface PawnAnimEntry {
  handle: RoyalPawnHandle;
  curX: number;
  curZ: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  row: number;
  col: number;
  animAge: number;
  animDuration: number;
  isJump: boolean;
  animating: boolean;
}

interface WallAnimEntry {
  id: string;
  group: THREE.Group;
  dropAge: number;
  dropDuration: number;
  slammed: boolean;
  x: number;
  z: number;
  colorHex: string;
}

function getBaseYawForGoalEdge(edge: GoalEdge): number {
  switch (edge) {
    case "TOP":
      return 0; // Camera at +Z looking toward -Z (North gate at top)
    case "BOTTOM":
      return Math.PI; // Camera at -Z looking toward +Z (South gate at top)
    case "RIGHT":
      return -Math.PI / 2; // Camera at -X looking toward +X (East gate at top)
    case "LEFT":
      return Math.PI / 2; // Camera at +X looking toward -X (West gate at top)
  }
}

function getPresetAngles(
  preset: QasrCameraPreset,
  aspect: number
): { phi: number; dist: number; targetShiftY: number } {
  const basePhi =
    preset === "top" ? 0.14 : preset === "cinema" ? 1.0 : 0.72;
  const baseDist =
    preset === "top" ? 19.0 : preset === "cinema" ? 18.4 : 18.2;

  // Portrait auto-fit so 9x9 palace + glowing gates fill the unobstructed center viewport
  let dist = baseDist;
  if (aspect < 0.92) {
    const portraitFactor = Math.min(1.58, 0.94 / Math.max(0.45, aspect));
    dist = Math.min(30.5, baseDist * portraitFactor);
  } else if (aspect < 1.25) {
    dist = baseDist * 1.06;
  }

  // Subtle vertical framing shift on portrait phones so board sits cleanly above bottom bar
  const targetShiftY = aspect < 0.85 ? -0.4 : -0.15;

  return { phi: basePhi, dist, targetShiftY };
}

export function QasrBoardCanvas({
  publicData,
  localPlayerId,
  myGoalEdge,
  isMyTurn,
  interactMode,
  legalMoves,
  wallPreview,
  showPath,
  cameraPreset,
  onMovePawn,
  onSelectWallCell,
}: QasrBoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    publicData,
    localPlayerId,
    myGoalEdge,
    isMyTurn,
    interactMode,
    legalMoves,
    wallPreview,
    showPath,
    cameraPreset,
    onMovePawn,
    onSelectWallCell,
  });
  propsRef.current = {
    publicData,
    localPlayerId,
    myGoalEdge,
    isMyTurn,
    interactMode,
    legalMoves,
    wallPreview,
    showPath,
    cameraPreset,
    onMovePawn,
    onSelectWallCell,
  };

  const engineRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    worldBucket: DisposableBucket;
    boardArt: QasrBoardArtHandle;
    fxSystem: QasrFxSystem;
    gatesGroup: THREE.Group;
    gates: Map<string, GoalGateHandle>;
    pawnsGroup: THREE.Group;
    pawns: Map<string, PawnAnimEntry>;
    wallsGroup: THREE.Group;
    walls: Map<string, WallAnimEntry>;
    wallPreviewHandle: WallPreviewHandle;
    legalMovesGroup: THREE.Group;
    legalMoveHitMeshes: THREE.Mesh[];
    legalMoveRings: THREE.Mesh[];
    boardTouchPlane: THREE.Mesh;
    wallSlotDots: THREE.Group;
    pathGroup: THREE.Group;
    pathPulseBeads: Array<{
      mesh: THREE.Mesh;
      curve: THREE.CatmullRomCurve3;
      offset: number;
    }>;
    lastEventSeq: number;
    shakeIntensity: number;
    tensionMix: number;
    cam: {
      theta: number;
      phi: number;
      dist: number;
      goalTheta: number;
      goalPhi: number;
      goalDist: number;
      targetY: number;
      goalTargetY: number;
      baseYaw: number;
    };
    syncScene: (animateNew: boolean) => void;
    syncLegalHighlights: () => void;
    syncWallPreview: () => void;
    syncShortestPathRibbon: () => void;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(300, container.clientWidth || window.innerWidth || 390);
    const height = Math.max(300, container.clientHeight || window.innerHeight || 720);
    const aspect = width / height;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#080f1f");
    scene.fog = new THREE.FogExp2("#0b1328", 0.012);

    const camera = new THREE.PerspectiveCamera(42, aspect, 0.2, 160);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
        alpha: false,
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    container.appendChild(renderer.domElement);

    const worldBucket = createDisposableBucket();

    // Desert-twilight PMREM reflections + lush sky dome
    try {
      const envMap = createQasrDesertEnvMap(renderer);
      scene.environment = envMap;
      worldBucket.textures.push(envMap);
    } catch {
      // Fallback safely if PMREM unsupported on a legacy GPU
    }
    const skyDome = buildQasrSkyDome(worldBucket);
    scene.add(skyDome);

    // Warm Moroccan courtyard lighting
    const hemi = new THREE.HemisphereLight("#fde68a", "#1e1b4b", 0.78);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight("#fff1d6", 1.72);
    sun.position.set(11, 21, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 52;
    const d = 11.5;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const rimLight = new THREE.DirectionalLight("#38bdf8", 0.6);
    rimLight.position.set(-14, 12, -13);
    scene.add(rimLight);

    // Palace Courtyard Board + Oasis Water Moat + 4 Corner Arches
    const boardArt = buildQasrPalaceBoard(worldBucket);
    scene.add(boardArt.group);
    const sharedMaterials = new Set<THREE.Material>([
      boardArt.cedarMat,
      boardArt.brassMat,
    ]);

    // Dynamic Scene Groups
    const gatesGroup = new THREE.Group();
    const pawnsGroup = new THREE.Group();
    const wallsGroup = new THREE.Group();
    const legalMovesGroup = new THREE.Group();
    const wallSlotDots = new THREE.Group();
    const pathGroup = new THREE.Group();
    const fxSystem = createQasrFxSystem();

    scene.add(
      gatesGroup,
      pawnsGroup,
      wallsGroup,
      legalMovesGroup,
      wallSlotDots,
      pathGroup,
      fxSystem.group
    );

    const wallPreviewHandle = buildWallPreviewMesh();
    scene.add(wallPreviewHandle.group);

    // Continuous invisible board touch plane for 100%-reliable nearest-intersection wall snapping!
    const touchPlaneGeo = new THREE.PlaneGeometry(BOARD_SPAN + 1.4, BOARD_SPAN + 1.4);
    const touchPlaneMat = new THREE.MeshBasicMaterial({ visible: false });
    worldBucket.geometries.push(touchPlaneGeo);
    worldBucket.materials.push(touchPlaneMat);
    const boardTouchPlane = new THREE.Mesh(touchPlaneGeo, touchPlaneMat);
    boardTouchPlane.rotation.x = -Math.PI / 2;
    boardTouchPlane.position.y = 0.08;
    scene.add(boardTouchPlane);

    // Subtle luminous intersection crossroads rings shown while in WALL mode
    const dotGeo = new THREE.RingGeometry(0.11, 0.19, 16);
    const dotMat = new THREE.MeshBasicMaterial({
      color: "#fde047",
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
    });
    worldBucket.geometries.push(dotGeo);
    worldBucket.materials.push(dotMat);

    for (let r = 0; r < WALL_GRID_SIZE; r++) {
      for (let c = 0; c < WALL_GRID_SIZE; c++) {
        const { x, z } = wallToWorld(r, c);
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.rotation.x = -Math.PI / 2;
        dot.position.set(x, 0.032, z);
        wallSlotDots.add(dot);
      }
    }
    wallSlotDots.visible = false;

    const initialYaw = getBaseYawForGoalEdge(propsRef.current.myGoalEdge);
    const initialAngles = getPresetAngles(propsRef.current.cameraPreset, aspect);

    const engine = {
      scene,
      camera,
      renderer,
      worldBucket,
      boardArt,
      fxSystem,
      gatesGroup,
      gates: new Map<string, GoalGateHandle>(),
      pawnsGroup,
      pawns: new Map<string, PawnAnimEntry>(),
      wallsGroup,
      walls: new Map<string, WallAnimEntry>(),
      wallPreviewHandle,
      legalMovesGroup,
      legalMoveHitMeshes: [] as THREE.Mesh[],
      legalMoveRings: [] as THREE.Mesh[],
      boardTouchPlane,
      wallSlotDots,
      pathGroup,
      pathPulseBeads: [] as Array<{
        mesh: THREE.Mesh;
        curve: THREE.CatmullRomCurve3;
        offset: number;
      }>,
      lastEventSeq: propsRef.current.publicData.lastEvent?.seq ?? 0,
      shakeIntensity: 0,
      tensionMix: 0,
      cam: {
        theta: initialYaw,
        phi: initialAngles.phi,
        dist: initialAngles.dist,
        goalTheta: initialYaw,
        goalPhi: initialAngles.phi,
        goalDist: initialAngles.dist,
        targetY: initialAngles.targetShiftY,
        goalTargetY: initialAngles.targetShiftY,
        baseYaw: initialYaw,
      },
      syncScene: (animateNew: boolean) => {
        const data = propsRef.current.publicData;
        const activeIds = new Set(data.turnOrder);

        // 1. Sync Goal Gates (one per active player)
        for (const [pid, gHandle] of engine.gates.entries()) {
          if (!activeIds.has(pid)) {
            engine.gatesGroup.remove(gHandle.group);
            disposeObjectTree(gHandle.group, sharedMaterials);
            engine.gates.delete(pid);
          }
        }
        for (const pid of data.turnOrder) {
          const p = data.players[pid];
          if (!p) continue;
          if (!engine.gates.has(pid)) {
            const gHandle = buildGoalGateArch(
              p.goalEdge,
              pid,
              p.colorHex,
              engine.boardArt.brassMat
            );
            engine.gatesGroup.add(gHandle.group);
            engine.gates.set(pid, gHandle);
          }
        }

        // 2. Sync Royal Pawns (with parabolic hop + squash/stretch animation!)
        for (const [pid, entry] of engine.pawns.entries()) {
          if (!activeIds.has(pid)) {
            engine.pawnsGroup.remove(entry.handle.group);
            disposeObjectTree(entry.handle.group, sharedMaterials);
            engine.pawns.delete(pid);
          }
        }
        for (const pid of data.turnOrder) {
          const p = data.players[pid];
          if (!p) continue;
          const { x, z } = cellToWorld(p.pos.row, p.pos.col);
          let entry = engine.pawns.get(pid);
          if (!entry) {
            const handle = buildRoyalPawnMesh(
              p.colorHex,
              p.accentHex,
              engine.boardArt.brassMat
            );
            handle.group.position.set(x, 0, z);
            engine.pawnsGroup.add(handle.group);
            entry = {
              handle,
              curX: x,
              curZ: z,
              fromX: x,
              fromZ: z,
              toX: x,
              toZ: z,
              row: p.pos.row,
              col: p.pos.col,
              animAge: 0,
              animDuration: 0.28,
              isJump: false,
              animating: false,
            };
            engine.pawns.set(pid, entry);
          } else if (entry.row !== p.pos.row || entry.col !== p.pos.col) {
            const distCells =
              Math.abs(p.pos.row - entry.row) + Math.abs(p.pos.col - entry.col);
            const isJump = distCells >= 2;
            entry.row = p.pos.row;
            entry.col = p.pos.col;
            if (animateNew) {
              entry.fromX = entry.curX;
              entry.fromZ = entry.curZ;
              entry.toX = x;
              entry.toZ = z;
              entry.animAge = 0;
              entry.isJump = isJump;
              entry.animDuration = isJump ? 0.36 : 0.25;
              entry.animating = true;
            } else {
              entry.curX = x;
              entry.curZ = z;
              entry.toX = x;
              entry.toZ = z;
              entry.animating = false;
              entry.handle.group.position.set(x, 0, z);
            }
          }

          const isActive =
            data.phase === "PLAYING" && data.activePlayerId === pid;
          entry.handle.activeRing.visible = isActive;
          entry.handle.outerAuraRing.visible = isActive;
        }

        // 3. Sync Placed 3D Cedarwood & Gold-Filigree Walls
        const currentWallIds = new Set(data.walls.map((w) => w.id));
        for (const [wid, wEntry] of engine.walls.entries()) {
          if (!currentWallIds.has(wid)) {
            engine.wallsGroup.remove(wEntry.group);
            disposeObjectTree(wEntry.group, sharedMaterials);
            engine.walls.delete(wid);
          }
        }
        for (const w of data.walls) {
          if (engine.walls.has(w.id)) continue;
          const owner = data.players[w.ownerId];
          const colorHex = owner?.colorHex ?? "#fbbf24";
          const meshGroup = buildWallMesh(
            w.orientation,
            colorHex,
            engine.boardArt.cedarMat,
            engine.boardArt.brassMat
          );
          const { x, z } = wallToWorld(w.row, w.col);
          meshGroup.position.set(x, animateNew ? 2.7 : 0, z);
          engine.wallsGroup.add(meshGroup);
          engine.walls.set(w.id, {
            id: w.id,
            group: meshGroup,
            dropAge: 0,
            dropDuration: 0.16,
            slammed: !animateNew,
            x,
            z,
            colorHex,
          });
        }
      },

      syncLegalHighlights: () => {
        while (engine.legalMovesGroup.children.length > 0) {
          const child = engine.legalMovesGroup.children[0];
          engine.legalMovesGroup.remove(child);
          disposeObjectTree(child, sharedMaterials);
        }
        engine.legalMoveHitMeshes = [];
        engine.legalMoveRings = [];

        const {
          isMyTurn: myTurn,
          interactMode: mode,
          legalMoves: moves,
          publicData: data,
        } = propsRef.current;

        engine.wallSlotDots.visible =
          myTurn && data.phase === "PLAYING" && mode === "WALL";

        if (!myTurn || data.phase !== "PLAYING" || mode !== "MOVE") {
          return;
        }

        const padGeo = new THREE.BoxGeometry(
          TILE_SIZE * 0.92,
          0.055,
          TILE_SIZE * 0.92
        );
        const ringGeo = new THREE.RingGeometry(0.25, 0.4, 26);
        // Oversized mobile-friendly touch hitbox for effortless 1-tap 3D moves!
        const hitGeoTile = new THREE.BoxGeometry(
          CELL_PITCH * 1.04,
          0.72,
          CELL_PITCH * 1.04
        );

        for (const m of moves) {
          const { x, z } = cellToWorld(m.row, m.col);
          const isJump = m.isJump;

          const padMat = new THREE.MeshBasicMaterial({
            color: isJump ? "#fde047" : "#10b981",
            transparent: true,
            opacity: isJump ? 0.56 : 0.46,
          });
          const pad = new THREE.Mesh(padGeo.clone(), padMat);
          pad.position.set(x, 0.032, z);
          engine.legalMovesGroup.add(pad);

          const ringMat = new THREE.MeshBasicMaterial({
            color: isJump ? "#fef9c3" : "#6ee7b7",
            transparent: true,
            opacity: 0.96,
            side: THREE.DoubleSide,
          });
          const ring = new THREE.Mesh(ringGeo.clone(), ringMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(x, 0.072, z);
          engine.legalMovesGroup.add(ring);
          engine.legalMoveRings.push(ring);

          const hitMatTile = new THREE.MeshBasicMaterial({ visible: false });
          const hit = new THREE.Mesh(hitGeoTile.clone(), hitMatTile);
          hit.position.set(x, 0.36, z);
          hit.userData = { kind: "legalMove", row: m.row, col: m.col };
          engine.legalMovesGroup.add(hit);
          engine.legalMoveHitMeshes.push(hit);
        }

        padGeo.dispose();
        ringGeo.dispose();
        hitGeoTile.dispose();
      },

      syncWallPreview: () => {
        const {
          wallPreview: wp,
          isMyTurn: myTurn,
          interactMode: mode,
          publicData: data,
        } = propsRef.current;
        if (!myTurn || data.phase !== "PLAYING" || mode !== "WALL" || !wp) {
          engine.wallPreviewHandle.group.visible = false;
          return;
        }
        const { x, z } = wallToWorld(wp.row, wp.col);
        engine.wallPreviewHandle.group.visible = true;
        engine.wallPreviewHandle.group.position.set(x, 0.03, z);
        engine.wallPreviewHandle.group.rotation.y =
          wp.orientation === "V" ? Math.PI / 2 : 0;
        engine.wallPreviewHandle.setValid(wp.valid);
      },

      syncShortestPathRibbon: () => {
        while (engine.pathGroup.children.length > 0) {
          const child = engine.pathGroup.children[0];
          engine.pathGroup.remove(child);
          disposeObjectTree(child, sharedMaterials);
        }
        engine.pathPulseBeads = [];

        const {
          showPath: visible,
          publicData: data,
          localPlayerId: myId,
        } = propsRef.current;
        if (!visible || data.phase === "FINISHED") return;

        const focusId = data.players[myId] ? myId : data.activePlayerId;
        const focusPlayer = data.players[focusId];
        const focusPath = data.shortestPaths?.[focusId];

        const addPathRibbon = (
          path: GridPos[],
          colorHex: string,
          radius: number,
          opacity: number,
          withBeads: boolean
        ) => {
          if (!path || path.length < 2) return;
          const pts = path.map((cell) => {
            const { x, z } = cellToWorld(cell.row, cell.col);
            return new THREE.Vector3(x, 0.2, z);
          });
          const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.25);
          const tubeGeo = new THREE.TubeGeometry(
            curve,
            Math.max(16, path.length * 8),
            radius,
            8,
            false
          );
          const tubeMat = new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const tube = new THREE.Mesh(tubeGeo, tubeMat);
          engine.pathGroup.add(tube);

          if (withBeads) {
            const beadCount = Math.min(5, Math.max(2, Math.floor(path.length / 2)));
            const beadGeo = new THREE.SphereGeometry(0.135, 10, 10);
            const beadMat = new THREE.MeshBasicMaterial({
              color: "#fef9c3",
              transparent: true,
              opacity: 0.96,
            });
            for (let i = 0; i < beadCount; i++) {
              const bead = new THREE.Mesh(beadGeo.clone(), beadMat.clone());
              engine.pathGroup.add(bead);
              engine.pathPulseBeads.push({
                mesh: bead,
                curve,
                offset: i / beadCount,
              });
            }
            beadGeo.dispose();
            beadMat.dispose();
          }
        };

        if (focusPlayer && focusPath) {
          addPathRibbon(
            focusPath,
            focusPlayer.accentHex || "#fde047",
            0.078,
            0.76,
            true
          );
        }

        for (const dangerId of data.dangerPlayerIds ?? []) {
          if (dangerId === focusId) continue;
          const dp = data.players[dangerId];
          const dPath = data.shortestPaths?.[dangerId];
          if (dp && dPath) {
            addPathRibbon(dPath, "#fb7185", 0.058, 0.48, false);
          }
        }
      },
    };

    engineRef.current = engine;
    engine.syncScene(false);
    engine.syncLegalHighlights();
    engine.syncWallPreview();
    engine.syncShortestPathRibbon();

    // ========================================================================
    // Modern Multi-Touch Gestures: 1-Finger Orbit, 2-Finger Pinch Zoom, 1-Tap!
    // ========================================================================
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const activePointers = new Map<number, { x: number; y: number }>();
    let primaryPointerId: number | null = null;
    let movedPx = 0;
    let wasPinching = false;
    let lastPinchDist = 0;

    const getNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const getTwoPointerDistance = (): number => {
      const pts = Array.from(activePointers.values());
      if (pts.length < 2) return 0;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };

    const onPointerDown = (e: PointerEvent) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 1) {
        primaryPointerId = e.pointerId;
        movedPx = 0;
        wasPinching = false;
      } else if (activePointers.size === 2) {
        wasPinching = true;
        lastPinchDist = getTwoPointerDistance();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = activePointers.get(e.pointerId);
      if (!prev) return;

      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // 2-finger pinch zoom!
      if (activePointers.size >= 2) {
        wasPinching = true;
        const curDist = getTwoPointerDistance();
        if (lastPinchDist > 0 && curDist > 0) {
          const delta = lastPinchDist - curDist;
          engine.cam.goalDist = Math.max(
            12.5,
            Math.min(34, engine.cam.goalDist + delta * 0.045)
          );
        }
        lastPinchDist = curDist;
        return;
      }

      // 1-finger smooth damped orbit (strict >10px threshold so phone taps never eat as drag!)
      if (e.pointerId === primaryPointerId) {
        movedPx += Math.hypot(dx, dy);
        if (movedPx > 10) {
          engine.cam.goalTheta -= dx * 0.0055;
          engine.cam.goalPhi = Math.max(
            0.12,
            Math.min(1.16, engine.cam.goalPhi - dy * 0.0045)
          );
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasPrimary = e.pointerId === primaryPointerId;
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) {
        lastPinchDist = 0;
      }

      if (!wasPrimary) return;
      primaryPointerId = null;

      // Only treat as a clean tap if < 10px travel and not a pinch gesture!
      if (wasPinching || movedPx >= 10) return;

      const {
        isMyTurn: myTurn,
        interactMode: mode,
        publicData: data,
      } = propsRef.current;
      if (!myTurn || data.phase !== "PLAYING") return;

      getNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);

      if (mode === "MOVE") {
        const hits = raycaster.intersectObjects(engine.legalMoveHitMeshes, false);
        if (hits.length > 0) {
          const ud = hits[0].object.userData;
          if (typeof ud.row === "number" && typeof ud.col === "number") {
            propsRef.current.onMovePawn(ud.row, ud.col);
          }
        }
      } else if (mode === "WALL") {
        // Continuous board-plane snap: tapping ANYWHERE on the 9x9 board snaps cleanly
        // to the nearest 8x8 wall intersection — zero pixel hunting on phones!
        const hits = raycaster.intersectObject(engine.boardTouchPlane, false);
        if (hits.length > 0) {
          const pt = hits[0].point;
          const col = Math.max(
            0,
            Math.min(WALL_GRID_SIZE - 1, Math.round(pt.x / CELL_PITCH + 3.5))
          );
          const row = Math.max(
            0,
            Math.min(WALL_GRID_SIZE - 1, Math.round(pt.z / CELL_PITCH + 3.5))
          );
          propsRef.current.onSelectWallCell(row, col);
        }
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (e.pointerId === primaryPointerId) {
        primaryPointerId = null;
      }
      if (activePointers.size < 2) {
        lastPinchDist = 0;
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      engine.cam.goalDist = Math.max(
        12.5,
        Math.min(34, engine.cam.goalDist + e.deltaY * 0.012)
      );
    };

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    dom.addEventListener("wheel", onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(260, container.clientWidth);
      const h = Math.max(260, container.clientHeight);
      const newAspect = w / h;
      camera.aspect = newAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      const angles = getPresetAngles(propsRef.current.cameraPreset, newAspect);
      engine.cam.goalPhi = angles.phi;
      engine.cam.goalDist = angles.dist;
      engine.cam.goalTargetY = angles.targetShiftY;
    });
    resizeObserver.observe(container);

    // ========================================================================
    // 60fps Animation Loop (Moat Caustics, Fanous Glow, Hops, Slams & Dolly!)
    // ========================================================================
    let rafId = 0;
    let prevTime = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      const t = now * 0.001;

      const data = propsRef.current.publicData;
      const preset = propsRef.current.cameraPreset;

      // 0. Shimmering Turquoise Oasis Moat Caustics
      engine.boardArt.waterMat.uniforms.uTime.value = t;

      // 1. Animate Royal Pawn parabolic hops + squash/stretch + crown gem & dual aura spin
      for (const [pid, pEntry] of engine.pawns.entries()) {
        if (pEntry.animating) {
          pEntry.animAge += dt;
          const u = Math.min(1, pEntry.animAge / pEntry.animDuration);
          const ease = 1 - Math.pow(1 - u, 3);
          pEntry.curX = pEntry.fromX + (pEntry.toX - pEntry.fromX) * ease;
          pEntry.curZ = pEntry.fromZ + (pEntry.toZ - pEntry.fromZ) * ease;
          const arcH = pEntry.isJump ? 1.65 : 0.72;
          const yArc = Math.sin(u * Math.PI) * arcH;
          pEntry.handle.group.position.set(pEntry.curX, yArc, pEntry.curZ);

          // Tactile squash-and-stretch on hop arc & crisp landing bounce
          const stretch =
            1 + Math.sin(u * Math.PI) * (pEntry.isJump ? 0.18 : 0.1);
          pEntry.handle.bodyGroup.scale.set(
            1 / Math.sqrt(stretch),
            stretch,
            1 / Math.sqrt(stretch)
          );

          if (u >= 1) {
            pEntry.animating = false;
            pEntry.curX = pEntry.toX;
            pEntry.curZ = pEntry.toZ;
            pEntry.handle.group.position.set(pEntry.toX, 0, pEntry.toZ);
            pEntry.handle.bodyGroup.scale.set(1, 1, 1);
            engine.fxSystem.spawnPawnLanding(
              pEntry.toX,
              pEntry.toZ,
              pEntry.handle.colorHex,
              pEntry.isJump
            );
          }
        }

        pEntry.handle.crownGem.rotation.y = t * 1.95;
        if (pEntry.handle.activeRing.visible) {
          const pulse = 1 + Math.sin(t * 5.2) * 0.1;
          pEntry.handle.activeRing.scale.setScalar(pulse);
          pEntry.handle.outerAuraRing.rotation.z = t * 0.9;
          pEntry.handle.outerAuraRing.scale.setScalar(
            1.02 + Math.cos(t * 4.4) * 0.08
          );
        }
        if (data.phase === "FINISHED" && data.winnerId === pid) {
          pEntry.handle.group.position.y = Math.abs(Math.sin(t * 4.2)) * 0.48;
        }
      }

      // 2. Animate newly slammed cedar walls + shockwave & micro camera shake!
      for (const wEntry of engine.walls.values()) {
        if (!wEntry.slammed) {
          wEntry.dropAge += dt;
          const u = Math.min(1, wEntry.dropAge / wEntry.dropDuration);
          const fall = u * u;
          wEntry.group.position.y = (1 - fall) * 2.7;
          if (u >= 1) {
            wEntry.slammed = true;
            wEntry.group.position.y = 0;
            engine.shakeIntensity = Math.max(engine.shakeIntensity, 0.3);
            engine.fxSystem.spawnWallSlam(wEntry.x, wEntry.z, wEntry.colorHex);
          }
        }
      }

      // 3. Animate Goal Gate portals + vertical light pillars (intensified in Danger Zone!)
      const dangerSet = new Set(data.dangerPlayerIds ?? []);
      for (const gHandle of engine.gates.values()) {
        const isDanger = dangerSet.has(gHandle.ownerId);
        const speed = isDanger ? 7.4 : 2.6;
        const pulse = 0.5 + 0.5 * Math.sin(t * speed);
        gHandle.portalMat.opacity = isDanger
          ? 0.36 + pulse * 0.38
          : 0.24 + pulse * 0.16;
        gHandle.stripMat.opacity = isDanger
          ? 0.76 + pulse * 0.24
          : 0.68 + pulse * 0.18;
        gHandle.beamMat.opacity = isDanger
          ? 0.3 + pulse * 0.34
          : 0.18 + pulse * 0.14;
        gHandle.crownMesh.rotation.y = t * (isDanger ? 3.8 : 1.5);
        gHandle.crownMesh.position.y =
          3.22 + Math.sin(t * speed) * (isDanger ? 0.15 : 0.08);
      }

      // 4. Legal move rings + pulsing holographic wall preview
      for (let i = 0; i < engine.legalMoveRings.length; i++) {
        const ring = engine.legalMoveRings[i];
        const s = 0.92 + Math.sin(t * 5.6 + i * 0.7) * 0.14;
        ring.scale.setScalar(s);
      }
      if (engine.wallPreviewHandle.group.visible) {
        engine.wallPreviewHandle.group.position.y =
          0.05 + Math.sin(t * 6.2) * 0.04;
        const isValid = propsRef.current.wallPreview?.valid ?? true;
        engine.wallPreviewHandle.bodyMat.opacity = isValid
          ? 0.48 + Math.sin(t * 5.0) * 0.12
          : 0.52 + Math.sin(t * 10.0) * 0.2;
      }

      // 5. Holographic shortest-path beads gliding toward Goal Gate
      for (const b of engine.pathPulseBeads) {
        const u = (b.offset + t * 0.34) % 1;
        b.curve.getPointAt(u, b.mesh.position);
        b.mesh.position.y += 0.04;
      }

      // 6. Warm Moroccan Fanous lantern flicker + gently drifting desert dust motes
      for (let i = 0; i < engine.boardArt.lanternLights.length; i++) {
        const l = engine.boardArt.lanternLights[i];
        const baseIntensity = data.inDangerZone ? 1.85 : 1.5;
        l.intensity = baseIntensity + Math.sin(t * 6.2 + i * 1.7) * 0.2;
      }
      for (let i = 0; i < engine.boardArt.lanternBulbs.length; i++) {
        engine.boardArt.lanternBulbs[i].rotation.y = t * 1.2 + i;
      }
      engine.boardArt.dustPoints.rotation.y = t * 0.028;

      // 7. FX particles & shockwaves
      engine.fxSystem.update(dt);

      // 8. Dramatic Tension Dolly-Zoom when any player is <= 2 moves from winning!
      const targetTension =
        data.inDangerZone && data.phase === "PLAYING" ? 1 : 0;
      engine.tensionMix +=
        (targetTension - engine.tensionMix) * Math.min(1, dt * 2.5);
      const targetFov = 42 - engine.tensionMix * 3.5;
      if (Math.abs(camera.fov - targetFov) > 0.02) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
        camera.updateProjectionMatrix();
      }

      const damp = Math.min(1, dt * 7.8);
      engine.cam.theta += (engine.cam.goalTheta - engine.cam.theta) * damp;
      engine.cam.phi += (engine.cam.goalPhi - engine.cam.phi) * damp;
      engine.cam.dist += (engine.cam.goalDist - engine.cam.dist) * damp;
      engine.cam.targetY += (engine.cam.goalTargetY - engine.cam.targetY) * damp;

      const cinemaSway = preset === "cinema" ? Math.sin(t * 0.55) * 0.08 : 0;
      const effectiveTheta = engine.cam.theta + cinemaSway;
      const effectiveDist = engine.cam.dist * (1 - engine.tensionMix * 0.065);

      const sinPhi = Math.sin(engine.cam.phi);
      const cosPhi = Math.cos(engine.cam.phi);
      let camX = effectiveDist * sinPhi * Math.sin(effectiveTheta);
      let camY = effectiveDist * cosPhi;
      let camZ = effectiveDist * sinPhi * Math.cos(effectiveTheta);

      if (engine.shakeIntensity > 0.003) {
        camX += (Math.random() - 0.5) * engine.shakeIntensity * 1.4;
        camY += (Math.random() - 0.5) * engine.shakeIntensity * 1.2;
        camZ += (Math.random() - 0.5) * engine.shakeIntensity * 1.4;
        engine.shakeIntensity *= Math.exp(-dt * 9.5);
      } else {
        engine.shakeIntensity = 0;
      }

      camera.position.set(camX, camY, camZ);
      camera.lookAt(0, engine.cam.targetY, 0);

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      dom.removeEventListener("wheel", onWheel);

      engine.fxSystem.dispose();
      disposeObjectTree(engine.gatesGroup, sharedMaterials);
      disposeObjectTree(engine.pawnsGroup, sharedMaterials);
      disposeObjectTree(engine.wallsGroup, sharedMaterials);
      disposeObjectTree(engine.legalMovesGroup, sharedMaterials);
      disposeObjectTree(engine.pathGroup, sharedMaterials);
      disposeObjectTree(engine.wallPreviewHandle.group, sharedMaterials);
      engine.worldBucket.dispose();
      renderer.dispose();
      if (dom.parentNode === container) {
        container.removeChild(dom);
      }
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const newSeq = publicData.lastEvent?.seq ?? 0;
    const isRematch = publicData.lastEvent?.kind === "REMATCH";
    const animateNew = newSeq > engine.lastEventSeq && !isRematch;
    engine.lastEventSeq = newSeq;
    engine.syncScene(animateNew);
    engine.syncShortestPathRibbon();
  }, [publicData]);

  useEffect(() => {
    engineRef.current?.syncLegalHighlights();
  }, [isMyTurn, interactMode, legalMoves, publicData.phase]);

  useEffect(() => {
    engineRef.current?.syncWallPreview();
  }, [wallPreview, isMyTurn, interactMode, publicData.phase]);

  useEffect(() => {
    engineRef.current?.syncShortestPathRibbon();
  }, [showPath, localPlayerId, publicData.shortestPaths]);

  useEffect(() => {
    const engine = engineRef.current;
    const container = containerRef.current;
    if (!engine || !container) return;
    const aspect =
      Math.max(260, container.clientWidth) /
      Math.max(260, container.clientHeight);
    const angles = getPresetAngles(cameraPreset, aspect);
    const yaw = getBaseYawForGoalEdge(myGoalEdge);
    engine.cam.baseYaw = yaw;
    engine.cam.goalTheta = yaw;
    engine.cam.goalPhi = angles.phi;
    engine.cam.goalDist = angles.dist;
    engine.cam.goalTargetY = angles.targetShiftY;
  }, [cameraPreset, myGoalEdge]);

  return (
    <div
      ref={containerRef}
      className="qasr-canvas-layer"
      aria-label="رقعة قصر المتاهة ثلاثية الأبعاد"
    />
  );
}
