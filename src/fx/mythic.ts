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
import { GEAR_TEX, GEAR_VS_PARS, GEAR_VS, GEAR_FS_PARS } from "./skingear";

export const KINDS: GuardKind[] = ["askari", "nyati", "mganga", "ngome", "nyota"];
export const ELEMENT: Record<GuardKind, number> = { askari: 0, nyati: 1, mganga: 2, ngome: 3, nyota: 4 };

export interface Mythic {
  title: string; theme: string; palette: string; ability: string; burst: string; script: string;
  glow: string; glow2: string; skinA: string; skinB: string; clothA: string; clothB: string; accent: string; ui: string;
}

// Owner, 15 Dec (round 2): only dark yellow, red and dark blue; fewer lights and effects; glyph light like faked flames,
// sparking like a wire (the Doctor Strange spell look, as in the old LootLine game); real readings on transparent ground.
// Every guard's light is the same flame: a dark-yellow core with red edges (glow, glow2). The guards differ in body
// and cloth: dark blue (Askari, Mganga), red (Nyati), dark yellow (Ngome), dark yellow and red (Nyota).
const FLAME = "#c08a12", EMBER = "#a8180e";
export const MYTHIC: Record<GuardKind, Mythic> = {
  askari: { title: "Òṣùpá, the Moon-Leopard Sentinel", theme: "Moon and shadow", palette: "Dark Blue & Dark Yellow",
    ability: "Leopard's Veil", burst: "Eclipse Pounce", script: "Tifinagh (Tamazight)",
    glow: FLAME, glow2: EMBER, skinA: "#03050c", skinB: "#16224c", clothA: "#0b0906", clothB: "#8a6410", accent: "#a07a18", ui: "#5d74c4" },
  nyati: { title: "Ṣàngó's Thunder Buffalo", theme: "Lightning and storm", palette: "Red & Dark Yellow",
    ability: "Ṣàngó's Leap", burst: "Thunderhoof", script: "Vai",
    glow: FLAME, glow2: EMBER, skinA: "#0a0707", skinB: "#2b1a17", clothA: "#6a0f0b", clothB: "#8a6410", accent: "#a07a18", ui: "#c0392b" },
  mganga: { title: "Aido-Hwedo's Tide-Priest", theme: "Water and serpent", palette: "Dark Blue (indigo) & Dark Yellow",
    ability: "Aido-Hwedo's Coil", burst: "Tidal Crown", script: "Adlam (Pular)",
    glow: FLAME, glow2: EMBER, skinA: "#050a1c", skinB: "#1c2d64", clothA: "#0b1434", clothB: "#27407e", accent: "#a07a18", ui: "#4a66c2" },
  ngome: { title: "The Granite King of the Great Walls", theme: "Earth and stone", palette: "Dark Yellow & Red",
    ability: "Walls of the Ancients", burst: "Kingdom of Stone", script: "Adlam capitals (Pular)",
    glow: FLAME, glow2: EMBER, skinA: "#2e1408", skinB: "#6e4a16", clothA: "#6a1210", clothB: "#8a6410", accent: "#a07a18", ui: "#c79a1e" },
  nyota: { title: "Ìràwọ̀, the Sun-Crowned", theme: "Fire and sun", palette: "Dark Yellow & Red",
    ability: "Sunrise Crown", burst: "Solar Flare", script: "Yoruba",
    glow: FLAME, glow2: EMBER, skinA: "#3e2806", skinB: "#9a7012", clothA: "#560b09", clothB: "#7e140e", accent: "#b8860b", ui: "#e0aa2a" },
};
/** The dark blue of the blue guards' effects (Askari, Mganga). */
export const DARK_BLUE = "#1f3a8a";

const lin = (hex: string) => new THREE.Color(hex);
const COL_A = KINDS.map((k) => lin(MYTHIC[k].glow));
const COL_B = KINDS.map((k) => lin(MYTHIC[k].glow2));
export const glowOf = (k: GuardKind) => COL_A[ELEMENT[k]];
/** Each guard's effect colour: flame for the warm guards, dark blue for the blue ones. */
export const fxOf = (k: GuardKind) => (k === "askari" || k === "mganga" ? lin(DARK_BLUE) : COL_A[ELEMENT[k]].clone());

