// Figures (BRIEF §6): the five guards and the Eleni, one mannequin family with distinct silhouettes, and Ajire.
// The mannequin ("Stichless Mannequin" by arvelmay, CC BY 4.0) is painted by body zone in its bind pose (skin, wraps,
// leather, cloth), so one material per figure and no textures; gear (spear, shields, blades, masks, robes, staffs,
// horns, crowns) hangs on the bones. The Eleni are the same five designs in obsidian with violet cracks and eyes.
// Clips come from the Quaternius Universal Animation Library (CC0), which shares the mannequin's bone names.
import * as THREE from "three";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { makeGrip, gripInFist } from "../game/grip";
import { loadGlb, gearAtlas, bakeGear, useGear, GEAR_TEX, GEAR_VS_PARS, GEAR_VS, GEAR_FS_PARS, type Baked } from "./skingear";
import { glyphStrip, GLYPHS } from "./glyphs";

export type GuardKind = "askari" | "nyati" | "mganga" | "ngome" | "nyota";
export type EleniKind = "hunter" | "severer" | "whisperer" | "thief" | "nestling";

export interface Zones { skin: string; torso: string; hips: string; legs: string; arms: string; feet: string; pattern: number; trim: string; tattoo?: number; headtie?: number }

// Guards' paint: West African dress colours (indigo adire, kola brown, ochre, bone), each guard its own.
const GUARD: Record<GuardKind, Zones> = {
  askari: { skin: "#4a2c1d", torso: "#8a5a32", hips: "#6b3a1f", legs: "#4a2c1d", arms: "#4a2c1d", feet: "#3a2416", pattern: 1, trim: "#d8b778" },
  nyati: { skin: "#3d2418", torso: "#2f2119", hips: "#7a2e1c", legs: "#2f2119", arms: "#3d2418", feet: "#22160f", pattern: 2, trim: "#e3d6bc" },
  mganga: { skin: "#4a2c1d", torso: "#1f2f5c", hips: "#1f2f5c", legs: "#1a2440", arms: "#4a2c1d", feet: "#2a1c12", pattern: 3, trim: "#c7d3e8" },
  ngome: { skin: "#432819", torso: "#5c4632", hips: "#3e2e20", legs: "#5c4632", arms: "#5c4632", feet: "#2a1c12", pattern: 4, trim: "#a88a52" },
  nyota: { skin: "#4e2e1e", torso: "#efe6d4", hips: "#efe6d4", legs: "#e6dcc8", arms: "#4e2e1e", feet: "#c9a24a", pattern: 5, trim: "#d4a23c", tattoo: 1 },
};

// One cache with src/fx/skingear.ts, so the gear atlas and the gear models share their images.
const load = (renderer: THREE.WebGLRenderer, url: string): Promise<GLTF> => loadGlb(renderer, url);

/** Clips by name from the given files (first file that has the name wins). */
export async function loadClips(renderer: THREE.WebGLRenderer, urls: string[]): Promise<Map<string, THREE.AnimationClip>> {
  const m = new Map<string, THREE.AnimationClip>();
  for (const u of urls) for (const c of (await load(renderer, u)).animations) if (!m.has(c.name)) m.set(c.name, c);
  return m;
}

