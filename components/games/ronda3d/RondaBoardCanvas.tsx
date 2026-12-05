"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  CartaCard,
  RondaPublicViewData,
  RondaTeamId,
  TEAM_PALETTE,
} from "@/games/ronda3d/types";
import {
  buildCartaCardMesh,
  buildMoroccanCafeBackdrop,
  buildMoroccanCafeTable,
  buildMoroccanTarboucheAndCoins,
  buildMoroccanTeaSet,
  CartaMeshHandle,
  createCafeEnvMap,
  createCartaBackTexture,
  createCartaTexture,
  createRondaFxSystem,
  disposeObjectTree,
  getCartaCardDataUrl,
} from "./cartaArt";

import {
  buildMoroccanCafeCharacter,
  CafeCharacterHandle,
  CafeEmoteKind,
  setCharacterMood,
  updateCafeCharacter,
} from "./cafeCharacters";

export type RondaCameraPreset = "table" | "eyes" | "overhead";

export interface RondaBoardCanvasProps {
  publicData: RondaPublicViewData;
  localSeatIndex: number;
  cameraPreset: RondaCameraPreset;
  highlightedTableCardIds: string[];
  capturableTableCardIds: string[];
  emoteEvent?: { seq: number; kind: CafeEmoteKind } | null;
  onTableCardClick?: (card: CartaCard) => void;
}

interface TableCardEntry {
  card: CartaCard;
  handle: CartaMeshHandle;
  targetPos: THREE.Vector3;
  targetRotY: number;
}

interface FlyingCardAnim {
  handle: CartaMeshHandle;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  peakY: number;
  startRotY: number;
  endRotY: number;
  age: number;
  duration: number;
  delay: number;
  flipFaceDown?: boolean;
  onLand?: () => void;
  landed: boolean;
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
  if (rel === 0) return "south";
  if (rel === 1) return "east";
  if (rel === 2) return "north";
  return "west";
}

function getSeatWorldPosition(
  slot: "south" | "north" | "east" | "west"
): THREE.Vector3 {
  switch (slot) {
    case "south":
      return new THREE.Vector3(0, 1.4, 6.4);
    case "north":
      return new THREE.Vector3(0, 1.4, -6.4);
    case "east":
      return new THREE.Vector3(6.4, 1.4, 0);
    case "west":
      return new THREE.Vector3(-6.4, 1.4, 0);
  }
}

function getTeamCapturePilePos(
  teamId: RondaTeamId,
  localTeamId: RondaTeamId
): THREE.Vector3 {
  // Both capture piles rest cleanly inside the octagonal marble table rim
  if (teamId === localTeamId) {
    return new THREE.Vector3(-3.95, 0.12, 2.25);
  }
  return new THREE.Vector3(3.95, 0.12, 1.95);
}

/**
 * Exact first-open POV framing for both mobile portrait (360×780, aspect ~0.46)
 * and desktop (16:9). Ensures the entire octagonal Moroccan table, tea service,
 * Tarbouche, Fanous lanterns, and all table cards sit dead-center ABOVE the
 * bottom curved hand fan and BELOW the top HUD on frame 0 — zero scrolling!
 */
function computeCameraFraming(
  aspect: number,
  preset: RondaCameraPreset,
  yawOffset: number,
  pitchOffset: number,
  elapsed: number
): { pos: THREE.Vector3; lookAt: THREE.Vector3; fov: number } {
  const safeAspect = Math.max(0.4, Math.min(2.4, aspect));
  const isPortrait = safeAspect < 0.85;
  const breathY = Math.sin(elapsed * 1.45) * 0.045;

  // 1. First-Person Staredown POV ("👀 شوف فـ الخصوم"):
  // Low-angle café seat tilt UP right across the steaming mint tea glasses straight into the opponent's eyes!
  if (preset === "eyes") {
    const fov = isPortrait ? 38 : 34;
    const lookAt = new THREE.Vector3(
      Math.sin(yawOffset) * 3.4,
      2.65 + pitchOffset * 1.5,
      -6.3
    );
    const pos = new THREE.Vector3(
      -Math.sin(yawOffset) * 1.4,
      3.55 + breathY,
      isPortrait ? 5.8 : 4.8
    );
    return { pos, lookAt, fov };
  }

  const fov = isPortrait ? 46 : 42;
  const halfVFovRad = THREE.MathUtils.degToRad(fov * 0.5);
  const tanHalfH = Math.tan(halfVFovRad) * safeAspect;

  // Desired visible horizontal half-width across table center (fits full table + tea tray + cards!)
  const desiredHalfWidth = isPortrait ? 5.35 : 6.9;
  const minHorizontalDist = desiredHalfWidth / Math.max(0.16, tanHalfH);

  // 2. Overhead Tactical POV ("🔝 من الفوق") vs Seated Café Eye-Level POV ("الطابلة 3D")
  // Seated "table" POV uses a slightly lower elevation (~0.76 rad) so BOTH the full marble table+cards
  // AND the seated Moroccan café opponent(s) looking across at you are clearly visible on Frame 0!
  const basePolar = preset === "overhead" ? 0.16 : isPortrait ? 0.72 : 0.8;
  const baseDist = preset === "overhead" ? 15.8 : 14.4;

  const dist = THREE.MathUtils.clamp(
    Math.max(baseDist, minHorizontalDist),
    12.2,
    29.0
  );
  const polar = THREE.MathUtils.clamp(basePolar + pitchOffset, 0.14, 1.12);
  const yaw = yawOffset;

  const lookZ =
    preset === "overhead"
      ? isPortrait
        ? 1.1
        : 0.15
      : isPortrait
        ? 0.95
        : -0.25;
  const lookY = preset === "overhead" ? 0.05 : isPortrait ? 0.65 : 0.85;
  const lookAt = new THREE.Vector3(0, lookY, lookZ);

  const horiz = Math.sin(polar) * dist;
  const pos = new THREE.Vector3(
    lookAt.x + Math.sin(yaw) * horiz,
    Math.max(2.6, Math.cos(polar) * dist + breathY),
    lookAt.z + Math.cos(yaw) * horiz
  );

  return { pos, lookAt, fov };
}

