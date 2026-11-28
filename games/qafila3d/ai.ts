import {
  calculatePlayerVp,
  canAffordBuild,
  canAffordCost,
  computeLongestRoadLength,
  getLegalBuildKasbahs,
  getLegalBuildRoads,
  getLegalBuildVillages,
  getLegalSetupRoads,
  getLegalSetupVillages,
  getPlayerTradeRatios,
  getTotalResources,
  getVertexPipScore,
  isVertexDistanceRuleValid,
  PIP_WEIGHTS,
} from "./boardGen";
import {
  BUILD_COSTS,
  QafilaAction,
  QafilaBuildKey,
  QafilaDevCardInstance,
  QafilaGameState,
  QafilaResource,
  QafilaTradeOffer,
  RESOURCES,
} from "./types";

export const BOT_NAMES: readonly string[] = [
  "القايد عمر",
  "للا كنزة",
  "الرايس طارق",
] as const;

export const EXTRA_BOT_NAME = "الشريف إدريس";

function getPlayerProducedResources(
  state: QafilaGameState,
  playerId: string
): Record<QafilaResource, number> {
  const prod: Record<QafilaResource, number> = {
    clay: 0,
    wood: 0,
    wool: 0,
    wheat: 0,
    ore: 0,
  };
  for (const v of state.vertices) {
    if (v.building?.ownerId !== playerId) continue;
    const mult = v.building.kind === "KASBAH" ? 2 : 1;
    for (const hid of v.hexIds) {
      const h = state.hexes[hid];
      if (!h || h.terrain === "desert" || !h.numberToken) continue;
      prod[h.terrain] += (PIP_WEIGHTS[h.numberToken] ?? 0) * mult;
    }
  }
  return prod;
}

function scoreVertexForBot(
  state: QafilaGameState,
  botId: string,
  vertexId: number,
  isSecondSetup: boolean
): number {
  const v = state.vertices[vertexId];
  if (!v) return -999;

  const existingProd = getPlayerProducedResources(state, botId);
  let score = 0;
  const seenRes = new Set<QafilaResource>();

  for (const hid of v.hexIds) {
    const h = state.hexes[hid];
    if (!h || h.terrain === "desert" || !h.numberToken) continue;
    const pips = PIP_WEIGHTS[h.numberToken] ?? 0;
    score += pips * 2.2;
    seenRes.add(h.terrain);

    // Essential resource weights (wheat & ore win games, clay & wood expand early)
    if (h.terrain === "wheat" || h.terrain === "ore") score += pips * 0.45;
    if (h.terrain === "clay" || h.terrain === "wood") score += pips * 0.35;

    // On 2nd setup village (or mid-game), strongly reward filling missing resources!
    if (existingProd[h.terrain] === 0) {
      score += isSecondSetup ? 5.5 : 3.2;
    }
  }

  // Diversity bonus
  score += seenRes.size * 2.4;

  // Harbor bonus
  if (v.portId !== null) {
    const port = state.ports[v.portId];
    if (port) {
      if (port.kind === "ANY_3_1") {
        score += 2.2;
      } else {
        const ownMatchingPips = existingProd[port.kind] + (seenRes.has(port.kind) ? 4 : 0);
        score += ownMatchingPips >= 4 ? 3.5 : 1.0;
      }
    }
  }

  return score;
}

