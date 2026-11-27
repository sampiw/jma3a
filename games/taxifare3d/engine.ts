import {
  GameContext,
  GameDefinition,
  GameEndResult,
  TransitionResult,
  ValidationResult,
} from "@/games/registry";
import { Player, PrivatePlayerGameView, PublicGameView } from "@/lib/types";
import { createTaxiBots } from "./ai";
import {
  createInitialCashVan,
  createInitialFareBeacons,
  createInitialPoliceCruiser,
  getCitySpawnSlots,
} from "./cityMap";
import {
  DRIVER_ACCENT_PALETTE,
  TAXI_VEHICLE_ORDER,
  TAXI_VEHICLES,
  TaxiAwardBadge,
  TaxiCityMode,
  TaxiDriverState,
  TaxiFareAction,
  TaxiFareSettings,
  TaxiFareState,
} from "./types";

export const TAXI_COUNTDOWN_MS = 3500; // 3.. 2.. 1.. ديماري!

export const DEFAULT_TAXI_SETTINGS: TaxiFareSettings = {
  mode: "FARE_WARS",
  botFill: false, // Solo = 5 hilarious Moroccan taxi bots automatically; 2+ humans = PvP unless botFill toggled ON!
  matchDurationSec: 180, // 3:00 Crazy-Taxi City Blitz!
};

export function buildHumanTaxiDriver(
  p: Player,
  idx: number,
  now = Date.now()
): TaxiDriverState {
  const slots = getCitySpawnSlots();
  const sp = slots[idx % slots.length];
  const vehicle = TAXI_VEHICLE_ORDER[idx % TAXI_VEHICLE_ORDER.length];
  const accentHex = DRIVER_ACCENT_PALETTE[idx % DRIVER_ACCENT_PALETTE.length];

  return {
    id: p.id,
    nickname: p.nickname,
    isBot: false,
    vehicle,
    accentHex,
    x: sp.x,
    y: 0,
    z: sp.z,
    vx: 0,
    vz: 0,
    yaw: sp.yaw,
    speed: 0,
    nitro: 80,
    cashDh: 0,
    faresDelivered: 0,
    faresHijacked: 0,
    faresLost: 0,
    stuntTipsDh: 0,
    propsSmashed: 0,
    cashVanHits: 0,
    wantedStars: 0,
    carriedFare: null,
    shieldUntil: now + TAXI_COUNTDOWN_MS + 2500,
    spinUntil: 0,
    turboUntil: 0,
    lastTauntId: null,
    lastTauntAt: 0,
  };
}

export function sortTaxiDriversStandings(drivers: TaxiDriverState[]): TaxiDriverState[] {
  return [...drivers].sort((a, b) => {
    if (b.cashDh !== a.cashDh) return b.cashDh - a.cashDh;
    const actionDiff =
      b.faresDelivered + b.faresHijacked - (a.faresDelivered + a.faresHijacked);
    if (actionDiff !== 0) return actionDiff;
    return b.stuntTipsDh - a.stuntTipsDh;
  });
}

