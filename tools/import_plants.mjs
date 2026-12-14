// The owner's light trees, bushes and pines → one geometry file and one texture atlas, so every plant in the game
// shares ONE material (alpha-tested) and each variant draws as one instanced mesh per level of detail.
//   node tools/import_plants.mjs  →  public/assets/plants/plants.glb + plants_atlas.ktx2
// Sources (owner's GLB folder): shapespark low-poly plants kit (trees ~1k triangles, photo leaf cards) and
// pine_sapling_small (Poly Haven, 130k triangles a sapling: its twig cards are thinned and enlarged here).
// Atlas 1024²: two full-height columns for the bark textures (they repeat up the trunk, so each column holds its texture
// four times and v is divided by four: tiling then wraps inside the column), then 256² slots for the leaf cards.
import fs from "fs";
import sharp from "sharp";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { toKTX2 } from "./lib/ktx2.mjs";

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
MeshoptSimplifier.useExperimentalFeatures = true;
const SRC = "/Users/a0000/Projects/Emilgo Mobile App/assets/models/GLB ASSETS";
const OUT = "public/assets/plants";
fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

const A = 1024, SLOT = 256;
// Bark columns (x, width) and leaf slots (x, y) in pixels.
const COLS = { "trunk-01": [0, 128], pine_sapling_small_bark: [128, 128] };
const LEAF = ["branch-1-01", "branch-1-02", "branch-2-01", "branch-2-02", "branch-01", "branch-02",
  "shrubbery-1-01", "shrubbery-1-02", "shrubbery-2-01", "shrubbery-2-02", "hedge-01", "pine_sapling_small_twig"];
const SLOTS = Object.fromEntries(LEAF.map((n, i) => [n, [256 + (i % 3) * SLOT, Math.floor(i / 3) * SLOT]]));

const kit = await io.read(`${SRC}/shapespark-low-poly-plants-kit-double-sided-for-baking.glb`);
const pine = await io.read(`${SRC}/pine_sapling_small_2k.glb`);

// ---- atlas ----
const layers = [];
const texOf = (doc, matName) => doc.getRoot().listMaterials().find((m) => m.getName() === matName)?.getBaseColorTexture()?.getImage();
for (const [name, [x, w]] of Object.entries(COLS)) {
  const img = texOf(name.startsWith("pine") ? pine : kit, name);
  const tile = await sharp(Buffer.from(img)).resize(w, 256).ensureAlpha().png().toBuffer();
  for (let k = 0; k < 4; k++) layers.push({ input: tile, left: x, top: k * 256 });
}
for (const [name, [x, y]] of Object.entries(SLOTS)) {
  const img = texOf(name.startsWith("pine") ? pine : kit, name);
  // Pine twig: its alpha lives in a separate opacity map in the source; derive it from the colour (dark background).
  let s = sharp(Buffer.from(img)).resize(SLOT, SLOT).ensureAlpha();
  if (name === "pine_sapling_small_twig") {
    const opacity = pine.getRoot().listTextures().find((t) => /opacity|alpha/i.test(t.getName() + t.getURI()));
    if (opacity) {
      const a = await sharp(Buffer.from(opacity.getImage())).resize(SLOT, SLOT).greyscale().raw().toBuffer();
      const c = await sharp(Buffer.from(img)).resize(SLOT, SLOT).removeAlpha().raw().toBuffer();
      const rgba = Buffer.alloc(SLOT * SLOT * 4);
      for (let i = 0; i < SLOT * SLOT; i++) { rgba[i * 4] = c[i * 3]; rgba[i * 4 + 1] = c[i * 3 + 1]; rgba[i * 4 + 2] = c[i * 3 + 2]; rgba[i * 4 + 3] = a[i]; }
      s = sharp(rgba, { raw: { width: SLOT, height: SLOT, channels: 4 } });
    }
  }
  layers.push({ input: await s.png().toBuffer(), left: x, top: y });
}
const atlasPng = await sharp({ create: { width: A, height: A, channels: 4, background: { r: 60, g: 70, b: 40, alpha: 0 } } }).composite(layers).png().toBuffer();
fs.mkdirSync("work/plants", { recursive: true });
fs.writeFileSync("work/plants/atlas.png", atlasPng);
fs.writeFileSync(`${OUT}/plants_atlas.ktx2`, await toKTX2(atlasPng, { srgb: true, etc1s: 190 }));

