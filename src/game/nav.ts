// Shared ground navigation for everyone who walks the village but Ajire (Eleni and guards): the height of the ground,
// walls and trunks as circles bucketed in 16 m cells, the river, and the map's rim.
import layout from "../world/layout.json";
import type { Collider } from "../world/village";

export const RIM = 205;

export interface Nav {
  H(x: number, z: number): number;
  /** Push a point (x, z of any {x, z}) out of every collider it overlaps, for a body of radius r. */
  pushOut(p: { x: number; z: number }, r: number): void;
  blocked(x: number, z: number, r: number): boolean;
  /** Colliders whose edge lies within pad of (x, z). */
  near(x: number, z: number, pad: number): Collider[];
  inRiver(x: number, z: number, pad?: number): boolean;
  /** Free, dry ground inside the rim. */
  open(x: number, z: number, r: number): boolean;
}

export function createNav(H: (x: number, z: number) => number, colliders: Collider[]): Nav {
  const grid = new Map<string, Collider[]>();
  const key = (gx: number, gz: number) => `${gx},${gz}`;
  const cell = (x: number, z: number) => key(Math.floor(x / 16), Math.floor(z / 16));
  for (const c of colliders) {
    for (let gx = Math.floor((c.x - c.r) / 16); gx <= Math.floor((c.x + c.r) / 16); gx++)
      for (let gz = Math.floor((c.z - c.r) / 16); gz <= Math.floor((c.z + c.r) / 16); gz++) {
        const k = key(gx, gz); if (!grid.has(k)) grid.set(k, []); grid.get(k)!.push(c);
      }
  }
  const R = layout.river;
  const nav: Nav = {
    H,
    pushOut(p, r) {
      for (const c of grid.get(cell(p.x, p.z)) ?? []) {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m && d > 1e-5) { p.x = c.x + (dx / d) * m; p.z = c.z + (dz / d) * m; }
      }
    },
    blocked: (x, z, r) => (grid.get(cell(x, z)) ?? []).some((c) => Math.hypot(x - c.x, z - c.z) < c.r + r),
    near: (x, z, pad) => (grid.get(cell(x, z)) ?? []).filter((c) => Math.hypot(x - c.x, z - c.z) < c.r + pad),
    inRiver: (x, z, pad = 3) => Math.abs(x - (R.x + Math.sin((z / R.wavelength) * Math.PI * 2) * R.meander)) < R.width / 2 + pad,
    open: (x, z, r) => Math.hypot(x, z) < RIM && !nav.inRiver(x, z) && !nav.blocked(x, z, r),
  };
  return nav;
}
