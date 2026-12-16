// Chapters (Phase 4, owner 16 Dec: "chapters … that make players want to come back", told "like Kill Switch"):
// docs/specs/chapters.md. Three chapters on the one village, each a run of numbered steps. On screen, the way the owner's
// reference does it: an objective card top left ("I · 2 / THE SHIFTED LINE" and one goal line, the chapter clock and
// its count on the right), one hint line low on screen for the next move, a briefing before a chapter and a result
// with Next chapter · Replay · Menu after it. Progress (unlocked chapters, best times) is kept in this browser.
import { keyName, type Action } from "./input";

export type ChapterId = 1 | 2 | 3;

/** What the steps read each frame (the game fills it). */
export interface ChapterCtx {
  sealed: number; houses: number; bound: number; stretches: number; guardsSet: number; kills: number;
  /** Distance to the Line's first objective (shifted stretch, wound or Well). */
  lineDist: number;
  mothersHome: number; mothersFree: number; motherNear: "captive" | "following" | "hiding" | null;
  won: boolean; stepT: number;
  key(a: Action): string;
}

interface Step {
  name: string;
  goal: (c: ChapterCtx) => string;
  hint: (c: ChapterCtx) => string;
  count?: (c: ChapterCtx) => string;
  done: (c: ChapterCtx) => boolean;
}

export interface Chapter {
  id: ChapterId; numeral: string; title: string; tagline: string; story: string;
  /** Houses already sealed and stretches already bound when it starts (the chapters before it). */
  presealed: number; prebound: number;
  mothers: boolean;
  /** The storm's hold on the sky, 0 (calm) .. 1 (worst). */
  storm: number;
  clear: string;
  steps: Step[];
}

const move = (c: ChapterCtx) => `${c.key("forward")} or ↑ to walk · hold ${c.key("sprint")} to run`;

