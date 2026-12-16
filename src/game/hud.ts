// Play HUD (BRIEF §10, §12b), redesigned 14 Dec from the owner's HUD prompt (dark-fantasy metal, after The Witcher 3,
// Dragon Age: Inquisition, Baldur's Gate 3, Black Myth: Wukong); five original skins share one layout and one API.
// Owner, 15 Dec: the status frame moves to the bottom centre without the portrait and smaller; the compass is gone; the
// minimap is a small square without a ring. (The full UI system for every element comes in the last build:
// docs/specs/ui_system.md.)
//   - health (crimson, spear-tip end, diamond socket), with the shield as a pale band along its top edge and a lagging
//     "drain" layer behind it; stamina (emerald) under it; a gold hairline with pips; the village as a compact charge bar;
//   - Souls Safe plaque, square minimap, kill feed, ammo, prompts, Griot's subtitle, toasts, small health bars over
//     enemies. Everything is SVG and CSS.
import layout from "../world/layout.json";
import { starRoute } from "./route";

export type SkinId = "ori" | "medallion" | "herald" | "arch" | "ink";
type Frame = "ring" | "medallion" | "shield" | "arch" | "ink";
type Cap = "spear" | "blade" | "chamfer" | "round" | "brush";
interface Skin {
  name: string;
  frame: Frame; cap: Cap; nodes: "diamond" | "stud" | "gem" | "round" | "ink"; pips: "dots" | "sockets" | "ticks" | "cowries";
  metal: [string, string, string, string]; // highlight, light, mid, dark
  hp: [string, string, string]; st: [string, string, string]; aux: [string, string]; ghost: string; shield: string;
  hpH: number; stH: number; font: string; panel: string; stone?: string;
}

export const SKINS: Record<SkinId, Skin> = {
  // H1: the owner's prompt as written, in aged bronze-gold (the family of the IFE frame).
  ori: { name: "Bronze Ori", frame: "ring", cap: "spear", nodes: "diamond", pips: "dots",
    metal: ["#fff0c2", "#e2b866", "#9a6a2a", "#3e2610"], hp: ["#ff6a5e", "#c8182a", "#6e0812"], st: ["#8affb8", "#1fb862", "#08562c"],
    aux: ["#e0343c", "#7a0a12"], ghost: "#f6d9a0", shield: "#d8ecff", hpH: 18, stH: 12,
    font: `"Palatino Linotype","Book Antiqua",Palatino,Georgia,serif`, panel: "rgba(16,10,6,.62)" },
  // H2: a Keeper's medallion in dark steel (The Witcher 3's medallion and thin vitality bar), three charge sockets.
  medallion: { name: "Keeper's Medallion", frame: "medallion", cap: "blade", nodes: "stud", pips: "sockets",
    metal: ["#f4f6f8", "#b9c0c8", "#6d747c", "#24272b"], hp: ["#ff5a4a", "#b3121c", "#5c060c"], st: ["#ffe39a", "#e0a52a", "#7a5208"],
    aux: ["#d8303a", "#6a0a10"], ghost: "#ffe6b0", shield: "#cfe6ff", hpH: 12, stH: 8,
    font: `"Palatino Linotype",Palatino,Georgia,serif`, panel: "rgba(10,11,13,.6)" },
  // H3: a heraldic kite shield with an emerald gem (Dragon Age: Inquisition's bronze heraldry), chamfered bars.
  herald: { name: "Herald's Shield", frame: "shield", cap: "chamfer", nodes: "gem", pips: "ticks",
    metal: ["#fff3cf", "#d9bb7a", "#8c6c36", "#33240f"], hp: ["#ff7a64", "#b52020", "#5a0a0a"], st: ["#ffd98a", "#d09a2e", "#6e4a0a"],
    aux: ["#e04a3a", "#701010"], ghost: "#fff0c8", shield: "#e2f0ff", hpH: 16, stH: 11,
    font: `"Trajan Pro","Palatino Linotype",Palatino,Georgia,serif`, panel: "rgba(14,12,8,.62)" },
  // H4: a carved stone arch with gold filigree (Baldur's Gate 3's portrait frames), HP as numbers in the bar.
  arch: { name: "Carved Arch", frame: "arch", cap: "round", nodes: "round", pips: "dots",
    metal: ["#ffe7a8", "#c9a35a", "#6b5330", "#1c1612"], hp: ["#e2584c", "#9a1c1c", "#4a0a0a"], st: ["#7fe0a0", "#2e8b57", "#0e4026"],
    aux: ["#c8303a", "#5a0a10"], ghost: "#e9d2a0", shield: "#cfe0f0", hpH: 20, stH: 12,
    font: `Georgia,"Times New Roman",serif`, panel: "rgba(20,17,15,.7)", stone: "#3a332d" },
  // H5: ink and gold, almost no frame (Black Myth: Wukong's brush-stroke minimalism), cowries for pips.
  ink: { name: "Ink and Gold", frame: "ink", cap: "brush", nodes: "ink", pips: "cowries",
    metal: ["#fff4d6", "#e8c77a", "#a8823a", "#140d08"], hp: ["#f04a3c", "#a8141c", "#4c0408"], st: ["#ffe08a", "#d6a636", "#6a4a10"],
    aux: ["#d02a30", "#5a0408"], ghost: "#fff2d0", shield: "#f0f4ff", hpH: 9, stH: 6,
    font: `"Hoefler Text",Georgia,serif`, panel: "rgba(8,6,5,.45)" },
};
export const SKIN_IDS = Object.keys(SKINS) as SkinId[];

const CX = 86, CY = 86; // portrait centre in the unit frame's viewBox
const pt = (r: number, deg: number) => [CX + r * Math.cos((deg * Math.PI) / 180), CY + r * Math.sin((deg * Math.PI) / 180)];

