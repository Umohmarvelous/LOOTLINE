// CC0 models from Poly Haven (https://polyhaven.com, CC0) → game GLBs with three levels of detail ("lod0".."lod2", one
// shared vertex stream) and KTX2 textures, base at y = 0, metres: the same pipeline as tools/import_rocks.mjs, with the
// source fetched from Poly Haven's file API (glTF at 1k) into work/ph/<id>/ (git-ignored; downloads stay out of src).
// Phase 3 (15 Dec): the household things in Ajire's hut for the opening film (owner: "everywhere is filled with
// household material for an african settings") and the parts of the lamp-stands and gates.
//   node tools/import_polyhaven.mjs [name ...]  →  public/assets/props/<name>.glb
import fs from "fs";
import path from "path";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu } from "@gltf-transform/extensions";
import { dedup, prune, meshopt, quantize } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from "meshoptimizer";
import { toKTX2 } from "./lib/ktx2.mjs";

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptDecoder.ready]);
const OUT = "public/assets/props";
fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const UA = { "User-Agent": "Mozilla/5.0 (game asset import)" };

/** Download a Poly Haven model's 1k glTF (and its bin and textures) once; returns the local .gltf path. */
async function fetchPH(id) {
  const dir = `work/ph/${id}`;
  const done = `${dir}/.done`;
  if (fs.existsSync(done)) return fs.readFileSync(done, "utf8");
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`, { headers: UA })).json();
  const g = files.gltf?.["1k"]?.gltf;
  if (!g) throw new Error(`${id}: no 1k glTF`);
  fs.mkdirSync(dir, { recursive: true });
  const get = async (url, rel) => { const p = path.join(dir, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.from(await (await fetch(url, { headers: UA })).arrayBuffer())); return p; };
  const main = await get(g.url, path.basename(new URL(g.url).pathname));
  for (const [rel, f] of Object.entries(g.include ?? {})) await get(f.url, rel);
  fs.writeFileSync(done, main);
  return main;
}

// name: [Poly Haven id, triangle targets per LOD, texture size, mesh index (null = all), scale (negative: target height
// in metres; "max" in the sixth slot fits the longest side instead)]
const ASSETS = {
  // The hut (opening film).
  claypot: ["ceramic_pot", [2600, 900, 280], 1024, null, -0.42],
  terracotta: ["planter_pot_clay", [1600, 520, 160], 512, null, -0.34],
  basket: ["wicker_basket_01", [5000, 1000, 300], 1024, null, -0.3],
  basket2: ["wicker_basket_02", [5000, 1000, 300], 1024, null, -0.5],
  carving: ["carved_wooden_elephant", [3000, 1000, 300], 1024, null, -0.32],
  plate: ["carved_wooden_plate", [1400, 450, 140], 512, null, -0.36, "max"],
  brasspot: ["brass_pot_01", [2200, 700, 220], 512, null, -0.3],
  stool: ["folding_wooden_stool", [2200, 700, 220], 512, null, -0.45],
  hearth: ["stone_fire_pit", [3200, 1000, 300], 1024, null, -0.95, "max"],
  firewood: ["dry_branches_medium_01", [3200, 900, 300], 512, null, -1.1, "max"],
  yam: ["sweet_potato", [900, 300, 100], 256, null, -0.17, "max"],
  // Valin's box: the body (with its handles and lock) and the lid, in one frame so the lid can open on its hinge.
  chest: ["treasure_chest", [6000, 1300, 400], 1024, "^treasure_chest_(bottom|handle|lock)", -0.62, "max"],
  chestlid: ["treasure_chest", [3200, 800, 260], 1024, "^treasure_chest_lid$", -0.62, "max", { frame: "chest" }],
  // The low bench the box stands under ("Under the cabinet in this room is my box", BRIEF §3) and a carved bowl.
  bench: ["WoodenTable_01", [2400, 800, 240], 1024, null, -1.5, "max"],
  bowl2: ["wooden_bowl_02", [1600, 500, 160], 512, null, -0.3, "max"],
  // Lamp-stands and gates (village).
  forkpole: ["dead_quiver_branch_01", [2400, 520, 160], 512, null, -1.9],
  trunk: ["dead_quiver_trunk", [2400, 800, 240], 512, null, -3.2],
  log: ["dead_tree_trunk_02", [2400, 800, 240], 512, null, -3.6, "max"],
};

const only = process.argv.slice(2);
const frames = {}; // name → { cx, cz, lo1, k } (a later asset can share an earlier one's frame)
for (const [name, [file, targets, texSize, meshIndex, unit]] of Object.entries(ASSETS)) {
  if (only.length && !only.includes(name)) continue;
  const doc = await io.read(await fetchPH(file));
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
  const shared = ASSETS[name][6]?.frame ? frames[ASSETS[name][6].frame] : null;
  if (ASSETS[name][6]?.frame && !shared) throw new Error(`${name}: import ${ASSETS[name][6].frame} first (same run)`);
  const k = shared ? shared.k : unit > 0 ? unit : -unit / (fit === "max" ? Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) : hi[1] - lo[1]);
  const cx = shared ? shared.cx : (lo[0] + hi[0]) / 2, cz = shared ? shared.cz : (lo[2] + hi[2]) / 2, lo1 = shared ? shared.lo1 : lo[1];
  frames[name] = { cx, cz, lo1, k };
  for (let i = 0; i < MP.length; i += 3) { MP[i] = (MP[i] - cx) * k; MP[i + 1] = (MP[i + 1] - lo1) * k; MP[i + 2] = (MP[i + 2] - cz) * k; }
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
    if (level === 0 && t * 3 >= I.length) return I; // scans (unlike flat-shaded props) are simplified at every level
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
