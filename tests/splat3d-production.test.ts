import { describe, expect, it } from "vitest";
import {
  ARENA_ARCHES,
  ARENA_BOXES,
  ARENA_HALF_X,
  ARENA_HALF_Z,
  ARENA_INFLATABLES,
  ARENA_LANTERNS,
  ARENA_RAMPS,
  ARENA_SPAWNS,
  BALCONY_HEIGHT,
  BEACON_CONFIG,
  CROUCH_EYE_HEIGHT,
  CROUCH_HEIGHT,
  DEFAULT_SPLAT_MAP_ID,
  GRAND_SOUK_DISTRICT_MAP,
  MEDINA_COURTYARD_MAP,
  SPLAT_MAPS,
  SPLAT_MAP_ORDER,
  createInitialPickups,
  getGroundHeight,
  getSplatMap,
  getZoneAtPosition,
  hasLineOfSight,
  hasStandClearance,
  isValidSplatMapId,
  pickBestSpawn,
  PLAYER_RADIUS,
  raycastArena,
  raycastUnits,
  resolveHorizontalCollision,
  STAND_EYE_HEIGHT,
  STAND_HEIGHT,
  stepUnitPhysics,
  yawPitchToDir,
} from "@/games/splat3d/arena";
import { createSoloBots, resetBotBrains, tickBots } from "@/games/splat3d/bots";
import {
  DEFAULT_SPLAT_SETTINGS,
  hotJoinSplatPlayer,
  Splat3DEngine,
} from "@/games/splat3d/engine";
import {
  PAINT_BOMB_CONFIG,
  SplatGameState,
  SplatSettings,
  SplatUnit,
  TEAM_COLORS,
  WEAPONS,
} from "@/games/splat3d/types";
import { GameContext } from "@/games/registry";
import { Player } from "@/lib/types";

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    roomId: "JM-SPLT",
    nickname: `Painter_${i + 1}`,
    normalizedNickname: `painter_${i + 1}`,
    status: "ACTIVE",
    joinedAt: 1_700_000_000_000 + i * 100,
    avatarSeed: `avatar_${(i % 8) + 1}`,
    isHost: i === 0,
    deviceSessionId: `sess_${i + 1}`,
    isOnline: true,
  }));
}

function makeCtx(
  players: Player[],
  state: SplatGameState,
  settings: SplatSettings = Splat3DEngine.defaultSettings
): GameContext<SplatGameState, SplatSettings> {
  return {
    roomId: "JM-SPLT",
    players,
    state,
    settings,
    round: state.round,
    phase: state.phase,
    stateVersion: 1,
  };
}

function makeUnit(overrides: Partial<SplatUnit> = {}): SplatUnit {
  return {
    id: "u_test",
    name: "TestUnit",
    team: "cyan",
    isBot: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    stance: "stand",
    hp: 100,
    maxHp: 100,
    weapon: "MARKER",
    ammo: WEAPONS.MARKER.mag,
    reloadingUntil: 0,
    bombReadyAt: 0,
    spawnShieldUntil: 0,
    alive: true,
    respawnAt: 0,
    tags: 0,
    deaths: 0,
    assists: 0,
    streak: 0,
    bestStreak: 0,
    score: 0,
    paintScore: 0,
    hitTint: 0,
    ...overrides,
  };
}

describe("Splat 3D: Medina Paintball — Core Types & Weapons", () => {
  it("defines exact Electric Cyan & Neon Coral palettes, 3 paintball weapons, and Paint Bomb config", () => {
    expect(TEAM_COLORS.cyan.primaryHex).toBe("#00f2fe");
    expect(TEAM_COLORS.coral.primaryHex).toBe("#ff4b6e");

    expect(WEAPONS.MARKER).toMatchObject({
      mag: 28,
      fireIntervalMs: 115,
      damage: 22,
      speed: 62,
      gravity: 6.5,
      spread: 0.018,
      adsSpread: 0.007,
      pellets: 1,
      reloadMs: 1350,
      range: 65,
      recoilPitch: 0.011,
      splatRadius: 0.65,
    });

    expect(WEAPONS.SPLATTER).toMatchObject({
      mag: 8,
      fireIntervalMs: 580,
      damage: 15,
      speed: 50,
      gravity: 8.5,
      spread: 0.072,
      adsSpread: 0.048,
      pellets: 7,
      reloadMs: 1650,
      range: 30,
      recoilPitch: 0.036,
      splatRadius: 0.55,
    });

    expect(WEAPONS.LONGSHOT).toMatchObject({
      mag: 6,
      fireIntervalMs: 720,
      damage: 68,
      headshotMult: 1.5,
      speed: 105,
      gravity: 2.8,
      spread: 0.008,
      adsSpread: 0.001,
      pellets: 1,
      reloadMs: 1800,
      range: 95,
      recoilPitch: 0.042,
      splatRadius: 0.85,
      adsFov: 34,
    });

    expect(PAINT_BOMB_CONFIG).toMatchObject({
      cooldownMs: 9000,
      radius: 5.8,
      maxDamage: 85,
      throwSpeed: 24,
      gravity: 18,
      fuseMs: 1550,
      splatCount: 10,
    });
  });
});