function defs(s: Skin, p: string) {
  const [hi, li, mid, dk] = s.metal;
  return `<defs>
    <linearGradient id="${p}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".28" stop-color="${li}"/>
      <stop offset=".6" stop-color="${mid}"/><stop offset="1" stop-color="${dk}"/></linearGradient>
    <linearGradient id="${p}mr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".25" stop-color="${li}"/>
      <stop offset=".5" stop-color="${mid}"/><stop offset=".72" stop-color="${li}"/><stop offset="1" stop-color="${dk}"/></linearGradient>
    <linearGradient id="${p}hp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.hp[0]}"/><stop offset=".38" stop-color="${s.hp[1]}"/><stop offset="1" stop-color="${s.hp[2]}"/></linearGradient>
    <linearGradient id="${p}st" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.st[0]}"/><stop offset=".4" stop-color="${s.st[1]}"/><stop offset="1" stop-color="${s.st[2]}"/></linearGradient>
    <linearGradient id="${p}aux" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.aux[0]}"/><stop offset="1" stop-color="${s.aux[1]}"/></linearGradient>
    <linearGradient id="${p}track" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050303"/><stop offset=".5" stop-color="#140c0a"/><stop offset="1" stop-color="#1e1410"/></linearGradient>
    <radialGradient id="${p}pbg" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#3a2216"/><stop offset="1" stop-color="#0c0604"/></radialGradient>
    <radialGradient id="${p}glowG" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#9dffb8"/><stop offset="1" stop-color="#0a5a24"/></radialGradient>
    <radialGradient id="${p}glowA" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#ffd36a"/><stop offset="1" stop-color="#7a4a06"/></radialGradient>
    <radialGradient id="${p}gem" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#d8ffe6"/><stop offset=".35" stop-color="#2fbf71"/><stop offset="1" stop-color="#063a1c"/></radialGradient>
    <filter id="${p}ds" x="-20%" y="-40%" width="140%" height="180%"><feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-color="#000" flood-opacity=".85"/></filter>
    <filter id="${p}tarnish" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 .1  0 0 0 0 .07  0 0 0 0 .03  0 0 0 -1.6 1.05" result="spots"/>
      <feComposite in="spots" in2="SourceGraphic" operator="in" result="s2"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="s2"/></feMerge></filter>
    <filter id="${p}brush" x="-5%" y="-60%" width="110%" height="220%">
      <feTurbulence type="fractalNoise" baseFrequency=".025 .3" numOctaves="2" seed="3"/>
      <feDisplacementMap in="SourceGraphic" scale="2.6" xChannelSelector="R" yChannelSelector="G"/></filter>
    <filter id="${p}glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="2.4" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>`;
}

/** A metal diamond (rotated square) centred at x, y with half-diagonal r; `inner` is drawn inside. */
const diamond = (x: number, y: number, r: number, fill: string, inner = "") =>
  `<g transform="translate(${x} ${y})"><path d="M0 ${-r}L${r} 0L0 ${r}L${-r} 0Z" fill="${fill}" stroke="#120a04" stroke-width="1"/>
   <path d="M0 ${-r + 3}L${r - 3} 0L0 ${r - 3}L${-r + 3} 0Z" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="1"/>${inner}</g>`;

