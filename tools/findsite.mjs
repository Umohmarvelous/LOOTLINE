// Score crop windows of the desert heightmap for: flat centre, low valley to the west, high rim.
import fs from "fs"; import sharp from "sharp";
const meta = JSON.parse(fs.readFileSync("work/desert_h.json"));
const H = new Float32Array(fs.readFileSync("work/desert_h.f32").buffer.slice(0));
const W = meta.W, Hh = meta.H, mpp = (meta.maxX - meta.minX) / (W - 1);
const C = Number(process.argv[2] || 1500), cp = Math.round(C / mpp);
const at = (x, z) => H[Math.min(Hh - 1, Math.max(0, z)) * W + Math.min(W - 1, Math.max(0, x))];
const res = [];
for (let cz = cp / 2; cz < Hh - cp / 2; cz += 12) for (let cx = cp / 2; cx < W - cp / 2; cx += 12) {
  const x0 = cx - cp / 2, z0 = cz - cp / 2;
  let c = [], west = Infinity, rim = 0, rn = 0;
  for (let j = 0; j < cp; j += 4) for (let i = 0; i < cp; i += 4) {
    const u = i / cp - 0.5, v = j / cp - 0.5, r = Math.hypot(u, v), h = at(Math.round(x0 + i), Math.round(z0 + j));
    if (r < 0.2) c.push(h);
    if (u < -0.22 && u > -0.42 && Math.abs(v) < 0.3) west = Math.min(west, h);
    if (r > 0.42) { rim += h; rn++; }
  }
  c.sort((a, b) => a - b); const med = c[c.length >> 1];
  const std = Math.sqrt(c.reduce((s, h) => s + (h - med) ** 2, 0) / c.length);
  const score = -std * 3 + Math.min(80, med - west) * 1.0 + Math.min(150, rim / rn - med) * 0.6;
  res.push({ cx, cz, std: +std.toFixed(1), valley: +(med - west).toFixed(1), rim: +(rim / rn - med).toFixed(1), score: +score.toFixed(1) });
}
res.sort((a, b) => b.score - a.score);
const picks = [];
for (const r of res) { if (picks.every((p) => Math.hypot(p.cx - r.cx, p.cz - r.cz) > cp * 0.6)) picks.push(r); if (picks.length === 4) break; }
console.log(JSON.stringify({ mpp: +mpp.toFixed(3), cropPx: cp, picks }, null, 1));
// Hillshade previews of each pick.
for (const [k, p] of picks.entries()) {
  const S = 256, px = Buffer.alloc(S * S * 3);
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const h = at(Math.round(p.cx - cp / 2 + i * cp / S), Math.round(p.cz - cp / 2 + j * cp / S)); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const X = p.cx - cp / 2 + i * cp / S, Z = p.cz - cp / 2 + j * cp / S, h = at(Math.round(X), Math.round(Z));
    const dx = at(Math.round(X + 1), Math.round(Z)) - at(Math.round(X - 1), Math.round(Z)), dz = at(Math.round(X), Math.round(Z + 1)) - at(Math.round(X), Math.round(Z - 1));
    const shade = Math.max(0, Math.min(1, 0.6 + (-dx + -dz) / (4 * mpp) * 0.5));
    const t = (h - lo) / (hi - lo);
    const o = (j * S + i) * 3; px[o] = (120 + 120 * t) * shade; px[o + 1] = (70 + 100 * t) * shade; px[o + 2] = (40 + 70 * t) * shade;
  }
  await sharp(px, { raw: { width: S, height: S, channels: 3 } }).png().toFile(`work/site${k}.png`);
}