describe("Splat 3D: Medina Arena — Symmetry, Ramps & Physics", () => {
  it("has compact 68m x 56m dimensions, centered 4.8m beacon, and exact X-mirror symmetry", () => {
    expect(ARENA_HALF_X).toBe(34);
    expect(ARENA_HALF_Z).toBe(28);
    expect(BEACON_CONFIG.x).toBe(0);
    expect(BEACON_CONFIG.z).toBe(0);
    expect(BEACON_CONFIG.radius).toBe(4.8);

    // Every off-center box, ramp, arch, inflatable, lantern, pickup, and spawn has an X-mirror counterpart
    for (const box of ARENA_BOXES) {
      const mirror = ARENA_BOXES.find(
        (b) =>
          Math.abs(b.x + box.x) < 1e-4 &&
          Math.abs(b.z - box.z) < 1e-4 &&
          Math.abs(b.y - box.y) < 1e-4 &&
          Math.abs(b.w - box.w) < 1e-4 &&
          Math.abs(b.h - box.h) < 1e-4 &&
          Math.abs(b.d - box.d) < 1e-4
      );
      expect(mirror, `Missing X-mirror for box ${box.id}`).toBeDefined();
    }

    for (const ramp of ARENA_RAMPS) {
      const mirror = ARENA_RAMPS.find(
        (r) =>
          Math.abs(r.x + ramp.x) < 1e-4 &&
          Math.abs(r.z - ramp.z) < 1e-4 &&
          Math.abs(r.yHigh - ramp.yHigh) < 1e-4
      );
      expect(mirror, `Missing X-mirror for ramp ${ramp.id}`).toBeDefined();
    }

    for (const inf of ARENA_INFLATABLES) {
      const mirror = ARENA_INFLATABLES.find(
        (i) =>
          Math.abs(i.x + inf.x) < 1e-4 &&
          Math.abs(i.z - inf.z) < 1e-4 &&
          Math.abs(i.h - inf.h) < 1e-4
      );
      expect(mirror, `Missing X-mirror for inflatable ${inf.id}`).toBeDefined();
    }

    expect(ARENA_ARCHES.length).toBe(4);
    expect(ARENA_LANTERNS.length).toBeGreaterThanOrEqual(8);
    expect(createInitialPickups().length).toBe(4);

    const cyanSpawns = ARENA_SPAWNS.filter((s) => s.team === "cyan");
    const coralSpawns = ARENA_SPAWNS.filter((s) => s.team === "coral");
    expect(cyanSpawns.length).toBe(coralSpawns.length);
    for (const sp of cyanSpawns) {
      const mirror = coralSpawns.find(
        (c) => Math.abs(c.x + sp.x) < 1e-4 && Math.abs(c.z - sp.z) < 1e-4
      );
      expect(mirror, `Missing mirror spawn for ${sp.id}`).toBeDefined();
    }
  });

  it("interpolates ramp height smoothly from 0 to 2.6m and lets units walk straight onto balconies", () => {
    // North-West ramp runs x = -15.5 (y=0) -> x = -8.0 (y=2.6) at z = -18
    expect(getGroundHeight(-15.5, -18, 0)).toBeCloseTo(0, 3);
    expect(getGroundHeight(-11.75, -18, 1.3)).toBeCloseTo(BALCONY_HEIGHT / 2, 3);
    expect(getGroundHeight(-8.0, -18, 2.5)).toBeCloseTo(BALCONY_HEIGHT, 3);
    expect(getGroundHeight(0, -18, BALCONY_HEIGHT)).toBeCloseTo(BALCONY_HEIGHT, 3);

    // Mirror North-East ramp runs x = +15.5 (y=0) -> x = +8.0 (y=2.6)
    expect(getGroundHeight(11.75, -18, 1.3)).toBeCloseTo(BALCONY_HEIGHT / 2, 3);

    // Ground player cannot teleport onto balcony from ground beside it
    expect(getGroundHeight(0, -18, 0)).toBe(0);

    // Simulate a player walking continuously up ramp_nw onto balcony_north
    const walker = makeUnit({ x: -16.5, y: 0, z: -18, yaw: -Math.PI / 2 });
    const now = 1000;
    for (let step = 0; step < 90; step++) {
      stepUnitPhysics(
        walker,
        {
          forward: 1,
          right: 0,
          yaw: -Math.PI / 2, // facing +X
          pitch: 0,
          jump: false,
          sprint: true,
          crouch: false,
        },
        1 / 60,
        now + step * 16
      );
    }
    expect(walker.x).toBeGreaterThan(-6.5);
    expect(walker.y).toBeCloseTo(BALCONY_HEIGHT, 2);
    expect(walker.stance).toBe("stand");
  });

  it("resolves circle-vs-AABB wall sliding collision, overhead arch clearance, jump & crouch speeds", () => {
    // Sliding along West spawn wall (x = -24.5, w = 1.2 -> faces at -25.1 and -23.9, z in [-3.2, 3.2])
    const hitWall = resolveHorizontalCollision(-24.8, 0, 0, PLAYER_RADIUS, STAND_HEIGHT);
    expect(hitWall.collided).toBe(true);
    expect(hitWall.x).toBeLessThanOrEqual(-25.1 - PLAYER_RADIUS + 1e-3);

    // Walking right through the center opening of West horseshoe arch (x = -16.5, z = 0, openingHeight = 4.0)
    const archPass = resolveHorizontalCollision(-16.5, 0, 0, PLAYER_RADIUS, STAND_HEIGHT);
    expect(archPass.collided).toBe(false);

    // Arena outer bounds clamp
    const outOfBounds = resolveHorizontalCollision(50, 0, -40, PLAYER_RADIUS, STAND_HEIGHT);
    expect(outOfBounds.collided).toBe(true);
    expect(outOfBounds.x).toBeCloseTo(ARENA_HALF_X - PLAYER_RADIUS, 3);
    expect(outOfBounds.z).toBeCloseTo(-(ARENA_HALF_Z - PLAYER_RADIUS), 3);

    // Sprint vs Jog vs Crouch movement speeds
    const jogger = makeUnit({ x: -5, y: 0, z: 0 });
    const sprinter = makeUnit({ x: -5, y: 0, z: 0 });
    const croucher = makeUnit({ x: -5, y: 0, z: 0 });
    for (let i = 0; i < 20; i++) {
      stepUnitPhysics(jogger, { forward: 1, right: 0, yaw: -Math.PI / 2, pitch: 0, jump: false, sprint: false, crouch: false }, 0.02, i * 20);
      stepUnitPhysics(sprinter, { forward: 1, right: 0, yaw: -Math.PI / 2, pitch: 0, jump: false, sprint: true, crouch: false }, 0.02, i * 20);
      stepUnitPhysics(croucher, { forward: 1, right: 0, yaw: -Math.PI / 2, pitch: 0, jump: false, sprint: false, crouch: true }, 0.02, i * 20);
    }
    expect(sprinter.x).toBeGreaterThan(jogger.x + 0.5);
    expect(jogger.x).toBeGreaterThan(croucher.x + 0.5);
    expect(croucher.stance).toBe("crouch");

    // Jump arc goes airborne and lands back at y = 0
    const jumper = makeUnit({ x: 0, y: 0, z: 0 });
    stepUnitPhysics(jumper, { forward: 0, right: 0, yaw: 0, pitch: 0, jump: true, sprint: false, crouch: false }, 0.02, 0);
    expect(jumper.stance).toBe("air");
    expect(jumper.y).toBeGreaterThan(0.1);
    for (let i = 1; i < 60; i++) {
      stepUnitPhysics(jumper, { forward: 0, right: 0, yaw: 0, pitch: 0, jump: false, sprint: false, crouch: false }, 0.02, i * 20);
    }
    expect(jumper.y).toBeCloseTo(0, 3);
    expect(jumper.stance).toBe("stand");
  });
});