function scoreRoadForBot(
  state: QafilaGameState,
  botId: string,
  edgeId: number
): number {
  const edge = state.edges[edgeId];
  if (!edge) return -999;

  const currentLongest = computeLongestRoadLength(state, botId);

  // Determine the "forward" vertex (preferring the endpoint without our building/road yet)
  const endpoints = [edge.v1, edge.v2];
  let bestEndpointScore = 0;

  for (const vid of endpoints) {
    const v = state.vertices[vid];
    if (!v) continue;
    const alreadyOwned =
      v.building?.ownerId === botId ||
      v.edgeIds.some(
        (eid) => eid !== edgeId && state.edges[eid]?.ownerId === botId
      );

    let localScore = 0;
    // Direct buildable village right at this vertex!
    if (isVertexDistanceRuleValid(state, vid)) {
      localScore += scoreVertexForBot(state, botId, vid, false) * 1.15;
    } else if (!alreadyOwned && v.building === null) {
      // Look 1 hop ahead toward a buildable village spot
      let bestNextHop = 0;
      for (const adjId of v.adjacentVertexIds) {
        if (isVertexDistanceRuleValid(state, adjId)) {
          bestNextHop = Math.max(
            bestNextHop,
            scoreVertexForBot(state, botId, adjId, false)
          );
        }
      }
      localScore += bestNextHop * 0.65;
    }

    // Coastal port bonus
    if (v.portId !== null && v.building === null) {
      localScore += 1.8;
    }

    if (localScore > bestEndpointScore) {
      bestEndpointScore = localScore;
    }
  }

  // Check if this road increases our longest road length
  const prevOwner = edge.ownerId;
  edge.ownerId = botId;
  const newLongest = computeLongestRoadLength(state, botId);
  edge.ownerId = prevOwner;

  let longestBonus = 0;
  if (newLongest > currentLongest) {
    longestBonus += 2.5;
    const neededToClaim = Math.max(5, state.longestRoadLength + 1);
    if (newLongest >= neededToClaim && state.longestRoadHolderId !== botId) {
      longestBonus += 14.0;
    } else if (newLongest >= 4) {
      longestBonus += 3.5;
    }
  }

  return bestEndpointScore + longestBonus;
}

function getPlayableDevCards(
  state: QafilaGameState,
  botId: string
): QafilaDevCardInstance[] {
  if (state.playedDevCardThisTurn) return [];
  const bot = state.players[botId];
  if (!bot) return [];
  return bot.devCards.filter(
    (c) => c.type !== "VICTORY_POINT" && c.boughtTurn < state.turnNumber
  );
}

function getBotPriorityGoals(
  state: QafilaGameState,
  botId: string
): QafilaBuildKey[] {
  const legalKasbahs = getLegalBuildKasbahs(state, botId);
  const legalVillages = getLegalBuildVillages(state, botId);
  const legalRoads = getLegalBuildRoads(state, botId);
  const goals: QafilaBuildKey[] = [];

  if (legalKasbahs.length > 0) goals.push("KASBAH");
  if (legalVillages.length > 0) goals.push("VILLAGE");
  if (state.devDeck.length > 0) goals.push("DEV_CARD");
  if (legalRoads.length > 0) goals.push("ROAD");

  // If bot has no legal village spots yet and still has villages to build, prioritize ROAD earlier!
  const bot = state.players[botId];
  if (
    bot &&
    bot.villagesRemaining > 0 &&
    legalVillages.length === 0 &&
    legalRoads.length > 0
  ) {
    const idx = goals.indexOf("ROAD");
    if (idx > 1) {
      goals.splice(idx, 1);
      goals.splice(Math.min(1, goals.length), 0, "ROAD");
    }
  }

  return goals;
}

function chooseDiscardCards(
  state: QafilaGameState,
  botId: string
): Partial<Record<QafilaResource, number>> {
  const bot = state.players[botId];
  const total = getTotalResources(bot.resources);
  const toDiscard = Math.floor(total / 2);
  const temp = { ...bot.resources };
  const discarded: Partial<Record<QafilaResource, number>> = {};

  const primaryGoal = getBotPriorityGoals(state, botId)[0] ?? "KASBAH";
  const goalCost = BUILD_COSTS[primaryGoal];

  for (let i = 0; i < toDiscard; i++) {
    let bestRes: QafilaResource | null = null;
    let bestDiscardScore = -Infinity;

    for (const r of RESOURCES) {
      if (temp[r] <= 0) continue;
      const needForGoal = goalCost[r] ?? 0;
      // Strongly prefer discarding surplus beyond what primary goal needs
      const surplus = temp[r] - needForGoal;
      let score = surplus * 5 + temp[r];
      // Slight preference to keep wheat & ore
      if (r === "wheat" || r === "ore") score -= 1.2;
      if (score > bestDiscardScore) {
        bestDiscardScore = score;
        bestRes = r;
      }
    }

    if (!bestRes) break;
    temp[bestRes] -= 1;
    discarded[bestRes] = (discarded[bestRes] ?? 0) + 1;
  }

  return discarded;
}

