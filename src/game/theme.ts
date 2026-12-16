// One UI look for every screen, panel and prompt (owner, 16 Dec: "unified dark-fantasy UI", the Witcher-3 weight
// with BG3 / Dragon Age / Wukong accents). Loaded last, over the screens', HUD's, chapters', tips' and wheel's own
// styles, so their markup and handlers stay exactly as they were; this file only restyles and adds effects:
//   · obsidian glass panels, a double hairline of tarnished gold, diamond rivets, tapered dividers with a lit diamond;
//   · Cinzel for titles, Barlow Condensed for everything else, tabular numbers on every counter;
//   · panels unroll like a scroll between two gilded rollers (≈380 ms in, 220 ms back up), a light sweeps the rollers
//     as they lock, gold motes drift along the open panel's edges;
//   · buttons ignite on hover, press down, and throw a diamond burst, a glint and a few sparks on click;
//   · toasts slide in behind a gold flare; slots and cards pulse a rune when chosen;
//   · when the village turns evil (body.evil) the gold accents and bursts go crimson; the text never changes.
// Only transform, opacity, clip-path and background-position are animated. Effect nodes remove themselves.
import "@fontsource/cinzel/latin-600.css";
import "@fontsource/cinzel/latin-700.css";
import "@fontsource/barlow-condensed/latin-400.css";
import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";