describe("Splat 3D: Medina Arena — Exact Surface Normals & Unit Hitboxes", () => {
  it("raycastArena returns exact outward unit normals on floor, walls, cover, inflatables, and sloped ramps", () => {
    // 1. Floor hit straight down
    const floorHit = raycastArena(0, 3, 0, 0, -1, 0, 10);
    expect(floorHit).not.toBeNull();
    expect(floorHit?.surface).toBe("floor");
    expect(floorHit?.y).toBeCloseTo(0, 4);
    expect(floorHit?.nx).toBeCloseTo(0, 4);
    expect(floorHit?.ny).toBeCloseTo(1, 4);
    expect(floorHit?.nz).toBeCloseTo(0, 4);

    // 2. East perimeter wall hit (inner face at x = +34, outward normal = (-1, 0, 0))
    const eastWall = raycastArena(30, 2, 0, 1, 0, 0, 10);
    expect(eastWall).not.toBeNull();
    expect(eastWall?.surface).toBe("wall");
    expect(eastWall?.x).toBeCloseTo(ARENA_HALF_X, 3);
    expect(eastWall?.nx).toBeCloseTo(-1, 4);
    expect(eastWall?.ny).toBeCloseTo(0, 4);
    expect(eastWall?.nz).toBeCloseTo(0, 4);

    // 3. Waist-high courtyard cover hit (courtyard_cov_nw at x=-6.2, z=-5.8, d=0.9 -> south face z=-5.35)
    const coverHit = raycastArena(-6.2, 0.6, 0, 0, 0, -1, 10);
    expect(coverHit).not.toBeNull();
    expect(coverHit?.surface).toBe("cover");
    expect(coverHit?.nx).toBeCloseTo(0, 4);
    expect(coverHit?.ny).toBeCloseTo(0, 4);
    expect(coverHit?.nz).toBeCloseTo(1, 4);

    // 4. Mid inflatable hit (inf_mid_w at x=-11, w=1.6 -> east face x=-10.2, outward normal (+1, 0, 0))
    const infHit = raycastArena(-5, 0.6, 0, -1, 0, 0, 12);
    expect(infHit).not.toBeNull();
    expect(infHit?.surface).toBe("inflatable");
    expect(infHit?.nx).toBeCloseTo(1, 4);

    // 5. Sloped ramp hit (ramp_nw rises along +x, so normal tilts toward -x and +y)
    const rampHit = raycastArena(-11.75, 4.0, -18, 0, -1, 0, 8);
    expect(rampHit).not.toBeNull();
    expect(rampHit?.surface).toBe("platform");
    expect(rampHit!.nx).toBeLessThan(-0.2);
    expect(rampHit!.ny).toBeGreaterThan(0.8);
    expect(Math.hypot(rampHit!.nx, rampHit!.ny, rampHit!.nz)).toBeCloseTo(1, 4);

    // 6. Crouch cover vs stand peek over 1.12m inflatable bunker (inf_mid_w at x=-11)
    expect(hasLineOfSight(-13, CROUCH_EYE_HEIGHT, 0, -9, CROUCH_EYE_HEIGHT, 0)).toBe(false);
    expect(hasLineOfSight(-13, STAND_EYE_HEIGHT, 0, -9, STAND_EYE_HEIGHT, 0)).toBe(true);
  });

  it("raycastUnits accurately detects standing body, standing headshot, crouching headshot, and crouching misses", () => {
    const standing = makeUnit({ id: "enemy_stand", team: "coral", x: 10, y: 0, z: 0, stance: "stand" });
    const crouching = makeUnit({ id: "enemy_crouch", team: "coral", x: 10, y: 0, z: 4, stance: "crouch" });
    const teammate = makeUnit({ id: "ally", team: "cyan", x: 5, y: 0, z: 0, stance: "stand" });

    // Body shot on standing unit (y = 1.0 < 1.74 - 0.34 = 1.40)
    const bodyHit = raycastUnits(0, 1.0, 0, 1, 0, 0, 30, [standing, teammate], "shooter", "cyan");
    expect(bodyHit).not.toBeNull();
    expect(bodyHit?.unit.id).toBe("enemy_stand");
    expect(bodyHit?.isHeadshot).toBe(false);

    // Headshot on standing unit (y = 1.58 >= 1.40)
    const headHit = raycastUnits(0, 1.58, 0, 1, 0, 0, 30, [standing], "shooter");
    expect(headHit).not.toBeNull();
    expect(headHit?.isHeadshot).toBe(true);

    // Shot outside radius (z = 0.6 > 0.42) misses cleanly
    const wideMiss = raycastUnits(0, 1.1, 0.6, 1, 0, 0, 30, [standing], "shooter");
    expect(wideMiss).toBeNull();

    // Shot at standing chest height (y = 1.35) goes OVER crouching unit (height = 1.15)
    const overCrouch = raycastUnits(0, 1.35, 4, 1, 0, 0, 30, [crouching], "shooter");
    expect(overCrouch).toBeNull();

    // Shot at crouched head height (y = 1.00 >= 1.15 - 0.34 = 0.81) registers crouch headshot
    const crouchHead = raycastUnits(0, 1.0, 4, 1, 0, 0, 30, [crouching], "shooter");
    expect(crouchHead).not.toBeNull();
    expect(crouchHead?.isHeadshot).toBe(true);
    expect(CROUCH_HEIGHT).toBe(1.15);
    expect(STAND_HEIGHT).toBe(1.74);
  });

  it("pickBestSpawn selects safe team spawns away from enemies", () => {
    const threatNearSpawn1 = makeUnit({ id: "e1", team: "coral", x: -24, y: 0, z: -10 });
    const chosen = pickBestSpawn("cyan", [threatNearSpawn1]);
    expect(chosen.team).toBe("cyan");
    expect(chosen.z).toBeGreaterThan(0); // Picks south cyan spawn away from north threat
  });
});

