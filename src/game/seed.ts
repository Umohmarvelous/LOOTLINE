// Daily Seed (BRIEF §8): one village a day for everyone, from the UTC date. It changes which houses Valin knotted long
// ago (they start dim), which Elders' and common houses swap rank, and where the obelisks stand round the rim (the
// Eleni rise near the obelisks, so their routes change with them). Scores go to the "daily" board (src/game/board.ts).

/** Today's key, e.g. "2026-12-15" (UTC: the same village everywhere at once). */
export function dayKey(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** A 32-bit seed from a string (FNV-1a). */
export function seedOf(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** mulberry32: a small, fast, seeded generator in [0, 1). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface DailyPlan {
  key: string;
  /** Houses that start dim (knotted long ago by Valin). */
  dim: string[];
  /** Pairs [elder, common] whose ranks swap today. */
  swaps: Array<[string, string]>;
  /** The obelisks' ring turned about the village centre (radians). */
  turn: number;
}

/** Today's village from the houses' ids and types. */
export function dailyPlan(houses: Array<{ id: string; type: string }>, key = dayKey()): DailyPlan {
  const r = rng(seedOf(`lootline:${key}`));
  const pick = <T>(a: T[]) => a.splice(Math.floor(r() * a.length), 1)[0];
  const commons = houses.filter((h) => h.type === "common").map((h) => h.id);
  const elders = houses.filter((h) => h.type === "elder").map((h) => h.id);
  const swaps: Array<[string, string]> = [];
  const nSwap = Math.min(elders.length, commons.length, 1 + Math.floor(r() * 2));
  for (let i = 0; i < nSwap; i++) swaps.push([pick(elders), pick(commons)]);
  const pool = [...commons, ...elders];
  const dim: string[] = [];
  for (let i = 0; i < 3 && pool.length; i++) dim.push(pick(pool));
  return { key, dim, swaps, turn: (r() - 0.5) * Math.PI * 0.9 };
}
