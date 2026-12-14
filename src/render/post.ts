// Post: restrained bloom (bright sources only), ACES + sRGB output, SMAA, then film grain and a subtle vignette
// (BRIEF §10: The After Market's mood over natural light).
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const FilmShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.045 }, uVignette: { value: 0.28 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVignette; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float n = h(vUv * 1931.0 + fract(uTime * 7.13) * 97.0) - 0.5;
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb += n * uGrain * (1.0 - l * 0.7);
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.82);
      c.rgb *= mix(1.0 - uVignette, 1.0, smoothstep(0.78, 0.22, length(d)));
      gl_FragColor = c;
    }`,
};

const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = min(c, vec4(512.0)); }`,
};

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const dbg = new URLSearchParams(location.search).get("passes") ?? "bosf";
  // Guard: one NaN or Inf pixel from any asset would spread through the bloom blur and black out the frame.
  if (dbg.includes("b")) composer.addPass(new ShaderPass(SanitizeShader));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.32, 0.55, 1.6);
  if (dbg.includes("b")) composer.addPass(bloom);
  if (dbg.includes("o")) composer.addPass(new OutputPass());
  if (dbg.includes("s")) composer.addPass(new SMAAPass());
  const film = new ShaderPass(FilmShader);
  if (dbg.includes("f")) composer.addPass(film);
  return {
    composer, bloom, film,
    render(t: number) { film.uniforms.uTime.value = t; composer.render(); },
    setSize(w: number, h: number) { composer.setSize(w, h); },
  };
}
