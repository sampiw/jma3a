"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseBrowser } from "@/lib/realtime/supabaseBrowser";
import {
  stepCashVan,
  stepPoliceCruiser,
  stepTaxiBots,
  TaxiBotMemory,
} from "@/games/taxifare3d/ai";
import {
  createInitialCashVan,
  createInitialFareBeacons,
  createInitialPoliceCruiser,
  spawnSingleFareBeacon,
} from "@/games/taxifare3d/cityMap";
import {
  resolveTaxiVsTaxiCollision,
  TaxiKinematicsState,
} from "@/games/taxifare3d/physics";
import {
  CashCoinDrop,
  CashVanState,
  PASSENGER_PERSONAS,
  PoliceCruiserState,
  TAXI_VEHICLES,
  TaxiCityMode,
  TaxiCoinClaimPacket,
  TaxiDriverState,
  TaxiDropoffClaimPacket,
  TaxiFareAction,
  TaxiFareBeacon,
  TaxiFareSettings,
  TaxiFeedEventPacket,
  TaxiHijackClaimPacket,
  TaxiLivePeerPacket,
  TaxiPickupClaimPacket,
  TaxiTauntId,
  TaxiTauntPacket,
  TaxiVanHitClaimPacket,
  TaxiWorldSyncPacket,
} from "@/games/taxifare3d/types";
import { taxiSfx } from "./soundFx";

const POS_BROADCAST_MS = 58;
const WORLD_SYNC_MS = 180;
const CHECKPOINT_API_MS = 9500;

export interface PassengerArcVisualEvent {
  id: string;
  fromX: number;
  fromZ: number;
  toDriverId: string;
  outfitHex: number;
  isHijack: boolean;
}

export interface UseTaxiFareNetOptions {
  roomCode: string;
  myId: string;
  isHost: boolean;
  phase: "PLAYING" | "GAME_OVER";
  mode: TaxiCityMode;
  round: number;
  countdownEndsAt: number;
  endsAt: number;
  initialDrivers: Record<string, TaxiDriverState>;
  initialBeacons: TaxiFareBeacon[];
  initialCoins: CashCoinDrop[];
  initialCashVan: CashVanState;
  initialPolice: PoliceCruiserState;
  settings: TaxiFareSettings;
  localKinRef: React.MutableRefObject<TaxiKinematicsState>;
  onAction: (action: TaxiFareAction) => Promise<void> | void;
  onFeedEvent: (ev: TaxiFeedEventPacket) => void;
  onPassengerArc: (arc: PassengerArcVisualEvent) => void;
  onRespawnLocal: (x: number, z: number, yaw: number) => void;
}

