// The Low tier's ground (budget pass, 15 Dec; BRIEF §12 ≤ 150k triangles on Low): a second index buffer over the
// ground's own vertices in public/assets/terrain/terrain.glb, node "ground_low". The village and a margin round it are
// locked (houses, walls and props sit on that ground exactly as on the other tiers); only the savanna and the hills
// outside are simplified, to an absolute error in metres. The map edge is locked too (it meets the mountain ring).
// Re-run after tools/bake_terrain.mjs.   node tools/terrain_low.mjs [ratio] [max error m]
import fs from "fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const [ratioArg, errArg] = process.argv.slice(2);
const RATIO = Number(ratioArg ?? 0.5), MAX_ERR = Number(errArg ?? 1.2), LOCK_R = 170;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
MeshoptSimplifier.useExperimentalFeatures = true; // vertex locks (simplifyWithAttributes)
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const path = "public/assets/terrain/terrain.glb";
const doc = await io.read(path);
const root = doc.getRoot();
for (const n of root.listNodes()) if (n.getName() === "ground_low") { n.getMesh()?.dispose(); n.dispose(); }
const src = root.listNodes().find((n) => n.getName() === "ground");
const prim = src.getMesh().listPrimitives()[0];
const pos = prim.getAttribute("POSITION"), N = pos.getCount();
const W = src.getWorldMatrix(), el = [0, 0, 0];
// World positions in metres (the file's are quantized; the node carries the scale and offset).
const P = new Float32Array(N * 3);
for (let i = 0; i < N; i++) {
  pos.getElement(i, el);
  P[i * 3] = W[0] * el[0] + W[4] * el[1] + W[8] * el[2] + W[12];
  P[i * 3 + 1] = W[1] * el[0] + W[5] * el[1] + W[9] * el[2] + W[13];
  P[i * 3 + 2] = W[2] * el[0] + W[6] * el[1] + W[10] * el[2] + W[14];
}
const lock = new Uint8Array(N);
let locked = 0;
for (let i = 0; i < N; i++) if (Math.hypot(P[i * 3], P[i * 3 + 2]) < LOCK_R) { lock[i] = 1; locked++; }
const I = new Uint32Array(prim.getIndices().getArray());
const target = Math.floor((I.length * RATIO) / 3) * 3;
const [out, err] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, new Float32Array(N), 1, [0], lock, target, MAX_ERR, ["LockBorder", "ErrorAbsolute"]);
const idx = prim.getIndices();
const acc = doc.createAccessor("ground_low_indices").setType("SCALAR").setArray(N > 65535 ? out : new Uint16Array(out)).setBuffer(idx.getBuffer());
const p2 = doc.createPrimitive().setIndices(acc).setMaterial(prim.getMaterial()).setMode(prim.getMode());
for (const sem of prim.listSemantics()) p2.setAttribute(sem, prim.getAttribute(sem));
const node = doc.createNode("ground_low").setMesh(doc.createMesh("ground_low").addPrimitive(p2)).setTranslation(src.getTranslation()).setRotation(src.getRotation()).setScale(src.getScale());
const parent = src.getParentNode();
if (parent) parent.addChild(node); else root.listScenes()[0].addChild(node);
await doc.transform(prune());
const before = fs.statSync(path).size;
await io.write(path, doc);
console.log(`ground ${I.length / 3} tris → ground_low ${out.length / 3} (target ${target / 3}, error ${err.toFixed(2)} m, ${locked}/${N} vertices locked inside ${LOCK_R} m) · ${(before / 1e3).toFixed(0)} → ${(fs.statSync(path).size / 1e3).toFixed(0)} KB`);