/** Arrange table cards in clean centered rows with generous spacing for 1-glance clarity. */
function computeTableCardSlot(
  index: number,
  total: number,
  isPortrait: boolean
): { pos: THREE.Vector3; rotY: number } {
  const maxPerRow = isPortrait ? 4 : 5;
  const rows = Math.ceil(total / maxPerRow);
  const row = Math.floor(index / maxPerRow);
  const col = index % maxPerRow;
  const colsInThisRow =
    row === rows - 1 ? total - row * maxPerRow : maxPerRow;

  const spacingX = total > 8 ? 1.44 : 1.62;
  const spacingZ = rows >= 3 ? 2.08 : 2.35;

  const x = (col - (colsInThisRow - 1) / 2) * spacingX;
  const zBias = isPortrait ? -0.45 : -0.15;
  const z = (row - (rows - 1) / 2) * spacingZ + zBias;

  // Tiny authentic café organic angle
  const rotY = ((index * 17) % 7 - 3) * 0.025;
  return { pos: new THREE.Vector3(x, 0.06, z), rotY };
}

export function RondaBoardCanvas({
  publicData,
  localSeatIndex,
  cameraPreset,
  highlightedTableCardIds,
  capturableTableCardIds,
  emoteEvent,
  onTableCardClick,
}: RondaBoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const propsRef = useRef({
    publicData,
    localSeatIndex,
    cameraPreset,
    highlightedTableCardIds,
    capturableTableCardIds,
    emoteEvent,
    onTableCardClick,
  });
  propsRef.current = {
    publicData,
    localSeatIndex,
    cameraPreset,
    highlightedTableCardIds,
    capturableTableCardIds,
    emoteEvent,
    onTableCardClick,
  };

  // Trigger ref so state updates wake scene sync cleanly
  const syncTriggerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncTriggerRef.current?.();
  }, [
    publicData?.tableCards,
    publicData?.deckCount,
    publicData?.capturedCounts?.A,
    publicData?.capturedCounts?.B,
    publicData?.lastPlay?.seq,
    publicData?.lastCallout?.seq,
    publicData?.activePlayerId,
    emoteEvent?.seq,
    localSeatIndex,
  ]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const getSize = () => ({
      width: Math.max(
        300,
        container.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 390)
      ),
      height: Math.max(
        300,
        container.clientHeight || (typeof window !== "undefined" ? window.innerHeight : 760)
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
    scene.background = new THREE.Color("#22150e");
    scene.fog = new THREE.FogExp2("#22150e", 0.014);

    // Compute exact frame-0 camera position immediately (zero swoop-in or off-center start!)
    const initialFraming = computeCameraFraming(
      aspect,
      propsRef.current.cameraPreset,
      0,
      0,
      0
    );
    const camera = new THREE.PerspectiveCamera(initialFraming.fov, aspect, 0.2, 120);
    camera.position.copy(initialFraming.pos);
    camera.lookAt(initialFraming.lookAt);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initial.width, initial.height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;

    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    container.appendChild(renderer.domElement);

    const handleContextLost = (event: Event) => {
      event.preventDefault();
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

    // Warm Moroccan Café Pendant Lighting
    const hemi = new THREE.HemisphereLight("#ffefd5", "#1c2e26", 0.85);
    scene.add(hemi);

    const ambient = new THREE.AmbientLight("#ffefd5", 0.55);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight("#fff3d6", 1.95);
    keyLight.position.set(4.5, 14, 5.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.camera.left = -9;
    keyLight.shadow.camera.right = 9;
    keyLight.shadow.camera.top = 9;
    keyLight.shadow.camera.bottom = -9;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    const warmLantern = new THREE.PointLight("#f59e0b", 2.1, 24, 1.3);
    warmLantern.position.set(-5.2, 6.5, -4.5);
    scene.add(warmLantern);

    const emeraldRim = new THREE.PointLight("#10b981", 1.25, 22, 1.4);
    emeraldRim.position.set(5.5, 4.5, 5.2);
    scene.add(emeraldRim);

    // Build Moroccan Café Backdrop (Horseshoe Arches + Pierced-Brass Fanous Lanterns + Berber Rug Floor)
    const cafeBackdrop = buildMoroccanCafeBackdrop();
    scene.add(cafeBackdrop.group);

    // Build Octagonal Zellige Marble Table, Complete Moroccan Tea Service & Tarbouche/Coins
    const tableGroup = buildMoroccanCafeTable();
    scene.add(tableGroup);

    const teaSet = buildMoroccanTeaSet();
    teaSet.group.position.set(3.7, 0.02, -3.05);
    teaSet.group.rotation.y = -0.65;
    scene.add(teaSet.group);

    const tarboucheGroup = buildMoroccanTarboucheAndCoins();
    tarboucheGroup.position.set(-2.35, 0.02, -3.85);
    tarboucheGroup.rotation.y = 0.45;
    scene.add(tarboucheGroup);

    // Texture caches (disposed cleanly on unmount)
    const backTexture = createCartaBackTexture(maxAniso);
    const frontTextureMap = new Map<string, THREE.CanvasTexture>();
    const getFrontTexture = (card: CartaCard): THREE.CanvasTexture => {
      let tex = frontTextureMap.get(card.id);
      if (!tex) {
        tex = createCartaTexture(card.suit, card.rank, maxAniso);
        frontTextureMap.set(card.id, tex);
      }
      return tex;
    };

    // 3D Deck Stack (scales dynamically with deckCount)
    const deckGroup = new THREE.Group();
    deckGroup.position.set(-3.85, 0.03, -2.55);
    deckGroup.rotation.y = 0.22;
    const deckSideMat = new THREE.MeshStandardMaterial({
      color: "#f5ebd6",
      roughness: 0.45,
    });
    const deckTopMat = new THREE.MeshStandardMaterial({
      map: backTexture,
      roughness: 0.35,
    });
    const deckMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.36, 0.65, 2.04),
      [deckSideMat, deckSideMat, deckTopMat, deckTopMat, deckSideMat, deckSideMat]
    );
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    deckGroup.add(deckMesh);
    scene.add(deckGroup);

    // Capture piles for Team A and Team B
    const createCapturePile = (colorHex: string) => {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.15, 24),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.015;
      g.add(ring);

      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(1.25, 0.55, 1.88),
        [deckSideMat, deckSideMat, deckTopMat, deckTopMat, deckSideMat, deckSideMat]
      );
      stack.castShadow = true;
      g.add(stack);
      return { group: g, stack };
    };

    const pileA = createCapturePile(TEAM_PALETTE.A.hex);
    const pileB = createCapturePile(TEAM_PALETTE.B.hex);
    scene.add(pileA.group);
    scene.add(pileB.group);

    // Dynamic groups
    const tableCardsGroup = new THREE.Group();
    scene.add(tableCardsGroup);

    const flyingCardsGroup = new THREE.Group();
    scene.add(flyingCardsGroup);

    const charactersGroup = new THREE.Group();
    scene.add(charactersGroup);

    // Subtle warm golden rim-light that brightens during First-Person Staredown POV ("👀 شوف فـ الخصوم")
    const staredownLight = new THREE.PointLight("#fde68a", 0.4, 14, 1.4);
    staredownLight.position.set(0, 3.8, -3.5);
    scene.add(staredownLight);

    const fxSystem = createRondaFxSystem(scene);

    // State trackers for smooth updates & animations
    const tableEntries = new Map<string, TableCardEntry>();
    const charactersMap = new Map<string, CafeCharacterHandle>();
    const flyingAnims: FlyingCardAnim[] = [];
    let lastProcessedPlaySeq = propsRef.current.publicData.lastPlay?.seq ?? 0;
    let lastProcessedCalloutSeq = propsRef.current.publicData.lastCallout?.seq ?? 0;
    let lastProcessedEmoteSeq = propsRef.current.emoteEvent?.seq ?? 0;
    let gazeTargetWorld = new THREE.Vector3(0, 0.2, 0);
    let gazeFocusTimer = 0;

    // Camera animation & FX state — snapped directly to exact first-frame POV!
    const currentCamPos = initialFraming.pos.clone();
    const currentLookAt = initialFraming.lookAt.clone();
    const targetCamPos = initialFraming.pos.clone();
    const targetLookAt = initialFraming.lookAt.clone();
    let shakeIntensity = 0;
    let fovPunch = 0;
    let userYawOffset = 0;
    let userPitchOffset = 0;

    function triggerCameraSlam(power: number) {
      shakeIntensity = Math.max(shakeIntensity, power);
      fovPunch = Math.max(fovPunch, power * 4.5);
    }

    function ensureSeatedCharacters(pub: RondaPublicViewData, mySeat: number) {
      const totalSeats = pub.turnOrder.length;
      const validIds = new Set<string>();

      for (const pid of pub.turnOrder) {
        const p = pub.players[pid];
        if (!p || p.seatIndex === mySeat) continue;
        validIds.add(pid);

        let char = charactersMap.get(pid);
        if (!char) {
          char = buildMoroccanCafeCharacter(
            p.seatIndex,
            p.seatIndex,
            p.colorHex,
            backTexture
          );
          charactersGroup.add(char.root);
          charactersMap.set(pid, char);
        }

        const slot = getRelativeSeatSlot(p.seatIndex, mySeat, totalSeats);
        if (slot === "north") {
          char.root.position.set(0, -0.35, -6.95);
          char.root.rotation.y = 0; // faces +Z directly toward YOU!
        } else if (slot === "east") {
          char.root.position.set(6.95, -0.35, -0.2);
          char.root.rotation.y = -Math.PI / 2; // faces -X across the table
        } else if (slot === "west") {
          char.root.position.set(-6.95, -0.35, -0.2);
          char.root.rotation.y = Math.PI / 2; // faces +X across the table
        }
      }

      for (const [pid, char] of charactersMap.entries()) {
        if (!validIds.has(pid)) {
          charactersGroup.remove(char.root);
          disposeObjectTree(char.root, false);
          charactersMap.delete(pid);
        }
      }
    }

    function syncSceneToState() {
      const { publicData: pub, localSeatIndex: mySeat } = propsRef.current;
      if (!pub || !pub.tableCards || !pub.capturedCounts || !pub.turnOrder) return;
      const sz = getSize();
      const isPortrait = sz.width / sz.height < 0.85;
      const totalSeats = pub.turnOrder.length;
      const myTeam: RondaTeamId = mySeat % 2 === 0 ? "A" : "B";

      // 1. Scale deck stack height
      if (pub.deckCount > 0) {
        deckGroup.visible = true;
        const hScale = Math.max(0.14, pub.deckCount / 36);
        deckMesh.scale.set(1, hScale, 1);
        deckMesh.position.y = (0.65 * hScale) / 2;
      } else {
        deckGroup.visible = false;
      }

      // 2. Position & scale capture piles
      const posA = getTeamCapturePilePos("A", myTeam);
      const posB = getTeamCapturePilePos("B", myTeam);
      pileA.group.position.copy(posA);
      pileB.group.position.copy(posB);

      const scalePile = (pile: typeof pileA, count: number) => {
        if (count > 0) {
          pile.stack.visible = true;
          const sc = Math.max(0.12, Math.min(1.3, count / 28));
          pile.stack.scale.set(1, sc, 1);
          pile.stack.position.y = (0.55 * sc) / 2;
        } else {
          pile.stack.visible = false;
        }
      };
      scalePile(pileA, pub.capturedCounts.A);
      scalePile(pileB, pub.capturedCounts.B);

      // 3. Process newly played card animation (parabolic throw + capture sweep + slam FX!)
      if (pub.lastPlay && pub.lastPlay.seq > lastProcessedPlaySeq) {
        lastProcessedPlaySeq = pub.lastPlay.seq;
        const lp = pub.lastPlay;
        const fromSlot = getRelativeSeatSlot(lp.seatIndex, mySeat, totalSeats);
        const startPos = getSeatWorldPosition(fromSlot);
        const destPilePos = getTeamCapturePilePos(lp.teamId, myTeam);

        const isDramatic =
          lp.esteLevel > 0 || lp.isMissa || lp.capturedCards.length >= 2;

        if (lp.isCapture) {
          // Determine impact center from first captured card's current position if present
          const firstCapEntry = tableEntries.get(lp.capturedCards[0]?.id);
          const impactPos = firstCapEntry
            ? firstCapEntry.handle.group.position.clone()
            : new THREE.Vector3(0, 0.14, -0.2);

          // Parabolic throw of played card to impact point
          const thrownHandle = buildCartaCardMesh(
            getFrontTexture(lp.card),
            backTexture
          );
          thrownHandle.group.position.copy(startPos);
          flyingCardsGroup.add(thrownHandle.group);

          flyingAnims.push({
            handle: thrownHandle,
            startPos: startPos.clone(),
            endPos: impactPos.clone().add(new THREE.Vector3(0, 0.14, 0)),
            peakY: 3.1,
            startRotY: fromSlot === "north" ? Math.PI : 0,
            endRotY: 0.08,
            age: 0,
            duration: 0.34,
            delay: 0,
            landed: false,
            onLand: () => {
              const colorHex =
                lp.esteLevel > 0
                  ? "#f97316"
                  : lp.isMissa
                    ? "#fde047"
                    : "#34d399";
              fxSystem.triggerSlamShockwave(
                impactPos.x,
                impactPos.z,
                colorHex,
                isDramatic ? 1.35 : 0.9
              );
              triggerCameraSlam(isDramatic ? 0.42 : 0.18);

              // Sweep played card + all captured cards into winning team's pile!
              const sweepBatch = [lp.card, ...lp.capturedCards];
              sweepBatch.forEach((c, idx) => {
                const existing = tableEntries.get(c.id);
                const sweepStart = existing
                  ? existing.handle.group.position.clone()
                  : impactPos.clone();
                const sweepHandle = buildCartaCardMesh(
                  getFrontTexture(c),
                  backTexture
                );
                sweepHandle.group.position.copy(sweepStart);
                flyingCardsGroup.add(sweepHandle.group);
                flyingAnims.push({
                  handle: sweepHandle,
                  startPos: sweepStart,
                  endPos: destPilePos.clone().add(new THREE.Vector3(0, 0.25 + idx * 0.04, 0)),
                  peakY: 2.3 + idx * 0.22,
                  startRotY: 0,
                  endRotY: Math.PI * 0.15,
                  age: 0,
                  duration: 0.46,
                  delay: idx * 0.045,
                  flipFaceDown: true,
                  landed: false,
                });
              });
            },
          });
        } else {
          // Normal drop (or Double Este drop!) parabolic arc onto table
          const cardIdx = pub.tableCards.findIndex((c) => c.id === lp.card.id);
          const landingSlot = computeTableCardSlot(
            Math.max(0, cardIdx),
            Math.max(1, pub.tableCards.length),
            isPortrait
          );
          const thrownHandle = buildCartaCardMesh(
            getFrontTexture(lp.card),
            backTexture
          );
          thrownHandle.group.position.copy(startPos);
          flyingCardsGroup.add(thrownHandle.group);

          flyingAnims.push({
            handle: thrownHandle,
            startPos,
            endPos: landingSlot.pos.clone(),
            peakY: 2.7,
            startRotY: fromSlot === "north" ? Math.PI : 0,
            endRotY: landingSlot.rotY,
            age: 0,
            duration: 0.34,
            delay: 0,
            landed: false,
            onLand: () => {
              if (lp.esteLevel >= 2) {
                fxSystem.triggerSlamShockwave(
                  landingSlot.pos.x,
                  landingSlot.pos.z,
                  "#f97316",
                  1.5
                );
                triggerCameraSlam(0.48);
              } else {
                fxSystem.triggerSlamShockwave(
                  landingSlot.pos.x,
                  landingSlot.pos.z,
                  "#fbbf24",
                  0.55
                );
                triggerCameraSlam(0.08);
              }
            },
          });
        }
      }

      // 4. Dramatic callout shockwave + Seated Moroccan Opponent Emotional Reactions!
      if (pub.lastCallout && pub.lastCallout.seq > lastProcessedCalloutSeq) {
        lastProcessedCalloutSeq = pub.lastCallout.seq;
        const kind = pub.lastCallout.kind;
        if (kind === "RONDA" || kind === "TRINGA" || kind === "CARDS_BONUS") {
          fxSystem.triggerSlamShockwave(
            0,
            -0.2,
            kind === "TRINGA" ? "#facc15" : "#34d399",
            kind === "TRINGA" ? 1.65 : 1.25
          );
          triggerCameraSlam(kind === "TRINGA" ? 0.5 : 0.28);
        }

        // Opponents react with SHOCKED when YOU score Este/Missa/Tringa, or SMUG when THEY score!
        const scorerTeam = pub.lastCallout.teamId;
        for (const [pid, char] of charactersMap.entries()) {
          const p = pub.players[pid];
          if (!p) continue;
          if (p.teamId === scorerTeam) {
            setCharacterMood(char, "SMUG", 2.8);
          } else {
            setCharacterMood(char, "SHOCKED", 2.8);
          }
        }
      }

      // React to live card plays (eyes snap down to the slammed card for 1.1s!)
      if (pub.lastPlay && pub.lastPlay.seq === lastProcessedPlaySeq) {
        gazeTargetWorld.set(0, 0.15, -0.2);
        gazeFocusTimer = 1.15;
        if (pub.lastPlay.isCapture && pub.lastPlay.esteLevel === 0 && !pub.lastPlay.isMissa) {
          const actorChar = charactersMap.get(pub.lastPlay.playerId);
          if (actorChar) {
            setCharacterMood(actorChar, "SMUG", 1.8);
          }
        }
      }

      // React to Player Café Emotes (🤨, 😈, 🫖, 🔥) — opponents lock eyes with YOU!
      const em = propsRef.current.emoteEvent;
      if (em && em.seq > lastProcessedEmoteSeq) {
        lastProcessedEmoteSeq = em.seq;
        gazeFocusTimer = 0; // Look straight into player camera eyes!
        for (const char of charactersMap.values()) {
          if (em.kind === "STARE") {
            setCharacterMood(char, "STAREDOWN", 2.8);
          } else if (em.kind === "SMIRK" || em.kind === "FIRE") {
            setCharacterMood(char, "SHOCKED", 2.4);
          } else {
            setCharacterMood(char, "SMUG", 2.4);
          }
        }
        fovPunch = Math.max(fovPunch, 2.2);
      }

      // 5. Reconcile persistent table cards
      const activeIds = new Set(pub.tableCards.map((c) => c.id));
      for (const [id, entry] of tableEntries.entries()) {
        if (!activeIds.has(id)) {
          tableCardsGroup.remove(entry.handle.group);
          entry.handle.cardMesh.geometry.dispose();
          entry.handle.glowRing.geometry.dispose();
          entry.handle.glowMat.dispose();
          const mats = Array.isArray(entry.handle.cardMesh.material)
            ? entry.handle.cardMesh.material
            : [entry.handle.cardMesh.material];
          mats.forEach((m) => m.dispose());
          tableEntries.delete(id);
        }
      }

      pub.tableCards.forEach((card, idx) => {
        const slot = computeTableCardSlot(idx, pub.tableCards.length, isPortrait);
        let entry = tableEntries.get(card.id);
        if (!entry) {
          const handle = buildCartaCardMesh(getFrontTexture(card), backTexture);
          handle.group.position.copy(slot.pos);
          handle.group.rotation.y = slot.rotY;
          handle.cardMesh.userData = { tableCard: card };
          tableCardsGroup.add(handle.group);
          entry = {
            card,
            handle,
            targetPos: slot.pos.clone(),
            targetRotY: slot.rotY,
          };
          tableEntries.set(card.id, entry);
        } else {
          entry.card = card;
          entry.targetPos.copy(slot.pos);
          entry.targetRotY = slot.rotY;
          entry.handle.cardMesh.userData = { tableCard: card };
        }
      });

      // 6. Ensure seated Moroccan Café Opponents are placed & oriented
      ensureSeatedCharacters(pub, mySeat);
    }

    syncTriggerRef.current = syncSceneToState;
    syncSceneToState();

    // Pointer interaction: clamped subtle 1-finger orbit + crisp <12px tap-to-capture on table cards
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastDragPos = { x: 0, y: 0 };
    let isDraggingCam = false;

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
      lastDragPos = { x: ev.clientX, y: ev.clientY };
      isDraggingCam = true;
    };

    const handlePointerMove = (ev: PointerEvent) => {
      if (!isDraggingCam) return;
      const moveX = ev.clientX - lastDragPos.x;
      const moveY = ev.clientY - lastDragPos.y;
      lastDragPos = { x: ev.clientX, y: ev.clientY };
      // Tightly clamped subtle orbit so the player can NEVER get lost in empty space
      userYawOffset = THREE.MathUtils.clamp(
        userYawOffset - moveX * 0.0032,
        -0.42,
        0.42
      );
      userPitchOffset = THREE.MathUtils.clamp(
        userPitchOffset - moveY * 0.0022,
        -0.16,
        0.18
      );
    };

    const handlePointerUp = (ev: PointerEvent) => {
      isDraggingCam = false;
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 144) return; // dragged, not tapped

      const cb = propsRef.current.onTableCardClick;
      if (!cb) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const meshes: THREE.Object3D[] = [];
      for (const entry of tableEntries.values()) {
        meshes.push(entry.handle.cardMesh);
      }
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const card = hits[0].object.userData?.tableCard as CartaCard | undefined;
        if (card) {
          cb(card);
        }
      }
    };

    const handlePointerCancel = () => {
      isDraggingCam = false;
    };

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointermove", handlePointerMove);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);
    renderer.domElement.addEventListener("pointercancel", handlePointerCancel);

    // ResizeObserver + window resize + post-mount RAF for seamless mobile portrait / landscape adaptation
    const handleResize = () => {
      if (!container) return;
      const { width: w, height: h } = getSize();
      const nextAspect = w / h;
      const snapped = computeCameraFraming(
        nextAspect,
        propsRef.current.cameraPreset,
        userYawOffset,
        userPitchOffset,
        elapsed
      );
      camera.aspect = nextAspect;
      camera.fov = snapped.fov;
      camera.updateProjectionMatrix();
      currentCamPos.copy(snapped.pos);
      currentLookAt.copy(snapped.lookAt);
      camera.position.copy(snapped.pos);
      camera.lookAt(snapped.lookAt);
      renderer.setSize(w, h);
      syncSceneToState();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener("resize", handleResize);
    const initialResizeRaf = requestAnimationFrame(handleResize);

    // Main RAF Loop
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const {
        publicData: livePub,
        cameraPreset: preset,
        highlightedTableCardIds: hiIds,
        capturableTableCardIds: capIds,
      } = propsRef.current;

      // 1. Update camera target using exact first-open POV framing + gentle spring-back on orbit
      const liveSize = getSize();
      const currentAspect = liveSize.width / liveSize.height;

      if (!isDraggingCam) {
        userYawOffset = THREE.MathUtils.lerp(userYawOffset, 0, 1 - Math.exp(-1.1 * dt));
        userPitchOffset = THREE.MathUtils.lerp(userPitchOffset, 0, 1 - Math.exp(-1.1 * dt));
      }

      const framing = computeCameraFraming(
        currentAspect,
        preset,
        userYawOffset,
        userPitchOffset,
        elapsed
      );
      targetCamPos.copy(framing.pos);
      targetLookAt.copy(framing.lookAt);

      const damp = 1 - Math.exp(-6.2 * dt);
      currentCamPos.lerp(targetCamPos, damp);
      currentLookAt.lerp(targetLookAt, damp);

      // Apply slam camera shake & FOV punch
      shakeIntensity = Math.max(0, shakeIntensity - dt * 1.45);
      fovPunch = Math.max(0, fovPunch - dt * 14);
      const shakeX = (Math.random() - 0.5) * shakeIntensity * 0.55;
      const shakeY = (Math.random() - 0.5) * shakeIntensity * 0.4;

      camera.position.set(
        currentCamPos.x + shakeX,
        currentCamPos.y + shakeY,
        currentCamPos.z
      );
      camera.lookAt(currentLookAt);

      const desiredFov = framing.fov - fovPunch;
      if (Math.abs(camera.fov - desiredFov) > 0.05) {
        camera.fov = desiredFov;
        camera.updateProjectionMatrix();
      }

      // Dramatic golden staredown rim-light glint when looking opponents in the eyes!
      const isLookingAtEyes = preset === "eyes" || userPitchOffset > 0.14;
      staredownLight.intensity = THREE.MathUtils.lerp(
        staredownLight.intensity,
        isLookingAtEyes ? 2.4 : 0.45,
        1 - Math.exp(-5 * dt)
      );

      // Animate Seated 3D Moroccan Café Characters (live eye-tracking, blinking, breathing, moods!)
      gazeFocusTimer = Math.max(0, gazeFocusTimer - dt);
      const activeLookTarget =
        isLookingAtEyes || gazeFocusTimer <= 0
          ? camera.position
          : gazeTargetWorld;

      for (const [pid, char] of charactersMap.entries()) {
        const p = livePub?.players?.[pid];
        if (!p) continue;
        updateCafeCharacter(char, dt, elapsed, {
          handCount: p.handCount,
          isActiveTurn: livePub.activePlayerId === pid && livePub.phase === "PLAYING",
          lookWorldTarget: activeLookTarget,
          isStaredownActive: isLookingAtEyes,
        });
      }

      // 2. Smoothly lerp table cards & pulse emerald-gold highlight halos!
      const hiSet = new Set(hiIds);
      const capSet = new Set(capIds);
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.8);

      for (const [id, entry] of tableEntries.entries()) {
        const isHighlighted = hiSet.has(id);
        const isCapturable = capSet.has(id);

        const liftY = isHighlighted ? 0.34 : isCapturable ? 0.14 + pulse * 0.05 : 0.06;
        entry.handle.group.position.x = THREE.MathUtils.lerp(
          entry.handle.group.position.x,
          entry.targetPos.x,
          1 - Math.exp(-9 * dt)
        );
        entry.handle.group.position.z = THREE.MathUtils.lerp(
          entry.handle.group.position.z,
          entry.targetPos.z,
          1 - Math.exp(-9 * dt)
        );
        entry.handle.group.position.y = THREE.MathUtils.lerp(
          entry.handle.group.position.y,
          liftY,
          1 - Math.exp(-12 * dt)
        );
        entry.handle.group.rotation.y = THREE.MathUtils.lerp(
          entry.handle.group.rotation.y,
          entry.targetRotY,
          1 - Math.exp(-9 * dt)
        );

        if (isHighlighted) {
          entry.handle.glowMat.color.set("#fde047");
          entry.handle.glowMat.opacity = 0.72 + pulse * 0.25;
          entry.handle.glowRing.scale.setScalar(1.06 + pulse * 0.04);
        } else if (isCapturable) {
          entry.handle.glowMat.color.set("#34d399");
          entry.handle.glowMat.opacity = 0.34 + pulse * 0.28;
          entry.handle.glowRing.scale.setScalar(1.02 + pulse * 0.03);
        } else {
          entry.handle.glowMat.opacity = THREE.MathUtils.lerp(
            entry.handle.glowMat.opacity,
            0,
            1 - Math.exp(-10 * dt)
          );
        }
      }

      // 3. Animate parabolic flying cards & capture sweeps
      for (let i = flyingAnims.length - 1; i >= 0; i--) {
        const anim = flyingAnims[i];
        anim.age += dt;
        const activeTime = anim.age - anim.delay;
        if (activeTime < 0) continue;

        const t = Math.min(1, activeTime / anim.duration);
        const eased = 1 - Math.pow(1 - t, 3);

        const pos = new THREE.Vector3().lerpVectors(anim.startPos, anim.endPos, eased);
        // Parabolic vertical arc
        pos.y += Math.sin(t * Math.PI) * anim.peakY;
        anim.handle.group.position.copy(pos);
        anim.handle.group.rotation.y = THREE.MathUtils.lerp(
          anim.startRotY,
          anim.endRotY,
          eased
        );
        if (anim.flipFaceDown) {
          anim.handle.group.rotation.z = eased * Math.PI;
        } else {
          anim.handle.group.rotation.x = Math.sin(t * Math.PI) * 0.35;
        }

        if (t >= 1) {
          if (!anim.landed) {
            anim.landed = true;
            anim.onLand?.();
          }
          flyingCardsGroup.remove(anim.handle.group);
          anim.handle.cardMesh.geometry.dispose();
          anim.handle.glowRing.geometry.dispose();
          anim.handle.glowMat.dispose();
          const mats = Array.isArray(anim.handle.cardMesh.material)
            ? anim.handle.cardMesh.material
            : [anim.handle.cardMesh.material];
          mats.forEach((m) => m.dispose());
          flyingAnims.splice(i, 1);
        }
      }

      // 4. Animate rising Moroccan mint-tea steam wisps, flickering Fanous lanterns & golden motes
      for (const w of teaSet.steamWisps) {
        const cycle = (elapsed * w.speed + w.phase) % 1;
        w.mesh.position.set(
          w.basePos.x + Math.sin(elapsed * 2.1 + w.phase) * 0.08,
          w.basePos.y + cycle * 0.95,
          w.basePos.z + Math.cos(elapsed * 1.8 + w.phase) * 0.06
        );
        const s = 0.65 + cycle * 1.35;
        w.mesh.scale.setScalar(s);
        const mat = w.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.sin(cycle * Math.PI) * 0.26;
      }

      cafeBackdrop.lanternLights.forEach((light, idx) => {
        light.intensity =
          1.75 + Math.sin(elapsed * 4.3 + idx * 2.1) * 0.22 + Math.sin(elapsed * 9.1 + idx) * 0.08;
      });
      cafeBackdrop.lanternGlows.forEach((glow, idx) => {
        const m = glow.material as THREE.MeshStandardMaterial;
        m.emissiveIntensity = 1.65 + Math.sin(elapsed * 4.3 + idx * 2.1) * 0.3;
      });
      for (const mote of cafeBackdrop.motes) {
        mote.mesh.position.set(
          mote.basePos.x + Math.sin(elapsed * mote.speed + mote.phase) * 0.35,
          mote.basePos.y + Math.sin(elapsed * mote.speed * 1.3 + mote.phase) * 0.28,
          mote.basePos.z + Math.cos(elapsed * mote.speed + mote.phase) * 0.3
        );
      }

      // 5. Update shockwave & golden spark FX
      fxSystem.update(dt);

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(initialResizeRaf);
      resizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      renderer.domElement.removeEventListener("pointercancel", handlePointerCancel);
      syncTriggerRef.current = null;

      fxSystem.dispose();
      // tableGroup & cafeBackdrop exclusively own their procedural marble/felt & Berber rug textures
      disposeObjectTree(tableGroup, true);
      disposeObjectTree(cafeBackdrop.group, true);
      // Shared backTexture & frontTextureMap are disposed explicitly below
      disposeObjectTree(teaSet.group, false);
      disposeObjectTree(tarboucheGroup, false);
      disposeObjectTree(deckGroup, false);
      disposeObjectTree(pileA.group, false);
      disposeObjectTree(pileB.group, false);
      disposeObjectTree(tableCardsGroup, false);
      disposeObjectTree(flyingCardsGroup, false);
      disposeObjectTree(charactersGroup, false);
      charactersMap.clear();

      backTexture.dispose();
      for (const tex of frontTextureMap.values()) {
        tex.dispose();
      }
      frontTextureMap.clear();
      envMap?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Crisp 2D Moroccan Café Felt fallback table if WebGL is unavailable or context is lost
  if (webglFailed) {
    const hiSet = new Set(highlightedTableCardIds);
    const capSet = new Set(capturableTableCardIds);
    const tableCards = publicData?.tableCards ?? [];

    return (
      <div
        className="w-full h-full flex items-center justify-center px-4 pb-36 pt-24"
        style={{
          background:
            "radial-gradient(circle at 50% 42%, #0f5b44 0%, #073225 58%, #1c120b 100%)",
        }}
        aria-label="طاولة روندا رويال"
      >
        <div className="w-full max-w-md rounded-3xl border-2 border-amber-400/50 bg-emerald-950/60 p-4 shadow-2xl">
          {tableCards.length === 0 ? (
            <div className="py-10 text-center text-sm font-bold text-emerald-200/80">
              الطابلة فارغة — حط أول ورقة! 🃏
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2.5 justify-items-center">
              {tableCards.map((card) => {
                const isHi = hiSet.has(card.id);
                const isCap = capSet.has(card.id);
                const imgUrl = getCartaCardDataUrl(card.suit, card.rank);
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onTableCardClick?.(card)}
                    className={`w-[70px] h-[105px] sm:w-[88px] sm:h-[132px] rounded-xl overflow-hidden transition-transform active:scale-95 ${
                      isHi
                        ? "ring-4 ring-yellow-300 -translate-y-1.5 shadow-[0_0_20px_rgba(253,224,71,0.85)]"
                        : isCap
                          ? "ring-2 ring-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.75)]"
                          : "ring-1 ring-amber-200/35 shadow-lg"
                    }`}
                  >
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={`${card.rank} ${card.suit}`}
                        draggable={false}
                        className="w-full h-full object-cover block"
                      />
                    ) : (
                      <div className="w-full h-full bg-amber-50 text-stone-900 flex items-center justify-center font-black text-xl">
                        {card.rank}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full relative select-none touch-none"
      style={{ width: "100%", height: "100%" }}
      aria-label="طاولة روندا رويال 3D"
    />
  );
}
