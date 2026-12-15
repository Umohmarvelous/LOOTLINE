// Paint for the untextured huts in the locked look. Each vertex carries _PAINT = (exposure AO, class, random):
// classes 0 mud wall, 1 thatch, 2 wood, 3 stone, 4 earth floor. Colour = BRIEF §10 palette × a triplanar detail
// borrowed from the ground scan layers (no extra textures), darkened in crevices, lit a little on top faces.
// Per-instance: wall tint from the instance colour, thatch age and detail offset from the instance id.
import * as THREE from "three";

// The BRIEF §10 palette, untinted (realism pass, 14 Dec): the looks tint walls at run time (src/world/sky.ts wallTint).
export const PAINT = { mud: "#C68B59", thatch: "#B98A4A", wood: "#6B4226", stone: "#8A7F72", floor: "#8B5A32" };

/** Look tint on hut walls, thatch and wood (linear multiplier), set per look by src/world/sky.ts. */
export const WALL_TINT = { value: new THREE.Color(1, 1, 1) };

/**
 * Each copy's wall painting (owner, 15 Dec: "Draw so many variations of these type of marking on all and every hut,
 * different variations, add cracks on huts, design the royal house and elders house to look different"): a 64-wide
 * texture of one RGBA record per copy in the village's paint batch (src/world/lodbatch.ts styles): pattern, palette,
 * seed, rank. Only geometry with _paint.w = 1 (the huts' walls) is painted.
 */
export const PAINT_STYLE: THREE.IUniform<THREE.Texture> = { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) };
(PAINT_STYLE.value as THREE.DataTexture).needsUpdate = true;

