// The owner's Sketchfab packs (Phase 4, 16 Dec; CC BY 4.0, CREDITS.md) → one game GLB per pack. Each chosen piece
// becomes nodes "<piece>_lod0..2" over one vertex stream, in metres, Y up, base at y = 0; pieces of a pack share ONE
// material per source material, so every piece of the pack draws in the same batch (src/world/lodbatch.ts).
// Textures: 1K KTX2 (colour ETC1S, normals UASTC).   node tools/import_pack.mjs [pack ...] → public/assets/props/<pack>.glb
//   logs:    "Free Pack – Wood Logs" by PolyOne Studio: a round log (gates, fences, torch shafts), a log pile, a stump, a slice.
//   acacia2: "Acacia tree" by evolveduk: the trunk and its branch cards (alpha-tested leaves), one frame for both.
import fs from "fs";
import sharp from "sharp";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu } from "@gltf-transform/extensions";
import { quantize, meshopt } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from "meshoptimizer";
import { toKTX2 } from "./lib/ktx2.mjs";

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, MeshoptDecoder.ready]);
const SRC = "work/src_assets/sketchfab";
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

// piece: [node name regex, triangle targets per level, options]; frame "all" = one shared origin for the pack's pieces.
const PACKS = {
  logs: {
    file: "free_pack_-_wood_logs.glb", frame: "piece", pieces: {
      log: ["^SM_WoodLogs_v3_", [302, 90, 24]],      // a round log in its bark: posts, fences, gates, torch shafts
      logpile: ["^SM_WoodLogs_v10_", [1100, 400, 120]], // stacked round logs
      stump: ["^SM_WoodLogs_v9_", [472, 200, 70]],      // a cut stump with its roots
      slice: ["^SM_WoodLogs_v8_", [286, 120, 40]],      // a log slice: a seat, a chopping block
    },
  },
  acacia2: {
    file: "acacia_tree.glb", frame: "all", pieces: {
      bark: ["^bark05", [3600, 1000, 170]],
      leaves: ["^acacia branch", [928, 440, 130], { cards: true }],
    },
  },
};

