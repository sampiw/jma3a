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
  buildCafeOpponentAvatar,
  buildRamiCafeBackdrop,
  buildRamiCafeTable,
  buildRamiCardMesh,
  buildRamiTeaService,
  CafeOpponentAvatarHandle,
  createRamiCafeEnvMap,
  disposeRamiObjectTree,
  getRamiCardDataUrl,
  RamiCardMeshHandle,
} from "./ramiArt";

export type RamiCameraPreset = "3d" | "staredown" | "top";

export interface RamiBoardCanvasProps {
  publicData: RamiPublicViewData;
  localSeatIndex: number;
  cameraPreset: RamiCameraPreset;
  canDrawStock: boolean;
  canDrawDiscard: boolean;
  highlightedMeldIds: string[];
  onStockClick?: () => void;
  onDiscardClick?: () => void;
  onTableMeldClick?: (meldId: string) => void;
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
      return new THREE.Vector3(0, 1.35, 5.4);
    case "north":
      return new THREE.Vector3(0, 1.45, -4.7);
    case "east":
      return new THREE.Vector3(6.2, 1.45, -0.35);
    case "west":
      return new THREE.Vector3(-6.2, 1.45, -0.35);
  }
}

const STOCK_POS = new THREE.Vector3(-1.35, 0.14, -2.15);
const DISCARD_POS = new THREE.Vector3(0.45, 0.14, -2.15);