describe("Splat 3D: Smart Paintball Bot AI", () => {
  it("spawns balanced 3v3 solo bots (2 friendly + 3 enemy for count=5)", () => {
    const bots = createSoloBots("cyan", 5, 1000);
    expect(bots.length).toBe(5);
    expect(bots.filter((b) => b.team === "cyan").length).toBe(2);
    expect(bots.filter((b) => b.team === "coral").length).toBe(3);
  });

  it("navigates around obstacles without getting stuck, respects reaction delay, and fires real damage intents", () => {
    resetBotBrains();

    // 1. Place a bot directly behind the West spawn wall so it must navigate around it
    const navBot = makeUnit({
      id: "bot_nav",
      team: "cyan",
      isBot: true,
      x: -26.2,
      y: 0,
      z: 0,
      yaw: -Math.PI / 2,
    });

    let now = 10_000;
    for (let i = 0; i < 140; i++) {
      now += 25;
      tickBots([navBot], 0.025, now, "neutral", DEFAULT_SPLAT_SETTINGS);
    }
    // Bot successfully navigated away from the wall toward the courtyard
    const distMoved = Math.hypot(navBot.x - -26.2, navBot.z - 0);
    expect(distMoved).toBeGreaterThan(4.5);

    // 2. Fair aim reaction delay + real hit-registrable shots + paint bomb intent
    resetBotBrains();
    const botShooter = makeUnit({
      id: "bot_fighter",
      team: "coral",
      isBot: true,
      x: 6,
      y: 0,
      z: 0,
      yaw: Math.PI / 2, // Facing West (-X) directly at target
      bombReadyAt: 0,
    });
    const humanTarget = makeUnit({
      id: "human_1",
      team: "cyan",
      isBot: false,
      x: -5,
      y: 0,
      z: 0,
      yaw: -Math.PI / 2,
    });

    // On first frame of seeing target, reaction delay (220-420ms) prevents instant 0ms shots
    const t0 = 20_000;
    const firstTick = tickBots(
      [botShooter, humanTarget],
      0.02,
      t0,
      "neutral",
      DEFAULT_SPLAT_SETTINGS
    );
    expect(firstTick.shots.length).toBe(0);

    // Advance 1.2s — bot reacts, shoots, throws paint bomb, and shots actually align to deal damage!
    let totalShots = 0;
    let totalBombs = 0;
    let landedHits = 0;

    for (let step = 1; step <= 60; step++) {
      const tickNow = t0 + step * 25;
      const res = tickBots(
        [botShooter, humanTarget],
        0.025,
        tickNow,
        "neutral",
        DEFAULT_SPLAT_SETTINGS
      );
      totalShots += res.shots.length;
      totalBombs += res.bombs.length;

      for (const shot of res.shots) {
        const hit = raycastUnits(
          shot.ox,
          shot.oy,
          shot.oz,
          shot.dx,
          shot.dy,
          shot.dz,
          WEAPONS[shot.weapon].range,
          [botShooter, humanTarget],
          shot.shooterId,
          shot.team
        );
        if (hit && hit.unit.id === humanTarget.id) {
          landedHits++;
          humanTarget.hp = Math.max(0, humanTarget.hp - WEAPONS[shot.weapon].damage);
        }
      }
    }

    expect(totalShots).toBeGreaterThanOrEqual(2);
    expect(totalBombs).toBeGreaterThanOrEqual(1);
    expect(landedHits).toBeGreaterThanOrEqual(1);
    expect(humanTarget.hp).toBeLessThan(100);
  });

  it("switches weapon by range and ducks/crouches when HP < 40", () => {
    resetBotBrains();
    const bot = makeUnit({
      id: "bot_tactical",
      team: "coral",
      isBot: true,
      x: 4,
      y: 0,
      z: 0,
      yaw: Math.PI / 2,
      hp: 30, // Low HP triggers crouch defense
      weapon: "LONGSHOT",
    });
    const closeEnemy = makeUnit({
      id: "p_close",
      team: "cyan",
      x: -2,
      y: 0,
      z: 0,
    });

    tickBots([bot, closeEnemy], 0.025, 30_000, "neutral", DEFAULT_SPLAT_SETTINGS);
    expect(bot.weapon).toBe("SPLATTER"); // Switched to close-range splattergun (< 11m)
    expect(bot.stance).toBe("crouch"); // Ducked behind cover at low HP
  });
});

describe("Splat 3D: JMA3A Engine Lifecycle (Solo, Hot-Join, Checkpoint, Settings, Rematch)", () => {
  it("conforms to JMA3A GameDefinition contract and validates 1..8 players", () => {
    expect(Splat3DEngine.id).toBe("carbon3d");
    expect(Splat3DEngine.slug).toBe("carbon-3d");
    expect(Splat3DEngine.minPlayers).toBe(1);
    expect(Splat3DEngine.maxPlayers).toBe(8);
    expect(Splat3DEngine.displayNameKey).toContain("سبلات 3D");

    expect(Splat3DEngine.validateSetup([], DEFAULT_SPLAT_SETTINGS).isValid).toBe(false);
    expect(Splat3DEngine.validateSetup(makePlayers(1), DEFAULT_SPLAT_SETTINGS).isValid).toBe(true);
    expect(Splat3DEngine.validateSetup(makePlayers(8), DEFAULT_SPLAT_SETTINGS).isValid).toBe(true);
    expect(Splat3DEngine.validateSetup(makePlayers(9), DEFAULT_SPLAT_SETTINGS).isValid).toBe(false);
  });

  it("handles solo start (3v3 with bots), hot-join bot pruning, checkpoint preservation, non-destructive settings update, finish, and rematch", () => {
    const solo = makePlayers(1);
    const initial = Splat3DEngine.createInitialState(solo, DEFAULT_SPLAT_SETTINGS);
    expect(initial.phase).toBe("PLAYING");

    const initUnits = Object.values(initial.units);
    expect(initUnits.length).toBe(6); // 1 human + 5 bots = 3v3
    expect(initUnits.filter((u) => u.team === "cyan").length).toBe(3);
    expect(initUnits.filter((u) => u.team === "coral").length).toBe(3);

    // Hot-join a 2nd human mid-match -> joins opposite team ("coral") & auto-prunes 1 bot!
    const players2 = makePlayers(2);
    const afterHotJoin = hotJoinSplatPlayer(initial, players2[1], Date.now());
    expect(afterHotJoin.units["p2"]).toBeDefined();
    expect(afterHotJoin.units["p2"].team).toBe("coral");
    expect(Object.values(afterHotJoin.units).filter((u) => !u.isBot).length).toBe(2);
    expect(Object.values(afterHotJoin.units).filter((u) => u.isBot).length).toBe(4);
    expect(Object.values(afterHotJoin.units).length).toBe(6);

    // SYNC_CHECKPOINT from host that doesn't know about p2 yet MUST preserve p2!
    const hostStaleUnits = { ...initial.units };
    hostStaleUnits["p1"] = { ...hostStaleUnits["p1"], score: 18, tags: 6 };
    const cpRes = Splat3DEngine.handleAction(
      makeCtx(players2, afterHotJoin),
      "p1",
      {
        type: "SYNC_CHECKPOINT",
        units: hostStaleUnits,
        teamScores: { cyan: 24, coral: 15 },
        paintCoverage: { cyan: 42, coral: 31 },
        beaconOwner: "cyan",
        beaconProgress: 100,
        elapsedSec: 45,
      }
    );
    expect(cpRes.success).toBe(true);
    expect(cpRes.newState.units["p2"]).toBeDefined(); // Hot-joined human preserved!
    expect(cpRes.newState.teamScores.cyan).toBe(24);
    expect(cpRes.newState.paintCoverage.cyan).toBe(42);
    expect(cpRes.newState.leaderId).toBe("p1");

    // UPDATE_SETTINGS during active PLAYING match must NOT hard-reset scores or round!
    const settingsRes = Splat3DEngine.handleAction(
      makeCtx(players2, cpRes.newState),
      "p1",
      {
        type: "UPDATE_SETTINGS",
        settings: { targetScore: 80, friendlyFire: true },
      }
    );
    expect(settingsRes.success).toBe(true);
    expect(settingsRes.newState.phase).toBe("PLAYING");
    expect(settingsRes.newState.round).toBe(1);
    expect(settingsRes.newState.teamScores.cyan).toBe(24); // Preserved!
    expect(settingsRes.newState.settings.targetScore).toBe(80);
    expect(settingsRes.newState.settings.friendlyFire).toBe(true);

    // Non-host cannot update settings when multiple humans are present
    const nonHostRes = Splat3DEngine.handleAction(
      makeCtx(players2, settingsRes.newState),
      "p2",
      { type: "UPDATE_SETTINGS", settings: { targetScore: 30 } }
    );
    expect(nonHostRes.success).toBe(false);

    // RECORD_SCORE pushes cyan over targetScore -> auto-finishes match!
    const scoreRes = Splat3DEngine.handleAction(
      makeCtx(players2, settingsRes.newState),
      "p1",
      {
        type: "RECORD_SCORE",
        playerId: "p1",
        team: "cyan",
        points: 56,
        paintPoints: 12,
        isTag: true,
        victimId: "p2",
        weapon: "LONGSHOT",
        isHeadshot: true,
      }
    );
    expect(scoreRes.success).toBe(true);
    expect(scoreRes.newPhase).toBe("GAME_OVER");
    expect(scoreRes.newState.winnerTeam).toBe("cyan");
    expect(scoreRes.newState.killFeed[0]?.isHeadshot).toBe(true);

    const endResult = Splat3DEngine.checkFinished(makeCtx(players2, scoreRes.newState));
    expect(endResult?.isFinished).toBe(true);
    expect(endResult?.winner?.team).toBe("cyan");
    expect(endResult?.scoreboard?.[0]?.id).toBe("p1");

    // REMATCH starts round 2 cleanly with reset scores
    const rematchRes = Splat3DEngine.handleAction(
      makeCtx(players2, scoreRes.newState),
      "p1",
      { type: "REMATCH", mode: "TEAM_SPLAT" }
    );
    expect(rematchRes.success).toBe(true);
    expect(rematchRes.newPhase).toBe("PLAYING");
    expect(rematchRes.newState.round).toBe(2);
    expect(rematchRes.newState.mode).toBe("TEAM_SPLAT");
    expect(rematchRes.newState.teamScores).toEqual({ cyan: 0, coral: 0 });
    expect(rematchRes.newState.winnerTeam).toBeNull();

    // Public & private views expose expected JMA3A structure
    const pub = Splat3DEngine.getPublicView(makeCtx(players2, rematchRes.newState));
    const priv = Splat3DEngine.getPlayerView(makeCtx(players2, rematchRes.newState), "p1");
    expect(pub.gameId).toBe("carbon3d");
    expect(priv.isHost).toBe(true);
    expect(priv.allowedActions).toContain("SYNC_CHECKPOINT");
    expect(priv.allowedActions).toContain("REMATCH");
  });
});

