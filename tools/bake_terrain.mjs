// Terrain Phase 2 bake. From the shared height function (tools/lib/heightfield.mjs, layout from src/world/layout.json):
//   1. a 1201² high-res surface (0.5 m), simplified with meshoptimizer to ≤ 23k triangles (the ground mesh);
//   2. a world-space normal + AO map baked from the high-res surface (the detail the simplified mesh drops);
//   3. a splat map: village earth (base), savanna soil, river mud, rock, streets;
//   4. one height collider rasterised from the simplified mesh itself (so feet match the picture);
//   5. the mountain ring (stitched to the ground border) and the river ribbon.
// Out: public/assets/terrain/{terrain.glb, macro.ktx2, splat.ktx2, height.bin, terrain.json}, work/terrain_hires.glb.
import fs from "fs";
import sharp from "sharp";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { meshopt, quantize } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { makeTerrain, smooth, lerp, fbm, ridged, noise } from "./lib/heightfield.mjs";
import { toKTX2 } from "./lib/ktx2.mjs";

const L = JSON.parse(fs.readFileSync("src/world/layout.json", "utf8"));
const TER = makeTerrain(L);
const S = L.mapSize, half = S / 2;
const TARGET_TRIS = 23000; // 15 Dec: ground 23k + mountains ~4.5k + river ~1.4k ≤ 30k (BRIEF §12, owner: budgets non-negotiable)
const OUT = "public/assets/terrain";
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

// ---------- 1. high-res surface ----------
const N = 1201, st = S / (N - 1);
const H = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = TER.height(-half + i * st, -half + j * st);
const Hs = (x, z) => { // bilinear sample of the high-res surface at world x,z
  const gx = Math.min(N - 1.0001, Math.max(0, (x + half) / st)), gz = Math.min(N - 1.0001, Math.max(0, (z + half) / st));
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, o = j * N + i;
  return lerp(lerp(H[o], H[o + 1], fx), lerp(H[o + N], H[o + N + 1], fx), fz);
};
let lo = Infinity, hi = -Infinity; for (const y of H) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
log(`high-res ${N}² = ${(N - 1) * (N - 1) * 2} tris, heights ${lo.toFixed(1)}..${hi.toFixed(1)} m`);

const pos = new Float32Array(N * N * 3);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; pos[k * 3] = -half + i * st; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = -half + j * st; }
const idx = new Uint32Array((N - 1) * (N - 1) * 6);
{ let n = 0; for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d; } }

// Hi-res "before" mesh for the comparison render (not shipped).
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
async function writeGlb(path, meshes, compress = true) {
  const doc = new Document();
  const buf = doc.createBuffer();
  const scene = doc.createScene("terrain");
  for (const m of meshes) {
    const prim = doc.createPrimitive().setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(m.pos).setBuffer(buf)).setIndices(doc.createAccessor().setType("SCALAR").setArray(m.idx).setBuffer(buf));
    if (m.nrm) prim.setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(m.nrm).setBuffer(buf));
    if (m.uv) prim.setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(m.uv).setBuffer(buf));
    scene.addChild(doc.createNode(m.name).setMesh(doc.createMesh(m.name).addPrimitive(prim)));
  }
  if (compress) await doc.transform(quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 16 }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  else doc.createExtension(KHRMeshQuantization);
  await new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder }).write(path, doc);
}
function vertexNormals(p, ix) {
  const n = new Float32Array(p.length);
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) { n[v] += nx; n[v + 1] += ny; n[v + 2] += nz; }
  }
  for (let v = 0; v < n.length; v += 3) { const l = Math.hypot(n[v], n[v + 1], n[v + 2]) || 1; n[v] /= l; n[v + 1] /= l; n[v + 2] /= l; }
  // glTF wants CCW front faces with outward normals; ours face up (+Y): flip if the sum points down.
  return n;
}
fs.mkdirSync("work", { recursive: true });
await writeGlb("work/terrain_hires.glb", [{ name: "ground_hires", pos, idx, nrm: vertexNormals(pos, idx) }], false);
log("wrote work/terrain_hires.glb");