/** One resource bar: frame, dark track, drain layer, fill (+ the shield band on health), clipped to the inner shape. */
function bar(s: Skin, id: "hp" | "st", x0: number, x1: number, y: number, h: number) {
  const hh = h / 2, dk = s.metal[3];
  let outer: string, inner: string, extra = "";
  if (s.cap === "spear") {
    outer = `M${x0} ${y - hh - 3.5}L${x1} ${y - hh - 3.5}L${x1 + 26} ${y}L${x1} ${y + hh + 3.5}L${x0} ${y + hh + 3.5}Z`;
    inner = `M${x0 + 2} ${y - hh}L${x1} ${y - hh}L${x1 + 17} ${y}L${x1} ${y + hh}L${x0 + 2} ${y + hh}Z`;
    extra = [30, 38].map((o) => `<path d="M${x1 + o} ${y - hh - 2}L${x1 + o + 8} ${y}L${x1 + o} ${y + hh + 2}" fill="none" stroke="url(#u-m)" stroke-width="2.6"/>`).join("");
  } else if (s.cap === "blade") {
    outer = `M${x0} ${y - hh - 2.5}L${x1} ${y - hh - 2.5}L${x1 + 40} ${y}L${x1} ${y + hh + 2.5}L${x0} ${y + hh + 2.5}Z`;
    inner = `M${x0 + 2} ${y - hh}L${x1} ${y - hh}L${x1 + 32} ${y}L${x1} ${y + hh}L${x0 + 2} ${y + hh}Z`;
  } else if (s.cap === "chamfer") {
    outer = `M${x0 + 6} ${y - hh - 3}L${x1 + 14} ${y - hh - 3}L${x1 + 4} ${y + hh + 3}L${x0 - 4} ${y + hh + 3}Z`;
    inner = `M${x0 + 7} ${y - hh}L${x1 + 9} ${y - hh}L${x1 + 1} ${y + hh}L${x0 - 1} ${y + hh}Z`;
    for (let i = 1; i < 10; i++) { const x = x0 + ((x1 - x0) * i) / 10 + 4; extra += `<path d="M${x + 2} ${y - hh}L${x - 2} ${y + hh}" stroke="#000" stroke-opacity=".45" stroke-width="1.2"/>`; }
  } else if (s.cap === "round") {
    const r = hh + 3;
    outer = `M${x0 + r} ${y - r}H${x1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y + r}H${x0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y - r}Z`;
    inner = `M${x0 + r} ${y - hh}H${x1 - r}A${hh} ${hh} 0 0 1 ${x1 - r} ${y + hh}H${x0 + r}A${hh} ${hh} 0 0 1 ${x0 + r} ${y - hh}Z`;
    extra = `<circle cx="${x1 + 6}" cy="${y}" r="4" fill="url(#u-m)" stroke="${dk}" stroke-width=".8"/>`;
  } else { // brush
    outer = "";
    inner = `M${x0 + 1} ${y - hh}L${x1 + 8} ${y - hh}L${x1 + 16} ${y}L${x1 + 6} ${y + hh}L${x0 - 2} ${y + hh}Z`;
  }
  const W = x1 + 40 - x0;
  const brush = s.cap === "brush" ? ` filter="url(#u-brush)"` : "";
  const fill = `url(#u-${id})`;
  let socket = "";
  if (s.cap === "blade" || s.cap === "round") {
    const cx = x0 - 9;
    socket = `<circle cx="${cx}" cy="${y}" r="${hh + 5}" fill="url(#u-m)" stroke="${dk}" stroke-width="1"/><circle cx="${cx}" cy="${y}" r="${hh + 1.5}" fill="#0b0806"/><circle cx="${cx}" cy="${y}" r="${Math.max(2, hh - 2.5)}" fill="${fill}"/>`;
  } else if (s.cap !== "brush") {
    socket = diamond(x0 - 10, y, hh + 8, "url(#u-m)", `<path d="M0 ${-hh - 3}L${hh + 3} 0L0 ${hh + 3}L${-hh - 3} 0Z" fill="#0b0806"/><path d="M0 -4L4 0L0 4L-4 0Z" fill="${fill}"/>`);
  } else socket = `<path d="M${x0 - 14} ${y}l6 -5l6 5l-6 5z" fill="url(#u-m)"/>`;
  const shield = id === "hp" ? `<rect class="u-f" id="u-sh" x="${x0}" y="${y - hh}" width="${W}" height="${Math.max(3, h * 0.24)}" fill="${s.shield}" opacity=".85"/>` : "";
  const num = id === "hp" && s.cap === "round" ? `<text id="u-hpn" x="${(x0 + x1) / 2}" y="${y + 4.5}" text-anchor="middle" font-size="13" font-weight="700" fill="#fff4e0" stroke="#000" stroke-width="2.4" paint-order="stroke">100 / 100</text>` : "";
  return `<g class="u-bar">
    <clipPath id="u-c-${id}"><path d="${inner}"/></clipPath>
    ${outer ? `<path d="${outer}" fill="url(#u-m)" stroke="${dk}" stroke-width="1.1" filter="url(#u-ds)"/>` : ""}
    <path d="${inner}" fill="url(#u-track)"${s.cap === "brush" ? ` opacity=".8"${brush}` : ""}/>
    <g clip-path="url(#u-c-${id})"${brush}>
      <rect class="u-g" id="u-${id}-g" x="${x0}" y="${y - hh}" width="${W}" height="${h}" fill="${s.ghost}" opacity=".8"/>
      <rect class="u-f" id="u-${id}-f" x="${x0}" y="${y - hh}" width="${W}" height="${h}" fill="${fill}"/>
      <rect x="${x0}" y="${y - hh + 1}" width="${W}" height="${Math.max(1, h * 0.14)}" fill="#fff" opacity=".22"/>
      <rect x="${x0}" y="${y + hh - 2}" width="${W}" height="2" fill="#000" opacity=".35"/>${shield}</g>
    ${s.cap === "brush" ? "" : `<path d="${inner}" fill="none" stroke="#000" stroke-opacity=".8" stroke-width="1.4"/>`}${extra}${socket}${num}</g>`;
}

function pips(s: Skin, x0: number, x1: number, y: number) {
  const m = s.metal;
  if (s.pips === "sockets") return [0, 1, 2].map((i) => `<g transform="translate(${x0 + 8 + i * 24} ${y})"><circle r="7.5" fill="url(#u-m)" stroke="${m[3]}"/><circle r="5" fill="#0b0c0d"/>
    <circle r="3.6" fill="url(#u-aux)" filter="url(#u-glow)" opacity="${i < 2 ? 1 : 0.12}"/></g>`).join("");
  if (s.pips === "cowries") return [0, 1, 2, 3].map((i) => `<g transform="translate(${x0 + 6 + i * 20} ${y}) rotate(90)"><ellipse rx="6.4" ry="4.4" fill="${i < 3 ? "#f3e6c8" : "#3a3028"}" stroke="#140d08" stroke-width=".9"/>
    <path d="M-4.4 0h8.8" stroke="#140d08" stroke-width="1.1"/></g>`).join("");
  let dots = "";
  const n = s.pips === "ticks" ? 11 : 6;
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * i) / (n - 1);
    dots += s.pips === "ticks" ? `<path d="M${x} ${y - 3}v6" stroke="${m[1]}" stroke-width="1.2" opacity=".8"/>` : `<circle cx="${x}" cy="${y}" r="${i % (n - 1) ? 2.1 : 2.8}" fill="${m[1]}" stroke="${m[3]}" stroke-width=".6"/>`;
  }
  return `<path d="M${x0} ${y}H${x1}" stroke="url(#u-m)" stroke-width=".9" opacity=".75"/>${dots}`;
}

/**
 * The status frame (owner, 15 Dec: "Move the profile section to the center of the screen, remove the avatar container
 * ... reduce the overall size"): health, stamina, the pips and the village bar, no portrait. Phase 4 (owner: the health
 * bar "at the top centre, horizontal", like the shooter reference): top centre, Souls just under it.
 */
