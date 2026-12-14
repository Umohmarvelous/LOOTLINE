// PLAY screen and pause card over the live world (placeholder art for the walking skeleton). Plain DOM, no assets.
export interface Menu {
  onPlay(fn: () => void): void;
  ready(): void;
  hide(): void;
  showPause(): void;
  fpsCounter(): HTMLDivElement;
  /** A short message at the top of the screen (fades out). */
  toast(text: string): void;
  /** Sprint stamina 0..1 (a thin bar, shown only while it is not full). */
  stamina(v: number): void;
}

const CSS = `
#menu{position:fixed;inset:0;display:flex;align-items:center;padding-left:7vw;color:#f1e6d2;font-family:system-ui,Helvetica,sans-serif;
  background:linear-gradient(90deg,#0b0705e6 0%,#0b0705a6 38%,#0b070500 70%);z-index:10;transition:opacity .35s}
#menu.hidden{opacity:0;pointer-events:none}
#menu h1{font:700 clamp(44px,7vw,92px)/1 Georgia,"Times New Roman",serif;letter-spacing:.06em;margin:0 0 6px;color:#f4d9a6}
#menu .tag{font-size:17px;opacity:.8;margin:0 0 34px}
#menu button{font:700 20px/1 system-ui,sans-serif;letter-spacing:.18em;padding:16px 46px;border:1px solid #e9b96a;border-radius:4px;
  background:#c9822b;color:#1a0f06;cursor:pointer}
#menu button:hover{background:#e39a3c}
#menu button:disabled{background:#3a2a1c;color:#a08868;border-color:#5a4228;cursor:default}
#menu .keys{margin-top:34px;display:grid;grid-template-columns:auto auto;gap:7px 18px;font-size:15px;opacity:.88}
#menu kbd{font:600 13px/1 ui-monospace,Menlo,monospace;padding:4px 7px;border:1px solid #f1e6d266;border-radius:4px;background:#ffffff12}
#menu .note{margin-top:28px;font-size:13px;opacity:.55;max-width:420px}
#hint{position:fixed;left:24px;bottom:22px;color:#f1e6d2;font:500 14px/1.5 system-ui,sans-serif;text-shadow:0 1px 4px #000;opacity:.85;
  transition:opacity 1.2s;pointer-events:none;z-index:5}
#toast{position:fixed;left:50%;top:22px;transform:translateX(-50%);padding:8px 16px;border-radius:6px;background:#000a;color:#f1e6d2;font:600 15px system-ui,sans-serif;z-index:6;transition:opacity .6s;pointer-events:none}
#stam{position:fixed;left:50%;bottom:26px;width:160px;height:4px;margin-left:-80px;background:#0006;border-radius:2px;z-index:5;transition:opacity .4s;opacity:0}
#stam i{display:block;height:100%;background:#f1e6d2;border-radius:2px}
#fps{position:fixed;right:14px;top:10px;color:#f1e6d2;font:600 13px ui-monospace,Menlo,monospace;text-shadow:0 1px 3px #000;z-index:5}
`;

const KEYS = `
<div><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></div><div>move (S backs up facing forward)</div>
<div><kbd>Mouse</kbd></div><div>look</div>
<div><kbd>Shift</kbd></div><div>sprint (stamina)</div>
<div><kbd>Space</kbd></div><div>jump</div>
<div><kbd>C</kbd></div><div>crouch · hold: prone · while sprinting: slide</div>
<div><kbd>V</kbd></div><div>first / third person</div>
<div><kbd>Esc</kbd></div><div>pause</div>
<div><kbd>L</kbd></div><div>switch look (A / B / C)</div>`;

export function createMenu(): Menu {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const el = document.createElement("div");
  el.id = "menu";
  el.innerHTML = `<div><h1>LOOTLINE</h1><p class="tag">Ajire, the last Line-Keeper, wakes at sunset.</p>
    <button id="playBtn" disabled>LOADING…</button><div class="keys">${KEYS}</div>
    <p class="note">Walking skeleton: Ajire is a stand-in figure. Explore the village; nothing to fight yet.</p></div>`;
  document.body.appendChild(el);
  const btn = el.querySelector<HTMLButtonElement>("#playBtn")!;
  const hint = document.createElement("div");
  hint.id = "hint";
  hint.innerHTML = "WASD move · Mouse look · Shift sprint · Space jump · C crouch/prone/slide · V view · L look · Esc pause";
  hint.style.opacity = "0";
  document.body.appendChild(hint);
  let play = () => {};
  let hintTimer = 0, toastTimer = 0;
  btn.addEventListener("click", () => play());
  return {
    onPlay(fn) { play = fn; },
    ready() { btn.disabled = false; btn.textContent = "PLAY"; },
    hide() {
      el.classList.add("hidden");
      hint.style.opacity = "0.85";
      clearTimeout(hintTimer);
      hintTimer = window.setTimeout(() => (hint.style.opacity = "0"), 9000);
    },
    showPause() {
      btn.textContent = "RESUME";
      el.querySelector(".tag")!.textContent = "Paused";
      el.classList.remove("hidden");
    },
    toast(text) {
      let t = document.getElementById("toast");
      if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
      t.textContent = text;
      t.style.opacity = "1";
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => { t!.style.opacity = "0"; }, 2200);
    },
    stamina(v) {
      let b = document.getElementById("stam");
      if (!b) { b = document.createElement("div"); b.id = "stam"; b.innerHTML = "<i></i>"; document.body.appendChild(b); }
      b.style.opacity = v < 0.995 ? "1" : "0";
      (b.firstChild as HTMLElement).style.width = `${Math.round(v * 100)}%`;
    },
    fpsCounter() {
      const f = document.createElement("div");
      f.id = "fps";
      document.body.appendChild(f);
      return f;
    },
  };
}
