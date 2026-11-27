"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  createSimsarOceanMaterial,
  createSimsarSkyMaterial,
  buildRoyalHotAirBalloon,
} from "@/components/games/simsar3d/worldEnvironment";
import {
  CITY_BLOCKS,
  CITY_BUILDINGS,
  CITY_DESTRUCTIBLES,
  CITY_HALF_BOUND,
  CITY_STUNT_RAMPS,
  CITY_TURBO_PADS,
  ROAD_COORDS,
  ROAD_HALF_WIDTH,
} from "@/games/taxifare3d/cityMap";
import {
  resolveTaxiVsTaxiCollision,
  stepTaxiKinematics,
  TaxiDriveInput,
  TaxiKinematicsState,
} from "@/games/taxifare3d/physics";
import {
  CashCoinDrop,
  CashVanState,
  PASSENGER_PERSONAS,
  PoliceCruiserState,
  TAXI_TAUNTS,
  TAXI_VEHICLES,
  TaxiCityMode,
  TaxiDriverState,
  TaxiFareBeacon,
  TaxiLivePeerPacket,
  TaxiVehicleId,
} from "@/games/taxifare3d/types";
import { taxiSfx } from "./soundFx";
import { PassengerArcVisualEvent } from "./useTaxiFareNet";

export interface TaxiCity3DCanvasProps {
  myId: string;
  mode: TaxiCityMode;
  phase: "PLAYING" | "GAME_OVER";
  countdownEndsAt: number;
  cameraPreset: "ACTION" | "HIGH";
  driversRef: React.MutableRefObject<Record<string, TaxiDriverState>>;
  beaconsRef: React.MutableRefObject<TaxiFareBeacon[]>;
  coinsRef: React.MutableRefObject<CashCoinDrop[]>;
  cashVanRef: React.MutableRefObject<CashVanState>;
  policeRef: React.MutableRefObject<PoliceCruiserState>;
  peersRef: React.MutableRefObject<Map<string, TaxiLivePeerPacket>>;
  localKinRef: React.MutableRefObject<TaxiKinematicsState>;
  driveInputRef: React.MutableRefObject<TaxiDriveInput>;
  arcQueueRef: React.MutableRefObject<PassengerArcVisualEvent[]>;
  onLocalPosTick: (nitroActive: boolean) => void;
  onClaimPickup: (beaconId: string) => void;
  onClaimDropoff: (beaconId: string, tipDh: number) => void;
  onClaimHijack: (victimId: string, impactX: number, impactZ: number) => void;
  onClaimVanHit: (x: number, z: number) => void;
  onClaimCoinGrab: (coinId: string) => void;
  onStuntBonus: (bonusDh: number, smashedProp?: boolean) => void;
}

const gltfLoader = new GLTFLoader();
const gltfCache = new Map<string, Promise<GLTF>>();
const carPaintCache = new Map<string, THREE.MeshStandardMaterial>();

function loadCachedGltf(url: string): Promise<GLTF> {
  let p = gltfCache.get(url);
  if (!p) {
    p = new Promise<GLTF>((resolve, reject) => {
      gltfLoader.load(
        url,
        (gltf) => {
          gltf.scene.updateMatrixWorld(true);
          resolve(gltf);
        },
        undefined,
        (err) => reject(err)
      );
    });
    gltfCache.set(url, p);
  }
  return p;
}

/** Proportional 3D asset fitter with strict maxHeight clamping (zero stretched vertical poles!) */
function fitModelToFootprint(
  rawScene: THREE.Object3D,
  targetSpan: number,
  maxHeight = targetSpan * 1.45
): THREE.Group {
  const wrapper = new THREE.Group();
  const model = rawScene.clone(true);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scaleXZ = targetSpan / Math.max(0.01, size.x, size.z);
  const scaleY = maxHeight / Math.max(0.01, size.y);
  const scale = Math.min(scaleXZ, scaleY);

  model.scale.multiplyScalar(scale);
  model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  model.traverse((n) => {
    if ((n as THREE.Mesh).isMesh) {
      n.castShadow = true;
      n.receiveShadow = true;
    }
  });
  wrapper.add(model);
  return wrapper;
}

function recolorKenneyCarMaterial(
  srcMat: THREE.MeshStandardMaterial,
  paintHex: number,
  keepOriginal = false
): THREE.MeshStandardMaterial {
  const key = `${paintHex}_${keepOriginal ? 1 : 0}_${srcMat.uuid}`;
  if (carPaintCache.has(key)) return carPaintCache.get(key)!;

  if (keepOriginal) {
    const m = srcMat.clone();
    m.roughness = 0.26;
    m.metalness = 0.25;
    carPaintCache.set(key, m);
    return m;
  }

  const img: any = srcMat.map?.image;
  if (!img || !img.width || !img.height || typeof document === "undefined") {
    return srcMat;
  }

  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d");
  if (!ctx) return srcMat;

  ctx.drawImage(img, 0, 0);
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;

  const tr = (paintHex >> 16) & 255;
  const tg = (paintHex >> 8) & 255;
  const tb = paintHex & 255;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    const isWindow = b > r + 18 && b > 108;
    if (sat < 50 || maxC < 82 || isWindow) continue;

    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 210;
    const shade = Math.max(0.46, Math.min(1.22, lum));
    d[i] = Math.min(255, Math.round(tr * shade));
    d[i + 1] = Math.min(255, Math.round(tg * shade));
    d[i + 2] = Math.min(255, Math.round(tb * shade));
  }

  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = srcMat.map?.flipY ?? false;
  tex.needsUpdate = true;

  const mat = srcMat.clone();
  mat.map = tex;
  mat.roughness = 0.24;
  mat.metalness = 0.28;
  carPaintCache.set(key, mat);
  return mat;
}

function createAsphaltRoadTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#1e293b";
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate grain
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.08)";
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer crisp white shoulder lines
  ctx.fillStyle = "rgba(248,250,252,0.75)";
  ctx.fillRect(18, 0, 8, 512);
  ctx.fillRect(486, 0, 8, 512);

  // Double yellow Moroccan highway divider + dashed lane lines
  ctx.fillStyle = "#facc15";
  ctx.fillRect(249, 0, 5, 512);
  ctx.fillRect(258, 0, 5, 512);

  ctx.fillStyle = "rgba(226,232,240,0.45)";
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(132, y, 6, 34);
    ctx.fillRect(374, y, 6, 34);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createChevronPadTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#082f49";
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "#22d3ee";
  ctx.lineWidth = 22;
  for (let y = 36; y <= 236; y += 68) {
    ctx.beginPath();
    ctx.moveTo(36, y + 32);
    ctx.lineTo(128, y - 20);
    ctx.lineTo(220, y + 32);
    ctx.stroke();
  }
  ctx.strokeStyle = "#fde047";
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 240);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTextBadgeSprite(
  text: string,
  bgColor: string,
  borderColor: string,
  textColor = "#ffffff",
  scaleW = 5.2,
  scaleH = 1.35
): { sprite: THREE.Sprite; updateText: (next: string, nextBg?: string, nextBorder?: string) => void } {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 136;
  const ctx = c.getContext("2d")!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  let curKey = "";
  const draw = (txt: string, bg: string, border: string) => {
    const key = `${txt}|${bg}|${border}`;
    if (key === curKey) return;
    curKey = key;

    ctx.clearRect(0, 0, 512, 136);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(12, 14, 488, 108, 46);
    ctx.fill();

    ctx.lineWidth = 7;
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.font = "900 38px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = textColor;
    ctx.fillText(txt, 256, 69, 456);
    tex.needsUpdate = true;
  };

  draw(text, bgColor, borderColor);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleW, scaleH, 1);
  sprite.renderOrder = 15;
  return {
    sprite,
    updateText: (next, bg = bgColor, border = borderColor) => draw(next, bg, border),
  };
}

interface TaxiVisualRig {
  root: THREE.Group;
  chassis: THREE.Group;
  vehicle: TaxiVehicleId;
  frontPivots: THREE.Group[];
  wheels: THREE.Object3D[];
  flames: THREE.Mesh[];
  driftSparks: THREE.Mesh[];
  sirens: THREE.Mesh[];
  shieldMesh: THREE.Mesh;
  riderGroup: THREE.Group;
  riderMixer: THREE.AnimationMixer | null;
  namePlate: ReturnType<typeof createTextBadgeSprite>;
  wheelSpin: number;
}

