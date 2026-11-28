import {
  BUILD_COSTS,
  QafilaBuildKey,
  QafilaEdge,
  QafilaGameState,
  QafilaHex,
  QafilaPort,
  QafilaResource,
  QafilaTerrain,
  QafilaVertex,
  RESOURCES,
} from "./types";

export const HEX_SIZE = 2.65;

export const PIP_WEIGHTS: Record<number, number> = {
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  8: 5,
  9: 4,
  10: 3,
  11: 2,
  12: 1,
};

const TERRAIN_BAG: readonly QafilaTerrain[] = [
  "wood",
  "wood",
  "wood",
  "wood",
  "wool",
  "wool",
  "wool",
  "wool",
  "wheat",
  "wheat",
  "wheat",
  "wheat",
  "clay",
  "clay",
  "clay",
  "ore",
  "ore",
  "ore",
  "desert",
];

const RED_NUMBER_TOKENS: readonly number[] = [6, 6, 8, 8];
const OTHER_NUMBER_TOKENS: readonly number[] = [
  2, 3, 3, 4, 4, 5, 5, 9, 9, 10, 10, 11, 11, 12,
];

const PORT_KINDS: readonly ("ANY_3_1" | QafilaResource)[] = [
  "ANY_3_1",
  "clay",
  "wood",
  "wool",
  "wheat",
  "ore",
];

/**
 * Deterministic mulberry32 step returning [nextState, float in [0, 1)].
 */
export function nextRng(state: number): [number, number] {
  let t = (state + 0x6d2b79f5) | 0;
  const nextState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const float = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [nextState, float];
}

export function createSeededRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    const [ns, val] = nextRng(s);
    s = ns;
    return val;
  };
}

export function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function areHexCoordsAdjacent(
  a: { q: number; r: number },
  b: { q: number; r: number }
): boolean {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -dq - dr;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2 === 1;
}

export interface GeneratedQafilaBoard {
  hexes: QafilaHex[];
  vertices: QafilaVertex[];
  edges: QafilaEdge[];
  ports: QafilaPort[];
  banditHexId: number;
}

/**
 * Generates the exact 19-hex, 54-vertex, 72-edge, 6-port Qafila 3D island graph.
 * Guarantees:
 * - 19 pointy-top hexes (radius 2)
 * - 54 deduplicated vertices, 72 deduplicated edges
 * - 4 wood, 4 wool, 4 wheat, 3 clay, 3 ore, 1 desert
 * - No two red tokens (6 or 8) are ever on adjacent hexes
 * - 6 evenly spaced coastal harbors (1× 3:1 + 5× 2:1 specialized) with outward sea normals
 */
