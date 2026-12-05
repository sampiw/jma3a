"use client";

import * as THREE from "three";

export type CafeCharacterMood =
  | "IDLE"
  | "THINKING"
  | "SHOCKED"
  | "SMUG"
  | "STAREDOWN";

export type CafeEmoteKind = "STARE" | "SMIRK" | "TEA" | "FIRE";

export interface CafeCharacterHandle {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftPupil: THREE.Group;
  rightPupil: THREE.Group;
  leftUpperLid: THREE.Mesh;
  rightUpperLid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouthMesh: THREE.Mesh;
  handsGroup: THREE.Group;
  cardSlots: THREE.Mesh[];
  turnHaloMat: THREE.MeshBasicMaterial;
  seatIndex: number;
  baseYaw: number;
  blinkTimer: number;
  blinkProgress: number;
  mood: CafeCharacterMood;
  moodTimer: number;
  currentHeadYaw: number;
  currentHeadPitch: number;
  recoilZ: number;
  nodPhase: number;
}

interface CharacterArchetype {
  skinColor: string;
  outfitMain: string;
  outfitAccent: string;
  hairColor: string;
  irisColor: string;
  hatStyle: "TARBOUCHE" | "HEADSCARF" | "DJELLABA_HOOD" | "CASUAL_FADE";
  hasMustache: boolean;
  hasBeard: boolean;
}

const ARCHETYPES: readonly CharacterArchetype[] = [
  // 0: El Maalem (Classic crimson Fez Tarbouche, emerald café vest, silver-flecked mustache & beard)
  {
    skinColor: "#d9a074",
    outfitMain: "#065f46",
    outfitAccent: "#fbbf24",
    hairColor: "#27272a",
    irisColor: "#3b2314",
    hatStyle: "TARBOUCHE",
    hasMustache: true,
    hasBeard: true,
  },
  // 1: Lalla Khadija (Royal teal & gold Kaftan + silk emerald headscarf)
  {
    skinColor: "#e2b28b",
    outfitMain: "#0f766e",
    outfitAccent: "#f59e0b",
    hairColor: "#1c1917",
    irisColor: "#1e3a2f",
    hatStyle: "HEADSCARF",
    hasMustache: false,
    hasBeard: false,
  },
  // 2: Si Mustapha (Warm saffron-ochre Djellaba with pointed Qob hood & expressive brows)
  {
    skinColor: "#c88d62",
    outfitMain: "#b45309",
    outfitAccent: "#fef3c7",
    hairColor: "#44403c",
    irisColor: "#291a10",
    hatStyle: "DJELLABA_HOOD",
    hasMustache: true,
    hasBeard: false,
  },
  // 3: Chab Simo (Modern Casablanca café dark-walnut jacket + royal cobalt shirt)
  {
    skinColor: "#d69c72",
    outfitMain: "#1e3a8a",
    outfitAccent: "#e2e8f0",
    hairColor: "#18181b",
    irisColor: "#312e81",
    hatStyle: "CASUAL_FADE",
    hasMustache: false,
    hasBeard: true,
  },
];

/**
 * Build a charismatic stylized 3D Moroccan Café Opponent seated at the table.
 * Forward facing direction is +Z in local coordinates.
 */