// ---------- 2. simplify ----------
const [sIdx, relErr] = MeshoptSimplifier.simplify(idx, pos, 3, TARGET_TRIS * 3, 1.0, []);
const scale = MeshoptSimplifier.getScale(pos, 3);
const remap = new Int32Array(N * N).fill(-1);
let nv = 0; for (const v of sIdx) if (remap[v] < 0) remap[v] = nv++;
const gPos = new Float32Array(nv * 3);
for (let v = 0; v < N * N; v++) if (remap[v] >= 0) gPos.set(pos.subarray(v * 3, v * 3 + 3), remap[v] * 3);
const gIdx = new Uint32Array(sIdx.length); for (let i = 0; i < sIdx.length; i++) gIdx[i] = remap[sIdx[i]];
log(`simplified: ${gIdx.length / 3} tris, ${nv} verts, error ${(relErr * scale).toFixed(2)} m`);

// ---------- 3. collider: rasterise the simplified mesh at 1 m ----------
const C = 601, cs = S / (C - 1);
const col = new Float32Array(C * C).fill(NaN);
for (let t = 0; t < gIdx.length; t += 3) {
  const P = [gIdx[t], gIdx[t + 1], gIdx[t + 2]].map((v) => [(gPos[v * 3] + half) / cs, gPos[v * 3 + 1], (gPos[v * 3 + 2] + half) / cs]);
  const [a, b, c] = P;
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(C - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  const z0 = Math.max(0, Math.floor(Math.min(a[2], b[2], c[2]))), z1 = Math.min(C - 1, Math.ceil(Math.max(a[2], b[2], c[2])));
  const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
  if (Math.abs(d) < 1e-12) continue;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, l3 = 1 - l1 - l2;
    if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
    col[z * C + x] = l1 * a[1] + l2 * b[1] + l3 * c[1];
  }
}
let holes = 0; for (let i = 0; i < col.length; i++) if (Number.isNaN(col[i])) { holes++; col[i] = Hs(-half + (i % C) * cs, -half + Math.floor(i / C) * cs); }
let errVillage = 0, errAll = 0;
for (let j = 0; j < C; j += 2) for (let i = 0; i < C; i += 2) {
  const x = -half + i * cs, z = -half + j * cs, e = Math.abs(col[j * C + i] - Hs(x, z));
  errAll = Math.max(errAll, e); if (Math.hypot(x, z) < 150) errVillage = Math.max(errVillage, e);
}
let cLo = Infinity, cHi = -Infinity; for (const y of col) { cLo = Math.min(cLo, y); cHi = Math.max(cHi, y); }
const q = new Uint16Array(C * C); for (let i = 0; i < q.length; i++) q[i] = Math.round(((col[i] - cLo) / (cHi - cLo)) * 65535);
fs.writeFileSync(`${OUT}/height.bin`, Buffer.from(q.buffer));
log(`collider ${C}² (1 m), holes filled ${holes}; mesh vs high-res: max ${errAll.toFixed(2)} m overall, ${errVillage.toFixed(2)} m inside 150 m`);

// ---------- 4. macro normal + AO (from the high-res surface) ----------
const MAPS = !process.argv.includes("--meshes");
const M = 1024, ms = S / M; // macro and splat map size (shared by sections 4 and 5)
if (MAPS) {
const macro = Buffer.alloc(M * M * 4);
const dirs = [...Array(12).keys()].map((i) => [Math.cos((i / 12) * Math.PI * 2), Math.sin((i / 12) * Math.PI * 2)]);
const steps = [0.7, 1.5, 3, 5, 8, 12, 18, 26, 36];
for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
  const x = -half + (i + 0.5) * ms, z = -half + (j + 0.5) * ms, h0 = Hs(x, z), e = 0.5;
  let nx = -(Hs(x + e, z) - Hs(x - e, z)) / (2 * e), nz = -(Hs(x, z + e) - Hs(x, z - e)) / (2 * e), ny = 1;
  const l = Math.hypot(nx, ny, nz); nx /= l; nz /= l;
  let occ = 0;
  for (const [dx, dz] of dirs) { let m = 0; for (const s of steps) m = Math.max(m, (Hs(x + dx * s, z + dz * s) - h0 - 0.05) / s); occ += Math.sin(Math.atan(m)); }
  const ao = Math.max(0, Math.min(1, 1 - (occ / dirs.length) * 1.35));
  const o = (j * M + i) * 4;
  macro[o] = Math.round((nx * 0.5 + 0.5) * 255); macro[o + 1] = Math.round((nz * 0.5 + 0.5) * 255); macro[o + 2] = Math.round(ao * 255); macro[o + 3] = 255;
}
const macroPng = await sharp(macro, { raw: { width: M, height: M, channels: 4 } }).png().toBuffer();
fs.writeFileSync("work/macro.png", macroPng);
fs.writeFileSync(`${OUT}/macro.ktx2`, await toKTX2(macroPng, { srgb: false, normal: true, rdo: 0.4 }));
log("macro normal + AO baked");
}