export const CHAPTERS: Chapter[] = [
  {
    id: 1, numeral: "I", title: "The Waking", tagline: "Twenty years asleep. One rope left.", presealed: 0, prebound: 0, mothers: false, storm: 0.85,
    story: "Your mother Valin laid the Line around this village. The Eleni knocked it off its path the night she died. Pull it back, knot the first houses, and set a guard before Majan notices you are awake.",
    clear: "Majan's obelisk rises at the village edge. Far off, a mother is calling your name.",
    steps: [
      { name: "Waking Ground", goal: () => "Find your mother's Line", hint: (c) => `${move(c)} · follow the glyph arrow`, done: (c) => c.lineDist < 7 || c.bound > 0 },
      { name: "The Shifted Line", goal: () => "Drag the Line back onto its gold scar", hint: (c) => `Stand by the glowing rope and hold ${c.key("interact")} · it slides onto the gold scar`, count: (c) => `${Math.min(1, c.bound)} / 1`, done: (c) => c.bound >= 1 },
      { name: "First Knot", goal: () => "Tie a knot at a house's lamp", hint: (c) => `Walk to the fire-lamp beside a door, where the rope is tied, and press ${c.key("interact")} · a knot keeps the family's souls safe`, count: (c) => `${Math.min(1, c.sealed)} / 1`, done: (c) => c.sealed >= 1 },
      { name: "A Guard", goal: () => "Set a guard to hold your knot", hint: (c) => `Stand by your knot, press ${c.key("summon")}, then pick a guard with 1–5 · guards cost Thread (✦)`, count: (c) => `${Math.min(1, c.guardsSet)} / 1`, done: (c) => c.guardsSet >= 1 },
      { name: "Four Hearths", goal: () => "Seal four houses", hint: (c) => `Follow the arrow to the next house · ${c.key("interact")} at its door ring`, count: (c) => `${Math.min(4, c.sealed)} / 4`, done: (c) => c.sealed >= 4 },
      { name: "Hold the Line", goal: () => "Hold the village until the obelisk wakes", hint: (c) => `Shoot the Eleni (LMB) · ${c.key("repair")} mends a cut rope · ${c.key("melee")} for the dagger`, count: (c) => `${Math.max(0, Math.ceil(45 - c.stepT))} s`, done: (c) => c.stepT >= 45 },
    ],
  },
  {
    id: 2, numeral: "II", title: "The Taken Mothers", tagline: "They were not killed. They were tied.", presealed: 4, prebound: 1, mothers: true, storm: 0.92,
    story: "The night Valin died, the Eleni took the mothers and bound them with black rope at the village edge. Cut them free and bring them home to the Acacia. Each mother home teaches you one of Valin's lessons for good.",
    clear: "Three mothers stand under the Acacia again. The storm turns on the Deep Well.",
    steps: [1, 2, 3].map((n): Step => ({
      name: ["The First Mother", "The Second Mother", "The Third Mother"][n - 1],
      goal: () => "Cut a mother free and lead her to the Acacia",
      hint: (c) => c.motherNear === "captive" ? `Hold ${c.key("interact")} to cut her black ropes` : c.motherNear === "hiding" ? "She hides while Eleni are near · clear them and she follows again"
        : c.motherNear === "following" ? "Lead her to the Acacia tree in the village centre · stay close" : "Follow the arrow to the black-rope ring · Eleni guard it",
      count: (c) => `${c.mothersHome} / 3 home`,
      done: (c) => c.mothersHome >= n,
    })).concat([
      { name: "Seven Hearths", goal: () => "Seal seven houses", hint: (c) => `${c.key("interact")} at each door ring · ${c.key("summon")} sets a guard`, count: (c) => `${Math.min(7, c.sealed)} / 7`, done: (c) => c.sealed >= 7 },
    ]),
  },
  {
    id: 3, numeral: "III", title: "The Last Knot", tagline: "Bring the Line home.", presealed: 7, prebound: 2, mothers: false, storm: 1,
    story: "Majan throws the whole storm at the village. Seal every house, carry the Line all the way to the Deep Well and tie the Final Knot. Then the village wakes.",
    clear: "The Line runs whole from your hut through the Acacia to the Deep Well. The village is awake.",
    steps: [
      { name: "Every House", goal: () => "Seal every house", hint: (c) => `${c.key("interact")} at each door ring · hold ${c.key("topdown")} to see the whole village`, count: (c) => `${c.sealed} / ${c.houses}`, done: (c) => c.sealed >= c.houses },
      { name: "To the Deep Well", goal: () => "Bind the Line all the way to the Deep Well", hint: (c) => `Hold ${c.key("interact")} on each shifted stretch · ${c.key("repair")} mends cuts`, count: (c) => `${c.bound} / ${c.stretches}`, done: (c) => c.bound >= c.stretches },
      { name: "The Final Knot", goal: () => "Tie the Final Knot at the Deep Well", hint: (c) => `Stand at the Well and press ${c.key("interact")}`, done: (c) => c.won },
    ],
  },
];

// ---- progress, kept in this browser ----
const KEY = "lootline.chapters";
export interface Progress { unlocked: number; best: Record<string, { time: number; souls: number }>; last: ChapterId }
export function loadProgress(): Progress {
  try { const p = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (p && typeof p.unlocked === "number") return { best: {}, last: 1, ...p }; } catch { /* private mode */ }
  return { unlocked: 1, best: {}, last: 1 };
}
export function saveProgress(p: Progress) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode */ } }

