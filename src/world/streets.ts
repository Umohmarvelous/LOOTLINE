// The village's streets and every building drawn, shared by the village, the set dressing and the game.
import layout from "./layout.json";

/** Every building drawn: the houses of the Line plus the Waking Street's neighbours (layout.street, Phase 4). */
export const ALL_HUTS: Array<{ id: string; type: string; model: string; pos: number[]; size: number; face?: number[] }> = [...layout.buildings, ...layout.street.huts];

/** Distance from (x, z) to the nearest street: the ring road, the radial streets and the Waking Street. */
export function streetDistance(x: number, z: number): number {
  const S = layout.streets;
  let d = Math.abs(Math.hypot(x, z) - S.ring);
  for (const [dx, dz] of S.radials as number[][]) {
    const n = Math.hypot(dx, dz), ux = dx / n, uz = dz / n, t = Math.max(0, x * ux + z * uz);
    d = Math.min(d, Math.hypot(x - ux * t, z - uz * t));
  }
  const W = layout.street, vx = W.to[0] - W.from[0], vz = W.to[1] - W.from[1];
  const k = Math.max(0, Math.min(1, ((x - W.from[0]) * vx + (z - W.from[1]) * vz) / (vx * vx + vz * vz)));
  return Math.min(d, Math.hypot(x - W.from[0] - vx * k, z - W.from[1] - vz * k));
}
