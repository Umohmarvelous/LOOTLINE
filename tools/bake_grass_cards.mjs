// Bakes the grass card atlas from the owner's untitled.glb grass (src/dev/grasscard.ts renders it in headless Chrome).
//   node tools/bake_grass_cards.mjs  →  public/assets/terrain/grass_cards.ktx2 (+ work/grass_cards.png)
// Needs work/src_assets/untitled.glb (a copy of the owner's file; work/ is not shipped).
import fs from "fs";
import sharp from "sharp";
import { createServer } from "vite";
import puppeteer from "puppeteer-core";
import { toKTX2 } from "./lib/ktx2.mjs";

const server = await createServer({ server: { port: 5198, strictPort: false, host: "127.0.0.1" }, logLevel: "warn" });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.error("pageerror", e.message));
await page.goto(`${base}?dev=grasscard`, { waitUntil: "load" });
await page.waitForFunction("window.__grassCards", { timeout: 120000 });
const url = await page.evaluate(() => window.__grassCards);
await browser.close();
await server.close();
const png = Buffer.from(url.split(",")[1], "base64");
// Bleed colour into transparent texels (nearest opaque colour by repeated dilation) so mipmaps keep blade colour.
const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, rgba = Buffer.from(data);
let filled = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) filled[i] = rgba[i * 4 + 3] > 8 ? 1 : 0;
for (let pass = 0; pass < 24; pass++) {
  const next = filled.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (filled[i]) continue;
    let r = 0, g = 0, b = 0, n = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (filled[j]) { r += rgba[j * 4]; g += rgba[j * 4 + 1]; b += rgba[j * 4 + 2]; n++; } }
    if (n) { rgba[i * 4] = r / n; rgba[i * 4 + 1] = g / n; rgba[i * 4 + 2] = b / n; next[i] = 1; }
  }
  filled = next;
}
const out = await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
fs.writeFileSync("work/grass_cards.png", out);
fs.writeFileSync("public/assets/terrain/grass_cards.ktx2", await toKTX2(out, { srgb: true, etc1s: 200 }));
let cover = 0; for (let i = 0; i < W * H; i++) if (data[i * 4 + 3] > 128) cover++;
console.log(`grass cards ${W}×${H}, ${(cover / (W * H) * 100).toFixed(0)}% covered → ${(fs.statSync("public/assets/terrain/grass_cards.ktx2").size / 1e3).toFixed(0)} KB`);
