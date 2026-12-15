// Mythic guards (owner's prompt, 15 Dec: "Mythic Polish" for the African guards, light enough for the web). Each guard is
// the African Warrior (minglanders1, CC BY 4.0, the same body and rig as Ajire) with its own mythic skin, palette, glyph
// light, aura and effects. Nothing here is a model: skins are a shader on the warrior's own texture, auras are one
// shared point cloud, and every effect is a pooled quad, ribbon or point. Full design: docs/specs/mythic_guards.md.
//   Askari  Òṣùpá, the Moon-Leopard Sentinel   moon & shadow     Moon Silver & Obsidian
//   Nyati   Ṣàngó's Thunder Buffalo            lightning & storm Thunder Red & White-hot
//   Mganga  Aido-Hwedo's Tide-Priest           water & serpent   Lagoon Teal & Pearl
//   Ngome   the Granite King of the Great Walls earth & stone    Malachite & Granite
//   Nyota   Ìràwọ̀, the Sun-Crowned             fire & sun        Solar Gold & Ivory
import * as THREE from "three";
import { glyphStrip, GLYPHS } from "./glyphs";
import type { GuardKind } from "./figures";

export const KINDS: GuardKind[] = ["askari", "nyati", "mganga", "ngome", "nyota"];
export const ELEMENT: Record<GuardKind, number> = { askari: 0, nyati: 1, mganga: 2, ngome: 3, nyota: 4 };

export interface Mythic {
  title: string; theme: string; palette: string; ability: string; burst: string;
  glow: string; glow2: string; skinA: string; skinB: string; clothA: string; clothB: string; accent: string;
}

export const MYTHIC: Record<GuardKind, Mythic> = {
  askari: { title: "Òṣùpá, the Moon-Leopard Sentinel", theme: "Moon and shadow", palette: "Moon Silver & Obsidian",
    ability: "Leopard's Veil", burst: "Eclipse Pounce",
    glow: "#b9d4ff", glow2: "#eef4ff", skinA: "#06070b", skinB: "#323a4c", clothA: "#121419", clothB: "#8f9bb0", accent: "#e2eaf6" },
  nyati: { title: "Ṣàngó's Thunder Buffalo", theme: "Lightning and storm", palette: "Thunder Red & White-hot",
    ability: "Ṣàngó's Leap", burst: "Thunderhoof",
    glow: "#ff3a26", glow2: "#fff0dc", skinA: "#0d0a0b", skinB: "#3c2c2c", clothA: "#520a07", clothB: "#ece1d1", accent: "#fff3e4" },
  mganga: { title: "Aido-Hwedo's Tide-Priest", theme: "Water and serpent", palette: "Lagoon Teal & Pearl",
    ability: "Aido-Hwedo's Coil", burst: "Tidal Crown",
    glow: "#25f0da", glow2: "#effffb", skinA: "#021817", skinB: "#0f5f59", clothA: "#072636", clothB: "#d2ece7", accent: "#f2fbf8" },
  ngome: { title: "The Granite King of the Great Walls", theme: "Earth and stone", palette: "Malachite & Granite",
    ability: "Walls of the Ancients", burst: "Kingdom of Stone",
    glow: "#38ff86", glow2: "#c4ffd8", skinA: "#3a3734", skinB: "#938d84", clothA: "#0d3922", clothB: "#cba45e", accent: "#ddd6c7" },
  nyota: { title: "Ìràwọ̀, the Sun-Crowned", theme: "Fire and sun", palette: "Solar Gold & Ivory",
    ability: "Sunrise Crown", burst: "Solar Flare",
    glow: "#ffbd30", glow2: "#fff3d2", skinA: "#7a4e10", skinB: "#ffd879", clothA: "#d9c08c", clothB: "#fff8e8", accent: "#ffe6a0" },
};

const lin = (hex: string) => new THREE.Color(hex);
const COL_A = KINDS.map((k) => lin(MYTHIC[k].glow));
const COL_B = KINDS.map((k) => lin(MYTHIC[k].glow2));
export const glowOf = (k: GuardKind) => COL_A[ELEMENT[k]];

// ------------------------------------------------------------------ the mythic skin

export interface MythicUniforms {
  uTime: THREE.IUniform<number>; uPower: THREE.IUniform<number>; uFlash: THREE.IUniform<number>;
  uDissolve: THREE.IUniform<number>; uVeil: THREE.IUniform<number>;
}

/** Uniforms and helpers shared by both mythic skins (GLSL). */
const MYTHIC_COMMON = /* glsl */ `
        varying vec3 vBind;
        uniform float uEl, uTime, uPower, uFlash, uDissolve, uVeil;
        uniform vec3 uSkinA, uSkinB, uClothA, uClothB, uAccent, uGlow, uGlow2;
        uniform sampler2D uGlyphs;
        float mR, mM, mDn; vec3 mEm;
        const float BAYER[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
        float mh(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float mn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(mh(i), mh(i + vec3(1,0,0)), f.x), mix(mh(i + vec3(0,1,0)), mh(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(mh(i + vec3(0,0,1)), mh(i + vec3(1,0,1)), f.x), mix(mh(i + vec3(0,1,1)), mh(i + vec3(1,1,1)), f.x), f.y), f.z); }
        vec2 mh2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
        vec2 mcell(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(float(x), float(y)), o = mh2(i + g); float d = length(g + o - f);
            if (d < d1){ d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
          return vec2(d1, d2 - d1); }
        vec3 mhsv(vec3 c){ vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
          vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y);
          return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x); }
        float mglyph(vec2 uv){ float gi = floor(fract(sin(floor(uv.x) * 12.9 + floor(uv.y) * 4.1) * 4375.5) * ${GLYPHS}.0);
          return texture2D(uGlyphs, vec2((gi + fract(uv.x)) / ${GLYPHS}.0, fract(uv.y))).r; }
        // Body coordinates: arms run along x in the bind pose, so they get their own wrap.
        vec2 mbody(vec3 p){ float ax = abs(p.x); if (ax > 0.22 && p.y > 1.15) return vec2(p.x * 8.0, atan(p.y - 1.42, p.z) * 1.3);
          return vec2(atan(p.x, p.z) * 2.2, p.y * 8.0); }`;

/**
 * The element on bare skin (GLSL; both skins use it). In: p (bind-pose position), uv (body coordinates), arm, lum
 * (0..1 tone of the base), t. Out: skin (colour), em (glyph light), rough, metal.
 */
