// The families come back (BRIEF §4.7, §13 Phase 3): when a house is sealed its family steps out of the door, lit gold
// like the souls they were, the glow settling into their own colours; they nod (Yes), stand a while and go back in.
// At the Final Knot the village wakes: the families of the sealed houses nearest Ajire come out at once, to their
// chores (harvest, watering, a lantern, carrying, wood).
// Budget: a pool of 9 figures on the mannequin's middle level, no shadows: at most 9 draws while shown, none when not.
// Bodies: the mannequin operator painted in the zone shader (owner: no code-built models); clips: the libraries'.
import * as THREE from "three";
import { loadSettings } from "./settings";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { loadGlb } from "../fx/skingear";
import { zoneMaterial, type Zones } from "../fx/figures";
import { createRetargeter } from "./retarget";

export interface FamilyHouse { id: string; centre: THREE.Vector3; spot: THREE.Vector3; souls: number }

// Villagers' cloth: indigo adire, white, earth and kola red; skin tones; a woman's painted head-tie.
const PEOPLE: Zones[] = [
  { skin: "#4a2c1d", torso: "#e8dcc4", hips: "#2a3a6a", legs: "#2a3a6a", arms: "#4a2c1d", feet: "#2a1c12", pattern: 5, trim: "#c08a3a" },
  { skin: "#3e2418", torso: "#22305e", hips: "#22305e", legs: "#22305e", arms: "#3e2418", feet: "#2a1c12", pattern: 3, trim: "#e8dcc4", headtie: 1 },
  { skin: "#5a3522", torso: "#8a3a1e", hips: "#5a3a22", legs: "#5a3a22", arms: "#5a3522", feet: "#2a1c12", pattern: 1, trim: "#d8b778" },
];
const CHORES = ["Farm_Harvest", "Farm_Watering", "Idle_Lantern_Loop", "Walk_Carry_Loop", "TreeChopping_Loop", "Idle_A"];

interface Person {
  root: THREE.Group; mixer: THREE.AnimationMixer; mat: THREE.MeshStandardMaterial; act: THREE.AnimationAction | null;
  busy: boolean; t: number; stay: number; from: THREE.Vector3; to: THREE.Vector3; house: string; chore: string | null; scale: number;
}

