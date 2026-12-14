// Play HUD (BRIEF §10, §12b): shield and health bottom-left with Ajire's portrait, ammo bottom-right, a translucent
// compass at the top, a minimal crosshair, Souls Safe and the village meter top-left, a minimap top-right with the
// kill feed under it, contextual prompts (press the key or click the chip), Griot's subtitle low and centred, toasts.
// Look: dark smoked glass, bone-white type, Keeper gold for the Line, Eleni violet for threats; glyph marks as accents.
import layout from "../world/layout.json";

const CSS = /* css */ `
#hud{position:fixed;inset:0;pointer-events:none;font:500 14px/1.3 "Avenir Next","Segoe UI",system-ui,sans-serif;color:#efe6d6;
  --gold:#f2b450;--violet:#a86bff;--glass:rgba(14,11,9,.48);--edge:rgba(242,180,80,.28);text-shadow:0 1px 2px #000c;user-select:none}
#hud .glass{background:var(--glass);border:1px solid var(--edge);border-radius:6px;backdrop-filter:blur(6px)}
#hud .tl{position:absolute;left:28px;top:24px;display:flex;flex-direction:column;gap:8px;width:250px}
#hud .souls{display:flex;align-items:baseline;gap:10px;padding:8px 12px}
#hud .souls b{font:700 26px/1 Georgia,"Times New Roman",serif;color:#fff3dc}
#hud .souls small{letter-spacing:.16em;text-transform:uppercase;font-size:10px;opacity:.75}
#hud .meter{padding:8px 12px}
#hud .meter .bar{height:6px;border-radius:3px;background:linear-gradient(90deg,var(--violet),#6a4a7a 35%,#c98a3a 65%,var(--gold));position:relative;margin-top:6px}
#hud .meter .bar i{position:absolute;top:-4px;width:3px;height:14px;background:#fff;border-radius:2px;box-shadow:0 0 8px #fff8}
#hud .meter small{letter-spacing:.16em;text-transform:uppercase;font-size:10px;opacity:.75}
#hud .compass{position:absolute;top:18px;left:50%;transform:translateX(-50%);width:520px;height:34px;overflow:hidden;
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 18%,#000 82%,transparent);mask-image:linear-gradient(90deg,transparent,#000 18%,#000 82%,transparent)}
#hud .compass .strip{position:absolute;top:0;left:0;height:100%}
#hud .compass span{position:absolute;top:4px;transform:translateX(-50%);font-size:11px;opacity:.7}
#hud .compass span.c{font:700 14px/1 Georgia,serif;opacity:1;top:2px}
#hud .compass span.t{top:20px;width:1px;height:8px;background:#efe6d6;opacity:.45}
#hud .compass span.m{top:16px;font-size:13px;opacity:1}
#hud .compass .mid{position:absolute;left:50%;top:0;width:2px;height:10px;background:var(--gold);transform:translateX(-50%)}
#hud .cross{position:absolute;left:50%;top:50%;width:22px;height:22px;transform:translate(-50%,-50%)}
#hud .cross i{position:absolute;background:#f6efe2;box-shadow:0 0 2px #000,0 0 1px #000}
#hud .cross i:nth-child(1){left:10px;top:0;width:2px;height:6px}#hud .cross i:nth-child(2){left:10px;bottom:0;width:2px;height:6px}
#hud .cross i:nth-child(3){top:10px;left:0;height:2px;width:6px}#hud .cross i:nth-child(4){top:10px;right:0;height:2px;width:6px}
#hud .cross b{position:absolute;left:10px;top:10px;width:2px;height:2px;background:#fff}
#hud .hit{position:absolute;left:50%;top:50%;width:34px;height:34px;transform:translate(-50%,-50%) rotate(45deg);opacity:0}
#hud .hit.on{opacity:1}
#hud .hit i{position:absolute;background:#fff;width:2px;height:9px;box-shadow:0 0 3px #000}
#hud .hit i:nth-child(1){left:16px;top:0}#hud .hit i:nth-child(2){left:16px;bottom:0}#hud .hit i:nth-child(3){top:12px;left:4px;transform:rotate(90deg)}#hud .hit i:nth-child(4){top:12px;right:4px;transform:rotate(90deg)}
#hud .dmg{position:absolute;font:700 16px/1 Georgia,serif;color:#ffd79a}
#hud .bl{position:absolute;left:28px;bottom:26px;display:flex;align-items:flex-end;gap:12px}
#hud .portrait{width:64px;height:64px;border-radius:50%;border:2px solid var(--gold);background:radial-gradient(circle at 50% 38%,#6b4a32 0 24%,#2a1a12 25% 100%);
  box-shadow:0 0 0 4px rgba(14,11,9,.45),0 0 18px rgba(242,180,80,.25);position:relative}
#hud .portrait:after{content:"";position:absolute;left:18px;top:34px;width:28px;height:24px;border-radius:14px 14px 4px 4px;background:#2a1a12;border-top:2px solid #6b4a32}
#hud .bars{display:flex;flex-direction:column;gap:6px;width:250px}
#hud .bars .row{display:flex;align-items:center;gap:8px}
#hud .bars .b{flex:1;height:10px;border-radius:2px;background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.12);overflow:hidden;position:relative}
#hud .bars .b>i{position:absolute;left:0;top:0;bottom:0}
#hud .bars .sh>i{background:linear-gradient(90deg,#3d7ad8,#7ab8ff)}#hud .bars .hp>i{background:linear-gradient(90deg,#3f9a4c,#8fdc7a)}
#hud .bars .b:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 23px,rgba(0,0,0,.45) 23px 25px)}
#hud .bars small{width:26px;font-size:11px;opacity:.8;text-align:right}
#hud .name{font:700 15px/1 Georgia,serif;letter-spacing:.06em}
#hud .name small{font:500 10px/1 system-ui;letter-spacing:.18em;opacity:.7;margin-left:6px;text-transform:uppercase}
#hud .br{position:absolute;right:30px;bottom:26px;text-align:right}
#hud .ammo{font:700 40px/1 Georgia,serif;color:#fff3dc}#hud .ammo small{font-size:18px;opacity:.6;margin-left:4px}
#hud .weap{font-size:11px;letter-spacing:.18em;text-transform:uppercase;opacity:.75;margin-top:4px}
#hud .slots{display:flex;gap:6px;justify-content:flex-end;margin-top:8px}
#hud .slots div{padding:4px 8px;font-size:11px}#hud .slots div.on{border-color:var(--gold);color:var(--gold)}
#hud .tr{position:absolute;right:28px;top:24px;display:flex;flex-direction:column;align-items:flex-end;gap:8px}
#hud canvas.mini{width:180px;height:180px;border-radius:50%;border:1px solid var(--edge);background:rgba(14,11,9,.5)}
#hud .feed{display:flex;flex-direction:column;gap:4px;align-items:flex-end}
#hud .feed div{padding:3px 8px;font-size:12px}#hud .feed b{color:var(--violet)}
#hud .prompts{position:absolute;left:50%;bottom:168px;transform:translateX(-50%);display:flex;gap:10px;pointer-events:auto}
#hud .chip{display:flex;align-items:center;gap:8px;padding:7px 12px 7px 7px;cursor:pointer;border-color:rgba(242,180,80,.5)}
#hud .chip kbd{display:inline-grid;place-items:center;min-width:26px;height:26px;padding:0 6px;border-radius:4px;background:#efe6d6;color:#140f0b;
  font:700 13px/1 system-ui;text-shadow:none;box-shadow:0 2px 0 #8a7a62}
#hud .chip.hold kbd{background:conic-gradient(var(--gold) 0 62%,#efe6d6 62% 100%)}
#hud .chip span{font-weight:600;letter-spacing:.02em}
#hud .sub{position:absolute;left:50%;bottom:96px;transform:translateX(-50%);text-align:center;max-width:720px}
#hud .sub small{display:block;font:700 11px/1 system-ui;letter-spacing:.22em;text-transform:uppercase;color:var(--gold);margin-bottom:5px}
#hud .sub p{margin:0;font:500 19px/1.35 Georgia,serif;background:rgba(10,8,6,.5);padding:6px 14px;border-radius:4px}
#hud .toast{position:absolute;left:50%;top:92px;transform:translateX(-50%);padding:9px 18px;text-align:center;border-color:var(--gold)}
#hud .toast b{display:block;font:700 18px/1.2 Georgia,serif;color:#fff3dc}#hud .toast small{opacity:.8}
`;