// ---------- 5. splat: R savanna soil, G river mud, B rock, A streets; base = village earth ----------
if (MAPS) {
const radials = L.streets.radials.map(([dx, dz]) => { const n = Math.hypot(dx, dz); return [dx / n, dz / n]; });
const segDist = (px, pz, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz))); return Math.hypot(px - ax - vx * t, pz - az - vz * t); };
const homes = [...L.buildings, ...(L.street?.huts ?? [])].map((b) => ({ x: b.pos[0], z: b.pos[1], r: b.size * 0.75 + 2.5 }));
const splat = Buffer.alloc(M * M * 4);
for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
  const x = -half + (i + 0.5) * ms, z = -half + (j + 0.5) * ms, r = Math.hypot(x, z), h = Hs(x, z);
  const sx = (Hs(x + 1, z) - Hs(x - 1, z)) / 2, sz = (Hs(x, z + 1) - Hs(x, z - 1)) / 2, slope = Math.hypot(sx, sz);
  const n1 = fbm(x / 23, z / 23, 3), n2 = fbm(x / 7 + 40, z / 7 - 13, 2);
  // Savanna soil outside the village, ragged edge.
  let sav = smooth(96, 150, r + n1 * 26);
  // Mud: river banks and low wet ground.
  const dr = Math.abs(x - TER.riverX(z));
  let mud = (1 - smooth(L.river.width / 2 + 4, L.river.width / 2 + L.river.bank + 10, dr + n1 * 6)) + smooth(-1.2, -2.8, h) * 0.8;
  mud = Math.min(1, mud);
  // Rock: steep ground and high crags.
  let rock = smooth(0.42, 0.75, slope + n2 * 0.12) + smooth(22, 48, h + n1 * 10) * 0.85;
  rock = Math.min(1, rock);
  // Streets: ring road and radials, packed dirt aprons in front of homes.
  let road = 0;
  if (r < 145) {
    const w = L.streets.width / 2 + 0.6 + n2 * 0.5;
    road = 1 - smooth(w - 0.7, w + 0.9, Math.abs(r - L.streets.ring));
    for (const [dx, dz] of radials) road = Math.max(road, 1 - smooth(w - 0.7, w + 0.9, segDist(x, z, 0, 0, dx * 138, dz * 138)));
    road *= 1 - smooth(128, 145, r);
  }
  // The Waking Street (Phase 4): the side street at Ajire's hut, a little wider where the mission starts.
  if (L.street) road = Math.max(road, 1 - smooth(L.streets.width / 2 + 0.2, L.streets.width / 2 + 1.9, segDist(x, z, ...L.street.from, ...L.street.to) + n2 * 0.6));
  for (const hm of homes) road = Math.max(road, (1 - smooth(hm.r * 0.75, hm.r + 1.5, Math.hypot(x - hm.x, z - hm.z) + n2 * 1.2)) * 0.55);
  road = Math.max(road, (1 - smooth(6, 10, Math.hypot(x - L.acacia[0], z - L.acacia[1]) + n2)) * 0.5);
  // Layer order: base → savanna → mud → road → rock (later layers cover earlier ones).
  const w = [sav, mud, rock, road];
  let rem = 1; const out = [0, 0, 0, 0];
  for (const k of [2, 3, 1, 0]) { out[k] = w[k] * rem; rem -= out[k]; }
  const o = (j * M + i) * 4;
  splat[o] = Math.round(out[0] * 255); splat[o + 1] = Math.round(out[1] * 255); splat[o + 2] = Math.round(out[2] * 255); splat[o + 3] = Math.round(out[3] * 255);
}
const splatPng = await sharp(splat, { raw: { width: M, height: M, channels: 4 } }).png().toBuffer();
fs.writeFileSync("work/splat.png", splatPng);
fs.writeFileSync(`${OUT}/splat.ktx2`, await toKTX2(splatPng, { srgb: false, rdo: 0.6 }));
log("splat baked");
}

