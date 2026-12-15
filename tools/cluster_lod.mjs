// A far level for models built from many small separate parts, which meshoptimizer's simplifier cannot reduce (it
// only removes whole parts): vertex clustering. Vertices are snapped to a grid (cell size in metres), each cell
// becomes one vertex (attributes averaged, normals renormalised), triangles are remapped, and degenerate and
// duplicate triangles dropped. The result is a new node with its own vertex streams, beside the existing levels.
//   node tools/cluster_lod.mjs                (all assets below)
//   node tools/cluster_lod.mjs hut4 0.32      (one asset, cell size in metres)
import fs from "fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

// name: [[source node, new node name, cell size (m)], ...]. The paint class (_PAINT channel 1) is taken by majority in
// each cell, not averaged (an average of mud and thatch would read as another class); other attributes are averaged.
const ASSETS = {
  // hut4: 8,223 triangles in its lod1, and the simplifier stops there (many separate parts).
  hut4: [["lod1", "lod2", 0.34], ["lod1", "lod3", 0.9]],
  // Budget pass (15 Dec): a distant level for every hut (the overview and the far edge of the village).
  hut1: [["lod2", "lod3", 0.9]],
  hut2: [["lod2", "lod3", 0.9]],
  hut3: [["lod2", "lod3", 0.9]],
};
const MAJORITY = { _PAINT: [1] };

const [onlyName] = process.argv.slice(2);
for (const [name, jobs] of Object.entries(ASSETS)) for (const [srcName, newName, cell] of jobs) {
  if (onlyName && onlyName !== name) continue;
  const path = `public/assets/models/${name}.glb`;
  const doc = await io.read(path);
  const root = doc.getRoot();
  const nodes = root.listNodes().filter((n) => n.getMesh());
  for (const n of nodes) if (n.getName() === newName) { n.getMesh().dispose(); n.dispose(); }
  const src = root.listNodes().find((n) => n.getMesh() && (n.getName() === srcName || n.getName().endsWith(`_${srcName}`)));
  if (!src) throw new Error(`${name}: no ${srcName}`);
  const prim = src.getMesh().listPrimitives()[0];
  const pos = prim.getAttribute("POSITION");
  const N = pos.getCount();
  // Metres per model unit along each axis (the node's scale; quantized files carry it there).
  const sc = src.getWorldMatrix ? (() => { const m = src.getWorldMatrix(); return [Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10])]; })() : [1, 1, 1];
  const el = [0, 0, 0, 0];
  const P = new Float64Array(N * 3);
  for (let i = 0; i < N; i++) { pos.getElement(i, el); P[i * 3] = el[0]; P[i * 3 + 1] = el[1]; P[i * 3 + 2] = el[2]; }
  // Cluster by cell.
  const cellOf = new Map(), remap = new Int32Array(N);
  let k = 0;
  for (let i = 0; i < N; i++) {
    const key = `${Math.floor((P[i * 3] * sc[0]) / cell)},${Math.floor((P[i * 3 + 1] * sc[1]) / cell)},${Math.floor((P[i * 3 + 2] * sc[2]) / cell)}`;
    let c = cellOf.get(key);
    if (c === undefined) { c = k++; cellOf.set(key, c); }
    remap[i] = c;
  }
  const count = new Float64Array(k);
  for (let i = 0; i < N; i++) count[remap[i]]++;
  const p2 = doc.createPrimitive().setMaterial(prim.getMaterial()).setMode(prim.getMode());
  for (const sem of prim.listSemantics()) {
    const a = prim.getAttribute(sem), size = a.getElementSize();
    const sum = new Float64Array(k * size);
    for (let i = 0; i < N; i++) { a.getElement(i, el); for (let c = 0; c < size; c++) sum[remap[i] * size + c] += el[c]; }
    const out = new Float32Array(k * size);
    for (let v = 0; v < k; v++) for (let c = 0; c < size; c++) out[v * size + c] = sum[v * size + c] / count[v];
    for (const c of MAJORITY[sem] ?? []) {
      const votes = Array.from({ length: k }, () => new Map());
      for (let i = 0; i < N; i++) { a.getElement(i, el); const key = Math.round(el[c] * 1000); votes[remap[i]].set(key, (votes[remap[i]].get(key) ?? 0) + 1); }
      for (let v = 0; v < k; v++) { let best = 0, bn = -1; for (const [key, n] of votes[v]) if (n > bn) { bn = n; best = key; } out[v * size + c] = best / 1000; }
    }
    for (let v = 0; v < k; v++) {
      if (sem === "NORMAL") { const x = out[v * 3], y = out[v * 3 + 1], z = out[v * 3 + 2], l = Math.hypot(x, y, z) || 1; out[v * 3] = x / l; out[v * 3 + 1] = y / l; out[v * 3 + 2] = z / l; }
    }
    p2.setAttribute(sem, doc.createAccessor(`${newName}_${sem}`).setType(a.getType()).setArray(out).setBuffer(a.getBuffer()));
  }
  const I = prim.getIndices().getArray();
  const tris = [], seen = new Set();
  for (let t = 0; t < I.length; t += 3) {
    const a = remap[I[t]], b = remap[I[t + 1]], c = remap[I[t + 2]];
    if (a === b || b === c || a === c) continue;
    // The same triangle twice (any rotation of its corners) is dropped; the opposite winding is kept (thin walls).
    const key = b < a && b < c ? `${b},${c},${a}` : c < a && c < b ? `${c},${a},${b}` : `${a},${b},${c}`;
    if (seen.has(key)) continue;
    seen.add(key);
    tris.push(a, b, c);
  }
  p2.setIndices(doc.createAccessor(`${newName}_indices`).setType("SCALAR").setArray(k > 65535 ? new Uint32Array(tris) : new Uint16Array(tris)).setBuffer(prim.getIndices().getBuffer()));
  const mesh = doc.createMesh(newName).addPrimitive(p2);
  const node = doc.createNode(newName).setMesh(mesh).setTranslation(src.getTranslation()).setRotation(src.getRotation()).setScale(src.getScale());
  const parent = src.getParentNode();
  if (parent) parent.addChild(node); else root.listScenes()[0].addChild(node);
  await doc.transform(prune());
  const before = fs.statSync(path).size;
  await io.write(path, doc);
  console.log(`${name}: ${srcName} ${I.length / 3} tris → ${newName} ${tris.length / 3} tris (${k} vertices, cell ${cell} m, scale ${sc.map((v) => v.toFixed(3)).join("/")}) · ${(before / 1e3).toFixed(0)} → ${(fs.statSync(path).size / 1e3).toFixed(0)} KB`);
}
