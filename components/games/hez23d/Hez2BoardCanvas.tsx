"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  CartaCard,
  Hez2PublicViewData,
  SUIT_META,
} from "@/games/hez23d/types";
import {
  buildCartaCardMesh,
  buildMoroccanCafeOpponent,
  buildMoroccanCafeTable,
  buildMoroccanFanousLantern,
  buildMoroccanTeaSet,
  CartaMeshHandle,
  createCafeEnvMap,
  createCartaBackTexture,
  createCartaTexture,
  createHez2FxSystem,
  disposeObjectTree,
  getCartaCardDataUrl,
  MoroccanOpponentHandle,
  OpponentMood,
} from "./hez2Art";

export type Hez2CameraPreset = "table" | "eyes" | "top";

export interface Hez2EmoteSignal {
  seq: number;
  emoji: string;
}

export interface Hez2BoardCanvasProps {
  publicData: Hez2PublicViewData;
  localSeatIndex: number;
  cameraPreset: Hez2CameraPreset;
  isMyTurn: boolean;
  mustDrawHighlight: boolean;
  emoteSignal?: Hez2EmoteSignal | null;
  onDeckClick?: () => void;
}

type SeatSlot = "south" | "east" | "north" | "west";

const DISCARD_POS = new THREE.Vector3(0.45, 0.04, -0.35);
const DECK_POS = new THREE.Vector3(-2.15, 0.04, -0.35);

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
  faceDown: boolean;
  onLand?: () => void;
  landed: boolean;
}

interface OpponentSeatEntry {
  playerId: string;
  slot: SeatSlot;
  seatIndex: number;
  handle: MoroccanOpponentHandle;
  fanGroup: THREE.Group;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  lastHandCount: number;
}

