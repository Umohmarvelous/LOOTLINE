// Ajire in play (owner's pick A, 14 Dec: the African Warrior by minglanders1, CC BY 4.0) with clips from the Quaternius
// Universal Animation Library (CC0) moved onto his Mixamo rig (src/game/retarget.ts). Layers:
//   lower body: idle / walk / jog / crouch, sped to the ground speed, run backwards when he backs up, hips turned toward
//               the way he moves while the chest stays on the aim;
//   upper body: the pistol held low, or aimed (up / level / down by the camera pitch), or reloading;
//   full body:  sprint, jump, roll, hit, death, kneeling to mend the Line, hauling the Line, the dagger strike.
// The starting gun is the pistol (the clips hold a pistol); Valin's leaf dagger rides on his hip and comes to his right
// hand for the strike and whenever he binds or mends the Line (BRIEF §3.4: only a Keeper's blade binds it).
import * as THREE from "three";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { gltfLoader } from "../render/renderer";
import { createRetargeter, findJoints, UPPER as UPPER_J, LOWER as LOWER_J, type Retargeter } from "./retarget";
import { createDagger, type DaggerKind, type Dagger } from "../fx/dagger";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { conform } from "../world/lodbatch";
import { makeGrip, TRIGGER } from "./grip";
import { glyphStrip, GLYPHS } from "../fx/glyphs";
import { paintObject } from "../render/painted";

export type Act = "none" | "drag" | "repair" | "melee" | "roll" | "hit" | "dead" | "reload" | "knot";

export interface AnimIn {
  speed: number; stance: 0 | 1 | 2; air: boolean; slide: number; sprint: boolean;
  /** Direction of travel relative to facing (radians, 0 = forward). */
  moveAngle: number;
  aim: number;   // 0..1: gun raised
  pitch: number; // camera pitch (positive looks down)
}

const FULL = ["Sprint_Loop", "Jump_Loop", "Roll", "Death01", "Fixing_Kneeling", "Push_Loop", "Sword_Attack", "Hit_Chest", "Interact"];
const LOWER = ["Idle_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Crouch_Idle_Loop", "Crouch_Fwd_Loop"];
const UPPER = ["Pistol_Idle_Loop", "Pistol_Aim_Neutral", "Pistol_Aim_Up", "Pistol_Aim_Down", "Pistol_Reload"];
const ONCE = new Set(["Roll", "Death01", "Sword_Attack", "Hit_Chest", "Interact", "Pistol_Reload"]);

export interface Player {
  root: THREE.Group;
  bones: Record<string, THREE.Object3D>;
  pistol: THREE.Group;
  dagger: Dagger;
  /** World position of the muzzle. */
  muzzle(out: THREE.Vector3): THREE.Vector3;
  /** Start a full-body or upper-body action; returns its length in seconds. */
  act(a: Act): number;
  readonly action: Act;
  /** Kick the gun arm back (each shot). */
  recoil(): void;
  update(dt: number, s: AnimIn): void;
  setDagger(kind: DaggerKind): void;
  /** Power glow, 0..1 (12+ knots). */
  setGlow(k: number): void;
  /** Back to standing idle (a new run). */
  reset(): void;
  /** Body detail by quality tier: 0 the full mesh (17k triangles), 1 its 8k level, 2 its 3.6k level. */
  setDetail(level: 0 | 1 | 2): void;
  /**
   * The opening film (src/game/film.ts): play one full-body clip, crossfading from the last, outside the run's layered
   * locomotion; null hands him back to play (standing idle, gun ready). Step it with cineUpdate.
   */
  cine(clip: THREE.AnimationClip | null, o?: { fade?: number; loop?: boolean; speed?: number }): void;
  cineUpdate(dt: number): void;
  /** One of his own clips from his file ("Arise", "Idle", "Walking", ...), every joint, hips moving. */
  ownClip(name: string): THREE.AnimationClip | null;
  /** What he carries (the film): the pistol in his hand, the dagger on his hip, the dagger in his hand. */
  carry(o: { pistol?: boolean; sheath?: boolean; blade?: boolean }): void;
}

let warriorP: Promise<GLTF> | null = null;
let clipsP: Promise<GLTF> | null = null;
let retarget: Retargeter | null = null;