function unitFrame(s: Skin) {
  const ink = s.frame === "ink";
  const x0 = 24;
  const hpY = 14, stY = hpY + s.hpH / 2 + s.stH / 2 + 12, pipY = stY + s.stH / 2 + 11, auxY = pipY + 18;
  const ax = x0 + 150;
  const aux = `<g>${ink ? `<circle cx="${ax - 16}" cy="${auxY}" r="8" fill="url(#u-aux)" filter="url(#u-brush)"/>`
    : diamond(ax - 16, auxY, 13, "url(#u-m)", `<path d="M0 -9L9 0L0 9L-9 0Z" fill="url(#u-aux)"/><path d="M0 -9L9 0L0 0Z" fill="#fff" opacity=".18"/>`)}
    <clipPath id="u-c-aux"><rect x="${ax}" y="${auxY - 3.5}" width="140" height="7" rx="1"/></clipPath>
    <rect x="${ax - 1.5}" y="${auxY - 5}" width="143" height="10" rx="2" fill="#0a0605" stroke="url(#u-m)" stroke-width="1.3"${ink ? ` filter="url(#u-brush)"` : ""}/>
    <g clip-path="url(#u-c-aux)"><rect class="u-f" id="u-aux-f" x="${ax}" y="${auxY - 3.5}" width="140" height="7" fill="url(#u-aux)"/></g>
    <text x="${ax + 150}" y="${auxY + 4}" font-size="10" letter-spacing="2" fill="${s.metal[1]}" opacity=".9">VILLAGE</text></g>`;
  return `<svg class="uf" viewBox="0 0 400 ${auxY + 14}" xmlns="http://www.w3.org/2000/svg">${defs(s, "u-")}
    ${bar(s, "hp", x0, 350, hpY, s.hpH)}
    ${bar(s, "st", x0, 310, stY, s.stH)}
    ${pips(s, x0 + 6, 130, pipY)}${aux}</svg>`;
}

