// Merge the terrains into one heightfield for the map, following src/world/layout.json.
//   base       = 3D Desert Terrain (crop, scaled)       → natural relief, river valley, ridges
//   royal      = terrain.glb (rolling hills)           → the raised Royal district in the north
//   shaped     = flat village, carved river, mountain rim, flat pads under every building
// Writes work/map.f32 (grid×grid heights, row-major, north row first), work/map.json and work/map_top.png.
import fs from "fs";
import sharp from "sharp";

const L = JSON.parse(fs.readFileSync("src/world/layout.json"));
const D = JSON.parse(fs.readFileSync("work/desert_h.json"));
const DH = new Float32Array(fs.readFileSync("work/desert_h.f32").buffer.slice(0));
const T = JSON.parse(fs.readFileSync("work/terrainglb_h.json"));
const TH = new Float32Array(fs.readFileSync("work/terrainglb_h.f32").buffer.slice(0));

const S = L.mapSize, G = L.grid, half = S / 2, step = S / (G - 1);
const mpp = (D.maxX - D.minX) / (D.W - 1);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

function bilinear(arr, W, H, x, z) {
  x = Math.min(W - 1.001, Math.max(0, x)); z = Math.min(H - 1.001, Math.max(0, z));
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0;
  const a = arr[z0 * W + x0], b = arr[z0 * W + x0 + 1], c = arr[(z0 + 1) * W + x0], d = arr[(z0 + 1) * W + x0 + 1];
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}
// Desert sample at world (x,z) metres.
const [ccx, ccz] = L.source.cropCenterPx, k = L.source.scale;
const desert = (x, z) => bilinear(DH, D.W, D.H, ccx + x / k / mpp, ccz + z / k / mpp);
// Village reference height = median of the desert under the village.
const ring = []; for (let a = 0; a < 64; a++) for (const r of [0, 30, 60, 90]) ring.push(desert(Math.cos(a) * r, Math.sin(a) * r));
ring.sort((a, b) => a - b); const ref = ring[ring.length >> 1];
// terrain.glb hills, normalised 0..1, mapped onto the royal ellipse.
const RP = L.royalPlateau;
const royalHills = (x, z) => {
  const u = (x - RP.center[0]) / (RP.radii[0] * 2) + 0.5, v = (z - RP.center[1]) / (RP.radii[1] * 2) + 0.5;
  return (bilinear(TH, T.W, T.H, u * (T.W - 1), v * (T.H - 1)) - T.heightLo) / (T.heightHi - T.heightLo);
};
const R = L.river;
const riverX = (z) => R.x + Math.sin((z / R.wavelength) * Math.PI * 2) * R.meander;

const pads = L.buildings.map((b) => ({ x: b.pos[0], z: b.pos[1], r: b.size * 0.75 + 3 }));
pads.push({ x: L.deepWell[0], z: L.deepWell[1], r: 6 }, { x: L.acacia[0], z: L.acacia[1], r: 9 });

function height(x, z) {
  let h = (desert(x, z) - ref) * k * (L.source.relief ?? 1); // natural relief, metres (softened)
  const r = Math.hypot(x, z);
  // 1. Mountains rise at the square edge, keeping the desert's crags.
  const edge = Math.max(Math.abs(x), Math.abs(z));
  const m = smooth(L.mountains.start, L.mountains.full, edge);
  h = h * (1 + m * (L.mountains.crag - 1)) + m * L.mountains.rise;
  // 2. Village flattens toward 0 with a gentle swell.
  const v = 1 - smooth(L.village.flatRadius, L.village.blendTo, r);
  h = lerp(h, 0.25 * Math.sin(x * 0.05) * Math.cos(z * 0.045), v * 0.96);
  // 3. Royal plateau in the north: raised, with terrain.glb's rolling hills on its rim.
  const e = Math.hypot((x - RP.center[0]) / RP.radii[0], (z - RP.center[1]) / RP.radii[1]);
  const p = 1 - smooth(0.75, 1.25, e);
  h += p * (RP.raise + royalHills(x, z) * RP.hillsHeight * smooth(0.45, 0.95, e));
  // 4. River: a meandering channel on the west edge, muddy banks.
  const dx = Math.abs(x - riverX(z));
  const ch = 1 - smooth(R.width / 2, R.width / 2 + R.bank, dx);
  h = lerp(h, R.bed + smooth(0, R.width / 2, dx) * 1.2, ch);
  // 5. Flat pads under buildings, the well and the acacia.
  for (const pd of pads) {
    const w = 1 - smooth(pd.r, pd.r + 6, Math.hypot(x - pd.x, z - pd.z));
    if (w > 0) h = lerp(h, padHeight(pd), w);
  }
  return h;
}
const padCache = new Map();
function padHeight(pd) {
  const key = pd.x + "," + pd.z;
  if (!padCache.has(key)) { const saved = pads.splice(0); let s = 0; for (let a = 0; a < 8; a++) s += height(pd.x + Math.cos(a) * pd.r * 0.5, pd.z + Math.sin(a) * pd.r * 0.5); pads.push(...saved); padCache.set(key, s / 8); }
  return padCache.get(key);
}

const hf = new Float32Array(G * G);
for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) hf[j * G + i] = height(-half + i * step, -half + j * step);
let lo = Infinity, hi = -Infinity; for (const y of hf) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
fs.writeFileSync("work/map.f32", Buffer.from(hf.buffer));
const tris = (G - 1) * (G - 1) * 2;
fs.writeFileSync("work/map.json", JSON.stringify({ size: S, grid: G, step, lo, hi, tris, desertRef: ref }, null, 1));
console.log(JSON.stringify({ grid: G, step: +step.toFixed(2), tris, lo: +lo.toFixed(1), hi: +hi.toFixed(1) }));

