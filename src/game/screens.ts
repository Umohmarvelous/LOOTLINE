// The screens (BRIEF §12b), rebuilt fresh in the look of the owner's HUD pick, H3 "Herald's Shield": aged gold and
// bronze frames, an emerald gem, chamfered corners, Trajan-like capitals, warm dark glass. Same flow as the old game
// (boot → menu → PLAY → mode → play; settings, pause, results), a different look. Plain DOM; no assets but the portrait.
//   Boot: honest load bar (every file the loaders fetch), then "Click to begin" (starts the sound).
//   Menu: Ajire on show in the village (the 3D camera frames him), PLAY → mode select; Loadout, Profile, How to play,
//         Settings, Credits. Pause, Results, a small error card. Solo only: no store, no accounts, nothing to buy.
import { ACTION_LABELS, keyName, type Action, type Input } from "./input";
import { ACHIEVEMENTS, levelOf, saveProfile, saveSettings, type Profile, type Settings } from "./settings";
import { LENS_PRESETS } from "./lens";

export type Mode = "reclaim" | "daily" | "endless";
export interface RunResult { win: boolean; time: number; kills: number; stretches: number; total: number; integrity: number; xp: number; thread: number; reason: string; waves?: number; echo?: string;
  souls?: number; soulsTotal?: number; sealed?: number; houses?: number; guards?: number }