export function useTaxiFareNet({
  roomCode,
  myId,
  isHost,
  phase,
  mode,
  round,
  countdownEndsAt,
  endsAt,
  initialDrivers,
  initialBeacons,
  initialCoins,
  initialCashVan,
  initialPolice,
  settings,
  localKinRef,
  onAction,
  onFeedEvent,
  onPassengerArc,
  onRespawnLocal,
}: UseTaxiFareNetOptions) {
  const [hudTick, setHudTick] = useState(0);

  const driversRef = useRef<Record<string, TaxiDriverState>>({});
  const beaconsRef = useRef<TaxiFareBeacon[]>([]);
  const coinsRef = useRef<CashCoinDrop[]>([]);
  const cashVanRef = useRef<CashVanState>(createInitialCashVan());
  const policeRef = useRef<PoliceCruiserState>(createInitialPoliceCruiser());
  const peersRef = useRef<Map<string, TaxiLivePeerPacket>>(new Map());
  const botMemRef = useRef<Map<string, TaxiBotMemory>>(new Map());

  const channelRef = useRef<RealtimeChannel | null>(null);
  const liveSeqRef = useRef<number>(-1);
  const outgoingEventsRef = useRef<Array<{ id: string; event: string; payload: unknown }>>([]);
  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const finishedSentRef = useRef(false);
  const lastCheckpointAtRef = useRef(Date.now());
  const lastArbiterHeardRef = useRef(performance.now());
  const lastPosSentAtRef = useRef(0);

  const cbRef = useRef({
    onAction,
    onFeedEvent,
    onPassengerArc,
    onRespawnLocal,
  });
  cbRef.current = {
    onAction,
    onFeedEvent,
    onPassengerArc,
    onRespawnLocal,
  };

  // Initialize / reset world state on round or mode change
  useEffect(() => {
    const clonedDrivers: Record<string, TaxiDriverState> = {};
    for (const [id, d] of Object.entries(initialDrivers || {})) {
      clonedDrivers[id] = {
        ...d,
        carriedFare: d.carriedFare ? { ...d.carriedFare } : null,
      };
    }
    driversRef.current = clonedDrivers;
    beaconsRef.current =
      initialBeacons && initialBeacons.length > 0
        ? initialBeacons.map((b) => ({ ...b }))
        : createInitialFareBeacons(mode, 6);
    coinsRef.current = (initialCoins || []).map((c) => ({ ...c }));
    cashVanRef.current = initialCashVan
      ? { ...initialCashVan }
      : createInitialCashVan();
    policeRef.current = initialPolice
      ? { ...initialPolice }
      : createInitialPoliceCruiser();
    botMemRef.current.clear();
    peersRef.current.clear();
    finishedSentRef.current = false;

    const me = clonedDrivers[myId];
    if (me) {
      cbRef.current.onRespawnLocal(me.x, me.z, me.yaw);
    }
    setHudTick((t) => t + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, mode, myId]);

  // Merge hot-joined drivers or vehicle changes from server state
  useEffect(() => {
    let changed = false;
    for (const [id, srv] of Object.entries(initialDrivers || {})) {
      if (!srv) continue;
      const cur = driversRef.current[id];
      if (!cur) {
        driversRef.current[id] = {
          ...srv,
          carriedFare: srv.carriedFare ? { ...srv.carriedFare } : null,
        };
        if (id === myId) {
          cbRef.current.onRespawnLocal(srv.x, srv.z, srv.yaw);
        }
        changed = true;
      } else if (cur.vehicle !== srv.vehicle) {
        cur.vehicle = srv.vehicle;
        changed = true;
      }
    }

    const humanTotal = Object.values(driversRef.current).filter((d) => !d.isBot).length;
    if (humanTotal >= 2 && !settings.botFill) {
      for (const [id, drv] of Object.entries(driversRef.current)) {
        if (drv.isBot) {
          delete driversRef.current[id];
          botMemRef.current.delete(id);
          peersRef.current.delete(id);
          changed = true;
        }
      }
    }
    if (changed) setHudTick((t) => t + 1);
  }, [initialDrivers, settings.botFill, myId]);

  const emitEvent = useCallback((event: string, payload: unknown) => {
    const id = `${event}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    seenEventIdsRef.current.add(id);
    outgoingEventsRef.current.push({ id, event, payload });
    if (channelRef.current) {
      channelRef.current
        .send({
          type: "broadcast",
          event,
          payload: { _evId: id, ...(payload as object) },
        })
        .catch(() => {});
    }
  }, []);

  const broadcastFeed = useCallback(
    (ev: TaxiFeedEventPacket) => {
      cbRef.current.onFeedEvent(ev);
      emitEvent("FEED", ev);
    },
    [emitEvent]
  );

  // Arbiter: Execute Passenger Pickup
  const executeArbiterPickup = useCallback(
    (driverId: string, beaconId: string) => {
      const drv = driversRef.current[driverId];
      if (!drv || drv.carriedFare) return false;
      const idx = beaconsRef.current.findIndex((b) => b.id === beaconId);
      if (idx === -1) return false;

      const beacon = beaconsRef.current[idx];
      beaconsRef.current.splice(idx, 1);

      const persona = PASSENGER_PERSONAS[beacon.personaIndex] || PASSENGER_PERSONAS[0];
      const now = Date.now();
      drv.carriedFare = {
        beaconId: beacon.id,
        personaIndex: beacon.personaIndex,
        isVip: beacon.isVip,
        destLandmarkId: beacon.destLandmarkId,
        destNameAr: beacon.destNameAr,
        destX: beacon.destX,
        destZ: beacon.destZ,
        baseFareDh: beacon.baseFareDh,
        tipDh: 0,
        pickedUpAt: now,
        hijackCount: 0,
      };
      drv.shieldUntil = Math.max(drv.shieldUntil, now + 1800);

      // Immediately spawn a replacement passenger elsewhere in the city!
      beaconsRef.current.push(spawnSingleFareBeacon(beaconsRef.current, mode, now));

      const arc: PassengerArcVisualEvent = {
        id: `arc_${now}_${driverId}`,
        fromX: beacon.pickupX,
        fromZ: beacon.pickupZ,
        toDriverId: driverId,
        outfitHex: persona.outfitHex,
        isHijack: false,
      };
      cbRef.current.onPassengerArc(arc);
      emitEvent("ARC", arc);

      if (driverId === myId || beacon.isVip) {
        if (driverId === myId) taxiSfx.playPickup(beacon.isVip);
        broadcastFeed({
          id: `pk_${now}_${driverId}`,
          kind: "PICKUP",
          actorId: driverId,
          actorName: drv.nickname,
          amountDh: beacon.baseFareDh,
          bannerAr: `${persona.emoji} ${drv.nickname} هزّ "${persona.nameAr}" ⬅️ ${beacon.destNameAr}!`,
          x: beacon.pickupX,
          z: beacon.pickupZ,
          ts: now,
        });
      }
      setHudTick((t) => t + 1);
      return true;
    },
    [mode, myId, emitEvent, broadcastFeed]
  );

  // Arbiter: Execute Passenger Drop-Off!
  const executeArbiterDropoff = useCallback(
    (driverId: string, clientTipDh = 0) => {
      const drv = driversRef.current[driverId];
      if (!drv || !drv.carriedFare) return false;

      const fare = drv.carriedFare;
      const now = Date.now();
      const isFinalRush = endsAt - now <= 45_000;
      const rushMult = isFinalRush ? 1.5 : 1.0;

      const mergedTip = Math.max(fare.tipDh, Math.min(350, Math.round(clientTipDh)));
      const speedBonus = Math.max(
        0,
        Math.round((24 - (now - fare.pickedUpAt) / 1000) * 4)
      );
      const totalPayout = Math.round((fare.baseFareDh + mergedTip + speedBonus) * rushMult);

      drv.cashDh += totalPayout;
      drv.faresDelivered += 1;
      drv.carriedFare = null;
      drv.nitro = Math.min(100, drv.nitro + 35);
      if (driverId === myId) {
        localKinRef.current.nitro = Math.min(100, localKinRef.current.nitro + 35);
        taxiSfx.playCashDropoff(fare.isVip);
      }

      const persona = PASSENGER_PERSONAS[fare.personaIndex] || PASSENGER_PERSONAS[0];
      broadcastFeed({
        id: `dp_${now}_${driverId}`,
        kind: "DROPOFF",
        actorId: driverId,
        actorName: drv.nickname,
        amountDh: totalPayout,
        bannerAr: `💸 ${drv.nickname} وصّل ${persona.emoji} لـ ${fare.destNameAr} وربح +${totalPayout} DH!${
          isFinalRush ? " 🔥x1.5" : ""
        }`,
        x: fare.destX,
        z: fare.destZ,
        ts: now,
      });

      setHudTick((t) => t + 1);
      return true;
    },
    [endsAt, myId, localKinRef, broadcastFeed]
  );

  // Arbiter: Execute Dramatic Ram-to-Hijack Fare Steal!
  const executeArbiterHijack = useCallback(
    (thiefId: string, victimId: string, hitX: number, hitZ: number) => {
      const thief = driversRef.current[thiefId];
      const victim = driversRef.current[victimId];
      const now = Date.now();
      if (!thief || !victim || thief.id === victim.id) return false;
      if (thief.carriedFare || !victim.carriedFare) return false;
      if (now < victim.shieldUntil) return false;

      const stolen = victim.carriedFare;
      victim.carriedFare = null;
      victim.faresLost += 1;
      victim.spinUntil = now + 720;

      const hijackBonus = mode === "FREE_ROAM_DERBY" ? 95 : 55;
      stolen.tipDh += hijackBonus;
      stolen.hijackCount += 1;

      thief.carriedFare = stolen;
      thief.faresHijacked += 1;
      thief.stuntTipsDh += hijackBonus;
      thief.wantedStars = Math.min(5, thief.wantedStars + 1);
      thief.shieldUntil = now + 2600; // 2.6s getaway shield!
      thief.nitro = Math.min(100, thief.nitro + 40);

      if (thiefId === myId) {
        localKinRef.current.nitro = Math.min(100, localKinRef.current.nitro + 40);
        taxiSfx.playFareHijack();
      } else if (victimId === myId) {
        localKinRef.current.spinUntil = now + 720;
        taxiSfx.playFareHijack();
      }

      const persona = PASSENGER_PERSONAS[stolen.personaIndex] || PASSENGER_PERSONAS[0];
      const arc: PassengerArcVisualEvent = {
        id: `hj_arc_${now}_${thiefId}`,
        fromX: victim.x,
        fromZ: victim.z,
        toDriverId: thiefId,
        outfitHex: persona.outfitHex,
        isHijack: true,
      };
      cbRef.current.onPassengerArc(arc);
      emitEvent("ARC", arc);

      broadcastFeed({
        id: `hj_${now}_${thiefId}`,
        kind: "HIJACK",
        actorId: thiefId,
        actorName: thief.nickname,
        targetName: victim.nickname,
        amountDh: stolen.baseFareDh + stolen.tipDh,
        bannerAr: `💥🥷 ${thief.nickname} فرشخ ${victim.nickname} وخطف ليه الكليان (${persona.emoji})!`,
        x: hitX,
        z: hitZ,
        ts: now,
      });

      setHudTick((t) => t + 1);
      return true;
    },
    [mode, myId, localKinRef, emitEvent, broadcastFeed]
  );

  // Arbiter: Armored Cash Van Hit -> Shower 5 Spinning 3D Gold Coins!
  const executeArbiterVanHit = useCallback(
    (driverId: string, x: number, z: number) => {
      const drv = driversRef.current[driverId];
      const van = cashVanRef.current;
      const now = Date.now();
      if (!drv || now - van.lastHitAt < 1400) return false;

      van.lastHitAt = now;
      drv.cashVanHits += 1;
      drv.cashDh += 50;
      drv.wantedStars = Math.min(5, drv.wantedStars + 1);

      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + Math.random() * 0.5;
        const rad = 5.5 + Math.random() * 5.0;
        coinsRef.current.push({
          id: `coin_${now}_${i}_${Math.random().toString(36).slice(2, 5)}`,
          x: Math.max(-130, Math.min(130, van.x + Math.cos(ang) * rad)),
          z: Math.max(-130, Math.min(130, van.z + Math.sin(ang) * rad)),
          valueDh: mode === "GOLD_RUSH" ? 75 : 45,
          spawnedAt: now,
        });
      }
      if (coinsRef.current.length > 22) {
        coinsRef.current.splice(0, coinsRef.current.length - 22);
      }

      if (driverId === myId) taxiSfx.playCashDropoff(false);

      broadcastFeed({
        id: `van_${now}_${driverId}`,
        kind: "CASH_VAN",
        actorId: driverId,
        actorName: drv.nickname,
        amountDh: 50,
        bannerAr: `🚐💰 ${drv.nickname} ضرب فورگون البانكة وطيّح الذهب فـ الشارع!`,
        x,
        z,
        ts: now,
      });
      setHudTick((t) => t + 1);
      return true;
    },
    [mode, myId, broadcastFeed]
  );

  const executeArbiterCoinGrab = useCallback(
    (driverId: string, coinId: string) => {
      const drv = driversRef.current[driverId];
      if (!drv) return false;
      const idx = coinsRef.current.findIndex((c) => c.id === coinId);
      if (idx === -1) return false;
      const [coin] = coinsRef.current.splice(idx, 1);
      drv.cashDh += coin.valueDh;
      if (driverId === myId) taxiSfx.playCoinGrab();
      setHudTick((t) => t + 1);
      return true;
    },
    [myId]
  );

  // Process incoming event packets from either Supabase Broadcast or /live HTTP poller
  const handleIncomingEvent = useCallback(
    (event: string, rawPayload: any) => {
      if (!rawPayload) return;
      const evId = rawPayload._evId || rawPayload.id;
      if (evId && seenEventIdsRef.current.has(evId)) return;
      if (evId) {
        seenEventIdsRef.current.add(evId);
        if (seenEventIdsRef.current.size > 400) {
          const first = seenEventIdsRef.current.values().next().value;
          if (first) seenEventIdsRef.current.delete(first);
        }
      }

      const amIArbiter =
        isHost || performance.now() - lastArbiterHeardRef.current > 2800;

      if (event === "FEED") {
        const feed = rawPayload as TaxiFeedEventPacket;
        if (feed.actorId !== myId) {
          if (feed.kind === "HIJACK") taxiSfx.playFareHijack();
          cbRef.current.onFeedEvent(feed);
        }
      } else if (event === "ARC") {
        cbRef.current.onPassengerArc(rawPayload as PassengerArcVisualEvent);
      } else if (event === "TAUNT") {
        const tp = rawPayload as TaxiTauntPacket;
        const drv = driversRef.current[tp.driverId];
        if (drv) {
          drv.lastTauntId = tp.tauntId;
          drv.lastTauntAt = Date.now();
          if (tp.driverId !== myId) taxiSfx.playHornTaunt();
          setHudTick((t) => t + 1);
        }
      } else if (amIArbiter) {
        if (event === "CLAIM_PICKUP") {
          const p = rawPayload as TaxiPickupClaimPacket;
          executeArbiterPickup(p.driverId, p.beaconId);
        } else if (event === "CLAIM_DROPOFF") {
          const p = rawPayload as TaxiDropoffClaimPacket;
          executeArbiterDropoff(p.driverId, p.tipDh);
        } else if (event === "CLAIM_HIJACK") {
          const p = rawPayload as TaxiHijackClaimPacket;
          executeArbiterHijack(p.thiefId, p.victimId, p.impactX, p.impactZ);
        } else if (event === "CLAIM_VAN_HIT") {
          const p = rawPayload as TaxiVanHitClaimPacket;
          executeArbiterVanHit(p.driverId, p.x, p.z);
        } else if (event === "CLAIM_COIN") {
          const p = rawPayload as TaxiCoinClaimPacket;
          executeArbiterCoinGrab(p.driverId, p.coinId);
        }
      }
    },
    [
      isHost,
      myId,
      executeArbiterPickup,
      executeArbiterDropoff,
      executeArbiterHijack,
      executeArbiterVanHit,
      executeArbiterCoinGrab,
    ]
  );

  const applyPeerPosPacket = useCallback(
    (pkt: TaxiLivePeerPacket) => {
      if (!pkt || pkt.id === myId) return;
      peersRef.current.set(pkt.id, pkt);
      const drv = driversRef.current[pkt.id];
      if (drv && !drv.isBot) {
        drv.vehicle = pkt.vehicle || drv.vehicle;
        drv.x = pkt.x;
        drv.y = pkt.y;
        drv.z = pkt.z;
        drv.vx = pkt.vx;
        drv.vz = pkt.vz;
        drv.yaw = pkt.yaw;
        drv.speed = pkt.speed;
      }
    },
    [myId]
  );

  const applyWorldSyncPacket = useCallback(
    (ws: TaxiWorldSyncPacket) => {
      if (!ws || ws.authorityId === myId) return;
      lastArbiterHeardRef.current = performance.now();

      beaconsRef.current = ws.beacons;
      coinsRef.current = ws.coins;
      cashVanRef.current = ws.cashVan;
      policeRef.current = ws.police;

      for (const sd of ws.drivers) {
        const cur = driversRef.current[sd.id];
        if (!cur) continue;
        cur.cashDh = sd.cashDh;
        cur.faresDelivered = sd.faresDelivered;
        cur.faresHijacked = sd.faresHijacked;
        cur.faresLost = sd.faresLost;
        cur.stuntTipsDh = sd.stuntTipsDh;
        cur.cashVanHits = sd.cashVanHits;
        cur.wantedStars = sd.wantedStars;
        cur.carriedFare = sd.carriedFare;
        cur.shieldUntil = sd.shieldUntil;

        if (sd.id === myId) {
          if (sd.spinUntil > localKinRef.current.spinUntil) {
            localKinRef.current.spinUntil = sd.spinUntil;
          }
        } else if (sd.isBot) {
          cur.x = sd.x;
          cur.y = sd.y;
          cur.z = sd.z;
          cur.vx = sd.vx;
          cur.vz = sd.vz;
          cur.yaw = sd.yaw;
          cur.speed = sd.speed;
          peersRef.current.set(sd.id, {
            id: sd.id,
            vehicle: sd.vehicle,
            x: sd.x,
            y: sd.y,
            z: sd.z,
            vx: sd.vx,
            vz: sd.vz,
            yaw: sd.yaw,
            speed: sd.speed,
            drifting: false,
            nitroActive: false,
            carriedFare: sd.carriedFare,
            cashDh: sd.cashDh,
            shieldUntil: sd.shieldUntil,
            spinUntil: sd.spinUntil,
            wantedStars: sd.wantedStars,
            ts: ws.ts,
          });
        }
      }
      setHudTick((t) => t + 1);
    },
    [myId, localKinRef]
  );

  // Connect Supabase Realtime Broadcast Channel (optional ultra-low latency layer)
  useEffect(() => {
    if (!roomCode) return;
    const sb = getSupabaseBrowser();
    if (!sb) return;

    const ch = sb.channel(`jma3a_taxifare3d_${roomCode}`, {
      config: { broadcast: { self: false } },
    });

    ch.on("broadcast", { event: "POS" }, ({ payload }) => {
      applyPeerPosPacket(payload as TaxiLivePeerPacket);
    });
    ch.on("broadcast", { event: "WORLD_SYNC" }, ({ payload }) => {
      applyWorldSyncPacket(payload as TaxiWorldSyncPacket);
    });
    for (const evName of [
      "FEED",
      "ARC",
      "TAUNT",
      "CLAIM_PICKUP",
      "CLAIM_DROPOFF",
      "CLAIM_HIJACK",
      "CLAIM_VAN_HIT",
      "CLAIM_COIN",
    ]) {
      ch.on("broadcast", { event: evName }, ({ payload }) => {
        handleIncomingEvent(evName, payload);
      });
    }

    ch.subscribe();
    channelRef.current = ch;
    return () => {
      sb.removeChannel(ch);
      channelRef.current = null;
    };
  }, [roomCode, applyPeerPosPacket, applyWorldSyncPacket, handleIncomingEvent]);

  // Guaranteed HTTP /api/rooms/[code]/live Poller + World Arbiter Simulation Loop!
  useEffect(() => {
    if (!roomCode || !myId) return;
    let lastSimTime = performance.now();
    let syncAccMs = 0;
    let liveInFlight = false;

    const timer = window.setInterval(() => {
      const nowPerf = performance.now();
      const dt = Math.min(0.1, Math.max(0.01, (nowPerf - lastSimTime) / 1000));
      lastSimTime = nowPerf;
      const now = Date.now();

      // Sync local human telemetry into driversRef
      const me = driversRef.current[myId];
      if (me) {
        me.x = localKinRef.current.x;
        me.y = localKinRef.current.y;
        me.z = localKinRef.current.z;
        me.vx = localKinRef.current.vx;
        me.vz = localKinRef.current.vz;
        me.yaw = localKinRef.current.yaw;
        me.speed = localKinRef.current.speed;
        me.nitro = localKinRef.current.nitro;
      }

      const amIArbiter = isHost || nowPerf - lastArbiterHeardRef.current > 2800;
      const canMove = phase === "PLAYING" && now >= countdownEndsAt && now < endsAt;

      if (amIArbiter && phase === "PLAYING") {
        // 1. Step Smart Taxi Bots
        stepTaxiBots(
          driversRef.current,
          botMemRef.current,
          beaconsRef.current,
          coinsRef.current,
          cashVanRef.current,
          mode,
          dt,
          now,
          canMove
        );

        if (canMove) {
          // 2. Step Armored Cash Van & Gendarmerie Police Interceptor
          stepCashVan(cashVanRef.current, dt, now);
          const { bustedDriverId } = stepPoliceCruiser(
            policeRef.current,
            driversRef.current,
            mode,
            dt,
            now
          );

          if (bustedDriverId) {
            const busted = driversRef.current[bustedDriverId];
            if (busted && now >= busted.shieldUntil) {
              const fine = Math.min(busted.cashDh, 65);
              busted.cashDh = Math.max(0, busted.cashDh - fine);
              busted.wantedStars = 0;
              busted.spinUntil = now + 900;
              busted.shieldUntil = now + 3500;
              if (bustedDriverId === myId) {
                localKinRef.current.spinUntil = now + 900;
                taxiSfx.playPoliceSiren();
              }
              if (fine > 0) {
                coinsRef.current.push({
                  id: `fine_${now}_${bustedDriverId}`,
                  x: busted.x + 3,
                  z: busted.z + 3,
                  valueDh: fine,
                  spawnedAt: now,
                });
              }
              broadcastFeed({
                id: `bust_${now}_${bustedDriverId}`,
                kind: "POLICE_BUST",
                actorId: busted.id,
                actorName: busted.nickname,
                amountDh: fine,
                bannerAr: `🚓🚨 الجدارمية شدّات ${busted.nickname} فـ الرادار! (-${fine} DH مخالفة)`,
                x: busted.x,
                z: busted.z,
                ts: now,
              });
            }
          }

          // 3. Arbiter checks Bot Pickups, Drop-offs, Coin Grabs, Van Hits & Bot Hijacks!
          const allDrvs = Object.values(driversRef.current);
          for (const d of allDrvs) {
            if (!d.isBot) continue;

            if (d.carriedFare) {
              const distDrop = Math.hypot(
                d.carriedFare.destX - d.x,
                d.carriedFare.destZ - d.z
              );
              if (distDrop < 8.2) {
                executeArbiterDropoff(d.id, d.carriedFare.tipDh);
              }
            } else {
              for (const b of beaconsRef.current) {
                if (Math.hypot(b.pickupX - d.x, b.pickupZ - d.z) < 7.2) {
                  executeArbiterPickup(d.id, b.id);
                  break;
                }
              }
            }

            for (const c of coinsRef.current) {
              if (Math.hypot(c.x - d.x, c.z - d.z) < 4.5) {
                executeArbiterCoinGrab(d.id, c.id);
                break;
              }
            }

            if (
              Math.hypot(cashVanRef.current.x - d.x, cashVanRef.current.z - d.z) < 4.2 &&
              d.speed > 12
            ) {
              executeArbiterVanHit(d.id, d.x, d.z);
            }
          }

          // Bot vs Bot / Bot vs Human physical collisions & Fare Hijack checks
          for (let i = 0; i < allDrvs.length; i++) {
            for (let j = i + 1; j < allDrvs.length; j++) {
              const a = allDrvs[i];
              const b = allDrvs[j];
              if (!a.isBot && !b.isBot) continue; // Humans claim their own collisions instantly
              const specA = TAXI_VEHICLES[a.vehicle] || TAXI_VEHICLES.PETIT_CASA;
              const specB = TAXI_VEHICLES[b.vehicle] || TAXI_VEHICLES.PETIT_CASA;
              const col = resolveTaxiVsTaxiCollision(
                { x: a.x, z: a.z, vx: a.vx, vz: a.vz, mass: specA.mass },
                { x: b.x, z: b.z, vx: b.vx, vz: b.vz, mass: specB.mass }
              );
              if (col.collided && col.impactSpeed >= 11.5) {
                if (!a.carriedFare && b.carriedFare) {
                  executeArbiterHijack(a.id, b.id, col.midX, col.midZ);
                } else if (!b.carriedFare && a.carriedFare) {
                  executeArbiterHijack(b.id, a.id, col.midX, col.midZ);
                }
              }
            }
          }
        }

        // Check match timer end!
        if (now >= endsAt && !finishedSentRef.current) {
          finishedSentRef.current = true;
          const finalDrivers = Object.values(driversRef.current).map((d) => ({
            id: d.id,
            cashDh: d.cashDh,
            faresDelivered: d.faresDelivered,
            faresHijacked: d.faresHijacked,
            faresLost: d.faresLost,
            stuntTipsDh: d.stuntTipsDh,
            propsSmashed: d.propsSmashed,
            cashVanHits: d.cashVanHits,
          }));
          cbRef.current.onAction({ type: "FINISH_MATCH", finalDrivers });
        } else if (now - lastCheckpointAtRef.current > CHECKPOINT_API_MS) {
          lastCheckpointAtRef.current = now;
          cbRef.current.onAction({
            type: "SYNC_CHECKPOINT",
            drivers: Object.values(driversRef.current).map((d) => ({
              id: d.id,
              cashDh: d.cashDh,
              faresDelivered: d.faresDelivered,
              faresHijacked: d.faresHijacked,
              faresLost: d.faresLost,
              stuntTipsDh: d.stuntTipsDh,
              propsSmashed: d.propsSmashed,
              cashVanHits: d.cashVanHits,
            })),
          });
        }
      }

      // Broadcast WORLD_SYNC + /live HTTP sync every ~180ms
      syncAccMs += 55;
      if (syncAccMs >= WORLD_SYNC_MS) {
        syncAccMs = 0;

        let worldSyncPkt: TaxiWorldSyncPacket | null = null;
        if (amIArbiter && phase === "PLAYING") {
          worldSyncPkt = {
            authorityId: myId,
            beacons: beaconsRef.current,
            coins: coinsRef.current,
            cashVan: cashVanRef.current,
            police: policeRef.current,
            drivers: Object.values(driversRef.current).map((d) => ({
              id: d.id,
              isBot: d.isBot,
              vehicle: d.vehicle,
              x: Number(d.x.toFixed(2)),
              y: Number(d.y.toFixed(2)),
              z: Number(d.z.toFixed(2)),
              vx: Number(d.vx.toFixed(2)),
              vz: Number(d.vz.toFixed(2)),
              yaw: Number(d.yaw.toFixed(3)),
              speed: Number(d.speed.toFixed(1)),
              cashDh: d.cashDh,
              faresDelivered: d.faresDelivered,
              faresHijacked: d.faresHijacked,
              faresLost: d.faresLost,
              stuntTipsDh: d.stuntTipsDh,
              cashVanHits: d.cashVanHits,
              wantedStars: d.wantedStars,
              carriedFare: d.carriedFare,
              shieldUntil: d.shieldUntil,
              spinUntil: d.spinUntil,
            })),
            ts: now,
          };
          if (channelRef.current) {
            channelRef.current
              .send({ type: "broadcast", event: "WORLD_SYNC", payload: worldSyncPkt })
              .catch(() => {});
          }
          setHudTick((t) => t + 1);
        }

        const humanCount = Object.values(driversRef.current).filter((d) => !d.isBot).length;
        if ((humanCount >= 2 || outgoingEventsRef.current.length > 0) && !liveInFlight && me) {
          liveInFlight = true;
          const posPkt: TaxiLivePeerPacket = {
            id: myId,
            vehicle: me.vehicle,
            x: Number(me.x.toFixed(2)),
            y: Number(me.y.toFixed(2)),
            z: Number(me.z.toFixed(2)),
            vx: Number(me.vx.toFixed(2)),
            vz: Number(me.vz.toFixed(2)),
            yaw: Number(me.yaw.toFixed(3)),
            speed: Number(me.speed.toFixed(1)),
            drifting: localKinRef.current.drifting,
            nitroActive: false,
            carriedFare: me.carriedFare,
            cashDh: me.cashDh,
            shieldUntil: me.shieldUntil,
            spinUntil: me.spinUntil,
            wantedStars: me.wantedStars,
            ts: now,
          };

          const statesPayload: Record<string, { event: string; payload: unknown }> = {
            [`pos:${myId}`]: { event: "POS", payload: posPkt },
          };
          if (worldSyncPkt) {
            statesPayload["world:sync"] = { event: "WORLD_SYNC", payload: worldSyncPkt };
          }
          const batchEvents = outgoingEventsRef.current.splice(0, 24);

          fetch(`/api/rooms/${roomCode}/live`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              topic: `taxifare3d:${roomCode}`,
              senderId: myId,
              sinceSeq: liveSeqRef.current,
              states: statesPayload,
              events: batchEvents,
            }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
              if (!data || !data.ok) return;
              if (typeof data.seq === "number") liveSeqRef.current = data.seq;
              if (Array.isArray(data.states)) {
                for (const st of data.states) {
                  if (st.senderId === myId) continue;
                  if (st.event === "POS") applyPeerPosPacket(st.payload as TaxiLivePeerPacket);
                  else if (st.event === "WORLD_SYNC")
                    applyWorldSyncPacket(st.payload as TaxiWorldSyncPacket);
                }
              }
              if (Array.isArray(data.events)) {
                for (const ev of data.events) {
                  if (ev.senderId === myId) continue;
                  handleIncomingEvent(ev.event, ev.payload);
                }
              }
            })
            .catch(() => {})
            .finally(() => {
              liveInFlight = false;
            });
        } else {
          outgoingEventsRef.current.length = 0;
        }
      }
    }, 55);

    return () => window.clearInterval(timer);
  }, [
    roomCode,
    myId,
    isHost,
    phase,
    mode,
    countdownEndsAt,
    endsAt,
    localKinRef,
    applyPeerPosPacket,
    applyWorldSyncPacket,
    handleIncomingEvent,
    executeArbiterPickup,
    executeArbiterDropoff,
    executeArbiterHijack,
    executeArbiterVanHit,
    executeArbiterCoinGrab,
    broadcastFeed,
  ]);

  // 18Hz Local Pos Tick called directly from 60fps Three.js loop
  const onLocalPosTick = useCallback(
    (nitroActive: boolean) => {
      const now = performance.now();
      if (now - lastPosSentAtRef.current < POS_BROADCAST_MS) return;
      lastPosSentAtRef.current = now;

      const me = driversRef.current[myId];
      if (!me || !channelRef.current) return;

      const pkt: TaxiLivePeerPacket = {
        id: myId,
        vehicle: me.vehicle,
        x: Number(localKinRef.current.x.toFixed(2)),
        y: Number(localKinRef.current.y.toFixed(2)),
        z: Number(localKinRef.current.z.toFixed(2)),
        vx: Number(localKinRef.current.vx.toFixed(2)),
        vz: Number(localKinRef.current.vz.toFixed(2)),
        yaw: Number(localKinRef.current.yaw.toFixed(3)),
        speed: Number(localKinRef.current.speed.toFixed(1)),
        drifting: localKinRef.current.drifting,
        nitroActive,
        carriedFare: me.carriedFare,
        cashDh: me.cashDh,
        shieldUntil: me.shieldUntil,
        spinUntil: me.spinUntil,
        wantedStars: me.wantedStars,
        ts: Date.now(),
      };
      channelRef.current
        .send({ type: "broadcast", event: "POS", payload: pkt })
        .catch(() => {});
    },
    [myId, localKinRef]
  );

  // Instant Local Player Claims (0ms feel when Arbiter/Solo, or instant broadcast to Host!)
  const claimPickup = useCallback(
    (beaconId: string) => {
      const amIArbiter =
        isHost || performance.now() - lastArbiterHeardRef.current > 2800;
      if (amIArbiter) {
        executeArbiterPickup(myId, beaconId);
      } else {
        const pkt: TaxiPickupClaimPacket = {
          id: `cp_${Date.now()}_${myId}`,
          driverId: myId,
          beaconId,
          ts: Date.now(),
        };
        emitEvent("CLAIM_PICKUP", pkt);
      }
    },
    [isHost, myId, executeArbiterPickup, emitEvent]
  );

  const claimDropoff = useCallback(
    (beaconId: string, tipDh: number) => {
      const amIArbiter =
        isHost || performance.now() - lastArbiterHeardRef.current > 2800;
      if (amIArbiter) {
        executeArbiterDropoff(myId, tipDh);
      } else {
        const pkt: TaxiDropoffClaimPacket = {
          id: `cd_${Date.now()}_${myId}`,
          driverId: myId,
          beaconId,
          tipDh,
          ts: Date.now(),
        };
        emitEvent("CLAIM_DROPOFF", pkt);
      }
    },
    [isHost, myId, executeArbiterDropoff, emitEvent]
  );

  const claimHijack = useCallback(
    (victimId: string, impactX: number, impactZ: number) => {
      const amIArbiter =
        isHost || performance.now() - lastArbiterHeardRef.current > 2800;
      if (amIArbiter) {
        executeArbiterHijack(myId, victimId, impactX, impactZ);
      } else {
        const pkt: TaxiHijackClaimPacket = {
          id: `ch_${Date.now()}_${myId}`,
          thiefId: myId,
          victimId,
          impactX,
          impactZ,
          ts: Date.now(),
        };
        emitEvent("CLAIM_HIJACK", pkt);
      }
    },
    [isHost, myId, executeArbiterHijack, emitEvent]
  );

  const claimVanHit = useCallback(
    (x: number, z: number) => {
      const amIArbiter =
        isHost || performance.now() - lastArbiterHeardRef.current > 2800;
      if (amIArbiter) {
        executeArbiterVanHit(myId, x, z);
      } else {
        const pkt: TaxiVanHitClaimPacket = {
          id: `cv_${Date.now()}_${myId}`,
          driverId: myId,
          x,
          z,
          ts: Date.now(),
        };
        emitEvent("CLAIM_VAN_HIT", pkt);
      }
    },
    [isHost, myId, executeArbiterVanHit, emitEvent]
  );

  const claimCoinGrab = useCallback(
    (coinId: string) => {
      const amIArbiter =
        isHost || performance.now() - lastArbiterHeardRef.current > 2800;
      if (amIArbiter) {
        executeArbiterCoinGrab(myId, coinId);
      } else {
        const pkt: TaxiCoinClaimPacket = {
          id: `cc_${Date.now()}_${myId}`,
          driverId: myId,
          coinId,
          ts: Date.now(),
        };
        emitEvent("CLAIM_COIN", pkt);
      }
    },
    [isHost, myId, executeArbiterCoinGrab, emitEvent]
  );

  const addLocalStuntBonus = useCallback(
    (bonusDh: number, smashedProp = false) => {
      const me = driversRef.current[myId];
      if (!me) return;
      if (smashedProp) {
        me.propsSmashed += 1;
        if (me.propsSmashed % 6 === 0) {
          me.wantedStars = Math.min(5, me.wantedStars + 1);
        }
      }
      if (me.carriedFare) {
        me.carriedFare.tipDh += bonusDh;
        me.stuntTipsDh += bonusDh;
      } else {
        me.cashDh += Math.max(5, Math.round(bonusDh * 0.5));
        me.stuntTipsDh += Math.max(5, Math.round(bonusDh * 0.5));
      }
      setHudTick((t) => t + 1);
    },
    [myId]
  );

  const sendTaunt = useCallback(
    (tauntId: TaxiTauntId) => {
      const me = driversRef.current[myId];
      if (!me) return;
      me.lastTauntId = tauntId;
      me.lastTauntAt = Date.now();
      taxiSfx.playHornTaunt();
      emitEvent("TAUNT", {
        id: `tnt_${Date.now()}_${myId}`,
        driverId: myId,
        tauntId,
        ts: Date.now(),
      } satisfies TaxiTauntPacket);
      setHudTick((t) => t + 1);
    },
    [myId, emitEvent]
  );

  return {
    hudTick,
    driversRef,
    beaconsRef,
    coinsRef,
    cashVanRef,
    policeRef,
    peersRef,
    onLocalPosTick,
    claimPickup,
    claimDropoff,
    claimHijack,
    claimVanHit,
    claimCoinGrab,
    addLocalStuntBonus,
    sendTaunt,
  };
}
