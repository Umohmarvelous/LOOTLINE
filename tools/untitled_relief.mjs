// The owner's untitled.glb (a 2 × 2 m patch of rough soil under grass and daisies) → its soil relief as a height grid,
// used for the village ground's small hills (tools/lib/heightfield.mjs). Its soil mesh is a regular 65 × 65 grid.
//   node tools/untitled_relief.mjs  →  work/untitled_h.json + work/untitled_h.f32
import fs from "fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";

const SRC = "/Users/a0000/Projects/Emilgo Mobile App/assets/models/GLB ASSETS/untitled.glb";
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(SRC);
const mesh = doc.getRoot().listMeshes().find((m) => m.getName().startsWith("Plane"));
const pos = mesh.listPrimitives()[0].getAttribute("POSITION");
const N = Math.round(Math.sqrt(pos.getCount()));
const H = new Float32Array(N * N).fill(NaN);
const v = [];
for (let i = 0; i < pos.getCount(); i++) {
  pos.getElement(i, v);
  const gx = Math.round(((v[0] + 1) / 2) * (N - 1)), gz = Math.round(((v[2] + 1) / 2) * (N - 1));
  H[gz * N + gx] = v[1];
}
let lo = Infinity, hi = -Infinity, miss = 0;
for (const h of H) { if (Number.isNaN(h)) miss++; else { lo = Math.min(lo, h); hi = Math.max(hi, h); } }
if (miss) throw new Error(`untitled soil is not a ${N}×${N} grid (${miss} cells empty)`);
// Normalise to -1..1 around the mean.
let mean = 0; for (const h of H) mean += h; mean /= H.length;
const amp = Math.max(hi - mean, mean - lo);
for (let i = 0; i < H.length; i++) H[i] = (H[i] - mean) / amp;
fs.writeFileSync("work/untitled_h.f32", Buffer.from(H.buffer));
fs.writeFileSync("work/untitled_h.json", JSON.stringify({ N, sizeUnits: 2, lo, hi, mean }));
console.log(JSON.stringify({ N, lo: +lo.toFixed(3), hi: +hi.toFixed(3), mean: +mean.toFixed(3) }));
