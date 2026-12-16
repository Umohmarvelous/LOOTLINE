// Tip cards (owner, 16 Dec: "tooltips … temporarily pausing any activity … only proceed when he clicks the down arrow,
// giving the player time to read", as The After Market does). The first time a thing matters, play stops and one card
// explains it: a verb heading, what it does, the keys as chips. [↓] or Enter goes on. Each card once (kept in this
// browser); How to play replays them all.
import type { Action } from "./input";

type K = (a: Action) => string;
interface Tip { title: string; body: (k: K) => string; icon: string }

export const TIPS: Record<string, Tip> = {
  move: { icon: "◈", title: "Walk and run", body: (k) => `Walk with [${k("forward")}] or [↑]. Hold [${k("sprint")}] with it to run. [${k("left")}] [${k("back")}] [${k("right")}] step aside and back. Move the mouse to look around.` },
  line: { icon: "〰", title: "Drag the Line", body: (k) => `Your mother's glowing rope was knocked off its path. Stand by it and hold [${k("interact")}]: it slides back onto the gold scar in the ground and lights up. A lit Line burns any Eleni that cross it.` },
  shoot: { icon: "✛", title: "Fight the Eleni", body: (k) => `[LMB] shoots, hold [${k("aim")}] to aim closer. [${k("melee")}] strikes with Valin's dagger. [${k("roll")}] rolls out of the way. [${k("reload")}] reloads.` },
  thread: { icon: "✦", title: "Thread", body: () => `Thread (✦) is the Line's own fibre. Fallen Eleni drop it and it slides along the rope to you. You spend it to tie knots and to call guards. Your Thread count is at the bottom right.` },
  knot: { icon: "⌘", title: "Tie a knot", body: (k) => `Every house has a fire-lamp beside its door, where its rope runs to the great tree. Stand by the lamp and press [${k("interact")}] to tie a knot: the family's souls are safe while the knot holds, and you choose one of Valin's lessons.` },
  guard: { icon: "♜", title: "Set a guard", body: (k) => `A knot can be cut. Press [${k("summon")}] anywhere to see your five guards, alive, with what each does and costs. Stand by a tied knot's fire-lamp, browse with [←] [→] and set one with [${k("interact")}]. A guard you can't set yet says why.` },
  wheel: { icon: "✺", title: "The command wheel", body: (k) => `Hold [${k("wheel")}]: time slows and a wheel opens. Lean the mouse toward Guards, Threat Sense, Overview, Ask Griot, the Field Manual or your Lessons, then let go of [${k("wheel")}].` },
  repair: { icon: "✚", title: "Mend the Line", body: (k) => `Severers cut the rope. A cut shows red on the ground and on the map. Stand by it and press [${k("repair")}] to mend it before the Line starves.` },
  threat: { icon: "◎", title: "Threat Sense", body: (k) => `Press [${k("threat")}] to see where the Eleni will go next: red lanes on the ground. Hold [${k("topdown")}] for a view of the whole village and every knot.` },
  mother: { icon: "♀", title: "Free a mother", body: (k) => `She is bound in black rope. Hold [${k("interact")}] beside her to cut it with the dagger. Then lead her to the Acacia: she follows you, and hides when Eleni come close. Clear them and she walks on.` },
};

const CSS = `
#tip{position:fixed;inset:0;z-index:45;display:none;align-items:flex-end;justify-content:center;padding-bottom:16vh;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.55) 60%)}
#tip.on{display:flex}
#tip .b{width:min(560px,86vw);padding:20px 24px 18px;color:#f3e8d2;font-family:var(--body,Georgia,serif);
  background:linear-gradient(180deg,rgba(30,22,12,.96),rgba(12,9,6,.97));border:1px solid #8c6c36;border-top:2px solid #d9bb7a;box-shadow:0 20px 60px rgba(0,0,0,.6);
  animation:tipIn .25s ease-out}
@keyframes tipIn{from{transform:translateY(14px);opacity:0}to{transform:none;opacity:1}}
#tip .h{display:flex;align-items:center;gap:12px;font:700 20px/1 var(--serif,Georgia,serif);letter-spacing:.1em;text-transform:uppercase;color:#fff3cf;margin-bottom:10px}
#tip .i{width:34px;height:34px;display:grid;place-items:center;border:1px solid #8c6c36;color:#d9bb7a;font-size:18px}
#tip p{margin:0 0 14px;line-height:1.6;font-size:16px}
#tip kbd{display:inline-block;min-width:20px;padding:1px 7px;margin:0 1px;border:1px solid #8c6c36;border-bottom-width:3px;font:700 13px/1.3 ui-monospace,Menlo,monospace;color:#ffe3a0;background:rgba(0,0,0,.35)}
#tip .go{display:flex;justify-content:space-between;align-items:center;font:600 12px/1 var(--serif,Georgia,serif);letter-spacing:.2em;text-transform:uppercase;color:#d9bb7a}
#tip .go span{animation:tipNudge 1.2s ease-in-out infinite}
@keyframes tipNudge{50%{transform:translateY(3px)}}
`;

const SEEN = "lootline.tips";

export function createTips() {
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement("div"); el.id = "tip"; el.innerHTML = `<div class="b"></div>`; document.body.appendChild(el);
  const b = el.firstElementChild as HTMLElement;
  let seen = new Set<string>();
  try { seen = new Set(JSON.parse(localStorage.getItem(SEEN) ?? "[]")); } catch { /* private mode */ }
  let resolve: (() => void) | null = null;
  const esc = (s: string) => s.replace(/[<>&]/g, (m) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[m]!));
  const close = () => { if (!resolve) return; el.classList.remove("on"); const r = resolve; resolve = null; r(); };
  addEventListener("keydown", (e) => {
    if (!resolve) return;
    if (e.code === "ArrowDown" || e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space") { e.preventDefault(); e.stopPropagation(); close(); }
  }, true);
  el.addEventListener("click", close);

  return {
    get open() { return !!resolve; },
    seen: (id: string) => seen.has(id),
    /** Show a tip once; resolves when the player goes on. Resolves at once (false) if it was seen. */
    show(id: string, k: K): Promise<boolean> {
      const t = TIPS[id];
      if (!t || seen.has(id) || resolve) return Promise.resolve(false);
      seen.add(id); try { localStorage.setItem(SEEN, JSON.stringify([...seen])); } catch { /* private mode */ }
      const body = esc(t.body(k)).replace(/\[([^\]]+)\]/g, "<kbd>$1</kbd>");
      b.innerHTML = `<div class="h"><span class="i">${t.icon}</span>${esc(t.title)}</div><p>${body}</p><div class="go"><span>▼ Press ↓ or Enter to go on</span><span style="animation:none;opacity:.6">Tip</span></div>`;
      el.classList.add("on");
      return new Promise((r) => { resolve = () => r(true); });
    },
    /** How to play: every tip again. */
    reset() { seen.clear(); try { localStorage.removeItem(SEEN); } catch { /* private mode */ } },
    hide() { if (resolve) close(); },
  };
}
export type Tips = ReturnType<typeof createTips>;
