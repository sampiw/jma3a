"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  CartaCard,
  RondaPublicViewData,
  RondaTeamId,
  TEAM_PALETTE,
} from "@/games/ronda3d/types";
import {
  buildCartaCardMesh,
  buildMoroccanCafeTable,
  buildMoroccanTeaSet,
  CartaMeshHandle,
  createCafeEnvMap,
  createCartaBackTexture,
  createCartaTexture,
  createRondaFxSystem,
  disposeObjectTree,
} from "./cartaArt";

export type RondaCameraPreset = "3d" | "top" | "cinema";

export interface RondaBoardCanvasProps {
  publicData: RondaPublicViewData;
  localSeatIndex: number;
  cameraPreset: RondaCameraPreset;
  highlightedTableCardIds: string[];
  capturableTableCardIds: string[];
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
  // Local team's capture pile sits near bottom-left; opponent team's sits near top-left
  if (teamId === localTeamId) {
    return new THREE.Vector3(-4.7, 0.14, 3.3);
  }
  return new THREE.Vector3(-4.7, 0.14, -3.3);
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

  const spacingX = total > 8 ? 1.56 : 1.76;
  const spacingZ = rows >= 3 ? 2.18 : 2.5;

  const x = (col - (colsInThisRow - 1) / 2) * spacingX;
  // Slightly bias upward on table (-z) on portrait phones so bottom hand never overlaps!
  const zBias = isPortrait ? -0.55 : -0.15;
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
  onTableCardClick,
}: RondaBoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    publicData,
    localSeatIndex,
    cameraPreset,
    highlightedTableCardIds,
    capturableTableCardIds,
    onTableCardClick,
  });
  propsRef.current = {
    publicData,
    localSeatIndex,
    cameraPreset,
    highlightedTableCardIds,
    capturableTableCardIds,
    onTableCardClick,
  };

  // Trigger ref so state updates wake scene sync cleanly
  const syncTriggerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncTriggerRef.current?.();
  }, [
    publicData.tableCards,
    publicData.deckCount,
    publicData.capturedCounts.A,
    publicData.capturedCounts.B,
    publicData.lastPlay?.seq,
    publicData.lastCallout?.seq,
    publicData.activePlayerId,
    localSeatIndex,
  ]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#130d0a");
    scene.fog = new THREE.FogExp2("#130d0a", 0.022);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;

    const camera = new THREE.PerspectiveCamera(44, aspect, 0.1, 100);
    camera.position.set(0, 12.2, 9.5);
    camera.lookAt(0, 0, 0.2);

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
    container.appendChild(renderer.domElement);

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const envMap = createCafeEnvMap(renderer);
    scene.environment = envMap;

    // Warm Moroccan Café Pendant Lighting
    const ambient = new THREE.AmbientLight("#ffefd5", 0.72);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight("#fff3d6", 1.85);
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

    const warmLantern = new THREE.PointLight("#f59e0b", 1.8, 22, 1.4);
    warmLantern.position.set(-5.2, 6.5, -4.5);
    scene.add(warmLantern);

    const emeraldRim = new THREE.PointLight("#10b981", 1.1, 20, 1.5);
    emeraldRim.position.set(5.5, 4.5, 5.2);
    scene.add(emeraldRim);

    // Build Table & Steaming Moroccan Mint Tea Service
    const tableGroup = buildMoroccanCafeTable();
    scene.add(tableGroup);

    const teaSet = buildMoroccanTeaSet();
    teaSet.group.position.set(4.75, 0.02, -3.55);
    teaSet.group.rotation.y = -0.6;
    scene.add(teaSet.group);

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
    deckGroup.position.set(5.05, 0.03, 1.85);
    deckGroup.rotation.y = -0.18;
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

    const opponentHandsGroup = new THREE.Group();
    scene.add(opponentHandsGroup);

    const fxSystem = createRondaFxSystem(scene);

    // State trackers for smooth updates & animations
    const tableEntries = new Map<string, TableCardEntry>();
    const flyingAnims: FlyingCardAnim[] = [];
    let lastProcessedPlaySeq = propsRef.current.publicData.lastPlay?.seq ?? 0;
    let lastProcessedCalloutSeq = propsRef.current.publicData.lastCallout?.seq ?? 0;

    // Camera animation & FX state
    const currentCamPos = new THREE.Vector3(0, 12.2, 9.5);
    const currentLookAt = new THREE.Vector3(0, 0, 0.2);
    const targetCamPos = new THREE.Vector3(0, 12.2, 9.5);
    const targetLookAt = new THREE.Vector3(0, 0, 0.2);
    let shakeIntensity = 0;
    let fovPunch = 0;
    let cinemaAngle = 0;

    function triggerCameraSlam(power: number) {
      shakeIntensity = Math.max(shakeIntensity, power);
      fovPunch = Math.max(fovPunch, power * 4.5);
    }

    function rebuildOpponentMiniHands(pub: RondaPublicViewData, mySeat: number) {
      while (opponentHandsGroup.children.length > 0) {
        const child = opponentHandsGroup.children[0];
        opponentHandsGroup.remove(child);
        disposeObjectTree(child);
      }

      const totalSeats = pub.turnOrder.length;
      for (const pid of pub.turnOrder) {
        const p = pub.players[pid];
        if (!p || p.seatIndex === mySeat || p.handCount <= 0) continue;

        const slot = getRelativeSeatSlot(p.seatIndex, mySeat, totalSeats);
        const seatGroup = new THREE.Group();
        const isActive = pub.activePlayerId === pid;

        const count = Math.min(3, p.handCount);
        for (let i = 0; i < count; i++) {
          const offset = i - (count - 1) / 2;
          const cardGeo = new THREE.BoxGeometry(0.92, 0.025, 1.38);
          const cardMat = new THREE.MeshStandardMaterial({
            map: backTexture,
            roughness: 0.35,
            emissive: isActive ? new THREE.Color(p.colorHex) : new THREE.Color("#000000"),
            emissiveIntensity: isActive ? 0.22 : 0,
          });
          const m = new THREE.Mesh(cardGeo, cardMat);
          m.position.set(offset * 0.62, 0.28 + Math.abs(offset) * -0.02, 0);
          m.rotation.x = 0.55;
          m.rotation.z = -offset * 0.14;
          seatGroup.add(m);
        }

        if (slot === "north") {
          seatGroup.position.set(0, 0.2, -5.55);
          seatGroup.rotation.y = Math.PI;
        } else if (slot === "east") {
          seatGroup.position.set(5.45, 0.2, -0.3);
          seatGroup.rotation.y = -Math.PI / 2;
        } else if (slot === "west") {
          seatGroup.position.set(-5.45, 0.2, -0.3);
          seatGroup.rotation.y = Math.PI / 2;
        }
        opponentHandsGroup.add(seatGroup);
      }
    }

    function syncSceneToState() {
      const { publicData: pub, localSeatIndex: mySeat } = propsRef.current;
      const isPortrait = container!.clientWidth / Math.max(1, container!.clientHeight) < 0.85;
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

      // 4. Dramatic callout shockwave (Ronda / Tringa / Cards Bonus)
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

      // 6. Rebuild opponent mini-hands
      rebuildOpponentMiniHands(pub, mySeat);
    }

    syncTriggerRef.current = syncSceneToState;
    syncSceneToState();

    // Pointer interaction for tapping glowing capturable cards directly on the 3D table
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 196) return; // dragged, not tapped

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

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);

    // ResizeObserver for seamless mobile portrait / landscape adaptation
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      syncSceneToState();
    });
    resizeObserver.observe(container);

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
        cameraPreset: preset,
        highlightedTableCardIds: hiIds,
        capturableTableCardIds: capIds,
      } = propsRef.current;

      // 1. Update camera target based on preset & mobile portrait aspect
      const currentAspect = container.clientWidth / Math.max(1, container.clientHeight);
      const isPortrait = currentAspect < 0.85;
      const portraitZoom = isPortrait
        ? Math.min(1.52, 0.92 / Math.max(0.45, currentAspect))
        : 1.0;

      if (preset === "top") {
        targetCamPos.set(0, 14.5 * portraitZoom, 1.35 * portraitZoom);
        targetLookAt.set(0, 0, isPortrait ? 1.15 : 0.15);
      } else if (preset === "cinema") {
        cinemaAngle += dt * 0.24;
        const radius = 10.6 * portraitZoom;
        targetCamPos.set(
          Math.sin(cinemaAngle) * radius * 0.72,
          9.6 * portraitZoom,
          Math.cos(cinemaAngle) * radius * 0.85 + 2.0
        );
        targetLookAt.set(0, 0.1, isPortrait ? 0.75 : -0.1);
      } else {
        // Default "3d" Moroccan Café Table view — cleanly framed above the mobile thumb hand fan!
        targetCamPos.set(0, 11.4 * portraitZoom, 8.6 * portraitZoom);
        targetLookAt.set(0, 0, isPortrait ? 1.15 : 0.25);
      }

      const damp = 1 - Math.exp(-5.8 * dt);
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

      const desiredFov = (isPortrait ? 48 : 42) - fovPunch;
      if (Math.abs(camera.fov - desiredFov) > 0.05) {
        camera.fov = desiredFov;
        camera.updateProjectionMatrix();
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

      // 4. Animate rising Moroccan mint-tea steam wisps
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
        mat.opacity = Math.sin(cycle * Math.PI) * 0.25;
      }

      // 5. Update shockwave & golden spark FX
      fxSystem.update(dt);

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      syncTriggerRef.current = null;

      fxSystem.dispose();
      // tableGroup exclusively owns its procedural marble+felt texture
      disposeObjectTree(tableGroup, true);
      // Shared backTexture & frontTextureMap are disposed explicitly below
      disposeObjectTree(teaSet.group, false);
      disposeObjectTree(deckGroup, false);
      disposeObjectTree(pileA.group, false);
      disposeObjectTree(pileB.group, false);
      disposeObjectTree(tableCardsGroup, false);
      disposeObjectTree(flyingCardsGroup, false);
      disposeObjectTree(opponentHandsGroup, false);

      backTexture.dispose();
      for (const tex of frontTextureMap.values()) {
        tex.dispose();
      }
      frontTextureMap.clear();
      envMap.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full h-full relative select-none touch-none"
      aria-label="طاولة روندا رويال 3D"
    />
  );
}
