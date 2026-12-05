"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  RAMI_RANK_LABEL,
  RAMI_SUIT_META,
  RamiCard,
  RamiPublicViewData,
  RamiTableMeld,
} from "@/games/rami3d/types";
import {
  CafeCameraPreset,
  CafeOpponentConfig,
  CafePovCameraRig,
  CafeReactionKind,
  createMoroccanCafeStage,
  MoroccanCafeStageHandle,
} from "@/components/games/shared/MoroccanCafeStage";
import {
  buildRamiCardMesh,
  createRamiCardBackTexture,
  disposeRamiObjectTree,
  getRamiCardDataUrl,
  RamiCardMeshHandle,
} from "./ramiArt";
import { ramiSound } from "./soundFx";

export type RamiCameraPreset = CafeCameraPreset;

export interface RamiBoardCanvasProps {
  publicData: RamiPublicViewData;
  localSeatIndex: number;
  localPlayerId: string;
  cameraPreset: RamiCameraPreset;
  canDrawStock: boolean;
  canDrawDiscard: boolean;
  highlightedMeldIds: string[];
  onStockClick?: () => void;
  onDiscardClick?: () => void;
  onTableMeldClick?: (meldId: string) => void;
  onOpponentFaceTap?: (playerId: string, archetypeTitle: string, banterLine: string) => void;
}

interface FlyingCardAnim {
  handle: RamiCardMeshHandle;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  peakY: number;
  startRotY: number;
  endRotY: number;
  age: number;
  duration: number;
  delay: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  age: number;
  duration: number;
}

interface ActiveSpeechBubble {
  id: number;
  playerId: string;
  speakerName: string;
  speakerTitle: string;
  text: string;
  accent: string;
  expiresAt: number;
}

function getRelativeSeatSlot(
  seatIndex: number,
  localSeatIndex: number,
  totalSeats: number
): "south" | "north" | "east" | "west" {
  const rel = (seatIndex - localSeatIndex + totalSeats) % totalSeats;
  if (rel === 0) return "south";
  if (totalSeats === 2) return "north";
  if (totalSeats === 3) {
    return rel === 1 ? "east" : "west";
  }
  if (rel === 1) return "east";
  if (rel === 2) return "north";
  return "west";
}

function getSeatLaunchPos(slot: "south" | "north" | "east" | "west"): THREE.Vector3 {
  switch (slot) {
    case "south":
      return new THREE.Vector3(0, 1.35, 5.2);
    case "north":
      return new THREE.Vector3(0, 1.55, -5.0);
    case "east":
      return new THREE.Vector3(6.4, 1.55, -0.35);
    case "west":
      return new THREE.Vector3(-6.4, 1.55, -0.35);
  }
}

// Wide table surface sits flush at y = 0.0 (13 × 9)!
const STOCK_POS = new THREE.Vector3(-1.35, 0.06, -2.25);
const DISCARD_POS = new THREE.Vector3(0.45, 0.06, -2.25);

/**
 * Playable 2D Moroccan Café Table Fallback (activates only if WebGL fails)
 */
