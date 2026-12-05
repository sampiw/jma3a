"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  ALL_TOKEN_COLORS,
  CardTier,
  GEM_META,
  GemColor,
  KenzPublicViewData,
  TokenColor,
} from "@/games/kenz3d/types";
import {
  buildBazaarTable,
  buildGemStackGroup,
  buildMerchantCardMesh,
  buildNobleMedallionMesh,
  createDisposableBucket,
  createKenzFxSystem,
  createSoukEnvMap,
  disposeObjectTree,
  KenzFxSystem,
  TABLE_LAYOUT,
} from "./kenzArt";

export type KenzCameraPreset = "3d" | "top" | "cinema";

export interface KenzBoardCanvasProps {
  publicData: KenzPublicViewData;
  affordableCardIds: string[];
  selectedGems: Partial<Record<GemColor, number>>;
  cameraPreset: KenzCameraPreset;
  onTapGem3D: (color: GemColor) => void;
  onTapCard3D: (cardId: string) => void;
}

function getCameraGoal(
  preset: KenzCameraPreset,
  aspect: number,
  elapsed: number
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  // Auto-zoom out gracefully on narrow portrait viewports so full table fits
  const aspectScale = aspect < 1 ? Math.min(1.58, 1.04 / Math.max(0.55, aspect)) : 1;

  if (preset === "top") {
    return {
      pos: new THREE.Vector3(0, 14.5 * aspectScale, 2.2),
      target: new THREE.Vector3(0, 0, -0.2),
    };
  }
  if (preset === "cinema") {
    const angle = Math.sin(elapsed * 0.28) * 0.42;
    const dist = 11.4 * aspectScale;
    return {
      pos: new THREE.Vector3(
        Math.sin(angle) * dist,
        6.2 * Math.max(1, aspectScale * 0.92),
        Math.cos(angle) * dist + 0.5
      ),
      target: new THREE.Vector3(0, 0.25, -0.35),
    };
  }
  // Default "3d" luxury bazaar perspective
  return {
    pos: new THREE.Vector3(0, 9.6 * aspectScale, 9.2 * aspectScale),
    target: new THREE.Vector3(0, 0.15, 0.1),
  };
}

