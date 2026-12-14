// Post chain for the locked look (BRIEF §10: style E2 + crushed blacks + dark-sunset haze):
//   scene (HDR, with depth) → atmosphere (depth haze, red-orange toward the sun, dusty glow) → NaN guard → bloom
//   (bright sources only) → tone curve (hue-preserving: linear to 0.6, then a soft shoulder; only very bright
//   sources such as the sun and fire cores bleach toward white) → sRGB → SMAA → grade (soft crushed blacks and an
//   S-curve on luminance so dark reds keep their green and blue, saturation, split tone) + film grain + vignette.
// The look's target frames are docs/plan/img/style/F1–F4.jpg (BRIEF §10).
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const quadVS = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export interface Atmos {
  density: number; heightFalloff: number; away: THREE.Color; toward: THREE.Color; glow: number; sunDir: THREE.Vector3; skyBlend: number;
}

/** Depth-based aerial haze with sun-direction scattering, applied in linear HDR before bloom. */
class AtmospherePass extends Pass {
  quad: FullScreenQuad;
  mat: THREE.ShaderMaterial;
  constructor(private camera: THREE.PerspectiveCamera) {
    super();
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null },
        uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() },
        uDensity: { value: 0.0016 }, uFalloff: { value: 0.012 }, uAway: { value: new THREE.Color() }, uToward: { value: new THREE.Color() },
        uGlow: { value: 1 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSkyBlend: { value: 0.35 },
      },
      vertexShader: quadVS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse, tDepth; uniform mat4 uProjInv, uCamWorld; uniform vec3 uCamPos;
        uniform float uDensity, uFalloff, uGlow, uSkyBlend; uniform vec3 uAway, uToward, uSunDir; varying vec2 vUv;
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          float d = texture2D(tDepth, vUv).x;
          vec4 vp = uProjInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vp /= vp.w;
          vec3 wp = (uCamWorld * vec4(vp.xyz, 1.0)).xyz;
          vec3 ray = wp - uCamPos; float dist = length(ray); vec3 rd = ray / max(dist, 1e-4);
          float s = max(dot(rd, uSunDir), 0.0);
          vec3 fogCol = mix(uAway, uToward, pow(s, 3.0)) + uToward * pow(s, 28.0) * uGlow;
          if (d >= 0.99999) { // sky: only a dusty band near the horizon
            float band = exp(-abs(rd.y) * 9.0) * uSkyBlend;
            gl_FragColor = vec4(mix(c.rgb, fogCol, band), c.a); return;
          }
          // Exponential height fog: thicker low down, integrated along the ray.
          float h0 = uCamPos.y, k = uFalloff, dy = rd.y * dist;
          float avg = abs(dy) > 0.01 ? (exp(-k * h0) - exp(-k * (h0 + dy))) / (k * dy) : exp(-k * h0);
          float f = 1.0 - exp(-uDensity * dist * clamp(avg, 0.0, 2.0) * 6.0);
          gl_FragColor = vec4(mix(c.rgb, fogCol, clamp(f, 0.0, 1.0)), c.a);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  set(a: Atmos) {
    const u = this.mat.uniforms;
    u.uDensity.value = a.density; u.uFalloff.value = a.heightFalloff; u.uAway.value.copy(a.away); u.uToward.value.copy(a.toward);
    u.uGlow.value = a.glow; u.uSunDir.value.copy(a.sunDir); u.uSkyBlend.value = a.skyBlend;
  }
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const u = this.mat.uniforms;
    u.tDiffuse.value = readBuffer.texture;
    u.tDepth.value = readBuffer.depthTexture;
    u.uProjInv.value.copy(this.camera.projectionMatrixInverse);
    u.uCamWorld.value.copy(this.camera.matrixWorld);
    u.uCamPos.value.setFromMatrixPosition(this.camera.matrixWorld);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

export interface Grade { crush: number; contrast: number; saturation: number; shadowTint: THREE.Color; highlightTint: THREE.Color; split: number; vignette: number; grain: number; lift: number }

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uCrush: { value: 0.04 }, uContrast: { value: 1.12 }, uSat: { value: 1.08 },
    uShadow: { value: new THREE.Color(0.5, 0.45, 0.42) }, uHigh: { value: new THREE.Color(1.0, 0.72, 0.42) }, uSplit: { value: 0.06 },
    uVignette: { value: 0.32 }, uGrain: { value: 0.035 }, uLift: { value: 0.0 },
  },
  vertexShader: quadVS,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uCrush, uContrast, uSat, uSplit, uVignette, uGrain, uLift;
    uniform vec3 uShadow, uHigh; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    // Tone curve on luminance: a soft crush (L^2 (1+k)/(L+k): darks sink smoothly to black, never clip) and an
    // S-curve around a pivot. Colour is scaled by the luminance ratio, so hue and saturation survive in the darks.
    float curve(float L){
      float k = max(uCrush, 1e-4);
      L = L * L * (1.0 + k) / (L + k);
      const float p = 0.32;
      return L < p ? p * pow(L / p, uContrast) : 1.0 - (1.0 - p) * pow((1.0 - L) / (1.0 - p), uContrast);
    }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;                         // display-referred (after the tone curve + sRGB)
      float l0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= curve(clamp(l0, 0.0, 1.0)) / max(l0, 1e-4);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);                                     // saturation
      float sh = 1.0 - smoothstep(0.0, 0.4, l), hi = smoothstep(0.4, 1.0, l);
      c += (uShadow - 0.5) * uSplit * sh * l * 4.0 + (uHigh - 0.5) * uSplit * hi; // split tone (fades out at black)
      c += uLift;
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.85);
      c *= mix(1.0 - uVignette, 1.0, smoothstep(0.8, 0.2, length(d)));
      float n = h(vUv * 1931.0 + fract(uTime * 7.13) * 97.0) - 0.5;
      c += n * uGrain * (0.25 + l) * (1.0 - l * 0.6);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