const dia = (fill: string, edge: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'><path d='M6 .6L11.4 6 6 11.4.6 6Z' fill='${fill}' stroke='${edge}' stroke-width='1.1'/><path d='M6 2.6L9.4 6 6 9.4 2.6 6Z' fill='none' stroke='rgba(255,250,225,.55)' stroke-width='.6'/></svg>`)}")`;

const TITLE = `h1.logo,.modal h2,.ch-box h2,#tip .h,#hud .cards h2,#hud .car h2,#ch-card .t,#hud .toast b,#s-menu .who b,.card b,#hud .car .info b,.fm-now b,.fm-rule b,#wheel .c b,#film .letter h3,.ch-box .n,#ch-card .n`;
const PANEL = `.ch-box,#tip .b,#hud .cards,#hud .car .hd,#hud .car .info,#hud .car .ft,.lu-scroll>.frame,#s-menu .prof,#err`;
const ROLLED = `.lu-scroll,.ch-box,#tip .b,#hud .cards,#hud .car`;
const BTN = `.btn,.ch-box button,.cont,#hud .car .info .go,#film .skip`;
const SMALLBTN = `.tabs button,.fm-tabs button,.seg button,.kbd,#hud .car .ar`;
const FX_TARGETS = `${BTN},${SMALLBTN},.card,[data-mode],#hud .chip,#hud .car .dots span,.x`;

const CSS = /* css */ `
:root{--lu-bg:rgba(10,10,14,.92);--lu-bg2:rgba(18,17,22,.94);--lu-in:#4D3D1F;--lu-acc:#9C7C3C;--lu-hi:#E5C168;--lu-txt:#e9e0cc;--lu-dim:#a99d86;
  --lu-glow:rgba(229,193,104,.30);--lu-dia:${dia("#E5C168", "#4D3D1F")};--lu-dia-dim:${dia("#6d5628", "#2a2012")};
  --serif:"Cinzel","Trajan Pro",Georgia,serif;--body:"Barlow Condensed","Arial Narrow",system-ui,sans-serif;--font:var(--body)}
body.evil{--lu-acc:#8A1C1C;--lu-hi:#FF2222;--lu-in:#3a1010;--lu-glow:rgba(255,34,34,.26);--lu-dia:${dia("#FF2222", "#3a0808")};--lu-dia-dim:${dia("#7a1414", "#2a0606")}}
.scr,.modal,.ch-modal,#tip,#hud,#ch-card,#ch-hint,#wheel,#film .sub,#film .skip{font-family:var(--body)!important}
#hud{--font:var(--body)!important}
#hud,.stat b,.opt .val,#ch-card .c,#hud .ammo,#hud .souls b,#hud .dmg,.cost,.card .num,.card .best,#s-boot .lbl,.ch-box .stats{font-variant-numeric:tabular-nums}

/* ---- titles: Cinzel, wide capitals, tarnished gold on a crisp shadow ---- */
${TITLE}{font-family:var(--serif)!important;font-weight:600;text-transform:uppercase;letter-spacing:.14em;color:var(--lu-hi);text-shadow:0 2px 6px rgba(0,0,0,.9)}
h1.logo{font-weight:700;letter-spacing:.12em}
h1.logo.gold,.gold{background:linear-gradient(180deg,#fff3cf,var(--lu-hi) 46%,#8a6a2c);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none;filter:drop-shadow(0 2px 6px rgba(0,0,0,.9))}
.ch-box h2{background:none;-webkit-background-clip:initial;background-clip:initial;color:var(--lu-hi)}
.modal h2,.ch-box h2{font-weight:700}
.ch-box .n,#ch-card .n{letter-spacing:.24em;font-size:12px;color:var(--lu-acc);text-shadow:none}
p,.card p,.ch-box p,#tip p,.fm-rule,.steps div,.credits,.tagline,#ch-card .g,#wheel .c{letter-spacing:.03em}
.tagline{font-style:normal;font-size:19px}
.ch-box p,#tip p{font-size:17px}
.card p,.fm-rule,.steps div,.keys{font-size:15.5px}
#hud .card p,#hud .car .info p,#hud .sub p{font-family:var(--body)!important;letter-spacing:.03em}
#hud .sub p{font-size:22px;font-weight:500}
#hud .sub small,#film .sub small{font-family:var(--serif)!important;letter-spacing:.24em;color:var(--lu-hi)}
#film .sub{font-size:clamp(18px,1.75vw,24px);font-weight:500;letter-spacing:.03em}

/* ---- panels: obsidian glass, a double hairline of tarnished gold ---- */
${PANEL}{background:var(--lu-bg)!important;border:1px solid var(--lu-acc)!important;border-radius:0!important;clip-path:none!important;
  box-shadow:inset 0 0 0 3px var(--lu-bg),inset 0 0 0 4px var(--lu-in),inset 0 0 60px rgba(0,0,0,.55),0 18px 60px rgba(0,0,0,.6)!important;color:var(--lu-txt)}
.ch-box,#tip .b,#hud .car .hd,#hud .car .info,#hud .car .ft{position:relative}
.lu-scroll>.frame,#s-menu .prof{backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.frame:before{inset:-6px!important;border:0!important;clip-path:none!important;
  background:var(--lu-dia) 0 0/12px no-repeat,var(--lu-dia) 100% 0/12px no-repeat,var(--lu-dia) 0 100%/12px no-repeat,var(--lu-dia) 100% 100%/12px no-repeat!important}
#hud .car .info:after{content:"";position:absolute;inset:-6px;pointer-events:none;
  background:var(--lu-dia) 0 0/12px no-repeat,var(--lu-dia) 100% 0/12px no-repeat,var(--lu-dia) 0 100%/12px no-repeat,var(--lu-dia) 100% 100%/12px no-repeat}
.modal,.ch-modal{background:rgba(4,4,6,.72)!important;animation:lu-fade .3s ease-out}
.modal{backdrop-filter:blur(3px)}
#tip{background:linear-gradient(180deg,rgba(4,4,6,0),rgba(4,4,6,.72) 60%)!important}

/* ---- the scroll: two gilded rollers with diamond caps; the body unrolls between them ---- */
${ROLLED.split(",").map((s) => `${s}:before,${s}:after`).join(",")}{content:"";position:absolute;left:-16px;right:-16px;height:10px;pointer-events:none;z-index:3;
  background:var(--lu-dia) left center/16px no-repeat,var(--lu-dia) right center/16px no-repeat,
    linear-gradient(100deg,transparent 42%,rgba(255,250,225,.95) 50%,transparent 58%) -160% 0/60% 100% no-repeat,
    linear-gradient(180deg,#2a1c0c,#5b4320 22%,var(--lu-hi) 42%,#8d6c30 60%,#3a2a12 85%,#1a1208) center/calc(100% - 22px) 100% no-repeat;
  border-radius:5px;filter:drop-shadow(0 3px 5px rgba(0,0,0,.8));animation:lu-sweep .75s ease-out .34s 1 both}
${ROLLED.split(",").map((s) => `${s}:before`).join(",")}{top:-10px;animation:lu-rtop .38s cubic-bezier(.3,1.25,.4,1) both,lu-sweep .75s ease-out .34s 1 both}
${ROLLED.split(",").map((s) => `${s}:after`).join(",")}{bottom:-10px;animation:lu-rbot .38s cubic-bezier(.3,1.25,.4,1) both,lu-sweep .75s ease-out .34s 1 both}
${ROLLED}{position:relative;animation:lu-unfurl .38s cubic-bezier(.3,1.25,.4,1) both}
#hud .cards{position:absolute}#hud .car{position:absolute}
.lu-scroll{position:relative;display:block}
.modal.closing,.ch-modal.closing{display:flex!important;pointer-events:none;animation:lu-fade .22s ease-in reverse both}
#tip.closing{display:flex!important;pointer-events:none}
.closing .lu-scroll,.ch-modal.closing .ch-box,#tip.closing .b{animation:lu-rollup .22s ease-in both}
.closing .lu-scroll:before,.ch-modal.closing .ch-box:before,#tip.closing .b:before{animation:lu-rtop .22s ease-in reverse both}
.closing .lu-scroll:after,.ch-modal.closing .ch-box:after,#tip.closing .b:after{animation:lu-rbot .22s ease-in reverse both}
@keyframes lu-unfurl{0%{clip-path:inset(calc(50% - 12px) -40px calc(50% - 12px) -40px);opacity:.5}100%{clip-path:inset(-12px -40px -12px -40px);opacity:1}}
@keyframes lu-rollup{0%{clip-path:inset(-12px -40px -12px -40px);opacity:1}100%{clip-path:inset(calc(50% - 12px) -40px calc(50% - 12px) -40px);opacity:0}}
@keyframes lu-rtop{0%{top:calc(50% - 10px)}100%{top:-10px}}
@keyframes lu-rbot{0%{bottom:calc(50% - 10px)}100%{bottom:-10px}}
@keyframes lu-sweep{0%{background-position:left center,right center,-160% 0,center}100%{background-position:left center,right center,260% 0,center}}
@keyframes lu-fade{from{opacity:0}to{opacity:1}}

/* ---- dividers: tapered gold with a lit diamond ---- */
.scr .rule,.modal .rule,.ch-box .rule{height:1px;position:relative;overflow:visible;margin:16px 0;background:linear-gradient(90deg,transparent,var(--lu-acc) 28%,var(--lu-hi) 50%,var(--lu-acc) 72%,transparent)}
.scr .rule:after,.modal .rule:after,.ch-box .rule:after{content:"";position:absolute;left:50%;top:-5px;width:11px;height:11px;margin-left:-5.5px;background:var(--lu-dia) center/11px no-repeat;filter:drop-shadow(0 0 5px var(--lu-hi))}
.tabs,.ch-box li{border-color:rgba(156,124,60,.25)!important}

/* ---- buttons ---- */
${BTN},${SMALLBTN}{font-family:var(--body)!important;font-weight:600;text-transform:uppercase;letter-spacing:.1em;color:var(--lu-txt)!important;border-radius:0!important;clip-path:none!important;
  background-color:transparent;border:1px solid var(--lu-acc)!important;position:relative;overflow:hidden;
  transition:border-color .18s,box-shadow .25s,color .18s,transform .08s,background-size .25s;filter:none!important}
${BTN}{background:var(--lu-dia-dim) 7px 50%/8px no-repeat,var(--lu-dia-dim) calc(100% - 7px) 50%/8px no-repeat,
    radial-gradient(ellipse at 50% 50%,var(--lu-glow),transparent 70%) center/0% 0% no-repeat,linear-gradient(180deg,rgba(30,28,34,.94),rgba(10,10,14,.96))!important;
  box-shadow:inset 0 0 0 2px rgba(10,10,14,.9),inset 0 0 0 3px var(--lu-in),0 4px 14px rgba(0,0,0,.45)!important;padding-left:24px;padding-right:24px}
${SMALLBTN}{background:linear-gradient(180deg,rgba(24,23,28,.92),rgba(10,10,14,.95))!important;box-shadow:inset 0 0 0 1px var(--lu-in)!important}
${BTN.split(",").map((s) => `${s}:hover`).join(",")}{border-color:var(--lu-hi)!important;color:#fff4d6!important;transform:none;
  background:var(--lu-dia) 7px 50%/8px no-repeat,var(--lu-dia) calc(100% - 7px) 50%/8px no-repeat,
    radial-gradient(ellipse at 50% 50%,var(--lu-glow),transparent 70%) center/140% 220% no-repeat,linear-gradient(180deg,rgba(36,33,38,.96),rgba(12,12,16,.97))!important;
  box-shadow:inset 0 0 0 2px rgba(10,10,14,.9),inset 0 0 0 3px var(--lu-in),0 0 16px var(--lu-glow)!important}
${SMALLBTN.split(",").map((s) => `${s}:hover`).join(",")}{border-color:var(--lu-hi)!important;color:#fff4d6!important;box-shadow:inset 0 0 0 1px var(--lu-in),inset 0 0 14px var(--lu-glow)!important}
${[...BTN.split(","), ...SMALLBTN.split(",")].map((s) => `${s}:active`).join(",")}{transform:translateY(1px) scale(.98)!important}
.btn.big{font-size:24px;font-weight:700;letter-spacing:.2em;color:var(--lu-hi)!important;border-color:var(--lu-hi)!important;padding:18px 46px}
#s-pause .btn,#s-results .btn{font-size:16px}
.btn small{font-family:var(--body);text-transform:none;letter-spacing:.03em;color:var(--lu-dim)}
.btn:disabled{opacity:.42}
.tabs button.on,.fm-tabs button.on,.seg button.on{color:#1a1206!important;border-color:var(--lu-hi)!important;
  background:linear-gradient(180deg,#f3d98d,var(--lu-hi) 45%,#9c7c3c)!important;text-shadow:none}
.tabs button{border-width:0 0 2px!important}
.x{font-family:var(--serif)!important;color:var(--lu-hi)!important}
.kbd,#hud kbd,#tip kbd,.ch-box kbd,.fm-rule kbd{font-family:var(--body)!important;font-weight:700;letter-spacing:.04em;color:var(--lu-hi)!important;
  background:linear-gradient(180deg,#24221f,#0c0c10)!important;border:1px solid var(--lu-acc)!important;border-bottom-width:2px!important;border-radius:2px!important;text-shadow:none;
  box-shadow:inset 0 1px 0 rgba(255,240,200,.12)!important}

/* ---- cards and slots: recessed dark-iron sockets; gold corner brackets on hover; a rune pulse when chosen ---- */
.card,#hud .card,#hud .slots div,.ach div{background:linear-gradient(180deg,rgba(0,0,0,.5),rgba(22,21,26,.72))!important;border:1px solid var(--lu-in)!important;
  box-shadow:inset 0 2px 12px rgba(0,0,0,.85),inset 0 0 0 1px rgba(255,235,190,.04)!important;border-radius:0!important}
#hud .card{border-color:color-mix(in srgb,var(--c,#9C7C3C) 55%,var(--lu-in))!important}
.card:hover,#hud .card:hover{border-color:var(--lu-hi)!important;
  background:linear-gradient(var(--lu-hi),var(--lu-hi)) 0 0/14px 1.5px no-repeat,linear-gradient(var(--lu-hi),var(--lu-hi)) 0 0/1.5px 14px no-repeat,
    linear-gradient(var(--lu-hi),var(--lu-hi)) 100% 0/14px 1.5px no-repeat,linear-gradient(var(--lu-hi),var(--lu-hi)) 100% 0/1.5px 14px no-repeat,
    linear-gradient(var(--lu-hi),var(--lu-hi)) 0 100%/14px 1.5px no-repeat,linear-gradient(var(--lu-hi),var(--lu-hi)) 0 100%/1.5px 14px no-repeat,
    linear-gradient(var(--lu-hi),var(--lu-hi)) 100% 100%/14px 1.5px no-repeat,linear-gradient(var(--lu-hi),var(--lu-hi)) 100% 100%/1.5px 14px no-repeat,
    linear-gradient(180deg,rgba(0,0,0,.4),rgba(30,28,30,.75))!important;transform:none}
.card.sel,#hud .slots div.on{border-color:var(--lu-hi)!important;animation:lu-rune .55s ease-out;
  box-shadow:inset 0 2px 12px rgba(0,0,0,.85),inset 0 0 0 1px var(--lu-hi),0 0 16px var(--lu-glow)!important}
.card.sel:before{content:"";position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border:1.5px solid var(--lu-hi);transform:rotate(45deg) scale(.2);opacity:0;
  pointer-events:none;animation:lu-runering .6s ease-out}
@keyframes lu-rune{0%{filter:brightness(1.9)}100%{filter:none}}
@keyframes lu-runering{0%{transform:rotate(45deg) scale(.2);opacity:1}100%{transform:rotate(45deg) scale(4.5);opacity:0}}
.card.lock{opacity:.45}
.card .tag{font-family:var(--body);font-weight:700;letter-spacing:.16em;color:var(--lu-acc)}
.card .num{font-family:var(--serif);color:var(--lu-hi)}
.stat,.opt{border-color:rgba(156,124,60,.18)!important}
.stat b,.opt .val,.card .best{color:var(--lu-hi)!important}
.opt input[type=range]{accent-color:var(--lu-hi)}
.gem{background:var(--lu-dia) center/100% no-repeat!important;border:0!important;box-shadow:0 0 8px var(--lu-glow)!important;transform:none!important;width:14px!important;height:14px!important}

/* ---- the quest tracker, the hint line, toasts ---- */
#ch-card{background:linear-gradient(90deg,rgba(10,10,14,.82),rgba(10,10,14,.0))!important;border-left:0!important;padding-left:22px!important}
#ch-card:before{content:"";position:absolute;left:0;top:12px;bottom:12px;width:1px;background:linear-gradient(180deg,transparent,var(--lu-acc),transparent)}
#ch-card .t{font-size:calc(19px*var(--ui,1));letter-spacing:.12em;position:relative}
#ch-card .t:before{content:"";position:absolute;left:-26px;top:.28em;width:9px;height:9px;background:var(--lu-dia) center/9px no-repeat}
#ch-card .g{font-size:calc(16px*var(--ui,1));font-weight:500}
#ch-card .c{font-family:var(--body)!important;font-weight:700;font-size:calc(15px*var(--ui,1));color:var(--lu-hi)}
#ch-card.done .t{color:#9be8b8}
#ch-hint{bottom:calc(198px*var(--ui,1))!important;background:linear-gradient(90deg,transparent,rgba(10,10,14,.78) 18%,rgba(10,10,14,.78) 82%,transparent)!important;border-top:0!important;font-size:calc(16px*var(--ui,1))!important;font-weight:500;letter-spacing:.04em}
#ch-hint:before{content:""!important;display:inline-block;width:8px;height:8px;margin-right:10px;background:var(--lu-dia) center/8px no-repeat}
#hud .toast{background:linear-gradient(90deg,transparent,rgba(10,10,14,.86) 20%,rgba(10,10,14,.86) 80%,transparent)!important;padding:16px 56px 12px!important;
  animation:lu-toast .5s cubic-bezier(.2,.9,.3,1) both}
#hud .toast:before{top:5px!important;left:4%!important;right:4%!important;background:linear-gradient(90deg,transparent,var(--lu-acc) 25%,var(--lu-hi) 50%,var(--lu-acc) 75%,transparent)!important;
  transform-origin:50% 50%;animation:lu-flare .5s cubic-bezier(.2,.8,.2,1) both;box-shadow:0 0 8px var(--lu-glow)}
#hud .toast b{position:relative;animation:lu-fade .4s ease-out .18s both;font-size:20px;letter-spacing:.14em}
#hud .toast b:before{content:"";position:absolute;left:50%;top:-17px;width:11px;height:11px;margin-left:-5.5px;background:var(--lu-dia) center/11px no-repeat;filter:drop-shadow(0 0 6px var(--lu-hi))}
#hud .toast small{font-size:15px;letter-spacing:.06em;color:var(--lu-dim)!important}
@keyframes lu-toast{from{transform:translateX(calc(-50% + 70px));opacity:0}to{transform:translateX(-50%);opacity:1}}
@keyframes lu-flare{from{transform:scaleX(0);opacity:0}40%{opacity:1}to{transform:scaleX(1);opacity:1}}
#hud .feed div{border-right-color:var(--lu-hi)!important;background:linear-gradient(90deg,transparent,rgba(10,10,14,.75))!important;font-size:13px}
#hud .souls{background:linear-gradient(90deg,transparent,rgba(10,10,14,.78) 22%,rgba(10,10,14,.78) 78%,transparent)!important}
#hud .souls small,#hud .weap{font-family:var(--serif);letter-spacing:.22em;color:var(--lu-hi)}
#hud .chip{background:linear-gradient(180deg,rgba(24,23,28,.86),rgba(10,10,14,.86))!important;border-color:var(--lu-acc)!important}
#hud .chip span{font-weight:600;letter-spacing:.08em;text-transform:uppercase;font-size:14px}
#hud .cards .foot,#hud .car .foot,#hud .car .cs,#hud .cards .cs{color:var(--lu-dim)!important;letter-spacing:.06em}

/* ---- the command wheel ---- */
#wheel .w path{fill:rgba(10,10,14,.86)!important;stroke:var(--lu-acc)!important}
#wheel .w.sel path{fill:rgba(58,44,20,.94)!important;stroke:var(--lu-hi)!important;filter:drop-shadow(0 0 6px var(--lu-glow))}
#wheel .w text{font-family:var(--body)!important;font-weight:600;letter-spacing:.1em}
#wheel .w .ic{fill:var(--lu-hi)!important}
#wheel .hint{font-family:var(--body)!important;color:var(--lu-hi)!important}

/* ---- effects layer: click bursts, sparks, glints; motes ---- */
#lu-fx{position:fixed;inset:0;pointer-events:none;z-index:120;overflow:hidden}
#lu-motes{position:fixed;inset:0;pointer-events:none;z-index:46;width:100vw;height:100vh}
.lu-burst{position:fixed;width:18px;height:18px;margin:-9px 0 0 -9px;border:2px solid var(--lu-c);transform:rotate(45deg) scale(.2);opacity:1;
  box-shadow:0 0 14px var(--lu-c),inset 0 0 10px var(--lu-c);animation:lu-burst .42s cubic-bezier(.1,.7,.3,1) forwards}
.lu-burst.r{border-radius:50%;animation-duration:.5s;border-width:1px}
@keyframes lu-burst{to{transform:rotate(45deg) scale(5);opacity:0}}
.lu-spark{position:fixed;width:3px;height:3px;margin:-1.5px 0 0 -1.5px;border-radius:50%;background:#fff6d8;box-shadow:0 0 6px 1px var(--lu-c);animation:lu-spark .3s ease-out forwards}
@keyframes lu-spark{to{transform:translate(var(--dx),var(--dy)) scale(.3);opacity:0}}
.lu-glint{position:fixed;overflow:hidden}
.lu-glint i{position:absolute;top:0;bottom:0;left:0;width:45%;background:linear-gradient(100deg,transparent,rgba(255,250,230,.55),transparent);transform:translateX(-120%);animation:lu-glint .36s ease-out forwards}
@keyframes lu-glint{to{transform:translateX(330%)}}
/* ---- tooltips and hints unroll sideways: both rollers slide out from the centre (owner, 16 Dec) ---- */
#tip .b,#ch-hint{animation:lu-unrollx .46s cubic-bezier(.3,1.2,.4,1) both!important}
#tip .b:before,#tip .b:after{top:-12px!important;bottom:-12px!important;width:10px!important;height:auto!important;
  background:var(--lu-dia) center top/16px no-repeat,var(--lu-dia) center bottom/16px no-repeat,
    linear-gradient(180deg,transparent 42%,rgba(255,250,225,.95) 50%,transparent 58%) 0 -160%/100% 60% no-repeat,
    linear-gradient(90deg,#2a1c0c,#5b4320 22%,var(--lu-hi) 42%,#8d6c30 60%,#3a2a12 85%,#1a1208) center/100% calc(100% - 22px) no-repeat!important}
#tip .b:before{left:-10px!important;right:auto!important;animation:lu-rl .46s cubic-bezier(.3,1.2,.4,1) both,lu-sweepy .75s ease-out .4s 1 both!important}
#tip .b:after{right:-10px!important;left:auto!important;animation:lu-rr .46s cubic-bezier(.3,1.2,.4,1) both,lu-sweepy .75s ease-out .4s 1 both!important}
#tip.closing .b{animation:lu-rollx .22s ease-in both!important}
#tip.closing .b:before{animation:lu-rl .22s ease-in reverse both!important}
#tip.closing .b:after{animation:lu-rr .22s ease-in reverse both!important}
@keyframes lu-unrollx{0%{clip-path:inset(-14px calc(50% - 12px) -14px calc(50% - 12px));opacity:.4}100%{clip-path:inset(-14px -14px -14px -14px);opacity:1}}
@keyframes lu-rollx{0%{clip-path:inset(-14px -14px -14px -14px);opacity:1}100%{clip-path:inset(-14px calc(50% - 12px) -14px calc(50% - 12px));opacity:0}}
@keyframes lu-rl{0%{left:calc(50% - 10px)}100%{left:-10px}}
@keyframes lu-rr{0%{right:calc(50% - 10px)}100%{right:-10px}}
@keyframes lu-sweepy{0%{background-position:center top,center bottom,0 -160%,center}100%{background-position:center top,center bottom,0 260%,center}}
/* the film's Skip: only as wide as its words, in its corner */
#film .skip{position:absolute!important;width:auto!important;display:inline-block!important;left:auto!important;padding:8px 14px!important}
`;

/** Install the theme (call once, after every UI module has built its DOM). Returns a per-frame hook for the evil tint. */
export function installTheme() {
  const st = document.createElement("style"); st.id = "lu-theme"; st.textContent = CSS;
  document.body.appendChild(st); // after every module's own <style>, so it wins ties

  // The scroll wrapper round each screen modal's frame (rollers can't live inside a scrolling frame).
  for (const fr of Array.from(document.querySelectorAll<HTMLElement>(".modal > .frame"))) {
    const w = document.createElement("div"); w.className = "lu-scroll";
    fr.parentElement!.insertBefore(w, fr); w.appendChild(fr);
  }

  // Closing: a modal that loses "on" stays drawn 220 ms while it rolls back up (its state has already changed).
  for (const el of Array.from(document.querySelectorAll(".modal,.ch-modal,#tip"))) {
    let timer = 0;
    new MutationObserver((recs) => {
      for (const r of recs) {
        const was = (r.oldValue ?? "").split(/\s+/).includes("on"), on = el.classList.contains("on");
        if (on) { if (el.classList.contains("closing")) el.classList.remove("closing"); continue; }
        if (was) { el.classList.add("closing"); clearTimeout(timer); timer = window.setTimeout(() => el.classList.remove("closing"), 230); }
      }
    }).observe(el, { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  }

  // Click effects: a diamond burst and a ring from the press, 5 sparks off it, a glint across the button.
  const fx = document.createElement("div"); fx.id = "lu-fx"; document.body.appendChild(fx);
  const kill = (n: HTMLElement, ms: number) => { n.addEventListener("animationend", () => n.remove(), { once: true }); setTimeout(() => n.remove(), ms); };
  document.addEventListener("pointerdown", (e) => {
    const t = (e.target as HTMLElement | null)?.closest?.(FX_TARGETS) as HTMLElement | null;
    if (!t || (t as HTMLButtonElement).disabled) return;
    const evil = document.body.classList.contains("evil") || t.matches(".danger,[data-danger]");
    const col = evil ? "#FF2222" : "#E5C168";
    const x = e.clientX, y = e.clientY;
    for (const cls of ["lu-burst", "lu-burst r"]) {
      const b = document.createElement("i"); b.className = cls; b.style.cssText = `left:${x}px;top:${y}px;--lu-c:${col}`; fx.appendChild(b); kill(b, 700);
    }
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2, r = 22 + Math.random() * 26;
      const s = document.createElement("i"); s.className = "lu-spark";
      s.style.cssText = `left:${x}px;top:${y}px;--lu-c:${col};--dx:${(Math.cos(a) * r).toFixed(1)}px;--dy:${(Math.sin(a) * r - 8).toFixed(1)}px`;
      fx.appendChild(s); kill(s, 500);
    }
    const rc = t.getBoundingClientRect();
    if (rc.width > 0 && rc.width < 900) {
      const g = document.createElement("div"); g.className = "lu-glint";
      g.style.cssText = `left:${rc.left}px;top:${rc.top}px;width:${rc.width}px;height:${rc.height}px`;
      const i = document.createElement("i"); g.appendChild(i); fx.appendChild(g);
      i.addEventListener("animationend", () => g.remove(), { once: true }); setTimeout(() => g.remove(), 600);
    }
  }, true);

  // Motes: a few gold (or ember) specks drifting up along the open panel's edges; drawn only while one is open.
  const cv = document.createElement("canvas"); cv.id = "lu-motes"; document.body.appendChild(cv);
  const g2 = cv.getContext("2d")!;
  const OPEN = ".modal.on .lu-scroll,.ch-modal.on .ch-box,#tip.on .b,#hud .cards:not([hidden]),#hud .car:not([hidden])";
  type Mote = { x: number; y: number; vx: number; vy: number; life: number; max: number; s: number };
  const motes: Mote[] = [];
  let rect: DOMRect | null = null, raf = 0, lastT = 0, frameN = 0;
  const step = (now: number) => {
    const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016); lastT = now;
    if (frameN++ % 15 === 0) {
      const el = document.querySelector(OPEN); rect = el ? el.getBoundingClientRect() : null;
      if (cv.width !== innerWidth || cv.height !== innerHeight) { cv.width = innerWidth; cv.height = innerHeight; }
    }
    g2.clearRect(0, 0, cv.width, cv.height);
    if (rect && rect.width > 0 && motes.length < 36 && Math.random() < 0.5) {
      const side = Math.random(), r = rect;
      const p = side < 0.5 ? { x: side < 0.25 ? r.left - 6 : r.right + 6, y: r.top + Math.random() * r.height } : { x: r.left + Math.random() * r.width, y: side < 0.75 ? r.top - 8 : r.bottom + 8 };
      motes.push({ ...p, vx: (Math.random() - 0.5) * 8, vy: -8 - Math.random() * 14, life: 0, max: 1.6 + Math.random() * 1.8, s: 0.8 + Math.random() * 1.6 });
    }
    const evil = document.body.classList.contains("evil");
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i]; m.life += dt; m.x += m.vx * dt; m.y += m.vy * dt; m.vx += Math.sin(now * 0.002 + i) * dt * 4;
      if (m.life > m.max) { motes.splice(i, 1); continue; }
      const a = Math.sin(Math.PI * m.life / m.max) * 0.85;
      g2.fillStyle = evil ? `rgba(255,70,40,${a})` : `rgba(240,205,120,${a})`;
      g2.beginPath(); g2.arc(m.x, m.y, m.s, 0, 6.283); g2.fill();
    }
    if (rect || motes.length) raf = requestAnimationFrame(step); else { raf = 0; g2.clearRect(0, 0, cv.width, cv.height); }
  };
  setInterval(() => { if (!raf && document.querySelector(OPEN)) { frameN = 0; lastT = performance.now(); raf = requestAnimationFrame(step); } }, 250);

  let evilOn = false;
  return {
    /** The village's strength (0 evil .. 1 clear): below a third the accents turn crimson. */
    evil(strength: number) {
      const on = evilOn ? strength < 0.4 : strength < 0.3; // a little hysteresis so it never flickers
      if (on !== evilOn) { evilOn = on; document.body.classList.toggle("evil", on); }
    },
  };
}