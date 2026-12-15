// High-Contrast Painted Surfaces (owner, 15 Dec 2026: "on all model and assets"). From the owner's prompt: "The richness
// comes from deep contrast inside the painted textures themselves — dark painted crevices, cobblestone mortar cracks,
// panel seams, surface scratches, and rich tonal shading — paired with bold, saturated color pops strictly on key focal
// points (character outfits, weapon energy trails, loot drops, and glowing emblems). No black outlines: keep edges clean
// and natural using realistic lighting, specular highlights, and painted texture contrast."
// One patch for every lit material, chained after its own shader hooks, on the final albedo:
//   - painted crevices: the darkest texels of each texture (cracks, mortar, seams, scratches) sink deeper, so the
//     detail that is already painted in reads from further away;
//   - rich tonal shading: an S-curve on the albedo's value (darks darker, lights held);
//   - colour where it matters: the world ("env") is muted a little, characters and their outfits ("focal") get a
//     saturation lift; energy trails, loot and glyph emblems are emissive or additive and keep their full colour;
//   - specular: smooth surfaces get a slightly crisper highlight. No outline pass, no edge detection.
// Cheap: a handful of ALU per fragment, no textures, no extra passes. PAINT.uPaintK.value = 0 turns it off (compare).
import * as THREE from "three";

export const PAINT = { uPaintK: { value: new URLSearchParams(location.search).get("paint") === "0" ? 0 : 1 } };
type Profile = "env" | "focal";

const CHUNK = (p: Profile) => /* glsl */ `
  {
    vec3 pc = max(diffuseColor.rgb, vec3(0.0));
    #ifdef USE_MAP
      // Deep contrast inside the painted texture: each texel against a blurred read of its own neighbourhood (a coarse
      // mip). Cracks, mortar, seams and scratches are darker than their surroundings, so they sink; raised, worn
      // edges are lighter, so they lift.
      const vec3 PW = vec3(0.2126, 0.7152, 0.0722);
      float m0 = dot(texture2D(map, vMapUv).rgb, PW), m1 = dot(texture2D(map, vMapUv, 3.5).rgb, PW);
      pc *= pow(clamp(m0 / max(m1, 1e-3), 0.3, 1.8), ${p === "env" ? "0.85" : "0.5"});
    #endif
    float pl = dot(pc, vec3(0.2126, 0.7152, 0.0722));
    // Painted crevices: the darkest texels (in linear light) sink further.
    float cav = smoothstep(0.0, ${p === "env" ? "0.11" : "0.07"}, pl);
    vec3 painted = pc * mix(${p === "env" ? "0.42" : "0.58"}, 1.0, cav);
    // Rich tonal shading: an S-curve on value, hue kept.
    float pv = max(max(painted.r, painted.g), painted.b);
    float sv = pow(clamp(pv, 0.0, 1.0), ${p === "env" ? "1.12" : "1.06"});
    sv = mix(sv, sv * sv * (3.0 - 2.0 * sv), ${p === "env" ? "0.3" : "0.18"});
    painted *= pv > 1e-4 ? sv / pv : 1.0;
    // Colour pops only on focal points.
    float pl2 = dot(painted, vec3(0.2126, 0.7152, 0.0722));
    painted = mix(vec3(pl2), painted, ${p === "env" ? "0.84" : "1.18"});
    diffuseColor.rgb = mix(diffuseColor.rgb, painted, uPaintK);
  }`;

const done = new WeakSet<THREE.Material>();

/** Patch one material (MeshStandard / MeshPhysical), keeping any hook it already has. */
export function paintMaterial(m: THREE.Material, p: Profile): void {
  const s = m as THREE.MeshStandardMaterial;
  if (done.has(m) || !(s.isMeshStandardMaterial || (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) || m.userData.noPaint) return;
  done.add(m);
  const key0 = m.customProgramCacheKey(); // taken before the hook changes (the default key is the hook's source)
  const prev = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms.uPaintK = PAINT.uPaintK;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uPaintK;");
    const at = sh.fragmentShader.includes("#include <roughnessmap_fragment>") ? "#include <roughnessmap_fragment>" : "#include <emissivemap_fragment>";
    sh.fragmentShader = sh.fragmentShader.replace(at, `${CHUNK(p)}\n${at}`);
    // Crisper highlights on smooth surfaces (realistic specular instead of outlines).
    sh.fragmentShader = sh.fragmentShader.replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, roughnessFactor * (roughnessFactor < 0.7 ? 0.86 : 1.0), uPaintK);");
  };
  m.customProgramCacheKey = () => `${key0}|painted-${p}`;
  m.needsUpdate = true;
}

/** Patch every lit material under root. Skinned meshes (people) are focal; everything else is the world. */
export function paintObject(root: THREE.Object3D, force?: Profile): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const p: Profile = force ?? ((mesh as THREE.SkinnedMesh).isSkinnedMesh ? "focal" : "env");
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) paintMaterial(m, p);
  });
}