const CSS = `
:root{--g0:#fff3cf;--g1:#d9bb7a;--g2:#8c6c36;--g3:#33240f;--em:#2fd28a;--em2:#0c5a3a;--ink:#f3e8d2;--dim:#b9a98a;--glass:rgba(14,11,7,.78);
  --serif:"Trajan Pro","Cinzel","Palatino Linotype",Palatino,Georgia,serif;--body:"Palatino Linotype",Palatino,Georgia,serif}
.scr{position:fixed;inset:0;z-index:20;color:var(--ink);font-family:var(--body);display:none}
.scr.on{display:block}
.scr button{font-family:var(--serif)}
.frame{position:relative;background:linear-gradient(180deg,rgba(30,22,12,.92),rgba(12,9,6,.94));border:1px solid var(--g2);
  clip-path:polygon(14px 0,calc(100% - 14px) 0,100% 14px,100% calc(100% - 14px),calc(100% - 14px) 100%,14px 100%,0 calc(100% - 14px),0 14px);
  box-shadow:inset 0 0 0 1px rgba(255,236,190,.08),inset 0 0 40px rgba(0,0,0,.6)}
.frame:before{content:"";position:absolute;inset:5px;border:1px solid rgba(217,187,122,.35);pointer-events:none;
  clip-path:polygon(10px 0,calc(100% - 10px) 0,100% 10px,100% calc(100% - 10px),calc(100% - 10px) 100%,10px 100%,0 calc(100% - 10px),0 10px)}
.gem{display:inline-block;width:12px;height:12px;transform:rotate(45deg);background:radial-gradient(circle at 35% 30%,#b8ffd9,var(--em) 45%,var(--em2));
  box-shadow:0 0 10px rgba(47,210,138,.7);border:1px solid var(--g1)}
.gold{background:linear-gradient(180deg,var(--g0),var(--g1) 45%,var(--g2));-webkit-background-clip:text;background-clip:text;color:transparent}
.btn{display:flex;align-items:center;gap:12px;font:600 15px/1 var(--serif);letter-spacing:.16em;text-transform:uppercase;color:var(--ink);
  background:linear-gradient(180deg,rgba(60,44,22,.85),rgba(26,19,10,.9));border:1px solid var(--g2);padding:13px 22px;cursor:pointer;
  clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);transition:filter .15s,transform .15s}
.btn:hover{filter:brightness(1.35);transform:translateX(3px)}
.btn.big{font-size:26px;padding:20px 46px;letter-spacing:.24em;color:#1d1206;border-color:var(--g0);
  background:linear-gradient(180deg,#ffe9ad,#d9a94a 50%,#9a6a24);box-shadow:0 0 30px rgba(255,190,90,.25)}
.btn.big:hover{filter:brightness(1.12)}
.btn:disabled{opacity:.45;cursor:default;transform:none;filter:none}
.btn small{font:500 11px var(--body);letter-spacing:.06em;text-transform:none;color:var(--dim)}
.rule{height:1px;background:linear-gradient(90deg,transparent,var(--g1),transparent);margin:14px 0}
h1.logo{font:700 clamp(46px,7.2vw,104px)/.95 var(--serif);letter-spacing:.08em;margin:0}
.tagline{font:italic 18px var(--body);color:var(--dim);margin:10px 0 0}
/* boot */
#s-boot{background:radial-gradient(ellipse at 50% 40%,#2a1a0c 0%,#0b0704 70%);display:none;align-items:center;justify-content:center;text-align:center}
#s-boot.on{display:flex}
#s-boot .bar{width:min(520px,70vw);height:10px;margin:34px auto 10px;border:1px solid var(--g2);background:#0006;position:relative;
  clip-path:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%)}
#s-boot .bar i{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,var(--g2),var(--g0));transition:width .2s}
#s-boot .lbl{font:13px var(--body);color:var(--dim);letter-spacing:.08em;min-height:18px}
#s-boot .go{margin:26px auto 0;display:none}
#s-boot .note{position:absolute;bottom:22px;left:0;right:0;font-size:12px;color:#8a7a60}
/* menu */
#s-menu{background:linear-gradient(90deg,rgba(8,6,3,.86) 0%,rgba(8,6,3,.55) 34%,rgba(8,6,3,0) 60%)}
#s-menu .col{position:absolute;left:6vw;top:50%;transform:translateY(-50%);width:min(440px,40vw)}
#s-menu h1.logo{font-size:clamp(40px,5.2vw,78px);white-space:nowrap;width:max-content}
#s-menu .col,#s-menu .prof,#s-menu .who,.modal .frame,#s-boot>div{zoom:var(--ui,1)}
#s-menu .stack{display:flex;flex-direction:column;gap:9px;margin-top:22px}
#s-menu .row{display:grid;grid-template-columns:1fr 1fr;gap:9px}
#s-menu .who{position:absolute;right:5vw;bottom:7vh;text-align:right}
#s-menu .who b{font:700 30px var(--serif);letter-spacing:.12em;display:block}
#s-menu .who span{font:italic 15px var(--body);color:var(--dim)}
#s-menu .prof{position:absolute;right:5vw;top:5vh;display:flex;gap:12px;align-items:center;padding:10px 16px 10px 10px;cursor:pointer}
#s-menu .prof img{width:46px;height:46px;border-radius:50%;border:2px solid var(--g1)}
#s-menu .prof .xp{width:150px;height:5px;background:#0008;margin-top:6px}
#s-menu .prof .xp i{display:block;height:100%;background:linear-gradient(90deg,var(--em2),var(--em))}
/* modals */
.modal{color:var(--ink);font-family:var(--body);position:fixed;inset:0;z-index:30;display:none;align-items:center;justify-content:center;background:rgba(5,3,1,.55);backdrop-filter:blur(3px)}
.modal.on{display:flex}
.modal .frame{width:min(860px,92vw);max-height:86vh;overflow:auto;padding:28px 34px}
.modal h2{font:700 26px var(--serif);letter-spacing:.14em;margin:0;display:flex;align-items:center;gap:14px}
.modal .x{position:absolute;right:18px;top:16px;font:22px var(--serif);color:var(--g1);background:none;border:0;cursor:pointer}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:18px}
.card{padding:18px;border:1px solid var(--g3);background:rgba(0,0,0,.3);cursor:pointer;position:relative;min-height:120px;transition:border-color .15s}
.card:hover{border-color:var(--g1)}
.card.sel{border-color:var(--g0);box-shadow:inset 0 0 0 1px var(--g1),0 0 18px rgba(255,210,120,.18)}
.card.lock{opacity:.5;cursor:default}
.card b{font:700 17px var(--serif);letter-spacing:.1em;display:block;margin-bottom:8px}
.card p{margin:0;font-size:14px;color:var(--dim);line-height:1.45}
.card .tag{position:absolute;right:10px;top:10px;font:10px var(--serif);letter-spacing:.12em;color:var(--g1)}
.card .num{font:700 30px/1 var(--serif);color:var(--g1);display:block;margin-bottom:6px}
.card .best{display:block;margin-top:10px;font:600 12px var(--serif);letter-spacing:.1em;color:var(--g0)}
.card.lock .num{color:var(--g3)}
.cont{display:flex;align-items:center;gap:14px;margin-top:14px;padding:12px 16px;border:1px solid var(--g2);background:rgba(217,187,122,.07);cursor:pointer;font:600 15px var(--serif);letter-spacing:.12em;text-transform:uppercase}
.cont em{font-style:normal;color:var(--g1);letter-spacing:.06em;text-transform:none;font-family:var(--body)}
.cont:hover{border-color:var(--g0)}
.tabs{display:flex;gap:6px;margin:18px 0 14px;border-bottom:1px solid var(--g3)}
.tabs button{font:600 13px var(--serif);letter-spacing:.14em;text-transform:uppercase;background:none;border:0;color:var(--dim);padding:10px 14px;cursor:pointer;border-bottom:2px solid transparent}
.tabs button.on{color:var(--g0);border-color:var(--g1)}
.opt{display:grid;grid-template-columns:220px 1fr auto;align-items:center;gap:14px;padding:9px 0;border-bottom:1px solid rgba(140,108,54,.18);font-size:15px}
.opt input[type=range]{width:100%;accent-color:#d9a94a}
.opt .val{min-width:52px;text-align:right;color:var(--g1);font-variant-numeric:tabular-nums}
.seg{display:flex;gap:4px}.seg button{font:600 12px var(--serif);letter-spacing:.1em;padding:7px 12px;background:#0006;border:1px solid var(--g3);color:var(--dim);cursor:pointer}
.seg button.on{color:#1d1206;background:linear-gradient(180deg,#ffe9ad,#c9973a);border-color:var(--g0)}
.kbd{font:600 13px ui-monospace,Menlo,monospace;padding:6px 10px;min-width:56px;text-align:center;border:1px solid var(--g2);background:#0008;color:var(--g0);cursor:pointer}
.kbd.wait{animation:blink .6s infinite}@keyframes blink{50%{opacity:.3}}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:24px}
.ach{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:10px}
.ach div{padding:10px;border:1px solid var(--g3);font-size:12px;color:var(--dim);min-height:64px}
.ach div.got{border-color:var(--g1);color:var(--ink)}.ach div b{display:block;font:700 12px var(--serif);letter-spacing:.08em;margin-bottom:4px}
.stat{display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid rgba(140,108,54,.18);font-size:15px}
.stat b{color:var(--g0);font-variant-numeric:tabular-nums}
.howto{display:grid;grid-template-columns:1.1fr 1fr;gap:26px;margin-top:16px}
.steps div{display:grid;grid-template-columns:54px 1fr;gap:12px;align-items:center;margin-bottom:14px;font-size:14px;line-height:1.45}
.steps svg{width:54px;height:54px}
.keys{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:14px;align-items:center}
/* Field Manual (Phase 4): tabs over the rules, keys, guards and lessons; the goal now on top. */
#s-howto .frame{width:min(980px,94vw)}
.fm-now{margin-top:10px;padding:10px 14px;border-left:3px solid var(--g1);background:rgba(217,187,122,.08);font-size:14px;line-height:1.45}
.fm-now b{display:block;font:700 13px var(--serif);letter-spacing:.14em;text-transform:uppercase;color:var(--g0)}
.fm-tabs{display:flex;gap:6px;margin:14px 0 4px;flex-wrap:wrap}
.fm-tabs button{padding:7px 14px;background:rgba(0,0,0,.3);border:1px solid rgba(140,108,54,.5);color:var(--dim);font:600 12px var(--serif);letter-spacing:.12em;text-transform:uppercase;cursor:pointer}
.fm-tabs button.on{border-color:var(--g1);color:var(--g0);background:rgba(217,187,122,.12)}
.fm-body{max-height:min(56vh,520px);overflow:auto;padding-right:6px}
.fm-rule{display:grid;grid-template-columns:40px 1fr;gap:12px;align-items:start;padding:10px 0;border-bottom:1px solid rgba(140,108,54,.18);font-size:14px;line-height:1.45}
.fm-rule i{font-style:normal;width:36px;height:36px;display:grid;place-items:center;border:1px solid rgba(140,108,54,.6);color:var(--g1);font-size:18px}
.fm-rule b{display:block;font:700 13px var(--serif);letter-spacing:.12em;text-transform:uppercase;color:var(--g0);margin-bottom:2px}
.fm-rule kbd{display:inline-block;min-width:18px;padding:0 5px;border:1px solid var(--g1);font:700 12px/18px var(--serif);text-align:center;color:var(--g0)}
.credits{white-space:pre-wrap;font-size:13px;line-height:1.55;color:var(--dim)}
/* pause / results */
#s-pause .frame,#s-results .frame{width:min(520px,90vw);text-align:center}
#s-pause .stack{display:flex;flex-direction:column;gap:10px;margin-top:18px;align-items:stretch}
#s-results h2{justify-content:center;font-size:40px}
#s-results .why{color:var(--dim);font-style:italic;margin:6px 0 16px}
#s-results .stack{display:flex;gap:10px;justify-content:center;margin-top:20px}
#err{color:var(--ink);position:fixed;left:16px;bottom:16px;z-index:40;max-width:380px;padding:12px 16px;font:13px var(--body);color:var(--ink);display:none}
#err.on{display:block}#err b{color:#ff9a7a;font-family:var(--serif);letter-spacing:.1em}
`;