export function computeTaxiAwards(drivers: TaxiDriverState[]): TaxiAwardBadge[] {
  if (drivers.length === 0) return [];
  const badges: TaxiAwardBadge[] = [];

  const sortedCash = sortTaxiDriversStandings(drivers);
  const topBoss = sortedCash[0];
  badges.push({
    id: "king_meter",
    titleAr: "إمبراطور الكونتور 👑",
    descAr: "أكبر حصيلة دراهم فـ شوارع كازا",
    emoji: "💸",
    driverId: topBoss.id,
    driverName: topBoss.nickname,
    statLabel: `${topBoss.cashDh} DH (${topBoss.faresDelivered} توصيلة)`,
  });

  const topHijacker = [...drivers].sort((a, b) => b.faresHijacked - a.faresHijacked)[0];
  if (topHijacker && topHijacker.faresHijacked > 0) {
    badges.push({
      id: "fare_pirate",
      titleAr: "شفّار الكليان 🥷",
      descAr: "خطف الزبناء من وسط الطاكسيات بالكسيدة!",
      emoji: "💥",
      driverId: topHijacker.id,
      driverName: topHijacker.nickname,
      statLabel: `${topHijacker.faresHijacked} سرقة كليان`,
    });
  }

  const topStunt = [...drivers].sort((a, b) => b.stuntTipsDh - a.stuntTipsDh)[0];
  if (topStunt && topStunt.stuntTipsDh > 0) {
    badges.push({
      id: "stunt_pilot",
      titleAr: "طيّار الروندا 🚀",
      descAr: "أكبر بقشيش ديال الدريفت والقفز فالمدينة",
      emoji: "🔥",
      driverId: topStunt.id,
      driverName: topStunt.nickname,
      statLabel: `+${topStunt.stuntTipsDh} DH بقشيش`,
    });
  }

  const topChaos = [...drivers].sort(
    (a, b) => b.cashVanHits * 5 + b.propsSmashed - (a.cashVanHits * 5 + a.propsSmashed)
  )[0];
  if (topChaos && (topChaos.cashVanHits > 0 || topChaos.propsSmashed > 0)) {
    badges.push({
      id: "chaos_wrecker",
      titleAr: "مرعب القهاوي والبانكة 🚐",
      descAr: "فرشخ الفورگون وطبالي القهاوي فالكورنيش",
      emoji: "☕",
      driverId: topChaos.id,
      driverName: topChaos.nickname,
      statLabel: `${topChaos.cashVanHits} فورگون • ${topChaos.propsSmashed} طابلة`,
    });
  }

  return badges;
}

function createMatchState(
  players: Player[],
  rawSettings: Partial<TaxiFareSettings>,
  round = 1
): TaxiFareState {
  const settings: TaxiFareSettings = {
    ...DEFAULT_TAXI_SETTINGS,
    ...rawSettings,
  };
  const validModes: TaxiCityMode[] = ["FARE_WARS", "GOLD_RUSH", "FREE_ROAM_DERBY"];
  if (!validModes.includes(settings.mode)) {
    settings.mode = "FARE_WARS";
  }
  const durationSec = Math.max(90, Math.min(360, Number(settings.matchDurationSec) || 180));
  settings.matchDurationSec = durationSec;

  const now = Date.now();
  const activeHumans = players.filter((p) => p.status !== "LEFT");
  const drivers: Record<string, TaxiDriverState> = {};

  activeHumans.forEach((p, idx) => {
    drivers[p.id] = buildHumanTaxiDriver(p, idx, now);
  });

  // Auto-fill hilarious Moroccan Taxi Bots in Solo (or when botFill is enabled up to 6 total cars!)
  const targetBotTotal =
    activeHumans.length <= 1
      ? 5
      : settings.botFill
      ? Math.max(0, 6 - activeHumans.length)
      : 0;

  if (targetBotTotal > 0) {
    const bots = createTaxiBots(activeHumans.length, targetBotTotal, now);
    for (const b of bots) {
      drivers[b.id] = b;
    }
  }

  return {
    phase: "PLAYING",
    mode: settings.mode,
    round,
    startedAt: now,
    countdownEndsAt: now + TAXI_COUNTDOWN_MS,
    endsAt: now + TAXI_COUNTDOWN_MS + durationSec * 1000,
    drivers,
    beacons: createInitialFareBeacons(settings.mode, 6),
    coins: [],
    cashVan: createInitialCashVan(),
    police: createInitialPoliceCruiser(),
    awards: [],
    winnerId: null,
    winnerSummaryAr: null,
    settings,
  };
}

export const TaxiFare3DEngine: GameDefinition<
  TaxiFareState,
  TaxiFareAction,
  TaxiFareSettings