function chooseBanditHex(state: QafilaGameState, botId: string): number {
  let bestHexId = state.hexes.find((h) => h.id !== state.banditHexId)?.id ?? 0;
  let bestScore = -Infinity;

  for (const hex of state.hexes) {
    if (hex.id === state.banditHexId) continue;

    let touchesSelf = false;
    let rivalThreat = 0;
    const pips = hex.numberToken ? PIP_WEIGHTS[hex.numberToken] ?? 0 : 0;

    for (const vid of hex.vertexIds) {
      const b = state.vertices[vid]?.building;
      if (!b) continue;
      if (b.ownerId === botId) {
        touchesSelf = true;
      } else {
        const rival = state.players[b.ownerId];
        const rivalVp = calculatePlayerVp(state, b.ownerId, false);
        const rivalCards = rival ? getTotalResources(rival.resources) : 0;
        const kindMult = b.kind === "KASBAH" ? 2.4 : 1.3;
        const cardMult = rivalCards > 0 ? 1.35 : 0.75;
        rivalThreat +=
          Math.max(1, pips) * kindMult * (1 + rivalVp * 0.3) * cardMult;
      }
    }

    let score = rivalThreat;
    if (touchesSelf) score -= 120;
    if (hex.terrain === "desert") score -= 5;

    if (score > bestScore) {
      bestScore = score;
      bestHexId = hex.id;
    }
  }

  return bestHexId;
}

function chooseStealTarget(state: QafilaGameState): string {
  const targets = state.pendingStealTargets;
  let bestId = targets[0];
  let bestScore = -Infinity;

  for (const tid of targets) {
    const vp = calculatePlayerVp(state, tid, false);
    const cards = state.players[tid]
      ? getTotalResources(state.players[tid].resources)
      : 0;
    const score = vp * 10 + cards;
    if (score > bestScore) {
      bestScore = score;
      bestId = tid;
    }
  }

  return bestId;
}

function isBanditBlockingBot(state: QafilaGameState, botId: string): boolean {
  const hex = state.hexes[state.banditHexId];
  if (!hex || hex.terrain === "desert") return false;
  const pips = hex.numberToken ? PIP_WEIGHTS[hex.numberToken] ?? 0 : 0;
  for (const vid of hex.vertexIds) {
    const b = state.vertices[vid]?.building;
    if (b?.ownerId === botId && (pips >= 3 || b.kind === "KASBAH")) {
      return true;
    }
  }
  return false;
}

function chooseYearOfPlentyResources(
  state: QafilaGameState,
  botId: string
): [QafilaResource, QafilaResource] {
  const bot = state.players[botId];
  const goals = getBotPriorityGoals(state, botId);
  const picked: QafilaResource[] = [];
  const temp = { ...bot.resources };

  for (const goal of goals) {
    const cost = BUILD_COSTS[goal];
    for (const r of RESOURCES) {
      const need = cost[r] ?? 0;
      while (temp[r] < need && picked.length < 2) {
        picked.push(r);
        temp[r] += 1;
      }
    }
    if (picked.length >= 2) break;
  }

  const fallbackOrder: QafilaResource[] = [
    "wheat",
    "ore",
    "clay",
    "wood",
    "wool",
  ];
  for (const r of fallbackOrder) {
    while (picked.length < 2) {
      picked.push(r);
    }
  }

  return [picked[0], picked[1]];
}

function chooseMonopolyResource(
  state: QafilaGameState,
  botId: string
): { resource: QafilaResource; expectedGain: number } {
  let bestRes: QafilaResource = "ore";
  let bestGain = -1;

  for (const r of RESOURCES) {
    let gain = 0;
    for (const [pid, p] of Object.entries(state.players)) {
      if (pid === botId) continue;
      gain += p.resources[r] ?? 0;
    }
    if (gain > bestGain) {
      bestGain = gain;
      bestRes = r;
    }
  }

  return { resource: bestRes, expectedGain: Math.max(0, bestGain) };
}

