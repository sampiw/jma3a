"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  Compass,
  Crown,
  Film,
  Flame,
  FlaskConical,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Sword,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react";
import { KOUSSOUF_ASSETS } from "../assets";
import styles from "../koussouf.module.css";

export type HudQualityPreset = "flagship" | "ultra" | "battery";
export type HudBackend = "webgpu" | "webgl2";
export type HudOathId = "rih" | "nhas" | "koussouf";

export type GameScreenMode =
  | "booting"
  | "title"
  | "intro_video"
  | "cutscene"
  | "playing"
  | "shrine"
  | "oath"
  | "paused"
  | "defeat"
  | "victory";

export interface HudIntroSubtitleCue {
  start: number;
  end: number;
  speaker: string;
  text: string;
}

export interface HudPerfSnapshot {
  fps: number;
  frameMs: number;
  dpr: number;
  drawCalls: number;
  triangles: number;
  backend: HudBackend;
  particleMode: "compute" | "instanced";
}

export interface HudSubtitle {
  speakerName: string;
  english: string;
  darija: string;
}

export interface HudActBanner {
  actIndex: number;
  titleEn: string;
  titleAr: string;
  subtitle: string;
}

export interface HudContextPrompt {
  kind: "riposte" | "shrine" | "echo" | "oath";
  label: string;
  sublabel?: string;
}

export interface HudBossState {
  active: boolean;
  name: string;
  titleAr: string;
  hp: number;
  maxHp: number;
  posture: number;
  maxPosture: number;
  phase: 1 | 2 | 3;
  staggered: boolean;
}

export interface HudOathOption {
  id: HudOathId;
  name: string;
  arabicName: string;
  tagline: string;
  bonusText: string;
  accentHex: string;
  iconUrl: string;
}

export interface HudUpgradeState {
  bladeLevel: number;
  bladeCost: number;
  astrolabeLevel: number;
  astrolabeCost: number;
  vesselLevel: number;
  vesselCost: number;
}

export interface HudSnapshot {
  mode: GameScreenMode;
  loadingProgress: number;
  loadingLabel: string;
  introVideoUrl: string;
  introSubtitles: readonly HudIntroSubtitleCue[];
  hp: number;
  maxHp: number;
  astral: number;
  maxAstral: number;
  ultimateCharge: number; // 0..100
  nourShards: number;
  flasks: number;
  maxFlasks: number;
  oath: HudOathId | null;
  actIndex: 0 | 1 | 2 | 3;
  objective: string;
  novaUnlocked: boolean;
  novaCooldown: number;
  spearsUnlocked: boolean;
  spearsCooldown: number;
  ultimateUnlocked: boolean;
  blinkCooldown: number;
  deflecting: boolean;
  hasSave: boolean;
  bossRushUnlocked: boolean;
  eclipsePlusTier: number;
  isBossRush: boolean;
  echoesFound: number;
  totalEchoes: number;
  perfectDeflects: number;
  runTimeSeconds: number;
  boss: HudBossState;
  actBanner: HudActBanner | null;
  combatCallout: string | null;
  subtitle: HudSubtitle | null;
  contextPrompt: HudContextPrompt | null;
  upgrades: HudUpgradeState;
  oathOptions: HudOathOption[];
  perf: HudPerfSnapshot;
  quality: HudQualityPreset;
  muted: boolean;
  showArabicSubtitles: boolean;
  showPerfPill: boolean;
  errorMessage: string | null;
}

export interface HudActions {
  onStartNew: () => void;
  onContinue: () => void;
  onWatchStory: () => void;
  onFinishIntroVideo: () => void;
  onSkipCutscene: () => void;
  onStartBossRush: () => void;
  onStartEclipsePlus: () => void;
  onRespawnAtShrine: () => void;
  onReturnToTitle: () => void;
  onTogglePause: () => void;
  onCloseModal: () => void;
  onUpgrade: (stat: "blade" | "astrolabe" | "vessel") => void;
  onChooseOath: (oath: HudOathId) => void;
  onSetQuality: (preset: HudQualityPreset) => void;
  onToggleMute: () => void;
  onToggleArabicSubtitles: () => void;
  onTogglePerfPill: () => void;
  onResetSave: () => void;
  // Live gameplay controls
  onMoveInput: (x: number, y: number, sprint: boolean) => void;
  onCameraDrag: (dx: number, dy: number) => void;
  onAttack: () => void;
  onDeflectStart: () => void;
  onDeflectEnd: () => void;
  onBlink: () => void;
  onNova: () => void;
  onSpears: () => void;
  onUltimate: () => void;
  onFlask: () => void;
  onContextInteract: () => void;
}

interface HUDProps {
  hud: HudSnapshot;
  actions: HudActions;
  isPortrait: boolean;
}

