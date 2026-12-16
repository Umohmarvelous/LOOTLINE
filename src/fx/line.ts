// The Line (BRIEF §2, §4, §5): Valin's braided glyph rope lying on the ground, and the faint gold scar that marks its
// true path. One tube mesh per stretch; one material. Health along the rope lives in a small texture (256 samples), so
// a cut, a burn or a repair changes texels, not geometry. Glyphs are a scrolling emissive strip (src/fx/glyphs.ts).
//
// Health states (read from the health texture at each point):
//   1.0        healthy: gold glyphs with a slow pulse running along the rope
//   0.45–0.8   damaged: the glyphs gutter slowly (about once a second) and shift toward red-orange
//   0          dead: no light, the fibre charred dark
// Burn: a hot white-gold flare round a world point (a creature crossing a healthy stretch).
// Relight: a bright front moving along the rope from Ajire's hand; behind it the glyphs come back.
import * as THREE from "three";
import { glyphStrip, GLYPHS } from "./glyphs";

export type HeightAt = (x: number, z: number) => number;

/** Dense points along a ground path (x, z pairs), every `step` m, at ground height + lift. */
export function drape(path: Array<[number, number]>, heightAt: HeightAt, step = 0.25, lift = 0): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const [x0, z0] = path[i], [x1, z1] = path[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      out.push(new THREE.Vector3(x, heightAt(x, z) + lift, z));
    }
  }
  const [xl, zl] = path[path.length - 1];
  out.push(new THREE.Vector3(xl, heightAt(xl, zl) + lift, zl));
  return out;
}

/** A smooth path through control points (Catmull-Rom in x, z), as x, z pairs every `step` m. */
export function smoothPath(ctrl: Array<[number, number]>, step = 0.5): Array<[number, number]> {
  const c = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  const n = Math.max(2, Math.ceil(c.getLength() / step));
  return c.getSpacedPoints(n).map((p) => [p.x, p.z] as [number, number]);
}

/**
 * The shifted Line (BRIEF §4.1): the true path pushed sideways by the attack, with slack coils. Deterministic per seed.
 * Returns x, z pairs plus a lift (m) per point so coils cross over themselves.
 */
export function shiftedPath(truePath: Array<[number, number]>, seed = 1, push = 2.2, coils = 3): Array<[number, number, number]> {
  const rnd = mulberry(seed);
  const n = truePath.length, out: Array<[number, number, number]> = [];
  const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
  const coilAt = Array.from({ length: coils }, () => Math.floor((0.15 + rnd() * 0.7) * n));
  for (let i = 0; i < n; i++) {
    const [x, z] = truePath[i];
    const [xa, za] = truePath[Math.max(0, i - 1)], [xb, zb] = truePath[Math.min(n - 1, i + 1)];
    const tx = xb - xa, tz = zb - za, tl = Math.hypot(tx, tz) || 1;
    const nx = -tz / tl, nz = tx / tl;
    const u = i / (n - 1);
    // Pinned near the ends (still tied at the hut), pushed in the middle.
    const env = Math.sin(Math.PI * Math.min(1, u * 1.15));
    const off = env * push * (0.6 * Math.sin(u * 7.1 + ph[0]) + 0.3 * Math.sin(u * 17.3 + ph[1]) + 0.25 * Math.sin(u * 31 + ph[2]));
    out.push([x + nx * off, z + nz * off, 0]);
    const ci = coilAt.indexOf(i);
    if (ci >= 0) {
      // A slack coil: one loop of radius r beside the path, rising over the rope where it crosses back.
      const r = 0.35 + rnd() * 0.3, side = rnd() < 0.5 ? 1 : -1;
      const cx = x + nx * off + nx * r * side, cz = z + nz * off + nz * r * side;
      const a0 = Math.atan2(-nz * side, -nx * side);
      for (let k = 1; k < 24; k++) {
        const a = a0 + side * (k / 24) * Math.PI * 2;
        out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r, 0.07 * Math.sin((k / 24) * Math.PI)]);
      }
    }
  }
  return out;
}