function chooseSmartBankTrade(
  state: QafilaGameState,
  botId: string
): { give: QafilaResource; want: QafilaResource } | null {
  const bot = state.players[botId];
  const ratios = getPlayerTradeRatios(state, botId);
  const goals = getBotPriorityGoals(state, botId);

  // 1. Trade strict excess of a resource for a resource strictly needed by our best build goal.
  // Because `give` leaves >= cost[give] and `want` is strictly < cost[want],
  // total cards strictly decrease and goal deficit strictly decreases -> mathematically loop-free!
  for (const goal of goals) {
    const cost = BUILD_COSTS[goal];
    const missing: QafilaResource[] = [];
    for (const r of RESOURCES) {
      const need = cost[r] ?? 0;
      if (bot.resources[r] < need) missing.push(r);
    }
    if (missing.length === 0) continue;

    // Pick surplus give resource with lowest ratio (preferring 2:1 / 3:1 ports or highest excess)
    let bestGive: QafilaResource | null = null;
    let bestExcessScore = -Infinity;

    for (const r of RESOURCES) {
      const need = cost[r] ?? 0;
      const ratio = ratios[r];
      const spare = bot.resources[r] - need;
      if (spare >= ratio) {
        const score = (spare - ratio) * 2 + (4 - ratio) * 3;
        if (score > bestExcessScore) {
          bestExcessScore = score;
          bestGive = r;
        }
      }
    }

    if (bestGive) {
      // Pick the missing resource with highest deficit
      missing.sort(
        (a, b) =>
          (cost[b] ?? 0) - bot.resources[b] - ((cost[a] ?? 0) - bot.resources[a])
      );
      return { give: bestGive, want: missing[0] };
    }
  }

  // 2. Anti-hoarding / 7-roll protection: if bot has >= ratio + 2 of any single resource
  // and no exact goal surplus trade above applied, trade down for a scarce high-value resource.
  let hoardGive: QafilaResource | null = null;
  let maxCount = 0;
  for (const r of RESOURCES) {
    const ratio = ratios[r];
    if (bot.resources[r] >= ratio + 2 && bot.resources[r] > maxCount) {
      maxCount = bot.resources[r];
      hoardGive = r;
    }
  }

  if (hoardGive) {
    const primaryGoal = goals[0] ?? "KASBAH";
    const cost = BUILD_COSTS[primaryGoal];
    const candidates = RESOURCES.filter((r) => r !== hoardGive);
    candidates.sort((a, b) => {
      const aNeed = Math.max(0, (cost[a] ?? 0) - bot.resources[a]);
      const bNeed = Math.max(0, (cost[b] ?? 0) - bot.resources[b]);
      if (bNeed !== aNeed) return bNeed - aNeed;
      return bot.resources[a] - bot.resources[b];
    });
    if (candidates.length > 0 && bot.resources[candidates[0]] < 3) {
      return { give: hoardGive, want: candidates[0] };
    }
  }

  return null;
}

/**
 * Decides the next legal action for `botId`.
 * Guaranteed never to return `null` when `botId` is required to act.
 */
