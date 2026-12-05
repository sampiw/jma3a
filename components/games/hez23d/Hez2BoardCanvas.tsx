"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  CartaCard,
  Hez2PublicViewData,
  SUIT_META,
} from "@/games/hez23d/types";
import {
  CafeCameraPreset,
  CafeOpponentConfig,
  CafePovCameraRig,
  CafeReactionKind,
  createMoroccanCafeStage,
  MoroccanCafeStageHandle,
} from "@/components/games/shared/MoroccanCafeStage";
import {
  buildCartaCardMesh,
  CartaMeshHandle,
  createCartaBackTexture,
  createCartaTexture,
  createHez2FxSystem,
  disposeObjectTree,
  getCartaCardDataUrl,
} from "./hez2Art";
import { hez2Sound } from "./soundFx";

export type Hez2CameraPreset = CafeCameraPreset;

export type Hez2EmoteKind = "stare" | "atay" | "slam" | "nari";

export interface Hez2EmoteSignal {
  seq: number;
  kind: Hez2EmoteKind;
}

export interface Hez2SpeechBubbleInfo {
  playerId: string;
  speakerName: string;
  textAr: string;
  accentHex: string;
  expiresAt: number;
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

const DISCARD_POS = new THREE.Vector3(0.45, 0.03, -0.25);
const DECK_POS = new THREE.Vector3(-1.95, 0.03, -0.25);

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
      return new THREE.Vector3(0, 1.55, 5.2);
    case "north":
      return new THREE.Vector3(0, 1.65, -4.6);
    case "east":
      return new THREE.Vector3(4.6, 1.65, -0.2);
    case "west":
      return new THREE.Vector3(-4.6, 1.65, -0.2);
  }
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
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const bubbleSpeakerRef = useRef<HTMLDivElement | null>(null);
  const bubbleTextRef = useRef<HTMLDivElement | null>(null);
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
  const stageRef = useRef<MoroccanCafeStageHandle | null>(null);
  const rigRef = useRef<CafePovCameraRig | null>(null);
  const activeBubbleRef = useRef<Hez2SpeechBubbleInfo | null>(null);
  const lastEmoteSeqRef = useRef<number>(0);

  const showComicBubble = (
    playerId: string,
    speakerName: string,
    textAr: string,
    accentHex = "#fbbf24",
    durationMs = 2400
  ) => {
    activeBubbleRef.current = {
      playerId,
      speakerName,
      textAr,
      accentHex,
      expiresAt: performance.now() + durationMs,
    };
    if (bubbleSpeakerRef.current) {
      bubbleSpeakerRef.current.textContent = speakerName;
    }
    if (bubbleTextRef.current) {
      bubbleTextRef.current.textContent = textAr;
    }
  };

  // Sync camera preset changes cleanly into CafePovCameraRig
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.setPreset(cameraPreset);
    if (cameraPreset === "staredown" && stageRef.current) {
      const opps = stageRef.current.getAllOpponents();
      const primary = opps[0];
      if (primary) {
        const res = stageRef.current.triggerReaction(primary.playerId, "STAREDOWN");
        if (res) {
          showComicBubble(
            primary.playerId,
            res.archetype.nameAr,
            res.text,
            "#fbbf24",
            2500
          );
        }
      }
    }
  }, [cameraPreset]);

  // Sync state updates cleanly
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
    publicData?.phase,
    publicData?.winnerPlayerId,
    publicData?.turnOrder,
    localSeatIndex,
  ]);

  // Handle Interactive Café Emotes from HUD!
  useEffect(() => {
    if (!emoteSignal || emoteSignal.seq <= lastEmoteSeqRef.current) return;
    lastEmoteSeqRef.current = emoteSignal.seq;
    const stage = stageRef.current;
    const rig = rigRef.current;
    if (!stage || !rig) return;

    const opps = stage.getAllOpponents();
    const target = opps[0];

    if (emoteSignal.kind === "stare") {
      if (target) {
        const res = stage.triggerReaction(target.playerId, "STAREDOWN");
        rig.focusOnOpponent(target.playerId, 1.95);
        if (res) {
          showComicBubble(
            target.playerId,
            res.archetype.nameAr,
            res.text,
            "#fbbf24",
            2400
          );
        }
      }
    } else if (emoteSignal.kind === "atay") {
      stage.rattleTeaService(0.55);
      hez2Sound.playTeaClink(0.75);
      if (target) {
        const res = stage.triggerReaction(target.playerId, "SIP_ATAY");
        rig.focusOnOpponent(target.playerId, 1.7);
        if (res) {
          showComicBubble(
            target.playerId,
            res.archetype.nameAr,
            res.text,
            "#34d399",
            2300
          );
        }
      }
    } else if (emoteSignal.kind === "slam") {
      stage.rattleTeaService(1.45);
      rig.triggerImpact(0.32, -5.5);
      hez2Sound.playCardSlam(1.45);
      hez2Sound.playTeaClink(1.3);
      stage.triggerReactionAll("SHOCK");
      if (target) {
        const res = stage.triggerReaction(target.playerId, "SHOCK");
        rig.focusOnOpponent(target.playerId, 1.45);
        if (res) {
          showComicBubble(
            target.playerId,
            res.archetype.nameAr,
            res.text,
            "#f97316",
            2300
          );
        }
      }
    } else if (emoteSignal.kind === "nari") {
      rig.triggerImpact(0.18, -3.5);
      if (target) {
        const res = stage.triggerReaction(target.playerId, "NERVOUS");
        rig.focusOnOpponent(target.playerId, 1.65);
        if (res) {
          showComicBubble(
            target.playerId,
            res.archetype.nameAr,
            res.text,
            "#ef4444",
            2300
          );
        }
      }
    }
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
    const camera = new THREE.PerspectiveCamera(48, initialAspect, 0.1, 100);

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

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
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

    // Mount AAA Shared Moroccan Midnight Café Theater (Crimson-Gold Octagonal Table!)
    const rig = new CafePovCameraRig({
      camera,
      aspect: initialAspect,
      initialPreset: propsRef.current.cameraPreset,
      tableShape: "octagonal",
    });
    rigRef.current = rig;

    const stage = createMoroccanCafeStage({
      scene,
      renderer,
      theme: "crimson_gold",
      tableShape: "octagonal",
      cardBackTexture: backTexture,
      onTableSlamImpact: (_pid, intensity) => {
        rig.triggerImpact(0.22 * intensity, -4.2);
        hez2Sound.playTeaClink(intensity);
      },
    });
    stageRef.current = stage;

    // Signature Hez 2 Glowing Active Suit Hologram Ring around the Center Discard Pile!
    const suitRingGroup = new THREE.Group();
    const suitRingMat = new THREE.MeshBasicMaterial({
      color: "#fbbf24",
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const suitRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.36, 1.58, 48),
      suitRingMat
    );
    suitRingMesh.rotation.x = -Math.PI / 2;
    suitRingMesh.position.set(DISCARD_POS.x, 0.022, DISCARD_POS.z);
    suitRingGroup.add(suitRingMesh);

    const outerPulseMat = new THREE.MeshBasicMaterial({
      color: "#fbbf24",
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
    });
    const outerPulseRing = new THREE.Mesh(
      new THREE.RingGeometry(1.64, 1.84, 48),
      outerPulseMat
    );
    outerPulseRing.rotation.x = -Math.PI / 2;
    outerPulseRing.position.set(DISCARD_POS.x, 0.02, DISCARD_POS.z);
    suitRingGroup.add(outerPulseRing);

    const suitGlowLight = new THREE.PointLight("#fbbf24", 2.0, 7.5, 1.6);
    suitGlowLight.position.set(DISCARD_POS.x, 1.1, DISCARD_POS.z);
    suitRingGroup.add(suitGlowLight);
    scene.add(suitRingGroup);

    // Interactive 3D Draw Deck Stack (left of center discard pile)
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
      new THREE.BoxGeometry(1.38, 0.6, 2.06),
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
      new THREE.RingGeometry(1.18, 1.42, 36),
      deckHighlightMat
    );
    deckHighlightRing.rotation.x = -Math.PI / 2;
    deckHighlightRing.position.y = -0.008;
    deckGroup.add(deckHighlightRing);
    scene.add(deckGroup);

    // Dynamic Card Layers + Shockwave FX
    const discardGroup = new THREE.Group();
    scene.add(discardGroup);

    const flyingGroup = new THREE.Group();
    scene.add(flyingGroup);

    const fxSystem = createHez2FxSystem(scene);

    const flyingAnims: FlyingCardAnim[] = [];
    let lastProcessedPlaySeq = propsRef.current.publicData.lastPlay?.seq ?? 0;
    let lastCelebratedWinner: string | null = null;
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
          1.48,
          2.22
        );
        const isTop = idx === preview.length - 1;
        const seedHash =
          card.rank * 31 + card.suit.charCodeAt(0) * 13 + idx * 7;
        const rotY = isTop ? 0.02 : ((seedHash % 11) - 5) * 0.075;
        const offsetX = isTop ? 0 : ((seedHash % 7) - 3) * 0.042;
        const offsetZ = isTop ? 0 : (((seedHash >> 2) % 7) - 3) * 0.042;

        handle.group.position.set(
          DISCARD_POS.x + offsetX,
          DISCARD_POS.y + idx * 0.034,
          DISCARD_POS.z + offsetZ
        );
        handle.group.rotation.y = rotY;
        discardGroup.add(handle.group);
      });
    };

    const syncOpponentsToStage = (pub: Hez2PublicViewData, mySeat: number) => {
      const totalSeats = pub.turnOrder.length;
      const configs: CafeOpponentConfig[] = [];

      for (const pid of pub.turnOrder) {
        const p = pub.players[pid];
        if (!p) continue;
        const slot = getRelativeSeatSlot(p.seatIndex, mySeat, totalSeats);
        if (slot === "south") continue;
        configs.push({
          playerId: p.id,
          name: p.name,
          seatIndex: p.seatIndex,
          slot,
          cardCount: p.handCount,
          teamColor: p.colorHex,
          isActiveTurn: pub.phase === "PLAYING" && pub.activePlayerId === p.id,
        });
      }

      stage.syncOpponents(configs);
    };

    const triggerOpponentReactionWithBubble = (
      playerId: string,
      reaction: CafeReactionKind,
      accentHex: string,
      customText?: string,
      focusDuration?: number
    ) => {
      const res = stage.triggerReaction(playerId, reaction, customText);
      if (res) {
        showComicBubble(playerId, res.archetype.nameAr, res.text, accentHex, 2400);
        if (focusDuration && focusDuration > 0) {
          rig.focusOnOpponent(playerId, focusDuration);
        }
      }
    };

    const syncSceneToState = () => {
      const { publicData: pub, localSeatIndex: mySeat } = propsRef.current;
      if (!pub || !pub.topCard) return;

      const deckRatio = Math.max(0.08, Math.min(1, pub.deckCount / 28));
      deckMesh.visible = pub.deckCount > 0;
      deckMesh.scale.y = deckRatio;
      deckMesh.position.y = (0.6 * deckRatio) / 2;

      syncOpponentsToStage(pub, mySeat);

      // Victory celebration reactions
      if (
        pub.phase === "FINISHED" &&
        pub.winnerPlayerId &&
        lastCelebratedWinner !== pub.winnerPlayerId
      ) {
        lastCelebratedWinner = pub.winnerPlayerId;
        if (stage.getOpponent(pub.winnerPlayerId)) {
          triggerOpponentReactionWithBubble(
            pub.winnerPlayerId,
            "CELEBRATE",
            "#fbbf24",
            undefined,
            2.4
          );
          stage.triggerReactionAll("SHOCK", pub.winnerPlayerId);
        } else {
          // Local human won -> all opponents shocked!
          stage.triggerReactionAll("SHOCK");
          const firstOpp = stage.getAllOpponents()[0];
          if (firstOpp) {
            triggerOpponentReactionWithBubble(
              firstOpp.playerId,
              "SHOCK",
              "#ef4444",
              "ناري! خوّيتي يدك قبل منّي! 😱",
              2.0
            );
          }
        }
      } else if (pub.phase === "PLAYING") {
        lastCelebratedWinner = null;
      }

      // Auto-trigger NERVOUS sweat-drops when an opponent faces +2/+4 OR any player is down to 1 card!
      const someoneOnLastCard = pub.turnOrder.some(
        (pid) => (pub.players[pid]?.handCount ?? 5) === 1
      );
      if (pub.phase === "PLAYING" && pub.pendingDraw > 0) {
        if (stage.getOpponent(pub.activePlayerId)) {
          stage.triggerReaction(pub.activePlayerId, "NERVOUS");
        }
      } else if (pub.phase === "PLAYING" && someoneOnLastCard) {
        for (const opp of stage.getAllOpponents()) {
          if ((pub.players[opp.playerId]?.handCount ?? 5) > 1) {
            stage.triggerReaction(opp.playerId, "NERVOUS");
          }
        }
      }

      const lp = pub.lastPlay;
      if (lp && lp.seq > lastProcessedPlaySeq) {
        lastProcessedPlaySeq = lp.seq;
        const slot = getRelativeSeatSlot(
          lp.seatIndex,
          mySeat,
          pub.turnOrder.length
        );
        const seatOrigin = getSeatThrowOrigin(slot);

        if (lp.kind === "PLAY" && lp.card) {
          const underCards = pub.discardPreview.slice(0, -1);
          rebuildDiscardPile(underCards);

          const card = lp.card;
          const handle = buildCartaCardMesh(
            getFrontTexture(card),
            backTexture,
            1.48,
            2.22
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
            DISCARD_POS.y + Math.max(0, pub.discardPreview.length - 1) * 0.034;

          flyingAnims.push({
            handle,
            startPos: seatOrigin.clone(),
            endPos: new THREE.Vector3(DISCARD_POS.x, targetY, DISCARD_POS.z),
            peakY: isSpecial2 || isSpecial7 || isNarPower ? 3.1 : 2.15,
            startRotY:
              slot === "west" ? Math.PI / 2 : slot === "east" ? -Math.PI / 2 : 0.4,
            endRotY: 0.02,
            age: 0,
            duration: 0.34,
            delay: 0,
            faceDown: false,
            landed: false,
            onLand: () => {
              const latestPub = propsRef.current.publicData;
              rebuildDiscardPile(latestPub.discardPreview);

              if (isSpecial2) {
                rig.triggerImpact(
                  Math.min(0.45, 0.24 + latestPub.pendingDraw * 0.045),
                  -5.5
                );
                stage.rattleTeaService(1.25);
                hez2Sound.playTeaClink(1.1);
                fxSystem.spawnShockwave(DISCARD_POS, "#ef4444", 5.2);
                fxSystem.spawnShockwave(DISCARD_POS, "#fbbf24", 3.6);
                fxSystem.spawnSparks(DISCARD_POS, "#fb923c", 22);

                // Attacker slams the table; next opponent pops their hat in SHOCK!
                if (stage.getOpponent(lp.playerId)) {
                  stage.triggerReaction(lp.playerId, "TABLE_SLAM");
                }
                if (stage.getOpponent(latestPub.activePlayerId)) {
                  triggerOpponentReactionWithBubble(
                    latestPub.activePlayerId,
                    "SHOCK",
                    "#ef4444",
                    latestPub.pendingDraw >= 4
                      ? `وااااك! +${latestPub.pendingDraw} أوراق?! 😱🔥`
                      : `هز 2?! بلاتي نشوف واش عندي 2! 😳`,
                    latestPub.pendingDraw >= 4 ? 1.65 : 1.25
                  );
                } else if (stage.getOpponent(lp.playerId)) {
                  triggerOpponentReactionWithBubble(
                    lp.playerId,
                    "SMUG",
                    "#f97316",
                    `هز +${latestPub.pendingDraw} وبصحتك! 😈🔥`
                  );
                }
              } else if (isSpecial1) {
                rig.triggerImpact(0.22, -4.0);
                stage.rattleTeaService(0.8);
                fxSystem.spawnShockwave(DISCARD_POS, "#38bdf8", 4.4);
                fxSystem.spawnSparks(DISCARD_POS, "#7dd3fc", 16);

                if (stage.getOpponent(lp.playerId)) {
                  triggerOpponentReactionWithBubble(
                    lp.playerId,
                    "SMUG",
                    "#38bdf8",
                    "سكت! الدور ديالي! 😏⛔"
                  );
                }
                if (lp.skippedPlayerId && stage.getOpponent(lp.skippedPlayerId)) {
                  triggerOpponentReactionWithBubble(
                    lp.skippedPlayerId,
                    "SHOCK",
                    "#38bdf8",
                    "علاش سكّتيني?! 😤⛔",
                    1.35
                  );
                }
              } else if (isSpecial7) {
                rig.triggerImpact(0.24, -4.5);
                stage.rattleTeaService(0.9);
                const chosenHex =
                  SUIT_META[lp.chosenSuit ?? latestPub.activeSuit]?.glowHex ??
                  "#fbbf24";
                fxSystem.spawnShockwave(DISCARD_POS, chosenHex, 5.4);
                fxSystem.spawnSparks(DISCARD_POS, chosenHex, 20);
                if (stage.getOpponent(lp.playerId)) {
                  const sMeta = SUIT_META[lp.chosenSuit ?? latestPub.activeSuit];
                  triggerOpponentReactionWithBubble(
                    lp.playerId,
                    "TABLE_SLAM",
                    chosenHex,
                    `بدّلتها لـ ${sMeta.emoji} ${sMeta.nameAr}! 🎨`
                  );
                }
              } else if (isNarPower) {
                rig.triggerImpact(0.22, -4.0);
                stage.rattleTeaService(0.85);
                const fxHex = card.rank === 10 ? "#c084fc" : "#fbbf24";
                fxSystem.spawnShockwave(DISCARD_POS, fxHex, 4.8);
                fxSystem.spawnSparks(DISCARD_POS, fxHex, 18);
                if (stage.getOpponent(lp.playerId)) {
                  triggerOpponentReactionWithBubble(
                    lp.playerId,
                    "TABLE_SLAM",
                    fxHex,
                    card.rank === 10 ? "قلبت الدور! 🔄😈" : "الراي! عاود لعب! ⚡👑"
                  );
                }
              } else {
                rig.triggerImpact(0.08, -1.2);
                fxSystem.spawnShockwave(
                  DISCARD_POS,
                  SUIT_META[card.suit].glowHex,
                  2.4
                );
              }
            },
          });
        } else if (lp.kind === "DRAW") {
          rebuildDiscardPile(pub.discardPreview);
          const count = Math.min(6, Math.max(1, lp.drawnCount ?? 1));
          if (count >= 2 && stage.getOpponent(lp.playerId)) {
            triggerOpponentReactionWithBubble(
              lp.playerId,
              "SHOCK",
              "#f43f5e",
              `هزّيت ${lp.drawnCount} أوراق كاملين! 😭🃏`,
              1.4
            );
          }
          for (let i = 0; i < count; i++) {
            const handle = buildCartaCardMesh(backTexture, backTexture, 1.34, 2.0);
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
              peakY: 2.25 + i * 0.2,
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

    // Pointer Interactions:
    // - 1-finger drag look-around (`rig.applyDragDelta`)
    // - Mouse/touch micro-parallax (`rig.setPointerNormalized`)
    // - Clean tap detection (< 8px drag) -> Tap Opponent Face for Staredown + Focus OR Tap Draw Deck!
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isPointerDown = false;
    let dragDistance = 0;
    let lastClientX = 0;
    let lastClientY = 0;

    const handlePointerDown = (ev: PointerEvent) => {
      isPointerDown = true;
      dragDistance = 0;
      lastClientX = ev.clientX;
      lastClientY = ev.clientY;
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -(((ev.clientY - rect.top) / rect.height) * 2 - 1);
        rig.setPointerNormalized(nx, ny);
      }

      if (!isPointerDown) return;
      const dx = ev.clientX - lastClientX;
      const dy = ev.clientY - lastClientY;
      lastClientX = ev.clientX;
      lastClientY = ev.clientY;
      dragDistance += Math.hypot(dx, dy);
      if (dragDistance > 4) {
        rig.applyDragDelta(dx, dy);
      }
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const wasTap = isPointerDown && dragDistance < 10;
      isPointerDown = false;
      if (!wasTap) return;

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      // 1) Tap directly on ANY 3D Moroccan Opponent's face -> Interactive Staredown + Dolly Zoom + Comic Bubble!
      const hitboxes = stage.getOpponentHitboxes();
      if (hitboxes.length > 0) {
        const faceHits = raycaster.intersectObjects(hitboxes, false);
        if (faceHits.length > 0) {
          const info = stage.findOpponentFromHit(faceHits[0].object);
          if (info) {
            hez2Sound.playCardFlick();
            triggerOpponentReactionWithBubble(
              info.playerId,
              "STAREDOWN",
              "#fbbf24",
              undefined,
              1.95
            );
            return;
          }
        }
      }

      // 2) Tap on 3D Draw Deck on your turn -> Draw card(s)!
      if (propsRef.current.isMyTurn && propsRef.current.onDeckClick) {
        const deckHits = raycaster.intersectObjects(
          [deckMesh, deckHighlightRing],
          false
        );
        if (deckHits.length > 0) {
          propsRef.current.onDeckClick();
        }
      }
    };

    const handlePointerCancel = () => {
      isPointerDown = false;
    };

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);

    // ResizeObserver for instant responsive mobile/desktop framing
    let viewportW = initial.width;
    let viewportH = initial.height;
    const handleResize = () => {
      const sz = getSize();
      viewportW = sz.width;
      viewportH = sz.height;
      rig.setAspect(viewportW / viewportH);
      renderer.setSize(viewportW, viewportH);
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
        isMyTurn: myTurn,
        mustDrawHighlight: mustDraw,
      } = propsRef.current;

      // Update First-Person POV Camera Rig & Moroccan Café Stage!
      rig.update(dt, elapsed, stage);
      stage.update(dt, elapsed, camera, DISCARD_POS);

      // Update 3D-Projected Comic Darija Speech Bubble smoothly over speaking opponent's head!
      const bubbleEl = bubbleRef.current;
      const bubbleData = activeBubbleRef.current;
      if (bubbleEl) {
        if (bubbleData && nowMs < bubbleData.expiresAt) {
          const proj = stage.projectHeadToScreen(
            bubbleData.playerId,
            camera,
            viewportW,
            viewportH
          );
          if (proj && proj.visible) {
            const clampedX = Math.max(108, Math.min(viewportW - 108, proj.x));
            const clampedY = Math.max(82, Math.min(viewportH - 210, proj.y - 36));
            bubbleEl.style.opacity = "1";
            bubbleEl.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -100%)`;
            bubbleEl.style.borderColor = bubbleData.accentHex;
          } else {
            bubbleEl.style.opacity = "0";
          }
        } else {
          bubbleEl.style.opacity = "0";
        }
      }

      // Update Glowing Active Suit Hologram Ring around Discard Pile
      const isDangerHez = (pub?.pendingDraw ?? 0) > 0;
      const targetHex = isDangerHez
        ? "#ef4444"
        : SUIT_META[pub?.activeSuit ?? "dheb"]?.glowHex ?? "#fbbf24";
      currentSuitColor.lerp(new THREE.Color(targetHex), Math.min(1, dt * 7));

      suitRingMat.color.copy(currentSuitColor);
      outerPulseMat.color.copy(currentSuitColor);
      suitGlowLight.color.copy(currentSuitColor);

      const pulseSpeed = isDangerHez ? 7.5 : 2.6;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * pulseSpeed);
      suitRingMat.opacity = 0.62 + pulse * 0.32;
      outerPulseMat.opacity = 0.16 + pulse * 0.28;
      const ringScale = 1 + pulse * (isDangerHez ? 0.14 : 0.05);
      outerPulseRing.scale.set(ringScale, ringScale, 1);
      suitGlowLight.intensity = isDangerHez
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
        deckHighlightMat.opacity = 0.22;
        deckHighlightRing.scale.set(1, 1, 1);
      } else {
        deckHighlightMat.opacity = 0;
      }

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
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
      renderer.domElement.removeEventListener(
        "webglcontextlost",
        handleContextLost
      );
      syncTriggerRef.current = null;
      stageRef.current = null;
      rigRef.current = null;
      fxSystem.dispose();
      stage.dispose();
      disposeObjectTree(suitRingGroup);
      disposeObjectTree(deckGroup);
      disposeObjectTree(discardGroup);
      disposeObjectTree(flyingGroup);
      backTexture.dispose();
      frontTextureMap.forEach((tex) => tex.dispose());
      frontTextureMap.clear();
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

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />
      {/* 3D-Projected Comic Darija Speech Bubble floating directly over the speaking opponent's head! */}
      <div
        ref={bubbleRef}
        dir="rtl"
        style={{
          opacity: 0,
          transition: "opacity 180ms ease",
          willChange: "transform, opacity",
        }}
        className="pointer-events-none absolute top-0 left-0 z-10 max-w-[215px] rounded-2xl px-3 py-2 bg-stone-950/92 backdrop-blur-md border-2 border-amber-400 shadow-2xl text-right"
      >
        <div
          ref={bubbleSpeakerRef}
          className="text-[10px] font-black text-amber-300 leading-tight"
        />
        <div
          ref={bubbleTextRef}
          className="text-xs font-extrabold text-white leading-snug mt-0.5"
        />
      </div>
    </div>
  );
}