// ---------- 6. mountain ring, stitched to the ground border ----------
// Border loop of the simplified ground, ordered by the perimeter parameter (clockwise from the NW corner).
const perim = (x, z) => { // 0..4 around the square
  if (Math.abs(z + half) < 1e-3) return (x + half) / S;            // north edge, west→east
  if (Math.abs(x - half) < 1e-3) return 1 + (z + half) / S;        // east edge, north→south
  if (Math.abs(z - half) < 1e-3) return 2 + (half - x) / S;        // south edge, east→west
  return 3 + (half - z) / S;                                       // west edge, south→north
};
const border = [];
for (let v = 0; v < nv; v++) { const x = gPos[v * 3], z = gPos[v * 3 + 2]; if (Math.abs(Math.abs(x) - half) < 1e-3 || Math.abs(Math.abs(z) - half) < 1e-3) border.push({ v, t: perim(x, z), x, y: gPos[v * 3 + 1], z }); }
border.sort((a, b) => a.t - b.t);
const squareAt = (t, s) => { const u = t % 1, e = Math.floor(t) % 4; return e === 0 ? [-s + 2 * s * u, -s] : e === 1 ? [s, -s + 2 * s * u] : e === 2 ? [s - 2 * s * u, s] : [-s, s - 2 * s * u]; };
// Mesas and spires on the horizon (BRIEF §10 locked look: dark silhouetted cliffs and mesas, "The return of IFE").
// [azimuth° from north, distance m, top radius m, cliff width m, top height m]; the sunset side (NW) gets the most.
// The sun sets at bearing SUNSET (src/world/sky.ts): tall mesas stand either side of it and the horizon under the sun
// is a low, hazy plain, so the disc stays in view from the village (targets F1–F4).
const SUNSET = 318;
const MESAS = [[296, 760, 95, 38, 120], [302, 1100, 160, 50, 175], [338, 820, 70, 30, 105], [284, 1250, 210, 60, 205],
  [350, 1350, 130, 45, 190], [12, 980, 120, 45, 150], [205, 1100, 150, 50, 160], [118, 950, 100, 40, 135], [250, 1500, 260, 70, 230]];
