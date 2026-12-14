// Clip retargeting, written for this game (14 Dec). The Quaternius Universal Animation Library (CC0) comes in two rigs
// (Rigify "DEF-*" names in ual1, Unreal names in ual2); Ajire (the African Warrior) has a Mixamo rig and the Eleni the
// Unreal-named mannequin. All four stand in a T-pose facing +Z at rest, so a clip moves across by world-space deltas:
// each bone's world rotation relative to its rest is applied to the target bone's rest, and the hips' travel is scaled
// by leg length. Clips are baked at 30 fps once, on first use.
import * as THREE from "three";

export type RigId = "rigify" | "ue" | "mixamo";

// Canonical joints in parent-before-child order (fingers last).
const J = ["hips", "spine1", "spine2", "spine3", "neck", "head",
  "shoulderL", "armL", "forearmL", "handL", "shoulderR", "armR", "forearmR", "handR",
  "thighL", "shinL", "footL", "toeL", "thighR", "shinR", "footR", "toeR"] as const;
const FINGERS = ["index", "middle", "ring", "pinky", "thumb"] as const;

function names(rig: RigId): Record<string, string[]> {
  const m: Record<string, string[]> = {};
  const side = (k: string, l: string, r: string) => { m[k + "L"] = [l]; m[k + "R"] = [r]; };
  if (rig === "rigify") {
    Object.assign(m, { hips: ["DEF-hips"], spine1: ["DEF-spine001"], spine2: ["DEF-spine002"], spine3: ["DEF-spine003"], neck: ["DEF-neck"], head: ["DEF-head"] });
    for (const [k, n] of [["shoulder", "shoulder"], ["arm", "upper_arm"], ["forearm", "forearm"], ["hand", "hand"], ["thigh", "thigh"], ["shin", "shin"], ["foot", "foot"], ["toe", "toe"]]) side(k, `DEF-${n}L`, `DEF-${n}R`);
    for (const f of FINGERS) for (let i = 1; i <= 3; i++) side(`${f}${i}`, f === "thumb" ? `DEF-thumb0${i}L` : `DEF-f_${f}0${i}L`, f === "thumb" ? `DEF-thumb0${i}R` : `DEF-f_${f}0${i}R`);
  } else if (rig === "ue") {
    Object.assign(m, { hips: ["pelvis"], spine1: ["spine_01"], spine2: ["spine_02"], spine3: ["spine_03"], neck: ["neck_01"], head: ["head", "Head"] });
    for (const [k, n] of [["shoulder", "clavicle"], ["arm", "upperarm"], ["forearm", "lowerarm"], ["hand", "hand"], ["thigh", "thigh"], ["shin", "calf"], ["foot", "foot"], ["toe", "ball"]]) side(k, `${n}_l`, `${n}_r`);
    for (const f of FINGERS) for (let i = 1; i <= 3; i++) side(`${f}${i}`, `${f}_0${i}_l`, `${f}_0${i}_r`);
  } else {
    const x = "mixamorig";
    Object.assign(m, { hips: [`${x}Hips`], spine1: [`${x}Spine`], spine2: [`${x}Spine1`], spine3: [`${x}Spine2`], neck: [`${x}Neck`], head: [`${x}Head`] });
    for (const [k, n] of [["shoulder", "Shoulder"], ["arm", "Arm"], ["forearm", "ForeArm"], ["hand", "Hand"], ["thigh", "UpLeg"], ["shin", "Leg"], ["foot", "Foot"], ["toe", "ToeBase"]]) side(k, `${x}Left${n}`, `${x}Right${n}`);
    for (const f of FINGERS) for (let i = 1; i <= 3; i++) { const F = f[0].toUpperCase() + f.slice(1); side(`${f}${i}`, `${x}LeftHand${F}${i}`, `${x}RightHand${F}${i}`); }
  }
  return m;
}

const KEYS: string[] = [...J];
for (const s of ["L", "R"]) for (const f of FINGERS) for (let i = 1; i <= 3; i++) KEYS.push(`${f}${i}${s}`);

/** Joints by canonical key in a loaded rig (names as GLTFLoader leaves them: ".", ":" removed). */
export function findJoints(root: THREE.Object3D, rig: RigId): Record<string, THREE.Object3D> {
  const byName = new Map<string, THREE.Object3D>();
  root.traverse((o) => byName.set(THREE.PropertyBinding.sanitizeNodeName(o.name), o));
  const out: Record<string, THREE.Object3D> = {};
  const n = names(rig);
  for (const k of KEYS) for (const c of n[k] ?? []) { const o = byName.get(THREE.PropertyBinding.sanitizeNodeName(c)); if (o) { out[k] = o; break; } }
  return out;
}

/** Which bones a clip layer keeps: "upper" (spine and up, arms, fingers) or "lower" (hips, legs). */
export const UPPER = new Set(KEYS.filter((k) => !/^(hips|thigh|shin|foot|toe)/.test(k)));
export const LOWER = new Set(KEYS.filter((k) => /^(hips|thigh|shin|foot|toe)/.test(k)));