export function decideBotAction(
  state: QafilaGameState,
  botId: string
): QafilaAction | null {
  if (state.phase === "FINISHED") return null;
  const bot = state.players[botId];
  if (!bot) return null;

  // Discard phase can involve non-active bots too
  if (state.phase === "DISCARD") {
    if (!state.pendingDiscardPlayerIds.includes(botId)) return null;
    return {
      type: "SUBMIT_DISCARD",
      cards: chooseDiscardCards(state, botId),
    };
  }

  const activePlayerId = state.turnOrder[state.activePlayerIndex];
  if (activePlayerId !== botId) return null;

  switch (state.phase) {
    case "SETUP_VILLAGE": {
      const legal = getLegalSetupVillages(state);
      if (legal.length === 0) return null;
      const isSecond = state.setupStepIndex >= state.turnOrder.length;
      let bestId = legal[0];
      let bestScore = -Infinity;
      for (const vid of legal) {
        const s = scoreVertexForBot(state, botId, vid, isSecond);
        if (s > bestScore) {
          bestScore = s;
          bestId = vid;
        }
      }
      return { type: "PLACE_SETUP_VILLAGE", vertexId: bestId };
    }

    case "SETUP_ROAD": {
      const legal = getLegalSetupRoads(state, state.lastSetupVillageVertexId);
      if (legal.length === 0) return null;
      let bestId = legal[0];
      let bestScore = -Infinity;
      for (const eid of legal) {
        const s = scoreRoadForBot(state, botId, eid);
        if (s > bestScore) {
          bestScore = s;
          bestId = eid;
        }
      }
      return { type: "PLACE_SETUP_ROAD", edgeId: bestId };
    }

    case "ROLL": {
      const playable = getPlayableDevCards(state, botId);
      const knight = playable.find((c) => c.type === "KNIGHT");
      if (knight) {
        const blocked = isBanditBlockingBot(state, botId);
        const claimsArmy =
          state.largestArmyHolderId !== botId &&
          bot.playedKnights + 1 >= Math.max(3, state.largestArmyCount + 1);
        if (blocked || claimsArmy) {
          return { type: "PLAY_DEV_CARD", cardId: knight.id };
        }
      }
      return { type: "ROLL_DICE" };
    }

    case "MOVE_BANDIT": {
      return { type: "MOVE_BANDIT", hexId: chooseBanditHex(state, botId) };
    }

    case "STEAL": {
      if (state.pendingStealTargets.length === 0) return null;
      return { type: "STEAL_FROM", targetPlayerId: chooseStealTarget(state) };
    }

    case "ROAD_BUILDING_FREE": {
      const legalRoads = getLegalBuildRoads(state, botId);
      if (legalRoads.length === 0) {
        return { type: "END_TURN" };
      }
      let bestId = legalRoads[0];
      let bestScore = -Infinity;
      for (const eid of legalRoads) {
        const s = scoreRoadForBot(state, botId, eid);
        if (s > bestScore) {
          bestScore = s;
          bestId = eid;
        }
      }
      return { type: "BUILD_ROAD", edgeId: bestId };
    }

    case "MAIN": {
      const playable = getPlayableDevCards(state, botId);

      // 1. Play Year of Plenty immediately for strong resource burst
      const yop = playable.find((c) => c.type === "YEAR_OF_PLENTY");
      if (yop) {
        return {
          type: "PLAY_DEV_CARD",
          cardId: yop.id,
          resources: chooseYearOfPlentyResources(state, botId),
        };
      }

      // 2. Play Monopoly if rivals hold useful resources
      const mono = playable.find((c) => c.type === "MONOPOLY");
      if (mono) {
        const pick = chooseMonopolyResource(state, botId);
        if (pick.expectedGain >= 2) {
          return {
            type: "PLAY_DEV_CARD",
            cardId: mono.id,
            resource: pick.resource,
          };
        }
      }

      // 3. Upgrade Village -> Kasbah (highest-pip village first!)
      const legalKasbahs = getLegalBuildKasbahs(state, botId);
      if (legalKasbahs.length > 0 && canAffordBuild(bot.resources, "KASBAH")) {
        legalKasbahs.sort(
          (a, b) => getVertexPipScore(state, b) - getVertexPipScore(state, a)
        );
        return { type: "BUILD_KASBAH", vertexId: legalKasbahs[0] };
      }

      // 4. Build new Village at best legal spot
      const legalVillages = getLegalBuildVillages(state, botId);
      if (
        legalVillages.length > 0 &&
        canAffordBuild(bot.resources, "VILLAGE")
      ) {
        legalVillages.sort(
          (a, b) =>
            scoreVertexForBot(state, botId, b, false) -
            scoreVertexForBot(state, botId, a, false)
        );
        return { type: "BUILD_VILLAGE", vertexId: legalVillages[0] };
      }

      // 5. Play Road Building dev card if we have legal roads
      const legalRoads = getLegalBuildRoads(state, botId);
      const rb = playable.find((c) => c.type === "ROAD_BUILDING");
      if (rb && legalRoads.length > 0) {
        return { type: "PLAY_DEV_CARD", cardId: rb.id };
      }

      // 6. Build Road if strategically useful (expanding toward new village spot or chasing Longest Road)
      if (legalRoads.length > 0 && canAffordBuild(bot.resources, "ROAD")) {
        let bestRoad = legalRoads[0];
        let bestRoadScore = -Infinity;
        for (const eid of legalRoads) {
          const s = scoreRoadForBot(state, botId, eid);
          if (s > bestRoadScore) {
            bestRoadScore = s;
            bestRoad = eid;
          }
        }
        const needExpansion =
          legalVillages.length === 0 && bot.villagesRemaining > 0;
        const chasingLongest =
          state.longestRoadHolderId !== botId && bot.longestRoadLength >= 3;
        const totalCards = getTotalResources(bot.resources);
        if (
          needExpansion ||
          chasingLongest ||
          bestRoadScore >= 12 ||
          totalCards >= 7
        ) {
          return { type: "BUILD_ROAD", edgeId: bestRoad };
        }
      }

      // 7. Buy Dev Card if affordable (drives Largest Army & secret VP cards!)
      if (
        state.devDeck.length > 0 &&
        canAffordBuild(bot.resources, "DEV_CARD")
      ) {
        return { type: "BUY_DEV_CARD" };
      }

      // 8. Play Knight in MAIN if useful
      const knight = playable.find((c) => c.type === "KNIGHT");
      if (knight) {
        const claimsArmy =
          state.largestArmyHolderId !== botId &&
          bot.playedKnights + 1 >= Math.max(3, state.largestArmyCount + 1);
        const anyRivalThreat = state.turnOrder.some(
          (pid) =>
            pid !== botId && calculatePlayerVp(state, pid, false) >= 5
        );
        if (isBanditBlockingBot(state, botId) || claimsArmy || anyRivalThreat) {
          return { type: "PLAY_DEV_CARD", cardId: knight.id };
        }
      }

      // 9. Smart Bank / Coastal Port Trade to complete a build
      const trade = chooseSmartBankTrade(state, botId);
      if (trade) {
        return { type: "BANK_TRADE", give: trade.give, want: trade.want };
      }

      // 10. Done for this turn
      return { type: "END_TURN" };
    }

    default:
      return null;
  }
}

