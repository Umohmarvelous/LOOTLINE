// Render stills and clips of the game in headless Chrome. Frames are stepped by the driver (window.__cap.frame(t)),
// so clips are smooth whatever the machine's speed.
//   node tools/shoot.mjs jobs.json
//   node tools/shoot.mjs "<query>" <out.png|out.mp4> [w=1920] [h=1080] [dur=6] [fps=30]
// A job: { "q": "dev=studio&model=..", "out": "docs/img/x.png", "w": 1920, "h": 1080, "t": 0, "dur": 6, "fps": 30 }
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { createServer } from "vite";
import puppeteer from "puppeteer-core";
import ffmpegPath from "ffmpeg-static";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const a = process.argv.slice(2);
const jobs = a[0].endsWith(".json")
  ? JSON.parse(fs.readFileSync(a[0], "utf8"))
  : [{ q: a[0], out: a[1], w: +(a[2] || 1920), h: +(a[3] || 1080), dur: +(a[4] || 6), fps: +(a[5] || 30) }];

const server = await createServer({ server: { port: 5199, strictPort: false, host: "127.0.0.1" }, logLevel: "warn" });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--hide-scrollbars", "--mute-audio", "--disable-background-timer-throttling"],
  protocolTimeout: 600000,
});

let failed = 0;
for (const job of jobs) {
  const page = await browser.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(`${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await page.setViewport({ width: job.w || 1920, height: job.h || 1080, deviceScaleFactor: 1 });
  const t0 = Date.now();
  await page.goto(`${base}?capture&${job.q}`, { waitUntil: "load", timeout: 120000 });
  try {
    await page.waitForFunction("window.__cap && window.__cap.ready", { timeout: 300000, polling: 200 });
  } catch (e) {
    console.error(`✗ ${job.out}: never ready\n  ${errors.join("\n  ")}`);
    failed++; await page.close(); continue;
  }
  const loadMs = Date.now() - t0;
  fs.mkdirSync(path.dirname(job.out), { recursive: true });
  if (job.out.endsWith(".mp4")) {
    const fps = job.fps || 30, n = Math.round((job.dur || 6) * fps);
    const ff = spawn(ffmpegPath, ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-i", "-",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium", "-movflags", "+faststart", job.out], { stdio: ["pipe", "inherit", "inherit"] });
    for (let i = 0; i < n; i++) {
      await page.evaluate((t, o) => window.__cap.frame(t, o), (job.t || 0) + i / fps, job.opts || {});
      const buf = await page.screenshot({ type: "jpeg", quality: 95 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    }
    ff.stdin.end();
    await new Promise((r) => ff.on("close", r));
  } else {
    await page.evaluate((t, o) => window.__cap.frame(t, o), job.t || 0, job.opts || {});
    await page.evaluate((t, o) => window.__cap.frame(t, o), job.t || 0, job.opts || {}); // second frame: temporal effects settle
    await page.screenshot({ path: job.out, type: job.out.endsWith(".jpg") ? "jpeg" : "png", ...(job.out.endsWith(".jpg") ? { quality: 92 } : {}) });
  }
  const info = await page.evaluate(() => window.__cap.info());
  console.log(`✓ ${job.out}  load ${loadMs} ms  ${JSON.stringify(info)}${errors.length ? `\n  ${errors.slice(0, 8).join("\n  ")}` : ""}`);
  await page.close();
}
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
