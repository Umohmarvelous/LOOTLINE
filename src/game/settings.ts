// Player settings and profile (BRIEF §12b), kept in localStorage. Local only: no accounts, no store.
import { DEFAULT_BINDS, type Action } from "./input";
import type { DaggerKind } from "../fx/dagger";

export type Quality = "low" | "medium" | "high";
export type GunFinish = "steel" | "bronze" | "obsidian";

export interface Settings {
  quality: Quality; resScale: number; hfov: number; edgeWarp: boolean;
  sens: number; invertY: boolean; binds: Record<Action, string>;
  music: number; sfx: number; voice: number; subtitles: boolean;
  colourblind: boolean; reducedMotion: boolean; flashLimit: boolean;
  dagger: DaggerKind; gun: GunFinish;
}

export interface Profile {
  name: string; xp: number; runs: number; wins: number; kills: number; restored: number; bestTime: number;
  achievements: string[];
}

const SKEY = "lootline.settings", PKEY = "lootline.profile";

export const DEFAULTS: Settings = {
  quality: "high", resScale: 1, hfov: 90, edgeWarp: true,
  sens: 1, invertY: false, binds: { ...DEFAULT_BINDS },
  music: 0.6, sfx: 0.8, voice: 0.9, subtitles: true,
  colourblind: false, reducedMotion: false, flashLimit: false,
  dagger: "leaf", gun: "steel",
};

export function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(SKEY) || "{}");
    // The lens kept its own key in Phase 0: carry its FOV over.
    const lens = JSON.parse(localStorage.getItem("lootline.lens") || "{}");
    // ?q=low|medium|high pins the quality tier for a test or a benchmark (not saved).
    const q = new URLSearchParams(location.search).get("q");
    const pin = q === "low" || q === "medium" || q === "high" ? { quality: q as Quality } : {};
    // Phase 4: Tab became the command wheel; the overview moved to M.
    if (s.binds?.topdown === "Tab") s.binds.topdown = "KeyM";
    return { ...DEFAULTS, ...(lens.hfov ? { hfov: lens.hfov } : {}), ...s, ...pin, binds: { ...DEFAULT_BINDS, ...(s.binds ?? {}) } };
  } catch { return { ...DEFAULTS, binds: { ...DEFAULT_BINDS } }; }
}
export function saveSettings(s: Settings): void { localStorage.setItem(SKEY, JSON.stringify(s)); }

export function loadProfile(): Profile {
  const d: Profile = { name: "Keeper", xp: 0, runs: 0, wins: 0, kills: 0, restored: 0, bestTime: 0, achievements: [] };
  try { return { ...d, ...JSON.parse(localStorage.getItem(PKEY) || "{}") }; } catch { return d; }
}
export function saveProfile(p: Profile): void { localStorage.setItem(PKEY, JSON.stringify(p)); }

/** Level from XP: 1000 XP a level, a little more each level. */
export function levelOf(xp: number): { level: number; into: number; need: number } {
  let level = 1, need = 1000, left = xp;
  while (left >= need) { left -= need; level++; need = 1000 + (level - 1) * 250; }
  return { level, into: left, need };
}

export const ACHIEVEMENTS: Array<{ id: string; name: string; text: string }> = [
  { id: "first-blood", name: "First Blood", text: "Destroy your first Eleni." },
  { id: "binder", name: "Keeper's Hand", text: "Drag a shifted stretch of the Line back onto its scar." },
  { id: "mender", name: "Mender", text: "Repair a cut in the Line." },
  { id: "blade", name: "Valin's Edge", text: "Destroy an Eleni with the dagger." },
  { id: "silence", name: "Silence the Whisper", text: "Destroy a Whisperer." },
  { id: "keeper", name: "The Last Line-Keeper", text: "Restore the whole Line and tie the Final Knot." },
  { id: "untouched", name: "Untouched", text: "Restore five stretches without taking a hit." },
  { id: "hundred", name: "Cleansed", text: "Destroy 100 Eleni across all runs." },
  { id: "first-knot", name: "Keeper's Knot", text: "Tie your first knot and seal a house." },
  { id: "first-guard", name: "The First Piece", text: "Set a guard at a knot." },
  { id: "full-board", name: "Full Board", text: "Set all five kinds of guard in one run." },
  { id: "saboteur", name: "Silence the Stone", text: "Sabotage an obelisk." },
  { id: "thief", name: "Not Today", text: "Stop a Soul Thief carrying a soul-piece." },
  { id: "village", name: "The Village Wakes", text: "Seal every house in one run." },
];
