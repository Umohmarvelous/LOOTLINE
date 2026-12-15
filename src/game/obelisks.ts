// Obelisks (BRIEF §6, Phase 2): black stones at the map's edge where the Eleni come from. [Hold X] beside one: Ajire
// drives Valin's dagger into it and it falls silent for 60 s (its glyphs gutter to dull gold; nothing rises on its side
// and no Soul Thief can escape into it). A Royal knot's Waking Cost raises a new one closer to the village.
import * as THREE from "three";
import layout from "../world/layout.json";
import { obelisk } from "../fx/figures";
import type { Nav } from "./nav";
import { paintObject } from "../render/painted";

export interface Obelisk { pos: THREE.Vector3; group: THREE.Group; uOn: { value: number }; active: boolean; sab: number; rise: number; risen: boolean }

export function createObelisks(scene: THREE.Scene, nav: Nav) {
  const list: Obelisk[] = [];
  const add = (x: number, z: number, risen: boolean) => {
    const g = obelisk();
    g.children.filter((c) => (c as THREE.PointLight).isLight).forEach((c) => g.remove(c));
    paintObject(g);
    const pos = new THREE.Vector3(x, nav.H(x, z), z);
    g.position.copy(pos);
    if (risen) g.position.y -= 6;
    scene.add(g);
    const o: Obelisk = { pos, group: g, uOn: g.userData.uOn, active: !risen, sab: 0, rise: risen ? 0 : 1, risen };
    list.push(o);
    return o;
  };
  // The layout's obelisks stood at 199–223 m, beyond the walkable rim (205 m): pulled in to 172 m, past the last
  // houses (~150 m), where Ajire can reach them for Sabotage (the map and terrain are unchanged).
  for (const [x0, z0] of layout.obelisks) { const r = Math.hypot(x0, z0), k = r > 172 ? 172 / r : 1; add(x0 * k, z0 * k, false); }
  const base = list.map((o) => [o.pos.x, o.pos.z] as [number, number]);
  const api = {
    list,
    info: () => list.map((o) => ({ pos: o.pos, active: o.active })),
    near(p: THREE.Vector3, r = 4.5): Obelisk | null { let b: Obelisk | null = null, bd = r; for (const o of list) { const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z); if (d < bd && o.rise >= 1) { bd = d; b = o; } } return b; },
    sabotage(o: Obelisk) { o.active = false; o.sab = 60; },
    /** Raise a new obelisk 26–34 m out from a spot (a Royal knot's Waking Cost). Returns it, or null if none fits. */
    riseNear(from: THREE.Vector3): Obelisk | null {
      if (list.filter((o) => o.risen).length >= 3) return null;
      const out = Math.atan2(from.x, from.z);
      for (let i = 0; i < 20; i++) {
        const a = out + (Math.random() - 0.5) * 1.6, r = 26 + Math.random() * 8;
        const x = from.x + Math.sin(a) * r, z = from.z + Math.cos(a) * r;
        if (nav.open(x, z, 2.5) && !list.some((o) => Math.hypot(o.pos.x - x, o.pos.z - z) < 25)) return add(x, z, true);
      }
      return null;
    },
    /** Per frame: silenced ones count down; risen ones climb out of the ground. Returns obelisks that woke again. */
    update(dt: number): Obelisk[] {
      const woke: Obelisk[] = [];
      for (const o of list) {
        if (o.rise < 1) {
          o.rise = Math.min(1, o.rise + dt / 3);
          const k = 1 - Math.pow(1 - o.rise, 3);
          o.group.position.set(o.pos.x + (Math.random() - 0.5) * 0.06 * (1 - k), o.pos.y - 6 * (1 - k), o.pos.z);
          if (o.rise >= 1) o.active = true;
        }
        if (o.sab > 0) { o.sab -= dt; if (o.sab <= 0) { o.sab = 0; o.active = true; woke.push(o); } }
        o.uOn.value += ((o.active ? 1 : 0) - o.uOn.value) * Math.min(1, dt * 3);
      }
      return woke;
    },
    /** Turn the rim's obelisks about the village centre by a (the Daily Seed); 0 puts them back. */
    turn(a: number) {
      list.filter((o) => !o.risen).forEach((o, i) => {
        const [x0, z0] = base[i] ?? [o.pos.x, o.pos.z];
        let x = x0 * Math.cos(a) + z0 * Math.sin(a), z = -x0 * Math.sin(a) + z0 * Math.cos(a);
        if (!nav.open(x, z, 2.5)) { x = x0; z = z0; }
        o.pos.set(x, nav.H(x, z), z); o.group.position.copy(o.pos);
      });
    },
    reset() {
      for (let i = list.length - 1; i >= 0; i--) { const o = list[i]; if (o.risen) { scene.remove(o.group); list.splice(i, 1); } else { o.active = true; o.sab = 0; o.uOn.value = 1; } }
    },
  };
  return api;
}
export type Obelisks = ReturnType<typeof createObelisks>;