export function generateQafilaBoard(seed?: number): GeneratedQafilaBoard {
  const effectiveSeed =
    typeof seed === "number" && Number.isFinite(seed)
      ? seed | 0
      : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
  const rng = createSeededRng(effectiveSeed);

  // 1. Enumerate the 19 axial coordinates in deterministic order
  const coords: Array<{ q: number; r: number }> = [];
  for (let r = -2; r <= 2; r++) {
    const qMin = Math.max(-2, -r - 2);
    const qMax = Math.min(2, -r + 2);
    for (let q = qMin; q <= qMax; q++) {
      coords.push({ q, r });
    }
  }

  // 2. Shuffle terrains
  const shuffledTerrains = shuffleWithRng(TERRAIN_BAG, rng);

  // 3. Build hex skeletons with exact world coordinates (keep raw floats for corner geometry)
  const rawCenters: Array<{ x: number; z: number }> = [];
  const hexes: QafilaHex[] = coords.map((coord, id) => {
    const rawX = HEX_SIZE * Math.sqrt(3) * (coord.q + coord.r / 2);
    const rawZ = HEX_SIZE * 1.5 * coord.r;
    rawCenters.push({ x: rawX, z: rawZ });
    return {
      id,
      q: coord.q,
      r: coord.r,
      x: roundCoord(rawX),
      z: roundCoord(rawZ),
      terrain: shuffledTerrains[id],
      numberToken: null,
      vertexIds: [],
      edgeIds: [],
    };
  });

  // 4. Assign number tokens guaranteeing NO two red numbers (6 or 8) are adjacent
  const nonDesertIds = hexes
    .filter((h) => h.terrain !== "desert")
    .map((h) => h.id);
  const desertHex = hexes.find((h) => h.terrain === "desert")!;

  const hexAdj: number[][] = hexes.map((a) =>
    hexes
      .filter((b) => b.id !== a.id && areHexCoordsAdjacent(a, b))
      .map((b) => b.id)
  );

  const candidateOrder = shuffleWithRng(nonDesertIds, rng);
  const chosenRedHexIds: number[] = [];

  function pickRedHexes(startIdx: number): boolean {
    if (chosenRedHexIds.length === RED_NUMBER_TOKENS.length) {
      return true;
    }
    for (let i = startIdx; i < candidateOrder.length; i++) {
      const hid = candidateOrder[i];
      const conflicts = chosenRedHexIds.some((picked) =>
        hexAdj[picked].includes(hid)
      );
      if (conflicts) continue;
      chosenRedHexIds.push(hid);
      if (pickRedHexes(i + 1)) return true;
      chosenRedHexIds.pop();
    }
    return false;
  }

  const foundRedPlacement = pickRedHexes(0);
  if (!foundRedPlacement) {
    throw new Error("Failed to place red number tokens without adjacency");
  }

  const shuffledRedTokens = shuffleWithRng(RED_NUMBER_TOKENS, rng);
  chosenRedHexIds.forEach((hid, idx) => {
    hexes[hid].numberToken = shuffledRedTokens[idx];
  });

  const redSet = new Set(chosenRedHexIds);
  const remainingHexIds = shuffleWithRng(
    nonDesertIds.filter((id) => !redSet.has(id)),
    rng
  );
  const shuffledOtherTokens = shuffleWithRng(OTHER_NUMBER_TOKENS, rng);
  remainingHexIds.forEach((hid, idx) => {
    hexes[hid].numberToken = shuffledOtherTokens[idx];
  });

  // 5. Deduplicate 54 vertices and 72 edges across the 19 pointy-top hexes
  const vertices: QafilaVertex[] = [];
  const rawVertexCoords: Array<{ x: number; z: number }> = [];

  const edges: QafilaEdge[] = [];
  const edgeKeyMap = new Map<string, number>();

  const VERTEX_EPS = 0.05;
  const getOrCreateVertex = (x: number, z: number): number => {
    for (let i = 0; i < rawVertexCoords.length; i++) {
      if (Math.hypot(rawVertexCoords[i].x - x, rawVertexCoords[i].z - z) < VERTEX_EPS) {
        return i;
      }
    }
    const id = vertices.length;
    rawVertexCoords.push({ x, z });
    vertices.push({
      id,
      x: roundCoord(x),
      z: roundCoord(z),
      hexIds: [],
      adjacentVertexIds: [],
      edgeIds: [],
      portId: null,
      building: null,
    });
    return id;
  };

  const getOrCreateEdge = (v1: number, v2: number, hexId: number): number => {
    const a = Math.min(v1, v2);
    const b = Math.max(v1, v2);
    const key = `${a}_${b}`;
    const existing = edgeKeyMap.get(key);
    if (existing !== undefined) {
      if (!edges[existing].hexIds.includes(hexId)) {
        edges[existing].hexIds.push(hexId);
      }
      return existing;
    }
    const id = edges.length;
    const va = vertices[a];
    const vb = vertices[b];
    const ex = roundCoord((va.x + vb.x) / 2);
    const ez = roundCoord((va.z + vb.z) / 2);
    const angle = roundCoord(Math.atan2(vb.z - va.z, vb.x - va.x));
    edges.push({
      id,
      v1: a,
      v2: b,
      x: ex,
      z: ez,
      angle,
      hexIds: [hexId],
      ownerId: null,
    });
    edgeKeyMap.set(key, id);

    if (!va.adjacentVertexIds.includes(b)) va.adjacentVertexIds.push(b);
    if (!vb.adjacentVertexIds.includes(a)) vb.adjacentVertexIds.push(a);
    if (!va.edgeIds.includes(id)) va.edgeIds.push(id);
    if (!vb.edgeIds.includes(id)) vb.edgeIds.push(id);

    return id;
  };

  for (const hex of hexes) {
    const center = rawCenters[hex.id];
    const cornerIds: number[] = [];
    for (let i = 0; i < 6; i++) {
      const angleRad = ((60 * i - 30) * Math.PI) / 180;
      const vx = center.x + HEX_SIZE * Math.cos(angleRad);
      const vz = center.z + HEX_SIZE * Math.sin(angleRad);
      const vid = getOrCreateVertex(vx, vz);
      cornerIds.push(vid);
      if (!vertices[vid].hexIds.includes(hex.id)) {
        vertices[vid].hexIds.push(hex.id);
      }
    }
    hex.vertexIds = cornerIds;

    const hexEdgeIds: number[] = [];
    for (let i = 0; i < 6; i++) {
      const v1 = cornerIds[i];
      const v2 = cornerIds[(i + 1) % 6];
      const eid = getOrCreateEdge(v1, v2, hex.id);
      hexEdgeIds.push(eid);
    }
    hex.edgeIds = hexEdgeIds;
  }

  // 6. Order the 30 coastal edges cyclically around the island perimeter and place 6 evenly spaced harbors
  const coastalEdges = edges.filter((e) => e.hexIds.length === 1);
  const orderedCoastalEdges = orderCoastalEdgesCyclically(coastalEdges);
  const shuffledPortKinds = shuffleWithRng(PORT_KINDS, rng);
  const startOffset = Math.floor(rng() * 5); // 0..4, keeps exact spacing of 5 edges between all 6 ports
  const portStep = Math.floor(orderedCoastalEdges.length / 6); // 30 / 6 = 5

  const ports: QafilaPort[] = shuffledPortKinds.map((kind, idx) => {
    const edge =
      orderedCoastalEdges[
        (startOffset + idx * portStep) % orderedCoastalEdges.length
      ];
    const parentHex = hexes[edge.hexIds[0]];
    const dx = edge.x - parentHex.x;
    const dz = edge.z - parentHex.z;
    const len = Math.hypot(dx, dz) || 1;
    const outX = roundCoord(dx / len);
    const outZ = roundCoord(dz / len);
    const dockDist = 1.2;

    const port: QafilaPort = {
      id: idx,
      kind,
      ratio: kind === "ANY_3_1" ? 3 : 2,
      edgeId: edge.id,
      vertexIds: [edge.v1, edge.v2],
      x: roundCoord(edge.x + outX * dockDist),
      z: roundCoord(edge.z + outZ * dockDist),
      outX,
      outZ,
    };

    vertices[edge.v1].portId = port.id;
    vertices[edge.v2].portId = port.id;
    return port;
  });

  return {
    hexes,
    vertices,
    edges,
    ports,
    banditHexId: desertHex.id,
  };
}