function mulberry(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface LineOpts {
  radius?: number; glyphSize?: number; radial?: number; perMetre?: number; texels?: number;
  /** Stretches of the curve (as 0..1 of its length) left undrawn: their triangles are dropped from the index. */
  hide?: Array<[number, number]>;
}

export interface Line {
  mesh: THREE.Mesh;
  /** The rope's centre line (world space). */
  curve: THREE.CatmullRomCurve3;
  length: number;
  uniforms: Record<string, THREE.IUniform>;
  /** Health along the rope: f(s) with s in metres from the start, 0..1. */
  setHealth(f: (s: number) => number): void;
  /** A creature burning on the rope at world point p (strength 0 turns it off). */
  burn(p: THREE.Vector3 | null, strength?: number, radius?: number): void;
  /** Relight front at s metres (negative = off: the health texture alone decides). */
  relight(s: number): void;
  /** Per-texel state along the rope (RGBA bytes): R health, G shown (>127) or hidden, B a hot glow. Call commit() after. */
  data: Uint8Array;
  texels: number;
  commit(): void;
  update(t: number): void;
}

/** A rope along dense points (from drape()), lying on the ground. */
export function createLine(pts: THREE.Vector3[], o: LineOpts = {}): Line {
  const radius = o.radius ?? 0.06;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().setY(p.y + radius)), false, "centripetal", 0.5);
  const length = curve.getLength();
  const segs = Math.max(8, Math.round(length * (o.perMetre ?? 7)));
  const geo = new THREE.TubeGeometry(curve, segs, radius, o.radial ?? 8, false);
  if (o.hide?.length) {
    // Rope that exists for the path's sake but is never seen (a house's way back to the tree, the jumps between
    // coils): no triangles there. The tube's u runs with arc length (getPointAt), so u is s / length.
    const uv = geo.attributes.uv, idx = geo.index!.array, keep: number[] = [];
    for (let t = 0; t < idx.length; t += 3) {
      const u = (uv.getX(idx[t]) + uv.getX(idx[t + 1]) + uv.getX(idx[t + 2])) / 3;
      if (!o.hide.some(([a, b]) => u > a && u < b)) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    geo.setIndex(keep);
  }

  const N = o.texels ?? 256;
  const hdata = new Uint8Array(N * 4).fill(255);
  for (let i = 0; i < N; i++) hdata[i * 4 + 2] = 0; // no hot glow
  const htex = new THREE.DataTexture(hdata, N, 1, THREE.RGBAFormat);
  htex.magFilter = htex.minFilter = THREE.LinearFilter;
  htex.needsUpdate = true;

  const uniforms: Record<string, THREE.IUniform> = {
    uGlyphs: { value: glyphStrip() }, uHealth: { value: htex }, uTime: { value: 0 }, uLen: { value: length },
    uGlyphSize: { value: o.glyphSize ?? 0.21 }, uGain: { value: 5.0 }, uPulse: { value: 2.2 }, uRelight: { value: -1 },
    uBurn: { value: new THREE.Vector4(0, -1e4, 0, 0.6) }, uBurnK: { value: 0 },
    uGold: { value: new THREE.Color("#ffb347") }, uDamaged: { value: new THREE.Color("#ff4a1c") }, uHot: { value: new THREE.Color("#fff0c8") },
  };
  const mat = new THREE.MeshStandardMaterial({ color: "#6a4b2e", roughness: 0.88, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vRope; varying vec3 vWPos;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvRope = uv; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        varying vec2 vRope; varying vec3 vWPos;
        uniform sampler2D uGlyphs, uHealth; uniform float uTime, uLen, uGlyphSize, uGain, uPulse, uRelight, uBurnK;
        uniform vec4 uBurn; uniform vec3 uGold, uDamaged, uHot;
        float lh(float n){ return fract(sin(n * 91.345) * 47453.5453); }
        float gRidge; float gHealth; float gS; float gHot;`)
      .replace("#include <map_fragment>", /* glsl */ `#include <map_fragment>
        gS = vRope.x * uLen;
        vec4 gH = texture2D(uHealth, vec2(vRope.x, 0.5));
        if (gH.g < 0.5) discard;
        gHealth = gH.r; gHot = gH.b;
        // Three strands twisting with a 0.11 m pitch, fine fibres along each strand.
        float ph = fract(vRope.y * 3.0 + gS / 0.11);
        gRidge = sin(ph * 6.2832) * 0.5 + 0.5;
        float fib = 0.5 + 0.5 * sin((vRope.y * 3.0 - gS / 0.11) * 6.2832 * 9.0);
        diffuseColor.rgb *= mix(0.42, 1.08, smoothstep(0.05, 0.7, gRidge)) * (0.9 + 0.12 * fib);
        diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.22, 0.2, 0.19), diffuseColor.rgb, smoothstep(0.0, 0.3, gHealth));`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(0.97, 0.8, gRidge);")
      .replace("#include <normal_fragment_maps>", /* glsl */ `#include <normal_fragment_maps>
        { // bump from the strand ridges (derivative bump mapping)
          float b = gRidge * 0.009;
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          float bx = dFdx(b), by = dFdy(b);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          normal = normalize(abs(det) * normal - sign(det) * (bx * r1 + by * r2));
        }`)
      .replace("#include <emissivemap_fragment>", /* glsl */ `#include <emissivemap_fragment>
        {
          // Glyphs: one per uGlyphSize metres, twice round the rope, each picked by a hash of its cell.
          float u = gS / uGlyphSize, cell = floor(u), fx = fract(u);
          float band = fract(vRope.y * 2.0 + 0.25);
          float gi = floor(lh(cell) * ${GLYPHS}.0);
          vec2 guv = vec2((gi + clamp((fx - 0.12) / 0.76, 0.0, 1.0)) / ${GLYPHS}.0, clamp((band - 0.1) / 0.8, 0.0, 1.0));
          vec2 cont = vec2(u / ${GLYPHS}.0 / 0.76, band / 0.8);
          float g = textureGrad(uGlyphs, guv, dFdx(cont), dFdy(cont)).r;
          g *= step(0.12, fx) * step(fx, 0.88) * step(0.1, band) * step(band, 0.9);
          float hl = gHealth;
          float alive = smoothstep(0.03, 0.2, hl);
          float dmg = 1.0 - smoothstep(0.45, 0.85, hl);
          // Whole rope: a slow wave of light travelling along it, deep enough to see (owner, 16 Dec: "the rope never
          // flickers and have the fading effects anymore").
          float pulse = 0.4 + 0.6 * (0.5 + 0.5 * sin(gS * 0.55 - uTime * uPulse * 0.8));
          // Damaged or shifted rope only: a failing light. A few metres at a time dim together and come back, about
          // twice a second, never below a quarter and never off (owner: "it only reduces its brightness and increases
          // it back"; 15 Dec: not a fast strobe).
          float an = gS * 0.35, tq = uTime * 2.1;
          float tk = smoothstep(0.0, 1.0, fract(tq));
          float fA = mix(lh(floor(an) + floor(tq) * 17.0), lh(floor(an) + (floor(tq) + 1.0) * 17.0), tk);
          float fB = mix(lh(floor(an) + 1.0 + floor(tq) * 17.0), lh(floor(an) + 1.0 + (floor(tq) + 1.0) * 17.0), tk);
          float fl = 0.25 + 0.75 * mix(fA, fB, smoothstep(0.0, 1.0, fract(an)));
          float lvl = alive * mix(pulse, fl, dmg);
          // Relight: dark ahead of the front, a hot front, lit behind it.
          float on = uRelight < 0.0 ? 1.0 : 1.0 - smoothstep(uRelight - 0.04, uRelight + 0.04, gS);
          float front = uRelight < 0.0 ? 0.0 : exp(-abs(gS - uRelight) * 4.0);
          vec3 col = mix(uGold, uDamaged, dmg);
          vec3 e = col * g * lvl * on * uGain + col * 0.07 * alive * (1.0 - dmg) * pulse * on;
          e += uHot * front * (0.5 + 2.5 * g) * 2.0;
          e += mix(uGold, uHot, 0.35) * gHot * g * 2.6 * alive;
          float bd = distance(vWPos, uBurn.xyz);
          float burn = uBurnK * exp(-bd * bd / (uBurn.w * uBurn.w)) * alive;
          e += uHot * burn * (0.8 + 3.0 * g) + vec3(1.0, 0.45, 0.1) * burn * 1.5;
          totalEmissiveRadiance += e;
        }`);
  };
  mat.customProgramCacheKey = () => "the-line";
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "line";
  mesh.castShadow = false;
  mesh.receiveShadow = true;

  return {
    mesh, curve, length, uniforms,
    setHealth(f) {
      for (let i = 0; i < N; i++) hdata[i * 4] = Math.round(THREE.MathUtils.clamp(f((i / (N - 1)) * length), 0, 1) * 255);
      htex.needsUpdate = true;
    },
    burn(p, k = 1, r = 0.6) {
      if (!p || k <= 0) { uniforms.uBurnK.value = 0; return; }
      (uniforms.uBurn.value as THREE.Vector4).set(p.x, p.y, p.z, r);
      uniforms.uBurnK.value = k;
    },
    relight(s) { uniforms.uRelight.value = s; },
    data: hdata, texels: N,
    commit() { htex.needsUpdate = true; },
    update(t) { uniforms.uTime.value = t; },
  };
}

/**
 * The gold scars (BRIEF §4.1): faint gold cracks in the soil along the Line's true path, one ribbon per shifted stretch,
 * all in ONE mesh (draw budget, 15 Dec): each vertex knows its stretch (aSt) and fades by uG[stretch]. Additive, never
 * written to depth.
 */
export function createScars(paths: Array<Array<[number, number]>>, heightAt: HeightAt, width = 0.7) {
  const pos: number[] = [], uv: number[] = [], st: number[] = [], idx: number[] = [];
  paths.forEach((full, k) => {
    const pts = full.filter((_, i) => i % 2 === 0 || i === full.length - 1); // every 0.5 m is plenty for a ground ribbon
    const base = pos.length / 3;
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i];
      const [xa, za] = pts[Math.max(0, i - 1)], [xb, zb] = pts[Math.min(pts.length - 1, i + 1)];
      const tx = xb - xa, tz = zb - za, tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      if (i) s += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      for (const side of [-1, 1]) {
        const px = x + nx * side * width / 2, pz = z + nz * side * width / 2;
        pos.push(px, heightAt(px, pz) + 0.03, pz);
        uv.push(s, side); st.push(k);
      }
      if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("aSt", new THREE.Float32BufferAttribute(st, 1));
  geo.setIndex(idx);
  const gains = new Array(32).fill(1.2);
  const uniforms = { uTime: { value: 0 }, uG: { value: gains }, uCol: { value: new THREE.Color("#ffb040") } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `attribute float aSt; uniform float uG[32]; varying vec2 vUv; varying vec3 vW; varying float vG;
      void main(){ vUv = uv; vG = uG[int(aSt + 0.5)]; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        gl_Position = vG < 0.001 ? vec4(0.0, 0.0, -2.0, 1.0) : projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uCol; varying vec2 vUv; varying vec3 vW; varying float vG;
      vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      // Distance to the nearest Voronoi edge: thin cracks.
      float crack(vec2 p){
        vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
          vec2 g = vec2(x, y), o = h2(i + g); float d = length(g + o - f);
          if (d < d1){ d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
        return d2 - d1;
      }
      void main(){
        float across = abs(vUv.y);
        float c = 1.0 - smoothstep(0.0, 0.13, crack(vW.xz * 2.4));
        float c2 = 1.0 - smoothstep(0.0, 0.09, crack(vW.xz * 6.0 + 3.7));
        // Far away the cracks are smaller than a pixel: fade them to their average cover (no shimmer).
        float fw = length(fwidth(vW.xz));
        c = mix(c, 0.3, smoothstep(0.03, 0.15, fw * 2.4));
        c2 = mix(c2, 0.2, smoothstep(0.03, 0.15, fw * 6.0));
        // A groove pressed into the soil where the rope lay (owner, 16 Dec: "not big as that, it should have a depth
        // on the ground"): a dark trough, lighter lips at its edges, and a thin gold seam glowing in the bottom.
        float trough = 1.0 - smoothstep(0.15, 0.8, across);
        float lip = smoothstep(0.6, 0.85, across) * (1.0 - smoothstep(0.88, 1.0, across));
        float seam = exp(-across * across * 30.0);
        float breathe = 0.75 + 0.25 * sin(uTime * 1.3 + vUv.x * 0.35);
        float k = min(vG, 1.2) / 1.2;
        vec3 col = vec3(0.045, 0.032, 0.022) * trough + vec3(0.42, 0.33, 0.24) * lip
          + uCol * (seam * 1.6 + (c * 0.5 + c2 * 0.25) * seam) * breathe * k;
        float a = max(trough * 0.78, lip * 0.35) * smoothstep(0.0, 0.2, vG) + seam * 0.6 * k;
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "line-scar";
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  return { mesh, uniforms, setGain(i: number, g: number) { gains[i] = g; }, update(t: number) { uniforms.uTime.value = t; } };
}

/** One scar on its own (the look-dev views): the merged mesh with a single ribbon. */
export function createScar(path: Array<[number, number]>, heightAt: HeightAt, width = 0.7) {
  const s = createScars([path], heightAt, width);
  const uGain = { get value() { return s.uniforms.uG.value[0] as number; }, set value(v: number) { s.setGain(0, v); } };
  return { mesh: s.mesh, uniforms: { uTime: s.uniforms.uTime, uGain, uCol: s.uniforms.uCol }, update: s.update };
}