export function buildMoroccanCafeCharacter(
  archetypeIdx: number,
  seatIndex: number,
  teamColorHex: string,
  backTexture: THREE.Texture
): CafeCharacterHandle {
  const arch = ARCHETYPES[Math.abs(archetypeIdx) % ARCHETYPES.length];
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: arch.skinColor,
    roughness: 0.62,
    metalness: 0.04,
  });
  const outfitMat = new THREE.MeshStandardMaterial({
    color: arch.outfitMain,
    roughness: 0.72,
    metalness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: arch.outfitAccent,
    roughness: 0.35,
    metalness: 0.65,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: arch.hairColor,
    roughness: 0.8,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: "#fafaf9",
    roughness: 0.78,
  });

  // Subtle glowing seat turn halo on the café chair level
  const turnHaloMat = new THREE.MeshBasicMaterial({
    color: teamColorHex,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const turnHalo = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.38, 28),
    turnHaloMat
  );
  turnHalo.rotation.x = -Math.PI / 2;
  turnHalo.position.y = 0.05;
  root.add(turnHalo);

  // Carved cedar Moroccan café chair back behind character
  const chairMat = new THREE.MeshStandardMaterial({
    color: "#3b1d0e",
    roughness: 0.45,
    metalness: 0.12,
  });
  const chairBack = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 2.5, 0.18),
    chairMat
  );
  chairBack.position.set(0, 1.35, -0.95);
  root.add(chairBack);

  const chairArch = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.11, 8, 20, Math.PI),
    accentMat
  );
  chairArch.position.set(0, 2.55, -0.95);
  root.add(chairArch);

  // Articulated Torso Group (breathes, leans forward on turn, recoils on shock!)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.25, 0);
  root.add(torsoGroup);

  // Sculpted shoulders & Moroccan vest/kaftan torso
  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 1.12, 1.85, 16),
    outfitMat
  );
  chest.position.set(0, 0.92, 0);
  chest.scale.set(1.12, 1, 0.72);
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Inner ivory collar / Moroccan Sfifa embroidery strip down the front
  const sfifa = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 1.4, 0.14),
    accentMat
  );
  sfifa.position.set(0, 1.05, 0.65);
  torsoGroup.add(sfifa);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.56, 0.28, 14),
    shirtMat
  );
  collar.position.set(0, 1.85, 0.02);
  torsoGroup.add(collar);

  // Rounded shoulders
  const shoulderGeo = new THREE.SphereGeometry(0.44, 12, 10);
  const leftShoulder = new THREE.Mesh(shoulderGeo, outfitMat);
  leftShoulder.position.set(-1.02, 1.58, 0.04);
  torsoGroup.add(leftShoulder);
  const rightShoulder = new THREE.Mesh(shoulderGeo, outfitMat);
  rightShoulder.position.set(1.02, 1.58, 0.04);
  torsoGroup.add(rightShoulder);

  // Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 0.42, 12),
    skinMat
  );
  neck.position.set(0, 2.08, 0.04);
  torsoGroup.add(neck);

  // =========================================================================
  // Articulated Head Group (Live Eye-Tracking + Blinking + Facial Moods!)
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.68, 0.08);
  torsoGroup.add(headGroup);

  // Sculpted stylized Moroccan head
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.68, 22, 18), skinMat);
  cranium.scale.set(0.95, 1.08, 0.96);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.15, 10, 8);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.64, -0.02, -0.02);
  headGroup.add(leftEar);
  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.position.set(0.64, -0.02, -0.02);
  headGroup.add(rightEar);

  // Sculpted nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 10), skinMat);
  nose.position.set(0, -0.04, 0.68);
  nose.rotation.x = Math.PI * 0.42;
  headGroup.add(nose);

  // Expressive Eyes (White Sclera + Trackable Iris/Pupil + Specular Catchlight + Eyelids)
  const scleraMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.14,
    metalness: 0.02,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: arch.irisColor,
    roughness: 0.12,
    metalness: 0.15,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: "#09090b" });
  const glintMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const lidMat = new THREE.MeshStandardMaterial({
    color: arch.skinColor,
    roughness: 0.65,
  });

  const buildEye = (side: -1 | 1) => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.25, 0.12, 0.56);
    headGroup.add(eyeSocket);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), scleraMat);
    sclera.scale.set(1.06, 0.94, 0.68);
    eyeSocket.add(sclera);

    const pupilGroup = new THREE.Group();
    pupilGroup.position.set(0, 0, 0.088);
    eyeSocket.add(pupilGroup);

    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.082, 16), irisMat);
    pupilGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.044, 14), pupilMat);
    pupil.position.z = 0.004;
    pupilGroup.add(pupil);

    // Bright catchlight glint — gives genuine "alive eyes looking at you" sparkle!
    const glint = new THREE.Mesh(new THREE.CircleGeometry(0.02, 10), glintMat);
    glint.position.set(0.025, 0.028, 0.008);
    pupilGroup.add(glint);

    // Animated upper eyelid hemisphere
    const upperLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.155, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      lidMat
    );
    upperLid.scale.set(1.08, 0.98, 0.74);
    upperLid.rotation.x = -0.75; // Open by default
    eyeSocket.add(upperLid);

    return { pupilGroup, upperLid };
  };

  const leftEye = buildEye(-1);
  const rightEye = buildEye(1);

  // Articulated Expressive Eyebrows
  const browGeo = new THREE.BoxGeometry(0.28, 0.068, 0.08);
  const leftBrow = new THREE.Mesh(browGeo, hairMat);
  leftBrow.position.set(-0.25, 0.31, 0.61);
  headGroup.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, hairMat);
  rightBrow.position.set(0.25, 0.31, 0.61);
  headGroup.add(rightBrow);

  // Expressive Mouth (changes scale/shape on Shocked / Smug / Idle)
  const mouthMat = new THREE.MeshStandardMaterial({
    color: "#6b241d",
    roughness: 0.5,
  });
  const mouthMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.2, 6, 10), mouthMat);
  mouthMesh.rotation.z = Math.PI / 2;
  mouthMesh.position.set(0, -0.32, 0.58);
  headGroup.add(mouthMesh);

  // Facial Hair / Archetype Details
  if (arch.hasMustache) {
    const stache = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.28, 6, 10), hairMat);
    stache.rotation.z = Math.PI / 2;
    stache.position.set(0, -0.21, 0.62);
    headGroup.add(stache);
  }
  if (arch.hasBeard) {
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 14, 10, 0, Math.PI * 2, Math.PI * 0.58, Math.PI * 0.42),
      hairMat
    );
    beard.position.set(0, -0.14, 0.08);
    headGroup.add(beard);
  }

  // Distinct Moroccan Headwear / Silhouette!
  if (arch.hatStyle === "TARBOUCHE") {
    const fezMat = new THREE.MeshStandardMaterial({
      color: "#b91c1c",
      roughness: 0.78,
    });
    const fez = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 0.58, 20), fezMat);
    fez.position.set(0, 0.72, -0.02);
    fez.rotation.x = -0.08;
    headGroup.add(fez);

    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 10), hairMat);
    tassel.position.set(0.46, 0.76, -0.04);
    tassel.rotation.z = 0.25;
    headGroup.add(tassel);
  } else if (arch.hatStyle === "HEADSCARF") {
    const scarfMat = new THREE.MeshStandardMaterial({
      color: "#047857",
      roughness: 0.58,
      metalness: 0.14,
    });
    const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.75, 18, 14), scarfMat);
    wrap.scale.set(1.04, 1.06, 1.02);
    wrap.position.set(0, 0.06, -0.14);
    headGroup.add(wrap);

    const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 8, 24), accentMat);
    goldBand.position.set(0, 0.12, 0.15);
    goldBand.rotation.x = 0.35;
    headGroup.add(goldBand);

    // Gold drop earrings
    const earringGeo = new THREE.SphereGeometry(0.065, 8, 8);
    const eL = new THREE.Mesh(earringGeo, accentMat);
    eL.position.set(-0.67, -0.18, 0.05);
    headGroup.add(eL);
    const eR = new THREE.Mesh(earringGeo, accentMat);
    eR.position.set(0.67, -0.18, 0.05);
    headGroup.add(eR);
  } else if (arch.hatStyle === "DJELLABA_HOOD") {
    const hood = new THREE.Mesh(
      new THREE.ConeGeometry(0.84, 1.15, 16),
      outfitMat
    );
    hood.position.set(0, 0.48, -0.22);
    hood.rotation.x = -0.42;
    headGroup.add(hood);

    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.05, 8, 22, Math.PI * 1.2),
      accentMat
    );
    trim.position.set(0, 0.12, 0.18);
    trim.rotation.z = -Math.PI * 0.1;
    headGroup.add(trim);
  } else {
    // Stylish Casablanca fade hair
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat
    );
    hairCap.scale.set(0.98, 1.05, 0.98);
    hairCap.position.set(0, 0.12, -0.04);
    headGroup.add(hairCap);
  }

  // =========================================================================
  // Articulated 3D Hands Holding Their Curved Carta Card Fan!
  // =========================================================================
  const handsGroup = new THREE.Group();
  handsGroup.position.set(0, 0.88, 1.18);
  torsoGroup.add(handsGroup);

  // Forearms reaching forward from shoulders toward the card fan
  const armGeo = new THREE.CylinderGeometry(0.18, 0.22, 1.05, 10);
  const leftArm = new THREE.Mesh(armGeo, outfitMat);
  leftArm.position.set(-0.78, 0.24, -0.5);
  leftArm.rotation.x = Math.PI * 0.36;
  leftArm.rotation.z = -0.35;
  handsGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, outfitMat);
  rightArm.position.set(0.78, 0.24, -0.5);
  rightArm.rotation.x = Math.PI * 0.36;
  rightArm.rotation.z = 0.35;
  handsGroup.add(rightArm);

  // Sculpted hands gripping the card fan
  const handGeo = new THREE.SphereGeometry(0.22, 10, 8);
  const leftHand = new THREE.Mesh(handGeo, skinMat);
  leftHand.scale.set(1.1, 0.72, 1.2);
  leftHand.position.set(-0.56, -0.06, 0.05);
  handsGroup.add(leftHand);

  const rightHand = new THREE.Mesh(handGeo, skinMat);
  rightHand.scale.set(1.1, 0.72, 1.2);
  rightHand.position.set(0.56, -0.06, 0.05);
  handsGroup.add(rightHand);

  // 3 Card Back Slots held in a crisp fan facing the character (backs visible to player)
  const cardGeo = new THREE.BoxGeometry(0.82, 1.22, 0.025);
  const cardMat = new THREE.MeshStandardMaterial({
    map: backTexture,
    roughness: 0.34,
    metalness: 0.08,
  });
  const cardSlots: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const offset = i - 1;
    const card = new THREE.Mesh(cardGeo, cardMat);
    card.position.set(offset * 0.44, 0.24 - Math.abs(offset) * 0.04, 0.1 + i * 0.02);
    card.rotation.z = -offset * 0.22;
    card.rotation.x = -0.18;
    card.castShadow = true;
    handsGroup.add(card);
    cardSlots.push(card);
  }

  return {
    root,
    torsoGroup,
    headGroup,
    leftPupil: leftEye.pupilGroup,
    rightPupil: rightEye.pupilGroup,
    leftUpperLid: leftEye.upperLid,
    rightUpperLid: rightEye.upperLid,
    leftBrow,
    rightBrow,
    mouthMesh,
    handsGroup,
    cardSlots,
    turnHaloMat,
    seatIndex,
    baseYaw: 0,
    blinkTimer: 1.8 + (seatIndex * 0.9),
    blinkProgress: 0,
    mood: "IDLE",
    moodTimer: 0,
    currentHeadYaw: 0,
    currentHeadPitch: 0,
    recoilZ: 0,
    nodPhase: 0,
  };
}

