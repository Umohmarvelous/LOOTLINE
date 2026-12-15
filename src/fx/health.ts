// DiegeticHealthSystem (BRIEF §10, prompt C), version 3 (owner, 14 Dec: version 2 "no more look realistic and is too
// much on the screen ... copy style from popular games"). Modern shooters keep the middle of the view clear and put the
// damage in the corners: blood creeps in from the screen edges as health falls and recedes as it returns (Call of Duty
// since Modern Warfare 2), the picture loses colour and the edges darken (Battlefield), a short sharp red pulse on the
// side a hit came from, and a soft red pulse with the heartbeat when health is low. So:
//   - the centre (about 60% of the width) never gets blood, even at 5%;
//   - blood is a dark, wet, translucent smear in the corners and along the sides (no drops, no outlines), with a few
//     thin runs down from the top corners when health is low;
//   - a hit flashes a red edge for ~0.3 s, strongest on the attacker's side;
//   - below 30% a red edge pulse follows the heartbeat; below 15% the edges darken more.
// Uniforms uHealth, uHitFlash, uHitDir, uSplatterSeed, uPulse. API: update / takeDamage / heal / setHealth / set / dispose.
import * as THREE from "three";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { FXAA_GLSL } from "../render/post";

const HealthShader = {
  uniforms: {
    tDiffuse: { value: null }, uHealth: { value: 1 }, uHitFlash: { value: 0 }, uHitDir: { value: new THREE.Vector2(0, 0) },
    uSplatterSeed: { value: 1.7 }, uPulse: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 16 / 9 }, uFlashLimit: { value: 1 },
    uPx: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, uFxaa: { value: 1 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uHealth, uHitFlash, uSplatterSeed, uPulse, uTime, uAspect, uFlashLimit;
    uniform vec2 uHitDir, uPx; uniform float uFxaa; varying vec2 vUv;
    ${FXAA_GLSL}
    float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vn(p); p = p * 2.03 + 3.1; a *= 0.5; } return s; }
    void main(){
      vec2 asp = vec2(uAspect, 1.0);
      vec2 c = (vUv - 0.5) * 2.0;                 // -1..1
      // Rounded-rectangle edge measure: 1 at the middle of each side, ~1.19 in the corners, 0 at the centre.
      vec2 a = abs(c);
      float e = pow(pow(a.x, 4.0) + pow(a.y * 1.06, 4.0), 0.25);
      float dmg = 1.0 - uHealth;
      float hurt = smoothstep(0.22, 0.95, dmg);  // blood shows from ~78% health down
      float crit = 1.0 - smoothstep(0.05, 0.3, uHealth);

      vec3 col = uFxaa > 0.5 ? fxaa(tDiffuse, vUv, uPx) : texture2D(tDiffuse, vUv).rgb; // FXAA folded in (draw budget)
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // Colour drains toward grey as health falls (more at the edges), and the edges darken a little.
      col = mix(col, vec3(l), smoothstep(0.35, 1.0, dmg) * (0.25 + 0.4 * smoothstep(0.3, 1.0, e)));
      col *= 1.0 - (0.18 * hurt + 0.22 * crit) * smoothstep(0.55, 1.2, e);

      // ---- blood: dark, wet smears in the corners and along the sides; ragged inner edge with specks, no outline
      float n = fbm(vUv * asp * 3.0 + uSplatterSeed * 5.0);
      float n2 = fbm(vUv * asp * 12.0 - uSplatterSeed * 2.0);
      float reach = mix(1.3, 0.72, hurt) - 0.03 * crit;   // lower = further in; never past ~70% of the way out
      float f = e + (n - 0.5) * 0.42 + (n2 - 0.5) * 0.16;
      float m = smoothstep(reach, reach + 0.16, f) * step(0.001, hurt);
      float specks = smoothstep(0.62, 0.7, n2) * smoothstep(reach - 0.14, reach, f) * hurt;
      m = max(m, specks * 0.8);
      // Runs down from the top corners when low.
      float cols = 52.0, x = vUv.x * cols, id = floor(x), fx = fract(x) - 0.5;
      float r = h1(vec2(id, floor(uSplatterSeed)));
      float corner = smoothstep(0.6, 0.92, a.x);
      float len = (0.05 + 0.22 * h1(vec2(id, 3.3))) * smoothstep(0.6, 0.9, dmg) * corner;
      float run = step(abs(fx), 0.05 + 0.04 * h1(vec2(id, 5.1))) * step(1.0 - len, vUv.y) * step(0.82, r);
      m = max(m, run * 0.85);
      // Blood is a translucent dark-red film: it darkens and reddens what is behind it (multiply), thicker in places.
      float thick = 0.6 + 0.4 * n2;
      vec3 blood = col * vec3(0.52, 0.06, 0.05) * (1.15 - 0.35 * thick) + vec3(0.035, 0.0, 0.0);
      col = mix(col, blood, m * mix(0.7, 0.88, hurt));
      // A faint wet sheen on the thick parts.
      col += vec3(0.42, 0.1, 0.08) * pow(clamp(n2 * 1.7 - 0.7, 0.0, 1.0), 2.0) * m * 0.1;

      // ---- heartbeat: a dark red pulse in the outer edge below 30%
      float low = 1.0 - smoothstep(0.12, 0.3, uHealth);
      col = mix(col, col * vec3(0.6, 0.08, 0.07), low * uPulse * 0.5 * smoothstep(0.8, 1.15, e) * uFlashLimit);

      // ---- hit: a short red flash in the outer edge, heavier on the side the hit came from
      vec2 hd = uHitDir;
      float dirw = length(hd) > 0.01 ? 0.35 + 0.9 * max(0.0, dot(normalize(c), normalize(hd))) : 1.0;
      float hf = uHitFlash * uFlashLimit * smoothstep(0.75, 1.15, e) * dirw;
      col = mix(col, col * vec3(0.7, 0.08, 0.06) + vec3(0.08, 0.0, 0.0), clamp(hf, 0.0, 1.0) * 0.7);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

export function createHealthOverlay() {
  const pass = new ShaderPass(HealthShader);
  const u = pass.uniforms;
  let health = 1, flash = 0, beat = 0;
  return {
    pass,
    get health() { return health; },
    setHealth(h: number) { health = THREE.MathUtils.clamp(h, 0, 1); u.uHealth.value = health; },
    /** A hit of d (0..1 of full health); dir: the attacker's side on screen (x right, y up), or omit. */
    takeDamage(d: number, dir?: { x: number; y: number }) {
      this.setHealth(health - d);
      flash = Math.min(1, 0.55 + d * 3);
      (u.uHitDir.value as THREE.Vector2).set(dir?.x ?? 0, dir?.y ?? 0);
      u.uSplatterSeed.value = (u.uSplatterSeed.value as number) + 1.37;
    },
    heal(d: number) { this.setHealth(health + d); },
    /** For stills: set the flash, the heartbeat phase or the seed directly. */
    set(o: { flash?: number; pulse?: number; seed?: number; dir?: [number, number] }) {
      if (o.flash !== undefined) { flash = o.flash; u.uHitFlash.value = flash; }
      if (o.pulse !== undefined) u.uPulse.value = o.pulse;
      if (o.seed !== undefined) u.uSplatterSeed.value = o.seed;
      if (o.dir) (u.uHitDir.value as THREE.Vector2).set(...o.dir);
    },
    /** Accessibility: 0..1 scale on flashes and pulses. */
    setFlashLimit(k: number) { u.uFlashLimit.value = k; },
    setAspect(a: number) { u.uAspect.value = a; },
    /** Drawing-buffer size, for the folded-in FXAA. */
    setPixels(w: number, h: number) { (u.uPx.value as THREE.Vector2).set(1 / w, 1 / h); },
    update(dt: number, t: number) {
      flash = Math.max(0, flash - dt * 3.4);
      u.uHitFlash.value = flash * flash;
      // Heartbeat: faster as health falls (60 → 150 bpm), a lub-dub shape.
      const bpm = 60 + (1 - health) * 90;
      beat = (beat + dt * bpm / 60) % 1;
      u.uPulse.value = Math.exp(-beat * 9) + 0.6 * Math.exp(-Math.max(0, beat - 0.18) * 12) * (beat > 0.18 ? 1 : 0);
      u.uTime.value = t;
    },
    /** Heartbeat phase 0..1 (for the sound). */
    get beat() { return beat; },
    dispose() { pass.dispose(); },
  };
}
