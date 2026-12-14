// Grass density map (256², one byte per cell) from the baked splat (work/splat.png, written by bake_terrain.mjs):
// savanna dense, village earth patchy (realism pass, 14 Dec: the owner wants grass through the village too), river mud
// thin, rock bare, streets and house aprons none.
import fs from "fs";
import sharp from "sharp";
const D = 256;
const { data, info } = await sharp("work/splat.png").resize(D, D, { kernel: "cubic" }).raw().toBuffer({ resolveWithObject: true });
const out = new Uint8Array(D * D);
for (let i = 0; i < D * D; i++) {
  const sav = data[i * 4] / 255, mud = data[i * 4 + 1] / 255, rock = data[i * 4 + 2] / 255, road = data[i * 4 + 3] / 255;
  const base = Math.max(0, 1 - sav - mud - rock - road);
  const d = sav * 0.95 + base * 0.45 + mud * 0.35 + rock * 0.08 - road * 1.4;
  out[i] = Math.max(0, Math.min(255, Math.round(d * 255)));
}
fs.writeFileSync("public/assets/terrain/grass.bin", out);
console.log(`grass.bin ${D}² from ${info.width}² splat`);
