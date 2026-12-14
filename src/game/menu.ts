// PLAY screen and pause card over the live world (placeholder art for the walking skeleton). Plain DOM, no assets.
export interface Menu {
  onPlay(fn: () => void): void;
  ready(): void;
  hide(): void;
  showPause(): void;
  fpsCounter(): HTMLDivElement;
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
#fps{position:fixed;right:14px;top:10px;color:#f1e6d2;font:600 13px ui-monospace,Menlo,monospace;text-shadow:0 1px 3px #000;z-index:5}
`;

const KEYS = `
<div><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></div><div>walk</div>
<div><kbd>Mouse</kbd></div><div>look</div>
<div><kbd>Shift</kbd></div><div>run</div>
<div><kbd>Space</kbd></div><div>dodge roll</div>
<div><kbd>Esc</kbd></div><div>pause</div>`;

export function createMenu(): Menu {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const el = document.createElement("div");
  el.id = "menu";
  el.innerHTML = `<div><h1>LOOTLINE</h1><p class="tag">Ajire, the last Line-Keeper, wakes at sunset.</p>
    <button id="playBtn" disabled>LOADING…</button><div class="keys">${KEYS}</div>
    <p class="note">Walking skeleton: Ajire is a stand-in figure. Walk the village; nothing to fight yet.</p></div>`;
  document.body.appendChild(el);
  const btn = el.querySelector<HTMLButtonElement>("#playBtn")!;
  const hint = document.createElement("div");
  hint.id = "hint";
  hint.innerHTML = "WASD walk · Mouse look · Shift run · Space roll · Esc pause";
  hint.style.opacity = "0";
  document.body.appendChild(hint);
  let play = () => {};
  let hintTimer = 0;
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
    fpsCounter() {
      const f = document.createElement("div");
      f.id = "fps";
      document.body.appendChild(f);
      return f;
    },
  };
}