// ---- the tracker and its screens ----
const CSS = `
#ch-card{position:fixed;left:22px;top:20px;z-index:12;min-width:290px;max-width:min(430px,36vw);color:#f3e8d2;font-family:var(--body,Georgia,serif);pointer-events:none;
  padding:12px 16px 12px 16px;background:linear-gradient(90deg,rgba(12,9,6,.78),rgba(12,9,6,.35));border-left:2px solid #d9bb7a;transition:opacity .4s;
  font-size:calc(14px*var(--ui,1))}
#ch-card .n{font:700 calc(11px*var(--ui,1))/1 var(--serif,Georgia,serif);letter-spacing:.24em;color:#d9bb7a;text-transform:uppercase}
#ch-card .t{font:700 calc(19px*var(--ui,1))/1.15 var(--serif,Georgia,serif);letter-spacing:.08em;text-transform:uppercase;margin:5px 0 4px}
#ch-card .g{opacity:.92}
#ch-card .c{position:absolute;right:14px;top:12px;font:600 calc(12px*var(--ui,1))/1 ui-monospace,Menlo,monospace;color:#ffe3a0}
#ch-card.done{border-left-color:#2fd28a}
#ch-card .tick{color:#2fd28a;font-weight:700;margin-right:6px}
#ch-hint{position:fixed;left:50%;bottom:calc(150px*var(--ui,1));transform:translateX(-50%);z-index:12;pointer-events:none;color:#f6ecd8;
  font:500 calc(14px*var(--ui,1))/1.3 var(--body,Georgia,serif);letter-spacing:.02em;padding:7px 16px;background:rgba(10,8,5,.55);border-top:1px solid rgba(217,187,122,.45);
  white-space:nowrap;transition:opacity .4s;text-shadow:0 1px 2px #000}
#ch-hint:before{content:"◆";color:#d9bb7a;margin-right:9px;font-size:.8em}
.ch-modal{position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(0,0,0,.45),rgba(0,0,0,.82));color:#f3e8d2}
.ch-modal.on{display:flex}
.ch-box{width:min(640px,88vw);padding:30px 34px 26px;background:linear-gradient(180deg,rgba(30,22,12,.95),rgba(12,9,6,.97));border:1px solid #8c6c36;
  box-shadow:inset 0 0 0 1px rgba(255,236,190,.08),0 30px 80px rgba(0,0,0,.6);font-family:var(--body,Georgia,serif)}
.ch-box .n{font:700 12px/1 var(--serif,Georgia,serif);letter-spacing:.3em;color:#d9bb7a;text-transform:uppercase}
.ch-box h2{font:700 34px/1.1 var(--serif,Georgia,serif);letter-spacing:.06em;margin:8px 0 4px;text-transform:uppercase;
  background:linear-gradient(180deg,#fff3cf,#d9bb7a 45%,#8c6c36);-webkit-background-clip:text;background-clip:text;color:transparent}
.ch-box .tag{font-style:italic;color:#d8c8a6;margin-bottom:14px}
.ch-box p{line-height:1.55;font-size:16px;margin:0 0 16px}
.ch-box ol{margin:0 0 18px;padding:0;list-style:none;counter-reset:s}
.ch-box li{counter-increment:s;padding:6px 0 6px 34px;position:relative;border-bottom:1px solid rgba(217,187,122,.14);font-size:15px}
.ch-box li:before{content:counter(s);position:absolute;left:0;top:5px;width:22px;height:22px;border:1px solid #8c6c36;text-align:center;line-height:22px;font:700 12px/22px var(--serif,Georgia,serif);color:#d9bb7a}
.ch-box li b{letter-spacing:.06em;text-transform:uppercase;font:700 13px/1 var(--serif,Georgia,serif);margin-right:8px;color:#ffe3a0}
.ch-box .row{display:flex;gap:12px;flex-wrap:wrap;margin-top:6px}
.ch-box button{font:700 14px/1 var(--serif,Georgia,serif);letter-spacing:.16em;text-transform:uppercase;color:#f3e8d2;cursor:pointer;padding:13px 20px;
  background:linear-gradient(180deg,rgba(60,44,22,.9),rgba(26,19,10,.95));border:1px solid #8c6c36}
.ch-box button.go{border-color:#d9bb7a;color:#fff3cf;box-shadow:0 0 18px rgba(217,187,122,.25)}
.ch-box button:hover{border-color:#fff3cf}
.ch-box kbd{display:inline-block;min-width:20px;padding:2px 6px;margin:0 2px;border:1px solid #8c6c36;border-bottom-width:2px;font:700 12px/1.2 ui-monospace,Menlo,monospace;color:#ffe3a0;background:rgba(0,0,0,.35)}
.ch-box .stats{display:grid;grid-template-columns:1fr auto;gap:6px 18px;margin:4px 0 18px;font-size:15px}
.ch-box .stats b{color:#ffe3a0}
`;

