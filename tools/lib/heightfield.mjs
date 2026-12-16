// The map's height function, shared by the bake tools. Approved Phase 1 shape (tools/terrain.mjs, 14 Dec) plus
// fine crag detail in the hills and mountains only (village, river and pads stay as approved).
// World: metres, +X east, -Z north, origin at the Acacia Tree.
import fs from "fs";

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

export function bilinear(arr, W, H, x, z) {
  x = Math.min(W - 1.001, Math.max(0, x)); z = Math.min(H - 1.001, Math.max(0, z));
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0;
  const a = arr[z0 * W + x0], b = arr[z0 * W + x0 + 1], c = arr[(z0 + 1) * W + x0], d = arr[(z0 + 1) * W + x0 + 1];
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}

// Seeded 2D gradient noise in [-1, 1].
const perm = new Uint8Array(512);
{ let s = 1337; const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
const grad = (h, x, z) => { const a = (h / 256) * Math.PI * 2; return Math.cos(a) * x + Math.sin(a) * z; };
export function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = zf * zf * zf * (zf * (zf * 6 - 15) + 10);
  const X = xi & 255, Z = zi & 255;
  const aa = perm[perm[X] + Z], ab = perm[perm[X] + Z + 1], ba = perm[perm[X + 1] + Z], bb = perm[perm[X + 1] + Z + 1];
  return lerp(lerp(grad(aa, xf, zf), grad(ba, xf - 1, zf), u), lerp(grad(ab, xf, zf - 1), grad(bb, xf - 1, zf - 1), u), v) * 1.41;
}
export function fbm(x, z, oct = 4) { let s = 0, a = 0.5, f = 1; for (let o = 0; o < oct; o++) { s += a * noise(x * f, z * f); a *= 0.5; f *= 2.03; } return s; }
export function ridged(x, z, oct = 4) { let s = 0, a = 0.5, f = 1; for (let o = 0; o < oct; o++) { const n = 1 - Math.abs(noise(x * f + o * 17.3, z * f - o * 9.1)); s += a * n * n; a *= 0.5; f *= 2.07; } return s; }