const only = process.argv.slice(2);
for (const [pack, P] of Object.entries(PACKS)) {
  if (only.length && !only.includes(pack)) continue;
  const src = await io.read(`${SRC}/${P.file}`);
  const nodes = src.getRoot().listNodes().filter((n) => n.getMesh());
  const v = [0, 0, 0], u = [0, 0];
  const grab = (n) => {
    const m = n.getWorldMatrix(), pos = [], nor = [], uv = [], idx = [];
    let mat = null;
    for (const pr of n.getMesh().listPrimitives()) {
      mat ??= pr.getMaterial();
      const pp = pr.getAttribute("POSITION"), nn = pr.getAttribute("NORMAL"), uu = pr.getAttribute("TEXCOORD_0"), base = pos.length / 3;
      for (let i = 0; i < pp.getCount(); i++) {
        pp.getElement(i, v); pos.push(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]);
        if (nn) { nn.getElement(i, v); const r = [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]]; const l = Math.hypot(...r) || 1; nor.push(r[0] / l, r[1] / l, r[2] / l); } else nor.push(0, 1, 0);
        if (uu) { uu.getElement(i, u); uv.push(u[0], u[1]); } else uv.push(0, 0);
      }
      const ix = pr.getIndices();
      if (ix) for (const k of ix.getArray()) idx.push(base + k); else for (let i = 0; i < pp.getCount(); i++) idx.push(base + i);
    }
    return { pos, nor, uv, idx, mat };
  };
  const bbox = (pos) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); } return { lo, hi }; };
  const parts = Object.entries(P.pieces).map(([name, [re, targets, opt]]) => {
    const ns = nodes.filter((n) => new RegExp(re).test(n.getName()));
    if (!ns.length) throw new Error(`${pack}: no node matches ${re}`);
    const g = { pos: [], nor: [], uv: [], idx: [], mat: null };
    for (const n of ns) { const p = grab(n), b = g.pos.length / 3; g.pos.push(...p.pos); g.nor.push(...p.nor); g.uv.push(...p.uv); g.idx.push(...p.idx.map((i) => i + b)); g.mat ??= p.mat; }
    return { name, targets, opt: opt ?? {}, ...g };
  });
  const all = bbox(parts.flatMap((p) => p.pos));
  const doc = new Document();
  const buf = doc.createBuffer();
  const scene = doc.createScene();
  const mats = new Map();
  const texOf = async (tex, kind) => {
    if (!tex) return null;
    const size = kind === "n" ? 512 : 1024; // normals at half size: 1K UASTC normals weigh over a megabyte
    let img = sharp(Buffer.from(tex.getImage())).resize(size, size);
    const png = await img.png().toBuffer();
    const ktx = await toKTX2(png, kind === "n" ? { srgb: false, normal: true, rdo: 2.0 } : { srgb: true, etc1s: 200 });
    return doc.createTexture(tex.getName() || kind).setImage(new Uint8Array(ktx)).setMimeType("image/ktx2");
  };
  for (const part of parts) {
    // Origin: the piece's own footprint centre (logs), or the pack's (the acacia's trunk and leaves stay together).
    const b = P.frame === "all" ? all : bbox(part.pos);
    const cx = (b.lo[0] + b.hi[0]) / 2, cz = (b.lo[2] + b.hi[2]) / 2, y0 = b.lo[1];
    const pos = new Float32Array(part.pos.length);
    for (let i = 0; i < pos.length; i += 3) { pos[i] = part.pos[i] - cx; pos[i + 1] = part.pos[i + 1] - y0; pos[i + 2] = part.pos[i + 2] - cz; }
    let mat = mats.get(part.mat);
    if (!mat) {
      const sm = part.mat;
      mat = doc.createMaterial(sm?.getName() || part.name).setMetallicFactor(0).setRoughnessFactor(1);
      const c = await texOf(sm?.getBaseColorTexture(), "c"); if (c) mat.setBaseColorTexture(c);
      if (!part.opt.cards) { const n = await texOf(sm?.getNormalTexture(), "n"); if (n) mat.setNormalTexture(n); }
      if (part.opt.cards) mat.setAlphaMode("MASK").setAlphaCutoff(Math.max(0.2, sm?.getAlphaCutoff() ?? 0.3)).setDoubleSided(true);
      mats.set(part.mat, mat);
    }
    const I = new Uint32Array(part.idx);
    const lods = part.targets.map((t, k) => {
      t = Math.min(t, I.length / 3);
      if (k === 0 && t * 3 >= I.length) return I;
      // Branch cards are separate quads: keep a spread subset of whole cards instead of simplifying them.
      if (part.opt.cards) { const tris = I.length / 3, keep = Math.floor(t / 2) * 2, out = []; for (let q = 0; q < tris / 2 && out.length / 3 < keep; q += 1) { const s = Math.floor(q * (tris / 2) / (keep / 2)); if (s * 2 + 1 >= tris) break; out.push(...I.slice(s * 6, s * 6 + 6)); } return new Uint32Array(out); }
      // Simplify on a copy with one vertex per position (UV seams would lock every split vertex), mapped back after.
      const first = new Map(), uniq = [], cp = [], ic = new Uint32Array(I.length);
      for (let q = 0; q < I.length; q++) {
        const i = I[q], key = `${pos[i * 3].toFixed(4)},${pos[i * 3 + 1].toFixed(4)},${pos[i * 3 + 2].toFixed(4)}`;
        let c = first.get(key); if (c === undefined) { c = uniq.length; first.set(key, c); uniq.push(i); cp.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); }
        ic[q] = c;
      }
      const cpf = new Float32Array(cp);
      let [o] = MeshoptSimplifier.simplify(ic, cpf, 3, t * 3, 0.02);
      for (let e = 0.04; o.length > t * 3 * 1.3 && e < 0.5; e *= 1.6) [o] = MeshoptSimplifier.simplify(ic, cpf, 3, t * 3, e);
      return Uint32Array.from(o, (c) => uniq[c]);
    });
    const attrs = {
      POSITION: doc.createAccessor().setType("VEC3").setArray(pos).setBuffer(buf),
      NORMAL: doc.createAccessor().setType("VEC3").setArray(new Float32Array(part.nor)).setBuffer(buf),
      TEXCOORD_0: doc.createAccessor().setType("VEC2").setArray(new Float32Array(part.uv)).setBuffer(buf),
    };
    const big = pos.length / 3 > 65535;
    lods.forEach((ix, k) => {
      const pr = doc.createPrimitive().setMaterial(mat).setIndices(doc.createAccessor().setType("SCALAR").setArray(big ? ix : new Uint16Array(ix)).setBuffer(buf));
      for (const [s, a] of Object.entries(attrs)) pr.setAttribute(s, a);
      scene.addChild(doc.createNode(`${part.name}_lod${k}`).setMesh(doc.createMesh(`${part.name}_lod${k}`).addPrimitive(pr)));
    });
    const bb = bbox(Array.from(pos));
    console.log(`${pack}/${part.name}: ${lods.map((x) => x.length / 3).join(" / ")} tris · ${(bb.hi[0] - bb.lo[0]).toFixed(2)} × ${(bb.hi[1] - bb.lo[1]).toFixed(2)} × ${(bb.hi[2] - bb.lo[2]).toFixed(2)} m`);
  }
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  await doc.transform(quantize(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await io.write(`public/assets/props/${pack}.glb`, doc);
  console.log(`${pack}.glb ${(fs.statSync(`public/assets/props/${pack}.glb`).size / 1e3).toFixed(0)} KB`);
}