function computeCameraFraming(
  aspect: number,
  preset: RamiCameraPreset
): { pos: THREE.Vector3; lookAt: THREE.Vector3; fov: number } {
  const safeAspect = Math.max(0.42, Math.min(2.3, aspect));
  const isPortrait = safeAspect < 0.85;

  if (preset === "staredown") {
    // Eye-level Moroccan café staredown: look directly across the tea & cards into opponents' eyes!
    return {
      pos: new THREE.Vector3(0, isPortrait ? 2.55 : 2.35, isPortrait ? 7.6 : 6.4),
      lookAt: new THREE.Vector3(0, 1.48, -4.8),
      fov: isPortrait ? 50 : 44,
    };
  }

  if (preset === "top") {
    const fov = isPortrait ? 48 : 42;
    const halfV = THREE.MathUtils.degToRad(fov * 0.5);
    const desiredHalfW = isPortrait ? 6.2 : 6.9;
    const minDist = desiredHalfW / Math.max(0.18, Math.tan(halfV) * safeAspect);
    const dist = THREE.MathUtils.clamp(Math.max(15.2, minDist), 13.5, 28);
    return {
      pos: new THREE.Vector3(0, dist, isPortrait ? 2.8 : 1.5),
      lookAt: new THREE.Vector3(0, 0, isPortrait ? 1.45 : 0.25),
      fov,
    };
  }

  // Default "3d" first-person seated café view: shows full table, melds, tea service, AND seated opponents!
  const fov = isPortrait ? 48 : 44;
  const halfV = THREE.MathUtils.degToRad(fov * 0.5);
  const desiredHalfW = isPortrait ? 5.9 : 7.1;
  const minDist = desiredHalfW / Math.max(0.18, Math.tan(halfV) * safeAspect);
  const dist = THREE.MathUtils.clamp(Math.max(13.2, minDist), 12.2, 24.5);

  const lookAt = new THREE.Vector3(0, 0.3, isPortrait ? 0.95 : -0.35);
  const polar = isPortrait ? 0.86 : 0.92; // Seated eye angle so opponents across the table are prominently visible!
  const pos = new THREE.Vector3(
    0,
    Math.cos(polar) * dist + 1.15,
    lookAt.z + Math.sin(polar) * dist
  );

  return { pos, lookAt, fov };
}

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
          "radial-gradient(circle at 50% 40%, #0f6e52 0%, #063b2b 62%, #1a1009 100%)",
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
            <span className="text-[10px] text-emerald-100/70">الطابلة</span>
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
  cameraPreset,
  canDrawStock,
  canDrawDiscard,
  highlightedMeldIds,
  onStockClick,
  onDiscardClick,
  onTableMeldClick,
}: RamiBoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Latest props synced to animation loop via refs
  const propsRef = useRef({
    publicData,
    localSeatIndex,
    cameraPreset,
    canDrawStock,
    canDrawDiscard,
    highlightedMeldIds,
    onStockClick,
    onDiscardClick,
    onTableMeldClick,
  });
  propsRef.current = {
    publicData,
    localSeatIndex,
    cameraPreset,
    canDrawStock,
    canDrawDiscard,
    highlightedMeldIds,
    onStockClick,
    onDiscardClick,
    onTableMeldClick,
  };

  // Dynamic 3D scene handles stored in refs so state updates sync cleanly without rebuilding WebGL
  const sceneSyncRef = useRef<{
    syncBoard: (pub: RamiPublicViewData, seatIdx: number, highlightMelds: string[]) => void;
    triggerShake: (amount: number) => void;
    spawnShockwave: (pos: THREE.Vector3, colorHex: number) => void;
    spawnFlight: (card: RamiCard | null, faceUp: boolean, start: THREE.Vector3, end: THREE.Vector3, delay?: number) => void;
    triggerOpponentReaction: (kind: "shock" | "glare" | "amused" | "stare", excludeId?: string) => void;
  } | null>(null);

  const lastAnimMoveSeqRef = useRef<number>(0);
  const lastAnimEmoteSeqRef = useRef<number>(0);

  // Build Three.js Moroccan Café Scene once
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
    scene.background = new THREE.Color(0x1b1008);
    scene.fog = new THREE.FogExp2(0x1b1008, 0.022);

    const envTex = createRamiCafeEnvMap(renderer);
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(45, initW / initH, 0.1, 80);
    const startFrame = computeCameraFraming(initW / initH, propsRef.current.cameraPreset);
    camera.position.copy(startFrame.pos);
    camera.fov = startFrame.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(startFrame.lookAt);

    // Warm Moroccan café lighting rig
    const hemiLight = new THREE.HemisphereLight(0xffe8b6, 0x26150b, 1.05);
    scene.add(hemiLight);

    const mainKey = new THREE.DirectionalLight(0xfff1d6, 1.35);
    mainKey.position.set(4.5, 11.5, 5.5);
    mainKey.castShadow = true;
    mainKey.shadow.mapSize.set(1024, 1024);
    mainKey.shadow.camera.near = 2;
    mainKey.shadow.camera.far = 28;
    const d = 10;
    mainKey.shadow.camera.left = -d;
    mainKey.shadow.camera.right = d;
    mainKey.shadow.camera.top = d;
    mainKey.shadow.camera.bottom = -d;
    scene.add(mainKey);

    const fillLight = new THREE.DirectionalLight(0x34d399, 0.35);
    fillLight.position.set(-6, 5, -5);
    scene.add(fillLight);

    // Table, Backdrop, & Tea Service
    const tableGroup = buildRamiCafeTable();
    scene.add(tableGroup);

    const backdrop = buildRamiCafeBackdrop();
    scene.add(backdrop.group);

    const teaService = buildRamiTeaService();
    teaService.group.position.set(4.65, 0.02, -2.65);
    scene.add(teaService.group);

    // Dynamic groups
    const opponentsGroup = new THREE.Group();
    scene.add(opponentsGroup);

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
    const stockRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.84, 24), stockRingMat);
    stockRing.rotation.x = -Math.PI / 2;
    stockRing.position.y = -0.1;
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
    const discardRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.84, 24), discardRingMat);
    discardRing.rotation.x = -Math.PI / 2;
    discardRing.position.y = -0.1;
    discardGroup.add(discardRing);

    const discardCardsGroup = new THREE.Group();
    discardGroup.add(discardCardsGroup);

    // Tracked opponents map & animations
    const opponentHandles = new Map<string, CafeOpponentAvatarHandle>();
    const flights: FlyingCardAnim[] = [];
    const shockwaves: ShockwaveRing[] = [];
    let shakeIntensity = 0;

    // Smooth camera state
    const curCamPos = startFrame.pos.clone();
    const curLookAt = startFrame.lookAt.clone();
    let curFov = startFrame.fov;

    // Interactive click raycaster
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 14) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const hits = raycaster.intersectObjects(
        [stockGroup, discardGroup, meldsGroup],
        true
      );
      for (const hit of hits) {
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

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);

    // Sync function that reconciles opponents, stock/discard stacks, and 3D table melds
    const syncBoard = (
      pub: RamiPublicViewData,
      seatIdx: number,
      highlightMelds: string[]
    ) => {
      const totalSeats = pub.turnOrder.length;

      // 1. Reconcile Seated Moroccan Café Opponents
      const activeOppIds = new Set<string>();
      let styleCounter = 0;
      for (const pid of pub.turnOrder) {
        const p = pub.players[pid];
        if (!p) continue;
        const slot = getRelativeSeatSlot(p.seatIndex, seatIdx, totalSeats);
        if (slot === "south") continue; // Local player sits in first-person!
        activeOppIds.add(pid);

        let handle = opponentHandles.get(pid);
        if (!handle || handle.seatSlot !== slot) {
          if (handle) {
            opponentsGroup.remove(handle.group);
            disposeRamiObjectTree(handle.group);
          }
          handle = buildCafeOpponentAvatar(pid, slot, styleCounter);
          opponentsGroup.add(handle.group);
          opponentHandles.set(pid, handle);
        }
        styleCounter++;
        handle.setHandCount(p.handCount);
        handle.setActiveTurn(pub.phase === "PLAYING" && pub.activePlayerId === pid);
        handle.setOpened(p.hasOpened);
      }

      for (const [id, handle] of Array.from(opponentHandles.entries())) {
        if (!activeOppIds.has(id)) {
          opponentsGroup.remove(handle.group);
          disposeRamiObjectTree(handle.group);
          opponentHandles.delete(id);
        }
      }

      // 2. Rebuild Stock Pile visual stack
      while (stockCardsGroup.children.length > 0) {
        const child = stockCardsGroup.children[0];
        stockCardsGroup.remove(child);
        disposeRamiObjectTree(child);
      }
      const stackLayers = Math.min(8, Math.max(0, Math.ceil(pub.stockCount / 7)));
      for (let i = 0; i < stackLayers; i++) {
        const cm = buildRamiCardMesh(null, false, 1.05);
        cm.group.position.set(0, i * 0.032, 0);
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
          under.group.position.set(0, i * 0.024, 0);
          under.group.rotation.y = (i - 1) * 0.09;
          discardCardsGroup.add(under.group);
        }
        const topMesh = buildRamiCardMesh(pub.topDiscard, true, 1.05);
        topMesh.group.position.set(0, underCount * 0.024 + 0.02, 0);
        topMesh.group.rotation.y = 0.06;
        if (propsRef.current.canDrawDiscard) {
          topMesh.setHighlight("emerald");
        }
        discardCardsGroup.add(topMesh.group);
      }

      // 4. Rebuild 3D Table Melds cleanly across the felt surface
      while (meldsGroup.children.length > 0) {
        const child = meldsGroup.children[0];
        meldsGroup.remove(child);
        disposeRamiObjectTree(child);
      }

      const melds: RamiTableMeld[] = pub.tableMelds ?? [];
      const cols = melds.length <= 4 ? 2 : melds.length <= 9 ? 3 : 4;
      const cellW = cols === 2 ? 4.4 : cols === 3 ? 3.5 : 2.7;
      const rowSpacing = melds.length > 6 ? 1.38 : 1.55;
      const startZ = -0.35;

      melds.forEach((meld, mIdx) => {
        const row = Math.floor(mIdx / cols);
        const col = mIdx % cols;
        const rowCount = Math.min(cols, melds.length - row * cols);
        const rowOffsetX = ((rowCount - 1) * cellW) * 0.5;

        const meldContainer = new THREE.Group();
        meldContainer.position.set(
          col * cellW - rowOffsetX,
          0.08,
          startZ + row * rowSpacing
        );
        meldContainer.userData = { hitKind: "meld", meldId: meld.id };

        const isHighlighted = highlightMelds.includes(meld.id);
        const slotCount = meld.slots.length;
        const cardScale = slotCount >= 7 ? 0.68 : slotCount >= 5 ? 0.76 : 0.84;
        const stepX = Math.min(0.42 * cardScale, 2.2 / Math.max(1, slotCount));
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
        peakY: 2.2,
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
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.65, 36), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pos.x, 0.14, pos.z);
      fxGroup.add(mesh);
      shockwaves.push({ mesh, age: 0, duration: 0.85 });
    };

    const triggerShake = (amount: number) => {
      shakeIntensity = Math.max(shakeIntensity, amount);
    };

    const triggerOpponentReaction = (
      kind: "shock" | "glare" | "amused" | "stare",
      excludeId?: string
    ) => {
      for (const [pid, handle] of opponentHandles.entries()) {
        if (excludeId && pid === excludeId) continue;
        handle.triggerReaction(kind, kind === "shock" ? 3.2 : 2.5);
      }
    };

    sceneSyncRef.current = {
      syncBoard,
      triggerShake,
      spawnShockwave,
      spawnFlight,
      triggerOpponentReaction,
    };

    // Initial sync
    syncBoard(
      propsRef.current.publicData,
      propsRef.current.localSeatIndex,
      propsRef.current.highlightedMeldIds
    );

    // ResizeObserver for crisp responsive viewport on mobile & desktop
    const handleResize = () => {
      const w = Math.max(320, container.clientWidth || window.innerWidth);
      const h = Math.max(320, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      renderer.setSize(w, h, false);
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(container);
    window.addEventListener("resize", handleResize);

    // Animation loop
    let rafId = 0;
    let lastTime = performance.now();
    const clockStart = lastTime;
    const lookTargetTable = new THREE.Vector3(0, 0.35, 0.15);

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = (now - clockStart) / 1000;

      const curProps = propsRef.current;
      const w = Math.max(320, container.clientWidth || window.innerWidth);
      const h = Math.max(320, container.clientHeight || window.innerHeight);
      const targetFrame = computeCameraFraming(w / h, curProps.cameraPreset);

      const camSmooth = 1 - Math.exp(-dt * 5.8);
      curCamPos.lerp(targetFrame.pos, camSmooth);
      curLookAt.lerp(targetFrame.lookAt, camSmooth);
      curFov += (targetFrame.fov - curFov) * camSmooth;

      // Apply micro camera shake on Tahbita 71 / Rami!
      let sx = 0;
      let sy = 0;
      if (shakeIntensity > 0.001) {
        sx = (Math.random() - 0.5) * shakeIntensity;
        sy = (Math.random() - 0.5) * shakeIntensity;
        shakeIntensity *= Math.exp(-dt * 6.5);
      }

      camera.position.set(curCamPos.x + sx, curCamPos.y + sy, curCamPos.z);
      camera.fov = curFov;
      camera.updateProjectionMatrix();
      camera.lookAt(curLookAt);

      // Update Moroccan café tea steam & Fanous lanterns
      teaService.update(elapsed);
      backdrop.update(elapsed);

      // Pulse interactive Stock & Discard highlights when it's your draw step
      stockRingMat.opacity = curProps.canDrawStock
        ? 0.52 + Math.sin(elapsed * 5.4) * 0.25
        : 0;
      discardRingMat.opacity = curProps.canDrawDiscard
        ? 0.58 + Math.sin(elapsed * 5.4 + 1.2) * 0.26
        : 0;

      // Update seated Moroccan café opponents (eye-tracking locks onto camera in Staredown POV!)
      const isStaredown = curProps.cameraPreset === "staredown";
      const gazeTarget = isStaredown ? camera.position : lookTargetTable;
      for (const handle of opponentHandles.values()) {
        handle.update(elapsed, dt, gazeTarget, isStaredown);
      }

      // Update parabolic card flights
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

      // Update golden shockwave rings
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.age += dt;
        const t = Math.min(1, sw.age / sw.duration);
        const sc = 1 + t * 9.5;
        sw.mesh.scale.set(sc, sc, 1);
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
        if (t >= 1) {
          fxGroup.remove(sw.mesh);
          sw.mesh.geometry.dispose();
          (sw.mesh.material as THREE.Material).dispose();
          shockwaves.splice(i, 1);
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
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      sceneSyncRef.current = null;
      disposeRamiObjectTree(scene);
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  // Re-sync 3D board & trigger animations whenever publicData / highlights change
  useEffect(() => {
    const sync = sceneSyncRef.current;
    if (!sync) return;

    sync.syncBoard(publicData, localSeatIndex, highlightedMeldIds);

    // Animate newly recorded moves!
    const move = publicData.lastMove;
    if (move && move.seq > lastAnimMoveSeqRef.current) {
      lastAnimMoveSeqRef.current = move.seq;
      const actor = publicData.players[move.actorId];
      const slot = actor
        ? getRelativeSeatSlot(actor.seatIndex, localSeatIndex, publicData.turnOrder.length)
        : "south";
      const seatPos = getSeatLaunchPos(slot);

      if (move.kind === "DRAW_STOCK") {
        sync.spawnFlight(null, false, STOCK_POS, seatPos);
      } else if (move.kind === "DRAW_DISCARD") {
        sync.spawnFlight(move.cards[0] ?? null, true, DISCARD_POS, seatPos);
      } else if (move.kind === "DISCARD") {
        sync.spawnFlight(move.cards[0] ?? null, true, seatPos, DISCARD_POS);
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
        sync.spawnShockwave(new THREE.Vector3(0, 0.14, 0.2), 0xfbbf24);
        sync.triggerShake(0.32);
        sync.triggerOpponentReaction("shock", move.actorId);
      } else if (move.kind === "LAY_MELD" || move.kind === "LAY_OFF" || move.kind === "JOKER_SWAP") {
        sync.spawnFlight(
          move.cards[0] ?? null,
          true,
          seatPos,
          new THREE.Vector3(0, 0.25, 0.4)
        );
        sync.spawnShockwave(new THREE.Vector3(0, 0.14, 0.4), 0x34d399);
        if (move.kind === "JOKER_SWAP") {
          sync.triggerOpponentReaction("shock", move.actorId);
        }
      } else if (move.kind === "RAMI" || move.kind === "RAMI_SEC") {
        sync.spawnShockwave(new THREE.Vector3(0, 0.14, 0), 0xf59e0b);
        sync.triggerShake(0.45);
        sync.triggerOpponentReaction("shock", move.actorId);
      }
    }

    // Animate opponent eye-contact reactions to Moroccan café emotes!
    const emoteEv = publicData.lastEmote;
    if (emoteEv && emoteEv.seq > lastAnimEmoteSeqRef.current) {
      lastAnimEmoteSeqRef.current = emoteEv.seq;
      const reaction =
        emoteEv.emote === "🤨"
          ? "stare"
          : emoteEv.emote === "😈"
            ? "glare"
            : emoteEv.emote === "🔥"
              ? "shock"
              : "amused";
      sync.triggerOpponentReaction(reaction, emoteEv.actorId);
    }
  }, [publicData, localSeatIndex, highlightedMeldIds, canDrawStock, canDrawDiscard]);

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
    <div
      ref={containerRef}
      className="rami-canvas-layer"
      aria-label="طابلة رامي 71 المغربي ثلاثية الأبعاد"
    />
  );
}
