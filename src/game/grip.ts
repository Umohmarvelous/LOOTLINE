// Hands that hold (owner, 15 Dec: "Train every model's rig and bone structure to hold weapons or guns perfectly"). Two
// parts, for the mannequin's UE rig and Ajire's Mixamo rig:
//   1. Finger curl: after the mixer, each finger of a holding hand closes round the grip, joint by joint, about the
//      axis that bends it toward the palm (worked out once from the rest pose). A trigger finger stays half open.
//   2. Grip alignment: a weapon's grip point sits at the centre of the closed fist with its shaft along the knuckle
//      line (from the little finger to the index), so the fingers wrap the shaft instead of floating beside it.
import * as THREE from "three";

export type Rig = "ue" | "mixamo";
export type Side = "r" | "l";
const FINGERS = ["thumb", "index", "middle", "ring", "pinky"] as const;

function boneName(rig: Rig, side: Side, finger: (typeof FINGERS)[number], j: number): string {
  if (rig === "ue") return `${finger}_0${j}_${side}`;
  const S = side === "r" ? "Right" : "Left";
  return `mixamorig${S}Hand${finger[0].toUpperCase()}${finger.slice(1)}${j}`;
}
const handName = (rig: Rig, side: Side) => (rig === "ue" ? `hand_${side}` : `mixamorig${side === "r" ? "Right" : "Left"}Hand`);

/** How far each joint closes (radians): [joint 1, 2, 3] per finger. A power grip, and one with the index on a trigger. */
export const POWER: Record<(typeof FINGERS)[number], [number, number, number]> = {
  thumb: [0.35, 0.45, 0.4], index: [1.05, 1.3, 0.85], middle: [1.15, 1.35, 0.85], ring: [1.15, 1.35, 0.85], pinky: [1.1, 1.3, 0.8],
};
export const TRIGGER: Record<(typeof FINGERS)[number], [number, number, number]> = {
  ...POWER, index: [0.35, 0.55, 0.3],
};

interface Joint { bone: THREE.Bone; rest: THREE.Quaternion; axis: THREE.Vector3; angle: number }
export interface Grip {
  /** Before the mixer runs: fingers back to rest (clips without finger keys would otherwise keep the last curl). */
  pre(): void;
  /** After the mixer: close the fingers by k (0 open .. 1 the grip). */
  post(k?: number): void;
  /** The fist's centre and its knuckle axis (little finger → index), in world space, for the current pose. */
  fist(centre: THREE.Vector3, axis: THREE.Vector3): boolean;
  hand: THREE.Bone | null;
}

/** A hand's grip on a skeleton (root: the figure's object, at rest when called). */
export function makeGrip(root: THREE.Object3D, rig: Rig, side: Side, shape = POWER): Grip {
  const by = new Map<string, THREE.Bone>();
  root.traverse((o) => { if ((o as THREE.Bone).isBone) by.set(o.name, o as THREE.Bone); });
  const hand = by.get(handName(rig, side)) ?? null;
  const joints: Joint[] = [];
  if (hand) {
    root.updateMatrixWorld(true);
    const wp = (b?: THREE.Object3D) => (b ? new THREE.Vector3().setFromMatrixPosition(b.matrixWorld) : null);
    const idx = wp(by.get(boneName(rig, side, "index", 1))), pnk = wp(by.get(boneName(rig, side, "pinky", 1))), hp = wp(hand)!;
    if (idx && pnk) {
      // The palm's normal: across the knuckles × along the hand, signed so the fingers bend toward it.
      const across = idx.clone().sub(pnk), along = idx.clone().add(pnk).multiplyScalar(0.5).sub(hp);
      let n = across.clone().cross(along).normalize();
      if (side === "l") n.negate();
      if (rig === "mixamo") n.negate();
      for (const f of FINGERS) for (let j = 1; j <= 3; j++) {
        const b = by.get(boneName(rig, side, f, j));
        const child = b?.children.find((c) => (c as THREE.Bone).isBone);
        if (!b || !child) continue;
        const d = wp(child)!.sub(wp(b)!).normalize();
        const nn = f === "thumb" ? n.clone().add(across.clone().normalize().multiplyScalar(side === "r" ? -0.6 : 0.6)).normalize() : n;
        const axisW = d.clone().cross(nn).normalize();
        const q = b.getWorldQuaternion(new THREE.Quaternion()).invert();
        joints.push({ bone: b, rest: b.quaternion.clone(), axis: axisW.applyQuaternion(q).normalize(), angle: shape[f][j - 1] });
      }
    }
  }
  const qa = new THREE.Quaternion();
  const pos = (n: string) => { const b = by.get(n); return b ? new THREE.Vector3().setFromMatrixPosition(b.matrixWorld) : null; };
  return {
    hand,
    pre() { for (const j of joints) j.bone.quaternion.copy(j.rest); },
    post(k = 1) { for (const j of joints) j.bone.quaternion.multiply(qa.setFromAxisAngle(j.axis, j.angle * k)); },
    fist(centre, axis) {
      const ks: THREE.Vector3[] = [], ts: THREE.Vector3[] = [];
      for (const f of ["index", "middle", "ring", "pinky"] as const) {
        const a = pos(boneName(rig, side, f, 1)), t = pos(boneName(rig, side, f, 3));
        if (a && t) { ks.push(a); ts.push(t); }
      }
      if (ks.length < 2) return false;
      const k = ks.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / ks.length);
      const t = ts.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / ts.length);
      centre.copy(k).lerp(t, 0.55);
      axis.copy(ks[0]).sub(ks[ks.length - 1]).normalize();
      return true;
    },
  };
}

/**
 * Put a weapon in a closed fist: obj is an upright() wrapper (its +Y the weapon's long axis, its origin the grip point).
 * The grip point goes to the fist's centre, +Y along the knuckle line (little finger → index, so a blade rises past the
 * thumb) or along a given world axis, the flat facing out of the knuckles; roll turns it about its shaft. The weapon is
 * then parented to the hand, so it moves with the fist in every clip.
 */
export function gripInFist(grip: Grip, obj: THREE.Object3D, roll = 0, axis?: THREE.Vector3): boolean {
  const hand = grip.hand;
  const c = new THREE.Vector3(), ax = new THREE.Vector3();
  if (!hand || !grip.fist(c, ax)) return false;
  // A given axis (world space) instead of the knuckle line: a spear stood upright in a hand posed to hold it so.
  if (axis) ax.copy(axis).normalize();
  hand.updateMatrixWorld(true);
  // A frame: +Y along the shaft, +Z toward the hand's forward (out of the knuckles), rolled.
  const fwd = new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld).negate().add(c).normalize();
  const z = fwd.clone().sub(ax.clone().multiplyScalar(fwd.dot(ax))).normalize();
  const x = new THREE.Vector3().crossVectors(ax, z).normalize();
  const m = new THREE.Matrix4().makeBasis(x, ax, z).multiply(new THREE.Matrix4().makeRotationY(roll)).setPosition(c);
  const local = new THREE.Matrix4().copy(hand.matrixWorld).invert().multiply(m);
  local.decompose(obj.position, obj.quaternion, obj.scale);
  hand.add(obj);
  return true;
}