export function setCharacterMood(
  char: CafeCharacterHandle,
  mood: CafeCharacterMood,
  durationSec = 2.4
) {
  char.mood = mood;
  char.moodTimer = durationSec;
  if (mood === "SHOCKED") {
    char.recoilZ = -0.52;
  } else if (mood === "SMUG") {
    char.nodPhase = Math.PI * 2;
  }
}

export function updateCafeCharacter(
  char: CafeCharacterHandle,
  dt: number,
  elapsed: number,
  opts: {
    handCount: number;
    isActiveTurn: boolean;
    lookWorldTarget: THREE.Vector3;
    isStaredownActive: boolean;
  }
) {
  // 1. Update visible held cards (0..3)
  const count = Math.min(3, Math.max(0, opts.handCount));
  char.cardSlots.forEach((slot, idx) => {
    slot.visible = idx < count;
    if (slot.visible) {
      const centerOffset = idx - (count - 1) / 2;
      slot.position.x = centerOffset * 0.46;
      slot.position.y = 0.24 - Math.abs(centerOffset) * 0.04;
      slot.rotation.z = -centerOffset * 0.22;
    }
  });

  // 2. Mood timer decay
  if (char.moodTimer > 0) {
    char.moodTimer = Math.max(0, char.moodTimer - dt);
    if (char.moodTimer === 0) {
      char.mood = "IDLE";
    }
  }
  const effectiveMood: CafeCharacterMood = opts.isStaredownActive
    ? "STAREDOWN"
    : char.mood !== "IDLE"
      ? char.mood
      : opts.isActiveTurn
        ? "THINKING"
        : "IDLE";

  // 3. Breathing + Turn forward lean + Shock recoil
  const breath = Math.sin(elapsed * 2.1 + char.seatIndex * 1.4) * 0.035;
  const targetLeanZ = opts.isActiveTurn ? 0.24 : opts.isStaredownActive ? 0.16 : 0;
  char.recoilZ = THREE.MathUtils.lerp(char.recoilZ, 0, 1 - Math.exp(-5.2 * dt));
  char.torsoGroup.position.y = 0.25 + breath;
  char.torsoGroup.position.z = THREE.MathUtils.lerp(
    char.torsoGroup.position.z,
    targetLeanZ + char.recoilZ,
    1 - Math.exp(-6.5 * dt)
  );
  char.torsoGroup.rotation.x = THREE.MathUtils.lerp(
    char.torsoGroup.rotation.x,
    opts.isActiveTurn ? 0.08 : char.recoilZ * 0.45,
    1 - Math.exp(-6 * dt)
  );

  // Subtle hand card-fan fidget while thinking
  const handSway =
    effectiveMood === "THINKING"
      ? Math.sin(elapsed * 3.8 + char.seatIndex) * 0.06
      : Math.sin(elapsed * 1.4 + char.seatIndex) * 0.02;
  char.handsGroup.position.y = 0.88 + handSway;

  // Turn halo pulse
  char.turnHaloMat.opacity = opts.isActiveTurn
    ? 0.55 + Math.sin(elapsed * 6) * 0.28
    : 0.16;

  // 4. Live Head + Eye-Tracking toward `lookWorldTarget` (camera eyes OR slammed card!)
  const headWorldPos = new THREE.Vector3();
  char.headGroup.getWorldPosition(headWorldPos);
  const toTargetWorld = new THREE.Vector3().subVectors(
    opts.lookWorldTarget,
    headWorldPos
  );
  // Rotate into character's local space (undo root.rotation.y)
  const cosY = Math.cos(-char.root.rotation.y);
  const sinY = Math.sin(-char.root.rotation.y);
  const localX = toTargetWorld.x * cosY - toTargetWorld.z * sinY;
  const localZ = toTargetWorld.x * sinY + toTargetWorld.z * cosY;
  const localY = toTargetWorld.y;

  let desiredYaw = Math.atan2(localX, Math.max(0.5, localZ));
  const horizDist = Math.max(0.5, Math.hypot(localX, localZ));
  let desiredPitch = -Math.atan2(localY, horizDist);

  // When thinking on their own turn (not staredown), glance between their cards and the player!
  if (effectiveMood === "THINKING") {
    const dart = Math.sin(elapsed * 2.2 + char.seatIndex);
    desiredYaw += dart * 0.2;
    desiredPitch = THREE.MathUtils.lerp(desiredPitch, 0.26, 0.55);
  }
  if (char.nodPhase > 0) {
    char.nodPhase = Math.max(0, char.nodPhase - dt * 7);
    desiredPitch += Math.sin(char.nodPhase * 2) * 0.18;
  }

  desiredYaw = THREE.MathUtils.clamp(desiredYaw, -0.68, 0.68);
  desiredPitch = THREE.MathUtils.clamp(desiredPitch, -0.35, 0.42);

  const headDamp = 1 - Math.exp(-7.5 * dt);
  char.currentHeadYaw = THREE.MathUtils.lerp(char.currentHeadYaw, desiredYaw, headDamp);
  char.currentHeadPitch = THREE.MathUtils.lerp(char.currentHeadPitch, desiredPitch, headDamp);
  char.headGroup.rotation.y = char.currentHeadYaw;
  char.headGroup.rotation.x = char.currentHeadPitch;

  // Independent Pupil Fine-Tracking (gives real "looking straight into your eyes" feel!)
  const eyeYawResidual = THREE.MathUtils.clamp(
    (desiredYaw - char.currentHeadYaw) * 0.14 +
      (effectiveMood === "THINKING" ? Math.sin(elapsed * 4.2) * 0.025 : 0),
    -0.042,
    0.042
  );
  const eyePitchResidual = THREE.MathUtils.clamp(
    -(desiredPitch - char.currentHeadPitch) * 0.12,
    -0.032,
    0.032
  );
  char.leftPupil.position.x = eyeYawResidual;
  char.leftPupil.position.y = eyePitchResidual;
  char.rightPupil.position.x = eyeYawResidual;
  char.rightPupil.position.y = eyePitchResidual;

  // Pupil dilation / contraction on Shocked vs Staredown
  const pupilScale =
    effectiveMood === "SHOCKED"
      ? 0.78
      : effectiveMood === "STAREDOWN"
        ? 1.12
        : 1.0;
  char.leftPupil.scale.setScalar(pupilScale);
  char.rightPupil.scale.setScalar(pupilScale);

  // 5. Natural Periodic Blinking + Mood Eyelids & Eyebrows
  char.blinkTimer -= dt;
  if (char.blinkTimer <= 0 && char.blinkProgress === 0) {
    char.blinkProgress = 0.001;
    char.blinkTimer = 2.6 + ((char.seatIndex * 1.1 + elapsed) % 2.4);
  }
  let blinkAmount = 0;
  if (char.blinkProgress > 0) {
    char.blinkProgress += dt * 7.5;
    if (char.blinkProgress >= 1) {
      char.blinkProgress = 0;
    } else {
      blinkAmount = Math.sin(char.blinkProgress * Math.PI);
    }
  }

  // Eyelid open rotation (-0.85 = wide open, -0.35 = squint, +0.15 = closed blink)
  let baseLidRot = -0.76;
  let lBrowY = 0.31;
  let rBrowY = 0.31;
  let lBrowRot = 0.04;
  let rBrowRot = -0.04;
  let mouthScaleX = 1.0;
  let mouthScaleY = 1.0;

  if (effectiveMood === "SHOCKED") {
    baseLidRot = -1.12;
    lBrowY = 0.42;
    rBrowY = 0.42;
    lBrowRot = 0.22;
    rBrowRot = -0.22;
    mouthScaleX = 0.62;
    mouthScaleY = 2.35; // Open "O" gasp!
  } else if (effectiveMood === "STAREDOWN") {
    baseLidRot = -0.38; // Intense narrowed squint!
    const twitch = Math.sin(elapsed * 7.5) > 0.75 ? 0.06 : 0;
    lBrowY = 0.27;
    rBrowY = 0.37 + twitch; // Iconic "People's Eyebrow" staredown arch!
    lBrowRot = -0.22;
    rBrowRot = -0.18;
    mouthScaleX = 1.15;
    mouthScaleY = 0.85;
  } else if (effectiveMood === "SMUG") {
    baseLidRot = -0.52;
    lBrowY = 0.36;
    rBrowY = 0.29;
    lBrowRot = 0.16;
    rBrowRot = -0.1;
    mouthScaleX = 1.32;
    mouthScaleY = 1.05;
  } else if (effectiveMood === "THINKING") {
    baseLidRot = -0.58;
    lBrowY = 0.27;
    rBrowY = 0.27;
    lBrowRot = -0.22; // Furrowed concentration
    rBrowRot = 0.22;
  }

  const finalLidRot = THREE.MathUtils.lerp(baseLidRot, 0.12, blinkAmount);
  char.leftUpperLid.rotation.x = finalLidRot;
  char.rightUpperLid.rotation.x = finalLidRot;

  const browDamp = 1 - Math.exp(-10 * dt);
  char.leftBrow.position.y = THREE.MathUtils.lerp(char.leftBrow.position.y, lBrowY, browDamp);
  char.rightBrow.position.y = THREE.MathUtils.lerp(char.rightBrow.position.y, rBrowY, browDamp);
  char.leftBrow.rotation.z = THREE.MathUtils.lerp(char.leftBrow.rotation.z, lBrowRot, browDamp);
  char.rightBrow.rotation.z = THREE.MathUtils.lerp(char.rightBrow.rotation.z, rBrowRot, browDamp);

  char.mouthMesh.scale.x = THREE.MathUtils.lerp(char.mouthMesh.scale.x, mouthScaleX, browDamp);
  char.mouthMesh.scale.y = THREE.MathUtils.lerp(char.mouthMesh.scale.y, mouthScaleY, browDamp);
}