export function KenzBoardCanvas({
  publicData,
  affordableCardIds,
  selectedGems,
  cameraPreset,
  onTapGem3D,
  onTapCard3D,
}: KenzBoardCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Refs for latest callbacks & state inside RAF loop
  const onTapGemRef = useRef(onTapGem3D);
  const onTapCardRef = useRef(onTapCard3D);
  const presetRef = useRef<KenzCameraPreset>(cameraPreset);
  onTapGemRef.current = onTapGem3D;
  onTapCardRef.current = onTapCard3D;
  presetRef.current = cameraPreset;

  // Dynamic 3D scene handles
  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    gemGroup: THREE.Group;
    cardGroup: THREE.Group;
    nobleGroup: THREE.Group;
    fx: KenzFxSystem;
    spotlight: {
      active: boolean;
      age: number;
      duration: number;
      focusPos: THREE.Vector3;
    };
    shake: { intensity: number };
    pointerNdc: THREE.Vector2;
  } | null>(null);

  const lastHandledSeqRef = useRef<number>(publicData.lastEvent?.seq ?? 0);

  // Initialize Three.js WebGL Scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bucket = createDisposableBucket();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 200);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0b0710");
    scene.fog = new THREE.FogExp2("#0b0710", 0.024);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 80);
    const initGoal = getCameraGoal(presetRef.current, width / height, 0);
    camera.position.copy(initGoal.pos);
    camera.lookAt(initGoal.target);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Warm Moroccan souk PMREM environment
    const envMap = createSoukEnvMap(renderer);
    scene.environment = envMap;

    // Warm souk lighting rig
    const hemi = new THREE.HemisphereLight("#ffedd5", "#1e1b4b", 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight("#fff3d6", 1.85);
    keyLight.position.set(5.5, 13, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 32;
    const d = 9;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0008;
    scene.add(keyLight);

    // Two warm amber lantern point lights flanking the back rail
    const lanternLeft = new THREE.PointLight("#fbbf24", 14, 14, 1.5);
    lanternLeft.position.set(-5.6, 1.8, -4.2);
    scene.add(lanternLeft);

    const lanternRight = new THREE.PointLight("#fbbf24", 14, 14, 1.5);
    lanternRight.position.set(5.6, 1.8, -4.2);
    scene.add(lanternRight);

    // Subtle cool emerald rim from front
    const rimLight = new THREE.PointLight("#34d399", 5.5, 18, 1.6);
    rimLight.position.set(0, 3.2, 7.2);
    scene.add(rimLight);

    // Build luxury Moroccan velvet-and-brass table
    const tableGroup = buildBazaarTable(bucket);
    scene.add(tableGroup);

    // Dynamic layers
    const gemGroup = new THREE.Group();
    const cardGroup = new THREE.Group();
    const nobleGroup = new THREE.Group();
    scene.add(gemGroup);
    scene.add(cardGroup);
    scene.add(nobleGroup);

    const fx = createKenzFxSystem(scene);

    const stateHandle = {
      scene,
      camera,
      gemGroup,
      cardGroup,
      nobleGroup,
      fx,
      spotlight: {
        active: false,
        age: 0,
        duration: 1.25,
        focusPos: new THREE.Vector3(0, 0.2, 0),
      },
      shake: { intensity: 0 },
      pointerNdc: new THREE.Vector2(0, 0),
    };
    sceneRefs.current = stateHandle;

    // Raycaster for direct 3D gem & card clicks
    const raycaster = new THREE.Raycaster();
    let downX = 0;
    let downY = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      stateHandle.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      stateHandle.pointerNdc.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    };

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 14) return; // Ignore drag/scroll gestures

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -(((e.clientY - rect.top) / rect.height) * 2 - 1)
      );
      raycaster.setFromCamera(ndc, camera);

      const hits = raycaster.intersectObjects(
        [...gemGroup.children, ...cardGroup.children],
        true
      );
      for (const hit of hits) {
        const ud = hit.object.userData;
        if (ud?.interactKind === "GEM_BANK" && ud.gemColor && ud.gemColor !== "gold") {
          onTapGemRef.current(ud.gemColor as GemColor);
          return;
        }
        if (ud?.interactKind === "MARKET_CARD" && ud.cardId) {
          onTapCardRef.current(ud.cardId as string);
          return;
        }
      }
    };

    renderer.domElement.addEventListener("pointermove", handlePointerMove);
    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);

    const ro = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 100);
      const h = Math.max(container.clientHeight, 100);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Smooth animation loop
    const clock = new THREE.Clock();
    const currentCamTarget = initGoal.target.clone();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      // Animate lantern gentle flicker
      const flicker = 13.5 + Math.sin(elapsed * 5.2) * 1.1 + Math.cos(elapsed * 8.7) * 0.6;
      lanternLeft.intensity = flicker;
      lanternRight.intensity = flicker * 0.96;

      // Pulse affordable glow plinths & selected gem halos
      cardGroup.traverse((obj) => {
        if (obj.name === "affordable_glow") {
          const mat = (obj as THREE.Mesh).material as THREE.MeshBasicMaterial;
          mat.opacity = 0.28 + Math.sin(elapsed * 5.0) * 0.18;
        }
      });
      gemGroup.traverse((obj) => {
        if (obj.name === "selection_halo") {
          const s = 1 + Math.sin(elapsed * 6.5) * 0.07;
          obj.scale.set(s, s, 1);
        }
      });

      // Camera target & position calculation
      const baseGoal = getCameraGoal(presetRef.current, camera.aspect, elapsed);
      const desiredPos = baseGoal.pos.clone();
      const desiredTarget = baseGoal.target.clone();

      // Subtle breathing & mouse parallax
      desiredPos.x += stateHandle.pointerNdc.x * 0.42 + Math.sin(elapsed * 0.7) * 0.12;
      desiredPos.y += stateHandle.pointerNdc.y * 0.22 + Math.cos(elapsed * 0.55) * 0.08;

      // Hero spotlight dolly-in on big card purchase or Royal Patron visit
      if (stateHandle.spotlight.active) {
        stateHandle.spotlight.age += dt;
        const p = stateHandle.spotlight.age / stateHandle.spotlight.duration;
        if (p >= 1) {
          stateHandle.spotlight.active = false;
        } else {
          // Smooth bell curve dolly toward focusPos
          const pull = Math.sin(p * Math.PI);
          const spotlightPos = stateHandle.spotlight.focusPos
            .clone()
            .add(new THREE.Vector3(0, 4.4, 4.2));
          desiredPos.lerp(spotlightPos, pull * 0.58);
          desiredTarget.lerp(stateHandle.spotlight.focusPos, pull * 0.72);
        }
      }

      const damp = 1 - Math.exp(-dt * 5.5);
      camera.position.lerp(desiredPos, damp);
      currentCamTarget.lerp(desiredTarget, damp);

      // Micro camera shake decay
      if (stateHandle.shake.intensity > 0.002) {
        const s = stateHandle.shake.intensity;
        camera.position.x += (Math.random() - 0.5) * s;
        camera.position.y += (Math.random() - 0.5) * s * 0.8;
        stateHandle.shake.intensity *= Math.exp(-dt * 8.5);
      } else {
        stateHandle.shake.intensity = 0;
      }

      camera.lookAt(currentCamTarget);
      fx.update(dt, elapsed);
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      fx.dispose();
      disposeObjectTree(gemGroup);
      disposeObjectTree(cardGroup);
      disposeObjectTree(nobleGroup);
      envMap.dispose();
      bucket.dispose();
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, []);

  // Sync Gem Bank Stacks, Market Cards, and Royal Patron Medallions whenever board state changes
  const affordableKey = affordableCardIds.join(",");
  const selectedKey = JSON.stringify(selectedGems);
  const bankKey = JSON.stringify(publicData.bank);
  const marketKey = [1, 2, 3]
    .map((t) =>
      publicData.market[t as CardTier].map((c) => c?.id ?? "empty").join(",")
    )
    .join("|");
  const noblesKey = publicData.nobles.map((n) => n.id).join(",");

  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    // Rebuild gem bank stacks
    while (refs.gemGroup.children.length > 0) {
      const child = refs.gemGroup.children[0];
      refs.gemGroup.remove(child);
      disposeObjectTree(child);
    }
    for (const color of ALL_TOKEN_COLORS) {
      const count = publicData.bank[color] ?? 0;
      const selQty = color !== "gold" ? (selectedGems[color] ?? 0) : 0;
      refs.gemGroup.add(buildGemStackGroup(color, count, selQty));
    }

    // Rebuild 3x4 market cards
    while (refs.cardGroup.children.length > 0) {
      const child = refs.cardGroup.children[0];
      refs.cardGroup.remove(child);
      disposeObjectTree(child);
    }
    const affordableSet = new Set(affordableCardIds);
    for (const tier of [1, 2, 3] as CardTier[]) {
      publicData.market[tier].forEach((card, slotIdx) => {
        if (!card) return;
        refs.cardGroup.add(
          buildMerchantCardMesh(card, tier, slotIdx, affordableSet.has(card.id))
        );
      });
    }

    // Rebuild Royal Patron plaques
    while (refs.nobleGroup.children.length > 0) {
      const child = refs.nobleGroup.children[0];
      refs.nobleGroup.remove(child);
      disposeObjectTree(child);
    }
    publicData.nobles.forEach((noble, idx) => {
      refs.nobleGroup.add(
        buildNobleMedallionMesh(noble, idx, publicData.nobles.length)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bankKey, marketKey, noblesKey, affordableKey, selectedKey]);

  // Trigger parabolic flying gems, golden purchase shockwaves, and hero spotlight dolly-in on events!
  useEffect(() => {
    const refs = sceneRefs.current;
    const ev = publicData.lastEvent;
    if (!refs || !ev || ev.seq <= lastHandledSeqRef.current) return;
    lastHandledSeqRef.current = ev.seq;

    // 1. Parabolic flying gem tokens
    if (ev.gemsMoved && ev.gemsDirection) {
      let delayIdx = 0;
      for (const color of ALL_TOKEN_COLORS) {
        const qty = ev.gemsMoved[color] ?? 0;
        const bankPos = TABLE_LAYOUT.gemPositions[color]
          .clone()
          .add(new THREE.Vector3(0, 0.5, 0));
        const pouchPos = TABLE_LAYOUT.playerPouchAnchor.clone();
        for (let i = 0; i < Math.min(qty, 4); i++) {
          const from = ev.gemsDirection === "TO_PLAYER" ? bankPos : pouchPos;
          const to = ev.gemsDirection === "TO_PLAYER" ? pouchPos : bankPos;
          refs.fx.spawnFlyingGem(color as TokenColor, from, to, delayIdx * 0.08);
          delayIdx += 1;
        }
      }
    }

    // 2. Card purchase sparkle burst & shockwave
    if (ev.kind === "BUY_CARD") {
      const targetPos =
        ev.cardTier && ev.cardSlotIndex !== undefined
          ? TABLE_LAYOUT.getCardPosition(ev.cardTier, ev.cardSlotIndex)
          : new THREE.Vector3(0, 0.3, 0);
      const bonusHex = ev.cardBonus ? GEM_META[ev.cardBonus].hex : "#fbbf24";
      refs.fx.spawnPurchaseBurst(targetPos, bonusHex, Boolean(ev.isBigPlay));

      if (ev.isBigPlay) {
        refs.spotlight.active = true;
        refs.spotlight.age = 0;
        refs.spotlight.duration = 1.35;
        refs.spotlight.focusPos.copy(targetPos);
        refs.shake.intensity = 0.22;
      }
    }

    // 3. Royal Patron visit or Victory golden celebration
    if (ev.nobleId || ev.kind === "VICTORY") {
      const noblePos = new THREE.Vector3(0, 0.5, -3.5);
      refs.fx.spawnPurchaseBurst(noblePos, "#fde047", true);
      refs.spotlight.active = true;
      refs.spotlight.age = 0;
      refs.spotlight.duration = 1.6;
      refs.spotlight.focusPos.copy(noblePos);
      refs.shake.intensity = 0.28;
    }
  }, [publicData.lastEvent]);

  return (
    <div
      ref={mountRef}
      className="kenz-canvas-host"
      aria-label="طاولة كنز الجوهر ثلاثية الأبعاد"
    />
  );
}
