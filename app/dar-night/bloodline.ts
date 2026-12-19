import * as T from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { actor } from "./actors";
import { handLight, shadowStep } from "./shadow-step";
import { styleHair } from "../../scripts/noura-fitting/ponytail";
import { tailorOath } from "../../scripts/noura-fitting/blood-oath";
import { gait } from "../../scripts/noura-fitting/gait";

type Player = ReturnType<typeof actor>;
type Role = "hero" | "ally" | "echo" | "mirror";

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
    const blink = shadowStep(player.root, model, reduced);
    const wisp = handLight(player.root, player.palms[0], reduced);
    let clock = 0, time = 0;
    const at = new T.Vector3();
    return (dt: number, cinematic = false) => {
      const m = player.motion;
      time += dt;
      blink(m.roll, dt);
      player.root.userData.vanished = !model.visible;
      if (role === "mirror" || role === "ally") {
        const gold = player.rig.cloth.color.getHex() === 0xffb564;
        cloak.material.color.setHex(gold ? 0x713614 : 0x19151d);
        cloak.material.emissive.setHex(gold ? 0x331200 : 0);
      }
      pivot.rotation.y = m.hips.rotation.y;
      pivot.position.y = m.lift;
      if (cinematic) m.action = 1;
      const state = pose("", dt, m);
      const idle = m.roll || cinematic ? 0 : state.idle;
      player.root.userData.idleAura = idle;
      wisp(time, idle);
      const speed = Math.max(state.speed, m.dodge);
      clock += dt * (.22 + speed * 1.19);
      if (role === "hero") hair(clock, speed);
      fabric(clock, speed, dt);
      for (const [i, foot] of player.feet.entries()) {
        boots[i].getWorldPosition(at);
        foot.land = m.feet[i].land;
        foot.point.set(at.x, player.root.position.y, at.z);
        foot.y = Math.max(.075,at.y-player.root.position.y-.035);
      }
    };
  };
}