const CSS = /* css */ `
#hud{position:fixed;inset:0;pointer-events:none;color:#f3e9d6;font:500 14px/1.3 var(--font);text-shadow:0 1px 2px #000d;user-select:none;
  --m0:#fff;--m1:#e2b866;--m2:#9a6a2a;--m3:#3e2610;--panel:rgba(16,10,6,.6)}
#hud .tl{position:absolute;left:50%;top:8px;transform:translateX(-50%);width:clamp(260px,24vw,360px)}
#hud .uf{width:100%;height:auto;overflow:visible;display:block}
#hud .u-f,#hud .u-g{transform-box:fill-box;transform-origin:left center}
#hud .u-f{transition:transform .18s ease-out}
#hud .u-g{transition:transform .7s ease-in .45s}
#hud.hit .uf{animation:u-shake .28s linear}
#hud.hit #u-hp-f{animation:u-flash .3s ease-out}
#hud.low .uf{animation:u-low 1s ease-in-out infinite}
@keyframes u-shake{0%,100%{transform:translate(0,0)}25%{transform:translate(-2px,1px)}50%{transform:translate(2px,-1px)}75%{transform:translate(-1px,0)}}
@keyframes u-flash{0%{filter:brightness(2.6) saturate(.5)}100%{filter:none}}
@keyframes u-low{0%,100%{filter:drop-shadow(0 0 0 #f000)}50%{filter:drop-shadow(0 0 8px #e0202a)}}
#hud .souls{position:absolute;top:calc(12px + clamp(260px,24vw,360px) * 0.225);left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:4px 26px;
  background:linear-gradient(90deg,transparent,var(--panel) 22%,var(--panel) 78%,transparent)}
#hud .souls:before,#hud .souls:after{content:"";position:absolute;left:8%;right:8%;height:1px;background:linear-gradient(90deg,transparent,var(--m1),transparent)}
#hud .souls:before{top:0}#hud .souls:after{bottom:0}
#hud .souls b{font-weight:700;font-size:21px;line-height:1;color:#fff3dc}
#hud .souls small{letter-spacing:.2em;text-transform:uppercase;font-size:10px;color:var(--m1)}
#hud .cross{position:absolute;left:50%;top:50%;width:22px;height:22px;transform:translate(-50%,-50%)}
#hud .cross i{position:absolute;background:#f6efe2;box-shadow:0 0 2px #000,0 0 1px #000}
#hud .cross i:nth-child(1){left:10px;top:0;width:2px;height:6px}#hud .cross i:nth-child(2){left:10px;bottom:0;width:2px;height:6px}
#hud .cross i:nth-child(3){top:10px;left:0;height:2px;width:6px}#hud .cross i:nth-child(4){top:10px;right:0;height:2px;width:6px}
#hud .hit{position:absolute;left:50%;top:50%;width:34px;height:34px;transform:translate(-50%,-50%) rotate(45deg);opacity:0}
#hud .hit.on{opacity:1}
#hud .hit i{position:absolute;background:#fff;width:2px;height:9px;box-shadow:0 0 3px #000}
#hud .hit i:nth-child(1){left:16px;top:0}#hud .hit i:nth-child(2){left:16px;bottom:0}#hud .hit i:nth-child(3){top:12px;left:4px;transform:rotate(90deg)}#hud .hit i:nth-child(4){top:12px;right:4px;transform:rotate(90deg)}
#hud .dmg{position:absolute;font-weight:700;font-size:18px;color:#ffd79a;-webkit-text-stroke:.6px #2a0a00}
#hud .tr{position:absolute;right:20px;top:14px;display:flex;flex-direction:column;align-items:flex-end;gap:10px}
#hud .mini{position:relative;width:128px;height:128px}
#hud .mini canvas{position:absolute;inset:0;width:128px;height:128px;background:rgba(12,8,6,.62)}
#hud .feed{display:flex;flex-direction:column;gap:3px;align-items:flex-end}
#hud .feed div{padding:3px 10px 3px 22px;font-size:12px;background:linear-gradient(90deg,transparent,var(--panel));border-right:2px solid var(--m1)}
#hud .feed b{color:#d26bff}
#hud .br{position:absolute;right:30px;bottom:24px;text-align:right}
#hud .ammo{font-weight:700;font-size:42px;line-height:1;color:#fff3dc}#hud .ammo small{font-size:18px;opacity:.65;margin-left:4px}
#hud .rule{height:1px;margin:6px 4px 5px auto;width:190px;background:linear-gradient(90deg,transparent,var(--m1));position:relative}
#hud .rule:after{content:"";position:absolute;right:-4px;top:-4px;width:8px;height:8px;transform:rotate(45deg);background:var(--m1);border:1px solid #0008}
#hud .weap{font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:var(--m1)}
#hud .slots{display:flex;gap:8px;justify-content:flex-end;margin-top:9px}
#hud .slots div{display:flex;align-items:center;gap:6px;padding:3px 10px 3px 4px;font-size:11px;background:var(--panel);border:1px solid color-mix(in srgb,var(--m1) 35%,transparent)}
#hud .slots div.on{border-color:var(--m1);color:#fff3dc}
#hud kbd{display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 5px;font:700 12px/1 system-ui;color:#1a0f06;text-shadow:none;
  background:linear-gradient(180deg,var(--m0),var(--m1) 40%,var(--m2));border:1px solid var(--m3);border-radius:3px;box-shadow:0 2px 0 var(--m3),inset 0 1px 0 #fff8}
#hud .prompts{position:absolute;left:50%;bottom:150px;transform:translateX(-50%);display:flex;gap:12px;pointer-events:auto}
#hud .chip{display:flex;align-items:center;gap:9px;padding:6px 14px 6px 6px;cursor:pointer;background:linear-gradient(180deg,rgba(28,18,12,.78),rgba(10,6,4,.78));
  border:1px solid color-mix(in srgb,var(--m1) 60%,transparent);box-shadow:inset 0 0 0 1px #0008,0 2px 6px #0009}
#hud .chip kbd{min-width:26px;height:26px;font-size:13px}
#hud .chip.hold kbd{background:conic-gradient(var(--m1) 0 62%,#3a2a1c 62% 100%);color:#fff;text-shadow:0 1px 1px #000}
#hud .chip span{font-weight:600;letter-spacing:.04em}
#hud .sub{position:absolute;left:50%;bottom:76px;transform:translateX(-50%);text-align:center;max-width:780px;width:max-content}
#hud .sub small{display:block;font:700 11px/1 var(--font);letter-spacing:.26em;text-transform:uppercase;color:var(--m1);margin-bottom:6px}
#hud .sub p{margin:0;font:500 21px/1.35 system-ui,"Segoe UI",sans-serif;background:rgba(0,0,0,.55);padding:6px 14px}
#hud .toast{position:absolute;left:50%;top:94px;transform:translateX(-50%);padding:10px 48px;text-align:center;width:max-content;
  background:linear-gradient(90deg,transparent,var(--panel) 18%,var(--panel) 82%,transparent)}
#hud .toast:before,#hud .toast:after{content:"";position:absolute;left:6%;right:6%;height:1px;background:linear-gradient(90deg,transparent,var(--m1),transparent)}
#hud .toast:before{top:0}#hud .toast:after{bottom:0}
#hud .toast b{display:block;font-weight:700;font-size:20px;letter-spacing:.06em;color:#fff3dc}#hud .toast small{color:var(--m1);opacity:.95}
#hud .ebar{position:absolute;transform:translate(-50%,-100%);display:flex;align-items:center}
#hud .ebar i{width:11px;height:11px;transform:rotate(45deg);background:#140a06;border:1.5px solid var(--m1);margin-right:-4px;z-index:1}
#hud .ebar u{display:block;width:84px;height:6px;background:#0c0605;border:1px solid var(--m1);position:relative;overflow:hidden}
#hud .ebar u:after{content:"";position:absolute;left:0;top:0;bottom:0;width:var(--hp);background:linear-gradient(#ff5a4a,#a8101a)}
#hud .ebar s{width:0;height:0;border:5px solid transparent;border-left:7px solid var(--m1);margin-left:1px}
#hud #u-aux-f{filter:hue-rotate(var(--vhue,0deg)) saturate(var(--vsat,1))}
#hud .slots .thr b{color:#ffcf7a;font-size:13px}#hud .slots .cd{opacity:.45}#hud .slots .live{border-color:#ff5a3a;color:#ffd0c0;box-shadow:0 0 10px #ff3a1a66}
#hud .sub.fake p{color:#e8d8ff;text-shadow:0 0 6px #9a4aff,0 1px 2px #000;animation:h-glitch .18s steps(2) infinite}
#hud .sub.fake small{color:#c59aff}
@keyframes h-glitch{0%{transform:translateX(0)}50%{transform:translateX(1px) skewX(-2deg)}100%{transform:translateX(-1px)}}
#hud .cards[hidden]{display:none}
#hud .cards{display:block;margin:0;width:max-content;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:auto;text-align:center;
  padding:18px 22px 16px;background:radial-gradient(ellipse at 50% 0,rgba(40,26,14,.94),rgba(10,7,5,.94));border:1px solid var(--m1);
  box-shadow:0 0 0 1px #0009,inset 0 0 0 1px #0008,0 14px 50px #000c;max-width:min(1180px,96vw)}
#hud .cards h2{margin:0 0 2px;font:700 22px/1.2 var(--font);letter-spacing:.12em;text-transform:uppercase;color:#fff3dc}
#hud .cards .cs{margin:0 0 14px;color:var(--m1);font-size:13px}
#hud .cards .row{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
#hud .card{position:relative;width:200px;padding:12px 12px 10px;text-align:left;cursor:pointer;background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(0,0,0,.25));
  border:1px solid color-mix(in srgb,var(--c,#d9bb7a) 70%,transparent);box-shadow:inset 0 0 18px color-mix(in srgb,var(--c,#d9bb7a) 18%,transparent)}
#hud .card:hover{transform:translateY(-2px)}
#hud .card.off{opacity:.42;filter:grayscale(.6)}
#hud .card kbd{position:absolute;right:8px;top:8px}
#hud .card b{display:block;font:700 17px/1.15 var(--font);color:var(--c,#fff3dc);letter-spacing:.04em;padding-right:30px}
#hud .card i{display:block;font-style:normal;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#d9c8a8;margin:2px 0 7px}
#hud .card p{margin:6px 0 0;font:500 12.5px/1.35 system-ui,"Segoe UI",sans-serif;color:#efe4cf}
#hud .card .st{display:grid;grid-template-columns:auto 1fr;gap:2px 8px;font-size:11px;margin-top:4px;color:#d9c8a8}
#hud .card .st u{display:block;height:6px;margin-top:4px;background:linear-gradient(90deg,var(--c,#d9bb7a) var(--v),#2a1d12 var(--v));text-decoration:none}
#hud .card .cost{position:absolute;right:10px;bottom:8px;font-weight:700;color:#ffcf7a}
#hud .cards .foot{margin-top:12px;font-size:12px;color:#bfae90}
/* The guard carousel (Phase 4): one guard at a time, alive on a turntable, its numbers and moves beside it. */
#hud .car[hidden]{display:none}
/* The panel is open where the turntable is: the guard is drawn on the game's canvas, under the HUD. */
#hud .car{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);pointer-events:auto;width:min(860px,94vw);text-align:left}
#hud .car .hd,#hud .car .info,#hud .car .ft{background:radial-gradient(ellipse at 30% 0,rgba(40,26,14,.95),rgba(10,7,5,.95));border:1px solid var(--m1);box-shadow:0 10px 40px #000a}
#hud .car .hd{padding:12px 16px 10px;margin-bottom:10px}#hud .car .info{padding:14px 16px}#hud .car .ft{padding:8px 12px 10px;margin-top:10px}
#hud .car h2{margin:0;font:700 21px/1.2 var(--font);letter-spacing:.12em;text-transform:uppercase;color:#fff3dc;text-align:center}
#hud .car .cs{margin:2px 0 0;color:var(--m1);font-size:13px;text-align:center}
#hud .car .body{display:grid;grid-template-columns:36px 300px 1fr 36px;gap:14px;align-items:stretch}
#hud .car .ar{display:grid;place-items:center;font-size:26px;color:var(--m1);cursor:pointer;border:1px solid #8c6c3666;background:rgba(0,0,0,.25)}
#hud .car .ar:hover{color:#fff3dc;border-color:var(--m1)}
#hud .car .view{position:relative;height:min(320px,44vh);border:1px solid color-mix(in srgb,var(--c) 70%,transparent);box-shadow:0 10px 40px #000a;
  background:radial-gradient(ellipse at 50% 88%,color-mix(in srgb,var(--c) 26%,#0000),#0000 55%)}
#hud .car .view .ped{position:absolute;left:18%;right:18%;bottom:16px;height:18px;border-radius:50%;background:radial-gradient(ellipse,color-mix(in srgb,var(--c) 55%,#0000),#0000 70%)}
#hud .car .info b{display:block;font:700 26px/1.1 var(--font);color:var(--c);letter-spacing:.04em}
#hud .car .info i{display:block;font-style:normal;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#d9c8a8;margin:3px 0 10px}
#hud .car .info .st{display:grid;grid-template-columns:96px 1fr;gap:5px 10px;font-size:12px;color:#d9c8a8;margin-bottom:10px}
#hud .car .info .st u{display:block;height:8px;margin-top:4px;background:linear-gradient(90deg,var(--c) var(--v),#2a1d12 var(--v));text-decoration:none}
#hud .car .info p{margin:0 0 10px;font:500 14px/1.45 system-ui,"Segoe UI",sans-serif;color:#efe4cf}
#hud .car .info .cost{font-weight:700;color:#ffcf7a;font-size:16px}
#hud .car .info .why{margin-top:8px;padding:7px 10px;border-left:2px solid #e0a070;background:rgba(224,160,112,.08);color:#f0c8a0;font-size:13px}
#hud .car .info .go{margin-top:10px;display:inline-flex;gap:8px;align-items:center;padding:7px 14px;border:1px solid var(--c);color:#fff3dc;cursor:pointer;font-weight:700;letter-spacing:.08em}
#hud .car .info .go.off{opacity:.4;cursor:default}
#hud .car .dots{display:flex;gap:8px;justify-content:center;margin-top:2px}
#hud .car .dots span{width:8px;height:8px;transform:rotate(45deg);border:1px solid var(--m1);cursor:pointer}
#hud .car .dots span.on{background:var(--m1)}
#hud .car .foot{margin-top:10px;font-size:12px;color:#bfae90;text-align:center}
`;