describe("Splat 3D: Multi-Map Registry & Switching", () => {
  it("registers Grand Souk District as default while preserving classic Medina Courtyard", () => {
    expect(DEFAULT_SPLAT_MAP_ID).toBe("grand_souk_district");
    expect(DEFAULT_SPLAT_SETTINGS.mapId).toBe("grand_souk_district");
    expect(SPLAT_MAP_ORDER).toEqual(["grand_souk_district", "medina_courtyard"]);

    expect(isValidSplatMapId("grand_souk_district")).toBe(true);
    expect(isValidSplatMapId("medina_courtyard")).toBe(true);
    expect(isValidSplatMapId("nonexistent_map")).toBe(false);

    expect(getSplatMap("grand_souk_district")).toBe(GRAND_SOUK_DISTRICT_MAP);
    expect(getSplatMap("medina_courtyard")).toBe(MEDINA_COURTYARD_MAP);
    expect(getSplatMap()).toBe(GRAND_SOUK_DISTRICT_MAP);
    expect(SPLAT_MAPS.medina_courtyard.halfX).toBe(ARENA_HALF_X);
    expect(SPLAT_MAPS.medina_courtyard.halfZ).toBe(ARENA_HALF_Z);
    expect(SPLAT_MAPS.medina_courtyard.boxes).toBe(ARENA_BOXES);

    // Grand Souk District is significantly bigger than classic (> 2x floor area)
    const classicArea = MEDINA_COURTYARD_MAP.halfX * 2 * (MEDINA_COURTYARD_MAP.halfZ * 2);
    const bigArea = GRAND_SOUK_DISTRICT_MAP.halfX * 2 * (GRAND_SOUK_DISTRICT_MAP.halfZ * 2);
    expect(GRAND_SOUK_DISTRICT_MAP.halfX).toBe(54);
    expect(GRAND_SOUK_DISTRICT_MAP.halfZ).toBe(42);
    expect(bigArea).toBeGreaterThan(classicArea * 2.2);
  });

  it("threads mapId across createInitialState, hotJoinSplatPlayer, REMATCH, and public views", () => {
    const players = makePlayers(2);

    // 1. Default match starts on Grand Souk District with valid big-map spawns & 8 pickups
    const bigState = Splat3DEngine.createInitialState([players[0]], DEFAULT_SPLAT_SETTINGS);
    expect(bigState.mapId).toBe("grand_souk_district");
    expect(bigState.pickups.length).toBe(GRAND_SOUK_DISTRICT_MAP.pickups.length);
    expect(Math.abs(bigState.units["p1"].x)).toBeGreaterThan(40); // West/East Kasbah Gate spawn

    // Hot-join on Grand Souk District spawns the new human at valid big-map coords
    const afterHotJoin = hotJoinSplatPlayer(bigState, players[1], Date.now());
    const p2 = afterHotJoin.units["p2"];
    expect(p2).toBeDefined();
    expect(Math.abs(p2.x)).toBeGreaterThan(40);
    expect(
      resolveHorizontalCollision(
        p2.x,
        p2.y,
        p2.z,
        PLAYER_RADIUS,
        STAND_HEIGHT,
        "grand_souk_district"
      ).collided
    ).toBe(false);

    // Public view exposes active mapId
    const pubBig = Splat3DEngine.getPublicView(makeCtx(players, afterHotJoin));
    expect((pubBig.publicData as { mapId?: string }).mapId).toBe("grand_souk_district");

    // 2. REMATCH switches cleanly from Grand Souk District -> classic Medina Courtyard
    const toClassic = Splat3DEngine.handleAction(
      makeCtx(players, afterHotJoin),
      "p1",
      { type: "REMATCH", mapId: "medina_courtyard", mode: "BEACON_BLITZ" }
    );
    expect(toClassic.success).toBe(true);
    expect(toClassic.newState.mapId).toBe("medina_courtyard");
    expect(toClassic.newState.settings.mapId).toBe("medina_courtyard");
    expect(toClassic.newState.pickups.length).toBe(MEDINA_COURTYARD_MAP.pickups.length);
    for (const u of Object.values(toClassic.newState.units)) {
      expect(Math.abs(u.x)).toBeLessThan(MEDINA_COURTYARD_MAP.halfX);
      expect(Math.abs(u.z)).toBeLessThan(MEDINA_COURTYARD_MAP.halfZ);
    }

    // 3. REMATCH switches back to Grand Souk District cleanly
    const backToBig = Splat3DEngine.handleAction(
      makeCtx(players, toClassic.newState, toClassic.newState.settings),
      "p1",
      { type: "REMATCH", mapId: "grand_souk_district", mode: "TEAM_SPLAT" }
    );
    expect(backToBig.success).toBe(true);
    expect(backToBig.newState.mapId).toBe("grand_souk_district");
    expect(backToBig.newState.pickups.length).toBe(GRAND_SOUK_DISTRICT_MAP.pickups.length);
  });
});

