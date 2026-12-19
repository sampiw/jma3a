import * as T from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { actor } from "./actors";
import { handLight, shadowStep } from "./shadow-step";
import { styleHair } from "../../scripts/noura-fitting/ponytail";
import { tailorOath } from "../../scripts/noura-fitting/blood-oath";
import { gait } from "../../scripts/noura-fitting/gait";

type Player = ReturnType<typeof actor>;
type Role = "hero" | "ally" | "echo" | "mirror";

// Rotate the curled skeleton around its centre of mass. Contact moves from
// boot to shoulder to back to boot. Keep translation on the gameplay root.
function shoulderRoll(player: Player, pivot: T.Group, skeleton: T.Skeleton) {
  const center = new T.Vector3(0, .873, .128);
  const axis = new T.Vector3(), point = new T.Vector3(), last = new T.Vector3();
  const bank = new T.Quaternion(), forward = new T.Vector3(0, 0, 1);
  const inverse = new T.Matrix4();
  const probes: [T.Bone, number][] = [];
  function contact(name: string, radius: number) {
    probes.push([skeleton.getBoneByName(name)!, radius]);
  }
  contact("Hips", .148);
  contact("Spine01", .14);
  contact("Spine", .135);
  contact("Head", .123);
  contact("head_end", .083);
  for (const side of ["Left", "Right"]) {
    contact(side+"Foot", .112);
    contact(side+"ToeBase", .043);
    contact(side+"Leg", .085);
    contact(side+"Arm", .09);
    contact(side+"ForeArm", .06);
    contact(side+"Hand", .045);
  }
  let previous = 0, direction = 0, ready = false;
  return (progress: number, tuck: number) => {
    const { root, motion } = player;
    if (motion.roll && (!previous || motion.roll > previous + .45)) {
      point.subVectors(root.position, last);
      // Replicated characters can receive a roll without a local dash vector.
      direction = ready && point.lengthSq() > .0001 && point.lengthSq() < 4
        ? Math.atan2(point.x,point.z) - root.rotation.y
        : motion.dashAngle;
    }
    previous = motion.roll;
    last.copy(root.position);
    ready = true;
    if (!motion.roll) return;
    const turn = 2*Math.PI*progress - .63*Math.sin(2*Math.PI*progress);
    axis.set(Math.cos(direction),0,-Math.sin(direction));
    pivot.quaternion.setFromAxisAngle(axis, turn);
    const lead = Math.cos(direction);
    const brace = Math.sin(turn) * lead;
    pivot.rotateZ(.28*tuck*lead);
    // Bank over one shoulder as the head passes the ground.
    pivot.quaternion.premultiply(bank.setFromAxisAngle(
      forward, -.52 * Math.max(0,brace) * tuck * lead,
    ));
    pivot.position.copy(center).applyQuaternion(pivot.quaternion).negate().add(center);
    inverse.copy(root.matrixWorld).invert();
    let sole = Infinity;
    for (const [joint, radius] of probes) {
      point.setFromMatrixPosition(joint.matrixWorld).applyMatrix4(inverse)
        .applyQuaternion(pivot.quaternion).add(pivot.position);
      sole = Math.min(sole, point.y-radius);
    }
    pivot.position.y += (.018-sole)*Math.min(1,tuck*3.5);
    pivot.updateMatrixWorld(true);
  };
}

// Dress one bind pose. Copies share the immutable buffers and textures but
// have their own joints, cloth constraints, and hand sockets.
export function bloodline(template: T.Group, reduced = false) {
  const hair = styleHair(template, true);
  const cloth = tailorOath(template, true);
  return (player: Player, role: Role) => {
    const model = clone(template);
    model.name = "Noura / " + role;
    const skeleton = (model.getObjectByName("char1") as T.SkinnedMesh).skeleton;
    const fabric = cloth(model);
    const pose = gait(model);
    const pivot = new T.Group();
    const shades = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>();
    model.traverse((obj) => {
      if (obj instanceof T.SkinnedMesh) {
        obj.skeleton = skeleton;
        obj.frustumCulled = false;
      }
      if (!(obj instanceof T.Mesh) || !(obj.material instanceof T.MeshStandardMaterial)) return;
      const mat = obj.material;
      if (role === "echo") {
        if (!shades.has(mat)) {
          const ghost = mat.clone();
          ghost.onBeforeCompile = mat.onBeforeCompile;
          ghost.color.setHex(0xad89d8);
          ghost.emissive.setHex(0x4c2198);
          ghost.emissiveIntensity = .45;
          ghost.transparent = true;
          ghost.opacity = .65;
          ghost.side = T.FrontSide;
          shades.set(mat, ghost);
        }
        obj.material = shades.get(mat);
      }
    });
    const cloak = model.getObjectByName("Nape cape")!.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const boots = ["RightFoot", "LeftFoot"].map(name => skeleton.getBoneByName(name)!);
    // The existing spell code samples these groups in world coordinates.
    // Attach in bind pose so neither the armature scale nor a turning player
    // changes the radius of a spell or moves its origin away from the hand.
    for (const [i, arm] of player.rig.arms.entries()) {
      const hand = skeleton.getBoneByName(i ? "LeftHand" : "RightHand")!;
      const socket = new T.Group();
      hand.getWorldPosition(socket.position);
      socket.position.add(new T.Vector3(arm.side*.036,-.059,.021));
      hand.attach(socket);
      socket.add(arm.aura);
      arm.aura.position.setScalar(0);
      player.palms[i] = socket;
    }
    // Keep visual footprints separate from Stride's planted foot anchors.
    player.feet = player.motion.feet.map(foot => ({ ...foot, point: new T.Vector3() }));
    player.rig.hips.visible = false;
    pivot.add(model);
    player.root.add(pivot);
    const trail = shadowStep(player.root, model, reduced);
    const roll = shoulderRoll(player, pivot, skeleton);
    const wisp = handLight(player.root, player.palms[0], reduced);
    let clock = 0, time = 0;
    const at = new T.Vector3();
    return (dt: number, cinematic = false) => {
      const m = player.motion;
      time += dt;
      trail(m.roll, dt);
      if (role === "mirror" || role === "ally") {
        const gold = player.rig.cloth.color.getHex() === 0xffb564;
        cloak.material.color.setHex(gold ? 0x713614 : 0x19151d);
        cloak.material.emissive.setHex(gold ? 0x331200 : 0);
      }
      pivot.rotation.set(0, m.hips.rotation.y, 0);
      pivot.position.set(0, m.lift, 0);
      if (cinematic) m.action = 1;
      const state = pose("", dt, m);
      roll(state.progress, state.tuck);
      player.root.userData.tuck = state.tuck;
      const idle = m.roll || cinematic ? 0 : state.idle;
      player.root.userData.idleAura = idle;
      wisp(time, idle);
      const speed = Math.max(state.speed, m.dodge);
      clock += dt * (.22 + speed * 1.19);
      if (role === "hero") hair(clock, speed);
      fabric(clock, speed, dt, state.tuck);
      for (const [i, foot] of player.feet.entries()) {
        boots[i].getWorldPosition(at);
        foot.land = m.feet[i].land;
        foot.point.set(at.x, player.root.position.y, at.z);
        foot.y = Math.max(.075,at.y-player.root.position.y-.035);
      }
    };
  };
}