interface JoystickVisual {
  active: boolean;
  originX: number;
  originY: number;
  dx: number;
  dy: number;
  sprinting: boolean;
}

const JOYSTICK_MAX_RADIUS = 44;

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, "0")}`;
}

export const HUD: React.FC<HUDProps> = ({ hud, actions, isPortrait }) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [joyVis, setJoyVis] = useState<JoystickVisual>({
    active: false,
    originX: 0,
    originY: 0,
    dx: 0,
    dy: 0,
    sprinting: false,
  });

  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const camPointerId = useRef<number | null>(null);
  const camLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoTime, setVideoTime] = useState(0);

  // Sync pre-game cinematic video playback & subtitles (with muted retry for strict autoplay browsers)
  useEffect(() => {
    if (hud.mode !== "intro_video") {
      setVideoTime(0);
      return;
    }
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = 0;
    vid.muted = hud.muted;
    const playPromise = vid.play();
    if (playPromise) {
      playPromise.catch(() => {
        if (videoRef.current) {
          videoRef.current.muted = true;
          void videoRef.current.play().catch(() => {
            // Keep overlay alive with SKIP button even if headless browser blocks video
          });
        }
      });
    }
  }, [hud.mode, hud.muted]);

  const activeVideoCue =
    hud.mode === "intro_video"
      ? hud.introSubtitles.find((c) => videoTime >= c.start && videoTime <= c.end) ?? null
      : null;

  const handleJoyDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (joyPointerId.current !== null) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      joyPointerId.current = e.pointerId;
      joyOrigin.current = { x: e.clientX, y: e.clientY };
      setJoyVis({
        active: true,
        originX: e.clientX,
        originY: e.clientY,
        dx: 0,
        dy: 0,
        sprinting: false,
      });
      actions.onMoveInput(0, 0, false);
    },
    [actions]
  );

  const handleJoyMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (joyPointerId.current !== e.pointerId) return;
      const rawDx = e.clientX - joyOrigin.current.x;
      const rawDy = e.clientY - joyOrigin.current.y;
      const dist = Math.hypot(rawDx, rawDy);
      const clamped = Math.min(dist, JOYSTICK_MAX_RADIUS);
      const nx = dist > 0.001 ? rawDx / dist : 0;
      const ny = dist > 0.001 ? rawDy / dist : 0;
      const mag = clamped / JOYSTICK_MAX_RADIUS;
      const deadzone = mag < 0.12 ? 0 : (mag - 0.12) / 0.88;
      const sprinting = dist > JOYSTICK_MAX_RADIUS * 0.86;

      setJoyVis({
        active: true,
        originX: joyOrigin.current.x,
        originY: joyOrigin.current.y,
        dx: nx * clamped,
        dy: ny * clamped,
        sprinting,
      });
      actions.onMoveInput(nx * deadzone, ny * deadzone, sprinting);
    },
    [actions]
  );

  const handleJoyUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (joyPointerId.current !== e.pointerId) return;
      joyPointerId.current = null;
      setJoyVis((prev) => ({ ...prev, active: false, dx: 0, dy: 0, sprinting: false }));
      actions.onMoveInput(0, 0, false);
    },
    [actions]
  );

  const handleCamDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    camPointerId.current = e.pointerId;
    camLast.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleCamMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (camPointerId.current !== e.pointerId) return;
      const dx = e.clientX - camLast.current.x;
      const dy = e.clientY - camLast.current.y;
      camLast.current = { x: e.clientX, y: e.clientY };
      actions.onCameraDrag(dx, dy);
    },
    [actions]
  );

  const handleCamUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointerId.current !== e.pointerId) return;
    camPointerId.current = null;
  }, []);

  // 1. Portrait Lock Screen (Strict Landscape Enforcement for iPhone 13)
  if (isPortrait) {
    return (
      <div className={styles.portraitLock} role="dialog" aria-label="Rotate device to landscape">
        <div className={styles.portraitBg} />
        <div className={styles.portraitVignette} />
        <div className={styles.portraitCard}>
          <div className={styles.rotateGlyph}>
            <Smartphone size={32} strokeWidth={1.7} />
          </div>
          <div dir="rtl" className={styles.portraitTitleAr}>
            كُسوف
          </div>
          <div className={styles.portraitTitleEn}>KOUSSOUF</div>
          <div className={styles.portraitDivider} />
          <div className={styles.portraitMsgEn}>Rotate Your Phone to Landscape</div>
          <div dir="rtl" className={styles.portraitMsgAr}>
            دوّر الهاتف بالعرض
          </div>
          <div className={styles.portraitHint}>
            Crafted for widescreen 60 FPS WebGPU combat on iPhone. Turn your device sideways to
            enter the Citadel of Eclipse.
          </div>
        </div>
      </div>
    );
  }

  // 2. Booting WebGPU & Sculpted GLB Loader Overlay
  if (hud.mode === "booting") {
    const pct = Math.max(4, Math.min(100, Math.round(hud.loadingProgress)));
    return (
      <div className={styles.bootOverlay}>
        <div className={styles.bootBackdrop} />
        <div className={styles.bootInner}>
          <div className={styles.eclipseSpinner} />
          <div dir="rtl" className={styles.portraitTitleAr}>
            كُسوف
          </div>
          <div className={styles.bootText}>
            {hud.errorMessage ? hud.errorMessage : hud.loadingLabel}
          </div>
          {!hud.errorMessage && (
            <>
              <div className={styles.bootProgressTrack}>
                <div className={styles.bootProgressFill} style={{ width: `${pct}%` }} />
              </div>
              <div className={styles.bootSubText}>{pct}% · WebGPU Citadel</div>
            </>
          )}
        </div>
      </div>
    );
  }

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const astralPct = Math.max(0, Math.min(100, (hud.astral / Math.max(1, hud.maxAstral)) * 100));
  const ultReady = hud.ultimateUnlocked && hud.ultimateCharge >= 100;
  const oathIconUrl = hud.oath ? KOUSSOUF_ASSETS.oathIcons[hud.oath] : null;
  const bossHpPct = Math.max(
    0,
    Math.min(100, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100)
  );
  const bossPosturePct = Math.max(
    0,
    Math.min(100, (hud.boss.posture / Math.max(1, hud.boss.maxPosture)) * 100)
  );

  return (
    <div className={styles.hudRoot}>
      {/* ================================================================
          CINEMATIC TITLE SCREEN OVER LIVE 3D WEBGPU WORLD
         ================================================================ */}
      {hud.mode === "title" && (
        <div className={styles.titleOverlay}>
          <div className={styles.titleTopRow}>
            <div className={styles.titleBadge}>
              <span className={styles.titleBadgeDot} />
              <span>
                {hud.perf.backend === "webgpu" ? "WebGPU Engine" : "WebGL 2 Fallback"} ·{" "}
                {hud.perf.particleMode === "compute" ? "4K GPU Compute" : "Instanced VFX"}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                className={styles.subToggleBtn}
                onClick={actions.onToggleArabicSubtitles}
              >
                SUB: {hud.showArabicSubtitles ? "EN + AR" : "EN"}
              </button>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={actions.onToggleMute}
                aria-label={hud.muted ? "Unmute audio" : "Mute audio"}
              >
                {hud.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
            </div>
          </div>

          <div className={styles.titleMain}>
            <div dir="rtl" className={styles.titleAr}>
              كُسوف
            </div>
            <div className={styles.titleEn}>KOUSSOUF</div>
            <p className={styles.titleTagline}>
              Ascend the Obsidian Citadel beneath the Black Sun. Deflect steel, swear your
              Astrolabe Oath, and break Sultan Al-Ghamam&apos;s eclipse.
            </p>
            <div className={styles.titleActions}>
              {hud.hasSave ? (
                <>
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    onClick={actions.onContinue}
                  >
                    <Play size={15} />
                    Continue Journey
                  </button>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={actions.onStartNew}
                  >
                    Enter the Citadel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={actions.onStartNew}
                >
                  <Play size={15} />
                  Enter the Citadel
                </button>
              )}

              {hud.bossRushUnlocked && (
                <button
                  type="button"
                  className={`${styles.btnSecondary} ${styles.btnBossRush}`}
                  onClick={actions.onStartBossRush}
                >
                  <Crown size={14} />
                  Boss Rush
                </button>
              )}

              <button
                type="button"
                className={styles.btnSecondary}
                onClick={actions.onWatchStory}
              >
                <Film size={14} />
                Watch Story
              </button>
            </div>
          </div>

          <div className={styles.titleFooter}>
            <span>Cinematic English VO · Sculpted WebGPU Citadel · Solo 4-Act Campaign</span>
            <span>
              {hud.perf.fps > 0 ? `${hud.perf.fps} FPS · ${hud.perf.frameMs.toFixed(1)}ms` : "60 FPS Target"}
            </span>
          </div>
        </div>
      )}

      {/* ================================================================
          PRE-GAME CINEMATIC STORY VIDEO OVERLAY
         ================================================================ */}
      {hud.mode === "intro_video" && (
        <div className={styles.videoOverlay}>
          <video
            ref={videoRef}
            className={styles.introVideoEl}
            src={hud.introVideoUrl}
            playsInline
            autoPlay
            preload="auto"
            poster={KOUSSOUF_ASSETS.art.titleKeyart}
            onTimeUpdate={(e) => setVideoTime(e.currentTarget.currentTime)}
            onEnded={actions.onFinishIntroVideo}
            onError={() => {
              // If video file is unavailable or codec unsupported, let user continue seamlessly
            }}
          />
          <div className={styles.cinemaLetterboxTop} />
          <div className={styles.cinemaLetterboxBottom} />
          <div className={styles.cutsceneTitleTag}>PROLOGUE · THE ECLIPSE PACT</div>
          <button
            type="button"
            className={styles.skipCinemaBtn}
            onClick={actions.onFinishIntroVideo}
          >
            SKIP ▸
          </button>
          {activeVideoCue && (
            <div className={styles.subtitleBar} aria-live="polite">
              <div className={styles.subtitleSpeaker}>{activeVideoCue.speaker}</div>
              <div className={styles.subtitleEn}>{activeVideoCue.text}</div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          REAL-TIME 3D ACT I AWAKENING CUTSCENE LETTERBOX
         ================================================================ */}
      {hud.mode === "cutscene" && (
        <>
          <div
            className={styles.cutsceneTapCatcher}
            onClick={actions.onSkipCutscene}
            aria-label="Skip Act I Awakening cutscene"
          />
          <div className={styles.cinemaLetterboxTop} />
          <div className={styles.cinemaLetterboxBottom} />
          <div className={styles.cutsceneTitleTag}>ACT I · BAB L-MLEH · AWAKENING</div>
          <button
            type="button"
            className={styles.skipCinemaBtn}
            onClick={actions.onSkipCutscene}
          >
            SKIP ▸
          </button>
        </>
      )}

      {/* ================================================================
          ACTIVE GAMEPLAY HUD
         ================================================================ */}
      {hud.mode !== "title" && hud.mode !== "intro_video" && hud.mode !== "cutscene" && (
        <>
          {/* Top-Left Vitals & Resources */}
          <div className={styles.topLeftVitals}>
            <div className={styles.vitalRow}>
              <div className={styles.oathCrest} title={hud.oath ? `Oath: ${hud.oath}` : "Astrolabe Unbound"}>
                {oathIconUrl ? (
                  <img src={oathIconUrl} alt={hud.oath ?? "Oath"} />
                ) : (
                  <Compass size={17} color="#ecc05f" />
                )}
              </div>
              <div className={styles.barsCol}>
                <div className={styles.barTrack}>
                  <div className={styles.hpFill} style={{ width: `${hpPct}%` }} />
                  <span className={styles.barLabel}>
                    {Math.ceil(hud.hp)}/{Math.ceil(hud.maxHp)}
                  </span>
                </div>
                <div className={`${styles.barTrack} ${styles.barTrackSlim}`}>
                  <div className={styles.astralFill} style={{ width: `${astralPct}%` }} />
                </div>
              </div>
            </div>

            <div className={styles.resourceStrip}>
              <span className={styles.resourcePill} title="Nour Shards">
                <Sparkles size={11} color="#f8d272" />
                {hud.nourShards}
              </span>
              <span className={styles.resourcePill} title="Saffron Elixir Flasks">
                <FlaskConical size={11} color="#f5bc54" />
                {hud.flasks}/{hud.maxFlasks}
              </span>
              {hud.oath && <span className={styles.oathTag}>{hud.oath}</span>}
              {hud.eclipsePlusTier > 0 && (
                <span className={styles.oathTag}>ECLIPSE+{hud.eclipsePlusTier}</span>
              )}
            </div>

            {hud.objective && <div className={styles.objectiveStrip}>{hud.objective}</div>}
          </div>

          {/* Top-Center: Boss Bar / Act Arrival Banner / Combat Callout */}
          <div className={styles.topCenter}>
            {hud.boss.active && (
              <div className={styles.bossHud}>
                <div className={styles.bossHeader}>
                  <span className={styles.bossName}>
                    {hud.boss.name} ·{" "}
                    <span dir="rtl" style={{ color: "#e6b34c" }}>
                      {hud.boss.titleAr}
                    </span>
                  </span>
                  <div className={styles.bossPhasePips} aria-label={`Phase ${hud.boss.phase}`}>
                    {[1, 2, 3].map((p) => (
                      <span
                        key={p}
                        className={`${styles.phasePip} ${
                          hud.boss.phase >= p ? styles.phasePipActive : ""
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <div className={styles.bossHpTrack}>
                  <div className={styles.bossHpFill} style={{ width: `${bossHpPct}%` }} />
                </div>
                <div className={styles.bossPostureTrack}>
                  <div
                    className={styles.bossPostureFill}
                    style={{ width: `${bossPosturePct}%` }}
                  />
                </div>
              </div>
            )}

            {hud.actBanner && !hud.boss.active && (
              <div className={styles.actBanner}>
                <span className={styles.actBannerKicker}>ACT {hud.actBanner.actIndex + 1}</span>
                <div className={styles.actBannerTitle}>
                  <span>{hud.actBanner.titleEn}</span>
                  <span>·</span>
                  <span dir="rtl" style={{ color: "#f6cf73" }}>
                    {hud.actBanner.titleAr}
                  </span>
                </div>
                <div className={styles.actBannerRule} />
                <span className={styles.actBannerSub}>{hud.actBanner.subtitle}</span>
              </div>
            )}

            {hud.combatCallout && <div className={styles.combatToast}>{hud.combatCallout}</div>}
          </div>

          {/* Top-Right Perf Pill & Quick Controls */}
          <div className={styles.topRight}>
            {hud.showPerfPill && (
              <div className={styles.perfPill}>
                <span className={styles.perfBackend}>
                  {hud.perf.backend === "webgpu" ? "WebGPU" : "WebGL2"}
                </span>
                <span>{hud.perf.fps} FPS</span>
                <span>{hud.perf.frameMs.toFixed(1)}ms</span>
                <span>{hud.perf.drawCalls} Draws</span>
              </div>
            )}
            <button
              type="button"
              className={styles.iconBtn}
              onClick={actions.onTogglePerfPill}
              aria-label="Toggle performance telemetry"
              title="Toggle FPS / WebGPU telemetry"
            >
              <Activity size={15} />
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={actions.onToggleMute}
              aria-label={hud.muted ? "Unmute" : "Mute"}
            >
              {hud.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={actions.onTogglePause}
              aria-label="Pause and settings"
            >
              <Pause size={15} />
            </button>
          </div>
        </>
      )}

      {/* ================================================================
          PRESTIGE CINEMA SUBTITLE BAR (Active during Darija VO)
         ================================================================ */}
      {hud.subtitle && (
        <div className={styles.subtitleBar} aria-live="polite">
          <div className={styles.subtitleSpeaker}>{hud.subtitle.speakerName}</div>
          <div className={styles.subtitleEn}>{hud.subtitle.english}</div>
          {hud.showArabicSubtitles && hud.subtitle.darija && (
            <div dir="rtl" className={styles.subtitleAr}>
              {hud.subtitle.darija}
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          TOUCH CONTROLS LAYER (Only during active gameplay)
         ================================================================ */}
      {hud.mode === "playing" && (
        <div className={styles.touchLayer}>
          {/* Left Floating Virtual Joystick */}
          <div
            className={styles.leftTouchZone}
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
          >
            {!joyVis.active && <div className={styles.joystickIdleHint}>MOVE</div>}
            {joyVis.active && (
              <div
                className={`${styles.joystickAnchor} ${
                  joyVis.sprinting ? styles.joystickAnchorSprint : ""
                }`}
                style={{ left: joyVis.originX, top: joyVis.originY }}
              >
                <div
                  className={styles.joystickThumb}
                  style={{ transform: `translate(${joyVis.dx}px, ${joyVis.dy}px)` }}
                />
              </div>
            )}
          </div>

          {/* Right Camera Drag Zone */}
          <div
            className={styles.rightCameraZone}
            onPointerDown={handleCamDown}
            onPointerMove={handleCamMove}
            onPointerUp={handleCamUp}
            onPointerCancel={handleCamUp}
          />

          {/* Context Prompt Pill (Riposte / Fanous Shrine / Memory Echo / Oath Altar) */}
          {hud.contextPrompt && (
            <button
              type="button"
              className={`${styles.contextPromptBtn} ${
                hud.contextPrompt.kind === "riposte" ? styles.contextRiposte : ""
              }`}
              onPointerDown={(e) => {
                e.stopPropagation();
                actions.onContextInteract();
              }}
            >
              {hud.contextPrompt.kind === "riposte" ? <Sword size={15} /> : <Flame size={15} />}
              <span>{hud.contextPrompt.label}</span>
            </button>
          )}

          {/* Right-Bottom Ergonomic Combat Arc */}
          <div className={styles.combatArc}>
            {/* Attack */}
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.btnAttack}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                actions.onAttack();
              }}
              aria-label="Attack"
            >
              <Sword size={22} />
              <span className={styles.actionLabel}>SLICE</span>
            </button>

            {/* Deflect / Hold Guard */}
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.btnDeflect} ${
                hud.deflecting ? styles.actionBtnPressed : ""
              }`}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                actions.onDeflectStart();
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                actions.onDeflectEnd();
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                actions.onDeflectEnd();
              }}
              aria-label="Deflect"
            >
              <Shield size={18} />
              <span className={styles.actionLabel}>DEFLECT</span>
            </button>

            {/* Rih Blink */}
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.btnBlink} ${
                hud.blinkCooldown > 0 ? styles.actionBtnDisabled : ""
              }`}
              onPointerDown={(e) => {
                e.stopPropagation();
                actions.onBlink();
              }}
              aria-label="Rih Blink"
            >
              <Wind size={17} />
              <span className={styles.actionLabel}>BLINK</span>
              {hud.blinkCooldown > 0.1 && (
                <span className={styles.actionCooldown}>{hud.blinkCooldown.toFixed(1)}</span>
              )}
            </button>

            {/* Ability I: Qaws Al-Nar (Ember Arc) */}
            {hud.novaUnlocked && (
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.btnNova} ${
                  hud.novaCooldown > 0 || hud.astral < 25 ? styles.actionBtnDisabled : ""
                }`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  actions.onNova();
                }}
                aria-label="Qaws Al-Nar Ember Arc"
              >
                <Flame size={16} />
                <span className={styles.actionLabel}>ARC</span>
                {hud.novaCooldown > 0.1 && (
                  <span className={styles.actionCooldown}>{Math.ceil(hud.novaCooldown)}</span>
                )}
              </button>
            )}

            {/* Ability II: Rmah L-Koussouf (Eclipse Spears) */}
            {hud.spearsUnlocked && (
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.btnSpears} ${
                  hud.spearsCooldown > 0 || hud.astral < 30 ? styles.actionBtnDisabled : ""
                }`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  actions.onSpears();
                }}
                aria-label="Rmah L-Koussouf Eclipse Spears"
              >
                <Sparkles size={15} />
                <span className={styles.actionLabel}>SPEARS</span>
                {hud.spearsCooldown > 0.1 && (
                  <span className={styles.actionCooldown}>{Math.ceil(hud.spearsCooldown)}</span>
                )}
              </button>
            )}

            {/* Saffron Elixir Flask */}
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.btnFlask} ${
                hud.flasks <= 0 ? styles.actionBtnDisabled : ""
              }`}
              onPointerDown={(e) => {
                e.stopPropagation();
                actions.onFlask();
              }}
              aria-label="Drink Saffron Elixir"
            >
              <FlaskConical size={15} />
              <span className={styles.actionLabel}>ELIXIR</span>
              <span className={styles.flaskCount}>{hud.flasks}</span>
            </button>

            {/* Ultimate: Lailat L-Koussouf */}
            {hud.ultimateUnlocked && (
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.btnUltimate} ${
                  ultReady ? styles.btnUltimateReady : styles.actionBtnDisabled
                }`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  actions.onUltimate();
                }}
                aria-label="Lailat L-Koussouf Ultimate"
              >
                <Sun size={18} />
                <span className={styles.actionLabel}>
                  {ultReady ? "ECLIPSE" : `${Math.floor(hud.ultimateCharge)}%`}
                </span>
              </button>
            )}
          </div>

          {/* Desktop Controls Hint (hidden on touch devices) */}
          <div className={styles.desktopControlsHint}>
            <span>
              <span className={styles.keycap}>WASD</span> Move
            </span>
            <span>
              <span className={styles.keycap}>J/LMB</span> Attack
            </span>
            <span>
              <span className={styles.keycap}>K/RMB</span> Deflect
            </span>
            <span>
              <span className={styles.keycap}>Space</span> Blink
            </span>
            <span>
              <span className={styles.keycap}>Q/E/R</span> Arts
            </span>
            <span>
              <span className={styles.keycap}>H</span> Flask
            </span>
            <span>
              <span className={styles.keycap}>F</span> Interact
            </span>
          </div>
        </div>
      )}

      {/* ================================================================
          FANOUS SHRINE UPGRADE MODAL
         ================================================================ */}
      {hud.mode === "shrine" && (
        <div className={styles.modalBackdrop}>
          <div className={styles.modalPanel}>
            <div className={styles.modalHeader}>
              <div>
                <div className={styles.modalTitle}>Fanous Sanctum · فانوس النور</div>
                <div className={styles.modalSub}>
                  Health &amp; Saffron Flasks restored. Progress saved to the Citadel.
                </div>
              </div>
              <div className={styles.resourcePill}>
                <Sparkles size={13} color="#f8d272" />
                <span>{hud.nourShards} Nour Shards</span>
              </div>
            </div>

            <div className={styles.cardsGrid3}>
              {/* Blade */}
              <div className={styles.choiceCard}>
                <Sword size={24} color="#f5ca69" />
                <div className={styles.cardTitle}>Eclipse Fang · Lv.{hud.upgrades.bladeLevel}</div>
                <div className={styles.cardDesc}>
                  Temper obsidian edge for heavier combo slashes, posture break &amp; riposte lethality.
                </div>
                <div className={styles.cardStat}>+18% Blade &amp; Riposte DMG</div>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={hud.nourShards < hud.upgrades.bladeCost}
                  style={{
                    opacity: hud.nourShards < hud.upgrades.bladeCost ? 0.45 : 1,
                    width: "100%",
                    padding: "7px 10px",
                  }}
                  onClick={() => actions.onUpgrade("blade")}
                >
                  Forge ({hud.upgrades.bladeCost})
                </button>
              </div>

              {/* Astrolabe */}
              <div className={styles.choiceCard}>
                <Compass size={24} color="#c39bff" />
                <div className={styles.cardTitle}>
                  Astrolabe Halo · Lv.{hud.upgrades.astrolabeLevel}
                </div>
                <div className={styles.cardDesc}>
                  Expand astral reservoir, speed up Ember Arc &amp; Eclipse Spears power, widen glow.
                </div>
                <div className={styles.cardStat}>+20 Max Astral &amp; +20% Arts DMG</div>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={hud.nourShards < hud.upgrades.astrolabeCost}
                  style={{
                    opacity: hud.nourShards < hud.upgrades.astrolabeCost ? 0.45 : 1,
                    width: "100%",
                    padding: "7px 10px",
                  }}
                  onClick={() => actions.onUpgrade("astrolabe")}
                >
                  Align ({hud.upgrades.astrolabeCost})
                </button>
              </div>

              {/* Vessel */}
              <div className={styles.choiceCard}>
                <FlaskConical size={24} color="#7fe6ab" />
                <div className={styles.cardTitle}>
                  Saffron Vessel · Lv.{hud.upgrades.vesselLevel}
                </div>
                <div className={styles.cardDesc}>
                  Fortify Tariq&apos;s vitality and carry an extra Saffron Elixir charge into the storm.
                </div>
                <div className={styles.cardStat}>+25 Max HP &amp; +1 Flask</div>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={hud.nourShards < hud.upgrades.vesselCost}
                  style={{
                    opacity: hud.nourShards < hud.upgrades.vesselCost ? 0.45 : 1,
                    width: "100%",
                    padding: "7px 10px",
                  }}
                  onClick={() => actions.onUpgrade("vessel")}
                >
                  Infuse ({hud.upgrades.vesselCost})
                </button>
              </div>
            </div>

            <div className={styles.modalFooter}>
              <span className={styles.modalSub}>
                Memory Echoes Discovered: {hud.echoesFound}/{hud.totalEchoes}
              </span>
              <button type="button" className={styles.btnSecondary} onClick={actions.onCloseModal}>
                Resume Pilgrimage
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          ASTROLABE OATH ALTAR MODAL (Act III)
         ================================================================ */}
      {hud.mode === "oath" && (
        <div className={styles.modalBackdrop}>
          <div className={styles.modalPanel}>
            <div className={styles.modalHeader}>
              <div>
                <div className={styles.modalTitle}>Astrolabe Oath Altar · عهد الأسطرلاب</div>
                <div className={styles.modalSub}>
                  Swear an Oath to awaken Lailat L-Koussouf (Ultimate) and reshape your blade&apos;s aura.
                </div>
              </div>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={actions.onCloseModal}
                aria-label="Close Oath Altar"
              >
                <X size={16} />
              </button>
            </div>

            <div className={styles.cardsGrid3}>
              {hud.oathOptions.map((opt) => {
                const isSelected = hud.oath === opt.id;
                return (
                  <div
                    key={opt.id}
                    className={`${styles.choiceCard} ${
                      isSelected ? styles.choiceCardActive : ""
                    }`}
                  >
                    <div
                      className={styles.oathImgWrap}
                      style={{ borderColor: opt.accentHex }}
                    >
                      <img src={opt.iconUrl} alt={opt.name} />
                    </div>
                    <div className={styles.cardTitle}>{opt.name}</div>
                    <div dir="rtl" className={styles.cardAr}>
                      {opt.arabicName}
                    </div>
                    <div className={styles.cardDesc}>{opt.tagline}</div>
                    <div className={styles.cardStat} style={{ color: opt.accentHex }}>
                      {opt.bonusText}
                    </div>
                    <button
                      type="button"
                      className={isSelected ? styles.btnSecondary : styles.btnPrimary}
                      style={{ width: "100%", padding: "6px 10px" }}
                      onClick={() => actions.onChooseOath(opt.id)}
                    >
                      {isSelected ? "Active Oath" : "Swear Oath"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          PAUSE & SETTINGS MODAL
         ================================================================ */}
      {hud.mode === "paused" && (
        <div className={styles.modalBackdrop}>
          <div className={styles.modalPanel}>
            <div className={styles.modalHeader}>
              <div>
                <div className={styles.modalTitle}>Citadel Paused · استراحة</div>
                <div className={styles.modalSub}>
                  {hud.perf.backend === "webgpu" ? "WebGPU Metal Pipeline" : "WebGL 2 Fallback"} ·{" "}
                  DPR {hud.perf.dpr.toFixed(2)}x · {hud.perf.triangles.toLocaleString()} tris
                </div>
              </div>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={actions.onTogglePause}
                aria-label="Resume"
              >
                <X size={16} />
              </button>
            </div>

            <div className={styles.settingsGrid}>
              <div className={styles.settingGroup}>
                <span className={styles.settingLabel}>Graphics Preset (iPhone 13 Tuned)</span>
                <div className={styles.pillGroup}>
                  {(
                    [
                      ["flagship", "Flagship 60 FPS"],
                      ["ultra", "Ultra WebGPU"],
                      ["battery", "Battery"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`${styles.choicePill} ${
                        hud.quality === key ? styles.choicePillActive : ""
                      }`}
                      onClick={() => actions.onSetQuality(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.settingGroup}>
                <span className={styles.settingLabel}>Audio, Subtitles &amp; Telemetry</span>
                <div className={styles.pillGroup}>
                  <button
                    type="button"
                    className={`${styles.choicePill} ${!hud.muted ? styles.choicePillActive : ""}`}
                    onClick={actions.onToggleMute}
                  >
                    {hud.muted ? "Audio: Muted" : "Audio: On"}
                  </button>
                  <button
                    type="button"
                    className={`${styles.choicePill} ${
                      hud.showArabicSubtitles ? styles.choicePillActive : ""
                    }`}
                    onClick={actions.onToggleArabicSubtitles}
                  >
                    Subs: {hud.showArabicSubtitles ? "EN + AR" : "EN Only"}
                  </button>
                  <button
                    type="button"
                    className={`${styles.choicePill} ${
                      hud.showPerfPill ? styles.choicePillActive : ""
                    }`}
                    onClick={actions.onTogglePerfPill}
                  >
                    Perf Pill: {hud.showPerfPill ? "On" : "Off"}
                  </button>
                </div>
              </div>
            </div>

            <div className={styles.modalFooter}>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={actions.onReturnToTitle}
                >
                  Title Screen
                </button>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={() => {
                    if (!confirmReset) {
                      setConfirmReset(true);
                    } else {
                      setConfirmReset(false);
                      actions.onResetSave();
                    }
                  }}
                >
                  <RotateCcw size={13} />
                  {confirmReset ? "Tap Again to Wipe" : "Reset Save"}
                </button>
              </div>

              <button
                type="button"
                className={styles.btnPrimary}
                onClick={actions.onTogglePause}
              >
                <Play size={14} />
                Resume
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          DEFEAT MODAL
         ================================================================ */}
      {hud.mode === "defeat" && (
        <div className={styles.modalBackdrop}>
          <div className={`${styles.modalPanel} ${styles.endPanel}`}>
            <div className={`${styles.endTitle} ${styles.endTitleDefeat}`}>
              CLAIMED BY THE ECLIPSE
            </div>
            <div className={styles.modalSub}>
              The Black Sun dims your lantern, yet the Fanous remembers your steps.
            </div>
            <div className="flex items-center gap-3 mt-1">
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={actions.onRespawnAtShrine}
              >
                <Flame size={15} />
                Rise at Last Fanous
              </button>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={actions.onReturnToTitle}
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          VICTORY MODAL (Unlocks Boss Rush & Eclipse+)
         ================================================================ */}
      {hud.mode === "victory" && (
        <div className={styles.modalBackdrop}>
          <div className={`${styles.modalPanel} ${styles.endPanel}`}>
            <Crown size={28} color="#f7d584" />
            <div className={styles.endTitle}>THE ECLIPSE IS BROKEN</div>
            <div className={styles.modalSub}>
              Sultan Al-Ghamam falls. Dawn returns to the Citadel — Boss Rush &amp; Eclipse+ Mastery
              unlocked!
            </div>

            <div className={styles.statsRow}>
              <div className={styles.statBox}>
                <div className={styles.statVal}>{formatTime(hud.runTimeSeconds)}</div>
                <div className={styles.statKey}>Time</div>
              </div>
              <div className={styles.statBox}>
                <div className={styles.statVal}>{hud.perfectDeflects}</div>
                <div className={styles.statKey}>Perfect Deflects</div>
              </div>
              <div className={styles.statBox}>
                <div className={styles.statVal}>
                  {hud.echoesFound}/{hud.totalEchoes}
                </div>
                <div className={styles.statKey}>Memory Echoes</div>
              </div>
              <div className={styles.statBox}>
                <div className={styles.statVal} style={{ textTransform: "uppercase" }}>
                  {hud.oath ?? "NONE"}
                </div>
                <div className={styles.statKey}>Oath</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={actions.onStartEclipsePlus}
              >
                <Sun size={14} />
                Begin Eclipse+{hud.eclipsePlusTier + 1}
              </button>
              <button
                type="button"
                className={`${styles.btnSecondary} ${styles.btnBossRush}`}
                onClick={actions.onStartBossRush}
              >
                <Crown size={14} />
                Boss Rush
              </button>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={actions.onReturnToTitle}
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
