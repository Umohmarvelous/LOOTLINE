// The Line's shape (owner, 16 Dec: "every house/hut has its own rope … that goes from the hut/house to the tree (ties
// to the tree) … show the many ties from every house to that one particular tree"): one rope per house, from the
// lamp-pole beside its door to the great tree at the village centre, tied round the trunk; then one from the tree to
// the Deep Well. The game still keeps the Line as one path (one rope mesh, one state strip, one arc length), walked as
// A0 → tree → house → tree → house … → tree → Well. A leg from a house back to the tree retraces that house's rope, so
// it is never drawn and can never be cut, bound or lit: each house shows exactly one rope.
import layout from "../world/layout.json";

/** The route's node ids: houses in order round the tree, starting from Ajire's hut. */
export function starRoute(): string[] {
  const a0 = layout.buildings.find((b) => b.id === "A0")!;
  const base = Math.atan2(a0.pos[1], a0.pos[0]);
  const ang = (x: number, z: number) => { const a = Math.atan2(z, x) - base; return ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); };
  const houses = layout.buildings.filter((b) => b.id !== "A0").sort((p, q) => ang(p.pos[0], p.pos[1]) - ang(q.pos[0], q.pos[1]));
  const r = ["A0", "acacia"];
  for (const h of houses) r.push(h.id, "acacia");
  r.push("well");
  return r;
}

/** Is the leg from route[i] to route[i+1] a drawn rope (not a house's way back to the tree)? */
export const legShown = (route: string[], i: number) => !(i > 0 && route[i + 1] === "acacia");
