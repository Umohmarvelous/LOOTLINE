// Slim the huts: (1) interior-only stripping by a multi-view GPU visibility test (src/dev/visibility.ts): triangles
// that no outside view sees are removed, everything seen from outside is untouched; (2) bake a paint attribute
// _PAINT = (exposure AO, paint class, random, 0); (3) a distance LOD at ~28% triangles. Metres, Y up, origin at the base.
//   node tools/slim_huts.mjs [names...]      (visibility cached in work/vis_<name>.bin; delete to recompute)
import fs from "fs";
import { createServer } from "vite";
import puppeteer from "puppeteer-core";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { meshopt, quantize } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

// Paint classes: 0 mud wall, 1 thatch, 2 wood, 3 stone, 4 earth floor.
// scale: metres per model unit. eave: height fraction where the roof starts. base: stone base below this fraction.
const HUTS = {
  hut1: { scale: 8.0, eave: 0.43 },
  hut2: { scale: 7.4, eave: 0.5 },
  hut3: { scale: 7.4, eave: 0.6, frame: true },
  hut4: { scale: 8.0, eave: 0.2, base: 0.2 },
};
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(HUTS);
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

// ---- visibility (headless Chrome), cached ----
const need = names.filter((n) => !fs.existsSync(`work/vis_${n}.bin`));
if (need.length) {
  const server = await createServer({ server: { port: 5198, host: "127.0.0.1" }, logLevel: "warn" });
  await server.listen();
  const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"], protocolTimeout: 900000 });
  for (const n of need) {
    const page = await browser.newPage();
    await page.goto(`${server.resolvedUrls.local[0]}?capture&dev=visibility&model=/work/src/${n}.glb&scale=${HUTS[n].scale}&res=448`);
    await page.waitForFunction("window.__cap && window.__cap.ready", { timeout: 120000 });
    const t = Date.now();
    await page.evaluate(() => window.__cap.frame(0));
    const info = await page.evaluate(() => window.__cap.info());
    fs.writeFileSync(`work/vis_${n}.bin`, Buffer.from(info.seen, "base64"));
    console.log(`${n}: ${info.visible}/${info.triCount} triangles seen from ${info.views * 3} views (${((Date.now() - t) / 1000).toFixed(0)} s)`);
    await page.close();
  }
  await browser.close(); await server.close();
}

