// Guards (BRIEF §6, Phase 2): the five chess pieces Ajire sets at his knots, each a mythic African warrior (owner, 15 Dec:
// "they must all be dressed as an African warrior ... light for rendering"; "the mannequin model operator for all guard
// body structure"). Body: the Stichless Mannequin (arvelmay, CC BY 4.0), the rig the Eleni share (BRIEF §12: one
// mannequin rig with skins), at its 6k-triangle level near and 3k / 1.5k further off; the warrior's dress and the mythic
// skins are painted in the shader (src/fx/mythic.ts mythicMannequin); gear from the licensed files in public/assets/gear,
// tinted to each palette. Moves: the Quaternius Universal Animation Library (CC0) moved onto the mannequin's rig.
//
// Chess movement on a 2.6 m tile:
//   Askari  pawn    one step forward toward the threat, strikes on the diagonal, never retreats, else patrols its knot.
//                   Leopard's Veil: on patrol it fades to a shimmer the Eleni ignore; the first strike out of it is double.
//   Nyati   knight  L-shaped leaps over anything; hunts Soul Thieves, then Severers, then Whisperers, else the biggest
//                   group; leaps home when its knot is struck. Ṣàngó's Leap: every landing calls lightning (stun).
//   Mganga  bishop  slides on the diagonals, fires water serpents down them, steps back when Eleni come within 2 tiles.
//                   Aido-Hwedo's Coil: a serpent ring round its knot slows and burns everything inside for 5 s.
//   Ngome   rook    planted; strikes anything in its row or column with a fissure; can't be knocked back; walks to the
//                   nearest knot if its own falls. Walls of the Ancients: surrounded or hurt, it slams a ring of stone.
//   Nyota   queen   moves any way, reads the lanes (cutters, thieves, sieges first). Sunrise Crown: when Ajire's
//                   health falls below 30% it arrives at his side in a flare of sunlight, blinds the Eleni and heals him.
import * as THREE from "three";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import type { GuardKind } from "../fx/figures";
import { gearModel } from "../fx/figures";
import { gearAtlas, bakeGear, placeTip, useGear, loadGlb, type Baked } from "../fx/skingear";
import { LOD } from "../world/lodbatch";
import { makeGrip, gripInFist, type Grip } from "./grip";
import { createRetargeter } from "./retarget";
import { MYTHIC, mythicMannequin, mythicGear, createAuraField, createDiscs, glowOf, fxOf, DARK_BLUE, type MythicFx, type MythicUniforms } from "../fx/mythic";
import type { Nav } from "./nav";
import { paintObject } from "../render/painted";
import type { Eleni } from "./enemies";

export interface GuardDef { name: string; chess: string; cost: number; limit: number; str: number; stl: number; end: number; vig: number; move: string; scale: number }
export const GUARDS: Record<GuardKind, GuardDef> = {
  askari: { name: "Askari", chess: "Pawn", cost: 1, limit: 3, str: 2, stl: 4, end: 2, vig: 3, scale: 0.97,
    move: "One step forward, strikes on the diagonal, never retreats. Fades to a shimmer on patrol; its first strike is double." },
  nyati: { name: "Nyati", chess: "Knight", cost: 3, limit: 1, str: 4, stl: 3, end: 3, vig: 4, scale: 1.05,
    move: "Leaps in an L over anything. Hunts Soul Thieves, Severers and Whisperers. Lightning strikes where it lands." },
  mganga: { name: "Mganga", chess: "Bishop", cost: 5, limit: 1, str: 2, stl: 2, end: 2, vig: 5, scale: 1.02,
    move: "Slides on the diagonals and fires water serpents down them. Coils a serpent ring round its knot when crowded." },
  ngome: { name: "Ngome", chess: "Rook", cost: 4, limit: 1, str: 5, stl: 2, end: 5, vig: 3, scale: 1.1,
    move: "Planted. Strikes anything in its row or column. Can't be knocked back. Slams a ring of stone when surrounded." },
  nyota: { name: "Nyota", chess: "Queen", cost: 8, limit: 1, str: 5, stl: 4, end: 5, vig: 5, scale: 1.15,
    move: "Moves any way and reads the lanes. Once a run, at a Royal knot. Comes to you in sunlight when your health falls below 30%." },
};
const T = 2.6; // a tile
const hpOf = (k: GuardKind) => 80 + GUARDS[k].end * 50;
const dmgOf = (k: GuardKind) => 10 + GUARDS[k].str * 8;
const sightOf = (k: GuardKind) => 10 + GUARDS[k].vig * 4;
const TURN: Record<GuardKind, number> = { askari: 0.7, nyati: 0.45, mganga: 0.9, ngome: 1.1, nyota: 0.6 };
const LEASH: Record<GuardKind, number> = { askari: 18, nyati: 45, mganga: 26, ngome: 0, nyota: 34 };
const CLIPS = ["Idle_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Sword_Attack", "Punch_Jab", "Punch_Cross", "Spell_Simple_Enter", "Idle_Torch_Loop", "Sword_Idle",
  "Spell_Simple_Idle_Loop", "Spell_Simple_Shoot", "Hit_Chest", "Death01", "Jump_Loop", "Interact", "Crouch_Idle_Loop"];
// From the second library (UE names, the mannequin's own): the sword set, blocks, shield moves, the hook, the throw, the leap.
const CLIPS2 = ["Sword_Regular_A", "Sword_Regular_B", "Sword_Regular_C", "Sword_Regular_Combo", "Sword_Block", "Shield_OneShot",
  "Idle_Shield_Loop", "Idle_Shield_Break", "OverhandThrow", "Melee_Hook", "NinjaJump_Idle_Loop", "NinjaJump_Land"];
/**
 * Each guard's fighting set (owner, 15 Dec: "the guards will have a separate pose of up to 10 attack and fighting
 * animations"): [clip, impact as a fraction of the clip, speed]. A strike picks one at random (never the same twice
 * running); the impact lands on its own frame. Casters (Mganga, Nyota) release their bolt at the impact.
 */