interface BeaconVisualRig {
  root: THREE.Group;
  ringMesh: THREE.Mesh;
  beamMesh: THREE.Mesh;
  badge: ReturnType<typeof createTextBadgeSprite>;
  mixer: THREE.AnimationMixer | null;
}

interface DestructiblePropRuntime {
  id: string;
  homeX: number;
  homeZ: number;
  homeYaw: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  smashedUntil: number;
  group: THREE.Group;
}

interface FlyingPassengerArc {
  id: string;
  fromX: number;
  fromZ: number;
  toDriverId: string;
  elapsed: number;
  duration: number;
  mesh: THREE.Group;
}

interface WorldSparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface FloatingWorldPopup {
  sprite: THREE.Sprite;
  vy: number;
  life: number;
  maxLife: number;
}

export function TaxiCity3DCanvas({
  myId,
  mode,
  phase,
  countdownEndsAt,
  cameraPreset,
  driversRef,
  beaconsRef,
  coinsRef,
  cashVanRef,
  policeRef,
  peersRef,
  localKinRef,
  driveInputRef,
  arcQueueRef,
  onLocalPosTick,
  onClaimPickup,
  onClaimDropoff,
  onClaimHijack,
  onClaimVanHit,
  onClaimCoinGrab,
  onStuntBonus,
}: TaxiCity3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const latestPropsRef = useRef({
    myId,
    mode,
    phase,
    countdownEndsAt,
    cameraPreset,
    onLocalPosTick,
    onClaimPickup,
    onClaimDropoff,
    onClaimHijack,
    onClaimVanHit,
    onClaimCoinGrab,
    onStuntBonus,
  });
  latestPropsRef.current = {
    myId,
    mode,
    phase,
    countdownEndsAt,
    cameraPreset,
    onLocalPosTick,
    onClaimPickup,
    onClaimDropoff,
    onClaimHijack,
    onClaimVanHit,
    onClaimCoinGrab,
    onStuntBonus,
  };

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    let disposed = false;

    // 1. Hardware-MSAA Renderer (Zero Post-Processing Whiteout!)
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      stencil: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth || 390, mount.clientHeight || 844);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0b3b60, 148, 355);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.44;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      58,
      (mount.clientWidth || 390) / Math.max(1, mount.clientHeight || 844),
      0.5,
      620
    );

    // 2. Calibrated Golden-Hour Moroccan Sun + Moving Car-Locked Shadow Frustum!
    const hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x7c2d12, 0.72);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff4e0, 1.72);
    sunLight.position.set(42, 68, 34);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 175;
    const shHalf = 48;
    sunLight.shadow.camera.left = -shHalf;
    sunLight.shadow.camera.right = shHalf;
    sunLight.shadow.camera.top = shHalf;
    sunLight.shadow.camera.bottom = -shHalf;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // 3. Sky Dome, South Atlantic Ocean, Beach Cove & Sailing Ships!
    const skyMat = createSimsarSkyMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 20), skyMat);
    scene.add(skyDome);

    const texLoader = new THREE.TextureLoader();
    const waterNormals = texLoader.load("/textures/ksida/waternormals.jpg");
    const oceanMat = createSimsarOceanMaterial(waterNormals);
    const oceanPlane = new THREE.Mesh(new THREE.PlaneGeometry(980, 980), oceanMat);
    oceanPlane.rotation.x = -Math.PI / 2;
    oceanPlane.position.y = -1.65;
    scene.add(oceanPlane);

    // Warm Golden Atlantic Sand Beach surrounding the city peninsula
    const beachBase = new THREE.Mesh(
      new RoundedBoxGeometry(324, 1.8, 336, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0xd6b07a, roughness: 0.92 })
    );
    beachBase.position.set(0, -1.55, 6);
    beachBase.receiveShadow = true;
    scene.add(beachBase);

    // Terracotta Kasbah Seawall Foundation Platform (`290m x 290m`)
    const cityFoundation = new THREE.Mesh(
      new RoundedBoxGeometry(288, 2.2, 288, 4, 4),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
    );
    cityFoundation.position.set(0, -1.1, 0);
    cityFoundation.receiveShadow = true;
    scene.add(cityFoundation);

    // Low Perimeter Corniche Balustrades so outer road edges are crystal clear!
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.72 });
    const wallPositions: Array<[number, number, number, number]> = [
      [0, CITY_HALF_BOUND + 1.2, 280, 1.8],
      [0, -(CITY_HALF_BOUND + 1.2), 280, 1.8],
      [CITY_HALF_BOUND + 1.2, 0, 1.8, 280],
      [-(CITY_HALF_BOUND + 1.2), 0, 1.8, 280],
    ];
    for (const [wx, wz, ww, wd] of wallPositions) {
      const wMesh = new THREE.Mesh(new THREE.BoxGeometry(ww, 1.15, wd), wallMat);
      wMesh.position.set(wx, 0.56, wz);
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      scene.add(wMesh);
    }

    // 4. Crisp 5x5 Moroccan Avenue & Boulevard Asphalt Network!
    const roadTexNS = createAsphaltRoadTexture();
    roadTexNS.repeat.set(1, 16);
    const roadMatNS = new THREE.MeshStandardMaterial({
      map: roadTexNS,
      roughness: 0.78,
      metalness: 0.06,
    });

    const roadTexEW = createAsphaltRoadTexture();
    roadTexEW.rotation = Math.PI / 2;
    roadTexEW.center.set(0.5, 0.5);
    roadTexEW.repeat.set(16, 1);
    const roadMatEW = new THREE.MeshStandardMaterial({
      map: roadTexEW,
      roughness: 0.78,
      metalness: 0.06,
    });

    for (const coord of ROAD_COORDS) {
      const nsStrip = new THREE.Mesh(
        new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2 + 2.4, 278),
        roadMatNS
      );
      nsStrip.rotation.x = -Math.PI / 2;
      nsStrip.position.set(coord, 0.02, 0);
      nsStrip.receiveShadow = true;
      scene.add(nsStrip);

      const ewStrip = new THREE.Mesh(
        new THREE.PlaneGeometry(278, ROAD_HALF_WIDTH * 2 + 2.4),
        roadMatEW
      );
      ewStrip.rotation.x = -Math.PI / 2;
      ewStrip.position.set(0, 0.025, coord);
      ewStrip.receiveShadow = true;
      scene.add(ewStrip);
    }

    // Intersection Plaza Boxes with Crisp Crosswalks
    const interMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
    for (const rx of ROAD_COORDS) {
      for (const rz of ROAD_COORDS) {
        const inter = new THREE.Mesh(
          new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2 + 3, ROAD_HALF_WIDTH * 2 + 3),
          interMat
        );
        inter.rotation.x = -Math.PI / 2;
        inter.position.set(rx, 0.03, rz);
        inter.receiveShadow = true;
        scene.add(inter);
      }
    }

    // Grand Central Ronda Oasis Fountain at (0, 0)!
    const rondaPlaza = new THREE.Mesh(
      new THREE.CylinderGeometry(13.5, 13.8, 0.14, 48),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 })
    );
    rondaPlaza.position.set(0, 0.04, 0);
    rondaPlaza.receiveShadow = true;
    scene.add(rondaPlaza);

    const rondaPoolRim = new THREE.Mesh(
      new THREE.TorusGeometry(4.25, 0.35, 14, 36),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.38 })
    );
    rondaPoolRim.rotation.x = Math.PI / 2;
    rondaPoolRim.position.set(0, 0.32, 0);
    scene.add(rondaPoolRim);

    const rondaWater = new THREE.Mesh(
      new THREE.CylinderGeometry(4.1, 4.1, 0.25, 36),
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: 0.35,
        roughness: 0.14,
      })
    );
    rondaWater.position.set(0, 0.18, 0);
    scene.add(rondaWater);

    loadCachedGltf("/models/ksida/fantasy/fountain.glb")
      .then((gltf) => {
        if (disposed) return;
        const fnt = fitModelToFootprint(gltf.scene, 6.4, 5.8);
        fnt.position.set(0, 0.22, 0);
        scene.add(fnt);
      })
      .catch(() => {});

    // 5. Build 16 Raised District City Blocks + Load All 3D Kenney Architecture!
    const districtCurbColors = {
      DOWNTOWN: 0x475569,
      CORNICHE: 0xd97706,
      MEDINA: 0xb45309,
      ANFA: 0x15803d,
    };
    const districtTopColors = {
      DOWNTOWN: 0x64748b,
      CORNICHE: 0xe7d3b0,
      MEDINA: 0xc29b6c,
      ANFA: 0x4ade80,
    };

    for (const blk of CITY_BLOCKS) {
      if (blk.hasNorthSouthAlley) {
        // Two split sidewalk islands with open 9.6m Zellige Shortcut Alley down the center!
        for (const side of [-1, 1] as const) {
          const island = new THREE.Mesh(
            new RoundedBoxGeometry(15.2, 0.34, 40.8, 2, 1.4),
            new THREE.MeshStandardMaterial({
              color: districtTopColors[blk.district],
              roughness: 0.82,
            })
          );
          island.position.set(blk.cx + side * 12.6, 0.17, blk.cz);
          island.receiveShadow = true;
          scene.add(island);
        }
        // Cobblestone alley floor
        const alleyFloor = new THREE.Mesh(
          new THREE.PlaneGeometry(10.0, 41.0),
          new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 })
        );
        alleyFloor.rotation.x = -Math.PI / 2;
        alleyFloor.position.set(blk.cx, 0.035, blk.cz);
        alleyFloor.receiveShadow = true;
        scene.add(alleyFloor);
      } else {
        const curbBase = new THREE.Mesh(
          new RoundedBoxGeometry(blk.sidewalkHx * 2, 0.36, blk.sidewalkHz * 2, 3, 2.6),
          new THREE.MeshStandardMaterial({
            color: districtCurbColors[blk.district],
            roughness: 0.78,
          })
        );
        curbBase.position.set(blk.cx, 0.18, blk.cz);
        curbBase.receiveShadow = true;
        scene.add(curbBase);

        const innerLawn = new THREE.Mesh(
          new RoundedBoxGeometry(blk.sidewalkHx * 2 - 2.4, 0.08, blk.sidewalkHz * 2 - 2.4, 2, 2.0),
          new THREE.MeshStandardMaterial({
            color: districtTopColors[blk.district],
            roughness: 0.85,
          })
        );
        innerLawn.position.set(blk.cx, 0.38, blk.cz);
        innerLawn.receiveShadow = true;
        scene.add(innerLawn);
      }
    }

    // Spawn all 60+ 3D Moroccan City Buildings asynchronously from cached GLTFs!
    for (const bSpec of CITY_BUILDINGS) {
      loadCachedGltf(bSpec.glbPath)
        .then((gltf) => {
          if (disposed) return;
          const bGroup = fitModelToFootprint(gltf.scene, bSpec.targetSpan, bSpec.maxHeight);
          bGroup.position.set(bSpec.x, 0.36, bSpec.z);
          bGroup.rotation.y = bSpec.yaw;
          scene.add(bGroup);
        })
        .catch(() => {});
    }

    // Swaying Corniche & Boulevard Palm Trees + Spinning Medina Windmill + Sailing Yachts!
    const swayPalms: THREE.Group[] = [];
    for (let x = -132; x <= 132; x += 24) {
      const url = Math.abs(x) % 48 === 0 ? "/models/ksida/palm-bend.glb" : "/models/ksida/palm-straight.glb";
      loadCachedGltf(url)
        .then((gltf) => {
          if (disposed) return;
          const p = fitModelToFootprint(gltf.scene, 5.2, 9.2);
          p.position.set(x, 0.2, 134);
          p.rotation.y = x * 0.3;
          scene.add(p);
          swayPalms.push(p);
        })
        .catch(() => {});
    }

    // Essaouira Spinning Windmill on North-West Medina Overlook!
    let windmillSpinner: THREE.Group | null = null;
    loadCachedGltf("/models/simsar/medina/windmill.glb")
      .then((gltf) => {
        if (disposed) return;
        const mountGrp = new THREE.Group();
        mountGrp.position.set(-134, 0.2, -134);
        mountGrp.rotation.y = Math.PI / 4;
        const wm = fitModelToFootprint(gltf.scene, 8.5, 13.5);
        wm.updateMatrixWorld(true);
        const wmBox = new THREE.Box3().setFromObject(wm);
        const wmSize = new THREE.Vector3();
        wmBox.getSize(wmSize);
        mountGrp.add(wm);
        scene.add(mountGrp);

        loadCachedGltf("/models/simsar/medina/blade.glb")
          .then((bGltf) => {
            if (disposed) return;
            const bClone = bGltf.scene.clone(true);
            bClone.updateMatrixWorld(true);
            const bBox = new THREE.Box3().setFromObject(bClone);
            const bSize = new THREE.Vector3();
            const bCenter = new THREE.Vector3();
            bBox.getSize(bSize);
            bBox.getCenter(bCenter);
            const bScale = 7.2 / Math.max(0.01, bSize.x, bSize.y, bSize.z);
            bClone.scale.multiplyScalar(bScale);
            bClone.position.set(-bCenter.x * bScale, -bCenter.y * bScale, -bCenter.z * bScale);
            const pivot = new THREE.Group();
            pivot.position.set(0, wmSize.y * 0.68, wmSize.z * 0.5 + 0.2);
            pivot.add(bClone);
            mountGrp.add(pivot);
            windmillSpinner = pivot;
          })
          .catch(() => {});
      })
      .catch(() => {});

    // Offshore Atlantic Yachts & Ships off South Corniche!
    const yachtGroups: Array<{ grp: THREE.Group; baseX: number; speed: number }> = [];
    [
      { url: "/models/simsar/maritime/ship-large.glb", x: -55, z: 176, span: 15, spd: 3.2 },
      { url: "/models/simsar/maritime/ship-medium.glb", x: 45, z: 168, span: 11, spd: -4.1 },
    ].forEach((sh) => {
      loadCachedGltf(sh.url)
        .then((gltf) => {
          if (disposed) return;
          const g = fitModelToFootprint(gltf.scene, sh.span, sh.span * 1.2);
          g.position.set(sh.x, -1.4, sh.z);
          g.rotation.y = sh.spd > 0 ? Math.PI / 2 : -Math.PI / 2;
          scene.add(g);
          yachtGroups.push({ grp: g, baseX: sh.x, speed: sh.spd });
        })
        .catch(() => {});
    });

    const balloon = buildRoyalHotAirBalloon();
    balloon.group.scale.setScalar(2.8);
    balloon.group.position.set(0, 46, -80);
    scene.add(balloon.group);

    // 6. Stunt Ramps & Glowing Turbo Chevron Strips!
    const rampMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.25,
      roughness: 0.4,
    });
    for (const ramp of CITY_STUNT_RAMPS) {
      // Wedge geometry ascending from -length/2 (y=0) to +length/2 (y=height)
      const shape = new THREE.Shape();
      shape.moveTo(-ramp.length * 0.5, 0);
      shape.lineTo(ramp.length * 0.5, 0);
      shape.lineTo(ramp.length * 0.5, ramp.height);
      shape.closePath();
      const wedgeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: ramp.width,
        bevelEnabled: false,
      });
      wedgeGeo.translate(0, 0, -ramp.width * 0.5);
      // Shape X is along length; rotate -90 deg around Y so +ShapeX maps to +Z!
      wedgeGeo.rotateY(-Math.PI / 2);

      const rMesh = new THREE.Mesh(wedgeGeo, rampMat);
      rMesh.position.set(ramp.x, 0.02, ramp.z);
      rMesh.rotation.y = ramp.yaw;
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      scene.add(rMesh);
    }

    const chevronTex = createChevronPadTexture();
    const turboPadMat = new THREE.MeshBasicMaterial({ map: chevronTex });
    for (const pad of CITY_TURBO_PADS) {
      const pMesh = new THREE.Mesh(new THREE.PlaneGeometry(pad.width, pad.length), turboPadMat);
      pMesh.rotation.x = -Math.PI / 2;
      pMesh.rotation.z = -pad.yaw;
      pMesh.position.set(pad.x, 0.055, pad.z);
      scene.add(pMesh);
    }

    // 7. 64+ Ragdoll Destructible Street Props (Sidewalk Cafés, Stalls, Carts, Cones, Barrels)!
    const destructibleRuntimes: DestructiblePropRuntime[] = [];
    for (const dSpec of CITY_DESTRUCTIBLES) {
      const grp = new THREE.Group();
      grp.position.set(dSpec.x, 0.36, dSpec.z);
      grp.rotation.y = dSpec.yaw;
      scene.add(grp);

      if (dSpec.kind === "CAFE_TABLE") {
        // Sidewalk Moroccan Café Table + Striped Umbrella + Chairs!
        loadCachedGltf("/models/furniture/tableRound.glb")
          .then((g) => {
            if (!disposed) grp.add(fitModelToFootprint(g.scene, 1.5, 1.3));
          })
          .catch(() => {});
        const umbrella = new THREE.Mesh(
          new THREE.ConeGeometry(1.35, 0.55, 10),
          new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55 })
        );
        umbrella.position.y = 2.15;
        umbrella.castShadow = true;
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 2.1, 6),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0 })
        );
        pole.position.y = 1.05;
        grp.add(pole, umbrella);
      } else {
        const glbMap: Record<string, [string, number, number]> = {
          STALL_RED: ["/models/ksida/fantasy/stall-red.glb", 2.4, 2.6],
          STALL_GREEN: ["/models/ksida/fantasy/stall-green.glb", 2.4, 2.6],
          CART: ["/models/simsar/medina/cart-high.glb", 2.0, 2.2],
          CONE: ["/models/cars/cone.glb", 0.95, 1.1],
          BARREL: ["/models/food/barrel.glb", 1.15, 1.35],
        };
        const [url, sp, mh] = glbMap[dSpec.kind] || glbMap.CONE;
        loadCachedGltf(url)
          .then((g) => {
            if (!disposed) grp.add(fitModelToFootprint(g.scene, sp, mh));
          })
          .catch(() => {});
      }

      destructibleRuntimes.push({
        id: dSpec.id,
        homeX: dSpec.x,
        homeZ: dSpec.z,
        homeYaw: dSpec.yaw,
        x: dSpec.x,
        y: 0.36,
        z: dSpec.z,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        rz: 0,
        smashedUntil: 0,
        group: grp,
      });
    }

    // 8. Crazy-Taxi 3D Overhead Floating Compass Arrow + Destination Drop-Off Skybeam!
    const compassGroup = new THREE.Group();
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 1.25);
    arrowShape.lineTo(0.82, -0.35);
    arrowShape.lineTo(0.32, -0.18);
    arrowShape.lineTo(0.32, -1.05);
    arrowShape.lineTo(-0.32, -1.05);
    arrowShape.lineTo(-0.32, -0.18);
    arrowShape.lineTo(-0.82, -0.35);
    arrowShape.closePath();

    const arrowGeo = new THREE.ExtrudeGeometry(arrowShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    arrowGeo.rotateX(Math.PI / 2);
    arrowGeo.translate(0, 0.13, 0);

    const compassMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.35,
    });
    const compassMesh = new THREE.Mesh(arrowGeo, compassMat);
    compassGroup.add(compassMesh);
    scene.add(compassGroup);

    // Drop-Off Destination Skybeam Group (visible whenever carrying a passenger!)
    const dropoffGroup = new THREE.Group();
    dropoffGroup.visible = false;
    const dropRing = new THREE.Mesh(
      new THREE.TorusGeometry(5.6, 0.36, 12, 40),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    dropRing.rotation.x = Math.PI / 2;
    dropRing.position.y = 0.25;
    dropoffGroup.add(dropRing);

    const dropBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 5.4, 34, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    dropBeam.position.y = 17;
    dropoffGroup.add(dropBeam);

    const dropBadge = createTextBadgeSprite(
      "🏁 نزل الكليان هنا!",
      "rgba(120, 53, 15, 0.92)",
      "#fde047",
      "#fef08a",
      7.2,
      1.75
    );
    dropBadge.sprite.position.set(0, 6.8, 0);
    dropoffGroup.add(dropBadge.sprite);
    scene.add(dropoffGroup);

    // 9. Armored Bank Cash Van (`van.glb`) + AI Gendarmerie Police Interceptor (`police.glb`)!
    const cashVanGroup = new THREE.Group();
    scene.add(cashVanGroup);
    loadCachedGltf("/models/cars/van.glb")
      .then((gltf) => {
        if (disposed) return;
        const m = gltf.scene.clone(true);
        m.scale.setScalar(1.62);
        m.traverse((n) => {
          const mesh = n as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            if ((mesh.material as THREE.MeshStandardMaterial)?.isMeshStandardMaterial) {
              mesh.material = recolorKenneyCarMaterial(
                mesh.material as THREE.MeshStandardMaterial,
                0xeab308
              );
            }
          }
        });
        cashVanGroup.add(m);
      })
      .catch(() => {});
    const vanBadge = createTextBadgeSprite(
      "🚐 فورگون البانكة 💰",
      "rgba(20, 83, 45, 0.92)",
      "#facc15",
      "#fef08a",
      5.2,
      1.25
    );
    vanBadge.sprite.position.set(0, 3.5, 0);
    cashVanGroup.add(vanBadge.sprite);

    const policeGroup = new THREE.Group();
    scene.add(policeGroup);
    loadCachedGltf("/models/cars/police.glb")
      .then((gltf) => {
        if (disposed) return;
        const m = gltf.scene.clone(true);
        m.scale.setScalar(1.48);
        m.traverse((n) => {
          if ((n as THREE.Mesh).isMesh) {
            n.castShadow = true;
            n.receiveShadow = true;
          }
        });
        policeGroup.add(m);
      })
      .catch(() => {});
    const polStrobeRed = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    polStrobeRed.position.set(-0.35, 1.85, 0);
    const polStrobeBlue = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
    );
    polStrobeBlue.position.set(0.35, 1.85, 0);
    policeGroup.add(polStrobeRed, polStrobeBlue);
    const polBadge = createTextBadgeSprite(
      "🚓 الجدارمية 🚨",
      "rgba(30, 58, 138, 0.92)",
      "#60a5fa",
      "#ffffff",
      4.4,
      1.15
    );
    polBadge.sprite.position.set(0, 3.1, 0);
    policeGroup.add(polBadge.sprite);

    // Preload rigged passenger character (`character.glb`) & 3D coin (`coin.glb`)
    let characterGltfCache: GLTF | null = null;
    loadCachedGltf("/models/simsar/props/character.glb")
      .then((g) => {
        characterGltfCache = g;
      })
      .catch(() => {});

    let coinTemplateGroup: THREE.Group | null = null;
    loadCachedGltf("/models/simsar/props/coin.glb")
      .then((g) => {
        coinTemplateGroup = fitModelToFootprint(g.scene, 1.85, 1.85);
      })
      .catch(() => {});

    // Helper: Create Rigged Animated Passenger Mesh
    const buildPassengerCharacter = (
      outfitHex: number,
      heightSpan = 2.05
    ): { group: THREE.Group; mixer: THREE.AnimationMixer | null } => {
      const grp = new THREE.Group();
      let mixer: THREE.AnimationMixer | null = null;

      if (characterGltfCache) {
        const cloned = SkeletonUtils.clone(characterGltfCache.scene);
        cloned.scale.setScalar(heightSpan * 0.92);
        cloned.traverse((n) => {
          if ((n as THREE.Mesh).isMesh) {
            n.castShadow = true;
          }
        });
        grp.add(cloned);
        if (characterGltfCache.animations.length > 0) {
          mixer = new THREE.AnimationMixer(cloned);
          const waveClip =
            characterGltfCache.animations.find((c) => /wave|jump|dance|walk|idle/i.test(c.name)) ||
            characterGltfCache.animations[0];
          if (waveClip) {
            mixer.clipAction(waveClip).play();
          }
        }
      } else {
        // Immediate stylized fallback until GLB resolves
        const body = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.32, 0.72, 6, 12),
          new THREE.MeshStandardMaterial({ color: outfitHex, roughness: 0.45 })
        );
        body.position.y = 0.75;
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 12, 10),
          new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 })
        );
        head.position.y = 1.48;
        grp.add(body, head);
      }

      // Colored VIP / Outfit Ring Aura around feet
      const aura = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.68, 18),
        new THREE.MeshBasicMaterial({ color: outfitHex, side: THREE.DoubleSide })
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.06;
      grp.add(aura);

      return { group: grp, mixer };
    };

    // Helper: Build Playable Taxi Rig for Any Vehicle ID
    const taxiRigs = new Map<string, TaxiVisualRig>();

    const createTaxiRig = (driver: TaxiDriverState): TaxiVisualRig => {
      const spec = TAXI_VEHICLES[driver.vehicle] || TAXI_VEHICLES.PETIT_CASA;
      const root = new THREE.Group();
      const chassis = new THREE.Group();
      root.add(chassis);

      const frontPivots: THREE.Group[] = [];
      const wheels: THREE.Object3D[] = [];

      loadCachedGltf(spec.glbPath)
        .then((gltf) => {
          if (disposed) return;
          const carModel = gltf.scene.clone(true);
          carModel.scale.setScalar(1.42);
          const keepOrig = driver.vehicle === "GENDARMERIE_GT";
          carModel.traverse((n) => {
            const mesh = n as THREE.Mesh;
            if (mesh.isMesh) {
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              if ((mesh.material as THREE.MeshStandardMaterial)?.isMeshStandardMaterial) {
                mesh.material = recolorKenneyCarMaterial(
                  mesh.material as THREE.MeshStandardMaterial,
                  spec.paintHex,
                  keepOrig
                );
              }
            }
          });

          carModel.traverse((n) => {
            const nm = (n.name || "").toLowerCase();
            if (nm.startsWith("wheel-front")) {
              const parent = n.parent;
              if (parent) {
                const piv = new THREE.Group();
                piv.position.copy(n.position);
                parent.add(piv);
                n.position.set(0, 0, 0);
                piv.add(n);
                frontPivots.push(piv);
              }
              wheels.push(n);
            } else if (nm.startsWith("wheel-back") && nm !== "wheel-back") {
              wheels.push(n);
            }
          });

          chassis.add(carModel);
        })
        .catch(() => {});

      // Iconic Moroccan Taxi Roof Lightbox on Petit Taxis & Grand 240!
      if (
        driver.vehicle === "PETIT_CASA" ||
        driver.vehicle === "PETIT_KECH" ||
        driver.vehicle === "GRAND_240"
      ) {
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(0.86, 0.24, 0.28),
          new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xfacc15,
            emissiveIntensity: 0.45,
          })
        );
        sign.position.set(0, 1.82, -0.05);
        chassis.add(sign);
      }

      const sirens: THREE.Mesh[] = [];
      if (driver.vehicle === "GENDARMERIE_GT") {
        const sr = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.16, 0.2),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        sr.position.set(-0.26, 1.72, -0.04);
        const sb = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.16, 0.2),
          new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
        );
        sb.position.set(0.26, 1.72, -0.04);
        chassis.add(sr, sb);
        sirens.push(sr, sb);
      }

      // Twin Atay Nitro Exhaust Flames
      const flames: THREE.Mesh[] = [];
      const flameGeo = new THREE.ConeGeometry(0.2, 1.25, 10);
      flameGeo.rotateX(-Math.PI / 2);
      for (const sx of [-0.46, 0.46]) {
        const fl = new THREE.Mesh(
          flameGeo,
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.9,
          })
        );
        fl.position.set(sx, 0.42, -2.15);
        fl.visible = false;
        chassis.add(fl);
        flames.push(fl);
      }

      // Rear Drift Sparks
      const driftSparks: THREE.Mesh[] = [];
      const spGeo = new THREE.OctahedronGeometry(0.26, 0);
      for (const sx of [-0.85, 0.85]) {
        const sp = new THREE.Mesh(
          spGeo,
          new THREE.MeshBasicMaterial({ color: 0xfacc15 })
        );
        sp.position.set(sx, 0.25, -1.25);
        sp.visible = false;
        chassis.add(sp);
        driftSparks.push(sp);
      }

      // Post-Hijack Getaway Shield Aura
      const shieldMesh = new THREE.Mesh(
        new THREE.SphereGeometry(2.35, 16, 12),
        new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0.22,
          wireframe: true,
        })
      );
      shieldMesh.position.y = 1.0;
      shieldMesh.visible = false;
      root.add(shieldMesh);

      // Visible Cheering Passenger Riding Atop/Inside Taxi When Carrying a Fare!
      const riderBuilt = buildPassengerCharacter(0xfacc15, 1.35);
      riderBuilt.group.position.set(0, 1.58, -0.35);
      riderBuilt.group.visible = false;
      chassis.add(riderBuilt.group);

      const namePlate = createTextBadgeSprite(
        `${spec.emoji} ${driver.nickname}`,
        "rgba(15, 23, 42, 0.86)",
        driver.accentHex,
        "#ffffff",
        4.6,
        1.15
      );
      namePlate.sprite.position.set(0, 2.95, 0);
      root.add(namePlate.sprite);

      scene.add(root);
      return {
        root,
        chassis,
        vehicle: driver.vehicle,
        frontPivots,
        wheels,
        flames,
        driftSparks,
        sirens,
        shieldMesh,
        riderGroup: riderBuilt.group,
        riderMixer: riderBuilt.mixer,
        namePlate,
        wheelSpin: 0,
      };
    };

    // Dynamic Collections for Beacons, Coins, Flying Passengers, Sparks & World Popups
    const beaconRigs = new Map<string, BeaconVisualRig>();
    const coinMeshes = new Map<string, THREE.Group>();
    const activeArcs: FlyingPassengerArc[] = [];
    const sparkParticles: WorldSparkParticle[] = [];
    const worldPopups: FloatingWorldPopup[] = [];

    const sparkBoxGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);

    const spawnBurstSparks = (x: number, y: number, z: number, colorHex: number, count = 12) => {
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(
          sparkBoxGeo,
          new THREE.MeshBasicMaterial({ color: colorHex })
        );
        m.position.set(x, y, z);
        scene.add(m);
        const ang = Math.random() * Math.PI * 2;
        const spd = 4 + Math.random() * 9;
        sparkParticles.push({
          mesh: m,
          vx: Math.cos(ang) * spd,
          vy: 4 + Math.random() * 7,
          vz: Math.sin(ang) * spd,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.25,
        });
      }
    };

    const spawnWorldPopup = (x: number, y: number, z: number, text: string, borderHex = "#fde047") => {
      const b = createTextBadgeSprite(text, "rgba(15,23,42,0.92)", borderHex, "#fef08a", 4.2, 1.1);
      b.sprite.position.set(x, y, z);
      scene.add(b.sprite);
      worldPopups.push({
        sprite: b.sprite,
        vy: 3.4,
        life: 0,
        maxLife: 1.05,
      });
    };

    // Resize Observer for 100dvh Mobile Portrait Responsiveness
    const handleResize = () => {
      if (!mount || disposed) return;
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(mount);

    // Camera smoothed state
    const camPos = new THREE.Vector3(0, 8, 46);
    const camLook = new THREE.Vector3(0, 1.5, 30);
    let camShake = 0;
    let driftTipTimer = 0;
    let lastFrameTime = performance.now();
    let rafId = 0;

    const animate = () => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(animate);

      const nowPerf = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowPerf - lastFrameTime) / 1000));
      lastFrameTime = nowPerf;
      const elapsed = nowPerf * 0.001;
      const now = Date.now();

      const snap = latestPropsRef.current;
      const me = driversRef.current[snap.myId];
      const kin = localKinRef.current;
      const inp = driveInputRef.current;

      skyMat.uniforms.uTime.value = elapsed;
      oceanMat.uniforms.uTime.value = elapsed;
      if (windmillSpinner) windmillSpinner.rotation.z = -elapsed * 1.6;

      // Sway coastal palms & sail yachts
      swayPalms.forEach((p, idx) => {
        p.rotation.z = Math.sin(elapsed * 1.5 + idx) * 0.04;
      });
      for (const y of yachtGroups) {
        y.grp.position.x = y.baseX + Math.sin(elapsed * 0.2 + y.baseX) * 28;
        y.grp.position.y = -1.42 + Math.sin(elapsed * 1.8 + y.baseX) * 0.14;
      }
      balloon.group.position.x = Math.sin(elapsed * 0.12) * 55;
      balloon.group.position.y = 44 + Math.sin(elapsed * 0.6) * 1.6;

      // A. Step Local Taxi Physics & Interactions (60Hz Zero-Latency!)
      const canDrive = snap.phase === "PLAYING" && now >= snap.countdownEndsAt;
      const effectiveInput: TaxiDriveInput = canDrive
        ? inp
        : {
            throttle: 0,
            steer: inp.steer,
            driftHeld: false,
            hopRequested: false,
            nitroHeld: false,
            brakeReverseHeld: false,
          };

      const myVeh = me?.vehicle || "PETIT_CASA";
      stepTaxiKinematics(
        kin,
        effectiveInput,
        myVeh,
        dt,
        now,
        snap.mode === "GOLD_RUSH" ? 1.85 : 1.0
      );
      driveInputRef.current.hopRequested = false;

      if (kin.hitTurboPad) {
        taxiSfx.playTurboBoost();
        camShake = Math.max(camShake, 0.25);
        spawnBurstSparks(kin.x, kin.y + 0.5, kin.z, 0x22d3ee, 10);
      }
      if (kin.landedBigJumpDh > 0) {
        snap.onStuntBonus(kin.landedBigJumpDh, false);
        spawnWorldPopup(kin.x, kin.y + 3.2, kin.z, `🚀 قفزة خطيرة +${kin.landedBigJumpDh} DH!`, "#22d3ee");
        camShake = Math.max(camShake, 0.22);
      }
      if (kin.wallHitImpact > 8.5) {
        camShake = Math.max(camShake, Math.min(0.32, kin.wallHitImpact * 0.015));
        spawnBurstSparks(kin.x, kin.y + 0.6, kin.z, 0xf97316, 7);
      }

      // Live Drift Stunt Tip Accumulator while carrying a passenger!
      if (canDrive && kin.drifting && kin.speed > 13) {
        driftTipTimer += dt;
        if (driftTipTimer >= 0.85) {
          driftTipTimer = 0;
          snap.onStuntBonus(15, false);
          spawnWorldPopup(kin.x, kin.y + 2.8, kin.z, "💨 دريفت +15 DH!", "#facc15");
        }
      } else {
        driftTipTimer = Math.max(0, driftTipTimer - dt * 0.5);
      }

      const nitroFiring = canDrive && inp.nitroHeld && kin.nitro > 2 && !inp.brakeReverseHeld;
      snap.onLocalPosTick(nitroFiring);

      // Local Pickup / Drop-Off / Coin / Cash-Van / Rival Hijack Checks!
      if (canDrive && me) {
        if (me.carriedFare) {
          const dDrop = Math.hypot(me.carriedFare.destX - kin.x, me.carriedFare.destZ - kin.z);
          if (dDrop < 7.8) {
            spawnBurstSparks(me.carriedFare.destX, 1.2, me.carriedFare.destZ, 0xfacc15, 22);
            camShake = Math.max(camShake, 0.26);
            snap.onClaimDropoff(me.carriedFare.beaconId, me.carriedFare.tipDh);
          }
        } else {
          for (const b of beaconsRef.current) {
            if (Math.hypot(b.pickupX - kin.x, b.pickupZ - kin.z) < 7.0) {
              spawnBurstSparks(b.pickupX, 1.0, b.pickupZ, b.isVip ? 0xfacc15 : 0x10b981, 16);
              snap.onClaimPickup(b.id);
              break;
            }
          }
        }

        // Grab 3D Gold Coins
        for (const coin of coinsRef.current) {
          if (Math.hypot(coin.x - kin.x, coin.z - kin.z) < 4.3) {
            spawnBurstSparks(coin.x, 0.9, coin.z, 0xfacc15, 10);
            spawnWorldPopup(coin.x, 2.2, coin.z, `🪙 +${coin.valueDh} DH!`, "#facc15");
            snap.onClaimCoinGrab(coin.id);
            break;
          }
        }

        // Ram Armored Cash Van!
        const van = cashVanRef.current;
        const dVan = Math.hypot(van.x - kin.x, van.z - kin.z);
        if (dVan < 3.8) {
          const colVan = resolveTaxiVsTaxiCollision(
            {
              x: kin.x,
              z: kin.z,
              vx: kin.vx,
              vz: kin.vz,
              mass: TAXI_VEHICLES[myVeh].mass,
            },
            { x: van.x, z: van.z, vx: Math.sin(van.yaw) * van.speed, vz: Math.cos(van.yaw) * van.speed, mass: 1.9 }
          );
          if (colVan.collided && colVan.impactSpeed > 7.5) {
            camShake = Math.max(camShake, 0.35);
            spawnBurstSparks(colVan.midX, 1.2, colVan.midZ, 0xfacc15, 20);
            snap.onClaimVanHit(colVan.midX, colVan.midZ);
          }
        }

        // Local Car vs Rival Taxis Elastic Ram + FARE HIJACK!
        for (const other of Object.values(driversRef.current)) {
          if (other.id === snap.myId) continue;
          const peer = peersRef.current.get(other.id);
          const ox = peer ? peer.x : other.x;
          const oz = peer ? peer.z : other.z;
          const ovx = peer ? peer.vx : other.vx;
          const ovz = peer ? peer.vz : other.vz;
          const otherMass = TAXI_VEHICLES[other.vehicle]?.mass || 1.0;

          const col = resolveTaxiVsTaxiCollision(
            { x: kin.x, z: kin.z, vx: kin.vx, vz: kin.vz, mass: TAXI_VEHICLES[myVeh].mass },
            { x: ox, z: oz, vx: ovx, vz: ovz, mass: otherMass }
          );
          if (col.collided) {
            camShake = Math.max(camShake, Math.min(0.4, col.impactSpeed * 0.02));
            spawnBurstSparks(col.midX, 0.9, col.midZ, 0xf97316, 14);
            const hijackThreshold = nitroFiring || now < kin.turboPadUntil ? 8.5 : 11.5;
            if (!me.carriedFare && other.carriedFare && col.impactSpeed >= hijackThreshold) {
              snap.onClaimHijack(other.id, col.midX, col.midZ);
            }
          }
        }
      }

      // B. Ragdoll Destructible Sidewalk Cafés, Stalls, Carts & Barrels!
      for (const prop of destructibleRuntimes) {
        if (prop.smashedUntil === 0) {
          // Check collision with local taxi
          if (kin.speed > 3.5 && Math.hypot(prop.x - kin.x, prop.z - kin.z) < 2.65) {
            prop.smashedUntil = now + 12_000;
            prop.vx = kin.vx * 0.72 + (Math.random() - 0.5) * 8;
            prop.vy = 7.5 + Math.random() * 5.5;
            prop.vz = kin.vz * 0.72 + (Math.random() - 0.5) * 8;
            prop.rx = (Math.random() - 0.5) * 14;
            prop.rz = (Math.random() - 0.5) * 14;
            kin.nitro = Math.min(100, kin.nitro + 12);
            taxiSfx.playPropSmash();
            spawnBurstSparks(prop.x, 1.0, prop.z, 0xfbbf24, 9);
            if (canDrive) {
              snap.onStuntBonus(10, true);
              spawnWorldPopup(prop.x, 2.4, prop.z, "☕ +10 DH • +نيترو!", "#fbbf24");
            }
          }
        } else if (now < prop.smashedUntil) {
          if (prop.y > -3.5) {
            prop.vy -= 22 * dt;
            prop.x += prop.vx * dt;
            prop.y += prop.vy * dt;
            prop.z += prop.vz * dt;
            prop.group.position.set(prop.x, prop.y, prop.z);
            prop.group.rotation.x += prop.rx * dt;
            prop.group.rotation.z += prop.rz * dt;
            if (prop.y < 0.2 && prop.vy < 0) {
              prop.group.visible = false;
              prop.y = -5;
            }
          }
        } else {
          // Respawn cleanly at sidewalk home!
          prop.smashedUntil = 0;
          prop.x = prop.homeX;
          prop.y = 0.36;
          prop.z = prop.homeZ;
          prop.group.position.set(prop.homeX, 0.36, prop.homeZ);
          prop.group.rotation.set(0, prop.homeYaw, 0);
          prop.group.visible = true;
        }
      }

      // C. Sync All Playable & Bot Taxi 3D Rigs!
      const activeDriverIds = new Set<string>();
      for (const drv of Object.values(driversRef.current)) {
        activeDriverIds.add(drv.id);
        let rig = taxiRigs.get(drv.id);
        if (rig && rig.vehicle !== drv.vehicle) {
          scene.remove(rig.root);
          taxiRigs.delete(drv.id);
          rig = undefined;
        }
        if (!rig) {
          rig = createTaxiRig(drv);
          taxiRigs.set(drv.id, rig);
        }

        const isMe = drv.id === snap.myId;
        let rx = drv.x;
        let ry = drv.y;
        let rz = drv.z;
        let ryaw = drv.yaw;
        let rspd = drv.speed;
        let rPitch = 0;
        let rRoll = 0;
        let rDrift = false;
        let rNitro = false;

        if (isMe) {
          rx = kin.x;
          ry = kin.y;
          rz = kin.z;
          ryaw = kin.yaw;
          rspd = kin.speed;
          rPitch = kin.pitch;
          rRoll = kin.roll;
          rDrift = kin.drifting;
          rNitro = nitroFiring || now < kin.turboPadUntil;
        } else {
          const peer = peersRef.current.get(drv.id);
          if (peer) {
            // Smooth visual dead-reckoning interpolation!
            rx = THREE.MathUtils.lerp(rig.root.position.x, peer.x, Math.min(1, dt * 13));
            ry = THREE.MathUtils.lerp(rig.root.position.y, peer.y, Math.min(1, dt * 13));
            rz = THREE.MathUtils.lerp(rig.root.position.z, peer.z, Math.min(1, dt * 13));
            let yDiff = ((peer.yaw - rig.root.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
            if (yDiff < -Math.PI) yDiff += Math.PI * 2;
            ryaw = rig.root.rotation.y + yDiff * Math.min(1, dt * 13);
            rspd = peer.speed;
            rDrift = peer.drifting;
            rNitro = peer.nitroActive;
          }
        }

        rig.root.position.set(rx, ry, rz);
        rig.root.rotation.y = ryaw;
        rig.chassis.rotation.x = rPitch;
        rig.chassis.rotation.z = rRoll;

        // Spin wheels & steer front tires
        rig.wheelSpin += rspd * dt * 2.2;
        for (const w of rig.wheels) {
          w.rotation.x = rig.wheelSpin;
        }
        const steerVisual = isMe ? -inp.steer * 0.42 : 0;
        for (const fp of rig.frontPivots) {
          fp.rotation.y = steerVisual;
        }

        for (const fl of rig.flames) {
          fl.visible = rNitro;
          if (rNitro) {
            fl.scale.setScalar(0.85 + Math.sin(elapsed * 42) * 0.25);
          }
        }
        for (const sp of rig.driftSparks) {
          sp.visible = rDrift;
          if (rDrift) sp.rotation.y += dt * 14;
        }
        rig.sirens.forEach((s, idx) => {
          s.visible = Math.floor(elapsed * 9 + idx) % 2 === 0;
        });

        rig.shieldMesh.visible = now < drv.shieldUntil;
        if (rig.shieldMesh.visible) {
          rig.shieldMesh.rotation.y = elapsed * 2.5;
        }

        rig.riderGroup.visible = Boolean(drv.carriedFare);
        if (rig.riderMixer && rig.riderGroup.visible) {
          rig.riderMixer.update(dt);
        }

        // Update overhead nameplate (shows Taunt bubble OR VIP Fare badge OR Cash!)
        const activeTaunt =
          drv.lastTauntId && now - drv.lastTauntAt < 3400
            ? TAXI_TAUNTS[drv.lastTauntId]
            : null;
        if (activeTaunt) {
          rig.namePlate.updateText(
            activeTaunt.bubbleAr,
            "rgba(124, 45, 18, 0.95)",
            "#fde047"
          );
        } else if (drv.carriedFare) {
          const per = PASSENGER_PERSONAS[drv.carriedFare.personaIndex];
          rig.namePlate.updateText(
            `${per?.emoji || "🙋‍♂️"} ${drv.nickname} • ${drv.cashDh} DH`,
            drv.carriedFare.isVip ? "rgba(120, 53, 15, 0.92)" : "rgba(6, 78, 59, 0.92)",
            drv.carriedFare.isVip ? "#fde047" : "#34d399"
          );
        } else {
          rig.namePlate.updateText(
            `${TAXI_VEHICLES[drv.vehicle]?.emoji || "🚕"} ${drv.nickname} • ${drv.cashDh} DH`,
            "rgba(15, 23, 42, 0.86)",
            drv.accentHex
          );
        }
        rig.namePlate.sprite.visible = !isMe || Boolean(activeTaunt);
      }

      for (const [id, rig] of taxiRigs.entries()) {
        if (!activeDriverIds.has(id)) {
          scene.remove(rig.root);
          taxiRigs.delete(id);
        }
      }

      // D. Sync Waiting 3D Passenger Beacons!
      const activeBeaconIds = new Set<string>();
      for (const b of beaconsRef.current) {
        activeBeaconIds.add(b.id);
        let bRig = beaconRigs.get(b.id);
        if (!bRig) {
          const persona = PASSENGER_PERSONAS[b.personaIndex] || PASSENGER_PERSONAS[0];
          const root = new THREE.Group();
          root.position.set(b.pickupX, 0.05, b.pickupZ);

          const colHex = b.isVip ? 0xfacc15 : 0x10b981;
          const ringMesh = new THREE.Mesh(
            new THREE.TorusGeometry(4.8, 0.28, 10, 32),
            new THREE.MeshBasicMaterial({ color: colHex })
          );
          ringMesh.rotation.x = Math.PI / 2;
          ringMesh.position.y = 0.2;
          root.add(ringMesh);

          const beamMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(3.8, 4.4, b.isVip ? 26 : 18, 20, 1, true),
            new THREE.MeshBasicMaterial({
              color: colHex,
              transparent: true,
              opacity: b.isVip ? 0.24 : 0.16,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          beamMesh.position.y = b.isVip ? 13 : 9;
          root.add(beamMesh);

          const charBuilt = buildPassengerCharacter(persona.outfitHex, 2.2);
          root.add(charBuilt.group);

          const badge = createTextBadgeSprite(
            `${persona.emoji} ${b.baseFareDh} DH${b.isVip ? " VIP" : ""}`,
            b.isVip ? "rgba(120, 53, 15, 0.94)" : "rgba(6, 78, 59, 0.92)",
            b.isVip ? "#fde047" : "#34d399",
            "#ffffff",
            5.6,
            1.38
          );
          badge.sprite.position.set(0, 4.8, 0);
          root.add(badge.sprite);

          scene.add(root);
          bRig = {
            root,
            ringMesh,
            beamMesh,
            badge,
            mixer: charBuilt.mixer,
          };
          beaconRigs.set(b.id, bRig);
        }

        const pulse = 1 + Math.sin(elapsed * 5.2) * 0.08;
        bRig.ringMesh.scale.setScalar(pulse);
        if (bRig.mixer) bRig.mixer.update(dt);
        // Face passenger toward local taxi!
        bRig.root.rotation.y = Math.atan2(kin.x - b.pickupX, kin.z - b.pickupZ);
      }
      for (const [bid, bRig] of beaconRigs.entries()) {
        if (!activeBeaconIds.has(bid)) {
          scene.remove(bRig.root);
          beaconRigs.delete(bid);
        }
      }

      // E. Sync Spinning 3D Gold Coins, Armored Cash Van & Gendarmerie Cruiser!
      const activeCoinIds = new Set<string>();
      for (const c of coinsRef.current) {
        activeCoinIds.add(c.id);
        let cGrp = coinMeshes.get(c.id);
        if (!cGrp) {
          cGrp = new THREE.Group();
          if (coinTemplateGroup) {
            cGrp.add(coinTemplateGroup.clone(true));
          } else {
            const cyl = new THREE.Mesh(
              new THREE.CylinderGeometry(0.85, 0.85, 0.24, 16),
              new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.2 })
            );
            cyl.rotation.x = Math.PI / 2;
            cyl.position.y = 0.9;
            cGrp.add(cyl);
          }
          scene.add(cGrp);
          coinMeshes.set(c.id, cGrp);
        }
        cGrp.position.set(c.x, 0.35 + Math.sin(elapsed * 5 + c.x) * 0.22, c.z);
        cGrp.rotation.y = elapsed * 3.4;
      }
      for (const [cid, cGrp] of coinMeshes.entries()) {
        if (!activeCoinIds.has(cid)) {
          scene.remove(cGrp);
          coinMeshes.delete(cid);
        }
      }

      cashVanGroup.position.set(cashVanRef.current.x, 0.02, cashVanRef.current.z);
      cashVanGroup.rotation.y = cashVanRef.current.yaw;

      policeGroup.position.set(policeRef.current.x, 0.02, policeRef.current.z);
      policeGroup.rotation.y = policeRef.current.yaw;
      const sirenFlip = Math.floor(elapsed * 10) % 2 === 0;
      polStrobeRed.visible = sirenFlip;
      polStrobeBlue.visible = !sirenFlip;

      // F. Parabolic Passenger Leap & Hijack Arcs!
      while (arcQueueRef.current.length > 0) {
        const ev = arcQueueRef.current.shift()!;
        const built = buildPassengerCharacter(ev.outfitHex, 1.9);
        built.group.position.set(ev.fromX, 1.0, ev.fromZ);
        scene.add(built.group);
        activeArcs.push({
          id: ev.id,
          fromX: ev.fromX,
          fromZ: ev.fromZ,
          toDriverId: ev.toDriverId,
          elapsed: 0,
          duration: ev.isHijack ? 0.58 : 0.44,
          mesh: built.group,
        });
      }
      for (let i = activeArcs.length - 1; i >= 0; i--) {
        const a = activeArcs[i];
        a.elapsed += dt;
        const t = Math.min(1, a.elapsed / a.duration);
        const destRig = taxiRigs.get(a.toDriverId);
        const tx = destRig ? destRig.root.position.x : kin.x;
        const tz = destRig ? destRig.root.position.z : kin.z;
        const px = THREE.MathUtils.lerp(a.fromX, tx, t);
        const pz = THREE.MathUtils.lerp(a.fromZ, tz, t);
        const py = 1.0 + Math.sin(t * Math.PI) * 5.2;
        a.mesh.position.set(px, py, pz);
        a.mesh.rotation.y += dt * 10;
        if (t >= 1) {
          scene.remove(a.mesh);
          activeArcs.splice(i, 1);
        }
      }

      // G. Update Crazy-Taxi 3D Overhead Compass Arrow & Drop-Off Skybeam!
      let compassTargetX = 0;
      let compassTargetZ = 0;
      let hasCompassTarget = false;

      if (me?.carriedFare) {
        compassTargetX = me.carriedFare.destX;
        compassTargetZ = me.carriedFare.destZ;
        hasCompassTarget = true;
        compassMat.color.setHex(0xfacc15);
        compassMat.emissive.setHex(0xd97706);

        dropoffGroup.visible = true;
        dropoffGroup.position.set(me.carriedFare.destX, 0.04, me.carriedFare.destZ);
        dropRing.scale.setScalar(1 + Math.sin(elapsed * 6.5) * 0.1);
        dropBadge.updateText(
          `🏁 ${me.carriedFare.destNameAr} (+${me.carriedFare.baseFareDh + me.carriedFare.tipDh} DH)`,
          "rgba(120, 53, 15, 0.94)",
          "#fde047"
        );
      } else {
        dropoffGroup.visible = false;
        // Find highest-appeal passenger OR nearby hijackable VIP rival!
        let bestAppeal = -Infinity;
        for (const other of Object.values(driversRef.current)) {
          if (other.id === snap.myId || !other.carriedFare || now < other.shieldUntil) continue;
          const d = Math.hypot(other.x - kin.x, other.z - kin.z);
          if (d < 42) {
            const sc = 650 - d * 8;
            if (sc > bestAppeal) {
              bestAppeal = sc;
              compassTargetX = other.x;
              compassTargetZ = other.z;
              hasCompassTarget = true;
              compassMat.color.setHex(0xef4444);
              compassMat.emissive.setHex(0xb91c1c);
            }
          }
        }
        for (const b of beaconsRef.current) {
          const d = Math.hypot(b.pickupX - kin.x, b.pickupZ - kin.z);
          const sc = (b.isVip ? 500 : 320) - d * 2.4;
          if (sc > bestAppeal) {
            bestAppeal = sc;
            compassTargetX = b.pickupX;
            compassTargetZ = b.pickupZ;
            hasCompassTarget = true;
            compassMat.color.setHex(b.isVip ? 0xfacc15 : 0x10b981);
            compassMat.emissive.setHex(b.isVip ? 0xb45309 : 0x047857);
          }
        }
      }

      compassGroup.visible = hasCompassTarget;
      if (hasCompassTarget) {
        compassGroup.position.set(kin.x, kin.y + 3.45 + Math.sin(elapsed * 4.5) * 0.14, kin.z);
        compassGroup.rotation.y = Math.atan2(compassTargetX - kin.x, compassTargetZ - kin.z);
      }

      // H. Transient Spark Particles & Floating World Popups
      for (let i = sparkParticles.length - 1; i >= 0; i--) {
        const sp = sparkParticles[i];
        sp.life += dt;
        sp.vy -= 22 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.mesh.scale.setScalar(Math.max(0.05, 1 - sp.life / sp.maxLife));
        if (sp.life >= sp.maxLife) {
          scene.remove(sp.mesh);
          (sp.mesh.material as THREE.Material).dispose();
          sparkParticles.splice(i, 1);
        }
      }
      for (let i = worldPopups.length - 1; i >= 0; i--) {
        const wp = worldPopups[i];
        wp.life += dt;
        wp.sprite.position.y += wp.vy * dt;
        (wp.sprite.material as THREE.SpriteMaterial).opacity = Math.max(
          0,
          1 - wp.life / wp.maxLife
        );
        if (wp.life >= wp.maxLife) {
          scene.remove(wp.sprite);
          (wp.sprite.material as THREE.SpriteMaterial).map?.dispose();
          (wp.sprite.material as THREE.SpriteMaterial).dispose();
          worldPopups.splice(i, 1);
        }
      }

      // I. Lock Moving Shadow Camera onto Local Taxi for Razor-Sharp Shadows Everywhere!
      const snapShadowX = Math.round(kin.x * 0.5) * 2;
      const snapShadowZ = Math.round(kin.z * 0.5) * 2;
      sunLight.position.set(snapShadowX + 42, 68, snapShadowZ + 34);
      sunLight.target.position.set(snapShadowX, 0, snapShadowZ);
      sunLight.target.updateMatrixWorld();

      // J. Dynamic Mobile-Portrait Crazy-Taxi Chase Camera!
      const isPortrait = camera.aspect < 0.85;
      const highMode = snap.cameraPreset === "HIGH";
      const speedPull = Math.min(2.6, kin.speed * 0.065) + (nitroFiring ? 1.4 : 0);

      const followDist =
        (highMode ? 16.5 : 11.4) * (isPortrait ? 1.08 : 0.94) + speedPull;
      const followHeight =
        (highMode ? 11.8 : 6.4) * (isPortrait ? 1.08 : 0.92) + kin.y * 0.55;

      const driftSwing = kin.drifting ? inp.steer * 0.18 : inp.steer * 0.06;
      const camYaw = kin.yaw + driftSwing;

      const desiredCamX = kin.x - Math.sin(camYaw) * followDist;
      const desiredCamZ = kin.z - Math.cos(camYaw) * followDist;
      const desiredCamY = Math.max(3.2, kin.y + followHeight);

      camPos.x += (desiredCamX - camPos.x) * Math.min(1, dt * 8.5);
      camPos.y += (desiredCamY - camPos.y) * Math.min(1, dt * 7.5);
      camPos.z += (desiredCamZ - camPos.z) * Math.min(1, dt * 8.5);

      const lookAhead = highMode ? 7.5 : 9.2;
      const desiredLookX = kin.x + Math.sin(kin.yaw) * lookAhead;
      const desiredLookZ = kin.z + Math.cos(kin.yaw) * lookAhead;
      const desiredLookY = kin.y + (isPortrait ? 2.15 : 1.65);

      camLook.x += (desiredLookX - camLook.x) * Math.min(1, dt * 12);
      camLook.y += (desiredLookY - camLook.y) * Math.min(1, dt * 10);
      camLook.z += (desiredLookZ - camLook.z) * Math.min(1, dt * 12);

      if (camShake > 0.005) {
        camShake = Math.max(0, camShake - dt * 1.6);
        camera.position.set(
          camPos.x + (Math.random() - 0.5) * camShake,
          camPos.y + (Math.random() - 0.5) * camShake,
          camPos.z + (Math.random() - 0.5) * camShake
        );
      } else {
        camera.position.copy(camPos);
      }
      camera.lookAt(camLook);

      renderer.render(scene, camera);
    };

    // Snap initial camera right behind starting taxi
    const startMe = driversRef.current[latestPropsRef.current.myId];
    if (startMe) {
      camPos.set(
        startMe.x - Math.sin(startMe.yaw) * 12,
        7,
        startMe.z - Math.cos(startMe.yaw) * 12
      );
      camLook.set(startMe.x, 1.8, startMe.z);
    }

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full touch-none select-none overflow-hidden"
    />
  );
}