export function makeTerrain(L) {
  const D = JSON.parse(fs.readFileSync("work/desert_h.json"));
  const DH = new Float32Array(fs.readFileSync("work/desert_h.f32").buffer.slice(0));
  const T = JSON.parse(fs.readFileSync("work/terrainglb_h.json"));
  const TH = new Float32Array(fs.readFileSync("work/terrainglb_h.f32").buffer.slice(0));
  const mpp = (D.maxX - D.minX) / (D.W - 1);
  const [ccx, ccz] = L.source.cropCenterPx, k = L.source.scale;
  const desert = (x, z) => bilinear(DH, D.W, D.H, ccx + x / k / mpp, ccz + z / k / mpp);
  const ring = []; for (let a = 0; a < 64; a++) for (const r of [0, 30, 60, 90]) ring.push(desert(Math.cos(a) * r, Math.sin(a) * r));
  ring.sort((a, b) => a - b); const ref = ring[ring.length >> 1];
  const RP = L.royalPlateau;
  const royalHills = (x, z) => {
    const u = (x - RP.center[0]) / (RP.radii[0] * 2) + 0.5, v = (z - RP.center[1]) / (RP.radii[1] * 2) + 0.5;
    return (bilinear(TH, T.W, T.H, u * (T.W - 1), v * (T.H - 1)) - T.heightLo) / (T.heightHi - T.heightLo);
  };
  const R = L.river;
  const riverX = (z) => R.x + Math.sin((z / R.wavelength) * Math.PI * 2) * R.meander;
  const pads = [...L.buildings, ...(L.street?.huts ?? [])].map((b) => ({ x: b.pos[0], z: b.pos[1], r: b.size * 0.75 + 3 }));
  pads.push({ x: L.deepWell[0], z: L.deepWell[1], r: 6 }, { x: L.acacia[0], z: L.acacia[1], r: 9 });
  for (const p of L.props) if (p.kind === "shrine") pads.push({ x: p.pos[0], z: p.pos[1], r: 6 });

  // Village ground (realism pass, 14 Dec, the owner: "too simple looking, need a little hills"; "use the untitled.glb
  // terrain ... for the village area"): the soil relief of the owner's untitled.glb (tools/untitled_relief.mjs), tiled
  // mirrored at two scales, plus a few low knolls in the open ground between compounds. Savanna village ground is gently
  // undulating; kept to a few percent of slope so it stays walkable. Building pads stay flat (below).
  const U = fs.existsSync("work/untitled_h.json") ? JSON.parse(fs.readFileSync("work/untitled_h.json")) : null;
  const UH = U ? new Float32Array(fs.readFileSync("work/untitled_h.f32").buffer.slice(0)) : null;
  const mirror = (t) => { const f = ((t % 2) + 2) % 2; return f > 1 ? 2 - f : f; };
  const soil = (x, z, tile) => UH ? bilinear(UH, U.N, U.N, mirror(x / tile) * (U.N - 1), mirror(z / tile) * (U.N - 1)) : 0;
  const ST = L.streets;
  const segDist = (px, pz, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz))); return Math.hypot(px - ax - vx * t, pz - az - vz * t); };
  const streetDist = (x, z) => {
    let d = Math.abs(Math.hypot(x, z) - ST.ring);
    for (const [dx, dz] of ST.radials) {
      const n = Math.hypot(dx, dz), ux = dx / n, uz = dz / n, t = Math.max(0, x * ux + z * uz);
      d = Math.min(d, Math.hypot(x - ux * t, z - uz * t));
    }
    if (L.street) d = Math.min(d, segDist(x, z, ...L.street.from, ...L.street.to)); // the Waking Street
    return d;
  };
  const knolls = [];
  {
    const cand = [];
    for (let x = -150; x <= 150; x += 6) for (let z = -150; z <= 150; z += 6) {
      const r = Math.hypot(x, z);
      if (r < 40 || r > 150) continue;
      let clear = Infinity;
      for (const b of [...L.buildings, ...(L.street?.huts ?? [])]) clear = Math.min(clear, Math.hypot(x - b.pos[0], z - b.pos[1]) - b.size);
      clear = Math.min(clear, Math.hypot(x - L.deepWell[0], z - L.deepWell[1]) - 12, streetDist(x, z) - 6, Math.abs(x - riverX(z)) - 40);
      const e = Math.hypot((x - RP.center[0]) / RP.radii[0], (z - RP.center[1]) / RP.radii[1]);
      if (e < 1.3) continue; // not on the royal plateau
      for (const p of L.props) if (p.kind === "shrine" || p.kind === "market") clear = Math.min(clear, Math.hypot(x - p.pos[0], z - p.pos[1]) - 20);
      if (clear > 14) cand.push({ x, z, clear });
    }
    cand.sort((a, b) => b.clear - a.clear);
    for (const c of cand) {
      if (knolls.length >= 6) break;
      if (knolls.every((k) => Math.hypot(k.x - c.x, k.z - c.z) > 55)) knolls.push({ x: c.x, z: c.z, r: Math.min(34, c.clear + 8), h: Math.min(3.2, 1.4 + c.clear * 0.07) });
    }
  }
  const villageGround = (x, z) => {
    let g = soil(x + 37, z - 11, 130) * 1.1 + soil(z * 0.8 + x * 0.6 + 400, x * 0.8 - z * 0.6, 46) * 0.25;
    for (const k of knolls) { const d = Math.hypot(x - k.x, z - k.z) / k.r; if (d < 1) g += k.h * (0.5 + 0.5 * Math.cos(Math.PI * d)); }
    return g;
  };

  // Crag detail: ridged noise, only where the ground is hills or mountains.
  const crag = (x, z, wild) => wild * (ridged(x / 46, z / 46, 4) - 0.32) * 7.5 + wild * fbm(x / 13, z / 13, 3) * 1.2;

  function height(x, z, detail = true) {
    let h = (desert(x, z) - ref) * k * (L.source.relief ?? 1);
    const r = Math.hypot(x, z);
    const edge = Math.max(Math.abs(x), Math.abs(z));
    const m = smooth(L.mountains.start, L.mountains.full, edge);
    h = h * (1 + m * (L.mountains.crag - 1)) + m * L.mountains.rise;
    if (detail) h += crag(x, z, smooth(L.village.flatRadius + 10, L.village.blendTo + 50, r) * (0.35 + 0.65 * m));
    const v = 1 - smooth(L.village.flatRadius, L.village.blendTo, r);
    h = lerp(h, villageGround(x, z), v * 0.96);
    const e = Math.hypot((x - RP.center[0]) / RP.radii[0], (z - RP.center[1]) / RP.radii[1]);
    const p = 1 - smooth(0.75, 1.25, e);
    h += p * (RP.raise + royalHills(x, z) * RP.hillsHeight * smooth(0.45, 0.95, e));
    const dx = Math.abs(x - riverX(z));
    const ch = 1 - smooth(R.width / 2, R.width / 2 + R.bank, dx);
    h = lerp(h, R.bed + smooth(0, R.width / 2, dx) * 1.2, ch);
    for (const pd of pads) {
      const w = 1 - smooth(pd.r, pd.r + 14, Math.hypot(x - pd.x, z - pd.z));
      if (w > 0) h = lerp(h, padHeight(pd), w);
    }
    return h;
  }
  const padCache = new Map();
  function padHeight(pd) {
    const key = pd.x + "," + pd.z;
    if (!padCache.has(key)) { const saved = pads.splice(0); let s = 0; for (let a = 0; a < 8; a++) s += height(pd.x + Math.cos(a) * pd.r * 0.5, pd.z + Math.sin(a) * pd.r * 0.5, false); pads.push(...saved); padCache.set(key, s / 8); }
    return padCache.get(key);
  }
  return { height, riverX, pads, padHeight, desert, ref, knolls, streetDist };
}