type Atk = [string, number, number];
const ATTACKS: Record<GuardKind, Atk[]> = {
  askari: [["Sword_Regular_A", 0.42, 1.2], ["Sword_Regular_B", 0.42, 1.2], ["Sword_Regular_C", 0.4, 1.2], ["Sword_Regular_Combo", 0.3, 1.25],
    ["Sword_Attack", 0.38, 1.3], ["Shield_OneShot", 0.38, 1.2], ["Punch_Jab", 0.38, 1.2], ["Punch_Cross", 0.4, 1.2], ["Melee_Hook", 0.45, 1.2], ["OverhandThrow", 0.5, 1.2]],
  nyati: [["Sword_Regular_A", 0.42, 1.35], ["Sword_Regular_B", 0.42, 1.35], ["Sword_Regular_C", 0.4, 1.35], ["Sword_Regular_Combo", 0.3, 1.4],
    ["Sword_Attack", 0.38, 1.4], ["Melee_Hook", 0.45, 1.3], ["Punch_Cross", 0.4, 1.3], ["Punch_Jab", 0.38, 1.3], ["NinjaJump_Land", 0.3, 1.2], ["OverhandThrow", 0.5, 1.3]],
  mganga: [["Spell_Simple_Shoot", 0.45, 1.1], ["OverhandThrow", 0.5, 1.15], ["Sword_Regular_A", 0.42, 1.1], ["Sword_Regular_B", 0.42, 1.1], ["Sword_Regular_C", 0.4, 1.1],
    ["Punch_Cross", 0.4, 1.1], ["Sword_Attack", 0.38, 1.15], ["Melee_Hook", 0.45, 1.1], ["Spell_Simple_Enter", 0.6, 1.2], ["Sword_Regular_Combo", 0.3, 1.15]],
  ngome: [["Sword_Regular_A", 0.45, 0.95], ["Sword_Regular_B", 0.45, 0.95], ["Sword_Regular_C", 0.42, 0.95], ["Sword_Regular_Combo", 0.3, 1.0], ["Sword_Attack", 0.42, 0.9],
    ["Shield_OneShot", 0.4, 1.0], ["Melee_Hook", 0.45, 1.0], ["Punch_Cross", 0.42, 1.0], ["OverhandThrow", 0.5, 1.0], ["Punch_Jab", 0.4, 1.0]],
  nyota: [["OverhandThrow", 0.5, 1.2], ["Spell_Simple_Shoot", 0.45, 1.2], ["Sword_Regular_A", 0.42, 1.25], ["Sword_Regular_B", 0.42, 1.25], ["Sword_Regular_C", 0.4, 1.25],
    ["Sword_Regular_Combo", 0.3, 1.3], ["Sword_Attack", 0.38, 1.3], ["Melee_Hook", 0.45, 1.2], ["Punch_Cross", 0.4, 1.2], ["NinjaJump_Land", 0.3, 1.2]],
};
const BLOCKS: Record<GuardKind, string[]> = { askari: ["Shield_OneShot", "Idle_Shield_Break", "Sword_Block"], nyati: ["Sword_Block", "Hit_Chest"], mganga: ["Sword_Block", "Hit_Chest"], ngome: ["Idle_Shield_Break", "Shield_OneShot"], nyota: ["Sword_Block", "Hit_Chest"] };
const ONCE = new Set(["Sword_Attack", "Punch_Jab", "Punch_Cross", "Spell_Simple_Enter", "Spell_Simple_Shoot", "Hit_Chest", "Death01", "Interact",
  "Sword_Regular_A", "Sword_Regular_B", "Sword_Regular_C", "Sword_Regular_Combo", "Sword_Block", "Shield_OneShot", "Idle_Shield_Break", "OverhandThrow", "Melee_Hook", "NinjaJump_Land"]);

export interface Guard {
  id: number; kind: GuardKind; house: string; home: THREE.Vector3; face: number; pos: THREE.Vector3; yaw: number;
  hp: number; max: number; state: "spawn" | "idle" | "move" | "attack" | "leap" | "cast" | "dead"; t: number; turn: number; cool: number; ult: number;
  slot: number; root: THREE.Group; mixer: THREE.AnimationMixer; actions: Map<string, THREE.AnimationAction>; cur: string;
  u: MythicUniforms; lods: THREE.SkinnedMesh[]; goal: THREE.Vector3 | null; target: Eleni | null; hitAt: number; hitDone: boolean;
  leap: { from: THREE.Vector3; to: THREE.Vector3; t: number } | null; veil: number; armed: boolean; flash: number; power: number;
  patrol: number; atAjire: number; tip: THREE.Object3D | null;
  /** When the current strike's clip ends (s into the state), the last strike's clip, and whether foes are near. */
  atkEnd: number; lastAtk: string; alert: boolean;
  /** The hands' grips (src/game/grip.ts): the fingers close round the weapon and the shield's handle every frame. */
  gripR: Grip; gripL: Grip;
}

interface Bolt { kind: GuardKind; mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; target: Eleni | null; life: number; dmg: number; t: number }

export interface GuardHooks {
  /** A guard hit an Eleni (damage, plus an optional slow or stun in seconds). Returns true if it died. */
  hit(e: Eleni, n: number, g: Guard, opts?: { slow?: number; stun?: number; push?: THREE.Vector3 }): boolean;
  heal(n: number): void;
  /** Is this house's knot being struck right now? */
  knotThreat(house: string): boolean;
  /** The nearest other sealed knot without a guard (for an Ngome whose knot fell), or null. */
  nearestFreeKnot(from: THREE.Vector3, except: string): { house: string; pos: THREE.Vector3; face: number } | null;
  shake(k: number): void;
  say(id: string, line: string): void;
}