const ELEMENT_SKIN = /* glsl */ `
          if (uEl < 0.5) {
            // Òṣùpá: polished obsidian, silver leopard rosettes, Nsibidi glyph bands on the forearms; a slow 50 bpm pulse.
            float beat = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * 5.24), 6.0);
            vec2 c = mcell(uv * 1.15);
            float ros = 1.0 - smoothstep(0.03, 0.08, abs(c.x - 0.32));
            skin = mix(skin, uSkinB * 1.6, ros * 0.55);
            em += uGlow * ros * 0.28 * beat;
            if (arm && ax > 0.44 && ax < 0.62) em += uGlow * mglyph(vec2(ax * 14.0, fract(atan(p.y - 1.42, p.z) / 6.2832 * 3.0))) * 1.3 * beat;
            rough = 0.2; metal = 0.15;
          } else if (uEl < 1.5) {
            // Ṣàngó: storm-charred basalt split by red lightning veins that flicker like a storm, not a heartbeat.
            vec2 c = mcell(uv * 1.4);
            float vein = 1.0 - smoothstep(0.0, 0.04, c.y);
            float fl = step(0.38, mn(vec3(uv * 0.6, t * 5.0))) * (0.55 + 0.45 * mn(vec3(uv * 3.0, t * 19.0)));
            em += mix(uGlow, uGlow2, fl * 0.5) * vein * (0.35 + 1.6 * fl);
            skin = mix(skin, uSkinB * 0.6, vein * 0.5);
            rough = 0.55;
          } else if (uEl < 2.5) {
            // Tide-Priest: living water, caustic light running over deep teal, serpent scales on the arms.
            float a = sin(uv.x * 3.1 + t * 1.3 + sin(uv.y * 2.3 - t)) * sin(uv.y * 2.7 - t * 1.1 + sin(uv.x * 1.9 + t * 0.7));
            float cau = pow(abs(a), 5.0);
            em += uGlow * cau * 0.9 + uGlow2 * pow(cau, 3.0) * 0.6;
            if (arm) { vec2 c = mcell(vec2(uv.x * 2.2, uv.y * 3.0 + uv.x * 0.6)); em += uGlow * (1.0 - smoothstep(0.0, 0.05, c.y)) * 0.35; }
            skin = mix(skin, uSkinB * 1.3, cau * 0.6);
            rough = 0.14; metal = 0.25;
          } else if (uEl < 3.5) {
            // Granite King: speckled granite with glowing malachite veins and cracks; a deep, slow 40 bpm glow.
            float beat = 0.5 + 0.5 * sin(t * 4.19);
            float speck = mn(p * 90.0);
            skin = mix(uSkinA, uSkinB, clamp(speck * 0.75 + lum * 0.7, 0.0, 1.0));
            float band = sin((p.x * 1.3 + p.y * 2.1 + p.z) * 38.0 + mn(p * 6.0) * 9.0);
            float mal = smoothstep(0.62, 0.92, band) * smoothstep(0.35, 0.6, mn(p * 3.5));
            vec2 c = mcell(uv * 0.85);
            float crack = 1.0 - smoothstep(0.0, 0.03, c.y);
            skin = mix(skin, vec3(0.02, 0.22, 0.11), mal * 0.85);
            em += uGlow * (mal * 1.1 + crack * 0.7) * (0.45 + 0.55 * beat);
            rough = 0.88;
          } else {
            // Sun-Crowned: gold-infused skin with solar glyph tattoos on the arms and chest, a steady radiant shimmer.
            skin = mix(uSkinA, uSkinB, clamp(lum * 1.7, 0.0, 1.0));
            float sh = 0.85 + 0.15 * sin(t * 3.0 + p.y * 9.0);
            bool chest = !arm && p.y > 1.12 && p.y < 1.48 && p.z > 0.0;
            if (arm) em += uGlow * mglyph(vec2(ax * 12.0, fract(atan(p.y - 1.42, p.z) / 6.2832 * 2.0))) * 1.5 * sh;
            if (chest) em += uGlow * mglyph(vec2(atan(p.x, p.z) * 4.0 + 8.0, fract((p.y - 1.12) / 0.18))) * 1.2 * sh;
            em += uGlow * 0.06;
            rough = 0.28; metal = 0.85;
          }`;

/**
 * The warrior's own material, re-dressed: his albedo is split into bare skin, dyed cloth and pale beads/feathers by its
 * saturation and value; the skin becomes the element (obsidian, storm basalt, living water, granite, gold), the cloth
 * takes the palette with its woven pattern kept, and glyph light pulses on the skin in the element's rhythm. A fresnel
 * rim is the aura's edge. uDissolve (0..1) eats the body away with a glowing edge (spawn and death); uVeil dithers it
 * to a shimmer (the Askari's Leopard's Veil); uPower brightens everything (abilities); uFlash is the hit flash.
 */
export function mythicMaterial(base: THREE.MeshStandardMaterial, kind: GuardKind): THREE.MeshStandardMaterial {
  const M = MYTHIC[kind];
  const m = base.clone();
  m.color.set(0xffffff);
  const u = {
    uEl: { value: ELEMENT[kind] }, uTime: { value: 0 }, uPower: { value: 0 }, uFlash: { value: 0 }, uDissolve: { value: 0 }, uVeil: { value: 0 },
    uSkinA: { value: lin(M.skinA) }, uSkinB: { value: lin(M.skinB) }, uClothA: { value: lin(M.clothA) }, uClothB: { value: lin(M.clothB) },
    uAccent: { value: lin(M.accent) }, uGlow: { value: lin(M.glow) }, uGlow2: { value: lin(M.glow2) }, uGlyphs: { value: glyphStrip() },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBind;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBind = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${MYTHIC_COMMON}`)
      .replace("#include <map_fragment>", /* glsl */ `#include <map_fragment>
        {
          vec3 p = vBind; float ax = abs(p.x);
          bool arm = ax > 0.22 && p.y > 1.15;
          mDn = mn(p * 14.0) * 0.7 + mn(p * 37.0) * 0.3;
          if (mDn < uDissolve) discard;
          if (uVeil > 0.001) { ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0)); if (BAYER[q.x + q.y * 4] / 16.0 < uVeil * 0.75) discard; }
          vec3 s = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));
          vec3 hsv = mhsv(s);
          float lum = dot(s, vec3(0.3, 0.59, 0.11));
          // Measured on the warrior's texture: bare skin is a mauve brown (saturation ~0.6, value ~0.4); dyed cloth is
          // redder or brighter (saturation > 0.76 or value > 0.6); feathers and beads are pale.
          float light = (1.0 - smoothstep(0.26, 0.36, hsv.y)) * smoothstep(0.45, 0.55, hsv.z);
          float cloth = max(smoothstep(0.72, 0.8, hsv.y), smoothstep(0.56, 0.64, hsv.z)) * (1.0 - light);
          float skinM = clamp(1.0 - cloth - light, 0.0, 1.0);
          vec2 uv = mbody(p);
          vec3 skin = mix(uSkinA, uSkinB, clamp(lum * 1.8, 0.0, 1.0));
          vec3 em = vec3(0.0); float rough = 0.6, metal = 0.0;
          float t = uTime;
          ${ELEMENT_SKIN}
          vec3 dyed = mix(uClothA, uClothB, smoothstep(0.12, 0.85, lum * 1.4));
          vec3 pale = uAccent * (0.55 + 0.6 * lum);
          diffuseColor.rgb = skin * skinM + dyed * cloth + pale * light;
          mR = mix(rough, 0.82, cloth + light);
          mM = metal * skinM;
          mEm = em * skinM;
        }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mR;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mM;")
      .replace("#include <emissivemap_fragment>", /* glsl */ `#include <emissivemap_fragment>
        {
          float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += mEm * (1.0 + uPower * 1.6) + uGlow * fr * (0.4 + uPower * 1.1 + uVeil * 0.9) + vec3(uFlash);
          if (uDissolve > 0.0) totalEmissiveRadiance += uGlow2 * 5.0 * (1.0 - smoothstep(0.0, 0.07, mDn - uDissolve));
        }`);
  };
  m.customProgramCacheKey = () => "mythic-guard";
  return m;
}

