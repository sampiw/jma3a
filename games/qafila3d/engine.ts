import {
  GameContext,
  GameDefinition,
  GameEndResult,
  TransitionResult,
  ValidationResult,
} from "@/games/registry";
import {
  GameId,
  Player,
  PrivatePlayerGameView,
  PublicGameView,
} from "@/lib/types";
import {
  BOT_NAMES,
  decideBotAction,
  evaluateBotTradeResponse,
  EXTRA_BOT_NAME,
} from "./ai";
import {
  calculatePlayerVp,
  canAffordBuild,
  canAffordCost,
  computeLongestRoadLength,
  generateQafilaBoard,
  getLegalBuildKasbahs,
  getLegalBuildRoads,
  getLegalBuildVillages,
  getLegalSetupRoads,
  getLegalSetupVillages,
  getPlayerTradeRatios,
  getTotalResources,
  nextRng,
  shuffleWithRng,
} from "./boardGen";
import {
  BUILD_COSTS,
  DEV_CARD_META,
  INITIAL_PIECE_COUNTS,
  PLAYER_PALETTES,
  QafilaAction,
  QafilaDevCardType,
  QafilaGameState,
  QafilaHarvestEvent,
  QafilaPlayerState,
  QafilaPrivateViewData,
  QafilaPublicPlayer,
  QafilaPublicViewData,
  QafilaResource,
  QafilaSettings,
  QafilaTradeOffer,
  RESOURCE_META,
  RESOURCES,
} from "./types";

export const DEFAULT_QAFILA_SETTINGS: QafilaSettings = {
  targetVp: 10,
  botFill: true,
  botDifficulty: "smart",
  turnTimerSec: 60,
};

const INITIAL_DEV_DECK: readonly QafilaDevCardType[] = [
  ...Array<QafilaDevCardType>(14).fill("KNIGHT"),
  ...Array<QafilaDevCardType>(5).fill("VICTORY_POINT"),
  ...Array<QafilaDevCardType>(2).fill("ROAD_BUILDING"),
  ...Array<QafilaDevCardType>(2).fill("YEAR_OF_PLENTY"),
  ...Array<QafilaDevCardType>(2).fill("MONOPOLY"),
];

function cloneState(s: QafilaGameState): QafilaGameState {
  return JSON.parse(JSON.stringify(s)) as QafilaGameState;
}

function emptyResources(): Record<QafilaResource, number> {
  return { clay: 0, wood: 0, wool: 0, wheat: 0, ore: 0 };
}

function drawRngFloat(state: QafilaGameState): number {
  const [nextState, val] = nextRng(state.rngState);
  state.rngState = nextState;
  return val;
}

function rollDie(state: QafilaGameState): number {
  return Math.floor(drawRngFloat(state) * 6) + 1;
}

function spendResources(
  resources: Record<QafilaResource, number>,
  cost: Partial<Record<QafilaResource, number>>
) {
  for (const r of RESOURCES) {
    const need = cost[r] ?? 0;
    if (need > 0) {
      resources[r] = Math.max(0, (resources[r] ?? 0) - need);
    }
  }
}

function pushEvent(
  state: QafilaGameState,
  kind: string,
  textAr: string,
  meta?: {
    actorId?: string;
    vertexId?: number;
    edgeId?: number;
    hexId?: number;
  }
) {
  const seq = state.lastEvent.seq + 1;
  state.lastEvent = {
    seq,
    kind,
    textAr,
    ...meta,
  };
  state.eventLog.push({ seq, textAr });
  if (state.eventLog.length > 40) {
    state.eventLog = state.eventLog.slice(state.eventLog.length - 40);
  }
}

function formatResourceListAr(
  bundle: Partial<Record<QafilaResource, number>>
): string {
  const parts: string[] = [];
  for (const r of RESOURCES) {
    const qty = bundle[r] ?? 0;
    if (qty > 0) {
      parts.push(`${qty} ${RESOURCE_META[r].emoji}`);
    }
  }
  return parts.join(" ");
}

function getActivePlayerId(state: QafilaGameState): string {
  return state.turnOrder[state.activePlayerIndex];
}

function updateLongestRoadAward(state: QafilaGameState) {
  let maxLen = 0;
  const lengths: Record<string, number> = {};

  for (const pid of state.turnOrder) {
    const len = computeLongestRoadLength(state, pid);
    state.players[pid].longestRoadLength = len;
    lengths[pid] = len;
    if (len > maxLen) maxLen = len;
  }

  if (maxLen < 5) {
    state.longestRoadHolderId = null;
    state.longestRoadLength = 0;
    return;
  }

  const currentHolder = state.longestRoadHolderId;
  const currentHolderLen = currentHolder ? lengths[currentHolder] ?? 0 : 0;

  if (currentHolder && currentHolderLen >= 5 && currentHolderLen === maxLen) {
    state.longestRoadLength = currentHolderLen;
    return;
  }

  const leaders = state.turnOrder.filter((pid) => lengths[pid] === maxLen);
  if (leaders.length === 1) {
    const newHolder = leaders[0];
    const changed = newHolder !== currentHolder;
    state.longestRoadHolderId = newHolder;
    state.longestRoadLength = maxLen;
    if (changed) {
      pushEvent(
        state,
        "LONGEST_ROAD",
        `🛣️ ${state.players[newHolder].name} انتزع أطول قافلة (${maxLen} طرق، +2 ن)!`,
        { actorId: newHolder }
      );
    }
  } else {
    // Tied for longest road after a road-split with previous holder no longer tied at max
    state.longestRoadHolderId = null;
    state.longestRoadLength = 0;
  }
}

function updateLargestArmyAward(state: QafilaGameState, playerId: string) {
  const player = state.players[playerId];
  if (!player || player.playedKnights < 3) return;
  if (
    state.largestArmyHolderId === null ||
    player.playedKnights > state.largestArmyCount
  ) {
    const changed = state.largestArmyHolderId !== playerId;
    state.largestArmyHolderId = playerId;
    state.largestArmyCount = player.playedKnights;
    if (changed) {
      pushEvent(
        state,
        "LARGEST_ARMY",
        `⚔️ ${player.name} نال لقب أعظم جيش (${player.playedKnights} فرسان، +2 ن)!`,
        { actorId: playerId }
      );
    }
  }
}

function checkAndApplyVictory(state: QafilaGameState): boolean {
  const target = state.settings.targetVp;
  const activeId = getActivePlayerId(state);

  // Active player takes priority on their own turn
  const checkOrder = [
    activeId,
    ...state.turnOrder.filter((id) => id !== activeId),
  ];

  for (const pid of checkOrder) {
    const totalVp = calculatePlayerVp(state, pid, true);
    if (totalVp >= target) {
      state.winnerId = pid;
      state.phase = "FINISHED";
      state.activeTradeOffer = null;
      state.pendingDiscardPlayerIds = [];
      state.pendingStealTargets = [];
      state.freeRoadsRemaining = 0;
      pushEvent(
        state,
        "VICTORY",
        `👑 ${state.players[pid].name} تُوّج سلطان قافلة الأطلس بـ ${totalVp} نقطة نصر!`,
        { actorId: pid }
      );
      return true;
    }
  }
  return false;
}