const SPIRES = [[293, 1450, 120, 300], [334, 1600, 100, 265], [60, 1350, 130, 240], [235, 1400, 140, 280]];
const pol = (az, d) => [Math.sin((az * Math.PI) / 180) * d, -Math.cos((az * Math.PI) / 180) * d];
// Realism pass (14 Dec): the horizon landmarks are the granite inselbergs of the West African savanna (bornhardt domes
// such as Zuma Rock or the Idanre Hills, and castellated tors), not flat-topped mesas: steep-sided domes with
// exfoliation sheets and weathering grooves; the "spires" become tall tors of stacked blocks.
const landmarks = (x, z) => {
  let y = 0;
  for (const [az, d, R, w, h] of MESAS) {
    const [mx, mz] = pol(az, d), rr = R + w, dd = (Math.hypot(x - mx, z - mz) + noise(x / 70, z / 70) * w * 0.5) / rr;
    if (dd >= 1.25) continue;
    const dome = Math.pow(Math.max(0, 1 - dd * dd), 0.62);                      // bornhardt profile: steep flanks, rounded top
    const sheets = Math.floor(dome * 7 + noise(x / 90, z / 90) * 0.6) / 7;      // exfoliation steps
    const grooves = ridged(Math.atan2(z - mz, x - mx) * 9, dome * 3, 2) * 0.05;   // vertical weathering grooves
    y = Math.max(y, h * (dome * 0.8 + sheets * 0.2) * (1 - grooves) + (h * 0.12) * (1 - smooth(1.0, 1.25, dd)));
  }
  for (const [az, d, R, h] of SPIRES) {
    const [mx, mz] = pol(az, d), dd = Math.hypot(x - mx, z - mz) / R;
    if (dd >= 1) continue;
    const blocks = Math.floor(ridged(x / 35, z / 35, 2) * 4) / 4;              // stacked joint blocks of a tor
    y = Math.max(y, h * Math.pow(1 - dd, 0.9) * (0.7 + 0.3 * blocks));
  }
  return y;
};
const far = (x, z) => { // backdrop mountains beyond the map: big ridges with the river valley carried through
  const r = Math.max(Math.abs(x), Math.abs(z));
  const big = ridged(x / 520, z / 520, 4) * 150 + fbm(x / 190, z / 190, 4) * 35 + ridged(x / 110, z / 110, 3) * 14;
  let y = Math.max(lerp(50, big, smooth(380, 1200, r)) + smooth(300, 700, r) * 20, landmarks(x, z) * smooth(450, 650, r));
  // Rock detail (realism pass, 14 Dec, the owner: "mountains are not entirely smooth"): broken ridges and knobs of
  // weathered granite at 70 m and 23 m, growing in from the map's rim.
  y += smooth(330, 620, r) * (Math.max(0, ridged(x / 70, z / 70, 3) - 0.25) * 16 + fbm(x / 23, z / 23, 3) * 4.5) * smooth(10, 60, y);
  // Low ground toward the sunset: within ±8° of its bearing everything beyond the map's own rim drops to about a fifth,
  // easing back by ±20°, so the sun stays in view over the rim (about 4–5° up from the village).
  const dAz = Math.abs(((((Math.atan2(x, -z) * 180) / Math.PI - SUNSET) % 360) + 540) % 360 - 180);
  y *= lerp(lerp(0.2, 1, smooth(8, 20, dAz + noise(x / 300, z / 300) * 3)), 1, 1 - smooth(305, 340, r));
  const dr = Math.abs(x - TER.riverX(z));
  y = lerp(y, -3 + smooth(300, 1600, r) * 12, (1 - smooth(18, 90 + r * 0.06, dr)) * 0.92);
  return y;
};
const rings = [half, 312, 326, 342, 360, 382, 408, 438, 474, 516, 566, 626, 696, 776, 866, 966, 1080, 1210, 1360, 1530, 1750, 2100];
const RN = 960;
const mPos = [], mIdx = [];
for (const b of border) mPos.push(b.x, b.y, b.z);
const ringStart = [0];
for (let k = 1; k < rings.length; k++) {
  ringStart.push(mPos.length / 3);
  for (let i = 0; i < RN; i++) {
    const t = (i / RN) * 4, [x, z] = squareAt(t, rings[k]);
    const blend = smooth(half, 380, rings[k]);
    const [bx, bz] = squareAt(t, half);
    const edgeH = TER.height(bx, bz); // continue the rim, then hand over to the backdrop
    mPos.push(x, lerp(edgeH + (rings[k] - half) * 0.45, far(x, z), blend), z);
  }
}
// Zipper between ring 0 (border loop, variable count) and ring 1; regular quads outward.
{
  const n0 = border.length, a0 = 0, b0 = ringStart[1];
  let i = 0, j = 0;
  const tA = (i) => border[i % n0].t + (i >= n0 ? 4 : 0), tB = (j) => (j / RN) * 4;
  while (i < n0 || j < RN) {
    const ai = a0 + (i % n0), aj = b0 + (j % RN);
    if (j >= RN || (i < n0 && tA(i + 1) <= tB(j + 1))) { mIdx.push(ai, a0 + ((i + 1) % n0), aj); i++; }
    else { mIdx.push(ai, b0 + ((j + 1) % RN), aj); j++; }
  }
  for (let k = 1; k < rings.length - 1; k++) for (let i2 = 0; i2 < RN; i2++) {
    const a = ringStart[k] + i2, b = ringStart[k] + ((i2 + 1) % RN), c = ringStart[k + 1] + i2, d = ringStart[k + 1] + ((i2 + 1) % RN);
    mIdx.push(a, b, c, b, d, c);
  }
}
let mP = new Float32Array(mPos), mI = new Uint32Array(mIdx);
{ // 15 Dec (draw budget): simplify the ring to ~4.5k triangles, both boundary loops locked (the inner one is stitched).
  const [sI] = MeshoptSimplifier.simplify(mI, mP, 3, 4500 * 3, 0.05, ["LockBorder"]);
  const used = new Map(); const np = [];
  const ni = new Uint32Array(sI.length);
  for (let k = 0; k < sI.length; k++) { const v = sI[k]; if (!used.has(v)) { used.set(v, np.length / 3); np.push(mP[v * 3], mP[v * 3 + 1], mP[v * 3 + 2]); } ni[k] = used.get(v); }
  mP = new Float32Array(np); mI = ni;
}
// Make every triangle face up (+Y).
for (let t = 0; t < mI.length; t += 3) {
  const a = mI[t] * 3, b = mI[t + 1] * 3, c = mI[t + 2] * 3;
  const ny = (mP[b + 2] - mP[a + 2]) * (mP[c] - mP[a]) - (mP[b] - mP[a]) * (mP[c + 2] - mP[a + 2]);
  if (ny < 0) { const s = mI[t + 1]; mI[t + 1] = mI[t + 2]; mI[t + 2] = s; }
}
log(`mountain ring: ${mI.length / 3} tris, border loop ${border.length} verts`);