// The real readings (tools/inscriptions.mjs): Article 1 of the Universal Declaration of Human Rights in Tifinagh, Vai,
// Adlam and Yoruba, white on transparent, one row per guard. Loaded once, shared by every guard material and disc.
let scriptTex: THREE.Texture | null = null;
export function inscriptions(): THREE.Texture {
  if (scriptTex) return scriptTex;
  const t = new THREE.TextureLoader().load("./assets/ui/inscriptions.png");
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return (scriptTex = t);
}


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
          return vec2(atan(p.x, p.z) * 2.2, p.y * 8.0); }
        uniform sampler2D uScript; uniform float uRow;
        // One real reading from the inscription atlas: u runs along the line (tiles), qy 0 (foot) .. 1 (top) of the line.
        float mread(float u, float qy){ return texture2D(uScript, vec2(u, (4.0 - uRow + clamp(qy, 0.04, 0.96)) / 5.0)).a; }
        // The glyph burns like a sparking wire (owner: "like a spark ... sparking wire", "light looking like faked
        // flames"): a dark-yellow core and red edges, current running along the strokes, sputtering bright segments,
        // and a flame flicker.
        vec3 mspark(float g, vec2 q){
          // Slowed (owner, 15 Dec: the glyph light "should not be flickering fast"): the current creeps along the
          // strokes, bright segments swell and fade over about a second, the flame breathes (was 13, 12 and 22 Hz).
          float run = 0.55 + 0.45 * sin(q.x * 90.0 - uTime * 2.2);
          float sput = smoothstep(0.4, 0.62, mn(vec3(q.x * 140.0, q.y * 3.0, uTime * 1.1)));
          float flick = 0.8 + 0.2 * mn(vec3(q.x * 30.0, 1.0, uTime * 1.6));
          vec3 hot = mix(uGlow2, uGlow * 1.25, smoothstep(0.3, 0.95, g));
          return hot * g * (0.35 + 0.65 * max(run * 0.6, sput)) * flick;
        }