function Rami2DFallbackTable({
  publicData,
  canDrawStock,
  canDrawDiscard,
  highlightedMeldIds,
  onStockClick,
  onDiscardClick,
  onTableMeldClick,
}: {
  publicData: RamiPublicViewData;
  canDrawStock: boolean;
  canDrawDiscard: boolean;
  highlightedMeldIds: string[];
  onStockClick?: () => void;
  onDiscardClick?: () => void;
  onTableMeldClick?: (meldId: string) => void;
}) {
  const topUrl = publicData.topDiscard
    ? getRamiCardDataUrl(publicData.topDiscard)
    : null;

  return (
    <div
      className="w-full h-full flex flex-col items-center justify-center px-3 pt-16 pb-52 overflow-y-auto"
      style={{
        background:
          "radial-gradient(circle at 50% 40%, #14438a 0%, #071b3d 62%, #13121c 100%)",
      }}
    >
      {/* Center Stock & Discard */}
      <div className="flex items-center gap-4 mb-4">
        <button
          type="button"
          onClick={onStockClick}
          disabled={!canDrawStock}
          className={`w-16 h-24 rounded-xl border-2 flex flex-col items-center justify-center shadow-xl transition-transform ${
            canDrawStock
              ? "border-amber-300 bg-red-900 hover:scale-105 cursor-pointer ring-2 ring-amber-400/70"
              : "border-amber-700/60 bg-red-950/90 opacity-85"
          }`}
        >
          <span className="text-lg">🃏</span>
          <span className="text-xs font-black text-amber-200">
            {publicData.stockCount}
          </span>
          <span className="text-[9px] text-amber-300/90">المكدس</span>
        </button>

        <button
          type="button"
          onClick={onDiscardClick}
          disabled={!canDrawDiscard}
          className={`w-16 h-24 rounded-xl border-2 overflow-hidden flex items-center justify-center shadow-xl transition-transform ${
            canDrawDiscard
              ? "border-emerald-300 hover:scale-105 cursor-pointer ring-2 ring-emerald-400/80"
              : "border-white/25 bg-black/25"
          }`}
        >
          {topUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={topUrl}
              alt="Discard"
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-[10px] text-sky-100/70">الطابلة</span>
          )}
        </button>
      </div>

      {/* Table Melds Grid */}
      <div className="w-full max-w-2xl flex flex-wrap items-center justify-center gap-2.5">
        {publicData.tableMelds.length === 0 ? (
          <div className="px-4 py-2 rounded-full bg-black/30 border border-amber-400/30 text-xs text-amber-100/80">
            الطابلة خاوية — أوّل تهبيطة بـ {publicData.currentThreshold} نقطة!
          </div>
        ) : (
          publicData.tableMelds.map((meld) => {
            const isHighlighted = highlightedMeldIds.includes(meld.id);
            return (
              <button
                key={meld.id}
                type="button"
                onClick={() => onTableMeldClick?.(meld.id)}
                className={`flex items-center px-2 py-1.5 rounded-xl border transition-all ${
                  isHighlighted
                    ? "border-emerald-300 bg-emerald-900/60 ring-2 ring-emerald-400 scale-105"
                    : "border-amber-400/30 bg-black/35"
                }`}
              >
                <div className="flex -space-x-3 rtl:space-x-reverse">
                  {meld.slots.map((slot, idx) => {
                    const m = RAMI_SUIT_META[slot.card.isJoker ? "joker" : slot.card.suit];
                    return (
                      <div
                        key={`${meld.id}-${idx}`}
                        className="w-8 h-11 rounded bg-amber-50 border border-amber-700/50 flex flex-col items-center justify-center text-[10px] font-black shadow"
                        style={{ color: m.color }}
                      >
                        <span>
                          {slot.card.isJoker ? "★" : RAMI_RANK_LABEL[slot.card.rank]}
                        </span>
                        <span>{m.symbol}</span>
                      </div>
                    );
                  })}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export function RamiBoardCanvas({
  publicData,
  localSeatIndex,
  localPlayerId,
  cameraPreset,
  canDrawStock,
  canDrawDiscard,
  highlightedMeldIds,
  onStockClick,
  onDiscardClick,
  onTableMeldClick,
  onOpponentFaceTap,
}: RamiBoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bubbleAnchorRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [activeBubble, setActiveBubble] = useState<ActiveSpeechBubble | null>(null);

  const activeBubbleRef = useRef<ActiveSpeechBubble | null>(null);
  activeBubbleRef.current = activeBubble;

  const propsRef = useRef({
    publicData,
    localSeatIndex,
    localPlayerId,
    cameraPreset,
    canDrawStock,
    canDrawDiscard,
    highlightedMeldIds,
    onStockClick,
    onDiscardClick,
    onTableMeldClick,
    onOpponentFaceTap,
  });
  propsRef.current = {
    publicData,
    localSeatIndex,
    localPlayerId,
    cameraPreset,
    canDrawStock,
    canDrawDiscard,
    highlightedMeldIds,
    onStockClick,
    onDiscardClick,
    onTableMeldClick,
    onOpponentFaceTap,
  };

  const bubbleSeqRef = useRef(0);
  const showBubbleForOpponent = (
    playerId: string,
    speakerName: string,
    speakerTitle: string,
    text: string,
    accent = "#fbbf24",
    durationMs = 2700
  ) => {
    const id = ++bubbleSeqRef.current;
    const bubble: ActiveSpeechBubble = {
      id,
      playerId,
      speakerName,
      speakerTitle,
      text,
      accent,
      expiresAt: performance.now() + durationMs,
    };
    setActiveBubble(bubble);
    window.setTimeout(() => {
      setActiveBubble((cur) => (cur?.id === id ? null : cur));
    }, durationMs);
  };

  const showBubbleRef = useRef(showBubbleForOpponent);
  showBubbleRef.current = showBubbleForOpponent;

  // Dynamic 3D scene imperative handle
  const sceneSyncRef = useRef<{
    syncBoard: (pub: RamiPublicViewData, seatIdx: number, highlightMelds: string[]) => void;
    setCameraPreset: (preset: CafeCameraPreset) => void;
    focusOnOpponent: (playerId: string, durationSec?: number) => void;
    triggerImpact: (shakeAmp?: number, fovPunch?: number) => void;
    rattleTea: (intensity?: number) => void;
    triggerReaction: (playerId: string, reaction: CafeReactionKind, customText?: string) => void;
    triggerReactionAll: (reaction: CafeReactionKind, excludePlayerId?: string) => void;
    getPrimaryOpponentId: () => string | null;
    spawnShockwave: (pos: THREE.Vector3, colorHex: number) => void;
    spawnFlight: (
      card: RamiCard | null,
      faceUp: boolean,
      start: THREE.Vector3,
      end: THREE.Vector3,
      delay?: number
    ) => void;
  } | null>(null);

  const lastAnimMoveSeqRef = useRef<number>(0);
  const lastAnimEmoteSeqRef = useRef<number>(0);

  // Build Three.js Shared Moroccan Café Stage + First-Person POV Rig once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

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

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    const initW = Math.max(320, container.clientWidth || window.innerWidth);
    const initH = Math.max(320, container.clientHeight || window.innerHeight);
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, initW / initH, 0.1, 90);

    // 1. Flagship Shared Moroccan Café Stage (Royal Blue Zellige Wide Table + 6 Unique Characters + Rattling Tea + Arches + Fanous!)
    const stage: MoroccanCafeStageHandle = createMoroccanCafeStage({
      scene,
      renderer,
      theme: "royal_blue",
      tableShape: "wide",
      cardBackTexture: createRamiCardBackTexture(),
      onTableSlamImpact: (_playerId, intensity) => {
        rig.triggerImpact(0.24 * intensity, -4.5 * intensity);
        ramiSound.playTableSlam();
      },
    });

    // 2. True First-Person Seated Moroccan Café POV Camera Rig!
    const rig = new CafePovCameraRig({
      camera,
      aspect: initW / initH,
      initialPreset: propsRef.current.cameraPreset,
      tableShape: "wide",
    });

    // 3. Rami 71 Table Piles, Melds, & Kinetic FX Groups
    const pilesGroup = new THREE.Group();
    scene.add(pilesGroup);

    const meldsGroup = new THREE.Group();
    scene.add(meldsGroup);

    const fxGroup = new THREE.Group();
    scene.add(fxGroup);

    // Stock Pile visual stack + clickable hitbox
    const stockGroup = new THREE.Group();
    stockGroup.position.copy(STOCK_POS);
    stockGroup.userData = { hitKind: "stock" };
    pilesGroup.add(stockGroup);

    const stockRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const stockRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.86, 28), stockRingMat);
    stockRing.rotation.x = -Math.PI / 2;
    stockRing.position.y = -0.04;
    stockGroup.add(stockRing);

    const stockCardsGroup = new THREE.Group();
    stockGroup.add(stockCardsGroup);

    // Discard Pile visual stack + clickable hitbox
    const discardGroup = new THREE.Group();
    discardGroup.position.copy(DISCARD_POS);
    discardGroup.userData = { hitKind: "discard" };
    pilesGroup.add(discardGroup);

    const discardRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const discardRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.86, 28), discardRingMat);
    discardRing.rotation.x = -Math.PI / 2;
    discardRing.position.y = -0.04;
    discardGroup.add(discardRing);

    const discardCardsGroup = new THREE.Group();
    discardGroup.add(discardCardsGroup);

    const flights: FlyingCardAnim[] = [];
    const shockwaves: ShockwaveRing[] = [];
    const gazeTargetTable = new THREE.Vector3(0, 0.25, -0.35);

    // Interactive 1-Finger Drag Look-Around + Micro-Parallax + Direct Face/Card Raycasting
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let isPointerDown = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let totalDragDist = 0;

    const handlePointerDown = (e: PointerEvent) => {
      isPointerDown = true;
      downX = e.clientX;
      downY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      totalDragDist = 0;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        rig.setPointerNormalized(nx, ny);
      }

      if (!isPointerDown) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      totalDragDist += Math.hypot(dx, dy);

      if (totalDragDist > 6) {
        rig.applyDragDelta(dx, dy);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const wasClick = isPointerDown && totalDragDist < 12 && Math.hypot(e.clientX - downX, e.clientY - downY) < 14;
      isPointerDown = false;
      if (!wasClick) return;

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      // 1. Check Direct Tap on ANY Opponent's 3D Face first -> Interactive Staredown!
      const faceHits = raycaster.intersectObjects(stage.getOpponentHitboxes(), true);
      if (faceHits.length > 0) {
        const hitInfo = stage.findOpponentFromHit(faceHits[0].object);
        if (hitInfo) {
          const reactionRes = stage.triggerReaction(hitInfo.playerId, "STAREDOWN");
          rig.focusOnOpponent(hitInfo.playerId, 1.95);
          rig.triggerImpact(0.09, -2.5);
          ramiSound.playStaredownSting();
          const pName =
            propsRef.current.publicData.players[hitInfo.playerId]?.name ??
            reactionRes?.archetype.nameAr ??
            "الخصم";
          if (reactionRes) {
            showBubbleRef.current(
              hitInfo.playerId,
              pName,
              reactionRes.archetype.titleAr,
              reactionRes.text,
              "#fbbf24",
              2800
            );
            propsRef.current.onOpponentFaceTap?.(
              hitInfo.playerId,
              reactionRes.archetype.titleAr,
              reactionRes.text
            );
          }
          return;
        }
      }

      // 2. Check Stock / Discard / Table Melds!
      const tableHits = raycaster.intersectObjects(
        [stockGroup, discardGroup, meldsGroup],
        true
      );
      for (const hit of tableHits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          if (obj.userData?.hitKind === "stock") {
            if (propsRef.current.canDrawStock) {
              propsRef.current.onStockClick?.();
            }
            return;
          }
          if (obj.userData?.hitKind === "discard") {
            if (propsRef.current.canDrawDiscard) {
              propsRef.current.onDiscardClick?.();
            }
            return;
          }
          if (obj.userData?.hitKind === "meld" && obj.userData?.meldId) {
            propsRef.current.onTableMeldClick?.(obj.userData.meldId as string);
            return;
          }
          obj = obj.parent;
        }
      }
    };

    const handlePointerCancel = () => {
      isPointerDown = false;
    };

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointermove", handlePointerMove);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);
    renderer.domElement.addEventListener("pointercancel", handlePointerCancel);

    // Helper: sync opponents + cards + melds cleanly
    const syncBoard = (
      pub: RamiPublicViewData,
      seatIdx: number,
      highlightMelds: string[]
    ) => {
      const totalSeats = pub.turnOrder.length;

      // 1. Sync Unique 3D Moroccan Café Characters via Shared Stage!
      const opponentConfigs: CafeOpponentConfig[] = [];
      for (const pid of pub.turnOrder) {
        const p = pub.players[pid];
        if (!p) continue;
        const slot = getRelativeSeatSlot(p.seatIndex, seatIdx, totalSeats);
        if (slot === "south") continue;
        opponentConfigs.push({
          playerId: pid,
          name: p.name,
          seatIndex: p.seatIndex,
          slot,
          cardCount: p.handCount,
          teamColor: p.colorHex,
          isActiveTurn: pub.phase === "PLAYING" && pub.activePlayerId === pid,
        });
      }
      stage.syncOpponents(opponentConfigs);

      // 2. Rebuild Stock Pile visual stack (disposing only temporary BoxGeometries, never cached textures!)
      while (stockCardsGroup.children.length > 0) {
        const child = stockCardsGroup.children[0];
        stockCardsGroup.remove(child);
        disposeRamiObjectTree(child);
      }
      const stackLayers = Math.min(8, Math.max(0, Math.ceil(pub.stockCount / 7)));
      for (let i = 0; i < stackLayers; i++) {
        const cm = buildRamiCardMesh(null, false, 1.05);
        cm.group.position.set(0, i * 0.03, 0);
        cm.group.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.025;
        stockCardsGroup.add(cm.group);
      }

      // 3. Rebuild Discard Pile top card
      while (discardCardsGroup.children.length > 0) {
        const child = discardCardsGroup.children[0];
        discardCardsGroup.remove(child);
        disposeRamiObjectTree(child);
      }
      if (pub.topDiscard) {
        const underCount = Math.min(3, Math.max(0, pub.discardCount - 1));
        for (let i = 0; i < underCount; i++) {
          const under = buildRamiCardMesh(null, false, 1.05);
          under.group.position.set(0, i * 0.022, 0);
          under.group.rotation.y = (i - 1) * 0.09;
          discardCardsGroup.add(under.group);
        }
        const topMesh = buildRamiCardMesh(pub.topDiscard, true, 1.05);
        topMesh.group.position.set(0, underCount * 0.022 + 0.02, 0);
        topMesh.group.rotation.y = 0.06;
        if (propsRef.current.canDrawDiscard) {
          topMesh.setHighlight("emerald");
        }
        discardCardsGroup.add(topMesh.group);
      }

      // 4. Rebuild 3D Table Melds cleanly across the Royal Blue Zellige table
      while (meldsGroup.children.length > 0) {
        const child = meldsGroup.children[0];
        meldsGroup.remove(child);
        disposeRamiObjectTree(child);
      }

      const melds: RamiTableMeld[] = pub.tableMelds ?? [];
      const cols = melds.length <= 4 ? 2 : melds.length <= 9 ? 3 : 4;
      const cellW = cols === 2 ? 4.4 : cols === 3 ? 3.5 : 2.75;
      const rowSpacing = melds.length > 6 ? 1.35 : 1.52;
      const startZ = -0.35;

      melds.forEach((meld, mIdx) => {
        const row = Math.floor(mIdx / cols);
        const col = mIdx % cols;
        const rowCount = Math.min(cols, melds.length - row * cols);
        const rowOffsetX = (rowCount - 1) * cellW * 0.5;

        const meldContainer = new THREE.Group();
        meldContainer.position.set(
          col * cellW - rowOffsetX,
          0.04,
          startZ + row * rowSpacing
        );
        meldContainer.userData = { hitKind: "meld", meldId: meld.id };

        const isHighlighted = highlightMelds.includes(meld.id);
        const slotCount = meld.slots.length;
        const cardScale = slotCount >= 7 ? 0.68 : slotCount >= 5 ? 0.76 : 0.86;
        const stepX = Math.min(0.44 * cardScale, 2.25 / Math.max(1, slotCount));
        const totalSpan = (slotCount - 1) * stepX;

        meld.slots.forEach((slot, sIdx) => {
          const cm = buildRamiCardMesh(slot.card, true, cardScale);
          cm.group.position.set(
            sIdx * stepX - totalSpan * 0.5,
            sIdx * 0.008,
            0
          );
          if (isHighlighted) {
            cm.setHighlight("emerald");
          } else if (slot.card.isJoker) {
            cm.setHighlight("gold");
          }
          meldContainer.add(cm.group);
        });

        meldsGroup.add(meldContainer);
      });
    };

    const spawnFlight = (
      card: RamiCard | null,
      faceUp: boolean,
      start: THREE.Vector3,
      end: THREE.Vector3,
      delay = 0
    ) => {
      const handle = buildRamiCardMesh(card, faceUp, 0.96);
      handle.group.position.copy(start);
      fxGroup.add(handle.group);
      flights.push({
        handle,
        startPos: start.clone(),
        endPos: end.clone(),
        peakY: 2.15,
        startRotY: (Math.random() - 0.5) * 0.5,
        endRotY: (Math.random() - 0.5) * 0.12,
        age: 0,
        duration: 0.42,
        delay,
      });
    };

    const spawnShockwave = (pos: THREE.Vector3, colorHex: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.68, 36), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pos.x, 0.08, pos.z);
      fxGroup.add(mesh);
      shockwaves.push({ mesh, age: 0, duration: 0.85 });
    };

    const getPrimaryOpponentId = (): string | null => {
      const opps = stage.getAllOpponents();
      if (opps.length === 0) return null;
      const pub = propsRef.current.publicData;
      const seatIdx = propsRef.current.localSeatIndex;
      const total = pub.turnOrder.length;
      const north = opps.find((o) => {
        const p = pub.players[o.playerId];
        return p && getRelativeSeatSlot(p.seatIndex, seatIdx, total) === "north";
      });
      return (north ?? opps[0]).playerId;
    };

    const triggerReactionWithBubble = (
      playerId: string,
      reaction: CafeReactionKind,
      customText?: string
    ) => {
      const res = stage.triggerReaction(playerId, reaction, customText);
      if (res) {
        const pName =
          propsRef.current.publicData.players[playerId]?.name ?? res.archetype.nameAr;
        const accent =
          reaction === "SHOCK"
            ? "#f87171"
            : reaction === "CELEBRATE" || reaction === "SMUG"
              ? "#34d399"
              : reaction === "NERVOUS"
                ? "#38bdf8"
                : "#fbbf24";
        showBubbleRef.current(
          playerId,
          pName,
          res.archetype.titleAr,
          res.text,
          accent,
          2600
        );
      }
    };

    sceneSyncRef.current = {
      syncBoard,
      setCameraPreset: (preset) => rig.setPreset(preset),
      focusOnOpponent: (playerId, durationSec = 1.85) =>
        rig.focusOnOpponent(playerId, durationSec),
      triggerImpact: (shakeAmp = 0.22, fovPunch = -4.5) =>
        rig.triggerImpact(shakeAmp, fovPunch),
      rattleTea: (intensity = 1.0) => stage.rattleTeaService(intensity),
      triggerReaction: triggerReactionWithBubble,
      triggerReactionAll: (reaction, excludePlayerId) =>
        stage.triggerReactionAll(reaction, excludePlayerId),
      getPrimaryOpponentId,
      spawnShockwave,
      spawnFlight,
    };

    // Initial sync
    syncBoard(
      propsRef.current.publicData,
      propsRef.current.localSeatIndex,
      propsRef.current.highlightedMeldIds
    );

    // ResizeObserver for crisp responsive framing on portrait mobile & desktop
    const handleResize = () => {
      const w = Math.max(320, container.clientWidth || window.innerWidth);
      const h = Math.max(320, container.clientHeight || window.innerHeight);
      rig.setAspect(w / h);
      renderer.setSize(w, h, false);
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(container);
    window.addEventListener("resize", handleResize);

    // Main Render & Animation Loop
    let rafId = 0;
    let lastTime = performance.now();
    const clockStart = lastTime;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = (now - clockStart) / 1000;

      const curProps = propsRef.current;

      // 1. Update First-Person POV Camera Rig
      rig.update(dt, elapsed, stage);

      // 2. Update Shared Moroccan Café Stage (6 unique characters, eye-tracking, hat-pop physics, rattling tea, swaying Fanous, motes!)
      const gaze =
        curProps.cameraPreset === "staredown" ? camera.position : gazeTargetTable;
      stage.update(dt, elapsed, camera, gaze);

      // 3. Pulse Stock & Discard highlights when it's your draw step
      stockRingMat.opacity = curProps.canDrawStock
        ? 0.56 + Math.sin(elapsed * 5.4) * 0.25
        : 0;
      discardRingMat.opacity = curProps.canDrawDiscard
        ? 0.62 + Math.sin(elapsed * 5.4 + 1.2) * 0.26
        : 0;

      // 4. Update parabolic card flights
      for (let i = flights.length - 1; i >= 0; i--) {
        const f = flights[i];
        f.age += dt;
        if (f.age < f.delay) continue;
        const t = Math.min(1, (f.age - f.delay) / f.duration);
        const eased = 1 - Math.pow(1 - t, 3);
        f.handle.group.position.lerpVectors(f.startPos, f.endPos, eased);
        f.handle.group.position.y += Math.sin(t * Math.PI) * f.peakY;
        f.handle.group.rotation.y = THREE.MathUtils.lerp(f.startRotY, f.endRotY, eased);
        if (t >= 1) {
          fxGroup.remove(f.handle.group);
          disposeRamiObjectTree(f.handle.group);
          flights.splice(i, 1);
        }
      }

      // 5. Update golden/emerald shockwave rings
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.age += dt;
        const t = Math.min(1, sw.age / sw.duration);
        const sc = 1 + t * 9.8;
        sw.mesh.scale.set(sc, sc, 1);
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
        if (t >= 1) {
          fxGroup.remove(sw.mesh);
          sw.mesh.geometry.dispose();
          (sw.mesh.material as THREE.Material).dispose();
          shockwaves.splice(i, 1);
        }
      }

      // 6. Live-project Floating Comic Darija Speech Bubble over opponent's 3D head!
      const bubble = activeBubbleRef.current;
      const bubbleEl = bubbleAnchorRef.current;
      if (bubble && bubbleEl) {
        const w = Math.max(320, container.clientWidth || window.innerWidth);
        const h = Math.max(320, container.clientHeight || window.innerHeight);
        const projected = stage.projectHeadToScreen(bubble.playerId, camera, w, h);
        if (projected && projected.visible) {
          const clampedX = THREE.MathUtils.clamp(projected.x, 96, w - 96);
          const clampedY = THREE.MathUtils.clamp(projected.y - 26, 78, h - 220);
          bubbleEl.style.left = `${clampedX}px`;
          bubbleEl.style.top = `${clampedY}px`;
          bubbleEl.style.opacity = "1";
        } else {
          bubbleEl.style.left = "50%";
          bubbleEl.style.top = "105px";
          bubbleEl.style.opacity = "1";
        }
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      renderer.domElement.removeEventListener("pointercancel", handlePointerCancel);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      sceneSyncRef.current = null;
      disposeRamiObjectTree(pilesGroup);
      disposeRamiObjectTree(meldsGroup);
      disposeRamiObjectTree(fxGroup);
      stage.dispose();
      renderer.dispose();
    };
  }, []);

  // Sync camera preset changes cleanly into CafePovCameraRig
  useEffect(() => {
    const sync = sceneSyncRef.current;
    if (!sync) return;
    sync.setCameraPreset(cameraPreset);
    if (cameraPreset === "staredown") {
      const targetId = sync.getPrimaryOpponentId();
      if (targetId) {
        sync.triggerReaction(targetId, "STAREDOWN");
        ramiSound.playStaredownSting();
      }
    }
  }, [cameraPreset]);

  // Re-sync 3D board & fire comedy reactions on gameplay moves & café emotes!
  useEffect(() => {
    const sync = sceneSyncRef.current;
    if (!sync) return;

    sync.syncBoard(publicData, localSeatIndex, highlightedMeldIds);

    // 1. Gameplay move animations & comedy character reactions
    const move = publicData.lastMove;
    if (move && move.seq > lastAnimMoveSeqRef.current) {
      lastAnimMoveSeqRef.current = move.seq;
      const actor = publicData.players[move.actorId];
      const slot = actor
        ? getRelativeSeatSlot(actor.seatIndex, localSeatIndex, publicData.turnOrder.length)
        : "south";
      const seatPos = getSeatLaunchPos(slot);
      const primaryOpp = sync.getPrimaryOpponentId();

      if (move.kind === "DRAW_STOCK") {
        sync.spawnFlight(null, false, STOCK_POS, seatPos);
      } else if (move.kind === "DRAW_DISCARD") {
        sync.spawnFlight(move.cards[0] ?? null, true, DISCARD_POS, seatPos);
      } else if (move.kind === "DISCARD") {
        sync.spawnFlight(move.cards[0] ?? null, true, seatPos, DISCARD_POS);
        // Tension! If anyone drops to <= 2 cards left, opponents get NERVOUS with sweat drops!
        if (actor && actor.handCount <= 2 && actor.handCount > 0) {
          sync.triggerReactionAll("NERVOUS", move.actorId);
          if (primaryOpp && primaryOpp !== move.actorId) {
            sync.triggerReaction(primaryOpp, "NERVOUS");
          }
        }
      } else if (move.kind === "OPEN_MELDS") {
        const cards = move.cards.slice(0, 6);
        cards.forEach((c, idx) => {
          sync.spawnFlight(
            c,
            true,
            seatPos,
            new THREE.Vector3((idx - cards.length * 0.5) * 0.55, 0.25, 0.3),
            idx * 0.055
          );
        });
        sync.spawnShockwave(new THREE.Vector3(0, 0.08, 0.2), 0xfbbf24);
        sync.rattleTea(1.15);
        sync.triggerImpact(0.34, -5.8);
        ramiSound.playHatPopBoing();

        // Actor slams table / smugs; ALL other opponents SHOCK with flying hats & glasses!
        if (move.actorId !== localPlayerId) {
          sync.triggerReaction(move.actorId, "TABLE_SLAM");
          sync.triggerReactionAll("SHOCK", move.actorId);
          sync.focusOnOpponent(move.actorId, 1.65);
        } else {
          sync.triggerReactionAll("SHOCK");
          if (primaryOpp) {
            sync.triggerReaction(primaryOpp, "SHOCK");
            sync.focusOnOpponent(primaryOpp, 1.55);
          }
        }
      } else if (move.kind === "JOKER_SWAP") {
        sync.spawnFlight(move.cards[0] ?? null, true, seatPos, new THREE.Vector3(0, 0.25, 0.35));
        sync.spawnShockwave(new THREE.Vector3(0, 0.08, 0.35), 0xa855f7);
        sync.rattleTea(0.8);
        sync.triggerImpact(0.24, -4.2);
        ramiSound.playHatPopBoing();

        if (move.actorId !== localPlayerId) {
          sync.triggerReaction(move.actorId, "SMUG");
        } else if (primaryOpp) {
          sync.triggerReaction(primaryOpp, "SHOCK");
          sync.focusOnOpponent(primaryOpp, 1.45);
        }
      } else if (move.kind === "LAY_MELD" || move.kind === "LAY_OFF") {
        sync.spawnFlight(move.cards[0] ?? null, true, seatPos, new THREE.Vector3(0, 0.25, 0.4));
        sync.spawnShockwave(new THREE.Vector3(0, 0.08, 0.4), 0x34d399);
        sync.triggerImpact(0.14, -2.5);
        if (move.actorId !== localPlayerId) {
          sync.triggerReaction(move.actorId, "SMUG");
        } else if (actor && actor.handCount <= 2 && primaryOpp) {
          sync.triggerReaction(primaryOpp, "NERVOUS");
        }
      } else if (move.kind === "RAMI" || move.kind === "RAMI_SEC") {
        sync.spawnShockwave(new THREE.Vector3(0, 0.08, 0), 0xf59e0b);
        sync.rattleTea(1.3);
        sync.triggerImpact(0.46, -7.0);
        ramiSound.playHatPopBoing();
        if (move.actorId !== localPlayerId) {
          sync.triggerReaction(move.actorId, "CELEBRATE");
          sync.triggerReactionAll("SHOCK", move.actorId);
          sync.focusOnOpponent(move.actorId, 2.2);
        } else {
          sync.triggerReactionAll("SHOCK");
          if (primaryOpp) {
            sync.triggerReaction(primaryOpp, "SHOCK");
          }
        }
      }
    }

    // 2. Interactive Moroccan Café Emote Buttons -> Instant Physical 3D Stage Comedy!
    const emoteEv = publicData.lastEmote;
    if (emoteEv && emoteEv.seq > lastAnimEmoteSeqRef.current) {
      lastAnimEmoteSeqRef.current = emoteEv.seq;
      const targetOpp =
        emoteEv.actorId !== localPlayerId
          ? emoteEv.actorId
          : sync.getPrimaryOpponentId();

      if (emoteEv.emote === "🤨") {
        // Staredown!
        if (targetOpp) {
          sync.triggerReaction(targetOpp, "STAREDOWN");
          sync.focusOnOpponent(targetOpp, 1.85);
          ramiSound.playStaredownSting();
        }
      } else if (emoteEv.emote === "🫖") {
        // Sip Atay!
        sync.rattleTea(0.45);
        ramiSound.playSipAtay();
        if (targetOpp) {
          sync.triggerReaction(targetOpp, "SIP_ATAY");
        }
      } else if (emoteEv.emote === "🔥") {
        // Table Slam!
        sync.rattleTea(1.15);
        sync.triggerImpact(0.32, -5.2);
        ramiSound.playTableSlam();
        if (targetOpp) {
          sync.triggerReaction(targetOpp, "SHOCK");
          sync.triggerReactionAll("SHOCK", emoteEv.actorId);
          sync.focusOnOpponent(targetOpp, 1.5);
        }
      } else if (emoteEv.emote === "😈") {
        // Nari! Cheeky taunt -> opponents get nervous/glare!
        sync.triggerImpact(0.16, -3.2);
        ramiSound.playEmoteClink();
        if (targetOpp) {
          sync.triggerReaction(targetOpp, "NERVOUS");
        }
      }
    }
  }, [
    publicData,
    localSeatIndex,
    localPlayerId,
    highlightedMeldIds,
    canDrawStock,
    canDrawDiscard,
  ]);

  if (webglFailed) {
    return (
      <Rami2DFallbackTable
        publicData={publicData}
        canDrawStock={canDrawStock}
        canDrawDiscard={canDrawDiscard}
        highlightedMeldIds={highlightedMeldIds}
        onStockClick={onStockClick}
        onDiscardClick={onDiscardClick}
        onTableMeldClick={onTableMeldClick}
      />
    );
  }

  return (
    <div className="rami-canvas-layer">
      <div
        ref={containerRef}
        className="w-full h-full"
        aria-label="طابلة رامي 71 المغربي ثلاثية الأبعاد"
      />

      {/* Dramatic Staredown Vignette Overlay */}
      {cameraPreset === "staredown" && (
        <div className="rami-staredown-vignette pointer-events-none absolute inset-0 z-10" />
      )}

      {/* Floating Comic Darija Speech Bubble Projected Directly Over 3D Opponent Head! */}
      {activeBubble && (
        <div
          ref={bubbleAnchorRef}
          key={activeBubble.id}
          dir="rtl"
          className="rami-speech-bubble pointer-events-none fixed z-30 max-w-[215px] sm:max-w-[260px]"
          style={{ left: "50%", top: "105px", opacity: 0 }}
        >
          <div
            className="relative rounded-2xl bg-[#fffef6] text-slate-900 px-3 py-2 shadow-2xl border-2"
            style={{ borderColor: activeBubble.accent }}
          >
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="text-[11px] font-black text-amber-800">
                {activeBubble.speakerName}
              </span>
              <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-900 font-bold">
                {activeBubble.speakerTitle}
              </span>
            </div>
            <p className="text-xs sm:text-[13px] font-extrabold leading-snug text-slate-900">
              {activeBubble.text}
            </p>
            {/* Comic speech bubble pointer tail */}
            <div
              className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rotate-45 bg-[#fffef6] border-r-2 border-b-2"
              style={{ borderColor: activeBubble.accent }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
