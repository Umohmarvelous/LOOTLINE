// OpenGame (src: node_modules/@opengamehq/sdk, v0.5.1): the Daily Seed board, pause and mute from the page.
// Nothing here is required: every call answers { ok } and the game goes on whatever comes back, outside OpenGame too.
// The "daily" board (opengame.json) keeps every run: the score is souls saved, with time and kills as columns, and
// the day's key in the run's label, so the menu shows today's runs only.
import { og } from "@opengamehq/sdk";

export const started = og.init();

export interface DailyRow { name: string; souls: number; time: number; me: boolean }

/** Send a Daily Seed run (souls saved, seconds, kills) for day `key`. Resolves false when it was not kept. */
export async function submitDaily(key: string, souls: number, time: number, kills: number): Promise<boolean> {
  await started;
  const r = await og.leaderboard("daily").submitRun({ value: Math.round(souls), stats: { time: Math.round(time * 10) / 10, kills: Math.round(kills) }, meta: { label: key, duration_ms: Math.round(time * 1000) } });
  if (!r.ok) console.info(`daily board: ${r.error}`);
  return r.ok;
}

/** Today's best runs (most souls, then the fastest), up to n. Empty when the board cannot be read. */
export async function topDaily(key: string, n = 8): Promise<DailyRow[]> {
  await started;
  const r = await og.leaderboard("daily").top({ limit: 100 });
  if (!r.ok) return [];
  return r.value.entries
    .filter((e) => !e.meta?.label || e.meta.label === key)
    .map((e) => ({ name: e.name ?? "Guest", souls: e.score, time: e.stats.time ?? 0, me: e.isMe }))
    .sort((a, b) => b.souls - a.souls || a.time - b.time)
    .slice(0, n);
}

/** The page's pause and mute (the game pauses its run and silences its sound). */
export function hostControls(o: { pause(paused: boolean): void; mute(muted: boolean): void }) {
  void started.then(() => {
    og.onPause((p) => o.pause(p));
    og.audio.onHostMute((m) => o.mute(m));
  });
}

/** The first frame the player can act in (the menu). */
export function ready() { og.ready(); }
