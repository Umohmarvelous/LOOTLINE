// Post chain for the locked look (BRIEF §10: style E2 + crushed blacks + dark-sunset haze), rebuilt 15 Dec for the
// draw budget (BRIEF §12, owner: "non negotiable"): 10 draws instead of 23.
//   scene (HDR, with depth) → atmosphere (depth haze + NaN guard, 1 draw) → bloom (bright sources only: 4 downsamples,
//   3 additive upsamples, 7 draws at half resolution and below) → final (bloom added, the hue-preserving tone curve,
//   sRGB, grade: soft crushed blacks, an S-curve on luminance, saturation, split tone, grain, vignette; 1 draw) →
//   FXAA (1 draw; the game folds it into the lens-blood pass instead, src/fx/health.ts).
// The look's target frames are docs/plan/img/style/F1–F4.jpg (BRIEF §10).
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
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
        uInk: { value: 0.82 },
      },
      vertexShader: quadVS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse, tDepth; uniform mat4 uProjInv, uCamWorld; uniform vec3 uCamPos;
        uniform float uDensity, uFalloff, uGlow, uSkyBlend, uInk; uniform vec3 uAway, uToward, uSunDir; varying vec2 vUv;
        float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return -v.z / v.w; }
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); // NaN guard (was its own pass)
          c = min(c, vec4(512.0));
          float d = texture2D(tDepth, vUv).x;
          // Ink (owner, 16 Dec: "more black outlines"; the locked look's references include Borderlands): a dark line
          // where the depth breaks — silhouettes and the edges of things in front of others. About a pixel at 1080p,
          // wider on bigger screens; strongest near, gone by 120 m; a jump of at least half a metre and 7% of the
          // distance, so grass and bumps in the ground stay clean.
          {
            vec2 px = max(1.0, float(textureSize(tDepth, 0).y) / 1080.0) / vec2(textureSize(tDepth, 0));
            float zc = viewZ(vUv);
            float zn = min(min(viewZ(vUv + vec2(px.x, 0.0)), viewZ(vUv - vec2(px.x, 0.0))), min(viewZ(vUv + vec2(0.0, px.y)), viewZ(vUv - vec2(0.0, px.y))));
            float jump = zc - zn; // something nearer beside this pixel: this pixel is the far side of an edge
            float edge = smoothstep(0.07, 0.14, jump / max(zn, 0.1)) * step(0.5, jump) * (1.0 - smoothstep(60.0, 120.0, zn));
            c.rgb *= 1.0 - edge * uInk;
          }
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

/**
 * Bloom (bright sources only), a dual filter: a 13-tap downsample with a soft threshold and a Karis average on the
 * first step (no fireflies), three more downsamples, then three tent upsamples added into the level above. The result
 * stays in the half-resolution target (rts[0]) for the final pass. 7 draws, none at full resolution.
 */
