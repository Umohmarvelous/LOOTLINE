// Phase 0 design renders: open each board of the design view (src/dev/design.ts) once in headless Chrome, step its
// variants, save a 1280×720 PNG to work/p0/ and a 900 px JPEG to docs/plan/img/p0/ for the plan page and DESIGN.md.
//   node tools/design_shots.mjs            all boards
//   node tools/design_shots.mjs line hud   only these boards
import fs from "fs";
import { createServer } from "vite";
import puppeteer from "puppeteer-core";
import sharp from "sharp";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BOARDS = {
  line: [["line_shifted", { state: "shifted" }], ["line_healthy", { state: "healthy" }], ["line_damaged", { state: "damaged" }],
    ["line_dead", { state: "dead" }], ["line_burn", { state: "burn" }], ["line_relight", { state: "relight" }]],
  dagger: [["dagger", {}]],
  ajire: [["ajire", {}]],
  guards: [["guards", {}]],
  eleni: [["eleni", {}]],
  blood: [["blood_100", { health: 1 }], ["blood_60", { health: 0.6 }], ["blood_35", { health: 0.35 }], ["blood_15", { health: 0.15 }],
    ["blood_05", { health: 0.05 }], ["blood_hit", { health: 0.6, hit: 1 }]],
  lens: [["lens_75", { hfov: 75 }], ["lens_90", { hfov: 90 }], ["lens_110", { hfov: 110 }], ["lens_ads", { hfov: 90, ads: 1 }], ["lens_sprint", { hfov: 90, sprint: true }]],
  hud: [["hud_ori", { skin: "ori" }], ["hud_medallion", { skin: "medallion" }], ["hud_herald", { skin: "herald" }], ["hud_arch", { skin: "arch" }], ["hud_ink", { skin: "ink" }]],
  topdown: [["topdown", {}]],
  film: [1, 2, 3, 4, 5, 6].map((n) => [`film_${n}`, { shot: n }]),
  outside: [["film_7", {}]],
  families: [["families", {}]],
  day: [["day_dawn", { k: 0 }], ["day_mid", { k: 0.5 }], ["day_golden", { k: 1 }]],
  modes: [["modes", {}]],
  looks: ["play", "village", "hero"].flatMap((view) => ["now", "s1", "s2"].map((look) => [`look_${look}_${view}`, { look, view }])),
  // Ajire's HUD portrait (option A): the centre square, saved as a UI image.
  portrait: [["portrait", { crop: [400, 120, 480, 480], out: "public/assets/ui/ajire_portrait.jpg" }]],
};
const want = process.argv.slice(2);
const names = Object.keys(BOARDS).filter((b) => !want.length || want.includes(b));

// No live reload: editing a source file mid-run must not reload the page being shot.
const server = await createServer({ server: { port: 5199, strictPort: false, host: "127.0.0.1", hmr: false, watch: { ignored: ["**/*"] } }, logLevel: "warn" });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true, protocolTimeout: 600000, timeout: 180000,
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--hide-scrollbars", "--mute-audio", "--disable-background-timer-throttling"],
});
fs.mkdirSync("work/p0", { recursive: true });
fs.mkdirSync("docs/plan/img/p0", { recursive: true });
let failed = 0;
const queue = [...names];
const tries = {};
while (queue.length) {
  const b = queue.shift();
  const page = await browser.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(`${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  const t0 = Date.now();
  await page.goto(`${base}?capture&dev=design&board=${b}`, { waitUntil: "load", timeout: 120000 });
  try { await page.waitForFunction("window.__cap && window.__cap.ready", { timeout: 300000, polling: 250 }); }
  catch { console.error(`✗ ${b}: never ready\n  ${errors.join("\n  ")}`); failed++; await page.close(); continue; }
  // A lost WebGL context (the GPU process restarted under memory pressure) draws nothing: retry the board once.
  await page.evaluate((o) => window.__cap.frame(2, o), BOARDS[b][0][1]).catch(() => {});
  if ((await page.evaluate(() => window.__cap.info()).catch(() => ({ calls: 0 }))).calls === 0 && !tries[b]) {
    tries[b] = 1; console.error(`! ${b}: no draw calls (lost context), retrying`); await page.close(); queue.push(b); continue;
  }
  for (const [name, opts] of BOARDS[b]) {
    try { for (let i = 0; i < 3; i++) await page.evaluate((t, o) => window.__cap.frame(t, o), 2 + i / 30, opts); }
    catch (e) { console.error(`✗ ${name}: ${e.message}\n  ${errors.join("\n  ")}`); failed++; continue; }
    const png = `work/p0/${name}.png`;
    await page.screenshot({ path: png, type: "png" });
    if (opts.crop) {
      const [left, top, width, height] = opts.crop;
      fs.mkdirSync(opts.out.replace(/\/[^/]+$/, ""), { recursive: true });
      await sharp(png).extract({ left, top, width, height }).resize(256).jpeg({ quality: 88, mozjpeg: true }).toFile(opts.out);
    } else await sharp(png).resize(900).jpeg({ quality: 84, mozjpeg: true }).toFile(`docs/plan/img/p0/${name}.jpg`);
    const info = await page.evaluate(() => window.__cap.info());
    console.log(`✓ ${name}  ${JSON.stringify(info)}`);
  }
  console.log(`  ${b}: ${Date.now() - t0} ms${errors.length ? "\n  " + [...new Set(errors)].slice(0, 10).join("\n  ") : ""}`);
  await page.close();
}
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
