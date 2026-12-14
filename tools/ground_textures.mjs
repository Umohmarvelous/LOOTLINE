// Ground layers from the Poly Haven scans (texture maps only; the scan meshes are not used).
// Each layer → two 1K KTX2 files: <name>_c.ktx2 (graded colour RGB, roughness A, sRGB) and <name>_n.ktx2
// (normal XY in RG, AO in B, pseudo-height in A, linear). The game stacks the five into two texture arrays.
// Grading: a gradient map to a per-layer palette with a contrast lift (dark crevices, bright edges), keeping some of
// the scan's own colour for life, then the locked look's red-earth grade (version 1, 14 Dec: the ground tint it was
// approved with, src/world/sky.ts V1_GROUND_TINT, applied in linear light). Colour files are ETC1S (small download),
// normal files UASTC (ETC1S blocks show in normals).
import fs from "fs";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { toKTX2 } from "./lib/ktx2.mjs";

const SRC = "/Users/a0000/Projects/Emilgo Mobile App/assets/models/GLB ASSETS";
const OUT = "public/assets/terrain/layers";
const SZ = 1024;
// Order = array layer index used by the ground shader: 0 base (village earth), 1 savanna, 2 mud, 3 rock, 4 street.
export const LAYERS = [
  { name: "earth", file: "dry_ground_01_4k.glb", stops: ["#2b1408", "#6e3416", "#A65A2E", "#cf9364"], contrast: 1.55, keep: 0.16 },
  { name: "savanna", file: "sand_01_4k.glb", stops: ["#4a3518", "#94703a", "#C9A24E", "#e7cf8e"], contrast: 1.5, keep: 0.14 },
  { name: "mud", file: "mud_cracked_dry_03_4k.glb", stops: ["#1b120b", "#4a3624", "#7a5d40", "#a3865f"], contrast: 1.45, keep: 0.18 },
  { name: "rock", file: "rocks_ground_01_2k.glb", stops: ["#221e1b", "#57504a", "#8A7F72", "#c2b6a3"], contrast: 1.5, keep: 0.2 },
  { name: "street", file: "forrest_sand_01_2k.glb", stops: ["#6a4128", "#a26c43", "#c48d5c", "#ddb084"], contrast: 1.1, keep: 0.08 },
];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const TINT = [0.46, 0.33, 0.36]; // = V1_GROUND_TINT in src/world/sky.ts
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
fs.mkdirSync(OUT, { recursive: true });

const raw = async (buf) => sharp(Buffer.from(buf)).resize(SZ, SZ, { kernel: "lanczos3" }).removeAlpha().raw().toBuffer();
const normals = process.argv.includes("--normals");
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
for (const L of LAYERS.filter((l) => !only.length || only.includes(l.name))) {
  const doc = await io.read(`${SRC}/${L.file}`);
  const mat = doc.getRoot().listMaterials()[0];
  const [col, nor, arm] = await Promise.all([raw(mat.getBaseColorTexture().getImage()), raw(mat.getNormalTexture().getImage()), raw(mat.getMetallicRoughnessTexture().getImage())]);
  const n = SZ * SZ, lum = new Float32Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) { lum[i] = (0.2126 * col[i * 3] + 0.7152 * col[i * 3 + 1] + 0.0722 * col[i * 3 + 2]) / 255; mean += lum[i]; }
  mean /= n;
  let sd = 0; for (let i = 0; i < n; i++) sd += (lum[i] - mean) ** 2; sd = Math.sqrt(sd / n);
  // Local mean (box blur) for the pseudo-height and the crevice term.
  const blur = await sharp(Buffer.from(lum.map((v) => v * 255)), { raw: { width: SZ, height: SZ, channels: 1 } }).blur(9).raw().toBuffer();
  const stops = L.stops.map(hex);
  const c = Buffer.alloc(n * 4), nm = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    let t = 0.5 + ((lum[i] - mean) / (sd * 4)) * L.contrast;           // normalised, contrast-lifted luminance
    t = Math.min(1, Math.max(0, t));
    const f = t * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(f)), u = f - k;
    const ao = arm[i * 3] / 255;                                           // Poly Haven ARM: R = AO
    for (let ch = 0; ch < 3; ch++) {
      const g = stops[k][ch] + (stops[k + 1][ch] - stops[k][ch]) * u;
      const v = Math.max(0, Math.min(255, (g * (1 - L.keep) + col[i * 3 + ch] * L.keep) * (0.55 + 0.45 * ao)));
      c[i * 4 + ch] = Math.round(toSrgb(toLin(v / 255) * TINT[ch]) * 255);
    }
    c[i * 4 + 3] = arm[i * 3 + 1];                                         // roughness (ARM G)
    nm[i * 4] = nor[i * 3]; nm[i * 4 + 1] = nor[i * 3 + 1];                // normal XY (OpenGL, +Y)
    nm[i * 4 + 2] = arm[i * 3];                                            // AO
    nm[i * 4 + 3] = Math.max(0, Math.min(255, 128 + (lum[i] * 255 - blur[i]) * 2.2 + (lum[i] - mean) * 160)); // pseudo-height
  }
  const cPng = await sharp(c, { raw: { width: SZ, height: SZ, channels: 4 } }).png().toBuffer();
  const nPng = await sharp(nm, { raw: { width: SZ, height: SZ, channels: 4 } }).png().toBuffer();
  fs.mkdirSync("work/layers", { recursive: true });
  fs.writeFileSync(`work/layers/${L.name}_c.png`, cPng);
  fs.writeFileSync(`work/layers/${L.name}_n.png`, nPng);
  fs.writeFileSync(`${OUT}/${L.name}_c.ktx2`, await toKTX2(cPng, { srgb: true, etc1s: 200 }));
  // The normal/AO/height file does not depend on the colour grade: rebuilt only with --normals (5–6 min a layer).
  if (normals || !fs.existsSync(`${OUT}/${L.name}_n.ktx2`)) fs.writeFileSync(`${OUT}/${L.name}_n.ktx2`, await toKTX2(nPng, { srgb: false, normal: true, rdo: 2.5 }));
  console.log(`${L.name}: ${L.file} → ${(fs.statSync(`${OUT}/${L.name}_c.ktx2`).size / 1e3).toFixed(0)} KB + ${(fs.statSync(`${OUT}/${L.name}_n.ktx2`).size / 1e3).toFixed(0)} KB`);
}
