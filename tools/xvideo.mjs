// Clips of each Meshy step for the owner's X post (Meshy sponsor track), 1920×1080 30 fps H.264:
//   1 prompt card · 2 concept image (slow push-in) · 3 Meshy's raw model turning, wireframe + triangle count ·
//   4 the cleaned game model turning. Then one rough cut of all assets. Out: docs/evidence/meshy/.
import fs from "fs";
import { execFileSync } from "child_process";
import sharp from "sharp";
import ffmpeg from "ffmpeg-static";

const OUT = "docs/evidence/meshy", S = "work/xvideo";
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(S, { recursive: true });
const ledger = fs.readFileSync("docs/meshy/LEDGER.md", "utf8");
const prompt = (name) => ledger.split(`### ${name}\n`)[1].split("\n### ")[0].replace(/\n/g, " ").trim();
const A = [
  { name: "acacia", title: "The Acacia Tree", h: 11, tris: "4,584", raw: "art/meshy/acacia/02_meshy_raw.glb", elev: 12 },
  { name: "baobab", title: "Baobab", h: 12, tris: "5,147", raw: "art/meshy/baobab/02_meshy_raw.glb", elev: 10 },
  { name: "well", title: "The Deep Well", h: 3.6, tris: "4,054", raw: "art/meshy/well/02_meshy_raw.glb", elev: 18 },
  { name: "shrine", title: "Shrine", h: 4.6, tris: "4,655", raw: "art/meshy/shrine/02_meshy_raw.glb", elev: 16 },
];
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const wrap = (t, n) => { const w = t.split(" "), lines = []; let l = ""; for (const x of w) { if ((l + " " + x).length > n) { lines.push(l); l = x; } else l = l ? l + " " + x : x; } lines.push(l); return lines; };
const ff = (...args) => execFileSync(ffmpeg, ["-y", "-loglevel", "error", ...args]);
const enc = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "23", "-preset", "medium", "-r", "30"];

const jobs = [];
for (const a of A) {
  // 1. Prompt card.
  const lines = wrap(prompt(a.name), 92).slice(0, 12);
  const svg = `<svg width="1920" height="1080" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#160b05"/>
    <text x="140" y="190" font-family="Helvetica" font-weight="700" font-size="34" fill="#f2b544">STEP 1 · PROMPT → MESHY TEXT-TO-IMAGE</text>
    <text x="140" y="270" font-family="Georgia" font-weight="700" font-size="64" fill="#f3e6d4">${esc(a.title)}</text>
    ${lines.map((l, i) => `<text x="140" y="${370 + i * 46}" font-family="Helvetica" font-size="30" fill="#c9a98a">${esc(l)}</text>`).join("")}
    <text x="140" y="980" font-family="Helvetica" font-size="26" fill="#8a6a50">LOOTLINE · OpenGame Jam · @MeshyAI</text></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(`${S}/${a.name}_card.png`);
  ff("-loop", "1", "-i", `${S}/${a.name}_card.png`, "-t", "4", ...enc, `${OUT}/${a.name}_1_prompt.mp4`);
  // 2. Concept image with a slow push-in, on the same dark ground.
  await sharp({ create: { width: 1920, height: 1080, channels: 3, background: "#160b05" } })
    .composite([{ input: await sharp(`art/meshy/${a.name}/01_concept.png`).resize(980, 980).toBuffer(), left: 470, top: 50 },
      { input: Buffer.from(`<svg width="1920" height="1080" xmlns="http://www.w3.org/2000/svg"><text x="1480" y="520" font-family="Helvetica" font-weight="700" font-size="30" fill="#f2b544">STEP 2</text><text x="1480" y="565" font-family="Helvetica" font-size="28" fill="#f3e6d4">Concept image</text><text x="1480" y="605" font-family="Helvetica" font-size="24" fill="#c9a98a">nano-banana-pro · 9 credits</text></svg>`), left: 0, top: 0 }])
    .png().toFile(`${S}/${a.name}_concept.png`);
  ff("-loop", "1", "-i", `${S}/${a.name}_concept.png`, "-vf", "zoompan=z='min(zoom+0.0007,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=120:s=1920x1080:fps=30", "-t", "4", ...enc, `${OUT}/${a.name}_2_concept.mp4`);
  // 3 + 4. Turntables in the studio (rendered by tools/shoot.mjs).
  const sub3 = encodeURIComponent(`Meshy image-to-3D · smart topology meshy-t2.5 · ${a.tris} triangles · 15 credits`);
  jobs.push({ q: `dev=studio&model=/${a.raw}&h=${a.h}&elev=${a.elev}&wire=1&spin=60&cube=0&title=${encodeURIComponent("STEP 3 · Meshy 3D model")}&sub=${sub3}`, out: `${OUT}/${a.name}_3_meshy_model.mp4`, w: 1920, h: 1080, dur: 6, fps: 30 });
  const kb = Math.round(fs.statSync(`public/assets/models/${a.name}.glb`).size / 1e3);
  const sub4 = encodeURIComponent(`Cleaned for the game: metres, 1K KTX2 texture, meshopt · ${kb} KB`);
  jobs.push({ q: `dev=studio&model=/assets/models/${a.name}.glb&elev=${a.elev}&spin=60&cube=1&title=${encodeURIComponent("STEP 4 · In-game model")}&sub=${sub4}`, out: `${OUT}/${a.name}_4_game_model.mp4`, w: 1920, h: 1080, dur: 5, fps: 30 });
}
fs.writeFileSync(`${S}/jobs.json`, JSON.stringify(jobs.filter((j) => !fs.existsSync(j.out) || fs.statSync(j.out).size < 1000)));
execFileSync("node", ["tools/shoot.mjs", `${S}/jobs.json`], { stdio: "inherit" });
// Rough cut: every step of every asset, in order.
const list = A.flatMap((a) => ["1_prompt", "2_concept", "3_meshy_model", "4_game_model"].map((k) => `file '${process.cwd()}/${OUT}/${a.name}_${k}.mp4'`)).join("\n");
fs.writeFileSync(`${S}/list.txt`, list);
ff("-f", "concat", "-safe", "0", "-i", `${S}/list.txt`, ...enc, `${OUT}/meshy_rough_cut.mp4`);
for (const f of fs.readdirSync(OUT).filter((f) => f.endsWith(".mp4"))) console.log(f, (fs.statSync(`${OUT}/${f}`).size / 1e6).toFixed(2), "MB");