// ---- geometry ----
/** All triangles under a node (its own transform removed, so the plant stands at the origin), atlas UVs. */
function collect(doc, root, keepCards = 1, cardGrow = 1) {
  const P = [], N = [], U = [], I = [];
  const rootInv = invert(root.getWorldMatrix());
  const visit = (node) => {
    const mesh = node.getMesh();
    if (mesh) {
      const M = mul(rootInv, node.getWorldMatrix());
      for (const prim of mesh.listPrimitives()) {
        const mat = prim.getMaterial()?.getName();
        const col = COLS[mat], slot = SLOTS[mat];
        if (!col && !slot) continue; // clover, flowers, high grass: not used
        const pos = prim.getAttribute("POSITION"), nor = prim.getAttribute("NORMAL"), uv = prim.getAttribute("TEXCOORD_0");
        const idx = prim.getIndices().getArray();
        const isTwig = mat === "pine_sapling_small_twig";
        const tris = [];
        for (let t = 0; t < idx.length; t += 3) tris.push([idx[t], idx[t + 1], idx[t + 2]]);
        // Twig cards: keep every k-th card (a card = 2 triangles in a row) and grow it about its centre.
        let keep = tris;
        if (isTwig && keepCards < 1) { const step = Math.round(1 / keepCards); keep = tris.filter((_, t) => t % step === 0); }
        const v = [], n = [], u = [];
        for (const tri of keep) {
          const pts = tri.map((i) => { pos.getElement(i, v); nor.getElement(i, n); uv.getElement(i, u); return { p: xf(M, v), n: xfn(M, n), u: [...u] }; });
          if (isTwig && cardGrow !== 1) {
            const c = [0, 1, 2].map((k) => (pts[0].p[k] + pts[1].p[k] + pts[2].p[k]) / 3);
            for (const q of pts) for (let k = 0; k < 3; k++) q.p[k] = c[k] + (q.p[k] - c[k]) * cardGrow;
          }
          for (const q of pts) {
            let [uu, vv] = q.u;
            if (col) { uu = (col[0] + Math.min(1, Math.max(0, uu)) * col[1]) / A; vv = vv / 4; }
            else { uu = (slot[0] + 1 + Math.min(1, Math.max(0, uu)) * (SLOT - 2)) / A; vv = (slot[1] + 1 + Math.min(1, Math.max(0, vv)) * (SLOT - 2)) / A; }
            I.push(P.length / 3); P.push(...q.p); N.push(...q.n); U.push(uu, vv);
          }
        }
      }
    }
    for (const c of node.listChildren()) visit(c);
  };
  visit(root);
  return { P: new Float32Array(P), N: new Float32Array(N), U: new Float32Array(U), I: new Uint32Array(I) };
}
function weld(g) { // merge identical vertices (position + uv) so the simplifier can work
  const map = new Map(), P = [], N = [], U = [], I = [];
  for (let i = 0; i < g.P.length / 3; i++) {
    const key = [g.P[i * 3], g.P[i * 3 + 1], g.P[i * 3 + 2], g.U[i * 2], g.U[i * 2 + 1]].map((x) => x.toFixed(4)).join(",");
    let k = map.get(key);
    if (k === undefined) { k = P.length / 3; map.set(key, k); P.push(g.P[i * 3], g.P[i * 3 + 1], g.P[i * 3 + 2]); N.push(g.N[i * 3], g.N[i * 3 + 1], g.N[i * 3 + 2]); U.push(g.U[i * 2], g.U[i * 2 + 1]); }
    I.push(k);
  }
  return { P: new Float32Array(P), N: new Float32Array(N), U: new Float32Array(U), I: new Uint32Array(I) };
}
const out = new Document();
const buf = out.createBuffer();
const scene = out.createScene("plants");
const report = [];
function add(name, g, lods) {
  g = weld(g);
  const mk = (arr, type) => out.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  const pos = mk(g.P, "VEC3"), nor = mk(g.N, "VEC3"), uv = mk(g.U, "VEC2");
  const levels = [["lod0", g.I], ...lods.map(([n, ratio, err]) => {
    const target = Math.floor((g.I.length * ratio) / 3) * 3;
    const [o] = MeshoptSimplifier.simplify(g.I, g.P, 3, target, err, ["Prune"]);
    return [n, o];
  })];
  for (const [lod, idx] of levels) {
    const prim = out.createPrimitive().setAttribute("POSITION", pos).setAttribute("NORMAL", nor).setAttribute("TEXCOORD_0", uv).setIndices(mk(g.P.length / 3 > 65535 ? idx : new Uint16Array(idx), "SCALAR"));
    scene.addChild(out.createNode(`${name}_${lod}`).setMesh(out.createMesh(`${name}_${lod}`).addPrimitive(prim)));
  }
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < g.P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], g.P[i + k]); hi[k] = Math.max(hi[k], g.P[i + k]); }
  report.push(`${name}: ${levels.map(([n, i]) => `${n} ${i.length / 3}`).join(" / ")} · ${(hi[1] - lo[1]).toFixed(1)} m tall, ${Math.max(hi[0] - lo[0], hi[2] - lo[2]).toFixed(1)} m wide`);
}
const node = (doc, name) => doc.getRoot().listNodes().find((n) => n.getName() === name);
for (const [name, src] of [["tree1", "Tree-01-2"], ["tree2", "Tree-02-1"], ["tree3", "Tree-03-3"], ["bush1", "Bush-01"], ["bush2", "Bush-03"], ["bush3", "Bush-05"]])
  add(name, collect(kit, node(kit, src)), [["lod1", 0.5, 0.05]]);
// Pines: saplings a and b (each bark + twig mesh); the twig mesh is single needle triangles: keep 1 in 45, grown 3.4×.
["pine_sapling_small_a", "pine_sapling_small_b"].forEach((n, k) => add(`pine${k + 1}`, collect(pine, node(pine, n), 1 / 45, 3.4), [["lod1", 0.45, 0.08]]));

out.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(`${OUT}/plants.glb`, out);
console.log(report.join("\n"));
console.log(`plants.glb ${(fs.statSync(`${OUT}/plants.glb`).size / 1e3).toFixed(0)} KB, atlas ${(fs.statSync(`${OUT}/plants_atlas.ktx2`).size / 1e3).toFixed(0)} KB`);

// ---- small matrix helpers (column-major 4×4, as glTF) ----
function mul(a, b) { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; }
function xf(m, v) { return [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]]; }
function xfn(m, n) { const r = [m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]]; const l = Math.hypot(...r) || 1; return r.map((x) => x / l); }
function invert(m) {
  const inv = new Array(16);
  inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
  inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
  inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
  inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
  inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
  inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
  inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
  inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
  inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
  inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
  inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
  inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
  inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
  inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
  inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
  inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
  let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
  det = 1 / det;
  return inv.map((x) => x * det);
}