> = {
  id: "taxifare3d",
  slug: "taxifare3d",
  version: 1,
  displayNameKey: "طاكسي مهبول 3D: حرب الكليان",
  shortDescriptionKey:
    "العب فمدينة كازا المفتوحة 3D! هز الكليان، دير الدريفت والقفز، وخطف الزبناء من صحابك بالكسيدة!",
  minPlayers: 1,
  maxPlayers: 8,
  capabilities: ["MULTI_PHONE", "REALTIME", "SCORES", "TIMERS"],
  defaultSettings: DEFAULT_TAXI_SETTINGS,

  validateSetup(players: Player[]): ValidationResult {
    const active = players.filter((p) => p.status !== "LEFT");
    if (active.length < 1) {
      return { isValid: false, errors: ["خاص على الأقل شيفور واحد باش تبدا!"] };
    }
    if (active.length > 8) {
      return { isValid: false, errors: ["الحد الأقصى هو 8 شيفورات فالمدينة!"] };
    }
    return { isValid: true };
  },

  createInitialState(players: Player[], settings: TaxiFareSettings): TaxiFareState {
    return createMatchState(players, settings, 1);
  },

  start(ctx: GameContext<TaxiFareState, TaxiFareSettings>): TransitionResult<TaxiFareState> {
    const fresh = createMatchState(ctx.players, ctx.settings, 1);
    return {
      success: true,
      newState: fresh,
      newPhase: "PLAYING",
      newRound: 1,
    };
  },

  handleAction(
    ctx: GameContext<TaxiFareState, TaxiFareSettings>,
    actorPlayerId: string,
    action: TaxiFareAction
  ): TransitionResult<TaxiFareState> {
    const state = structuredClone(ctx.state);
    const actor = ctx.players.find((p) => p.id === actorPlayerId);

    switch (action.type) {
      case "SELECT_VEHICLE": {
        if (!TAXI_VEHICLES[action.vehicle]) {
          return {
            success: false,
            newState: state,
            newPhase: state.phase,
            error: "هاد الطوموبيل ما كايناش فالكاراج!",
          };
        }
        if (state.drivers[actorPlayerId]) {
          state.drivers[actorPlayerId].vehicle = action.vehicle;
        }
        return {
          success: true,
          newState: state,
          newPhase: state.phase,
        };
      }

      case "CONFIGURE_MATCH": {
        if (!actor?.isHost) {
          return {
            success: false,
            newState: state,
            newPhase: state.phase,
            error: "غير الهوست اللي يقدر يبدل إعدادات المدينة!",
          };
        }
        const nextSettings: TaxiFareSettings = {
          ...state.settings,
          ...(action.mode ? { mode: action.mode } : {}),
          ...(typeof action.botFill === "boolean" ? { botFill: action.botFill } : {}),
          ...(typeof action.matchDurationSec === "number"
            ? { matchDurationSec: action.matchDurationSec }
            : {}),
        };
        const restarted = createMatchState(ctx.players, nextSettings, state.round + 1);
        return {
          success: true,
          newState: restarted,
          newPhase: "PLAYING",
          newRound: restarted.round,
        };
      }

      case "SYNC_CHECKPOINT": {
        if (Array.isArray(action.drivers)) {
          for (const snap of action.drivers) {
            const drv = state.drivers[snap.id];
            if (!drv) continue;
            drv.cashDh = Math.max(drv.cashDh, Math.round(snap.cashDh || 0));
            drv.faresDelivered = Math.max(drv.faresDelivered, snap.faresDelivered || 0);
            drv.faresHijacked = Math.max(drv.faresHijacked, snap.faresHijacked || 0);
            drv.faresLost = Math.max(drv.faresLost, snap.faresLost || 0);
            drv.stuntTipsDh = Math.max(drv.stuntTipsDh, snap.stuntTipsDh || 0);
            drv.propsSmashed = Math.max(drv.propsSmashed, snap.propsSmashed || 0);
            drv.cashVanHits = Math.max(drv.cashVanHits, snap.cashVanHits || 0);
          }
        }
        return {
          success: true,
          newState: state,
          newPhase: state.phase,
        };
      }

      case "FINISH_MATCH": {
        if (state.phase === "GAME_OVER") {
          return { success: true, newState: state, newPhase: "GAME_OVER" };
        }
        if (Array.isArray(action.finalDrivers)) {
          for (const snap of action.finalDrivers) {
            const drv = state.drivers[snap.id];
            if (!drv) continue;
            drv.cashDh = Math.max(drv.cashDh, Math.round(snap.cashDh || 0));
            drv.faresDelivered = Math.max(drv.faresDelivered, snap.faresDelivered || 0);
            drv.faresHijacked = Math.max(drv.faresHijacked, snap.faresHijacked || 0);
            drv.faresLost = Math.max(drv.faresLost, snap.faresLost || 0);
            drv.stuntTipsDh = Math.max(drv.stuntTipsDh, snap.stuntTipsDh || 0);
            drv.propsSmashed = Math.max(drv.propsSmashed, snap.propsSmashed || 0);
            drv.cashVanHits = Math.max(drv.cashVanHits, snap.cashVanHits || 0);
          }
        }

        const sorted = sortTaxiDriversStandings(Object.values(state.drivers));
        const winner = sorted[0] || null;
        state.phase = "GAME_OVER";
        state.winnerId = winner ? winner.id : null;
        state.winnerSummaryAr = winner
          ? `🏆 ${winner.nickname} سيطر على شوارع كازا بـ ${winner.cashDh} DH (${winner.faresDelivered} توصيلة • ${winner.faresHijacked} خطف كليان)!`
          : "انتهت جولة طاكسي مهبول 3D!";
        state.awards = computeTaxiAwards(sorted);

        return {
          success: true,
          newState: state,
          newPhase: "GAME_OVER",
        };
      }

      case "PLAY_AGAIN": {
        const fresh = createMatchState(ctx.players, state.settings, state.round + 1);
        return {
          success: true,
          newState: fresh,
          newPhase: "PLAYING",
          newRound: fresh.round,
        };
      }

      default:
        return {
          success: false,
          newState: state,
          newPhase: state.phase,
          error: "أمر غير معروف فـ طاكسي مهبول 3D",
        };
    }
  },

  getPublicView(ctx: GameContext<TaxiFareState, TaxiFareSettings>): PublicGameView {
    const s = ctx.state;
    return {
      gameId: "taxifare3d",
      phase: s.phase,
      round: s.round,
      stateVersion: ctx.stateVersion,
      timer: {
        startsAt: s.startedAt,
        endsAt: s.endsAt,
        durationMs: Math.max(1000, s.endsAt - s.startedAt),
        isPaused: s.phase === "GAME_OVER",
      },
      publicData: {
        phase: s.phase,
        mode: s.mode,
        round: s.round,
        startedAt: s.startedAt,
        countdownEndsAt: s.countdownEndsAt,
        endsAt: s.endsAt,
        drivers: s.drivers,
        beacons: s.beacons,
        coins: s.coins,
        cashVan: s.cashVan,
        police: s.police,
        awards: s.awards,
        winnerId: s.winnerId,
        winnerSummaryAr: s.winnerSummaryAr,
        settings: s.settings,
      },
    };
  },

  getPlayerView(
    ctx: GameContext<TaxiFareState, TaxiFareSettings>,
    playerId: string
  ): PrivatePlayerGameView {
    const isHost = Boolean(ctx.players.find((p) => p.id === playerId)?.isHost);
    const me = ctx.state.drivers[playerId];
    return {
      playerId,
      isHost,
      myRole: me?.vehicle || "PETIT_CASA",
      privateData: {
        myDriverId: playerId,
      },
      allowedActions: [
        "SELECT_VEHICLE",
        "SYNC_CHECKPOINT",
        "FINISH_MATCH",
        "PLAY_AGAIN",
        ...(isHost ? ["CONFIGURE_MATCH"] : []),
      ],
    };
  },

  checkFinished(ctx: GameContext<TaxiFareState, TaxiFareSettings>): GameEndResult | null {
    const s = ctx.state;
    if (s.phase !== "GAME_OVER") return null;

    const sorted = sortTaxiDriversStandings(Object.values(s.drivers));
    return {
      isFinished: true,
      winner: {
        players: s.winnerId ? [s.winnerId] : sorted[0] ? [sorted[0].id] : [],
        summary: s.winnerSummaryAr || "انتهت حرب الكليان فـ طاكسي مهبول 3D!",
      },
      scoreboard: sorted.map((d) => ({
        id: d.id,
        label: `${TAXI_VEHICLES[d.vehicle]?.emoji || "🚕"} ${d.nickname} (${d.faresDelivered}🙋‍♂️ • ${d.faresHijacked}💥)`,
        score: d.cashDh,
      })),
    };
  },
};
