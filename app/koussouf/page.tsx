"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { KoussoufGame, createInitialHudSnapshot } from "./game/simulation";
import { HUD, type HudActions, type HudOathId, type HudQualityPreset, type HudSnapshot } from "./ui/HUD";
import styles from "./koussouf.module.css";

export default function KoussoufPage() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<KoussoufGame | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHudSnapshot());
  const [isPortrait, setIsPortrait] = useState<boolean>(false);

  // Track Portrait vs Landscape orientation cleanly on iPhone 13 Safari & desktop
  useEffect(() => {
    const checkOrientation = () => {
      const w = window.visualViewport?.width ?? window.innerWidth;
      const h = window.visualViewport?.height ?? window.innerHeight;
      setIsPortrait(h > w);
    };
    checkOrientation();
    window.addEventListener("resize", checkOrientation);
    window.addEventListener("orientationchange", checkOrientation);
    window.visualViewport?.addEventListener("resize", checkOrientation);
    return () => {
      window.removeEventListener("resize", checkOrientation);
      window.removeEventListener("orientationchange", checkOrientation);
      window.visualViewport?.removeEventListener("resize", checkOrientation);
    };
  }, []);

  // Boot KoussoufGame WebGPU controller (React StrictMode safe)
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let cancelled = false;
    const game = new KoussoufGame((snapshot) => {
      if (!cancelled) {
        setHud(snapshot);
      }
    });
    gameRef.current = game;

    void game.init(container).catch((err) => {
      if (!cancelled) {
        const msg = err instanceof Error ? err.message : "Failed to initialize WebGPU renderer";
        setHud((prev) => ({ ...prev, mode: "booting", errorMessage: msg }));
      }
    });

    return () => {
      cancelled = true;
      game.dispose();
      if (gameRef.current === game) {
        gameRef.current = null;
      }
    };
  }, []);

  // Pause simulation loop softly if phone rotates to portrait mid-fight
  useEffect(() => {
    gameRef.current?.setOrientationBlocked(isPortrait);
  }, [isPortrait]);

  // Desktop keyboard + mouse combat controls
  useEffect(() => {
    const keys = new Set<string>();

    const syncMoveFromKeys = () => {
      const g = gameRef.current;
      if (!g) return;
      let mx = 0;
      let my = 0;
      if (keys.has("KeyW") || keys.has("ArrowUp")) my -= 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) my += 1;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;
      const len = Math.hypot(mx, my);
      const sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
      if (len > 0) {
        g.setMoveInput(mx / len, my / len, sprint);
      } else {
        g.setMoveInput(0, 0, false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat && (e.code === "KeyJ" || e.code === "KeyK" || e.code === "Space")) {
        return;
      }
      const g = gameRef.current;
      if (!g) return;

      if (e.code === "Escape") {
        e.preventDefault();
        g.handleEscape();
        return;
      }

      if (
        e.code === "KeyW" ||
        e.code === "KeyA" ||
        e.code === "KeyS" ||
        e.code === "KeyD" ||
        e.code === "ArrowUp" ||
        e.code === "ArrowDown" ||
        e.code === "ArrowLeft" ||
        e.code === "ArrowRight" ||
        e.code === "ShiftLeft" ||
        e.code === "ShiftRight"
      ) {
        keys.add(e.code);
        syncMoveFromKeys();
        return;
      }

      switch (e.code) {
        case "KeyJ":
          g.triggerAttack();
          break;
        case "KeyK":
          g.setDeflectHeld(true);
          break;
        case "Space":
          e.preventDefault();
          g.triggerBlink();
          break;
        case "KeyQ":
          g.triggerNova();
          break;
        case "KeyE":
          g.triggerSpears();
          break;
        case "KeyR":
          g.triggerUltimate();
          break;
        case "KeyH":
          g.triggerFlask();
          break;
        case "KeyF":
          g.triggerContextInteract();
          break;
        default:
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const g = gameRef.current;
      if (!g) return;

      if (keys.has(e.code)) {
        keys.delete(e.code);
        syncMoveFromKeys();
      }
      if (e.code === "KeyK") {
        g.setDeflectHeld(false);
      }
    };

    const onBlur = () => {
      keys.clear();
      const g = gameRef.current;
      if (g) {
        g.setMoveInput(0, 0, false);
        g.setDeflectHeld(false);
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("button")) return;
      const g = gameRef.current;
      if (!g || !g.isPlaying()) return;
      if (e.button === 0) {
        g.triggerAttack();
      } else if (e.button === 2) {
        g.setDeflectHeld(true);
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2) {
        gameRef.current?.setDeflectHeld(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("contextmenu", onContextMenu);
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  const actions = useMemo<HudActions>(
    () => ({
      onStartNew: () => gameRef.current?.startNewCampaign(),
      onContinue: () => gameRef.current?.continueCampaign(),
      onWatchStory: () => gameRef.current?.watchStoryVideo(),
      onFinishIntroVideo: () => gameRef.current?.finishIntroVideo(),
      onSkipCutscene: () => gameRef.current?.skipCutscene(),
      onStartBossRush: () => gameRef.current?.startBossRush(),
      onStartEclipsePlus: () => gameRef.current?.startEclipsePlus(),
      onRespawnAtShrine: () => gameRef.current?.respawnAtLastShrine(),
      onReturnToTitle: () => gameRef.current?.returnToTitle(),
      onTogglePause: () => gameRef.current?.togglePause(),
      onCloseModal: () => gameRef.current?.closeActiveModal(),
      onUpgrade: (stat) => gameRef.current?.purchaseUpgrade(stat),
      onChooseOath: (oath: HudOathId) => gameRef.current?.chooseOath(oath),
      onSetQuality: (preset: HudQualityPreset) => gameRef.current?.setQualityPreset(preset),
      onToggleMute: () => gameRef.current?.toggleMute(),
      onToggleArabicSubtitles: () => gameRef.current?.toggleArabicSubtitles(),
      onTogglePerfPill: () => gameRef.current?.togglePerfPill(),
      onResetSave: () => gameRef.current?.resetSave(),
      onMoveInput: (x, y, sprint) => gameRef.current?.setMoveInput(x, y, sprint),
      onCameraDrag: (dx, dy) => gameRef.current?.addCameraDrag(dx, dy),
      onAttack: () => gameRef.current?.triggerAttack(),
      onDeflectStart: () => gameRef.current?.setDeflectHeld(true),
      onDeflectEnd: () => gameRef.current?.setDeflectHeld(false),
      onBlink: () => gameRef.current?.triggerBlink(),
      onNova: () => gameRef.current?.triggerNova(),
      onSpears: () => gameRef.current?.triggerSpears(),
      onUltimate: () => gameRef.current?.triggerUltimate(),
      onFlask: () => gameRef.current?.triggerFlask(),
      onContextInteract: () => gameRef.current?.triggerContextInteract(),
    }),
    []
  );

  return (
    <div className={styles.rootViewport}>
      <div ref={hostRef} className={styles.canvasHost} />
      <HUD hud={hud} actions={actions} isPortrait={isPortrait} />
    </div>
  );
}
