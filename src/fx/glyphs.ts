// The Line's glyphs (BRIEF §2, §10: "a scrolling emissive texture, not lights"). Original marks drawn here from simple
// strokes (rings, dots, bars, chevrons, spirals, combs, crescents); they are not letters of any real script.
// One strip texture: GLYPHS cells side by side, white strokes on black, used as an emissive mask.
import * as THREE from "three";

export const GLYPHS = 16;
const CELL = 128;

type Draw = (g: CanvasRenderingContext2D) => void;
const C = CELL / 2;
const ring = (r: number): Draw => (g) => { g.beginPath(); g.arc(C, C, r, 0, Math.PI * 2); g.stroke(); };
const dot = (x: number, y: number, r = 6): Draw => (g) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
const line = (pts: number[]): Draw => (g) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); };
const arc = (r: number, a0: number, a1: number, x = C, y = C): Draw => (g) => { g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); };
const spiral = (turns: number, r: number): Draw => (g) => {
  g.beginPath();
  for (let i = 0; i <= 80; i++) { const t = i / 80, a = t * turns * Math.PI * 2, rr = r * t; const x = C + Math.cos(a) * rr, y = C + Math.sin(a) * rr; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
  g.stroke();
};

// Sixteen glyphs. Each is a few strokes inside a 128 px cell with a 14 px margin.
const DEFS: Draw[][] = [
  [ring(40), dot(C, C, 9)],
  [line([C, 18, C, 110]), line([30, 44, C, 64, 98, 44]), line([30, 84, C, 104, 98, 84])],
  [spiral(2.2, 44)],
  [ring(42), line([22, C, 106, C]), line([C, 22, C, 106])],
  [arc(40, Math.PI * 0.15, Math.PI * 1.85), dot(C + 18, C, 7)],
  [line([22, 100, C, 24, 106, 100, 22, 100]), dot(C, 76, 8)],
  [line([28, 24, 28, 104]), line([28, 40, 92, 40]), line([28, 64, 80, 64]), line([28, 88, 92, 88])],
  [arc(30, Math.PI, Math.PI * 2, C, 52), arc(30, 0, Math.PI, C, 76), line([C, 18, C, 110])],
  [line([20, 40, 44, 88, 64, 40, 84, 88, 108, 40])],
  [ring(18), ring(42), dot(C, 18, 6), dot(C, 110, 6)],
  [line([C, 18, 106, C, C, 110, 22, C, C, 18]), line([C, 44, C, 84])],
  [arc(44, -Math.PI * 0.5, Math.PI * 0.5, 40, C), line([40, 20, 40, 108]), dot(78, C, 7)],
  [line([22, 30, 106, 30]), line([22, 98, 106, 98]), line([44, 30, 44, 98]), line([84, 30, 84, 98]), dot(C, C, 8)],
  [spiral(1.4, 34), line([C, C + 34, C, 112]), line([40, 112, 88, 112])],
  [line([24, 24, 104, 104]), line([104, 24, 24, 104]), ring(16)],
  [arc(26, 0, Math.PI * 2, 42, C), arc(26, 0, Math.PI * 2, 86, C), dot(64, C, 6)],
];

let strip: THREE.CanvasTexture | null = null;

/** The glyph strip (GLYPHS cells across, one row). Repeat-wrapped along u, with mipmaps for distance. */
export function glyphStrip(): THREE.CanvasTexture {
  if (strip) return strip;
  const cv = document.createElement("canvas");
  cv.width = CELL * GLYPHS;
  cv.height = CELL;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = g.fillStyle = "#fff";
  g.lineWidth = 9;
  g.lineCap = g.lineJoin = "round";
  DEFS.forEach((d, i) => { g.save(); g.translate(i * CELL, 0); d.forEach((f) => f(g)); g.restore(); });
  strip = new THREE.CanvasTexture(cv);
  strip.wrapS = THREE.RepeatWrapping;
  strip.anisotropy = 8;
  strip.colorSpace = THREE.NoColorSpace;
  return strip;
}

/** A word written in glyphs (one glyph per letter, picked from the letter), for Valin's name on the dagger. */
export function glyphWord(word: string, h = 128): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = word.length * CELL;
  cv.height = CELL;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = g.fillStyle = "#fff";
  g.lineWidth = 10;
  g.lineCap = g.lineJoin = "round";
  [...word.toUpperCase()].forEach((ch, i) => { g.save(); g.translate(i * CELL, 0); DEFS[(ch.charCodeAt(0) * 7) % GLYPHS].forEach((f) => f(g)); g.restore(); });
  if (h !== CELL) { const o = document.createElement("canvas"); o.width = Math.round(cv.width * h / CELL); o.height = h; o.getContext("2d")!.drawImage(cv, 0, 0, o.width, o.height); return o; }
  return cv;
}

/**
 * The guiding arrow in the glyphs' own strokes (owner, 15 Dec: "The arrows should be the glyph design and should not
 * glow"): the triangle-and-dot glyph as the head, a shaft of two strokes with the comb glyph's three teeth, painted in
 * ochre with a dark edge on a transparent card. Lit like paint, never emissive. Pointing up (+v) in the texture.
 */
export function glyphArrow(): THREE.CanvasTexture {
  const S = 256, cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  const draw = (w: number, col: string) => {
    g.strokeStyle = g.fillStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = "round";
    g.beginPath(); g.moveTo(128, 22); g.lineTo(206, 118); g.lineTo(50, 118); g.closePath(); g.stroke();   // the head
    g.beginPath(); g.arc(128, 90, 10 + (w - 14) / 2, 0, Math.PI * 2); g.fill();                         // its dot
    g.beginPath(); g.moveTo(108, 118); g.lineTo(108, 232); g.moveTo(148, 118); g.lineTo(148, 232); g.stroke(); // the shaft
    for (const y of [150, 180, 210]) { g.beginPath(); g.moveTo(108, y); g.lineTo(148, y); g.stroke(); }   // comb teeth
  };
  draw(22, "#1a0f08");
  draw(13, "#e0b45c");
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