export function createChapters() {
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  const card = document.createElement("div"); card.id = "ch-card"; card.style.opacity = "0"; document.body.appendChild(card);
  const hint = document.createElement("div"); hint.id = "ch-hint"; hint.style.opacity = "0"; document.body.appendChild(hint);
  const modal = document.createElement("div"); modal.className = "ch-modal"; modal.innerHTML = `<div class="ch-box"></div>`; document.body.appendChild(modal);
  const box = modal.firstElementChild as HTMLElement;

  let progress = loadProgress();
  let ch: Chapter | null = null, step = 0, stepT = 0, cleared = false, lastCard = "", lastHint = "", flash = 0;
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const esc = (s: string) => s.replace(/[<>&]/g, (m) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[m]!));

  let cur = { title: "", goal: "", hint: "" };
  const api = {
    get progress() { return progress; },
    get chapter() { return ch; },
    get step() { return step; },
    get active() { return !!ch && !cleared; },
    /** The step in play, in words (the Field Manual, the pause menu, Griot on the command wheel). */
    now(): { title: string; goal: string; hint: string } | null { return ch && !cleared ? cur : null; },
    /** Start a chapter's run (the game has reset the village). */
    start(id: ChapterId) {
      ch = CHAPTERS[id - 1]; step = 0; stepT = 0; cleared = false; lastCard = lastHint = "";
      progress.last = id; saveProgress(progress);
    },
    stop() { ch = null; card.style.opacity = "0"; hint.style.opacity = "0"; },
    /** Per frame while playing. Returns "step" when a step was finished, "clear" when the chapter was won. */
    update(dt: number, t: number, c: Omit<ChapterCtx, "stepT">): "step" | "clear" | null {
      if (!ch || cleared) return null;
      stepT += dt; flash = Math.max(0, flash - dt);
      const ctx: ChapterCtx = { ...c, stepT };
      let ev: "step" | "clear" | null = null;
      while (step < ch.steps.length && ch.steps[step].done(ctx)) {
        step++; stepT = 0; ctx.stepT = 0; flash = 1.6; ev = "step";
        if (step >= ch.steps.length) { cleared = true; ev = "clear"; break; }
      }
      const s = ch.steps[Math.min(step, ch.steps.length - 1)];
      const html = `<div class="n">Chapter ${ch.numeral} · ${Math.min(step + 1, ch.steps.length)} / ${ch.steps.length}</div><div class="c">${fmt(t)}${s.count ? " · " + esc(s.count(ctx)) : ""}</div>`
        + `<div class="t">${esc(s.name)}</div><div class="g">${flash > 0 && step > 0 ? '<span class="tick">✓</span>' : ""}${esc(s.goal(ctx))}</div>`;
      if (html !== lastCard) { card.innerHTML = html; lastCard = html; }
      card.classList.toggle("done", flash > 0);
      card.style.opacity = "1";
      const h = cleared ? "" : s.hint(ctx);
      cur = { title: `Chapter ${ch.numeral} · ${ch.title} · ${s.name}`, goal: s.goal(ctx), hint: h };
      if (h !== lastHint) { hint.textContent = h; lastHint = h; if (h) hint.animate([{ clipPath: "inset(-14px calc(50% - 12px) -14px calc(50% - 12px))", opacity: 0.4 }, { clipPath: "inset(-14px -14px -14px -14px)", opacity: 1 }], { duration: 460, easing: "cubic-bezier(.3,1.2,.4,1)" }); }
      hint.style.opacity = h ? "1" : "0";
      return ev;
    },
    /** Hide the on-screen parts (menus, film, results). */
    show(on: boolean) { if (!on) { card.style.opacity = "0"; hint.style.opacity = "0"; } },
    /** The briefing before a chapter; resolves when the player begins. */
    brief(id: ChapterId, keys: (a: Action) => string): Promise<void> {
      const c = CHAPTERS[id - 1];
      box.innerHTML = `<div class="n">Chapter ${c.numeral} of ${CHAPTERS.length}</div><h2>${esc(c.title)}</h2><div class="tag">${esc(c.tagline)}</div><p>${esc(c.story)}</p>`
        + `<ol>${c.steps.map((s) => `<li><b>${esc(s.name)}</b>${esc(s.goal({ key: keys } as ChapterCtx))}</li>`).join("")}</ol>`
        + `<div class="row"><button class="go" data-a="go">Begin <kbd>Enter</kbd></button></div>`;
      modal.classList.add("on");
      return new Promise((res) => {
        const done = () => { modal.classList.remove("on"); removeEventListener("keydown", key, true); res(); };
        const key = (e: KeyboardEvent) => { if (e.code === "Enter" || e.code === "Space" || e.code === "ArrowDown" || e.code === "NumpadEnter") { e.preventDefault(); e.stopPropagation(); done(); } };
        addEventListener("keydown", key, true);
        box.querySelector<HTMLElement>('[data-a="go"]')!.addEventListener("click", done, { once: true });
      });
    },
    /** A chapter won: save it, unlock the next; the result card with Next chapter · Replay · Menu. */
    won(time: number, souls: number, stats: Array<[string, string]>): Promise<"next" | "replay" | "menu"> {
      const c = ch!; const best = progress.best[c.id];
      if (!best || time < best.time) progress.best[c.id] = { time, souls };
      progress.unlocked = Math.max(progress.unlocked, Math.min(CHAPTERS.length, c.id + 1));
      saveProgress(progress);
      const next = c.id < CHAPTERS.length ? CHAPTERS[c.id] : null;
      box.innerHTML = `<div class="n">Chapter ${c.numeral} cleared</div><h2>${esc(c.title)}</h2><p>${esc(c.clear)}</p>`
        + `<div class="stats">${stats.map(([k, v]) => `<span>${esc(k)}</span><b>${esc(v)}</b>`).join("")}<span>Best time</span><b>${fmt(progress.best[c.id].time)}</b></div>`
        + `<div class="row">${next ? `<button class="go" data-a="next">Next: ${esc(next.title)} <kbd>Enter</kbd></button>` : ""}<button data-a="replay">Replay chapter</button><button data-a="menu">Menu</button></div>`;
      modal.classList.add("on");
      card.style.opacity = "0"; hint.style.opacity = "0";
      return new Promise((res) => {
        const done = (a: "next" | "replay" | "menu") => { modal.classList.remove("on"); removeEventListener("keydown", key, true); res(a); };
        const key = (e: KeyboardEvent) => { if ((e.code === "Enter" || e.code === "NumpadEnter") && next) { e.preventDefault(); e.stopPropagation(); done("next"); } };
        addEventListener("keydown", key, true);
        box.querySelectorAll<HTMLElement>("[data-a]").forEach((b) => b.addEventListener("click", () => done(b.dataset.a as "next" | "replay" | "menu"), { once: true }));
      });
    },
    /** For the menu's chapter cards. */
    cards() { return CHAPTERS.map((c) => ({ id: c.id, numeral: c.numeral, title: c.title, tagline: c.tagline, locked: c.id > progress.unlocked, best: progress.best[c.id] ?? null })); },
    reload() { progress = loadProgress(); },
  };
  return api;
}
export type Chapters = ReturnType<typeof createChapters>;
export const keyOf = (binds: Record<Action, string>) => (a: Action) => keyName(binds[a]);