function cleanupStaleTradeOffer(state: QafilaGameState) {
  if (!state.activeTradeOffer) return;
  const offerer = state.players[state.activeTradeOffer.fromPlayerId];
  if (!offerer || !canAffordCost(offerer.resources, state.activeTradeOffer.give)) {
    state.activeTradeOffer = null;
  }
}

function getEligibleTradeResponders(
  state: QafilaGameState,
  offer: QafilaTradeOffer
): string[] {
  return state.turnOrder.filter(
    (pid) =>
      pid !== offer.fromPlayerId &&
      (offer.toPlayerId === null || offer.toPlayerId === pid) &&
      !offer.declinedBy.includes(pid)
  );
}

function createFreshState(
  players: Player[],
  rawSettings?: Partial<QafilaSettings>
): QafilaGameState {
  const settings: QafilaSettings = {
    ...DEFAULT_QAFILA_SETTINGS,
    ...rawSettings,
    targetVp:
      rawSettings?.targetVp === 8 ||
      rawSettings?.targetVp === 10 ||
      rawSettings?.targetVp === 12
        ? rawSettings.targetVp
        : DEFAULT_QAFILA_SETTINGS.targetVp,
    botFill:
      typeof rawSettings?.botFill === "boolean"
        ? rawSettings.botFill
        : DEFAULT_QAFILA_SETTINGS.botFill,
    botDifficulty:
      rawSettings?.botDifficulty === "normal" ||
      rawSettings?.botDifficulty === "smart"
        ? rawSettings.botDifficulty
        : DEFAULT_QAFILA_SETTINGS.botDifficulty,
    turnTimerSec:
      typeof rawSettings?.turnTimerSec === "number" &&
      rawSettings.turnTimerSec >= 15
        ? rawSettings.turnTimerSec
        : DEFAULT_QAFILA_SETTINGS.turnTimerSec,
  };

  const seed =
    typeof settings.seed === "number" && Number.isFinite(settings.seed)
      ? settings.seed | 0
      : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;

  const board = generateQafilaBoard(seed);

  let rngState = (seed ^ 0x9e3779b9) | 0;
  const rng = () => {
    const [ns, val] = nextRng(rngState);
    rngState = ns;
    return val;
  };

  const humans = players.filter((p) => p.status !== "LEFT").slice(0, 4);
  const shouldFillToFour = humans.length < 2 || settings.botFill !== false;
  const targetCount = shouldFillToFour ? 4 : humans.length;

  const playersMap: Record<string, QafilaPlayerState> = {};
  const turnOrder: string[] = [];

  humans.forEach((p, idx) => {
    const pal = PLAYER_PALETTES[idx % PLAYER_PALETTES.length];
    playersMap[p.id] = {
      id: p.id,
      name: p.nickname,
      isBot: false,
      colorIndex: pal.index,
      colorHex: pal.hex,
      resources: emptyResources(),
      devCards: [],
      playedKnights: 0,
      roadsRemaining: INITIAL_PIECE_COUNTS.ROADS,
      villagesRemaining: INITIAL_PIECE_COUNTS.VILLAGES,
      kasbahsRemaining: INITIAL_PIECE_COUNTS.KASBAHS,
      longestRoadLength: 0,
    };
    turnOrder.push(p.id);
  });

  const allBotNames = [...BOT_NAMES, EXTRA_BOT_NAME];
  let botIdx = 0;
  while (turnOrder.length < targetCount) {
    const colorIdx = turnOrder.length;
    const pal = PLAYER_PALETTES[colorIdx % PLAYER_PALETTES.length];
    const botId = `bot_qafila_${botIdx + 1}`;
    const botName = allBotNames[botIdx % allBotNames.length];
    botIdx += 1;

    playersMap[botId] = {
      id: botId,
      name: botName,
      isBot: true,
      colorIndex: pal.index,
      colorHex: pal.hex,
      resources: emptyResources(),
      devCards: [],
      playedKnights: 0,
      roadsRemaining: INITIAL_PIECE_COUNTS.ROADS,
      villagesRemaining: INITIAL_PIECE_COUNTS.VILLAGES,
      kasbahsRemaining: INITIAL_PIECE_COUNTS.KASBAHS,
      longestRoadLength: 0,
    };
    turnOrder.push(botId);
  }

  const devDeck = shuffleWithRng(INITIAL_DEV_DECK, rng);
  const firstPlayerName = playersMap[turnOrder[0]]?.name ?? "القائد";

  return {
    settings,
    rngState,
    hexes: board.hexes,
    vertices: board.vertices,
    edges: board.edges,
    ports: board.ports,
    banditHexId: board.banditHexId,
    players: playersMap,
    turnOrder,
    activePlayerIndex: 0,
    setupStepIndex: 0,
    lastSetupVillageVertexId: null,
    turnNumber: 0,
    phase: "SETUP_VILLAGE",
    returnPhaseAfterBandit: null,
    lastDice: null,
    lastHarvestEvents: [],
    pendingDiscardPlayerIds: [],
    pendingStealTargets: [],
    freeRoadsRemaining: 0,
    devDeck,
    playedDevCardThisTurn: false,
    activeTradeOffer: null,
    longestRoadHolderId: null,
    longestRoadLength: 0,
    largestArmyHolderId: null,
    largestArmyCount: 0,
    winnerId: null,
    lastEvent: {
      seq: 1,
      kind: "GAME_START",
      textAr: `🐪 بدأت قافلة الأطلس! دور ${firstPlayerName} لتأسيس أول قرية.`,
      actorId: turnOrder[0],
    },
    eventLog: [
      {
        seq: 1,
        textAr: `🐪 بدأت قافلة الأطلس! دور ${firstPlayerName} لتأسيس أول قرية.`,
      },
    ],
  };
}

function fail(state: QafilaGameState, error: string): TransitionResult<QafilaGameState> {
  return {
    success: false,
    newState: state,
    newPhase: state.phase,
    error,
  };
}

function ok(state: QafilaGameState): TransitionResult<QafilaGameState> {
  return {
    success: true,
    newState: state,
    newPhase: state.phase,
    newRound: Math.max(1, state.turnNumber),
  };
}

