// Bakes public/assets/ui/inscriptions.png: the guards' glyph readings (owner, 15 Dec: "glyph should have a transparent
// background only the readings ... the words readings must look real from online sources"). Each row is real text:
// Article 1 of the Universal Declaration of Human Rights (or its title) in a real African script, from the "UDHR in
// XML" project (efele.net/udhr, the Unicode UDHR texts), set in the OFL Noto fonts. White strokes on a transparent
// background, 4096 x 640, one 128 px row per guard (tools/inscriptions.json). Run: node tools/inscriptions.mjs
import fs from "fs";
import puppeteer from "puppeteer-core";
const rows = JSON.parse(fs.readFileSync(new URL("./inscriptions.json", import.meta.url), "utf8"));
const b = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--hide-scrollbars"] });
const p = await b.newPage();
await p.setContent(`<html><body style="margin:0;background:transparent">${rows.map((r) => `<span style="font-family:'${r.font}'">${r.text}</span>`).join("")}</body></html>`);
await p.evaluate(() => document.fonts.ready);
const data = await p.evaluate((rows) => {
  const W = 4096, RH = 128, cv = document.createElement("canvas"); cv.width = W; cv.height = RH * rows.length;
  const g = cv.getContext("2d");
  g.fillStyle = "#fff"; g.textBaseline = "middle";
  rows.forEach((r, i) => {
    g.font = `${r.font === "Times New Roman" ? 66 : 62}px "${r.font}"`;
    g.direction = r.rtl ? "rtl" : "ltr"; g.textAlign = "left";
    const unit = r.text + r.sep, w = g.measureText(unit).width;
    for (let x = -Math.random() * w * 0.2; x < W; x += w) g.fillText(unit, x, i * RH + RH / 2);
  });
  return cv.toDataURL("image/png");
}, rows);
fs.mkdirSync("public/assets/ui", { recursive: true });
fs.writeFileSync("public/assets/ui/inscriptions.png", Buffer.from(data.split(",")[1], "base64"));
console.log("wrote public/assets/ui/inscriptions.png", fs.statSync("public/assets/ui/inscriptions.png").size);
await b.close();