/** Load the warrior and the clip file and bake his clips (once). */
export async function loadPlayerAssets(renderer: THREE.WebGLRenderer): Promise<{ gltf: GLTF; rt: Retargeter }> {
  warriorP ??= gltfLoader(renderer).loadAsync("./assets/chars/african_warrior.glb");
  clipsP ??= gltfLoader(renderer).loadAsync("./assets/anim/ual1.glb");
  const [gltf, lib] = await Promise.all([warriorP, clipsP]);
  retarget ??= createRetargeter(lib.scene, "rigify", lib.animations, gltf.scene, "mixamo");
  for (const n of [...FULL, ...LOWER, ...UPPER]) { retarget.layer(n, "upper"); retarget.layer(n, "lower"); }
  return { gltf, rt: retarget };
}

export async function createPlayer(renderer: THREE.WebGLRenderer, daggerKind: DaggerKind = "leaf"): Promise<Player> {
  const { gltf, rt } = await loadPlayerAssets(renderer);
  const root = new THREE.Group();
  root.name = "ajire";
  const model = SkeletonUtils.clone(gltf.scene) as THREE.Group;
  root.add(model);
  const bones: Record<string, THREE.Object3D> = {};
  const levels: THREE.SkinnedMesh[] = [];
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones[o.name] = o;
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) { if (m.name.startsWith("lod")) m.visible = false; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; levels.push(m); }
  });
  // [full, lod2, lod1]: the full mesh and the file's 8k and 3.6k levels (they share its vertices).
  levels.sort((a, b) => (a.name.startsWith("lod") ? 1 : 0) - (b.name.startsWith("lod") ? 1 : 0) || b.name.localeCompare(a.name));
  // Power at 12+ knots (BRIEF §5): Ajire glows and the glyphs on his arms light, gold, in the Line's pulse.
  const glowU = { value: 0 }, glowT = { value: 0 };
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (mat.userData.ajireGlow) return;
    mat.userData.ajireGlow = true;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uKGlow = glowU; sh.uniforms.uKTime = glowT; sh.uniforms.uKGlyphs = { value: glyphStrip() };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vKB;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvKB = position;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vKB; uniform float uKGlow, uKTime; uniform sampler2D uKGlyphs;`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        if (uKGlow > 0.001) {
          float ax = abs(vKB.x);
          if (ax > 0.3 && ax < 0.78 && vKB.y > 1.2) {
            float u = ax * 10.0, v = fract(atan(vKB.y - 1.42, vKB.z) / 6.2832 * 2.0);
            float gi = floor(fract(sin(floor(u) * 12.9) * 4375.5) * ${GLYPHS}.0);
            float g = texture2D(uKGlyphs, vec2((gi + fract(u)) / ${GLYPHS}.0, v)).r;
            totalEmissiveRadiance += vec3(1.0, 0.68, 0.25) * g * 2.2 * uKGlow * (0.7 + 0.3 * sin(uKTime * 4.0));
          }
          float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += vec3(1.0, 0.62, 0.22) * fr * 0.55 * uKGlow;
        }`);
    };
    mat.customProgramCacheKey = () => "ajire-glow";
  });
  paintObject(model, "focal");
  const hips = bones.mixamorigHips, spine = bones.mixamorigSpine, spine2 = bones.mixamorigSpine2;
  const gripR = makeGrip(model, "mixamo", "r", TRIGGER); // at rest: the fingers' bend axes
  const handR = bones.mixamorigRightHand, foreR = bones.mixamorigRightForeArm;
  const mixer = new THREE.AnimationMixer(model);

  // ---- actions and their weights ----
  type Slot = { a: THREE.AnimationAction; w: number; want: number };
  const slots = new Map<string, Slot>();
  // His own clips (owner, 15 Dec: "my character (Ajire) must use its original rig and animations plus your fighting
  // pose"): idle, walk, run, sprint and death come from his file, layered like the rest; the pistol, the roll, the
  // dagger strike, kneeling and hauling stay the library's fighting poses.
  // Idle (owner, 16 Dec: "create an idle pose for ajire, he must not be holding a gun everytime"; his own "Idle" is an
  // alert stance): the library's relaxed idle; his own walk, run and sprint.
  const OWN: Record<string, string> = { Walk_Loop: "Walking", Jog_Fwd_Loop: "Running", Sprint_Loop: "Run_03", Death01: "Dead" };
  const joints = findJoints(gltf.scene, "mixamo");
  const own = (name: string, which: "full" | "upper" | "lower"): THREE.AnimationClip | null => OWN[name] ? ownBy(OWN[name], which) : null;
  const ownBy = (srcName: string, which: "full" | "upper" | "lower"): THREE.AnimationClip | null => {
    const src = gltf.animations.find((c) => c.name === srcName);
    if (!src) return null;
    const set = which === "upper" ? UPPER_J : which === "lower" ? LOWER_J : null;
    const names = new Set(Object.entries(joints).filter(([k]) => !set || set.has(k)).map(([, o]) => o.name));
    const hips = joints.hips?.name;
    const tracks = src.tracks.filter((t) => {
      const [bone, prop] = t.name.split(".");
      if (prop === "scale") return false;
      if (prop === "position") return bone === hips && which !== "upper";
      return names.has(bone);
    });
    return new THREE.AnimationClip(`${src.name}:${which}`, src.duration, tracks);
  };
  const add = (name: string, which: "full" | "upper" | "lower") => {
    const clip = (OWN[name] ? own(name, which) : null) ?? (which === "full" ? rt.clip(name) : rt.layer(name, which));
    if (!clip) { console.warn("missing clip", name); return; }
    const a = mixer.clipAction(clip);
    if (ONCE.has(name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    a.enabled = true; a.setEffectiveWeight(0); a.play();
    slots.set(name, { a, w: 0, want: 0 });
  };
  FULL.forEach((n) => add(n, "full"));
  LOWER.forEach((n) => add(n, "lower"));
  UPPER.forEach((n) => add(n, "upper"));
  // Unarmed upper body (out of a fight the gun rides on his hip): arms easy at rest, swinging as he walks and runs.
  const addUpper = (key: string, clip: THREE.AnimationClip | null) => {
    if (!clip) { console.warn("missing clip", key); return; }
    const a = mixer.clipAction(clip); a.enabled = true; a.setEffectiveWeight(0); a.play();
    slots.set(key, { a, w: 0, want: 0 });
  };
  addUpper("relax:Idle", rt.layer("Idle_Loop", "upper"));
  addUpper("relax:Walk", ownBy("Walking", "upper"));
  addUpper("relax:Jog", ownBy("Running", "upper"));
  slots.get("Idle_Loop")!.w = 1;
  { const ri = slots.get("relax:Idle"); if (ri) ri.w = 1; }

  // ---- the pistol in the right hand, the dagger on the hip ----
  const pistol = new THREE.Group();
  // The machine gun (owner, 16 Dec: the old LootLine's big LMG; Meshy from a text prompt, CREDITS.md): about 1.05 m,
  // its barrel turned from -X onto +Z, the pistol grip at the hand.
  const pg = (await gltfLoader(renderer).loadAsync("./assets/models/lmg.glb")).scene;
  pg.rotation.y = Math.PI / 2;
  {
    pg.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(pg), sz = box.getSize(new THREE.Vector3());
    pg.scale.multiplyScalar(1.05 / Math.max(sz.x, sz.y, sz.z));
    pg.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(pg);
    const c = b2.getCenter(new THREE.Vector3());
    pg.position.set(-c.x, -c.y + 0.05, -c.z + 0.12);
    // One mesh (budget pass, 15 Dec): the file's two parts share a material, so they merge into one draw.
    pg.updateMatrixWorld(true);
    const parts: THREE.Mesh[] = [];
    pg.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o as THREE.Mesh); });
    const inv = new THREE.Matrix4().copy(pg.matrixWorld).invert();
    const merged = mergeGeometries(parts.map((m) => conform(m.geometry, new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), ["position", "normal", "uv"])))!;
    const one = new THREE.Mesh(merged, parts[0].material);
    one.castShadow = true;
    pg.clear();
    pg.add(one);
    pistol.add(pg);
  }
  const muzzleAt = new THREE.Object3D();
  muzzleAt.position.set(0, 0.06, 0.64);
  pistol.add(muzzleAt);

  // Place a held item: in a reference pose, at the hand plus an offset in the figure's frame, pointing forward (+Z).
  const holdAt = (obj: THREE.Object3D, bone: THREE.Object3D, clip: string, off: THREE.Vector3, rot: THREE.Euler) => {
    const c = rt.clip(clip)!;
    const m2 = new THREE.AnimationMixer(model);
    const a = m2.clipAction(c); a.play(); m2.setTime(0.1);
    model.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const bm = new THREE.Matrix4().multiplyMatrices(inv, bone.matrixWorld);
    const bp = new THREE.Vector3().setFromMatrixPosition(bm).add(off);
    const D = new THREE.Matrix4().compose(bp, new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(1, 1, 1));
    // The model may carry a unit scale on its armature: undo it so the item keeps its size.
    bm.invert().multiply(D).decompose(obj.position, obj.quaternion, obj.scale);
    a.stop(); m2.uncacheRoot(model);
    bone.add(obj);
    for (const k of Object.keys(bones)) void k;
  };
  holdAt(pistol, handR, "Pistol_Aim_Neutral", new THREE.Vector3(-0.01, -0.02, 0.07), new THREE.Euler(0, 0, 0));
  // The holstered pistol: on his right hip, barrel down, while he is not fighting.
  const holster = new THREE.Group();
  holster.add(pg.clone());
  // Slung across his back, barrel up over the right shoulder, while he is not fighting.
  holdAt(holster, hips, "Idle_Loop", new THREE.Vector3(0.02, 0.32, -0.19), new THREE.Euler(-Math.PI / 2 + 0.2, 0, -0.55));
  holster.visible = false;
  let armed = 0; // 0 relaxed (gun holstered) .. 1 fighting (gun in hand)

  let dagger = createDagger(daggerKind);
  const sheath = new THREE.Group(), inHand = new THREE.Group();
  const placeDagger = () => {
    sheath.clear(); inHand.clear();
    const d1 = dagger.root, d2 = dagger.root.clone();
    // On the left hip, blade down and back.
    d1.rotation.set(0, 0, -Math.PI / 2 - 0.25);
    sheath.add(d1);
    // In the hand: blade forward along +Z, edge down.
    d2.rotation.set(0, -Math.PI / 2, 0);
    inHand.add(d2);
  };
  placeDagger();
  holdAt(sheath, hips, "Idle_Loop", new THREE.Vector3(0.19, -0.02, 0.02), new THREE.Euler(0, 0, 0));
  holdAt(inHand, handR, "Sword_Attack", new THREE.Vector3(-0.01, -0.01, 0.04), new THREE.Euler(-0.2, 0, 0));
  inHand.visible = false;

  // ---- cloth wraps tied round both wrists (owner, 16 Dec), two loose tails each that stream back when he runs ----
  const wrapU = { uT: { value: 0 }, uRun: { value: 0 } };
  const wrapMat = new THREE.MeshStandardMaterial({ color: "#7a1f14", roughness: 0.92, side: THREE.DoubleSide });
  wrapMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, wrapU);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT, uRun;\nattribute float aTail;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        { float d = clamp(-position.y / 0.3, 0.0, 1.0) * aTail; float w = d * d;
          float sway = sin(uT * (3.0 + uRun * 9.0) - d * 5.0 + aTail * 2.0);
          transformed.z += (-0.22 * uRun * w) + sway * w * (0.025 + 0.06 * uRun);
          transformed.y += 0.14 * uRun * w;
          transformed.x += cos(uT * 5.3 + d * 4.0) * w * 0.02 * (0.3 + uRun); }`);
  };
  wrapMat.customProgramCacheKey = () => "ajire-wrap";
  const wrapGeo = (() => {
    const band = new THREE.CylinderGeometry(0.046, 0.05, 0.09, 12, 1, true);
    const tails = [new THREE.PlaneGeometry(0.035, 0.3, 1, 6), new THREE.PlaneGeometry(0.028, 0.24, 1, 6)];
    tails[0].translate(0.012, -0.15 - 0.03, -0.045); tails[1].translate(-0.014, -0.12 - 0.03, -0.05).rotateY(0.4);
    const parts = [band, ...tails].map((g, i) => { const n = g.getAttribute("position").count; g.setAttribute("aTail", new THREE.BufferAttribute(new Float32Array(n).fill(i === 0 ? 0 : 1), 1)); return g.toNonIndexed(); });
    return mergeGeometries(parts)!;
  })();
  for (const hb of [bones.mixamorigLeftHand, handR]) {
    if (!hb) continue;
    const w = new THREE.Mesh(wrapGeo, wrapMat); w.castShadow = false; w.frustumCulled = false;
    const g = new THREE.Group(); g.add(w);
    holdAt(g, hb, "Idle_Loop", new THREE.Vector3(0, 0.07, 0), new THREE.Euler(0, 0, 0));
  }

  // ---- state ----
  let action: Act = "none", actT = 0, actLen = 0, kick = 0, hipYaw = 0;
  const lenOf = (n: string) => slots.get(n)?.a.getClip().duration ?? 1;
  const start = (n: string, speed = 1) => { const s = slots.get(n); if (!s) return 0; s.a.reset(); s.a.timeScale = speed; s.a.play(); return lenOf(n) / speed; };
  const qa = new THREE.Quaternion(), qp = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const turn = (b: THREE.Object3D, ang: number) => {
    // Rotate a bone about the world up axis by ang (in its parent's frame).
    b.parent!.getWorldQuaternion(qp);
    qa.setFromAxisAngle(Y, ang);
    b.quaternion.premultiply(qp.clone().invert().multiply(qa).multiply(qp));
  };

  // ---- the film: one full-body clip at a time ----
  let cineOn = false, cineCur: THREE.AnimationAction | null = null;
  const cineSet = new Set<THREE.AnimationAction>();
  const ownCache = new Map<string, THREE.AnimationClip | null>();

  const api: Player = {
    root, bones, pistol,
    get dagger() { return dagger; },
    get action() { return action; },
    muzzle: (out) => muzzleAt.getWorldPosition(out),
    act(a) {
      if (action === "dead") return 0;
      action = a; actT = 0;
      const map: Partial<Record<Act, [string, number]>> = {
        roll: ["Roll", 1.25], hit: ["Hit_Chest", 1.4], dead: ["Death01", 1], melee: ["Sword_Attack", 1.5], reload: ["Pistol_Reload", 1.1], knot: ["Interact", 1],
      };
      const m = map[a];
      actLen = m ? start(m[0], m[1]) : a === "repair" ? 1e9 : a === "drag" ? 1e9 : 0;
      if (a === "repair") start("Fixing_Kneeling");
      if (a === "none") actLen = 0;
      return actLen;
    },
    recoil() { kick = 1; },
    setDagger(kind) { dagger = createDagger(kind); placeDagger(); },
    setDetail(level) { levels.forEach((m, i) => { m.visible = i === level && !(m.name === "lod0"); }); if (!levels[level]) levels[0].visible = true; },
    setGlow(k) { glowU.value += (k - glowU.value) * 0.08; },
    reset() {
      action = "none"; actT = 0; actLen = 0; kick = 0; hipYaw = 0;
      for (const [n, sl] of slots) { if (ONCE.has(n)) sl.a.stop(); sl.w = 0; sl.a.setEffectiveWeight(0); sl.a.play(); }
      slots.get("Idle_Loop")!.w = 1; const ri = slots.get("relax:Idle"); if (ri) ri.w = 1; armed = 0;
    },
    cine(clip, o = {}) {
      if (!clip) {
        for (const a of cineSet) a.stop();
        cineCur = null; cineOn = false;
        api.reset();
        return;
      }
      if (!cineOn) { cineOn = true; for (const sl of slots.values()) { sl.w = 0; sl.a.setEffectiveWeight(0); } }
      const a = mixer.clipAction(clip);
      cineSet.add(a);
      a.reset(); a.enabled = true; a.timeScale = o.speed ?? 1;
      if (o.loop === false) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat, Infinity);
      a.setEffectiveWeight(1); a.play();
      if (cineCur && cineCur !== a && (o.fade ?? 0.35) > 0) cineCur.crossFadeTo(a, o.fade ?? 0.35, false);
      else if (cineCur && cineCur !== a) cineCur.stop();
      cineCur = a;
    },
    cineUpdate(dt) {
      glowT.value += dt;
      gripR.pre();
      mixer.update(dt);
      gripR.post();
    },
    ownClip(name) {
      if (!ownCache.has(name)) { const c = ownBy(name, "full"); if (c) c.name = `own:${name}`; ownCache.set(name, c); }
      return ownCache.get(name) ?? null;
    },
    carry(o) {
      if (o.pistol !== undefined) { pistol.visible = o.pistol; holster.visible = false; }
      if (o.sheath !== undefined) sheath.visible = o.sheath;
      if (o.blade !== undefined) { inHand.visible = o.blade; dagger.setGlow(o.blade ? 1.4 : 0.35); }
    },
    update(dt, s) {
      wrapU.uT.value += dt; wrapU.uRun.value += (Math.min(1, s.speed / 7) - wrapU.uRun.value) * Math.min(1, dt * 4);
      actT += dt; glowT.value += dt;
      if (action !== "none" && action !== "dead" && actT >= actLen) action = "none";
      for (const sl of slots.values()) sl.want = 0;
      const set = (n: string, w: number) => { const sl = slots.get(n); if (sl) sl.want += w; };
      // Full-body overrides.
      const full: string | null = action === "dead" ? "Death01" : action === "roll" ? "Roll" : action === "melee" ? "Sword_Attack"
        : action === "repair" ? "Fixing_Kneeling" : action === "drag" ? "Push_Loop" : action === "hit" ? "Hit_Chest" : action === "knot" ? "Interact"
        : s.air ? "Jump_Loop" : s.slide >= 0 ? "Roll" : s.sprint ? "Sprint_Loop" : null;
      if (full) set(full, 1);
      else {
        // Lower body by ground speed.
        const crouch = s.stance > 0;
        const v = s.speed;
        const back = Math.abs(s.moveAngle) > Math.PI * 0.62;
        if (v < 0.25) set(crouch ? "Crouch_Idle_Loop" : "Idle_Loop", 1);
        else if (crouch) set("Crouch_Fwd_Loop", 1);
        else { const k = THREE.MathUtils.smoothstep(v, 2.2, 4.5); set("Walk_Loop", 1 - k); set("Jog_Fwd_Loop", k); }
        const dir = back ? -1 : 1;
        slots.get("Walk_Loop")!.a.timeScale = dir * THREE.MathUtils.clamp(v / 1.6, 0.6, 1.8);
        slots.get("Jog_Fwd_Loop")!.a.timeScale = dir * THREE.MathUtils.clamp(v / 4.2, 0.8, 1.5);
        slots.get("Crouch_Fwd_Loop")!.a.timeScale = dir * THREE.MathUtils.clamp(v / 1.4, 0.6, 1.6);
        // Upper body: relaxed (gun on the hip) until he aims, shoots or reloads; then the gun.
        const fight = action === "reload" || s.aim > 0.05;
        armed += ((fight ? 1 : 0) - armed) * Math.min(1, dt * (fight ? 12 : 2.5));
        const relax = 1 - armed;
        if (relax > 0.001) {
          const kj = THREE.MathUtils.smoothstep(v, 2.2, 4.5);
          if (v < 0.25) set("relax:Idle", relax); else { set("relax:Walk", relax * (1 - kj)); set("relax:Jog", relax * kj); }
          const rw = slots.get("relax:Walk"), rj = slots.get("relax:Jog");
          if (rw) rw.a.timeScale = slots.get("Walk_Loop")!.a.timeScale; if (rj) rj.a.timeScale = slots.get("Jog_Fwd_Loop")!.a.timeScale;
        }
        if (action === "reload") set("Pistol_Reload", armed);
        else {
          const up = THREE.MathUtils.clamp(-s.pitch / 0.75, 0, 1), down = THREE.MathUtils.clamp(s.pitch / 0.75, 0, 1);
          set("Pistol_Idle_Loop", armed * (1 - s.aim));
          set("Pistol_Aim_Up", armed * s.aim * up); set("Pistol_Aim_Down", armed * s.aim * down); set("Pistol_Aim_Neutral", armed * s.aim * (1 - up - down));
        }
      }
      // Ease weights (fast in, a little slower out).
      for (const sl of slots.values()) {
        sl.w += (sl.want - sl.w) * Math.min(1, dt * (sl.want > sl.w ? 14 : 10));
        sl.a.setEffectiveWeight(sl.w < 0.002 ? 0 : sl.w);
      }
      gripR.pre();
      mixer.update(dt);
      gripR.post(); // his gun hand closes round the grip, the index on the trigger (src/game/grip.ts)
      // Hips toward the way he moves (strafing), chest back onto the aim.
      let want = 0;
      if (!full && s.speed > 0.4) {
        let a = s.moveAngle;
        if (Math.abs(a) > Math.PI * 0.62) a = a - Math.sign(a) * Math.PI; // backing up: legs face back, clip runs backwards
        want = THREE.MathUtils.clamp(a, -1.1, 1.1);
      }
      hipYaw += (want - hipYaw) * Math.min(1, dt * 10);
      if (Math.abs(hipYaw) > 0.01) { turn(hips, hipYaw); turn(spine, -hipYaw * 0.6); turn(spine2, -hipYaw * 0.4); }
      // Recoil: the gun arm flicks up and settles.
      kick = Math.max(0, kick - dt * 9);
      if (kick > 0) { foreR.rotateX(-0.35 * kick); handR.rotateX(-0.25 * kick); }
      // Dagger: in the hand for the strike and the Line, on the hip otherwise; the pistol hides meanwhile.
      const blade = action === "melee" || action === "repair" || action === "drag" || action === "knot";
      inHand.visible = blade; sheath.visible = !blade;
      pistol.visible = !blade && action !== "dead" && armed > 0.35;
      holster.visible = !pistol.visible && action !== "dead";
      dagger.setGlow(blade ? 1.4 : 0.35);
    },
  };
  return api;
}