/**
 * The mythic skin on the mannequin (owner, 15 Dec: "the mannequin model operator for all guard body structure"). The
 * mannequin ("Stichless Mannequin" by arvelmay, CC BY 4.0) has no texture, so the African warrior's dress is painted
 * from the bind pose, and the rest of the body is the element: a wrap skirt in the guard's own cloth (leopard hide,
 * Ṣàngó's red and white, indigo adire, kente blocks, a royal ivory robe), a cowrie belt, crossed leather straps, a bead
 * collar, armbands, wrist cuffs, ankle beads and a headband. Same uniforms and effects as mythicMaterial().
 */
export function mythicMannequin(kind: GuardKind): THREE.MeshStandardMaterial {
  const M = MYTHIC[kind];
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0 });
  const u = {
    uEl: { value: ELEMENT[kind] }, uTime: { value: 0 }, uPower: { value: 0 }, uFlash: { value: 0 }, uDissolve: { value: 0 }, uVeil: { value: 0 },
    uSkinA: { value: lin(M.skinA) }, uSkinB: { value: lin(M.skinB) }, uClothA: { value: lin(M.clothA) }, uClothB: { value: lin(M.clothB) },
    uAccent: { value: lin(M.accent) }, uGlow: { value: lin(M.glow) }, uGlow2: { value: lin(M.glow2) }, uGlyphs: { value: glyphStrip() },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBind;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBind = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${MYTHIC_COMMON}`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        {
          vec3 p = vBind; float ax = abs(p.x), ang = atan(p.x, p.z);
          bool arm = ax > 0.2 && p.y > 1.25;
          bool head = p.y > 1.5 && ax < 0.17;
          mDn = mn(p * 14.0) * 0.7 + mn(p * 37.0) * 0.3;
          if (mDn < uDissolve) discard;
          if (uVeil > 0.001) { ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0)); if (BAYER[q.x + q.y * 4] / 16.0 < uVeil * 0.75) discard; }
          vec2 uv = mbody(p);
          float t = uTime, lum = 0.35 + 0.3 * mn(p * 24.0);
          // ---- the dress ----
          float cloth = 0.0, light = 0.0, leather = 0.0;
          float hem = uEl > 3.5 ? 0.16 : 0.5 + 0.07 * sin(ang + 0.7);               // Nyota's robe to the ankles
          if (!arm && p.y < 1.02 && p.y > hem) cloth = 1.0;                           // wrap skirt
          if (!arm && abs(p.y - 1.0) < 0.032) { cloth = 0.0; leather = 1.0; }         // belt
          if (!arm && p.y > 1.02 && p.y < 1.45) {                                     // crossed straps
            float s1 = abs(p.y - 1.24 - 0.62 * p.x), s2 = abs(p.y - 1.24 + 0.62 * p.x);
            if (min(s1, s2) < 0.032) leather = 1.0;
          }
          bool collar = !arm && p.y > 1.4 && p.y < 1.46 && ax < 0.2;
          bool bands = arm && (abs(ax - 0.36) < 0.024 || abs(ax - 0.69) < 0.022);
          bool ankle = !arm && p.y > 0.115 && p.y < 0.16;
          bool band = head && abs(p.y - 1.715) < 0.016;
          if (collar || bands || ankle || band) { light = 1.0; cloth = 0.0; leather = 0.0; }
          if (p.y < 0.105) leather = 1.0;                                              // sandals
          // Cloth patterns, one per guard.
          vec3 dyed;
          float cu = ang * 3.0, cv = p.y * 12.0;
          if (uEl < 0.5) {            // leopard hide: rosettes on silver-grey
            vec2 c = mcell(vec2(cu * 1.3, cv * 0.9)); float r = smoothstep(0.08, 0.02, abs(c.x - 0.3)) + smoothstep(0.14, 0.0, c.x);
            dyed = mix(uClothB, uClothA, clamp(r, 0.0, 1.0));
          } else if (uEl < 1.5) {     // Ṣàngó: bold red and white stripes with a bone border
            float st = step(0.5, fract(cu * 1.6));
            dyed = mix(uClothA, uClothB, st); if (p.y < hem + 0.05) dyed = uClothB;
          } else if (uEl < 2.5) {     // indigo adire: resist-dye circles and lines
            vec2 g = fract(vec2(cu * 1.2, cv * 0.9)) - 0.5; float ring = abs(length(g) - 0.28);
            dyed = mix(uClothA, uClothB, (1.0 - smoothstep(0.03, 0.07, ring)) * 0.8);
            dyed = mix(dyed, uClothB * 0.8, (1.0 - smoothstep(0.01, 0.03, abs(fract(cv * 0.5) - 0.5))) * 0.5);
          } else if (uEl < 3.5) {     // kente: woven blocks in malachite and ochre with thin black lines
            vec2 b = floor(vec2(cu * 2.0, cv * 1.2)); float ch = mod(b.x + b.y, 2.0);
            dyed = mix(uClothA, uClothB, ch);
            vec2 f = fract(vec2(cu * 2.0, cv * 1.2)); dyed *= 1.0 - 0.75 * step(0.88, max(f.x, f.y));
            dyed = mix(dyed, uClothB, step(0.4, f.y) * step(f.y, 0.5) * (1.0 - ch) * 0.7);
          } else {                    // royal ivory robe with gold borders
            dyed = uClothB * (0.92 + 0.08 * sin(cu * 6.0));
            float bd = step(0.86, fract(p.y * 4.0)) + step(p.y, hem + 0.06);
            dyed = mix(dyed, vec3(1.0, 0.72, 0.25), clamp(bd, 0.0, 1.0));
          }
          dyed *= 0.85 + 0.15 * mn(p * 60.0);
          vec3 leath = mix(vec3(0.07, 0.04, 0.025), uClothA * 0.5, 0.35) * (0.8 + 0.4 * mn(p * 80.0));
          // Beads and cowries: pale dots in the accent; gold on Nyota.
          float bead = smoothstep(0.5, 0.2, length(fract(vec2(cu * 8.0, p.y * 90.0)) - 0.5));
          vec3 pale = mix(uAccent * 0.55, uAccent * 1.15, bead);
          if (uEl > 3.5) pale = mix(vec3(0.5, 0.32, 0.08), vec3(1.0, 0.78, 0.35), bead);
          float skinM = clamp(1.0 - cloth - light - leather, 0.0, 1.0);
          // ---- the element on the skin ----
          vec3 skin = mix(uSkinA, uSkinB, clamp(lum * 1.8, 0.0, 1.0));
          vec3 em = vec3(0.0); float rough = 0.6, metal = 0.0;
          ${ELEMENT_SKIN}
          // Hair: close braids on the crown (not on Nyota, who wears the crown mask).
          if (head && p.y > 1.735 && uEl < 3.5) { float br = abs(fract(ang * 5.0) - 0.5); skin = mix(vec3(0.02), vec3(0.06, 0.05, 0.05), smoothstep(0.1, 0.4, br)); em *= 0.0; rough = 0.8; metal = 0.0; }
          diffuseColor.rgb = skin * skinM + dyed * cloth + leath * leather + pale * light;
          mR = mix(rough, 0.85, cloth + leather) * (1.0 - light * 0.5);
          mM = metal * skinM + (uEl > 3.5 ? light * 0.85 : light * 0.2);
          mEm = em * skinM + uGlow * light * bead * 0.25;
          // Mythic eyes: two slits of the element's light on the mannequin's smooth face.
          if (head && p.z > 0.05 && abs(p.y - 1.645) < 0.009 && abs(ax - 0.034) < 0.016) { mEm += uGlow2 * 3.0 + uGlow * 2.0; diffuseColor.rgb = uGlow; }
        }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mR;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mM;")
      .replace("#include <emissivemap_fragment>", /* glsl */ `#include <emissivemap_fragment>
        {
          float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += mEm * (1.0 + uPower * 1.6) + uGlow * fr * (0.4 + uPower * 1.1 + uVeil * 0.9) + vec3(uFlash);
          if (uDissolve > 0.0) totalEmissiveRadiance += uGlow2 * 5.0 * (1.0 - smoothstep(0.0, 0.07, mDn - uDissolve));
        }`);
  };
  m.customProgramCacheKey = () => "mythic-mannequin";
  return m;
}

/**
 * Gear in the guard's palette: the file's own painted texture kept (wood grain, steel, leather), nudged toward the
 * palette, with a faint glow in the guard's colour (weapons glow more than shields: colour pops on focal points).
 */
export function mythicGear(m: THREE.MeshStandardMaterial, kind: GuardKind, glow = 0.2): THREE.MeshStandardMaterial {
  const M = MYTHIC[kind], c = m.clone();
  const tint: Record<GuardKind, [string, number]> = { askari: ["#9aa6bd", 0.35], nyati: ["#3a1a16", 0.45], mganga: ["#3fb7aa", 0.3], ngome: ["#8d877c", 0.4], nyota: ["#ffcf6a", 0.55] };
  const [tc, tk] = tint[kind];
  c.color.lerp(lin(tc), tk);
  c.emissive = lin(M.glow); c.emissiveIntensity = glow;
  if (kind === "nyota") { c.metalness = 0.85; c.roughness = 0.3; }
  if (kind === "askari") { c.metalness = 0.55; c.roughness = 0.32; }
  if (kind === "ngome") { c.roughness = 0.85; c.metalness = 0.05; }
  if (kind === "nyati") { c.metalness = 0.6; c.roughness = 0.35; }
  return c;
}

// ------------------------------------------------------------------ shared point sprites

const POINT_VS = /* glsl */ `
  attribute vec3 aCol; attribute float aSize; uniform float uPx; varying vec3 vCol;
  void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPx / max(0.1, -mv.z); }`;
const POINT_FS = /* glsl */ `
  varying vec3 vCol;
  void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vCol * exp(-r * 3.2), 1.0); }`;

/** CPU particles in one draw: sparks, embers, shards, droplets, trails. Colour fades with life. */
export class Particles {
  readonly cap: number; n = 0;
  private P: Float32Array; private V: Float32Array; private C: Float32Array; private L: Float32Array; private ML: Float32Array;
  private S: Float32Array; private G: Float32Array; private D: Float32Array;
  readonly pts: THREE.Points; readonly mat: THREE.ShaderMaterial;
  constructor(scene: THREE.Scene, cap = 900) {
    this.cap = cap;
    this.P = new Float32Array(cap * 3); this.V = new Float32Array(cap * 3); this.C = new Float32Array(cap * 3);
    this.L = new Float32Array(cap); this.ML = new Float32Array(cap); this.S = new Float32Array(cap); this.G = new Float32Array(cap); this.D = new Float32Array(cap);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("aCol", new THREE.BufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({ uniforms: { uPx: { value: 500 } }, vertexShader: POINT_VS, fragmentShader: POINT_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.pts = new THREE.Points(geo, this.mat);
    this.pts.frustumCulled = false; this.pts.renderOrder = 5;
    scene.add(this.pts);
  }
  emit(p: THREE.Vector3, v: THREE.Vector3, c: THREE.Color, size: number, life: number, grav = 0, drag = 0) {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.P.set([p.x, p.y, p.z], i * 3); this.V.set([v.x, v.y, v.z], i * 3); this.C.set([c.r, c.g, c.b], i * 3);
    this.L[i] = life; this.ML[i] = life; this.S[i] = size; this.G[i] = grav; this.D[i] = drag;
  }
  update(dt: number) {
    const { P, V, C, L, ML, S, G, D } = this;
    const pos = this.pts.geometry.attributes.position as THREE.BufferAttribute, col = this.pts.geometry.attributes.aCol as THREE.BufferAttribute;
    const size = this.pts.geometry.attributes.aSize as THREE.BufferAttribute;
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      L[i] -= dt; if (L[i] <= 0) continue;
      const k = Math.exp(-D[i] * dt);
      V[i * 3] *= k; V[i * 3 + 1] = V[i * 3 + 1] * k - G[i] * dt; V[i * 3 + 2] *= k;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      if (w !== i) { for (let j = 0; j < 3; j++) { P[w * 3 + j] = P[i * 3 + j]; V[w * 3 + j] = V[i * 3 + j]; C[w * 3 + j] = C[i * 3 + j]; } L[w] = L[i]; ML[w] = ML[i]; S[w] = S[i]; G[w] = G[i]; D[w] = D[i]; }
      const f = L[w] / ML[w], a = f * f * (3 - 2 * f);
      pos.setXYZ(w, P[w * 3], P[w * 3 + 1], P[w * 3 + 2]);
      col.setXYZ(w, C[w * 3] * a, C[w * 3 + 1] * a, C[w * 3 + 2] * a);
      size.setX(w, S[w] * (0.6 + 0.4 * a));
      w++;
    }
    this.n = w;
    this.pts.geometry.setDrawRange(0, w);
    pos.needsUpdate = col.needsUpdate = size.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ auras: one point cloud for every guard

/**
 * The passive aura round each guard, all in one draw: each slot is a guard (centre, scale, element, power) and its
 * points move in the vertex shader (moon dust falling; storm arcs and embers; a water helix; pebbles orbiting low; a
 * crown of light and rising gold). No per-frame geometry.
 */
export function createAuraField(scene: THREE.Scene, slots = 8, per = 30) {
  const n = slots * per;
  const geo = new THREE.BufferGeometry();
  const seed = new Float32Array(n), slot = new Float32Array(n);
  for (let i = 0; i < n; i++) { seed[i] = Math.random(); slot[i] = Math.floor(i / per); }
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  geo.setAttribute("aSlot", new THREE.BufferAttribute(slot, 1));
  const C = Array.from({ length: slots }, () => new THREE.Vector4(0, -999, 0, 0));
  const K = new Array<number>(slots).fill(0), Pw = new Array<number>(slots).fill(0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 500 }, uC: { value: C }, uK: { value: K }, uP: { value: Pw }, uA: { value: COL_A }, uB: { value: COL_B } },
    vertexShader: /* glsl */ `
      uniform float uTime, uPx; uniform vec4 uC[${slots}]; uniform float uK[${slots}]; uniform float uP[${slots}]; uniform vec3 uA[5]; uniform vec3 uB[5];
      attribute float aSeed, aSlot; varying vec3 vCol; varying float vA;
      void main(){
        int si = int(aSlot + 0.5); vec4 c = uC[si]; float k = uK[si]; float pw = uP[si];
        float s = aSeed, s2 = fract(s * 7.13 + 0.17), s3 = fract(s * 13.71 + 0.53), t = uTime;
        vec3 o = vec3(0.0); float sz = 0.06, a = 1.0, mc = s2;
        if (k < 0.5) {
          float ang = s * 6.2832 + t * 0.25, r = 0.32 + 0.38 * s2, y = 2.3 - fract(t * 0.16 + s3) * 2.3;
          o = vec3(cos(ang) * r, y, sin(ang) * r); sz = 0.045 + 0.04 * s2; a = smoothstep(0.0, 0.3, y) * smoothstep(2.3, 1.8, y) * 0.8;
        } else if (k < 1.5) {
          if (s < 0.45) { float ang = s * 40.0 + t * (3.0 + s2 * 2.0), r = 0.42 + 0.06 * sin(t * 23.0 + s * 50.0);
            o = vec3(cos(ang) * r, 1.15 + 0.5 * s2 + 0.05 * sin(t * 31.0 + s * 9.0), sin(ang) * r);
            a = step(0.45, fract(sin(floor(t * 14.0) + s * 91.7) * 437.5)); sz = 0.05; mc = 0.9; }
          else { float y = fract(t * 0.55 + s3) * 2.4, ang = s * 6.2832 + y * 1.3, r = 0.28 + 0.4 * s2;
            o = vec3(cos(ang) * r, y, sin(ang) * r); sz = 0.04 + 0.03 * s2; a = (1.0 - y / 2.4) * 0.9; mc = 0.1; }
        } else if (k < 2.5) {
          float y = fract(s3 + t * 0.22) * 2.1, ang = s * 6.2832 + t * 1.1 + y * 2.0, r = 0.5 + 0.08 * sin(y * 5.0 + t * 2.0);
          o = vec3(cos(ang) * r, y, sin(ang) * r); sz = 0.05 + 0.03 * s2; a = smoothstep(0.0, 0.25, y) * smoothstep(2.1, 1.7, y);
        } else if (k < 3.5) {
          float ang = s * 6.2832 + t * (0.45 + 0.3 * s2), r = 0.65 + 0.35 * s2, y = 0.12 + 0.4 * s3 + 0.07 * sin(t * 1.4 + s * 20.0);
          o = vec3(cos(ang) * r, y, sin(ang) * r); sz = 0.07 + 0.05 * s3; a = 0.85;
        } else {
          if (s < 0.4) { float ang = s * 15.708 + t * 0.5; o = vec3(cos(ang) * 0.3, 2.08, sin(ang) * 0.3); sz = 0.05; mc = 0.95; a = 0.9; }
          else { float y = fract(t * 0.32 + s3) * 2.6, ang = s * 6.2832 + t * 0.3, r = 0.3 + 0.5 * s2;
            o = vec3(cos(ang) * r, y, sin(ang) * r); sz = 0.04 + 0.04 * s2; a = 1.0 - y / 2.6; mc = s2 * 0.5; }
        }
        int ki = int(k + 0.5);
        vCol = mix(uA[ki], uB[ki], mc) * (1.0 + pw * 1.5) * 1.6;
        vA = a * step(0.001, c.w);
        vec4 mv = modelViewMatrix * vec4(c.xyz + o * c.w, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = c.w > 0.0 ? sz * c.w * (1.0 + pw * 0.6) * uPx / max(0.1, -mv.z) : 0.0;
      }`,
    fragmentShader: /* glsl */ `varying vec3 vCol; varying float vA;
      void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0 || vA < 0.01) discard; gl_FragColor = vec4(vCol * exp(-r * 3.5) * vA, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false; pts.renderOrder = 4;
  scene.add(pts);
  return {
    mat,
    set(i: number, p: THREE.Vector3, scale: number, kind: GuardKind, power = 0) { C[i].set(p.x, p.y, p.z, scale); K[i] = ELEMENT[kind]; Pw[i] = power; },
    off(i: number) { C[i].set(0, -999, 0, 0); },
    update(t: number, px: number) { mat.uniforms.uTime.value = t; mat.uniforms.uPx.value = px; },
  };
}

