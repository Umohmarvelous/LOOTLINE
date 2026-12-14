// Ground layers from the Poly Haven scans (texture maps only; the scan meshes are not used).
// Each layer → two 1K KTX2 files: <name>_c.ktx2 (graded colour RGB, roughness A, sRGB) and <name>_n.ktx2
// (normal XY in RG, AO in B, pseudo-height in A, linear). The game stacks the five into two texture arrays.
// Grading (realism pass, 14 Dec: the owner asked for real, not painted, ground): mostly the scan's own colour, nudged
// toward a per-layer palette of real West African savanna soils (laterite red-brown earth, pale dry-grass sand, grey
// cracked mud, granite grey rock, trodden paths) with a light contrast lift. No look tint is baked in any more: the
// looks tint the ground at run time (src/world/sky.ts groundTint). Colour files are ETC1S (small download),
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
  { name: "earth", file: "dry_ground_01_4k.glb", stops: ["#371b10", "#7a3f25", "#a8623e", "#cf9872"], contrast: 1.15, keep: 0.5 },
  { name: "savanna", file: "sand_01_4k.glb", stops: ["#2f2c16", "#5f5a2e", "#8c8150", "#b8a978"], contrast: 1.15, keep: 0.35 }, // read as dry grassland from afar
  { name: "mud", file: "mud_cracked_dry_03_4k.glb", stops: ["#221a14", "#4e4034", "#7a6a58", "#a59682"], contrast: 1.12, keep: 0.75 },
  // Rock (steep ground and the mountains): the owner's namaqualand_cliff_02 scan. Its maps are a UV atlas, not a tiling
  // texture, so the colour is made seamless here and the normals come from the colour (the atlas normals are per island).
  { name: "rock", file: "namaqualand_cliff_02_2k.glb", atlas: true, stops: ["#211d1a", "#544b43", "#8a7d70", "#c0b3a2"], contrast: 1.1, keep: 0.8 },
  { name: "street", file: "forrest_sand_01_2k.glb", stops: ["#4a3426", "#80604a", "#a8876a", "#cdb294"], contrast: 1.05, keep: 0.65 },
];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const TINT = [1, 1, 1]; // no baked look tint (the looks tint at run time)
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
fs.mkdirSync(OUT, { recursive: true });

const raw = async (buf) => sharp(Buffer.from(buf)).resize(SZ, SZ, { kernel: "lanczos3" }).removeAlpha().raw().toBuffer();
/** Make a square RGB image tile: blend it with itself shifted by half, the shifted copy taking over near the edges. */
function seamless(img, ch = 3) {
  const out = Buffer.alloc(img.length), h = SZ / 2;
  for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
    const ex = Math.min(x, SZ - 1 - x) / h, ey = Math.min(y, SZ - 1 - y) / h;   // 0 at the edge, 1 at the centre
    const w = Math.min(1, Math.min(ex, ey) * 2.2);                                  // own pixel away from the edges
    const sx = (x + h) % SZ, sy = (y + h) % SZ;
    for (let c = 0; c < ch; c++) out[(y * SZ + x) * ch + c] = Math.round(img[(y * SZ + x) * ch + c] * w + img[(sy * SZ + sx) * ch + c] * (1 - w));
  }
  return out;
}
const normals = process.argv.includes("--normals");
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
for (const L of LAYERS.filter((l) => !only.length || only.includes(l.name))) {
  const doc = await io.read(`${SRC}/${L.file}`);
  const mat = doc.getRoot().listMaterials()[0];
  let [col, nor, arm] = await Promise.all([raw(mat.getBaseColorTexture().getImage()), raw(mat.getNormalTexture().getImage()), raw(mat.getMetallicRoughnessTexture().getImage())]);
  const n = SZ * SZ, lum = new Float32Array(n);
  if (L.atlas) {
    col = seamless(col); arm = seamless(arm);
    // Normals from the colour: a height from luminance (fine detail + broad forms), Sobel, tiled.
    const l = new Float32Array(n);
    for (let i = 0; i < n; i++) l[i] = (0.2126 * col[i * 3] + 0.7152 * col[i * 3 + 1] + 0.0722 * col[i * 3 + 2]) / 255;
    const broad = await sharp(Buffer.from(l.map((v) => v * 255)), { raw: { width: SZ, height: SZ, channels: 1 } }).blur(6).raw().toBuffer();
    const hgt = new Float32Array(n);
    for (let i = 0; i < n; i++) hgt[i] = l[i] * 0.6 + (broad[i] / 255) * 1.4;
    const at = (x, y) => hgt[((y + SZ) % SZ) * SZ + ((x + SZ) % SZ)];
    nor = Buffer.alloc(n * 3);
    const k = 5.5;
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) * k;
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) * k;
      const len = Math.hypot(dx, dy, 1), i = y * SZ + x;
      nor[i * 3] = Math.round((-dx / len * 0.5 + 0.5) * 255); nor[i * 3 + 1] = Math.round((dy / len * 0.5 + 0.5) * 255); nor[i * 3 + 2] = Math.round((1 / len * 0.5 + 0.5) * 255);
    }
  }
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