export async function createFamilies(renderer: THREE.WebGLRenderer, scene: THREE.Scene, H: (x: number, z: number) => number) {
  const [man, u1, u2] = await Promise.all(["./assets/chars/mannequin.glb", "./assets/anim/ual1.glb", "./assets/anim/ual2.glb"].map((u) => loadGlb(renderer, u))) as GLTF[];
  const rt1 = createRetargeter(u1.scene, "rigify", u1.animations, man.scene, "ue");
  const rt2 = createRetargeter(u2.scene, "ue", u2.animations, man.scene, "ue");
  const clips = new Map<string, THREE.AnimationClip>();
  for (const n of ["Walk_Loop", "Idle_Loop"]) { const c = rt1.clip(n); if (c) clips.set(n, c); }
  for (const n of ["Yes", ...CHORES]) { if (clips.has(n)) continue; const c = rt2.clip(n); if (c) clips.set(n, c); }
  const ownIdle = man.animations.find((c) => c.name === "Idle_A"); if (ownIdle) clips.set("Idle_A", ownIdle);

  const lowTier = loadSettings().quality === "low";
  const group = new THREE.Group();
  group.name = "families";
  scene.add(group);
  const people: Person[] = [];
  for (let i = 0; i < 9; i++) {
    const root = SkeletonUtils.clone(man.scene) as THREE.Group;
    const z = PEOPLE[i % 3];
    const mat = zoneMaterial(z, false);
    mat.emissive.set("#ffb94a"); mat.emissiveIntensity = 0;
    let picked: THREE.SkinnedMesh | null = null;
    const meshes: THREE.SkinnedMesh[] = [];
    root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) meshes.push(m); });
    // The middle level (the full mesh where the file has no levels).
    // Low: the mannequin's lightest level (lod0, 1.5k); otherwise its middle one (lod1, 3k).
    picked = meshes.find((m) => m.name === (lowTier ? "lod0" : "lod1")) ?? meshes.find((m) => !m.name.startsWith("lod")) ?? meshes[0] ?? null;
    for (const m of meshes) { m.visible = m === picked; m.material = mat; m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; }
    const scale = i % 3 === 2 ? 0.72 : i % 3 === 1 ? 0.96 : 1.02; // a child in each family
    root.scale.setScalar(scale);
    root.visible = false;
    group.add(root);
    people.push({ root, mixer: new THREE.AnimationMixer(root), mat, act: null, busy: false, t: 0, stay: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), house: "", chore: null, scale });
  }

  const play = (p: Person, n: string, fade = 0.35, once = false) => {
    const c = clips.get(n) ?? clips.get("Idle_A"); if (!c) return;
    const a = p.mixer.clipAction(c);
    if (a === p.act) return;
    a.reset(); a.enabled = true; a.setEffectiveWeight(1);
    if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat, Infinity);
    a.play();
    if (p.act) p.act.crossFadeTo(a, fade, false);
    p.act = a;
  };
  const free = () => people.filter((p) => !p.busy);
  const tmp = new THREE.Vector3();

  /** Send up to n people out of a house's door to stand in its yard for `stay` seconds (doing `chore` if given). */
  const out = (h: FamilyHouse, n: number, stay: number, chore: (i: number) => string | null) => {
    const outDir = tmp.copy(h.spot).sub(h.centre).setY(0).normalize().clone();
    const side = new THREE.Vector3(-outDir.z, 0, outDir.x);
    const fs = free().slice(0, n);
    fs.forEach((p, i) => {
      p.busy = true; p.t = -i * 0.6; p.stay = stay; p.house = h.id; p.chore = chore(i);
      p.from.copy(h.spot).addScaledVector(outDir, -1.2).addScaledVector(side, (i - 1) * 0.4);
      p.to.copy(h.spot).addScaledVector(outDir, 1.6 + (i % 2) * 0.5).addScaledVector(side, (i - 1) * 1.0);
      for (const v of [p.from, p.to]) v.y = H(v.x, v.z);
      p.root.position.copy(p.from); p.root.rotation.y = Math.atan2(outDir.x, outDir.z);
      p.root.visible = false; p.mat.emissiveIntensity = 2.4;
      p.act = null; p.mixer.stopAllAction();
    });
    return fs.length;
  };

  return {
    group,
    /** A sealed house's family steps out (two adults and a child at most) and goes back in after a while. */
    appear(h: FamilyHouse) { return out(h, Math.min(3, Math.max(1, h.souls - 1)), 9, (i) => (i === 2 ? "Idle_A" : null)) > 0; },
    /** The village wakes: families at the sealed houses nearest `near`, to their chores, until reset. */
    wake(hs: FamilyHouse[], near: THREE.Vector3) {
      for (const p of people) { p.busy = false; p.root.visible = false; }
      const order = [...hs].sort((a, b) => a.spot.distanceTo(near) - b.spot.distanceTo(near)).slice(0, 3);
      let k = 0;
      for (const h of order) out(h, 3, 1e9, () => CHORES[k++ % CHORES.length]);
    },
    update(dt: number) {
      for (const p of people) {
        if (!p.busy) continue;
        p.t += dt;
        if (p.t < 0) continue;
        p.root.visible = true;
        const walkIn = 2.2, back = p.stay + walkIn + 3.2;
        if (p.t < walkIn) {
          // Out of the door, gold as the souls they were.
          play(p, "Walk_Loop", 0.2);
          p.root.position.lerpVectors(p.from, p.to, p.t / walkIn);
          p.root.rotation.y = Math.atan2(p.to.x - p.from.x, p.to.z - p.from.z);
        } else if (p.t < walkIn + 3.2) {
          play(p, "Yes", 0.3, true);
        } else if (p.t < back) {
          play(p, p.chore ?? "Idle_A", 0.5);
        } else if (p.t < back + walkIn) {
          // Back inside.
          play(p, "Walk_Loop", 0.3);
          p.root.position.lerpVectors(p.to, p.from, (p.t - back) / walkIn);
          p.root.rotation.y = Math.atan2(p.from.x - p.to.x, p.from.z - p.to.z);
        } else { p.busy = false; p.root.visible = false; p.mixer.stopAllAction(); p.act = null; continue; }
        p.mat.emissiveIntensity = 2.4 * Math.max(0, 1 - p.t / 2.6) + 0.06;
        p.mixer.update(dt);
      }
    },
    reset() { for (const p of people) { p.busy = false; p.root.visible = false; p.mixer.stopAllAction(); p.act = null; } },
    /** Shown now (tests). */
    get shown() { return people.filter((p) => p.root.visible).length; },
  };
}
export type Families = Awaited<ReturnType<typeof createFamilies>>;