describe("Splat 3D: Grand Souk District — Layout, Rooms, Sniper Perches, Hiding Spots & Bounce Pads", () => {
  const map = GRAND_SOUK_DISTRICT_MAP;

  it("maintains exact X-mirror symmetry, valid spawns, reachable pickups/beacon, and intact waypoint graph", () => {
    // 1. Exact X-mirror symmetry across boxes, ramps, inflatables, bounce pads & spawns
    for (const box of map.boxes) {
      const mirror = map.boxes.find(
        (b) =>
          Math.abs(b.x + box.x) < 1e-3 &&
          Math.abs(b.z - box.z) < 1e-3 &&
          Math.abs(b.y - box.y) < 1e-3 &&
          Math.abs(b.w - box.w) < 1e-3 &&
          Math.abs(b.h - box.h) < 1e-3 &&
          Math.abs(b.d - box.d) < 1e-3
      );
      expect(mirror, `Missing X-mirror for Grand Souk box ${box.id}`).toBeDefined();
    }

    for (const ramp of map.ramps) {
      const mirror = map.ramps.find(
        (r) =>
          Math.abs(r.x + ramp.x) < 1e-3 &&
          Math.abs(r.z - ramp.z) < 1e-3 &&
          Math.abs(r.yHigh - ramp.yHigh) < 1e-3
      );
      expect(mirror, `Missing X-mirror for ramp ${ramp.id}`).toBeDefined();
    }

    for (const pad of map.bouncePads) {
      const mirror = map.bouncePads.find(
        (p) =>
          Math.abs(p.x + pad.x) < 1e-3 &&
          Math.abs(p.z - pad.z) < 1e-3 &&
          Math.abs(p.y - pad.y) < 1e-3
      );
      expect(mirror, `Missing X-mirror for bounce pad ${pad.id}`).toBeDefined();
    }

    // 2. Spawn point validity on BOTH maps: inside bounds, never inside solid walls, valid ground
    for (const m of [MEDINA_COURTYARD_MAP, GRAND_SOUK_DISTRICT_MAP]) {
      const cyanSpawns = m.spawns.filter((s) => s.team === "cyan");
      const coralSpawns = m.spawns.filter((s) => s.team === "coral");
      expect(cyanSpawns.length).toBeGreaterThanOrEqual(4);
      expect(cyanSpawns.length).toBe(coralSpawns.length);

      for (const sp of m.spawns) {
        expect(Math.abs(sp.x)).toBeLessThan(m.halfX - PLAYER_RADIUS);
        expect(Math.abs(sp.z)).toBeLessThan(m.halfZ - PLAYER_RADIUS);
        const col = resolveHorizontalCollision(sp.x, sp.y, sp.z, PLAYER_RADIUS, STAND_HEIGHT, m);
        expect(col.collided, `Spawn ${sp.id} on ${m.id} overlaps solid collider`).toBe(false);
        expect(getGroundHeight(sp.x, sp.z, sp.y, m)).toBeCloseTo(sp.y, 2);
      }
    }

    // 3. Beacon & every pickup are unobstructed and sit on walkable ground
    const beaconCol = resolveHorizontalCollision(
      map.beacon.x,
      0,
      map.beacon.z,
      PLAYER_RADIUS,
      STAND_HEIGHT,
      map
    );
    expect(beaconCol.collided).toBe(false);
    expect(getGroundHeight(map.beacon.x, map.beacon.z, 0, map)).toBe(0);

    const pickups = createInitialPickups(map);
    expect(pickups.length).toBeGreaterThanOrEqual(6);
    for (const pk of pickups) {
      expect(Math.abs(pk.x)).toBeLessThan(map.halfX - PLAYER_RADIUS);
      expect(Math.abs(pk.z)).toBeLessThan(map.halfZ - PLAYER_RADIUS);
      const col = resolveHorizontalCollision(pk.x, pk.y, pk.z, PLAYER_RADIUS, STAND_HEIGHT, map);
      expect(col.collided, `Pickup ${pk.id} overlaps a solid collider`).toBe(false);
      expect(getGroundHeight(pk.x, pk.z, pk.y, map)).toBeCloseTo(pk.y, 2);
    }

    // 4. Waypoint graph integrity: all neighbor IDs exist
    const wpIds = new Set(map.waypoints.map((w) => w.id));
    for (const wp of map.waypoints) {
      expect(wp.neighbors.length).toBeGreaterThan(0);
      for (const nId of wp.neighbors) {
        expect(wpIds.has(nId), `Waypoint ${wp.id} references missing neighbor ${nId}`).toBe(true);
      }
    }
  });

  it("supports enterable room interiors under roofs, strict ceiling head-bump, and walkable rooftops", () => {
    // 1. Walk through Secret Steam Hammam south doorway into interior under the 3.8..4.2m roof
    const walker = makeUnit({ x: 0, y: 0, z: -17.5, yaw: 0 }); // yaw=0 faces -Z
    for (let i = 0; i < 65; i++) {
      stepUnitPhysics(
        walker,
        { forward: 1, right: 0, yaw: 0, pitch: 0, jump: false, sprint: true, crouch: false },
        1 / 60,
        1000 + i * 16,
        map
      );
    }
    expect(walker.z).toBeLessThan(-21.5); // Inside Hammam room!
    expect(walker.y).toBeCloseTo(0, 3); // Stayed on ground, did NOT snap onto roof!
    expect(getZoneAtPosition(walker.x, walker.y, walker.z, map)?.id).toBe("gd_zone_hammam_room");

    // 2. Raycast straight up from inside Hammam hits the roof underside (ny = -1, y = 3.8)
    const ceilHit = raycastArena(walker.x, 1.5, walker.z, 0, 1, 0, 10, map);
    expect(ceilHit).not.toBeNull();
    expect(ceilHit?.surface).toBe("roof");
    expect(ceilHit?.ny).toBeCloseTo(-1, 4);
    expect(ceilHit?.y).toBeCloseTo(3.8, 2);

    // 3. Jumping inside Hammam never clips through the roof or teleports onto the rooftop
    const indoorJumper = makeUnit({ x: -8.8, y: 0, z: -27.0 });
    stepUnitPhysics(
      indoorJumper,
      { forward: 0, right: 0, yaw: 0, pitch: 0, jump: true, sprint: false, crouch: false },
      0.02,
      2000,
      map
    );
    let maxHeadY = 0;
    for (let i = 1; i <= 50; i++) {
      stepUnitPhysics(
        indoorJumper,
        { forward: 0, right: 0, yaw: 0, pitch: 0, jump: false, sprint: false, crouch: false },
        0.02,
        2000 + i * 20,
        map
      );
      maxHeadY = Math.max(maxHeadY, indoorJumper.y + STAND_HEIGHT);
    }
    expect(maxHeadY).toBeLessThanOrEqual(3.81);
    expect(indoorJumper.y).toBeCloseTo(0, 3);

    // 4. Standing ON TOP of the Hammam roof and walking across West Skybridge -> Watchtower 2nd floor
    expect(getGroundHeight(0, -25.0, 4.2, map)).toBeCloseTo(4.2, 2);
    expect(getZoneAtPosition(0, 4.2, -25.0, map)?.id).toBe("gd_zone_hammam_roof");

    const roofWalker = makeUnit({ x: -12.5, y: 4.2, z: -27.0, yaw: Math.PI / 2 }); // facing -X
    for (let i = 0; i < 110; i++) {
      stepUnitPhysics(
        roofWalker,
        { forward: 1, right: 0, yaw: Math.PI / 2, pitch: 0, jump: false, sprint: true, crouch: false },
        1 / 60,
        3000 + i * 16,
        map
      );
    }
    expect(roofWalker.x).toBeLessThan(-24.0); // Crossed Skybridge onto Cyan Watchtower deck!
    expect(roofWalker.y).toBeCloseTo(4.2, 2);
    expect(getZoneAtPosition(roofWalker.x, roofWalker.y, roofWalker.z, map)?.kind).toBe("sniper_nest");

    // 5. Enter Ba Ali's Hanout & Carpet Bazaar rooms cleanly
    expect(resolveHorizontalCollision(0, 0, 22.4, PLAYER_RADIUS, STAND_HEIGHT, map).collided).toBe(false);
    expect(getZoneAtPosition(0, 0, 22.4, map)?.id).toBe("gd_zone_hanout_room");
    expect(resolveHorizontalCollision(-31.0, 0, 25.5, PLAYER_RADIUS, STAND_HEIGHT, map).collided).toBe(false);
    expect(getZoneAtPosition(-31.0, 0, 25.5, map)?.id).toBe("gd_zone_carpet_sw");
  });

  it("enforces crouch-only secret hiding hatches and keeps forced crouch under low lintels", () => {
    // Secret Bucket Closet west crouch hatch is at x = -4.1, z = -36.1, topHeight = 1.50m
    // Standing unit (1.74m) is blocked by the hatch lintel; crouching unit (1.15m) passes cleanly!
    const standCheck = resolveHorizontalCollision(-4.1, 0, -36.1, PLAYER_RADIUS, STAND_HEIGHT, map);
    expect(standCheck.collided).toBe(true);

    const crouchCheck = resolveHorizontalCollision(-4.1, 0, -36.1, PLAYER_RADIUS, CROUCH_HEIGHT, map);
    expect(crouchCheck.collided).toBe(false);

    // Forced crouch: unit positioned directly inside the low hatch stays crouched even if crouch=false
    expect(hasStandClearance(-4.1, 0, -36.1, map)).toBe(false);
    const crawler = makeUnit({ x: -4.1, y: 0, z: -36.1, stance: "crouch" });
    stepUnitPhysics(
      crawler,
      { forward: 0, right: 0, yaw: -Math.PI / 2, pitch: 0, jump: true, sprint: false, crouch: false },
      0.02,
      4000,
      map
    );
    expect(crawler.stance).toBe("crouch");
    expect(crawler.y).toBeCloseTo(0, 3);

    // Crawl right into the Secret Bucket Closet hiding spot!
    for (let i = 1; i <= 70; i++) {
      stepUnitPhysics(
        crawler,
        { forward: 1, right: 0, yaw: -Math.PI / 2, pitch: 0, jump: false, sprint: false, crouch: true },
        0.02,
        4000 + i * 20,
        map
      );
    }
    expect(crawler.x).toBeGreaterThan(-2.5);
    expect(getZoneAtPosition(crawler.x, crawler.y, crawler.z, map)?.kind).toBe("hiding_spot");
    expect(getZoneAtPosition(crawler.x, crawler.y, crawler.z, map)?.id).toBe("gd_zone_hammam_closet");

    // Ba Ali's Secret Mint-Tea Closet is also unobstructed and tagged as hiding_spot
    expect(resolveHorizontalCollision(0, 0, 31.2, PLAYER_RADIUS, STAND_HEIGHT, map).collided).toBe(false);
    expect(getZoneAtPosition(0, 0, 31.2, map)?.id).toBe("gd_zone_hanout_closet");
    expect(getZoneAtPosition(0, 0, 31.2, map)?.kind).toBe("hiding_spot");
  });

  it("lets players climb ramps to sniper perches, blocks clipping into solid ramp sides, and provides elevated cross-arena sightlines", () => {
    // 1. Walk continuously up Watchtower NW ramp (x = -37.8, z = -19.2 -> -30.5) onto 4.2m Sniper Deck
    const climber = makeUnit({ x: -37.8, y: 0, z: -19.2, yaw: 0 }); // facing -Z
    for (let i = 0; i < 100; i++) {
      stepUnitPhysics(
        climber,
        { forward: 1, right: 0, yaw: 0, pitch: 0, jump: false, sprint: true, crouch: false },
        1 / 60,
        5000 + i * 16,
        map
      );
    }
    expect(climber.y).toBeCloseTo(4.2, 2);
    expect(climber.z).toBeLessThan(-29.0);

    // 1b. Solid ramp wedge regression: ground players & raycasts cannot clip into tall ramp sides
    const rampSideHit = resolveHorizontalCollision(-37.8, 0, -26.5, PLAYER_RADIUS, STAND_HEIGHT, map);
    expect(rampSideHit.collided).toBe(true);
    expect(Math.abs(rampSideHit.x - -37.8)).toBeGreaterThan(1.5);

    const sideRay = raycastArena(-42.0, 1.2, -26.5, 1, 0, 0, 10, map);
    expect(sideRay).not.toBeNull();
    expect(sideRay?.surface).toBe("platform");
    expect(sideRay?.nx).toBeCloseTo(-1, 3);
    expect(sideRay?.x).toBeCloseTo(-39.4, 2);

    // Ground corridor between Watchtower west doorway and solid ramp side is clear!
    expect(resolveHorizontalCollision(-35.2, 0, -27.0, PLAYER_RADIUS, STAND_HEIGHT, map).collided).toBe(
      false
    );

    // 2. Walk continuously up Ba Ali's Hanout carpet-stair ramp (x = -23.2 -> -13.0 at z = 29.5) onto 4.2m Terrace
    const hanoutClimber = makeUnit({ x: -23.2, y: 0, z: 29.5, yaw: -Math.PI / 2 }); // facing +X
    for (let i = 0; i < 100; i++) {
      stepUnitPhysics(
        hanoutClimber,
        { forward: 1, right: 0, yaw: -Math.PI / 2, pitch: 0, jump: false, sprint: true, crouch: false },
        1 / 60,
        6000 + i * 16,
        map
      );
    }
    expect(hanoutClimber.y).toBeCloseTo(4.2, 2);
    expect(hanoutClimber.x).toBeGreaterThan(-14.0);
    expect(getZoneAtPosition(hanoutClimber.x, hanoutClimber.y, hanoutClimber.z, map)?.id).toBe(
      "gd_zone_hanout_roof"
    );

    // 3. Elevated sniper sightlines:
    // Cyan Crow's Nest (y = 7.4) -> Central Boulevard & opposing Coral Crow's Nest
    expect(getGroundHeight(-29.0, -29.5, 7.4, map)).toBeCloseTo(7.4, 2);
    expect(getZoneAtPosition(-29.0, 7.4, -29.5, map)?.id).toBe("gd_zone_twr_nw_crow");
    expect(
      hasLineOfSight(-29.0, 7.4 + STAND_EYE_HEIGHT, -29.5, 29.0, 7.4 + STAND_EYE_HEIGHT, -29.5, map)
    ).toBe(true);
    expect(
      hasLineOfSight(-29.0, 7.4 + STAND_EYE_HEIGHT, -28.0, 0, STAND_EYE_HEIGHT, -9.0, map)
    ).toBe(true);

    // Hammam Satellite Roof (y = 4.2) -> Ba Ali's Mint-Tea Sniper Terrace (y = 4.2)
    expect(
      hasLineOfSight(-4.5, 4.2 + STAND_EYE_HEIGHT, -20.8, -4.5, 4.2 + STAND_EYE_HEIGHT, 20.8, map)
    ).toBe(true);
  });

  it("launches units cleanly onto 4.2m rooftops and 7.4m Crow's Nests via bounce pads", () => {
    const padCases = [
      { id: "gd_pad_tagine_n", expectedMinY: 4.1, expectedZone: "gd_zone_tagine_roof" },
      { id: "gd_pad_hammam_w", expectedMinY: 4.1, expectedZone: "gd_zone_hammam_roof" },
      { id: "gd_pad_carpet_sw", expectedMinY: 4.1, expectedZone: "gd_zone_carpet_sw_roof" },
      { id: "gd_pad_crow_nw", expectedMinY: 7.3, expectedZone: "gd_zone_twr_nw_crow" },
    ];

    for (const tc of padCases) {
      const pad = map.bouncePads.find((p) => p.id === tc.id);
      expect(pad, `Bounce pad ${tc.id} missing`).toBeDefined();

      const flyer = makeUnit({ x: pad!.x, y: pad!.y, z: pad!.z });
      let t = 10_000;
      for (let step = 0; step < 95; step++) {
        t += 20;
        stepUnitPhysics(
          flyer,
          { forward: 0, right: 0, yaw: 0, pitch: 0, jump: false, sprint: false, crouch: false },
          0.02,
          t,
          map
        );
      }
      expect(flyer.lastBounceAt, `Pad ${tc.id} did not trigger`).toBeDefined();
      expect(flyer.y, `Pad ${tc.id} failed to land on target roof`).toBeGreaterThanOrEqual(
        tc.expectedMinY
      );
      expect(getZoneAtPosition(flyer.x, flyer.y, flyer.z, map)?.id).toBe(tc.expectedZone);
    }
  });

  it("navigates bots across the multi-building Grand Souk District without getting stuck", () => {
    resetBotBrains();
    const bigSettings: SplatSettings = {
      ...DEFAULT_SPLAT_SETTINGS,
      mapId: "grand_souk_district",
    };
    const bots = createSoloBots("cyan", 5, 1000, "grand_souk_district");
    expect(bots.length).toBe(5);
    const startPos = bots.map((b) => ({ id: b.id, x: b.x, z: b.z }));

    let now = 20_000;
    for (let step = 0; step < 360; step++) {
      now += 25;
      tickBots(bots, 0.025, now, "neutral", bigSettings, "grand_souk_district");
    }

    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      expect(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.z)).toBe(true);
      expect(Math.abs(b.x)).toBeLessThanOrEqual(map.halfX);
      expect(Math.abs(b.z)).toBeLessThanOrEqual(map.halfZ);
      const moved = Math.hypot(b.x - startPos[i].x, b.z - startPos[i].z);
      expect(moved, `Bot ${b.id} appears stuck near spawn`).toBeGreaterThan(6.0);
    }

    // Bot starting inside a building room (Hammam West room) navigates out cleanly
    resetBotBrains();
    const roomBot = makeUnit({
      id: "bot_hammam_room",
      team: "cyan",
      isBot: true,
      x: -8.8,
      y: 0,
      z: -27.0,
      yaw: 0,
    });
    let t = 50_000;
    for (let step = 0; step < 220; step++) {
      t += 25;
      tickBots([roomBot], 0.025, t, "neutral", bigSettings, "grand_souk_district");
    }
    const distFromRoom = Math.hypot(roomBot.x - -8.8, roomBot.z - -27.0);
    expect(distFromRoom).toBeGreaterThan(5.0);
  });
});