function orderCoastalEdgesCyclically(coastalEdges: QafilaEdge[]): QafilaEdge[] {
  if (coastalEdges.length <= 1) return coastalEdges;
  const byVertex = new Map<number, QafilaEdge[]>();
  for (const e of coastalEdges) {
    const l1 = byVertex.get(e.v1) ?? [];
    l1.push(e);
    byVertex.set(e.v1, l1);
    const l2 = byVertex.get(e.v2) ?? [];
    l2.push(e);
    byVertex.set(e.v2, l2);
  }

  const visited = new Set<number>();
  const ordered: QafilaEdge[] = [];
  let current = coastalEdges[0];
  let currVertex = current.v2;
  visited.add(current.id);
  ordered.push(current);

  while (ordered.length < coastalEdges.length) {
    const candidates = (byVertex.get(currVertex) ?? []).filter(
      (e) => !visited.has(e.id)
    );
    if (candidates.length === 0) break;
    const next = candidates[0];
    visited.add(next.id);
    ordered.push(next);
    currVertex = next.v1 === currVertex ? next.v2 : next.v1;
  }

  return ordered;
}

function roundCoord(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/* -------------------------------------------------------------------------- */
/*                             PURE RULE HELPERS                              */
/* -------------------------------------------------------------------------- */

export function getTotalResources(
  resources: Record<QafilaResource, number>
): number {
  let sum = 0;
  for (const r of RESOURCES) {
    sum += resources[r] || 0;
  }
  return sum;
}

export function canAffordCost(
  resources: Record<QafilaResource, number>,
  cost: Partial<Record<QafilaResource, number>>
): boolean {
  for (const r of RESOURCES) {
    const need = cost[r] ?? 0;
    if ((resources[r] ?? 0) < need) return false;
  }
  return true;
}

export function canAffordBuild(
  resources: Record<QafilaResource, number>,
  buildKey: QafilaBuildKey
): boolean {
  return canAffordCost(resources, BUILD_COSTS[buildKey]);
}

export function getPlayerTradeRatios(
  state: QafilaGameState,
  playerId: string
): Record<QafilaResource, number> {
  const ratios: Record<QafilaResource, number> = {
    clay: 4,
    wood: 4,
    wool: 4,
    wheat: 4,
    ore: 4,
  };

  for (const v of state.vertices) {
    if (v.building?.ownerId !== playerId || v.portId === null) continue;
    const port = state.ports[v.portId];
    if (!port) continue;
    if (port.kind === "ANY_3_1") {
      for (const r of RESOURCES) {
        if (ratios[r] > 3) ratios[r] = 3;
      }
    } else {
      ratios[port.kind] = 2;
    }
  }

  return ratios;
}

export function isVertexDistanceRuleValid(
  state: QafilaGameState,
  vertexId: number
): boolean {
  const v = state.vertices[vertexId];
  if (!v || v.building !== null) return false;
  for (const adjId of v.adjacentVertexIds) {
    if (state.vertices[adjId]?.building !== null) return false;
  }
  return true;
}

export function getLegalSetupVillages(state: QafilaGameState): number[] {
  const result: number[] = [];
  for (const v of state.vertices) {
    if (isVertexDistanceRuleValid(state, v.id)) {
      result.push(v.id);
    }
  }
  return result;
}

export function getLegalSetupRoads(
  state: QafilaGameState,
  lastVillageVertexId: number | null
): number[] {
  if (lastVillageVertexId === null) return [];
  const v = state.vertices[lastVillageVertexId];
  if (!v) return [];
  return v.edgeIds.filter((eid) => state.edges[eid]?.ownerId === null);
}

export function getLegalBuildVillages(
  state: QafilaGameState,
  playerId: string
): number[] {
  const player = state.players[playerId];
  if (!player || player.villagesRemaining <= 0) return [];

  const result: number[] = [];
  for (const v of state.vertices) {
    if (!isVertexDistanceRuleValid(state, v.id)) continue;
    const connectedToOwnRoad = v.edgeIds.some(
      (eid) => state.edges[eid]?.ownerId === playerId
    );
    if (connectedToOwnRoad) {
      result.push(v.id);
    }
  }
  return result;
}

export function getLegalBuildKasbahs(
  state: QafilaGameState,
  playerId: string
): number[] {
  const player = state.players[playerId];
  if (!player || player.kasbahsRemaining <= 0) return [];

  const result: number[] = [];
  for (const v of state.vertices) {
    if (v.building?.ownerId === playerId && v.building.kind === "VILLAGE") {
      result.push(v.id);
    }
  }
  return result;
}

export function getLegalBuildRoads(
  state: QafilaGameState,
  playerId: string
): number[] {
  const player = state.players[playerId];
  if (!player || player.roadsRemaining <= 0) return [];

  const result: number[] = [];
  for (const e of state.edges) {
    if (e.ownerId !== null) continue;
    const endpoints = [state.vertices[e.v1], state.vertices[e.v2]];
    const connected = endpoints.some((v) => {
      if (!v) return false;
      if (v.building?.ownerId === playerId) return true;
      // Cannot extend a road through an opponent's building!
      if (v.building !== null && v.building.ownerId !== playerId) return false;
      return v.edgeIds.some(
        (otherEid) => otherEid !== e.id && state.edges[otherEid]?.ownerId === playerId
      );
    });
    if (connected) {
      result.push(e.id);
    }
  }
  return result;
}

/**
 * True DFS longest simple path of edges owned by `playerId`:
 * - Never reuses an edge
 * - Stops traversing THROUGH any vertex occupied by an opponent's building
 */
export function computeLongestRoadLength(
  state: QafilaGameState,
  playerId: string
): number {
  const adj = new Map<number, Array<{ edgeId: number; to: number }>>();
  for (const e of state.edges) {
    if (e.ownerId !== playerId) continue;
    const l1 = adj.get(e.v1) ?? [];
    l1.push({ edgeId: e.id, to: e.v2 });
    adj.set(e.v1, l1);

    const l2 = adj.get(e.v2) ?? [];
    l2.push({ edgeId: e.id, to: e.v1 });
    adj.set(e.v2, l2);
  }

  if (adj.size === 0) return 0;

  let best = 0;
  const visitedEdges = new Set<number>();

  function dfs(vertexId: number, currentLen: number) {
    if (currentLen > best) best = currentLen;
    const neighbors = adj.get(vertexId);
    if (!neighbors) return;

    for (const step of neighbors) {
      if (visitedEdges.has(step.edgeId)) continue;
      visitedEdges.add(step.edgeId);

      const nextLen = currentLen + 1;
      if (nextLen > best) best = nextLen;

      const blocker = state.vertices[step.to]?.building;
      const blockedByOpponent =
        blocker !== null && blocker !== undefined && blocker.ownerId !== playerId;

      if (!blockedByOpponent) {
        dfs(step.to, nextLen);
      }

      visitedEdges.delete(step.edgeId);
    }
  }

  for (const startVertex of adj.keys()) {
    // We can always start AT a vertex even if an opponent building is there
    // (representing a road segment terminating at that opponent's building).
    dfs(startVertex, 0);
  }

  return best;
}

export function calculatePlayerVp(
  state: QafilaGameState,
  playerId: string,
  includeSecret = true
): number {
  const player = state.players[playerId];
  if (!player) return 0;

  let vp = 0;
  for (const v of state.vertices) {
    if (v.building?.ownerId === playerId) {
      vp += v.building.kind === "KASBAH" ? 2 : 1;
    }
  }

  if (state.longestRoadHolderId === playerId) vp += 2;
  if (state.largestArmyHolderId === playerId) vp += 2;

  if (includeSecret) {
    for (const card of player.devCards) {
      if (card.type === "VICTORY_POINT") vp += 1;
    }
  }

  return vp;
}

export function getVertexPipScore(
  state: QafilaGameState,
  vertexId: number
): number {
  const v = state.vertices[vertexId];
  if (!v) return 0;
  let score = 0;
  for (const hid of v.hexIds) {
    const h = state.hexes[hid];
    if (h?.numberToken) {
      score += PIP_WEIGHTS[h.numberToken] ?? 0;
    }
  }
  return score;
}
