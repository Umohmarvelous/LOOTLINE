// Royal house from stylized_desert_house.glb: drop its built-in sand plane, merge its 15 meshes into one
// (one material → instanceable), matte non-metal material, textures 4K → 1K KTX2, metres with the origin at the base.
import fs from "fs";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu } from "@gltf-transform/extensions";
import { flatten, join, dedup, prune, weld, center, meshopt, quantize, getBounds } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { toKTX2 } from "./lib/ktx2.mjs";

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = await io.read("work/src/stylized_desert_house.glb");
const root = doc.getRoot();
for (const n of root.listNodes()) if (n.getName() === "Plane") { for (const c of n.listChildren()) c.dispose(); n.dispose(); }
const mat = root.listMaterials()[0];
mat.setAlphaMode("OPAQUE").setMetallicFactor(0).setRoughnessFactor(1).setDoubleSided(false).setName("royal_house");
const slots = [[mat.getBaseColorTexture(), { srgb: true }], [mat.getNormalTexture(), { srgb: false, normal: true }], [mat.getMetallicRoughnessTexture(), { srgb: false }]];
for (const [tex, o] of slots) {
  if (!tex) continue;
  const png = await sharp(Buffer.from(tex.getImage())).resize(1024, 1024, { kernel: "lanczos3" }).png().toBuffer();
  tex.setImage(new Uint8Array(await toKTX2(png, o))).setMimeType("image/ktx2");
}
doc.createExtension(KHRTextureBasisu).setRequired(true);
await doc.transform(flatten(), join(), weld(), dedup(), prune(), center({ pivot: "below" }));
const b = getBounds(root.listScenes()[0]);
let tris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += p.getIndices().getCount() / 3;
await doc.transform(quantize(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write("public/assets/models/royal_house.glb", doc);
console.log(JSON.stringify({ meshes: root.listMeshes().length, tris, size: b.max.map((v, i) => +(v - b.min[i]).toFixed(2)), kb: Math.round(fs.statSync("public/assets/models/royal_house.glb").size / 1e3) }));