/** The painted-mannequin material: zones from the bind-pose position, patterns per zone, optional Eleni cracks. */
export function zoneMaterial(z: Zones, eleni: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0 });
  const u = {
    uSkin: { value: new THREE.Color(z.skin) }, uTorso: { value: new THREE.Color(z.torso) }, uHips: { value: new THREE.Color(z.hips) },
    uLegs: { value: new THREE.Color(z.legs) }, uArms: { value: new THREE.Color(z.arms) }, uFeet: { value: new THREE.Color(z.feet) },
    uTrim: { value: new THREE.Color(z.trim) }, uPattern: { value: z.pattern }, uTattoo: { value: z.tattoo ?? 0 }, uHeadTie: { value: z.headtie ?? 0 }, uEleni: { value: eleni ? 1 : 0 },
    uGlyphs: { value: glyphStrip() }, uTime: { value: 0 },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.uniforms.uGearAtlas = GEAR_TEX;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vBind;\n${GEAR_VS_PARS}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvBind = position;\n${GEAR_VS}`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        varying vec3 vBind; uniform vec3 uSkin, uTorso, uHips, uLegs, uArms, uFeet, uTrim; uniform float uPattern, uTattoo, uEleni, uTime, uHeadTie;
        uniform sampler2D uGlyphs;
        float zr, zm; float zEmis; vec3 zEm;
        ${GEAR_FS_PARS}
        vec2 fh2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
        float fcrack(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(x, y), o = fh2(i + g); float d = length(g + o - f);
            if (d < d1){ d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
          return d2 - d1; }`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        #ifdef USE_GEAR
        if (vGear.x > 0.5) { diffuseColor.rgb = gearAlbedo(); zr = vGear.y; zm = vGear.z; zEm = vGearEm; } else
        #endif
        {
          vec3 p = vBind; float ax = abs(p.x);
          bool arm = ax > 0.2 && p.y > 1.25, head = p.y > 1.5 && ax < 0.16;
          vec3 c = uSkin; float rough = 0.62; zEmis = 0.0; zEm = vec3(0.0); zm = 0.0;
          if (head) {
            c = uSkin;
            // A head-tie (gele), painted: indigo wrapped over the crown and the back of the head, a pale folded band.
            if (uHeadTie > 0.5) {
              float edge = 1.655 + 0.05 * smoothstep(0.02, -0.09, p.z);
              if (p.y > edge) {
                c = uHips; rough = 0.85;
                float f = fract((p.y - edge) * 22.0 + atan(p.x, p.z) * 0.8);
                c = mix(c, uTrim, (1.0 - smoothstep(0.04, 0.09, abs(f - 0.5))) * 0.55);
                c = mix(c, uTrim, 1.0 - smoothstep(0.004, 0.009, abs(p.y - edge - 0.008)));
              }
            }
          }
          else if (arm) { c = ax < 0.42 ? uArms : uSkin; if (ax > 0.4 && ax < 0.46) c = uTrim; }        // sleeves, armbands
          else if (p.y > 1.0) { c = uTorso; rough = 0.8; }
          else if (p.y > 0.74) { c = uHips; rough = 0.85; }
          else if (p.y > 0.11) { c = uLegs; rough = 0.8; if (p.y < 0.45 && uPattern == 1.0) c = mix(c, uTorso, 0.85); }
          else { c = uFeet; rough = 0.9; }
          bool cloth = !head && !(arm && ax >= 0.42) && p.y > 0.11;
          // Patterns: 1 leather straps, 2 hide with bone studs, 3 indigo adire (resist-dye circles and lines),
          // 4 scaled leather, 5 white cloth with gold borders.
          if (cloth && c != uSkin) {
            if (uPattern == 1.0) { float s = step(0.86, fract((p.x + p.y) * 9.0)); c = mix(c, c * 0.55, s); if (abs(p.y - 1.0) < 0.025) c = uTrim; }
            else if (uPattern == 2.0) { vec2 g = fract(vec2(p.x * 14.0, p.y * 14.0)) - 0.5; c = mix(c, uTrim, (1.0 - smoothstep(0.08, 0.13, length(g))) * step(1.0, p.y)); }
            else if (uPattern == 3.0) { vec2 q = vec2(atan(p.x, p.z) * 1.6, p.y * 10.0); vec2 g = fract(q) - 0.5;
              float ring = abs(length(g) - 0.28); c = mix(c, uTrim, (1.0 - smoothstep(0.03, 0.06, ring)) * 0.75);
              c = mix(c, uTrim * 0.8, (1.0 - smoothstep(0.01, 0.025, abs(fract(p.y * 5.0) - 0.5))) * 0.5); }
            else if (uPattern == 4.0) { vec2 q = vec2(atan(p.x, p.z) * 3.0, p.y * 18.0); q.x += floor(q.y) * 0.5; vec2 g = fract(q) - vec2(0.5, 0.0);
              float sc = smoothstep(0.35, 0.5, length(g * vec2(1.0, 0.8))); c = mix(c, c * 0.5, sc); c = mix(c, uTrim, step(0.93, fract(q.y)) * 0.6); rough = 0.55; }
            else if (uPattern == 5.0) { float b = step(0.9, fract(p.y * 4.0)); c = mix(c, uTrim, b); }
          }
          // Glyph tattoos (Nyota): gold glyphs on the skin of the arms and chest, faintly lit.
          if (uTattoo > 0.5 && (arm || head) && !head) {
            float u = (ax - 0.2) / 0.09, v = fract(atan(p.y - 1.437, p.z) / 6.2832 * 2.0);
            float gi = floor(fract(sin(floor(u) * 12.9) * 4375.5) * ${GLYPHS}.0);
            float g = texture2D(uGlyphs, vec2((gi + fract(u)) / ${GLYPHS}.0, v)).r;
            c = mix(c, uTrim, g * 0.8); zEm += vec3(1.0, 0.7, 0.25) * g * 0.6;
          }
          if (uEleni > 0.5) {
            // Obsidian skin, cracked; the cracks glow violet and breathe. Cloth turns to dark violet rags.
            float k = 1.0 - smoothstep(0.0, 0.05, fcrack(p.xy * 9.0 + p.z * 4.0));
            float k2 = 1.0 - smoothstep(0.0, 0.035, fcrack(p.yz * 15.0 + 7.0));
            float lum = dot(c, vec3(0.3, 0.59, 0.11));
            c = cloth && c != uSkin ? mix(vec3(0.05, 0.03, 0.07), vec3(0.13, 0.05, 0.17), clamp(lum * 1.6, 0.0, 1.0)) : vec3(0.025, 0.022, 0.03);
            rough = cloth ? 0.9 : 0.22;
            float br = 0.75 + 0.25 * sin(uTime * 2.0 + p.y * 6.0);
            zEm += vec3(0.55, 0.12, 1.0) * (k * 0.9 + k2 * 0.4) * br * (cloth ? 0.15 : 1.0);
            // Violet eyes and a mouth slit, painted on the face (they show through a mask's openings).
            if (head && p.z > 0.05) {
              float eye = (1.0 - smoothstep(0.006, 0.01, abs(p.y - 1.645))) * (1.0 - smoothstep(0.011, 0.017, abs(ax - 0.034)));
              float mouth = (1.0 - smoothstep(0.002, 0.0045, abs(p.y - 1.585))) * (1.0 - smoothstep(0.02, 0.027, ax));
              float f = max(eye, mouth);
              c = mix(c, vec3(0.5, 0.25, 0.9), f); zEm += vec3(0.7, 0.42, 1.0) * 5.0 * f;
            }
          }
          diffuseColor.rgb = c; zr = rough;
        }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = zr;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = zm;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += zEm;");
  };
  m.customProgramCacheKey = () => "mannequin-zones";
  return m;
}

