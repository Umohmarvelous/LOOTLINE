// Print meshes, triangles, materials, textures and bounds of GLB files.
// Usage: node tools/inspect.mjs <file.glb> [...]
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { getBounds } from "@gltf-transform/core";
import sharp from "sharp";
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const root = doc.getRoot();
  let tris = 0;
  const meshes = root.listMeshes().map((m) => {
    let t = 0;
    for (const p of m.listPrimitives()) { const i = p.getIndices(); t += (i ? i.getCount() : p.getAttribute("POSITION").getCount()) / 3; }
    tris += t;
    return `${m.getName() || "?"}:${t}t/${m.listPrimitives().length}p/${m.listPrimitives().map((p) => p.getMaterial()?.getName() || "-").join("|")}`;
  });
  const scene = root.getDefaultScene() || root.listScenes()[0];
  const b = getBounds(scene);
  const size = b.max.map((v, i) => +(v - b.min[i]).toFixed(3));
  console.log(`\n== ${f.split("/").pop()}  tris=${tris}  size=${size}  min=${b.min.map((v) => +v.toFixed(3))}`);
  console.log("meshes", meshes.length, meshes.slice(0, 12).join("  "));
  console.log("nodes", root.listNodes().length, "materials", root.listMaterials().map((m) => `${m.getName()}(${m.getAlphaMode()}${m.getDoubleSided() ? ",2s" : ""},met${m.getMetallicFactor()},rough${m.getRoughnessFactor()})`).join(" "));
  for (const t of root.listTextures()) {
    const img = t.getImage(); let dim = "?";
    try { const md = await sharp(Buffer.from(img)).metadata(); dim = `${md.width}x${md.height}`; } catch {}
    console.log(`  tex ${t.getName() || t.getURI()} ${t.getMimeType()} ${dim} ${(img.byteLength / 1e6).toFixed(2)}MB`);
  }
}
