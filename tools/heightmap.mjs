// Rasterise the top surface of a GLB into a grayscale height PNG (plus a JSON of the bounds).
// Usage: node tools/heightmap.mjs <in.glb> <out.png> [size=512] [meshNameFilter]
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import sharp from "sharp";
import fs from "fs";

const [, , input, output, sizeArg = "512", filter = ""] = process.argv;
const N = Number(sizeArg);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);

// Collect world-space triangles (mesh-local is enough for these files: their mesh nodes have identity transforms).
const tris = [];
let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh || (filter && !mesh.getName().includes(filter))) continue;
  const m = node.getWorldMatrix();
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION");
    const idx = prim.getIndices();
    const n = idx ? idx.getCount() : pos.getCount();
    const v = [0, 0, 0];
    const world = (i) => {
      pos.getElement(i, v);
      return [
        m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
        m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
        m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
      ];
    };
    for (let i = 0; i < n; i += 3) {
      const a = world(idx ? idx.getScalar(i) : i), b = world(idx ? idx.getScalar(i + 1) : i + 1), c = world(idx ? idx.getScalar(i + 2) : i + 2);
      tris.push(a, b, c);
      for (const p of [a, b, c]) {
        minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
        minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
        minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]);
      }
    }
  }
}

const W = N, H = Math.max(1, Math.round(N * (maxZ - minZ) / (maxX - minX)));
const hgt = new Float32Array(W * H).fill(-Infinity);
const sx = (W - 1) / (maxX - minX), sz = (H - 1) / (maxZ - minZ);
for (let t = 0; t < tris.length; t += 3) {
  const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
  const ax = (a[0] - minX) * sx, az = (a[2] - minZ) * sz, bx = (b[0] - minX) * sx, bz = (b[2] - minZ) * sz, cx = (c[0] - minX) * sx, cz = (c[2] - minZ) * sz;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
  const z0 = Math.max(0, Math.floor(Math.min(az, bz, cz))), z1 = Math.min(H - 1, Math.ceil(Math.max(az, bz, cz)));
  const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(d) < 1e-12) continue;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
    const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
    const l3 = 1 - l1 - l2;
    if (l1 < -0.01 || l2 < -0.01 || l3 < -0.01) continue;
    const y = l1 * a[1] + l2 * b[1] + l3 * c[1];
    const k = z * W + x;
    if (y > hgt[k]) hgt[k] = y;
  }
}
let lo = Infinity, hi = -Infinity;
for (const y of hgt) if (y > -Infinity) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
const px = Buffer.alloc(W * H);
for (let i = 0; i < W * H; i++) px[i] = hgt[i] === -Infinity ? 0 : Math.round(((hgt[i] - lo) / (hi - lo || 1)) * 254) + 1;
await sharp(px, { raw: { width: W, height: H, channels: 1 } }).png().toFile(output);
fs.writeFileSync(output.replace(/\.png$/, ".f32"), Buffer.from(hgt.map((y) => (y === -Infinity ? lo : y)).buffer));
fs.writeFileSync(output.replace(/\.png$/, ".json"), JSON.stringify({ input, W, H, minX, maxX, minZ, maxZ, heightLo: lo, heightHi: hi, tris: tris.length / 3 }, null, 1));
console.log(JSON.stringify({ W, H, sizeX: +(maxX - minX).toFixed(2), sizeZ: +(maxZ - minZ).toFixed(2), heightLo: +lo.toFixed(2), heightHi: +hi.toFixed(2), tris: tris.length / 3 }));