export interface Marker { yaw: number; icon: string; color?: string }

export function createHud(skinId: SkinId = "ori") {
  if (!document.getElementById("hud-css")) { const s = document.createElement("style"); s.id = "hud-css"; s.textContent = CSS; document.head.appendChild(s); }
  const el = document.createElement("div");
  el.id = "hud";
  el.innerHTML = `
    <div class="tl" id="h-uf"></div>
    <div class="souls"><b id="h-souls">0 / 0</b><small>Souls safe</small></div>
    <div class="cross"><i></i><i></i><i></i><i></i></div>
    <div class="hit" id="h-hit"><i></i><i></i><i></i><i></i></div>
    <div class="tr"><div class="mini"><canvas id="h-mini" width="256" height="256"></canvas></div><div class="feed" id="h-feed"></div></div>
    <div class="br"><div class="ammo" id="h-ammo">0<small>/ 0</small></div><div class="rule"></div><div class="weap" id="h-weap"></div>
      <div class="slots"><div class="on"><kbd>LMB</kbd>Machine gun</div><div><kbd id="h-mkey">F</kbd>Dagger</div></div>
      <div class="slots"><div class="thr"><b>✦</b><span id="h-thread">0</span>&nbsp;Thread</div><div id="h-threat"><kbd id="h-tkey">T</kbd><span>Threat Sense</span></div></div></div>
    <div class="cards" id="h-cards" hidden></div>
    <div class="car" id="h-car" hidden></div>
    <div class="prompts" id="h-prompts"></div>
    <div class="sub" id="h-sub" hidden><small></small><p></p></div>
    <div class="toast" id="h-toast" hidden><b></b><small></small></div>
    <div id="h-enemies"></div>`;
  document.body.appendChild(el);
  const $ = (id: string) => el.querySelector<HTMLElement>(`#${id}`)!;
  const q = (id: string) => el.querySelector<SVGElement>(`#${id}`);
  const st = { hp: 100, shield: 0, stamina: 1, village: 0.5, nodes: [true, true] };
  let hitT = 0;

  const scaleX = (id: string, f: number) => { const e = q(id); if (e) e.style.transform = `scaleX(${Math.max(0, Math.min(1, f))})`; };
  const paint = () => {
    scaleX("u-hp-f", st.hp / 100); scaleX("u-hp-g", st.hp / 100); scaleX("u-sh", st.shield / 100);
    scaleX("u-st-f", st.stamina); scaleX("u-st-g", st.stamina); scaleX("u-aux-f", st.village);
    const n = q("u-hpn"); if (n) n.textContent = `${Math.round(st.hp)} / 100`;
    st.nodes.forEach((on, i) => { const e = q(`u-node${i}`); if (e) e.style.opacity = on ? "1" : ".15"; });
    el.classList.toggle("low", st.hp < 25);
  };
  const setSkin = (id: SkinId) => {
    const s = SKINS[id];
    el.style.setProperty("--font", s.font);
    s.metal.forEach((c, i) => el.style.setProperty(`--m${i}`, c));
    el.style.setProperty("--panel", s.panel);
    el.dataset.skin = id;
    $("h-uf").innerHTML = unitFrame(s);
    paint();
  };
  setSkin(skinId);

  const mini = $("h-mini") as HTMLCanvasElement;
  const drawMini = (x: number, z: number, yaw: number, knots: Record<string, string> = {}) => {
    const g = mini.getContext("2d")!, S = mini.width, k = S / 2 / 150; // 150 m radius shown
    g.clearRect(0, 0, S, S);
    g.save();
    g.translate(S / 2, S / 2);
    g.rotate(-yaw);
    g.translate(-x * k, -z * k);
    const at = (id: string) => id === "acacia" ? [0, 0] : id === "well" ? layout.deepWell : layout.buildings.find((b) => b.id === id)?.pos ?? [0, 0];
    g.lineWidth = 3; g.strokeStyle = "rgba(242,180,80,.8)";
    // One rope from the tree to each house, and the tree to the Well (src/game/route.ts).
    g.beginPath(); { const [tx, tz] = at("acacia"); for (const id of starRoute()) if (id !== "acacia") { const [px, pz] = at(id); g.moveTo(tx * k, tz * k); g.lineTo(px * k, pz * k); } } g.stroke();
    for (const b of layout.buildings) {
      g.fillStyle = knots[b.id] ?? "#8a8076"; g.beginPath(); g.arc(b.pos[0] * k, b.pos[1] * k, b.type === "royal" ? 7 : 5, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = "#7ab8ff"; g.beginPath(); g.arc(layout.deepWell[0] * k, layout.deepWell[1] * k, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#c9b48a"; g.beginPath(); g.arc(0, 0, 8, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillStyle = "#fff3dc"; g.beginPath(); g.moveTo(S / 2, S / 2 - 12); g.lineTo(S / 2 + 8, S / 2 + 8); g.lineTo(S / 2, S / 2 + 3); g.lineTo(S / 2 - 8, S / 2 + 8); g.fill();
  };

  return {
    el,
    setSkin,
    setSouls(safe: number, total: number) { $("h-souls").textContent = `${safe} / ${total}`; },
    /** The plaque under the compass: any value and label (Phase 1 shows Thread until souls arrive in Phase 2). */
    setPlaque(value: string, label: string) { $("h-souls").textContent = value; el.querySelector<HTMLElement>(".souls small")!.textContent = label; },
    setMeleeKey(k: string) { $("h-mkey").textContent = k; },
    setThread(n: number) { $("h-thread").textContent = `${n}`; },
    /** Threat Sense chip: "on" while it lasts, "cool" while it recharges (with seconds), else ready. */
    setThreat(mode: "ready" | "on" | "cool", key: string, secs = 0) {
      const c = $("h-threat"); c.className = mode === "on" ? "live" : mode === "cool" ? "cd" : "";
      $("h-tkey").textContent = key; c.querySelector("span")!.textContent = mode === "cool" ? `Threat Sense ${Math.ceil(secs)}s` : "Threat Sense";
    },
    /**
     * Picker cards (guards, Mother's Lessons): number keys or a click pick one. Returns nothing; onPick gets the index.
     * Each card: name, a line under it, body text, optional stats (label, 1..5), cost, colour, disabled.
     */
    cards(title: string | null, sub = "", list: Array<{ name: string; tag: string; text: string; stats?: Array<[string, number]>; cost?: string; color?: string; off?: boolean }> = [], foot = "", onPick?: (i: number) => void) {
      const c = $("h-cards");
      c.hidden = !title;
      if (!title) { c.innerHTML = ""; return; }
      c.innerHTML = `<h2>${title}</h2><div class="cs">${sub}</div><div class="row">${list.map((k, i) => `<div class="card${k.off ? " off" : ""}" data-i="${i}" style="--c:${k.color ?? "#d9bb7a"}">
        <kbd>${i + 1}</kbd><b>${k.name}</b><i>${k.tag}</i>${k.stats ? `<div class="st">${k.stats.map(([l, v]) => `<span>${l}</span><u style="--v:${v * 20}%"></u>`).join("")}</div>` : ""}
        <p>${k.text}</p>${k.cost ? `<span class="cost">${k.cost}</span>` : ""}</div>`).join("")}</div>${foot ? `<div class="foot">${foot}</div>` : ""}`;
      if (onPick) c.querySelectorAll<HTMLElement>(".card").forEach((e) => e.addEventListener("click", () => onPick(Number(e.dataset.i))));
    },
    /**
     * The guard carousel: one card at a time with a turntable (#h-car-view, where the game draws the guard). null hides.
     * onGo: summon the shown one; onMove: browse by n (-1, +1) or to an index (to).
     */
    carousel(o: { title: string; sub: string; at: number; foot: string; items: Array<{ name: string; tag: string; text: string; stats: Array<[string, number]>; cost: string; color: string; why?: string; go: string }>;
      onGo: () => void; onMove: (n: number, to?: number) => void } | null) {
      const c = $("h-car");
      c.hidden = !o;
      if (!o) { c.innerHTML = ""; return; }
      const k = o.items[o.at];
      c.style.setProperty("--c", k.color);
      c.innerHTML = `<div class="hd"><h2>${o.title}</h2><div class="cs">${o.sub}</div></div><div class="body"><div class="ar" data-m="-1">‹</div>
        <div class="view" id="h-car-view"><div class="ped"></div></div>
        <div class="info"><b>${k.name}</b><i>${k.tag}</i><div class="st">${k.stats.map(([l, v]) => `<span>${l}</span><u style="--v:${v * 20}%"></u>`).join("")}</div>
          <p>${k.text}</p><span class="cost">${k.cost}</span>${k.why ? `<div class="why">${k.why}</div>` : ""}<div><span class="go${k.why ? " off" : ""}">${k.go}</span></div></div>
        <div class="ar" data-m="1">›</div></div>
        <div class="ft"><div class="dots">${o.items.map((_, i) => `<span data-i="${i}" class="${i === o.at ? "on" : ""}"></span>`).join("")}</div><div class="foot">${o.foot}</div></div>`;
      c.querySelectorAll<HTMLElement>(".ar").forEach((a) => a.addEventListener("click", () => o.onMove(Number(a.dataset.m))));
      c.querySelectorAll<HTMLElement>(".dots span").forEach((d) => d.addEventListener("click", () => o.onMove(0, Number(d.dataset.i))));
      c.querySelector<HTMLElement>(".go")?.addEventListener("click", () => o.onGo());
    },
    /** Where the carousel's turntable is on screen (CSS px), or null when it is closed. */
    carouselView(): DOMRect | null { const v = document.getElementById("h-car-view"); return v && !$("h-car").hidden ? v.getBoundingClientRect() : null; },
    show(on: boolean) { el.style.display = on ? "" : "none"; },
    /** The village's strength, 0..1: the compact charge bar under the stamina. */
    setVillage(v: number) {
      st.village = v; paint();
      // Weak: cold violet-grey; strong: gold (BRIEF §5, a small meter with a colour shift).
      el.style.setProperty("--vhue", `${Math.round(v * 40 - (1 - v) * 95)}deg`); el.style.setProperty("--vsat", `${(0.55 + 0.6 * v).toFixed(2)}`);
    },
    /** Health and shield, 0..100. A drop flashes the bar and shakes the portrait; the pale drain layer catches up later. */
    setHealth(hp: number, shield: number) {
      if (hp < st.hp - 0.5) { el.classList.remove("hit"); void el.offsetWidth; el.classList.add("hit"); hitT = performance.now(); }
      st.hp = hp; st.shield = shield; paint();
    },
    /** Sprint stamina, 0..1. */
    setStamina(f: number) { st.stamina = f; paint(); },
    /** The two status nodes on the portrait, lit or dim (e.g. Griot is near; the Keeper's ward is up). */
    setNodes(a: boolean, b: boolean) { st.nodes = [a, b]; paint(); },
    setAmmo(mag: number, reserve: number, weapon: string) { $("h-ammo").innerHTML = `${mag}<small>/ ${reserve}</small>`; $("h-weap").textContent = weapon; },
    /** Compass at heading yaw (radians, 0 = north, clockwise) with markers at bearings. */
    minimap: drawMini,
    /** Contextual prompts: [key, label, hold?]. Clicking a chip does the same as the key. */
    prompts(list: Array<[string, string, boolean?]>, onClick?: (key: string) => void) {
      const p = $("h-prompts");
      p.innerHTML = list.map(([k, l, h]) => `<div class="chip${h ? " hold" : ""}" data-k="${k}"><kbd>${k}</kbd><span>${l}</span></div>`).join("");
      if (onClick) p.querySelectorAll<HTMLElement>(".chip").forEach((c) => c.addEventListener("click", () => onClick(c.dataset.k!)));
    },
    subtitle(name: string | null, line = "", fake = false) {
      const s = $("h-sub");
      s.hidden = !name; s.classList.toggle("fake", fake);
      if (name) { s.querySelector("small")!.textContent = name; s.querySelector("p")!.textContent = line; }
    },
    toast(title: string | null, sub = "") {
      const t = $("h-toast");
      const fresh = !!title && (t.hidden || t.querySelector("b")!.textContent !== title);
      t.hidden = !title;
      if (title) { t.querySelector("b")!.textContent = title; t.querySelector("small")!.textContent = sub; }
      if (fresh) { t.style.animation = "none"; void t.offsetWidth; t.style.animation = ""; } // each new toast slides in again
    },
    feed(lines: string[]) { $("h-feed").innerHTML = lines.map((l) => `<div>${l}</div>`).join(""); },
    hitMarker(on: boolean) { $("h-hit").classList.toggle("on", on); },
    damageNumber(x: number, y: number, n: number) {
      const d = document.createElement("div"); d.className = "dmg"; d.style.left = `${x}px`; d.style.top = `${y}px`; d.textContent = `${n}`;
      el.appendChild(d);
      return d;
    },
    /** Small health bars over enemies (IFE style), at screen points in px, hp 0..1. */
    enemies(list: Array<{ x: number; y: number; hp: number }>) {
      $("h-enemies").innerHTML = list.map((e) => `<div class="ebar" style="left:${e.x}px;top:${e.y}px;--hp:${Math.round(e.hp * 100)}%"><i></i><u></u><s></s></div>`).join("");
    },
    /** Per frame: ends the hit shake once it has played. */
    update() { if (hitT && performance.now() - hitT > 320) { el.classList.remove("hit"); hitT = 0; } },
    dispose() { el.remove(); },
  };
}
export type Hud = ReturnType<typeof createHud>;
