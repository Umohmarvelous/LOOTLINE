// Adds lower levels of detail to a game GLB in place: each new LOD is a node with a new index buffer over the SAME
// vertex attributes as its source (so a LOD costs only its indices), simplified with meshoptimizer.
//   node tools/lods.mjs            (all assets below)
//   node tools/lods.mjs acacia     (one asset)
// Trees: the single Meshy mesh becomes "lod0" and gains "lod1" and "lod2". Huts: "lod1" gains "lod2".
import fs from "fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
MeshoptSimplifier.useExperimentalFeatures = true; // for "Prune": drops small detached bits (leaf clumps) at far LODs
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

// [source node (null = the only mesh node), rename the source to, [[new name, target ratio of the source, max error], ...],
//  file (default public/assets/models/<name>.glb)]
const ASSETS = {
  acacia: [null, "lod0", [["lod1", 0.24, 0.04], ["lod2", 0.07, 0.12]]],
  baobab: [null, "lod0", [["lod1", 0.24, 0.04], ["lod2", 0.07, 0.12]]],
  hut1: ["lod1", null, [["lod2", 0.14, 0.05]]],
  hut2: ["lod1", null, [["lod2", 0.3, 0.05]]],
  hut3: ["lod1", null, [["lod2", 0.2, 0.05]]],
  // hut4 is built from many small separate parts: below its lod1 (8,223) the simplifier only removes whole parts
  // (7,344 at 27% error); its far level comes from vertex clustering instead (tools/cluster_lod.mjs).
  // Budget pass (15 Dec): far levels for the gear (baked into the figures' far bodies, src/fx/skingear.ts) and the
  // savanna trees.
  spear: [null, null, [["lod1", 0.3, 0.06]], "public/assets/gear/spear.glb"],
  shield: [null, null, [["lod1", 0.25, 0.06]], "public/assets/gear/shield.glb"],
  shotel: [null, null, [["lod1", 0.25, 0.06]], "public/assets/gear/shotel.glb"],
  axe: [null, null, [["lod1", 0.25, 0.06]], "public/assets/gear/axe.glb"],
  mask: [null, null, [["lod1", 0.2, 0.06]], "public/assets/gear/mask.glb"],
  tree1: ["tree1_lod1", null, [["tree1_lod2", 0.35, 0.1]], "public/assets/plants/plants.glb"],
  tree2: ["tree2_lod1", null, [["tree2_lod2", 0.35, 0.1]], "public/assets/plants/plants.glb"],
  tree3: ["tree3_lod1", null, [["tree3_lod2", 0.4, 0.1]], "public/assets/plants/plants.glb"],
  // Rock scans cannot go lower: their many UV seams hold the simplifier (boulder lod2 419 → 391).
};

const only = process.argv.slice(2);
for (const [name, [srcName, rename, lods, file]] of Object.entries(ASSETS)) {
  if (only.length && !only.includes(name)) continue;
  const path = file ?? `public/assets/models/${name}.glb`;
  const doc = await io.read(path);
  const root = doc.getRoot();
  const meshNodes = root.listNodes().filter((n) => n.getMesh());
  const src = srcName ? meshNodes.find((n) => n.getName().includes(srcName) || n.getMesh().getName().includes(srcName)) : meshNodes[0];
  if (!src) throw new Error(`${name}: no node ${srcName}`);
  // Already done? Drop earlier generated LODs so the tool can be re-run.
  for (const [lodName] of lods) for (const n of meshNodes) if (n !== src && n.getName() === lodName) { n.getMesh().dispose(); n.dispose(); }
  if (rename) { src.setName(rename); src.getMesh().setName(rename); }
  const prim = src.getMesh().listPrimitives()[0];
  const pos = prim.getAttribute("POSITION");
  const P = new Float32Array(pos.getCount() * 3), el = [0, 0, 0];
  for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, el); P.set(el, i * 3); }
  const idx = prim.getIndices();
  const I = new Uint32Array(idx.getArray());
  const report = [`${name}: ${src.getName()} ${I.length / 3} tris`];
  for (const [lodName, ratio, maxErr] of lods) {
    const target = Math.floor((I.length * ratio) / 3) * 3;
    // Raise the error bound step by step until the target is met (seams and small parts hold the simplifier back), but
    // never take a result that has lost most of the mesh (pruning can wipe a model made of many small parts).
    let [out, err] = MeshoptSimplifier.simplify(I, P, 3, target, maxErr, ["Prune"]);
    for (let e = maxErr * 1.4; out.length > target * 1.6 && e < 0.6; e *= 1.4) {
      const [o2, e2] = MeshoptSimplifier.simplify(I, P, 3, target, e, ["Prune"]);
      if (o2.length < target * 0.4) break;
      [out, err] = [o2, e2];
    }
    const acc = doc.createAccessor(`${lodName}_indices`).setType("SCALAR").setArray(pos.getCount() > 65535 ? out : new Uint16Array(out)).setBuffer(idx.getBuffer());
    const p2 = doc.createPrimitive().setIndices(acc).setMaterial(prim.getMaterial()).setMode(prim.getMode());
    for (const sem of prim.listSemantics()) p2.setAttribute(sem, prim.getAttribute(sem));
    const mesh = doc.createMesh(lodName).addPrimitive(p2);
    const node = doc.createNode(lodName).setMesh(mesh).setTranslation(src.getTranslation()).setRotation(src.getRotation()).setScale(src.getScale());
    const parent = src.getParentNode();
    if (parent) parent.addChild(node); else root.listScenes()[0].addChild(node);
    report.push(`${lodName} ${out.length / 3} (error ${(err * 100).toFixed(1)}%)`);
  }
  // No reorder/quantize pass: LODs share vertex streams, and the file keeps EXT_meshopt_compression from the read.
  await doc.transform(prune());
  const before = fs.statSync(path).size;
  await io.write(path, doc);
  console.log(report.join(" · "), `· ${(before / 1e3).toFixed(0)} → ${(fs.statSync(path).size / 1e3).toFixed(0)} KB`);
}