export interface Retargeter {
  /** The clip moved onto the target rig (cached by name). */
  clip(name: string): THREE.AnimationClip | null;
  /** The same clip with only the tracks of one layer (name + ":upper" / ":lower"). */
  layer(name: string, which: "upper" | "lower"): THREE.AnimationClip | null;
  has(name: string): boolean;
  joints: Record<string, THREE.Object3D>;
}

/**
 * src: a source rig (a loaded clip file's scene, at rest); tgt: the target model's own loaded scene (not a clone in
 * the world: it must stand at the origin, unrotated). Both are left at rest afterwards.
 */
export function createRetargeter(src: THREE.Object3D, srcRig: RigId, srcClips: THREE.AnimationClip[], tgt: THREE.Object3D, tgtRig: RigId, fps = 30): Retargeter {
  const sj = findJoints(src, srcRig), tj = findJoints(tgt, tgtRig);
  const keys = KEYS.filter((k) => sj[k] && tj[k]);
  // Rest state of every target joint (restored after baking).
  const restQ = new Map<THREE.Object3D, THREE.Quaternion>(), restP = new Map<THREE.Object3D, THREE.Vector3>();
  for (const k of keys) { restQ.set(tj[k], tj[k].quaternion.clone()); restP.set(tj[k], tj[k].position.clone()); }
  src.updateMatrixWorld(true); tgt.updateMatrixWorld(true);
  const sRef: Record<string, THREE.Quaternion> = {}, tRef: Record<string, THREE.Quaternion> = {};
  for (const k of keys) { sRef[k] = sj[k].getWorldQuaternion(new THREE.Quaternion()).invert(); tRef[k] = tj[k].getWorldQuaternion(new THREE.Quaternion()); }
  const sHip0 = sj.hips.getWorldPosition(new THREE.Vector3()), tHip0 = tj.hips.getWorldPosition(new THREE.Vector3());
  const scale = tHip0.y / Math.max(0.01, sHip0.y);
  const mixer = new THREE.AnimationMixer(src);
  const byName = new Map(srcClips.map((c) => [c.name, c]));
  const cache = new Map<string, THREE.AnimationClip | null>();
  const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), p = new THREE.Vector3();

  const bake = (clip: THREE.AnimationClip): THREE.AnimationClip => {
    const n = Math.max(2, Math.round(clip.duration * fps) + 1);
    const times = new Float32Array(n);
    const qv: Record<string, Float32Array> = {};
    for (const k of keys) qv[k] = new Float32Array(n * 4);
    const hp = new Float32Array(n * 3);
    mixer.stopAllAction();
    const a = mixer.clipAction(clip);
    a.play();
    for (let i = 0; i < n; i++) {
      const t = Math.min(clip.duration, (i / (n - 1)) * clip.duration);
      times[i] = t;
      mixer.setTime(t);
      src.updateMatrixWorld(true);
      for (const k of keys) {
        // world delta from rest, onto the target's rest; then into the parent's frame (parents are already set).
        sj[k].getWorldQuaternion(q).multiply(sRef[k]).multiply(tRef[k]);
        const par = tj[k].parent!;
        par.updateWorldMatrix(true, false);
        par.getWorldQuaternion(pq).invert();
        tj[k].quaternion.copy(pq.multiply(q));
        tj[k].updateMatrixWorld();
        tj[k].quaternion.toArray(qv[k], i * 4);
      }
      sj.hips.getWorldPosition(p).sub(sHip0).multiplyScalar(scale).add(tHip0);
      tj.hips.parent!.updateWorldMatrix(true, false);
      tj.hips.parent!.worldToLocal(p);
      p.toArray(hp, i * 3);
    }
    a.stop();
    mixer.uncacheAction(clip);
    for (const k of keys) { tj[k].quaternion.copy(restQ.get(tj[k])!); tj[k].position.copy(restP.get(tj[k])!); }
    tgt.updateMatrixWorld(true);
    const tracks: THREE.KeyframeTrack[] = keys.map((k) => new THREE.QuaternionKeyframeTrack(`${tj[k].name}.quaternion`, times, qv[k]));
    tracks.push(new THREE.VectorKeyframeTrack(`${tj.hips.name}.position`, times, hp));
    const out = new THREE.AnimationClip(clip.name, clip.duration, tracks);
    out.userData = { keys: [...keys, "hips:pos"] };
    return out;
  };

  const api: Retargeter = {
    joints: tj,
    has: (name) => byName.has(name),
    clip(name) {
      if (!cache.has(name)) { const c = byName.get(name); cache.set(name, c ? bake(c) : null); }
      return cache.get(name)!;
    },
    layer(name, which) {
      const id = `${name}:${which}`;
      if (!cache.has(id)) {
        const full = api.clip(name);
        if (!full) cache.set(id, null);
        else {
          const set = which === "upper" ? UPPER : LOWER;
          const names = new Set(keys.filter((k) => set.has(k)).map((k) => tj[k].name));
          const tracks = full.tracks.filter((t) => {
            const [bone, prop] = t.name.split(".");
            if (prop === "position") return which === "lower";
            return names.has(bone);
          });
          cache.set(id, new THREE.AnimationClip(id, full.duration, tracks));
        }
      }
      return cache.get(id)!;
    },
  };
  return api;
}