const report = {};
for (const name of names) {
  const cfg = HUTS[name];
  const doc = await new NodeIO().read(`work/src/${name}.glb`);
  const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const P = prim.getAttribute("POSITION").getArray(), Nn = prim.getAttribute("NORMAL").getArray();
  const I = prim.getIndices().getArray();
  const T = I.length / 3;
  const seen = new Uint16Array(new Uint8Array(fs.readFileSync(`work/vis_${name}.bin`)).buffer);
  if (seen.length !== T) throw new Error(`${name}: visibility has ${seen.length} tris, mesh has ${T}`);
  const s = cfg.scale;
  let minY = Infinity, maxY = -Infinity, cx = 0, cz = 0;
  for (let v = 0; v < P.length; v += 3) { minY = Math.min(minY, P[v + 1]); maxY = Math.max(maxY, P[v + 1]); }
  { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let v = 0; v < P.length; v += 3) { x0 = Math.min(x0, P[v]); x1 = Math.max(x1, P[v]); z0 = Math.min(z0, P[v + 2]); z1 = Math.max(z1, P[v + 2]); } cx = (x0 + x1) / 2; cz = (z0 + z1) / 2; }
  const H = (maxY - minY) * s;
  const pos = (v) => [(P[v * 3] - cx) * s, (P[v * 3 + 1] - minY) * s, (P[v * 3 + 2] - cz) * s];

  // Connected components (vertices welded by position).
  const key = (v) => `${Math.round(P[v * 3] * 2e4)},${Math.round(P[v * 3 + 1] * 2e4)},${Math.round(P[v * 3 + 2] * 2e4)}`;
  const weld = new Map(), root = new Int32Array(P.length / 3);
  for (let v = 0; v < root.length; v++) { const k = key(v); if (!weld.has(k)) weld.set(k, v); root[v] = weld.get(k); }
  const parent = new Int32Array(root.length).map((_, i) => i);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (let t = 0; t < T; t++) { const a = find(root[I[t * 3]]); for (const k of [1, 2]) { const b = find(root[I[t * 3 + k]]); if (a !== b) parent[b] = a; } }
  const comp = new Map();
  for (let t = 0; t < T; t++) {
    const c = find(root[I[t * 3]]);
    if (!comp.has(c)) comp.set(c, { tris: 0, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
    const C = comp.get(c); C.tris++;
    for (let k = 0; k < 3; k++) { const p = pos(I[t * 3 + k]); for (let a = 0; a < 3; a++) { C.min[a] = Math.min(C.min[a], p[a]); C.max[a] = Math.max(C.max[a], p[a]); } }
  }
  for (const C of comp.values()) { const d = C.max.map((v, a) => v - C.min[a]).sort((a, b) => a - b); C.thin = d[1] < 0.42 && d[2] > 2.6 * d[1]; C.d = d; }

  // Classify kept triangles.
  const keepTri = [], cls = new Uint8Array(T);
  let p90 = [...seen].filter((x) => x > 0).sort((a, b) => a - b); p90 = p90[Math.floor(p90.length * 0.9)] || 1;
  const stats = [0, 0, 0, 0, 0];
  for (let t = 0; t < T; t++) {
    if (!seen[t]) continue;
    keepTri.push(t);
    const C = comp.get(find(root[I[t * 3]]));
    const ps = [0, 1, 2].map((k) => pos(I[t * 3 + k]));
    const y = (ps[0][1] + ps[1][1] + ps[2][1]) / 3 / H;
    const ux = ps[1][0] - ps[0][0], uy = ps[1][1] - ps[0][1], uz = ps[1][2] - ps[0][2], vx = ps[2][0] - ps[0][0], vy = ps[2][1] - ps[0][1], vz = ps[2][2] - ps[0][2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.hypot(nx, ny, nz) || 1;
    const up = ny / nl;
    let c;
    if (y < 0.012 && Math.abs(up) > 0.9) c = 4;                       // ground disc / floor
    else if (C.thin) c = y > cfg.eave * 0.8 && !cfg.frame ? 1 : 2;     // sticks: straw strands at the eave, else wood
    else if (cfg.base && y < cfg.base) c = 3;                          // stone base
    else if (y >= cfg.eave) c = 1;                                     // roof
    else c = cfg.frame ? 2 : 0;                                        // walls (frame huts: wood/wattle)
    cls[t] = c; stats[c]++;
  }
  // Rebuild: split vertices by class, exposure AO per vertex.
  const vAo = new Float32Array(root.length), vN = new Float32Array(root.length);
  for (const t of keepTri) { const e = Math.min(1, Math.sqrt(seen[t] / p90)); for (let k = 0; k < 3; k++) { vAo[I[t * 3 + k]] += e; vN[I[t * 3 + k]]++; } }
  const map = new Map(), oPos = [], oNrm = [], oPaint = [], oIdx = [];
  let rnd = 12345;
  for (const t of keepTri) for (let k = 0; k < 3; k++) {
    const v = I[t * 3 + k], mk = v * 8 + cls[t];
    if (!map.has(mk)) {
      map.set(mk, oPos.length / 3);
      oPos.push(...pos(v)); oNrm.push(Nn[v * 3], Nn[v * 3 + 1], Nn[v * 3 + 2]);
      rnd = (rnd * 16807) % 2147483647;
      oPaint.push(Math.round((0.3 + 0.7 * (vAo[v] / vN[v])) * 255), cls[t] * 51, rnd & 255, 0);
    }
    oIdx.push(map.get(mk));
  }
  const pos0 = new Float32Array(oPos), idx0 = new Uint32Array(oIdx);
  // LOD1: simplify, then compact.
  const [i1raw] = MeshoptSimplifier.simplify(idx0, pos0, 3, Math.floor(idx0.length * 0.28 / 3) * 3, 0.02, []);
  const rm = new Int32Array(pos0.length / 3).fill(-1); let n1 = 0; for (const v of i1raw) if (rm[v] < 0) rm[v] = n1++;
  const p1 = new Float32Array(n1 * 3), nr1 = new Float32Array(n1 * 3), pt1 = new Uint8Array(n1 * 4);
  for (let v = 0; v < rm.length; v++) if (rm[v] >= 0) { p1.set(pos0.subarray(v * 3, v * 3 + 3), rm[v] * 3); nr1.set(oNrm.slice(v * 3, v * 3 + 3), rm[v] * 3); pt1.set(oPaint.slice(v * 4, v * 4 + 4), rm[v] * 4); }
  const i1 = Uint32Array.from(i1raw, (v) => rm[v]);

  const out = new Document(); const buf = out.createBuffer(); const scene = out.createScene(name);
  for (const [lod, p, nrm, pt, ix] of [["lod0", pos0, new Float32Array(oNrm), new Uint8Array(oPaint), idx0], ["lod1", p1, nr1, pt1, i1]]) {
    const pr = out.createPrimitive()
      .setAttribute("POSITION", out.createAccessor().setType("VEC3").setArray(p).setBuffer(buf))
      .setAttribute("NORMAL", out.createAccessor().setType("VEC3").setArray(nrm).setBuffer(buf))
      .setAttribute("_PAINT", out.createAccessor().setType("VEC4").setArray(pt).setNormalized(true).setBuffer(buf))
      .setIndices(out.createAccessor().setType("SCALAR").setArray(ix).setBuffer(buf));
    scene.addChild(out.createNode(`${name}_${lod}`).setMesh(out.createMesh(`${name}_${lod}`).addPrimitive(pr)));
  }
  await out.transform(quantize({ quantizePosition: 14, quantizeNormal: 8 }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  fs.mkdirSync("public/assets/models", { recursive: true });
  await io.write(`public/assets/models/${name}.glb`, out);
  report[name] = { before: T, lod0: idx0.length / 3, removed: T - keepTri.length, lod1: i1.length / 3, height_m: +H.toFixed(2), classes: { mud: stats[0], thatch: stats[1], wood: stats[2], stone: stats[3], floor: stats[4] }, components: comp.size, thinComponents: [...comp.values()].filter((c) => c.thin).length, kb: Math.round(fs.statSync(`public/assets/models/${name}.glb`).size / 1e3) };
  console.log(name, JSON.stringify(report[name]));
}
fs.writeFileSync("work/huts_report.json", JSON.stringify(report, null, 1));