export interface Marker { yaw: number; icon: string; color?: string }

export function createHud() {
  if (!document.getElementById("hud-css")) { const s = document.createElement("style"); s.id = "hud-css"; s.textContent = CSS; document.head.appendChild(s); }
  const el = document.createElement("div");
  el.id = "hud";
  el.innerHTML = `
    <div class="tl">
      <div class="souls glass"><b id="h-souls">0 / 0</b><small>Souls safe</small></div>
      <div class="meter glass"><small>The village</small><div class="bar"><i id="h-vil"></i></div></div>
    </div>
    <div class="compass glass"><div class="strip" id="h-strip"></div><div class="mid"></div></div>
    <div class="cross"><i></i><i></i><i></i><i></i><b></b></div>
    <div class="hit" id="h-hit"><i></i><i></i><i></i><i></i></div>
    <div class="tr"><canvas class="mini" id="h-mini" width="360" height="360"></canvas><div class="feed" id="h-feed"></div></div>
    <div class="bl"><div class="portrait"></div><div class="bars">
      <div class="name">AJIRE<small>Line-Keeper</small></div>
      <div class="row"><div class="b sh"><i id="h-sh"></i></div><small id="h-shv">0</small></div>
      <div class="row"><div class="b hp"><i id="h-hp"></i></div><small id="h-hpv">0</small></div>
    </div></div>
    <div class="br"><div class="ammo" id="h-ammo">0<small>/ 0</small></div><div class="weap" id="h-weap"></div>
      <div class="slots"><div class="glass on">1 · Gun</div><div class="glass">V · Dagger</div></div></div>
    <div class="prompts" id="h-prompts"></div>
    <div class="sub" id="h-sub" hidden><small></small><p></p></div>
    <div class="toast glass" id="h-toast" hidden><b></b><small></small></div>`;
  document.body.appendChild(el);
  const $ = (id: string) => el.querySelector<HTMLElement>(`#${id}`)!;

  const mini = $("h-mini") as HTMLCanvasElement;
  const drawMini = (x: number, z: number, yaw: number, knots: Record<string, string> = {}) => {
    const g = mini.getContext("2d")!, S = mini.width, k = S / 2 / 150; // 150 m radius shown
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.clip();
    g.translate(S / 2, S / 2);
    g.rotate(-yaw);
    g.translate(-x * k, -z * k);
    // The Line's path (gold where knotted), houses, the well.
    const at = (id: string) => id === "acacia" ? [0, 0] : id === "well" ? layout.deepWell : layout.buildings.find((b) => b.id === id)?.pos ?? [0, 0];
    g.lineWidth = 3; g.strokeStyle = "rgba(242,180,80,.75)";
    g.beginPath(); layout.linePath.forEach((id, i) => { const [px, pz] = at(id); if (i) g.lineTo(px * k, pz * k); else g.moveTo(px * k, pz * k); }); g.stroke();
    for (const b of layout.buildings) {
      const c = knots[b.id] ?? "#8a8076";
      g.fillStyle = c; g.beginPath(); g.arc(b.pos[0] * k, b.pos[1] * k, b.type === "royal" ? 7 : 5, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = "#7ab8ff"; g.beginPath(); g.arc(layout.deepWell[0] * k, layout.deepWell[1] * k, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#c9b48a"; g.beginPath(); g.arc(0, 0, 8, 0, Math.PI * 2); g.fill();
    g.restore();
    // Ajire (always centre, pointing up).
    g.fillStyle = "#fff3dc"; g.beginPath(); g.moveTo(S / 2, S / 2 - 12); g.lineTo(S / 2 + 8, S / 2 + 8); g.lineTo(S / 2, S / 2 + 3); g.lineTo(S / 2 - 8, S / 2 + 8); g.fill();
  };

  return {
    el,
    setSouls(safe: number, total: number) { $("h-souls").textContent = `${safe} / ${total}`; },
    /** 0 weak (violet) .. 1 strong (gold). */
    setVillage(v: number) { $("h-vil").style.left = `calc(${Math.round(v * 100)}% - 1px)`; },
    setHealth(hp: number, shield: number) {
      $("h-hp").style.width = `${hp}%`; $("h-hpv").textContent = `${Math.round(hp)}`;
      $("h-sh").style.width = `${shield}%`; $("h-shv").textContent = `${Math.round(shield)}`;
    },
    setAmmo(mag: number, reserve: number, weapon: string) { $("h-ammo").innerHTML = `${mag}<small>/ ${reserve}</small>`; $("h-weap").textContent = weapon; },
    /** Compass at heading yaw (radians, 0 = north, clockwise) with markers at bearings. */
    setCompass(yaw: number, markers: Marker[] = []) {
      const px = 3.2; // pixels per degree
      const deg = (yaw * 180) / Math.PI;
      const parts: string[] = [];
      const names: Record<number, string> = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
      for (let d = Math.floor(deg - 90); d <= deg + 90; d++) {
        const n = ((d % 360) + 360) % 360, x = 260 + (d - deg) * px;
        if (names[n]) parts.push(`<span class="${n % 90 ? "" : "c"}" style="left:${x}px">${names[n]}</span>`);
        else if (n % 15 === 0) parts.push(`<span class="t" style="left:${x}px"></span>`);
      }
      for (const m of markers) {
        let d = (m.yaw * 180) / Math.PI - deg; d = ((d + 540) % 360) - 180;
        if (Math.abs(d) < 80) parts.push(`<span class="m" style="left:${260 + d * px}px;color:${m.color ?? "#f2b450"}">${m.icon}</span>`);
      }
      $("h-strip").innerHTML = parts.join("");
    },
    minimap: drawMini,
    /** Contextual prompts: [key, label, hold?]. Clicking a chip does the same as the key. */
    prompts(list: Array<[string, string, boolean?]>, onClick?: (key: string) => void) {
      const p = $("h-prompts");
      p.innerHTML = list.map(([k, l, h]) => `<div class="chip glass${h ? " hold" : ""}" data-k="${k}"><kbd>${k}</kbd><span>${l}</span></div>`).join("");
      if (onClick) p.querySelectorAll<HTMLElement>(".chip").forEach((c) => c.addEventListener("click", () => onClick(c.dataset.k!)));
    },
    subtitle(name: string | null, line = "") {
      const s = $("h-sub");
      s.hidden = !name;
      if (name) { s.querySelector("small")!.textContent = name; s.querySelector("p")!.textContent = line; }
    },
    toast(title: string | null, sub = "") {
      const t = $("h-toast");
      t.hidden = !title;
      if (title) { t.querySelector("b")!.textContent = title; t.querySelector("small")!.textContent = sub; }
    },
    feed(lines: string[]) { $("h-feed").innerHTML = lines.map((l) => `<div class="glass">${l}</div>`).join(""); },
    hitMarker(on: boolean) { $("h-hit").classList.toggle("on", on); },
    damageNumber(x: number, y: number, n: number) {
      const d = document.createElement("div"); d.className = "dmg"; d.style.left = `${x}px`; d.style.top = `${y}px`; d.textContent = `${n}`;
      el.appendChild(d);
      return d;
    },
    dispose() { el.remove(); },
  };
}
export type Hud = ReturnType<typeof createHud>;