class BloomPass extends Pass {
  strength = 0.42; threshold = 1.25; knee = 0.5; radius = 0.62;
  rts: THREE.WebGLRenderTarget[];
  private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial; private quad: FullScreenQuad;
  constructor(w: number, h: number) {
    super();
    this.needsSwap = false;
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.rts = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(1, 1, o));
    this.setSize(w, h);
    this.down = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 1 }, uThreshold: { value: 1.25 }, uKnee: { value: 0.5 } },
      vertexShader: quadVS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst, uThreshold, uKnee; varying vec2 vUv;
        vec3 S(vec2 o){ return texture2D(tSrc, vUv + o * uTexel).rgb; }
        float kw(vec3 c){ return 1.0 / (1.0 + max(max(c.r, c.g), c.b)); }
        void main(){
          vec3 a = S(vec2(-2.0, 2.0)), b = S(vec2(0.0, 2.0)), c = S(vec2(2.0, 2.0)), d = S(vec2(-2.0, 0.0)), e = S(vec2(0.0)), f = S(vec2(2.0, 0.0));
          vec3 g = S(vec2(-2.0, -2.0)), h = S(vec2(0.0, -2.0)), i = S(vec2(2.0, -2.0)), j = S(vec2(-1.0, 1.0)), k = S(vec2(1.0, 1.0)), l = S(vec2(-1.0, -1.0)), m = S(vec2(1.0, -1.0));
          vec3 col;
          if (uFirst > 0.5) { // Karis average per 2x2 group, then the soft threshold
            vec3 g0 = (a + b + d + e) * 0.25, g1 = (b + c + e + f) * 0.25, g2 = (d + e + g + h) * 0.25, g3 = (e + f + h + i) * 0.25, g4 = (j + k + l + m) * 0.25;
            float w0 = kw(g0), w1 = kw(g1), w2 = kw(g2), w3 = kw(g3), w4 = kw(g4);
            col = (g0 * w0 * 0.125 + g1 * w1 * 0.125 + g2 * w2 * 0.125 + g3 * w3 * 0.125 + g4 * w4 * 0.5) / (w0 * 0.125 + w1 * 0.125 + w2 * 0.125 + w3 * 0.125 + w4 * 0.5);
            float br = max(max(col.r, col.g), col.b);
            float rq = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee); rq = rq * rq / (4.0 * uKnee + 1e-4);
            col *= max(rq, br - uThreshold) / max(br, 1e-4);
          } else {
            col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
          }
          gl_FragColor = vec4(max(col, 0.0), 1.0);
        }`,
    });
    this.up = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uScatter: { value: 0.7 } },
      vertexShader: quadVS, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
      fragmentShader: /* glsl */ `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uScatter; varying vec2 vUv;
        vec3 S(vec2 o){ return texture2D(tSrc, vUv + o * uTexel).rgb; }
        void main(){
          vec3 c = S(vec2(0.0)) * 4.0 + (S(vec2(-1.0, 0.0)) + S(vec2(1.0, 0.0)) + S(vec2(0.0, -1.0)) + S(vec2(0.0, 1.0))) * 2.0
            + S(vec2(-1.0, -1.0)) + S(vec2(1.0, -1.0)) + S(vec2(-1.0, 1.0)) + S(vec2(1.0, 1.0));
          gl_FragColor = vec4(c / 16.0 * uScatter, 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.down);
  }
  setSize(w: number, h: number) {
    this.rts.forEach((rt, i) => rt.setSize(Math.max(1, Math.floor(w / 2 ** (i + 1))), Math.max(1, Math.floor(h / 2 ** (i + 1)))));
  }
  render(renderer: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const d = this.down.uniforms, u = this.up.uniforms;
    d.uThreshold.value = this.threshold; d.uKnee.value = this.knee;
    this.quad.material = this.down;
    let src: THREE.Texture = readBuffer.texture, sw = readBuffer.width, sh = readBuffer.height;
    const auto = renderer.autoClear; renderer.autoClear = false;
    for (let i = 0; i < 4; i++) {
      d.tSrc.value = src; d.uTexel.value.set(1 / sw, 1 / sh); d.uFirst.value = i === 0 ? 1 : 0;
      renderer.setRenderTarget(this.rts[i]); renderer.clear(); this.quad.render(renderer);
      src = this.rts[i].texture; sw = this.rts[i].width; sh = this.rts[i].height;
    }
    this.quad.material = this.up;
    u.uScatter.value = 0.45 + this.radius * 0.55;
    for (let i = 3; i > 0; i--) {
      u.tSrc.value = this.rts[i].texture; u.uTexel.value.set(1 / this.rts[i].width, 1 / this.rts[i].height);
      renderer.setRenderTarget(this.rts[i - 1]); this.quad.render(renderer);
    }
    renderer.autoClear = auto;
  }
  dispose() { this.rts.forEach((r) => r.dispose()); this.down.dispose(); this.up.dispose(); this.quad.dispose(); }
}

/**
 * The final pass: bloom added in linear HDR, then the tone curve (mode 0: hue-preserving, linear to the knee and a soft
 * shoulder, only the sun and fire cores bleach toward white; mode 1: ACES filmic, Hill's fit), sRGB, and the grade
 * (soft crushed blacks, an S-curve on luminance so dark reds keep their hue, saturation, split tone, lift, vignette,
 * grain). One draw (it replaced the tone, sRGB, SMAA and grade passes).
 */
