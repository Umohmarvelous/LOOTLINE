// Import a Meshy GLB into the game: clean and grade its colour texture, metres + Y up + origin at the base,
// matte material, 1K KTX2 (UASTC + zstd), meshopt geometry. Writes public/assets/models/<name>.glb and a report line.
//   node tools/import_meshy.mjs <name>          (settings in art/meshy/assets.json)
import fs from "fs";
import crypto from "crypto";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { center, dedup, prune, weld, meshopt, quantize, getBounds } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { KHRTextureBasisu } from "@gltf-transform/extensions";
import { toKTX2 } from "./lib/ktx2.mjs";

const name = process.argv[2];
const cfg = JSON.parse(fs.readFileSync("art/meshy/assets.json", "utf8"))[name];
if (!cfg) throw new Error(`no settings for ${name} in art/meshy/assets.json`);
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(cfg.raw);
const root = doc.getRoot();

// ---- colour texture: fill background-grey fringes, grade toward the palette ----
const rgb2hsv = (r, g, b) => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx / 255];
};
const hsv2rgb = (h, s, v) => {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
};
// Background fringe: either near-neutral light texels (grey backdrop) or a hue band (blue backdrop).
function isFringe(r, g, b, mx, mn) {
  const f = cfg.fringe;
  if (f.hue) {
    const [h0, s, v] = rgb2hsv(r, g, b);
    const h = s === 0 && f.neutral ? f.hue[0] : h0; // "neutral": pure greys count as the backdrop too
    return h >= f.hue[0] && h <= f.hue[1] && s >= (f.minSat ?? 0.08) && s <= (f.maxSat ?? 1) && v * 255 >= (f.minVal ?? 60);
  }
  return (mx - mn) / mx < f.maxSat && mx > f.minVal;
}
async function fixColour(png) {
  const { data, info } = await sharp(Buffer.from(png)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  const state = new Uint8Array(N); // 0 empty (black), 1 source, 2 fringe to fill
  for (let i = 0; i < N; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx < 8) state[i] = 0;
    else if (cfg.fringe && isFringe(r, g, b, mx, mn)) state[i] = 2;
    else state[i] = 1;
  }
  // Multi-source BFS: every fringe texel takes the colour of its nearest source texel, then is shaded down.
  let queue = [], filled = 0;
  for (let i = 0; i < N; i++) if (state[i] === 1) queue.push(i);
  const fringeShade = cfg.fringe?.shade ?? 0.6;
  while (queue.length) {
    const next = [];
    for (const i of queue) {
      const x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j < 0 || state[j] !== 2) continue;
        state[j] = 3;
        const k = state[i] === 3 ? 1 : fringeShade; // shade once, at the first step from the source
        data[j * 3] = data[i * 3] * k; data[j * 3 + 1] = data[i * 3 + 1] * k; data[j * 3 + 2] = data[i * 3 + 2] * k;
        next.push(j); filled++;
      }
    }
    queue = next;
  }
  // Grade: hue band → hue shift, saturation and value scale.
  let graded = 0;
  for (const gr of cfg.grade || []) {
    for (let i = 0; i < N; i++) {
      if (state[i] === 0) continue;
      let [h, s, v] = rgb2hsv(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
      if (h < gr.hue[0] || h > gr.hue[1] || s < (gr.minSat ?? 0)) continue;
      h = (h + (gr.shift || 0) + 360) % 360; s = Math.min(1, s * (gr.sat ?? 1)); v = Math.min(1, v * (gr.val ?? 1));
      const [r, g, b] = hsv2rgb(h, s, v);
      data[i * 3] = r; data[i * 3 + 1] = g; data[i * 3 + 2] = b; graded++;
    }
  }
  const out = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).resize(cfg.texSize || 1024, cfg.texSize || 1024, { kernel: "lanczos3" }).png().toBuffer();
  return { out, filled, graded, W };
}

const report = { name, raw: cfg.raw };
for (const tex of root.listTextures()) {
  const isColour = root.listMaterials().some((m) => m.getBaseColorTexture() === tex);
  if (!isColour) continue;
  const { out, filled, graded, W } = await fixColour(tex.getImage());
  report.texture = `${W}px → ${cfg.texSize || 1024}px, fringe texels filled ${filled}, graded ${graded}`;
  fs.mkdirSync(`art/meshy/${name}`, { recursive: true });
  fs.writeFileSync(`art/meshy/${name}/03_graded_colour.png`, out);
  const ktx = await toKTX2(out, { srgb: true });
  tex.setImage(new Uint8Array(ktx)).setMimeType("image/ktx2");
}
doc.createExtension(KHRTextureBasisu).setRequired(true);

// ---- normals lint: Meshy meshes can carry zero-length normals (NaN in shading); rebuild those from the faces ----
let fixedNormals = 0, opposed = 0;
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
  const P = prim.getAttribute("POSITION").getArray(), N = prim.getAttribute("NORMAL")?.getArray(), I = prim.getIndices().getArray();
  if (!N) continue;
  const acc = new Float32Array(N.length);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    for (const v of [a, b, c]) { acc[v] += fx; acc[v + 1] += fy; acc[v + 2] += fz; }
  }
  for (let v = 0; v < N.length; v += 3) {
    const l = Math.hypot(N[v], N[v + 1], N[v + 2]), la = Math.hypot(acc[v], acc[v + 1], acc[v + 2]);
    if (!(l > 1e-4)) { fixedNormals++; if (la > 0) { N[v] = acc[v] / la; N[v + 1] = acc[v + 1] / la; N[v + 2] = acc[v + 2] / la; } else { N[v] = 0; N[v + 1] = 1; N[v + 2] = 0; } }
    else if (la > 0 && (N[v] * acc[v] + N[v + 1] * acc[v + 1] + N[v + 2] * acc[v + 2]) / (l * la) < -0.5) opposed++;
  }
  prim.getAttribute("NORMAL").setArray(N);
}

// ---- material: matte, not metal ----
for (const m of root.listMaterials()) {
  m.setMetallicFactor(0).setRoughnessFactor(cfg.roughness ?? 0.9).setMetallicRoughnessTexture(null).setDoubleSided(cfg.doubleSided ?? true).setAlphaMode("OPAQUE");
  m.setName(name);
}

// ---- scale to metres, origin at the base centre ----
await doc.transform(weld(), dedup(), center({ pivot: "below" }));
const scene = root.getDefaultScene() || root.listScenes()[0];
let b = getBounds(scene);
const k = cfg.height / (b.max[1] - b.min[1]);
for (const node of scene.listChildren()) node.setScale(node.getScale().map((s) => s * k)).setTranslation(node.getTranslation().map((t) => t * k));
b = getBounds(scene);
report.size_m = b.max.map((v, i) => +(v - b.min[i]).toFixed(2));
report.min = b.min.map((v) => +v.toFixed(3));
let tris = 0;
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) tris += p.getIndices().getCount() / 3;
report.tris = tris;
report.normals = { zeroFixed: fixedNormals, opposed };

await doc.transform(prune(), quantize(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
fs.mkdirSync("public/assets/models", { recursive: true });
const outPath = `public/assets/models/${name}.glb`;
await io.write(outPath, doc);
const bytes = fs.readFileSync(outPath);
report.out = `${outPath} ${(bytes.length / 1e6).toFixed(2)} MB sha256 ${crypto.createHash("sha256").update(bytes).digest("hex").slice(0, 16)}`;
console.log(JSON.stringify(report));