export async function createGuards(renderer: THREE.WebGLRenderer, scene: THREE.Scene, nav: Nav, fx: MythicFx, hooks: GuardHooks) {
  // One parse of each file for the guards, the film's Griot and the families (src/fx/skingear.ts loadGlb cache).
  const [man, u1, u2] = await Promise.all([loadGlb(renderer, "./assets/chars/mannequin.glb"), loadGlb(renderer, "./assets/anim/ual1.glb"), loadGlb(renderer, "./assets/anim/ual2.glb")]) as GLTF[];
  const rt = createRetargeter(u1.scene, "rigify", u1.animations, man.scene, "ue");
  const rt2 = createRetargeter(u2.scene, "ue", u2.animations, man.scene, "ue");
  const clips = new Map<string, THREE.AnimationClip>();
  for (const n of CLIPS) { const c = rt.clip(n); if (c) clips.set(n, c); }
  for (const n of CLIPS2) { const c = rt2.clip(n); if (c) clips.set(n, c); }
  // The mannequin's own idle (owner, 15 Dec: "Every character must use their original rig, bone structure and animations").
  const ownIdle = man.animations.find((c) => c.name === "Idle_A");
  if (ownIdle) clips.set("Idle_A", ownIdle);
  // At rest: the mannequin's own Idle_A, with the arm that holds the weapon in a holding pose on top (the torch arm keeps
  // a spear or staff upright; the ready-sword arm carries a blade), so the weapon held in the fist stands as it should.
  const ARM = (n: string, side: string) => /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(n) && n.endsWith(`_${side}`);
  const HOLD: Record<GuardKind, [string, string[]]> = { askari: ["Idle_Torch_Loop", ["r"]], nyati: ["Sword_Idle", ["r", "l"]], mganga: ["Idle_Torch_Loop", ["r"]], ngome: ["Sword_Idle", ["r"]], nyota: ["Idle_Torch_Loop", ["r"]] };
  for (const k of Object.keys(HOLD) as GuardKind[]) {
    const base = clips.get("Idle_A") ?? clips.get("Idle_Loop")!, arm = clips.get(HOLD[k][0]), sides = HOLD[k][1];
    const bone = (t: THREE.KeyframeTrack) => t.name.split(".")[0];
    const tracks = arm ? [...base.tracks.filter((t) => !sides.some((sd) => ARM(bone(t), sd))), ...arm.tracks.filter((t) => sides.some((sd) => ARM(bone(t), sd)) && t.name.endsWith(".quaternion"))] : base.tracks;
    clips.set(`rest_${k}`, new THREE.AnimationClip(`rest_${k}`, base.duration, tracks));
  }
  const aura = createAuraField(scene, 8, 30);
  const discs = createDiscs(scene, 8);
  const slots: Array<Guard | null> = new Array(8).fill(null);
  const list: Guard[] = [];
  const bolts: Bolt[] = [];
  let nextId = 1, nyotaUsed = false, hold = false;

  // ---- gear: licensed files, tinted; placed once in a reference pose and carried by the bones ----
  const gearCache = new Map<string, THREE.Object3D>();
  const gear = async (file: string, size: number, kind: GuardKind, glow = 0.25) => {
    const key = `${file}:${size}:${kind}`;
    if (!gearCache.has(key)) gearCache.set(key, await gearModel(renderer, file, size, (m) => { const c = mythicGear(m, kind, glow); m.copy(c); }));
    const g = gearCache.get(key)!.clone(true);
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    return g;
  };
  /** Stand a gear file upright (its longest side along +Y) with the grip `grip` of the way up from its lower end. */
  const upright = (o: THREE.Object3D, grip: number) => {
    const w = new THREE.Group(); w.add(o);
    const s0 = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    if (s0.x >= s0.y && s0.x >= s0.z) o.rotation.z = Math.PI / 2; else if (s0.z >= s0.y && s0.z >= s0.x) o.rotation.x = Math.PI / 2;
    w.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    o.position.sub(c); o.position.y += sz.y * (0.5 - grip);
    return w;
  };
  /** Hold obj at a bone: in the clip's pose at 0.1 s, at the bone plus an offset in the figure's frame, rotated in it. */
  const holdAt = (root: THREE.Group, obj: THREE.Object3D, bone: THREE.Object3D, clip: string, off: [number, number, number], rot: [number, number, number]) => {
    const c = clips.get(clip)!;
    const m2 = new THREE.AnimationMixer(root);
    const a = m2.clipAction(c); a.play(); m2.setTime(0.1);
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const bm = new THREE.Matrix4().multiplyMatrices(inv, bone.matrixWorld);
    const bp = new THREE.Vector3().setFromMatrixPosition(bm).add(new THREE.Vector3(...off));
    const D = new THREE.Matrix4().compose(bp, new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1));
    bm.invert().multiply(D).decompose(obj.position, obj.quaternion, obj.scale);
    a.stop(); m2.uncacheRoot(root);
    bone.add(obj);
  };

  // ---- a body for each kind, pooled; its gear baked into it (src/fx/skingear.ts): one draw per guard ----
  const pool: Record<GuardKind, Array<Pick<Guard, "root" | "mixer" | "u" | "lods" | "tip" | "gripR" | "gripL">>> = { askari: [], nyati: [], mganga: [], ngome: [], nyota: [] };
  const atlas = await gearAtlas(renderer);
  const baked: Partial<Record<GuardKind, Baked>> = {};
  const build = async (kind: GuardKind) => {
    const root = SkeletonUtils.clone(man.scene) as THREE.Group;
    const mat = mythicMannequin(kind);
    useGear(mat);
    const bones: Record<string, THREE.Object3D> = {};
    const lods: THREE.SkinnedMesh[] = [];
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones[o.name] = o;
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) {
        m.material = mat; m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false;
        if (m.name.startsWith("lod")) lods.push(m); else m.visible = false; // the 10k full mesh is not needed
      }
    });
    lods.sort((a, b) => b.name.localeCompare(a.name)); // lod2 (6k), lod1 (3k), lod0 (1.5k)
    const R = bones.hand_r, Lh = bones.hand_l, LF = bones.lowerarm_l, Hd = bones.head;
    const gripR = makeGrip(root, "ue", "r"), gripL = makeGrip(root, "ue", "l"); // at rest: their bend axes
    if (!baked[kind]) await dress(kind, root, R, Lh, LF, Hd, lods, gripR, gripL);
    const B = baked[kind]!;
    lods.forEach((m, i) => { m.geometry = B.geos[i]; });
    let tip: THREE.Object3D | null = null;
    for (const t of B.tips) tip = placeTip(bones, t);
    root.scale.setScalar(GUARDS[kind].scale);
    paintObject(root, "focal");
    return { root, mixer: new THREE.AnimationMixer(root), u: mat.userData.u as MythicUniforms, lods, tip, gripR, gripL };
  };
  /** Place a kind's gear on its first body, in the idle pose, and bake it (the mask is left off the farthest level). */
  const dress = async (kind: GuardKind, root: THREE.Group, R: THREE.Object3D, Lh: THREE.Object3D, LF: THREE.Object3D, Hd: THREE.Object3D, lods: THREE.SkinnedMesh[], gripR: Grip, gripL: Grip) => {
    const placed: THREE.Object3D[] = [];
    const hold = (obj: THREE.Object3D, bone: THREE.Object3D, off: [number, number, number], rot: [number, number, number]) => { holdAt(root, obj, bone, "Idle_Loop", off, rot); placed.push(obj); return obj; };
    // Weapons in a closed fist (src/game/grip.ts): the grip point at the fist's centre, the shaft along the knuckles.
    // Each weapon is set in the pose the guard rests in (its rest_<kind> idle: a spear or staff upright in the torch arm,
    // blades in the ready-sword arms), the fingers closed.
    const fistPose = () => {
      const m2 = new THREE.AnimationMixer(root), a = m2.clipAction(clips.get(`rest_${kind}`) ?? clips.get("Idle_Loop")!); a.play(); m2.setTime(0.4);
      gripR.pre(); gripL.pre(); root.updateMatrixWorld(true); gripR.post(); gripL.post(); root.updateMatrixWorld(true);
      a.stop(); m2.uncacheRoot(root);
    };
    const UP = new THREE.Vector3(0, 1, 0.12); // stood upright, leaning a touch forward
    const inFist = (obj: THREE.Object3D, g: Grip, roll = 0, axis?: THREE.Vector3) => { fistPose(); if (gripInFist(g, obj, roll, axis)) placed.push(obj); return obj; };
    // A mask over the face, carried by the head (placed in the bind pose, as the Phase 0 figures were).
    const maskOn = async (glow: number) => {
      root.updateMatrixWorld(true);
      const mask = await gear("mask", kind === "nyota" ? 0.23 : 0.22, kind, glow);
      mask.traverse((o) => { o.userData.mask = true; });
      const toRoot = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(root.matrixWorld).invert(), Hd.matrixWorld);
      const D = new THREE.Matrix4().compose(new THREE.Vector3(0, 1.635, 0.1), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
      toRoot.invert().multiply(D).decompose(mask.position, mask.quaternion, mask.scale);
      Hd.add(mask);
      placed.push(mask);
    };
    const tipAt = (o: THREE.Object3D, y: number) => { const t = new THREE.Object3D(); t.position.set(0, y, 0); t.userData.tip = "tip"; o.add(t); };
    if (kind === "askari") {
      inFist(upright(await gear("spear", 1.8, kind, 0.3), 0.36), gripR, 0, UP);
      hold(await gear("shield", 0.6, kind, 0.05), LF, [0.07, -0.02, 0.12], [0, 0.4, 0]);
      await maskOn(0.06);
    } else if (kind === "nyati") {
      inFist(upright(await gear("shotel", 0.72, kind, 0.12), 0.12), gripR, Math.PI / 2);
      inFist(upright(await gear("shotel", 0.72, kind, 0.12), 0.12), gripL, Math.PI / 2);
    } else if (kind === "mganga") {
      const staff = upright(await gear("spear", 1.95, kind, 0.45), 0.42);
      tipAt(staff, 1.95 * 0.58);
      inFist(staff, gripR, 0, UP);
    } else if (kind === "ngome") {
      hold(await gear("shield", 0.82, kind, 0.04), LF, [0.08, -0.05, 0.15], [0, 0.35, 0]);
      inFist(upright(await gear("axe", 0.85, kind, 0.25), 0.15), gripR, Math.PI / 2);
    } else {
      const spear = upright(await gear("spear", 2.05, kind, 0.55), 0.4);
      tipAt(spear, 2.05 * 0.6);
      inFist(spear, gripR, 0, UP);
      await maskOn(0.25);
    }
    baked[kind] = bakeGear(root, lods, placed, atlas, { skip: (lod, m) => lod === lods.length - 1 && !!m.userData.mask });
    for (const o of placed) o.removeFromParent();
  };
  for (const k of Object.keys(GUARDS) as GuardKind[]) pool[k].push(await build(k));

  const play = (g: Guard, name: string, fade = 0.2, speed = 1) => {
    if (g.cur === name && !ONCE.has(name)) { const a = g.actions.get(name); if (a) a.timeScale = speed; return; }
    const clip = clips.get(name); if (!clip) return;
    let a = g.actions.get(name);
    if (!a) { a = g.mixer.clipAction(clip); g.actions.set(name, a); }
    a.reset(); a.setLoop(ONCE.has(name) ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = ONCE.has(name); a.timeScale = speed;
    a.setEffectiveWeight(1); a.play();
    const prev = g.actions.get(g.cur);
    if (prev && prev !== a) prev.crossFadeTo(a, fade, false);
    g.cur = name;
  };
  // At rest: the mannequin's own idle. With foes near: a fighting stance (shield up, crouched ready, casting hands).
  const STANCE: Record<GuardKind, string> = { askari: "Idle_Shield_Loop", nyati: "NinjaJump_Idle_Loop", mganga: "Spell_Simple_Idle_Loop", ngome: "Idle_Shield_Loop", nyota: "Idle_Loop" };
  const idleOf = (g: Guard) => { const n = g.alert ? STANCE[g.kind] : `rest_${g.kind}`; return clips.has(n) ? n : "Idle_Loop"; };
  const idleClip = (k: GuardKind) => { const g = list.find((q) => q.kind === k); return g ? idleOf(g) : `rest_${k}`; };
  /** Strike with a clip from the guard's set: the impact at its own frame, the state ending with the clip. */
  const strike = (g: Guard, e: Eleni, state: "attack" | "cast" = "attack") => {
    const set = ATTACKS[g.kind].filter((a) => clips.has(a[0]) && a[0] !== g.lastAtk);
    const [name, at, speed] = set[Math.floor(Math.random() * set.length)] ?? ["Sword_Attack", 0.38, 1.3];
    const dur = clips.get(name)!.duration / speed;
    g.target = e; g.state = state; g.t = 0; g.hitAt = dur * at; g.hitDone = false; g.atkEnd = dur * 0.92; g.lastAtk = name;
    play(g, name, 0.1, speed);
    g.yaw = Math.atan2(e.pos.x - g.pos.x, e.pos.z - g.pos.z);
  };

  // ---- projectiles: water serpents (Mganga), sun-spears (Nyota) ----
  const boltGeo = new THREE.SphereGeometry(0.13, 10, 8);
  const spearGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.3, 6); spearGeo.rotateX(Math.PI / 2);
  const boltMat: Partial<Record<GuardKind, THREE.MeshBasicMaterial>> = {
    mganga: new THREE.MeshBasicMaterial({ color: new THREE.Color(DARK_BLUE).multiplyScalar(3.5) }),
    nyota: new THREE.MeshBasicMaterial({ color: glowOf("nyota").clone().multiplyScalar(3) }),
  };
  const fire = (g: Guard, e: Eleni, from: THREE.Vector3) => {
    const mesh = new THREE.Mesh(g.kind === "nyota" ? spearGeo : boltGeo, boltMat[g.kind]!);
    mesh.position.copy(from); scene.add(mesh);
    const to = e.pos.clone().setY(e.pos.y + 1.1);
    const speed = g.kind === "nyota" ? 30 : 16;
    bolts.push({ kind: g.kind, mesh, pos: from.clone(), vel: to.sub(from).normalize().multiplyScalar(speed), target: e, life: 2.5, dmg: dmgOf(g.kind), t: 0 });
  };

  const previews = new Map<GuardKind, { root: THREE.Group; mixer: THREE.AnimationMixer }>();
  const live = (e: Eleni | null) => !!e && e.state !== "dead" && e.state !== "rise";
  const flat = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
  const tmp = new THREE.Vector3();

  const api = {
    list,
    get nyotaUsed() { return nyotaUsed; },
    /** Showcase only: stand still and idle (no decisions, no veil). */
    setHold(b: boolean) { hold = b; },
    count: (k: GuardKind) => list.filter((g) => g.kind === k && g.state !== "dead").length,
    /** Can this kind be set now (limit, and Nyota once a run)? */
    canSummon(k: GuardKind): boolean { if (k === "nyota" && nyotaUsed) return false; return api.count(k) < GUARDS[k].limit && slots.some((s) => !s); },
    summon(kind: GuardKind, house: string, home: THREE.Vector3, face: number): Guard | null {
      if (!api.canSummon(kind)) return null;
      const slot = slots.findIndex((s) => !s);
      const b = pool[kind].pop() ?? null;
      if (!b) { void build(kind).then((nb) => pool[kind].push(nb)); return null; }
      const pos = home.clone().add(new THREE.Vector3(Math.sin(face) * 1.6, 0, Math.cos(face) * 1.6));
      nav.pushOut(pos, 0.45); pos.y = nav.H(pos.x, pos.z);
      const g: Guard = { id: nextId++, kind, house, home: home.clone(), face, pos, yaw: face, hp: hpOf(kind), max: hpOf(kind), state: "spawn", t: 0, turn: 0.5, cool: 0.5, ult: 4,
        slot, root: b.root, mixer: b.mixer, actions: new Map(), cur: "", u: b.u, lods: b.lods, goal: null, target: null, hitAt: -1, hitDone: true, gripR: b.gripR, gripL: b.gripL,
        leap: null, veil: 0, armed: false, flash: 0, power: 1, patrol: Math.random() * 4, atAjire: 0, tip: b.tip, atkEnd: 0.8, lastAtk: "", alert: false };
      b.mixer.stopAllAction();
      g.u.uDissolve.value = 1; g.u.uVeil.value = 0;
      b.root.position.copy(pos); b.root.rotation.y = face; b.root.visible = true;
      scene.add(b.root);
      play(g, idleClip(kind), 0);
      slots[slot] = g; list.push(g);
      if (kind === "nyota") nyotaUsed = true;
      fx.spawn(kind, pos);
      hooks.shake(kind === "nyota" || kind === "ngome" ? 0.5 : 0.25);
      return g;
    },
    /** For the Eleni: who can be struck, and how readily (stealth lowers it; a veiled Askari is ignored). */
    targets(): Array<{ g: Guard; pos: THREE.Vector3; aggro: number }> {
      return list.filter((g) => g.state !== "dead" && g.state !== "spawn" && g.veil < 0.5).map((g) => ({ g, pos: g.pos, aggro: (6 - GUARDS[g.kind].stl) / 5 }));
    },
    damage(g: Guard, n: number, from?: THREE.Vector3) {
      if (g.state === "dead" || g.state === "spawn") return;
      g.hp -= n; g.flash = 1; g.veil = 0; g.armed = false;
      if (from && g.kind !== "ngome" && g.state !== "leap") { tmp.copy(g.pos).sub(from).setY(0).normalize(); g.pos.addScaledVector(tmp, 0.15); }
      if (g.hp <= 0) { g.hp = 0; g.state = "dead"; g.t = 0; play(g, "Death01", 0.12); fx.burst(g.kind, g.pos, 0.4); }
      else if (g.state === "idle" && Math.random() < 0.35) { const b = BLOCKS[g.kind]; play(g, b[Math.floor(Math.random() * b.length)], 0.08, 1.4); }
    },
    /** Move a guard to another knot (an Ngome whose knot fell). */
    rehome(g: Guard, house: string, home: THREE.Vector3, face: number) { g.house = house; g.home.copy(home); g.face = face; g.goal = home.clone().add(new THREE.Vector3(Math.sin(face) * 1.6, 0, Math.cos(face) * 1.6)); },
    remove(g: Guard) {
      scene.remove(g.root); g.root.visible = false;
      aura.off(g.slot); discs.off(g.slot); slots[g.slot] = null;
      list.splice(list.indexOf(g), 1);
      pool[g.kind].push({ root: g.root, mixer: g.mixer, u: g.u, lods: g.lods, tip: g.tip, gripR: g.gripR, gripL: g.gripL });
    },
    /**
     * The guard carousel's turntable (Phase 4): a body of this kind of its own, at rest and idling, for a preview scene.
     * Built once per kind and kept (the first comes from the pool's spare when there is one).
     */
    async preview(kind: GuardKind): Promise<{ root: THREE.Group; mixer: THREE.AnimationMixer }> {
      const have = previews.get(kind); if (have) return have;
      const b = await build(kind);
      b.u.uDissolve.value = 0; b.u.uVeil.value = 0;
      b.root.visible = true; b.root.position.set(0, 0, 0); b.root.rotation.set(0, 0, 0);
      const name = clips.has(STANCE[kind]) ? STANCE[kind] : `rest_${kind}`;
      const clip = clips.get(name) ?? clips.get("Idle_Loop")!;
      b.mixer.clipAction(clip).play();
      // The finest level of detail up close.
      b.lods.forEach((m, i) => { m.visible = i === 0; });
      const pv = { root: b.root, mixer: b.mixer };
      previews.set(kind, pv);
      return pv;
    },
    /** Boot warm-up: one pooled body of each kind and a bolt of each kind (added to the scene only while compiling). */
    warmSet(): THREE.Object3D[] {
      const out: THREE.Object3D[] = (Object.keys(pool) as GuardKind[]).map((k) => pool[k][0]?.root).filter((r) => !!r) as THREE.Object3D[];
      for (const [k, m] of Object.entries(boltMat)) out.push(new THREE.Mesh(k === "nyota" ? spearGeo : boltGeo, m));
      return out;
    },
    clear() { for (const g of [...list]) api.remove(g); for (const b of bolts) scene.remove(b.mesh); bolts.length = 0; nyotaUsed = false; },
    /**
     * Per frame. foes: the Eleni; aj / ajHp: Ajire's feet and health; cam: the camera (for detail levels and aura size).
     * Returns guards that died this frame (their knots lose their guard).
     */
    update(dt: number, time: number, foes: Eleni[], aj: THREE.Vector3, ajHp: number, cam: THREE.PerspectiveCamera, px: number): Guard[] {
      const fallen: Guard[] = [];
      const alive = foes.filter(live);
      for (const g of [...list]) {
        g.t += dt; g.turn -= dt; g.cool -= dt; g.ult -= dt; g.flash = Math.max(0, g.flash - dt * 5); g.power = Math.max(0, g.power - dt * 1.2);
        const K = g.kind, D = GUARDS[K];
        let move: THREE.Vector3 | null = null, speed = K === "ngome" ? 2.2 : K === "askari" ? 3.4 : 4.2;
        if (g.state === "spawn") {
          g.u.uDissolve.value = Math.max(0, 1 - g.t / 1.1);
          if (g.t > 1.1) { g.state = "idle"; g.t = 0; g.u.uDissolve.value = 0; }
        } else if (g.state === "dead") {
          if (g.t > 0.7) g.u.uDissolve.value = Math.min(1, (g.t - 0.7) / 1.2);
          if (g.t > 2.0) { fallen.push(g); api.remove(g); continue; }
        } else if (g.state === "leap" && g.leap) {
          const L = g.leap; L.t += dt / 0.55;
          const k = Math.min(1, L.t);
          g.pos.lerpVectors(L.from, L.to, k);
          g.pos.y = THREE.MathUtils.lerp(L.from.y, L.to.y, k) + Math.sin(k * Math.PI) * 1.5;
          fx.trail(K, tmp.copy(g.pos).setY(g.pos.y + 1.0), 1);
          if (k >= 1) {
            g.leap = null; g.state = "idle"; g.t = 0; g.pos.y = nav.H(g.pos.x, g.pos.z); play(g, "NinjaJump_Land", 0.08, 1.3);
            // Ṣàngó's Leap: lightning where it lands; everything within 3.5 m is struck and stunned.
            fx.lightning(g.pos.clone().setY(g.pos.y + 14), g.pos.clone(), new THREE.Color("#a8180e"), 0.26, 0.08);
            fx.ring(g.pos, 3.5, fxOf(K), 0.4, 0, 0.06);
            for (const e of alive) if (flat(e.pos, g.pos) < 3.5) hooks.hit(e, 18, g, { stun: 0.8 });
            hooks.shake(0.15);
          }
        } else if (g.state === "attack" || g.state === "cast") {
          if (!g.hitDone && g.t >= g.hitAt) {
            g.hitDone = true;
            const e = g.target;
            if (K === "askari" && live(e) && flat(e!.pos, g.pos) < 3.2) {
              const dbl = g.armed; g.armed = false;
              hooks.hit(e!, dmgOf(K) * (dbl ? 2 : 1), g);
              fx.hit(K, e!.pos.clone().setY(e!.pos.y + 1.1));
              if (dbl) fx.ring(g.pos, 2.4, fxOf(K), 0.35, 0, 0.08);
            } else if (K === "nyati" && live(e) && flat(e!.pos, g.pos) < 3.0) {
              hooks.hit(e!, dmgOf(K), g, { push: tmp.copy(e!.pos).sub(g.pos).setY(0).normalize().clone() });
              fx.hit(K, e!.pos.clone().setY(e!.pos.y + 1.1));
            } else if ((K === "mganga" || K === "nyota") && live(e)) {
              const from = g.tip ? g.tip.getWorldPosition(new THREE.Vector3()) : g.pos.clone().setY(g.pos.y + 1.5);
              fire(g, e!, from);
            } else if (K === "ngome" && e) {
              // A fissure down the row or column to the target and 2 m past it; everything on the line is struck.
              const dx = e.pos.x - g.pos.x, dz = e.pos.z - g.pos.z;
              const alongX = Math.abs(dz) < Math.abs(dx);
              const len = Math.min(26, Math.hypot(dx, dz) + 2);
              const dir = alongX ? new THREE.Vector3(Math.sign(dx), 0, 0) : new THREE.Vector3(0, 0, Math.sign(dz));
              const end = g.pos.clone().addScaledVector(dir, len); end.y = nav.H(end.x, end.z);
              fx.fissure(g.pos.clone().addScaledVector(dir, 0.8), end, new THREE.Color("#a8180e"), 0.9);
              for (const f of alive) {
                const rx = f.pos.x - g.pos.x, rz = f.pos.z - g.pos.z, a = rx * dir.x + rz * dir.z, off = Math.abs(rx * dir.z - rz * dir.x);
                if (a > -0.5 && a < len && off < 1.3) { hooks.hit(f, dmgOf(K), g, { stun: 0.4 }); fx.hit(K, f.pos.clone().setY(f.pos.y + 0.6)); }
              }
              for (let i = 1; i < len; i += 2.5) fx.trail(K, g.pos.clone().addScaledVector(dir, i).setY(nav.H(g.pos.x + dir.x * i, g.pos.z + dir.z * i) + 0.2), 1);
              hooks.shake(0.12);
            }
          }
          if (g.t > g.atkEnd) { g.state = "idle"; g.t = 0; play(g, idleOf(g), 0.2); }
        } else if (hold) {
          if (g.cur !== idleOf(g)) play(g, idleOf(g), 0.2);
          g.veil = 0;
        } else {
          // ---- decide ----
          const sight = sightOf(K);
          g.alert = alive.some((e) => flat(e.pos, g.pos) < sight * 0.8);
          const near = (r: number, from = g.pos) => alive.filter((e) => flat(e.pos, from) < r).sort((a, b) => flat(a.pos, g.pos) - flat(b.pos, g.pos));
          const dHome = flat(g.pos, g.home);
          if (K === "nyota" && ajHp < 30 && ajHp > 0 && g.ult <= 0) {
            // Sunrise Crown.
            fx.burst(K, g.pos, 0.6);
            const side = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize().multiplyScalar(2.2);
            g.pos.copy(aj).add(side); nav.pushOut(g.pos, 0.45); g.pos.y = nav.H(g.pos.x, g.pos.z);
            fx.burst(K, g.pos, 1.0); g.power = 1.5;
            for (const e of alive) if (flat(e.pos, g.pos) < 9) hooks.hit(e, 20, g, { stun: 2.0 });
            hooks.heal(30); hooks.shake(0.5); g.ult = 30; g.atAjire = 15;
            hooks.say("nyota-crown", "Nyota came through the sun for you. Stand up, Keeper.");
          }
          if (K === "nyota" && g.atAjire > 0) g.atAjire -= dt;
          const anchor = K === "nyota" && g.atAjire > 0 ? aj : g.home;
          if (g.turn <= 0) {
            g.turn = TURN[K] * (0.85 + Math.random() * 0.3);
            g.goal = null; g.target = null;
            if (K === "askari") {
              const foes2 = near(sight, g.home);
              const e = foes2[0] ?? null;
              if (!e) { g.patrol += 1; const a = g.patrol * Math.PI / 2; g.goal = g.home.clone().add(new THREE.Vector3(Math.cos(a) * 3, 0, Math.sin(a) * 3)); }
              else {
                const d = flat(e.pos, g.pos);
                if (d < 2.8) { strike(g, e);
                  // The diagonal lunge.
                  const f = new THREE.Vector3(e.pos.x - g.pos.x, 0, e.pos.z - g.pos.z).normalize(); const sideS = Math.random() < 0.5 ? 1 : -1;
                  g.goal = g.pos.clone().add(new THREE.Vector3(f.x - f.z * sideS, 0, f.z + f.x * sideS).normalize().multiplyScalar(0.7)); }
                else if (flat(e.pos, g.home) < LEASH[K]) { g.target = e; const f = new THREE.Vector3(e.pos.x - g.pos.x, 0, e.pos.z - g.pos.z).normalize(); g.goal = g.pos.clone().addScaledVector(f, Math.min(T, d - 1.6)); }
              }
            } else if (K === "nyati") {
              let e: Eleni | null = null;
              const zone = near(LEASH[K], g.home);
              e = zone.find((f) => f.kind === "thief") ?? zone.find((f) => f.kind === "severer") ?? zone.find((f) => f.kind === "whisperer") ?? null;
              if (!e && hooks.knotThreat(g.house)) e = near(10, g.home)[0] ?? null;
              if (!e) e = near(24, g.home)[0] ?? null;
              if (!e && zone.length > 1) { let best = 0; for (const f of zone) { const c = zone.filter((q) => flat(q.pos, f.pos) < 6).length; if (c > best) { best = c; e = f; } } }
              const home = hooks.knotThreat(g.house) && dHome > 8;
              const goal = home ? g.home : e ? e.pos : dHome > 4 ? g.home : null;
              if (e && !home && flat(e.pos, g.pos) < 2.4) strike(g, e);
              else if (goal && flat(goal, g.pos) > 2.2) {
                // The L that lands nearest the goal.
                let best: THREE.Vector3 | null = null, bd = flat(goal, g.pos) - 0.5;
                for (const [a, b] of [[2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]]) {
                  const c = g.pos.clone().add(new THREE.Vector3(a * T, 0, b * T));
                  if (!nav.open(c.x, c.z, 0.5)) continue;
                  const d = flat(goal, c);
                  if (d < bd) { bd = d; best = c; }
                }
                if (best) { best.y = nav.H(best.x, best.z); g.leap = { from: g.pos.clone(), to: best, t: 0 }; g.state = "leap"; g.t = 0; g.yaw = Math.atan2(best.x - g.pos.x, best.z - g.pos.z); play(g, "Jump_Loop", 0.08, 1.2); }
                else g.goal = goal.clone();
              }
            } else if (K === "mganga") {
              const close = near(2 * T + 0.2)[0];
              const inRange = near(sight).filter((f) => flat(f.pos, g.home) < LEASH[K] + 4);
              if (g.ult <= 0 && near(9, g.home).length >= 3) {
                fx.burst(K, g.home, 1); fx.ring(g.home, 7, fxOf(K).multiplyScalar(1.5), 5, 3); g.power = 1.5; g.ult = 25; coils.push({ p: g.home.clone(), t: 5, g });
                hooks.say("mganga-coil", "Aido-Hwedo coils round the knot. Let them drown in it.");
              }
              if (close) {
                // Back off one tile on the diagonal away from it.
                const sx = Math.sign(g.pos.x - close.pos.x) || 1, sz = Math.sign(g.pos.z - close.pos.z) || 1;
                g.goal = g.pos.clone().add(new THREE.Vector3(sx, 0, sz).normalize().multiplyScalar(T * 1.414));
              } else if (inRange.length && g.cool <= 0) {
                // Prefer one on a diagonal.
                const score = (f: Eleni) => { const a = Math.atan2(f.pos.z - g.pos.z, f.pos.x - g.pos.x); const off = Math.abs(((a - Math.PI / 4) % (Math.PI / 2) + Math.PI / 2) % (Math.PI / 2) - 0); return Math.min(off, Math.PI / 2 - off) + flat(f.pos, g.pos) * 0.01; };
                const e = inRange.sort((a, b) => score(a) - score(b))[0];
                strike(g, e, "cast"); g.cool = 1.4;
                g.yaw = Math.atan2(e.pos.x - g.pos.x, e.pos.z - g.pos.z);
              } else if (dHome > 6) g.goal = g.home.clone();
              else if (!inRange.length) { g.patrol += 1; const a = Math.PI / 4 + g.patrol * Math.PI / 2; g.goal = g.home.clone().add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(T)); }
            } else if (K === "ngome") {
              if (g.ult <= 0 && (g.hp < g.max * 0.4 || near(6).length >= 4) && near(6).length > 0) {
                fx.burst(K, g.pos, 1); g.power = 1.5; g.ult = 20; hooks.shake(0.6);
                for (const e of near(6.5)) hooks.hit(e, 30, g, { stun: 1.5, push: tmp.copy(e.pos).sub(g.pos).setY(0).normalize().multiplyScalar(4).clone() });
                hooks.say("ngome-walls", "The old walls rise for him. Nothing passes the Granite King.");
              }
              if (dHome > 1.5) g.goal = g.home.clone();
              else if (g.cool <= 0) {
                const lane = near(24).find((f) => Math.abs(f.pos.x - g.pos.x) < 1.4 || Math.abs(f.pos.z - g.pos.z) < 1.4 || flat(f.pos, g.pos) < 2.2);
                if (lane) { strike(g, lane); g.cool = 1.6; }
              }
            } else {
              // Nyota: reads the lanes.
              const zone = near(LEASH[K] + 6, anchor);
              const e = zone.find((f) => f.state === "cut") ?? zone.find((f) => f.kind === "thief") ?? zone.find((f) => f.mode === "siege")
                ?? zone.filter((f) => flat(f.pos, aj) < 15).sort((a, b) => flat(a.pos, aj) - flat(b.pos, aj))[0] ?? zone[0] ?? null;
              if (e && flat(e.pos, g.pos) < sight && g.cool <= 0) { strike(g, e, "cast"); g.cool = 1.1; }
              else if (e) { const d = flat(e.pos, g.pos); const f = new THREE.Vector3(e.pos.x - g.pos.x, 0, e.pos.z - g.pos.z).normalize(); g.goal = g.pos.clone().addScaledVector(f, d > 14 ? 4 : d < 7 ? -3 : 0).add(new THREE.Vector3(-f.z, 0, f.x).multiplyScalar(Math.random() < 0.5 ? 2 : -2)); }
              else if (flat(g.pos, anchor) > 5) g.goal = anchor.clone();
            }
          }
          if (g.goal && g.state !== "leap") {
            const to = new THREE.Vector3(g.goal.x - g.pos.x, 0, g.goal.z - g.pos.z);
            const d = to.length();
            if (d > 0.25) { move = to.normalize(); if (K === "nyota" || d > 8) speed *= 1.4; }
            else g.goal = null;
            // Leash (Ngome stays planted at its knot; Nyota keeps near its anchor).
            if (move && LEASH[K] > 0 && flat(g.pos.clone().addScaledVector(move, 0.5), anchor) > LEASH[K] + 2 && flat(g.pos, anchor) > 2) { move = null; g.goal = anchor.clone(); }
          }
          if (move && (g.state === "idle" || g.state === "move")) {
            g.pos.addScaledVector(move, speed * dt);
            nav.pushOut(g.pos, 0.42);
            let dy = Math.atan2(move.x, move.z) - g.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); g.yaw += dy * Math.min(1, dt * 9);
            play(g, speed > 4.5 ? "Jog_Fwd_Loop" : "Walk_Loop", 0.2, speed > 4.5 ? speed / 4.4 : speed / 1.6);
            g.state = "move";
          } else if (g.state === "move") { g.state = "idle"; play(g, idleOf(g), 0.25); }
          else if (g.state === "idle" && g.cur !== idleOf(g) && !BLOCKS[K].includes(g.cur) && g.cur !== "NinjaJump_Land") play(g, idleOf(g), 0.35);
          // Askari's veil: fades in on a quiet patrol, breaks when Eleni come close.
          if (K === "askari") {
            const quiet = !alive.some((e) => flat(e.pos, g.pos) < 9);
            g.veil = THREE.MathUtils.clamp(g.veil + (quiet ? dt : -dt * 4), 0, 1);
            if (g.veil > 0.8) g.armed = true;
          }
        }
        if (g.state !== "leap" && g.state !== "dead") g.pos.y = nav.H(g.pos.x, g.pos.z);
        g.root.position.copy(g.pos); g.root.rotation.y = g.yaw;
        // Detail level by distance; aura, disc and skin uniforms.
        const dc = cam.position.distanceTo(g.pos);
        const li = dc < 16 * LOD.scale ? 0 : dc < 40 * LOD.scale ? 1 : 2;
        g.lods.forEach((m, i) => { m.visible = i === li; });
        g.u.uTime.value = time; g.u.uPower.value = g.power; g.u.uFlash.value = g.flash * 0.6;
        g.u.uVeil.value = K === "askari" ? g.veil * 0.7 : 0;
        const vis = g.state !== "dead" || g.t < 1.5;
        if (vis) { aura.set(g.slot, g.pos, D.scale, K, g.power); discs.set(g.slot, g.pos, 2.4 * D.scale, K, g.power * 0.4 + (g.state === "spawn" ? 1 : 0)); }
        else { aura.off(g.slot); discs.off(g.slot); }
        g.gripR.pre(); g.gripL.pre();
        g.mixer.update(dt);
        g.gripR.post(); g.gripL.post(); // both hands hold: a weapon, a second blade or the shield's handle
      }
      // Coils (Mganga's ultimate): slow and burn everything inside.
      for (let i = coils.length - 1; i >= 0; i--) {
        const c = coils[i]; c.t -= dt;
        for (const e of alive) if (flat(e.pos, c.p) < 7) hooks.hit(e, 8 * dt, c.g, { slow: 0.4 });
        if (c.t <= 0) coils.splice(i, 1);
      }
      // Projectiles: home in a little, trail, strike.
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i]; b.t += dt; b.life -= dt;
        if (live(b.target)) {
          const to = b.target!.pos.clone().setY(b.target!.pos.y + 1.1).sub(b.pos).normalize().multiplyScalar(b.vel.length());
          b.vel.lerp(to, Math.min(1, dt * (b.kind === "mganga" ? 5 : 3)));
        }
        b.pos.addScaledVector(b.vel, dt);
        // The serpent swims: a sideways weave on top of the flight.
        const side = new THREE.Vector3(-b.vel.z, 0, b.vel.x).normalize().multiplyScalar(b.kind === "mganga" ? Math.sin(b.t * 16) * 0.22 : 0);
        b.mesh.position.copy(b.pos).add(side);
        if (b.kind === "nyota") b.mesh.lookAt(b.pos.clone().add(b.vel));
        fx.trail(b.kind, b.mesh.position, 1);
        let hit: Eleni | null = null;
        for (const e of alive) if (b.pos.distanceTo(tmp.copy(e.pos).setY(e.pos.y + 1.0)) < 0.9) { hit = e; break; }
        const ground = b.pos.y < nav.H(b.pos.x, b.pos.z) + 0.05;
        if (hit || ground || b.life <= 0) {
          if (hit) {
            const g = list.find((q) => q.kind === b.kind) ?? null;
            if (g) hooks.hit(hit, b.dmg, g, b.kind === "mganga" ? { slow: 1.5 } : {});
            fx.hit(b.kind, b.pos);
            if (b.kind === "nyota") for (const e of alive) if (e !== hit && e.pos.distanceTo(hit.pos) < 1.8 && g) hooks.hit(e, b.dmg * 0.4, g);
          }
          scene.remove(b.mesh); bolts.splice(i, 1);
        }
      }
      aura.update(time, px); discs.update(time);
      void tmp;
      return fallen;
    },
  };
  const coils: Array<{ p: THREE.Vector3; t: number; g: Guard }> = [];
  return api;
}
export type GuardSystem = Awaited<ReturnType<typeof createGuards>>;
export { MYTHIC };
