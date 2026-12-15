// Cut the clips the game plays out of the Quaternius Universal Animation Library (CC0; work/anim/ual1.glb and ual2.glb)
// into two small skeleton-only files in public/assets/anim/. The mesh is dropped (the game retargets onto its own
// figures: src/game/retarget.ts), redundant keys are removed (resample), and nothing else changes.
// Usage: node tools/clips.mjs
import { NodeIO } from "@gltf-transform/core";
import { prune, resample, dedup, meshopt } from "@gltf-transform/functions";
import { EXTMeshoptCompression } from "@gltf-transform/extensions";
import { MeshoptEncoder } from "meshoptimizer";
import fs from "fs";

const KEEP = {
  // Rigify names (DEF-*): locomotion, the pistol, roll, hits, death, mending, casting; Phase 3: the second punch, and
  // talking and sitting for Griot.
  ual1: ["A_TPose", "Idle_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Crouch_Idle_Loop", "Crouch_Fwd_Loop",
    "Jump_Start", "Jump_Loop", "Jump_Land", "Roll", "Pistol_Idle_Loop", "Pistol_Aim_Neutral", "Pistol_Aim_Up",
    "Pistol_Aim_Down", "Pistol_Shoot", "Pistol_Reload", "Hit_Chest", "Hit_Head", "Death01", "Fixing_Kneeling",
    "Interact", "PickUp_Table", "Sword_Attack", "Spell_Simple_Enter", "Spell_Simple_Idle_Loop", "Spell_Simple_Shoot",
    "Punch_Jab", "Push_Loop", "Punch_Cross", "Idle_Talking_Loop", "Sitting_Idle_Loop", "Sitting_Talking_Loop",
    "Idle_Torch_Loop", "Sword_Idle"],
  // UE names (same as the mannequin): the Eleni's moves; Phase 3 (owner, 15 Dec: "the guards will have a separate pose
  // of up to 10 attack and fighting animations"): the sword set, block and shield moves, the hook, the throw, the leap;
  // the opening film (waking, the box) and the village waking (chores).
  ual2: ["A_TPose", "Zombie_Idle_Loop", "Zombie_Walk_Fwd_Loop", "Zombie_Scratch", "Sword_Regular_A", "Sword_Regular_B",
    "Hit_Knockback", "Melee_Hook", "Walk_Carry_Loop", "Idle_No_Loop", "TreeChopping_Loop",
    "Sword_Regular_C", "Sword_Regular_Combo", "Sword_Block", "Shield_OneShot", "Idle_Shield_Loop", "Idle_Shield_Break",
    "OverhandThrow", "Melee_Hook_Rec", "NinjaJump_Start", "NinjaJump_Idle_Loop", "NinjaJump_Land",
    "Chest_Open", "LayToIdle", "Yes", "Idle_FoldArms_Loop", "Farm_Harvest", "Farm_Watering", "Idle_Lantern_Loop", "Consume"],
};

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const ROOTS = ["root", "DEF-hips", "pelvis"]; // the only bones whose position moves
fs.mkdirSync("public/assets/anim", { recursive: true });
for (const [name, keep] of Object.entries(KEEP)) {
  const doc = await io.read(`work/anim/${name}.glb`);
  const root = doc.getRoot();
  for (const a of root.listAnimations()) if (!keep.includes(a.getName())) {
    // Samplers hold their accessors: dispose them too, or prune keeps the data.
    for (const s of a.listSamplers()) { s.getOutput()?.dispose(); s.dispose(); }
    a.dispose();
  }
  const missing = keep.filter((k) => !root.listAnimations().some((a) => a.getName() === k));
  if (missing.length) console.warn(name, "missing", missing);
  // Skeleton only: drop meshes, skins, materials and textures (the node tree stays).
  for (const n of root.listNodes()) { n.setMesh(null); n.setSkin(null); }
  for (const s of root.listSkins()) s.dispose();
  for (const m of root.listMeshes()) m.dispose();
  for (const m of root.listMaterials()) m.dispose();
  for (const t of root.listTextures()) t.dispose();
  // Rotations drive the pose; only the hips move. Scale and every other bone's translation are dropped.
  for (const a of root.listAnimations()) for (const ch of a.listChannels()) {
    const path = ch.getTargetPath(), node = ch.getTargetNode()?.getName() ?? "";
    if (path === "scale" || (path === "translation" && !ROOTS.includes(node))) { const sm = ch.getSampler(); ch.dispose(); if (sm) { sm.getOutput()?.dispose(); sm.dispose(); } }
  }
  await doc.transform(resample({ tolerance: 1e-4 }), dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  const out = `public/assets/anim/${name}.glb`;
  await io.write(out, doc);
  console.log(out, (fs.statSync(out).size / 1e6).toFixed(2), "MB,", root.listAnimations().length, "clips");
}
