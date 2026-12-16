// The village sky and the evil cloud's power (owner, 15 Dec; spec docs/specs/dark_evil_cloud.md §4, §7). The sky follows
// the village's strength (0 wounded: the Dark Evil Cloud .. 1 strong: slightly daytime), clearing gradually. While it is
// evil, the red power inside the cloud surges on a cycle, 5–9 s apart at random:
//   dark   2–4 s     the cloud near black, the cracks faint
//   charge 2–3 s     the red builds in the cracks, the churn quickens
//   flash  ~1 s      lightning inside the cloud (owner, 16 Dec: "light going on and off in the sky and reflecting on
//                    the entire game environments"; "I do not want lightning striking … into the ground"): two to four
//                    flickers light the cloud and the whole village, then thunder rolls after the light
//   settle 1.5 s     back to dark
// A blow to the village (its strength drops: a knot broken, the Line cut) disturbs the cloud into a surge at once. No
// lights are added (BRIEF §12: one sun): the cloud's glow is in the sky shader, and the key light and the fill brighten
// red with the surge (src/world/world.ts surge()). Red and black only while it is evil; no warm light.
import * as THREE from "three";
import type { World } from "../world/world";

type Phase = "dark" | "charge" | "flash" | "settle";
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const BOLT = new THREE.Color("#ff2222");

export function createSkyState(world: World, opts: {
  lightning(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Color, life?: number, width?: number): void;
  thunder(delay: number, k: number): void;
  ground(x: number, z: number): number;
}) {
  let phase: Phase = "dark", t = 0, len = rnd(2, 4), glow = 0.06, flash = 0, last = -1;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), fwd = new THREE.Vector3();
  let pulses: Array<[number, number, number]> = []; // [start, length, strength] of each flicker in a flash
  const go = (p: Phase) => {
    phase = p; t = 0; len = p === "dark" ? rnd(2, 4) : p === "charge" ? rnd(2, 3) : p === "flash" ? 0.9 : 1.5;
    if (p === "flash") { pulses = []; let at = 0; const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) { const d = rnd(0.04, 0.12); pulses.push([at, d, rnd(0.55, 1)]); at += d + rnd(0.05, 0.2); } len = Math.max(0.6, at + 0.1); }
  };
  const strike = (cam: THREE.Camera) => {
    const ev = world.look.evil ?? 0;
    if (ev < 0.15) return;
    // No bolt to the ground: the light is in the cloud. Thunder from somewhere 120–300 m off rolls after it.
    opts.thunder(rnd(0.35, 0.9), 0.55 + 0.45 * ev);
    void cam;
  };
  return {
    get phase() { return phase; },
    /** The village's strength s (0..1) and the frame time; strikes need the camera. */
    update(dt: number, now: number, s: number, cam: THREE.Camera) {
      world.setVillageSky(s, now);
      // A blow to the village (its strength falls) disturbs the cloud: a surge at once, from the dark phase.
      if (last >= 0 && s < last - 0.004 && phase === "dark") { go("charge"); len = 1.2; }
      last = s;
      t += dt;
      if (t >= len) {
        if (phase === "dark") go("charge");
        else if (phase === "charge") { go("flash"); strike(cam); }
        else if (phase === "flash") go("settle");
        else go("dark");
      }
      const k = Math.min(1, t / len);
      if (phase === "dark") glow = 0.06 + 0.04 * Math.sin(now * 0.9);              // breathing, slow
      else if (phase === "charge") glow = 0.1 + 0.4 * k * k;                         // 0.1 → 0.5
      else if (phase === "flash") glow = 0.5 + 0.5 * (1 - k);
      else glow = 0.1 + 0.4 * (1 - k) * (1 - k);                                     // back to 0.1
      if (phase === "flash") {
        let f = 0; for (const [p0, d, k2] of pulses) if (t >= p0 && t < p0 + d) f = Math.max(f, k2); else if (t >= p0 + d && t < p0 + d + 0.08) f = Math.max(f, k2 * (1 - (t - p0 - d) / 0.08) * 0.5);
        flash = f;
      } else flash = Math.max(0, flash - dt * 9);
      world.surge(glow, flash);
    },
    /** The opening film and menus: put the sky to a strength now (no step delay). */
    set(s: number, now: number) { world.setVillageSky(s, now, true); last = s; },
  };
}