function applySingleAction(
  originalState: QafilaGameState,
  actorPlayerId: string,
  action: QafilaAction
): TransitionResult<QafilaGameState> {
  const state = cloneState(originalState);

  if (state.phase === "FINISHED") {
    return fail(state, "انتهت المباراة بالفعل!");
  }

  const actor = state.players[actorPlayerId];
  if (!actor) {
    return fail(state, "اللاعب غير موجود في هذه القافلة!");
  }

  const activePlayerId = getActivePlayerId(state);

  switch (action.type) {
    case "PLACE_SETUP_VILLAGE": {
      if (state.phase !== "SETUP_VILLAGE") {
        return fail(state, "ليس وقت تأسيس قرية البداية.");
      }
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك الآن.");
      }
      const legal = getLegalSetupVillages(state);
      if (!legal.includes(action.vertexId)) {
        return fail(state, "هذا الموقع غير صالح (قريب من قرية أخرى أو محجوز).");
      }

      const v = state.vertices[action.vertexId];
      v.building = { ownerId: actorPlayerId, kind: "VILLAGE" };
      actor.villagesRemaining -= 1;
      state.lastSetupVillageVertexId = v.id;

      // Second setup village awards starting resources from all adjacent non-desert hexes!
      const isSecondRound = state.setupStepIndex >= state.turnOrder.length;
      const harvestEvents: QafilaHarvestEvent[] = [];
      if (isSecondRound) {
        for (const hid of v.hexIds) {
          const h = state.hexes[hid];
          if (h && h.terrain !== "desert") {
            actor.resources[h.terrain] += 1;
            harvestEvents.push({
              hexId: h.id,
              vertexId: v.id,
              buildingKind: "VILLAGE",
              playerId: actorPlayerId,
              resource: h.terrain,
              amount: 1,
            });
          }
        }
      }
      state.lastHarvestEvents = harvestEvents;
      state.phase = "SETUP_ROAD";

      pushEvent(
        state,
        "SETUP_VILLAGE",
        isSecondRound
          ? `🏘️ ${actor.name} أسّس قريته الثانية وحصد موارد البداية!`
          : `🏘️ ${actor.name} أسّس قريته الأولى في الأطلس.`,
        { actorId: actorPlayerId, vertexId: v.id }
      );

      return ok(state);
    }

    case "PLACE_SETUP_ROAD": {
      if (state.phase !== "SETUP_ROAD") {
        return fail(state, "ليس وقت بناء طريق البداية.");
      }
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك الآن.");
      }
      const legal = getLegalSetupRoads(state, state.lastSetupVillageVertexId);
      if (!legal.includes(action.edgeId)) {
        return fail(state, "يجب أن يتصل الطريق بالقرية التي أسستها للتو.");
      }

      const edge = state.edges[action.edgeId];
      edge.ownerId = actorPlayerId;
      actor.roadsRemaining -= 1;
      state.lastSetupVillageVertexId = null;
      updateLongestRoadAward(state);

      const n = state.turnOrder.length;
      const nextStep = state.setupStepIndex + 1;
      state.setupStepIndex = nextStep;

      if (nextStep < n) {
        // Round 1 forward: 0 -> n-1
        state.activePlayerIndex = nextStep;
        state.phase = "SETUP_VILLAGE";
        pushEvent(
          state,
          "SETUP_ROAD",
          `🛤️ ${actor.name} مدّ طريق القافلة. دور ${state.players[getActivePlayerId(state)].name}.`,
          { actorId: actorPlayerId, edgeId: edge.id }
        );
      } else if (nextStep < 2 * n) {
        // Round 2 snake reverse: n-1 -> 0
        state.activePlayerIndex = 2 * n - 1 - nextStep;
        state.phase = "SETUP_VILLAGE";
        pushEvent(
          state,
          "SETUP_ROAD",
          `🛤️ ${actor.name} مدّ طريق القافلة. دور ${state.players[getActivePlayerId(state)].name} للقرية الثانية.`,
          { actorId: actorPlayerId, edgeId: edge.id }
        );
      } else {
        // Setup complete -> begin Turn 1!
        state.activePlayerIndex = 0;
        state.turnNumber = 1;
        state.phase = "ROLL";
        state.playedDevCardThisTurn = false;
        pushEvent(
          state,
          "SETUP_COMPLETE",
          `🎲 اكتمل التأسيس! تبدأ الجولة 1 بدور ${state.players[getActivePlayerId(state)].name}.`,
          { actorId: actorPlayerId, edgeId: edge.id }
        );
      }

      return ok(state);
    }

    case "ROLL_DICE": {
      if (state.phase !== "ROLL") {
        return fail(state, "لا يمكنك رمي النرد في هذه المرحلة.");
      }
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك لرمي النرد.");
      }

      const d1 = rollDie(state);
      const d2 = rollDie(state);
      const sum = d1 + d2;
      state.lastDice = [d1, d2];
      state.lastHarvestEvents = [];

      if (sum === 7) {
        const mustDiscard = state.turnOrder.filter(
          (pid) => getTotalResources(state.players[pid].resources) > 7
        );
        state.returnPhaseAfterBandit = "MAIN";
        if (mustDiscard.length > 0) {
          state.pendingDiscardPlayerIds = mustDiscard;
          state.phase = "DISCARD";
          pushEvent(
            state,
            "ROLL_SEVEN_DISCARD",
            `🏴‍☠️ ${actor.name} رمى 7! قاطع الطريق يهاجم — على من يملك أكثر من 7 موارد التخلي عن نصفها!`,
            { actorId: actorPlayerId }
          );
        } else {
          state.pendingDiscardPlayerIds = [];
          state.phase = "MOVE_BANDIT";
          pushEvent(
            state,
            "ROLL_SEVEN_BANDIT",
            `🏴‍☠️ ${actor.name} رمى 7! اختر أرضاً لنقل قاطع الطريق إليها.`,
            { actorId: actorPlayerId }
          );
        }
        return ok(state);
      }

      // Produce resources on all non-blocked hexes matching `sum`
      const harvests: QafilaHarvestEvent[] = [];
      for (const hex of state.hexes) {
        if (
          hex.numberToken !== sum ||
          hex.id === state.banditHexId ||
          hex.terrain === "desert"
        ) {
          continue;
        }
        for (const vid of hex.vertexIds) {
          const b = state.vertices[vid]?.building;
          if (!b) continue;
          const amount = b.kind === "KASBAH" ? 2 : 1;
          state.players[b.ownerId].resources[hex.terrain] += amount;
          harvests.push({
            hexId: hex.id,
            vertexId: vid,
            buildingKind: b.kind,
            playerId: b.ownerId,
            resource: hex.terrain,
            amount,
          });
        }
      }

      state.lastHarvestEvents = harvests;
      state.phase = "MAIN";
      pushEvent(
        state,
        "ROLL_HARVEST",
        harvests.length > 0
          ? `🎲 ${actor.name} رمى ${sum} (${d1}+${d2}) وحصدت القوافل ${harvests.reduce((acc, e) => acc + e.amount, 0)} موارد!`
          : `🎲 ${actor.name} رمى ${sum} (${d1}+${d2}) — لم تُنتج أي أرض هذه المرة.`,
        { actorId: actorPlayerId }
      );
      return ok(state);
    }

    case "SUBMIT_DISCARD": {
      if (state.phase !== "DISCARD") {
        return fail(state, "ليست مرحلة التخلي عن الموارد.");
      }
      if (!state.pendingDiscardPlayerIds.includes(actorPlayerId)) {
        return fail(state, "لست مطالباً بالتخلي عن موارد الآن.");
      }

      const total = getTotalResources(actor.resources);
      const required = Math.floor(total / 2);
      let submittedTotal = 0;

      for (const r of RESOURCES) {
        const qty = action.cards[r] ?? 0;
        if (!Number.isInteger(qty) || qty < 0) {
          return fail(state, "كمية الموارد غير صالحة.");
        }
        if (qty > actor.resources[r]) {
          return fail(state, "لا تملك هذه الكمية من الموارد.");
        }
        submittedTotal += qty;
      }

      if (submittedTotal !== required) {
        return fail(state, `يجب التخلي عن ${required} موارد بالضبط.`);
      }

      spendResources(actor.resources, action.cards);
      state.pendingDiscardPlayerIds = state.pendingDiscardPlayerIds.filter(
        (id) => id !== actorPlayerId
      );

      if (state.pendingDiscardPlayerIds.length === 0) {
        state.phase = "MOVE_BANDIT";
        pushEvent(
          state,
          "DISCARD_DONE",
          `🎒 تخلّى ${actor.name} عن ${required} موارد. دور ${state.players[activePlayerId].name} لتحريك قاطع الطريق.`,
          { actorId: actorPlayerId }
        );
      } else {
        pushEvent(
          state,
          "DISCARD",
          `🎒 تخلّى ${actor.name} عن ${required} موارد.`,
          { actorId: actorPlayerId }
        );
      }

      return ok(state);
    }

    case "MOVE_BANDIT": {
      if (state.phase !== "MOVE_BANDIT") {
        return fail(state, "ليست مرحلة تحريك قاطع الطريق.");
      }
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك لتحريك قاطع الطريق.");
      }
      const hex = state.hexes[action.hexId];
      if (!hex) {
        return fail(state, "الأرض المختارة غير موجودة.");
      }
      if (hex.id === state.banditHexId) {
        return fail(state, "يجب نقل قاطع الطريق إلى أرض مختلفة.");
      }

      state.banditHexId = hex.id;

      // Identify distinct opponent targets on this hex who have >= 1 resource card
      const targets = new Set<string>();
      for (const vid of hex.vertexIds) {
        const b = state.vertices[vid]?.building;
        if (!b || b.ownerId === actorPlayerId) continue;
        if (getTotalResources(state.players[b.ownerId].resources) > 0) {
          targets.add(b.ownerId);
        }
      }

      state.pendingStealTargets = Array.from(targets);
      if (state.pendingStealTargets.length > 0) {
        state.phase = "STEAL";
        pushEvent(
          state,
          "MOVE_BANDIT",
          `🏴‍☠️ ${actor.name} حاصر أرضاً بقاطع الطريق! اختر منافساً لسرقة مورد منه.`,
          { actorId: actorPlayerId, hexId: hex.id }
        );
      } else {
        state.phase = state.returnPhaseAfterBandit ?? "MAIN";
        state.returnPhaseAfterBandit = null;
        pushEvent(
          state,
          "MOVE_BANDIT",
          `🏴‍☠️ ${actor.name} نقل قاطع الطريق إلى أرض جديدة.`,
          { actorId: actorPlayerId, hexId: hex.id }
        );
      }

      return ok(state);
    }

    case "STEAL_FROM": {
      if (state.phase !== "STEAL") {
        return fail(state, "ليست مرحلة السرقة.");
      }
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك الآن.");
      }
      if (!state.pendingStealTargets.includes(action.targetPlayerId)) {
        return fail(state, "هذا المنافس غير متاح للسرقة.");
      }

      const victim = state.players[action.targetPlayerId];
      const pool: QafilaResource[] = [];
      for (const r of RESOURCES) {
        for (let i = 0; i < victim.resources[r]; i++) {
          pool.push(r);
        }
      }

      if (pool.length > 0) {
        const stolen = pool[Math.floor(drawRngFloat(state) * pool.length)];
        victim.resources[stolen] -= 1;
        actor.resources[stolen] += 1;
      }

      state.pendingStealTargets = [];
      state.phase = state.returnPhaseAfterBandit ?? "MAIN";
      state.returnPhaseAfterBandit = null;

      pushEvent(
        state,
        "STEAL",
        `🥷 ${actor.name} سرق مورداً من قافلة ${victim.name}!`,
        { actorId: actorPlayerId }
      );
      return ok(state);
    }

    case "BUILD_ROAD": {
      const isFree = state.phase === "ROAD_BUILDING_FREE";
      if (state.phase !== "MAIN" && !isFree) {
        return fail(state, "لا يمكنك بناء طريق في هذه المرحلة.");
      }
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك الآن.");
      }
      if (!isFree && !canAffordBuild(actor.resources, "ROAD")) {
        return fail(state, "تحتاج 🧱 طين + 🪵 خشب لبناء طريق.");
      }
      const legal = getLegalBuildRoads(state, actorPlayerId);
      if (!legal.includes(action.edgeId)) {
        return fail(state, "موقع الطريق غير صالح أو غير متصل بشبكتك.");
      }

      if (!isFree) {
        spendResources(actor.resources, BUILD_COSTS.ROAD);
      }

      state.edges[action.edgeId].ownerId = actorPlayerId;
      actor.roadsRemaining -= 1;
      updateLongestRoadAward(state);
      cleanupStaleTradeOffer(state);

      if (isFree) {
        state.freeRoadsRemaining = Math.max(0, state.freeRoadsRemaining - 1);
        const stillHasLegal = getLegalBuildRoads(state, actorPlayerId).length > 0;
        if (state.freeRoadsRemaining === 0 || !stillHasLegal) {
          state.freeRoadsRemaining = 0;
          state.phase = "MAIN";
        }
      }

      pushEvent(
        state,
        "BUILD_ROAD",
        isFree
          ? `🛤️ ${actor.name} شق طريقاً مجانياً!`
          : `🛤️ ${actor.name} بنى طريق قافلة جديد.`,
        { actorId: actorPlayerId, edgeId: action.edgeId }
      );

      checkAndApplyVictory(state);
      return ok(state);
    }

    case "BUILD_VILLAGE": {
      if (state.phase !== "MAIN") {
        return fail(state, "لا يمكنك بناء قرية الآن.");
      }
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك الآن.");
      }
      if (!canAffordBuild(actor.resources, "VILLAGE")) {
        return fail(state, "تحتاج 🧱 طين + 🪵 خشب + 🐑 صوف + 🌾 قمح لبناء قرية.");
      }
      const legal = getLegalBuildVillages(state, actorPlayerId);
      if (!legal.includes(action.vertexId)) {
        return fail(state, "موقع القرية غير صالح أو غير متصل بطريقك.");
      }

      spendResources(actor.resources, BUILD_COSTS.VILLAGE);
      state.vertices[action.vertexId].building = {
        ownerId: actorPlayerId,
        kind: "VILLAGE",
      };
      actor.villagesRemaining -= 1;

      // Building a village on an opponent's road can split their Longest Road!
      updateLongestRoadAward(state);
      cleanupStaleTradeOffer(state);

      pushEvent(
        state,
        "BUILD_VILLAGE",
        `🏘️ ${actor.name} شيّد قرية جديدة (+1 نقطة نصر)!`,
        { actorId: actorPlayerId, vertexId: action.vertexId }
      );

      checkAndApplyVictory(state);
      return ok(state);
    }

    case "BUILD_KASBAH": {
      if (state.phase !== "MAIN") {
        return fail(state, "لا يمكنك بناء قصبة الآن.");
      }
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك الآن.");
      }
      if (!canAffordBuild(actor.resources, "KASBAH")) {
        return fail(state, "تحتاج 2 🌾 قمح + 3 🪨 حجر لتطوير قصبة.");
      }
      const legal = getLegalBuildKasbahs(state, actorPlayerId);
      if (!legal.includes(action.vertexId)) {
        return fail(state, "اختر إحدى قراك لتطويرها إلى قصبة.");
      }

      spendResources(actor.resources, BUILD_COSTS.KASBAH);
      state.vertices[action.vertexId].building = {
        ownerId: actorPlayerId,
        kind: "KASBAH",
      };
      actor.kasbahsRemaining -= 1;
      actor.villagesRemaining += 1; // Village piece returns to reserve!
      cleanupStaleTradeOffer(state);

      pushEvent(
        state,
        "BUILD_KASBAH",
        `🏰 ${actor.name} طوّر قريته إلى قصبة شامخة (إنتاج مضاعف +2 ن)!`,
        { actorId: actorPlayerId, vertexId: action.vertexId }
      );

      checkAndApplyVictory(state);
      return ok(state);
    }

    case "BUY_DEV_CARD": {
      if (state.phase !== "MAIN") {
        return fail(state, "لا يمكنك شراء بطاقة تطوير الآن.");
      }
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك الآن.");
      }
      if (state.devDeck.length === 0) {
        return fail(state, "نفدت بطاقات التطوير من الخزينة!");
      }
      if (!canAffordBuild(actor.resources, "DEV_CARD")) {
        return fail(state, "تحتاج 🐑 صوف + 🌾 قمح + 🪨 حجر لشراء بطاقة تطوير.");
      }

      spendResources(actor.resources, BUILD_COSTS.DEV_CARD);
      const cardType = state.devDeck.pop()!;
      const cardId = `dev_${state.turnNumber}_${state.lastEvent.seq}_${actor.devCards.length}`;
      actor.devCards.push({
        id: cardId,
        type: cardType,
        boughtTurn: state.turnNumber,
      });
      cleanupStaleTradeOffer(state);

      pushEvent(
        state,
        "BUY_DEV_CARD",
        `📜 ${actor.name} اشترى بطاقة تطوير سرية!`,
        { actorId: actorPlayerId }
      );

      // Secret VP cards count immediately on your turn!
      checkAndApplyVictory(state);
      return ok(state);
    }

    case "PLAY_DEV_CARD": {
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك الآن.");
      }
      if (state.playedDevCardThisTurn) {
        return fail(state, "يمكنك لعب بطاقة تطوير واحدة فقط في كل دور.");
      }

      const cardIdx = actor.devCards.findIndex((c) => c.id === action.cardId);
      if (cardIdx === -1) {
        return fail(state, "بطاقة التطوير غير موجودة في يدك.");
      }
      const card = actor.devCards[cardIdx];

      if (card.type === "VICTORY_POINT") {
        return fail(state, "وسام السلطان يُحتسب تلقائياً ولا يحتاج للعب.");
      }
      if (card.boughtTurn >= state.turnNumber) {
        return fail(state, "لا يمكن لعب بطاقة التطوير في نفس الدور الذي اشتريتها فيه.");
      }

      if (card.type === "KNIGHT") {
        if (state.phase !== "ROLL" && state.phase !== "MAIN") {
          return fail(state, "يمكن لعب الفارس قبل الرمي أو خلال دورك الرئيسي.");
        }
        const returnPhase: "ROLL" | "MAIN" =
          state.phase === "ROLL" ? "ROLL" : "MAIN";
        actor.devCards.splice(cardIdx, 1);
        actor.playedKnights += 1;
        state.playedDevCardThisTurn = true;
        state.returnPhaseAfterBandit = returnPhase;
        state.phase = "MOVE_BANDIT";
        updateLargestArmyAward(state, actorPlayerId);

        pushEvent(
          state,
          "PLAY_KNIGHT",
          `⚔️ ${actor.name} استدعى ${DEV_CARD_META.KNIGHT.labelAr}! حرّك قاطع الطريق.`,
          { actorId: actorPlayerId }
        );

        checkAndApplyVictory(state);
        return ok(state);
      }

      if (state.phase !== "MAIN") {
        return fail(state, "يمكن لعب هذه البطاقة في الدور الرئيسي فقط.");
      }

      if (card.type === "ROAD_BUILDING") {
        const legalRoads = getLegalBuildRoads(state, actorPlayerId);
        if (legalRoads.length === 0 || actor.roadsRemaining <= 0) {
          return fail(state, "لا توجد مواقع صالحة لبناء طرق إضافية.");
        }
        actor.devCards.splice(cardIdx, 1);
        state.playedDevCardThisTurn = true;
        state.freeRoadsRemaining = Math.min(2, actor.roadsRemaining);
        state.phase = "ROAD_BUILDING_FREE";

        pushEvent(
          state,
          "PLAY_ROAD_BUILDING",
          `🛤️ ${actor.name} لعب ${DEV_CARD_META.ROAD_BUILDING.labelAr} (${state.freeRoadsRemaining} طرق مجانية)!`,
          { actorId: actorPlayerId }
        );
        return ok(state);
      }

      if (card.type === "YEAR_OF_PLENTY") {
        const resPair = action.resources;
        if (
          !resPair ||
          resPair.length !== 2 ||
          !RESOURCES.includes(resPair[0]) ||
          !RESOURCES.includes(resPair[1])
        ) {
          return fail(state, "اختر موردين صالحين لسنة الخير.");
        }
        actor.devCards.splice(cardIdx, 1);
        state.playedDevCardThisTurn = true;
        actor.resources[resPair[0]] += 1;
        actor.resources[resPair[1]] += 1;

        pushEvent(
          state,
          "PLAY_YEAR_OF_PLENTY",
          `🌟 ${actor.name} لعب ${DEV_CARD_META.YEAR_OF_PLENTY.labelAr} وحصل على ${RESOURCE_META[resPair[0]].emoji} و ${RESOURCE_META[resPair[1]].emoji}!`,
          { actorId: actorPlayerId }
        );
        return ok(state);
      }

      if (card.type === "MONOPOLY") {
        const targetRes = action.resource;
        if (!targetRes || !RESOURCES.includes(targetRes)) {
          return fail(state, "اختر مورداً صالحاً لاحتكار السوق.");
        }
        actor.devCards.splice(cardIdx, 1);
        state.playedDevCardThisTurn = true;

        let totalTaken = 0;
        for (const pid of state.turnOrder) {
          if (pid === actorPlayerId) continue;
          const amount = state.players[pid].resources[targetRes];
          if (amount > 0) {
            state.players[pid].resources[targetRes] = 0;
            actor.resources[targetRes] += amount;
            totalTaken += amount;
          }
        }

        pushEvent(
          state,
          "PLAY_MONOPOLY",
          `👑 ${actor.name} احتكر ${RESOURCE_META[targetRes].labelAr} ${RESOURCE_META[targetRes].emoji} واستولى على ${totalTaken} بطاقة!`,
          { actorId: actorPlayerId }
        );
        return ok(state);
      }

      return fail(state, "نوع البطاقة غير معروف.");
    }

    case "BANK_TRADE": {
      if (state.phase !== "MAIN") {
        return fail(state, "التجارة مع السوق متاحة في الدور الرئيسي فقط.");
      }
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك الآن.");
      }
      if (!RESOURCES.includes(action.give) || !RESOURCES.includes(action.want)) {
        return fail(state, "مورد غير صالح.");
      }
      if (action.give === action.want) {
        return fail(state, "اختر مورداً مختلفاً للمبادلة.");
      }

      const ratios = getPlayerTradeRatios(state, actorPlayerId);
      const ratio = ratios[action.give];
      if (actor.resources[action.give] < ratio) {
        return fail(
          state,
          `تحتاج ${ratio} من ${RESOURCE_META[action.give].labelAr} لإتمام هذه الصفقة.`
        );
      }

      actor.resources[action.give] -= ratio;
      actor.resources[action.want] += 1;
      cleanupStaleTradeOffer(state);

      pushEvent(
        state,
        "BANK_TRADE",
        `⛵ ${actor.name} بادل ${ratio} ${RESOURCE_META[action.give].emoji} مقابل 1 ${RESOURCE_META[action.want].emoji} عبر الميناء.`,
        { actorId: actorPlayerId }
      );
      return ok(state);
    }

    case "OFFER_TRADE": {
      if (state.phase !== "MAIN") {
        return fail(state, "لا يمكن اقتراح صفقة إلا في الدور الرئيسي.");
      }
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك الآن.");
      }

      let giveTotal = 0;
      let wantTotal = 0;
      const cleanGive: Partial<Record<QafilaResource, number>> = {};
      const cleanWant: Partial<Record<QafilaResource, number>> = {};

      for (const r of RESOURCES) {
        const g = action.give[r] ?? 0;
        const w = action.want[r] ?? 0;
        if (!Number.isInteger(g) || g < 0 || !Number.isInteger(w) || w < 0) {
          return fail(state, "كميات العرض غير صالحة.");
        }
        if (g > 0 && w > 0) {
          return fail(state, "لا يمكن عرض وطلب نفس المورد في نفس الصفقة.");
        }
        if (g > 0) {
          cleanGive[r] = g;
          giveTotal += g;
        }
        if (w > 0) {
          cleanWant[r] = w;
          wantTotal += w;
        }
      }

      if (giveTotal === 0 || wantTotal === 0) {
        return fail(state, "يجب تحديد الموارد المعروضة والمطلوبة.");
      }
      if (!canAffordCost(actor.resources, cleanGive)) {
        return fail(state, "لا تملك الموارد المعروضة في يدك.");
      }

      const toId = action.toPlayerId ?? null;
      if (toId !== null && (toId === actorPlayerId || !state.players[toId])) {
        return fail(state, "اللاعب المستهدف غير صالح.");
      }

      state.activeTradeOffer = {
        id: `trade_${state.turnNumber}_${state.lastEvent.seq + 1}`,
        fromPlayerId: actorPlayerId,
        toPlayerId: toId,
        give: cleanGive,
        want: cleanWant,
        declinedBy: [],
        createdAt: Date.now(),
      };

      pushEvent(
        state,
        "OFFER_TRADE",
        `🤝 ${actor.name} يعرض ${formatResourceListAr(cleanGive)} مقابل ${formatResourceListAr(cleanWant)}.`,
        { actorId: actorPlayerId }
      );
      return ok(state);
    }

    case "RESPOND_TRADE": {
      const offer = state.activeTradeOffer;
      if (!offer || offer.id !== action.offerId) {
        return fail(state, "لم يعد عرض التجارة متاحاً.");
      }
      if (actorPlayerId === offer.fromPlayerId) {
        return fail(state, "لا يمكنك الرد على عرضك الخاص.");
      }
      if (offer.toPlayerId !== null && offer.toPlayerId !== actorPlayerId) {
        return fail(state, "هذا العرض موجّه للاعب آخر.");
      }
      if (offer.declinedBy.includes(actorPlayerId)) {
        return fail(state, "لقد رفضت هذا العرض مسبقاً.");
      }

      if (!action.accept) {
        offer.declinedBy.push(actorPlayerId);
        const remaining = getEligibleTradeResponders(state, offer);
        if (remaining.length === 0) {
          state.activeTradeOffer = null;
          pushEvent(
            state,
            "TRADE_DECLINED",
            `❌ أُغلق عرض ${state.players[offer.fromPlayerId].name} بعد رفض الجميع.`,
            { actorId: actorPlayerId }
          );
        } else {
          pushEvent(
            state,
            "TRADE_DECLINED",
            `✋ ${actor.name} رفض صفقة ${state.players[offer.fromPlayerId].name}.`,
            { actorId: actorPlayerId }
          );
        }
        return ok(state);
      }

      const offerer = state.players[offer.fromPlayerId];
      if (!canAffordCost(offerer.resources, offer.give)) {
        state.activeTradeOffer = null;
        return fail(state, "لم يعد صاحب العرض يملك الموارد المتفق عليها.");
      }
      if (!canAffordCost(actor.resources, offer.want)) {
        return fail(state, "لا تملك الموارد المطلوبة لقبول الصفقة.");
      }

      // Atomic swap
      spendResources(offerer.resources, offer.give);
      spendResources(actor.resources, offer.want);
      for (const r of RESOURCES) {
        actor.resources[r] += offer.give[r] ?? 0;
        offerer.resources[r] += offer.want[r] ?? 0;
      }

      state.activeTradeOffer = null;
      pushEvent(
        state,
        "TRADE_ACCEPTED",
        `🤝 صفقة ناجحة! ${actor.name} وافق على مبادلة ${offerer.name}.`,
        { actorId: actorPlayerId }
      );
      return ok(state);
    }

    case "CANCEL_TRADE": {
      if (!state.activeTradeOffer) {
        return ok(state);
      }
      if (state.activeTradeOffer.fromPlayerId !== actorPlayerId) {
        return fail(state, "صاحب العرض فقط يمكنه إلغاؤه.");
      }
      state.activeTradeOffer = null;
      pushEvent(
        state,
        "TRADE_CANCELLED",
        `🚫 ألغى ${actor.name} عرض التجارة.`,
        { actorId: actorPlayerId }
      );
      return ok(state);
    }

    case "END_TURN": {
      if (state.phase !== "MAIN") {
        return fail(state, "لا يمكنك إنهاء الدور الآن.");
      }
      if (actorPlayerId !== activePlayerId) {
        return fail(state, "ليس دورك الآن.");
      }

      state.activeTradeOffer = null;
      state.playedDevCardThisTurn = false;
      state.lastHarvestEvents = [];
      state.activePlayerIndex =
        (state.activePlayerIndex + 1) % state.turnOrder.length;
      state.turnNumber += 1;
      state.phase = "ROLL";

      const nextPlayer = state.players[getActivePlayerId(state)];
      pushEvent(
        state,
        "END_TURN",
        `➡️ انتهى دور ${actor.name}. الآن دور ${nextPlayer.name} لرمي النرد!`,
        { actorId: nextPlayer.id }
      );
      return ok(state);
    }

    default:
      return fail(state, "إجراء غير مدعوم.");
  }
}

