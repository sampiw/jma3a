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
  assignCafeCharacterArchetype,
  CafeCameraPreset,
  CafeCharacterArchetypeId,
  CafeOpponentConfig,
  CafePovCameraRig,
  createMoroccanCafeStage,
  MoroccanCafeStageHandle,
} from "@/components/games/shared/MoroccanCafeStage";
import {
  buildCartaCardMesh,
  CartaMeshHandle,
  createCartaBackTexture,
  createCartaTexture,
  createRondaFxSystem,
  disposeObjectTree,
  getCartaCardDataUrl,
} from "./cartaArt";
import { rondaSound } from "./soundFx";

export type RondaCameraPreset = CafeCameraPreset;

export type RondaCafeEmoteKind = "STARE" | "TEA" | "SLAM" | "NAR";

export interface RondaBoardCanvasProps {
  publicData: RondaPublicViewData;
  localSeatIndex: number;
  cameraPreset: RondaCameraPreset;
  highlightedTableCardIds: string[];
  capturableTableCardIds: string[];
  emoteEvent?: { seq: number; kind: RondaCafeEmoteKind } | null;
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

interface ActiveSpeechBubble {
  playerId: string;
  speaker: string;
  text: string;
  remainingSec: number;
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
      return new THREE.Vector3(0, 1.25, 5.4);
    case "north":
      return new THREE.Vector3(0, 1.35, -5.2);
    case "east":
      return new THREE.Vector3(5.2, 1.35, -0.35);
    case "west":
      return new THREE.Vector3(-5.2, 1.35, -0.35);
  }
}