// ---------- Top-down proposal image ----------
const P = 1024, img = Buffer.alloc(P * P * 3);
const toPx = (x) => ((x + half) / S) * P;
for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
  const x = -half + (i / (P - 1)) * S, z = -half + (j / (P - 1)) * S;
  const gx = ((x + half) / S) * (G - 1), gz = ((z + half) / S) * (G - 1);
  const h = bilinear(hf, G, G, gx, gz);
  const hx = bilinear(hf, G, G, gx + 0.5, gz) - bilinear(hf, G, G, gx - 0.5, gz);
  const hz = bilinear(hf, G, G, gx, gz + 0.5) - bilinear(hf, G, G, gx, gz - 0.5);
  const shade = Math.max(0.35, Math.min(1.25, 0.85 - (hx + hz) / step * 0.9));
  let c;
  if (h < R.water) c = [92, 70, 44];                      // muddy water
  else if (h > 14) c = [150 + Math.min(40, h * 0.3), 128 + Math.min(30, h * 0.2), 106];   // warm grey-brown hills
  else { const g = 1 - smooth(70, 160, Math.hypot(x, z)); c = [lerp(196, 166, g), lerp(150, 90, g), lerp(80, 46, g)]; } // gold grass outside, red earth inside
  const o = (j * P + i) * 3; img[o] = Math.min(255, c[0] * shade); img[o + 1] = Math.min(255, c[1] * shade); img[o + 2] = Math.min(255, c[2] * shade);
}
// Overlay: streets, buildings, line path, landmarks, labels.
const byId = Object.fromEntries(L.buildings.map((b) => [b.id, b.pos]));
byId.acacia = L.acacia; byId.well = L.deepWell;
const col = { royal: "#f5c542", elder: "#8fd0ff", priest: "#c59bff", common: "#e9dcc3", opening: "#ff7a45" };
let svg = `<svg width="${P}" height="${P}" xmlns="http://www.w3.org/2000/svg" font-family="Helvetica" font-weight="700">`;
svg += `<circle cx="${toPx(0)}" cy="${toPx(0)}" r="${(L.streets.ring / S) * P}" fill="none" stroke="#6b3f22" stroke-width="${(L.streets.width / S) * P}" opacity="0.8"/>`;
for (const [dx, dz] of L.streets.radials) { const n = Math.hypot(dx, dz); svg += `<line x1="${toPx(0)}" y1="${toPx(0)}" x2="${toPx((dx / n) * 135)}" y2="${toPx((dz / n) * 135)}" stroke="#6b3f22" stroke-width="${(L.streets.width / S) * P}" opacity="0.8"/>`; }
const pts = L.linePath.map((id) => byId[id]).filter(Boolean).map(([x, z]) => `${toPx(x).toFixed(1)},${toPx(z).toFixed(1)}`).join(" ");
svg += `<polyline points="${pts}" fill="none" stroke="#ffd54a" stroke-width="3" stroke-dasharray="10 6" opacity="0.95"/>`;
for (const b of L.buildings) { const s = (b.size / S) * P; svg += `<rect x="${toPx(b.pos[0]) - s / 2}" y="${toPx(b.pos[1]) - s / 2}" width="${s}" height="${s}" rx="2" fill="${col[b.type]}" stroke="#2a1a0e" stroke-width="2"/><text x="${toPx(b.pos[0])}" y="${toPx(b.pos[1]) - s / 2 - 4}" font-size="13" fill="#fff" text-anchor="middle" stroke="#000" stroke-width="3" paint-order="stroke">${b.id}</text>`; }
const mark = (pos, label, color, r = 9) => `<circle cx="${toPx(pos[0])}" cy="${toPx(pos[1])}" r="${r}" fill="${color}" stroke="#000" stroke-width="2"/><text x="${toPx(pos[0]) + 12}" y="${toPx(pos[1]) + 5}" font-size="16" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">${label}</text>`;
svg += mark(L.acacia, "ACACIA TREE", "#3f7a1f", 12) + mark(L.deepWell, "DEEP WELL", "#2b6cb0", 10) + mark(L.ajireHut, "AJIRE'S HUT (start)", "#ff7a45", 7);
for (const p of L.props) if (p.kind === "shrine" || p.kind === "market" || p.kind === "baobab") svg += mark(p.pos, p.kind.toUpperCase(), p.kind === "baobab" ? "#5a7d2a" : "#b98a4a", 6);
for (const o of L.obelisks) svg += mark(o, "OBELISK", "#6b21a8", 7);
const lab = (x, z, t, s = 26) => `<text x="${toPx(x)}" y="${toPx(z)}" font-size="${s}" fill="#fff" text-anchor="middle" stroke="#000" stroke-width="4" paint-order="stroke" opacity="0.9">${t}</text>`;
svg += lab(0, -160, "ROYAL DISTRICT (raised)") + lab(150, 70, "ELDER / PRIEST", 22) + lab(-20, 150, "COMMON + MARKET", 22) + lab(-220, -20, "RIVER", 22) + lab(0, -270, "MOUNTAINS", 22) + lab(240, 0, "HILLS", 20);
svg += `<text x="20" y="${P - 20}" font-size="16" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">N ↑ · 600 m × 600 m · ${tris} terrain triangles · yellow dashes = the Line path</text></svg>`;
await sharp(img, { raw: { width: P, height: P, channels: 3 } }).composite([{ input: Buffer.from(svg) }]).png().toFile("work/map_top.png");
