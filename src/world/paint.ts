// Paint for the untextured huts in the locked look. Each vertex carries _PAINT = (exposure AO, class, random):
// classes 0 mud wall, 1 thatch, 2 wood, 3 stone, 4 earth floor. Colour = BRIEF §10 palette × a triplanar detail
// borrowed from the ground scan layers (no extra textures), darkened in crevices, lit a little on top faces.
// Per-instance: wall tint from the instance colour, thatch age and detail offset from the instance id.
import * as THREE from "three";

// The BRIEF §10 palette, untinted (realism pass, 14 Dec): the looks tint walls at run time (src/world/sky.ts wallTint).
export const PAINT = { mud: "#C68B59", thatch: "#B98A4A", wood: "#6B4226", stone: "#8A7F72", floor: "#8B5A32" };

/** Look tint on hut walls, thatch and wood (linear multiplier), set per look by src/world/sky.ts. */
export const WALL_TINT = { value: new THREE.Color(1, 1, 1) };

export function makePaintMaterial(albedo: THREE.Texture): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  const cols = [PAINT.mud, PAINT.thatch, PAINT.wood, PAINT.stone, PAINT.floor].map((c) => new THREE.Color(c));
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uAlb = { value: albedo };
    sh.uniforms.uCol = { value: cols };
    sh.uniforms.uTint = WALL_TINT;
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
        uniform highp sampler2DArray uAlb; uniform vec3 uCol[5]; uniform vec3 uTint;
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
