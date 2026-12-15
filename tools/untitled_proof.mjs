// Owner's question (15 Dec): "show me where you applied that terrain in the game … confirm that you fully used its
// geometry". Pictures to docs/plan/img/untitled/:
//   1 the GLB itself (studio render, wire over shaded), 2 a top-down map of the village with the untitled.glb soil
//   relief's share of the ground in colour, 3 hill-shaded ground relief without and with it (same light), 4 the grass
//   card atlas made from its grass clumps.
//   node tools/untitled_proof.mjs   (needs the dev server on :5181)
import fs from "fs";
import sharp from "sharp";
import puppeteer from "puppeteer-core";
import { bilinear, smooth } from "./lib/heightfield.mjs";

const OUT = "docs/plan/img/untitled/";
fs.mkdirSync(OUT, { recursive: true });
const L = JSON.parse(fs.readFileSync("src/world/layout.json"));
const U = JSON.parse(fs.readFileSync("work/untitled_h.json"));
const UH = new Float32Array(fs.readFileSync("work/untitled_h.f32").buffer.slice(0));

// The same soil term tools/lib/heightfield.mjs adds to the village ground (two mirrored tilings, 130 m and 46 m),
// faded out by the village blend exactly as height() does.
const mirror = (t) => { const f = ((t % 2) + 2) % 2; return f > 1 ? 2 - f : f; };
const soil = (x, z, tile) => bilinear(UH, U.N, U.N, mirror(x / tile) * (U.N - 1), mirror(z / tile) * (U.N - 1));
const share = (x, z) => {
  const g = soil(x + 37, z - 11, 130) * 1.1 + soil(z * 0.8 + x * 0.6 + 400, x * 0.8 - z * 0.6, 46) * 0.25;
  const v = 1 - smooth(L.village.flatRadius, L.village.blendTo, Math.hypot(x, z));
  return g * v * 0.96;
};

const S = 900, EXT = 190; // pixels, metres from the Acacia to the map edge
const px = (m) => ((m + EXT) / (EXT * 2)) * S;
const marks = () => L.buildings.map((b) => `<circle cx="${px(b.pos[0])}" cy="${px(b.pos[1])}" r="${(b.size / (EXT * 2)) * S * 0.6}" fill="none" stroke="#fff" stroke-width="2"/>`).join("")
  + `<circle cx="${px(0)}" cy="${px(0)}" r="7" fill="#ffd25a"/><circle cx="${px(0)}" cy="${px(0)}" r="${(L.village.flatRadius / (EXT * 2)) * S}" fill="none" stroke="#ffd25a" stroke-dasharray="8 6" stroke-width="2"/>`;
const label = (t, sub) => `<rect x="0" y="0" width="${S}" height="64" fill="#000" opacity=".62"/><text x="18" y="30" font-family="Helvetica" font-size="22" fill="#fff" font-weight="700">${t}</text><text x="18" y="54" font-family="Helvetica" font-size="15" fill="#ddd">${sub}</text>`;

// 2 · where it sits: colour = how many cm the untitled.glb soil lifts (+, warm) or lowers (−, cool) the ground.
{
  const px3 = Buffer.alloc(S * S * 3);
  let lo = 0, hi = 0;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i / S) * EXT * 2 - EXT, z = (j / S) * EXT * 2 - EXT, s = share(x, z);
    lo = Math.min(lo, s); hi = Math.max(hi, s);
    const t = Math.max(-1, Math.min(1, s / 1.1)), o = (j * S + i) * 3;
    const base = 38;
    px3[o] = base + Math.max(0, t) * 210; px3[o + 1] = base + Math.abs(t) * 70; px3[o + 2] = base + Math.max(0, -t) * 210;
  }
  const svg = `<svg width="${S}" height="${S}" xmlns="http://www.w3.org/2000/svg">${marks()}${label("Where untitled.glb's soil shapes the village ground", `warm = raised, cool = lowered · range ${(lo * 100).toFixed(0)} cm to +${(hi * 100).toFixed(0)} cm · rings = houses · dashed = village (120 m)`)}</svg>`;
  await sharp(px3, { raw: { width: S, height: S, channels: 3 } }).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 82 }).toFile(OUT + "2_where.jpg");
  console.log("share range (m):", lo.toFixed(2), hi.toFixed(2));
}

// 3 · the ground relief, hill-shaded from the west, without and with the soil term (the village part only).
const shade = async (withSoil, name, title) => {
  const N = 600, E = 130, buf = Buffer.alloc(N * N * 3), d = (E * 2) / N;
  const hgt = (x, z) => (withSoil ? share(x, z) : 0);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / N) * E * 2 - E, z = (j / N) * E * 2 - E;
    const dx = (hgt(x + d, z) - hgt(x - d, z)) / (2 * d), dz = (hgt(x, z + d) - hgt(x, z - d)) / (2 * d);
    const nx = -dx * 6, nz = -dz * 6, ny = 1, l = Math.hypot(nx, ny, nz); // relief ×6 so 1 m of rise can be seen
    const lam = Math.max(0, (nx * -0.6 + ny * 0.6 + nz * -0.53) / l);
    const v = Math.round(60 + lam * 160), o = (j * N + i) * 3;
    buf[o] = v; buf[o + 1] = v * 0.94; buf[o + 2] = v * 0.86;
  }
  const svg = `<svg width="${N}" height="${N}" xmlns="http://www.w3.org/2000/svg"><rect width="${N}" height="44" fill="#000" opacity=".6"/><text x="14" y="28" font-family="Helvetica" font-size="18" fill="#fff" font-weight="700">${title}</text></svg>`;
  await sharp(buf, { raw: { width: N, height: N, channels: 3 } }).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 82 }).toFile(OUT + name);
};
await shade(false, "3a_without.jpg", "Village ground WITHOUT untitled.glb (flat)");
await shade(true, "3b_with.jpg", "WITH untitled.glb soil (relief ×6 to be visible)");

// 4 · the grass card atlas (its grass clumps, rendered flat).
await sharp("work/grass_cards.png").flatten({ background: "#5a5650" }).resize(900, null, { fit: "inside" }).jpeg({ quality: 82 }).toFile(OUT + "4_grass_cards.jpg");

// 1 · the GLB itself, in the studio view (wire over shaded).
const b = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--hide-scrollbars", "--mute-audio"] });
const p = await b.newPage();
await p.setViewport({ width: 900, height: 600 });
await p.goto("http://localhost:5181/?dev=studio&model=/work/src_assets/untitled.glb&wire=0&spin=0&elev=22&title=untitled.glb&sub=2%20%C3%97%202%20m%20soil%20patch%2C%2065%C3%9765%20grid%2C%20grass%20and%20daisies", { waitUntil: "load", timeout: 120000 });
await new Promise((r) => setTimeout(r, 6000));
await p.screenshot({ path: OUT + "1_glb.jpg", quality: 82 });
await b.close();
console.log("done →", fs.readdirSync(OUT).join(", "));