// ---------------------------------------------------------------- gear (procedural pieces)

const std = (color: string, rough = 0.7, metal = 0, emissive = "#000000", ei = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive, emissiveIntensity: ei });

/** A tapered, curved horn: rings along a quadratic curve, radius falling to a point. */
function hornGeometry(len: number, r0: number, bend: THREE.Vector3, seg = 14, radial = 8): THREE.BufferGeometry {
  const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(), bend.clone().multiplyScalar(0.5).add(new THREE.Vector3(0, len * 0.5, 0)), bend.clone().add(new THREE.Vector3(0, len, 0)));
  const geo = new THREE.TubeGeometry(c, seg, r0, radial, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const pts = c.getSpacedPoints(seg);
  for (let i = 0; i <= seg; i++) {
    const k = Math.pow(1 - i / seg, 0.85) + 0.04;
    for (let j = 0; j <= radial; j++) {
      const vi = i * (radial + 1) + j;
      const p = new THREE.Vector3().fromBufferAttribute(pos, vi).sub(pts[i]).multiplyScalar(k).add(pts[i]);
      pos.setXYZ(vi, p.x, p.y, p.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** A robe from the waist to the ground (lathe). Torn hem for the Eleni (alpha-tested noise). */
function robe(top: number, rTop: number, rBot: number, col: string, trim: string, torn: boolean): THREE.Mesh {
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(rTop + (rBot - rTop) * Math.pow(t, 1.4), top - top * t + 0.02)); }
  const geo = new THREE.LatheGeometry(prof.reverse(), 28);
  const m = std(col, 0.88);
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vP; uniform vec3 uTrim; float rh(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float a = atan(vP.x, vP.z);
        ${torn ? "float n = rh(vec2(floor(a * 9.0), 1.0)) * 0.25 + rh(vec2(floor(a * 23.0), 2.0)) * 0.12; if (vP.y < n) discard;" : ""}
        float band = step(vP.y, 0.12) * step(0.06, vP.y) + step(abs(vP.y - ${top.toFixed(2)} + 0.05), 0.03);
        diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, band);
        diffuseColor.rgb *= 0.85 + 0.15 * sin(a * 14.0);`);
    sh.uniforms.uTrim = { value: new THREE.Color(trim) };
  };
  m.customProgramCacheKey = () => `robe-${torn}`;
  const mesh = new THREE.Mesh(geo, m);
  mesh.castShadow = true;
  return mesh;
}

/** The tower shield (Ngome): a tall curved board with a painted pattern and a metal rim. */
function towerShield(col: string, trim: string): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(0.72, 1.45, 0.05, 12, 4, 1);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - Math.pow(p.getX(i) / 0.36, 2) * 0.09);
  geo.computeVertexNormals();
  const cv = document.createElement("canvas"); cv.width = 128; cv.height = 256;
  const x = cv.getContext("2d")!;
  x.fillStyle = col; x.fillRect(0, 0, 128, 256);
  x.strokeStyle = trim; x.lineWidth = 7;
  for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(10, 30 + i * 40); x.lineTo(64, 10 + i * 40); x.lineTo(118, 30 + i * 40); x.stroke(); }
  x.beginPath(); x.arc(64, 128, 26, 0, Math.PI * 2); x.stroke();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.02, 4, 4), std("#6d6a64", 0.45, 0.8));
  rim.visible = false;
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.49, 0.03), std("#6d6a64", 0.4, 0.85));
  edge.position.z = -0.03;
  board.castShadow = edge.castShadow = true;
  g.add(board, edge, rim);
  return g;
}

/** Feather crown (Mganga): a fan of long feathers on a band. */
function featherCrown(col: string, tip: string): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.quadraticCurveTo(0.035, 0.12, 0, 0.3); shape.quadraticCurveTo(-0.035, 0.12, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 6);
  const cols = [col, tip];
  for (let i = 0; i < 11; i++) {
    const a = (i / 10 - 0.5) * 2.2;
    const f = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: cols[i % 2], roughness: 0.9, side: THREE.DoubleSide }));
    f.position.set(Math.sin(a) * 0.11, 0.02, Math.cos(a) * 0.04 - 0.03);
    f.rotation.set(-0.25, 0, -a * 0.55);
    g.add(f);
  }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.018, 6, 24), std("#7a3b1c", 0.8));
  band.rotation.x = Math.PI / 2;
  g.add(band);
  return g;
}

/** Crested helm (Ngome): a dome with a raised crest front to back. */
function crestedHelm(col: string, crest: string): THREE.Group {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), std(col, 0.4, 0.75));
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 20, 1, false, 0, Math.PI), std(crest, 0.8));
  c.rotation.set(0, Math.PI / 2, Math.PI / 2);
  c.position.y = 0.06;
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.012, 6, 24), std(col, 0.4, 0.75));
  brim.rotation.x = Math.PI / 2;
  dome.castShadow = c.castShadow = true;
  g.add(dome, c, brim);
  return g;
}

/** Crown of points (Nyota), gold. */
function crown(col: string): THREE.Group {
  const g = new THREE.Group();
  const m = std(col, 0.3, 0.9, "#5a3a08", 0.4);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.115, 0.05, 24, 1, true), m);
  g.add(band);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, s = new THREE.Mesh(new THREE.ConeGeometry(0.018, i % 2 ? 0.09 : 0.15, 6), m);
    s.position.set(Math.sin(a) * 0.11, 0.06 + (i % 2 ? 0 : 0.03), Math.cos(a) * 0.11);
    g.add(s);
  }
  return g;
}

/** Buffalo-skull mask (Nyati): a bone face with two wide horns. */
function buffaloSkull(bone: string): THREE.Group {
  const g = new THREE.Group();
  const m = std(bone, 0.75);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), m);
  face.scale.set(1.0, 1.25, 0.75);
  face.position.set(0, 0.0, 0.05);
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.16, 10), m);
  snout.position.set(0, -0.08, 0.09);
  snout.rotation.x = 0.35;
  const boss = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.035, 8, 16, Math.PI), m);
  boss.position.set(0, 0.09, 0.02);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(hornGeometry(0.34, 0.04, new THREE.Vector3(s * 0.28, -0.1, 0.05)), std("#2a221c", 0.5));
    h.position.set(s * 0.07, 0.09, 0.0);
    h.rotation.z = -s * 1.35;
    h.castShadow = true;
    g.add(h);
  }
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), std("#050403", 0.9));
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.04, 0.02, 0.12); eyeR.position.set(0.04, 0.02, 0.12);
  face.castShadow = true;
  g.add(face, snout, boss, eyeL, eyeR);
  return g;
}

/** Crystal staff (Mganga): wood shaft, bound head, a glowing crystal. */
function crystalStaff(glow: string): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 1.85, 8), std("#4a3020", 0.85));
  shaft.position.y = 0.925;
  const bind = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8), std("#8a6a3a", 0.6, 0.3));
  bind.position.y = 1.8;
  const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 2.5, roughness: 0.15, transparent: true, opacity: 0.92 }));
  cr.scale.set(0.7, 1.6, 0.7);
  cr.position.y = 1.97;
  shaft.castShadow = true;
  g.add(shaft, bind, cr);
  return g;
}

/** Horn pauldrons (Nyati): three short horns over each shoulder. */
function hornPauldron(s: number): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), std("#3a2a1e", 0.8));
  base.scale.set(1.1, 0.7, 1.0);
  g.add(base);
  for (let i = 0; i < 3; i++) {
    const h = new THREE.Mesh(hornGeometry(0.16 - i * 0.03, 0.028, new THREE.Vector3(s * 0.08, 0, -0.03)), std("#e0d4bc", 0.6));
    h.position.set(s * (0.02 + i * 0.03), 0.04, 0.04 - i * 0.05);
    h.rotation.z = -s * (0.5 + i * 0.2);
    h.castShadow = true;
    g.add(h);
  }
  return g;
}

// ---------------------------------------------------------------- figures

export interface Figure {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  bones: Record<string, THREE.Bone>;
  mat: THREE.MeshStandardMaterial;
  /** Pose at clip time t (seconds). */
  pose(clip: string, t: number): void;
  update(dt: number, time: number): void;
}

/**
 * A piece of gear on a bone. "bind": placed at a point of the bind pose (T-pose, metres, facing +Z) and carried by the
 * bone from there (masks, helms, eyes, pauldrons). "held": placed after posing, at the bone's posed position plus an
 * offset, with an orientation in the figure's own space (spears, shields, blades: they stay upright whatever the clip
 * does to the hand). "ground": like held, but standing on the ground under the bone (robes, staffs).
 */
interface Part { obj: THREE.Object3D; bone: string; mode: "bind" | "held" | "ground"; at: THREE.Vector3; rot: THREE.Euler }

/** Load an external gear model (art file) scaled to a length along its longest axis, centred on its grip. */
export async function gearModel(renderer: THREE.WebGLRenderer, file: string, size: number, recolour?: (m: THREE.MeshStandardMaterial) => void): Promise<THREE.Object3D> {
  const g = (await load(renderer, `./assets/gear/${file}.glb`)).scene.clone(true);
  const box = new THREE.Box3().setFromObject(g), s = box.getSize(new THREE.Vector3());
  const k = size / Math.max(s.x, s.y, s.z);
  g.scale.multiplyScalar(k);
  const c = box.getCenter(new THREE.Vector3()).multiplyScalar(k);
  const w = new THREE.Group();
  g.position.sub(c);
  w.add(g);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    // The file's far level (tools/lods.mjs) rides along hidden: the gear bake uses it for the far bodies.
    m.userData.gearLod = m.name === "lod1" || o.parent?.name === "lod1" ? 1 : 0;
    if (m.userData.gearLod) m.visible = false;
    m.castShadow = true;
    if (recolour) { m.material = (m.material as THREE.MeshStandardMaterial).clone(); recolour(m.material as THREE.MeshStandardMaterial); }
  });
  return w;
}

/** A mask as plain carved wood or gold: the file's own maps (white, glossy) are dropped. */
const plain = (m: THREE.MeshStandardMaterial, color: string, rough: number, metal: number) => {
  m.map = m.emissiveMap = m.metalnessMap = m.roughnessMap = null; m.emissive.set(0);
  m.color.set(color); m.roughness = rough; m.metalness = metal;
};

/** Obsidian and violet for the Eleni's gear. */
const eleniGear = (m: THREE.MeshStandardMaterial) => {
  m.color.multiplyScalar(0.18).lerp(new THREE.Color("#1a0d22"), 0.6);
  m.roughness = 0.3; m.metalness = 0.4;
  m.emissive = new THREE.Color("#5a1a9a"); m.emissiveIntensity = 0.25;
};

export async function createFigure(renderer: THREE.WebGLRenderer, clips: Map<string, THREE.AnimationClip>, kind: GuardKind | "ajire-mannequin" | "griot", eleni = false, eleniKind?: EleniKind): Promise<Figure> {
  const src = await load(renderer, "./assets/chars/mannequin.glb");
  const root = SkeletonUtils.clone(src.scene) as THREE.Group;
  const zones = kind === "ajire-mannequin" ? { skin: "#4a2c1d", torso: "#3a2c46", hips: "#1f1813", legs: "#1f1813", arms: "#3a2c46", feet: "#20160f", pattern: 5, trim: "#c08a3a" }
    : kind === "griot" ? { skin: "#3e2418", torso: "#e8dcc4", hips: "#22305e", legs: "#22305e", arms: "#3e2418", feet: "#2a1c12", pattern: 3, trim: "#e8dcc4", headtie: 1 }
    : GUARD[kind];
  const mat = zoneMaterial(zones, eleni);
  const bones: Record<string, THREE.Bone> = {};
  let body: THREE.SkinnedMesh | null = null;
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone;
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) {
      // The full mesh only (the low LODs are named lod0–lod2).
      if (m.name.startsWith("lod")) { m.visible = false; return; }
      m.material = mat; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      body = m;
    }
  });
  const mixer = new THREE.AnimationMixer(root);
  const parts: Part[] = [];
  const V = (a: [number, number, number]) => new THREE.Vector3(...a);
  const bind = (obj: THREE.Object3D, bone: string, at: [number, number, number], rot: [number, number, number] = [0, 0, 0]) => parts.push({ obj, bone, mode: "bind", at: V(at), rot: new THREE.Euler(...rot) });
  const held = (obj: THREE.Object3D, bone: string, off: [number, number, number], rot: [number, number, number] = [0, 0, 0]) => parts.push({ obj, bone, mode: "held", at: V(off), rot: new THREE.Euler(...rot) });
  const ground = (obj: THREE.Object3D, bone: string, off: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0]) => parts.push({ obj, bone, mode: "ground", at: V(off), rot: new THREE.Euler(...rot) });
  const rc = eleni ? eleniGear : undefined;
  const violet = "#b46bff";

  const k = kind;
  if (k === "askari") {
    held(await gearModel(renderer, "spear", 1.75, rc), "hand_r", [0, 0.3, 0.02], [0.18, 0, -0.08]);
    held(await gearModel(renderer, "shield", 0.62, rc), "lowerarm_l", [0.06, 0.0, 0.14], [0, 0.35, 0]);
    bind(await gearModel(renderer, "mask", 0.22, (m) => { plain(m, "#5a3520", 0.55, 0.05); if (eleni) eleniGear(m); }), "head", [0, 1.635, 0.1]);
  } else if (k === "nyati") {
    held(await gearModel(renderer, "shotel", 0.85, rc), "hand_r", [0, 0.25, 0.05], [0.35, 0, 0.25]);
    held(await gearModel(renderer, "shotel", 0.85, rc), "hand_l", [0, 0.25, 0.05], [0.35, Math.PI, -0.25]);
    bind(buffaloSkull(eleni ? "#2a2030" : "#e6dcc6"), "head", [0, 1.64, 0.03]);
    bind(hornPauldron(-1), "upperarm_r", [-0.2, 1.47, -0.03]);
    bind(hornPauldron(1), "upperarm_l", [0.2, 1.47, -0.03]);
  } else if (k === "mganga") {
    ground(robe(1.05, 0.2, 0.46, eleni ? "#1a0d22" : "#1f2f5c", eleni ? "#4a1a6a" : "#c7d3e8", eleni), "pelvis");
    ground(crystalStaff(eleni ? violet : "#9fe8ff"), "hand_r", [-0.02, 0, 0.03]);
    bind(featherCrown(eleni ? "#2a1238" : "#f0ead8", eleni ? "#5a1a8a" : "#b03a1a"), "head", [0, 1.7, 0.0]);
  } else if (k === "ngome") {
    held(towerShield(eleni ? "#140a1a" : "#6b3a1f", eleni ? "#6a2aa0" : "#d8b778"), "lowerarm_l", [0.02, -0.25, 0.24], [0, 0.25, 0]);
    held(await gearModel(renderer, "spear", 2.0, rc), "hand_r", [0, 0.45, 0.02], [0.08, 0, -0.05]);
    bind(crestedHelm(eleni ? "#1a1420" : "#7a6a52", eleni ? "#5a1a8a" : "#8a1e12"), "head", [0, 1.66, 0.0]);
  } else if (k === "griot") {
    // Griot (stand-in until her model is chosen): the mannequin, her indigo adire wrapper and head-tie painted in the
    // shader (no code-built robe or gele: owner's rule, models come from Meshy or licensed downloads).
  } else if (k === "nyota") {
    ground(robe(1.25, 0.18, 0.5, eleni ? "#120a18" : "#f2ead8", eleni ? "#6a2aa0" : "#d4a23c", eleni), "pelvis");
    bind(crown(eleni ? "#3a1a5a" : "#d9a640"), "head", [0, 1.75, -0.01]);
    bind(await gearModel(renderer, "mask", 0.21, (m) => { plain(m, "#d9a640", 0.3, 0.9); if (eleni) eleniGear(m); }), "head", [0, 1.635, 0.1]);
  }
  if (eleni) {
    // Violet eyes and a mouth slit (on the bare face; masked designs show them through the mask's openings).
    const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(violet).multiplyScalar(6) });
    const front = k === "askari" || k === "nyota" ? 0.13 : 0.105;
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), eyeMat);
      e.scale.set(1.5, 0.7, 0.6);
      bind(e, "head", [s * 0.034, 1.645, front]);
    }
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.005, 0.01), eyeMat);
    bind(mouth, "head", [0, 1.585, front - 0.005]);
    if (eleniKind === "thief") {
      const soul = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffcf7a").multiplyScalar(5) }));
      held(soul, "hand_l", [0, 0.02, 0.06]);
    }
    if (eleniKind === "whisperer") {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(violet).multiplyScalar(4) }));
      held(orb, "hand_r", [0, 0.05, 0.12]);
    }
  }

  // Bind-pose parts: parent now, keeping their T-pose placement.
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4();
  const inRoot = (b: THREE.Object3D) => new THREE.Matrix4().multiplyMatrices(rootInv.copy(root.matrixWorld).invert(), b.matrixWorld);
  for (const p of parts.filter((q) => q.mode === "bind")) {
    const D = new THREE.Matrix4().compose(p.at, new THREE.Quaternion().setFromEuler(p.rot), new THREE.Vector3(1, 1, 1));
    inRoot(bones[p.bone]).invert().multiply(D).decompose(p.obj.position, p.obj.quaternion, p.obj.scale);
    bones[p.bone].add(p.obj);
  }
  void body;

  // Silhouette scale per guard (BRIEF §6: distinct silhouettes; Nyota tallest).
  const sc: Record<string, number> = { askari: 1, nyati: 1.06, mganga: 1.04, ngome: 1.1, nyota: 1.15, "ajire-mannequin": 1.02, griot: 0.95 };
  root.scale.setScalar(eleniKind === "nestling" ? 0.45 : sc[k] ?? 1);

  let action: THREE.AnimationAction | null = null;
  return {
    root, mixer, bones, mat,
    pose(name, t) {
      const clip = clips.get(name);
      if (!clip) { console.warn("no clip", name); return; }
      mixer.stopAllAction();
      action = mixer.clipAction(clip);
      action.play();
      mixer.setTime(t);
      // Held and ground parts: placed in the posed figure's own space, then carried by their bone.
      root.updateMatrixWorld(true);
      const rs = root.scale.x;
      for (const p of parts.filter((q) => q.mode !== "bind")) {
        p.obj.removeFromParent();
        const bm = inRoot(bones[p.bone]);
        const bp = new THREE.Vector3().setFromMatrixPosition(bm);
        const pos = p.mode === "ground" ? new THREE.Vector3(bp.x, 0, bp.z).add(p.at.clone().divideScalar(rs)) : bp.add(p.at.clone().divideScalar(rs));
        const D = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(p.rot), new THREE.Vector3(1, 1, 1).divideScalar(rs));
        bm.invert().multiply(D).decompose(p.obj.position, p.obj.quaternion, p.obj.scale);
        bones[p.bone].add(p.obj);
      }
    },
    update(dt, time) { if (action) mixer.update(dt); (mat.userData.u as { uTime: THREE.IUniform }).uTime.value = time; },
  };
}

/** Stand a gear model upright (its longest side along +Y) with its grip `grip` of the way up from the lower end. */
export function upright(o: THREE.Object3D, grip: number): THREE.Group {
  const w = new THREE.Group(); w.add(o);
  const s0 = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
  if (s0.x >= s0.y && s0.x >= s0.z) o.rotation.z = Math.PI / 2; else if (s0.z >= s0.y && s0.z >= s0.x) o.rotation.x = Math.PI / 2;
  w.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
  o.position.sub(c); o.position.y += sz.y * (0.5 - grip);
  return w;
}

/**
 * The in-game Eleni (budget pass, 15 Dec): the painted mannequin in obsidian and violet with only the licensed gear
 * files (no gear built in code, owner's rule), the gear baked into the body (src/fx/skingear.ts), eyes painted in the
 * shader, and the mannequin's three levels of detail: one draw per Eleni. One merged geometry per kind, shared.
 */
type GearSpec = { file: string; size: number; bone: string; mode: "held" | "bind"; at: [number, number, number]; rot: [number, number, number]; grip?: number; plain?: [string, number, number] };
const ELENI_GEAR: Record<EleniKind, GearSpec[]> = {
  hunter: [
    { file: "spear", size: 1.8, bone: "hand_r", mode: "held", at: [0, 0.02, 0.03], rot: [0.12, 0, -0.05], grip: 0.36 },
    { file: "shield", size: 0.6, bone: "lowerarm_l", mode: "held", at: [0.07, -0.02, 0.12], rot: [0, 0.4, 0] },
    { file: "mask", size: 0.22, bone: "head", mode: "bind", at: [0, 1.635, 0.1], rot: [0, 0, 0], plain: ["#5a3520", 0.55, 0.05] },
  ],
  severer: [
    { file: "shotel", size: 0.72, bone: "hand_r", mode: "held", at: [0, 0.02, 0.04], rot: [0.35, Math.PI, 0.18], grip: 0.12 },
    { file: "shotel", size: 0.72, bone: "hand_l", mode: "held", at: [0, 0.02, 0.04], rot: [0.35, 0, -0.18], grip: 0.12 },
  ],
  whisperer: [{ file: "spear", size: 1.9, bone: "hand_r", mode: "held", at: [0, 0.02, 0.03], rot: [0.05, 0, -0.03], grip: 0.42 }],
  thief: [{ file: "mask", size: 0.21, bone: "head", mode: "bind", at: [0, 1.635, 0.1], rot: [0, 0, 0], plain: ["#d9a640", 0.3, 0.9] }],
  nestling: [],
};
const eleniBaked = new Map<string, Promise<Baked>>();

export interface EleniFigure extends Figure { lods: THREE.SkinnedMesh[]; setLod(i: number): void }

export async function createEleniFigure(renderer: THREE.WebGLRenderer, clips: Map<string, THREE.AnimationClip>, body: GuardKind, ek: EleniKind, idle: string): Promise<EleniFigure> {
  const src = await load(renderer, "./assets/chars/mannequin.glb");
  const root = SkeletonUtils.clone(src.scene) as THREE.Group;
  const mat = zoneMaterial(GUARD[body], true);
  useGear(mat);
  const bones: Record<string, THREE.Bone> = {};
  const lods: THREE.SkinnedMesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone;
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) {
      m.material = mat; m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false;
      if (m.name.startsWith("lod")) lods.push(m); else m.visible = false;
    }
  });
  lods.sort((a, b) => b.name.localeCompare(a.name)); // lod2 (6k), lod1 (3k), lod0 (1.5k)
  const mixer = new THREE.AnimationMixer(root);
  // Hands that hold (src/game/grip.ts): bend axes from the rest pose; the hands with gear close round it every frame.
  const holds = new Set(ELENI_GEAR[ek].filter((g) => g.mode === "held" && g.bone.startsWith("hand_")).map((g) => g.bone));
  const grips = [...holds].map((b) => makeGrip(root, "ue", b.endsWith("_l") ? "l" : "r"));
  const key = `${body}:${ek}`;
  if (!eleniBaked.has(key)) eleniBaked.set(key, (async () => {
    // Place the gear in the kind's idle pose: held pieces at the posed bone plus an offset in the figure's frame
    // (upright whatever the clip does to the hand), bind pieces at a bind-pose point (masks).
    const atlas = await gearAtlas(renderer);
    const clip = clips.get(idle);
    root.updateMatrixWorld(true);
    const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const inRoot = (b: THREE.Object3D) => new THREE.Matrix4().multiplyMatrices(rootInv, b.matrixWorld);
    const placed: THREE.Object3D[] = [];
    const binds: Array<[THREE.Object3D, GearSpec]> = [], helds: Array<[THREE.Object3D, GearSpec]> = [];
    for (const g of ELENI_GEAR[ek]) {
      const model = await gearModel(renderer, g.file, g.size, (m) => { if (g.plain) plain(m, ...g.plain); eleniGear(m); });
      if (g.file === "mask") model.traverse((o) => { o.userData.mask = true; });
      const obj = g.grip !== undefined ? upright(model, g.grip) : model;
      (g.mode === "bind" ? binds : helds).push([obj, g]);
    }
    for (const [obj, g] of binds) {
      const D = new THREE.Matrix4().compose(new THREE.Vector3(...g.at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...g.rot)), new THREE.Vector3(1, 1, 1));
      inRoot(bones[g.bone]).invert().multiply(D).decompose(obj.position, obj.quaternion, obj.scale);
      bones[g.bone].add(obj); placed.push(obj);
    }
    if (clip) { const a = mixer.clipAction(clip); a.play(); mixer.setTime(0); root.updateMatrixWorld(true); }
    for (const gr of grips) { gr.pre(); } root.updateMatrixWorld(true); for (const gr of grips) gr.post(); root.updateMatrixWorld(true);
    for (const [obj, g] of helds) {
      // Weapons in a hand go in the closed fist (spears stood upright; blades along the knuckles).
      const gr = g.bone.startsWith("hand_") ? grips[[...holds].indexOf(g.bone)] : null;
      if (gr && gripInFist(gr, obj, g.file === "shotel" ? Math.PI / 2 : 0, g.file === "spear" ? new THREE.Vector3(0, 1, 0.12) : undefined)) { placed.push(obj); continue; }
      const bm = inRoot(bones[g.bone]);
      const pos = new THREE.Vector3().setFromMatrixPosition(bm).add(new THREE.Vector3(...g.at));
      const D = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(...g.rot)), new THREE.Vector3(1, 1, 1));
      bm.invert().multiply(D).decompose(obj.position, obj.quaternion, obj.scale);
      bones[g.bone].add(obj); placed.push(obj);
    }
    const b = bakeGear(root, lods, placed, atlas, { skip: (lod, m) => lod === lods.length - 1 && !!m.userData.mask }); // no mask on the far level
    for (const o of placed) o.removeFromParent();
    mixer.stopAllAction();
    return b;
  })());
  const B = await eleniBaked.get(key)!;
  lods.forEach((m, i) => { m.geometry = B.geos[i]; });
  const sc: Record<string, number> = { askari: 1, nyati: 1.06, mganga: 1.04, ngome: 1.1, nyota: 1.15 };
  root.scale.setScalar(ek === "nestling" ? 0.45 : sc[body] ?? 1);
  let li = -1;
  const setLod = (i: number) => { if (i === li) return; li = i; lods.forEach((m, k) => { m.visible = k === i; }); };
  setLod(0);
  let action: THREE.AnimationAction | null = null;
  return {
    root, mixer, bones, mat, lods, setLod,
    pose(name, t) {
      const clip = clips.get(name);
      if (!clip) return;
      mixer.stopAllAction();
      action = mixer.clipAction(clip); action.play(); mixer.setTime(t);
    },
    update(dt, time) {
      for (const g of grips) g.pre();
      if (action) mixer.update(dt);
      for (const g of grips) g.post();
      (mat.userData.u as { uTime: THREE.IUniform }).uTime.value = time;
    },
  };
}

export function obelisk(): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.42, 0.75, 5.2, 4, 8);
  geo.rotateY(Math.PI / 4);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 + Math.sin(y * 3.1) * 0.03)); }
  geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: "#0b0a0d", roughness: 0.28, metalness: 0.2 });
  // uOn: 1 live (violet glyphs), 0 silenced by Sabotage (the glyphs gutter to a dull gold).
  const uOn = { value: 1 };
  g.userData.uOn = uOn;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlyphs = { value: glyphStrip() };
    sh.uniforms.uOn = uOn;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vP; uniform sampler2D uGlyphs; uniform float uOn;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        { float a = atan(vP.x, vP.z) / 6.2832 + 0.5; float u = a * 4.0, v = (vP.y + 2.6) / 0.42;
          float gi = floor(fract(sin(floor(v) * 7.7 + floor(u) * 3.1) * 4375.5) * ${GLYPHS}.0);
          float g = texture2D(uGlyphs, vec2((gi + clamp((fract(u) - 0.3) / 0.4, 0.0, 1.0)) / ${GLYPHS}.0, fract(v))).r;
          g *= step(0.3, fract(u)) * step(fract(u), 0.7) * step(-1.6, vP.y);
          totalEmissiveRadiance += mix(vec3(0.5, 0.3, 0.08) * 0.5, vec3(0.6, 0.15, 1.0) * 3.0, uOn) * g; }`);
  };
  const stone = new THREE.Mesh(geo, m);
  stone.position.y = 2.6;
  stone.castShadow = true;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42 * 1.414, 0.6, 4), m);
  cap.position.y = 5.5;
  const glow = new THREE.PointLight("#a050ff", 6, 9, 2);
  glow.position.y = 1.2;
  g.add(stone, cap, glow);
  return g;
}

/** Ajire option A: the African Warrior (minglanders1, CC BY 4.0) with his own rig and clips. */
export async function createWarrior(renderer: THREE.WebGLRenderer): Promise<{ root: THREE.Group; mixer: THREE.AnimationMixer; clips: THREE.AnimationClip[]; bones: Record<string, THREE.Bone> }> {
  const src = await load(renderer, "./assets/chars/african_warrior.glb");
  const root = SkeletonUtils.clone(src.scene) as THREE.Group;
  const bones: Record<string, THREE.Bone> = {};
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone;
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) { if (m.name.startsWith("lod")) m.visible = false; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
  });
  return { root, mixer: new THREE.AnimationMixer(root), clips: src.animations, bones };
}
