// The command wheel (owner, Phase 4: "a radial weapon/loadout wheel like GTA"). Hold [Tab]: time slows to a quarter,
// six wedges open round the crosshair, the mouse leans toward one (the camera stays still), releasing [Tab] does it.
// The centre names the leaned wedge and says what it does; a greyed wedge says why it can't be used now.
export interface WheelItem { id: string; icon: string; label: string; sub: string; key?: string; off?: string }

const CSS = `
#wheel{position:fixed;inset:0;z-index:40;display:none;place-items:center;pointer-events:none;background:radial-gradient(circle at 50% 50%,rgba(0,0,0,.18),rgba(0,0,0,.55) 70%)}
#wheel.on{display:grid;animation:whIn .14s ease-out}
@keyframes whIn{from{opacity:0;transform:scale(.94)}to{opacity:1;transform:none}}
#wheel svg{width:min(460px,64vmin);height:min(460px,64vmin);overflow:visible}
#wheel .w path{fill:rgba(18,12,8,.82);stroke:#8c6c36;stroke-width:1.2;transition:fill .1s}
#wheel .w.sel path{fill:rgba(120,84,30,.92);stroke:#f0d391;stroke-width:2}
#wheel .w.off path{fill:rgba(18,12,8,.55)}
#wheel .w text{fill:#f3e8d2;font:600 12px var(--body,Georgia,serif);text-anchor:middle;letter-spacing:.08em;text-transform:uppercase}
#wheel .w .ic{font-size:24px;fill:#d9bb7a;text-transform:none}
#wheel .w.off text{fill:#8a7d6a}#wheel .w.sel .ic{fill:#fff3cf}
#wheel .w .k{font-size:10px;fill:#c8a868;letter-spacing:.1em}
#wheel .c{position:absolute;width:min(170px,24vmin);text-align:center;color:#f3e8d2;font:14px/1.35 var(--body,Georgia,serif);text-shadow:0 1px 3px #000}
#wheel .c b{display:block;font:700 15px/1.2 var(--serif,Georgia,serif);letter-spacing:.12em;text-transform:uppercase;color:#fff3cf;margin-bottom:5px}
#wheel .c i{display:block;margin-top:6px;color:#e0a070;font-style:normal;font-size:12px}
#wheel .hint{position:absolute;bottom:13vh;font:600 12px var(--body,Georgia,serif);letter-spacing:.14em;color:#d9bb7a;text-transform:uppercase;text-shadow:0 1px 3px #000}
`;

export function createWheel() {
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement("div"); el.id = "wheel";
  el.innerHTML = `<svg viewBox="-230 -230 460 460"></svg><div class="c"></div><div class="hint">Lean the mouse toward one · release Tab</div>`;
  document.body.appendChild(el);
  const svg = el.querySelector("svg")!, centre = el.querySelector<HTMLElement>(".c")!;
  let items: WheelItem[] = [], sel = -1, vx = 0, vy = 0, open = false;
  const R0 = 92, R1 = 222;
  const wedge = (i: number, n: number) => {
    const a0 = (i / n) * Math.PI * 2 - Math.PI / 2 - Math.PI / n + 0.025, a1 = a0 + (Math.PI * 2) / n - 0.05;
    const p = (r: number, a: number) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
    return `M${p(R0, a0)} L${p(R1, a0)} A${R1} ${R1} 0 0 1 ${p(R1, a1)} L${p(R0, a1)} A${R0} ${R0} 0 0 0 ${p(R0, a0)}Z`;
  };
  const paint = () => {
    const n = items.length;
    svg.innerHTML = items.map((it, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2, r = (R0 + R1) / 2, x = Math.cos(a) * r, y = Math.sin(a) * r;
      return `<g class="w${i === sel ? " sel" : ""}${it.off ? " off" : ""}"><path d="${wedge(i, n)}"/><text class="ic" x="${x}" y="${y - 6}">${it.icon}</text><text x="${x}" y="${y + 16}">${it.label}</text>${it.key ? `<text class="k" x="${x}" y="${y + 31}">[${it.key}]</text>` : ""}</g>`;
    }).join("");
    const it = items[sel];
    centre.innerHTML = it ? `<b>${it.label}</b>${it.sub}${it.off ? `<i>${it.off}</i>` : ""}` : `<b>Command</b>Lean toward a wedge`;
  };
  return {
    get open() { return open; },
    show(list: WheelItem[]) { items = list; sel = -1; vx = vy = 0; open = true; el.classList.add("on"); paint(); },
    /** Mouse movement while open: the lean picks the wedge (a small dead zone in the middle). */
    look(dx: number, dy: number) {
      if (!open) return;
      vx += dx; vy += dy;
      const l = Math.hypot(vx, vy);
      if (l > 140) { vx *= 140 / l; vy *= 140 / l; }
      if (l < 22) return;
      const n = items.length, a = Math.atan2(vy, vx) + Math.PI / 2 + Math.PI / n;
      const i = ((Math.floor((a / (Math.PI * 2)) * n) % n) + n) % n;
      if (i !== sel) { sel = i; paint(); }
    },
    /** Close; returns the chosen item (null: nothing leaned, or a greyed wedge). */
    close(): WheelItem | null { open = false; el.classList.remove("on"); const it = items[sel]; return it && !it.off ? it : null; },
  };
}
export type Wheel = ReturnType<typeof createWheel>;