// ------------------------------------------------------------------ ground glyph discs (guards' feet, knots)

/** Rotating glyph circles flat on the ground, one instanced draw. */
export function createDiscs(scene: THREE.Scene, max = 8) {
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const aK = new THREE.InstancedBufferAttribute(new Float32Array(max), 1), aP = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  geo.setAttribute("aK", aK); geo.setAttribute("aP", aP);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uA: { value: COL_A }, uGlyphs: { value: glyphStrip() } },
    vertexShader: /* glsl */ `attribute float aK, aP; varying vec2 vUv; varying float vK, vP;
      void main(){ vUv = uv; vK = aK; vP = aP; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uTime; uniform vec3 uA[5]; uniform sampler2D uGlyphs; varying vec2 vUv; varying float vK, vP;
      void main(){
        vec2 d = vUv - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard;
        float ang = atan(d.y, d.x) / 6.2832 + 0.5;
        float ring = smoothstep(0.62, 0.66, r) * (1.0 - smoothstep(0.92, 0.97, r));
        float u = fract(ang + uTime * 0.03 * (mod(vK, 2.0) > 0.5 ? -1.0 : 1.0)) * 18.0, v = clamp((r - 0.66) / 0.27, 0.0, 1.0);
        float gi = floor(fract(sin(floor(u) * 12.9 + vK) * 4375.5) * ${GLYPHS}.0);
        float g = texture2D(uGlyphs, vec2((gi + fract(u)) / ${GLYPHS}.0, v)).r * ring;
        float thin = (1.0 - smoothstep(0.0, 0.02, abs(r - 0.6))) + (1.0 - smoothstep(0.0, 0.015, abs(r - 0.985)));
        vec3 col = uA[int(vK + 0.5)];
        gl_FragColor = vec4(col * (g * 1.5 + thin * 0.8 + (1.0 - r) * 0.18) * (0.5 + vP), 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.count = max;
  const hide = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4();
  for (let i = 0; i < max; i++) mesh.setMatrixAt(i, hide);
  scene.add(mesh);
  return {
    mesh,
    set(i: number, p: THREE.Vector3, size: number, kind: GuardKind, power = 0) {
      mesh.setMatrixAt(i, m4.makeScale(size, 1, size).setPosition(p.x, p.y + 0.06, p.z));
      aK.setX(i, ELEMENT[kind]); aP.setX(i, power);
      mesh.instanceMatrix.needsUpdate = true; aK.needsUpdate = aP.needsUpdate = true;
    },
    off(i: number) { mesh.setMatrixAt(i, hide); mesh.instanceMatrix.needsUpdate = true; },
    update(t: number) { mat.uniforms.uTime.value = t; },
  };
}

// ------------------------------------------------------------------ bursts and effects

const RING_FS = /* glsl */ `
  uniform vec3 uCol; uniform float uR, uW, uA, uMode, uTime; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main(){
    vec2 d = vUv - 0.5; float r = length(d) * 2.0, ang = atan(d.y, d.x);
    float e = 0.0;
    if (uMode < 0.5) e = exp(-pow((r - uR) / uW, 2.0));                                  // shockwave
    else if (uMode < 1.5) { float wob = 0.03 * sin(ang * 9.0 + uTime * 6.0);                // water: a wave with foam
      e = exp(-pow((r - uR + wob) / uW, 2.0)) * (0.6 + 0.4 * n2(vec2(ang * 6.0, uTime * 3.0))); }
    else if (uMode < 2.5) { float c = abs(n2(vec2(ang * 7.0, r * 9.0)) - 0.5);              // stone: cracks out to the front
      e = (1.0 - smoothstep(0.0, 0.05, c)) * step(r, uR) * smoothstep(uR, uR - 0.35, r) + exp(-pow((r - uR) / uW, 2.0)) * 0.5; }
    else { float band = sin(ang * 3.0 - uTime * 2.5 + r * 10.0);                              // serpent coil: bands round the ring
      e = smoothstep(0.55, 0.95, band) * exp(-pow((r - 0.86) / 0.1, 2.0)) + exp(-pow((r - 0.86) / 0.03, 2.0)) * 0.6; }
    if (r > 1.0) discard;
    gl_FragColor = vec4(uCol * e * uA, 1.0);
  }`;
const SHAFT_FS = /* glsl */ `uniform vec3 uCol; uniform float uA; varying vec2 vUv;
  void main(){ float e = pow(1.0 - vUv.y, 1.6) * (0.6 + 0.4 * sin(vUv.x * 62.83)); gl_FragColor = vec4(uCol * e * uA, 1.0); }`;
const UV_VS = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FISSURE_FS = /* glsl */ `uniform vec3 uCol; uniform float uA, uTime; varying vec2 vUv;
  float h(float x){ return fract(sin(x * 91.7) * 4375.5); }
  void main(){ float x = vUv.y * 24.0, j = mix(h(floor(x)), h(floor(x) + 1.0), fract(x)) - 0.5;
    float c = 1.0 - smoothstep(0.02, 0.09, abs(vUv.x - 0.5 - j * 0.35));
    gl_FragColor = vec4(uCol * c * uA * (0.7 + 0.3 * sin(uTime * 30.0 + vUv.y * 40.0)), 1.0); }`;

interface Timed { mesh: THREE.Mesh; t: number; life: number; on: boolean; kind: number; extra: number }

/** All guard effects: bursts (the Mythic Burst), kill and spawn effects, trails, lightning, fissures, coils. */
export function createMythicFx(scene: THREE.Scene) {
  const parts = new Particles(scene, 900);
  const add = (m: THREE.Mesh) => { m.visible = false; m.frustumCulled = false; m.renderOrder = 4; scene.add(m); return m; };
  const blend = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
  const ringGeo = new THREE.PlaneGeometry(2, 2); ringGeo.rotateX(-Math.PI / 2);
  const rings: Timed[] = Array.from({ length: 8 }, () => ({ mesh: add(new THREE.Mesh(ringGeo, new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color() }, uR: { value: 0 }, uW: { value: 0.06 }, uA: { value: 1 }, uMode: { value: 0 }, uTime: { value: 0 } },
    vertexShader: UV_VS, fragmentShader: RING_FS, ...blend, side: THREE.DoubleSide }))), t: 0, life: 1, on: false, kind: 0, extra: 0 }));
  const shaftGeo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); shaftGeo.translate(0, 0.5, 0);
  const shafts: Timed[] = Array.from({ length: 4 }, () => ({ mesh: add(new THREE.Mesh(shaftGeo, new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 1 } }, vertexShader: UV_VS, fragmentShader: SHAFT_FS, ...blend, side: THREE.DoubleSide }))), t: 0, life: 1, on: false, kind: 0, extra: 0 }));
  const fisGeo = new THREE.PlaneGeometry(1, 1); fisGeo.rotateX(-Math.PI / 2); fisGeo.translate(0, 0, -0.5);
  const fissures: Timed[] = Array.from({ length: 5 }, () => ({ mesh: add(new THREE.Mesh(fisGeo, new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 1 }, uTime: { value: 0 } }, vertexShader: UV_VS, fragmentShader: FISSURE_FS, ...blend, side: THREE.DoubleSide }))), t: 0, life: 1, on: false, kind: 0, extra: 0 }));
  // Lightning: a jagged ribbon, re-shaped on each strike.
  const SEG = 14;
  const bolts: Timed[] = Array.from({ length: 5 }, () => {
    const g = new THREE.BufferGeometry();
    // Two crossed ribbons, so the bolt never vanishes edge-on.
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((SEG + 1) * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    for (let i = 0; i < SEG; i++) for (const o of [0, 2]) { const a = i * 4 + o, b = a + 4; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    g.setIndex(idx);
    return { mesh: add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(), ...blend, side: THREE.DoubleSide }))), t: 0, life: 0.3, on: false, kind: 0, extra: 0 };
  });
  const take = (pool: Timed[]) => pool.find((p) => !p.on) ?? pool.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b));
  const tmp = new THREE.Vector3(), v = new THREE.Vector3();
  const col = (k: GuardKind, hi = false) => (hi ? COL_B : COL_A)[ELEMENT[k]].clone();
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const sphere = (s: number) => v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(s);

  const api = {
    parts,
    /** A shockwave ring on the ground. mode 0 plain, 1 water, 2 stone cracks, 3 serpent coil (held for life s). */
    ring(p: THREE.Vector3, radius: number, c: THREE.Color, life: number, mode = 0, width = 0.06) {
      const r = take(rings); r.on = true; r.t = 0; r.life = life; r.kind = mode; r.extra = radius;
      r.mesh.position.set(p.x, p.y + 0.08, p.z); r.mesh.scale.setScalar(radius); r.mesh.visible = true;
      const u = (r.mesh.material as THREE.ShaderMaterial).uniforms; u.uCol.value.copy(c); u.uMode.value = mode; u.uW.value = width;
      return r;
    },
    shaft(p: THREE.Vector3, radius: number, height: number, c: THREE.Color, life: number) {
      const s = take(shafts); s.on = true; s.t = 0; s.life = life; s.extra = radius;
      s.mesh.position.copy(p); s.mesh.scale.set(radius, height, radius); s.mesh.visible = true;
      (s.mesh.material as THREE.ShaderMaterial).uniforms.uCol.value.copy(c);
    },
    /** A glowing crack along the ground from a to b. */
    fissure(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Color, life = 0.9) {
      const f = take(fissures); f.on = true; f.t = 0; f.life = life;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      f.mesh.position.set(a.x, Math.max(a.y, b.y) + 0.07, a.z); f.mesh.scale.set(0.9, 1, len);
      f.mesh.rotation.set(0, Math.atan2(-(b.x - a.x), -(b.z - a.z)), 0); f.mesh.visible = true;
      (f.mesh.material as THREE.ShaderMaterial).uniforms.uCol.value.copy(c);
    },
    /** A lightning bolt from a (sky) to b (ground), flickering for life s. */
    lightning(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Color, life = 0.32, width = 0.12) {
      const bl = take(bolts); bl.on = true; bl.t = 0; bl.life = life; bl.extra = width;
      const pos = bl.mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i <= SEG; i++) {
        const k = i / SEG; tmp.lerpVectors(a, b, k);
        if (i > 0 && i < SEG) tmp.add(sphere(rnd(0.15, 0.6) * Math.sin(k * Math.PI)));
        const w = width * (1 - k * 0.5);
        pos.setXYZ(i * 4, tmp.x - w, tmp.y, tmp.z); pos.setXYZ(i * 4 + 1, tmp.x + w, tmp.y, tmp.z);
        pos.setXYZ(i * 4 + 2, tmp.x, tmp.y, tmp.z - w); pos.setXYZ(i * 4 + 3, tmp.x, tmp.y, tmp.z + w);
      }
      pos.needsUpdate = true; bl.mesh.geometry.computeBoundingSphere();
      (bl.mesh.material as THREE.MeshBasicMaterial).color.copy(c).multiplyScalar(6);
      bl.mesh.userData.base = (bl.mesh.material as THREE.MeshBasicMaterial).color.clone();
      bl.mesh.visible = true;
    },
    /** Trail particles behind a projectile or weapon. */
    trail(kind: GuardKind, p: THREE.Vector3, n = 2) {
      for (let i = 0; i < n; i++) parts.emit(tmp.copy(p).add(sphere(0.05)), sphere(rnd(0.1, 0.5)), col(kind, Math.random() < 0.3).multiplyScalar(2.2), rnd(0.06, 0.12), rnd(0.25, 0.5), kind === "ngome" ? 2 : 0, 1.5);
    },
    /** Hit sparks in the guard's colours. */
    hit(kind: GuardKind, p: THREE.Vector3) { for (let i = 0; i < 8; i++) parts.emit(p, sphere(rnd(1.5, 4)), col(kind, i % 3 === 0).multiplyScalar(2.6), rnd(0.07, 0.13), rnd(0.2, 0.4), 6, 2); },
    /** The kill effect when a guard ends an Eleni (each element its own). */
    kill(kind: GuardKind, p: THREE.Vector3) {
      const c = p.clone().setY(p.y + 1.0);
      if (kind === "askari") for (let i = 0; i < 26; i++) parts.emit(tmp.copy(c).add(sphere(0.4)), v.set(rnd(-0.6, 0.6), rnd(0.6, 1.8), rnd(-0.6, 0.6)), col(kind, true).multiplyScalar(2), rnd(0.06, 0.11), rnd(0.8, 1.4), -0.4, 1.2);
      else if (kind === "nyati") { api.lightning(c.clone().setY(c.y + 14), p, col(kind, true), 0.28, 0.16); for (let i = 0; i < 30; i++) parts.emit(c, sphere(rnd(1, 5)), col(kind).multiplyScalar(2.4), rnd(0.06, 0.12), rnd(0.4, 0.9), 3, 1.5); }
      else if (kind === "mganga") { api.ring(p, 2.4, col(kind), 0.6, 1, 0.08); for (let i = 0; i < 34; i++) parts.emit(tmp.copy(c).add(sphere(0.3)), v.set(rnd(-2, 2), rnd(2, 5), rnd(-2, 2)), col(kind, i % 2 === 0).multiplyScalar(2), rnd(0.05, 0.1), rnd(0.5, 0.9), 9, 0.5); }
      else if (kind === "ngome") { api.ring(p, 2.2, col(kind), 0.5, 2, 0.05); for (let i = 0; i < 22; i++) parts.emit(tmp.copy(c).add(sphere(0.35)), sphere(rnd(0.8, 2.5)).setY(rnd(1, 3)), new THREE.Color("#9a948a").multiplyScalar(1.4), rnd(0.09, 0.16), rnd(0.6, 1.0), 9, 0.4); }
      else { api.shaft(p, 0.5, 6, col(kind), 0.5); for (let i = 0; i < 30; i++) parts.emit(tmp.copy(c).add(sphere(0.35)), v.set(rnd(-0.5, 0.5), rnd(1.5, 3.5), rnd(-0.5, 0.5)), col(kind, i % 2 === 0).multiplyScalar(2.4), rnd(0.06, 0.12), rnd(0.6, 1.1), -0.5, 1); }
    },
    /** The Mythic Burst: what each guard's signature ability looks like when it fires (docs/specs/mythic_guards.md). */
    burst(kind: GuardKind, p: THREE.Vector3, scale = 1) {
      const c = col(kind), hi = col(kind, true), k = scale;
      const up = p.clone().setY(p.y + 1.0);
      if (kind === "askari") {          // Eclipse Pounce: a dark-silver crescent ring, moth-flakes of moonlight
        api.ring(p, 6 * k, c, 0.7, 0, 0.05); api.ring(p, 3.5 * k, hi, 0.5, 0, 0.12); api.shaft(p, 0.45 * k, 12 * k, hi, 0.55);
        for (let i = 0; i < 2; i++) api.lightning(up.clone().add(sphere(1.2 * k)).setY(p.y + 3.5 * k), p.clone().add(sphere(2.2 * k).setY(0)), hi, 0.3, 0.12);
        for (let i = 0; i < 80 * k; i++) parts.emit(tmp.copy(up).add(sphere(0.3)), sphere(rnd(2, 6) * k).setY(rnd(0.5, 3)), (i % 3 ? c : hi).clone().multiplyScalar(2.4), rnd(0.1, 0.2), rnd(0.6, 1.2), 1.5, 1.6);
      } else if (kind === "nyati") {    // Thunderhoof: three bolts out of a clear sky, a red shockwave, sparks
        for (let i = 0; i < 4; i++) { const o = sphere(rnd(0.3, 2.5) * k).setY(0); api.lightning(up.clone().add(o).setY(p.y + 14), p.clone().add(o), i % 2 ? hi : c, 0.4 + i * 0.06, 0.2); }
        api.ring(p, 7 * k, c, 0.55, 0, 0.07); api.ring(p, 3 * k, hi, 0.35, 0, 0.15);
        for (let i = 0; i < 100 * k; i++) parts.emit(up, sphere(rnd(3, 9) * k), (i % 4 ? c : hi).clone().multiplyScalar(2.8), rnd(0.09, 0.18), rnd(0.3, 0.8), 6, 2.2);
      } else if (kind === "mganga") {   // Tidal Crown: a ring wave of water, a fountain of droplets, a pearl shaft
        api.ring(p, 7 * k, c, 0.9, 1, 0.09); api.shaft(p, 0.9 * k, 7 * k, c, 0.8);
        for (let i = 0; i < 110 * k; i++) parts.emit(tmp.copy(up).add(sphere(0.4)), v.set(rnd(-3, 3) * k, rnd(4, 9) * k, rnd(-3, 3) * k), (i % 3 ? c : hi).clone().multiplyScalar(2.2), rnd(0.09, 0.18), rnd(0.7, 1.3), 12, 0.3);
      } else if (kind === "ngome") {    // Kingdom of Stone: the ground cracks open in a ring, granite shards burst up
        api.ring(p, 6 * k, c, 1.0, 2, 0.06); api.ring(p, 7 * k, hi, 0.5, 0, 0.05); api.shaft(p, 2.4 * k, 3.2 * k, c, 0.8);
        for (let i = 0; i < 70 * k; i++) parts.emit(tmp.copy(p).add(sphere(1.5 * k).setY(0.1)), v.set(rnd(-2, 2), rnd(3, 7), rnd(-2, 2)), (i % 3 ? new THREE.Color("#a8a196") : c).clone().multiplyScalar(i % 3 ? 1.4 : 2.6), rnd(0.14, 0.28), rnd(0.8, 1.3), 14, 0.2);
      } else {                          // Solar Flare: a column of sunlight, a gold halo ring, embers rising
        api.shaft(p, 1.4 * k, 16 * k, c, 1.0); api.ring(p, 8 * k, c, 0.8, 0, 0.06); api.ring(p, 4 * k, hi, 0.6, 0, 0.14);
        for (let i = 0; i < 120 * k; i++) parts.emit(tmp.copy(up).add(sphere(0.6 * k)), sphere(rnd(2, 6) * k).setY(rnd(1, 6)), (i % 3 ? c : hi).clone().multiplyScalar(2.8), rnd(0.1, 0.2), rnd(0.8, 1.6), -0.6, 1.4);
      }
    },
    /** Spawn: the element arrives (a smaller burst; the body dissolves in on its own). */
    spawn(kind: GuardKind, p: THREE.Vector3) {
      api.burst(kind, p, 0.55);
      if (kind === "nyati") api.lightning(p.clone().setY(p.y + 20), p, col(kind, true), 0.4, 0.2);
      if (kind === "nyota" || kind === "mganga") api.shaft(p, 0.7, 10, col(kind), 0.9);
    },
    update(dt: number, t: number, px: number) {
      parts.mat.uniforms.uPx.value = px;
      parts.update(dt);
      for (const r of rings) if (r.on) {
        r.t += dt; const k = r.t / r.life, u = (r.mesh.material as THREE.ShaderMaterial).uniforms;
        u.uTime.value = t;
        if (r.kind === 3) { u.uR.value = 0.86; u.uA.value = Math.min(1, r.t * 3) * Math.min(1, (r.life - r.t) * 2) * 1.6; }
        else { u.uR.value = 0.08 + 0.9 * (1 - Math.pow(1 - Math.min(1, k), 2.4)); u.uA.value = (1 - k) * 2.2; }
        if (k >= 1) { r.on = false; r.mesh.visible = false; }
      }
      for (const s of shafts) if (s.on) {
        s.t += dt; const k = s.t / s.life;
        (s.mesh.material as THREE.ShaderMaterial).uniforms.uA.value = Math.sin(Math.min(1, k) * Math.PI) * 2.2;
        s.mesh.scale.x = s.mesh.scale.z = s.extra * (0.6 + 0.6 * k);
        if (k >= 1) { s.on = false; s.mesh.visible = false; }
      }
      for (const f of fissures) if (f.on) {
        f.t += dt; const k = f.t / f.life, u = (f.mesh.material as THREE.ShaderMaterial).uniforms;
        u.uA.value = Math.min(1, f.t * 8) * (1 - k) * 2.2; u.uTime.value = t;
        if (k >= 1) { f.on = false; f.mesh.visible = false; }
      }
      for (const b of bolts) if (b.on) {
        b.t += dt; const k = b.t / b.life;
        // Flicker in brightness (never fully off): a strike, then a stutter of after-flashes.
        const f = k < 0.12 ? 1.5 : 0.35 + 0.65 * Math.abs(Math.sin(Math.floor(b.t * 40) * 12.9898));
        (b.mesh.material as THREE.MeshBasicMaterial).color.copy(b.mesh.userData.base as THREE.Color).multiplyScalar(f * (1 - k * 0.6));
        b.mesh.visible = k < 1;
        if (k >= 1) { b.on = false; b.mesh.visible = false; }
      }
    },
  };
  return api;
}
export type MythicFx = ReturnType<typeof createMythicFx>;
