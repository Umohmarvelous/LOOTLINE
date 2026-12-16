// The owner's scanned rocks, stump and dead tree → game GLBs with three levels of detail ("lod0".."lod2", one shared
// vertex stream each) and KTX2 textures (colour ETC1S, normal UASTC, ARM → roughness/AO), base at y = 0, metres.
//   node tools/import_rocks.mjs [name ...]  →  public/assets/props/<name>.glb
// Sources (owner's GLB folder): Poly Haven scans namaqualand_boulder_02, rock_boulder_cracked, namaqualand_cliff_02
// (its mesh is "drone_rock_02"), namaqualand_stones_01, tree_stump_01; DA01_TreeF4_M3 (an untextured dead tree, cm).
import fs from "fs";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu } from "@gltf-transform/extensions";
import { center, dedup, prune, weld, meshopt, quantize, flatten, join } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from "meshoptimizer";
import { toKTX2 } from "./lib/ktx2.mjs";

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptDecoder.ready]);
const SRC = "/Users/a0000/Projects/Emilgo Mobile App/assets/models/GLB ASSETS";
const OUT = "public/assets/props";
fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

// name: [source file, triangle targets per LOD, texture size, mesh index (null = all, joined), scale to metres]
const ASSETS = {
  boulder: ["namaqualand_boulder_02_1k.glb", [2200, 700, 200], 1024, null, 1],
  cracked: ["rock_boulder_cracked_1k.glb", [1600, 500, 150], 1024, null, 1],
  cliff: ["namaqualand_cliff_02_2k.glb", [4200, 1300, 420], 1024, null, 1],
  stone: ["namaqualand_stones_01_2k.glb", [700, 220, 70], 512, 0, 1],
  stone2: ["namaqualand_stones_01_2k.glb", [600, 200, 60], 512, 2, 1],
  stump: ["tree_stump_01_2k.glb", [1400, 450, 140], 512, null, 1],
  deadtree: ["DX01_1_Export_TreeF4_GR01_Set_3_PK_1_M06_170623_FBX/DA01_TreeF4_M3_FBX_MD.glb", [5200, 1600, 500], 0, null, 0.01],
  // Village props (untextured sources; the game paints them with the hut paint, src/world/paint.ts). The last value,
  // when negative, is a target height in metres instead of a unit scale.
  pot: ["Medieval Clay Pots Low-Poly FREE free low-poly 3d model/Pots.glb", [900, 300, 100], 0, "^Pots$", -0.7],
  cauldron: ["village elements/village elements6.glb", [2000, 600, 180], 0, null, -0.55],
  cart: ["village elements/village elements7.glb", [3000, 800, 250], 0, null, -1.1],
  barrel: ["village elements/village elements4.glb", [800, 260, 90], 0, null, -0.95],
  crate: ["village elements/village elements3.glb", [700, 220, 80], 0, null, -0.8],
  fork: ["village elements/village elements12.glb", [600, 200, 60], 0, null, -1.6, "max"],
  shovel: ["village elements/village elements13.glb", [900, 250, 80], 0, null, -1.5, "max"],
  // Phase 4 (owner, 16 Dec): the Acacia at the village centre becomes "Low poly big old tree 3d model free" by
  // iGauravRajput (Sketchfab, CC BY 4.0), its ~1,500 leaf cards left out ("remove the leafs … lighter"): the trunk only.
  bigtree: ["/Users/a0000/Projects/LOOTLINE/work/src_assets/sketchfab/low_poly_big_old_tree_3d_model_free.glb", [9000, 3500, 1200], 1024, "^Mesh_0_Material\\.002_0$", -12],
};