const FinalShader = {
  uniforms: {
    tDiffuse: { value: null }, tBloom: { value: null }, uBloom: { value: 0.42 },
    uExposure: { value: 1 }, uKnee: { value: 0.6 }, uBleach: { value: 0.55 }, uMode: { value: 0 }, uAcesHue: { value: 0.3 },
    uTime: { value: 0 }, uCrush: { value: 0.04 }, uContrast: { value: 1.12 }, uSat: { value: 1.08 },
    uShadow: { value: new THREE.Color(0.5, 0.45, 0.42) }, uHigh: { value: new THREE.Color(1.0, 0.72, 0.42) }, uSplit: { value: 0.06 },
    uVignette: { value: 0.32 }, uGrain: { value: 0.035 }, uLift: { value: 0.0 }, uVigTint: { value: new THREE.Color(0, 0, 0) },
  },
  vertexShader: quadVS,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tBloom; uniform float uBloom, uExposure, uKnee, uBleach, uMode, uAcesHue;
    uniform float uTime, uCrush, uContrast, uSat, uSplit, uVignette, uGrain, uLift; uniform vec3 uShadow, uHigh, uVigTint; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    vec3 rrtOdt(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
    vec3 aces(vec3 c){
      const mat3 inM = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
      const mat3 outM = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      return clamp(outM * rrtOdt(inM * c), 0.0, 1.0);
    }
    vec3 tone(vec3 c){
      if (uMode > 0.5) {
        vec3 a = aces(c * 1.25);
        float m = max(max(c.r, c.g), c.b), ma = max(max(a.r, a.g), a.b);
        vec3 hh = c * (ma / max(m, 1e-5));
        return mix(a, hh, uAcesHue * (1.0 - smoothstep(0.2, 0.8, ma)));
      }
      float m = max(max(c.r, c.g), c.b);
      float mt = m < uKnee ? m : uKnee + (1.0 - uKnee) * (1.0 - exp(-(m - uKnee) / (1.0 - uKnee)));
      vec3 t = c * (mt / max(m, 1e-5));
      return mix(t, vec3(mt), smoothstep(1.2, 8.0, m) * uBleach);
    }
    vec3 srgb(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    float curve(float L){
      float k = max(uCrush, 1e-4);
      L = L * L * (1.0 + k) / (L + k);
      const float p = 0.32;
      return L < p ? p * pow(L / p, uContrast) : 1.0 - (1.0 - p) * pow((1.0 - L) / (1.0 - p), uContrast);
    }
    void main(){
      vec3 c = max(texture2D(tDiffuse, vUv).rgb + texture2D(tBloom, vUv).rgb * uBloom, 0.0) * uExposure;
      c = srgb(tone(c));
      float l0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= curve(clamp(l0, 0.0, 1.0)) / max(l0, 1e-4);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      float sh = 1.0 - smoothstep(0.0, 0.4, l), hi = smoothstep(0.4, 1.0, l);
      c += (uShadow - 0.5) * uSplit * sh * l * 4.0 + (uHigh - 0.5) * uSplit * hi;
      c += uLift;
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.85);
      float vg = 1.0 - smoothstep(0.2, 0.8, length(d));
      c = mix(mix(c, uVigTint, uVignette), c, vg);
      float n = h(vUv * 1931.0 + fract(uTime * 7.13) * 97.0) - 0.5;
      c += n * uGrain * (0.25 + l) * (1.0 - l * 0.6);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

/** FXAA 3.11-style (luma edges, one pass) on the display-referred image: the GLSL is shared with the lens-blood pass. */
export const FXAA_GLSL = /* glsl */ `
  float fxL(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
  vec3 fxaa(sampler2D tex, vec2 uv, vec2 px){
    vec3 rgbM = texture2D(tex, uv).rgb;
    vec3 rgbNW = texture2D(tex, uv + vec2(-1.0, -1.0) * px).rgb, rgbNE = texture2D(tex, uv + vec2(1.0, -1.0) * px).rgb;
    vec3 rgbSW = texture2D(tex, uv + vec2(-1.0, 1.0) * px).rgb, rgbSE = texture2D(tex, uv + vec2(1.0, 1.0) * px).rgb;
    float lM = fxL(rgbM), lNW = fxL(rgbNW), lNE = fxL(rgbNE), lSW = fxL(rgbSW), lSE = fxL(rgbSE);
    float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
    if (lMax - lMin < max(0.0312, lMax * 0.125)) return rgbM;
    vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
    float red = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
    float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
    dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * px;
    vec3 a = 0.5 * (texture2D(tex, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tex, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
    vec3 b = a * 0.5 + 0.25 * (texture2D(tex, uv + dir * -0.5).rgb + texture2D(tex, uv + dir * 0.5).rgb);
    float lB = fxL(b);
    return (lB < lMin || lB > lMax) ? a : b;
  }`;
const FxaaShader = {
  uniforms: { tDiffuse: { value: null }, uPx: { value: new THREE.Vector2(1 / 1280, 1 / 720) } },
  vertexShader: quadVS,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uPx; varying vec2 vUv; ${FXAA_GLSL}
    void main(){ gl_FragColor = vec4(fxaa(tDiffuse, vUv, uPx), 1.0); }`,
};

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(size.x, size.y) });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const atmos = new AtmospherePass(camera);
  composer.addPass(atmos);
  const bloom = new BloomPass(size.x, size.y);
  composer.addPass(bloom);
  const final = new ShaderPass(FinalShader);
  final.uniforms.tBloom.value = bloom.rts[0].texture;
  composer.addPass(final);
  renderer.toneMapping = THREE.NoToneMapping; // the final pass does the tone curve and sRGB
  const fxaa = new ShaderPass(FxaaShader);
  composer.addPass(fxaa);
  const tone = { uniforms: final.uniforms };
  const grade = { uniforms: final.uniforms };
  const syncPx = () => { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); fxaa.uniforms.uPx.value.set(1 / s.x, 1 / s.y); };
  syncPx();
  return {
    composer, bloom, grade, atmos, tone, final, fxaa,
    setExposure(e: number) { final.uniforms.uExposure.value = e; },
    /** 0: the hue-preserving curve; 1: ACES filmic (stylized looks). */
    setTone(mode: number) { final.uniforms.uMode.value = mode; },
    setGrade(g: Partial<Grade>) {
      const u = final.uniforms;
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
    render(t: number) { final.uniforms.uTime.value = t; final.uniforms.uBloom.value = bloom.strength; composer.render(); },
    setSize(w: number, h: number) { composer.setSize(w, h); const s = renderer.getDrawingBufferSize(new THREE.Vector2()); bloom.setSize(s.x, s.y); syncPx(); },
  };
}