/**
 * Evaluates whether `botId` should accept a player-to-player trade offer.
 * Designed to be smart, fair, and lively (accepts helpful deals while avoiding kingmaking).
 */
export function evaluateBotTradeResponse(
  state: QafilaGameState,
  botId: string,
  offer: QafilaTradeOffer
): boolean {
  const bot = state.players[botId];
  if (!bot || !bot.isBot) return false;
  if (offer.fromPlayerId === botId) return false;
  if (offer.toPlayerId !== null && offer.toPlayerId !== botId) return false;
  if (offer.declinedBy.includes(botId)) return false;

  // Must actually own what the offer asks for
  if (!canAffordCost(bot.resources, offer.want)) return false;

  // Smart bots refuse to feed a player who is 1 VP away from winning!
  const offererPublicVp = calculatePlayerVp(state, offer.fromPlayerId, false);
  if (
    state.settings.botDifficulty === "smart" &&
    offererPublicVp >= state.settings.targetVp - 1
  ) {
    return false;
  }

  const goals = getBotPriorityGoals(state, botId);
  const primaryGoal = goals[0] ?? "KASBAH";
  const secondaryGoal = goals[1] ?? "DEV_CARD";
  const primaryCost = BUILD_COSTS[primaryGoal];
  const secondaryCost = BUILD_COSTS[secondaryGoal];

  const weightForNeed = (r: QafilaResource, currentCount: number): number => {
    let w = currentCount === 0 ? 1.4 : currentCount === 1 ? 1.15 : currentCount >= 3 ? 0.72 : 0.95;
    if ((primaryCost[r] ?? 0) > currentCount) w += 0.85;
    else if ((secondaryCost[r] ?? 0) > currentCount) w += 0.4;
    return w;
  };

  let giveToBotValue = 0;
  let wantFromBotValue = 0;
  const simulatedHand = { ...bot.resources };

  for (const r of RESOURCES) {
    const g = offer.give[r] ?? 0;
    const w = offer.want[r] ?? 0;
    if (g > 0) {
      for (let i = 0; i < g; i++) {
        giveToBotValue += weightForNeed(r, simulatedHand[r] + i);
      }
    }
    if (w > 0) {
      for (let i = 0; i < w; i++) {
        const remainingAfter = Math.max(0, simulatedHand[r] - i - 1);
        wantFromBotValue += weightForNeed(r, remainingAfter);
      }
    }
    simulatedHand[r] = simulatedHand[r] + g - w;
  }

  // Big bonus if the trade immediately unlocks a Kasbah or Village build for the bot!
  const hadKasbah = canAffordBuild(bot.resources, "KASBAH");
  const hasKasbahAfter =
    getLegalBuildKasbahs(state, botId).length > 0 &&
    canAffordBuild(simulatedHand, "KASBAH");
  if (!hadKasbah && hasKasbahAfter) giveToBotValue += 1.6;

  const hadVillage = canAffordBuild(bot.resources, "VILLAGE");
  const hasVillageAfter =
    getLegalBuildVillages(state, botId).length > 0 &&
    canAffordBuild(simulatedHand, "VILLAGE");
  if (!hadVillage && hasVillageAfter) giveToBotValue += 1.3;

  const threshold = state.settings.botDifficulty === "smart" ? 0.98 : 0.84;
  return giveToBotValue >= wantFromBotValue * threshold;
}
