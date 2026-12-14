// DiegeticHealthSystem (BRIEF §10, prompt C): health shown on the lens, no bar needed. Procedural GLSL, one full-screen
// pass at the end of the post chain:
//   - blood droplets on the lens from the edges inward (each refracts the frame behind it), with drips running down;
//   - organic splatter at the edges; pulsing crimson veins below 35%; edges desaturate and darken as health falls;
//   - a hit flash.
// Uniforms uHealth, uHitFlash, uSplatterSeed, uPulse. API: update / takeDamage / heal / setHealth / dispose.
// (The WebAudio half — thump, heartbeat, low-pass — is built with the rest of the health system in Phase 1.)
import * as THREE from "three";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

const HealthShader = {
  uniforms: {
    tDiffuse: { value: null }, uHealth: { value: 1 }, uHitFlash: { value: 0 }, uSplatterSeed: { value: 1.7 },
    uPulse: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 16 / 9 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uHealth, uHitFlash, uSplatterSeed, uPulse, uTime, uAspect; varying vec2 vUv;
    float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vn(p); p = p * 2.07 + 5.3; a *= 0.5; } return s; }
    // 0 at the centre, 1 at the middle of each edge (a rounded rectangle).
    float edgeOf(vec2 uv){ vec2 d = abs(uv - 0.5) * 2.0; return pow(pow(d.x, 3.0) + pow(d.y, 3.0), 1.0 / 3.0); }
    void main(){
      float dmg = 1.0 - uHealth;
      float reach = mix(1.3, 0.42, smoothstep(0.0, 0.95, dmg)); // how far in from the edge the blood reaches
      vec2 asp = vec2(uAspect, 1.0);
      float e = edgeOf(vUv);

      // ---- droplets on the lens: three layers of cells, each drop refracts what is behind it
      vec2 off = vec2(0.0); float drop = 0.0, glint = 0.0;
      for (int L = 0; L < 3; L++){
        float sc = 6.0 + float(L) * 7.0;
        vec2 p = vUv * asp * sc;
        vec2 id = floor(p), f = fract(p) - 0.5;
        vec2 c = (h2(id + uSplatterSeed + float(L) * 17.0) - 0.5) * 0.55;
        float rad = mix(0.1, 0.36, h1(id + 4.2 + uSplatterSeed)) * (1.0 - float(L) * 0.18);
        vec2 cuv = (id + 0.5 + c) / sc / asp;
        float cov = smoothstep(reach - 0.05, reach + 0.35, edgeOf(cuv) + (h1(id + 9.1 + uSplatterSeed) - 0.5) * 0.5);
        vec2 dv = (f - c) * vec2(1.0, 0.85);                   // slightly tall drops (gravity)
        float d = length(dv) / max(rad, 1e-3);
        if (d < 1.0 && cov > 0.5 && h1(id + 2.7 + float(L)) < 0.45 + 0.4 * dmg){
          float h = sqrt(1.0 - d * d);
          off -= dv / sc / asp * (1.0 - h) * 1.6;               // lens: the view behind bends inward
          drop = max(drop, smoothstep(1.0, 0.86, d));
          glint = max(glint, smoothstep(0.22, 0.0, length(dv / max(rad, 1e-3) - vec2(-0.32, 0.36))));
        }
      }
      // ---- drips: a few thin streaks running down from the top edge once health is low
      float drip = 0.0;
      {
        float cols = 38.0;
        float wob = sin(vUv.y * 37.0 + floor(vUv.x * cols) * 3.1) * 0.12;
        float x = vUv.x * cols + wob, id = floor(x), fx = fract(x) - 0.5;
        float r = h1(vec2(id, uSplatterSeed));
        float start = 1.0 - 0.02 * h1(vec2(id, 7.7));
        float len = (0.05 + 0.22 * h1(vec2(id, 3.3))) * smoothstep(0.55, 0.95, dmg) * (0.7 + 0.3 * fract(uTime * 0.07 + r));
        float y0 = start - len;
        float w = mix(0.05, 0.14, smoothstep(start, y0, vUv.y));         // thin at the top, fuller toward the bead
        float body = step(abs(fx), w) * step(vUv.y, start) * step(y0, vUv.y);
        float bead = 1.0 - smoothstep(0.0, 0.22, length(vec2(fx * 0.9, (vUv.y - y0) * cols * 0.55)));
        drip = max(body, bead * step(0.001, len)) * step(0.78, r);
      }
      // Owner's notes (14 Dec): no dark outline on the blood; the blood and veins keep one colour at every health level;
      // from 15% down to 5% the whole view darkens evenly (the centre is not left clear, the edges are not much darker).
      // So the scene is graded for damage first, and the blood is laid over it in one fixed colour.
      vec3 col = texture2D(tDiffuse, vUv + off).rgb;
      float crit = 1.0 - smoothstep(0.05, 0.35, uHealth);          // 0 at 35% and above, 1 at 5%
      float low = 1.0 - smoothstep(0.15, 0.35, uHealth);           // veins and heartbeat below 35%

      // ---- the scene under the blood: loses colour and light as health falls, evenly near death
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float des = smoothstep(0.0, 0.8, dmg) * mix(smoothstep(0.15, 0.95, e), 1.0, crit);
      col = mix(col, vec3(l) * vec3(1.0, 0.93, 0.9), des * 0.7);
      col *= 1.0 - smoothstep(0.2, 1.0, dmg) * 0.16 * smoothstep(0.45, 1.3, e) * (1.0 - crit);
      col *= 1.0 - crit * 0.34;
      col *= 1.0 - 0.24 * (1.0 - smoothstep(0.05, 0.15, uHealth));   // 5% is darker than 15%
      // A thin film of blood across the whole lens near death, centre included.
      float film = crit * (0.44 + 0.16 * fbm(vUv * asp * 2.2 + uSplatterSeed * 3.0));
      vec3 B = vec3(0.46, 0.02, 0.028);                              // the one blood colour (display space)
      #define BLOOD(c) (B * (0.6 + 0.8 * clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0)))
      col = mix(col, BLOOD(col), film);

      // ---- drops and drips: the fixed blood colour, lit a little by what is behind them; a soft glint, no dark rim
      col = mix(col, BLOOD(col), drop * 0.84);
      col += glint * drop * vec3(1.0, 0.72, 0.68) * 0.22;
      col = mix(col, BLOOD(col) * 0.92, drip * 0.88);

      // ---- splatter: organic blobs reaching in from the edges, translucent so the world shows through
      float n = fbm(vUv * asp * 3.2 + uSplatterSeed * 7.0);
      float n2 = fbm(vUv * asp * 11.0 - uSplatterSeed * 3.0);
      float spl = smoothstep(reach + 0.18, reach + 0.32, e + (n - 0.5) * 0.7 + (n2 - 0.5) * 0.18);
      col = mix(col, BLOOD(col) * mix(0.9, 0.72, crit), spl * mix(0.72, 0.55, crit)); // near death no brighter than the centre

      // ---- crimson veins below 35%, pulsing with the heartbeat (same colour at every level)
      float vf = fbm(vUv * asp * 4.0 + vec2(uSplatterSeed, 0.0));
      float vein = 1.0 - smoothstep(0.0, 0.018 + 0.01 * uPulse, abs(vf - 0.5));
      float vein2 = 1.0 - smoothstep(0.0, 0.012, abs(fbm(vUv * asp * 9.0 + 2.0) - 0.5));
      float vmask = smoothstep(reach - 0.25 - 0.3 * crit, reach + 0.1, e) * low;
      col = mix(col, vec3(0.55, 0.0, 0.03) * (0.7 + 0.6 * uPulse), clamp(vein + vein2 * 0.6, 0.0, 1.0) * vmask * 0.85);
      // A red breath with the heartbeat near death, even over the view.
      col = mix(col, vec3(0.35, 0.0, 0.0), low * uPulse * 0.14);

      // ---- hit flash: a red burst from the edges and a slight red cast
      col = mix(col, vec3(0.7, 0.03, 0.02), uHitFlash * smoothstep(0.45, 1.25, e) * 0.7);
      col = mix(col, col * vec3(1.15, 0.8, 0.78), uHitFlash * 0.35);   // a slight red cast, never a red screen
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
    takeDamage(d: number) { this.setHealth(health - d); flash = 1; u.uSplatterSeed.value = (u.uSplatterSeed.value as number) + 0.37; },
    heal(d: number) { this.setHealth(health + d); },
    /** For stills: set the flash and the heartbeat phase directly. */
    set(o: { flash?: number; pulse?: number; seed?: number }) {
      if (o.flash !== undefined) { flash = o.flash; u.uHitFlash.value = flash; }
      if (o.pulse !== undefined) u.uPulse.value = o.pulse;
      if (o.seed !== undefined) u.uSplatterSeed.value = o.seed;
    },
    setAspect(a: number) { u.uAspect.value = a; },
    update(dt: number, t: number) {
      flash = Math.max(0, flash - dt * 3);
      u.uHitFlash.value = flash;
      // Heartbeat: faster as health falls (60 → 150 bpm), a lub-dub shape.
      const bpm = 60 + (1 - health) * 90;
      beat = (beat + dt * bpm / 60) % 1;
      u.uPulse.value = Math.exp(-beat * 9) + 0.6 * Math.exp(-Math.max(0, beat - 0.18) * 12) * (beat > 0.18 ? 1 : 0);
      u.uTime.value = t;
    },
    dispose() { pass.dispose(); },
  };
}