// ---------- 7. river ribbon ----------
const RW = 46, RA = 5, zMin = -1400, zMax = 1400, RS = 16; // 15 Dec: coarser ribbon (draw budget)
const rPos = [], rUv = [], rIdx = [];
const rows = Math.round((zMax - zMin) / RS) + 1;
for (let r = 0; r < rows; r++) {
  const z = zMin + r * RS, cx = TER.riverX(z), dzx = (TER.riverX(z + 1) - TER.riverX(z - 1)) / 2, nl = Math.hypot(1, dzx);
  const width = RW * (1 + smooth(300, 900, Math.abs(z)) * 1.4);
  for (let a = 0; a < RA; a++) {
    const u = a / (RA - 1) - 0.5, off = u * width;
    rPos.push(cx + off / nl, L.river.water, z - (off * dzx) / nl);
    rUv.push(u + 0.5, z);
  }
}
for (let r = 0; r < rows - 1; r++) for (let a = 0; a < RA - 1; a++) { const p = r * RA + a, q2 = p + RA; rIdx.push(p, q2, p + 1, p + 1, q2, q2 + 1); }
const rvP = new Float32Array(rPos), rvI = new Uint32Array(rIdx);
for (let t = 0; t < rvI.length; t += 3) {
  const a = rvI[t] * 3, b = rvI[t + 1] * 3, c = rvI[t + 2] * 3;
  const ny = (rvP[b + 2] - rvP[a + 2]) * (rvP[c] - rvP[a]) - (rvP[b] - rvP[a]) * (rvP[c + 2] - rvP[a + 2]);
  if (ny < 0) { const s = rvI[t + 1]; rvI[t + 1] = rvI[t + 2]; rvI[t + 2] = s; }
}
// Ground faces up too.
for (let t = 0; t < gIdx.length; t += 3) {
  const a = gIdx[t] * 3, b = gIdx[t + 1] * 3, c = gIdx[t + 2] * 3;
  const ny = (gPos[b + 2] - gPos[a + 2]) * (gPos[c] - gPos[a]) - (gPos[b] - gPos[a]) * (gPos[c + 2] - gPos[a + 2]);
  if (ny < 0) { const s = gIdx[t + 1]; gIdx[t + 1] = gIdx[t + 2]; gIdx[t + 2] = s; }
}
log(`river ribbon: ${rvI.length / 3} tris`);

await writeGlb(`${OUT}/terrain.glb`, [
  { name: "ground", pos: gPos, idx: gIdx, nrm: vertexNormals(gPos, gIdx) },
  { name: "mountains", pos: mP, idx: mI, nrm: vertexNormals(mP, mI) },
  { name: "river", pos: rvP, idx: rvI, nrm: new Float32Array(rvP.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), uv: new Float32Array(rUv) },
]);
const meta = {
  size: S, collider: { grid: C, step: cs, lo: cLo, hi: cHi, file: "height.bin", format: "uint16" },
  water: L.river.water, macro: "macro.ktx2", splat: "splat.ktx2",
  knolls: TER.knolls.map((k) => ({ x: k.x, z: k.z, r: +k.r.toFixed(1), h: +k.h.toFixed(2) })), // village hills (rock outcrops sit on them)
  tris: { ground: gIdx.length / 3, mountains: mI.length / 3, river: rvI.length / 3, highres: (N - 1) * (N - 1) * 2 },
  error_m: { simplifier: +(relErr * scale).toFixed(3), maxOverall: +errAll.toFixed(3), maxVillage: +errVillage.toFixed(3) },
  bytes: { glb: fs.statSync(`${OUT}/terrain.glb`).size, macro: fs.statSync(`${OUT}/macro.ktx2`).size, splat: fs.statSync(`${OUT}/splat.ktx2`).size, height: fs.statSync(`${OUT}/height.bin`).size },
};
fs.writeFileSync(`${OUT}/terrain.json`, JSON.stringify(meta, null, 1));
log(JSON.stringify(meta));