function getRelativeSeatSlot(
  seatIndex: number,
  localSeatIndex: number,
  totalSeats: number
): SeatSlot {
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

function getSeatThrowOrigin(slot: SeatSlot): THREE.Vector3 {
  switch (slot) {
    case "south":
      return new THREE.Vector3(0, 1.55, 5.6);
    case "north":
      return new THREE.Vector3(0, 1.4, -4.3);
    case "east":
      return new THREE.Vector3(4.3, 1.4, -0.3);
    case "west":
      return new THREE.Vector3(-4.3, 1.4, -0.3);
  }
}

function getCameraGoal(
  preset: Hez2CameraPreset,
  aspect: number
): { pos: THREE.Vector3; lookAt: THREE.Vector3; fov: number } {
  const isPortrait = aspect < 0.85;
  const isTablet = aspect >= 0.85 && aspect < 1.25;

  if (preset === "eyes") {
    // First-person Moroccan Café Staredown POV — look straight into opponents' eyes across the tea & cards!
    if (isPortrait) {
      return {
        pos: new THREE.Vector3(0, 3.6, 8.2),
        lookAt: new THREE.Vector3(0, 1.65, -4.2),
        fov: 48,
      };
    }
    return {
      pos: new THREE.Vector3(0, 3.15, 6.8),
      lookAt: new THREE.Vector3(0, 1.6, -4.4),
      fov: 44,
    };
  }

  if (preset === "top") {
    if (isPortrait) {
      return {
        pos: new THREE.Vector3(0, 19.2, 2.2),
        lookAt: new THREE.Vector3(0, 0, 1.15),
        fov: 48,
      };
    }
    return {
      pos: new THREE.Vector3(0, 13.6, 1.6),
      lookAt: new THREE.Vector3(0, 0, 0.35),
      fov: 44,
    };
  }

  // Default "table" preset — frames BOTH the full Moroccan café table + cards AND the seated opponents across from you,
  // cleanly ABOVE the bottom hand fan with ZERO scrolling and ZERO zooming out!
  if (isPortrait) {
    return {
      pos: new THREE.Vector3(0, 13.8, 13.6),
      lookAt: new THREE.Vector3(0, 0.25, 0.85),
      fov: 48,
    };
  }
  if (isTablet) {
    return {
      pos: new THREE.Vector3(0, 10.8, 10.8),
      lookAt: new THREE.Vector3(0, 0.3, 0.45),
      fov: 44,
    };
  }
  return {
    pos: new THREE.Vector3(0, 8.9, 10.2),
    lookAt: new THREE.Vector3(0, 0.35, 0.15),
    fov: 42,
  };
}

export function Hez2BoardCanvas({
  publicData,
  localSeatIndex,
  cameraPreset,
  isMyTurn,
  mustDrawHighlight,
  emoteSignal,
  onDeckClick,
}: Hez2BoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const propsRef = useRef({
    publicData,
    localSeatIndex,
    cameraPreset,
    isMyTurn,
    mustDrawHighlight,
    emoteSignal,
    onDeckClick,
  });
  propsRef.current = {
    publicData,
    localSeatIndex,
    cameraPreset,
    isMyTurn,
    mustDrawHighlight,
    emoteSignal,
    onDeckClick,
  };

  const syncTriggerRef = useRef<(() => void) | null>(null);
  const moodOverrideRef = useRef<{
    moodByPlayer: Record<string, OpponentMood>;
    expiresAt: number;
  }>({ moodByPlayer: {}, expiresAt: 0 });
  const lastEmoteSeqRef = useRef<number>(0);

  useEffect(() => {
    syncTriggerRef.current?.();
  }, [
    publicData?.topCard?.id,
    publicData?.discardCount,
    publicData?.deckCount,
    publicData?.activeSuit,
    publicData?.pendingDraw,
    publicData?.lastPlay?.seq,
    publicData?.activePlayerId,
    publicData?.turnOrder,
    localSeatIndex,
  ]);

  // React to local player's café emotes (opponents stare/react back immediately!)
  useEffect(() => {
    if (!emoteSignal || emoteSignal.seq <= lastEmoteSeqRef.current) return;
    lastEmoteSeqRef.current = emoteSignal.seq;
    const pub = propsRef.current.publicData;
    if (!pub) return;

    const reactionMood: OpponentMood =
      emoteSignal.emoji === "🔥" || emoteSignal.emoji === "😈"
        ? "SHOCKED"
        : "STAREDOWN";
    const overrides: Record<string, OpponentMood> = {};
    for (const pid of pub.turnOrder) {
      overrides[pid] = reactionMood;
    }
    moodOverrideRef.current = {
      moodByPlayer: overrides,
      expiresAt: performance.now() + 2200,
    };
  }, [emoteSignal]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const getSize = () => ({
      width: Math.max(
        280,
        container.clientWidth ||
          (typeof window !== "undefined" ? window.innerWidth : 390)
      ),
      height: Math.max(
        280,
        container.clientHeight ||
          (typeof window !== "undefined" ? window.innerHeight : 780)
      ),
    });

    const initial = getSize();
    const initialAspect = initial.width / initial.height;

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
    scene.background = new THREE.Color("#1a100a");
    scene.fog = new THREE.FogExp2("#1a100a", 0.016);

    const initGoal = getCameraGoal(propsRef.current.cameraPreset, initialAspect);
    const camera = new THREE.PerspectiveCamera(
      initGoal.fov,
      initialAspect,
      0.1,
      100
    );
    camera.position.copy(initGoal.pos);
    camera.lookAt(initGoal.lookAt);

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

    const handleContextLost = (e: Event) => {
      e.preventDefault();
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

    // Warm Moroccan Café Pendant & Lantern Lighting
    const hemi = new THREE.HemisphereLight("#ffefd5", "#1c2e26", 0.95);
    scene.add(hemi);

    const ambient = new THREE.AmbientLight("#ffefd5", 0.6);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight("#fff3d6", 1.9);
    keyLight.position.set(4.2, 13.5, 6.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 32;
    keyLight.shadow.camera.left = -9;
    keyLight.shadow.camera.right = 9;
    keyLight.shadow.camera.top = 9;
    keyLight.shadow.camera.bottom = -9;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    // Soft Rim Light behind opponents for Liar's Bar / Poker Club café drama
    const rimLight = new THREE.PointLight("#fbbf24", 2.0, 20, 1.4);
    rimLight.position.set(0, 5.2, -7.8);
    scene.add(rimLight);

    // Authentic Moroccan Café Table + Active Suit Hologram Ring
    const tableHandle = buildMoroccanCafeTable();
    scene.add(tableHandle.group);

    // Steaming Moroccan Brass Tea Service (Siniya + Berrad + 2 Atay Glasses)
    const teaSet = buildMoroccanTeaSet();
    teaSet.group.position.set(3.25, 0.02, -2.55);
    teaSet.group.rotation.y = -0.55;
    teaSet.group.scale.setScalar(0.9);
    scene.add(teaSet.group);

    // Pierced-brass Moroccan Fanous Lanterns flanking back corners
    const lanternLeft = buildMoroccanFanousLantern(0.4);
    lanternLeft.group.position.set(-3.75, 0.02, -3.45);
    lanternLeft.group.scale.setScalar(0.86);
    scene.add(lanternLeft.group);

    const lanternRight = buildMoroccanFanousLantern(2.2);
    lanternRight.group.position.set(3.8, 0.02, -3.45);
    lanternRight.group.scale.setScalar(0.86);
    scene.add(lanternRight.group);

    // Card texture caches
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

    // Interactive 3D Draw Deck Stack
    const deckGroup = new THREE.Group();
    deckGroup.position.copy(DECK_POS);
    deckGroup.rotation.y = 0.08;

    const deckSideMat = new THREE.MeshStandardMaterial({
      color: "#f5ebd6",
      roughness: 0.45,
    });
    const deckTopMat = new THREE.MeshStandardMaterial({
      map: backTexture,
      roughness: 0.34,
    });
    const deckMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.62, 2.12),
      [deckSideMat, deckSideMat, deckTopMat, deckTopMat, deckSideMat, deckSideMat]
    );
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    deckMesh.name = "HEZ2_DRAW_DECK";
    deckGroup.add(deckMesh);

    const deckHighlightMat = new THREE.MeshBasicMaterial({
      color: "#10b981",
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    const deckHighlightRing = new THREE.Mesh(
      new THREE.RingGeometry(1.22, 1.46, 36),
      deckHighlightMat
    );
    deckHighlightRing.rotation.x = -Math.PI / 2;
    deckHighlightRing.position.y = -0.01;
    deckGroup.add(deckHighlightRing);
    scene.add(deckGroup);

    // Dynamic groups
    const discardGroup = new THREE.Group();
    scene.add(discardGroup);

    const flyingGroup = new THREE.Group();
    scene.add(flyingGroup);

    const opponentsGroup = new THREE.Group();
    scene.add(opponentsGroup);

    const fxSystem = createHez2FxSystem(scene);

    // Persistent seated 3D Moroccan Café Opponents map (keyed by playerId)
    const opponentEntries = new Map<string, OpponentSeatEntry>();
    const cardFanGeo = new THREE.BoxGeometry(0.68, 1.0, 0.022);
    const cardFanMats = [
      deckSideMat,
      deckSideMat,
      deckSideMat,
      deckSideMat,
      deckTopMat,
      deckTopMat,
    ];

    const rebuildOpponentCardFan = (entry: OpponentSeatEntry, handCount: number) => {
      while (entry.fanGroup.children.length > 0) {
        entry.fanGroup.remove(entry.fanGroup.children[0]);
      }
      const count = Math.min(10, Math.max(0, handCount));
      for (let i = 0; i < count; i++) {
        const spread = count > 1 ? i - (count - 1) / 2 : 0;
        const m = new THREE.Mesh(cardFanGeo, cardFanMats);
        m.position.set(spread * 0.21, Math.abs(spread) * -0.018, i * 0.012);
        m.rotation.z = -spread * 0.09;
        m.rotation.x = -0.18;
        m.castShadow = true;
        entry.fanGroup.add(m);
      }
      entry.lastHandCount = handCount;
    };

    const syncOpponents = (pub: Hez2PublicViewData, mySeat: number) => {
      const totalSeats = pub.turnOrder.length;
      const validIds = new Set<string>();

      let personaCounter = 0;
      for (const pid of pub.turnOrder) {
        const p = pub.players[pid];
        if (!p) continue;
        const slot = getRelativeSeatSlot(p.seatIndex, mySeat, totalSeats);
        if (slot === "south") continue;
        validIds.add(pid);

        let entry = opponentEntries.get(pid);
        if (!entry || entry.slot !== slot) {
          if (entry) {
            opponentsGroup.remove(entry.handle.group);
            disposeObjectTree(entry.handle.group);
            opponentEntries.delete(pid);
          }

          const handle = buildMoroccanCafeOpponent(personaCounter, p.colorHex);
          if (slot === "north") {
            handle.group.position.set(0, 0.05, -5.05);
            handle.group.rotation.y = 0;
          } else if (slot === "west") {
            handle.group.position.set(-5.05, 0.05, -0.45);
            handle.group.rotation.y = Math.PI / 2;
          } else {
            handle.group.position.set(5.05, 0.05, -0.45);
            handle.group.rotation.y = -Math.PI / 2;
          }

          const fanGroup = new THREE.Group();
          handle.cardAnchor.add(fanGroup);

          const haloMat = new THREE.MeshBasicMaterial({
            color: "#fbbf24",
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
          });
          const haloMesh = new THREE.Mesh(
            new THREE.RingGeometry(0.92, 1.18, 28),
            haloMat
          );
          haloMesh.rotation.x = -Math.PI / 2;
          haloMesh.position.set(0, 0.02, 0.95);
          handle.group.add(haloMesh);

          opponentsGroup.add(handle.group);
          entry = {
            playerId: pid,
            slot,
            seatIndex: p.seatIndex,
            handle,
            fanGroup,
            haloMesh,
            haloMat,
            lastHandCount: -1,
          };
          opponentEntries.set(pid, entry);
        }

        personaCounter += 1;
        if (entry.lastHandCount !== p.handCount) {
          rebuildOpponentCardFan(entry, p.handCount);
        }
      }

      // Cleanup removed opponents if seats changed
      opponentEntries.forEach((entry, pid) => {
        if (!validIds.has(pid)) {
          opponentsGroup.remove(entry.handle.group);
          disposeObjectTree(entry.handle.group);
          opponentEntries.delete(pid);
        }
      });
    };

    // Animation & camera shake state
    const flyingAnims: FlyingCardAnim[] = [];
    let lastProcessedPlaySeq = propsRef.current.publicData.lastPlay?.seq ?? 0;
    let shakeIntensity = 0;
    const currentCamPos = initGoal.pos.clone();
    const currentLookAt = initGoal.lookAt.clone();
    const currentSuitColor = new THREE.Color(
      SUIT_META[propsRef.current.publicData.activeSuit]?.glowHex ?? "#fbbf24"
    );

    const rebuildDiscardPile = (preview: CartaCard[]) => {
      while (discardGroup.children.length > 0) {
        const child = discardGroup.children[0];
        discardGroup.remove(child);
        disposeObjectTree(child);
      }

      preview.forEach((card, idx) => {
        const handle = buildCartaCardMesh(
          getFrontTexture(card),
          backTexture,
          1.52,
          2.28
        );
        const isTop = idx === preview.length - 1;
        const seedHash =
          card.rank * 31 + card.suit.charCodeAt(0) * 13 + idx * 7;
        const rotY = isTop ? 0.02 : ((seedHash % 11) - 5) * 0.075;
        const offsetX = isTop ? 0 : ((seedHash % 7) - 3) * 0.045;
        const offsetZ = isTop ? 0 : (((seedHash >> 2) % 7) - 3) * 0.045;

        handle.group.position.set(
          DISCARD_POS.x + offsetX,
          DISCARD_POS.y + idx * 0.036,
          DISCARD_POS.z + offsetZ
        );
        handle.group.rotation.y = rotY;
        discardGroup.add(handle.group);
      });
    };

    const syncSceneToState = () => {
      const { publicData: pub, localSeatIndex: mySeat } = propsRef.current;
      if (!pub || !pub.topCard) return;

      const deckRatio = Math.max(0.08, Math.min(1, pub.deckCount / 28));
      deckMesh.visible = pub.deckCount > 0;
      deckMesh.scale.y = deckRatio;
      deckMesh.position.y = (0.62 * deckRatio) / 2;

      syncOpponents(pub, mySeat);

      const lp = pub.lastPlay;
      if (lp && lp.seq > lastProcessedPlaySeq) {
        lastProcessedPlaySeq = lp.seq;
        const slot = getRelativeSeatSlot(
          lp.seatIndex,
          mySeat,
          pub.turnOrder.length
        );
        const seatOrigin = getSeatThrowOrigin(slot);

        // Trigger expressive opponent facial mood reactions on dramatic plays!
        if (lp.kind === "PLAY" && lp.card) {
          const r = lp.card.rank;
          const overrides: Record<string, OpponentMood> = {};
          if (r === 2) {
            overrides[lp.playerId] = "SMUG";
            overrides[pub.activePlayerId] = "SHOCKED";
          } else if (r === 1 && lp.skippedPlayerId) {
            overrides[lp.playerId] = "SMUG";
            overrides[lp.skippedPlayerId] = "SHOCKED";
          } else if (r === 7 || r === 10 || r === 12) {
            overrides[lp.playerId] = "SMUG";
          }
          if (Object.keys(overrides).length > 0) {
            moodOverrideRef.current = {
              moodByPlayer: overrides,
              expiresAt: performance.now() + 2100,
            };
          }

          const underCards = pub.discardPreview.slice(0, -1);
          rebuildDiscardPile(underCards);

          const card = lp.card;
          const handle = buildCartaCardMesh(
            getFrontTexture(card),
            backTexture,
            1.52,
            2.28
          );
          handle.group.position.copy(seatOrigin);
          flyingGroup.add(handle.group);

          const isSpecial2 = card.rank === 2;
          const isSpecial1 = card.rank === 1;
          const isSpecial7 = card.rank === 7;
          const isNarPower =
            pub.settings.gameStyle === "NAR_CHAOS" &&
            (card.rank === 10 || card.rank === 12);

          const targetY =
            DISCARD_POS.y + Math.max(0, pub.discardPreview.length - 1) * 0.036;

          flyingAnims.push({
            handle,
            startPos: seatOrigin.clone(),
            endPos: new THREE.Vector3(DISCARD_POS.x, targetY, DISCARD_POS.z),
            peakY: isSpecial2 || isSpecial7 || isNarPower ? 3.3 : 2.25,
            startRotY:
              slot === "west" ? Math.PI / 2 : slot === "east" ? -Math.PI / 2 : 0.4,
            endRotY: 0.02,
            age: 0,
            duration: 0.34,
            delay: 0,
            faceDown: false,
            landed: false,
            onLand: () => {
              rebuildDiscardPile(propsRef.current.publicData.discardPreview);
              if (isSpecial2) {
                shakeIntensity = Math.min(0.42, 0.22 + pub.pendingDraw * 0.04);
                fxSystem.spawnShockwave(DISCARD_POS, "#ef4444", 5.2);
                fxSystem.spawnShockwave(DISCARD_POS, "#fbbf24", 3.6);
                fxSystem.spawnSparks(DISCARD_POS, "#fb923c", 22);
              } else if (isSpecial1) {
                shakeIntensity = 0.2;
                fxSystem.spawnShockwave(DISCARD_POS, "#38bdf8", 4.4);
                fxSystem.spawnSparks(DISCARD_POS, "#7dd3fc", 16);
              } else if (isSpecial7) {
                shakeIntensity = 0.24;
                const chosenHex =
                  SUIT_META[lp.chosenSuit ?? pub.activeSuit]?.glowHex ?? "#fbbf24";
                fxSystem.spawnShockwave(DISCARD_POS, chosenHex, 5.4);
                fxSystem.spawnSparks(DISCARD_POS, chosenHex, 20);
              } else if (isNarPower) {
                shakeIntensity = 0.22;
                const fxHex = card.rank === 10 ? "#c084fc" : "#fbbf24";
                fxSystem.spawnShockwave(DISCARD_POS, fxHex, 4.8);
                fxSystem.spawnSparks(DISCARD_POS, fxHex, 18);
              } else {
                shakeIntensity = 0.08;
                fxSystem.spawnShockwave(
                  DISCARD_POS,
                  SUIT_META[card.suit].glowHex,
                  2.4
                );
              }
            },
          });
        } else if (lp.kind === "DRAW") {
          if ((lp.drawnCount ?? 1) >= 2) {
            moodOverrideRef.current = {
              moodByPlayer: { [lp.playerId]: "SHOCKED" },
              expiresAt: performance.now() + 2000,
            };
          }
          rebuildDiscardPile(pub.discardPreview);
          const count = Math.min(6, Math.max(1, lp.drawnCount ?? 1));
          for (let i = 0; i < count; i++) {
            const handle = buildCartaCardMesh(backTexture, backTexture, 1.38, 2.04);
            const startP = new THREE.Vector3(
              DECK_POS.x,
              DECK_POS.y + 0.45,
              DECK_POS.z
            );
            handle.group.position.copy(startP);
            handle.group.rotation.z = Math.PI;
            flyingGroup.add(handle.group);

            flyingAnims.push({
              handle,
              startPos: startP,
              endPos: seatOrigin.clone(),
              peakY: 2.3 + i * 0.22,
              startRotY: 0.08,
              endRotY: 0,
              age: 0,
              duration: 0.34,
              delay: i * 0.065,
              faceDown: true,
              landed: false,
            });
          }
          if (count >= 2) {
            fxSystem.spawnShockwave(DECK_POS, "#f43f5e", 3.2);
          }
        }
      } else {
        rebuildDiscardPile(pub.discardPreview);
      }
    };

    syncTriggerRef.current = syncSceneToState;
    syncSceneToState();

    // Pointer raycasting for 1-tap Draw Deck interaction
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (ev: PointerEvent) => {
      if (!propsRef.current.isMyTurn || !propsRef.current.onDeckClick) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([deckMesh, deckHighlightRing], false);
      if (hits.length > 0) {
        propsRef.current.onDeckClick();
      }
    };
    renderer.domElement.addEventListener("pointerdown", handlePointerDown);

    // ResizeObserver for instant responsive mobile/desktop framing
    let currentAspect = initialAspect;
    const handleResize = () => {
      const sz = getSize();
      currentAspect = sz.width / sz.height;
      camera.aspect = currentAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(sz.width, sz.height);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Main Render Loop
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const nowMs = performance.now();

      const {
        publicData: pub,
        cameraPreset: preset,
        isMyTurn: myTurn,
        mustDrawHighlight: mustDraw,
      } = propsRef.current;

      const isStaredown = preset === "eyes";

      // Smoothly interpolate camera toward aspect-aware preset goal (+ gentle breathing head-bob in Staredown!)
      const goal = getCameraGoal(preset, currentAspect);
      if (Math.abs(camera.fov - goal.fov) > 0.05) {
        camera.fov += (goal.fov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }
      currentCamPos.lerp(goal.pos, Math.min(1, dt * 5.2));
      currentLookAt.lerp(goal.lookAt, Math.min(1, dt * 5.2));

      const headBobY = isStaredown ? Math.sin(elapsed * 1.9) * 0.055 : 0;
      const headBobX = isStaredown ? Math.cos(elapsed * 1.1) * 0.04 : 0;

      if (shakeIntensity > 0.002) {
        const sx = (Math.random() - 0.5) * shakeIntensity;
        const sy = (Math.random() - 0.5) * shakeIntensity * 0.7;
        camera.position.set(
          currentCamPos.x + sx + headBobX,
          currentCamPos.y + sy + headBobY,
          currentCamPos.z
        );
        shakeIntensity *= Math.pow(0.03, dt);
      } else {
        camera.position.set(
          currentCamPos.x + headBobX,
          currentCamPos.y + headBobY,
          currentCamPos.z
        );
      }
      camera.lookAt(currentLookAt);

      // Animate Expressive 3D Moroccan Café Opponents + Live Eye Tracking!
      const hasOverride = nowMs < moodOverrideRef.current.expiresAt;
      const activeId = pub?.activePlayerId;
      const isDangerHez = (pub?.pendingDraw ?? 0) > 0;

      opponentEntries.forEach((entry) => {
        const isTurn = activeId === entry.playerId && pub?.phase === "PLAYING";
        let mood: OpponentMood = "IDLE";
        if (hasOverride && moodOverrideRef.current.moodByPlayer[entry.playerId]) {
          mood = moodOverrideRef.current.moodByPlayer[entry.playerId];
        } else if (isStaredown) {
          mood = "STAREDOWN";
        } else if (isTurn && isDangerHez) {
          mood = "SHOCKED";
        } else if (isTurn) {
          mood = "THINKING";
        }

        // Opponents lock eyes directly onto YOUR camera in Staredown POV (or when shocked/smug),
        // and glance at the center discard pile during active table play!
        const lookTarget =
          isStaredown || mood === "STAREDOWN" || mood === "SMUG" || mood === "SHOCKED"
            ? camera.position
            : DISCARD_POS;

        entry.handle.update(elapsed, dt, {
          mood,
          isMyTurn: isTurn,
          lookTargetWorld: lookTarget,
          isStaredown,
        });

        // Active-turn spotlight halo beneath opponent's table edge
        if (isTurn) {
          entry.haloMat.color.set(isDangerHez ? "#ef4444" : "#fbbf24");
          entry.haloMat.opacity = 0.45 + 0.3 * Math.sin(elapsed * 5);
        } else {
          entry.haloMat.opacity = 0;
        }
      });

      // Update Glowing Active Suit Hologram Ring around Discard Pile
      const targetHex = isDangerHez
        ? "#ef4444"
        : SUIT_META[pub?.activeSuit ?? "dheb"]?.glowHex ?? "#fbbf24";
      currentSuitColor.lerp(new THREE.Color(targetHex), Math.min(1, dt * 7));

      tableHandle.suitRingMat.color.copy(currentSuitColor);
      tableHandle.outerPulseMat.color.copy(currentSuitColor);
      tableHandle.suitGlowLight.color.copy(currentSuitColor);

      const pulseSpeed = isDangerHez ? 7.5 : 2.6;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * pulseSpeed);
      tableHandle.suitRingMat.opacity = 0.62 + pulse * 0.32;
      tableHandle.outerPulseMat.opacity = 0.16 + pulse * 0.28;
      const ringScale = 1 + pulse * (isDangerHez ? 0.14 : 0.05);
      tableHandle.outerPulseRing.scale.set(ringScale, ringScale, 1);
      tableHandle.suitGlowLight.intensity = isDangerHez
        ? 2.4 + pulse * 1.4
        : 1.5 + pulse * 0.6;

      // Update Draw Deck Interactive Highlight Ring
      if (myTurn && mustDraw) {
        const drawPulse = 0.5 + 0.5 * Math.sin(elapsed * 6.2);
        deckHighlightMat.color.set(isDangerHez ? "#ef4444" : "#34d399");
        deckHighlightMat.opacity = 0.45 + drawPulse * 0.45;
        const ds = 1 + drawPulse * 0.12;
        deckHighlightRing.scale.set(ds, ds, 1);
      } else if (myTurn) {
        deckHighlightMat.color.set("#fbbf24");
        deckHighlightMat.opacity = 0.2;
        deckHighlightRing.scale.set(1, 1, 1);
      } else {
        deckHighlightMat.opacity = 0;
      }

      teaSet.update(elapsed);
      lanternLeft.update(elapsed);
      lanternRight.update(elapsed);

      // Animate parabolic flying cards
      for (let i = flyingAnims.length - 1; i >= 0; i--) {
        const anim = flyingAnims[i];
        anim.age += dt;
        if (anim.age < anim.delay) continue;
        const t = Math.min(1, (anim.age - anim.delay) / anim.duration);
        const ease = 1 - Math.pow(1 - t, 3);

        anim.handle.group.position.lerpVectors(anim.startPos, anim.endPos, ease);
        anim.handle.group.position.y += Math.sin(t * Math.PI) * anim.peakY;
        anim.handle.group.rotation.y =
          anim.startRotY + (anim.endRotY - anim.startRotY) * ease;
        if (!anim.faceDown) {
          anim.handle.group.rotation.x = Math.sin(t * Math.PI) * 0.42;
        }

        if (t >= 1) {
          if (!anim.landed) {
            anim.landed = true;
            anim.onLand?.();
          }
          flyingGroup.remove(anim.handle.group);
          disposeObjectTree(anim.handle.group);
          flyingAnims.splice(i, 1);
        }
      }

      fxSystem.update(dt);
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener(
        "webglcontextlost",
        handleContextLost
      );
      syncTriggerRef.current = null;
      cardFanGeo.dispose();
      fxSystem.dispose();
      backTexture.dispose();
      frontTextureMap.forEach((tex) => tex.dispose());
      frontTextureMap.clear();
      envMap?.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    const suitMeta = SUIT_META[publicData?.activeSuit ?? "dheb"];
    const topUrl = publicData?.topCard
      ? getCartaCardDataUrl(publicData.topCard.suit, publicData.topCard.rank)
      : "";
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-4 px-4 pb-32 text-center">
        <div
          className="px-4 py-1.5 rounded-full text-sm font-black border"
          style={{
            borderColor: suitMeta.glowHex,
            background: suitMeta.bgTint,
          }}
        >
          اللون الحالي: {suitMeta.emoji} {suitMeta.nameAr}
        </div>
        <div className="flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={onDeckClick}
            className="w-24 h-36 rounded-xl bg-gradient-to-br from-red-800 to-red-950 border-2 border-amber-400 shadow-2xl flex flex-col items-center justify-center text-amber-200 font-black"
          >
            <span className="text-2xl">🃏</span>
            <span className="text-xs mt-1">{publicData?.deckCount ?? 0}</span>
          </button>
          {topUrl && (
            <img
              src={topUrl}
              alt="Top card"
              className="w-28 h-42 rounded-xl shadow-2xl border-2 border-amber-300"
            />
          )}
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className="w-full h-full" />;
}