function getTeamCapturePilePos(
  teamId: RondaTeamId,
  localTeamId: RondaTeamId
): THREE.Vector3 {
  // Positioned cleanly on the octagonal emerald table surface without colliding with tea set (3.95, -2.55)
  if (teamId === localTeamId) {
    return new THREE.Vector3(-3.85, 0.04, 1.95);
  }
  return new THREE.Vector3(3.85, 0.04, 1.75);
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

  const spacingX = total > 8 ? 1.36 : 1.54;
  const spacingZ = rows >= 3 ? 1.95 : 2.22;

  const x = (col - (colsInThisRow - 1) / 2) * spacingX;
  const zBias = isPortrait ? 0.15 : 0.05;
  const z = (row - (rows - 1) / 2) * spacingZ + zBias;

  const rotY = ((index * 17) % 7 - 3) * 0.024;
  return { pos: new THREE.Vector3(x, 0.045, z), rotY };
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
  const bubbleBoxRef = useRef<HTMLDivElement | null>(null);
  const bubbleSpeakerRef = useRef<HTMLSpanElement | null>(null);
  const bubbleTextRef = useRef<HTMLSpanElement | null>(null);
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

  const syncTriggerRef = useRef<(() => void) | null>(null);
  const presetTriggerRef = useRef<((preset: RondaCameraPreset) => void) | null>(null);

  useEffect(() => {
    presetTriggerRef.current?.(cameraPreset);
  }, [cameraPreset]);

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
    publicData?.phase,
    publicData?.winnerTeam,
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
    const camera = new THREE.PerspectiveCamera(46, aspect, 0.2, 130);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initial.width, initial.height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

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

    // =========================================================================
    // Shared AAA Moroccan Midnight Café Theater + First-Person POV Camera Rig!
    // =========================================================================
    const cameraRig = new CafePovCameraRig({
      camera,
      aspect,
      initialPreset: propsRef.current.cameraPreset,
      tableShape: "octagonal",
    });

    const stage: MoroccanCafeStageHandle = createMoroccanCafeStage({
      scene,
      renderer,
      theme: "emerald",
      tableShape: "octagonal",
      cardBackTexture: backTexture,
      onTableSlamImpact: (_playerId, intensity) => {
        cameraRig.triggerImpact(0.24 * intensity, -4.4 * intensity);
        rondaSound.playCardSlam(Math.min(1.5, 1.05 * intensity));
      },
    });
    cameraRig.snapImmediate(0);

    presetTriggerRef.current = (nextPreset) => {
      cameraRig.setPreset(nextPreset);
      if (nextPreset === "staredown") {
        // Trigger staredown face on primary across opponent!
        const opponents = stage.getAllOpponents();
        const primary = opponents[0];
        if (primary) {
          const res = stage.triggerReaction(primary.playerId, "STAREDOWN");
          if (res) {
            showBubble(primary.playerId, res.archetype.nameAr, res.text, 2.8);
          }
        }
      }
    };

    // 3D Deck Stack (placed cleanly on top-left edge of octagonal emerald table)
    const deckGroup = new THREE.Group();
    deckGroup.position.set(-3.85, 0.02, -2.25);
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
      new THREE.BoxGeometry(1.24, 0.58, 1.86),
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
        new THREE.RingGeometry(0.86, 1.05, 24),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.48,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.012;
      g.add(ring);

      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(1.16, 0.5, 1.74),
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

    // Dynamic Card & FX Groups
    const tableCardsGroup = new THREE.Group();
    scene.add(tableCardsGroup);

    const flyingCardsGroup = new THREE.Group();
    scene.add(flyingCardsGroup);

    const fxSystem = createRondaFxSystem(scene);

    // Trackers
    const tableEntries = new Map<string, TableCardEntry>();
    const archetypeAssignments = new Map<string, CafeCharacterArchetypeId>();
    const flyingAnims: FlyingCardAnim[] = [];
    let lastProcessedPlaySeq = propsRef.current.publicData?.lastPlay?.seq ?? 0;
    let lastProcessedCalloutSeq = propsRef.current.publicData?.lastCallout?.seq ?? 0;
    let lastProcessedEmoteSeq = propsRef.current.emoteEvent?.seq ?? 0;
    let victoryReacted = false;
    let gazeTargetWorld = new THREE.Vector3(0, 0.15, 0.1);
    let gazeFocusTimer = 0;
    let activeBubble: ActiveSpeechBubble | null = null;

    function showBubble(
      playerId: string,
      speaker: string,
      text: string,
      durationSec = 2.6
    ) {
      activeBubble = { playerId, speaker, text, remainingSec: durationSec };
      if (bubbleSpeakerRef.current) bubbleSpeakerRef.current.textContent = speaker;
      if (bubbleTextRef.current) bubbleTextRef.current.textContent = text;
    }

    function syncOpponentsToStage(pub: RondaPublicViewData, mySeat: number) {
      const totalSeats = pub.turnOrder.length;
      const usedArchetypes = new Set<CafeCharacterArchetypeId>();
      const configs: CafeOpponentConfig[] = [];

      for (const pid of pub.turnOrder) {
        const p = pub.players[pid];
        if (!p || p.seatIndex === mySeat) continue;

        let archId = archetypeAssignments.get(pid);
        if (!archId) {
          archId = assignCafeCharacterArchetype(pid, p.seatIndex, usedArchetypes).id;
          archetypeAssignments.set(pid, archId);
        }
        usedArchetypes.add(archId);

        const slot = getRelativeSeatSlot(p.seatIndex, mySeat, totalSeats);
        if (slot === "south") continue;

        configs.push({
          playerId: pid,
          name: p.name,
          seatIndex: p.seatIndex,
          slot,
          cardCount: p.handCount,
          teamColor: p.colorHex,
          archetypeId: archId,
          isActiveTurn: pub.activePlayerId === pid && pub.phase === "PLAYING",
        });
      }

      stage.syncOpponents(configs);
    }

    function syncSceneToState() {
      const { publicData: pub, localSeatIndex: mySeat } = propsRef.current;
      if (!pub || !pub.tableCards || !pub.capturedCounts || !pub.turnOrder) return;
      const sz = getSize();
      const isPortrait = sz.width / sz.height < 0.85;
      const totalSeats = pub.turnOrder.length;
      const myTeam: RondaTeamId = mySeat % 2 === 0 ? "A" : "B";

      // 0. Sync seated Moroccan Café Opponents first so reaction triggers always find them!
      syncOpponentsToStage(pub, mySeat);

      // 1. Scale deck stack height
      if (pub.deckCount > 0) {
        deckGroup.visible = true;
        const hScale = Math.max(0.14, pub.deckCount / 36);
        deckMesh.scale.set(1, hScale, 1);
        deckMesh.position.y = (0.58 * hScale) / 2;
      } else {
        deckGroup.visible = false;
      }

      // 2. Position & scale capture piles
      pileA.group.position.copy(getTeamCapturePilePos("A", myTeam));
      pileB.group.position.copy(getTeamCapturePilePos("B", myTeam));

      const scalePile = (pile: typeof pileA, count: number) => {
        if (count > 0) {
          pile.stack.visible = true;
          const sc = Math.max(0.12, Math.min(1.25, count / 28));
          pile.stack.scale.set(1, sc, 1);
          pile.stack.position.y = (0.5 * sc) / 2;
        } else {
          pile.stack.visible = false;
        }
      };
      scalePile(pileA, pub.capturedCounts.A);
      scalePile(pileB, pub.capturedCounts.B);

      // 3. Process newly played card animation + physical tea rattle + character reactions!
      if (pub.lastPlay && pub.lastPlay.seq > lastProcessedPlaySeq) {
        lastProcessedPlaySeq = pub.lastPlay.seq;
        const lp = pub.lastPlay;
        const fromSlot = getRelativeSeatSlot(lp.seatIndex, mySeat, totalSeats);
        const startPos = getSeatWorldPosition(fromSlot);
        const destPilePos = getTeamCapturePilePos(lp.teamId, myTeam);
        const isDramatic =
          lp.esteLevel > 0 || lp.isMissa || lp.capturedCards.length >= 2;

        gazeTargetWorld.set(0, 0.12, 0.1);
        gazeFocusTimer = 1.2;

        if (lp.isCapture) {
          const firstCapEntry = tableEntries.get(lp.capturedCards[0]?.id);
          const impactPos = firstCapEntry
            ? firstCapEntry.handle.group.position.clone()
            : new THREE.Vector3(0, 0.1, 0.05);

          const thrownHandle = buildCartaCardMesh(
            getFrontTexture(lp.card),
            backTexture,
            1.38,
            2.06
          );
          thrownHandle.group.position.copy(startPos);
          flyingCardsGroup.add(thrownHandle.group);

          flyingAnims.push({
            handle: thrownHandle,
            startPos: startPos.clone(),
            endPos: impactPos.clone().add(new THREE.Vector3(0, 0.12, 0)),
            peakY: 2.6,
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
                isDramatic ? 1.3 : 0.85
              );
              cameraRig.triggerImpact(
                isDramatic ? 0.34 : 0.14,
                isDramatic ? -5.0 : -2.2
              );
              if (isDramatic) {
                stage.rattleTeaService(lp.esteLevel >= 2 ? 1.35 : 0.9);
              }

              // Sweep played card + captured cards into winning team's pile!
              const sweepBatch = [lp.card, ...lp.capturedCards];
              sweepBatch.forEach((c, idx) => {
                const existing = tableEntries.get(c.id);
                const sweepStart = existing
                  ? existing.handle.group.position.clone()
                  : impactPos.clone();
                const sweepHandle = buildCartaCardMesh(
                  getFrontTexture(c),
                  backTexture,
                  1.38,
                  2.06
                );
                sweepHandle.group.position.copy(sweepStart);
                flyingCardsGroup.add(sweepHandle.group);
                flyingAnims.push({
                  handle: sweepHandle,
                  startPos: sweepStart,
                  endPos: destPilePos.clone().add(new THREE.Vector3(0, 0.2 + idx * 0.04, 0)),
                  peakY: 2.0 + idx * 0.18,
                  startRotY: 0,
                  endRotY: Math.PI * 0.15,
                  age: 0,
                  duration: 0.44,
                  delay: idx * 0.045,
                  flipFaceDown: true,
                  landed: false,
                });
              });
            },
          });

          // Mild smug reaction on regular capture by opponent
          if (lp.esteLevel === 0 && !lp.isMissa && stage.getOpponent(lp.playerId)) {
            stage.triggerReaction(lp.playerId, "SMUG");
          }
        } else {
          const cardIdx = pub.tableCards.findIndex((c) => c.id === lp.card.id);
          const landingSlot = computeTableCardSlot(
            Math.max(0, cardIdx),
            Math.max(1, pub.tableCards.length),
            isPortrait
          );
          const thrownHandle = buildCartaCardMesh(
            getFrontTexture(lp.card),
            backTexture,
            1.38,
            2.06
          );
          thrownHandle.group.position.copy(startPos);
          flyingCardsGroup.add(thrownHandle.group);

          flyingAnims.push({
            handle: thrownHandle,
            startPos,
            endPos: landingSlot.pos.clone(),
            peakY: 2.35,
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
                  1.45
                );
                stage.rattleTeaService(1.4);
                cameraRig.triggerImpact(0.38, -5.8);
              } else {
                fxSystem.triggerSlamShockwave(
                  landingSlot.pos.x,
                  landingSlot.pos.z,
                  "#fbbf24",
                  0.5
                );
                cameraRig.triggerImpact(0.08, -1.2);
              }
            },
          });
        }
      }

      // 4. Hilarious Comedy Reactions on Ronda / Tringa / Este / Missa / Cards Bonus!
      if (pub.lastCallout && pub.lastCallout.seq > lastProcessedCalloutSeq) {
        lastProcessedCalloutSeq = pub.lastCallout.seq;
        const kind = pub.lastCallout.kind;
        const scorerTeam = pub.lastCallout.teamId;

        if (kind === "RONDA" || kind === "TRINGA" || kind === "CARDS_BONUS") {
          fxSystem.triggerSlamShockwave(
            0,
            0,
            kind === "TRINGA" ? "#facc15" : "#34d399",
            kind === "TRINGA" ? 1.55 : 1.15
          );
          cameraRig.triggerImpact(
            kind === "TRINGA" ? 0.36 : 0.22,
            kind === "TRINGA" ? -5.2 : -3.4
          );
          stage.rattleTeaService(kind === "TRINGA" ? 1.3 : 0.8);
        }

        // Trigger SHOCK (spring hat-pop + sweat drops!) on victims and TABLE_SLAM / SMUG on scoring opponents!
        let focusVictimId: string | null = null;
        for (const opp of stage.getAllOpponents()) {
          const p = pub.players[opp.playerId];
          if (!p) continue;
          if (p.teamId === scorerTeam) {
            const reaction =
              kind === "TRINGA" ||
              kind === "DOUBLE_ESTE" ||
              kind === "TRIPLE_ESTE" ||
              kind === "ESTE"
                ? "TABLE_SLAM"
                : "SMUG";
            const res = stage.triggerReaction(opp.playerId, reaction);
            if (res && scorerTeam !== myTeam) {
              showBubble(opp.playerId, p.name, res.text, 2.7);
            }
          } else {
            const res = stage.triggerReaction(opp.playerId, "SHOCK");
            if (!focusVictimId) {
              focusVictimId = opp.playerId;
              if (res) {
                showBubble(opp.playerId, p.name, res.text, 2.8);
              }
            }
          }
        }

        // Dramatic quick camera zoom onto the shocked rival when YOU land Este / Missa / Tringa!
        if (
          scorerTeam === myTeam &&
          focusVictimId &&
          (kind === "ESTE" ||
            kind === "DOUBLE_ESTE" ||
            kind === "TRIPLE_ESTE" ||
            kind === "MISSA" ||
            kind === "TRINGA")
        ) {
          cameraRig.focusOnOpponent(focusVictimId, 1.7);
        }
      }

      // 4b. Auto NERVOUS sweat-drops when rival is dangerously close to losing!
      if (pub.phase === "PLAYING") {
        victoryReacted = false;
        const target = pub.settings.targetScore;
        if (pub.scores[myTeam] >= target - 3 && pub.scores[myTeam] > 0) {
          for (const opp of stage.getAllOpponents()) {
            const p = pub.players[opp.playerId];
            if (p && p.teamId !== myTeam && opp.reaction === "IDLE") {
              stage.triggerReaction(opp.playerId, "NERVOUS");
            }
          }
        }
      } else if (pub.phase === "FINISHED" && pub.winnerTeam && !victoryReacted) {
        victoryReacted = true;
        for (const opp of stage.getAllOpponents()) {
          const p = pub.players[opp.playerId];
          if (!p) continue;
          const res = stage.triggerReaction(
            opp.playerId,
            p.teamId === pub.winnerTeam ? "CELEBRATE" : "SHOCK"
          );
          if (res) {
            showBubble(opp.playerId, p.name, res.text, 4.0);
          }
        }
      }

      // 4c. Interactive Player Café Emotes (`🤨 شوف فيه`, `🫖 شرب أتاي`, `💥 ضرب الطابلة`, `😈 ناري!`)
      const em = propsRef.current.emoteEvent;
      if (em && em.seq > lastProcessedEmoteSeq) {
        lastProcessedEmoteSeq = em.seq;
        gazeFocusTimer = 0; // Opponents lock straight onto your camera eyes!
        const opponents = stage.getAllOpponents();
        const primary = opponents[0];

        if (em.kind === "STARE" && primary) {
          const res = stage.triggerReaction(primary.playerId, "STAREDOWN");
          cameraRig.focusOnOpponent(primary.playerId, 1.9);
          if (res) {
            const pName = pub.players[primary.playerId]?.name ?? res.archetype.nameAr;
            showBubble(primary.playerId, pName, res.text, 2.8);
          }
        } else if (em.kind === "TEA") {
          stage.rattleTeaService(0.55);
          stage.triggerReactionAll("SIP_ATAY");
          if (primary) {
            const res = stage.triggerReaction(primary.playerId, "SIP_ATAY");
            if (res) {
              const pName = pub.players[primary.playerId]?.name ?? res.archetype.nameAr;
              showBubble(primary.playerId, pName, res.text, 2.8);
            }
          }
        } else if (em.kind === "SLAM") {
          stage.rattleTeaService(1.45);
          cameraRig.triggerImpact(0.32, -5.0);
          rondaSound.playCardSlam(1.45);
          fxSystem.triggerSlamShockwave(0, 0.1, "#fbbf24", 1.25);
          stage.triggerReactionAll("SHOCK");
          if (primary) {
            const res = stage.triggerReaction(primary.playerId, "SHOCK");
            cameraRig.focusOnOpponent(primary.playerId, 1.55);
            if (res) {
              const pName = pub.players[primary.playerId]?.name ?? res.archetype.nameAr;
              showBubble(primary.playerId, pName, res.text, 2.7);
            }
          }
        } else if (em.kind === "NAR" && primary) {
          const res = stage.triggerReaction(primary.playerId, "NERVOUS");
          cameraRig.focusOnOpponent(primary.playerId, 1.65);
          if (res) {
            const pName = pub.players[primary.playerId]?.name ?? res.archetype.nameAr;
            showBubble(primary.playerId, pName, res.text, 2.7);
          }
        }
      }

      // 5. Reconcile persistent table cards on emerald felt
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
          const handle = buildCartaCardMesh(
            getFrontTexture(card),
            backTexture,
            1.38,
            2.06
          );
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
    }

    syncTriggerRef.current = syncSceneToState;
    syncSceneToState();

    // =========================================================================
    // Pointer Interaction:
    //  - 1-finger clamped drag look-around (`cameraRig.applyDragDelta`)
    //  - Mouse/touch micro-parallax (`cameraRig.setPointerNormalized`)
    //  - Crisp tap (<12px): 1) Tap glowing table card to capture, OR
    //                       2) Tap ANY opponent's face in 3D for instant STAREDOWN!
    // =========================================================================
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
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        cameraRig.setPointerNormalized(nx, ny);
      }

      if (!isDraggingCam) return;
      const moveX = ev.clientX - lastDragPos.x;
      const moveY = ev.clientY - lastDragPos.y;
      lastDragPos = { x: ev.clientX, y: ev.clientY };
      cameraRig.applyDragDelta(moveX, moveY);
    };

    const handlePointerUp = (ev: PointerEvent) => {
      isDraggingCam = false;
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 144) return; // dragged, not tapped

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      // Priority 1: Tap a table card to play matching card from hand
      const cardMeshes: THREE.Object3D[] = [];
      for (const entry of tableEntries.values()) {
        cardMeshes.push(entry.handle.cardMesh);
      }
      const cardHits = raycaster.intersectObjects(cardMeshes, false);
      if (cardHits.length > 0) {
        const card = cardHits[0].object.userData?.tableCard as CartaCard | undefined;
        if (card && propsRef.current.onTableCardClick) {
          propsRef.current.onTableCardClick(card);
          return;
        }
      }

      // Priority 2: Tap ANY seated opponent's face in 3D for instant interactive STAREDOWN!
      const oppHitboxes = stage.getOpponentHitboxes();
      if (oppHitboxes.length > 0) {
        const faceHits = raycaster.intersectObjects(oppHitboxes, true);
        if (faceHits.length > 0) {
          const hitInfo = stage.findOpponentFromHit(faceHits[0].object);
          if (hitInfo) {
            rondaSound.playCardFlick();
            gazeFocusTimer = 0;
            const res = stage.triggerReaction(hitInfo.playerId, "STAREDOWN");
            cameraRig.focusOnOpponent(hitInfo.playerId, 1.9);
            if (res) {
              const pName =
                propsRef.current.publicData?.players?.[hitInfo.playerId]?.name ??
                res.archetype.nameAr;
              showBubble(hitInfo.playerId, pName, res.text, 2.9);
            }
          }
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

    // ResizeObserver + window resize + initial RAF for zero-clipping portrait/desktop fit
    const handleResize = () => {
      if (!container) return;
      const { width: w, height: h } = getSize();
      const nextAspect = w / h;
      cameraRig.setAspect(nextAspect);
      renderer.setSize(w, h);
      syncSceneToState();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener("resize", handleResize);
    const initialResizeRaf = requestAnimationFrame(handleResize);

    // =========================================================================
    // Main 60fps Animation Loop
    // =========================================================================
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const {
        highlightedTableCardIds: hiIds,
        capturableTableCardIds: capIds,
      } = propsRef.current;

      // 1. Update First-Person POV Camera Rig & Shared Moroccan Café Theater!
      cameraRig.update(dt, elapsed, stage);

      gazeFocusTimer = Math.max(0, gazeFocusTimer - dt);
      const gazeTarget = gazeFocusTimer > 0 ? gazeTargetWorld : null;
      stage.update(dt, elapsed, camera, gazeTarget);

      // 2. Smoothly lerp table cards & pulse emerald-gold capture highlight halos!
      const hiSet = new Set(hiIds);
      const capSet = new Set(capIds);
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.8);

      for (const [id, entry] of tableEntries.entries()) {
        const isHighlighted = hiSet.has(id);
        const isCapturable = capSet.has(id);

        const liftY = isHighlighted ? 0.3 : isCapturable ? 0.12 + pulse * 0.04 : 0.045;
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

      // 4. Update shockwave & golden spark FX
      fxSystem.update(dt);

      // 5. Project floating comic Darija speech bubble directly above the reacting 3D opponent's head!
      const bEl = bubbleBoxRef.current;
      if (bEl) {
        if (activeBubble) {
          activeBubble.remainingSec -= dt;
          if (activeBubble.remainingSec <= 0) {
            activeBubble = null;
            bEl.style.opacity = "0";
          } else {
            const sz = getSize();
            const proj = stage.projectHeadToScreen(
              activeBubble.playerId,
              camera,
              sz.width,
              sz.height
            );
            if (proj && proj.visible) {
              const clampedX = Math.max(96, Math.min(sz.width - 96, proj.x));
              const clampedY = Math.max(108, Math.min(sz.height * 0.56, proj.y - 34));
              bEl.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -100%)`;
              bEl.style.opacity =
                activeBubble.remainingSec < 0.35
                  ? String(Math.max(0, activeBubble.remainingSec / 0.35))
                  : "1";
            } else {
              bEl.style.opacity = "0";
            }
          }
        } else {
          bEl.style.opacity = "0";
        }
      }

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
      presetTriggerRef.current = null;

      fxSystem.dispose();
      stage.dispose();
      // Shared backTexture & frontTextureMap are disposed explicitly below
      disposeObjectTree(deckGroup, false);
      disposeObjectTree(pileA.group, false);
      disposeObjectTree(pileB.group, false);
      disposeObjectTree(tableCardsGroup, false);
      disposeObjectTree(flyingCardsGroup, false);

      backTexture.dispose();
      for (const tex of frontTextureMap.values()) {
        tex.dispose();
      }
      frontTextureMap.clear();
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
    >
      {/* Floating 3D-Projected Comic Darija Speech Bubble pinned right above reacting opponent's head! */}
      <div
        ref={bubbleBoxRef}
        dir="rtl"
        className="pointer-events-none absolute top-0 left-0 z-20 max-w-[230px] sm:max-w-[270px] px-3 py-1.5 rounded-2xl bg-amber-50/95 text-stone-950 border-2 border-amber-500 shadow-[0_10px_28px_rgba(0,0,0,0.65)] transition-opacity duration-150"
        style={{ opacity: 0, willChange: "transform, opacity" }}
      >
        <div className="text-[10px] font-black text-emerald-800 leading-tight">
          <span ref={bubbleSpeakerRef} />
        </div>
        <div className="text-xs sm:text-[13px] font-extrabold text-stone-900 leading-snug">
          <span ref={bubbleTextRef} />
        </div>
        <div
          className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rotate-45 bg-amber-50 border-r-2 border-b-2 border-amber-500"
        />
      </div>
    </div>
  );
}