const ICON = {
  drag: `<svg viewBox="0 0 54 54"><path d="M6 40 C16 30 22 44 30 34 S44 26 48 30" stroke="#d9bb7a" stroke-width="3" fill="none" stroke-dasharray="3 3"/><path d="M6 30 C18 30 34 30 48 30" stroke="#ffcf7a" stroke-width="3" fill="none"/><circle cx="27" cy="18" r="6" fill="#2fd28a"/></svg>`,
  shoot: `<svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="14" stroke="#d9bb7a" stroke-width="2" fill="none"/><path d="M27 6v12M27 36v12M6 27h12M36 27h12" stroke="#ffcf7a" stroke-width="3"/><circle cx="27" cy="27" r="3" fill="#b46bff"/></svg>`,
  mend: `<svg viewBox="0 0 54 54"><path d="M6 30h16M32 30h16" stroke="#ffcf7a" stroke-width="4"/><path d="M22 30 q5 -10 10 0" stroke="#fff0c8" stroke-width="2" fill="none"/><path d="M27 8 l4 14 -4 4 -4 -4z" fill="#d9bb7a"/></svg>`,
  well: `<svg viewBox="0 0 54 54"><ellipse cx="27" cy="36" rx="16" ry="6" fill="none" stroke="#d9bb7a" stroke-width="2"/><path d="M11 36v-10h32v10M14 26l13-14 13 14" stroke="#d9bb7a" stroke-width="2" fill="none"/><circle cx="27" cy="31" r="3" fill="#ffcf7a"/></svg>`,
};

export interface ChapterCard { id: number; numeral: string; title: string; tagline: string; locked: boolean; best: { time: number; souls: number } | null }
/** What the Field Manual shows of the run in progress (Phase 4). */
export interface ManualInfo { now: { title: string; goal: string; hint: string } | null; tips: Array<{ icon: string; title: string; body: string }>; guards: Array<{ name: string; tag: string; cost: number; text: string }>; lessons: Array<{ name: string; text: string }> }