export function makePaintMaterial(albedo: THREE.Texture): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  const cols = [PAINT.mud, PAINT.thatch, PAINT.wood, PAINT.stone, PAINT.floor].map((c) => new THREE.Color(c));
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uAlb = { value: albedo };
    sh.uniforms.uCol = { value: cols };
    sh.uniforms.uTint = WALL_TINT;
    sh.uniforms.uStyle = PAINT_STYLE;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 _paint;\nvarying vec4 vPaint;\nvarying vec3 vObj;\nvarying vec3 vObjN;\nvarying float vInst;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = _paint; vObj = position; vObjN = normal;
        #if defined(USE_BATCHING)
          vInst = getIndirectIndex(gl_DrawID);
        #elif defined(USE_INSTANCING)
          vInst = float(gl_InstanceID);
        #else
          vInst = 0.0;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        uniform highp sampler2DArray uAlb; uniform vec3 uCol[5]; uniform vec3 uTint; uniform sampler2D uStyle;
        vec2 ph2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
        float pcrack(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(float(x), float(y)), o = ph2(i + g); float d = length(g + o - f);
            if (d < d1){ d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
          return d2 - d1; }
        float pline(float d, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
        float ptri(float x){ return 1.0 - abs(fract(x) * 2.0 - 1.0); }
        // The owner's wall paintings (reference crops, 15 Dec): white lime zigzags between double bands, triangle bands
        // filled black and red with white outlines, diamond lattices, nested diamonds, chevrons. u runs round the wall
        // (m), v up the band (0..1), bh the band's height (m). Returns paint colour in rgb and its cover in a.
        vec4 wallArt(float pat, float pal, float seed, float u, float v, float bh, float aa){
          vec3 W = vec3(0.78, 0.74, 0.66), K = vec3(0.022, 0.018, 0.016), R = vec3(0.34, 0.055, 0.03), Y = vec3(0.52, 0.33, 0.07);
          vec3 A = pal < 0.5 ? K : pal < 1.5 ? R : Y, B = pal < 0.5 ? R : pal < 1.5 ? K : R;
          float p = mix(0.55, 0.95, seed) * bh;                 // the motif's period round the wall
          float edge = max(pline(v - 0.04, 0.035, aa), pline(v - 0.96, 0.035, aa));
          float edge2 = max(pline(v - 0.12, 0.02, aa), pline(v - 0.88, 0.02, aa)) * step(0.5, fract(seed * 7.3));
          float w = 0.06;
          if (pat < 1.5) {          // zigzag between double bands
            float y = 0.2 + 0.6 * ptri(u / p);
            float z = pline((v - y) * bh, w * bh, aa);
            float z2 = pline((v - y - 0.14) * bh, w * 0.6 * bh, aa) * step(0.5, fract(seed * 3.1));
            return vec4(W, max(max(z, z2), max(edge, edge2)));
          } else if (pat < 2.5) {   // triangles, filled black and red, outlined in white
            float t = ptri(u / p), top = 0.12 + 0.76 * t;
            float inside = step(v, top) * step(0.12, v);
            float cell = mod(floor(u / p + 0.5), 2.0);
            float outline = max(pline((v - top) * bh, w * 0.7 * bh, aa), pline((v - 0.12) * bh, w * 0.7 * bh, aa)) * step(v, 0.9);
            vec3 fill = mix(A, B, cell);
            vec3 c = mix(fill, W, outline);
            return vec4(c, max(max(inside, outline), edge));
          } else if (pat < 3.5) {   // diamond lattice in white over a band of ochre
            float d1 = fract((u + v * bh) / p), d2 = fract((u - v * bh) / p);
            float l = max(pline((d1 - 0.5) * p, w * 0.6 * bh, aa), pline((d2 - 0.5) * p, w * 0.6 * bh, aa));
            vec3 c = mix(B * 0.9, W, l);
            return vec4(c, max(0.92, edge) * step(0.06, v) * step(v, 0.94) + edge);
          } else if (pat < 4.5) {   // nested diamonds, black, white and red
            float fu = fract(u / p) - 0.5, fv = v - 0.5;
            float d = abs(fu) * 2.0 * (p / bh) + abs(fv) * 2.0;
            float ring = floor(d * 3.0);
            float m = step(d, 1.0);
            vec3 c = mod(ring, 3.0) < 0.5 ? W : mod(ring, 3.0) < 1.5 ? A : B;
            float gap = pline(fract(d * 3.0) - 0.5, 0.42, aa * 3.0);
            return vec4(c, max(m * gap, edge));
          } else {                  // chevrons, stacked
            float x = abs(fract(u / p) - 0.5) * p / bh;
            float k = fract((v + x) * 3.0);
            float stripe = pline((k - 0.5) * bh / 3.0, 0.11 * bh / 3.0, aa);
            vec3 c = mod(floor((v + x) * 3.0), 2.0) < 0.5 ? W : A;
            return vec4(c, max(stripe, edge) * step(0.06, v) * step(v, 0.94));
          }
        }
        varying vec4 vPaint; varying vec3 vObj; varying vec3 vObjN; varying float vInst;
        float lum(vec4 c){ return dot(c.rgb, vec3(0.3, 0.55, 0.15)); }
        float tri(float layer, vec3 p, vec3 n, float s){
          vec3 w = pow(abs(normalize(n)), vec3(4.0)); w /= (w.x + w.y + w.z);
          return lum(texture(uAlb, vec3(p.zy / s, layer))) * w.x + lum(texture(uAlb, vec3(p.xz / s, layer))) * w.y + lum(texture(uAlb, vec3(p.xy / s, layer))) * w.z;
        }
        float hsh(float n){ return fract(sin(n * 12.9898 + 1.7) * 43758.5453); }`)
      .replace("#include <map_fragment>", /* glsl */ `
        float cls = floor(vPaint.y * 5.0 + 0.5);
        float ao = vPaint.x;
        float ir = hsh(vInst), ir2 = hsh(vInst + 7.31);
        vec3 p = vObj + vec3(ir * 13.0, 0.0, ir2 * 7.0);
        vec3 base;
        if (cls < 0.5) {
          base = uCol[0] * (0.62 + 0.75 * tri(2.0, p, vObjN, 2.4));
          #ifdef USE_COLOR
            base *= vColor;
          #endif
          if (vPaint.w > 0.5) {
            // A hut's wall: its painting (style per copy) and its cracks.
            vec4 st = texelFetch(uStyle, ivec2(int(vInst + 0.5) % 64, int(vInst + 0.5) / 64), 0);
            float pat = floor(st.x * 5.0 + 0.5), pal = floor(st.y * 2.0 + 0.5), seed = st.z, rank = floor(st.w * 2.0 + 0.5);
            float ang = atan(vObj.z, vObj.x), rad = max(length(vObj.xz), 0.5);
            float u = ang * rad, h = vObj.y;
            float aa = max(fwidth(u), fwidth(h)) * 0.75 + 0.002;
            float wear = 0.75 + 0.25 * tri(2.0, p * 3.1, vObjN, 0.6);
            // The main band (lower on the common huts); elders and priests carry a second band and larger motifs.
            float b0 = mix(0.5, 0.7, seed), bh = mix(0.7, 1.0, fract(seed * 5.7)) * (rank > 0.5 ? 1.2 : 1.0);
            // Some walls are washed red ochre below the band (as on the reference walls); the band then sits on it.
            if (pal > 0.5 && pal < 1.5 && h < b0 && fract(seed * 11.3) > 0.4) base = mix(base, vec3(0.3, 0.075, 0.04) * (0.8 + 0.4 * tri(2.0, p * 2.0, vObjN, 1.0)), 0.85 * wear);
            if (pat > 0.5 && h > b0 && h < b0 + bh) {
              vec4 art = wallArt(pat, pal, seed, u, (h - b0) / bh, bh, aa);
              base = mix(base, art.rgb * (0.85 + 0.3 * tri(2.0, p * 1.7, vObjN, 1.2)), art.a * wear);
            }
            if (rank > 0.5) {
              float c0 = b0 + bh + 0.22, ch = 0.38;
              if (h > c0 && h < c0 + ch) {
                vec4 art = wallArt(mod(pat + 2.0, 5.0) + 1.0, mod(pal + 1.0, 3.0), fract(seed * 3.3), u, (h - c0) / ch, ch, aa);
                base = mix(base, art.rgb, art.a * wear);
              }
              // Priest's house: white-washed above the bands.
              if (rank > 1.5 && h > c0 + ch) base = mix(base, vec3(0.7, 0.66, 0.58) * (0.8 + 0.3 * tri(2.0, p, vObjN, 2.0)), 0.85);
            }
            // Cracks: thin dark lines in the dried mud, thicker toward the ground, in patches.
            vec2 cq = vec2(u, h) * mix(1.6, 2.4, seed) + seed * 17.0;
            float cm = smoothstep(0.35, 0.65, tri(3.0, p * 0.5 + seed * 9.0, vObjN, 3.0));
            float cr = 1.0 - smoothstep(0.0, mix(0.035, 0.06, smoothstep(1.2, 0.0, h)), pcrack(cq));
            float cr2 = 1.0 - smoothstep(0.0, 0.025, pcrack(cq * 2.7 + 3.1));
            base *= 1.0 - (cr * 0.75 + cr2 * 0.35) * cm;
          }
        } else if (cls < 1.5) {
          float ang = atan(vObj.z, vObj.x), rad = max(length(vObj.xz), 0.6);
          float s = lum(texture(uAlb, vec3(vec2(ang * rad * 1.7, vObj.y * 0.2) + vec2(ir, ir2), 1.0)));
          base = uCol[1] * mix(vec3(1.0), vec3(0.8, 0.76, 0.7), ir2) * (0.45 + 1.0 * s);
        } else if (cls < 2.5) {
          float g = lum(texture(uAlb, vec3(vec2(p.x + p.z, p.y * 0.1) * 1.4, 4.0)));
          base = uCol[2] * (0.55 + 0.9 * g);
        } else if (cls < 3.5) {
          base = uCol[3] * (0.5 + 0.95 * tri(3.0, p, vObjN, 1.7));
        } else {
          base = uCol[4] * (0.65 + 0.6 * tri(0.0, p, vObjN, 3.0));
        }
        float up = clamp(normalize(vObjN).y, 0.0, 1.0);
        base *= mix(0.5, 1.07, ao) * (0.93 + 0.14 * up);
        diffuseColor.rgb = base * uTint;`)
      .replace("#include <color_fragment>", "")
      .replace("#include <aomap_fragment>", "reflectedLight.indirectDiffuse *= mix(0.4, 1.0, vPaint.x);");
  };
  mat.customProgramCacheKey = () => "paint";
  return mat;
}