`;

/**
 * The element on bare skin (GLSL; both skins use it). In: p (bind-pose position), uv (body coordinates), arm, lum
 * (0..1 tone of the base), t. Out: skin (colour), em (glyph light), rough, metal.
 */
const ELEMENT_SKIN = /* glsl */ `
          if (uEl < 0.5) {
            // Òṣùpá: blue-black obsidian; the leopard's rosettes show only in the gloss, no light of their own.
            vec2 c = mcell(uv * 1.15);
            float ros = 1.0 - smoothstep(0.03, 0.08, abs(c.x - 0.32));
            skin = mix(skin, skin * 0.4, ros * 0.65);
            rough = 0.22; metal = 0.1;
          } else if (uEl < 1.5) {
            // Ṣàngó: storm-dark skin with thin red veins that smoulder like embers.
            vec2 c = mcell(uv * 1.4);
            float vein = 1.0 - smoothstep(0.0, 0.03, c.y);
            float fl = 0.55 + 0.45 * mn(vec3(uv * 0.8, t * 3.0));
            em += uGlow2 * vein * fl * 0.3;
            skin = mix(skin, uSkinB * 0.5, vein * 0.4);
            rough = 0.55;
          } else if (uEl < 2.5) {
            // Tide-Priest: indigo skin with a wet sheen that moves like water (no light of its own).
            float a = sin(uv.x * 3.1 + t * 0.8 + sin(uv.y * 2.3 - t * 0.6)) * sin(uv.y * 2.7 - t * 0.7);
            skin *= 0.85 + 0.3 * pow(abs(a), 3.0);
            rough = 0.18; metal = 0.15;
          } else if (uEl < 3.5) {
            // Granite King: laterite and ochre stone, dark cracks with an ember deep inside.
            float speck = mn(p * 90.0);
            skin = mix(uSkinA, uSkinB, clamp(speck * 0.7 + lum * 0.6, 0.0, 1.0));
            vec2 c = mcell(uv * 0.85);
            float crack = 1.0 - smoothstep(0.0, 0.03, c.y);
            skin = mix(skin, vec3(0.02, 0.01, 0.005), crack * 0.8);
            em += uGlow2 * crack * (0.12 + 0.12 * mn(vec3(uv, t * 2.0)));
            rough = 0.88;
          } else {
            // Sun-Crowned: dark gold.
            skin = mix(uSkinA, uSkinB, clamp(lum * 1.7, 0.0, 1.0));
            rough = 0.32; metal = 0.85;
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
    uScript: { value: inscriptions() }, uRow: { value: ELEMENT[kind] },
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
          totalEmissiveRadiance += mEm * (1.0 + uPower * 0.8) + uGlow * fr * (0.04 + uPower * 0.25 + uVeil * 0.5) + vec3(uFlash);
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
    uScript: { value: inscriptions() }, uRow: { value: ELEMENT[kind] },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.uniforms.uGearAtlas = GEAR_TEX;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vBind;\n${GEAR_VS_PARS}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvBind = position;\n${GEAR_VS}`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${MYTHIC_COMMON}\n${GEAR_FS_PARS}`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        #ifdef USE_GEAR
        if (vGear.x > 0.5) {
          // Gear baked into the body (src/fx/skingear.ts): its own painted texture and finish; it dissolves and veils
          // with the body.
          vec3 p = vBind;
          mDn = mn(p * 14.0) * 0.7 + mn(p * 37.0) * 0.3;
          if (mDn < uDissolve) discard;
          if (uVeil > 0.001) { ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0)); if (BAYER[q.x + q.y * 4] / 16.0 < uVeil * 0.75) discard; }
          diffuseColor.rgb = gearAlbedo(); mR = vGear.y; mM = vGear.z; mEm = vGearEm;
        } else
        #endif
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
          // The guard's reading woven into the hem of the wrap (printed, not lit).
          if (cloth > 0.5 && p.y > hem + 0.012 && p.y < hem + 0.075) dyed = mix(dyed, uAccent * 0.95, mread(ang * 0.05, (p.y - hem - 0.012) / 0.063));
          vec3 leath = mix(vec3(0.07, 0.04, 0.025), uClothA * 0.5, 0.35) * (0.8 + 0.4 * mn(p * 80.0));
          // Beads and cowries: pale dots in the accent; gold on Nyota.
          float bead = smoothstep(0.5, 0.2, length(fract(vec2(cu * 8.0, p.y * 90.0)) - 0.5));
          vec3 pale = mix(uAccent * 0.55, uAccent * 1.15, bead);
          if (band) { bead = 0.0; pale = uAccent * 0.35; }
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
          mEm = em * skinM;
          // ---- the readings (real text, tools/inscriptions.mjs), burning like a sparking wire ----
          // Lines in the bind pose: round the chest, down the spine, along the forearms and upper arms, round the shins,
          // on the headband. Only the strokes show (the atlas is transparent between them).
          float g = 0.0; vec2 q = vec2(0.0);
          float aa = atan(p.y - 1.42, p.z);                                              // round an arm
          if (!arm && p.y > 1.19 && p.y < 1.29) { q = vec2(ang * 0.05, (p.y - 1.19) / 0.1); g = mread(q.x, q.y); }
          else if (!arm && p.z < -0.03 && abs(p.x) < 0.05 && p.y > 1.03 && p.y < 1.4) { q = vec2((1.4 - p.y) * 0.32, (p.x + 0.05) / 0.1); g = mread(q.x, q.y); }
          else if (arm && ax > 0.47 && ax < 0.67 && aa > 0.5 && aa < 2.6) { q = vec2((ax - 0.47) * 0.32 * sign(p.x), (aa - 0.5) / 2.1); g = mread(q.x, q.y); }
          else if (arm && ax > 0.25 && ax < 0.33 && aa > 0.5 && aa < 2.6) { q = vec2((ax - 0.25) * 0.32 * sign(p.x) + 0.37, (aa - 0.5) / 2.1); g = mread(q.x, q.y); }
          else if (!arm && p.y > 0.22 && p.y < 0.29) { float la = atan(p.x - sign(p.x) * 0.1, p.z); q = vec2(la * 0.016 + (p.x > 0.0 ? 0.5 : 0.0), (p.y - 0.22) / 0.07); g = mread(q.x, q.y); }
          else if (band) { q = vec2(ang * 0.028 + 0.2, (p.y - 1.699) / 0.032); g = mread(q.x, q.y); }
          if (g > 0.01) {
            diffuseColor.rgb = mix(diffuseColor.rgb, uGlow2 * 0.25, g * 0.6);         // the strokes are burned in
            mEm += mspark(g, q) * 2.4;
          }
          // Eyes: two ember slits on the mannequin's smooth face.
          if (head && p.z > 0.05 && abs(p.y - 1.645) < 0.008 && abs(ax - 0.034) < 0.015) { mEm += uGlow * (0.9 + 0.3 * mn(vec3(p.x * 40.0, 0.0, t * 6.0))); diffuseColor.rgb = uGlow2 * 0.4; }
        }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mR;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mM;")
      .replace("#include <emissivemap_fragment>", /* glsl */ `#include <emissivemap_fragment>
        {
          float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += mEm * (1.0 + uPower * 0.8) + uGlow * fr * (0.04 + uPower * 0.25 + uVeil * 0.5) + vec3(uFlash);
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
  const c = m.clone();
  const tint: Record<GuardKind, [string, number]> = { askari: ["#1b2a5c", 0.35], nyati: ["#5a120e", 0.4], mganga: ["#1c2d64", 0.35], ngome: ["#6e4a16", 0.35], nyota: ["#9a7012", 0.5] };
  const [tc, tk] = tint[kind];
  c.color.lerp(lin(tc), tk);
  c.emissive = lin(FLAME); c.emissiveIntensity = Math.min(0.05, glow * 0.15); // barely: the readings carry the light
  if (kind === "nyota") { c.metalness = 0.85; c.roughness = 0.32; }
  if (kind === "askari" || kind === "nyati") { c.metalness = 0.55; c.roughness = 0.35; }
  if (kind === "ngome") { c.roughness = 0.85; c.metalness = 0.05; }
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
export function createAuraField(scene: THREE.Scene, slots = 8, per = 22) {
  // Sparks shed from the burning readings (the Doctor Strange spell look): each point is born on the body, flies out
  // and up, falls, and cools from dark yellow to red. All moved in the vertex shader: no per-frame geometry, one draw.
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
    uniforms: { uTime: { value: 0 }, uPx: { value: 500 }, uC: { value: C }, uK: { value: K }, uP: { value: Pw }, uA: { value: lin(FLAME) }, uB: { value: lin(EMBER) } },
    vertexShader: /* glsl */ `
      uniform float uTime, uPx; uniform vec4 uC[${slots}]; uniform float uK[${slots}]; uniform float uP[${slots}]; uniform vec3 uA, uB;
      attribute float aSeed, aSlot; varying vec3 vCol; varying float vA;
      void main(){
        int si = int(aSlot + 0.5); vec4 c = uC[si]; float pw = uP[si];
        float s = aSeed, s2 = fract(s * 7.13 + 0.17), s3 = fract(s * 13.71 + 0.53);
        float rate = 0.55 + 0.7 * s2, cyc = uTime * rate + s * 9.7, ph = fract(cyc), k = floor(cyc);
        float ang = s * 6.2832 + k * 2.39996;
        float h = 0.75 + 0.85 * fract(s3 + k * 0.618);
        vec3 start = vec3(cos(ang) * 0.2, h, sin(ang) * 0.2);
        vec3 vel = vec3(cos(ang) * (0.5 + 0.9 * s2), 0.6 + 1.3 * s3, sin(ang) * (0.5 + 0.9 * s2));
        float tt = ph * (0.7 + 0.5 * s3);
        vec3 o = start + vel * tt + vec3(0.0, -4.9 * tt * tt, 0.0);
        vCol = mix(uA * 1.3, uB, smoothstep(0.15, 0.85, ph)) * (2.2 - 1.4 * ph) * (1.0 + pw * 0.6);
        vA = (1.0 - ph) * step(0.001, c.w) * step(0.0, o.y + 0.05);
        vec4 mv = modelViewMatrix * vec4(c.xyz + o * c.w, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = c.w > 0.0 ? (0.03 + 0.02 * s2) * (1.0 - 0.6 * ph) * c.w * uPx / max(0.1, -mv.z) : 0.0;
      }`,
    fragmentShader: /* glsl */ `varying vec3 vCol; varying float vA;
      void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0 || vA < 0.01) discard; gl_FragColor = vec4(vCol * exp(-r * 4.0) * vA, 1.0); }`,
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
  // A ring of the guard's reading on the ground round its feet, burning like a sparking wire. Only the strokes show:
  // no circle, no fill behind them (owner: "transparent background only the readings").
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const aK = new THREE.InstancedBufferAttribute(new Float32Array(max), 1), aP = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  geo.setAttribute("aK", aK); geo.setAttribute("aP", aP);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uA: { value: lin(FLAME) }, uB: { value: lin(EMBER) }, uScript: { value: inscriptions() } },
    vertexShader: /* glsl */ `attribute float aK, aP; varying vec2 vUv; varying float vK, vP;
      void main(){ vUv = uv; vK = aK; vP = aP; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uTime; uniform vec3 uA, uB; uniform sampler2D uScript; varying vec2 vUv; varying float vK, vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        vec2 d = vUv - 0.5; float r = length(d) * 2.0;
        float qy = (r - 0.72) / 0.22; if (qy < 0.0 || qy > 1.0) discard;
        float u = (0.5 - atan(d.y, d.x) / 6.2832) * 0.55 + uTime * 0.004;   // clockwise seen from above, so the text reads
        float g = texture2D(uScript, vec2(u, (4.0 - vK + clamp(qy, 0.04, 0.96)) / 5.0)).a;
        if (g < 0.03) discard;
        float run = 0.55 + 0.45 * sin(u * 90.0 - uTime * 2.2), sput = smoothstep(0.4, 0.62, n3(vec3(u * 140.0, qy * 3.0, uTime * 1.1)));
        float flick = 0.8 + 0.2 * n3(vec3(u * 30.0, 1.0, uTime * 1.6));
        vec3 col = mix(uB, uA * 1.25, smoothstep(0.3, 0.95, g)) * g * (0.35 + 0.65 * max(run * 0.6, sput)) * flick;
        gl_FragColor = vec4(col * (1.1 + vP * 1.5), 1.0);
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
  const flame = lin(FLAME), ember = lin(EMBER);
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
    /** Trail sparks behind a projectile or weapon. */
    trail(kind: GuardKind, p: THREE.Vector3, n = 1) {
      for (let i = 0; i < n; i++) parts.emit(tmp.copy(p).add(sphere(0.04)), sphere(rnd(0.2, 0.7)).setY(rnd(-0.2, 0.4)), (Math.random() < 0.5 ? flame : ember).clone().multiplyScalar(2.0), rnd(0.04, 0.08), rnd(0.2, 0.4), 4, 1.2);
    },
    /** Hit sparks. */
    hit(kind: GuardKind, p: THREE.Vector3) { void kind; for (let i = 0; i < 7; i++) parts.emit(p, sphere(rnd(1.5, 3.5)).setY(rnd(0.3, 2.5)), (i % 2 ? flame : ember).clone().multiplyScalar(2.2), rnd(0.04, 0.08), rnd(0.25, 0.5), 9, 1.5); },
    /** The kill effect when a guard ends an Eleni: a shower of sparks; the Nyati's comes with a red bolt. */
    kill(kind: GuardKind, p: THREE.Vector3) {
      const c = p.clone().setY(p.y + 1.0);
      if (kind === "nyati") api.lightning(c.clone().setY(c.y + 12), p, ember, 0.22, 0.07);
      if (kind === "askari" || kind === "mganga") api.ring(p, 1.8, fxOf(kind).multiplyScalar(1.4), 0.45, kind === "mganga" ? 1 : 0, 0.06);
      if (kind === "ngome") api.ring(p, 1.8, ember.clone(), 0.45, 2, 0.05);
      for (let i = 0; i < 18; i++) parts.emit(tmp.copy(c).add(sphere(0.3)), sphere(rnd(1, 3)).setY(rnd(0.5, 3)), (i % 2 ? flame : ember).clone().multiplyScalar(2.0), rnd(0.04, 0.08), rnd(0.4, 0.8), 8, 1.0);
    },
    /**
     * The Mythic Burst, kept restrained (owner, 15 Dec: too much VFX): a thin ring on the ground in the guard's colour,
     * a shower of sparks, and one touch of its element (Nyati's two red bolts, Nyota's short column of light,
     * the Granite King's cracks, the Tide-Priest's wave).
     */
    burst(kind: GuardKind, p: THREE.Vector3, scale = 1) {
      const k = scale, c = fxOf(kind).multiplyScalar(1.3);
      const up = p.clone().setY(p.y + 1.0);
      api.ring(p, 5 * k, c, 0.6, kind === "mganga" ? 1 : kind === "ngome" ? 2 : 0, 0.05);
      if (kind === "nyati") for (let i = 0; i < 2; i++) { const o = sphere(rnd(0.4, 1.8) * k).setY(0); api.lightning(up.clone().add(o).setY(p.y + 12), p.clone().add(o), ember, 0.35 + i * 0.08, 0.1); }
      if (kind === "nyota") api.shaft(p, 0.3 * k, 5 * k, flame.clone().multiplyScalar(0.7), 0.6);
      if (kind === "askari") api.ring(p, 2.6 * k, flame.clone().multiplyScalar(0.8), 0.4, 0, 0.08);
      for (let i = 0; i < 46 * k; i++) parts.emit(tmp.copy(up).add(sphere(0.3)), sphere(rnd(1.5, 4.5) * k).setY(rnd(0.8, 3.5)), (i % 3 ? flame : ember).clone().multiplyScalar(2.1), rnd(0.05, 0.1), rnd(0.5, 1.0), 7, 1.0);
    },
    /** Spawn: the guard rises out of a small burst (the body dissolves in on its own). */
    spawn(kind: GuardKind, p: THREE.Vector3) {
      api.burst(kind, p, 0.5);
    },
    update(dt: number, t: number, px: number) {
      parts.mat.uniforms.uPx.value = px;
      parts.update(dt);
      for (const r of rings) if (r.on) {
        r.t += dt; const k = r.t / r.life, u = (r.mesh.material as THREE.ShaderMaterial).uniforms;
        u.uTime.value = t;
        if (r.kind === 3) { u.uR.value = 0.86; u.uA.value = Math.min(1, r.t * 3) * Math.min(1, (r.life - r.t) * 2) * 0.9; }
        else { u.uR.value = 0.08 + 0.9 * (1 - Math.pow(1 - Math.min(1, k), 2.4)); u.uA.value = (1 - k) * 1.3; }
        if (k >= 1) { r.on = false; r.mesh.visible = false; }
      }
      for (const s of shafts) if (s.on) {
        s.t += dt; const k = s.t / s.life;
        (s.mesh.material as THREE.ShaderMaterial).uniforms.uA.value = Math.sin(Math.min(1, k) * Math.PI) * 1.1;
        s.mesh.scale.x = s.mesh.scale.z = s.extra * (0.6 + 0.6 * k);
        if (k >= 1) { s.on = false; s.mesh.visible = false; }
      }
      for (const f of fissures) if (f.on) {
        f.t += dt; const k = f.t / f.life, u = (f.mesh.material as THREE.ShaderMaterial).uniforms;
        u.uA.value = Math.min(1, f.t * 8) * (1 - k) * 1.4; u.uTime.value = t;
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