/**
 * Tone curve in linear HDR. Mode 0: hue-preserving (replaced ACES in the realism pass, whose toe turned every dark
 * red-brown pure red). Mode 1 (the stylized looks, owner's "Unreal" prompt, 14 Dec): ACES filmic (Hill's fit), blended
 * with the hue-preserving curve by uAcesHue so the darkest red-browns keep some of their hue.
 */
const ToneShader = {
  uniforms: { tDiffuse: { value: null }, uExposure: { value: 1 }, uKnee: { value: 0.6 }, uBleach: { value: 0.55 }, uMode: { value: 0 }, uAcesHue: { value: 0.3 } },
  vertexShader: quadVS,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uExposure, uKnee, uBleach, uMode, uAcesHue; varying vec2 vUv;
    // ACES filmic, Stephen Hill's fit (sRGB -> ACEScg-ish input matrix, RRT+ODT fit, output matrix).
    vec3 rrtOdt(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
    vec3 aces(vec3 c){
      const mat3 inM = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
      const mat3 outM = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      return clamp(outM * rrtOdt(inM * c), 0.0, 1.0);
    }
    void main(){
      vec3 c = max(texture2D(tDiffuse, vUv).rgb * uExposure, 0.0);
      if (uMode > 0.5) {
        vec3 a = aces(c * 1.25);
        float m = max(max(c.r, c.g), c.b), ma = max(max(a.r, a.g), a.b);
        vec3 h = c * (ma / max(m, 1e-5));                     // the same brightness, the scene's own hue
        gl_FragColor = vec4(mix(a, h, uAcesHue * (1.0 - smoothstep(0.2, 0.8, ma))), 1.0); return;
      }
      float m = max(max(c.r, c.g), c.b);
      float mt = m < uKnee ? m : uKnee + (1.0 - uKnee) * (1.0 - exp(-(m - uKnee) / (1.0 - uKnee)));
      vec3 t = c * (mt / max(m, 1e-5));
      t = mix(t, vec3(mt), smoothstep(1.2, 8.0, m) * uBleach); // only the sun and fire cores bleach toward white
      gl_FragColor = vec4(t, 1.0);
    }`,
};

const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: quadVS,
  fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = min(c, vec4(512.0)); }`,
};

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(size.x, size.y) });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const atmos = new AtmospherePass(camera);
  composer.addPass(atmos);
  composer.addPass(new ShaderPass(SanitizeShader));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.42, 0.62, 1.25);
  composer.addPass(bloom);
  const tone = new ShaderPass(ToneShader);
  composer.addPass(tone);
  renderer.toneMapping = THREE.NoToneMapping; // the tone curve above does it; OutputPass only converts to sRGB
  composer.addPass(new OutputPass());
  composer.addPass(new SMAAPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  return {
    composer, bloom, grade, atmos, tone,
    setExposure(e: number) { tone.uniforms.uExposure.value = e; },
    /** 0: the hue-preserving curve; 1: ACES filmic (stylized looks). */
    setTone(mode: number) { tone.uniforms.uMode.value = mode; },
    setGrade(g: Partial<Grade>) {
      const u = grade.uniforms;
      if (g.crush !== undefined) u.uCrush.value = g.crush;
      if (g.contrast !== undefined) u.uContrast.value = g.contrast;
      if (g.saturation !== undefined) u.uSat.value = g.saturation;
      if (g.shadowTint) u.uShadow.value.copy(g.shadowTint);
      if (g.highlightTint) u.uHigh.value.copy(g.highlightTint);
      if (g.split !== undefined) u.uSplit.value = g.split;
      if (g.vignette !== undefined) u.uVignette.value = g.vignette;
      if (g.grain !== undefined) u.uGrain.value = g.grain;
      if (g.lift !== undefined) u.uLift.value = g.lift;
    },
    render(t: number) { grade.uniforms.uTime.value = t; composer.render(); },
    setSize(w: number, h: number) { composer.setSize(w, h); },
  };
}
