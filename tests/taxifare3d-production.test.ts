import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RoomStore } from "@/lib/rooms/store";
import {
  CAR_RADIUS,
  CITY_BOX_COLLIDERS,
  CITY_BUILDINGS,
  CITY_CIRCLE_COLLIDERS,
  CITY_LANDMARKS,
  CITY_STUNT_RAMPS,
  CITY_TURBO_PADS,
  computeNextRoadWaypoint,
  getCitySpawnSlots,
} from "@/games/taxifare3d/cityMap";
import {
  createInitialTaxiKinematics,
  resolveTaxiVsTaxiCollision,
  stepTaxiKinematics,
} from "@/games/taxifare3d/physics";
import {
  stepCashVan,
  stepPoliceCruiser,
  stepTaxiBots,
  TaxiBotMemory,
} from "@/games/taxifare3d/ai";
import { TAXI_VEHICLES } from "@/games/taxifare3d/types";

describe("TAXI FARE 3D (طاكسي مهبول 3D: حرب الكليان) — Production Suite", () => {
  it("verifies all 8 playable 3D vehicles, 60+ city buildings, props, and rigged passenger GLBs exist with valid glTF headers", () => {
    const publicDir = path.resolve(process.cwd(), "public");
    const glbSet = new Set<string>([
      ...Object.values(TAXI_VEHICLES).map((v) => v.glbPath),
      ...CITY_BUILDINGS.map((b) => b.glbPath),
      "/models/simsar/props/character.glb",
      "/models/simsar/props/coin.glb",
      "/models/ksida/fantasy/fountain.glb",
      "/models/ksida/fantasy/stall-red.glb",
      "/models/ksida/fantasy/stall-green.glb",
      "/models/simsar/medina/cart-high.glb",
      "/models/simsar/medina/windmill.glb",
      "/models/simsar/medina/blade.glb",
      "/models/simsar/maritime/ship-large.glb",
      "/models/simsar/maritime/ship-medium.glb",
      "/models/furniture/tableRound.glb",
      "/models/cars/cone.glb",
      "/models/food/barrel.glb",
    ]);

    expect(glbSet.size).toBeGreaterThanOrEqual(24);

    for (const relUrl of glbSet) {
      const fullPath = path.join(publicDir, relUrl.replace(/^\//, ""));
      expect(fs.existsSync(fullPath), `Missing GLB asset: ${relUrl}`).toBe(true);
      const fd = fs.openSync(fullPath, "r");
      const header = Buffer.alloc(4);
      fs.readSync(fd, header, 0, 4, 0);
      fs.closeSync(fd);
      expect(header.toString("ascii")).toBe("glTF");
    }
  });

  it("ensures all 24 pickup landmarks, stunt ramps, turbo pads, and spawns sit cleanly outside building colliders", () => {
    const checkClear = (x: number, z: number, label: string) => {
      for (const col of CITY_BOX_COLLIDERS) {
        const dx = Math.abs(x - col.cx);
        const dz = Math.abs(z - col.cz);
        const clampedX = Math.min(col.hx, dx);
        const clampedZ = Math.min(col.hz, dz);
        const dist = Math.hypot(dx - clampedX, dz - clampedZ);
        expect(dist, `${label} overlaps ${col.id}`).toBeGreaterThan(col.radius + CAR_RADIUS * 0.8);
      }
      for (const cc of CITY_CIRCLE_COLLIDERS) {
        const d = Math.hypot(x - cc.cx, z - cc.cz);
        expect(d, `${label} overlaps ${cc.id}`).toBeGreaterThan(cc.radius + CAR_RADIUS);
      }
    };

    for (const lm of CITY_LANDMARKS) checkClear(lm.x, lm.z, lm.id);
    for (const rp of CITY_STUNT_RAMPS) checkClear(rp.x, rp.z, rp.id);
    for (const tp of CITY_TURBO_PADS) checkClear(tp.x, tp.z, tp.id);
    getCitySpawnSlots().forEach((sp, i) => checkClear(sp.x, sp.z, `spawn_${i}`));
  });

  it("simulates arcade city driving, rounded-building sliding, stunt ramp launch, and car-vs-car hijack impact", () => {
    // 1. Accelerate & launch off North Ronda ramp (x=0, z=15.5, yaw=PI heading toward (0,0))
    const kin = createInitialTaxiKinematics(0, 28, Math.PI);
    const now = Date.now();
    let maxHeight = 0;

    for (let i = 0; i < 90; i++) {
      stepTaxiKinematics(
        kin,
        {
          throttle: 1,
          steer: 0,
          driftHeld: false,
          hopRequested: false,
          nitroHeld: true,
          brakeReverseHeld: false,
        },
        "SUPER_TURBO",
        1 / 60,
        now + i * 16
      );
      maxHeight = Math.max(maxHeight, kin.y);
    }
    expect(kin.speed).toBeGreaterThan(22);
    expect(maxHeight).toBeGreaterThan(1.5);

    // 2. Glancing collision against rounded block corner slides smoothly instead of stopping dead
    const slideKin = createInitialTaxiKinematics(-72.5, -90, Math.PI);
    slideKin.vx = -6;
    slideKin.vz = -24;
    stepTaxiKinematics(
      slideKin,
      {
        throttle: 1,
        steer: 0,
        driftHeld: false,
        hopRequested: false,
        nitroHeld: false,
        brakeReverseHeld: false,
      },
      "PETIT_CASA",
      1 / 30,
      now
    );
    expect(Math.abs(slideKin.vz)).toBeGreaterThan(16);

    // 3. Car-vs-Car T-bone collision reports high closing speed for Fare Hijack
    const thief = { x: 0, z: 0, vx: 22, vz: 0, mass: 1.38 };
    const victim = { x: 2.1, z: 0, vx: 0, vz: 14, mass: 1.0 };
    const col = resolveTaxiVsTaxiCollision(thief, victim);
    expect(col.collided).toBe(true);
    expect(col.impactSpeed).toBeGreaterThan(15);
  });

  it("runs Solo -> Multiplayer hot-join, intersection AI bots, Cash Van, Police Cruiser, and Roast Awards via RoomStore", async () => {
    const store = new RoomStore();
    const { room, hostPlayer } = await store.createRoom(
      "كبور الطاكسي",
      "taxifare3d",
      "MULTI_PHONE",
      "darija",
      "tok_host_taxi"
    );

    const startRes = await store.startGame(room.code, "tok_host_taxi");
    expect(startRes.success).toBe(true);

    const updatedRoom = await store.getRoom(room.code);
    const session = await store.getSession(updatedRoom!.activeSessionId!);
    expect(session).toBeDefined();

    // Solo match starts with 1 human + 5 Moroccan bots = 6 drivers + 6 active beacons
    expect(Object.keys(session!.state.drivers).length).toBe(6);
    expect(session!.state.beacons.length).toBe(6);

    // Step AI bots + Cash Van + Police Cruiser cleanly across intersections
    const wp = computeNextRoadWaypoint(-120, -120, 120, 120);
    expect(typeof wp.x).toBe("number");

    const botMem = new Map<string, TaxiBotMemory>();
    const now = Date.now() + 5000;
    for (let step = 0; step < 30; step++) {
      stepTaxiBots(
        session!.state.drivers,
        botMem,
        session!.state.beacons,
        session!.state.coins,
        session!.state.cashVan,
        "FARE_WARS",
        0.05,
        now + step * 50,
        true
      );
      stepCashVan(session!.state.cashVan, 0.05, now + step * 50);
      stepPoliceCruiser(
        session!.state.police,
        session!.state.drivers,
        "FARE_WARS",
        0.05,
        now + step * 50
      );
    }

    // Hot-join a 2nd real friend mid-match -> solo bots prune cleanly so 2 friends battle 1v1!
    const joinRes = await store.joinRoom(room.code, "الشعيبية", "tok_friend_2");
    expect(joinRes.success).toBe(true);
    const sessAfterJoin = await store.getSession(updatedRoom!.activeSessionId!);
    const remainingDrivers = Object.values(sessAfterJoin!.state.drivers) as any[];
    expect(remainingDrivers.length).toBe(2);
    expect(remainingDrivers.every((d) => !d.isBot)).toBe(true);

    // Switch vehicle & finish match with roast awards
    await store.dispatchAction(room.code, "tok_host_taxi", {
      type: "SELECT_VEHICLE",
      vehicle: "GRAND_240",
    });

    const finRes = await store.dispatchAction(room.code, "tok_host_taxi", {
      type: "FINISH_MATCH",
      finalDrivers: [
        {
          id: hostPlayer.id,
          cashDh: 1480,
          faresDelivered: 4,
          faresHijacked: 2,
          faresLost: 0,
          stuntTipsDh: 215,
          propsSmashed: 9,
          cashVanHits: 2,
        },
        {
          id: joinRes.player!.id,
          cashDh: 920,
          faresDelivered: 3,
          faresHijacked: 1,
          faresLost: 2,
          stuntTipsDh: 110,
          propsSmashed: 4,
          cashVanHits: 0,
        },
      ],
    });
    expect(finRes.success).toBe(true);

    const finalSess = await store.getSession(updatedRoom!.activeSessionId!);
    expect(finalSess!.state.phase).toBe("GAME_OVER");
    expect(finalSess!.state.winnerId).toBe(hostPlayer.id);
    expect(finalSess!.state.awards.length).toBeGreaterThanOrEqual(3);
  });
});