export function createScreens(o: { input: Input; settings: Settings; profile: Profile; credits: string; onSettings: (s: Settings) => void; click: () => void; chapters: () => ChapterCard[]; lastChapter: () => number; manual: () => ManualInfo }) {
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  const root = document.createElement("div"); document.body.appendChild(root);
  const S = o.settings, P = o.profile;
  root.innerHTML = `
  <div class="scr on" id="s-boot"><div>
    <h1 class="logo gold">LOOTLINE</h1><p class="tagline">The Last Line-Keeper</p>
    <div class="bar"><i id="b-bar"></i></div><div class="lbl" id="b-lbl">Waking the village…</div>
    <button class="btn big go" id="b-go">Click to begin</button>
    <div class="note">Mouse and keyboard · sound on</div></div></div>
  <div class="scr" id="s-menu">
    <div class="col">
      <h1 class="logo gold">LOOTLINE</h1><p class="tagline">Ajire, son of Valin, wakes after twenty years.</p>
      <div class="rule"></div>
      <button class="btn big" id="m-play">Play</button>
      <div class="stack">
        <div class="row"><button class="btn" id="m-loadout">Loadout</button><button class="btn" id="m-profile">Profile</button></div>
        <div class="row"><button class="btn" id="m-howto">How to play</button><button class="btn" id="m-settings">Settings</button></div>
        <button class="btn" id="m-credits">Credits</button>
      </div>
    </div>
    <div class="frame prof" id="m-prof"><img src="./assets/ui/ajire_portrait.jpg" alt=""><div><b id="m-name"></b><div style="font-size:12px;color:var(--dim)" id="m-lvl"></div><div class="xp"><i id="m-xp"></i></div></div></div>
    <div class="who"><b class="gold">AJIRE</b><span>the last Line-Keeper · Valin's leaf dagger</span></div>
  </div>
  <div class="modal" id="s-mode"><div class="frame"><button class="x" data-close>✕</button><h2><span class="gem"></span>The story · choose a chapter</h2>
    <div class="cont" id="s-cont"></div>
    <div class="cards" id="s-chaps"></div>
    <h2 style="margin-top:22px;font-size:15px"><span class="gem"></span>Other ways to play</h2>
    <div class="cards">
      <div class="card" data-mode="daily"><span class="tag">TODAY</span><b>Daily Seed</b><p>A new village each day: house types, enemy routes and obelisks change. One board for everyone.</p></div>
      <div class="card lock" data-mode="endless"><span class="tag">AFTER CHAPTER III</span><b>Endless</b><p>The Eleni keep coming in rising waves.</p></div>
    </div>
    <div style="display:flex;justify-content:flex-end;margin-top:20px"><button class="btn big" id="m-start">Begin</button></div></div></div>
  <div class="modal" id="s-loadout"><div class="frame"><button class="x" data-close>✕</button><h2><span class="gem"></span>Loadout</h2>
    <div class="rule"></div><div style="font:600 13px var(--serif);letter-spacing:.14em;color:var(--g1)">OPERATOR</div>
    <div class="cards"><div class="card sel"><b>Ajire</b><p>Son of Valin, the last Line-Keeper. Woken after twenty years.</p></div>
      <div class="card sel"><b>Warrior's dress</b><p>Red wrap, feathered crown, bronze arm rings.</p></div>
      <div class="card lock"><span class="tag">LATER</span><b>Griot's gift</b><p>Unlocked by finishing a Reclaim run.</p></div></div>
    <div class="rule"></div><div style="font:600 13px var(--serif);letter-spacing:.14em;color:var(--g1)">VALIN'S DAGGER</div>
    <div class="cards" id="l-dagger">
      <div class="card" data-v="leaf"><b>Leaf blade</b><p>Broad leaf blade with a raised spine. Valin's own.</p></div>
      <div class="card" data-v="curve"><b>Curved blade</b><p>A long grip and a sweeping edge.</p></div>
      <div class="card" data-v="cross"><b>Cross pommel</b><p>Straight, double-edged, a cross at the hilt.</p></div></div>
    <div class="rule"></div><div style="font:600 13px var(--serif);letter-spacing:.14em;color:var(--g1)">PISTOL FINISH</div>
    <div class="cards" id="l-gun">
      <div class="card" data-v="steel"><b>Steel</b><p>Plain blued steel.</p></div>
      <div class="card" data-v="bronze"><b>Bronze</b><p>Warm bronze, like the Keeper's rings.</p></div>
      <div class="card" data-v="obsidian"><b>Obsidian</b><p>Black glass sheen.</p></div></div>
    <p style="font-size:12px;color:#8a7a60;margin-top:14px">Saved on this device. Nothing here is for sale.</p></div></div>
  <div class="modal" id="s-profile"><div class="frame"><button class="x" data-close>✕</button><h2><span class="gem"></span>Profile</h2>
    <div class="grid2" style="margin-top:16px"><div>
      <div class="stat"><span>Name</span><input id="p-name" maxlength="18" style="background:#0008;border:1px solid var(--g2);color:var(--ink);font:15px var(--body);padding:5px 8px;width:170px"></div>
      <div class="stat"><span>Level</span><b id="p-lvl"></b></div><div class="stat"><span>XP</span><b id="p-xp"></b></div>
      <div class="stat"><span>Runs</span><b id="p-runs"></b></div><div class="stat"><span>Lines restored</span><b id="p-wins"></b></div>
    </div><div>
      <div class="stat"><span>Eleni destroyed</span><b id="p-kills"></b></div><div class="stat"><span>Stretches bound</span><b id="p-rest"></b></div>
      <div class="stat"><span>Best Reclaim</span><b id="p-best"></b></div><div class="stat"><span>Echoes</span><b>—</b></div>
    </div></div>
    <div class="rule"></div><div style="font:600 13px var(--serif);letter-spacing:.14em;color:var(--g1)">ACHIEVEMENTS</div><div class="ach" id="p-ach"></div></div></div>
  <div class="modal" id="s-howto"><div class="frame"><button class="x" data-close>✕</button><h2><span class="gem"></span>Field Manual</h2>
    <div id="fm-now"></div><div class="fm-tabs" id="fm-tabs"><button data-t="play" class="on">How to play</button><button data-t="rules">Every rule</button><button data-t="guards">Guards</button><button data-t="lessons">Lessons</button><button data-t="keys">Keys</button></div>
    <div class="fm-body" id="fm-body"></div>
    <div class="howto" id="fm-play"><div class="steps">
      <div>${ICON.drag}<span><b>Bind the Line.</b> The attack knocked Valin's rope off its path. Find each tangled stretch beside its gold scar and <b>hold E</b>: your mother's dagger binds it back and the glyphs relight.</span></div>
      <div>${ICON.shoot}<span><b>Cleanse.</b> The Eleni rise near the obelisks. Hunters chase you, Severers cut the rope, Whisperers throw violet orbs from cover. Shoot, strike with the dagger, roll.</span></div>
      <div>${ICON.mend}<span><b>Mend.</b> A cut rope goes dark. Stand by it and press <b>R</b>: Ajire kneels and knots it whole. Thread from fallen Eleni slides along a lit rope to your feet.</span></div>
      <div>${ICON.well}<span><b>Tie the Final Knot.</b> Follow the gold arrow. When the Line runs whole from your hut through the Acacia to the Deep Well, tie the Final Knot there.</span></div>
    </div><div class="keys" id="h-keys"></div></div></div></div>
  <div class="modal" id="s-settings"><div class="frame"><button class="x" data-close>✕</button><h2><span class="gem"></span>Settings</h2>
    <div class="tabs" id="t-tabs"><button data-t="g" class="on">Graphics</button><button data-t="c">Controls</button><button data-t="a">Audio</button><button data-t="x">Accessibility</button></div>
    <div id="t-body"></div></div></div>
  <div class="modal" id="s-credits"><div class="frame"><button class="x" data-close>✕</button><h2><span class="gem"></span>Credits</h2><div class="rule"></div><div class="credits" id="c-body"></div></div></div>
  <div class="modal" id="s-pause"><div class="frame"><h2 style="justify-content:center"><span class="gem"></span>Paused<span class="gem"></span></h2><div id="p-now"></div>
    <div class="stack"><button class="btn big" id="p-resume">Resume</button><button class="btn" id="p-settings">Settings</button>
    <button class="btn" id="p-howto">Field Manual</button><button class="btn" id="p-restart">Restart</button><button class="btn" id="p-quit">Quit to menu</button></div></div></div>
  <div class="modal" id="s-results"><div class="frame"><h2 class="gold" id="r-title"></h2><div class="why" id="r-why"></div>
    <div id="r-stats"></div><div id="r-board"></div><div class="stack"><button class="btn big" id="r-again">Play again</button><button class="btn" id="r-menu">Menu</button></div></div></div>
  <div class="frame" id="err"><b>SOMETHING WENT WRONG</b><div id="err-t"></div></div>`;
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const show = (id: string, on: boolean) => $(id).classList.toggle("on", on);
  let mode: Mode = "reclaim";
  let chapter = 1;
  const cb: Record<string, () => void> = {};
  let back: string | null = null; // the modal to return to when a sub-modal closes

  root.querySelectorAll<HTMLElement>("button").forEach((b) => b.addEventListener("mouseenter", () => o.click()));
  root.querySelectorAll<HTMLElement>("[data-close]").forEach((b) => b.addEventListener("click", () => { o.click(); closeModals(); if (back) { show(back, true); back = null; } }));
  const closeModals = () => root.querySelectorAll(".modal").forEach((m) => m.classList.remove("on"));
  const open = (id: string, from?: string) => { o.click(); closeModals(); show(id, true); back = from ?? null; };

  // ---- menu ----
  const refreshProfile = () => {
    const L = levelOf(P.xp);
    $("m-name").textContent = P.name; $("m-lvl").textContent = `Level ${L.level}`; $("m-xp").style.width = `${(L.into / L.need) * 100}%`;
    ($("p-name") as HTMLInputElement).value = P.name;
    $("p-lvl").textContent = `${L.level}`; $("p-xp").textContent = `${L.into} / ${L.need}`;
    $("p-runs").textContent = `${P.runs}`; $("p-wins").textContent = `${P.wins}`; $("p-kills").textContent = `${P.kills}`; $("p-rest").textContent = `${P.restored}`;
    $("p-best").textContent = P.bestTime ? fmt(P.bestTime) : "—";
    $("p-ach").innerHTML = ACHIEVEMENTS.map((a) => `<div class="${P.achievements.includes(a.id) ? "got" : ""}"><b>${a.name}</b>${a.text}</div>`).join("");
  };
  $("p-name").addEventListener("change", () => { P.name = ($("p-name") as HTMLInputElement).value.trim() || "Keeper"; saveProfile(P); refreshProfile(); });
  $("m-play").addEventListener("click", () => {
    // Endless unlocks with the first win (BRIEF §8).
    const ec = root.querySelector<HTMLElement>('#s-mode [data-mode="endless"]')!;
    const endlessOpen = !!o.chapters()[2]?.best; // Endless opens when Chapter III is won
    ec.classList.toggle("lock", !endlessOpen);
    ec.querySelector(".tag")!.textContent = endlessOpen ? "UNLOCKED" : "AFTER CHAPTER III";
    if (!endlessOpen && mode === "endless") mode = "reclaim";
    const d = new Date();
    root.querySelector<HTMLElement>('#s-mode [data-mode="daily"] .tag')!.textContent = `TODAY · ${d.toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" })}`;
    paintChapters();
    open("s-mode");
  });
  // Chapters (docs/specs/chapters.md): a Continue line, then one card per chapter, locked until the one before is won.
  const paintChapters = () => {
    const cs = o.chapters();
    const unlocked = cs.filter((c) => !c.locked);
    const last = cs.find((c) => c.id === o.lastChapter() && !c.locked) ?? unlocked[unlocked.length - 1];
    if (mode === "reclaim") chapter = Math.min(chapter, unlocked.length) || 1;
    $("s-cont").innerHTML = `Continue <em>Chapter ${last.numeral} · ${last.title}</em><span style="margin-left:auto">→</span>`;
    $("s-cont").onclick = () => { mode = "reclaim"; chapter = last.id; closeModals(); cb.start?.(); };
    $("s-chaps").innerHTML = cs.map((c) => `<div class="card${c.locked ? " lock" : ""}${mode === "reclaim" && chapter === c.id ? " sel" : ""}" data-ch="${c.id}"><span class="tag">${c.locked ? "LOCKED" : c.best ? "CLEARED" : "NEW"}</span>`
      + `<span class="num">${c.numeral}</span><b>${c.title}</b><p>${c.locked ? `Clear Chapter ${cs[c.id - 2]?.numeral ?? ""} to open it.` : c.tagline}</p>${c.best ? `<span class="best">Best ${fmt(c.best.time)} · ${c.best.souls} souls</span>` : ""}</div>`).join("");
    root.querySelectorAll<HTMLElement>("#s-chaps .card").forEach((c) => c.addEventListener("click", () => {
      if (c.classList.contains("lock")) return;
      mode = "reclaim"; chapter = +c.dataset.ch!; root.querySelectorAll("#s-mode .card").forEach((k) => k.classList.remove("sel")); c.classList.add("sel"); o.click();
    }));
    root.querySelectorAll<HTMLElement>("#s-mode [data-mode]").forEach((k) => k.classList.toggle("sel", mode === k.dataset.mode));
  };
  $("m-loadout").addEventListener("click", () => { paintLoadout(); open("s-loadout"); });
  $("m-profile").addEventListener("click", () => { refreshProfile(); open("s-profile"); });
  $("m-prof").addEventListener("click", () => { refreshProfile(); open("s-profile"); });
  $("m-howto").addEventListener("click", () => { paintKeys("play"); open("s-howto"); });
  $("m-settings").addEventListener("click", () => { paintSettings(); open("s-settings"); });
  $("m-credits").addEventListener("click", () => open("s-credits"));
  $("c-body").textContent = o.credits;
  root.querySelectorAll<HTMLElement>("#s-mode .card").forEach((c) => c.addEventListener("click", () => {
    if (c.classList.contains("lock")) return;
    root.querySelectorAll("#s-mode .card").forEach((k) => k.classList.remove("sel")); c.classList.add("sel"); mode = c.dataset.mode as Mode; o.click();
  }));
  $("m-start").addEventListener("click", () => { closeModals(); cb.start?.(); });

  // ---- loadout ----
  const paintLoadout = () => {
    root.querySelectorAll<HTMLElement>("#l-dagger .card").forEach((c) => c.classList.toggle("sel", c.dataset.v === S.dagger));
    root.querySelectorAll<HTMLElement>("#l-gun .card").forEach((c) => c.classList.toggle("sel", c.dataset.v === S.gun));
  };
  root.querySelectorAll<HTMLElement>("#l-dagger .card").forEach((c) => c.addEventListener("click", () => { S.dagger = c.dataset.v as Settings["dagger"]; commit(); paintLoadout(); o.click(); }));
  root.querySelectorAll<HTMLElement>("#l-gun .card").forEach((c) => c.addEventListener("click", () => { S.gun = c.dataset.v as Settings["gun"]; commit(); paintLoadout(); o.click(); }));

  // ---- how to play ----
  let fmTab = "play";
  const chips = (t: string) => t.replace(/\[([^\]]+)\]/g, "<kbd>$1</kbd>");
  const paintKeys = (tab = fmTab) => {
    fmTab = tab;
    const rows: Array<[string, string]> = (Object.keys(ACTION_LABELS) as Action[]).map((a) => [keyName(S.binds[a]), ACTION_LABELS[a]]);
    rows.push(["Mouse", "Look"], ["Esc", "Pause"]);
    $("h-keys").innerHTML = rows.map(([k, l]) => `<span class="kbd" style="cursor:default">${k}</span><span>${l}</span>`).join("");
    const m = o.manual();
    $("fm-now").innerHTML = m.now ? `<div class="fm-now"><b>${m.now.title}</b>${m.now.goal}${m.now.hint ? ` · ${chips(m.now.hint)}` : ""}</div>` : "";
    root.querySelectorAll<HTMLElement>("#fm-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === tab));
    const play = $("fm-play"), body = $("fm-body");
    play.style.display = tab === "play" || tab === "keys" ? "grid" : "none";
    play.querySelector<HTMLElement>(".steps")!.style.display = tab === "keys" ? "none" : "";
    $("h-keys").style.display = tab === "play" ? "none" : "";
    play.style.gridTemplateColumns = tab === "play" || tab === "keys" ? "1fr" : "";
    const rule = (i: string, t: string, b: string) => `<div class="fm-rule"><i>${i}</i><div><b>${t}</b>${chips(b)}</div></div>`;
    body.innerHTML = tab === "rules" ? m.tips.map((t) => rule(t.icon, t.title, t.body)).join("")
      : tab === "guards" ? m.guards.map((g) => rule("♜", `${g.name} · ✦${g.cost}`, `<span style="color:var(--dim)">${g.tag}</span><br>${g.text}`)).join("") + rule("Q", "Calling a guard", "Press [Q] anywhere to see them all. At a tied knot's fire-lamp, choose one with [←] [→] and set it with [E] or [1]–[5]. A knot breaks only after its guard falls.")
      : tab === "lessons" ? (m.lessons.length ? m.lessons.map((l) => rule("✧", l.name, l.text)).join("") : rule("✧", "No Lessons yet", "Each knot you tie, and each mother you bring home, lets you choose one of Valin's Lessons. Those you carry are listed here."))
      : "";
  };
  root.querySelectorAll<HTMLElement>("#fm-tabs button").forEach((b) => b.addEventListener("click", () => { paintKeys(b.dataset.t!); o.click(); }));

  // ---- settings ----
  const commit = () => { saveSettings(S); o.onSettings(S); };
  let tab = "g";
  root.querySelectorAll<HTMLElement>("#t-tabs button").forEach((b) => b.addEventListener("click", () => {
    tab = b.dataset.t!; root.querySelectorAll("#t-tabs button").forEach((k) => k.classList.toggle("on", k === b)); paintSettings(); o.click();
  }));
  const slider = (label: string, key: keyof Settings, min: number, max: number, step: number, f: (v: number) => string) =>
    `<div class="opt"><span>${label}</span><input type="range" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${S[key]}"><span class="val" data-v="${key}">${f(S[key] as number)}</span></div>`;
  const seg = (label: string, key: keyof Settings, opts: Array<[string, string]>) =>
    `<div class="opt"><span>${label}</span><div class="seg" data-k="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(S[key]) === v ? "on" : ""}">${l}</button>`).join("")}</div><span></span></div>`;
  const toggle = (label: string, key: keyof Settings) => seg(label, key, [["true", "On"], ["false", "Off"]]);
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const paintSettings = () => {
    let h = "";
    if (tab === "g") {
      h += seg("Quality", "quality", [["low", "Low"], ["medium", "Medium"], ["high", "High"]]);
      h += slider("Resolution scale", "resScale", 0.5, 1, 0.05, pct);
      h += slider("Field of view (horizontal)", "hfov", 70, 110, 1, (v) => `${v}°`);
      h += `<div class="opt"><span>Lens presets</span><div class="seg">${Object.entries(LENS_PRESETS).map(([k, v]) => `<button data-fov="${v}" class="${S.hfov === v ? "on" : ""}">${k === "pc" ? "PC" : k[0].toUpperCase() + k.slice(1)} ${v}°</button>`).join("")}</div><span></span></div>`;
      h += toggle("Edge warp above 95°", "edgeWarp");
    } else if (tab === "c") {
      h += slider("Mouse sensitivity", "sens", 0.2, 3, 0.05, (v) => `${v.toFixed(2)}×`);
      h += toggle("Invert look", "invertY");
      h += (Object.keys(ACTION_LABELS) as Action[]).map((a) => `<div class="opt"><span>${ACTION_LABELS[a]}</span><span></span><button class="kbd" data-bind="${a}">${keyName(S.binds[a])}</button></div>`).join("");
      h += `<div style="margin-top:12px"><button class="btn" id="k-reset" style="display:inline-flex">Reset keys</button></div>`;
    } else if (tab === "a") {
      h += slider("Music", "music", 0, 1, 0.05, pct) + slider("Effects", "sfx", 0, 1, 0.05, pct) + slider("Voice", "voice", 0, 1, 0.05, pct);
      h += toggle("Subtitles", "subtitles");
    } else {
      h += toggle("Colour-blind gold / blue (damage shown blue, not red)", "colourblind");
      h += toggle("Reduced motion (no camera shake)", "reducedMotion");
      h += toggle("Limit flashes (softer hits and pulses)", "flashLimit");
    }
    $("t-body").innerHTML = h;
    $("t-body").querySelectorAll<HTMLInputElement>("input[type=range]").forEach((r) => r.addEventListener("input", () => {
      const k = r.dataset.k as keyof Settings; (S as unknown as Record<string, unknown>)[k] = +r.value;
      const lbl = $("t-body").querySelector<HTMLElement>(`[data-v="${k}"]`)!;
      lbl.textContent = k === "hfov" ? `${r.value}°` : k === "sens" ? `${(+r.value).toFixed(2)}×` : pct(+r.value);
      commit();
    }));
    $("t-body").querySelectorAll<HTMLElement>(".seg[data-k] button").forEach((b) => b.addEventListener("click", () => {
      const k = (b.parentElement as HTMLElement).dataset.k as keyof Settings, v = b.dataset.v!;
      (S as unknown as Record<string, unknown>)[k] = v === "true" ? true : v === "false" ? false : v;
      commit(); paintSettings(); o.click();
    }));
    $("t-body").querySelectorAll<HTMLElement>("[data-fov]").forEach((b) => b.addEventListener("click", () => { S.hfov = +b.dataset.fov!; commit(); paintSettings(); o.click(); }));
    $("t-body").querySelectorAll<HTMLElement>("[data-bind]").forEach((b) => b.addEventListener("click", () => {
      b.classList.add("wait"); b.textContent = "press…";
      o.input.capture((code) => { if (code !== "Escape") S.binds[b.dataset.bind as Action] = code; commit(); paintSettings(); });
    }));
    $("t-body").querySelector("#k-reset")?.addEventListener("click", () => { import("./input").then((m) => { S.binds = { ...m.DEFAULT_BINDS }; commit(); paintSettings(); }); });
  };

  // ---- pause ----
  $("p-resume").addEventListener("click", () => cb.resume?.());
  $("p-settings").addEventListener("click", () => { paintSettings(); open("s-settings", "s-pause"); });
  $("p-howto").addEventListener("click", () => { paintKeys("play"); open("s-howto", "s-pause"); });
  $("p-restart").addEventListener("click", () => cb.restart?.());
  $("p-quit").addEventListener("click", () => cb.quit?.());
  $("r-again").addEventListener("click", () => cb.again?.());
  $("r-menu").addEventListener("click", () => cb.quit?.());

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  addEventListener("error", (e) => { $("err-t").textContent = String(e.message || e.error); show("err", true); setTimeout(() => show("err", false), 9000); });
  addEventListener("unhandledrejection", (e) => { $("err-t").textContent = String(e.reason); show("err", true); setTimeout(() => show("err", false), 9000); });
  refreshProfile();
  // Screens scale with the window height (designed at 900 px): readable at 1024×640 and at 3440×1440.
  const scaleUi = () => document.documentElement.style.setProperty("--ui", String(Math.min(1.6, Math.max(0.78, innerHeight / 900))));
  addEventListener("resize", scaleUi); scaleUi();

  return {
    get mode() { return mode; },
    get chapter() { return chapter; },
    setChapter(n: number) { mode = "reclaim"; chapter = n; },
    on(ev: "start" | "resume" | "restart" | "quit" | "again", fn: () => void) { cb[ev] = fn; },
    /** Boot progress 0..1 and what is loading. */
    progress(k: number, label: string) { $("b-bar").style.width = `${Math.round(k * 100)}%`; $("b-lbl").textContent = label; },
    /** Loading done: show "Click to begin"; resolves on the click (a user gesture, so sound can start). */
    ready(): Promise<void> {
      $("b-bar").style.width = "100%"; $("b-lbl").textContent = "The village is ready.";
      const go = $("b-go"); go.style.display = "inline-flex";
      return new Promise((r) => go.addEventListener("click", () => { show("s-boot", false); r(); }, { once: true }));
    },
    menu(on: boolean) { show("s-menu", on); if (on) { closeModals(); refreshProfile(); } },
    pause(on: boolean) {
      closeModals(); show("s-pause", on);
      if (on) { const n = o.manual().now; $("p-now").innerHTML = n ? `<div class="fm-now" style="text-align:left"><b>${n.title}</b>${n.goal}</div>` : ""; }
    },
    /** The Field Manual over the pause menu (the command wheel's Field Manual and Lessons). */
    manual(tab = "play") { paintKeys(tab); open("s-howto", "s-pause"); },
    /** Is any screen or modal over the game? */
    open: () => !!root.querySelector(".modal.on, .scr.on"),
    results(r: RunResult) {
      closeModals(); show("s-results", true); $("r-board").innerHTML = "";
      $("r-title").textContent = r.win ? "The Line holds" : "Ajire has fallen";
      $("r-why").textContent = r.reason;
      const rows: Array<[string, number, (v: number) => string]> = [
        ["Time", r.time, fmt], ["Stretches bound", r.stretches, (v) => `${Math.round(v)} / ${r.total}`], ["Line whole", r.integrity * 100, (v) => `${Math.round(v)}%`],
        ["Eleni destroyed", r.kills, (v) => `${Math.round(v)}`], ["Thread gathered", r.thread, (v) => `${Math.round(v)}`], ["XP gained", r.xp, (v) => `+${Math.round(v)}`],
      ];
      if (r.waves !== undefined) rows.splice(1, 0, ["Waves held", r.waves, (v) => `${Math.round(v)}`]);
      if (r.soulsTotal) rows.splice(1, 0, ["Souls safe", r.souls ?? 0, (v) => `${Math.round(v)} / ${r.soulsTotal}`], ["Houses sealed", r.sealed ?? 0, (v) => `${Math.round(v)} / ${r.houses}`], ["Guards set", r.guards ?? 0, (v) => `${Math.round(v)}`]);
      $("r-stats").innerHTML = rows.map(([l], i) => `<div class="stat"><span>${l}</span><b data-i="${i}">0</b></div>`).join("") +
        `<div class="stat"><span>Echo</span><b>${r.echo ?? "—"}</b></div>`;
      const t0 = performance.now();
      const tick = () => {
        const k = Math.min(1, (performance.now() - t0) / 1400), e = 1 - Math.pow(1 - k, 3);
        rows.forEach(([, v, f], i) => { root.querySelector<HTMLElement>(`#r-stats [data-i="${i}"]`)!.textContent = f(v * e); });
        if (k < 1) requestAnimationFrame(tick);
      };
      tick();
    },
    hideResults() { show("s-results", false); },
    /** Today's Daily Seed board under the results (empty: it could not be read, or nobody has finished today). */
    dailyBoard(key: string, rows: Array<{ name: string; souls: number; time: number; me: boolean }>) {
      const el = $("r-board");
      el.innerHTML = `<div class="stat"><span>Daily Seed · ${key}</span><b>${rows.length ? "" : "no runs yet"}</b></div>` +
        rows.map((r, i) => `<div class="stat${r.me ? " me" : ""}"><span>${i + 1}. ${r.name.replace(/[<>&"]/g, "")}</span><b>${r.souls} souls · ${fmt(r.time)}</b></div>`).join("");
    },
    refreshProfile,
  };
}
export type Screens = ReturnType<typeof createScreens>;