export const Qafila3DEngine: GameDefinition<
  QafilaGameState,
  QafilaAction,
  QafilaSettings
> = {
  id: "qafila3d" as GameId,
  slug: "qafila-3d",
  version: 1,
  displayNameKey: "games.qafila3d.name",
  shortDescriptionKey: "games.qafila3d.description",
  minPlayers: 1,
  maxPlayers: 4,
  capabilities: [
    "MULTI_PHONE",
    "ONE_PHONE",
    "HYBRID",
    "SHARED_SCREEN",
    "SCORES",
    "TIMERS",
  ],
  defaultSettings: DEFAULT_QAFILA_SETTINGS,

  validateSetup(players: Player[], _settings: QafilaSettings): ValidationResult {
    const active = players.filter((p) => p.status !== "LEFT");
    if (active.length < 1) {
      return { isValid: false, errors: ["خاص على الأقل لاعب واحد للبدء!"] };
    }
    if (active.length > 4) {
      return {
        isValid: false,
        errors: ["قافلة الأطلس تستوعب حتى 4 قادة كحد أقصى!"],
      };
    }
    return { isValid: true };
  },

  createInitialState(
    players: Player[],
    settings: QafilaSettings
  ): QafilaGameState {
    return createFreshState(players, settings);
  },

  start(
    ctx: GameContext<QafilaGameState, QafilaSettings>
  ): TransitionResult<QafilaGameState> {
    const fresh = createFreshState(ctx.players, ctx.settings);
    return {
      success: true,
      newState: fresh,
      newPhase: fresh.phase,
      newRound: 1,
    };
  },

  handleAction(
    ctx: GameContext<QafilaGameState, QafilaSettings>,
    actorPlayerId: string,
    action: QafilaAction
  ): TransitionResult<QafilaGameState> {
    const state = ctx.state;

    if (action.type === "REMATCH") {
      const nextSeed =
        typeof state.settings.seed === "number"
          ? (state.settings.seed + 1013904223) | 0
          : undefined;
      const fresh = createFreshState(ctx.players, {
        ...state.settings,
        seed: nextSeed,
      });
      return {
        success: true,
        newState: fresh,
        newPhase: fresh.phase,
        newRound: 1,
      };
    }

    if (action.type === "BOT_STEP") {
      if (state.phase === "FINISHED") {
        return ok(state);
      }

      // 1. Resolve any pending bot discard first
      if (state.phase === "DISCARD") {
        const botDiscardId = state.pendingDiscardPlayerIds.find(
          (pid) => state.players[pid]?.isBot
        );
        if (botDiscardId) {
          const botAction = decideBotAction(state, botDiscardId);
          if (botAction) {
            return applySingleAction(state, botDiscardId, botAction);
          }
        }
        return ok(state);
      }

      // 2. Resolve any pending bot trade response
      if (state.activeTradeOffer) {
        const responders = getEligibleTradeResponders(
          state,
          state.activeTradeOffer
        );
        const botResponderId = responders.find(
          (pid) => state.players[pid]?.isBot
        );
        if (botResponderId) {
          const accept = evaluateBotTradeResponse(
            state,
            botResponderId,
            state.activeTradeOffer
          );
          return applySingleAction(state, botResponderId, {
            type: "RESPOND_TRADE",
            offerId: state.activeTradeOffer.id,
            accept,
          });
        }
      }

      // 3. Advance active bot turn
      const activeId = getActivePlayerId(state);
      if (state.players[activeId]?.isBot) {
        const botAction = decideBotAction(state, activeId);
        if (botAction) {
          return applySingleAction(state, activeId, botAction);
        }
      }

      // Idempotent no-op when a human is up next (prevents client timer race errors)
      return ok(state);
    }

    return applySingleAction(state, actorPlayerId, action);
  },

  getPublicView(
    ctx: GameContext<QafilaGameState, QafilaSettings>
  ): PublicGameView {
    const s = ctx.state;
    const publicPlayers: Record<string, QafilaPublicPlayer> = {};

    for (const pid of s.turnOrder) {
      const p = s.players[pid];
      if (!p) continue;
      publicPlayers[pid] = {
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        colorIndex: p.colorIndex,
        colorHex: p.colorHex,
        resourceCount: getTotalResources(p.resources),
        devCardCount: p.devCards.length,
        publicVp:
          s.phase === "FINISHED"
            ? calculatePlayerVp(s, pid, true)
            : calculatePlayerVp(s, pid, false),
        playedKnights: p.playedKnights,
        roadsRemaining: p.roadsRemaining,
        villagesRemaining: p.villagesRemaining,
        kasbahsRemaining: p.kasbahsRemaining,
        longestRoadLength: p.longestRoadLength,
        hasLongestRoad: s.longestRoadHolderId === pid,
        hasLargestArmy: s.largestArmyHolderId === pid,
      };
    }

    const publicData: QafilaPublicViewData = {
      settings: s.settings,
      hexes: s.hexes,
      vertices: s.vertices,
      edges: s.edges,
      ports: s.ports,
      banditHexId: s.banditHexId,
      players: publicPlayers,
      turnOrder: s.turnOrder,
      activePlayerIndex: s.activePlayerIndex,
      activePlayerId: getActivePlayerId(s),
      setupStepIndex: s.setupStepIndex,
      turnNumber: s.turnNumber,
      phase: s.phase,
      lastDice: s.lastDice,
      lastHarvestEvents: s.lastHarvestEvents,
      pendingDiscardPlayerIds: s.pendingDiscardPlayerIds,
      pendingStealTargets: s.pendingStealTargets,
      freeRoadsRemaining: s.freeRoadsRemaining,
      devDeckCount: s.devDeck.length,
      playedDevCardThisTurn: s.playedDevCardThisTurn,
      activeTradeOffer: s.activeTradeOffer,
      longestRoadHolderId: s.longestRoadHolderId,
      longestRoadLength: s.longestRoadLength,
      largestArmyHolderId: s.largestArmyHolderId,
      largestArmyCount: s.largestArmyCount,
      winnerId: s.winnerId,
      lastEvent: s.lastEvent,
      eventLog: s.eventLog,
    };

    return {
      gameId: "qafila3d" as GameId,
      phase: s.phase,
      round: Math.max(1, s.turnNumber),
      stateVersion: ctx.stateVersion,
      publicData: publicData as unknown as Record<string, unknown>,
    };
  },

  getPlayerView(
    ctx: GameContext<QafilaGameState, QafilaSettings>,
    playerId: string
  ): PrivatePlayerGameView {
    const s = ctx.state;
    const pObj = ctx.players.find((p) => p.id === playerId);
    const player = s.players[playerId];
    const isActive = getActivePlayerId(s) === playerId;

    if (!player) {
      return {
        playerId,
        isHost: Boolean(pObj?.isHost),
        privateData: { myPlayerId: playerId },
        allowedActions: [],
      };
    }

    const totalResources = getTotalResources(player.resources);
    const tradeRatios = getPlayerTradeRatios(s, playerId);
    const mustDiscardCount =
      s.phase === "DISCARD" && s.pendingDiscardPlayerIds.includes(playerId)
        ? Math.floor(totalResources / 2)
        : 0;

    const legalSetupVillages =
      isActive && s.phase === "SETUP_VILLAGE" ? getLegalSetupVillages(s) : [];
    const legalSetupRoads =
      isActive && s.phase === "SETUP_ROAD"
        ? getLegalSetupRoads(s, s.lastSetupVillageVertexId)
        : [];
    const legalRoads =
      isActive && (s.phase === "MAIN" || s.phase === "ROAD_BUILDING_FREE")
        ? getLegalBuildRoads(s, playerId)
        : [];
    const legalVillages =
      isActive && s.phase === "MAIN" ? getLegalBuildVillages(s, playerId) : [];
    const legalKasbahs =
      isActive && s.phase === "MAIN" ? getLegalBuildKasbahs(s, playerId) : [];
    const legalBanditHexes =
      isActive && s.phase === "MOVE_BANDIT"
        ? s.hexes.filter((h) => h.id !== s.banditHexId).map((h) => h.id)
        : [];

    const canAffordRoad = canAffordBuild(player.resources, "ROAD");
    const canAffordVillage = canAffordBuild(player.resources, "VILLAGE");
    const canAffordKasbah = canAffordBuild(player.resources, "KASBAH");
    const canBuyDevCard =
      isActive &&
      s.phase === "MAIN" &&
      s.devDeck.length > 0 &&
      canAffordBuild(player.resources, "DEV_CARD");

    const playableDevCardIds =
      isActive && !s.playedDevCardThisTurn
        ? player.devCards
            .filter((c) => {
              if (c.type === "VICTORY_POINT") return false;
              if (c.boughtTurn >= s.turnNumber) return false;
              if (c.type === "KNIGHT") {
                return s.phase === "ROLL" || s.phase === "MAIN";
              }
              return s.phase === "MAIN";
            })
            .map((c) => c.id)
        : [];

    const allowedActions: string[] = [];
    if (s.phase === "FINISHED") {
      allowedActions.push("REMATCH");
    } else if (mustDiscardCount > 0) {
      allowedActions.push("SUBMIT_DISCARD");
    } else if (isActive) {
      if (s.phase === "SETUP_VILLAGE") allowedActions.push("PLACE_SETUP_VILLAGE");
      if (s.phase === "SETUP_ROAD") allowedActions.push("PLACE_SETUP_ROAD");
      if (s.phase === "ROLL") {
        allowedActions.push("ROLL_DICE");
        if (playableDevCardIds.length > 0) allowedActions.push("PLAY_DEV_CARD");
      }
      if (s.phase === "MOVE_BANDIT") allowedActions.push("MOVE_BANDIT");
      if (s.phase === "STEAL") allowedActions.push("STEAL_FROM");
      if (s.phase === "ROAD_BUILDING_FREE") allowedActions.push("BUILD_ROAD");
      if (s.phase === "MAIN") {
        allowedActions.push("END_TURN", "BANK_TRADE", "OFFER_TRADE");
        if (s.activeTradeOffer?.fromPlayerId === playerId) {
          allowedActions.push("CANCEL_TRADE");
        }
        if (canAffordRoad && legalRoads.length > 0) allowedActions.push("BUILD_ROAD");
        if (canAffordVillage && legalVillages.length > 0) allowedActions.push("BUILD_VILLAGE");
        if (canAffordKasbah && legalKasbahs.length > 0) allowedActions.push("BUILD_KASBAH");
        if (canBuyDevCard) allowedActions.push("BUY_DEV_CARD");
        if (playableDevCardIds.length > 0) allowedActions.push("PLAY_DEV_CARD");
      }
    } else if (
      s.activeTradeOffer &&
      getEligibleTradeResponders(s, s.activeTradeOffer).includes(playerId)
    ) {
      allowedActions.push("RESPOND_TRADE");
    }

    const privateData: QafilaPrivateViewData = {
      myPlayerId: playerId,
      resources: { ...player.resources },
      totalResources,
      devCards: player.devCards.map((c) => ({ ...c })),
      tradeRatios,
      secretVp: calculatePlayerVp(s, playerId, true),
      publicVp: calculatePlayerVp(s, playerId, false),
      mustDiscardCount,
      legalSetupVillages,
      legalSetupRoads,
      legalRoads,
      legalVillages,
      legalKasbahs,
      legalBanditHexes,
      canAffordRoad,
      canAffordVillage,
      canAffordKasbah,
      canBuyDevCard,
      playableDevCardIds,
    };

    return {
      playerId,
      isHost: Boolean(pObj?.isHost),
      privateData: privateData as unknown as Record<string, unknown>,
      allowedActions,
    };
  },

  checkFinished(
    ctx: GameContext<QafilaGameState, QafilaSettings>
  ): GameEndResult | null {
    const s = ctx.state;
    if (s.phase !== "FINISHED") return null;

    const standings = s.turnOrder
      .map((pid) => ({
        id: pid,
        label: s.players[pid].name,
        score: calculatePlayerVp(s, pid, true),
        resources: getTotalResources(s.players[pid].resources),
      }))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return b.resources - a.resources;
      });

    const winnerName = s.winnerId ? s.players[s.winnerId]?.name : "";

    return {
      isFinished: true,
      winner: {
        players: s.winnerId ? [s.winnerId] : [],
        summary: winnerName
          ? `👑 ${winnerName} فاز بقافلة الأطلس!`
          : "انتهت المباراة!",
      },
      scoreboard: standings.map(({ id, label, score }) => ({
        id,
        label,
        score,
      })),
    };
  },
};