const only = process.argv.slice(2);
for (const [name, [file, targets, texSize, meshIndex, unit]] of Object.entries(ASSETS)) {
  if (only.length && !only.includes(name)) continue;
  const doc = await io.read(file.startsWith("/") ? file : `${SRC}/${file}`);
  const root = doc.getRoot();
  // Merge the chosen parts into ONE primitive in metres, Y up, base at y = 0 (each part's world transform baked in).
  // meshIndex: null = every part; a number = that mesh only; a string = nodes whose name matches (e.g. "^Pots$").
  const parts = root.listNodes().filter((n) => n.getMesh() && (meshIndex === null || (typeof meshIndex === "number" ? n.getMesh() === root.listMeshes()[meshIndex] : new RegExp(meshIndex).test(n.getName()))));
  const MP = [], MN = [], MU = [], MI = [], v = [0, 0, 0], u = [0, 0];
  let srcMat = null;
  for (const n of parts) {
    const m = n.getWorldMatrix();
    for (const pr of n.getMesh().listPrimitives()) {
      srcMat ??= pr.getMaterial();
      const pp = pr.getAttribute("POSITION"), nn = pr.getAttribute("NORMAL"), uu = pr.getAttribute("TEXCOORD_0"), base = MP.length / 3;
      for (let i = 0; i < pp.getCount(); i++) {
        pp.getElement(i, v); MP.push(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]);
        if (nn) { nn.getElement(i, v); const r = [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]]; const l = Math.hypot(...r) || 1; MN.push(r[0] / l, r[1] / l, r[2] / l); } else MN.push(0, 1, 0);
        if (uu) { uu.getElement(i, u); MU.push(u[0], u[1]); } else MU.push(0, 0);
      }
      const ix = pr.getIndices();
      if (ix) for (const k of ix.getArray()) MI.push(base + k); else for (let i = 0; i < pp.getCount(); i++) MI.push(base + i);
    }
  }
  // Scale: unit > 0 is metres per source unit; unit < 0 is a target size in metres (height, or the longest side when
  // fit is "max", for tools lying on the ground).
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < MP.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], MP[i + k]); hi[k] = Math.max(hi[k], MP[i + k]); }
  const fit = ASSETS[name][5] ?? "h";
  const k = unit > 0 ? unit : -unit / (fit === "max" ? Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) : hi[1] - lo[1]);
  const cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2;
  for (let i = 0; i < MP.length; i += 3) { MP[i] = (MP[i] - cx) * k; MP[i + 1] = (MP[i + 1] - lo[1]) * k; MP[i + 2] = (MP[i + 2] - cz) * k; }
  // Fresh document content: one node, one mesh, one primitive.
  for (const n of root.listNodes()) n.dispose();
  for (const me of root.listMeshes()) if (!me.isDisposed()) me.dispose();
  const buf = root.listBuffers()[0] ?? doc.createBuffer();
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(MP)).setBuffer(buf))
    .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(MN)).setBuffer(buf))
    .setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(MU)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(MI)).setBuffer(buf));
  if (srcMat) prim.setMaterial(srcMat);
  const node = doc.createNode("lod0").setMesh(doc.createMesh("lod0").addPrimitive(prim));
  (root.listScenes()[0] ?? doc.createScene()).addChild(node);
  const pos = prim.getAttribute("POSITION");
  // LODs: lod0 replaces the source indices; lod1/lod2 are new nodes over the same vertices.
  const P = new Float32Array(MP);
  const I = new Uint32Array(prim.getIndices().getArray());
  // Flat-shaded props give every triangle its own vertices; the simplifier needs them joined. Far levels are simplified
  // on a compact copy with one vertex per position (duplicates left in the buffer would lock every vertex as a seam),
  // then mapped back to the first original vertex at each position. lod0 keeps the original faces.
  const firstAt = new Map(), uniq = [], CP = [], Ic = new Uint32Array(I.length);
  for (let k = 0; k < I.length; k++) {
    const i = I[k], key = `${P[i * 3].toFixed(4)},${P[i * 3 + 1].toFixed(4)},${P[i * 3 + 2].toFixed(4)}`;
    let c = firstAt.get(key);
    if (c === undefined) { c = uniq.length; firstAt.set(key, c); uniq.push(i); CP.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); }
    Ic[k] = c;
  }
  const CPf = new Float32Array(CP), welded = uniq.length < P.length / 3 * 0.9;
  const lod = (t, level) => {
    t = Math.min(Math.floor(t), Math.floor(I.length / 3)); // low-poly props may already be under the target
    if (level === 0 && (t * 3 >= I.length || welded)) return I;
    const [src, pts] = welded ? [Ic, CPf] : [I, P];
    let [o] = MeshoptSimplifier.simplify(src, pts, 3, t * 3, 0.02);
    for (let e = 0.04; o.length > t * 3 * 1.3 && e < 0.5; e *= 1.6) [o] = MeshoptSimplifier.simplify(src, pts, 3, t * 3, e);
    return welded ? Uint32Array.from(o, (c) => uniq[c]) : o;
  };
  const idxs = targets.map((t, level) => lod(t, level));
  const big = pos.getCount() > 65535;
  const acc = (a) => doc.createAccessor().setType("SCALAR").setArray(big ? a : new Uint16Array(a)).setBuffer(prim.getIndices().getBuffer());
  prim.setIndices(acc(idxs[0]));
  for (let k = 1; k < idxs.length; k++) {
    const p2 = doc.createPrimitive().setIndices(acc(idxs[k])).setMaterial(prim.getMaterial());
    for (const sem of prim.listSemantics()) p2.setAttribute(sem, prim.getAttribute(sem));
    root.listScenes()[0].addChild(doc.createNode(`lod${k}`).setMesh(doc.createMesh(`lod${k}`).addPrimitive(p2)));
  }
  // Textures: down to texSize, KTX2. Dead tree: no textures in the source; a weathered grey-brown bark colour.
  const mat = prim.getMaterial();
  if (texSize && mat) {
    for (const [tex, kind] of [[mat.getBaseColorTexture(), "c"], [mat.getNormalTexture(), "n"], [mat.getMetallicRoughnessTexture(), "arm"]]) {
      if (!tex) continue;
      const png = await sharp(Buffer.from(tex.getImage())).resize(texSize, texSize).png().toBuffer();
      const ktx = await toKTX2(png, kind === "c" ? { srgb: true, etc1s: 200 } : kind === "n" ? { srgb: false, normal: true, rdo: 2.0 } : { srgb: false, etc1s: 180 });
      tex.setImage(new Uint8Array(ktx)).setMimeType("image/ktx2");
    }
    mat.setMetallicFactor(0).setRoughnessFactor(1);
    if (mat.getMetallicRoughnessTexture()) mat.setOcclusionTexture(mat.getMetallicRoughnessTexture()); // Poly Haven ARM: R = AO
  } else if (mat) {
    mat.setBaseColorFactor([0.3, 0.26, 0.22, 1]).setMetallicFactor(0).setRoughnessFactor(0.95);
  }
  if (!mat && !texSize) prim.setMaterial(doc.createMaterial("plain").setBaseColorFactor([0.3, 0.26, 0.22, 1]).setMetallicFactor(0).setRoughnessFactor(0.95));
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  await doc.transform(dedup(), prune(), quantize(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await io.write(`${OUT}/${name}.glb`, doc);
  lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < P.length; i += 3) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], P[i + j]); hi[j] = Math.max(hi[j], P[i + j]); }
  console.log(`${name}: ${I.length / 3} → ${idxs.map((x) => x.length / 3).join(" / ")} tris · ${(hi[0] - lo[0]).toFixed(1)} × ${(hi[1] - lo[1]).toFixed(1)} × ${(hi[2] - lo[2]).toFixed(1)} m · ${(fs.statSync(`${OUT}/${name}.glb`).size / 1e3).toFixed(0)} KB`);
}
